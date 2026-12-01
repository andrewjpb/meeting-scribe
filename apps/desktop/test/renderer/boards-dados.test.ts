// Contrato 184, CA2 e CA3: o board que o item "Boards" e o ⌘⇧B abrem (D8, R13), o atalho, os domínios que cada board
// assina (D9, R8) e a mensagem nova do WhatsApp entrando na janela das mensagens.
import { describe, expect, it } from 'vitest'
import type { Board, BoardMensagem, Widget } from '../../src/shared/boards'
import { BOARDS_EXEMPLOS } from '../../src/shared/boards-exemplos'
import { isBoardsShortcut } from '../../src/renderer/src/app/Shell'
import { alvoPadrao, destinoDaTela, proximoAposApagar } from '../../src/renderer/src/features/boards/boardsStore'
import { acrescentarMensagem, MENSAGENS_MAX } from '../../src/renderer/src/features/boards/mensagensStore'
import { dominiosDoBoard } from '../../src/renderer/src/features/boards/useDadosBoards'
// Sem os tipos do Node nos testes do renderer: o texto do arquivo vem pelo `?raw` do Vite.
import textoDoMensagensStore from '../../src/renderer/src/features/boards/mensagensStore.ts?raw'

const DIA = 24 * 60 * 60 * 1000
const AGORA = Date.parse('2026-12-01T13:50:00-03:00')

function board(id: string, widgets: Widget[] = []): Board {
  return { id, nome: id, criadoEm: 0, atualizadoEm: 0, origem: 'manual', widgets }
}

/** O exemplo como gravado: cada widget com um id. */
function doExemplo(chave: 'whatsapp' | 'semana'): Board {
  const exemplo = BOARDS_EXEMPLOS.find((item) => item.chave === chave)
  if (!exemplo) throw new Error(chave)
  return board(chave, exemplo.input.widgets.map((widget, index) => ({ ...widget, id: `w000000${index}` })))
}

function mensagem(id: string, at: number): BoardMensagem {
  return { id, chatId: '5511@s.whatsapp.net', chatName: 'Ana', chatKind: 'person', author: 'Ana', fromMe: false, at, type: 'text', text: id }
}

const tecla = (mods: { meta?: boolean; shift?: boolean; alt?: boolean; ctrl?: boolean }, code = 'KeyB') => ({
  code,
  metaKey: mods.meta ?? false,
  shiftKey: mods.shift ?? false,
  altKey: mods.alt ?? false,
  ctrlKey: mods.ctrl ?? false,
})

describe('alvo do item Boards e do ⌘⇧B (CA2, D8)', () => {
  const a = board('a')
  const b = board('b')

  it('o último aberto, se existe; senão o primeiro; sem boards, nenhum', () => {
    expect(alvoPadrao({ boards: [a, b] }, b.id)).toBe(b.id)
    expect(alvoPadrao({ boards: [a] }, b.id)).toBe(a.id)
    expect(alvoPadrao({ boards: [a, b] }, null)).toBe(a.id)
    expect(alvoPadrao({ boards: [] }, b.id)).toBeNull()
    expect(alvoPadrao(null, b.id)).toBeNull()
  })

  it('⌘⇧B abre; ⌘B, ⌘⇧⌥B e ⌃⇧B não', () => {
    expect(isBoardsShortcut(tecla({ meta: true, shift: true }))).toBe(true)
    expect(isBoardsShortcut(tecla({ meta: true }))).toBe(false)
    expect(isBoardsShortcut(tecla({ meta: true, shift: true, alt: true }))).toBe(false)
    expect(isBoardsShortcut(tecla({ ctrl: true, shift: true }))).toBe(false)
    expect(isBoardsShortcut(tecla({ meta: true, shift: true }, 'KeyT'))).toBe(false)
  })
})

describe('apagar navega uma vez só, para o seguinte (devolução do 184)', () => {
  const [a, b, c] = [board('a'), board('b'), board('c')]

  it('com 3 boards, apagar o do meio vai para o seguinte; o último vai para o anterior; o único, para o vazio', () => {
    expect(proximoAposApagar([a, b, c], 'b')).toBe('c')
    expect(proximoAposApagar([a, b, c], 'c')).toBe('b')
    expect(proximoAposApagar([b], 'b')).toBeNull()
  })

  it('o boards-changed chegando antes da resposta não redireciona a tela: ela espera quem apagou navegar', () => {
    // Antes de apagar: o board aberto.
    expect(destinoDaTela({ boards: [a, b, c] }, 'b', 'b', null)).toEqual({ tipo: 'board', board: b })
    // A lista nova chegou antes da resposta do delete: sem redirecionar para o primeiro.
    expect(destinoDaTela({ boards: [a, c] }, 'b', 'b', 'b')).toEqual({ tipo: 'esperar' })
    // Quem apagou navegou para o seguinte: só ele abre.
    expect(destinoDaTela({ boards: [a, c] }, 'c', 'b', 'b')).toEqual({ tipo: 'board', board: c })
    // Sem o apagar em curso, um id que sumiu continua indo para o último aberto ou o primeiro (D8).
    expect(destinoDaTela({ boards: [a, c] }, 'b', 'c', null)).toEqual({ tipo: 'redirecionar', id: 'c' })
    expect(destinoDaTela({ boards: [] }, undefined, null, null)).toEqual({ tipo: 'vazio' })
    expect(destinoDaTela(null, 'novo', null, null)).toEqual({ tipo: 'novo' })
  })
})

describe('domínios que o board assina (CA3, D9)', () => {
  it('"WhatsApp ao vivo": WhatsApp, triagem e as mensagens', () => {
    expect(dominiosDoBoard(doExemplo('whatsapp'))).toEqual(new Set(['whatsapp', 'triagem', 'whatsapp-mensagens']))
  })

  it('"Minha semana": tarefas, funil, email e reuniões (que já puxam as tarefas)', () => {
    expect(dominiosDoBoard(doExemplo('semana'))).toEqual(new Set(['tarefas', 'funil', 'email', 'reunioes']))
  })

  it('reuniões sozinhas puxam as tarefas; um board só com texto não assina nada', () => {
    const reunioes = doExemplo('semana').widgets.filter((widget) => widget.consulta?.dominio === 'reunioes')
    expect(dominiosDoBoard(board('r', reunioes))).toEqual(new Set(['reunioes', 'tarefas']))
    const texto: Widget = { id: 'w0000009', tipo: 'texto', titulo: 'Nota', pos: { col: 0, row: 0, w: 4, h: 1 }, consulta: null, opcoes: { texto: 'Oi', escritoEm: AGORA } }
    expect(dominiosDoBoard(board('t', [texto])).size).toBe(0)
    expect(dominiosDoBoard(null).size).toBe(0)
  })
})

describe('mensagem nova na janela (CA3, R8)', () => {
  it('a nova primeiro, sem repetir o id', () => {
    const lista = [mensagem('m2', AGORA - 2000), mensagem('m1', AGORA - 3000)]
    const nova = acrescentarMensagem(lista, mensagem('m3', AGORA - 1000), 7, AGORA)
    expect(nova.map((m) => m.id)).toEqual(['m3', 'm2', 'm1'])
    const repetida = acrescentarMensagem(nova, mensagem('m3', AGORA - 1000), 7, AGORA)
    expect(repetida.map((m) => m.id)).toEqual(['m3', 'm2', 'm1'])
  })

  it('tira a que saiu da janela e corta em 500', () => {
    const velha = mensagem('velha', AGORA - 2 * DIA)
    expect(acrescentarMensagem([velha], mensagem('nova', AGORA), 1, AGORA).map((m) => m.id)).toEqual(['nova'])
    const cheia = Array.from({ length: MENSAGENS_MAX }, (_, i) => mensagem(`m${i}`, AGORA - 1000 - i))
    const depois = acrescentarMensagem(cheia, mensagem('nova', AGORA), 7, AGORA)
    expect(MENSAGENS_MAX).toBe(500)
    expect(depois).toHaveLength(500)
    expect(depois[0]?.id).toBe('nova')
    expect(depois.at(-1)?.id).toBe(`m${MENSAGENS_MAX - 2}`)
  })

  it('o store das mensagens não usa o canal que zera as não lidas', () => {
    expect(textoDoMensagensStore).toContain('scribe:boards-whatsapp-mensagens')
    expect(textoDoMensagensStore).not.toContain('scribe:whatsapp-messages')
  })
})
