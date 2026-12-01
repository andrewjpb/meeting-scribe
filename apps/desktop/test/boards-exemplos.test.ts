// Contrato 180 (boards, CA8): os dois exemplos do estado vazio (R6, D20), nas posições dos mockups 02 e 03.
import { describe, expect, it } from 'vitest'
import { BOARDS_EXEMPLOS } from '../src/shared/boards-exemplos'
import { validarBoardInput } from '../src/shared/boards-schema'

describe('boards de exemplo (CA8)', () => {
  it('são dois, com 5 e 6 widgets, origem exemplo e sem ids', () => {
    expect(BOARDS_EXEMPLOS.map((e) => [e.chave, e.nome, e.input.nome, e.input.widgets.length])).toEqual([
      ['whatsapp', 'WhatsApp ao vivo', 'WhatsApp ao vivo', 5],
      ['semana', 'Minha semana', 'Minha semana', 6],
    ])
    for (const e of BOARDS_EXEMPLOS) {
      expect(e.input.origem).toBe('exemplo')
      expect(e.input.id).toBeUndefined()
      for (const w of e.input.widgets) expect(w.id).toBeUndefined()
    }
  })

  it('todo input passa na validação de gravação', () => {
    for (const e of BOARDS_EXEMPLOS) expect(validarBoardInput(e.input, null), e.nome).toMatchObject({ ok: true })
  })

  it('posições e tipos do mockup 02 e tipos do mockup 03', () => {
    const [whatsapp, semana] = BOARDS_EXEMPLOS
    expect(whatsapp?.input.widgets.map((w) => w.pos)).toEqual([
      { col: 0, row: 0, w: 3, h: 1 },
      { col: 3, row: 0, w: 4, h: 1 },
      { col: 7, row: 0, w: 5, h: 2 },
      { col: 0, row: 1, w: 7, h: 3 },
      { col: 7, row: 2, w: 5, h: 2 },
    ])
    expect(whatsapp?.input.widgets.map((w) => w.tipo)).toEqual(['numero', 'numero', 'rosca', 'tabela', 'lista'])
    expect(semana?.input.widgets.map((w) => w.tipo)).toEqual(['numero', 'numero', 'barra', 'barra', 'lista', 'lista'])
    expect(semana?.input.widgets.map((w) => w.pos)).toEqual([
      { col: 0, row: 0, w: 3, h: 1 },
      { col: 3, row: 0, w: 3, h: 1 },
      { col: 6, row: 0, w: 6, h: 2 },
      { col: 0, row: 1, w: 6, h: 1 },
      { col: 0, row: 2, w: 6, h: 2 },
      { col: 6, row: 2, w: 6, h: 2 },
    ])
  })
})
