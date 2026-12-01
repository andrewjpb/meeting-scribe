// Contrato 186, CA1 a CA5: o "Pedir um board…" na tela (R13, R14, N1). A página renderizada com `react-dom/server` e o
// store semeado (o campo no vazio e em `/boards/novo`, a prévia com a faixa e a grade, o erro abaixo do campo, o
// "Pedindo…" desabilitado) e as ações do store com um `window.__scribeApi` falso: o pedido nunca grava, o Descartar
// não fala com o main e o Salvar grava uma vez só, com o rascunho como veio.
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes, UNSAFE_createMemoryHistory, type NavigateFunction } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Board, BoardRascunho, BoardsPedidoResult, Widget } from '../../src/shared/boards'
import { BOARDS_EXEMPLOS } from '../../src/shared/boards-exemplos'
import { DEFAULT_SETTINGS } from '../../src/shared/settings-defaults'
import { boardsPath, ROUTE_PATHS } from '../../src/shared/routes'
import { useSettings } from '../../src/renderer/src/app/settingsStore'
import { BoardsScreen } from '../../src/renderer/src/features/boards/BoardsScreen'
import { marcaDaPagina } from '../../src/renderer/src/features/boards/BoardsVazio'
import { PEDIDO_SEM_IA_TEXTO, useBoards, type PedidoBoard } from '../../src/renderer/src/features/boards/boardsStore'
import { useMensagensBoards } from '../../src/renderer/src/features/boards/mensagensStore'
import { salvarPrevia } from '../../src/renderer/src/features/boards/PreviaBoard'
import { useTriagem } from '../../src/renderer/src/features/whatsapp/triagemStore'
import { useWhatsApp } from '../../src/renderer/src/features/whatsapp/whatsappStore'

vi.mock('zustand', async (original) => (await import('./zustand-ssr')).withCurrentState(await original()))

const AGORA = Date.now()
const exemplo = BOARDS_EXEMPLOS.find((item) => item.chave === 'whatsapp')
if (!exemplo) throw new Error('exemplo whatsapp')
const WIDGETS: Widget[] = exemplo.input.widgets.slice(0, 3).map((widget, index) => ({ ...widget, id: `p000000${index}` }))
const RASCUNHO: BoardRascunho = { nome: 'Conversas de hoje', widgets: WIDGETS, aviso: null }
const BOARD: Board = { id: '0b6f2c1e-3a4d-4c5b-8e9f-0a1b2c3d4e5f', nome: 'WhatsApp ao vivo', criadoEm: AGORA, atualizadoEm: AGORA, origem: 'exemplo', widgets: WIDGETS }
const PEDIDO_PARADO: PedidoBoard = { texto: '', estado: 'parado', rascunho: null, reparado: false, erro: null }

type Invoke = (channel: string, request?: unknown) => Promise<unknown>
let invoke: ReturnType<typeof vi.fn<Invoke>>

/** O canal `scribe:boards-pedir` responde `pedir`; o `scribe:boards-save` grava com o id `novo-id`; os outros não respondem. */
function api(pedir: () => Promise<BoardsPedidoResult>): void {
  invoke = vi.fn<Invoke>((channel) => {
    if (channel === 'scribe:boards-pedir') return pedir()
    if (channel === 'scribe:boards-save') return Promise.resolve({ ok: true, id: 'novo-id' })
    return new Promise(() => undefined)
  })
  vi.stubGlobal('window', { __scribeApi: { invoke, send: vi.fn(), on: vi.fn(() => () => undefined) } })
}

const chamadas = (channel: string): unknown[][] => invoke.mock.calls.filter((call) => call[0] === channel)

function render(path: string): string {
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={ROUTE_PATHS.boards} element={<BoardsScreen />} />
      </Routes>
    </MemoryRouter>,
  )
}

const semear = (pedido: Partial<PedidoBoard>): void => useBoards.setState({ pedido: { ...PEDIDO_PARADO, ...pedido } })

beforeEach(() => {
  api(() => new Promise(() => undefined))
  useSettings.setState({ settings: { ...DEFAULT_SETTINGS }, loaded: true })
  useBoards.setState({ view: { boards: [] }, erro: null, apagando: null, pedido: PEDIDO_PARADO })
  useWhatsApp.setState({ status: null, chats: null })
  useTriagem.setState({ etiquetas: {}, status: null })
  useMensagensBoards.setState({ porDias: {} })
})
afterEach(() => vi.unstubAllGlobals())

describe('o campo na tela (CA1, R13)', () => {
  it('sem boards, /boards tem o campo e o "Pedir" dentro do lugar do pedido', () => {
    const html = render('/boards')
    const slot = html.slice(html.indexOf('data-boards-pedir-slot'), html.indexOf('Exemplos'))
    expect(slot).toMatch(/<input[^>]*data-boards-pedir=""[^>]*placeholder="Pedir um board…"/)
    expect(slot).toContain('maxLength="500"')
    expect(slot).toMatch(/data-board-action="pedir"[^>]*><span>Pedir<\/span>/)
  })

  it('/boards/novo com boards também tem o campo e os dois exemplos', () => {
    useBoards.setState({ view: { boards: [BOARD] } })
    const html = render(boardsPath('novo'))
    expect(html).toContain('data-boards-pedir=""')
    expect(html).toContain('data-board-exemplo="whatsapp"')
    expect(html).toContain('data-board-exemplo="semana"')
    expect(html).not.toContain('data-board-previa')
  })
})

describe('a prévia (CA2, R14)', () => {
  it('a faixa, os 3 widgets do rascunho, nenhum exemplo e nada de estilo inline', () => {
    semear({ texto: 'conversas de hoje', estado: 'previa', rascunho: RASCUNHO })
    const html = render('/boards')
    expect(html).toContain('data-board-previa')
    expect(html).toContain('Prévia do board pedido')
    expect(html).toContain('3 widgets')
    expect(html).toContain('Nada é salvo antes de Salvar.')
    expect(html).toContain('data-board-action="salvar-previa"')
    expect(html).toContain('data-board-action="descartar-previa"')
    expect(html.match(/data-board-widget="/g)).toHaveLength(3)
    expect(html).not.toContain('data-board-exemplo')
    expect(html).not.toContain('Nenhum board ainda')
    // O campo continua com o texto pedido.
    expect(html).toMatch(/data-boards-pedir=""[^>]*value="conversas de hoje"/)
    expect(html).not.toContain('style=')
  })

  it('o aviso da IA aparece abaixo da faixa; o reparo não aparece', () => {
    semear({ estado: 'previa', rascunho: { ...RASCUNHO, aviso: 'Não há dado de agenda; usei as tarefas.' }, reparado: true })
    const html = render(boardsPath('novo'))
    expect(html).toContain('Não há dado de agenda; usei as tarefas.')
    expect(html).not.toMatch(/repar/i)
  })
})

describe('o store do pedido (CA3, R14, N1)', () => {
  it('pedir devolve a prévia sem gravar; descartar limpa sem falar com o main; salvar grava uma vez com o rascunho', async () => {
    api(() => Promise.resolve({ ok: true, rascunho: RASCUNHO, reparado: false }))
    useBoards.getState().setTextoPedido('  conversas de hoje ')
    await useBoards.getState().pedir()
    expect(chamadas('scribe:boards-pedir')).toEqual([['scribe:boards-pedir', { pedido: 'conversas de hoje' }]])
    expect(useBoards.getState().pedido).toMatchObject({ estado: 'previa', rascunho: RASCUNHO, texto: '  conversas de hoje ' })
    expect(chamadas('scribe:boards-save')).toHaveLength(0)

    const antes = invoke.mock.calls.length
    useBoards.getState().descartar()
    expect(useBoards.getState().pedido).toMatchObject({ estado: 'parado', rascunho: null })
    expect(invoke.mock.calls.length).toBe(antes)

    useBoards.getState().setTextoPedido('conversas de hoje')
    await useBoards.getState().pedir()
    const [id, segundo] = await Promise.all([useBoards.getState().salvarRascunho(), useBoards.getState().salvarRascunho()])
    expect(id).toBe('novo-id')
    expect(segundo).toBeNull()
    expect(chamadas('scribe:boards-save')).toEqual([['scribe:boards-save', { board: { nome: 'Conversas de hoje', origem: 'assistente', widgets: WIDGETS } }]])
    expect(useBoards.getState().pedido).toEqual(PEDIDO_PARADO)
  })

  it('a resposta de um pedido descartado enquanto a IA respondia não volta para a tela', async () => {
    let responder: (result: BoardsPedidoResult) => void = () => undefined
    api(() => new Promise((resolve) => (responder = resolve)))
    useBoards.getState().setTextoPedido('conversas')
    const pedido = useBoards.getState().pedir()
    useBoards.getState().descartar()
    responder({ ok: true, rascunho: RASCUNHO, reparado: false })
    await pedido
    expect(useBoards.getState().pedido).toEqual(PEDIDO_PARADO)
  })
})

describe('os erros do pedido (CA4, D15)', () => {
  it('invalido: estado erro, a mensagem em role="status" e o texto mantido', async () => {
    api(() => Promise.resolve({ ok: false, erro: 'invalido', mensagem: 'A IA não montou um board válido: widgets.0.tipo: tipo desconhecido.' }))
    useBoards.getState().setTextoPedido('um board estranho')
    await useBoards.getState().pedir()
    expect(useBoards.getState().pedido).toMatchObject({ estado: 'erro', texto: 'um board estranho', rascunho: null })
    const html = render('/boards')
    expect(html).toContain('<p role="status" class="text-13 text-rec">A IA não montou um board válido: widgets.0.tipo: tipo desconhecido.</p>')
    expect(html).toMatch(/data-boards-pedir=""[^>]*value="um board estranho"/)
  })

  it('sem-dado mostra a frase da IA', async () => {
    api(() => Promise.resolve({ ok: false, erro: 'sem-dado', mensagem: 'O app não guarda o clima; não há widget para isso.' }))
    useBoards.getState().setTextoPedido('o clima')
    await useBoards.getState().pedir()
    expect(render('/boards')).toContain('O app não guarda o clima; não há widget para isso.')
  })

  it.each(['timeout', 'sem-claude'] as const)('%s mostra a mensagem que veio do main', async (erro) => {
    api(() => Promise.resolve({ ok: false, erro, mensagem: `texto de ${erro}` }))
    useBoards.getState().setTextoPedido('qualquer')
    await useBoards.getState().pedir()
    expect(render('/boards')).toContain(`<p role="status" class="text-13 text-rec">texto de ${erro}</p>`)
  })

  it('exceção de transporte → "Não foi possível falar com a IA agora."', async () => {
    api(() => Promise.reject(new Error('canal recusado')))
    useBoards.getState().setTextoPedido('qualquer')
    await useBoards.getState().pedir()
    expect(PEDIDO_SEM_IA_TEXTO).toBe('Não foi possível falar com a IA agora.')
    expect(useBoards.getState().pedido).toMatchObject({ estado: 'erro', erro: PEDIDO_SEM_IA_TEXTO, texto: 'qualquer' })
  })

  it('com o texto vazio (ou só espaços), pedir não chama o canal', async () => {
    useBoards.getState().setTextoPedido('   ')
    await useBoards.getState().pedir()
    expect(invoke).not.toHaveBeenCalled()
    expect(useBoards.getState().pedido.estado).toBe('parado')
  })
})

describe('pedindo (CA5)', () => {
  it('o botão diz "Pedindo…" e fica desabilitado; o campo fica só leitura', () => {
    semear({ texto: 'conversas', estado: 'pedindo' })
    const html = render('/boards')
    expect(html).toMatch(/<button type="button" data-board-action="pedir" disabled=""[^>]*><span>Pedindo…<\/span>/)
    expect(html).toMatch(/data-boards-pedir=""[^>]*readOnly=""/)
  })

  it('um segundo pedido durante o primeiro não chama o canal de novo', async () => {
    useBoards.getState().setTextoPedido('conversas')
    void useBoards.getState().pedir()
    await useBoards.getState().pedir()
    expect(chamadas('scribe:boards-pedir')).toHaveLength(1)
  })
})

describe('a prévia bloqueia um novo pedido (devolução do 186)', () => {
  it('com a prévia aberta, "Pedir" fica desabilitado e o store não pede; depois de Descartar, volta', async () => {
    semear({ texto: 'conversas', estado: 'previa', rascunho: RASCUNHO })
    expect(render('/boards')).toMatch(/<button type="button" data-board-action="pedir" disabled=""[^>]*><span>Pedir<\/span>/)
    await useBoards.getState().pedir()
    expect(invoke).not.toHaveBeenCalled()

    useBoards.getState().descartar()
    useBoards.getState().setTextoPedido('conversas')
    expect(render('/boards')).toMatch(/<button type="button" data-board-action="pedir" class="[^"]*"><span>Pedir<\/span>/)
  })
})

describe('Salvar a prévia navega uma vez só (devolução do 186)', () => {
  /** O `navigate` do router sobre um histórico em memória. */
  const navegador = (history: ReturnType<typeof UNSAFE_createMemoryHistory>): NavigateFunction =>
    ((to: string, options?: { replace?: boolean }) => (options?.replace ? history.replace(to) : history.push(to))) as NavigateFunction

  it('o boards-changed chega antes da resposta (o BoardsScreen já redirecionou): uma única entrada no histórico', async () => {
    const history = UNSAFE_createMemoryHistory({ initialEntries: ['/boards'] })
    invoke = vi.fn<Invoke>((channel) => {
      if (channel !== 'scribe:boards-save') return new Promise(() => undefined)
      // O evento chega primeiro e o `<Navigate replace>` do BoardsScreen leva ao board novo.
      useBoards.setState({ view: { boards: [{ ...BOARD, id: 'novo-id' }] } })
      history.replace(boardsPath('novo-id'))
      return Promise.resolve({ ok: true, id: 'novo-id' })
    })
    vi.stubGlobal('window', { __scribeApi: { invoke, send: vi.fn(), on: vi.fn(() => () => undefined) } })
    semear({ texto: 'conversas', estado: 'previa', rascunho: RASCUNHO })
    await salvarPrevia(navegador(history), () => true)
    expect(history.location.pathname).toBe(boardsPath('novo-id'))
    expect(history.index).toBe(0)
  })

  it('contrato 188: o Salvar limpa o pedido e a prévia desmonta antes da resposta; com a marca da página, o board abre', async () => {
    const history = UNSAFE_createMemoryHistory({ initialEntries: [boardsPath('novo')] })
    api(() => new Promise(() => undefined))
    semear({ texto: 'conversas', estado: 'previa', rascunho: RASCUNHO })
    // A marca da página continua; a da prévia (o código de antes) sai quando o pedido é limpo, como no desmontar.
    const pagina = marcaDaPagina()
    const previa = marcaDaPagina()
    const off = useBoards.subscribe((state) => {
      if (state.pedido.rascunho === null) previa.sair()
    })
    await salvarPrevia(navegador(history), pagina.naPagina)
    off()
    expect(previa.naPagina()).toBe(false)
    expect(history.location.pathname).toBe(boardsPath('novo-id'))
    expect(history.index).toBe(0)
  })

  it('contrato 188: com a marca da prévia (o código de antes), o mesmo Salvar não abriria o board', async () => {
    const history = UNSAFE_createMemoryHistory({ initialEntries: [boardsPath('novo')] })
    api(() => new Promise(() => undefined))
    semear({ texto: 'conversas', estado: 'previa', rascunho: RASCUNHO })
    const previa = marcaDaPagina()
    const off = useBoards.subscribe((state) => {
      if (state.pedido.rascunho === null) previa.sair()
    })
    await salvarPrevia(navegador(history), previa.naPagina)
    off()
    expect(history.location.pathname).toBe(boardsPath('novo'))
  })

  it('contrato 188: a página que sai durante a gravação não é puxada de volta', async () => {
    const history = UNSAFE_createMemoryHistory({ initialEntries: [boardsPath('novo')] })
    const pagina = marcaDaPagina()
    invoke = vi.fn<Invoke>((channel) => {
      if (channel !== 'scribe:boards-save') return new Promise(() => undefined)
      pagina.sair()
      history.push('/reunioes')
      return Promise.resolve({ ok: true, id: 'novo-id' })
    })
    vi.stubGlobal('window', { __scribeApi: { invoke, send: vi.fn(), on: vi.fn(() => () => undefined) } })
    semear({ texto: 'conversas', estado: 'previa', rascunho: RASCUNHO })
    await salvarPrevia(navegador(history), pagina.naPagina)
    expect(history.location.pathname).toBe('/reunioes')
  })

  it('fora da página, gravar não puxa o usuário de volta', async () => {
    const history = UNSAFE_createMemoryHistory({ initialEntries: ['/reunioes'] })
    api(() => new Promise(() => undefined))
    semear({ texto: 'conversas', estado: 'previa', rascunho: RASCUNHO })
    await salvarPrevia(navegador(history), () => false)
    expect(chamadas('scribe:boards-save')).toHaveLength(1)
    expect(history.location.pathname).toBe('/reunioes')
  })
})
