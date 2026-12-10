// Contrato 211 (agentes-personagem, CA4, CA5 e CA7): os fatos ao vivo montados no main com as leituras falsas (as
// gravações dos stores falsos lançam), o aviso com os avisos de 250 ms juntados (relógio falso do vitest) e a prova
// estática de que o módulo não toca disco, rede nem Electron.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AO_VIVO_DEBOUNCE_MS, createAgentesAoVivo, type AgentesAoVivoDeps } from '../src/main/agents/live'
import type { AgentesAoVivo } from '../src/shared/agentes-ao-vivo'
import { ATENDIMENTO_BINDING_DEFAULTS, ATENDIMENTO_MOTIVO_DETALHE, type AtendimentoBinding, type AtendimentoLogEntry, type AtendimentoRuntime, type AtendimentoState } from '../src/shared/atendimento'
import { EMPTY_AUTOMATIONS_STATUS, type Agent, type AutomationRunListItem, type AutomationsStatus, type RunStatus, type RunTrigger, type Schedule, type ScheduledTask } from '../src/shared/automations'

const FUSO = 'America/Sao_Paulo'
/** Hora de parede em São Paulo (UTC-3) num dia de dezembro de 2026. */
const sp = (dia: number, hora: number, minuto = 0): number => Date.UTC(2026, 11, dia, hora + 3, minuto)
const iso = (ms: number): string => new Date(ms).toISOString()
/** Quarta, 09/12/2026, 11:00. */
const AGORA = sp(9, 11)

const recusa = (): never => {
  throw new Error('gravação chamada')
}

const agente = (id: string): Agent => ({ id, name: id }) as Agent

const tarefa = (id: string, agentId: string, schedule: Schedule, extra: Partial<ScheduledTask> = {}): ScheduledTask =>
  ({ id, name: id, agentId, schedule, timezone: FUSO, enabled: true, autoPaused: false, nextRunAt: null, ...extra }) as ScheduledTask

const execucao = (id: string, agentId: string, status: RunStatus, startedAt: number, trigger: RunTrigger = 'schedule'): AutomationRunListItem =>
  ({ id, agentId, status, trigger, startedAt: iso(startedAt), endedAt: status === 'running' ? null : iso(startedAt + 30_000) }) as AutomationRunListItem

const atendimentoDe = (chatId: string, agentId: string, extra: Partial<AtendimentoBinding> = {}): AtendimentoBinding => ({ ...ATENDIMENTO_BINDING_DEFAULTS, chatId, agentId, updatedAt: iso(AGORA), ...extra })

const linha = (chatId: string, agentId: string, action: AtendimentoLogEntry['action'], at: number, extra: Partial<AtendimentoLogEntry> = {}): AtendimentoLogEntry => ({ at: iso(at), chatId, agentId, action, ...extra })

interface Mundo {
  agents: Agent[]
  tasks: ScheduledTask[]
  runs: AutomationRunListItem[]
  status: AutomationsStatus
  rodando: { runId: string; agentId: string; startedAt: string }[]
  state: AtendimentoState
  runtime: AtendimentoRuntime
  respondendo: { chatId: string; agentId: string }[]
  log: AtendimentoLogEntry[]
}

const mundo = (): Mundo => ({
  agents: [agente('a1')],
  tasks: [],
  runs: [],
  status: { ...EMPTY_AUTOMATIONS_STATUS },
  rodando: [],
  state: { agents: [{ id: 'capi', name: 'Capi', instructions: '', tone: '', never: '', model: 'haiku', createdAt: iso(AGORA), updatedAt: iso(AGORA) }], bindings: [], pausedAll: false, riskAcceptedAt: null },
  runtime: {},
  respondendo: [],
  log: [],
})

/**
 * As dependências como o `index.ts` monta, a partir de stores falsos: os de leitura devolvem o mundo; os de gravação
 * (salvar agente, tarefa, execução, atendimento, pausa, linha do histórico) lançam se alguém chamar (CA7).
 */
function deps(m: Mundo, enviar: (fatos: AgentesAoVivo) => void = () => undefined): AgentesAoVivoDeps {
  const automations = {
    listAgents: async () => ({ agents: m.agents, usage: {}, models: [], mcp: false }),
    listTasks: async () => m.tasks,
    listRuns: async () => m.runs,
    snapshot: () => m.status,
    rodando: () => m.rodando,
    saveAgent: recusa,
    deleteAgent: recusa,
    saveTask: recusa,
    deleteTask: recusa,
    toggleTask: recusa,
    setPaused: recusa,
    salvarExecucaoExterna: recusa,
  }
  const atendimento = { state: async () => m.state, saveAgent: recusa, deleteAgent: recusa, saveBinding: recusa, deleteBinding: recusa, pauseAll: recusa, setPausedUntil: recusa, acceptRisk: recusa }
  const atendimentoService = { runtime: async () => m.runtime, respondendo: () => m.respondendo, resume: recusa, draftSend: recusa, draftDiscard: recusa }
  const atendimentoLog = { read: async () => m.log, append: recusa }
  return {
    agents: async () => (await automations.listAgents()).agents,
    tasks: () => automations.listTasks(),
    runs: () => automations.listRuns(),
    status: () => automations.snapshot(),
    rodando: () => automations.rodando(),
    atendimento: () => atendimento.state(),
    runtime: () => atendimentoService.runtime(),
    respondendo: () => atendimentoService.respondendo(),
    log: () => atendimentoLog.read(),
    timeZone: () => FUSO,
    now: () => AGORA,
    enviar,
  }
}

const fatosDe = async (m: Mundo): Promise<AgentesAoVivo> => createAgentesAoVivo(deps(m)).fatos()

describe('fatos() das Automações (CA4)', () => {
  it('hoje e a última falha: a de teste não conta; uma ok depois zera a falha; a de ontem fica fora do hoje', async () => {
    const m = mundo()
    m.runs = [execucao('r1', 'a1', 'ok', sp(9, 8)), execucao('r2', 'a1', 'error', sp(9, 10, 15)), execucao('r3', 'a1', 'ok', sp(9, 10, 30), 'test'), execucao('r0', 'a1', 'ok', sp(8, 9))]
    const antes = (await fatosDe(m)).automacoes[0]
    expect(antes).toMatchObject({ agentId: 'a1', hoje: { execucoes: 2, falhas: 1 }, ultimaFalhouEm: iso(sp(9, 10, 15)), ultimaExecucaoEm: iso(sp(9, 10, 15)) })
    m.runs.push(execucao('r4', 'a1', 'ok', sp(9, 10, 40)))
    const depois = (await fatosDe(m)).automacoes[0]
    expect(depois).toMatchObject({ ultimaFalhouEm: null, ultimaExecucaoEm: iso(sp(9, 10, 40)), hoje: { execucoes: 3, falhas: 1 } })
  })

  it('as puladas e as de outro agente não contam', async () => {
    const m = mundo()
    m.runs = [execucao('r1', 'a1', 'skipped', sp(9, 8)), execucao('r2', 'outro', 'error', sp(9, 9))]
    expect((await fatosDe(m)).automacoes[0]).toMatchObject({ hoje: { execucoes: 0, falhas: 0 }, ultimaFalhouEm: null, ultimaExecucaoEm: null })
  })

  it('a execução rodando conta uma vez, gravada ou ainda não', async () => {
    const m = mundo()
    m.rodando = [{ runId: 'r9', agentId: 'a1', startedAt: iso(sp(9, 10, 42)) }]
    expect((await fatosDe(m)).automacoes[0]).toMatchObject({ rodandoDesde: iso(sp(9, 10, 42)), hoje: { execucoes: 1, falhas: 0 } })
    m.runs = [execucao('r9', 'a1', 'running', sp(9, 10, 42))]
    expect((await fatosDe(m)).automacoes[0]).toMatchObject({ rodandoDesde: iso(sp(9, 10, 42)), hoje: { execucoes: 1, falhas: 0 }, ultimaExecucaoEm: null })
  })

  it('o gatilho pela próxima tarefa ligada; sem tarefa, nenhum agendamento; a pausa geral do status', async () => {
    const m = mundo()
    m.agents = [agente('a1'), agente('a2'), agente('a3')]
    m.tasks = [
      tarefa('t1', 'a1', { kind: 'whatsapp-message', esperaSeg: 60, grupos: false }),
      tarefa('t2', 'a3', { kind: 'daily', time: '14:00' }, { nextRunAt: iso(sp(9, 14)) }),
      tarefa('t3', 'a3', { kind: 'after-meeting', delayMin: 0 }),
      tarefa('t4', 'a3', { kind: 'daily', time: '08:00' }, { enabled: false, nextRunAt: iso(sp(10, 8)) }),
    ]
    m.status = { ...EMPTY_AUTOMATIONS_STATUS, paused: true, pauseReason: 'person' }
    const [a1, a2, a3] = (await fatosDe(m)).automacoes
    expect(a1).toMatchObject({ gatilho: 'mensagem', proximaEm: null, agendamentos: { total: 1, ligados: 1 }, pausaGeral: true })
    expect(a2).toMatchObject({ gatilho: null, proximaEm: null, agendamentos: { total: 0, ligados: 0 } })
    expect(a3).toMatchObject({ gatilho: 'horario', proximaEm: iso(sp(9, 14)), agendamentos: { total: 3, ligados: 2 } })
  })
})

describe('fatos() do atendimento (CA4)', () => {
  const ANA = '5511911110000@s.whatsapp.net'
  const BETO = '5511922220000@s.whatsapp.net'

  it('ligadas, ativas e a pausa: uma pausada não pausa o agente; as duas, o menor fim', async () => {
    const m = mundo()
    m.state.bindings = [atendimentoDe(ANA, 'capi', { pausedUntil: iso(AGORA + 30 * 60_000) }), atendimentoDe(BETO, 'capi'), atendimentoDe('x@s.whatsapp.net', 'capi', { enabled: false })]
    expect((await fatosDe(m)).atendimento[0]?.conversas).toEqual({ ligadas: 2, ativas: 1, pausadoAte: null })
    m.state.bindings = [atendimentoDe(ANA, 'capi', { pausedUntil: iso(AGORA + 30 * 60_000) }), atendimentoDe(BETO, 'capi', { pausedUntil: iso(AGORA + 10 * 60_000) })]
    expect((await fatosDe(m)).atendimento[0]?.conversas).toEqual({ ligadas: 2, ativas: 0, pausadoAte: iso(AGORA + 10 * 60_000) })
    // Pausa que já passou não conta.
    m.state.bindings = [atendimentoDe(ANA, 'capi', { pausedUntil: iso(AGORA - 60_000) })]
    expect((await fatosDe(m)).atendimento[0]?.conversas).toEqual({ ligadas: 1, ativas: 1, pausadoAte: null })
  })

  it('a passagem leva o motivo da última linha; o limite, o texto do motivo; pausa geral do estado', async () => {
    const m = mundo()
    m.state.bindings = [atendimentoDe(ANA, 'capi'), atendimentoDe(BETO, 'capi')]
    m.state.pausedAll = true
    m.runtime = { [ANA]: { dueAt: null, draft: null, handedOffAt: iso(sp(9, 10, 50)) }, [BETO]: { dueAt: null, draft: null, handedOffAt: iso(sp(9, 10, 20)) } }
    m.log = [linha(ANA, 'capi', 'sent', sp(9, 10)), linha(ANA, 'capi', 'handed-off', sp(9, 10, 50), { reason: 'pediu pagamento' }), linha(BETO, 'capi', 'rate-limited', sp(9, 10, 20), { motivo: 'dia' })]
    const fatos = (await fatosDe(m)).atendimento[0]
    expect(fatos?.pausaGeral).toBe(true)
    expect(fatos?.passadas).toEqual([
      { chatId: ANA, em: iso(sp(9, 10, 50)), motivo: 'pediu pagamento' },
      { chatId: BETO, em: iso(sp(9, 10, 20)), motivo: ATENDIMENTO_MOTIVO_DETALHE.dia },
    ])
  })

  it('respostas e passadas de hoje: sent e draft-sent; handed-off e failed; resumed, sent-part e ontem não contam', async () => {
    const m = mundo()
    m.state.bindings = [atendimentoDe(ANA, 'capi')]
    m.respondendo = [
      { chatId: ANA, agentId: 'capi' },
      { chatId: BETO, agentId: 'outro' },
    ]
    m.log = [
      linha(ANA, 'capi', 'sent', sp(8, 9)),
      linha(ANA, 'capi', 'handed-off', sp(8, 9, 30), { reason: 'ontem' }),
      linha(ANA, 'capi', 'sent', sp(9, 9)),
      linha(ANA, 'capi', 'sent-part', sp(9, 9, 1)),
      linha(ANA, 'capi', 'draft-sent', sp(9, 10)),
      linha(ANA, 'capi', 'handed-off', sp(9, 10, 5), { reason: 'pediu pagamento' }),
      linha(ANA, 'capi', 'failed', sp(9, 10, 10), { reason: 'o envio pelo WhatsApp falhou' }),
      linha(ANA, 'capi', 'resumed', sp(9, 10, 20)),
      linha(ANA, 'capi', 'sent-part', sp(9, 10, 30)),
      linha(ANA, 'outro', 'sent', sp(9, 10, 40)),
    ]
    const fatos = (await fatosDe(m)).atendimento[0]
    // Adendo 2 (B2): `handed-off` e `failed` da mesma conversa no dia contam uma vez.
    expect(fatos).toMatchObject({ respondendo: [ANA], hoje: { respostas: 2, passadas: 1 }, ultimaRespostaEm: iso(sp(9, 10)), passadas: [] })
  })

  it('adendo 2 (B2): limite e silêncio com motivo são passadas; sem motivo, não; uma conversa conta uma vez', async () => {
    const m = mundo()
    const CAIO = '5511933330000@s.whatsapp.net'
    m.state.bindings = [atendimentoDe(ANA, 'capi'), atendimentoDe(BETO, 'capi'), atendimentoDe(CAIO, 'capi')]
    m.runtime = { [ANA]: { dueAt: null, draft: null, handedOffAt: iso(sp(9, 10, 20)) } }
    m.log = [linha(ANA, 'capi', 'rate-limited', sp(9, 10, 20), { motivo: 'dia' }), linha(BETO, 'capi', 'out-of-hours', sp(9, 10, 25))]
    let fatos = (await fatosDe(m)).atendimento[0]
    expect(fatos?.passadas).toEqual([{ chatId: ANA, em: iso(sp(9, 10, 20)), motivo: ATENDIMENTO_MOTIVO_DETALHE.dia }])
    expect(fatos?.hoje.passadas).toBe(1)
    // A mesma conversa com `handed-off` e `rate-limited` no dia: 1; o silêncio com motivo de outra conversa soma.
    m.log = [linha(CAIO, 'capi', 'handed-off', sp(9, 9), { reason: 'pediu pagamento' }), linha(CAIO, 'capi', 'rate-limited', sp(9, 9, 30), { motivo: 'conversa-hora' })]
    fatos = (await fatosDe(m)).atendimento[0]
    expect(fatos?.hoje.passadas).toBe(1)
    m.log.push(linha(BETO, 'capi', 'out-of-hours', sp(9, 10, 25), { motivo: 'silencio' }))
    expect((await fatosDe(m)).atendimento[0]?.hoje.passadas).toBe(2)
  })

  it('contrato 221, CA8: vínculo desligado não entra nas passadas; o motivo é o da passagem do agente atual', async () => {
    const m = mundo()
    m.state.agents.push({ id: 'gui', name: 'Gui', instructions: '', tone: '', never: '', model: 'haiku', createdAt: iso(AGORA), updatedAt: iso(AGORA) })
    m.state.bindings = [atendimentoDe(ANA, 'capi', { enabled: false })]
    m.runtime = { [ANA]: { dueAt: null, draft: null, handedOffAt: iso(sp(9, 10, 50)) } }
    m.log = [linha(ANA, 'capi', 'handed-off', sp(9, 10, 50), { reason: 'pediu pagamento' })]
    expect((await fatosDe(m)).atendimento[0]?.passadas).toEqual([])
    // A conversa passou do Capi para o Gui; a linha mais nova é a do Capi, mas o motivo mostrado é o do Gui.
    m.state.bindings = [atendimentoDe(ANA, 'gui')]
    m.runtime = { [ANA]: { dueAt: null, draft: null, handedOffAt: iso(sp(9, 10, 40)) } }
    m.log = [linha(ANA, 'gui', 'rate-limited', sp(9, 10, 40), { motivo: 'dia' }), linha(ANA, 'capi', 'handed-off', sp(9, 10, 50), { reason: 'pediu pagamento' })]
    const [capi, gui] = (await fatosDe(m)).atendimento
    expect(capi?.passadas).toEqual([])
    expect(gui?.passadas).toEqual([{ chatId: ANA, em: iso(sp(9, 10, 40)), motivo: ATENDIMENTO_MOTIVO_DETALHE.dia }])
  })
})

describe('avisar() (CA5)', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('cinco avisos em 100 ms: um envio só, 250 ms depois do último', async () => {
    vi.useFakeTimers()
    const enviados: AgentesAoVivo[] = []
    const live = createAgentesAoVivo(deps(mundo(), (fatos) => void enviados.push(fatos)))
    for (let index = 0; index < 5; index += 1) {
      live.avisar()
      if (index < 4) await vi.advanceTimersByTimeAsync(25)
    }
    await vi.advanceTimersByTimeAsync(AO_VIVO_DEBOUNCE_MS - 1)
    expect(enviados).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(1)
    expect(enviados).toHaveLength(1)
    expect(enviados[0]?.automacoes[0]?.agentId).toBe('a1')
    await vi.advanceTimersByTimeAsync(2_000)
    expect(enviados).toHaveLength(1)
  })

  it('os fatos lançando: nada é enviado e o aviso seguinte envia', async () => {
    vi.useFakeTimers()
    const enviados: AgentesAoVivo[] = []
    let falha = true
    const base = deps(mundo(), (fatos) => void enviados.push(fatos))
    const live = createAgentesAoVivo({ ...base, log: async () => (falha ? Promise.reject(new Error('disco')) : base.log()) })
    live.avisar()
    await vi.advanceTimersByTimeAsync(1_000)
    expect(enviados).toHaveLength(0)
    falha = false
    live.avisar()
    await vi.advanceTimersByTimeAsync(AO_VIVO_DEBOUNCE_MS)
    expect(enviados).toHaveLength(1)
  })

  it('dispose() com aviso pendente: nenhum envio', async () => {
    vi.useFakeTimers()
    const enviados: AgentesAoVivo[] = []
    const live = createAgentesAoVivo(deps(mundo(), (fatos) => void enviados.push(fatos)))
    live.avisar()
    await vi.advanceTimersByTimeAsync(100)
    live.dispose()
    await vi.advanceTimersByTimeAsync(2_000)
    live.avisar()
    await vi.advanceTimersByTimeAsync(2_000)
    expect(enviados).toHaveLength(0)
  })
})

describe('só leitura (CA7)', () => {
  it('live.ts não importa disco, rede nem Electron', () => {
    const source = readFileSync(join(__dirname, '..', 'src', 'main', 'agents', 'live.ts'), 'utf8')
    const imports = [...source.matchAll(/from\s+'([^']+)'/g)].map((match) => match[1])
    for (const proibido of ['node:fs', 'node:fs/promises', 'fs', 'node:net', 'net', 'node:https', 'https', 'node:http', 'electron']) expect(imports, proibido).not.toContain(proibido)
  })

  it('fatos() não chama nenhuma gravação dos stores falsos (elas lançam)', async () => {
    const m = mundo()
    m.runs = [execucao('r1', 'a1', 'error', sp(9, 10))]
    m.tasks = [tarefa('t1', 'a1', { kind: 'daily', time: '14:00' }, { nextRunAt: iso(sp(9, 14)) })]
    m.state.bindings = [atendimentoDe('5511911110000@s.whatsapp.net', 'capi')]
    m.log = [linha('5511911110000@s.whatsapp.net', 'capi', 'sent', sp(9, 9))]
    const fatos = await fatosDe(m)
    expect(fatos.geradoEm).toBe(iso(AGORA))
    expect(fatos.automacoes).toHaveLength(1)
    expect(fatos.atendimento).toHaveLength(1)
  })
})
