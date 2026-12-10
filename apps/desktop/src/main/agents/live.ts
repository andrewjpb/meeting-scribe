// Estado ao vivo dos agentes (contrato 211, plan D5 e D6): os fatos de cada agente de Automações e de atendimento,
// montados do que o main já tem (agentes, agendamentos, execuções, o atendimento, o runtime e o histórico dele), e o
// aviso `scribe:agents-live-changed` com os avisos de 250 ms juntados num só. Só lê: nada é gravado, nada sai da
// máquina, nenhum texto de mensagem entra nos fatos. Sem Electron e sem disco (quem chama passa as leituras).
import type { AgentesAoVivo, FatosAtendimento, FatosAutomacao } from '../../shared/agentes-ao-vivo'
import { ATENDIMENTO_MOTIVO_DETALHE, type AtendimentoLogAction, type AtendimentoLogEntry, type AtendimentoRuntime, type AtendimentoState } from '../../shared/atendimento'
import { dayKey, type Agent, type AutomationRunListItem, type AutomationsStatus, type ScheduledTask } from '../../shared/automations'

/** Os avisos que chegam dentro desta janela viram um envio só. */
export const AO_VIVO_DEBOUNCE_MS = 250

export interface AgentesAoVivoTimers {
  setTimeout(fn: () => void, ms: number): unknown
  clearTimeout(handle: unknown): void
}

export interface AgentesAoVivoDeps {
  agents: () => Promise<Agent[]>
  tasks: () => Promise<ScheduledTask[]>
  runs: () => Promise<AutomationRunListItem[]>
  status: () => AutomationsStatus
  rodando: () => { runId: string; agentId: string; startedAt: string }[]
  atendimento: () => Promise<AtendimentoState>
  runtime: () => Promise<AtendimentoRuntime>
  respondendo: () => { chatId: string; agentId: string }[]
  log: () => Promise<AtendimentoLogEntry[]>
  timeZone: () => string
  now?: () => number
  timers?: AgentesAoVivoTimers
  /** O aviso às janelas; quem monta decide se o app bloqueado recebe (não recebe). */
  enviar: (fatos: AgentesAoVivo) => void
}

export interface AgentesAoVivoService {
  fatos(): Promise<AgentesAoVivo>
  /** Algo mudou: daqui a 250 ms (sem outro aviso no meio) os fatos inteiros vão para `enviar`. */
  avisar(): void
  dispose(): void
}

const defaultTimers: AgentesAoVivoTimers = {
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
}

const failed = (run: AutomationRunListItem): boolean => run.status === 'error' || run.status === 'timeout'
const byStart = (a: { startedAt: string }, b: { startedAt: string }): number => Date.parse(a.startedAt) - Date.parse(b.startedAt)

/** O `schedule.kind` da tarefa vira o gatilho do cartão. */
function gatilhoDe(task: ScheduledTask): FatosAutomacao['gatilho'] {
  if (task.schedule.kind === 'whatsapp-message') return 'mensagem'
  if (task.schedule.kind === 'after-meeting') return 'reuniao'
  return 'horario'
}

/** As linhas do histórico que marcam a passagem de uma conversa (a de horário próprio, sem motivo, não passa). */
function passagem(entry: AtendimentoLogEntry): boolean {
  if (entry.action === 'handed-off' || entry.action === 'failed' || entry.action === 'rate-limited') return true
  return entry.action === 'out-of-hours' && entry.motivo !== undefined
}

/** Respostas: `sent` e `draft-sent` (a `sent-part` é a mesma resposta). */
const RESPOSTAS: ReadonlySet<AtendimentoLogAction> = new Set(['sent', 'draft-sent'])

export function createAgentesAoVivo(deps: AgentesAoVivoDeps): AgentesAoVivoService {
  const now = deps.now ?? Date.now
  const timers = deps.timers ?? defaultTimers
  let pending: unknown = null
  let disposed = false

  function automacao(agent: Agent, tasks: ScheduledTask[], runs: AutomationRunListItem[], live: { runId: string; startedAt: string }[], pausaGeral: boolean, today: string, fuso: string): FatosAutomacao {
    const stored = runs.filter((run) => run.agentId === agent.id && run.trigger !== 'test' && run.status !== 'skipped')
    const storedIds = new Set(stored.map((run) => run.id))
    const ended = stored.filter((run) => run.status !== 'running').sort(byStart)
    const last = ended.at(-1)
    const ofToday = stored.filter((run) => dayKey(Date.parse(run.startedAt), fuso) === today)
    // A execução rodando ainda não gravada conta uma vez; a que já está gravada como `running` já entrou acima.
    const unsaved = live.filter((run) => !storedIds.has(run.runId) && dayKey(Date.parse(run.startedAt), fuso) === today).length
    const own = tasks.filter((task) => task.agentId === agent.id)
    const on = own.filter((task) => task.enabled && !task.autoPaused)
    const next = on.filter((task) => task.nextRunAt !== null).sort((a, b) => Date.parse(a.nextRunAt ?? '') - Date.parse(b.nextRunAt ?? ''))[0]
    const first = next ?? on[0]
    return {
      agentId: agent.id,
      rodandoDesde: [...live].sort(byStart)[0]?.startedAt ?? null,
      ultimaFalhouEm: last && failed(last) ? last.startedAt : null,
      ultimaExecucaoEm: last?.startedAt ?? null,
      proximaEm: next?.nextRunAt ?? null,
      gatilho: first ? gatilhoDe(first) : null,
      agendamentos: { total: own.length, ligados: on.length },
      pausaGeral,
      hoje: { execucoes: ofToday.length + unsaved, falhas: ofToday.filter(failed).length },
    }
  }

  function atendimento(agentId: string, state: AtendimentoState, runtime: AtendimentoRuntime, respondendo: { chatId: string; agentId: string }[], log: AtendimentoLogEntry[], at: number, today: string, fuso: string): FatosAtendimento {
    const bindings = state.bindings.filter((binding) => binding.agentId === agentId)
    const ligadas = bindings.filter((binding) => binding.enabled)
    const pausas = ligadas.map((binding) => (binding.pausedUntil ? Date.parse(binding.pausedUntil) : Number.NaN)).filter((until) => until > at)
    const ativas = ligadas.length - pausas.length
    const passadas: FatosAtendimento['passadas'] = []
    // Contrato 221 (D5): só as conversas ligadas a este agente, e o motivo da última passagem dele (não a de quem
    // atendia a conversa antes).
    for (const binding of ligadas) {
      const em = runtime[binding.chatId]?.handedOffAt
      if (!em) continue
      const line = log.findLast((entry) => entry.chatId === binding.chatId && entry.agentId === agentId && passagem(entry))
      passadas.push({ chatId: binding.chatId, em, motivo: line?.motivo ? ATENDIMENTO_MOTIVO_DETALHE[line.motivo] : (line?.reason ?? null) })
    }
    passadas.sort((a, b) => Date.parse(b.em) - Date.parse(a.em))
    const own = log.filter((entry) => entry.agentId === agentId)
    const ofToday = own.filter((entry) => dayKey(Date.parse(entry.at), fuso) === today)
    // Adendo 2 (B2): as passadas do dia são as mesmas linhas do cartão (`passagem`), uma vez por conversa.
    return {
      agentId,
      respondendo: respondendo.filter((run) => run.agentId === agentId).map((run) => run.chatId),
      passadas,
      conversas: { ligadas: ligadas.length, ativas, pausadoAte: ligadas.length > 0 && ativas === 0 ? new Date(Math.min(...pausas)).toISOString() : null },
      pausaGeral: state.pausedAll,
      ultimaRespostaEm: own.findLast((entry) => RESPOSTAS.has(entry.action))?.at ?? null,
      hoje: { respostas: ofToday.filter((entry) => RESPOSTAS.has(entry.action)).length, passadas: new Set(ofToday.filter(passagem).map((entry) => entry.chatId)).size },
    }
  }

  async function fatos(): Promise<AgentesAoVivo> {
    const [agents, tasks, runs, state, runtime, log] = await Promise.all([deps.agents(), deps.tasks(), deps.runs(), deps.atendimento(), deps.runtime(), deps.log()])
    const at = now()
    const fuso = deps.timeZone()
    const today = dayKey(at, fuso)
    const pausaGeral = deps.status().paused
    const rodando = deps.rodando()
    const respondendo = deps.respondendo()
    return {
      geradoEm: new Date(at).toISOString(),
      automacoes: agents.map((agent) => automacao(agent, tasks, runs, rodando.filter((run) => run.agentId === agent.id), pausaGeral, today, fuso)),
      atendimento: state.agents.map((agent) => atendimento(agent.id, state, runtime, respondendo, log, at, today, fuso)),
    }
  }

  return {
    fatos,
    avisar() {
      if (disposed) return
      if (pending !== null) timers.clearTimeout(pending)
      pending = timers.setTimeout(() => {
        pending = null
        // Erro ao montar: nada vai; o próximo aviso tenta de novo.
        void fatos().then(
          (value) => {
            if (!disposed) deps.enviar(value)
          },
          () => undefined,
        )
      }, AO_VIVO_DEBOUNCE_MS)
    },
    dispose() {
      disposed = true
      if (pending !== null) timers.clearTimeout(pending)
      pending = null
    },
  }
}
