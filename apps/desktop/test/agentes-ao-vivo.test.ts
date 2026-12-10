// Contrato 211 (agentes-personagem, CA1 a CA3): a visão pura do estado ao vivo dos agentes, com o relógio fixo em
// 09/12/2026 (quarta) 11:00 em America/Sao_Paulo: estado, pose e textos de cada regra do D5 e o resumo de hoje.
import { describe, expect, it } from 'vitest'
import { ATENDIMENTO_MOTIVO_DETALHE } from '../src/shared/atendimento'
import { quandoAtividade, visaoAtendimento, visaoAutomacao, type FatosAtendimento, type FatosAutomacao } from '../src/shared/agentes-ao-vivo'

const FUSO = 'America/Sao_Paulo'
/** Hora de parede em São Paulo (UTC-3, sem horário de verão em 2026) num dia de dezembro de 2026. */
const sp = (dia: number, hora: number, minuto = 0): number => Date.UTC(2026, 11, dia, hora + 3, minuto)
const iso = (ms: number): string => new Date(ms).toISOString()
const AGORA = sp(9, 11)

const automacao = (fatos: Partial<FatosAutomacao> = {}): FatosAutomacao => ({
  agentId: 'a1',
  rodandoDesde: null,
  ultimaFalhouEm: null,
  ultimaExecucaoEm: null,
  proximaEm: null,
  gatilho: 'horario',
  agendamentos: { total: 1, ligados: 1 },
  pausaGeral: false,
  hoje: { execucoes: 0, falhas: 0 },
  ...fatos,
})

const MARINA = 'a@s.whatsapp.net'
const nomes: Record<string, string> = { [MARINA]: 'Marina Alves' }
const nomeDaConversa = (chatId: string): string => nomes[chatId] ?? chatId.split('@')[0] ?? ''

const atendimento = (fatos: Partial<FatosAtendimento> = {}): FatosAtendimento => ({
  agentId: 'capi',
  respondendo: [],
  passadas: [],
  conversas: { ligadas: 2, ativas: 2, pausadoAte: null },
  pausaGeral: false,
  ultimaRespostaEm: null,
  hoje: { respostas: 0, passadas: 0 },
  ...fatos,
})

describe('quandoAtividade (D5)', () => {
  it('as seis faixas', () => {
    expect(quandoAtividade(AGORA - 30_000, AGORA, FUSO)).toBe('agora')
    expect(quandoAtividade(sp(9, 10, 57), AGORA, FUSO)).toBe('há 3 min')
    expect(quandoAtividade(sp(9, 9), AGORA, FUSO)).toBe('às 09:00')
    expect(quandoAtividade(sp(8, 8), AGORA, FUSO)).toBe('ontem às 08:00')
    expect(quandoAtividade(sp(7, 11), AGORA, FUSO)).toBe('há 2 dias')
    expect(quandoAtividade(sp(3, 11), AGORA, FUSO)).toBe('há 6 dias')
    expect(quandoAtividade(sp(2, 11), AGORA, FUSO)).toBe('em 02/12')
  })
})

describe('visaoAutomacao (CA1)', () => {
  const visao = (fatos: Partial<FatosAutomacao>): ReturnType<typeof visaoAutomacao> => visaoAutomacao(automacao(fatos), AGORA, FUSO)

  it('rodando: Trabalhando, rodando agora, Começou às 10:42', () => {
    expect(visao({ rodandoDesde: iso(sp(9, 10, 42)) })).toMatchObject({ estado: 'trabalhando', pose: 'trabalhando', rotulo: 'Trabalhando', detalhe: 'rodando agora', ultima: 'Começou às 10:42' })
  })

  it('a última falhou: Chamando, com o horário e Ver em Execuções', () => {
    expect(visao({ ultimaFalhouEm: iso(sp(9, 10, 15)) })).toMatchObject({ estado: 'chamando', pose: 'chamando', rotulo: 'Chamando', detalhe: 'a última execução falhou', ultima: 'Falhou às 10:15 · Ver em Execuções' })
  })

  it('rodando e com a última falha: vale trabalhando', () => {
    expect(visao({ rodandoDesde: iso(sp(9, 10, 42)), ultimaFalhouEm: iso(sp(9, 10, 15)) }).estado).toBe('trabalhando')
  })

  it('sem agendamento e sem execução: Parado (quadro 12)', () => {
    expect(visao({ agendamentos: { total: 0, ligados: 0 }, gatilho: null })).toMatchObject({ estado: 'parado', pose: 'pausado', rotulo: 'Parado', detalhe: 'sem agendamento', ultima: 'Ainda não rodou' })
  })

  it('agendamento desligado: Pausado, com a última de ontem', () => {
    expect(visao({ agendamentos: { total: 1, ligados: 0 }, gatilho: null, ultimaExecucaoEm: iso(sp(8, 8)) })).toMatchObject({ estado: 'pausado', pose: 'pausado', rotulo: 'Pausado', detalhe: 'agendamento desligado', ultima: 'Última execução ontem às 08:00' })
  })

  it('pausa geral: agendamentos pausados', () => {
    expect(visao({ pausaGeral: true, proximaEm: iso(sp(9, 14)) })).toMatchObject({ estado: 'pausado', rotulo: 'Pausado', detalhe: 'agendamentos pausados', ultima: 'Ainda não rodou' })
  })

  it('ligado: a próxima hoje, amanhã, num dia da semana, a cada mensagem; a última rodada', () => {
    expect(visao({ proximaEm: iso(sp(9, 14)), ultimaExecucaoEm: iso(sp(9, 9)) })).toMatchObject({ estado: 'ligado', pose: 'padrao', rotulo: 'Ligado', detalhe: 'próxima execução às 14:00', ultima: 'Rodou às 09:00' })
    expect(visao({ proximaEm: iso(sp(10, 8)) }).detalhe).toBe('próxima amanhã às 08:00')
    expect(visao({ proximaEm: iso(sp(11, 17)) }).detalhe).toBe('próxima sex. às 17:00')
    expect(visao({ gatilho: 'mensagem' }).detalhe).toBe('a cada mensagem')
    expect(visao({ gatilho: 'reuniao' }).detalhe).toBe('depois de cada reunião')
    expect(visao({ proximaEm: iso(sp(10, 8)), ultimaExecucaoEm: iso(sp(7, 9)) }).ultima).toBe('Rodou há 2 dias')
    expect(visao({ proximaEm: iso(sp(10, 8)) }).ultima).toBe('Ainda não rodou')
  })
})

describe('visaoAtendimento (CA2)', () => {
  const visao = (fatos: Partial<FatosAtendimento>): ReturnType<typeof visaoAtendimento> => visaoAtendimento(atendimento(fatos), AGORA, FUSO, nomeDaConversa)

  it('respondendo: Respondendo, atendendo 4 conversas, com o nome da conversa', () => {
    expect(visao({ respondendo: [MARINA], conversas: { ligadas: 4, ativas: 4, pausadoAte: null } })).toMatchObject({ estado: 'trabalhando', pose: 'trabalhando', rotulo: 'Respondendo', detalhe: 'atendendo 4 conversas', ultima: 'Respondendo Marina Alves agora' })
  })

  it('passou a conversa: Passou para você, com o motivo; sem nome, o número', () => {
    expect(visao({ passadas: [{ chatId: MARINA, em: iso(sp(9, 10, 50)), motivo: 'pediu pagamento' }] })).toMatchObject({ estado: 'chamando', pose: 'chamando', rotulo: 'Passou para você', detalhe: 'atendendo 2 conversas', ultima: 'Marina Alves pediu pagamento' })
    expect(visao({ passadas: [{ chatId: '5511999990000@s.whatsapp.net', em: iso(sp(9, 10, 50)), motivo: null }] }).ultima).toBe('5511999990000 há 10 min')
  })

  it('contrato 212 (adendo 1, A3): motivo de limite ou silêncio vira "<conversa> · <motivo curto>"', () => {
    const com = (motivo: string): string => visao({ passadas: [{ chatId: MARINA, em: iso(sp(9, 10, 50)), motivo }] }).ultima
    expect(com(ATENDIMENTO_MOTIVO_DETALHE.dia)).toBe('Marina Alves · Limite do dia atingido')
    expect(com(ATENDIMENTO_MOTIVO_DETALHE['conversa-hora'])).toBe('Marina Alves · Limite da conversa na hora')
    expect(com(ATENDIMENTO_MOTIVO_DETALHE['geral-hora'])).toBe('Marina Alves · Limite geral da hora')
    expect(com(ATENDIMENTO_MOTIVO_DETALHE.silencio)).toBe('Marina Alves · Horário de silêncio')
    expect(com('pediu pagamento')).toBe('Marina Alves pediu pagamento')
  })

  it('nenhuma conversa ligada: Parado', () => {
    expect(visao({ conversas: { ligadas: 0, ativas: 0, pausadoAte: null } })).toMatchObject({ estado: 'parado', pose: 'pausado', rotulo: 'Parado', detalhe: 'nenhuma conversa', ultima: 'Ainda não respondeu' })
  })

  it('todas pausadas: Pausado até 15:30, sem detalhe', () => {
    expect(visao({ conversas: { ligadas: 1, ativas: 0, pausadoAte: iso(sp(9, 15, 30)) } })).toMatchObject({ estado: 'pausado', pose: 'pausado', rotulo: 'Pausado até 15:30', detalhe: '' })
  })

  it('adendo 2 (B1): a pausa vencida não é pausa', () => {
    const pausa = { ligadas: 1, ativas: 0, pausadoAte: iso(sp(9, 15, 30)) }
    const em = (hora: number, minuto: number): ReturnType<typeof visaoAtendimento> => visaoAtendimento(atendimento({ conversas: pausa }), sp(9, hora, minuto), FUSO, nomeDaConversa)
    expect(em(15, 29)).toMatchObject({ estado: 'pausado', rotulo: 'Pausado até 15:30', detalhe: '' })
    for (const depois of [em(15, 30), em(15, 31)]) expect(depois).toMatchObject({ estado: 'ligado', pose: 'padrao', rotulo: 'Ligado', detalhe: 'atendendo 1 conversa' })
    // (c) Duas conversas, a pausa de uma venceu (15:30) e a da outra vale (16:00): os fatos trazem o menor fim, e às 15:31
    // a visão dá ligado com 1 conversa; os fatos montados depois do vencimento já trazem `ativas: 1`, com o mesmo texto.
    const duas = visaoAtendimento(atendimento({ conversas: { ligadas: 2, ativas: 0, pausadoAte: iso(sp(9, 15, 30)) } }), sp(9, 15, 31), FUSO, nomeDaConversa)
    expect(duas).toMatchObject({ estado: 'ligado', rotulo: 'Ligado', detalhe: 'atendendo 1 conversa' })
    const remontado = visaoAtendimento(atendimento({ conversas: { ligadas: 2, ativas: 1, pausadoAte: null } }), sp(9, 15, 31), FUSO, nomeDaConversa)
    expect(remontado).toMatchObject({ estado: 'ligado', rotulo: 'Ligado', detalhe: 'atendendo 1 conversa' })
  })

  it('pausa geral: todos os atendimentos pausados', () => {
    expect(visao({ pausaGeral: true })).toMatchObject({ estado: 'pausado', rotulo: 'Pausado', detalhe: 'todos os atendimentos pausados' })
  })

  it('ligado: atendendo N conversas e a última resposta', () => {
    expect(visao({ ultimaRespostaEm: iso(sp(9, 10, 57)) })).toMatchObject({ estado: 'ligado', pose: 'padrao', rotulo: 'Ligado', detalhe: 'atendendo 2 conversas', ultima: 'Respondeu há 3 min' })
    expect(visao({ conversas: { ligadas: 1, ativas: 1, pausadoAte: null } }).detalhe).toBe('atendendo 1 conversa')
  })
})

describe('resumo de hoje (CA3)', () => {
  it('Automações: execuções e falhas sem os zeros', () => {
    expect(visaoAutomacao(automacao({ hoje: { execucoes: 14, falhas: 1 } }), AGORA, FUSO).hoje).toEqual([
      { n: 14, texto: 'execuções' },
      { n: 1, texto: 'falha' },
    ])
    expect(visaoAutomacao(automacao({ hoje: { execucoes: 1, falhas: 0 } }), AGORA, FUSO).hoje).toEqual([{ n: 1, texto: 'execução' }])
    expect(visaoAutomacao(automacao({ hoje: { execucoes: 2, falhas: 2 } }), AGORA, FUSO).hoje).toEqual([
      { n: 2, texto: 'execuções' },
      { n: 2, texto: 'falhas' },
    ])
    expect(visaoAutomacao(automacao(), AGORA, FUSO).hoje).toEqual([])
  })

  it('atendimento: respostas e passadas', () => {
    expect(visaoAtendimento(atendimento({ hoje: { respostas: 12, passadas: 1 } }), AGORA, FUSO, nomeDaConversa).hoje).toEqual([
      { n: 12, texto: 'respostas' },
      { n: 1, texto: 'passada' },
    ])
    expect(visaoAtendimento(atendimento({ hoje: { respostas: 1, passadas: 2 } }), AGORA, FUSO, nomeDaConversa).hoje).toEqual([
      { n: 1, texto: 'resposta' },
      { n: 2, texto: 'passadas' },
    ])
    expect(visaoAtendimento(atendimento(), AGORA, FUSO, nomeDaConversa).hoje).toEqual([])
  })
})
