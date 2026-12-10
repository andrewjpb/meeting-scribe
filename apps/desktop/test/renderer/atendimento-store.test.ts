// Store do atendimento (contrato 142, CA1 a CA8): a leitura juntando as chamadas seguidas, a recusa com o app bloqueado,
// o aviso de mudança assinado uma vez, as mutações trocando o estado pelo devolvido, as frases de erro, o teste sem
// mexer em nada, o histórico com o filtro e o descarte da proposta. Cada teste carrega o módulo de novo: a assinatura
// e a leitura em curso ficam no módulo. Contrato 154 (CA10): o aviso `scribe:atendimento-state-changed` (o cartão do
// Assistente gravou) relê o estado inteiro, com uma assinatura só. Contrato 232 (CA10 a CA13): os atendimentos com os
// filtros, a junção e a limpeza dos filtros, a resposta fora de ordem e o "Ver histórico" levando a conversa ao filtro.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LOCK_STATUS_INITIAL } from '../../src/shared/lock'
import type { AtendimentoAgent, AtendimentoListado, AtendimentoLogEntry, AtendimentoRuntime, AtendimentoState, AtendimentosListResult, AtendimentosTotais } from '../../src/shared/atendimento'
import type * as LockModule from '../../src/renderer/src/app/lockStore'
import type * as StoreModule from '../../src/renderer/src/features/atendimento/atendimentoStore'

type Store = typeof StoreModule
type Lock = typeof LockModule

const agent = (id: string, name = id): AtendimentoAgent => ({ id, name, instructions: 'Regras', tone: '', never: '', model: 'haiku', createdAt: '2026-11-23T10:00:00.000Z', updatedAt: '2026-11-23T10:00:00.000Z' })
const stateWith = (...agents: AtendimentoAgent[]): AtendimentoState => ({ agents, bindings: [], pausedAll: false, riskAcceptedAt: null })
const RUNTIME: AtendimentoRuntime = { '5511@s.whatsapp.net': { dueAt: null, draft: null, handedOffAt: null } }
const ENTRIES: AtendimentoLogEntry[] = [
  { at: '2026-11-23T14:51:00.000Z', chatId: '5511@s.whatsapp.net', agentId: 'a', action: 'drafted' },
  { at: '2026-11-23T14:43:00.000Z', chatId: '5522@s.whatsapp.net', agentId: 'a', action: 'sent' },
]

const listado = (id: string): AtendimentoListado => ({ id, chatId: '5511@s.whatsapp.net', agentId: 'a', desfecho: 'respondeu', chegouEm: '2026-12-10T16:01:00.000Z', mensagens: 1, registradoEm: '2026-12-10T16:02:00.000Z', respondidoEm: '2026-12-10T16:01:42.000Z' })
const TOTAIS: AtendimentosTotais = { chegaram: 1, respondidos: 1, naoRespondidos: 0, esperaMediaMs: 42_000 }
const lista = (...ids: string[]): AtendimentosListResult => ({ ok: true, atendimentos: ids.map(listado), total: ids.length, totais: { ...TOTAIS, chegaram: ids.length } })

describe('atendimentoStore', () => {
  const invoke = vi.fn()
  const listeners = new Map<string, Array<(payload: unknown) => void>>()
  let mod: Store
  let lock: Lock
  const store = () => mod.useAtendimento.getState()
  const calls = (channel: string) => invoke.mock.calls.filter(([name]) => name === channel)

  beforeEach(async () => {
    invoke.mockReset()
    listeners.clear()
    vi.stubGlobal('window', {
      __scribeApi: {
        invoke,
        on: (channel: string, listener: (payload: unknown) => void) => {
          listeners.set(channel, [...(listeners.get(channel) ?? []), listener])
          return () => undefined
        },
      },
    })
    vi.resetModules()
    mod = await import('../../src/renderer/src/features/atendimento/atendimentoStore')
    lock = await import('../../src/renderer/src/app/lockStore')
  })
  afterEach(() => vi.unstubAllGlobals())

  const answering = (state: AtendimentoState = stateWith(agent('a'))) =>
    invoke.mockImplementation(async (channel: string) => {
      if (channel === 'scribe:atendimento-state') return { ok: true, state }
      if (channel === 'scribe:atendimento-runtime') return RUNTIME
      throw new Error(channel)
    })

  it('CA1: load lê o estado e o runtime e marca loaded; chamadas seguidas viram uma só leitura extra', async () => {
    answering()
    await store().load()
    expect(store()).toMatchObject({ loaded: true, failure: null, state: stateWith(agent('a')), runtime: RUNTIME })
    expect(calls('scribe:atendimento-state')).toHaveLength(1)
    expect(calls('scribe:atendimento-runtime')).toHaveLength(1)

    invoke.mockClear()
    await Promise.all([store().load(), store().load(), store().load(), store().load()])
    expect(calls('scribe:atendimento-state')).toHaveLength(2)
    expect(calls('scribe:atendimento-runtime')).toHaveLength(2)
  })

  it('CA2: recusado com o app bloqueado, não grava falha e relê no desbloqueio', async () => {
    lock.useLock.setState({ status: { ...LOCK_STATUS_INITIAL, locked: true, hasPassword: true, canLock: true } })
    invoke.mockImplementation(async (channel: string) => {
      if (lock.useLock.getState().status.locked) throw new Error(`Error invoking remote method '${channel}': Error: locked`)
      if (channel === 'scribe:atendimento-state') return { ok: true, state: stateWith() }
      return RUNTIME
    })
    await store().load()
    expect(store()).toMatchObject({ loaded: false, failure: null })
    lock.useLock.setState({ status: { ...LOCK_STATUS_INITIAL, hasPassword: true, canLock: true } })
    await vi.waitFor(() => expect(store().loaded).toBe(true))
    expect(store().failure).toBeNull()
  })

  it('CA2: outra falha grava a frase', async () => {
    invoke.mockRejectedValue(new Error('caiu'))
    await store().load()
    expect(store()).toMatchObject({ loaded: false, failure: 'Não foi possível ler os atendimentos.' })
  })

  it('CA3: assina scribe:atendimento-changed uma vez só e, a cada aviso, relê só o runtime', async () => {
    answering()
    await store().load()
    await store().load()
    expect(listeners.get('scribe:atendimento-changed')).toHaveLength(1)
    invoke.mockClear()
    const next: AtendimentoRuntime = { 'x@s.whatsapp.net': { dueAt: '2026-11-23T15:00:00.000Z', draft: null, handedOffAt: null } }
    invoke.mockResolvedValueOnce(next)
    listeners.get('scribe:atendimento-changed')?.[0]?.({ chatId: 'x@s.whatsapp.net' })
    await vi.waitFor(() => expect(store().runtime).toEqual(next))
    expect(invoke.mock.calls.map(([channel]) => channel)).toEqual(['scribe:atendimento-runtime'])
  })

  it('contrato 154 (CA10): assina scribe:atendimento-state-changed uma vez só e, a cada aviso, relê o estado inteiro', async () => {
    answering()
    await store().load()
    await store().load()
    expect(listeners.get('scribe:atendimento-state-changed')).toHaveLength(1)
    invoke.mockClear()
    const next = stateWith(agent('a'), agent('b', 'Acompanhamento'))
    answering(next)
    listeners.get('scribe:atendimento-state-changed')?.[0]?.(undefined)
    await vi.waitFor(() => expect(store().state).toEqual(next))
    expect(calls('scribe:atendimento-state')).toHaveLength(1)
    expect(calls('scribe:atendimento-runtime')).toHaveLength(1)
  })

  describe('CA4: mutações', () => {
    const cases = [
      ['saveAgent', 'scribe:atendimento-agent-save', (s: Store['useAtendimento']) => s.getState().saveAgent({ id: null, name: 'b', instructions: 'x', model: 'haiku' })],
      ['deleteAgent', 'scribe:atendimento-agent-delete', (s: Store['useAtendimento']) => s.getState().deleteAgent('a')],
      ['saveBinding', 'scribe:atendimento-binding-save', (s: Store['useAtendimento']) => s.getState().saveBinding({ chatId: '5511@s.whatsapp.net', agentId: 'a' })],
      ['deleteBinding', 'scribe:atendimento-binding-delete', (s: Store['useAtendimento']) => s.getState().deleteBinding('5511@s.whatsapp.net')],
      ['pauseAll', 'scribe:atendimento-pause-all', (s: Store['useAtendimento']) => s.getState().pauseAll(true)],
      ['acceptRisk', 'scribe:atendimento-risk-accept', (s: Store['useAtendimento']) => s.getState().acceptRisk()],
    ] as const

    it.each(cases)('%s: ok troca o estado pelo devolvido, sem nova leitura', async (_name, channel, run) => {
      const before = stateWith(agent('a'))
      const after = stateWith(agent('a'), agent('b'))
      mod.useAtendimento.setState({ state: before, loaded: true })
      invoke.mockResolvedValueOnce({ ok: true, state: after, agent: agent('b'), binding: null })
      const result = await run(mod.useAtendimento)
      expect(result.ok).toBe(true)
      expect(store().state).toEqual(after)
      expect(invoke.mock.calls.map(([name]) => name)).toEqual([channel])
    })

    it.each(cases)('%s: ok sem estado na resposta relê', async (_name, channel, run) => {
      const fresh = stateWith(agent('z'))
      invoke.mockImplementation(async (name: string) => {
        if (name === channel) return { ok: true }
        if (name === 'scribe:atendimento-state') return { ok: true, state: fresh }
        return RUNTIME
      })
      const result = await run(mod.useAtendimento)
      expect(result.ok).toBe(true)
      expect(store().state).toEqual(fresh)
      expect(calls('scribe:atendimento-state')).toHaveLength(1)
    })

    it.each(cases)('%s: recusa devolve a frase e não muda o store', async (_name, _channel, run) => {
      const before = stateWith(agent('a'))
      mod.useAtendimento.setState({ state: before, loaded: true })
      invoke.mockResolvedValueOnce({ ok: false, error: 'not-found' })
      expect(await run(mod.useAtendimento)).toEqual({ ok: false, reason: 'Não encontrado. Atualize a tela.' })
      expect(store().state).toBe(before)
      expect(invoke).toHaveBeenCalledTimes(1)
    })
  })

  it.each([
    ['name-taken', 'Já existe um agente com esse nome.'],
    ['agent-not-found', 'Esse agente não existe mais.'],
    ['group-not-allowed', 'Atendimento não funciona em grupos.'],
    ['not-found', 'Não encontrado. Atualize a tela.'],
    ['invalid', 'Confira os campos e tente de novo.'],
    ['outro', 'Não foi possível salvar.'],
  ])('CA5: %s → %s', async (error, reason) => {
    invoke.mockResolvedValueOnce({ ok: false, error })
    expect(await store().saveAgent({ id: null, name: 'b', instructions: 'x', model: 'haiku' })).toEqual({ ok: false, reason })
  })

  it('CA5: risk-required não vira frase no saveBinding', async () => {
    invoke.mockResolvedValueOnce({ ok: false, error: 'risk-required' })
    expect(await store().saveBinding({ chatId: '5511@s.whatsapp.net', agentId: 'a', mode: 'auto' })).toEqual({ ok: false, reason: 'risk-required' })
    expect(store().state).toBeNull()
  })

  it('CA6: testAgent devolve a decisão e o tempo, sem mexer no store', async () => {
    mod.useAtendimento.setState({ state: stateWith(agent('a')), runtime: RUNTIME, log: ENTRIES })
    const before = store()
    invoke.mockResolvedValueOnce({ ok: true, decision: { acao: 'responder', texto: 'Oi!' } })
    const request = { agent: { name: 'a', instructions: 'Regras', model: 'haiku' as const }, about: '', message: 'Oi' }
    const result = await store().testAgent(request)
    expect(result).toMatchObject({ ok: true, decision: { acao: 'responder', texto: 'Oi!' } })
    expect(result.ok && typeof result.ms === 'number' && result.ms >= 0).toBe(true)
    expect(invoke).toHaveBeenCalledWith('scribe:atendimento-agent-test', request)
    expect(store().state).toBe(before.state)
    expect(store().runtime).toBe(before.runtime)
    expect(store().log).toBe(before.log)
  })

  it('CA6: falha (recusa ou erro) vira a frase do teste', async () => {
    const request = { agent: { name: 'a', instructions: 'Regras', model: 'haiku' as const }, about: '', message: 'Oi' }
    invoke.mockResolvedValueOnce({ ok: false, error: 'failed' })
    expect(await store().testAgent(request)).toEqual({ ok: false, reason: 'Não foi possível testar agora.' })
    invoke.mockRejectedValueOnce(new Error('caiu'))
    expect(await store().testAgent(request)).toEqual({ ok: false, reason: 'Não foi possível testar agora.' })
  })

  it('CA7: loadLog pede 200 com o filtro e guarda na ordem recebida; setLogChatId guarda e relê', async () => {
    // Contrato 232: setLogChatId também relê os atendimentos, que respondem no formato deles.
    let entries = ENTRIES
    invoke.mockImplementation(async (channel: string) => (channel === 'scribe:atendimentos-list' ? lista() : { ok: true, entries }))
    await store().loadLog()
    expect(invoke).toHaveBeenLastCalledWith('scribe:atendimento-log-list', { limit: 200 })
    expect(store().log).toEqual(ENTRIES)

    await store().loadLog('5522@s.whatsapp.net')
    expect(invoke).toHaveBeenLastCalledWith('scribe:atendimento-log-list', { limit: 200, chatId: '5522@s.whatsapp.net' })

    entries = ENTRIES.slice(0, 1)
    await store().setLogChatId('5511@s.whatsapp.net')
    expect(store().logChatId).toBe('5511@s.whatsapp.net')
    expect(invoke).toHaveBeenLastCalledWith('scribe:atendimento-log-list', { limit: 200, chatId: '5511@s.whatsapp.net' })
    expect(store().log).toEqual([ENTRIES[0]])

    await store().setLogChatId(null)
    expect(store().logChatId).toBeNull()
    expect(invoke).toHaveBeenLastCalledWith('scribe:atendimento-log-list', { limit: 200 })
  })

  it('CA8: discardDraft descarta e relê o runtime', async () => {
    invoke.mockImplementation(async (channel: string) => (channel === 'scribe:atendimento-draft-discard' ? { ok: true } : RUNTIME))
    expect(await store().discardDraft('5511@s.whatsapp.net')).toEqual({ ok: true })
    expect(invoke.mock.calls).toEqual([['scribe:atendimento-draft-discard', { chatId: '5511@s.whatsapp.net' }], ['scribe:atendimento-runtime']])
    expect(store().runtime).toEqual(RUNTIME)
  })

  describe('contrato 232: os atendimentos com os filtros', () => {
    const pedidos = () => calls('scribe:atendimentos-list').map(([, request]) => request)

    it('CA10: começa vazio com 7 dias; loadAtendimentos pede com os filtros e grava a lista, o total e os totais', async () => {
      expect(store()).toMatchObject({ atendimentos: [], atendimentosTotal: 0, totais: null, filtros: { periodo: '7d' } })
      invoke.mockResolvedValue(lista('x', 'y'))
      await store().loadAtendimentos()
      expect(pedidos()).toEqual([{ periodo: '7d' }])
      expect(store().atendimentos).toEqual([listado('x'), listado('y')])
      expect(store().atendimentosTotal).toBe(2)
      expect(store().totais).toEqual({ ...TOTAIS, chegaram: 2 })
    })

    it('CA10: com { ok: false } ou recusado (bloqueado), a lista e os totais ficam como estavam', async () => {
      invoke.mockResolvedValueOnce(lista('x'))
      await store().loadAtendimentos()
      invoke.mockResolvedValueOnce({ ok: false, error: 'invalid' })
      await store().loadAtendimentos()
      expect(store()).toMatchObject({ atendimentos: [listado('x')], atendimentosTotal: 1, totais: TOTAIS })
      invoke.mockRejectedValueOnce(new Error("Error invoking remote method 'scribe:atendimentos-list': Error: locked"))
      await store().loadAtendimentos()
      expect(store()).toMatchObject({ atendimentos: [listado('x')], atendimentosTotal: 1, totais: TOTAIS })
    })

    it('CA10: uma resposta ok sem a lista grava lista vazia, nunca undefined', async () => {
      invoke.mockResolvedValueOnce(lista('x'))
      await store().loadAtendimentos()
      invoke.mockResolvedValueOnce({ ok: true, total: 0, totais: TOTAIS })
      await store().loadAtendimentos()
      expect(store().atendimentos).toEqual([])
    })

    it('CA11: setFiltros junta e relê; undefined tira o filtro; limparFiltros volta a 7 dias e relê', async () => {
      invoke.mockResolvedValue(lista('x'))
      await store().setFiltros({ agentId: 'a', periodo: '30d' })
      await store().setFiltros({ desfecho: 'nao-respondeu' })
      expect(store().filtros).toEqual({ agentId: 'a', desfecho: 'nao-respondeu', periodo: '30d' })
      await store().setFiltros({ agentId: undefined })
      expect(store().filtros).toEqual({ desfecho: 'nao-respondeu', periodo: '30d' })
      expect('agentId' in store().filtros).toBe(false)
      await store().limparFiltros()
      expect(store().filtros).toEqual({ periodo: '7d' })
      expect(pedidos()).toEqual([
        { agentId: 'a', periodo: '30d' },
        { agentId: 'a', desfecho: 'nao-respondeu', periodo: '30d' },
        { desfecho: 'nao-respondeu', periodo: '30d' },
        { periodo: '7d' },
      ])
    })

    it('CA12: a resposta do primeiro pedido chegando depois da do segundo não sobrescreve', async () => {
      const respostas: Array<(result: AtendimentosListResult) => void> = []
      invoke.mockImplementation(() => new Promise((resolve) => respostas.push(resolve)))
      const primeiro = store().setFiltros({ desfecho: 'respondeu' })
      const segundo = store().setFiltros({ desfecho: 'falhou' })
      respostas[1]?.(lista('segundo'))
      await segundo
      respostas[0]?.(lista('primeiro', 'velho'))
      await primeiro
      expect(store().atendimentos).toEqual([listado('segundo')])
      expect(store().atendimentosTotal).toBe(1)
    })

    it('CA13: setLogChatId continua relendo o histórico e passa a filtrar e reler os atendimentos pela conversa', async () => {
      invoke.mockImplementation(async (channel: string) => (channel === 'scribe:atendimentos-list' ? lista('x') : { ok: true, entries: ENTRIES }))
      await store().setFiltros({ desfecho: 'nao-respondeu' })
      await store().setLogChatId('5511@s.whatsapp.net')
      expect(store().logChatId).toBe('5511@s.whatsapp.net')
      expect(store().filtros).toEqual({ chatId: '5511@s.whatsapp.net', desfecho: 'nao-respondeu', periodo: '7d' })
      expect(pedidos().at(-1)).toEqual({ chatId: '5511@s.whatsapp.net', desfecho: 'nao-respondeu', periodo: '7d' })
      expect(calls('scribe:atendimento-log-list').at(-1)).toEqual(['scribe:atendimento-log-list', { limit: 200, chatId: '5511@s.whatsapp.net' }])
      expect(store().log).toEqual(ENTRIES)
      expect(store().atendimentos).toEqual([listado('x')])

      await store().setLogChatId(null)
      expect(store().filtros).toEqual({ desfecho: 'nao-respondeu', periodo: '7d' })
      expect(pedidos().at(-1)).toEqual({ desfecho: 'nao-respondeu', periodo: '7d' })
      expect(calls('scribe:atendimento-log-list').at(-1)).toEqual(['scribe:atendimento-log-list', { limit: 200 }])
    })
  })
})
