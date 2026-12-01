import { Copy, Ellipsis, Pencil, RefreshCw, Sparkles, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { BOARD_NOME_MAX, type Board } from '@shared/boards'
import { boardsPath, ROUTE_PATHS } from '@shared/routes'
import { Button } from '../../design/Button'
import { EditableTitle } from '../../design/EditableTitle'
import { useChat } from '../chat/chatStore'
import { ContextMenu, type MenuEntry } from '../email/ContextMenu'
import { atualizadoHa } from './boardsFormat'
import { proximoAposApagar, useBoards } from './boardsStore'

/** De quanto em quanto tempo o "Atualizado há" é relido (o único relógio da tela; os dados não têm polling, R8). */
const RELOGIO_MS = 10_000

interface BoardCabecalhoProps {
  board: Board
  atualizadoEm: number
  onAtualizar: () => void
  /** Estado inicial da confirmação de apagar (para o teste da confirmação inline). */
  confirmandoInicial?: boolean
}

/**
 * Cabeçalho do board (contrato 184, D22, mockups 02 e 03): a linha de 44 com o nome editável no lugar, "Atualizado há",
 * e à direita "Atualizar", "Pedir ao Assistente…" e "Mais…" (Duplicar, Renomear, Apagar). Apagar troca os botões pela
 * confirmação na própria linha; nunca modal (R11).
 */
export function BoardCabecalho({ board, atualizadoEm, onAtualizar, confirmandoInicial = false }: BoardCabecalhoProps) {
  const navigate = useNavigate()
  const [agora, setAgora] = useState(() => Date.now())
  const [erro, setErro] = useState<string | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)
  const [confirmando, setConfirmando] = useState(confirmandoInicial)
  const [renomear, setRenomear] = useState(0)

  // O relógio recomeça a cada atualização dos dados: `agora` volta à hora dela ("há 0 s") até o próximo tique (ajuste
  // durante a renderização, sem efeito). Trocar de board remonta o cabeçalho (a `key` da tela), então a confirmação e o
  // erro do anterior não ficam.
  const [ultimaAtualizacao, setUltimaAtualizacao] = useState(atualizadoEm)
  if (ultimaAtualizacao !== atualizadoEm) {
    setUltimaAtualizacao(atualizadoEm)
    setAgora(atualizadoEm)
  }
  useEffect(() => {
    const timer = window.setInterval(() => setAgora(Date.now()), RELOGIO_MS)
    return () => window.clearInterval(timer)
  }, [atualizadoEm])

  const gravarNome = async (nome: string): Promise<void> => {
    setErro(null)
    const result = await useBoards.getState().salvar({ id: board.id, nome, origem: board.origem, widgets: board.widgets })
    if (!result.ok) setErro(result.mensagem)
  }
  const duplicar = async (): Promise<void> => {
    setErro(null)
    const result = await useBoards.getState().duplicar(board.id)
    if (!result.ok) setErro(result.mensagem)
    else if (result.id) void navigate(boardsPath(result.id))
  }
  const apagar = async (): Promise<void> => {
    // O próximo da lista (ou o anterior, ou o estado vazio), escolhido antes de a lista mudar. Enquanto o main não
    // responde, a tela espera (`apagando`): a navegação é uma só, esta.
    const proximo = proximoAposApagar(useBoards.getState().view?.boards ?? [], board.id)
    const result = await useBoards.getState().apagar(board.id)
    if (!result.ok) {
      setErro(result.mensagem)
      setConfirmando(false)
      return
    }
    void navigate(proximo ? boardsPath(proximo) : boardsPath(), { replace: true })
  }
  const pedirAoAssistente = (): void => {
    // Uma conversa nova do Assistente com o pedido começado no campo (o texto inicial do contrato 187).
    useChat.getState().openNewWithText(null, `No board "${board.nome}", `)
    void navigate(ROUTE_PATHS.assistente)
  }
  const abrirMenu = (): void => {
    const box = document.querySelector('[data-board-action="mais"]')?.getBoundingClientRect()
    setMenu(box ? { x: box.right - 224, y: box.bottom + 4 } : { x: 0, y: 0 })
  }
  const entradas: MenuEntry[] = [
    { key: 'duplicar', label: 'Duplicar', icon: Copy, onSelect: () => void duplicar(), data: { 'board-menu': 'duplicar' } },
    { key: 'renomear', label: 'Renomear', icon: Pencil, onSelect: () => setRenomear((n) => n + 1), data: { 'board-menu': 'renomear' } },
    { key: 'apagar', label: 'Apagar', icon: Trash2, tone: 'danger', onSelect: () => setConfirmando(true), data: { 'board-menu': 'apagar' } },
  ]

  return (
    <header data-board-cabecalho className="flex shrink-0 flex-col">
      <div className="flex h-11 items-center gap-3">
        <div className="flex min-w-0 items-baseline gap-3">
          <EditableTitle value={board.nome} onCommit={(nome) => void gravarNome(nome)} maxLength={BOARD_NOME_MAX} label="Nome do board" size="pagina" editRequest={renomear} />
          <span data-board-atualizado className="shrink-0 text-12 text-text-muted tabular">
            {atualizadoHa(agora - atualizadoEm)}
          </span>
        </div>
        {confirmando ? (
          <div data-board-confirmar-apagar className="ml-auto flex min-w-0 items-center gap-3">
            <p className="min-w-0 truncate text-13 text-text">Apagar o board {board.nome}? Isto não pode ser desfeito.</p>
            <Button variant="danger" onClick={() => void apagar()} data={{ 'data-board-action': 'apagar-sim' }}>
              Apagar
            </Button>
            <Button variant="secondary" onClick={() => setConfirmando(false)} data={{ 'data-board-action': 'apagar-nao' }}>
              Cancelar
            </Button>
          </div>
        ) : (
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <Button variant="secondary" icon={RefreshCw} onClick={onAtualizar} data={{ 'data-board-action': 'atualizar' }}>
              Atualizar
            </Button>
            <Button variant="secondary" icon={Sparkles} onClick={pedirAoAssistente} data={{ 'data-board-action': 'assistente' }}>
              Pedir ao Assistente…
            </Button>
            <Button variant="secondary" icon={Ellipsis} onClick={abrirMenu} menu={{ expanded: menu !== null }} data={{ 'data-board-action': 'mais' }}>
              Mais…
            </Button>
          </div>
        )}
      </div>
      {erro && (
        <p role="status" className="text-12 text-rec">
          {erro}
        </p>
      )}
      {menu && <ContextMenu kind="board" label={`Board ${board.nome}`} at={menu} entries={entradas} onClose={() => setMenu(null)} />}
    </header>
  )
}
