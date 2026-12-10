// Contrato 231 (atendimento-historico-detalhado, CA1 a CA18, com o adendo 1): o acompanhamento que transforma os
// eventos da conversa em atendimentos gravados. Registro falso em memória com a interface do contrato 228 (e o real num
// diretório temporário onde isso prova mais) e relógio injetado.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createAcompanhamento } from '../src/main/whatsapp/atendimento/acompanhamento'
import { createAtendimentosRegistro, type AtendimentosRegistro } from '../src/main/whatsapp/atendimento/registro'
import { ATENDIMENTO_REASON_MAX, ATENDIMENTO_TEMA_MAX, type Atendimento } from '../src/shared/atendimento'
import { atendimentoRegistroSchema } from '../src/shared/atendimento-schema'

const T = Date.UTC(2026, 11, 10, 15, 0, 0)
const S = 1000
const MIN = 60 * S
const DIA = 24 * 60 * MIN
const C1 = '5511999990000@s.whatsapp.net'
const C2 = '5511888880000@s.whatsapp.net'
const iso = (ms: number): string => new Date(ms).toISOString()

type Registro = Pick<AtendimentosRegistro, 'gravar' | 'obter' | 'abertos'>

/** Registro em memória com a interface do 228: a última versão de cada `id` vale; fora do esquema, `false`. */
function registroFalso(iniciais: Atendimento[] = []) {
  const atuais = new Map<string, Atendimento>(iniciais.map((a) => [a.id, a]))
  const gravados: Atendimento[] = []
  const registro = {
    gravar: vi.fn(async (a: Atendimento) => {
      if (!atendimentoRegistroSchema.safeParse(a).success) return false
      gravados.push(a)
      atuais.delete(a.id)
      atuais.set(a.id, a)
      return true
    }),
    obter: vi.fn(async (id: string) => atuais.get(id) ?? null),
    abertos: vi.fn(async (chatId: string) => [...atuais.values()].filter((a) => a.chatId === chatId && a.respondidoEm === undefined && a.encerradoEm === undefined)),
  } satisfies Registro
  return { registro, gravados, atuais }
}

function setup(iniciais: Atendimento[] = []) {
  const falso = registroFalso(iniciais)
  let agora = T
  const log = vi.fn<(message: string) => void>()
  const acomp = createAcompanhamento({ registro: falso.registro, now: () => agora, log })
  return {
    ...falso,
    acomp,
    log,
    relogio: (ms: number) => {
      agora = ms
    },
  }
}

/** Todo registro gravado passa no esquema (invariante). */
const todosValidos = (gravados: readonly Atendimento[]): void => {
  for (const a of gravados) expect(atendimentoRegistroSchema.safeParse(a).success).toBe(true)
}

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function registroReal(now: () => number) {
  const dir = mkdtempSync(join(tmpdir(), 'atendimento-acompanhamento-'))
  dirs.push(dir)
  return createAtendimentosRegistro({ dir, antigas: async () => [], now })
}

describe('acompanhamento dos atendimentos', () => {
  it('CA1: duas mensagens seguidas ficam esperando, desde a primeira, sem gravar nada', () => {
    const { acomp, registro } = setup()
    acomp.chegou(C1, 'a1', { id: 'm1', at: T })
    acomp.chegou(C1, 'a1', { id: 'm2', at: T + 5 * S })
    expect(acomp.aguardando(C1)).toEqual({ desde: iso(T), mensagens: 2 })
    expect(acomp.aguardando(C2)).toBeUndefined()
    expect(registro.gravar).not.toHaveBeenCalled()
  })

  it('CA2: respondeu grava o atendimento da sequência e tira o esperando', async () => {
    const { acomp, gravados, relogio } = setup()
    acomp.chegou(C1, 'a1', { id: 'm1', at: T })
    acomp.chegou(C1, 'a1', { id: 'm2', at: T + 5 * S })
    relogio(T + 42 * S)
    await acomp.respondeu(C1, { tema: 'Orçamento' })
    expect(gravados).toEqual([
      { id: 'm1', chatId: C1, agentId: 'a1', desfecho: 'respondeu', chegouEm: iso(T), mensagens: 2, respondidoEm: iso(T + 42 * S), registradoEm: iso(T + 42 * S), tema: 'Orçamento' },
    ])
    expect(acomp.aguardando(C1)).toBeUndefined()
    todosValidos(gravados)
  })

  it('CA3: cortou regrava a resposta com cortado, mantendo respondidoEm e tema; sem resposta, não grava', async () => {
    const { acomp, gravados, relogio } = setup()
    await acomp.cortou(C1, 'dono')
    expect(gravados).toEqual([])
    acomp.chegou(C1, 'a1', { id: 'm1', at: T })
    relogio(T + 42 * S)
    await acomp.respondeu(C1, { tema: 'Orçamento' })
    relogio(T + 50 * S)
    await acomp.cortou(C1, 'contato')
    expect(gravados).toHaveLength(2)
    expect(gravados[1]).toMatchObject({ id: 'm1', desfecho: 'respondeu', cortado: 'contato', respondidoEm: iso(T + 42 * S), tema: 'Orçamento' })
    await acomp.cortou(C2, 'contato')
    expect(gravados).toHaveLength(2)
    todosValidos(gravados)
  })

  it('CA4: propos grava sem respondidoEm; enviada completa com respondidoEm; descartada, sem', async () => {
    const { acomp, gravados, relogio } = setup()
    acomp.chegou(C1, 'a1', { id: 'm1', at: T })
    relogio(T + 10 * S)
    await acomp.propos(C1, { tema: 'Prazo' })
    expect(gravados[0]).toEqual({ id: 'm1', chatId: C1, agentId: 'a1', desfecho: 'propos', chegouEm: iso(T), mensagens: 1, registradoEm: iso(T + 10 * S), tema: 'Prazo' })
    relogio(T + 2 * MIN)
    await acomp.propostaEnviada(C1)
    expect(gravados[1]).toEqual({ ...gravados[0], proposta: 'enviada', respondidoEm: iso(T + 2 * MIN), registradoEm: iso(T + 2 * MIN) })

    acomp.chegou(C2, 'a1', { id: 'n1', at: T })
    await acomp.propos(C2)
    await acomp.propostaDescartada(C2)
    const descartada = gravados.at(-1)
    expect(descartada).toMatchObject({ id: 'n1', desfecho: 'propos', proposta: 'descartada' })
    expect(descartada?.respondidoEm).toBeUndefined()
    // Sem proposta pendente, nada.
    const antes = gravados.length
    await acomp.propostaEnviada(C2)
    await acomp.propostaDescartada(C1)
    expect(gravados).toHaveLength(antes)
    todosValidos(gravados)
  })

  it('CA5: passou, falhou e cancelou gravam o desfecho e fecham a sequência; detalhe numa linha e cortado', async () => {
    const { acomp, gravados } = setup()
    acomp.chegou(C1, 'a1', { id: 'p1', at: T })
    await acomp.passou(C1, { detalhe: 'pediu\npara falar\tcom o dono', tema: 'Reclamação' })
    expect(gravados.at(-1)).toMatchObject({ id: 'p1', desfecho: 'passou', detalhe: 'pediu para falar com o dono', tema: 'Reclamação' })
    expect(acomp.aguardando(C1)).toBeUndefined()

    acomp.chegou(C1, 'a1', { id: 'f1', at: T })
    await acomp.falhou(C1, { detalhe: 'x'.repeat(ATENDIMENTO_REASON_MAX + 50) })
    expect(gravados.at(-1)).toMatchObject({ id: 'f1', desfecho: 'falhou', detalhe: 'x'.repeat(ATENDIMENTO_REASON_MAX) })
    expect(gravados.at(-1)?.tema).toBeUndefined()
    expect(acomp.aguardando(C1)).toBeUndefined()

    acomp.chegou(C1, 'a1', { id: 'c1', at: T })
    await acomp.cancelou(C1, 'dono')
    expect(gravados.at(-1)).toMatchObject({ id: 'c1', desfecho: 'cancelou', cortado: 'dono' })
    expect(acomp.aguardando(C1)).toBeUndefined()

    acomp.chegou(C1, 'a1', { id: 'c2', at: T })
    await acomp.cancelou(C1)
    expect(gravados.at(-1)).toMatchObject({ id: 'c2', desfecho: 'cancelou' })
    expect(gravados.at(-1)).not.toHaveProperty('cortado')
    expect(acomp.aguardando(C1)).toBeUndefined()
    todosValidos(gravados)
  })

  it('CA6: barrou transforma a sequência em não respondeu pelo limite, com as mensagens dela', async () => {
    const { acomp, gravados } = setup()
    acomp.chegou(C1, 'a1', { id: 'm1', at: T })
    acomp.chegou(C1, 'a1', { id: 'm2', at: T + S })
    acomp.chegou(C1, 'a1', { id: 'm3', at: T + 2 * S })
    await acomp.barrou(C1, { motivo: 'limite', limite: 'dia' })
    expect(gravados).toEqual([{ id: 'm1', chatId: C1, agentId: 'a1', desfecho: 'nao-respondeu', semResposta: 'limite', limite: 'dia', chegouEm: iso(T), mensagens: 3, registradoEm: iso(T) }])
    expect(acomp.aguardando(C1)).toBeUndefined()
    todosValidos(gravados)
  })

  it('CA7: desfecho sem sequência aberta não grava nada e não lança', async () => {
    const { acomp, registro } = setup()
    await expect(acomp.respondeu(C1, { tema: 'x' })).resolves.toBeUndefined()
    await expect(acomp.propos(C1)).resolves.toBeUndefined()
    await expect(acomp.passou(C1, { detalhe: 'x' })).resolves.toBeUndefined()
    await expect(acomp.falhou(C1, { detalhe: 'x' })).resolves.toBeUndefined()
    await expect(acomp.cancelou(C1, 'dono')).resolves.toBeUndefined()
    await expect(acomp.barrou(C1, { motivo: 'fora-do-horario' })).resolves.toBeUndefined()
    expect(registro.gravar).not.toHaveBeenCalled()
  })

  it('CA8: pulou grava um não respondeu com o motivo, o ate e uma mensagem', async () => {
    const { acomp, gravados } = setup()
    await acomp.pulou(C1, 'a1', { id: 'm1', at: T }, { motivo: 'dono-respondeu', ate: iso(T + 50 * MIN) })
    expect(gravados).toEqual([{ id: 'm1', chatId: C1, agentId: 'a1', desfecho: 'nao-respondeu', semResposta: 'dono-respondeu', ate: iso(T + 50 * MIN), chegouEm: iso(T), mensagens: 1, registradoEm: iso(T) }])
    todosValidos(gravados)
  })

  it('CA9: pulo seguido pelo mesmo motivo soma no mesmo atendimento; motivo diferente ou depois de encerrado, nasce outro', async () => {
    const { acomp, gravados, atuais } = setup()
    await acomp.pulou(C1, 'a1', { id: 'm1', at: T }, { motivo: 'dono-respondeu', ate: iso(T + 50 * MIN) })
    await acomp.pulou(C1, 'a1', { id: 'm2', at: T + MIN }, { motivo: 'dono-respondeu', ate: iso(T + 51 * MIN) })
    expect(gravados.at(-1)).toMatchObject({ id: 'm1', mensagens: 2, ate: iso(T + 51 * MIN), chegouEm: iso(T) })
    expect(atuais.has('m2')).toBe(false)

    await acomp.pulou(C1, 'a1', { id: 'm3', at: T + 2 * MIN }, { motivo: 'pausada', ate: iso(T + DIA) })
    expect(gravados.at(-1)).toMatchObject({ id: 'm3', semResposta: 'pausada', mensagens: 1 })

    await acomp.saiu(C1, T + 3 * MIN)
    expect(atuais.get('m3')?.encerradoEm).toBe(iso(T + 3 * MIN))
    await acomp.pulou(C1, 'a1', { id: 'm4', at: T + 4 * MIN }, { motivo: 'pausada', ate: iso(T + DIA) })
    expect(gravados.at(-1)).toMatchObject({ id: 'm4', semResposta: 'pausada', mensagens: 1 })
    expect(atuais.get('m3')?.mensagens).toBe(1)
    todosValidos(gravados)
  })

  it('CA10: depois de reiniciar, o pulo soma no não respondeu aberto do mesmo motivo lido do registro', async () => {
    const aberto: Atendimento = { id: 'm0', chatId: C1, agentId: 'a1', desfecho: 'nao-respondeu', semResposta: 'desligado', chegouEm: iso(T - DIA), mensagens: 3, registradoEm: iso(T - DIA) }
    const { acomp, gravados, atuais, registro } = setup([aberto])
    await acomp.pulou(C1, 'a1', { id: 'm9', at: T }, { motivo: 'desligado' })
    expect(registro.abertos).toHaveBeenCalledWith(C1)
    expect(gravados).toEqual([{ ...aberto, mensagens: 4, registradoEm: iso(T) }])
    expect(atuais.has('m9')).toBe(false)
  })

  it('CA10: o mesmo, com o registro real em disco e um acompanhamento novo', async () => {
    const registro = registroReal(() => T)
    const antes = createAcompanhamento({ registro, now: () => T })
    await antes.pulou(C1, 'a1', { id: 'm1', at: T }, { motivo: 'desligado' })
    const depois = createAcompanhamento({ registro, now: () => T + MIN })
    await depois.pulou(C1, 'a1', { id: 'm2', at: T + MIN }, { motivo: 'desligado' })
    expect(await registro.obter('m2')).toBeNull()
    expect(await registro.obter('m1')).toMatchObject({ mensagens: 2, semResposta: 'desligado' })
    expect(await registro.abertos(C1)).toHaveLength(1)
  })

  it('CA11: mensagem repetida (vista neste processo ou já no registro) não grava nem soma', async () => {
    const existente: Atendimento = { id: 'r1', chatId: C1, agentId: 'a1', desfecho: 'respondeu', chegouEm: iso(T - MIN), mensagens: 1, respondidoEm: iso(T - MIN), registradoEm: iso(T - MIN) }
    const { acomp, gravados } = setup([existente])
    await acomp.pulou(C1, 'a1', { id: 'm1', at: T }, { motivo: 'pausada' })
    await acomp.pulou(C1, 'a1', { id: 'm1', at: T }, { motivo: 'pausada' })
    expect(gravados).toHaveLength(1)
    expect(gravados[0]?.mensagens).toBe(1)
    // Id já no registro.
    await acomp.pulou(C1, 'a1', { id: 'r1', at: T - MIN }, { motivo: 'pausada' })
    expect(gravados).toHaveLength(1)
    // `chegou` repetido não soma na sequência; e o id visto por `pulou` também conta.
    acomp.chegou(C2, 'a1', { id: 'n1', at: T })
    acomp.chegou(C2, 'a1', { id: 'n1', at: T })
    acomp.chegou(C2, 'a1', { id: 'm1', at: T })
    expect(acomp.aguardando(C2)).toEqual({ desde: iso(T), mensagens: 1 })
  })

  it('CA12: saiu encerra os abertos da conversa e não toca a resposta nem a outra conversa', async () => {
    const { acomp, atuais, relogio } = setup()
    await acomp.pulou(C1, 'a1', { id: 'nr', at: T }, { motivo: 'pausada' })
    acomp.chegou(C1, 'a1', { id: 'pa', at: T + S })
    await acomp.passou(C1, { detalhe: 'pediu humano' })
    acomp.chegou(C1, 'a1', { id: 'pr', at: T + 2 * S })
    await acomp.propos(C1)
    acomp.chegou(C2, 'a1', { id: 'outro', at: T })
    await acomp.passou(C2, { detalhe: 'x' })
    const T2 = T + 10 * MIN
    relogio(T2)
    // Uma resposta já gravada na conversa (com `respondidoEm`): o `saiu` não a toca.
    const respondeu: Atendimento = { id: 're', chatId: C1, agentId: 'a1', desfecho: 'respondeu', chegouEm: iso(T), mensagens: 1, respondidoEm: iso(T + MIN), registradoEm: iso(T + MIN) }
    atuais.set('re', respondeu)
    await acomp.saiu(C1, T2)
    for (const id of ['nr', 'pa', 'pr']) expect(atuais.get(id)?.encerradoEm).toBe(iso(T2))
    expect(atuais.get('re')).toEqual(respondeu)
    expect(atuais.get('outro')?.encerradoEm).toBeUndefined()
  })

  it('CA13: respondeu e propostaEnviada encerram os outros abertos com o respondidoEm', async () => {
    const { acomp, atuais, gravados, relogio } = setup()
    await acomp.pulou(C1, 'a1', { id: 'nr', at: T }, { motivo: 'fora-do-horario', limite: 'silencio' })
    acomp.chegou(C1, 'a1', { id: 'm1', at: T + MIN })
    relogio(T + 2 * MIN)
    await acomp.respondeu(C1)
    expect(atuais.get('nr')?.encerradoEm).toBe(iso(T + 2 * MIN))
    expect(atuais.get('m1')?.encerradoEm).toBeUndefined()

    await acomp.pulou(C2, 'a1', { id: 'nr2', at: T }, { motivo: 'pausada' })
    acomp.chegou(C2, 'a1', { id: 'p1', at: T + MIN })
    await acomp.propos(C2)
    relogio(T + 5 * MIN)
    await acomp.propostaEnviada(C2)
    expect(atuais.get('p1')).toMatchObject({ proposta: 'enviada', respondidoEm: iso(T + 5 * MIN) })
    expect(atuais.get('p1')?.encerradoEm).toBeUndefined()
    expect(atuais.get('nr2')?.encerradoEm).toBe(iso(T + 5 * MIN))
    todosValidos(gravados)
  })

  it('CA14: saiu não fecha a sequência que está esperando', async () => {
    const { acomp, registro } = setup()
    acomp.chegou(C1, 'a1', { id: 'm1', at: T })
    await acomp.saiu(C1, T + MIN)
    expect(acomp.aguardando(C1)).toEqual({ desde: iso(T), mensagens: 1 })
    expect(registro.gravar).not.toHaveBeenCalled()
  })

  it('CA15: ligou grava o não respondeu antes de ligar com as mensagens do contato no fim, até 7 dias', async () => {
    const { acomp, gravados, relogio } = setup()
    const agora = T + 10 * DIA
    relogio(agora)
    await acomp.ligou(C1, 'a1', [
      { id: 'velha', at: agora - 9 * DIA, fromMe: false },
      { id: 'minha', at: agora - 8 * DIA, fromMe: true },
      { id: 'fora', at: agora - 7 * DIA - MIN, fromMe: false },
      { id: 'c1', at: agora - 2 * DIA, fromMe: false },
      { id: 'c2', at: agora - DIA, fromMe: false },
    ])
    expect(gravados).toEqual([{ id: 'c1', chatId: C1, agentId: 'a1', desfecho: 'nao-respondeu', semResposta: 'antes-de-ligar', chegouEm: iso(agora - 2 * DIA), mensagens: 2, registradoEm: iso(agora) }])

    // Já registrado: não grava de novo.
    await acomp.ligou(C1, 'a1', [{ id: 'c1', at: agora - 2 * DIA, fromMe: false }])
    // Última minha, lista vazia, ou só mensagens velhas: nada.
    await acomp.ligou(C2, 'a1', [
      { id: 'x1', at: agora - DIA, fromMe: false },
      { id: 'x2', at: agora - MIN, fromMe: true },
    ])
    await acomp.ligou(C2, 'a1', [])
    await acomp.ligou(C2, 'a1', [{ id: 'x3', at: agora - 8 * DIA, fromMe: false }])
    expect(gravados).toHaveLength(1)

    // Sem nenhuma minha, todas do contato contam.
    await acomp.ligou(C2, 'a1', [
      { id: 'y1', at: agora - 3 * DIA, fromMe: false },
      { id: 'y2', at: agora - DIA, fromMe: false },
    ])
    expect(gravados.at(-1)).toMatchObject({ id: 'y1', mensagens: 2, semResposta: 'antes-de-ligar' })
    todosValidos(gravados)
  })

  it('CA16: gravar rejeitando ou devolvendo false não lança, avisa no log e fecha a sequência do mesmo jeito', async () => {
    const log = vi.fn<(message: string) => void>()
    const registro: Registro = {
      gravar: vi.fn(async () => {
        throw new Error('disco cheio')
      }),
      obter: vi.fn(async () => {
        throw new Error('disco cheio')
      }),
      abertos: vi.fn(async () => {
        throw new Error('disco cheio')
      }),
    }
    const acomp = createAcompanhamento({ registro, now: () => T, log })
    acomp.chegou(C1, 'a1', { id: 'm1', at: T })
    await expect(acomp.respondeu(C1)).resolves.toBeUndefined()
    expect(acomp.aguardando(C1)).toBeUndefined()
    expect(log).toHaveBeenCalled()
    await expect(acomp.cortou(C1, 'dono')).resolves.toBeUndefined()
    await expect(acomp.pulou(C1, 'a1', { id: 'm2', at: T }, { motivo: 'pausada' })).resolves.toBeUndefined()
    await expect(acomp.saiu(C1, T)).resolves.toBeUndefined()
    await expect(acomp.ligou(C1, 'a1', [{ id: 'm3', at: T, fromMe: false }])).resolves.toBeUndefined()

    const recusa = vi.fn<(message: string) => void>()
    const falso = registroFalso()
    falso.registro.gravar.mockResolvedValue(false)
    const outro = createAcompanhamento({ registro: falso.registro, now: () => T, log: recusa })
    outro.chegou(C1, 'a1', { id: 'm1', at: T })
    await expect(outro.passou(C1, { detalhe: 'x' })).resolves.toBeUndefined()
    expect(recusa).toHaveBeenCalledTimes(1)
    expect(outro.aguardando(C1)).toBeUndefined()

    // Sem `log` injetado e com `log` que lança, também não lança.
    const semLog = createAcompanhamento({ registro })
    semLog.chegou(C1, 'a1', { id: 'm1', at: T })
    await expect(semLog.falhou(C1, { detalhe: 'x' })).resolves.toBeUndefined()
    const logQuebrado = createAcompanhamento({
      registro,
      log: () => {
        throw new Error('log')
      },
    })
    logQuebrado.chegou(C1, 'a1', { id: 'm1', at: T })
    await expect(logQuebrado.cancelou(C1)).resolves.toBeUndefined()
  })

  it('CA17: respondeu e cortou sem await gravam na ordem das chamadas', async () => {
    const { acomp, gravados, registro } = setup()
    // Gravação lenta na primeira: a segunda ainda tem de sair depois.
    const gravarReal = registro.gravar.getMockImplementation()
    registro.gravar.mockImplementationOnce(async (a: Atendimento) => {
      await new Promise((resolve) => setTimeout(resolve, 20))
      return (await gravarReal?.(a)) ?? false
    })
    acomp.chegou(C1, 'a1', { id: 'm1', at: T })
    const primeira = acomp.respondeu(C1, { tema: 'Prazo' })
    const segunda = acomp.cortou(C1, 'contato')
    await Promise.all([primeira, segunda])
    expect(gravados.map((a) => a.cortado ?? null)).toEqual([null, 'contato'])
  })

  it('CA18: tema vazio ou só espaços fica fora; tema longo é cortado em ATENDIMENTO_TEMA_MAX', async () => {
    const { acomp, gravados } = setup()
    acomp.chegou(C1, 'a1', { id: 'm1', at: T })
    await acomp.respondeu(C1, { tema: '   ' })
    expect(gravados.at(-1)).not.toHaveProperty('tema')
    acomp.chegou(C1, 'a1', { id: 'm2', at: T })
    await acomp.propos(C1, { tema: '' })
    expect(gravados.at(-1)).not.toHaveProperty('tema')
    acomp.chegou(C1, 'a1', { id: 'm3', at: T })
    await acomp.passou(C1, { detalhe: 'x', tema: 'a'.repeat(ATENDIMENTO_TEMA_MAX + 10) })
    expect(gravados.at(-1)?.tema).toBe('a'.repeat(ATENDIMENTO_TEMA_MAX))
    todosValidos(gravados)
  })

  it('CA18 (adendo 1): caractere de controle no tema vira espaço, espaços juntam e as pontas são aparadas antes do corte', async () => {
    const { acomp, gravados } = setup()
    acomp.chegou(C1, 'a1', { id: 'm1', at: T })
    await acomp.respondeu(C1, { tema: 'Or\u0007çamento\u0000  novo' })
    expect(gravados.at(-1)?.tema).toBe('Or çamento novo')
    // Só controle: sem tema.
    acomp.chegou(C1, 'a1', { id: 'm2', at: T })
    await acomp.respondeu(C1, { tema: '\u0000\u007f\n' })
    expect(gravados.at(-1)).not.toHaveProperty('tema')
    // O corte vem depois da limpeza: as pontas aparadas não gastam o limite.
    acomp.chegou(C1, 'a1', { id: 'm3', at: T })
    await acomp.respondeu(C1, { tema: `\u0001   ${'b'.repeat(ATENDIMENTO_TEMA_MAX)}` })
    expect(gravados.at(-1)?.tema).toBe('b'.repeat(ATENDIMENTO_TEMA_MAX))
    todosValidos(gravados)
  })

  it('CA19: nenhum método lança nem rejeita com argumento malformado, relógio NaN ou que lança e log que lança; nada inválido é gravado', async () => {
    const relogios: (() => number)[] = [
      () => NaN,
      () => {
        throw new Error('relógio')
      },
    ]
    const logQuebrado = (): void => {
      throw new Error('log')
    }
    for (const now of relogios) {
      for (const comLog of [true, false]) {
        const falso = registroFalso()
        // Toda chamada de `gravar`, válida ou não, para provar que nada inválido chega ao registro.
        const chamadas: unknown[] = []
        const gravarFalso = falso.registro.gravar.getMockImplementation()
        falso.registro.gravar.mockImplementation(async (a: Atendimento) => {
          chamadas.push(a)
          return (await gravarFalso?.(a)) ?? false
        })
        const log = vi.fn<(message: string) => void>()
        const acomp = createAcompanhamento({ registro: falso.registro, now, log: comLog ? log : logQuebrado })
        const u = undefined as never
        const promessas: Promise<void>[] = []
        expect(() => {
          acomp.chegou(u, u, u)
          expect(acomp.aguardando(u)).toBeUndefined()
          promessas.push(
            acomp.respondeu(u, u),
            acomp.cortou(u, u),
            acomp.propos(u, u),
            acomp.propostaEnviada(u),
            acomp.propostaDescartada(u),
            acomp.passou(u, u),
            acomp.falhou(u, u),
            acomp.cancelou(u, u),
            acomp.barrou(u, u),
            acomp.pulou(u, u, u, u),
            acomp.saiu(u, u),
            acomp.ligou(u, u, u),
          )
          // Conversa válida, o resto malformado.
          acomp.chegou(C1, 'a1', u)
          acomp.chegou(C1, 'a1', { id: 'm1', at: 'ontem' } as never)
          acomp.chegou(C1, 'a1', { id: 'p1', at: T })
          promessas.push(acomp.passou(C1, u))
          acomp.chegou(C1, 'a1', { id: 'f1', at: T })
          promessas.push(acomp.falhou(C1, { detalhe: 42 } as never))
          acomp.chegou(C1, 'a1', { id: 'p2', at: T })
          promessas.push(acomp.passou(C1, { detalhe: {}, tema: [] } as never))
          acomp.chegou(C1, 'a1', { id: 'b1', at: T })
          promessas.push(acomp.barrou(C1, { motivo: 'limite', limite: 'zz' } as never))
          promessas.push(acomp.barrou(C1, { motivo: 'outro' } as never))
          acomp.chegou(C1, 'a1', { id: 'r1', at: T })
          promessas.push(acomp.respondeu(C1, { tema: 7 } as never))
          promessas.push(acomp.cortou(C1, 'x' as never))
          acomp.chegou(C1, 'a1', { id: 'q1', at: T })
          promessas.push(acomp.propos(C1, u))
          promessas.push(acomp.propostaEnviada(C1))
          promessas.push(acomp.pulou(C1, 'a1', u, u))
          promessas.push(acomp.pulou(C1, 'a1', { id: 'k1', at: T }, { motivo: 'xx' } as never))
          promessas.push(acomp.pulou(C1, 'a1', { id: 'k2', at: T }, { motivo: 'pausada', ate: 'amanhã', limite: 9 } as never))
          promessas.push(acomp.saiu(C1, NaN))
          promessas.push(acomp.ligou(C2, 'a1', 'x' as never))
          promessas.push(acomp.ligou(C2, 'a1', [null, { id: 1 }, { id: 'l1', at: T }, { id: 'l2', at: Date.now(), fromMe: false }] as never))
        }).not.toThrow()
        await expect(Promise.all(promessas)).resolves.toBeDefined()
        for (const chamada of chamadas) expect(atendimentoRegistroSchema.safeParse(chamada).success).toBe(true)
        // O que tinha conversa e sequência válidas foi gravado, sem o texto que não era texto e sem a chave inválida.
        expect(falso.atuais.get('p1')).toMatchObject({ desfecho: 'passou' })
        expect(falso.atuais.get('p1')).not.toHaveProperty('detalhe')
        expect(falso.atuais.get('f1')).not.toHaveProperty('detalhe')
        expect(falso.atuais.get('p2')).not.toHaveProperty('tema')
        expect(falso.atuais.get('b1')).toMatchObject({ desfecho: 'nao-respondeu', semResposta: 'limite' })
        expect(falso.atuais.get('b1')).not.toHaveProperty('limite')
        expect(falso.atuais.get('r1')).not.toHaveProperty('cortado')
        expect(falso.atuais.get('q1')).toMatchObject({ proposta: 'enviada' })
        expect(falso.atuais.get('k1')).toBeUndefined()
        expect(falso.atuais.get('k2')).toMatchObject({ semResposta: 'pausada' })
        expect(falso.atuais.get('k2')).not.toHaveProperty('ate')
        expect(falso.atuais.get('l2')).toMatchObject({ semResposta: 'antes-de-ligar', mensagens: 1 })
        if (comLog) expect(log).toHaveBeenCalled()
      }
    }
  })

  it('CA20: ligou para na primeira mensagem que já pertence a um atendimento deste processo', async () => {
    const { acomp, gravados, atuais } = setup()
    await acomp.pulou(C1, 'a1', { id: 'm2', at: T + MIN }, { motivo: 'desligado' })
    await acomp.pulou(C1, 'a1', { id: 'm3', at: T + 2 * MIN }, { motivo: 'desligado' })
    expect(atuais.get('m2')?.mensagens).toBe(2)
    await acomp.ligou(C1, 'a1', [
      { id: 'm1', at: T, fromMe: false },
      { id: 'm2', at: T + MIN, fromMe: false },
      { id: 'm3', at: T + 2 * MIN, fromMe: false },
    ])
    expect(gravados.at(-1)).toEqual({ id: 'm1', chatId: C1, agentId: 'a1', desfecho: 'nao-respondeu', semResposta: 'antes-de-ligar', chegouEm: iso(T), mensagens: 1, registradoEm: iso(T) })
    expect(atuais.get('m2')?.mensagens).toBe(2)

    // A primeira candidata já vista em `chegou`: não sobra nenhuma, não grava.
    const antes = gravados.length
    acomp.chegou(C2, 'a1', { id: 'n1', at: T })
    await acomp.ligou(C2, 'a1', [
      { id: 'n1', at: T, fromMe: false },
      { id: 'n2', at: T + S, fromMe: false },
    ])
    expect(gravados).toHaveLength(antes)
  })

  it('CA20: depois de reiniciar, o atendimento só no registro também encerra a lista do ligou', async () => {
    const pulado: Atendimento = { id: 'm2', chatId: C1, agentId: 'a1', desfecho: 'nao-respondeu', semResposta: 'desligado', chegouEm: iso(T + MIN), mensagens: 2, registradoEm: iso(T + 2 * MIN) }
    const { acomp, gravados } = setup([pulado])
    await acomp.ligou(C1, 'a1', [
      { id: 'm1', at: T, fromMe: false },
      { id: 'm2', at: T + MIN, fromMe: false },
      { id: 'm3', at: T + 2 * MIN, fromMe: false },
    ])
    expect(gravados).toEqual([{ id: 'm1', chatId: C1, agentId: 'a1', desfecho: 'nao-respondeu', semResposta: 'antes-de-ligar', chegouEm: iso(T), mensagens: 1, registradoEm: iso(T) }])
  })

  it('CA9 (adendo 2): pulo do mesmo motivo com outro agentId abre outro atendimento', async () => {
    const { acomp, atuais } = setup()
    await acomp.pulou(C1, 'a1', { id: 'm1', at: T }, { motivo: 'pausada' })
    await acomp.pulou(C1, 'a2', { id: 'm2', at: T + MIN }, { motivo: 'pausada' })
    expect(atuais.get('m1')).toMatchObject({ agentId: 'a1', mensagens: 1 })
    expect(atuais.get('m2')).toMatchObject({ agentId: 'a2', mensagens: 1, semResposta: 'pausada' })
  })

  it('CA9 (adendo 2): um chegou aceito no meio quebra a soma dos pulos', async () => {
    const { acomp, atuais } = setup()
    await acomp.pulou(C1, 'a1', { id: 'm1', at: T }, { motivo: 'dono-respondeu', ate: iso(T + 50 * MIN) })
    acomp.chegou(C1, 'a1', { id: 'm2', at: T + MIN })
    await acomp.pulou(C1, 'a1', { id: 'm3', at: T + 2 * MIN }, { motivo: 'dono-respondeu', ate: iso(T + 52 * MIN) })
    expect(atuais.get('m1')?.mensagens).toBe(1)
    expect(atuais.get('m3')).toMatchObject({ mensagens: 1, semResposta: 'dono-respondeu' })
  })

  it('CA2 (adendo 2): chegou logo depois de respondeu, sem esperar a gravação, abre sequência nova', async () => {
    const { acomp, atuais } = setup()
    acomp.chegou(C1, 'a1', { id: 'm1', at: T })
    const gravacao = acomp.respondeu(C1)
    acomp.chegou(C1, 'a1', { id: 'm2', at: T + S })
    expect(acomp.aguardando(C1)).toEqual({ desde: iso(T + S), mensagens: 1 })
    await gravacao
    expect(atuais.get('m1')).toMatchObject({ desfecho: 'respondeu', mensagens: 1 })
    expect(atuais.has('m2')).toBe(false)
  })
})
