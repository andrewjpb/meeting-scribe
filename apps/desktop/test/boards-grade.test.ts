// Contrato 180 (boards, CA5): a grade de 12 colunas (D3): cada novo no primeiro lugar livre, linha a linha, sem mexer
// nos fixos e sem sobrepor.
import { describe, expect, it } from 'vitest'
import type { PosicaoWidget } from '../src/shared/boards'
import { dentroDaGrade, posicionar, sobrepoe } from '../src/shared/boards-grade'

/** mulberry32: aleatório com semente, para a propriedade ser a mesma em toda rodada. */
function aleatorio(semente: number): () => number {
  let a = semente
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

describe('grade dos boards (CA5)', () => {
  it('põe os novos lado a lado na primeira linha', () => {
    expect(
      posicionar(
        [],
        [
          { w: 3, h: 1 },
          { w: 3, h: 1 },
          { w: 6, h: 2 },
        ],
      ),
    ).toEqual([
      { col: 0, row: 0, w: 3, h: 1 },
      { col: 3, row: 0, w: 3, h: 1 },
      { col: 6, row: 0, w: 6, h: 2 },
    ])
  })

  it('desce abaixo de um fixo que ocupa a largura toda e preenche buracos', () => {
    expect(posicionar([{ pos: { col: 0, row: 0, w: 12, h: 2 } }], [{ w: 4, h: 1 }])).toEqual([{ col: 0, row: 2, w: 4, h: 1 }])
    expect(posicionar([{ pos: { col: 0, row: 0, w: 3, h: 1 } }], [{ w: 3, h: 1 }])).toEqual([{ col: 3, row: 0, w: 3, h: 1 }])
  })

  it('nenhum novo sobrepõe outro nem um fixo, e todos cabem na grade (50 casos com semente fixa)', () => {
    const rand = aleatorio(180)
    const inteiro = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1))
    for (let caso = 0; caso < 50; caso++) {
      const fixos: { pos: PosicaoWidget }[] = []
      for (let i = inteiro(0, 5); i > 0; i--) {
        const w = inteiro(3, 12)
        const pos = { col: inteiro(0, 12 - w), row: inteiro(0, 6), w, h: inteiro(1, 4) }
        if (!fixos.some((f) => sobrepoe(f.pos, pos))) fixos.push({ pos })
      }
      const novos = Array.from({ length: inteiro(1, 10) }, () => ({ w: inteiro(3, 12), h: inteiro(1, 4) }))
      const postas = posicionar(fixos, novos)
      expect(postas).toHaveLength(novos.length)
      postas.forEach((p, i) => {
        expect(dentroDaGrade(p)).toBe(true)
        expect({ w: p.w, h: p.h }).toEqual(novos[i])
        for (const f of fixos) expect(sobrepoe(p, f.pos)).toBe(false)
        for (const outra of postas.slice(0, i)) expect(sobrepoe(p, outra)).toBe(false)
      })
    }
  })

  it('dentroDaGrade e sobrepoe', () => {
    expect(dentroDaGrade({ col: 10, row: 0, w: 3, h: 1 })).toBe(false)
    expect(dentroDaGrade({ col: 9, row: 0, w: 3, h: 1 })).toBe(true)
    expect(dentroDaGrade({ col: 0, row: 0, w: 2, h: 1 })).toBe(false)
    expect(dentroDaGrade({ col: 0, row: 0, w: 3, h: 5 })).toBe(false)
    expect(dentroDaGrade({ col: 0, row: -1, w: 3, h: 1 })).toBe(false)
    expect(dentroDaGrade({ col: 0.5, row: 0, w: 3, h: 1 })).toBe(false)
    expect(sobrepoe({ col: 0, row: 0, w: 3, h: 1 }, { col: 3, row: 0, w: 3, h: 1 })).toBe(false)
    expect(sobrepoe({ col: 0, row: 0, w: 4, h: 2 }, { col: 3, row: 1, w: 3, h: 1 })).toBe(true)
  })
})
