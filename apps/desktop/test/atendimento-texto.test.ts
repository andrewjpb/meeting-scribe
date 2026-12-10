// Contrato 232 (CA1 a CA9): as frases dos atendimentos que o painel da conversa e o histórico das automações mostram.
import { describe, expect, it } from 'vitest'
import type { AtendimentoListado } from '../src/shared/atendimento'
import { esperaDe, partesDosTotais, rotuloDesfecho, textoDetalhe, textoDuracao, textoEspera, textoMensagens, textoMotivo } from '../src/shared/atendimento-texto'

const CHEGOU = '2026-12-10T19:41:00.000Z'
const T0 = Date.parse(CHEGOU)
const at = (extra: Partial<AtendimentoListado> = {}): AtendimentoListado => ({
  id: 'm1',
  chatId: '5511@s.whatsapp.net',
  agentId: 'ag-1',
  desfecho: 'respondeu',
  chegouEm: CHEGOU,
  mensagens: 1,
  registradoEm: CHEGOU,
  ...extra,
})
const hora = () => '20:35'
const S = 1000
const MIN = 60 * S
const H = 60 * MIN
const D = 24 * H

describe('atendimento-texto', () => {
  it('CA1: rotuloDesfecho dá o nome de cada desfecho', () => {
    expect(rotuloDesfecho('respondeu')).toBe('Respondeu')
    expect(rotuloDesfecho('propos')).toBe('Propôs')
    expect(rotuloDesfecho('passou')).toBe('Passou para você')
    expect(rotuloDesfecho('nao-respondeu')).toBe('Não respondeu')
    expect(rotuloDesfecho('cancelou')).toBe('Cancelou')
    expect(rotuloDesfecho('falhou')).toBe('Falhou')
  })

  it('CA2: textoDuracao arredonda para baixo nas unidades de s, min, h e d, com negativo valendo 0', () => {
    expect(textoDuracao(0)).toBe('1 s')
    expect(textoDuracao(400)).toBe('1 s')
    expect(textoDuracao(42_000)).toBe('42 s')
    expect(textoDuracao(59_999)).toBe('59 s')
    expect(textoDuracao(60_000)).toBe('1 min')
    expect(textoDuracao(3 * MIN + 59 * S)).toBe('3 min')
    expect(textoDuracao(60 * MIN)).toBe('1 h')
    expect(textoDuracao(9 * H + 12 * MIN)).toBe('9 h 12 min')
    expect(textoDuracao(24 * H)).toBe('1 d')
    expect(textoDuracao(2 * D + 3 * H + 40 * MIN)).toBe('2 d 3 h')
    expect(textoDuracao(-5000)).toBe('1 s')
  })

  it('CA2: textoDuracao com valor que não é número finito diz o mesmo que para 0', () => {
    expect(textoDuracao(Number.NaN)).toBe(textoDuracao(0))
    expect(textoDuracao(Number.POSITIVE_INFINITY)).toBe(textoDuracao(0))
    expect(textoDuracao(Number.NEGATIVE_INFINITY)).toBe(textoDuracao(0))
  })

  it('CA3: esperaDe vai até a resposta, ou até o encerramento, ou corre até agora; o registro antigo não tem espera', () => {
    const agora = T0 + 4 * MIN
    expect(esperaDe(at({ antigo: true, respondidoEm: new Date(T0 + 42 * S).toISOString() }), agora)).toBeNull()
    expect(esperaDe(at({ respondidoEm: new Date(T0 + 42 * S).toISOString(), encerradoEm: new Date(T0 + 90 * S).toISOString() }), agora)).toEqual({ ms: 42 * S, correndo: false })
    expect(esperaDe(at({ desfecho: 'nao-respondeu', encerradoEm: new Date(T0 + 90 * S).toISOString() }), agora)).toEqual({ ms: 90 * S, correndo: false })
    expect(esperaDe(at({ desfecho: 'nao-respondeu' }), agora)).toEqual({ ms: 4 * MIN, correndo: true })
  })

  it('CA3: esperaDe com hora inválida na chegada, na resposta ou no encerramento não tem espera', () => {
    const agora = T0 + 4 * 60_000
    expect(esperaDe(at({ chegouEm: 'não é data' }), agora)).toBeNull()
    expect(esperaDe(at({ respondidoEm: 'não é data' }), agora)).toBeNull()
    expect(esperaDe(at({ desfecho: 'nao-respondeu', encerradoEm: 'não é data' }), agora)).toBeNull()
    expect(textoEspera(at({ respondidoEm: 'não é data' }), agora)).toBeNull()
  })

  it('CA4: textoEspera diz "esperou" quando terminou e "esperando há" quando corre', () => {
    const agora = T0 + 4 * MIN
    expect(textoEspera(at({ antigo: true }), agora)).toBeNull()
    expect(textoEspera(at({ respondidoEm: new Date(T0 + 42 * S).toISOString() }), agora)).toBe('esperou 42 s')
    expect(textoEspera(at({ desfecho: 'nao-respondeu' }), agora)).toBe('esperando há 4 min')
  })

  it('CA5: textoMotivo do "não respondeu" por motivo, com a hora do fim da pausa', () => {
    const nr = (extra: Partial<AtendimentoListado>) => textoMotivo(at({ desfecho: 'nao-respondeu', ...extra }), hora)
    const ATE = '2026-12-10T20:35:00.000Z'
    expect(nr({ semResposta: 'dono-respondeu', ate: ATE })).toBe('você tinha respondido há pouco (pausa até 20:35)')
    expect(nr({ semResposta: 'dono-respondeu' })).toBe('você tinha respondido há pouco')
    expect(nr({ semResposta: 'pausada', ate: ATE })).toBe('conversa pausada até 20:35')
    expect(nr({ semResposta: 'pausada' })).toBe('conversa pausada')
    expect(nr({ semResposta: 'desligado' })).toBe('atendimento desligado nesta conversa')
    expect(nr({ semResposta: 'pausa-geral' })).toBe('todos os atendimentos pausados')
    expect(nr({ semResposta: 'fora-do-horario' })).toBe('fora do horário')
    expect(nr({ semResposta: 'limite' })).toBe('limite de respostas atingido')
    expect(nr({ semResposta: 'antes-de-ligar' })).toBe('mensagem chegou antes de o agente ser ligado')
    expect(nr({ semResposta: 'antiga' })).toBe('mensagem antiga (o app estava fechado)')
    expect(nr({})).toBeNull()
  })

  it('CA6: textoMotivo dos demais desfechos', () => {
    const m = (extra: Partial<AtendimentoListado>) => textoMotivo(at(extra), hora)
    expect(m({ desfecho: 'cancelou', cortado: 'dono' })).toBe('você escreveu antes de a resposta sair')
    expect(m({ desfecho: 'cancelou', cortado: 'contato' })).toBe('o contato escreveu de novo antes de a resposta sair')
    expect(m({ desfecho: 'cancelou' })).toBe('o atendimento foi desligado ou pausado antes de a resposta sair')
    expect(m({ desfecho: 'propos', proposta: 'enviada' })).toBe('você enviou a proposta')
    expect(m({ desfecho: 'propos', proposta: 'descartada' })).toBe('você descartou a proposta')
    expect(m({ desfecho: 'propos' })).toBe('esperando você aprovar')
    expect(m({ desfecho: 'respondeu', cortado: 'dono' })).toBe('você escreveu no meio da resposta')
    expect(m({ desfecho: 'respondeu', cortado: 'contato' })).toBe('o contato escreveu no meio da resposta')
    expect(m({ desfecho: 'respondeu' })).toBeNull()
    expect(m({ desfecho: 'passou', detalhe: 'pediu para falar com uma pessoa' })).toBe('pediu para falar com uma pessoa')
    expect(m({ desfecho: 'passou' })).toBeNull()
    expect(m({ desfecho: 'falhou', detalhe: 'não foi possível falar com o Claude' })).toBe('não foi possível falar com o Claude')
    expect(m({ desfecho: 'falhou' })).toBeNull()
  })

  it('CA7: textoMensagens só fala com mais de uma mensagem', () => {
    expect(textoMensagens(1)).toBeNull()
    expect(textoMensagens(3)).toBe('3 mensagens')
  })

  it('CA8: textoDetalhe junta o motivo e as mensagens, nessa ordem; o registro antigo diz que é de antes', () => {
    expect(textoDetalhe(at({ antigo: true, mensagens: 3 }), hora)).toBe('registro de antes da atualização')
    expect(textoDetalhe(at({ mensagens: 3 }), hora)).toBe('3 mensagens')
    expect(textoDetalhe(at({ desfecho: 'nao-respondeu', semResposta: 'desligado', mensagens: 2 }), hora)).toBe('atendimento desligado nesta conversa · 2 mensagens')
    expect(textoDetalhe(at({ desfecho: 'propos', proposta: 'enviada' }), hora)).toBe('você enviou a proposta')
    expect(textoDetalhe(at(), hora)).toBe('')
  })

  it('CA9: partesDosTotais com plural, singular, o alerta só com "sem resposta" acima de zero e "sem dados" sem média', () => {
    expect(partesDosTotais({ chegaram: 10, respondidos: 5, naoRespondidos: 5, esperaMediaMs: 360_000 })).toEqual([
      { valor: '10', rotulo: 'chegaram' },
      { valor: '5', rotulo: 'respondidos' },
      { valor: '5', rotulo: 'sem resposta', alerta: true },
      { valor: '6 min', rotulo: 'de espera média' },
    ])
    expect(partesDosTotais({ chegaram: 1, respondidos: 1, naoRespondidos: 0, esperaMediaMs: null })).toEqual([
      { valor: '1', rotulo: 'chegou' },
      { valor: '1', rotulo: 'respondido' },
      { valor: '0', rotulo: 'sem resposta' },
      { valor: 'sem dados', rotulo: 'de espera média' },
    ])
  })

  it('invariante: nenhuma frase traz o chatId, o agentId nem o id da mensagem', () => {
    const a = at({ desfecho: 'nao-respondeu', semResposta: 'dono-respondeu', ate: CHEGOU, mensagens: 2 })
    for (const frase of [textoDetalhe(a, hora), textoEspera(a, T0 + MIN), textoMotivo(a, hora)]) {
      expect(frase).not.toMatch(/5511|ag-1|m1/)
    }
  })
})
