import { Calendar, LayoutDashboard, Plus, Smartphone } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { BOARDS_EXEMPLOS, type BoardExemplo } from '@shared/boards-exemplos'
import { boardsPath } from '@shared/routes'
import { Button } from '../../design/Button'
import { Icon } from '../../design/Icon'
import { useBoards } from './boardsStore'
import { classesDaPosicao } from './grade'
import { PedirBoard } from './PedirBoard'
import { PreviaBoard } from './PreviaBoard'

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

/**
 * A marca da página do pedido (contrato 188): fica "na página" enquanto o `BoardsVazio` está montado, e não enquanto a
 * prévia está. O Salvar que deu certo limpa o pedido no store e a prévia desmonta antes de a gravação voltar; o board
 * gravado só abre se a pessoa continua aqui, e é a página que diz isso.
 */
export function marcaDaPagina(): { naPagina: () => boolean; montar: () => void; sair: () => void } {
  let montada = true
  return {
    naPagina: () => montada,
    montar: () => {
      montada = true
    },
    sair: () => {
      montada = false
    },
  }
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
 * O estado vazio dos Boards (contrato 184, R13, mockup 01): o quadro tracejado, "Nenhum board ainda", a frase, o
 * "Pedir um board…" (contrato 186) e os dois exemplos com "+ Criar". Em `/boards/novo` (`comTitulo` falso) só a frase, o
 * pedido e os exemplos. Com um rascunho pedido (mockup 04), o quadro, o título, a frase e os exemplos saem e a prévia
 * entra abaixo do campo; sair da página descarta o rascunho (nada gravado).
 */
export function BoardsVazio({ comTitulo = true }: { comTitulo?: boolean }) {
  const rascunho = useBoards((state) => (state.pedido.estado === 'previa' ? state.pedido.rascunho : null))
  // A página montada: o Salvar da prévia só abre o board se a pessoa ainda estiver aqui (contrato 188).
  const [pagina] = useState(marcaDaPagina)
  useEffect(() => {
    pagina.montar()
    return () => {
      pagina.sair()
      useBoards.getState().descartar()
    }
  }, [pagina])
  // O campo fica no mesmo lugar da árvore nos dois estados: não perde o foco quando a prévia chega.
  return (
    <section data-boards-vazio aria-label={rascunho ? 'Prévia do board pedido' : comTitulo ? 'Nenhum board ainda' : 'Novo board'} className={`flex flex-col ${rascunho ? '' : 'max-w-[1040px]'}`}>
      {comTitulo && !rascunho && (
        <>
          <div aria-hidden="true" className="flex size-14 items-center justify-center rounded-[var(--radius-panel)] border border-dashed border-line-strong text-text-muted">
            {/* 24 px no quadro de 56 (mockup 01); o traço e as pontas do `Icon`. */}
            <LayoutDashboard size={24} strokeWidth={1.5} strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true" focusable="false" />
          </div>
          <h2 className="mt-6 text-17 leading-6 font-semibold text-title">Nenhum board ainda</h2>
        </>
      )}
      {!rascunho && (
        <p className={`${comTitulo ? 'mt-2' : ''} max-w-[640px] text-15 leading-6 text-pretty text-text-muted`}>
          Um board junta numa página só o que você quer acompanhar, com os dados do app se atualizando sozinhos. Peça em uma frase ou comece por um exemplo.
        </p>
      )}
      <div data-boards-pedir-slot className={rascunho ? '' : 'mt-4'}>
        <PedirBoard />
      </div>
      {rascunho ? (
        <div className="mt-4">
          <PreviaBoard rascunho={rascunho} naPagina={pagina.naPagina} />
        </div>
      ) : (
        <>
          <h3 className="label mt-4 mb-2 text-text-muted">Exemplos</h3>
          <div className="flex gap-4">
            {BOARDS_EXEMPLOS.map((exemplo) => (
              <CartaoExemplo key={exemplo.chave} exemplo={exemplo} />
            ))}
          </div>
        </>
      )}
    </section>
  )
}
