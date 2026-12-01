// Geometria dos gráficos dos Boards (contrato 183, R12): pura, sem React. Os widgets só desenham o que sai daqui em SVG,
// com cor por classe dos tokens (`fill-chart-N`, `fill-accent`), nunca por estilo inline.
import type { CorSerie } from '@shared/boards'

export interface ArcoDaRosca {
  /** Caminho do anel entre `inicio` e `fim`, centrado em (raio, raio); vazio quando o valor é zero. */
  d: string
  /** Graus, 0 = 3 horas, sentido horário; o primeiro começa em −90 (12 horas). */
  inicio: number
  fim: number
}

const r2 = (n: number): number => Math.round(n * 100) / 100

function ponto(cx: number, r: number, graus: number): string {
  const rad = (graus * Math.PI) / 180
  return `${r2(cx + r * Math.cos(rad))} ${r2(cx + r * Math.sin(rad))}`
}

/** O anel inteiro: duas meias-voltas por fora e duas, no sentido contrário, por dentro (o miolo fica vazado). */
function anel(raio: number, interno: number): string {
  const c = raio
  return [
    `M${c} 0 A${raio} ${raio} 0 1 1 ${c} ${2 * raio} A${raio} ${raio} 0 1 1 ${c} 0 Z`,
    `M${c} ${c - interno} A${interno} ${interno} 0 1 0 ${c} ${c + interno} A${interno} ${interno} 0 1 0 ${c} ${c - interno} Z`,
  ].join(' ')
}

function fatia(raio: number, interno: number, inicio: number, fim: number): string {
  const c = raio
  const grande = fim - inicio > 180 ? 1 : 0
  return [
    `M${ponto(c, raio, inicio)}`,
    `A${raio} ${raio} 0 ${grande} 1 ${ponto(c, raio, fim)}`,
    `L${ponto(c, interno, fim)}`,
    `A${interno} ${interno} 0 ${grande} 0 ${ponto(c, interno, inicio)}`,
    'Z',
  ].join(' ')
}

/** Um arco por valor, na ordem, somando 360°; um valor só (ou o único maior que zero) vira o anel inteiro. */
export function arcosDaRosca(valores: readonly number[], raio: number, espessura: number): ArcoDaRosca[] {
  const positivos = valores.map((v) => (Number.isFinite(v) && v > 0 ? v : 0))
  const total = positivos.reduce((a, b) => a + b, 0)
  const interno = Math.max(0, raio - espessura)
  let angulo = -90
  return positivos.map((v) => {
    const inicio = angulo
    const varredura = total > 0 ? (v / total) * 360 : 0
    angulo += varredura
    const fim = angulo
    if (varredura <= 0) return { d: '', inicio, fim }
    return { d: varredura >= 359.999 ? anel(raio, interno) : fatia(raio, interno, inicio, fim), inicio, fim }
  })
}

/** Um ponto por valor, espalhados na largura; o maior encosta no topo, zero fica na base. */
export function pontosDaLinha(valores: readonly number[], largura: number, altura: number): { x: number; y: number }[] {
  const maior = Math.max(0, ...valores.filter(Number.isFinite))
  const n = valores.length
  return valores.map((v, i) => ({
    x: r2(n > 1 ? (i * largura) / (n - 1) : largura / 2),
    y: r2(maior > 0 ? altura - (Math.max(0, v) / maior) * altura : altura),
  }))
}

/** Índices das marcas do eixo do tempo: no máximo `max`, a primeira e a última sempre. */
export function marcasDoEixo(n: number, max = 6): number[] {
  if (n <= 0) return []
  if (n <= max) return Array.from({ length: n }, (_, i) => i)
  if (max <= 1) return [0]
  const marcas = new Set<number>()
  for (let i = 0; i < max; i++) marcas.add(Math.round((i * (n - 1)) / (max - 1)))
  return [...marcas].sort((a, b) => a - b)
}

/** Largura da barra em % do maior, em passos de 5 arredondados para cima (5 no mínimo quando passa de zero). */
export function larguraDaBarra(valor: number, maior: number): number {
  if (!(valor > 0) || !(maior > 0)) return 0
  return Math.min(100, Math.max(5, Math.ceil((valor / maior) * 20) * 5))
}

// Tabelas literais para o Tailwind achar as classes (a cor da série vem do token, D23).
const FILL_CHART: Readonly<Record<CorSerie, string>> = {
  1: 'fill-chart-1',
  2: 'fill-chart-2',
  3: 'fill-chart-3',
  4: 'fill-chart-4',
  5: 'fill-chart-5',
  6: 'fill-chart-6',
}
const BG_CHART: Readonly<Record<CorSerie, string>> = {
  1: 'bg-chart-1',
  2: 'bg-chart-2',
  3: 'bg-chart-3',
  4: 'bg-chart-4',
  5: 'bg-chart-5',
  6: 'bg-chart-6',
}

/** A cor da categoria (enum com `cor`) ou a da ordem, 1..6. */
export function corDaSerie(cor: CorSerie | null, indice: number): CorSerie {
  return cor ?? (((indice % 6) + 1) as CorSerie)
}

export const fillDaSerie = (cor: CorSerie): string => FILL_CHART[cor]
export const bgDaSerie = (cor: CorSerie): string => BG_CHART[cor]
