// O cartão de um widget dos Boards (contrato 183, R11): o cartão do Início (--bg-raised, fio --line-strong, raio do painel)
// na posição da grade, o título com o total à direita e o corpo pelo tipo do widget. O `ResultadoWidget` vem pronto do
// motor; aqui só se desenha, com o dado sempre como texto do React (N2, N3).
import { BOARD_INVALIDO_TEXTO, WHATSAPP_DESLIGADO_TEXTO, type OpcoesBarra, type ResultadoWidget, type Widget } from '@shared/boards'
import { Button } from '../../../design/Button'
import { INICIO_CARTAO_CABECALHO_CLASS, INICIO_CARTAO_CLASS, INICIO_CARTAO_TITULO_CLASS } from '../../inicio/inicioFormat'
import { formatarCelula } from '../boardsFormat'
import { classesDaPosicao } from '../grade'
import { WidgetBarra } from './WidgetBarra'
import { WidgetLinha } from './WidgetLinha'
import { WidgetLista } from './WidgetLista'
import { WidgetNumero } from './WidgetNumero'
import { WidgetRosca } from './WidgetRosca'
import { WidgetTabela } from './WidgetTabela'
import { WidgetTexto } from './WidgetTexto'

export type EstadoWidget = 'carregando' | 'desligado' | 'invalido' | 'vazio' | 'ok'

interface WidgetCartaoProps {
  widget: Widget
  resultado: ResultadoWidget
  agora: number
  timeZone: string
  onConfigurarWhatsApp?: (() => void) | undefined
}

/** O resultado que não combina com o tipo do widget vira `invalido` (nunca um corpo desenhado com o dado errado). */
const RESULTADO_DO_TIPO = { numero: 'valor', lista: 'linhas', tabela: 'linhas', barra: 'series', linha: 'series', rosca: 'series', texto: null } as const
const RESULTADO_ERRADO = 'O resultado não combina com o tipo do widget.'

function estadoDe(widget: Widget, resultado: ResultadoWidget): EstadoWidget {
  if (resultado.tipo === 'indisponivel') return resultado.motivo
  // O main marca o widget gravado que deixou de passar no esquema (D5, R9), mesmo que o motor não tenha dito.
  if (widget.erro) return 'invalido'
  if (widget.tipo === 'texto') return 'ok'
  if (resultado.tipo !== RESULTADO_DO_TIPO[widget.tipo]) return 'invalido'
  if (resultado.tipo === 'linhas') return resultado.linhas.length ? 'ok' : 'vazio'
  if (resultado.tipo === 'series') return resultado.total > 0 && resultado.categorias.length ? 'ok' : 'vazio'
  return 'ok'
}

/** À direita do título: o número de itens nas listas e tabelas, e o total com o rótulo nas barras com `rotuloTotal`. */
function totalDoCabecalho(widget: Widget, resultado: ResultadoWidget): string | null {
  if (resultado.tipo === 'linhas' && (widget.tipo === 'lista' || widget.tipo === 'tabela')) return formatarCelula(resultado.total, 'numero')
  if (resultado.tipo === 'series' && widget.tipo === 'barra') {
    const rotulo = (widget.opcoes as OpcoesBarra | undefined)?.rotuloTotal
    return rotulo ? `${formatarCelula(resultado.total, 'numero')} ${rotulo}` : null
  }
  return null
}

function Carregando() {
  return (
    <div className="flex flex-col gap-2 pt-1" aria-hidden="true">
      <span className="h-3 w-3/4 rounded-[var(--radius-control)] bg-bg-sunken" />
      <span className="h-3 w-1/2 rounded-[var(--radius-control)] bg-bg-sunken" />
      <span className="h-3 w-2/3 rounded-[var(--radius-control)] bg-bg-sunken" />
    </div>
  )
}

function Corpo({ widget, resultado, agora, timeZone }: Omit<WidgetCartaoProps, 'onConfigurarWhatsApp'>) {
  if (widget.tipo === 'texto') return <WidgetTexto widget={widget} timeZone={timeZone} />
  switch (resultado.tipo) {
    case 'valor':
      return <WidgetNumero widget={widget} resultado={resultado} agora={agora} timeZone={timeZone} />
    case 'linhas':
      return widget.tipo === 'tabela' ? (
        <WidgetTabela widget={widget} resultado={resultado} agora={agora} timeZone={timeZone} />
      ) : (
        <WidgetLista widget={widget} resultado={resultado} agora={agora} timeZone={timeZone} />
      )
    case 'series':
      if (widget.tipo === 'rosca') return <WidgetRosca widget={widget} resultado={resultado} agora={agora} timeZone={timeZone} />
      if (widget.tipo === 'linha') return <WidgetLinha widget={widget} resultado={resultado} agora={agora} timeZone={timeZone} />
      return <WidgetBarra widget={widget} resultado={resultado} agora={agora} timeZone={timeZone} />
    default:
      return null
  }
}

export function WidgetCartao({ widget, resultado, agora, timeZone, onConfigurarWhatsApp }: WidgetCartaoProps) {
  const estado = estadoDe(widget, resultado)
  const total = estado === 'ok' ? totalDoCabecalho(widget, resultado) : null
  const mensagem = resultado.tipo === 'indisponivel' ? resultado.mensagem : (widget.erro ?? RESULTADO_ERRADO)
  return (
    <section
      data-board-widget={widget.id}
      data-widget-tipo={widget.tipo}
      data-widget-estado={estado}
      aria-label={widget.titulo}
      className={`${INICIO_CARTAO_CLASS} min-h-0 overflow-hidden ${classesDaPosicao(widget.pos)}`}
    >
      <header className={`${INICIO_CARTAO_CABECALHO_CLASS} shrink-0`}>
        <h3 className={`${INICIO_CARTAO_TITULO_CLASS} min-w-0 flex-1 truncate`}>{widget.titulo}</h3>
        {total && <span className="shrink-0 text-12 text-text-muted tabular">{total}</span>}
      </header>
      <div data-widget-corpo="" className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        {estado === 'carregando' && <Carregando />}
        {estado === 'desligado' && (
          <div className="flex flex-col items-start gap-2">
            <p className="text-13 text-text-muted">{WHATSAPP_DESLIGADO_TEXTO}</p>
            {onConfigurarWhatsApp && (
              <Button variant="secondary" onClick={onConfigurarWhatsApp} action="board-abrir-configuracoes">
                Abrir Configurações
              </Button>
            )}
          </div>
        )}
        {estado === 'invalido' && (
          <div className="flex flex-col gap-1">
            <p className="text-13 text-text-muted">{BOARD_INVALIDO_TEXTO}</p>
            {mensagem && <p className="text-12 text-text-faint">{mensagem}</p>}
          </div>
        )}
        {estado === 'vazio' && <p className="text-13 text-text-muted">Nada por aqui.</p>}
        {estado === 'ok' && <Corpo widget={widget} resultado={resultado} agora={agora} timeZone={timeZone} />}
      </div>
    </section>
  )
}
