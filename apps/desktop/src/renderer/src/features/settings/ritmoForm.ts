// Contrato 205: as contas da seção "Ritmo das respostas automáticas" (Configurações › Contas), sem React. O que a
// pessoa digita vira o objeto inteiro do `scribe:whatsapp-ritmo-save`; os pisos e tetos valem de novo no main (D11).
import { ATENDIMENTO_TIME_PATTERN } from '@shared/atendimento'
import {
  RITMO_DELAY_MAX_SECONDS,
  RITMO_DELAY_MIN_SECONDS,
  RITMO_PER_DAY_MAX,
  RITMO_PER_DAY_MIN,
  RITMO_PER_HOUR_MAX,
  RITMO_PER_HOUR_MIN,
  type WhatsAppRitmoQuiet,
  type WhatsAppRitmoSettings,
} from '@shared/whatsapp-ritmo'

export type RitmoUnidade = 'segundos' | 'minutos'

/** Os campos de texto da seção (o mínimo e o máximo só no Personalizado; início e fim só com o silêncio ligado). */
export type RitmoCampo = 'min' | 'max' | 'hora' | 'dia' | 'inicio' | 'fim'

/** O que está escrito na tela, campo a campo, ainda sem gravar. */
export interface RitmoDraft {
  min: string
  minUnit: RitmoUnidade
  max: string
  maxUnit: RitmoUnidade
  hora: string
  dia: string
  inicio: string
  fim: string
}

/** Uma mudança no ritmo; o silêncio pode mudar em parte. */
export type RitmoMudanca = Partial<Omit<WhatsAppRitmoSettings, 'quiet'>> & { quiet?: Partial<WhatsAppRitmoQuiet> }

export const RITMO_PROBLEMA_ATRASO = 'Use de 5 segundos a 120 minutos.'
export const RITMO_PROBLEMA_MAX_MENOR = 'O máximo não pode ser menor que o mínimo.'
export const RITMO_PROBLEMA_HORA = 'Use um número de 1 a 60.'
export const RITMO_PROBLEMA_DIA = 'Use um número de 1 a 300.'
export const RITMO_PROBLEMA_HHMM = 'Use horas no formato HH:MM, de 00:00 a 23:59.'
export const RITMO_PROBLEMA_IGUAIS = 'Início e fim não podem ser iguais.'

/** D12: segundos múltiplos de 60 aparecem em minutos; os outros, em segundos. */
export function unidadeDe(seconds: number): { value: string; unit: RitmoUnidade } {
  return seconds % 60 === 0 ? { value: String(seconds / 60), unit: 'minutos' } : { value: String(seconds), unit: 'segundos' }
}

/** O campo em segundos: inteiro, de 5 a 7200 segundos ou de 1 a 120 minutos; fora disso, `null`. */
export function segundosDe(value: string, unit: RitmoUnidade): number | null {
  const text = value.trim()
  if (!/^\d{1,5}$/.test(text)) return null
  const seconds = unit === 'minutos' ? Number(text) * 60 : Number(text)
  return seconds >= RITMO_DELAY_MIN_SECONDS && seconds <= RITMO_DELAY_MAX_SECONDS ? seconds : null
}

/** Inteiro de `min` a `max`; fora disso, `null`. */
function inteiroEntre(value: string, min: number, max: number): number | null {
  const text = value.trim()
  if (!/^\d{1,4}$/.test(text)) return null
  const n = Number(text)
  return n >= min && n <= max ? n : null
}

/** O rascunho igual ao que está gravado. */
export function draftDe(ritmo: WhatsAppRitmoSettings): RitmoDraft {
  const min = unidadeDe(ritmo.minSeconds)
  const max = unidadeDe(ritmo.maxSeconds)
  return {
    min: min.value,
    minUnit: min.unit,
    max: max.value,
    maxUnit: max.unit,
    hora: String(ritmo.maxPerHour),
    dia: String(ritmo.maxPerDay),
    inicio: ritmo.quiet.start,
    fim: ritmo.quiet.end,
  }
}

/** A frase de cada campo com problema (Decisão 11 do plan); vazio, nada a corrigir. */
export function ritmoProblems(draft: RitmoDraft): Partial<Record<RitmoCampo, string>> {
  const problems: Partial<Record<RitmoCampo, string>> = {}
  const min = segundosDe(draft.min, draft.minUnit)
  const max = segundosDe(draft.max, draft.maxUnit)
  if (min === null) problems.min = RITMO_PROBLEMA_ATRASO
  if (max === null) problems.max = RITMO_PROBLEMA_ATRASO
  else if (min !== null && max < min) problems.max = RITMO_PROBLEMA_MAX_MENOR
  if (inteiroEntre(draft.hora, RITMO_PER_HOUR_MIN, RITMO_PER_HOUR_MAX) === null) problems.hora = RITMO_PROBLEMA_HORA
  if (inteiroEntre(draft.dia, RITMO_PER_DAY_MIN, RITMO_PER_DAY_MAX) === null) problems.dia = RITMO_PROBLEMA_DIA
  const inicio = draft.inicio.trim()
  const fim = draft.fim.trim()
  if (!ATENDIMENTO_TIME_PATTERN.test(inicio)) problems.inicio = RITMO_PROBLEMA_HHMM
  if (!ATENDIMENTO_TIME_PATTERN.test(fim)) problems.fim = RITMO_PROBLEMA_HHMM
  else if (!problems.inicio && inicio === fim) problems.fim = RITMO_PROBLEMA_IGUAIS
  return problems
}

/** O rascunho sem problema como mudança (o atraso em segundos). Só chame com `ritmoProblems` vazio. */
export function mudancaDe(draft: RitmoDraft): RitmoMudanca {
  return {
    minSeconds: segundosDe(draft.min, draft.minUnit) ?? RITMO_DELAY_MIN_SECONDS,
    maxSeconds: segundosDe(draft.max, draft.maxUnit) ?? RITMO_DELAY_MIN_SECONDS,
    maxPerHour: Number(draft.hora.trim()),
    maxPerDay: Number(draft.dia.trim()),
    quiet: { start: draft.inicio.trim(), end: draft.fim.trim() },
  }
}

/** O objeto inteiro que vai ao canal: o gravado com a mudança por cima, só com os campos do pedido (o esquema é estrito). */
export function ritmoPedido(current: WhatsAppRitmoSettings, mudanca: RitmoMudanca): WhatsAppRitmoSettings {
  return {
    preset: mudanca.preset ?? current.preset,
    minSeconds: mudanca.minSeconds ?? current.minSeconds,
    maxSeconds: mudanca.maxSeconds ?? current.maxSeconds,
    markRead: mudanca.markRead ?? current.markRead,
    split: mudanca.split ?? current.split,
    maxPerHour: mudanca.maxPerHour ?? current.maxPerHour,
    maxPerDay: mudanca.maxPerDay ?? current.maxPerDay,
    quiet: {
      enabled: mudanca.quiet?.enabled ?? current.quiet.enabled,
      start: mudanca.quiet?.start ?? current.quiet.start,
      end: mudanca.quiet?.end ?? current.quiet.end,
    },
  }
}

/** Mesmo conteúdo (para não gravar o que não mudou). */
export function mesmoRitmo(a: WhatsAppRitmoSettings, b: WhatsAppRitmoSettings): boolean {
  return JSON.stringify(ritmoPedido(a, {})) === JSON.stringify(ritmoPedido(b, {}))
}
