// Contrato 187 (CA7, mockups 05 e 06): os cartões `board-criar` e `board-editar` renderizados com `react-dom/server` (sem
// DOM nos testes): o cabeçalho, a contagem, uma `WidgetResumo` por widget, "Confirmar", "Descartar" e a nota do pé; o
// estado feito com o link "Abrir" para o board; o "Confirmar" desabilitado com erro; nada de estilo inline.
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import type { ChatAction, ChatActionBoardCriar, ChatActionBoardEditar } from '../../src/shared/assistant'
import type { Widget } from '../../src/shared/boards'
import { BOARDS_EXEMPLOS } from '../../src/shared/boards-exemplos'
import { ActionCards } from '../../src/renderer/src/features/chat/ActionCards'
import { useChat } from '../../src/renderer/src/features/chat/chatStore'

const ID = '0b6f2c1e-3a4d-4c5b-8e9f-0a1b2c3d4e5f'

const WIDGETS: Widget[] = [
  { id: 'w0000001', tipo: 'numero', titulo: 'Tarefas vencidas', pos: { col: 0, row: 0, w: 3, h: 1 }, consulta: { dominio: 'tarefas', filtros: [{ campo: 'vencida', op: 'igual', valor: true }], metrica: 'contagem' } },
  {
    id: 'w0000002',
    tipo: 'barra',
    titulo: 'Vencidas por responsável',
    pos: { col: 3, row: 0, w: 6, h: 2 },
    consulta: { dominio: 'tarefas', filtros: [{ campo: 'vencida', op: 'igual', valor: true }], agrupar: 'responsavel', metrica: 'contagem' },
  },
  {
    id: 'w0000003',
    tipo: 'barra',
    titulo: 'Funil por etapa',
    pos: { col: 0, row: 2, w: 6, h: 2 },
    consulta: { dominio: 'funil', filtros: [{ campo: 'tipoEtapa', op: 'igual', valor: 'aberta' }], agrupar: 'etapa', metrica: 'contagem' },
  },
]

const criar = (patch: Partial<ChatActionBoardCriar> = {}): ChatActionBoardCriar => ({
  id: 'a1',
  status: 'proposed',
  result: null,
  kind: 'board-criar',
  nome: 'Tarefas e funil',
  widgets: WIDGETS,
  aviso: null,
  boardId: null,
  error: null,
  ...patch,
})

const editar = (patch: Partial<ChatActionBoardEditar> = {}): ChatActionBoardEditar => ({
  id: 'a2',
  status: 'proposed',
  result: null,
  kind: 'board-editar',
  boardId: ID,
  boardNome: 'Minha semana',
  nomeNovo: null,
  antes: 6,
  entra: [
    {
      id: 'w0000009',
      tipo: 'lista',
      titulo: 'Reuniões da semana',
      pos: { col: 0, row: 4, w: 6, h: 2 },
      consulta: { dominio: 'reunioes', filtros: [], ordenar: { campo: 'data', direcao: 'desc' }, limite: 10, janela: { dias: 7 } },
      opcoes: { titulo: 'titulo' },
    },
  ],
  sai: [],
  substitui: [],
  error: null,
  ...patch,
})

const html = (action: ChatAction): string =>
  renderToStaticMarkup(
    <MemoryRouter>
      <ActionCards chatId="c1" index={1} actions={[action]} />
    </MemoryRouter>,
  )

describe('renderer: cartões dos boards no Assistente (contrato 187)', () => {
  it('criar proposto: "Criar board · Tarefas e funil", "3 widgets", três linhas, "Confirmar", "Descartar" e a nota', () => {
    const out = html(criar())
    expect(out).toContain('data-chat-action="board-criar"')
    expect(out).toContain('Criar board · Tarefas e funil')
    expect(out).toContain('3 widgets')
    expect(out).toContain('lucide-layout-dashboard')
    expect(out.match(/data-widget-resumo=/g)).toHaveLength(3)
    const primeira = out.slice(out.indexOf('data-widget-resumo='), out.indexOf('data-widget-resumo=', out.indexOf('data-widget-resumo=') + 1))
    expect(primeira).toContain('Tarefas · vencida = sim · contagem')
    expect(out).toMatch(/data-action="chat-action-board"[^>]*>.*?Confirmar/)
    expect(out).not.toMatch(/data-action="chat-action-board"[^>]*disabled=""/)
    expect(out).toContain('Descartar')
    expect(out).not.toContain('Dispensar')
    expect(out).toContain('Salva e abre o board')
    expect(out).not.toContain('style=')
    expect(out).not.toContain('data-board-abrir')
  })

  it('criar feito: "Board criado" e o link "Abrir" para o board', () => {
    const out = html(criar({ status: 'done', result: 'Board criado', boardId: ID }))
    expect(out).toContain('Board criado')
    expect(out).toMatch(new RegExp(`<a[^>]*href="/boards/${ID}"[^>]*data-board-abrir=""[^>]*>Abrir</a>|<a[^>]*data-board-abrir=""[^>]*href="/boards/${ID}"[^>]*>Abrir</a>`))
    expect(out).not.toContain('Confirmar')
    expect(out).not.toContain('data-widget-resumo')
    expect(out).not.toContain('style=')
  })

  it('criar com erro: a frase e o "Confirmar" desabilitado; o aviso aparece quando há', () => {
    const out = html(criar({ widgets: [], error: 'widgets[0]: chave desconhecida: cor' }))
    expect(out).toMatch(/data-action="chat-action-board"[^>]*disabled=""/)
    expect(out).toContain('chave desconhecida: cor')
    expect(out).toContain('role="alert"')
    expect(html(criar({ aviso: 'O app não tem o dado de caixa.' }))).toContain('O app não tem o dado de caixa.')
  })

  it('criar com o board que falhou: a frase do main, sem "Abrir"', () => {
    const out = html(criar({ status: 'failed', error: 'Limite de 20 boards.' }))
    expect(out).toContain('Limite de 20 boards.')
    expect(out).not.toContain('data-board-abrir')
  })

  it('editar: "Editar board · Minha semana", "6 → 7 widgets", "Entra", "Sai", "Nenhum widget sai." e "Os outros 6 widgets continuam"', () => {
    const out = html(editar())
    expect(out).toContain('data-chat-action="board-editar"')
    expect(out).toContain('Editar board · Minha semana')
    expect(out).toContain('lucide-pencil')
    expect(out).toContain('6 → 7 widgets')
    expect(out).toContain('>Entra<')
    expect(out).toContain('>Sai<')
    expect(out).toContain('Reuniões da semana')
    expect(out).toContain('data-widget-marca="entra"')
    expect(out).toContain('Nenhum widget sai.')
    expect(out).not.toContain('Nenhum widget entra.')
    expect(out).toContain('Os outros 6 widgets continuam')
    expect(out).toContain('Confirmar')
    expect(out).toContain('Descartar')
    expect(out).not.toContain('style=')
  })

  it('editar com remoção, troca e nome novo: as duas seções, o nome e quantos continuam', () => {
    const semana = BOARDS_EXEMPLOS.find((item) => item.chave === 'semana')?.input.widgets ?? []
    const antigo = { id: 'w0000000', tipo: semana[0]?.tipo ?? 'numero', titulo: semana[0]?.titulo ?? '', consulta: semana[0]?.consulta ?? null }
    const out = html(
      editar({
        entra: [],
        nomeNovo: 'Semana',
        sai: [{ id: 'w0000005', tipo: 'lista', titulo: 'Reuniões dos últimos 7 dias', consulta: null }],
        substitui: [{ de: 'w0000000', widget: WIDGETS[0] as Widget, antigo }],
      }),
    )
    expect(out).toContain('6 → 5 widgets')
    expect(out).toContain('Nome: Minha semana → Semana')
    expect(out).toContain('Reuniões dos últimos 7 dias')
    expect(out.match(/data-widget-marca="sai"/g)).toHaveLength(2)
    expect(out.match(/data-widget-marca="entra"/g)).toHaveLength(1)
    expect(out).toContain('Os outros 4 widgets continuam')
  })

  it('editar feito: "Board atualizado" e o link "Abrir"', () => {
    const out = html(editar({ status: 'done', result: 'Board atualizado' }))
    expect(out).toContain('Board atualizado')
    expect(out).toContain(`href="/boards/${ID}"`)
    expect(out).toContain('data-board-abrir')
  })

  it('texto inicial: a tela que abre o Assistente deixa o pedido começado para a conversa nova, uma vez só', () => {
    useChat.getState().openNewWithText(null, 'No board "Minha semana", ')
    expect(useChat.getState().selected['all']).toBeNull()
    expect(useChat.getState().takeInitialText(null)).toBe('No board "Minha semana", ')
    expect(useChat.getState().takeInitialText(null)).toBeNull()
  })
})
