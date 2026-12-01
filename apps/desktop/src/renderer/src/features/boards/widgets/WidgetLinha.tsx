// Widget `linha` (contrato 183, R12): até 90 pontos numa `polyline` --accent de 2 px sobre a linha de base, no máximo 6
// marcas no eixo do tempo (a primeira e a última sempre) e o maior valor marcado.
import { LINHA_MARCAS_MAX, LINHA_PONTOS_MAX } from '@shared/boards'
import { formatarCelula } from '../boardsFormat'
import { marcasDoEixo, pontosDaLinha } from './graficos'
import { resumoDasSeries, type CorpoProps } from './tipos'

const LARGURA = 320
const TOPO = 18
const PLOT = 84
const BASE = TOPO + PLOT
const ALTURA = BASE + 16

function ancora(x: number): 'start' | 'middle' | 'end' {
  if (x < 24) return 'start'
  if (x > LARGURA - 24) return 'end'
  return 'middle'
}

export function WidgetLinha({ resultado }: CorpoProps<'series'>) {
  const categorias = resultado.categorias.slice(-LINHA_PONTOS_MAX)
  const todos = resultado.series[0]?.valores ?? []
  const valores = categorias.map((_, i) => todos[todos.length - categorias.length + i] ?? 0)
  const pontos = pontosDaLinha(valores, LARGURA, PLOT)
  const marcas = marcasDoEixo(categorias.length, LINHA_MARCAS_MAX)
  const maior = valores.reduce((m, v, i) => (v > (valores[m] ?? 0) ? i : m), 0)
  const pico = valores[maior] && valores[maior] > 0 ? pontos[maior] : undefined
  return (
    <svg
      data-board-grafico="linha"
      role="img"
      aria-label={resumoDasSeries({ ...resultado, categorias, series: [{ nome: resultado.series[0]?.nome ?? '', valores }] })}
      viewBox={`0 0 ${LARGURA} ${ALTURA}`}
      className="block h-auto max-h-full w-full"
      focusable="false"
    >
      <rect x={0} y={BASE} width={LARGURA} height={1} className="fill-line-strong" />
      {pontos.length > 1 && (
        <polyline
          points={pontos.map((p) => `${p.x},${TOPO + p.y}`).join(' ')}
          fill="none"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
          className="stroke-accent"
        />
      )}
      {pico && (
        <>
          <circle cx={pico.x} cy={TOPO + pico.y} r={3} className="fill-accent" />
          <text x={pico.x} y={TOPO + pico.y - 6} textAnchor={ancora(pico.x)} className="fill-text-muted text-11 tabular">
            {formatarCelula(valores[maior] ?? 0, resultado.formato)}
          </text>
        </>
      )}
      {marcas.map((i) => {
        const x = pontos[i]?.x ?? 0
        return (
          <text key={categorias[i]?.id ?? i} x={x} y={ALTURA - 2} textAnchor={ancora(x)} className="fill-text-faint text-11 tabular">
            {categorias[i]?.rotulo}
          </text>
        )
      })}
    </svg>
  )
}
