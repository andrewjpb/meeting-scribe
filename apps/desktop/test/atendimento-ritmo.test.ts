// Contrato 204 (whatsapp-ritmo, CA1 e CA2): as contas puras do ritmo humano: a divisão da resposta em até 3 mensagens,
// o tempo do "digitando…", a leitura e a pausa entre partes.
import { describe, expect, it } from 'vitest'
import { gapMs, readDelayMs, splitReply, typingMs } from '../src/main/whatsapp/atendimento/ritmo'

const normaliza = (text: string): string => text.replace(/\s+/g, ' ').trim()

/** As garantias de toda divisão: 1 a 3 partes, nenhuma vazia, e juntar devolve o texto. */
function garantias(text: string, parts: string[]): void {
  expect(parts.length).toBeGreaterThanOrEqual(1)
  expect(parts.length).toBeLessThanOrEqual(3)
  for (const part of parts) expect(part.trim()).not.toBe('')
  expect(normaliza(parts.join(' '))).toBe(normaliza(text))
}

/** Repete `frase` (separada por espaço) até passar de `min` caracteres. */
const ate = (frase: string, min: number): string => {
  let text = frase
  while (text.length <= min) text = `${text} ${frase}`
  return text
}

describe('ritmo da resposta automática (contrato 204)', () => {
  it('CA1: splitReply divide por parágrafo e por frase, sem partir número, link nem abreviação', () => {
    const casos: { text: string; split?: boolean; check: (parts: string[]) => void }[] = [
      { text: 'x'.repeat(200), check: (parts) => expect(parts).toHaveLength(1) },
      { text: 'A.\n\nB.\n\nC.', check: (parts) => expect(parts).toEqual(['A.', 'B.', 'C.']) },
      {
        text: ['Primeiro parágrafo.', 'Segundo, um pouco maior que o primeiro.', 'Terceiro.', 'Quarto parágrafo aqui.', 'Quinto e último.'].join('\n\n'),
        check: (parts) => {
          expect(parts).toHaveLength(3)
          // Nenhum parágrafo partido: cada parte é uma sequência de parágrafos inteiros.
          const paragrafos = parts.flatMap((part) => part.split('\n\n'))
          expect(paragrafos).toEqual(['Primeiro parágrafo.', 'Segundo, um pouco maior que o primeiro.', 'Terceiro.', 'Quarto parágrafo aqui.', 'Quinto e último.'])
        },
      },
      {
        text: [
          'Temos a mesa de jantar em três tamanhos diferentes e todos podem ser feitos em carvalho ou em nogueira, com acabamento fosco.',
          'O prazo de produção fica entre quinze e vinte dias úteis, contados a partir da confirmação do pagamento do pedido!',
          'Você prefere retirar na loja ou receber em casa com a montagem já incluída no valor final?',
          'Se quiser, mando as fotos de cada acabamento para você comparar com calma…',
        ].join(' '),
        check: (parts) => {
          expect(parts.length === 2 || parts.length === 3).toBe(true)
          for (const part of parts) expect(part).toMatch(/[.!?…]$/)
        },
      },
      {
        text: ate('Custa R$ 1.500,00 à vista. Veja https://loja.com.br/mesa.html?id=2 e me diga.', 280),
        check: (parts) => {
          expect(parts.length).toBeGreaterThan(1)
          for (const part of parts) {
            expect(part.startsWith('Custa R$ 1.500,00')).toBe(true)
            expect(part.endsWith('e me diga.')).toBe(true)
            expect(part).not.toMatch(/^(500,00|,00|loja|html|\?id)/)
          }
        },
      },
      {
        text: ate('Fale com o Sr. João amanhã.', 280),
        check: (parts) => {
          expect(parts.length).toBeGreaterThan(1)
          for (const part of parts) {
            expect(part.endsWith('Sr.')).toBe(false)
            expect(part.startsWith('João')).toBe(false)
          }
        },
      },
      { text: 'palavra '.repeat(50).trim(), check: (parts) => expect(parts).toHaveLength(1) },
      { text: 'Um.\n\nDois.\n\nTrês.', split: false, check: (parts) => expect(parts).toEqual(['Um.\n\nDois.\n\nTrês.']) },
      { text: 'Fale com o Sr. João amanhã.', check: (parts) => expect(parts).toEqual(['Fale com o Sr. João amanhã.']) },
    ]
    for (const caso of casos) {
      const parts = splitReply(caso.text, { split: caso.split ?? true })
      caso.check(parts)
      garantias(caso.text, parts)
    }
    expect('palavra '.repeat(50).trim().length).toBeGreaterThan(280)
    // Nunca 4 partes, por mais parágrafos e frases que haja.
    const muitos = Array.from({ length: 12 }, (_, i) => `Parágrafo ${i + 1}. ${'Frase longa o bastante para pesar. '.repeat(3)}`).join('\n\n')
    const parts = splitReply(muitos, { split: true })
    expect(parts).toHaveLength(3)
    garantias(muitos, parts)
  })

  it('CA2: typingMs, readDelayMs e gapMs com os números exatos', () => {
    const fixo = (value: number) => () => value
    expect(typingMs('x'.repeat(50), fixo(0.5))).toBe(10_000)
    expect(typingMs('x'.repeat(50), fixo(0))).toBe(7500)
    expect(typingMs('x'.repeat(50), fixo(0.999999))).toBe(12_500)
    expect(typingMs('oi', fixo(0.5))).toBe(2000)
    expect(typingMs('x'.repeat(1000), fixo(0.5))).toBe(45_000)
    expect([readDelayMs(0), readDelayMs(100), readDelayMs(1000)]).toEqual([1000, 3500, 8000])
    expect([gapMs(fixo(0)), gapMs(fixo(0.999999))]).toEqual([1000, 4000])
  })
})
