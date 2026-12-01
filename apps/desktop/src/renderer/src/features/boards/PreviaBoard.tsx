import { Check, LayoutDashboard } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, type NavigateFunction } from 'react-router'
import type { BoardRascunho } from '@shared/boards'
import { boardsPath } from '@shared/routes'
import { Button } from '../../design/Button'
import { Icon } from '../../design/Icon'
import { BoardGradeComDados } from './BoardGrade'
import { useBoards } from './boardsStore'
import { useDadosBoards } from './useDadosBoards'

/**
 * Grava o rascunho e abre o board novo. `replace`: o `scribe:boards-changed` pode chegar antes da resposta e o
 * `BoardsScreen` já redirecionar para o mesmo caminho (no histórico, uma entrada só). Fora da página (`montado` falso),
 * não puxa o usuário de volta.
 */
export async function salvarPrevia(navigate: NavigateFunction, montado: () => boolean): Promise<void> {
  const id = await useBoards.getState().salvarRascunho()
  if (id && montado()) void navigate(boardsPath(id), { replace: true })
}

/**
 * A prévia do board pedido (contrato 186, R14, mockup 04): a faixa com Salvar e Descartar e, abaixo, a grade do rascunho
 * com os dados reais, pelo mesmo motor do board salvo. Nada é gravado antes do clique em Salvar (N1); Descartar só limpa
 * a memória. O reparo da IA (D15) não aparece; o aviso dela, quando vem, fica numa linha abaixo da faixa. Sem o
 * "Abrir Configurações" dos widgets do WhatsApp desligado: sair da página descartaria a prévia.
 *
 * `naPagina` é o da página (`BoardsVazio`), não o desta faixa: o Salvar que deu certo limpa o pedido no store e a prévia
 * desmonta antes de a gravação voltar; com a montagem da própria prévia, o board gravado nunca abria (contrato 188).
 */
export function PreviaBoard({ rascunho, naPagina }: { rascunho: BoardRascunho; naPagina: () => boolean }) {
  const navigate = useNavigate()
  const erro = useBoards((state) => state.pedido.erro)
  const [salvando, setSalvando] = useState(false)
  const { dados } = useDadosBoards(rascunho)
  const salvar = async (): Promise<void> => {
    setSalvando(true)
    await salvarPrevia(navigate, naPagina)
    // Com o pedido limpo a prévia já saiu; só o erro (a prévia continua) devolve o botão.
    if (naPagina() && useBoards.getState().pedido.rascunho === rascunho) setSalvando(false)
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <div data-board-previa="" className="flex h-11 items-center gap-2.5 border-l-3 border-accent bg-bg-sunken px-3 text-13">
          <Icon icon={LayoutDashboard} className="shrink-0 text-text-muted" />
          <p className="flex min-w-0 flex-1 items-baseline gap-1 truncate">
            <span className="font-semibold text-title">Prévia do board pedido</span>
            <span className="text-text-muted">· {rascunho.widgets.length} widgets</span>
            <span className="ml-4 truncate text-text-muted">Nada é salvo antes de Salvar.</span>
          </p>
          <Button icon={Check} onClick={() => void salvar()} disabled={salvando} data={{ 'data-board-action': 'salvar-previa' }}>
            Salvar
          </Button>
          <Button variant="secondary" onClick={() => useBoards.getState().descartar()} disabled={salvando} data={{ 'data-board-action': 'descartar-previa' }}>
            Descartar
          </Button>
        </div>
        {rascunho.aviso && <p className="text-13 text-text-muted">{rascunho.aviso}</p>}
        {erro && (
          <p role="status" className="text-13 text-rec">
            {erro}
          </p>
        )}
      </div>
      <BoardGradeComDados widgets={rascunho.widgets} dados={dados} />
    </div>
  )
}
