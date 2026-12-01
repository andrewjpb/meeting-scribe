// A grade de um board (contrato 184, D4, R8): 12 colunas, cada widget na posição dele pelas classes de `grade.ts` e o
// resultado do motor calculado por widget. O cálculo fica memorizado pelo widget e pela fatia dos dados do domínio dele:
// quando um store muda, só os widgets daquele domínio recalculam.
import { memo, useMemo } from 'react'
import { useNavigate } from 'react-router'
import { executarConsulta } from '@shared/boards-query'
import type { DadosBoards, Dominio, Widget } from '@shared/boards'
import { settingsPath } from '@shared/routes'
import { GRADE_CLASSES } from './grade'
import { WidgetCartao } from './widgets/WidgetCartao'

/** A parte de `dados` que o domínio lê (`reunioes` já traz as tarefas dentro). */
function fatiaDe(dominio: Dominio | undefined, dados: DadosBoards): unknown {
  switch (dominio) {
    case 'whatsapp':
      return dados.whatsapp
    case 'whatsapp-mensagens':
      return dados.whatsappMensagens
    case 'triagem':
      return dados.triagem
    case 'email':
    case 'email-contas':
      return dados.email
    case 'tarefas':
      return dados.tarefas
    case 'funil':
      return dados.funil
    case 'reunioes':
      return dados.reunioes
    case 'automacoes':
      return dados.automacoes
    case 'notificacoes':
      return dados.notificacoes
    default:
      return null
  }
}

interface WidgetNaGradeProps {
  widget: Widget
  dados: DadosBoards
  fatia: unknown
  onConfigurarWhatsApp: (() => void) | undefined
}

// `dados` muda a cada atualização de qualquer domínio; o que decide o recálculo é a fatia (e o dia e o fuso).
const WidgetNaGrade = memo(
  function WidgetNaGrade({ widget, dados, onConfigurarWhatsApp }: WidgetNaGradeProps) {
    const resultado = useMemo(() => executarConsulta(widget, dados), [widget, dados])
    return <WidgetCartao widget={widget} resultado={resultado} agora={dados.now} timeZone={dados.timeZone} onConfigurarWhatsApp={onConfigurarWhatsApp} />
  },
  (antes, depois) =>
    antes.widget === depois.widget &&
    antes.fatia === depois.fatia &&
    antes.dados.hoje === depois.dados.hoje &&
    antes.dados.timeZone === depois.dados.timeZone &&
    antes.onConfigurarWhatsApp === depois.onConfigurarWhatsApp,
)

/** A grade com os dados já montados (a prévia do pedido, contrato 186, usa esta). */
export function BoardGradeComDados({ widgets, dados, onConfigurarWhatsApp }: { widgets: readonly Widget[]; dados: DadosBoards; onConfigurarWhatsApp?: () => void }) {
  return (
    <div data-board-grade className={GRADE_CLASSES}>
      {widgets.map((widget) => (
        <WidgetNaGrade key={widget.id} widget={widget} dados={dados} fatia={fatiaDe(widget.consulta?.dominio, dados)} onConfigurarWhatsApp={onConfigurarWhatsApp} />
      ))}
    </div>
  )
}

/** A grade do board aberto: "Abrir Configurações" dos widgets do WhatsApp desligado leva à aba Contas. */
export function BoardGrade({ widgets, dados }: { widgets: readonly Widget[]; dados: DadosBoards }) {
  const navigate = useNavigate()
  const configurar = useMemo(() => () => void navigate(settingsPath('contas')), [navigate])
  return <BoardGradeComDados widgets={widgets} dados={dados} onConfigurarWhatsApp={configurar} />
}
