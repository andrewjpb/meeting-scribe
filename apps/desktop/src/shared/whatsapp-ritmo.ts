// Ritmo das respostas automáticas no WhatsApp (contrato 202, D1 do plan `whatsapp-ritmo`): o ritmo padrão, que mora nas
// configurações globais (`AppSettings.whatsappRitmo`), os pisos e tetos de N2 e as frases que as telas mostram. Puro,
// sem zod e sem Node: o main, o renderer e os testes importam daqui. O esquema zod fica em `whatsapp-ritmo-schema.ts`.
import { isWithinHours, type AtendimentoRitmo } from './atendimento'

export const WHATSAPP_RITMO_PRESETS = ['rapido', 'natural', 'calmo', 'personalizado'] as const
export type WhatsAppRitmoPreset = (typeof WHATSAPP_RITMO_PRESETS)[number]

export const WHATSAPP_RITMO_PRESET_LABELS: Readonly<Record<WhatsAppRitmoPreset, string>> = Object.freeze({
  rapido: 'Rápido',
  natural: 'Natural',
  calmo: 'Calmo',
  personalizado: 'Personalizado',
})

/** O atraso de cada ritmo pronto, em segundos; num ritmo pronto, o mínimo e o máximo vêm sempre daqui. */
export const WHATSAPP_RITMO_PRESET_SECONDS = {
  rapido: { min: 20, max: 60 },
  natural: { min: 120, max: 300 },
  calmo: { min: 300, max: 900 },
} as const

/** N2: atraso de 5 s a 120 min. */
export const RITMO_DELAY_MIN_SECONDS = 5
export const RITMO_DELAY_MAX_SECONDS = 7200
/** R7, N2: respostas por hora, somando todas as conversas. */
export const RITMO_PER_HOUR_MIN = 1
export const RITMO_PER_HOUR_MAX = 60
export const RITMO_PER_HOUR_DEFAULT = 30
/** R7, N2: respostas por dia, somando todas as conversas. */
export const RITMO_PER_DAY_MIN = 1
export const RITMO_PER_DAY_MAX = 300
export const RITMO_PER_DAY_DEFAULT = 80
/** R6, N2: uma resposta vira no máximo 3 mensagens. */
export const RITMO_PARTS_MAX = 3
/** R6: resposta de um parágrafo só até este tamanho não é dividida. */
export const RITMO_SPLIT_CHARS = 280

/** Horário de silêncio, todos os dias; `start` e `end` em "HH:MM". */
export interface WhatsAppRitmoQuiet {
  enabled: boolean
  start: string
  end: string
}

export interface WhatsAppRitmoSettings {
  preset: WhatsAppRitmoPreset
  minSeconds: number
  maxSeconds: number
  /** Marca como lida as mensagens que entraram na resposta. */
  markRead: boolean
  /** Manda respostas longas em até 3 mensagens curtas. */
  split: boolean
  maxPerHour: number
  maxPerDay: number
  quiet: WhatsAppRitmoQuiet
}

export const WHATSAPP_RITMO_DEFAULTS: Readonly<WhatsAppRitmoSettings> = Object.freeze({
  preset: 'natural',
  minSeconds: WHATSAPP_RITMO_PRESET_SECONDS.natural.min,
  maxSeconds: WHATSAPP_RITMO_PRESET_SECONDS.natural.max,
  markRead: true,
  split: true,
  maxPerHour: RITMO_PER_HOUR_DEFAULT,
  maxPerDay: RITMO_PER_DAY_DEFAULT,
  quiet: Object.freeze({ enabled: false, start: '22:00', end: '07:00' }) as WhatsAppRitmoQuiet,
})

/** R11: o aviso que acompanha o ritmo, palavra por palavra. */
export const WHATSAPP_RITMO_AVISO =
  'Isso deixa as respostas com ritmo de gente e reduz o risco de bloqueio, mas não elimina: o WhatsApp pode bloquear contas que respondem de forma automática.'

/** Inteiro em `[min, max]`; fora de número vale `fallback`. */
const clamp = (value: number, min: number, max: number, fallback: number): number =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : fallback

/**
 * D11: o ritmo que vale, com os pisos e tetos de N2 (atraso de 5 a 7200 s com o máximo nunca abaixo do mínimo, até 60
 * por hora e 300 por dia). Num ritmo pronto, o atraso é o da tabela. Devolve uma cópia.
 */
export function ritmoEfetivo(settings: WhatsAppRitmoSettings): WhatsAppRitmoSettings {
  const D = WHATSAPP_RITMO_DEFAULTS
  const tabela = settings.preset === 'personalizado' ? null : WHATSAPP_RITMO_PRESET_SECONDS[settings.preset]
  const minSeconds = tabela ? tabela.min : clamp(settings.minSeconds, RITMO_DELAY_MIN_SECONDS, RITMO_DELAY_MAX_SECONDS, D.minSeconds)
  const maxSeconds = tabela ? tabela.max : Math.max(minSeconds, clamp(settings.maxSeconds, RITMO_DELAY_MIN_SECONDS, RITMO_DELAY_MAX_SECONDS, D.maxSeconds))
  return {
    preset: settings.preset,
    minSeconds,
    maxSeconds,
    markRead: settings.markRead,
    split: settings.split,
    maxPerHour: clamp(settings.maxPerHour, RITMO_PER_HOUR_MIN, RITMO_PER_HOUR_MAX, D.maxPerHour),
    maxPerDay: clamp(settings.maxPerDay, RITMO_PER_DAY_MIN, RITMO_PER_DAY_MAX, D.maxPerDay),
    quiet: { ...settings.quiet },
  }
}

/**
 * D2: o atraso em minutos de antes (versão 1 do `atendimento.json` e cartões do Assistente já gravados) no formato novo.
 * Só 2 a 5 minutos (o padrão de antes) passa a seguir o ritmo padrão, que nasce Natural (2 a 5 minutos); o resto fica
 * com o atraso próprio em segundos, com o piso de 5 s (atraso 0 vira 5 s).
 */
export function ritmoDeMinutosLegados(min: number, max: number): { ritmo: AtendimentoRitmo; delayMinSeconds: number; delayMaxSeconds: number } {
  return {
    ritmo: min === 2 && max === 5 ? 'padrao' : 'proprio',
    delayMinSeconds: Math.max(RITMO_DELAY_MIN_SECONDS, min * 60),
    delayMaxSeconds: Math.max(RITMO_DELAY_MIN_SECONDS, max * 60),
  }
}

// D12: segundos múltiplos de 60 viram minutos; os outros ficam em segundos.
type Medida = { valor: number; minutos: boolean }
const medida = (seconds: number): Medida => (seconds % 60 === 0 ? { valor: seconds / 60, minutos: true } : { valor: seconds, minutos: false })
const unidade = (m: Medida): string => (m.minutos ? (m.valor === 1 ? 'minuto' : 'minutos') : m.valor === 1 ? 'segundo' : 'segundos')
const extenso = (m: Medida): string => `${m.valor} ${unidade(m)}`
const curta = (m: Medida): string => `${m.valor} ${m.minutos ? 'min' : 's'}`

/** "Responde entre 2 e 5 minutos depois da mensagem."; iguais: "Responde 3 minutos depois da mensagem.". */
export function ritmoFrase(minS: number, maxS: number): string {
  const min = medida(minS)
  const max = medida(maxS)
  if (minS === maxS) return `Responde ${extenso(max)} depois da mensagem.`
  const inicio = min.minutos === max.minutos ? String(min.valor) : extenso(min)
  return `Responde entre ${inicio} e ${extenso(max)} depois da mensagem.`
}

/** "2 a 5 min", "20 s a 1 min"; iguais: "3 min". */
export function ritmoFaixaCurta(minS: number, maxS: number): string {
  const min = medida(minS)
  const max = medida(maxS)
  if (minS === maxS) return curta(max)
  const inicio = min.minutos === max.minutos ? String(min.valor) : curta(min)
  return `${inicio} a ${curta(max)}`
}

/** "2 a 5 minutos", "45 segundos a 3 minutos"; iguais: "3 minutos". */
export function ritmoDeAte(minS: number, maxS: number): string {
  const min = medida(minS)
  const max = medida(maxS)
  if (minS === maxS) return extenso(max)
  const inicio = min.minutos === max.minutos ? String(min.valor) : extenso(min)
  return `${inicio} a ${extenso(max)}`
}

/** D9: dentro do horário de silêncio na hora local de `at` (todo dia, cruzando a meia-noite quando `end < start`). */
export function isQuietAt(quiet: WhatsAppRitmoQuiet, at: Date): boolean {
  if (!quiet.enabled) return false
  return isWithinHours({ days: [0, 1, 2, 3, 4, 5, 6], start: quiet.start, end: quiet.end }, at)
}
