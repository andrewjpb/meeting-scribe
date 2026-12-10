// Agentes de atendimento no WhatsApp (contrato 138): tipos, limites e padrões. Um agente responde, em rascunho ou
// sozinho, as conversas individuais marcadas uma a uma (o "atendimento" da conversa). Separado dos agentes das
// Automações (`automations.ts`): este não lê dado nenhum do app nem usa ferramenta. O esquema zod fica em
// `atendimento-schema.ts`, para o renderer não carregar o zod. Nenhum texto de mensagem entra no histórico.
import type { CharacterId } from './personagens'

/** Arquivos em `userData/whatsapp/`. */
export const ATENDIMENTO_FILE = 'atendimento.json'
export const ATENDIMENTO_LOG_FILE = 'atendimento-log.jsonl'
/** Contrato 202: a versão 2 guarda o atraso em segundos e o `ritmo` da conversa; a 1 (minutos) é convertida ao ler. */
export const ATENDIMENTO_VERSION = 2

export const ATENDIMENTO_NAME_MAX = 60
export const ATENDIMENTO_INSTRUCTIONS_MAX = 8000
export const ATENDIMENTO_TONE_MAX = 500
export const ATENDIMENTO_NEVER_MAX = 2000
export const ATENDIMENTO_ABOUT_MAX = 1000
/** Atraso antes de responder, em minutos, no formulário do painel (até o contrato 206 trocar o desenho). */
export const ATENDIMENTO_DELAY_MAX_MINUTES = 120
/** Contrato 202: atraso gravado na conversa, em segundos (mínimo e máximo, com `delayMax >= delayMin`); iguais aos de `whatsapp-ritmo.ts`. */
export const ATENDIMENTO_DELAY_MIN_SECONDS = 5
export const ATENDIMENTO_DELAY_MAX_SECONDS = 7200
export const ATENDIMENTO_MAX_PER_HOUR_MIN = 1
export const ATENDIMENTO_MAX_PER_HOUR_MAX = 30
/** Pausa depois de uma resposta minha na conversa, em minutos (até um dia). */
export const ATENDIMENTO_PAUSE_ON_MY_REPLY_MAX = 1440
export const ATENDIMENTO_REASON_MAX = 200
/** Histórico: os eventos mais recentes que ficam no arquivo. */
export const ATENDIMENTO_LOG_MAX = 5000
export const ATENDIMENTO_LOG_LIST_DEFAULT = 200
export const ATENDIMENTO_LOG_LIST_MAX = 1000
/** "HH:MM", de 00:00 a 23:59. */
export const ATENDIMENTO_TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/
/** Sufixo dos ids de grupo: grupo nunca tem atendimento. */
export const ATENDIMENTO_GROUP_SUFFIX = '@g.us'

export const ATENDIMENTO_MODELS = ['haiku', 'sonnet'] as const
export type AtendimentoModel = (typeof ATENDIMENTO_MODELS)[number]

export const ATENDIMENTO_MODES = ['draft', 'auto'] as const
export type AtendimentoMode = (typeof ATENDIMENTO_MODES)[number]

/** Contrato 202: a conversa segue o ritmo padrão das Configurações (`padrao`) ou o atraso dela (`proprio`). */
export const ATENDIMENTO_RITMOS = ['padrao', 'proprio'] as const
export type AtendimentoRitmo = (typeof ATENDIMENTO_RITMOS)[number]

export interface AtendimentoAgent {
  id: string
  /** Único, sem diferenciar maiúsculas. */
  name: string
  instructions: string
  tone: string
  /** "Nunca diga ou prometa". */
  never: string
  model: AtendimentoModel
  // Contrato 210: o personagem (só aparência, nunca vai para o WhatsApp) e o modelo pronto de onde veio; agente salvo
  // antes lê sem os dois.
  character?: CharacterId | null | undefined
  fromTemplate?: CharacterId | undefined
  createdAt: string
  updatedAt: string
}

/** Criar (`id: null`) ou trocar um agente; `tone` e `never` vazios quando não vierem. */
export interface AtendimentoAgentInput {
  id: string | null
  name: string
  instructions: string
  tone?: string
  never?: string
  model: AtendimentoModel
  character?: CharacterId | null | undefined
  fromTemplate?: CharacterId | undefined
}

/** Horário de atendimento: `days` de 0 a 6 (0 = domingo), `start` e `end` em "HH:MM". */
export interface AtendimentoHours {
  days: number[]
  start: string
  end: string
}

export interface AtendimentoBinding {
  /** Chave: no máximo um atendimento por conversa; nunca termina em `@g.us`. */
  chatId: string
  agentId: string
  enabled: boolean
  mode: AtendimentoMode
  /** Contrato 202: com `padrao`, os segundos ficam guardados (o último atraso próprio) e não valem. */
  ritmo: AtendimentoRitmo
  delayMinSeconds: number
  delayMaxSeconds: number
  /** Mostra "digitando…" antes de responder. */
  typing: boolean
  /** Avisa na primeira resposta do dia que é um assistente. */
  identify: boolean
  /** "Quem é esta pessoa". */
  about: string
  /** `null`: sempre. */
  hours: AtendimentoHours | null
  maxPerHour: number
  pauseOnMyReplyMinutes: number
  /**
   * Contrato 150: "Ler imagens e áudios desta pessoa". Só vale com `settings.assistant.media` ligado; desligado (padrão),
   * mídia pendente passa a conversa para o dono. Arquivo salvo antes deste campo é lido como `false`.
   */
  media: boolean
  /** Gravado só pelo próprio atendimento (`setPausedUntil`); salvar a conversa não muda. */
  pausedUntil: string | null
  updatedAt: string
  /**
   * Contrato 227: quando o vínculo passou de desligado (ou inexistente) para ligado. Gravado só pelo store, como
   * `updatedAt`; vínculo salvo antes do campo continua sem ele (nenhuma data é inventada).
   */
  ligadoEm?: string | undefined
}

/** O que o painel da conversa manda: `chatId` e `agentId` sempre; o que faltar vale `ATENDIMENTO_BINDING_DEFAULTS`. */
export type AtendimentoBindingInput = Pick<AtendimentoBinding, 'chatId' | 'agentId'> & Partial<Omit<AtendimentoBinding, 'chatId' | 'agentId' | 'pausedUntil' | 'updatedAt' | 'ligadoEm'>>

/** Padrões de um atendimento novo. */
export const ATENDIMENTO_BINDING_DEFAULTS: Readonly<Omit<AtendimentoBinding, 'chatId' | 'agentId' | 'updatedAt' | 'ligadoEm'>> = Object.freeze({
  enabled: true,
  mode: 'draft',
  ritmo: 'padrao',
  delayMinSeconds: 120,
  delayMaxSeconds: 300,
  typing: true,
  identify: false,
  about: '',
  hours: null,
  maxPerHour: 6,
  pauseOnMyReplyMinutes: 60,
  media: false,
  pausedUntil: null,
})

/**
 * Contrato 192: o atendimento gravado como pedido de `saveBinding`, sem `pausedUntil`, `updatedAt` e `ligadoEm` (que o
 * store mantém).
 * O cartão da conversa muda só o que a ação pede e deixa o resto como está.
 */
export function atendimentoBindingInputDe(binding: AtendimentoBinding): AtendimentoBindingInput {
  return {
    chatId: binding.chatId,
    agentId: binding.agentId,
    enabled: binding.enabled,
    mode: binding.mode,
    ritmo: binding.ritmo,
    delayMinSeconds: binding.delayMinSeconds,
    delayMaxSeconds: binding.delayMaxSeconds,
    typing: binding.typing,
    identify: binding.identify,
    about: binding.about,
    hours: binding.hours ? { ...binding.hours, days: [...binding.hours.days] } : null,
    maxPerHour: binding.maxPerHour,
    pauseOnMyReplyMinutes: binding.pauseOnMyReplyMinutes,
    media: binding.media,
  }
}

// Contrato 150: os limites da mídia que o atendimento lê (opção `media` da conversa).
/**
 * Áudio de até 5 minutos; sem a duração informada, até 5 MB declarados. Os bytes baixados também têm o teto de 5 MB,
 * conferido antes de ir à AssemblyAI (a duração declarada vem de quem mandou).
 */
export const ATENDIMENTO_MEDIA_AUDIO_MAX_SECONDS = 300
export const ATENDIMENTO_MEDIA_AUDIO_MAX_BYTES = 5 * 1024 * 1024
export const ATENDIMENTO_MEDIA_IMAGE_MAX_BYTES = 10 * 1024 * 1024
/** Mídias pendentes numa resposta só; acima disso, a conversa passa para o dono. */
export const ATENDIMENTO_MEDIA_MAX_PER_REPLY = 3

export interface AtendimentoState {
  agents: AtendimentoAgent[]
  bindings: AtendimentoBinding[]
  /** "Pausar todos os atendimentos". */
  pausedAll: boolean
  /** Aceite do aviso de risco, exigido antes do primeiro atendimento automático. */
  riskAcceptedAt: string | null
}

/**
 * Contrato 220: `sent-part` guarda o id de cada mensagem curta depois da primeira numa resposta dividida, só para o
 * balão dela levar a marca do agente. Não é resposta: não conta em limite nem em total e não vira linha na tela.
 */
export const ATENDIMENTO_LOG_ACTIONS = ['sent', 'drafted', 'draft-sent', 'draft-discarded', 'handed-off', 'paused', 'cancelled', 'rate-limited', 'out-of-hours', 'failed', 'resumed', 'sent-part'] as const
export type AtendimentoLogAction = (typeof ATENDIMENTO_LOG_ACTIONS)[number]

/**
 * Contrato 204 (D10): por que a resposta automática não saiu e a conversa passou para a pessoa. `rate-limited` leva
 * `conversa-hora`, `geral-hora` ou `dia`; `out-of-hours` leva `silencio`. Linha antiga, sem motivo, abre igual.
 */
export const ATENDIMENTO_MOTIVOS = ['conversa-hora', 'geral-hora', 'dia', 'silencio'] as const
export type AtendimentoMotivo = (typeof ATENDIMENTO_MOTIVOS)[number]

/** O detalhe da linha no histórico. */
export const ATENDIMENTO_MOTIVO_DETALHE: Readonly<Record<AtendimentoMotivo, string>> = Object.freeze({
  'conversa-hora': 'Limite da conversa na hora: passei a conversa para você',
  'geral-hora': 'Limite geral da hora: passei a conversa para você',
  dia: 'Limite do dia atingido: passei a conversa para você',
  silencio: 'Horário de silêncio: passei a conversa para você',
})

/** O início da notificação: `${aviso}. ${agente} passou a conversa com ${nome} para você.`. */
export const ATENDIMENTO_MOTIVO_AVISO: Readonly<Record<AtendimentoMotivo, string>> = Object.freeze({
  'conversa-hora': 'Limite da conversa na hora atingido',
  'geral-hora': 'Limite geral da hora atingido',
  dia: 'Limite do dia atingido',
  silencio: 'Horário de silêncio',
})

/** Uma linha do histórico. Sem texto de mensagem. */
export interface AtendimentoLogEntry {
  at: string
  chatId: string
  agentId: string
  action: AtendimentoLogAction
  messageId?: string
  reason?: string
  /** Contrato 204: o motivo do limite ou do silêncio. */
  motivo?: AtendimentoMotivo
}

/**
 * `invalid`: pedido fora do formato ou dos limites; `name-taken`: outro agente com o mesmo nome; `not-found`: o agente
 * ou o atendimento pedido não existe; `agent-not-found`: o atendimento aponta para agente inexistente;
 * `group-not-allowed`: conversa de grupo; `risk-required`: atendimento automático ligado sem o aceite do risco.
 */
export const ATENDIMENTO_ERRORS = ['invalid', 'name-taken', 'not-found', 'agent-not-found', 'group-not-allowed', 'risk-required'] as const
export type AtendimentoError = (typeof ATENDIMENTO_ERRORS)[number]

export type AtendimentoFailure = { ok: false; error: AtendimentoError }
/** Toda mutação devolve o estado inteiro depois de gravar. */
export type AtendimentoResult = { ok: true; state: AtendimentoState } | AtendimentoFailure
export type AtendimentoAgentSaveResult = { ok: true; agent: AtendimentoAgent; state: AtendimentoState } | AtendimentoFailure
export type AtendimentoBindingSaveResult = { ok: true; binding: AtendimentoBinding; state: AtendimentoState } | AtendimentoFailure
export type AtendimentoLogListResult = { ok: true; entries: AtendimentoLogEntry[] } | AtendimentoFailure

/** Pedido de `scribe:atendimento-log-list`: `limit` padrão 200, até 1.000; `chatId` filtra. */
export interface AtendimentoLogListRequest {
  limit?: number
  chatId?: string
}

// Contrato 227: o registro de cada atendimento (uma sequência de mensagens de um contato numa conversa com agente) em
// `atendimentos.jsonl`, separado do histórico de eventos. Atualizar um atendimento é acrescentar uma linha com o mesmo
// `id`; a mais recente vale. Nenhum texto de mensagem entra no registro.

export const ATENDIMENTOS_FILE = 'atendimentos.jsonl'
/** Os atendimentos mais recentes que ficam no arquivo. */
export const ATENDIMENTOS_MAX = 5000
export const ATENDIMENTOS_LIST_DEFAULT = 200
export const ATENDIMENTOS_LIST_MAX = 1000
export const ATENDIMENTO_TEMA_MAX = 60

export const ATENDIMENTO_DESFECHOS = ['respondeu', 'propos', 'passou', 'nao-respondeu', 'cancelou', 'falhou'] as const
export type AtendimentoDesfecho = (typeof ATENDIMENTO_DESFECHOS)[number]

/** Por que o atendimento com desfecho `nao-respondeu` não teve resposta. */
export const ATENDIMENTO_SEM_RESPOSTA = ['dono-respondeu', 'pausada', 'desligado', 'pausa-geral', 'fora-do-horario', 'limite', 'antes-de-ligar', 'antiga'] as const
export type AtendimentoSemResposta = (typeof ATENDIMENTO_SEM_RESPOSTA)[number]

export const ATENDIMENTOS_PERIODOS = ['hoje', '7d', '30d', 'tudo'] as const
export type AtendimentosPeriodo = (typeof ATENDIMENTOS_PERIODOS)[number]

export interface Atendimento {
  /** O id da primeira mensagem do contato na sequência. */
  id: string
  chatId: string
  agentId: string
  desfecho: AtendimentoDesfecho
  /** A hora da primeira mensagem do contato (ISO). */
  chegouEm: string
  /** Inteiro, a partir de 1. */
  mensagens: number
  /** A hora em que esta linha foi gravada (ISO). */
  registradoEm: string
  /** A saída da primeira parte da resposta (ISO). */
  respondidoEm?: string | undefined
  /** A primeira mensagem que saiu na conversa depois de um "não respondeu" (ISO). */
  encerradoEm?: string | undefined
  /** Só com o desfecho `nao-respondeu`. */
  semResposta?: AtendimentoSemResposta | undefined
  /** O fim da pausa (ISO), para `dono-respondeu` e `pausada`. */
  ate?: string | undefined
  /** Para `limite` e `fora-do-horario`. */
  limite?: AtendimentoMotivo | undefined
  /** Até `ATENDIMENTO_TEMA_MAX`. */
  tema?: string | undefined
  /** Até `ATENDIMENTO_REASON_MAX`, numa linha. */
  detalhe?: string | undefined
  /** Só com o desfecho `propos`. */
  proposta?: 'enviada' | 'descartada' | undefined
  /** Só com o desfecho `respondeu`. */
  cortado?: 'dono' | 'contato' | undefined
}

export type AtendimentoListado = Atendimento & { antigo?: true; abrirEm?: string }

export interface AtendimentosListRequest {
  chatId?: string
  agentId?: string
  desfecho?: AtendimentoDesfecho
  periodo?: AtendimentosPeriodo
  limit?: number
}

export interface AtendimentosTotais {
  chegaram: number
  respondidos: number
  naoRespondidos: number
  esperaMediaMs: number | null
}

export type AtendimentosListResult = { ok: true; atendimentos: AtendimentoListado[]; total: number; totais: AtendimentosTotais } | AtendimentoFailure

// Contrato 141: o serviço que liga as mensagens ao agente. O estado de cada conversa em memória (a resposta agendada,
// a proposta do modo rascunho, a passagem para o dono) não vai para o disco e se perde ao fechar o app.

/** A proposta do modo rascunho: uma por conversa, a nova substitui a anterior. */
export interface AtendimentoDraft {
  text: string
  at: string
  agentId: string
}

/** O que o serviço sabe agora de uma conversa com atendimento. */
export interface AtendimentoRuntimeEntry {
  /** Hora agendada da resposta (ISO), ou `null` sem pendência. */
  dueAt: string | null
  draft: AtendimentoDraft | null
  /** Quando o agente passou a conversa para o dono (ou falhou); zera quando o dono responde. */
  handedOffAt: string | null
  /** Contrato 227: a sequência de mensagens do contato que ainda espera resposta (desde a primeira, ISO). */
  aguardando?: { desde: string; mensagens: number }
}

/** `scribe:atendimento-runtime`: por `chatId`. */
export type AtendimentoRuntime = Record<string, AtendimentoRuntimeEntry>

/**
 * A decisão do agente: responder com um texto ou passar a conversa para o dono. Contrato 227: `tema`, quando vier, é o
 * assunto da conversa em poucas palavras (até `ATENDIMENTO_TEMA_MAX`).
 */
export type AtendimentoDecision = { acao: 'responder'; texto: string; tema?: string } | { acao: 'passar'; motivo: string; tema?: string }

/** Mensagem de exemplo do "Testar agente". */
export const ATENDIMENTO_TEST_MESSAGE_MAX = 2000

/** `scribe:atendimento-agent-test`: os campos do formulário do agente, o "Quem é esta pessoa" e uma mensagem de exemplo. */
export interface AtendimentoAgentTestRequest {
  agent: Omit<AtendimentoAgentInput, 'id'> & { id?: string | null }
  about: string
  message: string
}

export type AtendimentoAgentTestResult = { ok: true; decision: AtendimentoDecision } | { ok: false; error: 'invalid' | 'failed' }

/** `scribe:atendimento-draft-send`: o texto da proposta (pode ter sido editado), com o token de clique do preload. */
export interface AtendimentoDraftSendRequest {
  chatId: string
  text: string
  clickToken: string
}

/** Como o `scribe:whatsapp-send`; `no-draft`: a conversa não tem proposta. */
export type AtendimentoDraftSendResult = { ok: true; id: string } | { ok: false; error: 'click' | 'state' | 'invalid' | 'failed' | 'no-draft' }

export type AtendimentoDraftDiscardResult = { ok: true } | { ok: false; error: 'invalid' | 'not-found' }

/** Conversa de grupo. */
export const isGroupChat = (chatId: string): boolean => chatId.endsWith(ATENDIMENTO_GROUP_SUFFIX)

// Contrato 140; passou do `scheduler.ts` para cá no 143 (o selo da conversa, no renderer, também usa).

/** "HH:MM" em minutos desde a meia-noite. */
const minutesOf = (time: string): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))

/**
 * Dentro do horário, na hora local de `at`. `null` é sempre. Fim exclusivo. Faixa com `end` antes de `start` cruza a
 * meia-noite e pertence ao dia em que começou. `start` igual a `end` vale o dia inteiro a partir de `start`.
 */
export function isWithinHours(hours: AtendimentoHours | null, at: Date): boolean {
  if (!hours) return true
  const day = at.getDay()
  const minute = at.getHours() * 60 + at.getMinutes()
  const start = minutesOf(hours.start)
  const end = minutesOf(hours.end)
  if (start < end) return hours.days.includes(day) && minute >= start && minute < end
  const previous = (day + 6) % 7
  return (hours.days.includes(day) && minute >= start) || (hours.days.includes(previous) && minute < end)
}
