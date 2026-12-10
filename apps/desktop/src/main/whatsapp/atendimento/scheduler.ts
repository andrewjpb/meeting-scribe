// Agendador do atendimento no WhatsApp (contrato 140): só a lógica de tempo. Decide se uma mensagem que chega vira
// resposta agendada (atraso sorteado no `delay` que o serviço resolveu, contratos 202 e 204), reagenda quando chega outra
// da mesma conversa (com teto de 2 × o máximo desde a primeira) e conta as respostas enviadas: por conversa na última
// hora, no total na última hora e no dia local (contrato 204, D8; semeado do histórico ao começar).
// Módulo puro: relógio, temporizador e sorteio chegam injetados. Não lê o store, não chama modelo e não envia (contrato
// 141). Pendências ficam só na memória e se perdem ao fechar o app, como pede a spec.
import { isGroupChat, isWithinHours, type AtendimentoBinding, type AtendimentoMotivo } from '../../../shared/atendimento'
import { RITMO_PER_DAY_MAX, RITMO_PER_HOUR_MAX } from '../../../shared/whatsapp-ritmo'

// Contrato 143: `isWithinHours` passou para `shared/atendimento.ts` (o selo da conversa usa); reexportada daqui.
export { isWithinHours }

/**
 * Contrato 202 (D13): no smoke, o atraso sorteado passa em 1/60 do tempo (2 a 5 min viram 2 a 5 s). Nunca as janelas
 * de contagem; não entra em configuração, canal nem tela.
 */
export const ATENDIMENTO_SMOKE_TIME_SCALE = 1 / 60

const SECOND = 1000
const HOUR = 60 * 60 * SECOND
/** Envios guardados para a conta do dia: dois dias cobrem qualquer dia local, mesmo o de 25 h. */
const DAY_KEEP = 48 * HOUR

export type SchedulerDeps = {
  /** Agora, em ms. */
  now: () => number
  setTimer: (fn: () => void, ms: number) => unknown
  clearTimer: (handle: unknown) => void
  /** Em [0, 1). */
  random: () => number
  /** Hora de responder: os ids pendentes da conversa, na ordem de chegada. */
  onDue: (chatId: string, pendingIds: string[]) => void
  /** Contrato 202 (D13): multiplica só o atraso sorteado (e o teto dele); padrão 1. */
  timeScale?: number
}

export type IncomingSkipReason = 'disabled' | 'paused' | 'paused-all' | 'out-of-hours' | 'rate-limited' | 'group'

/** Contrato 204 (D8): qual limite barrou a resposta. */
export type LimitReason = Exclude<AtendimentoMotivo, 'silencio'>

/** Os limites somando todas as conversas (o ritmo das Configurações; presos em 60 por hora e 300 por dia). */
export interface SendLimits {
  maxPerHour: number
  maxPerDay: number
}

export type IncomingResult =
  | { status: 'scheduled'; dueAt: number }
  | { status: 'skipped'; reason: Exclude<IncomingSkipReason, 'rate-limited'> }
  | { status: 'skipped'; reason: 'rate-limited'; limit: LimitReason }

export interface AtendimentoIncoming {
  chatId: string
  messageId: string
  binding: AtendimentoBinding
  pausedAll: boolean
  /** Contrato 204: o atraso já resolvido pelo serviço (o ritmo padrão ou o da conversa), em segundos. */
  delay: { minSeconds: number; maxSeconds: number }
  /**
   * Contrato 204: os limites gerais, conferidos só no "Responder sozinho" (Decisão 5 do plan). Sem eles, vale só o
   * limite da conversa na hora.
   */
  limits?: SendLimits
}

export interface AtendimentoScheduler {
  /** Agenda (ou reagenda) a resposta da conversa, ou diz por que não. */
  onIncoming(input: AtendimentoIncoming): IncomingResult
  /** Cancela a resposta pendente da conversa; devolve os ids que estavam pendentes (`[]` se nada). */
  cancel(chatId: string): string[]
  /** Cancela todas; devolve as conversas que tinham pendência. */
  cancelAll(): string[]
  /** Conta uma resposta enviada na conversa (na hora da conversa, na hora geral e no dia). */
  recordSent(chatId: string): void
  /**
   * Contrato 204 (D8): por que não cabe mais uma resposta, nesta ordem: a conversa na janela de 60 min; o total na janela
   * de 60 min contra `min(maxPerHour, 60)`; o total no dia local contra `min(maxPerDay, 300)`. `null`: cabe.
   */
  limitReason(chatId: string, maxPerHourConversa: number, limits: SendLimits): LimitReason | null
  /** Contrato 204: os envios já gravados no histórico (linhas `sent`), para o teto não zerar ao reabrir o app. */
  seed(sent: readonly { chatId: string; at: number }[]): void
  pending(chatId: string): { dueAt: number; messageIds: string[] } | null
  /** Limpa todos os temporizadores; depois disso nenhum `onDue` é chamado. */
  dispose(): void
}

interface Pending {
  firstAt: number
  dueAt: number
  messageIds: string[]
  handle: unknown
}

export function createAtendimentoScheduler(deps: SchedulerDeps): AtendimentoScheduler {
  const pendings = new Map<string, Pending>()
  /** Envios da última hora por conversa; no total, os dos últimos dois dias (a hora e o dia saem daqui). */
  const sentByChat = new Map<string, number[]>()
  let sentAll: number[] = []
  let disposed = false

  const recent = (times: number[], now: number): number[] => times.filter((at) => now - at < HOUR)
  const kept = (times: number[], now: number): number[] => times.filter((at) => now - at < DAY_KEEP)

  const fire = (chatId: string): void => {
    const entry = pendings.get(chatId)
    if (!entry || disposed) return
    pendings.delete(chatId)
    deps.onDue(chatId, entry.messageIds)
  }

  const chatCount = (chatId: string, now: number): number => {
    const chat = recent(sentByChat.get(chatId) ?? [], now)
    if (chat.length > 0) sentByChat.set(chatId, chat)
    else sentByChat.delete(chatId)
    return chat.length
  }

  const limitReason = (chatId: string, maxPerHourConversa: number, limits: SendLimits): LimitReason | null => {
    const now = deps.now()
    if (chatCount(chatId, now) >= maxPerHourConversa) return 'conversa-hora'
    sentAll = kept(sentAll, now)
    if (recent(sentAll, now).length >= Math.min(limits.maxPerHour, RITMO_PER_HOUR_MAX)) return 'geral-hora'
    const today = new Date(now).toDateString()
    if (sentAll.filter((at) => new Date(at).toDateString() === today).length >= Math.min(limits.maxPerDay, RITMO_PER_DAY_MAX)) return 'dia'
    return null
  }

  const skipped = (reason: Exclude<IncomingSkipReason, 'rate-limited'>): IncomingResult => ({ status: 'skipped', reason })

  const cancel = (chatId: string): string[] => {
    const entry = pendings.get(chatId)
    if (!entry) return []
    deps.clearTimer(entry.handle)
    pendings.delete(chatId)
    return entry.messageIds
  }

  return {
    onIncoming({ chatId, messageId, binding, pausedAll, delay, limits }) {
      if (disposed) return skipped('disabled')
      if (isGroupChat(chatId)) return skipped('group')
      if (!binding.enabled) return skipped('disabled')
      if (pausedAll) return skipped('paused-all')
      const now = deps.now()
      if (binding.pausedUntil && Date.parse(binding.pausedUntil) > now) return skipped('paused')
      if (!isWithinHours(binding.hours, new Date(now))) return skipped('out-of-hours')
      const limit = limits ? limitReason(chatId, binding.maxPerHour, limits) : chatCount(chatId, now) >= binding.maxPerHour ? 'conversa-hora' : null
      if (limit) return { status: 'skipped', reason: 'rate-limited', limit }

      const scale = deps.timeScale ?? 1
      const min = Math.round(delay.minSeconds * SECOND * scale)
      const max = Math.round(delay.maxSeconds * SECOND * scale)
      const previous = pendings.get(chatId)
      if (previous) deps.clearTimer(previous.handle)
      const firstAt = previous?.firstAt ?? now
      const drawn = now + min + Math.floor(deps.random() * (max - min))
      const dueAt = Math.min(drawn, firstAt + 2 * max)
      const entry: Pending = { firstAt, dueAt, messageIds: [...(previous?.messageIds ?? []), messageId], handle: undefined }
      pendings.set(chatId, entry)
      entry.handle = deps.setTimer(() => fire(chatId), Math.max(0, dueAt - now))
      return { status: 'scheduled', dueAt }
    },
    cancel,
    cancelAll() {
      const chatIds = [...pendings.keys()]
      for (const chatId of chatIds) cancel(chatId)
      return chatIds
    },
    recordSent(chatId) {
      const now = deps.now()
      sentByChat.set(chatId, [...recent(sentByChat.get(chatId) ?? [], now), now])
      sentAll = [...kept(sentAll, now), now]
    },
    limitReason,
    seed(sent) {
      const now = deps.now()
      for (const { chatId, at } of [...sent].sort((a, b) => a.at - b.at)) {
        if (!Number.isFinite(at) || at > now || now - at >= DAY_KEEP) continue
        sentAll.push(at)
        if (now - at < HOUR) sentByChat.set(chatId, [...(sentByChat.get(chatId) ?? []), at])
      }
      sentAll.sort((a, b) => a - b)
    },
    pending(chatId) {
      const entry = pendings.get(chatId)
      return entry ? { dueAt: entry.dueAt, messageIds: [...entry.messageIds] } : null
    },
    dispose() {
      disposed = true
      for (const entry of pendings.values()) deps.clearTimer(entry.handle)
      pendings.clear()
    },
  }
}
