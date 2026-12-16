// Serviço do atendimento no WhatsApp (contrato 141): liga as peças. Cada mensagem nova passa por aqui; o agendador
// (contrato 140) decide quando responder, o motor (contrato 139) decide o quê, e no modo automático o envio sai pela
// prova do agente (`AgentSendProof`), a única exceção ao "nenhuma IA envia" (decisão do dono em 23/11/2026, só para as
// conversas marcadas). No modo rascunho a proposta fica em memória até a pessoa clicar em "Enviar" (o caminho de clique
// de sempre) ou descartar. Resposta minha na conversa cancela o que estava pendente e pausa o atendimento dela.
//
// Continua recebendo, agendando e respondendo com o app bloqueado (decisão do dono, ao contrário do email agendado); só
// o aviso às janelas espera o desbloqueio. A notificação da passagem nunca leva texto de mensagem nem o motivo, e
// bloqueada não leva o nome do contato no título. Relógio, temporizador, sorteio, motor e WhatsApp chegam injetados.
// Logs nunca levam texto de mensagem, de resposta nem das regras do agente. Sem Electron.
//
// Contrato 150: com a opção "Ler imagens e áudios desta pessoa" e a função de mídia das Configurações ligadas (as duas
// lidas na hora da resposta), o serviço prepara a mídia pendente antes de chamar o motor: transcreve o áudio (a
// transcrição guardada vale) e baixa a imagem, com o tipo decidido pelos bytes. Vídeo, documento, figurinha, mídia acima
// dos limites, mais de 3 mídias, falha de download ou de transcrição: a conversa passa para o dono, sem chamar o modelo.
// Nada disso vai para log nem para o histórico (só o motivo curto); a imagem fica só na memória desta resposta.
//
// Contrato 204 (ritmo humano, D6 a D10 do plan `whatsapp-ritmo`): no "Responder sozinho", depois de o motor decidir, a
// resposta marca como lidas as mensagens que entraram nela (com `markRead`), "lê" por alguns segundos, divide-se em até
// 3 partes e cada parte tem o "digitando…" proporcional (a espera acontece mesmo com o "digitando…" desligado, só sem a
// presença), uma prova nova e a pausa entre partes. A pessoa escrevendo no meio corta o resto; resposta minha também, e
// pausa. Os limites por hora e por dia (semeados do histórico) e o horário de silêncio são conferidos na chegada e de
// novo antes da primeira parte; barrada, a conversa passa para a pessoa com o motivo e uma notificação por conversa e
// motivo a cada hora. O ritmo é lido das Configurações a cada mensagem e a cada passo, sempre por `ritmoEfetivo`.
//
// Contrato 233: com o acompanhamento (contrato 231) injetado, o serviço o avisa de cada chegada, resposta, proposta,
// passagem, falha, cancelamento, barreira, pulo, saída minha e ligação. Os avisos nunca são esperados, nunca lançam para
// cá e nada do que o serviço decide depende deles; sem o acompanhamento, o serviço é o de antes. Nenhum leva texto.
import {
  ATENDIMENTO_BINDING_DEFAULTS,
  ATENDIMENTO_MEDIA_AUDIO_MAX_SECONDS,
  ATENDIMENTO_MEDIA_AUDIO_MAX_BYTES,
  ATENDIMENTO_MEDIA_IMAGE_MAX_BYTES,
  ATENDIMENTO_MEDIA_MAX_PER_REPLY,
  ATENDIMENTO_MOTIVO_AVISO,
  ATENDIMENTO_REASON_MAX,
  isGroupChat,
  isWithinHours,
  type AtendimentoAgent,
  type AtendimentoAgentTestResult,
  type AtendimentoBinding,
  type AtendimentoDraft,
  type AtendimentoDraftDiscardResult,
  type AtendimentoDraftSendResult,
  type AtendimentoLogAction,
  type AtendimentoMotivo,
  type AtendimentoResult,
  type AtendimentoRuntime,
  type AtendimentoSemResposta,
  type AtendimentoState,
} from '../../../shared/atendimento'
import { atendimentoAgentTestRequestSchema, atendimentoChatRequestSchema, atendimentoDraftSendRequestSchema } from '../../../shared/atendimento-schema'
import type { WhatsAppMediaResult, WhatsAppMessage, WhatsAppSendRequest, WhatsAppSendResult, WhatsAppTranscribeResult } from '../../../shared/whatsapp'
import { isQuietAt, RITMO_DELAY_MAX_SECONDS, RITMO_DELAY_MIN_SECONDS, ritmoEfetivo, WHATSAPP_RITMO_DEFAULTS, type WhatsAppRitmoSettings } from '../../../shared/whatsapp-ritmo'
import type { OneShotImage } from '../../acp/summary'
import { sniffMedia } from '../../chat/media-files'
import { oneLine, savedTranscripts, TRANSCRIPT_LINE_MAX } from '../export'
import type { AgentSendAuthority, AgentSendProof } from '../send-guard'
import type { createAcompanhamento } from './acompanhamento'
import type { AtendimentoLog } from './log'
import { mediaHandoffReason, type ReplyInput, type ReplyMessage, type ReplyOutcome } from './reply'
import { gapMs, LIMIT_NOTICE_INTERVAL_MS, readDelayMs, splitReply, TYPING_REFRESH_MS, typingMs } from './ritmo'
import { createAtendimentoScheduler, type AtendimentoScheduler, type IncomingResult, type SchedulerDeps } from './scheduler'
import type { AtendimentoStore } from './store'

/** Mensagens da conversa no pedido ao motor. */
export const HISTORY_MAX = 50
/** Mensagem mais velha que isto (ou de antes do serviço começar) não gera resposta: reconexão do SSE. */
export const INCOMING_MAX_AGE_MS = 5 * 60_000
/** "Fora do horário" e os limites no histórico: no máximo uma linha por conversa (e motivo) neste intervalo. */
export const SKIP_LOG_INTERVAL_MS = 10 * 60_000
/** Ids das mensagens que o próprio atendimento enviou, guardados para reconhecer o eco. */
const SENT_IDS_MAX = 500
/** N5: a linha `cancelled` quando a pessoa escreve entre as partes da resposta. */
export const CUT_BY_CONTACT_REASON = 'a pessoa escreveu no meio; o resto da resposta não saiu'
/** Contrato 233: a mensagem do contato barrada pela idade vira o aviso "antiga" se tiver no máximo isto. */
export const ANTIGA_MAX_AGE_MS = 7 * 24 * 60 * 60_000

/** O acompanhamento dos atendimentos (contrato 231). */
type Acompanhamento = ReturnType<typeof createAcompanhamento>

/** Contrato 233: o barramento do limite ou do silêncio como o acompanhamento o descreve. */
const barradoPor = (motivo: AtendimentoMotivo): { motivo: 'limite' | 'fora-do-horario'; limite: AtendimentoMotivo } => ({ motivo: motivo === 'silencio' ? 'fora-do-horario' : 'limite', limite: motivo })

/** O que o serviço usa do WhatsApp; no app, o serviço do contrato 24. */
export interface AtendimentoWhatsApp {
  /** As últimas `max` mensagens da conversa, em ordem cronológica. */
  lastMessages(chatId: string, max: number): Promise<WhatsAppMessage[]>
  /** Envio do agente, só com a prova dele. */
  agentSend(proof: AgentSendProof, chatId: string, text: string): Promise<WhatsAppSendResult>
  /** "Digitando…" do agente. */
  agentPresence(chatId: string, state: 'composing' | 'paused'): Promise<boolean>
  /** Contrato 204: marca como lidas as mensagens que entraram na resposta (`agentMarkRead` do contrato 203). */
  agentMarkRead?(chatId: string, messageIds: readonly string[]): Promise<boolean>
  /**
   * O envio com o token de clique (o mesmo do `scribe:whatsapp-send`), para a proposta do modo rascunho. `onText` recebe
   * o texto que vai sair de fato (o corrigido, com "Corrigir ao enviar"), antes do envio.
   */
  clickSend(senderId: number, request: WhatsAppSendRequest, onText?: (text: string) => void): Promise<WhatsAppSendResult>
  /** O nome da conta conectada, quando o app sabe. */
  ownerName(): string | null
  /** Contrato 147: a transcrição já guardada de um áudio (sem rede). Não muda a regra: áudio pendente passa para o dono. */
  transcript?(chatId: string, messageId: string): Promise<string | null>
  /** Contrato 150: os bytes de uma mídia (o `media()` do serviço do WhatsApp). Só com a opção de mídia da conversa. */
  media?(chatId: string, messageId: string): Promise<WhatsAppMediaResult>
  /**
   * Contrato 150: a transcrição do áudio: a guardada, ou baixado, transcrito e guardado. Só com a opção de mídia. Acima de
   * `maxBytes` baixados, `too-big` sem ir à AssemblyAI.
   */
  transcribe?(chatId: string, messageId: string, maxBytes: number): Promise<WhatsAppTranscribeResult>
}

/** A notificação de passagem, pelo mesmo mecanismo das do WhatsApp; o clique abre a conversa. */
export interface AtendimentoNotice {
  chatId: string
  title: string
  body: string
}

export interface AtendimentoServiceDeps {
  store: Pick<AtendimentoStore, 'state' | 'setPausedUntil'>
  history: Pick<AtendimentoLog, 'append' | 'read'>
  whatsapp: AtendimentoWhatsApp
  /** A autoridade criada na montagem do app; só este serviço recebe. */
  authority: AgentSendAuthority
  /** O motor do contrato 139 (`generateReply` com o `claude` encontrado). Nunca deveria lançar; se lançar, é falha. */
  reply: (input: ReplyInput, signal: AbortSignal) => Promise<ReplyOutcome>
  notify: (notice: AtendimentoNotice) => void
  appName: () => string
  locked: () => boolean
  /** Aviso às janelas (`scribe:atendimento-changed`); o serviço só chama com o app desbloqueado. */
  changed: (chatId: string) => void
  now?: () => number
  setTimer?: (fn: () => void, ms: number) => unknown
  clearTimer?: (handle: unknown) => void
  random?: () => number
  createScheduler?: (deps: SchedulerDeps) => AtendimentoScheduler
  /**
   * Contrato 202 (D13): repassado ao agendador; `ATENDIMENTO_SMOKE_TIME_SCALE` só no smoke. Contrato 204: vale também
   * para a leitura, o "digitando…", o reforço dele e a pausa entre partes; nunca para as janelas dos limites, o intervalo
   * da notificação nem a pausa quando eu respondo.
   */
  timeScale?: number
  /** Contrato 204: o ritmo das Configurações, lido a cada mensagem e a cada passo; se falhar, vale o padrão. */
  ritmo: () => Promise<WhatsAppRitmoSettings>
  /** Contrato 150: a função de mídia das Configurações (`assistant.media`), lida na hora. Sem ela, desligada. */
  mediaEnabled?: () => Promise<boolean>
  /** Contrato 233: o acompanhamento que grava os atendimentos; só recebe avisos. Sem ele, o serviço é o de antes. */
  acompanhamento?: ReturnType<typeof createAcompanhamento>
  log?: (message: string) => void
}

export interface AtendimentoService {
  /** Toda mensagem nova do WhatsApp (minha ou não). Nunca rejeita. */
  onMessage(message: WhatsAppMessage, chatName: string): Promise<void>
  /** Depois de salvar ou apagar um atendimento, excluir um agente ou pausar todos: descarta o que não vale mais. */
  stateChanged(state: AtendimentoState): void
  runtime(): Promise<AtendimentoRuntime>
  /**
   * Contrato 211 (D7): as conversas com uma resposta em andamento, em qualquer fase (preparo, envio de uma parte ou o
   * intervalo entre partes: a resposta em partes conta como uma só), com o agente. Só leitura.
   */
  respondendo(): { chatId: string; agentId: string }[]
  /** "Testar agente": só a decisão; nada é gravado, agendado, enviado ou notificado. */
  testAgent(request: unknown): Promise<AtendimentoAgentTestResult>
  /** Enviar a proposta pelo caminho de clique; sem clique válido, recusado e a proposta fica. */
  draftSend(senderId: number, request: unknown): Promise<AtendimentoDraftSendResult>
  /**
   * Contrato 240 (D7): o "Enviar" do cartão `whatsapp-resposta` do Assistente. O pedido vai inteiro ao envio com clique
   * (a mesma validação, o mesmo token e o mesmo resultado do `scribe:whatsapp-send`); o envio fica marcado como do
   * Assistente: o eco dele é resposta minha (cancela a resposta agendada, descarta a proposta, limpa a passagem), mas não
   * pausa o agente da conversa. Sem atendimento na conversa, é só o envio.
   */
  assistantSend(senderId: number, request: unknown): Promise<WhatsAppSendResult>
  draftDiscard(request: unknown): Promise<AtendimentoDraftDiscardResult>
  /**
   * Contrato 219: "Retomar agora" desfaz a pausa por resposta minha na conversa. Só limpa `pausedUntil`: não envia nada e
   * não responde o que chegou durante a pausa. Sem atendimento ou sem pausa, nada muda e a resposta é `ok`.
   */
  resume(request: unknown): Promise<AtendimentoResult>
  /** Saída do app: temporizadores e propostas saem; nada é enviado depois. */
  dispose(): void
}

/**
 * Contrato 240: de onde veio o envio. O do agente (e a proposta enviada com clique) volta como eco puro; o do cartão do
 * Assistente é resposta do dono que só não pausa.
 */
type SendOrigin = 'agente' | 'assistente'

/** Um envio do atendimento em andamento: os textos que podem voltar como eco, se o eco já chegou e de onde veio. */
interface Sending {
  texts: Set<string>
  echoed: boolean
  origin: SendOrigin
}

/** Uma resposta em preparo: do vencimento do atraso até o envio da última parte. */
interface Run {
  controller: AbortController
  agentId: string
  /** As mensagens ainda sem resposta. */
  pendingIds: string[]
  /**
   * Contrato 204: `preparing` até a primeira parte sair; `sending` com uma parte entregue ao serviço (não há mais como
   * cancelar essa parte); `between` depois de uma parte, esperando ou digitando a seguinte.
   */
  phase: 'preparing' | 'sending' | 'between'
  /**
   * Alguém escreveu (ou uma resposta nova começou) enquanto uma parte saía: as seguintes não saem. `contato` grava a
   * linha `cancelled` com o motivo de N5; `dono` e `nova`, sem motivo.
   */
  cut: null | 'contato' | 'dono' | 'nova'
}

const OWNER_FALLBACK = 'o dono deste WhatsApp'
const TEST_CHAT = 'teste@s.whatsapp.net'

const toReplyMessage = (message: WhatsAppMessage, transcripts: ReadonlyMap<string, string> = new Map()): ReplyMessage => {
  const transcript = transcripts.get(message.id)
  return {
    id: message.id,
    fromMe: message.fromMe,
    author: message.author,
    at: new Date(message.at).toISOString(),
    type: message.type,
    text: message.text,
    ...(transcript ? { transcript } : {}),
  }
}

/** Contrato 150: a opção de mídia foi desligada entre a preparação e o envio. */
const MEDIA_OFF_REASON = 'a leitura de imagens e áudios foi desligada'

/** O tipo de imagem que o modelo pode ver, pelos bytes; PDF e o resto não são imagem. */
const IMAGE_MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' }

/** Contrato 150: a mídia pendente preparada, ou o motivo de passar a conversa (`null`: parou no meio). */
type PreparedMedia = { ok: true; history: ReplyMessage[]; images: OneShotImage[] } | { ok: false; motivo: string } | null

/** O áudio cabe no limite: até 5 min; sem a duração, até 5 MB (sem duração nem tamanho, não cabe). */
function audioWithinLimit(message: WhatsAppMessage): boolean {
  const seconds = message.media?.seconds
  if (typeof seconds === 'number' && Number.isFinite(seconds) && seconds >= 0) return seconds <= ATENDIMENTO_MEDIA_AUDIO_MAX_SECONDS
  const size = message.media?.size
  return typeof size === 'number' && Number.isFinite(size) && size >= 0 && size <= ATENDIMENTO_MEDIA_AUDIO_MAX_BYTES
}

export function createAtendimentoService(deps: AtendimentoServiceDeps): AtendimentoService {
  const now = deps.now ?? Date.now
  const setTimer = deps.setTimer ?? ((fn: () => void, ms: number): unknown => setTimeout(fn, ms))
  const clearTimer = deps.clearTimer ?? ((handle: unknown): void => clearTimeout(handle as ReturnType<typeof setTimeout>))
  const log = deps.log ?? (() => undefined)
  const random = deps.random ?? Math.random
  const startedAt = now()
  /** D13: só as esperas da sequência passam pela escala do smoke. */
  const scaled = (ms: number): number => Math.round(ms * (deps.timeScale ?? 1))
  let disposed = false

  /** Quem é o agente da pendência de cada conversa (para a linha `cancelled`). */
  const pendingAgent = new Map<string, string>()
  const runs = new Map<string, Run>()
  const drafts = new Map<string, AtendimentoDraft>()
  /** Contrato 221 (D1): a passagem guarda o agente que passou; vale só enquanto a conversa continua com ele. */
  const handedOff = new Map<string, { at: string; agentId: string }>()
  /** O nome da conversa visto na última mensagem dela. */
  const names = new Map<string, string>()
  /**
   * Envios do atendimento em andamento por conversa, com os textos que podem voltar como eco. Antes do retorno, só é eco a
   * mensagem minha com um desses textos, e cada envio aceita um eco só; qualquer outra é resposta do dono.
   */
  const sending = new Map<string, Sending[]>()
  /** Os ids dos envios já devolvidos, com a origem de cada um (contrato 240). */
  const sentIds = new Map<string, SendOrigin>()
  /** A última linha de "fora do horário" ou de limite, por conversa (e motivo, quando há). */
  const lastSkipLog = new Map<string, number>()
  /** Contrato 204: a última notificação de limite ou silêncio, por conversa e motivo. */
  const lastLimitNotice = new Map<string, number>()
  /** Contrato 233: o `pausedUntil` que o `onMine` pôs neste processo, por conversa ("dono respondeu" x "pausada"). */
  const pausaDoDono = new Map<string, string>()
  /**
   * Contrato 233: o `ligadoEm` de cada vínculo no último estado visto (`null` até o primeiro), para avisar a ligação. Só
   * com o acompanhamento.
   */
  let ligados: Map<string, string | undefined> | null = null

  const iso = (at: number): string => new Date(at).toISOString()

  /**
   * Contrato 233: um aviso ao acompanhamento. Nunca esperado, e nem o lançamento nem a rejeição dele chegam ao serviço.
   */
  const avisar = (aviso: (acompanhamento: Acompanhamento) => unknown): void => {
    const acompanhamento = deps.acompanhamento
    if (!acompanhamento) return
    try {
      const resultado = aviso(acompanhamento)
      if (resultado instanceof Promise) resultado.catch(() => undefined)
    } catch {
      // O aviso nunca muda o que o serviço faz.
    }
  }

  /** Contrato 233: a sequência que espera resposta na conversa, segundo o acompanhamento; qualquer erro é "nenhuma". */
  const esperando = (chatId: string): { desde: string; mensagens: number } | undefined => {
    const acompanhamento = deps.acompanhamento
    if (!acompanhamento) return undefined
    let valor: unknown
    try {
      valor = acompanhamento.aguardando(chatId)
    } catch {
      return undefined
    }
    if (valor instanceof Promise) {
      valor.catch(() => undefined)
      return undefined
    }
    if (typeof valor !== 'object' || valor === null) return undefined
    const { desde, mensagens } = valor as { desde?: unknown; mensagens?: unknown }
    return typeof desde === 'string' && typeof mensagens === 'number' ? { desde, mensagens } : undefined
  }

  /** Contrato 233: a mensagem como o acompanhamento a vê (só id e hora). */
  const mensagemDe = (message: WhatsAppMessage): { id: string; at: number } => ({ id: message.id, at: message.at })

  /**
   * Contrato 233: por que a mensagem recusada pelo agendador fica sem resposta. Em pausa, `dono-respondeu` só se a pausa
   * em vigor é a que o `onMine` pôs neste processo; qualquer outra é `pausada`.
   */
  function puloDe(result: Exclude<IncomingResult, { status: 'scheduled' }>, binding: AtendimentoBinding): { motivo: AtendimentoSemResposta; ate?: string; limite?: AtendimentoMotivo } | null {
    switch (result.reason) {
      case 'disabled':
        return { motivo: 'desligado' }
      case 'paused-all':
        return { motivo: 'pausa-geral' }
      case 'paused': {
        const ate = binding.pausedUntil ?? undefined
        return { motivo: ate !== undefined && pausaDoDono.get(binding.chatId) === ate ? 'dono-respondeu' : 'pausada', ...(ate === undefined ? {} : { ate }) }
      }
      case 'out-of-hours':
        return { motivo: 'fora-do-horario' }
      case 'rate-limited':
        return { motivo: 'limite', limite: result.limit }
      default:
        return null
    }
  }

  /** Contrato 233: guarda o `ligadoEm` de cada vínculo do estado e devolve os vínculos ligados cujo `ligadoEm` mudou. */
  function verLigados(state: AtendimentoState): AtendimentoBinding[] {
    const anteriores = ligados
    ligados = new Map(state.bindings.map((binding) => [binding.chatId, binding.ligadoEm]))
    if (!anteriores) return []
    return state.bindings.filter((binding) => binding.enabled && binding.ligadoEm !== undefined && binding.ligadoEm !== anteriores.get(binding.chatId))
  }

  /** Contrato 233: o atendimento ligado agora; as últimas mensagens da conversa, só com id, hora e quem mandou. */
  async function avisarLigou(chatId: string, agentId: string): Promise<void> {
    if (!deps.acompanhamento) return
    try {
      const messages = (await deps.whatsapp.lastMessages(chatId, HISTORY_MAX)).slice(-HISTORY_MAX)
      if (disposed) return
      const ultimas = messages.map((message) => ({ id: message.id, at: message.at, fromMe: message.fromMe }))
      avisar((acompanhamento) => acompanhamento.ligou(chatId, agentId, ultimas))
    } catch {
      // Sem as mensagens, sem aviso.
    }
  }

  /**
   * Contrato 233: a mensagem do contato barrada pela idade. Com vínculo ligado em `ligadoEm`, posterior a ele e de no
   * máximo 7 dias, vira o aviso "antiga". Nada mais acontece com ela.
   */
  async function avisarAntiga(message: WhatsAppMessage): Promise<void> {
    try {
      const binding = (await deps.store.state()).bindings.find((known) => known.chatId === message.chatId)
      if (disposed || !binding?.ligadoEm) return
      if (!(message.at > Date.parse(binding.ligadoEm)) || now() - message.at > ANTIGA_MAX_AGE_MS) return
      avisar((acompanhamento) => acompanhamento.pulou(message.chatId, binding.agentId, mensagemDe(message), { motivo: 'antiga' }))
    } catch {
      // Sem o estado, sem aviso.
    }
  }

  /**
   * Contrato 233: a mensagem minha é eco de um envio do agente? Sem consumir nada (a mensagem barrada pela idade). O eco do
   * cartão do Assistente conta como mensagem minha (contrato 240).
   */
  const pareceEco = (message: WhatsAppMessage): boolean =>
    sentIds.get(message.id) === 'agente' || (sending.get(message.chatId)?.some((known) => known.origin === 'agente' && !known.echoed && known.texts.has(message.text.trim())) ?? false)

  const emit = (chatId: string): void => {
    if (disposed || deps.locked()) return
    deps.changed(chatId)
  }

  const append = (chatId: string, agentId: string, action: AtendimentoLogAction, extra: { messageId?: string; reason?: string; motivo?: AtendimentoMotivo } = {}): Promise<void> =>
    deps.history
      .append({
        at: iso(now()),
        chatId,
        agentId,
        action,
        ...(extra.messageId ? { messageId: extra.messageId } : {}),
        ...(extra.reason ? { reason: extra.reason.slice(0, ATENDIMENTO_REASON_MAX) } : {}),
        ...(extra.motivo ? { motivo: extra.motivo } : {}),
      })
      .then(
        (ok) => {
          if (!ok) log(`[atendimento] linha ${action} recusada pelo esquema`)
        },
        () => log(`[atendimento] não deu para gravar a linha ${action}`),
      )

  const remember = (id: string, origin: SendOrigin = 'agente'): void => {
    sentIds.set(id, origin)
    if (sentIds.size > SENT_IDS_MAX) {
      const oldest = sentIds.keys().next().value
      if (oldest !== undefined) sentIds.delete(oldest)
    }
  }

  const beginSend = (chatId: string, text: string, origin: SendOrigin = 'agente'): Sending => {
    const entry: Sending = { texts: new Set([text.trim()]), echoed: false, origin }
    sending.set(chatId, [...(sending.get(chatId) ?? []), entry])
    return entry
  }
  const endSend = (chatId: string, entry: Sending): void => {
    const left = (sending.get(chatId) ?? []).filter((known) => known !== entry)
    if (left.length > 0) sending.set(chatId, left)
    else sending.delete(chatId)
  }
  /**
   * A mensagem minha é eco de um envio do atendimento: id já conhecido, ou texto de um envio em andamento (uma vez). Devolve
   * a origem do envio (contrato 240), ou `null` quando é resposta do dono.
   */
  const echoOf = (message: WhatsAppMessage): SendOrigin | null => {
    const known = sentIds.get(message.id)
    if (known) {
      sentIds.delete(message.id)
      return known
    }
    const text = message.text.trim()
    const entry = sending.get(message.chatId)?.find((item) => !item.echoed && item.texts.has(text))
    if (!entry) return null
    entry.echoed = true
    return entry.origin
  }

  const scheduler = (deps.createScheduler ?? createAtendimentoScheduler)({
    now,
    setTimer,
    clearTimer,
    random,
    onDue: (chatId, pendingIds) => void respond(chatId, pendingIds),
    ...(deps.timeScale === undefined ? {} : { timeScale: deps.timeScale }),
  })

  /**
   * Contrato 204: semeia os contadores dos limites com as respostas já gravadas no histórico (o teto do dia não zera ao
   * reabrir o app). `onMessage` espera isto antes da primeira decisão.
   */
  const seeded: Promise<void> = deps.history
    .read()
    .then((entries) => scheduler.seed(entries.filter((entry) => entry.action === 'sent').map((entry) => ({ chatId: entry.chatId, at: Date.parse(entry.at) }))))
    .catch(() => log('[atendimento] não deu para ler o histórico para os limites'))

  /** Contrato 233: o primeiro estado visto ao iniciar não liga nada; com o acompanhamento, é lido aqui. */
  if (deps.acompanhamento)
    void deps.store.state().then(
      (state) => void (ligados ?? verLigados(state)),
      () => undefined,
    )

  /** O ritmo das Configurações agora, com os pisos e tetos de N2; se não der para ler, o padrão. */
  async function ritmoAgora(): Promise<WhatsAppRitmoSettings> {
    const settings = await deps.ritmo().catch(() => WHATSAPP_RITMO_DEFAULTS)
    return ritmoEfetivo(settings ?? WHATSAPP_RITMO_DEFAULTS)
  }

  /** O atraso da conversa: o do ritmo padrão, ou o dela preso em 5 a 7200 s (o máximo nunca abaixo do mínimo). */
  function delayOf(binding: AtendimentoBinding, settings: WhatsAppRitmoSettings): { minSeconds: number; maxSeconds: number } {
    if (binding.ritmo === 'padrao') return { minSeconds: settings.minSeconds, maxSeconds: settings.maxSeconds }
    const clamp = (value: number): number => (Number.isFinite(value) ? Math.min(RITMO_DELAY_MAX_SECONDS, Math.max(RITMO_DELAY_MIN_SECONDS, Math.round(value))) : RITMO_DELAY_MIN_SECONDS)
    const minSeconds = clamp(binding.delayMinSeconds)
    return { minSeconds, maxSeconds: Math.max(minSeconds, clamp(binding.delayMaxSeconds)) }
  }

  /** D8 e D9: o silêncio ou o limite que barra uma resposta automática agora, ou `null`. */
  function barrier(chatId: string, binding: AtendimentoBinding, settings: WhatsAppRitmoSettings): AtendimentoMotivo | null {
    if (isQuietAt(settings.quiet, new Date(now()))) return 'silencio'
    return scheduler.limitReason(chatId, binding.maxPerHour, { maxPerHour: settings.maxPerHour, maxPerDay: settings.maxPerDay })
  }

  /** A linha de "fora do horário" ou de limite, no máximo uma por `key` a cada `SKIP_LOG_INTERVAL_MS`. */
  function skipLog(key: string): boolean {
    const at = now()
    const previous = lastSkipLog.get(key)
    if (previous !== undefined && at - previous < SKIP_LOG_INTERVAL_MS) return false
    lastSkipLog.set(key, at)
    return true
  }

  /**
   * Contrato 204 (D10): o limite ou o silêncio barrou a resposta: a linha com o motivo, a marca de "passou para você" e a
   * notificação, no máximo uma vez por conversa e motivo a cada hora. Nunca leva trecho de mensagem nem o `reason`.
   */
  async function limitHandOff(chatId: string, agent: Pick<AtendimentoAgent, 'id' | 'name'>, motivo: AtendimentoMotivo): Promise<void> {
    const action = motivo === 'silencio' ? 'out-of-hours' : 'rate-limited'
    const logged = skipLog(`${chatId}\n${motivo}`) ? append(chatId, agent.id, action, { motivo }) : Promise.resolve()
    handedOff.set(chatId, { at: iso(now()), agentId: agent.id })
    const key = `${chatId}\n${motivo}`
    const previous = lastLimitNotice.get(key)
    if (previous === undefined || now() - previous >= LIMIT_NOTICE_INTERVAL_MS) {
      lastLimitNotice.set(key, now())
      const name = names.get(chatId)?.trim() || chatId.split('@')[0] || 'um contato'
      deps.notify({ chatId, title: deps.locked() ? deps.appName() : name, body: `${ATENDIMENTO_MOTIVO_AVISO[motivo]}. ${agent.name} passou a conversa com ${name} para você.` })
      log(`[atendimento] conversa passada para o dono (${motivo})`)
    }
    emit(chatId)
    await logged
  }

  /** Cancela a pendência e a resposta em preparo da conversa; `cancelled` no histórico se havia alguma. */
  function cancelChat(chatId: string): boolean {
    const ids = scheduler.cancel(chatId)
    const agentId = pendingAgent.get(chatId)
    pendingAgent.delete(chatId)
    const run = runs.get(chatId)
    const stopped = run && run.phase !== 'sending' ? run : undefined
    if (stopped) {
      stopped.controller.abort()
      runs.delete(chatId)
    }
    const who = agentId ?? stopped?.agentId
    if ((ids.length === 0 && !stopped) || !who) return false
    void append(chatId, who, 'cancelled')
    return true
  }

  /**
   * N5: a pessoa escreveu no meio de uma resposta dividida. Entre as partes, o resto não sai (linha `cancelled` com o
   * motivo); com uma parte saindo, ela vai e as seguintes não. Antes da primeira parte nada muda: a mensagem nova é
   * agendada e a resposta seguinte leva as duas.
   */
  function cutByContact(chatId: string): void {
    const run = runs.get(chatId)
    if (!run || run.cut) return
    if (run.phase === 'sending') {
      run.cut = 'contato'
      return
    }
    if (run.phase !== 'between') return
    run.controller.abort()
    runs.delete(chatId)
    void append(chatId, run.agentId, 'cancelled', { reason: CUT_BY_CONTACT_REASON })
    avisar((acompanhamento) => acompanhamento.cortou(chatId, 'contato'))
  }

  /** O atendimento ainda vale agora (ligado, sem pausa, agente existente), ou `null`. */
  async function current(chatId: string): Promise<{ binding: AtendimentoBinding; agent: AtendimentoAgent } | null> {
    const state = await deps.store.state()
    if (state.pausedAll) return null
    const binding = state.bindings.find((known) => known.chatId === chatId)
    if (!binding?.enabled) return null
    if (binding.pausedUntil && Date.parse(binding.pausedUntil) > now()) return null
    const agent = state.agents.find((known) => known.id === binding.agentId)
    return agent ? { binding, agent } : null
  }

  /**
   * O dia local de hoje já teve resposta (automática ou da proposta) deste agente nesta conversa? Contrato 221 (D4): a
   * resposta de outro agente, que atendia a conversa antes, não conta.
   */
  async function repliedToday(chatId: string, agentId: string): Promise<boolean> {
    const today = new Date(now()).toDateString()
    const entries = await deps.history.read().catch(() => [])
    return entries.some((entry) => entry.chatId === chatId && entry.agentId === agentId && (entry.action === 'sent' || entry.action === 'draft-sent') && new Date(entry.at).toDateString() === today)
  }

  /** O agente passou a conversa (ou falhou): histórico, notificação local e a marca no runtime. */
  function handOff(chatId: string, agent: AtendimentoAgent, action: 'handed-off' | 'failed', reason: string): void {
    void append(chatId, agent.id, action, { reason })
    handedOff.set(chatId, { at: iso(now()), agentId: agent.id })
    const name = names.get(chatId)?.trim() || chatId.split('@')[0] || 'um contato'
    const locked = deps.locked()
    // O motivo pode citar a conversa: nunca vai na notificação. Bloqueado, o título é o nome do app (como `notify.ts`).
    deps.notify({ chatId, title: locked ? deps.appName() : name, body: `${agent.name} passou a conversa com ${name} para você` })
    log(`[atendimento] conversa passada para o dono (${action})`)
    emit(chatId)
  }

  /**
   * Contrato 233: o `handOff` com o aviso ao acompanhamento antes (para o aviso às janelas já sair sem o "esperando"):
   * `passou` com o motivo (e o tema, quando veio do modelo) ou `falhou` com o motivo.
   */
  function handOffAvisado(chatId: string, agent: AtendimentoAgent, action: 'handed-off' | 'failed', reason: string, tema?: string): void {
    avisar((acompanhamento) => (action === 'handed-off' ? acompanhamento.passou(chatId, { detalhe: reason, ...(tema === undefined ? {} : { tema }) }) : acompanhamento.falhou(chatId, { detalhe: reason })))
    handOff(chatId, agent, action, reason)
  }

  /**
   * Contrato 150: a mídia pendente, preparada antes do motor. Primeiro tudo o que dá para recusar sem baixar nada (tipo,
   * quantidade, limites declarados); depois, uma a uma, a transcrição do áudio e o download da imagem.
   */
  async function prepareMedia(chatId: string, messages: WhatsAppMessage[], history: ReplyMessage[], pendingIds: readonly string[], signal: AbortSignal): Promise<PreparedMedia> {
    const pending = new Set(pendingIds)
    const media = messages.filter((message) => pending.has(message.id) && message.type !== 'text')
    for (const message of media) {
      if (message.type !== 'audio' && message.type !== 'image') return { ok: false, motivo: mediaHandoffReason(message.type) ?? 'chegou uma mensagem que não é texto' }
    }
    if (media.length > ATENDIMENTO_MEDIA_MAX_PER_REPLY) return { ok: false, motivo: `chegaram mais de ${ATENDIMENTO_MEDIA_MAX_PER_REPLY} mídias de uma vez` }
    for (const message of media) {
      if (message.type === 'audio' && !audioWithinLimit(message)) return { ok: false, motivo: 'chegou um áudio longo demais' }
      const size = message.media?.size
      if (message.type === 'image' && typeof size === 'number' && size > ATENDIMENTO_MEDIA_IMAGE_MAX_BYTES) return { ok: false, motivo: 'chegou uma imagem acima de 10 MB' }
    }
    const transcripts = new Map<string, string>()
    const imageOf = new Map<string, number>()
    const images: OneShotImage[] = []
    for (const message of media) {
      if (signal.aborted) return null
      if (message.type === 'audio') {
        const saved = history.find((known) => known.id === message.id)?.transcript?.trim()
        let text = saved
        if (!text) {
          const result = deps.whatsapp.transcribe ? await deps.whatsapp.transcribe(chatId, message.id, ATENDIMENTO_MEDIA_AUDIO_MAX_BYTES).catch((): WhatsAppTranscribeResult => ({ ok: false, error: 'failed' })) : null
          if (result && !result.ok && result.error === 'too-big') return { ok: false, motivo: 'chegou um áudio longo demais' }
          if (!result?.ok || !result.text.trim()) return { ok: false, motivo: 'não deu para transcrever o áudio' }
          text = result.text
          transcripts.set(message.id, text)
        }
        // A linha do áudio é cortada em 2.000 caracteres: o agente não responde tendo lido só o começo.
        if (oneLine(text).length > TRANSCRIPT_LINE_MAX) return { ok: false, motivo: 'chegou um áudio longo demais' }
        continue
      }
      const result = deps.whatsapp.media ? await deps.whatsapp.media(chatId, message.id).catch((): WhatsAppMediaResult => ({ ok: false, error: 'unavailable' })) : null
      if (!result?.ok) return { ok: false, motivo: 'não deu para baixar a imagem' }
      if (result.bytes.byteLength > ATENDIMENTO_MEDIA_IMAGE_MAX_BYTES) return { ok: false, motivo: 'chegou uma imagem acima de 10 MB' }
      // O tipo sai dos bytes, nunca do que quem mandou declarou.
      const kind = sniffMedia(result.bytes)
      const mime = kind ? IMAGE_MIME[kind] : undefined
      if (!mime) return { ok: false, motivo: 'chegou um arquivo que não é imagem' }
      images.push({ mime, data: Buffer.from(result.bytes.buffer, result.bytes.byteOffset, result.bytes.byteLength) })
      imageOf.set(message.id, images.length)
    }
    if (signal.aborted) return null
    return {
      ok: true,
      images,
      history: history.map((message) => {
        const transcript = transcripts.get(message.id)
        const image = imageOf.get(message.id)
        return { ...message, ...(transcript ? { transcript } : {}), ...(image !== undefined ? { image } : {}) }
      }),
    }
  }

  /** Contrato 150: a opção da conversa e a função de mídia das Configurações, lidas agora. */
  async function mediaOn(binding: AtendimentoBinding): Promise<boolean> {
    if (!binding.media || !deps.mediaEnabled) return false
    return deps.mediaEnabled().catch(() => false)
  }

  function wait(ms: number, signal: AbortSignal): Promise<void> {
    return new Promise((resolve) => {
      if (signal.aborted) {
        resolve()
        return
      }
      const onAbort = (): void => {
        clearTimer(handle)
        resolve()
      }
      const handle = setTimer(() => {
        signal.removeEventListener('abort', onAbort)
        resolve()
      }, ms)
      signal.addEventListener('abort', onAbort, { once: true })
    })
  }

  /**
   * D5 e D6: o "digitando…" de uma parte. Ligado, `composing` no começo e a cada 10 s (na escala) e `paused` no fim;
   * desligado, a mesma espera sem presença nenhuma.
   */
  async function typing(chatId: string, on: boolean, total: number, signal: AbortSignal): Promise<void> {
    if (!on) return wait(total, signal)
    const refresh = scaled(TYPING_REFRESH_MS)
    await deps.whatsapp.agentPresence(chatId, 'composing').catch(() => false)
    let elapsed = 0
    while (refresh > 0 && elapsed + refresh < total && !signal.aborted && !disposed) {
      await wait(refresh, signal)
      if (signal.aborted || disposed) break
      elapsed += refresh
      await deps.whatsapp.agentPresence(chatId, 'composing').catch(() => false)
    }
    if (!signal.aborted && !disposed) await wait(total - elapsed, signal)
    await deps.whatsapp.agentPresence(chatId, 'paused').catch(() => false)
  }

  async function respond(chatId: string, pendingIds: string[]): Promise<void> {
    if (disposed) return
    // Uma resposta ainda em preparo nesta conversa (o motor pensando) dá lugar a esta, que leva as pendentes dela.
    const previous = runs.get(chatId)
    const carried = previous?.phase === 'preparing' ? previous.pendingIds.filter((id) => !pendingIds.includes(id)) : []
    if (previous && previous.phase !== 'sending') previous.controller.abort()
    // A anterior com uma parte saindo: essa parte termina, as seguintes não saem (a execução sai do mapa `runs` e nada
    // mais a alcançaria).
    if (previous?.phase === 'sending') previous.cut ??= 'nova'
    const run: Run = { controller: new AbortController(), agentId: pendingAgent.get(chatId) ?? previous?.agentId ?? '', pendingIds: [...carried, ...pendingIds], phase: 'preparing', cut: null }
    pendingAgent.delete(chatId)
    runs.set(chatId, run)
    const { signal } = run.controller
    const stopped = (): boolean => disposed || signal.aborted
    emit(chatId)
    try {
      const ready = await current(chatId)
      if (stopped()) return
      if (!ready) {
        if (run.agentId) void append(chatId, run.agentId, 'cancelled')
        avisar((acompanhamento) => acompanhamento.cancelou(chatId))
        return
      }
      const { agent, binding } = ready
      run.agentId = agent.id
      let history: ReplyMessage[]
      let messages: WhatsAppMessage[]
      try {
        messages = (await deps.whatsapp.lastMessages(chatId, HISTORY_MAX)).slice(-HISTORY_MAX)
        const transcript = deps.whatsapp.transcript?.bind(deps.whatsapp)
        const transcripts = await savedTranscripts(messages, transcript ? { get: transcript } : undefined)
        history = messages.map((message) => toReplyMessage(message, transcripts))
      } catch {
        if (!stopped()) handOffAvisado(chatId, agent, 'failed', 'não deu para ler a conversa')
        return
      }
      const firstReplyToday = !(await repliedToday(chatId, agent.id))
      if (stopped()) return
      // Contrato 150: mídia pendente com a opção da conversa e a função de mídia ligadas é preparada aqui; desligada, o
      // motor passa a conversa como sempre, sem download nem transcrição.
      let media: { images: OneShotImage[] } | null = null
      const pendingSet = new Set(run.pendingIds)
      if (binding.media && messages.some((message) => pendingSet.has(message.id) && message.type !== 'text') && (await mediaOn(binding))) {
        if (stopped()) return
        let prepared: PreparedMedia
        try {
          prepared = await prepareMedia(chatId, messages, history, run.pendingIds, signal)
        } catch {
          if (!stopped()) handOffAvisado(chatId, agent, 'handed-off', 'não deu para preparar a mídia')
          return
        }
        if (stopped() || !prepared) return
        if (!prepared.ok) return handOffAvisado(chatId, agent, 'handed-off', prepared.motivo)
        history = prepared.history
        media = { images: prepared.images }
      }
      const contactName = names.get(chatId) ?? chatId.split('@')[0] ?? ''
      const input: ReplyInput = {
        agent,
        binding,
        ownerName: deps.whatsapp.ownerName()?.trim() || OWNER_FALLBACK,
        contactName,
        history,
        pendingIds: run.pendingIds,
        firstReplyToday,
        ...(media ? { media: true, images: media.images } : {}),
      }
      const outcome = await deps.reply(input, signal).catch((): ReplyOutcome => ({ acao: 'falhou', motivo: 'a chamada ao Claude falhou' }))
      if (stopped()) return
      if (outcome.acao === 'passar') return handOffAvisado(chatId, agent, 'handed-off', outcome.motivo, outcome.tema)
      if (outcome.acao === 'falhou') return handOffAvisado(chatId, agent, 'failed', outcome.motivo)
      const { tema } = outcome

      // O modo pode ter mudado enquanto o motor pensava: vale o de agora.
      const latest = await current(chatId)
      if (stopped()) return
      if (!latest) {
        avisar((acompanhamento) => acompanhamento.cancelou(chatId))
        return void append(chatId, agent.id, 'cancelled')
      }
      // Contrato 150: a leitura de mídia desligada enquanto o motor pensava: a resposta que a usou não sai.
      if (media && !(await mediaOn(latest.binding))) return stopped() ? undefined : handOffAvisado(chatId, latest.agent, 'handed-off', MEDIA_OFF_REASON)
      if (latest.binding.mode === 'draft') {
        drafts.set(chatId, { text: outcome.texto, at: iso(now()), agentId: latest.agent.id })
        avisar((acompanhamento) => acompanhamento.propos(chatId, tema === undefined ? {} : { tema }))
        void append(chatId, latest.agent.id, 'drafted')
        log('[atendimento] proposta pronta')
        emit(chatId)
        return
      }
      // D6, passo 1: o silêncio e os limites de novo (o atraso pode ter terminado dentro do silêncio).
      const settings = await ritmoAgora()
      if (stopped()) return
      const barred = barrier(chatId, latest.binding, settings)
      if (barred) {
        avisar((acompanhamento) => acompanhamento.barrou(chatId, barradoPor(barred)))
        return await limitHandOff(chatId, latest.agent, barred)
      }
      // Passos 2 e 3: lida (só as mensagens que entraram na resposta) e a leitura; sem `markRead`, nenhuma das duas.
      if (settings.markRead) {
        await deps.whatsapp.agentMarkRead?.(chatId, run.pendingIds).catch(() => false)
        const pending = new Set(run.pendingIds)
        const read = history.filter((message) => pending.has(message.id)).reduce((total, message) => total + Array.from(message.text).length + Array.from(message.transcript ?? '').length, 0)
        await wait(scaled(readDelayMs(read)), signal)
        if (stopped()) return
      }
      // Passos 4 a 6: as partes, cada uma com o "digitando…", a releitura, a prova dela e a pausa antes da seguinte.
      const parts = splitReply(outcome.texto, { split: settings.split })
      /** O "digitando…" segue a conversa como ela está na última releitura. */
      let typingOn = latest.binding.typing
      for (const [index, part] of parts.entries()) {
        if (index > 0) {
          if (run.cut) {
            const por = run.cut
            if (por !== 'nova') avisar((acompanhamento) => acompanhamento.cortou(chatId, por))
            return void append(chatId, agent.id, 'cancelled', run.cut === 'contato' ? { reason: CUT_BY_CONTACT_REASON } : {})
          }
          await wait(scaled(gapMs(random)), signal)
          if (stopped()) return
        }
        await typing(chatId, typingOn, scaled(typingMs(part, random)), signal)
        if (stopped()) return
        // Antes de cada parte, relê: desligado, pausado, trocado para rascunho ou "Pausar todos" no meio cancela.
        const last = await current(chatId)
        if (stopped()) return
        if (!last || last.binding.mode !== 'auto') {
          if (index === 0) avisar((acompanhamento) => acompanhamento.cancelou(chatId))
          return void append(chatId, agent.id, 'cancelled')
        }
        if (media && !(await mediaOn(last.binding))) return stopped() ? undefined : handOffAvisado(chatId, last.agent, 'handed-off', MEDIA_OFF_REASON)
        typingOn = last.binding.typing
        if (index === 0) {
          const late = barrier(chatId, last.binding, await ritmoAgora())
          if (stopped()) return
          if (late) {
            avisar((acompanhamento) => acompanhamento.barrou(chatId, barradoPor(late)))
            return await limitHandOff(chatId, last.agent, late)
          }
        }
        // A prova vale 30 s e uma vez: uma nova imediatamente antes de cada parte.
        const proof = deps.authority.issue(chatId)
        if (!proof) {
          const detalhe = 'conversa sem envio do agente'
          if (index === 0) avisar((acompanhamento) => acompanhamento.falhou(chatId, { detalhe }))
          return void append(chatId, last.agent.id, 'failed', { reason: detalhe })
        }
        run.phase = 'sending'
        const pending = beginSend(chatId, part)
        let result: WhatsAppSendResult
        try {
          result = await deps.whatsapp.agentSend(proof, chatId, part).catch((): WhatsAppSendResult => ({ ok: false, error: 'failed' }))
          if (result.ok) remember(result.id)
        } finally {
          endSend(chatId, pending)
        }
        run.phase = 'between'
        if (!result.ok) {
          // Contrato 233: a falha depois da primeira parte não vira aviso (a resposta já saiu).
          if (!disposed && index === 0) handOffAvisado(chatId, last.agent, 'failed', 'o envio pelo WhatsApp falhou')
          else if (!disposed) handOff(chatId, last.agent, 'failed', 'o envio pelo WhatsApp falhou')
          return
        }
        // A primeira parte conta a resposta: uma linha `sent` com o id dela, e o contador uma vez.
        if (index === 0) {
          scheduler.recordSent(chatId)
          avisar((acompanhamento) => acompanhamento.respondeu(chatId, tema === undefined ? {} : { tema }))
          void append(chatId, last.agent.id, 'sent', { messageId: result.id })
          log('[atendimento] resposta enviada pelo agente')
        } else {
          // As outras partes não contam de novo: só guardam o id, para o balão delas levar a marca do agente.
          void append(chatId, last.agent.id, 'sent-part', { messageId: result.id })
        }
        if (disposed) return
      }
    } catch {
      log('[atendimento] resposta interrompida por erro')
    } finally {
      if (runs.get(chatId) === run) {
        runs.delete(chatId)
        emit(chatId)
      }
    }
  }

  /** Resposta minha na conversa: cancela o pendente, descarta a proposta e pausa o atendimento dela. */
  async function onMine(message: WhatsAppMessage, binding: AtendimentoBinding): Promise<void> {
    const chatId = message.chatId
    // Contrato 240: o eco do agente não é resposta minha; o do cartão do Assistente é, só sem abrir a pausa.
    const echo = echoOf(message)
    if (echo === 'agente') return
    // Uma parte saindo não se cancela, mas as seguintes não saem, com ou sem a pausa de "Pausar quando eu responder".
    const run = runs.get(chatId)
    if (run?.phase === 'sending') run.cut ??= 'dono'
    // Contrato 233: entre as partes, o cancelamento é o corte da resposta que já começou a sair.
    const entrePartes = run?.phase === 'between'
    if (cancelChat(chatId)) {
      if (entrePartes) avisar((acompanhamento) => acompanhamento.cortou(chatId, 'dono'))
      avisar((acompanhamento) => acompanhamento.cancelou(chatId, 'dono'))
    }
    avisar((acompanhamento) => acompanhamento.saiu(chatId, message.at))
    drafts.delete(chatId)
    handedOff.delete(chatId)
    const minutes = echo === 'assistente' ? 0 : binding.pauseOnMyReplyMinutes
    if (minutes > 0) {
      const until = iso(now() + minutes * 60_000)
      if (await deps.store.setPausedUntil(chatId, until).catch(() => false)) {
        pausaDoDono.set(chatId, until)
        void append(chatId, binding.agentId, 'paused')
      }
    }
    emit(chatId)
  }

  return {
    async onMessage(message, chatName) {
      try {
        if (disposed) return
        // Reconexão do SSE: mensagem de antes do serviço começar, ou velha, não gera resposta.
        if (message.at < startedAt || now() - message.at > INCOMING_MAX_AGE_MS) {
          // Contrato 233: só avisos, sem esperar. A do contato pode ser "antiga"; a minha (que não é eco) encerra os
          // abertos, sem ler o estado: o vínculo é o do último estado visto.
          if (deps.acompanhamento && !isGroupChat(message.chatId)) {
            if (!message.fromMe) void avisarAntiga(message)
            else if (ligados?.has(message.chatId) && !pareceEco(message)) avisar((acompanhamento) => acompanhamento.saiu(message.chatId, message.at))
          }
          return
        }
        const chatId = message.chatId
        if (isGroupChat(chatId)) return
        const state = await deps.store.state()
        if (disposed) return
        const binding = state.bindings.find((known) => known.chatId === chatId)
        if (!binding) return
        if (chatName.trim()) names.set(chatId, chatName)
        if (message.fromMe) return await onMine(message, binding)
        cutByContact(chatId)
        // A semente dos limites vem antes da primeira decisão; o ritmo é o de agora.
        await seeded
        const settings = await ritmoAgora()
        if (disposed) return
        const auto = binding.mode === 'auto'
        const agent = state.agents.find((known) => known.id === binding.agentId) ?? { id: binding.agentId, name: 'O agente' }
        // D9: o silêncio vale só no "Responder sozinho", para a conversa que responderia agora.
        const live = binding.enabled && !state.pausedAll && !(binding.pausedUntil && Date.parse(binding.pausedUntil) > now()) && isWithinHours(binding.hours, new Date(now()))
        if (auto && live && isQuietAt(settings.quiet, new Date(now()))) {
          avisar((acompanhamento) => acompanhamento.pulou(chatId, binding.agentId, mensagemDe(message), { motivo: 'fora-do-horario', limite: 'silencio' }))
          return await limitHandOff(chatId, agent, 'silencio')
        }
        const result = scheduler.onIncoming({
          chatId,
          messageId: message.id,
          binding,
          pausedAll: state.pausedAll,
          delay: delayOf(binding, settings),
          ...(auto ? { limits: { maxPerHour: settings.maxPerHour, maxPerDay: settings.maxPerDay } } : {}),
        })
        if (result.status === 'scheduled') {
          pendingAgent.set(chatId, binding.agentId)
          avisar((acompanhamento) => acompanhamento.chegou(chatId, binding.agentId, mensagemDe(message)))
          emit(chatId)
          return
        }
        const pulo = puloDe(result, binding)
        if (pulo) avisar((acompanhamento) => acompanhamento.pulou(chatId, binding.agentId, mensagemDe(message), pulo))
        if (result.reason === 'rate-limited') return await limitHandOff(chatId, agent, result.limit)
        // O horário da própria conversa continua como antes: a linha sem motivo e sem notificação.
        if (result.reason !== 'out-of-hours' || !skipLog(chatId)) return
        await append(chatId, binding.agentId, result.reason)
      } catch {
        log('[atendimento] mensagem não tratada por erro')
      }
    },

    stateChanged(state) {
      if (disposed) return
      // Contrato 221 (D2): passagem, pendência, execução e proposta valem só para o agente que hoje atende a conversa.
      // Vínculo apagado, desligado ou com agente inexistente descarta tudo; agente trocado descarta o que era do outro.
      const chats = new Set([...pendingAgent.keys(), ...runs.keys(), ...drafts.keys(), ...handedOff.keys()])
      for (const chatId of chats) {
        const binding = state.bindings.find((known) => known.chatId === chatId)
        const owner = binding?.enabled && state.agents.some((agent) => agent.id === binding.agentId) ? binding.agentId : null
        /** O item é de outro agente (ou de nenhum que valha); execução ainda sem agente não conta como troca. */
        const stale = (agentId: string | undefined): boolean => agentId !== undefined && agentId !== '' && agentId !== owner
        const run = runs.get(chatId)
        const cancelled = (owner === null || stale(pendingAgent.get(chatId)) || stale(run?.agentId)) && cancelChat(chatId)
        if (cancelled) avisar((acompanhamento) => acompanhamento.cancelou(chatId))
        const dropped = (owner === null || stale(drafts.get(chatId)?.agentId)) && drafts.delete(chatId)
        const released = (owner === null || stale(handedOff.get(chatId)?.agentId)) && handedOff.delete(chatId)
        if (cancelled || dropped || released) emit(chatId)
      }
      // "Pausar todos": toda pendência sai (uma linha por conversa); as propostas ficam para a pessoa decidir.
      if (state.pausedAll)
        for (const chatId of new Set([...pendingAgent.keys(), ...runs.keys()]))
          if (cancelChat(chatId)) {
            avisar((acompanhamento) => acompanhamento.cancelou(chatId))
            emit(chatId)
          }
      // Contrato 233: o vínculo ligado agora (o `ligadoEm` mudou) leva as mensagens que já estavam sem resposta.
      if (deps.acompanhamento) for (const binding of verLigados(state)) void avisarLigou(binding.chatId, binding.agentId)
    },

    async runtime() {
      const state = await deps.store.state()
      const out: AtendimentoRuntime = {}
      for (const { chatId } of state.bindings) {
        const pending = scheduler.pending(chatId)
        // Contrato 233: o "esperando" só existe na memória do acompanhamento; sem ele, o campo não aparece.
        const aguardando = esperando(chatId)
        out[chatId] = { dueAt: pending ? iso(pending.dueAt) : null, draft: drafts.get(chatId) ?? null, handedOffAt: handedOff.get(chatId)?.at ?? null, ...(aguardando ? { aguardando } : {}) }
      }
      return out
    },

    respondendo: () => [...runs.entries()].map(([chatId, run]) => ({ chatId, agentId: run.agentId })),

    async testAgent(request) {
      const parsed = atendimentoAgentTestRequestSchema.safeParse(request)
      if (!parsed.success) return { ok: false, error: 'invalid' }
      const { agent: fields, about, message } = parsed.data
      const at = iso(now())
      const agent: AtendimentoAgent = { id: fields.id ?? 'teste', name: fields.name, instructions: fields.instructions, tone: fields.tone, never: fields.never, model: fields.model, createdAt: at, updatedAt: at }
      const binding: AtendimentoBinding = { ...ATENDIMENTO_BINDING_DEFAULTS, chatId: TEST_CHAT, agentId: agent.id, about, updatedAt: at }
      const input: ReplyInput = {
        agent,
        binding,
        ownerName: deps.whatsapp.ownerName()?.trim() || OWNER_FALLBACK,
        contactName: 'Contato de teste',
        history: [{ id: 'teste', fromMe: false, author: 'Contato de teste', at, type: 'text', text: message }],
        pendingIds: ['teste'],
        firstReplyToday: true,
      }
      const outcome = await deps.reply(input, new AbortController().signal).catch((): ReplyOutcome => ({ acao: 'falhou', motivo: '' }))
      if (outcome.acao === 'falhou') return { ok: false, error: 'failed' }
      return { ok: true, decision: outcome }
    },

    async draftSend(senderId, request) {
      const parsed = atendimentoDraftSendRequestSchema.safeParse(request)
      if (!parsed.success) return { ok: false, error: 'invalid' }
      const { chatId, text, clickToken } = parsed.data
      const draft = drafts.get(chatId)
      if (!draft || disposed) return { ok: false, error: 'no-draft' }
      const pending = beginSend(chatId, text)
      let result: WhatsAppSendResult
      try {
        // O caminho de clique de sempre: o token do preload, a correção ao enviar e o envio do serviço do WhatsApp. O
        // texto corrigido também vale como eco.
        result = await deps.whatsapp.clickSend(senderId, { chatId, text, clickToken }, (sent) => void pending.texts.add(sent.trim())).catch((): WhatsAppSendResult => ({ ok: false, error: 'failed' }))
        if (result.ok) remember(result.id)
      } finally {
        endSend(chatId, pending)
      }
      if (!result.ok) return result
      if (drafts.get(chatId) === draft) drafts.delete(chatId)
      await append(chatId, draft.agentId, 'draft-sent', { messageId: result.id })
      avisar((acompanhamento) => acompanhamento.propostaEnviada(chatId))
      emit(chatId)
      return result
    },

    async assistantSend(senderId, request) {
      // Só para marcar o eco: a validação de verdade é a do envio com clique, que recebe o pedido como veio.
      const raw = (request ?? {}) as { chatId?: unknown; text?: unknown }
      const chatId = typeof raw.chatId === 'string' ? raw.chatId : ''
      const pending = chatId && typeof raw.text === 'string' && raw.text.trim() !== '' ? beginSend(chatId, raw.text, 'assistente') : null
      try {
        // Como na proposta: o texto corrigido também vale como eco, e o id entra depois do retorno.
        const result = await deps.whatsapp.clickSend(senderId, request as WhatsAppSendRequest, (sent) => void pending?.texts.add(sent.trim())).catch((): WhatsAppSendResult => ({ ok: false, error: 'failed' }))
        if (result.ok) remember(result.id, 'assistente')
        return result
      } finally {
        if (pending) endSend(chatId, pending)
      }
    },

    async draftDiscard(request) {
      const parsed = atendimentoChatRequestSchema.safeParse(request)
      if (!parsed.success) return { ok: false, error: 'invalid' }
      const { chatId } = parsed.data
      const draft = drafts.get(chatId)
      if (!draft) return { ok: false, error: 'not-found' }
      drafts.delete(chatId)
      await append(chatId, draft.agentId, 'draft-discarded')
      avisar((acompanhamento) => acompanhamento.propostaDescartada(chatId))
      emit(chatId)
      return { ok: true }
    },

    async resume(request) {
      const parsed = atendimentoChatRequestSchema.safeParse(request)
      if (!parsed.success) return { ok: false, error: 'invalid' }
      const { chatId } = parsed.data
      const binding = (await deps.store.state()).bindings.find((known) => known.chatId === chatId)
      if (binding?.pausedUntil && Date.parse(binding.pausedUntil) > now() && (await deps.store.setPausedUntil(chatId, null).catch(() => false))) {
        await append(chatId, binding.agentId, 'resumed')
        emit(chatId)
      }
      return { ok: true, state: await deps.store.state() }
    },

    dispose() {
      disposed = true
      scheduler.dispose()
      for (const run of runs.values()) run.controller.abort()
      runs.clear()
      pendingAgent.clear()
      drafts.clear()
      handedOff.clear()
    },
  }
}
