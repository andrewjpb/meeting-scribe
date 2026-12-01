// Widget `rosca` (contrato 183, mockup 02): o anel em SVG com uma fatia por categoria na cor dela (`fill-chart-N`), o total
// no centro e a legenda à direita com o quadrado da cor, o rótulo, o valor e o percentual.
import type { OpcoesRosca } from '@shared/boards'
import { formatarCelula } from '../boardsFormat'
import { arcosDaRosca, bgDaSerie, corDaSerie, fillDaSerie } from './graficos'
import { resumoDasSeries, type CorpoProps } from './tipos'

// viewBox do tamanho desenhado (136 px), para o texto do centro sair no tamanho da classe (20/26, 12/16).
const RAIO = 68
const ESPESSURA = 16

export function WidgetRosca({ widget, resultado }: CorpoProps<'series'>) {
  const opcoes = (widget.opcoes ?? {}) as OpcoesRosca
  const valores = resultado.series[0]?.valores ?? []
  const fatias = resultado.categorias.map((c, i) => ({ ...c, valor: valores[i] ?? 0, cor: corDaSerie(c.cor, i) }))
  const arcos = arcosDaRosca(
    fatias.map((f) => f.valor),
    RAIO,
    ESPESSURA,
  )
  const soma = fatias.reduce((a, f) => a + Math.max(0, f.valor), 0)
  const total = resultado.total || soma
  return (
    <div data-board-grafico="rosca" role="img" aria-label={resumoDasSeries(resultado)} className="flex min-h-0 min-w-0 flex-1 items-center gap-5">
      <svg viewBox={`0 0 ${2 * RAIO} ${2 * RAIO}`} className="block size-[136px] shrink-0" focusable="false" aria-hidden="true">
        {fatias.map((f, i) =>
          arcos[i]?.d ? (
            <path key={f.id} data-board-fatia={f.id} d={arcos[i].d} className={fillDaSerie(f.cor)}>
              <title>{`${f.rotulo}: ${formatarCelula(f.valor, resultado.formato)}`}</title>
            </path>
          ) : null,
        )}
        <text x={RAIO} y={opcoes.rotuloCentro ? RAIO + 1 : RAIO + 7} textAnchor="middle" className="fill-title text-20 font-bold tabular">
          {formatarCelula(total, resultado.formato)}
        </text>
        {opcoes.rotuloCentro && (
          <text x={RAIO} y={RAIO + 17} textAnchor="middle" className="fill-text-muted text-12">
            {opcoes.rotuloCentro}
          </text>
        )}
      </svg>
      <ul className="flex min-w-0 flex-1 flex-col" aria-hidden="true">
        {fatias
          .filter((f) => f.valor > 0)
          .map((f) => (
            <li key={f.id} className="flex h-8 min-w-0 items-center gap-2 border-t border-line first:border-t-0">
              <span className={`size-2 shrink-0 rounded-[2px] ${bgDaSerie(f.cor)}`} />
              <span className="min-w-0 flex-1 truncate text-13 text-text">{f.rotulo}</span>
              <span className="shrink-0 text-13 font-semibold text-title tabular">{formatarCelula(f.valor, resultado.formato)}</span>
              <span className="w-10 shrink-0 text-right text-12 text-text-muted tabular">{soma > 0 ? `${Math.round((f.valor / soma) * 100)}%` : ''}</span>
            </li>
          ))}
      </ul>
    </div>
  )
}
