// Adendo 1 do contrato 217 (A2): o email falso do smoke data as mensagens a partir da abertura do app. As de "hoje" (12 e
// 95 minutos) têm de cair no dia local corrente mesmo com o app aberto logo depois da meia-noite, na mesma ordem.
import { describe, expect, it } from 'vitest'
import { createFakeEmail, datasDeHoje, seedAt } from '../src/main/email/fake-email'

const MARINA = 'Proposta revisada do projeto de integração'
const FINANCEIRO = 'Fechamento de novembro: notas para conferir'

/** A data de cada mensagem semeada da INBOX, pelo assunto. */
function datas(now: number): Map<string, number> {
  const fake = createFakeEmail(() => now)
  const uids = fake.mailboxes()['INBOX']?.uids ?? []
  const result = new Map<string, number>()
  for (const uid of uids) {
    const message = fake.take('INBOX', uid)
    if (message) result.set(message.subject, message.date)
  }
  return result
}

describe('email falso: as mensagens de hoje perto da meia-noite', () => {
  it('às 00:05 as de 12 e 95 minutos ficam no dia de hoje, a de 12 mais nova', () => {
    const now = new Date(2026, 11, 10, 0, 5, 0).getTime()
    const midnight = new Date(2026, 11, 10, 0, 0, 0).getTime()
    const seen = datas(now)
    const marina = seen.get(MARINA) ?? 0
    const financeiro = seen.get(FINANCEIRO) ?? 0
    expect(marina).toBeGreaterThanOrEqual(midnight)
    expect(financeiro).toBeGreaterThanOrEqual(midnight)
    expect(marina).toBeLessThanOrEqual(now)
    expect(marina).toBeGreaterThan(financeiro)
  })

  it('no meio do dia, as datas são as de sempre', () => {
    const now = new Date(2026, 11, 10, 14, 0, 0).getTime()
    const seen = datas(now)
    expect(seen.get(MARINA)).toBe(now - 12 * 60_000)
    expect(seen.get(FINANCEIRO)).toBe(now - 95 * 60_000)
    expect(seedAt(now, 60 * 26)).toBe(now - 26 * 60 * 60_000)
  })

  it('as mais antigas que hoje não mudam, nem logo depois da meia-noite', () => {
    const now = new Date(2026, 11, 10, 0, 5, 0).getTime()
    expect(seedAt(now, 60 * 26)).toBe(now - 26 * 60 * 60_000)
    expect(seedAt(now, 60 * 50)).toBe(now - 50 * 60 * 60_000)
  })

  // Adendo 2 (B2): todas as de "hoje" juntas, em qualquer horário logo depois da meia-noite.
  const meiaNoite = new Date(2026, 11, 10, 0, 0, 0).getTime()
  const noDia = (at: number): boolean => at >= meiaNoite && new Date(at).getDate() === 10

  it.each([
    ['00:00:30', new Date(2026, 11, 10, 0, 0, 30).getTime()],
    ['00:12:03', new Date(2026, 11, 10, 0, 12, 3).getTime()],
    ['00:01:30', new Date(2026, 11, 10, 0, 1, 30).getTime()],
    ['00:00:00.2', meiaNoite + 200],
  ])('às %s a de 12 min continua mais nova que a de 95, as duas hoje e com datas distintas', (_hora, now) => {
    const seen = datas(now)
    const marina = seen.get(MARINA) ?? 0
    const financeiro = seen.get(FINANCEIRO) ?? 0
    expect(noDia(marina)).toBe(true)
    expect(noDia(financeiro)).toBe(true)
    expect(marina - financeiro).toBeGreaterThanOrEqual(1000)
  })

  it.each([
    ['00:00:30', new Date(2026, 11, 10, 0, 0, 30).getTime()],
    ['00:01:30', new Date(2026, 11, 10, 0, 1, 30).getTime()],
    ['00:01:00', new Date(2026, 11, 10, 0, 1, 0).getTime()],
    ['00:00:00.2', meiaNoite + 200],
  ])('as conversas de 1 e 2 min do nível Assistente (withLevelChats) às %s: a de 1 min mais nova, as duas hoje e distintas', (_hora, now) => {
    const [umMinuto, doisMinutos] = datasDeHoje(now, [1, 2])
    expect(noDia(umMinuto ?? 0)).toBe(true)
    expect(noDia(doisMinutos ?? 0)).toBe(true)
    expect((umMinuto ?? 0) - (doisMinutos ?? 0)).toBeGreaterThanOrEqual(1000)
  })

  it('sem cruzar a meia-noite, as conversas do nível Assistente ficam em agora menos os minutos', () => {
    const now = new Date(2026, 11, 10, 0, 5, 0).getTime()
    expect(datasDeHoje(now, [1, 2])).toEqual([now - 60_000, now - 120_000])
  })
})
