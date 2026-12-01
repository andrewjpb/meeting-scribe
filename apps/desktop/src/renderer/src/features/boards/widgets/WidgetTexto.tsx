// Widget `texto` (contrato 183): a nota fixa em 13/20 com as quebras de linha preservadas e "Escrito em dd/mm" embaixo.
import type { OpcoesTexto, Widget } from '@shared/boards'
import { escritoEm } from '../boardsFormat'

export function WidgetTexto({ widget, timeZone }: { widget: Widget; timeZone: string }) {
  const opcoes = (widget.opcoes ?? { texto: '', escritoEm: 0 }) as OpcoesTexto
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-1">
      <p className="min-h-0 flex-1 overflow-hidden text-13 whitespace-pre-wrap text-text">{opcoes.texto}</p>
      {opcoes.escritoEm > 0 && <p className="shrink-0 text-11 text-text-faint tabular">{escritoEm(opcoes.escritoEm, timeZone)}</p>}
    </div>
  )
}
