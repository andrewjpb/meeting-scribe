import { Sparkles } from 'lucide-react'
import { PEDIDO_MAX } from '@shared/boards'
import { Button } from '../../design/Button'
import { CONTROL_CLASS } from '../../design/Field'
import { Icon } from '../../design/Icon'
import { useBoards } from './boardsStore'

/**
 * O "Pedir um board…" (contrato 186, R14, mockups 01 e 04): o campo de 32 com `Sparkles` e o "Pedir" ao lado. Enter
 * também pede. Pedindo, o botão vira "Pedindo…" desabilitado e o campo fica só leitura (nada de envio duplo); com a
 * prévia aberta, "Pedir" fica desabilitado até Salvar ou Descartar. O erro do pedido aparece logo abaixo, com o texto
 * mantido no campo.
 */
export function PedirBoard() {
  const texto = useBoards((state) => state.pedido.texto)
  const estado = useBoards((state) => state.pedido.estado)
  const erro = useBoards((state) => state.pedido.erro)
  const pedindo = estado === 'pedindo'
  const pedir = (): void => void useBoards.getState().pedir()
  return (
    <div className="flex max-w-[640px] flex-col gap-2">
      <div className="flex items-center gap-2">
        <div className="relative flex min-w-0 flex-1">
          <span className="pointer-events-none absolute top-2 left-2.5 flex text-text-muted">
            <Icon icon={Sparkles} />
          </span>
          <input
            type="text"
            data-boards-pedir=""
            value={texto}
            placeholder="Pedir um board…"
            aria-label="Pedir um board"
            autoComplete="off"
            spellCheck={false}
            maxLength={PEDIDO_MAX}
            readOnly={pedindo}
            onChange={(event) => useBoards.getState().setTextoPedido(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
              event.preventDefault()
              pedir()
            }}
            className={`${CONTROL_CLASS} w-full min-w-0 pr-2.5 pl-8 select-text placeholder:text-text-faint`}
          />
        </div>
        <Button onClick={pedir} disabled={pedindo || estado === 'previa'} data={{ 'data-board-action': 'pedir' }}>
          {pedindo ? 'Pedindo…' : 'Pedir'}
        </Button>
      </div>
      {estado === 'erro' && erro && (
        <p role="status" className="text-13 text-rec">
          {erro}
        </p>
      )}
    </div>
  )
}
