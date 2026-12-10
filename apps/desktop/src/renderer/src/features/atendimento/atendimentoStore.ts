// Atendimento no WhatsApp no renderer (contrato 142): os agentes de atendimento, os atendimentos das conversas, o que
// o serviço sabe agora de cada conversa (resposta agendada, proposta, passagem para o dono) e o histórico, como o main
// devolveu. Toda mutação devolve o estado inteiro, que substitui o daqui sem nova leitura. O envio da proposta não
// passa por aqui: sai direto do clique, pelo `atendimentoDraftSend` do preload (contrato 143). Contrato 154: o agente e o
// atendimento criados pelo cartão do Assistente chegam pelo aviso `scribe:atendimento-state-changed`, que relê tudo.
// Contrato 232: os atendimentos (um por sequência de mensagens do contato) com os totais, lidos com os filtros da tela.
import { create } from 'zustand'
import {
  ATENDIMENTO_LOG_LIST_DEFAULT,
  type AtendimentoAgent,
  type AtendimentoAgentInput,
  type AtendimentoAgentTestRequest,
  type AtendimentoBinding,
  type AtendimentoBindingInput,
  type AtendimentoDecision,
  type AtendimentoDesfecho,
  type AtendimentoError,
  type AtendimentoListado,
  type AtendimentoLogEntry,
  type AtendimentoRuntime,
  type AtendimentoState,
  type AtendimentosListRequest,
  type AtendimentosPeriodo,
  type AtendimentosTotais,
} from '@shared/atendimento'
import { rereadWhenUnlocked } from '../../app/lockStore'

type Failure = { ok: false; reason: string }

/** Contrato 232: os filtros da lista dos atendimentos; o período sempre existe. */
export interface AtendimentosFiltros {
  chatId?: string
  agentId?: string
  desfecho?: AtendimentoDesfecho
  periodo: AtendimentosPeriodo
}

/** O que muda nos filtros; `undefined` num campo tira esse filtro (o período só troca, nunca sai). */
export type AtendimentosFiltrosParcial = { [K in keyof AtendimentosFiltros]?: AtendimentosFiltros[K] | undefined }

export const ATENDIMENTOS_FILTROS_INICIAIS: AtendimentosFiltros = { periodo: '7d' }

interface AtendimentoStoreState {
  loaded: boolean
  failure: string | null
  state: AtendimentoState | null
  runtime: AtendimentoRuntime
  /** Histórico, do mais recente para o mais antigo. */
  log: AtendimentoLogEntry[]
  /** Filtro do histórico (`null`: todas as conversas). */
  logChatId: string | null
  /** Contrato 219: a conversa com o "Retomar agora" em curso (`null`: nenhuma). */
  resuming: string | null
  /** Contrato 232: os atendimentos dos filtros, do mais recente para o mais antigo, como o main devolveu. */
  atendimentos: AtendimentoListado[]
  /** Quantos atendimentos os filtros acham (a lista pode vir cortada). */
  atendimentosTotal: number
  /** Os totais dos filtros (`null`: ainda não leu). */
  totais: AtendimentosTotais | null
  filtros: AtendimentosFiltros
  load: () => Promise<void>
  loadRuntime: () => Promise<void>
  /** Sem argumento, usa o filtro guardado. */
  loadLog: (chatId?: string | null) => Promise<void>
  saveAgent: (input: AtendimentoAgentInput) => Promise<{ ok: true; agent: AtendimentoAgent | null } | Failure>
  deleteAgent: (id: string) => Promise<{ ok: true } | Failure>
  testAgent: (request: AtendimentoAgentTestRequest) => Promise<{ ok: true; decision: AtendimentoDecision; ms: number } | Failure>
  /** `reason: 'risk-required'` sem tradução: o painel da conversa abre o aviso de risco (contrato 143). */
  saveBinding: (input: AtendimentoBindingInput) => Promise<{ ok: true; binding: AtendimentoBinding | null } | Failure>
  deleteBinding: (chatId: string) => Promise<{ ok: true } | Failure>
  pauseAll: (paused: boolean) => Promise<{ ok: true } | Failure>
  /** Contrato 219: "Retomar agora" desfaz a pausa por resposta minha na conversa; com um pedido em curso, nada sai. */
  resume: (chatId: string) => Promise<{ ok: true } | Failure>
  acceptRisk: () => Promise<{ ok: true } | Failure>
  discardDraft: (chatId: string) => Promise<{ ok: boolean }>
  /** Contrato 219 e 232: guarda a conversa do histórico, que vira também o filtro dos atendimentos, e relê os dois. */
  setLogChatId: (chatId: string | null) => Promise<void>
  /** Lê os atendimentos com os filtros atuais; a resposta de um pedido mais antigo que outro não vale. */
  loadAtendimentos: () => Promise<void>
  /** Junta com os filtros atuais e relê. */
  setFiltros: (parcial: AtendimentosFiltrosParcial) => Promise<void>
  /** Volta ao período de 7 dias sem filtro e relê. */
  limparFiltros: () => Promise<void>
}

const LOAD_FAILURE = 'Não foi possível ler os atendimentos.'
const TEST_FAILURE = 'Não foi possível testar agora.'

/** A frase de cada recusa do main. */
export function atendimentoErrorReason(error: AtendimentoError | string): string {
  switch (error) {
    case 'name-taken':
      return 'Já existe um agente com esse nome.'
    case 'agent-not-found':
      return 'Esse agente não existe mais.'
    case 'group-not-allowed':
      return 'Atendimento não funciona em grupos.'
    case 'not-found':
      return 'Não encontrado. Atualize a tela.'
    case 'invalid':
      return 'Confira os campos e tente de novo.'
    default:
      return 'Não foi possível salvar.'
  }
}

let listening = false
let reread: (() => void) | null = null
/** Leituras seguidas viram uma só (os avisos de mudança chegam em rajada). */
let loading: Promise<void> | null = null
let again = false
/** O número do último pedido dos atendimentos: só a resposta dele grava. */
let atendimentosPedido = 0

/**
 * Uma vez só: a cada mudança no serviço, relê o que ele sabe agora das conversas; a cada gravação fora desta tela (o
 * cartão do Assistente, contrato 154), relê o estado inteiro.
 */
function listen(): void {
  if (listening) return
  listening = true
  window.__scribeApi.on('scribe:atendimento-changed', () => {
    void useAtendimento.getState().loadRuntime()
  })
  window.__scribeApi.on('scribe:atendimento-state-changed', () => {
    void useAtendimento.getState().load()
  })
}

type Mutation = { ok: true; state?: AtendimentoState } | { ok: false; error: AtendimentoError }

/** Troca o estado pelo devolvido; se não veio, relê. */
async function apply(state: AtendimentoState | undefined): Promise<void> {
  if (state) useAtendimento.setState({ state })
  else await useAtendimento.getState().load()
}

/** Aplica o estado devolvido e traduz a recusa. */
async function settle(result: Mutation): Promise<{ ok: true } | Failure> {
  if (!result.ok) return { ok: false, reason: atendimentoErrorReason(result.error) }
  await apply(result.state)
  return { ok: true }
}

export const useAtendimento = create<AtendimentoStoreState>()((set, get) => ({
  loaded: false,
  failure: null,
  state: null,
  runtime: {},
  log: [],
  logChatId: null,
  resuming: null,
  atendimentos: [],
  atendimentosTotal: 0,
  totais: null,
  filtros: ATENDIMENTOS_FILTROS_INICIAIS,

  load: async () => {
    listen()
    if (loading) {
      again = true
      return loading
    }
    loading = (async () => {
      do {
        again = false
        try {
          const [state, runtime] = await Promise.all([window.__scribeApi.invoke('scribe:atendimento-state'), window.__scribeApi.invoke('scribe:atendimento-runtime')])
          if (state.ok) set({ state: state.state, runtime, loaded: true, failure: null })
          else set({ failure: LOAD_FAILURE })
        } catch (error) {
          // Recusado com o app bloqueado (contrato 22): relê no desbloqueio.
          reread ??= rereadWhenUnlocked(error, () => {
            reread = null
            void useAtendimento.getState().load()
          })
          if (!reread) set({ failure: LOAD_FAILURE })
          again = false
        }
      } while (again)
    })().finally(() => {
      loading = null
    })
    return loading
  },

  loadRuntime: async () => {
    try {
      set({ runtime: await window.__scribeApi.invoke('scribe:atendimento-runtime') })
    } catch {
      // Bloqueado ou fora do ar: fica o que estava; o próximo aviso relê.
    }
  },

  loadLog: async (chatId = get().logChatId) => {
    try {
      const result = await window.__scribeApi.invoke('scribe:atendimento-log-list', chatId ? { limit: ATENDIMENTO_LOG_LIST_DEFAULT, chatId } : { limit: ATENDIMENTO_LOG_LIST_DEFAULT })
      if (result.ok) set({ log: result.entries })
    } catch {
      // Bloqueado: o histórico fica como estava.
    }
  },

  saveAgent: async (input) => {
    const result: { ok: true; agent?: AtendimentoAgent; state?: AtendimentoState } | { ok: false; error: AtendimentoError } = await window.__scribeApi.invoke('scribe:atendimento-agent-save', input)
    if (!result.ok) return { ok: false, reason: atendimentoErrorReason(result.error) }
    await apply(result.state)
    return { ok: true, agent: result.agent ?? null }
  },

  deleteAgent: async (id) => settle(await window.__scribeApi.invoke('scribe:atendimento-agent-delete', { id })),

  testAgent: async (request) => {
    const started = performance.now()
    try {
      const result = await window.__scribeApi.invoke('scribe:atendimento-agent-test', request)
      if (!result.ok) return { ok: false, reason: TEST_FAILURE }
      return { ok: true, decision: result.decision, ms: performance.now() - started }
    } catch {
      return { ok: false, reason: TEST_FAILURE }
    }
  },

  saveBinding: async (input) => {
    const result: { ok: true; binding?: AtendimentoBinding; state?: AtendimentoState } | { ok: false; error: AtendimentoError } = await window.__scribeApi.invoke('scribe:atendimento-binding-save', input)
    if (!result.ok) return { ok: false, reason: result.error === 'risk-required' ? 'risk-required' : atendimentoErrorReason(result.error) }
    await apply(result.state)
    return { ok: true, binding: result.binding ?? null }
  },

  deleteBinding: async (chatId) => settle(await window.__scribeApi.invoke('scribe:atendimento-binding-delete', { chatId })),

  pauseAll: async (paused) => settle(await window.__scribeApi.invoke('scribe:atendimento-pause-all', { paused })),

  resume: async (chatId) => {
    // O clique duplo chega antes de o botão desabilitar: o segundo não vira outro pedido.
    if (get().resuming !== null) return { ok: true }
    set({ resuming: chatId })
    try {
      return await settle(await window.__scribeApi.invoke('scribe:atendimento-resume', { chatId }))
    } finally {
      set({ resuming: null })
    }
  },

  acceptRisk: async () => settle(await window.__scribeApi.invoke('scribe:atendimento-risk-accept')),

  discardDraft: async (chatId) => {
    const result = await window.__scribeApi.invoke('scribe:atendimento-draft-discard', { chatId })
    await get().loadRuntime()
    return { ok: result.ok }
  },

  setLogChatId: async (chatId) => {
    const filtros: AtendimentosFiltros = { ...get().filtros }
    if (chatId) filtros.chatId = chatId
    else delete filtros.chatId
    set({ logChatId: chatId, filtros })
    await Promise.all([get().loadAtendimentos(), get().loadLog(chatId)])
  },

  loadAtendimentos: async () => {
    const pedido = ++atendimentosPedido
    const { chatId, agentId, desfecho, periodo } = get().filtros
    const request: AtendimentosListRequest = { periodo }
    if (chatId !== undefined) request.chatId = chatId
    if (agentId !== undefined) request.agentId = agentId
    if (desfecho !== undefined) request.desfecho = desfecho
    try {
      const result = await window.__scribeApi.invoke('scribe:atendimentos-list', request)
      if (pedido !== atendimentosPedido) return
      // Uma resposta sem a lista vale como lista vazia, nunca `undefined` no estado.
      if (result.ok) set({ atendimentos: Array.isArray(result.atendimentos) ? result.atendimentos : [], atendimentosTotal: result.total, totais: result.totais })
    } catch {
      // Bloqueado: a lista fica como estava, como no histórico.
    }
  },

  setFiltros: async (parcial) => {
    const filtros: AtendimentosFiltros = { ...get().filtros }
    if ('chatId' in parcial) {
      if (parcial.chatId === undefined) delete filtros.chatId
      else filtros.chatId = parcial.chatId
    }
    if ('agentId' in parcial) {
      if (parcial.agentId === undefined) delete filtros.agentId
      else filtros.agentId = parcial.agentId
    }
    if ('desfecho' in parcial) {
      if (parcial.desfecho === undefined) delete filtros.desfecho
      else filtros.desfecho = parcial.desfecho
    }
    if (parcial.periodo !== undefined) filtros.periodo = parcial.periodo
    set({ filtros })
    await get().loadAtendimentos()
  },

  limparFiltros: async () => {
    set({ filtros: ATENDIMENTOS_FILTROS_INICIAIS })
    await get().loadAtendimentos()
  },
}))
