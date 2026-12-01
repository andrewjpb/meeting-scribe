// Widget `numero` (contrato 183, mockups 02 e 03): o valor em 20/26 peso 700 tabular e, embaixo, a variação e o apoio.
import type { OpcoesNumero } from '@shared/boards'
import { formatarApoio, formatarCelula, formatarVariacao } from '../boardsFormat'
import { campoDoWidget, type CorpoProps } from './tipos'

export function WidgetNumero({ widget, resultado, agora, timeZone }: CorpoProps<'valor'>) {
  const opcoes = (widget.opcoes ?? {}) as OpcoesNumero
  const campo = campoDoWidget(widget, widget.consulta?.campo)
  const valor = formatarCelula(resultado.valor, resultado.formato, campo, agora, timeZone)
  const alerta = opcoes.tom === 'alerta' && typeof resultado.valor === 'number' && resultado.valor > 0
  const variacao = resultado.variacao !== undefined ? formatarVariacao(resultado.variacao, opcoes.variacaoHoras ?? 1) : null
  const apoio = resultado.apoio ? formatarApoio(resultado.apoio, agora, timeZone) : null
  const linha = [variacao, apoio].filter(Boolean).join(' · ')
  return (
    <div className="flex min-w-0 flex-col">
      <p data-widget-valor="" className={`truncate text-20 font-bold tabular ${alerta ? 'text-rec' : 'text-title'}`}>
        {valor}
      </p>
      {linha && <p className="truncate text-13 text-text-muted tabular">{linha}</p>}
    </div>
  )
}
