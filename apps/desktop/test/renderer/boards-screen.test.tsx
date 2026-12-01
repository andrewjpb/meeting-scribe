// Contrato 184, CA4 a CA6: a tela Boards renderizada com `react-dom/server` (sem DOM) e os stores semeados: o estado
// vazio com os dois exemplos (R13, R6), o board aberto com o cabeçalho e a grade nas posições do exemplo (R11), os
// widgets do WhatsApp desligado e o widget que deixou de valer (R19, R9), e nada de estilo inline nem de modal (R11).
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Board, BoardMensagem } from '../../src/shared/boards'
import { BOARDS_EXEMPLOS } from '../../src/shared/boards-exemplos'
import { DEFAULT_SETTINGS } from '../../src/shared/settings-defaults'
import { boardsPath, ROUTE_PATHS } from '../../src/shared/routes'
import type { WhatsAppChat, WhatsAppStatus } from '../../src/shared/whatsapp'
import { useSettings } from '../../src/renderer/src/app/settingsStore'
import { BoardCabecalho } from '../../src/renderer/src/features/boards/BoardCabecalho'
import { BoardsScreen } from '../../src/renderer/src/features/boards/BoardsScreen'
import { useBoards } from '../../src/renderer/src/features/boards/boardsStore'
import { useMensagensBoards } from '../../src/renderer/src/features/boards/mensagensStore'
import { useTriagem } from '../../src/renderer/src/features/whatsapp/triagemStore'
import { useWhatsApp } from '../../src/renderer/src/features/whatsapp/whatsappStore'

vi.mock('zustand', async (original) => (await import('./zustand-ssr')).withCurrentState(await original()))

const ID = '0b6f2c1e-3a4d-4c5b-8e9f-0a1b2c3d4e5f'
const AGORA = Date.now()

function doExemplo(chave: 'whatsapp' | 'semana', id = ID): Board {
  const exemplo = BOARDS_EXEMPLOS.find((item) => item.chave === chave)
  if (!exemplo) throw new Error(chave)
  return { id, nome: exemplo.nome, criadoEm: AGORA, atualizadoEm: AGORA, origem: 'exemplo', widgets: exemplo.input.widgets.map((widget, index) => ({ ...widget, id: `w000000${index}` })) }
}

const status = (state: WhatsAppStatus['state']): WhatsAppStatus => ({ state, me: null, busy: null, error: null, progress: null, riskAcceptedAt: null })

const chat = (id: string, name: string, unread: number, at: number): WhatsAppChat => ({
  id,
  name,
  kind: 'person',
  unread,
  lastMessage: { id: `${id}-m`, chatId: id, author: name, fromMe: false, at, type: 'text', text: `Oi de ${name}`, media: null },
})

const mensagem = (id: string, at: number): BoardMensagem => ({ id, chatId: 'ana@s.whatsapp.net', chatName: 'Ana Souza', chatKind: 'person', author: 'Ana Souza', fromMe: false, at, type: 'text', text: 'Consegue revisar o orçamento?' })

function render(path: string, element = <BoardsScreen />): string {
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={ROUTE_PATHS.boards} element={element} />
      </Routes>
    </MemoryRouter>,
  )
}

const widgets = (html: string): string[] => [...html.matchAll(/<section data-board-widget="([^"]+)"[^>]*data-widget-estado="([^"]+)"[^>]*class="([^"]+)"/g)].map((m) => `${m[1]}|${m[2]}|${m[3]}`)

beforeEach(() => {
  vi.stubGlobal('window', { __scribeApi: { invoke: vi.fn(() => new Promise(() => undefined)), send: vi.fn(), on: vi.fn(() => () => undefined) } })
  useSettings.setState({ settings: { ...DEFAULT_SETTINGS }, loaded: true })
  useBoards.setState({ view: { boards: [] }, erro: null, apagando: null })
  useWhatsApp.setState({ status: null, chats: null })
  useTriagem.setState({ etiquetas: {}, status: null })
  useMensagensBoards.setState({ porDias: {} })
})
afterEach(() => vi.unstubAllGlobals())

describe('estado vazio (CA4, R13, R6)', () => {
  it('sem boards, "Nenhum board ainda", o lugar do pedido e os dois exemplos', () => {
    const html = render('/boards')
    expect(html).toContain('Nenhum board ainda')
    expect(html).toContain('data-boards-pedir-slot')
    expect(html).toContain('data-board-exemplo="whatsapp"')
    expect(html).toContain('data-board-exemplo="semana"')
    expect(html).toContain('5 widgets · WhatsApp e triagem')
    expect(html).toContain('6 widgets · Tarefas, Funil, Reuniões e Email')
    expect(html.match(/data-board-action="criar-exemplo"/g)).toHaveLength(2)
  })

  it('contrato 190 (CA6): o ícone do quadro tracejado tem 24 px', () => {
    const quadro = /<div aria-hidden="true" class="flex size-14[^"]*">(<svg[^>]*>)/.exec(render('/boards'))?.[1] ?? ''
    expect(quadro).toContain('width="24"')
    expect(quadro).toContain('height="24"')
  })

  it('/boards/novo, mesmo com boards: o título e os exemplos, sem "Nenhum board ainda"', () => {
    useBoards.setState({ view: { boards: [doExemplo('whatsapp')] } })
    const html = render(boardsPath('novo'))
    expect(html).toContain('>Boards</h1>')
    expect(html).not.toContain('Nenhum board ainda')
    expect(html).toContain('data-board-exemplo="semana"')
  })
})

describe('board aberto (CA4, R11)', () => {
  it('"WhatsApp ao vivo": o cabeçalho e os 5 widgets nas posições do exemplo', () => {
    useBoards.setState({ view: { boards: [doExemplo('whatsapp')] } })
    const html = render(boardsPath(ID))
    expect(html).toContain(`data-boards-screen="${ID}"`)
    expect(html).toContain('WhatsApp ao vivo')
    expect(html).toContain('Atualizado há')
    expect(html).toContain('data-board-action="atualizar"')
    expect(html).toContain('>Atualizar<')
    expect(html).toContain('>Pedir ao Assistente…<')
    expect(html).toContain('>Mais…<')
    expect(html).toContain('aria-haspopup="menu"')
    const lista = widgets(html)
    expect(lista).toHaveLength(5)
    const rosca = lista.find((item) => item.startsWith('w0000002|'))
    expect(rosca).toContain('col-start-8 col-span-5 row-start-1 row-span-2')
  })
})

describe('WhatsApp desligado e widget inválido (CA5, R19, R9)', () => {
  it('com a ponte parada, os widgets do WhatsApp e das mensagens ficam desligados; o da triagem não', () => {
    useWhatsApp.setState({ status: status('stopped') })
    useBoards.setState({ view: { boards: [doExemplo('whatsapp')] } })
    const html = render(boardsPath(ID))
    const estado = Object.fromEntries(widgets(html).map((item) => item.split('|').slice(0, 2)))
    // 0: Não lidas (whatsapp), 1: Triagem, 2: Por etiqueta (whatsapp), 3: Últimas mensagens, 4: Urgentes (whatsapp).
    expect(estado['w0000000']).toBe('desligado')
    expect(estado['w0000002']).toBe('desligado')
    expect(estado['w0000003']).toBe('desligado')
    expect(estado['w0000004']).toBe('desligado')
    expect(estado['w0000001']).not.toBe('desligado')
    expect(html).toContain('WhatsApp desligado')
    expect(html).toContain('data-action="board-abrir-configuracoes"')
  })

  it('o widget com erro mostra "Este widget não pôde ser montado"; os outros seguem', () => {
    const board = doExemplo('whatsapp')
    board.widgets = board.widgets.map((widget, index) => (index === 1 ? { ...widget, erro: 'O campo "xyz" não existe em Triagem.' } : widget))
    useWhatsApp.setState({ status: status('stopped') })
    useBoards.setState({ view: { boards: [board] } })
    const html = render(boardsPath(ID))
    const estado = Object.fromEntries(widgets(html).map((item) => item.split('|').slice(0, 2)))
    expect(estado['w0000001']).toBe('invalido')
    expect(html.match(/Este widget não pôde ser montado/g)).toHaveLength(1)
    expect(estado['w0000000']).toBe('desligado')
  })
})

describe('sem estilo inline nem modal (CA6, R11)', () => {
  it('a tela com os 5 widgets desenhados não tem style= nem dialog', () => {
    useWhatsApp.setState({ status: status('connected'), chats: [chat('ana@s.whatsapp.net', 'Ana Souza', 3, AGORA - 60_000), chat('bruno@s.whatsapp.net', 'Bruno Lima', 2, AGORA - 120_000)] })
    useTriagem.setState({
      etiquetas: { 'ana@s.whatsapp.net': { urgente: true, ambito: 'profissional', ambitoFixo: false, urgenteFixo: false, origem: 'agente', lastMessageId: null, motivo: null, at: AGORA } },
    })
    useMensagensBoards.setState({ porDias: { 7: { estado: 'ligado', mensagens: [mensagem('m1', AGORA - 60_000), mensagem('m2', AGORA - 120_000)] } } })
    useBoards.setState({ view: { boards: [doExemplo('whatsapp')] } })
    const html = render(boardsPath(ID))
    const estados = widgets(html).map((item) => item.split('|')[1])
    expect(estados).toHaveLength(5)
    expect(estados.filter((estado) => estado === 'ok').length).toBeGreaterThanOrEqual(3)
    expect(html).not.toContain('style=')
    expect(html).not.toContain('role="dialog"')
  })

  it('a confirmação de apagar é inline, na linha do cabeçalho', () => {
    const board = doExemplo('whatsapp')
    const html = render(boardsPath(ID), <BoardCabecalho board={board} atualizadoEm={AGORA} onAtualizar={() => undefined} confirmandoInicial />)
    expect(html).toContain('data-board-confirmar-apagar')
    expect(html).toContain('Apagar o board WhatsApp ao vivo? Isto não pode ser desfeito.')
    expect(html).toContain('data-board-action="apagar-sim"')
    expect(html).not.toContain('data-board-action="mais"')
    expect(html).not.toContain('dialog')
    expect(html).not.toContain('style=')
  })
})
