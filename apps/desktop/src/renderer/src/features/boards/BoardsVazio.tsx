import { Calendar, LayoutDashboard, Plus, Smartphone } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { BOARDS_EXEMPLOS, type BoardExemplo } from '@shared/boards-exemplos'
import { boardsPath } from '@shared/routes'
import { Button } from '../../design/Button'
import { Icon } from '../../design/Icon'
import { useBoards } from './boardsStore'
import { classesDaPosicao } from './grade'

const ICONE_DO_EXEMPLO = { whatsapp: Smartphone, semana: Calendar } as const

/** A miniatura da grade do exemplo: os retângulos das posições, numa grade reduzida, sem dados. */
function Miniatura({ exemplo }: { exemplo: BoardExemplo }) {
  return (
    <div aria-hidden="true" className="rounded-[var(--radius-control)] bg-bg-sunken p-2">
      <div className="grid grid-cols-12 auto-rows-[14px] gap-1">
        {exemplo.input.widgets.map((widget, index) => (
          <span key={index} className={`rounded-[var(--radius-control)] border border-line-strong bg-bg-raised ${classesDaPosicao(widget.pos)}`} />
        ))}
      </div>
    </div>
  )
}

function CartaoExemplo({ exemplo }: { exemplo: BoardExemplo }) {
  const navigate = useNavigate()
  const [erro, setErro] = useState<string | null>(null)
  const [criando, setCriando] = useState(false)
  const criar = async (): Promise<void> => {
    setErro(null)
    setCriando(true)
    const result = await useBoards.getState().salvar(exemplo.input)
    setCriando(false)
    if (!result.ok) setErro(result.mensagem)
    else if (result.id) void navigate(boardsPath(result.id))
  }
  return (
    <article data-board-exemplo={exemplo.chave} className="flex min-w-0 flex-1 flex-col gap-3 rounded-[var(--radius-panel)] border border-line-strong bg-bg-raised p-3">
      <Miniatura exemplo={exemplo} />
      <div className="flex flex-col gap-1">
        <h3 className="flex items-center gap-2 text-15 leading-5 font-bold text-title">
          <Icon icon={ICONE_DO_EXEMPLO[exemplo.chave]} className="shrink-0 text-text-muted" />
          <span className="min-w-0 truncate">{exemplo.nome}</span>
        </h3>
        <p className="text-13 text-text">{exemplo.descricao}</p>
      </div>
      <div className="mt-auto flex items-center gap-3">
        <p className="min-w-0 flex-1 truncate text-13 text-text-muted">
          {exemplo.input.widgets.length} widgets · {exemplo.fontes}
        </p>
        <Button variant="secondary" icon={Plus} onClick={() => void criar()} disabled={criando} data={{ 'data-board-action': 'criar-exemplo' }}>
          Criar
        </Button>
      </div>
      {erro && (
        <p role="status" className="text-12 text-rec">
          {erro}
        </p>
      )}
    </article>
  )
}

/**
 * O estado vazio dos Boards (contrato 184, R13, mockup 01): o quadro tracejado, "Nenhum board ainda", a frase, o lugar
 * do pedido (o campo entra no contrato 186) e os dois exemplos com "+ Criar". Em `/boards/novo` (`comTitulo` falso) só a
 * frase, o pedido e os exemplos.
 */
export function BoardsVazio({ comTitulo = true }: { comTitulo?: boolean }) {
  return (
    <section data-boards-vazio aria-label={comTitulo ? 'Nenhum board ainda' : 'Novo board'} className="flex max-w-[1040px] flex-col">
      {comTitulo && (
        <>
          <div aria-hidden="true" className="flex size-14 items-center justify-center rounded-[var(--radius-panel)] border border-dashed border-line-strong text-text-muted">
            <Icon icon={LayoutDashboard} />
          </div>
          <h2 className="mt-6 text-17 leading-6 font-semibold text-title">Nenhum board ainda</h2>
        </>
      )}
      <p className={`${comTitulo ? 'mt-2' : ''} max-w-[640px] text-15 leading-6 text-pretty text-text-muted`}>
        Um board junta numa página só o que você quer acompanhar, com os dados do app se atualizando sozinhos. Peça em uma frase ou comece por um exemplo.
      </p>
      <div data-boards-pedir-slot className="mt-4" />
      <h3 className="label mt-4 mb-2 text-text-muted">Exemplos</h3>
      <div className="flex gap-4">
        {BOARDS_EXEMPLOS.map((exemplo) => (
          <CartaoExemplo key={exemplo.chave} exemplo={exemplo} />
        ))}
      </div>
    </section>
  )
}
