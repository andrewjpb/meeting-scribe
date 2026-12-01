// Widget `barra` (contrato 183, mockup 03): uma linha por categoria, o rótulo numa coluna de 40 %, a barra em SVG (trilho
// --bg-sunken de 8 px, preenchimento --accent, largura proporcional ao maior em passos de 5) e o valor à direita.
// Só entram as barras que cabem inteiras na altura do cartão; o resto vira "+N" (contrato 190).
import { BARRAS_MAX } from '@shared/boards'
import { formatarCelula } from '../boardsFormat'
import { linhasQueCabem } from '../grade'
import { larguraDaBarra } from './graficos'
import { MaisLinhas } from './MaisLinhas'
import { resumoDasSeries, type CorpoProps } from './tipos'

/** `h-7`. */
const ALTURA_BARRA = 28

export function WidgetBarra({ widget, resultado }: CorpoProps<'series'>) {
  const valores = resultado.series[0]?.valores ?? []
  const categorias = resultado.categorias.slice(0, BARRAS_MAX)
  const maior = Math.max(0, ...categorias.map((_, i) => valores[i] ?? 0))
  const cabem = linhasQueCabem(widget.pos.h, ALTURA_BARRA, categorias.length)
  return (
    <>
      <ul data-board-grafico="barra" role="img" aria-label={resumoDasSeries(resultado)} className="flex min-w-0 shrink-0 flex-col">
        {categorias.slice(0, cabem).map((c, i) => {
          const valor = valores[i] ?? 0
          return (
            <li key={c.id} className="flex h-7 min-w-0 items-center gap-3" aria-hidden="true">
              <span className="w-[40%] shrink-0 truncate text-13 text-text-muted">{c.rotulo}</span>
              <svg viewBox="0 0 100 8" preserveAspectRatio="none" className="block h-2 min-w-0 flex-1" focusable="false">
                <rect x={0} y={0} width={100} height={8} className="fill-bg-sunken" />
                <rect x={0} y={0} width={larguraDaBarra(valor, maior)} height={8} className="fill-accent">
                  <title>{`${c.rotulo}: ${formatarCelula(valor, resultado.formato)}`}</title>
                </rect>
              </svg>
              <span className="min-w-8 shrink-0 text-right text-13 text-title tabular">{formatarCelula(valor, resultado.formato)}</span>
            </li>
          )
        })}
      </ul>
      <MaisLinhas n={categorias.length - cabem} />
    </>
  )
}
