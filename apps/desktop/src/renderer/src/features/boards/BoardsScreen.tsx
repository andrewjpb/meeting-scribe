import { useEffect, useState } from 'react'
import { Navigate, useParams } from 'react-router'
import type { Board } from '@shared/boards'
import { BOARDS_NOVO, boardsPath } from '@shared/routes'
import { useSettings } from '../../app/settingsStore'
import { BoardCabecalho } from './BoardCabecalho'
import { BoardGrade } from './BoardGrade'
import { destinoDaTela, useBoards } from './boardsStore'
import { BoardsVazio } from './BoardsVazio'
import { useDadosBoards } from './useDadosBoards'

const PAGINA = 'flex min-h-0 flex-1 flex-col overflow-y-auto px-[var(--page-x)] pt-[var(--page-top)] pb-8'

/** O título "Boards" do estado vazio e de `/boards/novo` (mockup 01). */
function TituloBoards() {
  return <h1 className="mb-6 text-20 leading-[26px] font-bold tracking-[-0.3px] text-title">Boards</h1>
}

/** Um board aberto: o cabeçalho e a grade com os dados ao vivo; vira o último aberto (D8). */
function BoardAberto({ board }: { board: Board }) {
  const { dados, atualizadoEm, recarregar } = useDadosBoards(board)
  useEffect(() => useBoards.getState().lembrar(board.id), [board.id])
  return (
    <div className={`${PAGINA} gap-4`}>
      <BoardCabecalho board={board} atualizadoEm={atualizadoEm} onAtualizar={recarregar} />
      <BoardGrade widgets={board.widgets} dados={dados} />
    </div>
  )
}

/**
 * A tela Boards (contrato 184, R10, R13): `/boards/novo` mostra a página com os exemplos; sem id (ou com um id que não
 * existe mais), abre o último board aberto, senão o primeiro; sem board nenhum, o estado vazio. O board que está sendo
 * apagado continua à mostra até o main responder (quem apagou navega, uma vez só; se falhar, o erro aparece nele).
 */
export function BoardsScreen() {
  const { id } = useParams()
  const view = useBoards((state) => state.view)
  const erro = useBoards((state) => state.erro)
  const apagando = useBoards((state) => state.apagando)
  const ultimo = useSettings((state) => state.settings.boardsUltimoAberto)
  const destino = destinoDaTela(view, id, ultimo, apagando)
  // O último board mostrado, para o "esperar" do apagar.
  const [mostrado, setMostrado] = useState<Board | null>(null)
  if (destino.tipo === 'board' && destino.board !== mostrado) setMostrado(destino.board)
  const board = destino.tipo === 'board' ? destino.board : destino.tipo === 'esperar' && mostrado?.id === id ? mostrado : null

  if (board) {
    return (
      <div data-boards-screen={board.id} className="flex min-h-0 flex-1 flex-col">
        <BoardAberto key={board.id} board={board} />
      </div>
    )
  }
  if (destino.tipo === 'redirecionar') return <Navigate to={boardsPath(destino.id)} replace />
  if (destino.tipo === 'esperar') return null
  return (
    <div data-boards-screen={destino.tipo === 'novo' ? BOARDS_NOVO : ''} className={PAGINA}>
      <TituloBoards />
      {erro && !view && (
        <p role="status" className="mb-4 text-12 text-rec">
          {erro}
        </p>
      )}
      {(destino.tipo === 'vazio' || destino.tipo === 'novo') && <BoardsVazio comTitulo={destino.tipo === 'vazio'} />}
    </div>
  )
}
