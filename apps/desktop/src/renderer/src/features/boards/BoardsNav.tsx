import { Plus } from 'lucide-react'
import { useRef } from 'react'
import { NavLink } from 'react-router'
import { BOARDS_NOVO, boardsPath } from '@shared/routes'
import { Icon } from '../../design/Icon'
import { ScrollFade } from '../../design/ScrollFade'
import { useBoards } from './boardsStore'

/** "Novo board": 28 px com o `Plus`, no padrão do "Nova conversa"; marcado em `/boards/novo`. */
const novoClass = ({ isActive }: { isActive: boolean }): string =>
  `no-drag flex h-[var(--side-subrow)] shrink-0 items-center gap-2 rounded-[var(--radius-control)] px-2.5 text-13 transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out)] ${
    isActive ? 'bg-side-active font-medium text-side-text' : 'text-side-muted hover:text-side-text'
  }`

/** Linha de board: 28 px, sem ícone, com o recuo de 28 das linhas de nível; a aberta marcada pelo `NavLink`. */
const boardClass = ({ isActive }: { isActive: boolean }): string =>
  `flex h-[var(--side-subrow)] min-w-0 shrink-0 items-center rounded-[var(--radius-control)] pr-2.5 pl-[var(--side-indent)] text-13 transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out)] ${
    isActive ? 'bg-side-active font-medium text-side-text' : 'text-side-muted hover:text-side-text'
  }`

/**
 * Nível Boards da barra lateral (contrato 184, D21): "Novo board" e um item por board, na ordem do arquivo; só a lista
 * rola. A lista vem do store que o `Shell` carrega e acompanha.
 */
export function BoardsNav() {
  const boards = useBoards((state) => state.view?.boards) ?? []
  const listRef = useRef<HTMLDivElement>(null)
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col [contain:inline-size]">
      <NavLink to={boardsPath(BOARDS_NOVO)} data-action="board-novo" draggable={false} className={novoClass}>
        <Icon icon={Plus} className="shrink-0" />
        <span className="min-w-0 truncate">Novo board</span>
      </NavLink>
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div ref={listRef} data-boards-nav className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto">
          {boards.map((board) => (
            <NavLink key={board.id} to={boardsPath(board.id)} data-board-nav={board.id} draggable={false} className={boardClass}>
              <span className="min-w-0 flex-1 truncate">{board.nome}</span>
            </NavLink>
          ))}
        </div>
        <ScrollFade target={listRef} />
      </div>
    </div>
  )
}
