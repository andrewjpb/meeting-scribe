// Contrato 232 (adendo 1): as três peças que o painel da conversa e o histórico das automações usam para mostrar um
// atendimento: o desfecho (ícone e nome, sem pílula), a espera (destacada só quando ainda corre) e os totais do período.
// As frases vêm de `@shared/atendimento-texto`; as cores, só dos tokens.
import { Ban, Hourglass, MessageCircleOff, Send, Sparkles, TriangleAlert, UserRound, type LucideIcon } from 'lucide-react'
import type { AtendimentoDesfecho, AtendimentoListado, AtendimentosTotais } from '@shared/atendimento'
import { esperaDe, partesDosTotais, rotuloDesfecho, textoDuracao, textoEspera } from '@shared/atendimento-texto'
import { Icon } from '../../design/Icon'

const DESFECHO_ICONES: Readonly<Record<AtendimentoDesfecho, LucideIcon>> = {
  respondeu: Send,
  propos: Sparkles,
  passou: UserRound,
  'nao-respondeu': MessageCircleOff,
  falhou: TriangleAlert,
  cancelou: Ban,
}

/** A cor do nome do desfecho; o ícone fica sempre em `--text-muted`. */
const DESFECHO_CORES: Readonly<Record<AtendimentoDesfecho, string>> = {
  respondeu: 'text-title',
  propos: 'text-title',
  passou: 'text-accent',
  'nao-respondeu': 'text-rec',
  falhou: 'text-rec',
  cancelou: 'text-text-muted',
}

export function Desfecho({ desfecho }: { desfecho: AtendimentoDesfecho }) {
  return (
    <span data-atendimento-desfecho={desfecho} className={`inline-flex min-w-0 items-center gap-1.5 font-medium whitespace-nowrap ${DESFECHO_CORES[desfecho]}`}>
      <Icon icon={DESFECHO_ICONES[desfecho]} className="shrink-0 text-text-muted" />
      <span>{rotuloDesfecho(desfecho)}</span>
    </span>
  )
}

/** `curto`: só a duração ("42 s", "há 4 min"), para a coluna Espera do histórico. */
export function Espera({ atendimento, agora, curto = false }: { atendimento: AtendimentoListado; agora: number; curto?: boolean }) {
  const espera = esperaDe(atendimento, agora)
  if (!espera) {
    return (
      <span data-atendimento-espera="sem" className="text-text-faint">
        —
      </span>
    )
  }
  const texto = textoEspera(atendimento, agora) ?? ''
  // A dica do modo curto é a frase inteira com a inicial maiúscula, como no desenho aprovado.
  const dica = texto.charAt(0).toUpperCase() + texto.slice(1)
  if (!espera.correndo) {
    return (
      <span data-atendimento-espera="encerrada" className="tabular">
        {curto ? textoDuracao(espera.ms) : texto}
      </span>
    )
  }
  return (
    <span data-atendimento-espera="correndo" {...(curto ? { title: dica } : {})} className="inline-flex items-center gap-1 font-medium whitespace-nowrap text-rec tabular">
      <Icon icon={Hourglass} size={14} className="shrink-0 text-rec" />
      <span>{curto ? `há ${textoDuracao(espera.ms)}` : texto}</span>
    </span>
  )
}

export function Totais({ totais }: { totais: AtendimentosTotais | null }) {
  if (!totais) return null
  return (
    <p data-atendimento-totais className="flex flex-wrap items-baseline gap-x-3.5 gap-y-0.5 text-12 text-text-muted">
      {partesDosTotais(totais).map((parte, indice, partes) => (
        <span key={parte.rotulo} {...(parte.alerta ? { 'data-atendimento-totais-alerta': '' } : {})}>
          <b className={`text-13 font-bold tabular ${parte.alerta ? 'text-rec' : 'text-title'}`}>{parte.valor}</b> {parte.rotulo}
          {/* O espaço entre as partes é visual (gap); para o leitor de tela e o texto copiado, o separador. */}
          {indice < partes.length - 1 ? <span className="sr-only"> · </span> : null}
        </span>
      ))}
    </p>
  )
}
