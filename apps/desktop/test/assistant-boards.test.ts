// Contrato 187: os cartões dos boards no Assistente. O bloco `board-criar` validado pelo catálogo (CA1), o `board-editar`
// resolvido contra os boards do app (CA2), o "Confirmar" pelo store dos boards num diretório temporário (CA3), o "Abrir" da
// tela Boards (CA4), o histórico e o cartão gravado na conversa. Nenhuma chamada ao modelo.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { BOARD_MUDOU_TEXT, BOARD_SUMIU_TEXT, type ChatAction, type ChatActionBoardCriar, type ChatActionBoardEditar, type OpenAction } from '../src/shared/assistant'
import { BOARD_WIDGETS_MAX, type Board, type WidgetProposto } from '../src/shared/boards'
import { BOARDS_EXEMPLOS } from '../src/shared/boards-exemplos'
import { sobrepoe } from '../src/shared/boards-grade'
import { validarBoardProposto } from '../src/shared/boards-schema'
import type { Chat } from '../src/shared/chat'
import { actionsHistory, aplicarEdicaoDoBoard, createChatActions, extractActions, type ActionResolver } from '../src/main/chat/actions'
import { chatActionSchema, createFileChatStore } from '../src/main/chat/store'
import { createBoardsStore, type BoardsStore } from '../src/main/boards/store'

const SP = 'America/Sao_Paulo'
const NOW = Date.parse('2026-12-01T10:00:00-03:00')
const ISO = new Date(NOW).toISOString()

const block = (json: unknown): string => `\`\`\`lap-acao\n${JSON.stringify(json)}\n\`\`\``

const VENCIDAS: WidgetProposto = { tipo: 'numero', titulo: 'Tarefas vencidas', consulta: { dominio: 'tarefas', filtros: [{ campo: 'vencida', op: 'igual', valor: true }], metrica: 'contagem' } }
const POR_RESPONSAVEL: WidgetProposto = {
  tipo: 'barra',
  titulo: 'Vencidas por responsável',
  consulta: { dominio: 'tarefas', filtros: [{ campo: 'vencida', op: 'igual', valor: true }], agrupar: 'responsavel', metrica: 'contagem' },
}
const FUNIL_POR_ETAPA: WidgetProposto = {
  tipo: 'barra',
  titulo: 'Funil por etapa',
  consulta: { dominio: 'funil', filtros: [{ campo: 'tipoEtapa', op: 'igual', valor: 'aberta' }], agrupar: 'etapa', metrica: 'contagem' },
}
const REUNIOES_DA_SEMANA: WidgetProposto = {
  tipo: 'lista',
  titulo: 'Reuniões da semana',
  consulta: { dominio: 'reunioes', filtros: [], ordenar: { campo: 'data', direcao: 'desc' }, limite: 10, janela: { dias: 7 } },
  opcoes: { titulo: 'titulo' },
}

const BOARD_ID = '0b6f2c1e-3a4d-4c5b-8e9f-0a1b2c3d4e5f'
/** O "Minha semana" dos exemplos, com 6 widgets e ids fixos. */
function minhaSemana(id = BOARD_ID): Board {
  const exemplo = BOARDS_EXEMPLOS.find((item) => item.chave === 'semana')
  if (!exemplo) throw new Error('semana')
  return { id, nome: exemplo.nome, criadoEm: NOW, atualizadoEm: NOW, origem: 'exemplo', widgets: exemplo.input.widgets.map((widget, index) => ({ ...widget, id: `w000000${index}` })) }
}

/** Um board com 16 números de 3×1 (quatro por linha). */
function cheio(): Board {
  const widgets = Array.from({ length: BOARD_WIDGETS_MAX }, (_, i) => ({ ...VENCIDAS, id: `n${String(i).padStart(7, '0')}`, pos: { col: (i % 4) * 3, row: Math.floor(i / 4), w: 3, h: 1 } }))
  return { id: '11111111-2222-4333-8444-555555555555', nome: 'Cheio', criadoEm: NOW, atualizadoEm: NOW, origem: 'manual', widgets } as Board
}

function resolver(boards: readonly Board[] | null = [minhaSemana()], patch: Partial<ActionResolver> = {}): ActionResolver {
  let n = 0
  return { boards: () => Promise.resolve(boards), now: () => NOW, timeZone: () => SP, newId: () => `a${++n}`, ...patch }
}

const semSobreposicao = (widgets: readonly { pos: { col: number; row: number; w: number; h: number } }[]): boolean =>
  widgets.every((a, i) => widgets.every((b, j) => i === j || !sobrepoe(a.pos, b.pos)))

let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'assistente-boards-'))
})
afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

const chatWith = (actions: ChatAction[]): Chat => ({
  id: 'c1',
  meetingId: null,
  title: 'Boards',
  createdAt: ISO,
  messages: [
    { role: 'user', text: 'Pedido', at: ISO },
    { role: 'assistant', text: 'Proposta', at: ISO, actions },
  ],
  scope: { kind: 'all' },
  model: null,
  thinkMore: false,
})
const ref = (actionId: string) => ({ chatId: 'c1', index: 1, actionId })

describe('CA1: o bloco board-criar', () => {
  it('três widgets válidos viram um cartão com ids e posições sem sobreposição, e o bloco sai do texto', async () => {
    const out = await extractActions(`Montei o board.\n\n${block({ tipo: 'board-criar', nome: 'Tarefas e funil', widgets: [VENCIDAS, POR_RESPONSAVEL, FUNIL_POR_ETAPA] })}`, resolver())
    expect(out.actions).toHaveLength(1)
    const card = out.actions[0] as ChatActionBoardCriar
    expect(card).toMatchObject({ kind: 'board-criar', status: 'proposed', nome: 'Tarefas e funil', error: null, boardId: null, aviso: null })
    expect(card.widgets).toHaveLength(3)
    expect(new Set(card.widgets.map((w) => w.id)).size).toBe(3)
    expect(card.widgets.every((w) => w.id.length === 8)).toBe(true)
    expect(semSobreposicao(card.widgets)).toBe(true)
    expect(out.text).toBe('Montei o board.')
    // O cartão gravado passa no esquema da conversa.
    expect(chatActionSchema.safeParse(card).success).toBe(true)
  })

  it('o campo fora do catálogo vira o cartão com o erro e sem widgets; o aviso só com espaços vira null', async () => {
    const [card] = (await extractActions(block({ tipo: 'board-criar', nome: 'Cor', widgets: [{ ...VENCIDAS, cor: 'azul' }], aviso: '   ' }), resolver())).actions
    expect(card).toMatchObject({ kind: 'board-criar', widgets: [], aviso: null })
    expect((card as ChatActionBoardCriar).error).toContain('cor')
    const [comAviso] = (await extractActions(block({ tipo: 'board-criar', nome: 'Ok', widgets: [VENCIDAS], aviso: '  Sem dado de caixa.  ' }), resolver())).actions
    expect(comAviso).toMatchObject({ aviso: 'Sem dado de caixa.', error: null })
    // O esquema compartilhado (o mesmo do one-shot) também lê só espaços como sem aviso.
    const [soEspacos] = (await extractActions(block({ tipo: 'board-criar', nome: 'Ok', widgets: [VENCIDAS], aviso: '   ' }), resolver())).actions
    expect(soEspacos).toMatchObject({ aviso: null, error: null })
    expect(validarBoardProposto({ nome: 'Ok', widgets: [], aviso: ' \n ' }, { now: NOW, newId: () => 'abcdefgh' })).toMatchObject({ ok: true, rascunho: { aviso: null } })
  })

  it('nove widgets: o zod reprova e o bloco fica no texto', async () => {
    const texto = block({ tipo: 'board-criar', nome: 'Demais', widgets: Array.from({ length: 9 }, () => VENCIDAS) })
    const out = await extractActions(texto, resolver())
    expect(out.actions).toEqual([])
    expect(out.text).toBe(texto)
  })

  it('dois blocos de board: um cartão só, o segundo fica no texto', async () => {
    const segundo = block({ tipo: 'board-editar', board: 'Minha semana', adicionar: [VENCIDAS] })
    const out = await extractActions(`${block({ tipo: 'board-criar', nome: 'Um', widgets: [VENCIDAS] })}\n${segundo}`, resolver())
    expect(out.actions.map((a) => a.kind)).toEqual(['board-criar'])
    expect(out.text).toBe(segundo)
  })
})

describe('CA2: o bloco board-editar', () => {
  it('pelo nome sem acento e sem caixa, com um widget a adicionar', async () => {
    const [card] = (await extractActions(block({ tipo: 'board-editar', board: 'minha semana', adicionar: [REUNIOES_DA_SEMANA] }), resolver())).actions
    const editar = card as ChatActionBoardEditar
    expect(editar).toMatchObject({ kind: 'board-editar', boardId: BOARD_ID, boardNome: 'Minha semana', antes: 6, sai: [], substitui: [], nomeNovo: null, error: null })
    expect(editar.entra).toHaveLength(1)
    expect(editar.entra[0]?.id).toHaveLength(8)
    expect(minhaSemana().widgets.map((w) => w.id)).not.toContain(editar.entra[0]?.id)
    expect(chatActionSchema.safeParse(editar).success).toBe(true)
    const acento = await extractActions(block({ tipo: 'board-editar', board: 'MÍNHA  Semana', adicionar: [REUNIOES_DA_SEMANA] }), resolver())
    expect(acento.actions).toHaveLength(1)
  })

  it('pelo id curto também acha; o board que não existe fica no texto; bloqueado também', async () => {
    expect((await extractActions(block({ tipo: 'board-editar', board: BOARD_ID.slice(0, 8), nome: 'Semana' }), resolver())).actions[0]).toMatchObject({ boardId: BOARD_ID, nomeNovo: 'Semana' })
    const nenhum = await extractActions(block({ tipo: 'board-editar', board: 'Outro', adicionar: [VENCIDAS] }), resolver())
    expect(nenhum.actions).toEqual([])
    expect((await extractActions(block({ tipo: 'board-editar', board: 'Minha semana', adicionar: [VENCIDAS] }), resolver(null))).actions).toEqual([])
    // Sem nenhum dos quatro campos, o bloco não passa.
    expect((await extractActions(block({ tipo: 'board-editar', board: 'Minha semana' }), resolver())).actions).toEqual([])
  })

  it('remover um id desconhecido dá erro; o que existe vai para "sai"; a substituição guarda o antigo', async () => {
    const [desconhecido] = (await extractActions(block({ tipo: 'board-editar', board: 'Minha semana', remover: ['zzzzzzzz'] }), resolver())).actions
    expect((desconhecido as ChatActionBoardEditar).error).toBe('O widget zzzzzzzz não existe neste board.')
    const [troca] = (await extractActions(block({ tipo: 'board-editar', board: 'Minha semana', remover: ['w0000000'], substituir: [{ id: 'w0000001', widget: VENCIDAS }] }), resolver())).actions
    const editar = troca as ChatActionBoardEditar
    expect(editar.error).toBeNull()
    expect(editar.sai.map((w) => w.id)).toEqual(['w0000000'])
    expect(editar.substitui).toHaveLength(1)
    expect(editar.substitui[0]).toMatchObject({ de: 'w0000001', antigo: { id: 'w0000001', titulo: 'Para hoje' }, widget: { titulo: 'Tarefas vencidas' } })
  })

  it('um board com 16 widgets mais um: "passaria de 16"', async () => {
    const [card] = (await extractActions(block({ tipo: 'board-editar', board: 'Cheio', adicionar: [VENCIDAS] }), resolver([cheio()]))).actions
    expect((card as ChatActionBoardEditar).error).toContain('passaria de 16')
  })
})

describe('CA3: o "Confirmar" pelo store dos boards', () => {
  async function montar(boards: BoardsStore, actions: ChatAction[]) {
    const store = createFileChatStore({ dir: join(dir, 'chats') })
    await store.save(chatWith(actions))
    return { store, chatActions: createChatActions({ store, boards, timeZone: () => SP, now: () => NOW }) }
  }

  it('criar grava um board do assistente, o cartão vira done com o id; a segunda vez não grava de novo', async () => {
    const boards = createBoardsStore({ dir: join(dir, 'boards'), now: () => NOW })
    const [card] = (await extractActions(block({ tipo: 'board-criar', nome: 'Tarefas e funil', widgets: [VENCIDAS, POR_RESPONSAVEL, FUNIL_POR_ETAPA] }), resolver([]))).actions
    const { store, chatActions } = await montar(boards, [card as ChatAction])
    const id = (card as ChatAction).id
    const result = await chatActions.board(ref(id))
    expect(result.ok).toBe(true)
    const lista = (await boards.list()).boards
    expect(lista).toHaveLength(1)
    expect(lista[0]).toMatchObject({ nome: 'Tarefas e funil', origem: 'assistente' })
    expect(lista[0]?.widgets).toHaveLength(3)
    const gravado = (await store.get('c1'))?.messages[1]?.actions?.[0]
    expect(gravado).toMatchObject({ status: 'done', result: 'Board criado', boardId: lista[0]?.id })
    expect(await chatActions.board(ref(id))).toEqual({ ok: false, error: 'done' })
    expect((await boards.list()).boards).toHaveLength(1)
    // Pedido fora do formato e o cartão com erro não gravam.
    expect(await chatActions.board({ ...ref(id), extra: 1 })).toEqual({ ok: false, error: 'invalid' })
  })

  it('o cartão com erro não grava', async () => {
    const boards = createBoardsStore({ dir: join(dir, 'boards'), now: () => NOW })
    const [card] = (await extractActions(block({ tipo: 'board-criar', nome: 'Cor', widgets: [{ ...VENCIDAS, cor: 'azul' }] }), resolver([]))).actions
    const { chatActions } = await montar(boards, [card as ChatAction])
    expect(await chatActions.board(ref((card as ChatAction).id))).toEqual({ ok: false, error: 'invalid' })
    expect((await boards.list()).boards).toEqual([])
  })

  it('editar: o widget novo entra no primeiro lugar livre sem mexer nos outros; o nome novo vale', async () => {
    const boards = createBoardsStore({ dir: join(dir, 'boards'), now: () => NOW })
    const semana = minhaSemana()
    const saved = await boards.save({ nome: semana.nome, origem: 'exemplo', widgets: semana.widgets })
    if (!saved.ok || !saved.id) throw new Error('save')
    const antes = (await boards.list()).boards[0] as Board
    const [card] = (await extractActions(block({ tipo: 'board-editar', board: 'Minha semana', nome: 'Semana', adicionar: [VENCIDAS] }), resolver([antes]))).actions
    const { store, chatActions } = await montar(boards, [card as ChatAction])
    expect((await chatActions.board(ref((card as ChatAction).id))).ok).toBe(true)
    const depois = (await boards.list()).boards[0] as Board
    expect(depois.nome).toBe('Semana')
    expect(depois.origem).toBe('exemplo')
    expect(depois.widgets).toHaveLength(7)
    expect(depois.widgets.slice(0, 6).map((w) => [w.id, w.pos])).toEqual(antes.widgets.map((w) => [w.id, w.pos]))
    // As linhas 0 a 3 do exemplo estão cheias: o primeiro lugar livre é o começo da linha 4.
    expect(depois.widgets[6]?.pos).toEqual({ col: 0, row: 4, w: 3, h: 1 })
    expect(semSobreposicao(depois.widgets)).toBe(true)
    expect((await store.get('c1'))?.messages[1]?.actions?.[0]).toMatchObject({ status: 'done', result: 'Board atualizado' })
  })

  it('o widget de "sai" apagado antes por outro caminho: failed "O board mudou…" e o board não muda; o board apagado: "não existe mais"', async () => {
    const boards = createBoardsStore({ dir: join(dir, 'boards'), now: () => NOW })
    const semana = minhaSemana()
    await boards.save({ nome: semana.nome, origem: 'exemplo', widgets: semana.widgets })
    const antes = (await boards.list()).boards[0] as Board
    const [card] = (await extractActions(block({ tipo: 'board-editar', board: 'Minha semana', remover: ['w0000000'], adicionar: [VENCIDAS] }), resolver([antes]))).actions
    // Outro caminho (a tela) tira o widget antes do clique.
    await boards.save({ id: antes.id, nome: antes.nome, origem: antes.origem, widgets: antes.widgets.filter((w) => w.id !== 'w0000000') })
    const mudado = (await boards.list()).boards[0] as Board
    const { store, chatActions } = await montar(boards, [card as ChatAction])
    expect((await chatActions.board(ref((card as ChatAction).id))).ok).toBe(true)
    expect((await store.get('c1'))?.messages[1]?.actions?.[0]).toMatchObject({ status: 'failed', error: BOARD_MUDOU_TEXT })
    expect((await boards.list()).boards[0]).toEqual(mudado)

    const [outro] = (await extractActions(block({ tipo: 'board-editar', board: 'Minha semana', adicionar: [VENCIDAS] }), resolver([mudado]))).actions
    await boards.delete(mudado.id)
    const segunda = await montar(boards, [outro as ChatAction])
    expect((await segunda.chatActions.board(ref((outro as ChatAction).id))).ok).toBe(true)
    expect((await segunda.store.get('c1'))?.messages[1]?.actions?.[0]).toMatchObject({ status: 'failed', error: BOARD_SUMIU_TEXT })
  })

  it('a substituição herda a posição do substituído quando cabe; senão vai para o primeiro lugar livre', () => {
    const atual = minhaSemana()
    const trocaCabe = { ...VENCIDAS, id: 'novo0001', pos: { col: 0, row: 9, w: 3, h: 1 } } as Board['widgets'][number]
    const cabe = aplicarEdicaoDoBoard(atual, { sai: [], entra: [], substitui: [{ de: 'w0000000', widget: trocaCabe, antigo: atual.widgets[0] as Board['widgets'][number] }] })
    expect(cabe.map((w) => w.id)).toEqual(['novo0001', 'w0000001', 'w0000002', 'w0000003', 'w0000004', 'w0000005'])
    expect(cabe[0]?.pos).toEqual({ col: 0, row: 0, w: 3, h: 1 })
    // Larga demais para o lugar do número 3×1 (bate no vizinho): vai para o primeiro lugar livre.
    const larga = { ...trocaCabe, id: 'novo0002', pos: { col: 0, row: 9, w: 6, h: 1 } }
    const naoCabe = aplicarEdicaoDoBoard(atual, { sai: [], entra: [], substitui: [{ de: 'w0000000', widget: larga, antigo: atual.widgets[0] as Board['widgets'][number] }] })
    expect(naoCabe[0]?.id).toBe('novo0002')
    expect(naoCabe[0]?.pos).not.toEqual({ col: 0, row: 0, w: 6, h: 1 })
    expect(semSobreposicao(naoCabe)).toBe(true)
  })
})

describe('CA4: o "Abrir" da tela Boards', () => {
  it('sem alvo, a tela; pelo nome, o id inteiro e o rótulo com o nome; o que não existe fica no texto', async () => {
    const [tela] = (await extractActions(block({ tipo: 'abrir', tela: 'boards' }), resolver())).actions
    expect(tela).toMatchObject({ kind: 'abrir', screen: 'boards', target: null, label: 'Abrir Boards' })
    const [board] = (await extractActions(block({ tipo: 'abrir', tela: 'boards', alvo: 'Minha semana' }), resolver())).actions as OpenAction[]
    expect(board).toMatchObject({ screen: 'boards', target: BOARD_ID })
    expect(board?.label).toContain('Minha semana')
    expect((await extractActions(block({ tipo: 'abrir', tela: 'boards', alvo: 'Não existe' }), resolver())).actions).toEqual([])
  })
})

describe('histórico dos cartões dos boards', () => {
  it('as linhas do criar e do editar, com o estado', async () => {
    const [criar] = (await extractActions(block({ tipo: 'board-criar', nome: 'Tarefas e funil', widgets: [VENCIDAS, FUNIL_POR_ETAPA] }), resolver())).actions
    const [editar] = (await extractActions(block({ tipo: 'board-editar', board: 'Minha semana', remover: ['w0000000'], adicionar: [VENCIDAS] }), resolver())).actions
    const texto = actionsHistory([criar as ChatAction, { ...(editar as ChatAction), status: 'done', result: 'Board atualizado' } as ChatAction])
    expect(texto).toContain('- board "Tarefas e funil" com 2 widgets (esperando o clique)')
    expect(texto).toContain('- edição do board "Minha semana": entra 1, sai 1 (Board atualizado)')
  })
})
