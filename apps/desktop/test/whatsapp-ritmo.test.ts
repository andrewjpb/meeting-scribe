// Contrato 202 (whatsapp-ritmo, CA1, CA2, CA3, CA8, CA9): o ritmo padrão das respostas automáticas no WhatsApp, as
// frases do ritmo, o pedido do `scribe:whatsapp-ritmo-save`, os pisos e tetos de N2 e a âncora da seção.
import { describe, expect, it } from 'vitest'
import { settingsPath, WHATSAPP_RITMO_ANCHOR } from '../src/shared/routes'
import {
  isQuietAt,
  ritmoDeAte,
  ritmoDeMinutosLegados,
  ritmoEfetivo,
  ritmoFaixaCurta,
  ritmoFrase,
  WHATSAPP_RITMO_AVISO,
  WHATSAPP_RITMO_DEFAULTS,
  WHATSAPP_RITMO_PRESET_LABELS,
  WHATSAPP_RITMO_PRESET_SECONDS,
  WHATSAPP_RITMO_PRESETS,
  type WhatsAppRitmoSettings,
} from '../src/shared/whatsapp-ritmo'
import { parseWhatsAppRitmoSave } from '../src/shared/whatsapp-ritmo-schema'
import { ATENDIMENTO_DELAY_MAX_SECONDS, ATENDIMENTO_DELAY_MIN_SECONDS } from '../src/shared/atendimento'

const proprio: WhatsAppRitmoSettings = {
  preset: 'personalizado',
  minSeconds: 45,
  maxSeconds: 180,
  markRead: true,
  split: false,
  maxPerHour: 20,
  maxPerDay: 100,
  quiet: { enabled: true, start: '22:00', end: '07:00' },
}

describe('ritmo do WhatsApp: padrão e aviso (CA1)', () => {
  it('o padrão nasce Natural, com lida, mensagens curtas, 30 por hora, 80 por dia e o silêncio desligado', () => {
    expect(WHATSAPP_RITMO_DEFAULTS).toEqual({
      preset: 'natural',
      minSeconds: 120,
      maxSeconds: 300,
      markRead: true,
      split: true,
      maxPerHour: 30,
      maxPerDay: 80,
      quiet: { enabled: false, start: '22:00', end: '07:00' },
    })
    expect(WHATSAPP_RITMO_AVISO).toBe(
      'Isso deixa as respostas com ritmo de gente e reduz o risco de bloqueio, mas não elimina: o WhatsApp pode bloquear contas que respondem de forma automática.',
    )
  })
})

describe('ritmo do WhatsApp: tabela e frases (CA2)', () => {
  it('os ritmos prontos e os rótulos', () => {
    expect(WHATSAPP_RITMO_PRESET_SECONDS).toEqual({ rapido: { min: 20, max: 60 }, natural: { min: 120, max: 300 }, calmo: { min: 300, max: 900 } })
    expect(WHATSAPP_RITMO_PRESETS.map((preset) => WHATSAPP_RITMO_PRESET_LABELS[preset])).toEqual(['Rápido', 'Natural', 'Calmo', 'Personalizado'])
  })

  it('ritmoFrase', () => {
    expect(ritmoFrase(120, 300)).toBe('Responde entre 2 e 5 minutos depois da mensagem.')
    expect(ritmoFrase(45, 180)).toBe('Responde entre 45 segundos e 3 minutos depois da mensagem.')
    expect(ritmoFrase(20, 60)).toBe('Responde entre 20 segundos e 1 minuto depois da mensagem.')
    expect(ritmoFrase(180, 180)).toBe('Responde 3 minutos depois da mensagem.')
    expect(ritmoFrase(20, 50)).toBe('Responde entre 20 e 50 segundos depois da mensagem.')
  })

  it('ritmoFaixaCurta', () => {
    expect(ritmoFaixaCurta(120, 300)).toBe('2 a 5 min')
    expect(ritmoFaixaCurta(20, 60)).toBe('20 s a 1 min')
    expect(ritmoFaixaCurta(45, 180)).toBe('45 s a 3 min')
    expect(ritmoFaixaCurta(300, 900)).toBe('5 a 15 min')
    expect(ritmoFaixaCurta(180, 180)).toBe('3 min')
  })

  it('ritmoDeAte', () => {
    expect(ritmoDeAte(120, 300)).toBe('2 a 5 minutos')
    expect(ritmoDeAte(45, 180)).toBe('45 segundos a 3 minutos')
    expect(ritmoDeAte(180, 180)).toBe('3 minutos')
  })
})

describe('ritmo do WhatsApp: o pedido do canal (CA3)', () => {
  it('recusa fora dos limites, hora inválida, silêncio sem duração, campo a mais e número quebrado', () => {
    const recusados: unknown[] = [
      { ...proprio, minSeconds: 4 },
      { ...proprio, maxSeconds: 7201 },
      { ...proprio, minSeconds: 200, maxSeconds: 100 },
      { ...proprio, maxPerHour: 0 },
      { ...proprio, maxPerHour: 61 },
      { ...proprio, maxPerDay: 0 },
      { ...proprio, maxPerDay: 301 },
      { ...proprio, quiet: { ...proprio.quiet, start: '24:00' } },
      { ...proprio, quiet: { ...proprio.quiet, start: '07:00', end: '07:00' } },
      { ...proprio, extra: true },
      { ...proprio, quiet: { ...proprio.quiet, extra: true } },
      { ...proprio, minSeconds: 5.5 },
      { ...proprio, preset: 'lento' },
      'natural',
      null,
    ]
    for (const pedido of recusados) expect(parseWhatsAppRitmoSave(pedido)).toBeNull()
  })

  it('aceita os limites; num ritmo pronto, a tabela vence o pedido', () => {
    expect(parseWhatsAppRitmoSave({ ...proprio, minSeconds: 5, maxSeconds: 7200, maxPerHour: 60, maxPerDay: 300 })).toEqual({ ...proprio, minSeconds: 5, maxSeconds: 7200, maxPerHour: 60, maxPerDay: 300 })
    expect(parseWhatsAppRitmoSave({ ...proprio, minSeconds: 60, maxSeconds: 60 })).toEqual({ ...proprio, minSeconds: 60, maxSeconds: 60 })
    expect(parseWhatsAppRitmoSave({ ...proprio, preset: 'rapido', minSeconds: 999, maxSeconds: 999 })).toEqual({ ...proprio, preset: 'rapido', minSeconds: 20, maxSeconds: 60 })
    expect(parseWhatsAppRitmoSave(WHATSAPP_RITMO_DEFAULTS)).toEqual(WHATSAPP_RITMO_DEFAULTS)
  })
})

describe('ritmo do WhatsApp: pisos e tetos (CA8)', () => {
  it('ritmoEfetivo prende cada número nos limites e devolve uma cópia', () => {
    expect(ritmoEfetivo({ ...proprio, minSeconds: 1, maxSeconds: 99999, maxPerHour: 500, maxPerDay: 9000 })).toEqual({ ...proprio, minSeconds: 5, maxSeconds: 7200, maxPerHour: 60, maxPerDay: 300 })
    expect(ritmoEfetivo({ ...proprio, minSeconds: 600, maxSeconds: 300 })).toEqual({ ...proprio, minSeconds: 600, maxSeconds: 600 })
    expect(ritmoEfetivo({ ...proprio, preset: 'calmo', minSeconds: 5 })).toMatchObject({ preset: 'calmo', minSeconds: 300, maxSeconds: 900 })
    const entrada = { ...proprio, quiet: { ...proprio.quiet } }
    const saida = ritmoEfetivo(entrada)
    expect(saida).not.toBe(entrada)
    expect(saida.quiet).not.toBe(entrada.quiet)
  })

  it('os limites do vínculo são os do ritmo', () => {
    expect(ATENDIMENTO_DELAY_MIN_SECONDS).toBe(5)
    expect(ATENDIMENTO_DELAY_MAX_SECONDS).toBe(7200)
  })
})

describe('ritmo do WhatsApp: minutos de antes e silêncio (D2, D9)', () => {
  it('ritmoDeMinutosLegados: só 2 a 5 segue o padrão; o resto vira segundos com o piso de 5 s', () => {
    expect(ritmoDeMinutosLegados(2, 5)).toEqual({ ritmo: 'padrao', delayMinSeconds: 120, delayMaxSeconds: 300 })
    expect(ritmoDeMinutosLegados(1, 3)).toEqual({ ritmo: 'proprio', delayMinSeconds: 60, delayMaxSeconds: 180 })
    expect(ritmoDeMinutosLegados(0, 0)).toEqual({ ritmo: 'proprio', delayMinSeconds: 5, delayMaxSeconds: 5 })
    expect(ritmoDeMinutosLegados(2, 6)).toEqual({ ritmo: 'proprio', delayMinSeconds: 120, delayMaxSeconds: 360 })
  })

  it('isQuietAt: desligado nunca; ligado, todo dia, cruzando a meia-noite', () => {
    const quiet = { enabled: true, start: '22:00', end: '07:00' }
    expect(isQuietAt({ ...quiet, enabled: false }, new Date(2026, 11, 9, 23, 0))).toBe(false)
    expect(isQuietAt(quiet, new Date(2026, 11, 9, 23, 0))).toBe(true)
    expect(isQuietAt(quiet, new Date(2026, 11, 13, 6, 59))).toBe(true)
    expect(isQuietAt(quiet, new Date(2026, 11, 13, 7, 0))).toBe(false)
    expect(isQuietAt(quiet, new Date(2026, 11, 9, 12, 0))).toBe(false)
  })
})

describe('ritmo do WhatsApp: âncora da seção (CA9)', () => {
  it('Configurações › Contas, na seção do ritmo', () => {
    expect(settingsPath('contas', WHATSAPP_RITMO_ANCHOR)).toBe('/configuracoes/contas#ritmo-whatsapp')
  })
})
