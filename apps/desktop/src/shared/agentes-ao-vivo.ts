// Agentes ao vivo (contrato 211, plan D5): os fatos que o main já tem sobre cada agente (rodando, falhou, pausado,
// respondendo, passou a conversa, o resumo de hoje) e a visão pura que vira estado, pose e textos do cartão. O main
// monta os fatos (`main/agents/live.ts`); o renderer chama a visão de novo a cada 30 s para os textos relativos. Sem
// Node e sem zod. Nenhum texto de mensagem entra aqui: só ids de conversa, horários, contagens e o motivo curto da
// passagem (o mesmo do histórico do atendimento).
import { ATENDIMENTO_MOTIVO_DETALHE } from './atendimento'
import { dayKey, wallTime } from './automations'

export type PoseAoVivo = 'padrao' | 'trabalhando' | 'pausado' | 'chamando'
export type EstadoAoVivo = 'trabalhando' | 'chamando' | 'pausado' | 'parado' | 'ligado'

/** Um agente de Automações. Os instantes em ISO. */
export interface FatosAutomacao {
  agentId: string
  rodandoDesde: string | null
  /** Só quando a última execução terminada (fora `test` e `skipped`) foi `error` ou `timeout`. */
  ultimaFalhouEm: string | null
  ultimaExecucaoEm: string | null
  proximaEm: string | null
  gatilho: 'horario' | 'mensagem' | 'reuniao' | null
  agendamentos: { total: number; ligados: number }
  pausaGeral: boolean
  hoje: { execucoes: number; falhas: number }
}

/** Um agente de atendimento do WhatsApp. `respondendo` e `passadas` são ids de conversa. */
export interface FatosAtendimento {
  agentId: string
  respondendo: string[]
  /** Da passagem mais recente para a mais antiga. */
  passadas: { chatId: string; em: string; motivo: string | null }[]
  conversas: { ligadas: number; ativas: number; pausadoAte: string | null }
  pausaGeral: boolean
  ultimaRespostaEm: string | null
  hoje: { respostas: number; passadas: number }
}

/** `scribe:agents-live` e `scribe:agents-live-changed`. */
export interface AgentesAoVivo {
  geradoEm: string
  automacoes: FatosAutomacao[]
  atendimento: FatosAtendimento[]
}

export const AGENTES_AO_VIVO_VAZIO: Readonly<AgentesAoVivo> = Object.freeze({ geradoEm: new Date(0).toISOString(), automacoes: [], atendimento: [] })

export interface VisaoAoVivo {
  estado: EstadoAoVivo
  pose: PoseAoVivo
  rotulo: string
  detalhe: string
  ultima: string
  hoje: { n: number; texto: string }[]
}

const DIAS_ABREVIADOS = ['dom.', 'seg.', 'ter.', 'qua.', 'qui.', 'sex.', 'sáb.'] as const

const two = (value: number): string => String(value).padStart(2, '0')

/** "HH:MM" no fuso. */
function hora(ms: number, fuso: string): string {
  const wall = wallTime(ms, fuso)
  return `${two(wall.hour)}:${two(wall.minute)}`
}

/** Quantos dias de calendário (no fuso) vão de `ms` até `agora`; negativo quando `ms` é depois. */
function diasEntre(ms: number, agora: number, fuso: string): number {
  const dia = (instante: number): number => {
    const [ano, mes, d] = dayKey(instante, fuso).split('-').map(Number)
    return Date.UTC(ano ?? 0, (mes ?? 1) - 1, d ?? 1) / 86_400_000
  }
  return dia(agora) - dia(ms)
}

/** "agora", "há N min", "às HH:MM" (hoje), "ontem às HH:MM", "há N dias" (até 6), "em DD/MM". */
export function quandoAtividade(ms: number, agora: number, fuso: string): string {
  const minutos = Math.floor(Math.max(0, agora - ms) / 60_000)
  if (minutos < 1) return 'agora'
  if (minutos < 60) return `há ${minutos} min`
  return quandoNoDia(ms, agora, fuso)
}

/** As faixas de `quandoAtividade` a partir de "às HH:MM" (sem "agora" e "há N min"). */
function quandoNoDia(ms: number, agora: number, fuso: string): string {
  const dias = diasEntre(ms, agora, fuso)
  if (dias <= 0) return `às ${hora(ms, fuso)}`
  if (dias === 1) return `ontem às ${hora(ms, fuso)}`
  if (dias <= 6) return `há ${dias} dias`
  const wall = wallTime(ms, fuso)
  return `em ${two(wall.day)}/${two(wall.month)}`
}

const instante = (iso: string | null): number | null => {
  if (!iso) return null
  const ms = Date.parse(iso)
  return Number.isNaN(ms) ? null : ms
}

const plural = (n: number, um: string, varios: string): string => (n === 1 ? um : varios)

/** Contrato 212 (adendo 1, A3): o fim do texto do histórico que o cartão não repete. */
const PASSEI = ': passei a conversa para você'

/** Os motivos de lista (limite e silêncio, `ATENDIMENTO_MOTIVO_DETALHE`) no cartão: "Limite do dia atingido". */
const MOTIVO_CURTO: ReadonlyMap<string, string> = new Map(Object.values(ATENDIMENTO_MOTIVO_DETALHE).map((texto) => [texto, texto.endsWith(PASSEI) ? texto.slice(0, -PASSEI.length) : texto]))

const conversas = (n: number): string => `atendendo ${n} ${plural(n, 'conversa', 'conversas')}`

/** O resumo de hoje sem os zeros; tudo zero, a lista vazia (a tela escreve "nada ainda"). */
function resumo(itens: [number, string, string][]): { n: number; texto: string }[] {
  return itens.filter(([n]) => n > 0).map(([n, um, varios]) => ({ n, texto: plural(n, um, varios) }))
}

/** "próxima execução às 14:00", "próxima amanhã às 08:00", "próxima sex. às 17:00", "próxima em 21/12 às 09:00". */
function proxima(ms: number, agora: number, fuso: string): string {
  const dias = -diasEntre(ms, agora, fuso)
  const as = hora(ms, fuso)
  if (dias <= 0) return `próxima execução às ${as}`
  if (dias === 1) return `próxima amanhã às ${as}`
  const wall = wallTime(ms, fuso)
  if (dias <= 6) return `próxima ${DIAS_ABREVIADOS[wall.weekday] ?? ''} às ${as}`
  return `próxima em ${two(wall.day)}/${two(wall.month)} às ${as}`
}

/** Tabela do D5, Automações: a primeira regra que vale. */
export function visaoAutomacao(f: FatosAutomacao, agora: number, fuso: string): VisaoAoVivo {
  const hoje = resumo([
    [f.hoje.execucoes, 'execução', 'execuções'],
    [f.hoje.falhas, 'falha', 'falhas'],
  ])
  const rodando = instante(f.rodandoDesde)
  if (rodando !== null) return { estado: 'trabalhando', pose: 'trabalhando', rotulo: 'Trabalhando', detalhe: 'rodando agora', ultima: `Começou às ${hora(rodando, fuso)}`, hoje }
  const falhou = instante(f.ultimaFalhouEm)
  // A falha de hoje sai com o horário ("Falhou às 10:15"), para achar a execução na lista (CA1).
  if (falhou !== null) return { estado: 'chamando', pose: 'chamando', rotulo: 'Chamando', detalhe: 'a última execução falhou', ultima: `Falhou ${quandoNoDia(falhou, agora, fuso)} · Ver em Execuções`, hoje }
  const ultima = instante(f.ultimaExecucaoEm)
  const ultimaExecucao = ultima === null ? 'Ainda não rodou' : `Última execução ${quandoAtividade(ultima, agora, fuso)}`
  if (f.pausaGeral) return { estado: 'pausado', pose: 'pausado', rotulo: 'Pausado', detalhe: 'agendamentos pausados', ultima: ultimaExecucao, hoje }
  if (f.agendamentos.total === 0) return { estado: 'parado', pose: 'pausado', rotulo: 'Parado', detalhe: 'sem agendamento', ultima: ultimaExecucao, hoje }
  if (f.agendamentos.ligados === 0) return { estado: 'pausado', pose: 'pausado', rotulo: 'Pausado', detalhe: 'agendamento desligado', ultima: ultimaExecucao, hoje }
  const seguinte = instante(f.proximaEm)
  const detalhe = f.gatilho === 'mensagem' ? 'a cada mensagem' : f.gatilho === 'reuniao' ? 'depois de cada reunião' : seguinte === null ? '' : proxima(seguinte, agora, fuso)
  return { estado: 'ligado', pose: 'padrao', rotulo: 'Ligado', detalhe, ultima: ultima === null ? 'Ainda não rodou' : `Rodou ${quandoAtividade(ultima, agora, fuso)}`, hoje }
}

/** Tabela do D5, atendimento: a primeira regra que vale. `nomeDaConversa` vem da lista do WhatsApp no renderer. */
export function visaoAtendimento(f: FatosAtendimento, agora: number, fuso: string, nomeDaConversa: (chatId: string) => string): VisaoAoVivo {
  const hoje = resumo([
    [f.hoje.respostas, 'resposta', 'respostas'],
    [f.hoje.passadas, 'passada', 'passadas'],
  ])
  const atendendo = conversas(f.conversas.ativas)
  const respondendo = f.respondendo[0]
  if (respondendo !== undefined) return { estado: 'trabalhando', pose: 'trabalhando', rotulo: 'Respondendo', detalhe: atendendo, ultima: `Respondendo ${nomeDaConversa(respondendo)} agora`, hoje }
  const passada = f.passadas[0]
  if (passada !== undefined) {
    const em = instante(passada.em)
    const nome = nomeDaConversa(passada.chatId)
    // Motivo de lista: "Marina Alves · Limite do dia atingido"; o texto livre do modelo segue o nome ("Marina Alves pediu
    // pagamento", quadro 09).
    const curto = passada.motivo === null ? undefined : MOTIVO_CURTO.get(passada.motivo)
    if (curto !== undefined) return { estado: 'chamando', pose: 'chamando', rotulo: 'Passou para você', detalhe: atendendo, ultima: `${nome} · ${curto}`, hoje }
    const depois = passada.motivo ?? (em === null ? '' : quandoAtividade(em, agora, fuso))
    return { estado: 'chamando', pose: 'chamando', rotulo: 'Passou para você', detalhe: atendendo, ultima: `${nome} ${depois}`.trim(), hoje }
  }
  const resposta = instante(f.ultimaRespostaEm)
  const ultima = resposta === null ? 'Ainda não respondeu' : `Respondeu ${quandoAtividade(resposta, agora, fuso)}`
  if (f.pausaGeral) return { estado: 'pausado', pose: 'pausado', rotulo: 'Pausado', detalhe: 'todos os atendimentos pausados', ultima, hoje }
  if (f.conversas.ligadas === 0) return { estado: 'parado', pose: 'pausado', rotulo: 'Parado', detalhe: 'nenhuma conversa', ultima, hoje }
  if (f.conversas.ativas === 0) {
    const ate = instante(f.conversas.pausadoAte)
    // Adendo 2 (B1): a pausa que já venceu não é pausa; ao menos a conversa dela voltou a ser atendida (o relógio de 30 s
    // da tela refaz o texto sem aviso do main).
    if (ate !== null && ate <= agora) return { estado: 'ligado', pose: 'padrao', rotulo: 'Ligado', detalhe: conversas(1), ultima, hoje }
    return { estado: 'pausado', pose: 'pausado', rotulo: ate === null ? 'Pausado' : `Pausado até ${hora(ate, fuso)}`, detalhe: '', ultima, hoje }
  }
  return { estado: 'ligado', pose: 'padrao', rotulo: 'Ligado', detalhe: atendendo, ultima, hoje }
}
