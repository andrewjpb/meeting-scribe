import { ChartBarBig, ChartLine, ChartPie, Hash, List, Table, Type, type LucideIcon } from 'lucide-react'
import type { TipoWidget, Widget } from '@shared/boards'
import { descreverConsulta } from '@shared/boards-catalogo'
import { Icon } from '../../design/Icon'

const ICONE_DO_TIPO: Record<TipoWidget, LucideIcon> = { numero: Hash, lista: List, tabela: Table, barra: ChartBarBig, linha: ChartLine, rosca: ChartPie, texto: Type }
export const ROTULO_DO_TIPO: Record<TipoWidget, string> = { numero: 'número', lista: 'lista', tabela: 'tabela', barra: 'barras', linha: 'linha', rosca: 'rosca', texto: 'texto' }

/**
 * Um widget em uma linha (contrato 184, mockups 05 e 06): o ícone do tipo, o título, a consulta em palavras e o tipo à
 * direita. Usado nos cartões do Assistente (contrato 187) e na lista da prévia (contrato 186); `marca` diz se o widget
 * entra ou sai numa edição.
 */
export function WidgetResumo({ widget, marca }: { widget: Pick<Widget, 'tipo' | 'titulo' | 'consulta'>; marca?: 'entra' | 'sai' }) {
  return (
    <div data-widget-resumo={widget.tipo} data-widget-marca={marca} className="flex h-11 min-w-0 items-center gap-3">
      <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] bg-bg-sunken text-text-muted">
        <Icon icon={ICONE_DO_TIPO[widget.tipo]} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-13 font-medium text-title">{widget.titulo}</span>
        <span className="truncate text-12 text-text-muted">{descreverConsulta(widget.consulta, widget.tipo)}</span>
      </div>
      <span className="shrink-0 text-12 text-text-muted">{ROTULO_DO_TIPO[widget.tipo]}</span>
    </div>
  )
}
