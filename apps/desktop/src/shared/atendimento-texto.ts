// Contrato 232: as frases dos atendimentos (contrato 227) que o painel da conversa e o histórico das automações
// mostram, num lugar só, para as duas telas e os testes dizerem a mesma coisa. Funções puras: a hora de agora e o
// formatador de hora entram por parâmetro. Nenhuma frase traz nome de pessoa, telefone ou texto de mensagem.
import type { AtendimentoDesfecho, AtendimentoListado, AtendimentoSemResposta, AtendimentosTotais } from './atendimento'

const DESFECHO_ROTULOS: Readonly<Record<AtendimentoDesfecho, string>> = {
  respondeu: 'Respondeu',
  propos: 'Propôs',
  passou: 'Passou para você',
  'nao-respondeu': 'Não respondeu',
  cancelou: 'Cancelou',
  falhou: 'Falhou',
}

export function rotuloDesfecho(d: AtendimentoDesfecho): string {
  return DESFECHO_ROTULOS[d]
}

/** "42 s", "3 min", "9 h 12 min", "2 d 3 h": sempre para baixo, no mínimo "1 s"; negativo ou não finito vale 0. */
export function textoDuracao(ms: number): string {
  const s = Number.isFinite(ms) ? Math.floor(Math.max(0, ms) / 1000) : 0
  if (s < 60) return `${Math.max(1, s)} s`
  const min = Math.floor(s / 60)
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  if (h < 24) return min % 60 ? `${h} h ${min % 60} min` : `${h} h`
  const d = Math.floor(h / 24)
  return h % 24 ? `${d} d ${h % 24} h` : `${d} d`
}

/** Da chegada até a resposta, ou até a primeira mensagem depois do "não respondeu"; sem as duas, ainda correndo. Com
 * alguma dessas horas inválida, não há espera. */
export function esperaDe(a: AtendimentoListado, agora: number): { ms: number; correndo: boolean } | null {
  if (a.antigo) return null
  const chegou = Date.parse(a.chegouEm)
  if (Number.isNaN(chegou)) return null
  const fim = a.respondidoEm ?? a.encerradoEm
  if (fim === undefined) return { ms: agora - chegou, correndo: true }
  const terminou = Date.parse(fim)
  return Number.isNaN(terminou) ? null : { ms: terminou - chegou, correndo: false }
}

export function textoEspera(a: AtendimentoListado, agora: number): string | null {
  const espera = esperaDe(a, agora)
  if (!espera) return null
  return espera.correndo ? `esperando há ${textoDuracao(espera.ms)}` : `esperou ${textoDuracao(espera.ms)}`
}

function motivoSemResposta(motivo: AtendimentoSemResposta, ate: string | undefined, hora: (iso: string) => string): string {
  switch (motivo) {
    case 'dono-respondeu':
      return ate ? `você tinha respondido há pouco (pausa até ${hora(ate)})` : 'você tinha respondido há pouco'
    case 'pausada':
      return ate ? `conversa pausada até ${hora(ate)}` : 'conversa pausada'
    case 'desligado':
      return 'atendimento desligado nesta conversa'
    case 'pausa-geral':
      return 'todos os atendimentos pausados'
    case 'fora-do-horario':
      return 'fora do horário'
    case 'limite':
      return 'limite de respostas atingido'
    case 'antes-de-ligar':
      return 'mensagem chegou antes de o agente ser ligado'
    case 'antiga':
      return 'mensagem antiga (o app estava fechado)'
  }
}

/** Por que o atendimento terminou assim; `null` quando não há o que dizer. */
export function textoMotivo(a: AtendimentoListado, hora: (iso: string) => string): string | null {
  switch (a.desfecho) {
    case 'nao-respondeu':
      return a.semResposta ? motivoSemResposta(a.semResposta, a.ate, hora) : null
    case 'cancelou':
      if (a.cortado === 'dono') return 'você escreveu antes de a resposta sair'
      if (a.cortado === 'contato') return 'o contato escreveu de novo antes de a resposta sair'
      return 'o atendimento foi desligado ou pausado antes de a resposta sair'
    case 'propos':
      if (a.proposta === 'enviada') return 'você enviou a proposta'
      if (a.proposta === 'descartada') return 'você descartou a proposta'
      return 'esperando você aprovar'
    case 'respondeu':
      if (a.cortado === 'dono') return 'você escreveu no meio da resposta'
      if (a.cortado === 'contato') return 'o contato escreveu no meio da resposta'
      return null
    case 'passou':
    case 'falhou':
      return a.detalhe ?? null
  }
}

export function textoMensagens(n: number): string | null {
  return n > 1 ? `${n} mensagens` : null
}

/** A coluna Detalhe do histórico: o motivo e a quantidade de mensagens, o que houver. */
export function textoDetalhe(a: AtendimentoListado, hora: (iso: string) => string): string {
  if (a.antigo) return 'registro de antes da atualização'
  return [textoMotivo(a, hora), textoMensagens(a.mensagens)].filter((parte): parte is string => parte !== null).join(' · ')
}

/** Os totais do período, como "10 chegaram · 5 respondidos · 5 sem resposta · 6 min de espera média" (sem nenhuma espera
 * terminada, "sem dados de espera média"). */
export function partesDosTotais(t: AtendimentosTotais): { valor: string; rotulo: string; alerta?: true }[] {
  const partes: { valor: string; rotulo: string; alerta?: true }[] = [
    { valor: String(t.chegaram), rotulo: t.chegaram === 1 ? 'chegou' : 'chegaram' },
    { valor: String(t.respondidos), rotulo: t.respondidos === 1 ? 'respondido' : 'respondidos' },
    t.naoRespondidos > 0 ? { valor: String(t.naoRespondidos), rotulo: 'sem resposta', alerta: true } : { valor: String(t.naoRespondidos), rotulo: 'sem resposta' },
  ]
  partes.push({ valor: t.esperaMediaMs === null ? 'sem dados' : textoDuracao(t.esperaMediaMs), rotulo: 'de espera média' })
  return partes
}
