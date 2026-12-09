// Esquema zod do ritmo das respostas automáticas (contrato 202, D3 e D11). Separado de `whatsapp-ritmo.ts` para o
// renderer não carregar o zod. O pedido do `scribe:whatsapp-ritmo-save` é estrito (recusa em vez de corrigir); o que
// está no `settings.json` é lido campo a campo, cada um voltando ao padrão dele (molde de `funil`).
import { z } from 'zod'
import { ATENDIMENTO_TIME_PATTERN } from './atendimento'
import {
  RITMO_DELAY_MAX_SECONDS,
  RITMO_DELAY_MIN_SECONDS,
  RITMO_PER_DAY_MAX,
  RITMO_PER_DAY_MIN,
  RITMO_PER_HOUR_MAX,
  RITMO_PER_HOUR_MIN,
  ritmoEfetivo,
  WHATSAPP_RITMO_DEFAULTS,
  WHATSAPP_RITMO_PRESET_SECONDS,
  WHATSAPP_RITMO_PRESETS,
  type WhatsAppRitmoSettings,
} from './whatsapp-ritmo'

const hora = z.string().regex(ATENDIMENTO_TIME_PATTERN)
const delaySeconds = z.number().int().min(RITMO_DELAY_MIN_SECONDS).max(RITMO_DELAY_MAX_SECONDS)
const perHour = z.number().int().min(RITMO_PER_HOUR_MIN).max(RITMO_PER_HOUR_MAX)
const perDay = z.number().int().min(RITMO_PER_DAY_MIN).max(RITMO_PER_DAY_MAX)

/**
 * O pedido da tela: o objeto inteiro, sem campo a mais. No personalizado, o atraso vai de 5 a 7200 s com o máximo nunca
 * abaixo do mínimo; num ritmo pronto, o atraso pedido não vale (vem da tabela). Silêncio com início igual ao fim recusa.
 */
export const whatsappRitmoSaveSchema = z
  .object({
    preset: z.enum(WHATSAPP_RITMO_PRESETS),
    minSeconds: z.number().int(),
    maxSeconds: z.number().int(),
    markRead: z.boolean(),
    split: z.boolean(),
    maxPerHour: perHour,
    maxPerDay: perDay,
    quiet: z.object({ enabled: z.boolean(), start: hora, end: hora }).strict(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.preset === 'personalizado') {
      if (!delaySeconds.safeParse(value.minSeconds).success) ctx.addIssue({ code: 'custom', path: ['minSeconds'], message: 'atraso fora dos limites' })
      if (!delaySeconds.safeParse(value.maxSeconds).success) ctx.addIssue({ code: 'custom', path: ['maxSeconds'], message: 'atraso fora dos limites' })
      if (value.maxSeconds < value.minSeconds) ctx.addIssue({ code: 'custom', path: ['maxSeconds'], message: 'atraso máximo menor que o mínimo' })
    }
    if (value.quiet.start === value.quiet.end) ctx.addIssue({ code: 'custom', path: ['quiet', 'end'], message: 'silêncio sem duração' })
  })

/** O pedido validado, com o atraso da tabela num ritmo pronto; `null` se recusado. */
export function parseWhatsAppRitmoSave(input: unknown): WhatsAppRitmoSettings | null {
  const parsed = whatsappRitmoSaveSchema.safeParse(input)
  if (!parsed.success) return null
  const value = parsed.data
  const tabela = value.preset === 'personalizado' ? null : WHATSAPP_RITMO_PRESET_SECONDS[value.preset]
  return {
    ...value,
    minSeconds: tabela ? tabela.min : value.minSeconds,
    maxSeconds: tabela ? tabela.max : value.maxSeconds,
    quiet: { ...value.quiet },
  }
}

const D = WHATSAPP_RITMO_DEFAULTS

/** No arquivo: cada campo à parte; ausente ou inválido volta ao padrão dele sem levar os outros. Depois, `ritmoEfetivo`. */
export const whatsappRitmoFileSchema = z
  .object({
    preset: z.enum(WHATSAPP_RITMO_PRESETS).catch(D.preset),
    minSeconds: delaySeconds.catch(D.minSeconds),
    maxSeconds: delaySeconds.catch(D.maxSeconds),
    markRead: z.boolean().catch(D.markRead),
    split: z.boolean().catch(D.split),
    maxPerHour: perHour.catch(D.maxPerHour),
    maxPerDay: perDay.catch(D.maxPerDay),
    quiet: z
      .object({
        enabled: z.boolean().catch(D.quiet.enabled),
        start: hora.catch(D.quiet.start),
        end: hora.catch(D.quiet.end),
      })
      .catch(() => ({ ...D.quiet })),
  })
  .catch(() => ({ ...D, quiet: { ...D.quiet } }))
  .transform((value): WhatsAppRitmoSettings => ritmoEfetivo(value))
