// Contrato 192: o cartão "Atendimento da conversa" (`atendimento-conversa`). O bloco resolvido pelo app (a conversa, o
// "Hoje" e o agente lidos do store; os avisos de grupo, agente que não existe, sem atendimento, desligado, pausa fora da faixa
// e "nada muda"), o clique que só muda o que a ação pede (o resto do atendimento fica), o automático só com o aceite no
// pedido, o estado relido no clique, o clique duplo, um cartão de atendimento por resposta, o histórico e a persistência.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  ATENDIMENTO_AGENTE_CITADO_TEXT,
  ATENDIMENTO_CONVERSA_MUDOU_TEXT,
  ATENDIMENTO_DESLIGADO_TEXT,
  ATENDIMENTO_PAUSADO_TEXT,
  type ChatAction,
  type ChatActionAtendimentoConversa,
} from '../src/shared/assistant'
import { ATENDIMENTO_BINDING_DEFAULTS, atendimentoBindingInputDe, type AtendimentoState } from '../src/shared/atendimento'
import type { Chat } from '../src/shared/chat'
import { actionsHistory, createChatActions, extractActions, type ActionResolver, type ChatActionsDeps } from '../src/main/chat/actions'
import { chatActionSchema, createFileChatStore } from '../src/main/chat/store'
import { createAtendimentoStore, type AtendimentoStore } from '../src/main/whatsapp/atendimento/store'

const SP = 'America/Sao_Paulo'
const NOW = Date.parse('2026-12-09T10:00:00-03:00')
const BRUNO = '5511922220000@s.whatsapp.net'
const GRUPO = '120363000000000001@g.us'
const DESCONHECIDA = '5511999999999@s.whatsapp.net'
const SOZINHO = 'passe o atendimento do Bruno para responder sozinho'
const PADROES = {
  ritmo: ATENDIMENTO_BINDING_DEFAULTS.ritmo,
  delayMinSeconds: ATENDIMENTO_BINDING_DEFAULTS.delayMinSeconds,
  delayMaxSeconds: ATENDIMENTO_BINDING_DEFAULTS.delayMaxSeconds,
  typing: ATENDIMENTO_BINDING_DEFAULTS.typing,
  maxPerHour: ATENDIMENTO_BINDING_DEFAULTS.maxPerHour,
  pauseOnMyReplyMinutes: ATENDIMENTO_BINDING_DEFAULTS.pauseOnMyReplyMinutes,
}

const block = (json: unknown): string => `\`\`\`lap-acao\n${JSON.stringify(json)}\n\`\`\``
const conversa = (extra: Record<string, unknown>) => block({ tipo: 'atendimento-conversa', conversa: BRUNO, ...extra })

const dirs: string[] = []
let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'assistente-atendimento-conversa-'))
  dirs.push(dir)
})
afterEach(() => {
  for (const item of dirs.splice(0)) rmSync(item, { recursive: true, force: true })
})

function atendimentoStore(): AtendimentoStore {
  const own = mkdtempSync(join(tmpdir(), 'atendimento-conversa-'))
  dirs.push(own)
  let seq = 0
  return createAtendimentoStore({ dir: own, now: () => NOW, newId: () => `ag-${++seq}` })
}

function resolver(atendimento: () => Promise<AtendimentoState | null>, patch: Partial<ActionResolver> = {}): ActionResolver {
  let n = 0
  return {
    whatsappChat: (chatId) =>
      Promise.resolve(chatId === BRUNO ? { name: 'Bruno Lima', kind: 'person', phone: '+55 11 92222-0000' } : chatId === GRUPO ? { name: 'Projeto Atlas', kind: 'group' } : null),
    atendimento,
    now: () => NOW,
    timeZone: () => SP,
    newId: () => `a${++n}`,
    ...patch,
  }
}

/** O store com o agente "Acompanhamento Bruno" (e, com `outro`, o "Suporte"). */
async function comAgentes(store: AtendimentoStore): Promise<{ a: string; b: string }> {
  const a = await store.saveAgent({ id: null, name: 'Acompanhamento Bruno', instructions: 'REGRA-SECRETA', tone: 'TOM-SECRETO', never: 'NUNCA-SECRETO', model: 'haiku' })
  const b = await store.saveAgent({ id: null, name: 'Suporte', instructions: 'outra', model: 'sonnet' })
  if (!a.ok || !b.ok) throw new Error('agente')
  return { a: a.agent.id, b: b.agent.id }
}

/** O atendimento do CA13: agente A, Rascunho, apresenta-se, atraso no piso (5 s, contrato 202), 10 por hora, com "quem é", horário e mídia. */
async function atendimentoDeHoje(store: AtendimentoStore, agentId: string): Promise<void> {
  const saved = await store.saveBinding({ chatId: BRUNO, agentId, mode: 'draft', identify: true, ritmo: 'proprio', delayMinSeconds: 5, maxPerHour: 10, about: 'Aluno do curso', hours: { days: [1, 2, 3], start: '09:00', end: '18:00' }, media: true })
  if (!saved.ok) throw new Error('atendimento')
}

async function propor(store: AtendimentoStore, text: string, pergunta?: string): Promise<{ text: string; actions: ChatAction[] }> {
  return extractActions(text, resolver(() => store.state(), pergunta === undefined ? {} : { pergunta }))
}

const chatWith = (actions: ChatAction[]): Chat => ({
  id: 'c1',
  meetingId: null,
  title: 'Teste',
  createdAt: new Date(NOW).toISOString(),
  messages: [
    { role: 'user', text: 'pedido', at: new Date(NOW).toISOString() },
    { role: 'assistant', text: 'Proposta', at: new Date(NOW).toISOString(), actions },
  ],
  scope: { kind: 'all' },
  model: null,
  thinkMore: false,
})
const ref = (actionId = 'a1') => ({ chatId: 'c1', index: 1, actionId })

function setup(store: AtendimentoStore) {
  const calls = { saveBinding: 0, acceptRisk: 0, setPausedUntil: [] as [string, string][], bindings: [] as unknown[], order: [] as string[] }
  const saved: AtendimentoState[] = []
  const atendimento: NonNullable<ChatActionsDeps['atendimento']> = {
    state: () => store.state(),
    saveAgent: (input) => store.saveAgent(input),
    saveBinding: async (input) => {
      calls.saveBinding++
      calls.order.push('saveBinding')
      calls.bindings.push(input)
      return store.saveBinding(input)
    },
    acceptRisk: async () => {
      calls.acceptRisk++
      calls.order.push('acceptRisk')
      return store.acceptRisk()
    },
    setPausedUntil: async (chatId, iso) => {
      calls.setPausedUntil.push([chatId, iso])
      return store.setPausedUntil(chatId, iso)
    },
    saved: (state) => void saved.push(state),
  }
  const chats = createFileChatStore({ dir })
  const logs: string[] = []
  const actions = createChatActions({ store: chats, timeZone: () => SP, now: () => NOW, atendimento, log: (message) => void logs.push(message) })
  const cardOf = async (actionId = 'a1') => (await chats.get('c1'))?.messages[1]?.actions?.find((item) => item.id === actionId) as ChatActionAtendimentoConversa
  /** O cartão proposto a partir do bloco, gravado na conversa como `a1`. */
  const card = async (text: string, pergunta?: string): Promise<ChatActionAtendimentoConversa> => {
    const [action] = (await propor(store, text, pergunta)).actions
    if (!action || action.kind !== 'atendimento-conversa') throw new Error('sem cartão')
    await chats.save(chatWith([action]))
    return action
  }
  return { chats, actions, calls, saved, logs, cardOf, card }
}

describe('contrato 192: a proposta do cartão da conversa', () => {
  it('CA10: ligar com o agente pelo nome (sem caixa) ou pelo id; conversa e "Hoje" do app; opções padrão', async () => {
    const store = atendimentoStore()
    const { a } = await comAgentes(store)
    const { text, actions } = await propor(store, `Proponho ligar.\n\n${conversa({ acao: 'ligar', agente: 'acompanhamento bruno' })}`)
    expect(text).toBe('Proponho ligar.')
    expect(actions).toEqual([
      {
        id: 'a1',
        status: 'proposed',
        result: null,
        kind: 'atendimento-conversa',
        acao: 'ligar',
        chat: { id: BRUNO, name: 'Bruno Lima', phone: '+55 11 92222-0000' },
        hoje: null,
        agente: { id: a, name: 'Acompanhamento Bruno' },
        modo: 'draft',
        identificar: false,
        pausarAte: null,
        opcoes: PADROES,
        aceiteRiscoEm: null,
        error: null,
      },
    ])
    expect(chatActionSchema.safeParse(actions[0]).success).toBe(true)
    const porId = await propor(store, conversa({ acao: 'ligar', agente: a }))
    expect(porId.actions[0]).toMatchObject({ agente: { id: a, name: 'Acompanhamento Bruno' }, error: null })
    // Nada gravado pela proposta.
    expect((await store.state()).bindings).toEqual([])
  })

  it('CA11: conversa desconhecida sem cartão; grupo e agente inexistente com aviso; app bloqueado sem cartão', async () => {
    const store = atendimentoStore()
    await comAgentes(store)
    const desconhecida = block({ tipo: 'atendimento-conversa', conversa: DESCONHECIDA, acao: 'ligar', agente: 'Suporte' })
    expect(await propor(store, desconhecida)).toEqual({ text: desconhecida, actions: [] })
    const grupo = await propor(store, block({ tipo: 'atendimento-conversa', conversa: GRUPO, acao: 'ligar', agente: 'Suporte' }))
    expect(grupo.actions[0]).toMatchObject({ kind: 'atendimento-conversa', error: 'Atendimento não funciona em grupos.' })
    const inexistente = await propor(store, conversa({ acao: 'ligar', agente: 'Agente Fantasma Malicioso' }))
    expect(inexistente.actions[0]).toMatchObject({ agente: null, error: ATENDIMENTO_AGENTE_CITADO_TEXT })
    expect(ATENDIMENTO_AGENTE_CITADO_TEXT).toBe('O agente citado não existe. Confira o nome em Automações › Atendimento.')
    expect(JSON.stringify(inexistente.actions[0])).not.toContain('Fantasma')
    const bloqueado = conversa({ acao: 'ligar', agente: 'Suporte' })
    expect(await extractActions(bloqueado, resolver(() => Promise.resolve(null)))).toEqual({ text: bloqueado, actions: [] })
  })

  it('CA12: os avisos de sem atendimento, desligado, pausa fora da faixa e "nada muda"; pausar com modo reprova o bloco', async () => {
    const store = atendimentoStore()
    const { a } = await comAgentes(store)
    const erro = async (extra: Record<string, unknown>, pergunta?: string) => ((await propor(store, conversa(extra), pergunta)).actions[0] as ChatActionAtendimentoConversa | undefined)?.error
    const daquiA = (ms: number) => new Date(NOW + ms).toISOString()
    for (const extra of [{ acao: 'trocar-modo', modo: 'rascunho' }, { acao: 'pausar', pausarAte: daquiA(3_600_000) }, { acao: 'desligar' }, { acao: 'trocar-agente', agente: 'Suporte' }])
      expect(await erro(extra), JSON.stringify(extra)).toBe('Esta conversa não tem atendimento.')
    expect((await store.saveBinding({ chatId: BRUNO, agentId: a, enabled: false })).ok).toBe(true)
    expect(await erro({ acao: 'pausar', pausarAte: daquiA(3_600_000) })).toBe('O atendimento desta conversa está desligado.')
    expect(await erro({ acao: 'desligar' })).toBe('Nada muda: o atendimento já está assim.')
    expect((await store.saveBinding({ chatId: BRUNO, agentId: a })).ok).toBe(true)
    expect(await erro({ acao: 'pausar', pausarAte: daquiA(-60_000) })).toBe('A pausa vai de agora até 7 dias.')
    expect(await erro({ acao: 'pausar', pausarAte: daquiA(7 * 86_400_000 + 60_000) })).toBe('A pausa vai de agora até 7 dias.')
    expect(await erro({ acao: 'pausar', pausarAte: daquiA(7 * 86_400_000) })).toBeNull()
    expect(await erro({ acao: 'ligar', agente: 'Acompanhamento Bruno', modo: 'rascunho' })).toBe('Nada muda: o atendimento já está assim.')
    expect(await erro({ acao: 'ligar', agente: 'Acompanhamento Bruno' })).toBe('Nada muda: o atendimento já está assim.')
    expect(await erro({ acao: 'trocar-modo', modo: 'rascunho' })).toBe('Nada muda: o atendimento já está assim.')
    expect(await erro({ acao: 'ligar', agente: 'Suporte' })).toBeNull()
    // Blocos reprovados (ficam no texto): pausar com modo, desligar com identificar, pausar sem pausarAte, ligar sem agente,
    // trocar-modo sem modo, pausarAte fora do pausar.
    for (const extra of [
      { acao: 'pausar', pausarAte: daquiA(3_600_000), modo: 'rascunho' },
      { acao: 'desligar', identificar: true },
      { acao: 'pausar' },
      { acao: 'ligar' },
      { acao: 'trocar-modo' },
      { acao: 'desligar', pausarAte: daquiA(3_600_000) },
      { acao: 'apagar' },
    ])
      expect((await propor(store, conversa(extra))).actions, JSON.stringify(extra)).toEqual([])
  })

  it('CA13: com o atendimento de hoje, o "Hoje" e as opções vêm dele; sem identificar no bloco, o de hoje', async () => {
    const store = atendimentoStore()
    const { a } = await comAgentes(store)
    await atendimentoDeHoje(store, a)
    const { actions } = await propor(store, conversa({ acao: 'trocar-modo', modo: 'sozinho' }), SOZINHO)
    expect(actions[0]).toMatchObject({
      hoje: { agentId: a, agentName: 'Acompanhamento Bruno', enabled: true, mode: 'draft', identify: true, pausedUntil: null },
      agente: { id: a, name: 'Acompanhamento Bruno' },
      opcoes: { ...PADROES, ritmo: 'proprio', delayMinSeconds: 5, maxPerHour: 10 },
      identificar: true,
      modo: 'auto',
      error: null,
    })
  })
})

describe('contrato 192: o clique no cartão da conversa', () => {
  it('CA14: ligar em Rascunho grava uma vez com os padrões, sem aceite; antes do clique nada é gravado', async () => {
    const store = atendimentoStore()
    const { a } = await comAgentes(store)
    const { actions, calls, saved, cardOf, card } = setup(store)
    const antes = await store.state()
    await card(conversa({ acao: 'ligar', agente: 'Acompanhamento Bruno', modo: 'rascunho' }))
    expect(await store.state()).toEqual(antes)
    expect((await actions.atendimento({ ...ref(), modo: 'draft', identificar: false })).ok).toBe(true)
    expect(calls.bindings).toEqual([{ chatId: BRUNO, agentId: a, enabled: true, mode: 'draft', identify: false }])
    expect(calls.acceptRisk).toBe(0)
    const state = await store.state()
    expect(state.bindings).toEqual([{ ...ATENDIMENTO_BINDING_DEFAULTS, chatId: BRUNO, agentId: a, updatedAt: expect.any(String), ligadoEm: expect.any(String) }])
    expect(saved.at(-1)).toEqual(state)
    expect(await cardOf()).toMatchObject({ status: 'done', result: 'Atendimento ligado em Rascunho.', modo: 'draft', identificar: false, aceiteRiscoEm: null, error: null })
  })

  it('CA15: trocar o modo, o agente, desligar e pausar mudam só o pedido; o resto do atendimento fica', async () => {
    const store = atendimentoStore()
    const { a, b } = await comAgentes(store)
    await atendimentoDeHoje(store, a)
    expect(await store.setPausedUntil(BRUNO, new Date(NOW - 60_000).toISOString())).toBe(true)
    const antes = (await store.state()).bindings[0]
    if (!antes) throw new Error('atendimento')
    const resto = { ritmo: 'proprio', delayMinSeconds: 5, maxPerHour: 10, about: 'Aluno do curso', hours: antes.hours, media: true, pausedUntil: antes.pausedUntil, typing: antes.typing, delayMaxSeconds: antes.delayMaxSeconds, pauseOnMyReplyMinutes: antes.pauseOnMyReplyMinutes }

    const modo = setup(store)
    await modo.card(conversa({ acao: 'trocar-modo', modo: 'sozinho' }), SOZINHO)
    expect((await modo.actions.atendimento({ ...ref(), modo: 'auto', identificar: true, aceiteRisco: true })).ok).toBe(true)
    expect(modo.calls.order).toEqual(['acceptRisk', 'saveBinding'])
    expect((await store.state()).bindings[0]).toMatchObject({ ...resto, agentId: a, mode: 'auto', identify: true, enabled: true })
    expect(await modo.cardOf()).toMatchObject({ status: 'done', result: 'Modo trocado para Responder sozinho.', modo: 'auto', aceiteRiscoEm: new Date(NOW).toISOString() })

    const agente = setup(store)
    await agente.card(conversa({ acao: 'trocar-agente', agente: 'Suporte', modo: 'sozinho' }), SOZINHO)
    expect((await agente.actions.atendimento({ ...ref(), modo: 'auto', identificar: true, aceiteRisco: true })).ok).toBe(true)
    expect((await store.state()).bindings[0]).toMatchObject({ ...resto, agentId: b, mode: 'auto', identify: true, enabled: true })
    expect(await agente.cardOf()).toMatchObject({ status: 'done', result: 'Agente trocado para Suporte.' })

    const desligar = setup(store)
    await desligar.card(conversa({ acao: 'desligar' }))
    expect((await desligar.actions.atendimento(ref())).ok).toBe(true)
    expect(desligar.calls.acceptRisk).toBe(0)
    expect((await store.state()).bindings[0]).toMatchObject({ ...resto, pausedUntil: null, agentId: b, mode: 'auto', identify: true, enabled: false })
    expect(await desligar.cardOf()).toMatchObject({ status: 'done', result: ATENDIMENTO_DESLIGADO_TEXT })

    // Religado por fora (o painel), para pausar.
    const desligado = (await store.state()).bindings[0]
    if (!desligado) throw new Error('atendimento')
    expect((await store.saveBinding({ ...atendimentoBindingInputDe(desligado), enabled: true })).ok).toBe(true)
    const pausar = setup(store)
    const ate = new Date(NOW + 2 * 3_600_000).toISOString()
    await pausar.card(conversa({ acao: 'pausar', pausarAte: ate }))
    expect((await pausar.actions.atendimento(ref())).ok).toBe(true)
    expect(pausar.calls.setPausedUntil).toEqual([[BRUNO, ate]])
    expect(pausar.calls.saveBinding).toBe(0)
    expect((await store.state()).bindings[0]?.pausedUntil).toBe(ate)
    expect(pausar.saved.at(-1)?.bindings[0]?.pausedUntil).toBe(ate)
    expect(await pausar.cardOf()).toMatchObject({ status: 'done', result: ATENDIMENTO_PAUSADO_TEXT, pausarAte: ate })
  })

  it('devolução: o cartão de pausar adulterado para 30 dias falha no clique sem gravar a pausa', async () => {
    const store = atendimentoStore()
    const { a } = await comAgentes(store)
    await atendimentoDeHoje(store, a)
    const { actions, calls, chats, cardOf, card } = setup(store)
    const proposto = await card(conversa({ acao: 'pausar', pausarAte: new Date(NOW + 3_600_000).toISOString() }))
    expect(proposto.error).toBeNull()
    await chats.save(chatWith([{ ...proposto, pausarAte: new Date(NOW + 30 * 86_400_000).toISOString() }]))
    const antes = await store.state()
    expect((await actions.atendimento(ref())).ok).toBe(true)
    expect(await cardOf()).toMatchObject({ status: 'failed', error: 'A pausa vai de agora até 7 dias.' })
    expect(calls.setPausedUntil).toEqual([])
    expect(await store.state()).toEqual(antes)
  })

  it('CA16: pedido fora da tabela é recusado sem gravar e o cartão continua proposto', async () => {
    const store = atendimentoStore()
    const { a } = await comAgentes(store)
    expect((await store.acceptRisk()).ok).toBe(true)
    await atendimentoDeHoje(store, a)
    const recusa = async (text: string, pedidos: Record<string, unknown>[], pergunta?: string) => {
      const { actions, calls, cardOf, card } = setup(store)
      await card(text, pergunta)
      const antes = await store.state()
      for (const pedido of pedidos) expect(await actions.atendimento({ ...ref(), ...pedido }), JSON.stringify(pedido)).toEqual({ ok: false, error: 'invalid' })
      expect(calls).toMatchObject({ saveBinding: 0, acceptRisk: 0, setPausedUntil: [] })
      expect(await store.state()).toEqual(antes)
      expect((await cardOf()).status).toBe('proposed')
    }
    // trocar-modo para auto sem aceite, com o aceite antigo gravado.
    await recusa(conversa({ acao: 'trocar-modo', modo: 'sozinho' }), [{ modo: 'auto', identificar: true }, { modo: 'auto' }, { identificar: true }, {}, { modo: 'draft', identificar: true, aceiteRisco: true }], SOZINHO)
    // trocar-agente numa conversa que já responde sozinha: o aceite vale por clique.
    expect((await store.saveBinding({ chatId: BRUNO, agentId: a, mode: 'auto' })).ok).toBe(true)
    await recusa(conversa({ acao: 'trocar-agente', agente: 'Suporte' }), [{ modo: 'auto', identificar: false }])
    // desligar e pausar não levam modo, identificar nem aceite.
    await recusa(conversa({ acao: 'desligar' }), [{ modo: 'draft' }, { identificar: false }, { aceiteRisco: true }])
    await recusa(conversa({ acao: 'pausar', pausarAte: new Date(NOW + 3_600_000).toISOString() }), [{ aceiteRisco: true }])
    // campos e bind nunca, em nenhum cartão da conversa.
    await recusa(conversa({ acao: 'trocar-agente', agente: 'Suporte' }), [{ modo: 'draft', identificar: false, bind: true }, { modo: 'draft', identificar: false, campos: { nome: 'x' } }])
    await recusa(conversa({ acao: 'desligar' }), [{ bind: false }, { campos: {} }])
  })

  it('CA17: o atendimento que mudou por fora vira falha sem gravar; o agente apagado também', async () => {
    const mudancas: ((store: AtendimentoStore, a: string) => Promise<unknown>)[] = [
      (store, a) => store.saveBinding({ chatId: BRUNO, agentId: a, mode: 'draft', identify: false }),
      (store) => store.deleteBinding({ chatId: BRUNO }),
      (store) => store.setPausedUntil(BRUNO, new Date(NOW + 3_600_000).toISOString()),
    ]
    for (const mudar of mudancas) {
      const store = atendimentoStore()
      const { a } = await comAgentes(store)
      await atendimentoDeHoje(store, a)
      const { actions, calls, cardOf, card } = setup(store)
      await card(conversa({ acao: 'desligar' }))
      await mudar(store, a)
      const depois = await store.state()
      expect((await actions.atendimento(ref())).ok).toBe(true)
      expect(await cardOf()).toMatchObject({ status: 'failed', error: ATENDIMENTO_CONVERSA_MUDOU_TEXT, result: null })
      expect(calls.saveBinding).toBe(0)
      expect(await store.state()).toEqual(depois)
    }
    const store = atendimentoStore()
    const { b } = await comAgentes(store)
    const { actions, calls, cardOf, card } = setup(store)
    await card(conversa({ acao: 'ligar', agente: 'Suporte' }))
    expect((await store.deleteAgent({ id: b })).ok).toBe(true)
    expect((await actions.atendimento({ ...ref(), modo: 'draft', identificar: false })).ok).toBe(true)
    expect(await cardOf()).toMatchObject({ status: 'failed', error: 'Esse agente não existe mais.' })
    expect(calls.saveBinding).toBe(0)
    expect((await store.state()).bindings).toEqual([])
  })

  it('CA18: clique duplo grava uma vez; o cartão feito não grava de novo', async () => {
    const store = atendimentoStore()
    await comAgentes(store)
    const { actions, calls, card } = setup(store)
    await card(conversa({ acao: 'ligar', agente: 'Suporte' }))
    const pedido = { ...ref(), modo: 'draft', identificar: false } as const
    const results = await Promise.all([actions.atendimento(pedido), actions.atendimento(pedido)])
    expect(results.filter((result) => result.ok)).toHaveLength(1)
    expect(results.find((result) => !result.ok)).toEqual({ ok: false, error: 'done' })
    expect(calls.saveBinding).toBe(1)
    expect(await actions.atendimento(pedido)).toEqual({ ok: false, error: 'done' })
    expect(calls.saveBinding).toBe(1)
  })

  it('CA19: um cartão de atendimento por resposta; o segundo bloco fica no texto', async () => {
    const store = atendimentoStore()
    await comAgentes(store)
    const criar = block({ tipo: 'atendimento-agente-criar', nome: 'Novo', regras: 'r', modelo: 'haiku', conversa: BRUNO })
    const desligar = conversa({ acao: 'ligar', agente: 'Suporte' })
    const doisTipos = await propor(store, `${criar}\n\n${desligar}`)
    expect(doisTipos.actions.map((action) => action.kind)).toEqual(['atendimento-agente-criar'])
    expect(doisTipos.text).toBe(desligar)
    const outra = conversa({ acao: 'ligar', agente: 'Acompanhamento Bruno' })
    const doisDaConversa = await propor(store, `${desligar}\n\n${outra}`)
    expect(doisDaConversa.actions).toHaveLength(1)
    expect(doisDaConversa.actions[0]).toMatchObject({ kind: 'atendimento-conversa', agente: { name: 'Suporte' } })
    expect(doisDaConversa.text).toBe(outra)
  })

  it('CA20: o histórico diz a ação e o estado, sem as regras, o tom ou o "nunca" do agente', async () => {
    const store = atendimentoStore()
    await comAgentes(store)
    const { actions, chats, card } = setup(store)
    const ligar = await card(conversa({ acao: 'ligar', agente: 'Acompanhamento Bruno', modo: 'sozinho' }), 'ligue o agente na conversa do Bruno e responda sozinho')
    const descartado = { ...ligar, id: 'a2', acao: 'desligar' as const }
    await chats.save(chatWith([ligar, descartado]))
    expect((await actions.atendimento({ ...ref(), modo: 'auto', identificar: false, aceiteRisco: true })).ok).toBe(true)
    expect((await actions.setState({ ...ref('a2'), state: 'dismissed' })).ok).toBe(true)
    const history = actionsHistory((await chats.get('c1'))?.messages[1]?.actions)
    expect(history).toContain('- atendimento da conversa com Bruno Lima: ligar com o agente Acompanhamento Bruno em Responder sozinho (Atendimento ligado em Responder sozinho.)')
    expect(history).toContain('- atendimento da conversa com Bruno Lima: desligar (Descartado)')
    for (const secret of ['REGRA-SECRETA', 'TOM-SECRETO', 'NUNCA-SECRETO']) expect(history).not.toContain(secret)
  })

  it('CA21: o esquema aceita o cartão da conversa em todos os estados; o de criar antigo abre com os padrões', async () => {
    const store = atendimentoStore()
    await comAgentes(store)
    const [action] = (await propor(store, conversa({ acao: 'ligar', agente: 'Suporte' }))).actions
    for (const patch of [{}, { status: 'done', result: 'Atendimento ligado em Rascunho.' }, { status: 'failed', error: ATENDIMENTO_CONVERSA_MUDOU_TEXT }, { status: 'dismissed', result: 'Descartado' }, { aceiteRiscoEm: new Date(NOW).toISOString(), modo: 'auto' }])
      expect(chatActionSchema.safeParse({ ...action, ...patch }).success, JSON.stringify(patch)).toBe(true)
    expect(chatActionSchema.safeParse({ ...action, acao: 'apagar' }).success).toBe(false)
    // Contrato 224 (D11): no disco, a chave desconhecida passa e fica no cartão.
    expect(chatActionSchema.safeParse({ ...action, aceite: true }).data).toMatchObject({ aceite: true })
    const antigo = {
      id: 'a1',
      status: 'done',
      result: 'Agente criado e conversa marcada em modo Rascunho.',
      kind: 'atendimento-agente-criar',
      nome: 'Atendente',
      regras: 'r',
      tom: '',
      nunca: '',
      modelo: 'haiku',
      chat: { id: BRUNO, name: 'Bruno Lima', phone: null },
      bind: true,
      avisos: [],
      atendidaPor: null,
      agentId: 'ag-1',
      bound: true,
      error: null,
    }
    const lido = chatActionSchema.safeParse(antigo)
    expect(lido.success).toBe(true)
    expect(lido.data).toMatchObject({ modo: 'draft', identificar: false, aceiteRiscoEm: null })
    // Pela conversa gravada no disco, também.
    const chats = createFileChatStore({ dir })
    const at = new Date(NOW).toISOString()
    await chats.save({ ...chatWith([]), messages: [{ role: 'user', text: 'pedido', at }, { role: 'assistant', text: 'x', at, actions: [antigo as unknown as ChatAction] }] })
    expect((await chats.get('c1'))?.messages[1]?.actions?.[0]).toMatchObject({ modo: 'draft', identificar: false, aceiteRiscoEm: null })
  })
})
