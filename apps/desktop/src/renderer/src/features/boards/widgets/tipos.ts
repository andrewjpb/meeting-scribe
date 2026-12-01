// O que todo corpo de widget recebe (contrato 183): o widget, o pedaço do `Resultado` do motor que é dele, a hora e o fuso.
import type { Resultado, TipoCampo, Widget } from '@shared/boards'
import { campoDe, type CampoCatalogo } from '@shared/boards-catalogo'
import { formatarCelula } from '../boardsFormat'

export interface CorpoProps<T extends Resultado['tipo']> {
  widget: Widget
  resultado: Extract<Resultado, { tipo: T }>
  agora: number
  timeZone: string
}

/** O campo do catálogo de uma coluna do resultado (rótulos de booleano e de enum). */
export function campoDoWidget(widget: Widget, id: string | undefined): CampoCatalogo | null {
  return widget.consulta && id ? campoDe(widget.consulta.dominio, id) : null
}

/** Tipos que se alinham à direita e em `tabular-nums`. */
export const TIPOS_A_DIREITA: readonly TipoCampo[] = ['numero', 'moeda', 'duracao', 'data', 'dia']

/** O resumo em texto de um gráfico, para o `aria-label` ("Urgente 6, Profissional 12"). */
export function resumoDasSeries(resultado: Extract<Resultado, { tipo: 'series' }>): string {
  const valores = resultado.series[0]?.valores ?? []
  return resultado.categorias.map((c, i) => `${c.rotulo} ${formatarCelula(valores[i] ?? 0, resultado.formato)}`).join(', ')
}
