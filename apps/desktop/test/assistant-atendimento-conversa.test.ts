// Contrato 192: o cartão "Atendimento da conversa" (`atendimento-conversa`). O bloco resolvido pelo app (a conversa, o
// "Hoje" e o agente lidos do store; os avisos de grupo, agente que não existe, sem atendimento, desligado, pausa fora da faixa
// e "nada muda"), o clique que só muda o que a ação pede (o resto do atendimento fica), o automático só com o aceite no
// pedido, o estado relido no clique, o clique duplo, um cartão de atendimento por resposta, o histórico e a persistência.
// Contrato 239 (CA1 a CA8, CA10): "Retomar agora" no ligar pausado, a ação `retomar` (pelo `resume` do serviço), a
// `pausa-resposta` (pelo `saveBinding`), os limites do bloco e do pedido, o "Hoje" com a pausa por resposta e o cartão antigo.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  ATENDIMENTO_AGENTE_CITADO_TEXT,
  ATENDIMENTO_CONVERSA_MUDOU_TEXT,
  ATENDIMENTO_DESLIGADO_TEXT,
  ATENDIMENTO_NADA_MUDA_TEXT,
  ATENDIMENTO_NAO_PAUSADO_TEXT,
  ATENDIMENTO_PAUSADO_TEXT,
  ATENDIMENTO_RETOMADO_TEXT,
  ATENDIMENTO_SEM_ATENDIMENTO_TEXT,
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

/** `agora`: a hora do clique (padrão NOW; o cartão é sempre proposto em NOW). */
function setup(store: AtendimentoStore, agora = NOW) {
  const calls = { saveBinding: 0, acceptRisk: 0, setPausedUntil: [] as [string, string][], bindings: [] as unknown[], order: [] as string[], resume: [] as string[] }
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
    // Contrato 239: o `resume` do serviço (contrato 219): só limpa a pausa que ainda vale.
    resume: async (chatId) => {
      calls.resume.push(chatId)
      calls.order.push('resume')
      const binding = (await store.state()).bindings.find((item) => item.chatId === chatId)
      if (binding?.pausedUntil && Date.parse(binding.pausedUntil) > NOW) await store.setPausedUntil(chatId, null)
      return { ok: true, state: await store.state() }
    },
    saved: (state) => void saved.push(state),
  }
  const chats = createFileChatStore({ dir })
  const logs: string[] = []
  const actions = createChatActions({ store: chats, timeZone: () => SP, now: () => agora, atendimento, log: (message) => void logs.push(message) })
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
        // Contrato 239 (CA1): no ligar sem pausa, "Retomar agora" é falso.
        retomar: false,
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

describe('contrato 239: Retomar, "Retomar agora" no ligar e "Pausar quando eu responder"', () => {
  const UMA_HORA = new Date(NOW + 3_600_000).toISOString()
  /** O atendimento de hoje (agente A, Rascunho, apresenta-se) pausado até 11:00 (NOW + 1 h) porque o dono respondeu. */
  async function pausado(store: AtendimentoStore): Promise<{ a: string; b: string }> {
    const ids = await comAgentes(store)
    await atendimentoDeHoje(store, ids.a)
    expect(await store.setPausedUntil(BRUNO, UMA_HORA)).toBe(true)
    return ids
  }
  const ligarA = (extra: Record<string, unknown> = {}) => conversa({ acao: 'ligar', agente: 'Acompanhamento Bruno', modo: 'rascunho', ...extra })

  it('CA1: ligar numa conversa pausada nasce com retomar verdadeiro (ou o do bloco); sem pausa, falso; o "Hoje" traz a pausa por resposta', async () => {
    const store = atendimentoStore()
    const { a } = await pausado(store)
    const [padrao] = (await propor(store, ligarA())).actions
    expect(padrao).toMatchObject({ acao: 'ligar', retomar: true, error: null, hoje: { agentId: a, pausedUntil: UMA_HORA, pauseOnMyReplyMinutes: 60 } })
    expect(padrao && 'pausaResposta' in padrao).toBe(false)
    // O bloco com retomar falso e tudo igual ao de hoje: nada muda.
    expect((await propor(store, ligarA({ retomar: false }))).actions[0]).toMatchObject({ retomar: false, error: ATENDIMENTO_NADA_MUDA_TEXT })
    // Sem pausa que ainda vale, falso (mesmo com o bloco pedindo).
    const semPausa = atendimentoStore()
    const ids = await comAgentes(semPausa)
    await atendimentoDeHoje(semPausa, ids.a)
    expect((await propor(semPausa, ligarA({ retomar: true }))).actions[0]).toMatchObject({ retomar: false, error: ATENDIMENTO_NADA_MUDA_TEXT })
    expect(await semPausa.setPausedUntil(BRUNO, new Date(NOW - 60_000).toISOString())).toBe(true)
    expect((await propor(semPausa, ligarA())).actions[0]).toMatchObject({ retomar: false, hoje: { pausedUntil: null } })
    // As outras ações não ganham os campos novos.
    const [desligar] = (await propor(store, conversa({ acao: 'desligar' }))).actions
    expect(desligar && ('retomar' in desligar || 'pausaResposta' in desligar)).toBe(false)
  })

  it('CA2: o clique com "Retomar agora" grava e chama o resume; sem ele, o resultado diz que continua pausado', async () => {
    const store = atendimentoStore()
    const { a } = await pausado(store)
    const retoma = setup(store)
    await retoma.card(ligarA())
    expect((await retoma.actions.atendimento({ ...ref(), modo: 'draft', identificar: true, retomar: true })).ok).toBe(true)
    expect(retoma.calls.order).toEqual(['saveBinding', 'resume'])
    expect(retoma.calls.resume).toEqual([BRUNO])
    expect(retoma.calls.setPausedUntil).toEqual([])
    expect((await store.state()).bindings[0]).toMatchObject({ agentId: a, enabled: true, pausedUntil: null })
    expect(retoma.saved.at(-1)?.bindings[0]?.pausedUntil).toBeNull()
    expect(await retoma.cardOf()).toMatchObject({ status: 'done', result: 'Ligado em Rascunho, sem pausa.', retomar: true })

    // Sem "Retomar agora" (a caixa desmarcada no cartão) e com outro "Apresenta-se": grava, não retoma, e diz a pausa.
    const outro = atendimentoStore()
    await pausado(outro)
    const fica = setup(outro)
    await fica.card(ligarA())
    expect((await fica.actions.atendimento({ ...ref(), modo: 'draft', identificar: false, retomar: false })).ok).toBe(true)
    expect(fica.calls.resume).toEqual([])
    expect((await outro.state()).bindings[0]).toMatchObject({ identify: false, pausedUntil: UMA_HORA })
    expect(await fica.cardOf()).toMatchObject({ status: 'done', result: 'Ligado em Rascunho; continua pausado até 11:00.', retomar: false })

    // Sem o campo no pedido, vale o do cartão (verdadeiro).
    const terceiro = atendimentoStore()
    await pausado(terceiro)
    const cartao = setup(terceiro)
    await cartao.card(ligarA({ identificar: false }))
    expect((await cartao.actions.atendimento({ ...ref(), modo: 'draft', identificar: false })).ok).toBe(true)
    expect(cartao.calls.resume).toEqual([BRUNO])
    expect(await cartao.cardOf()).toMatchObject({ result: 'Ligado em Rascunho, sem pausa.' })

    // Sem pausa nenhuma, o resultado de antes (invariante).
    const livre = atendimentoStore()
    await comAgentes(livre)
    const liga = setup(livre)
    await liga.card(conversa({ acao: 'ligar', agente: 'Suporte' }))
    expect((await liga.actions.atendimento({ ...ref(), modo: 'draft', identificar: false })).ok).toBe(true)
    expect(liga.calls.resume).toEqual([])
    expect(await liga.cardOf()).toMatchObject({ result: 'Atendimento ligado em Rascunho.' })
  })

  it('CA3: retomar sem atendimento é aviso; sem pausa, "Nada muda"; com pausa, o resume no clique', async () => {
    const store = atendimentoStore()
    const { a } = await comAgentes(store)
    expect((await propor(store, conversa({ acao: 'retomar' }))).actions[0]).toMatchObject({ acao: 'retomar', error: ATENDIMENTO_SEM_ATENDIMENTO_TEXT })
    await atendimentoDeHoje(store, a)
    expect((await propor(store, conversa({ acao: 'retomar' }))).actions[0]).toMatchObject({ error: ATENDIMENTO_NAO_PAUSADO_TEXT })
    expect(ATENDIMENTO_NAO_PAUSADO_TEXT).toBe('Nada muda: a conversa não está pausada.')
    expect(await store.setPausedUntil(BRUNO, UMA_HORA)).toBe(true)
    const { actions, calls, saved, cardOf, card } = setup(store)
    const proposto = await card(conversa({ acao: 'retomar' }))
    expect(proposto).toMatchObject({ acao: 'retomar', agente: { id: a }, error: null, hoje: { pausedUntil: UMA_HORA } })
    expect((await actions.atendimento(ref())).ok).toBe(true)
    expect(calls.resume).toEqual([BRUNO])
    expect(calls.saveBinding).toBe(0)
    expect(calls.setPausedUntil).toEqual([])
    expect((await store.state()).bindings[0]?.pausedUntil).toBeNull()
    expect(saved.at(-1)?.bindings[0]?.pausedUntil).toBeNull()
    expect(await cardOf()).toMatchObject({ status: 'done', result: ATENDIMENTO_RETOMADO_TEXT })
    expect(ATENDIMENTO_RETOMADO_TEXT).toBe('Atendimento retomado.')
  })

  it('CA3: o resume que não tirou a pausa vira falha; sem a dependência, o clique é recusado', async () => {
    const store = atendimentoStore()
    await pausado(store)
    const { chats, card } = setup(store)
    await card(conversa({ acao: 'retomar' }))
    const base = { store: chats, timeZone: () => SP, now: () => NOW }
    const atendimento: NonNullable<ChatActionsDeps['atendimento']> = {
      state: () => store.state(),
      saveAgent: (input) => store.saveAgent(input),
      saveBinding: (input) => store.saveBinding(input),
      acceptRisk: () => store.acceptRisk(),
      setPausedUntil: (chatId, iso) => store.setPausedUntil(chatId, iso),
      saved: () => undefined,
    }
    expect(await createChatActions({ ...base, atendimento }).atendimento(ref())).toEqual({ ok: false, error: 'invalid' })
    const semEfeito = createChatActions({ ...base, atendimento: { ...atendimento, resume: async () => ({ ok: true, state: await store.state() }) } })
    expect((await semEfeito.atendimento(ref())).ok).toBe(true)
    expect((await chats.get('c1'))?.messages[1]?.actions?.[0]).toMatchObject({ status: 'failed', error: 'Não foi possível salvar.' })
  })

  it('CA4: pausa-resposta mostra os minutos; o mesmo de hoje não muda nada; o clique grava só esse campo', async () => {
    const store = atendimentoStore()
    const { a } = await comAgentes(store)
    expect((await propor(store, conversa({ acao: 'pausa-resposta', pausaResposta: 0 }))).actions[0]).toMatchObject({ error: ATENDIMENTO_SEM_ATENDIMENTO_TEXT })
    await atendimentoDeHoje(store, a)
    expect((await propor(store, conversa({ acao: 'pausa-resposta', pausaResposta: 60 }))).actions[0]).toMatchObject({ pausaResposta: 60, error: ATENDIMENTO_NADA_MUDA_TEXT })
    const antes = (await store.state()).bindings[0]
    if (!antes) throw new Error('atendimento')

    const naoPausa = setup(store)
    const proposto = await naoPausa.card(conversa({ acao: 'pausa-resposta', pausaResposta: 0 }))
    expect(proposto).toMatchObject({ acao: 'pausa-resposta', pausaResposta: 0, agente: { id: a }, hoje: { pauseOnMyReplyMinutes: 60 }, error: null })
    expect('retomar' in proposto).toBe(false)
    expect((await naoPausa.actions.atendimento(ref())).ok).toBe(true)
    expect(naoPausa.calls.bindings).toEqual([{ ...atendimentoBindingInputDe(antes), pauseOnMyReplyMinutes: 0 }])
    expect(naoPausa.calls.acceptRisk).toBe(0)
    expect(naoPausa.calls.resume).toEqual([])
    const depois = (await store.state()).bindings[0]
    expect(depois && atendimentoBindingInputDe(depois)).toEqual({ ...atendimentoBindingInputDe(antes), pauseOnMyReplyMinutes: 0 })
    expect(await naoPausa.cardOf()).toMatchObject({ status: 'done', result: 'Não pausa mais quando você responde.', pausaResposta: 0 })

    // N minutos; o pedido com outro valor (o campo do cartão) vale e fica no cartão.
    const trinta = setup(store)
    await trinta.card(conversa({ acao: 'pausa-resposta', pausaResposta: 30 }))
    expect((await trinta.actions.atendimento({ ...ref(), pausaResposta: 45 })).ok).toBe(true)
    expect((await store.state()).bindings[0]?.pauseOnMyReplyMinutes).toBe(45)
    expect(await trinta.cardOf()).toMatchObject({ status: 'done', result: 'Pausa 45 min quando você responde.', pausaResposta: 45 })
  })

  it('CA4/CA5: o pedido com os minutos de hoje ou fora de 0 a 1440 é recusado sem gravar', async () => {
    const store = atendimentoStore()
    const { a } = await comAgentes(store)
    await atendimentoDeHoje(store, a)
    const { actions, calls, cardOf, card } = setup(store)
    await card(conversa({ acao: 'pausa-resposta', pausaResposta: 30 }))
    for (const pausaResposta of [60, 1441, -1, 1.5, '30'])
      expect(await actions.atendimento({ ...ref(), pausaResposta }), String(pausaResposta)).toEqual({ ok: false, error: 'invalid' })
    expect(calls.saveBinding).toBe(0)
    expect((await cardOf()).status).toBe('proposed')
  })

  it('CA5: o bloco com os minutos fora de 0 a 1440, sem eles, ou com os campos novos fora da ação é reprovado', async () => {
    const store = atendimentoStore()
    const { a } = await comAgentes(store)
    await atendimentoDeHoje(store, a)
    for (const extra of [
      { acao: 'pausa-resposta', pausaResposta: 1441 },
      { acao: 'pausa-resposta', pausaResposta: -1 },
      { acao: 'pausa-resposta', pausaResposta: 1.5 },
      { acao: 'pausa-resposta', pausaResposta: '30' },
      { acao: 'pausa-resposta' },
      { acao: 'pausa-resposta', pausaResposta: 0, modo: 'rascunho' },
      { acao: 'retomar', identificar: true },
      { acao: 'retomar', retomar: true },
      { acao: 'desligar', pausaResposta: 0 },
      { acao: 'trocar-modo', modo: 'rascunho', retomar: true },
      { acao: 'ligar', agente: 'Suporte', retomar: 'sim' },
    ])
      expect((await propor(store, conversa(extra))).actions, JSON.stringify(extra)).toEqual([])
    expect((await propor(store, conversa({ acao: 'pausa-resposta', pausaResposta: 1440 }))).actions[0]).toMatchObject({ pausaResposta: 1440, error: null })
  })

  it('pedido: retomar só no ligar de uma conversa pausada; pausaResposta só em pausa-resposta', async () => {
    const store = atendimentoStore()
    await pausado(store)
    const recusa = async (text: string, pedidos: Record<string, unknown>[]) => {
      const { actions, calls, cardOf, card } = setup(store)
      await card(text)
      for (const pedido of pedidos) expect(await actions.atendimento({ ...ref(), ...pedido }), JSON.stringify(pedido)).toEqual({ ok: false, error: 'invalid' })
      expect(calls).toMatchObject({ saveBinding: 0, resume: [] })
      expect((await cardOf()).status).toBe('proposed')
    }
    await recusa(conversa({ acao: 'retomar' }), [{ retomar: true }, { pausaResposta: 0 }, { modo: 'draft', identificar: false }])
    await recusa(conversa({ acao: 'desligar' }), [{ retomar: false }])
    await recusa(ligarA(), [{ modo: 'draft', identificar: true, pausaResposta: 0 }])
    await recusa(conversa({ acao: 'pausa-resposta', pausaResposta: 0 }), [{ retomar: true }, { modo: 'draft', identificar: true }])
    // O ligar sem pausa não aceita retomar verdadeiro.
    const livre = atendimentoStore()
    await comAgentes(livre)
    const { actions, calls, card } = setup(livre)
    await card(conversa({ acao: 'ligar', agente: 'Suporte' }))
    expect(await actions.atendimento({ ...ref(), modo: 'draft', identificar: false, retomar: true })).toEqual({ ok: false, error: 'invalid' })
    expect(calls.saveBinding).toBe(0)
  })

  it('CA6: o "Pausar quando eu responder" mudado por fora vira "mudou" no clique', async () => {
    const store = atendimentoStore()
    const { a } = await comAgentes(store)
    await atendimentoDeHoje(store, a)
    const { actions, calls, cardOf, card } = setup(store)
    await card(conversa({ acao: 'desligar' }))
    const binding = (await store.state()).bindings[0]
    if (!binding) throw new Error('atendimento')
    expect((await store.saveBinding({ ...atendimentoBindingInputDe(binding), pauseOnMyReplyMinutes: 15 })).ok).toBe(true)
    expect((await actions.atendimento(ref())).ok).toBe(true)
    expect(await cardOf()).toMatchObject({ status: 'failed', error: ATENDIMENTO_CONVERSA_MUDOU_TEXT })
    expect(calls.saveBinding).toBe(0)
  })

  it('CA7: o cartão gravado antes (sem os campos novos) abre e grava; o "Hoje" sem a pausa por resposta compara pela das opções', async () => {
    const store = atendimentoStore()
    const { a } = await comAgentes(store)
    await atendimentoDeHoje(store, a)
    const [novo] = (await propor(store, conversa({ acao: 'desligar' }))).actions
    if (!novo || novo.kind !== 'atendimento-conversa' || !novo.hoje) throw new Error('sem cartão')
    const { pauseOnMyReplyMinutes: _fora, ...hojeAntigo } = novo.hoje
    const antigo = { ...novo, hoje: hojeAntigo }
    expect(chatActionSchema.safeParse(antigo).success).toBe(true)
    expect(chatActionSchema.safeParse({ ...antigo, acao: 'ligar' }).success).toBe(true)
    for (const patch of [{ retomar: true }, { retomar: false }, { pausaResposta: 0 }, { pausaResposta: 1440 }, { pausaResposta: null }])
      expect(chatActionSchema.safeParse({ ...novo, ...patch }).success, JSON.stringify(patch)).toBe(true)
    for (const patch of [{ pausaResposta: 1441 }, { retomar: 'sim' }, { hoje: { ...novo.hoje, pauseOnMyReplyMinutes: -1 } }])
      expect(chatActionSchema.safeParse({ ...novo, ...patch }).success, JSON.stringify(patch)).toBe(false)
    for (const acao of ['retomar', 'pausa-resposta']) expect(chatActionSchema.safeParse({ ...novo, acao }).success).toBe(true)
    // Pelo disco, e o clique no antigo grava (o "Hoje" sem o campo usa o de `opcoes`).
    const { actions, chats, cardOf } = setup(store)
    await chats.save(chatWith([antigo as ChatAction]))
    expect((await chats.get('c1'))?.messages[1]?.actions?.[0]).toMatchObject({ kind: 'atendimento-conversa', acao: 'desligar' })
    expect((await actions.atendimento(ref())).ok).toBe(true)
    expect(await cardOf()).toMatchObject({ status: 'done', result: ATENDIMENTO_DESLIGADO_TEXT })
  })

  it('devolução: a pausa que venceu antes do clique não é "mudou"; uma pausa nova continua sendo', async () => {
    const DUAS_HORAS = NOW + 2 * 3_600_000
    // ligar com "Retomar agora": grava, não chama o resume (não há pausa) e diz "sem pausa".
    const ligar = atendimentoStore()
    const { a } = await pausado(ligar)
    const liga = setup(ligar, DUAS_HORAS)
    await liga.card(ligarA({ identificar: false }))
    expect((await liga.actions.atendimento({ ...ref(), modo: 'draft', identificar: false, retomar: true })).ok).toBe(true)
    expect(liga.calls.resume).toEqual([])
    expect(liga.calls.saveBinding).toBe(1)
    expect((await ligar.state()).bindings[0]).toMatchObject({ agentId: a, enabled: true, identify: false })
    expect(await liga.cardOf()).toMatchObject({ status: 'done', result: 'Ligado em Rascunho, sem pausa.', retomar: true })

    // retomar: "Atendimento retomado." sem gravar nada.
    const retomar = atendimentoStore()
    await pausado(retomar)
    const retoma = setup(retomar, DUAS_HORAS)
    await retoma.card(conversa({ acao: 'retomar' }))
    const antes = await retomar.state()
    expect((await retoma.actions.atendimento(ref())).ok).toBe(true)
    expect(retoma.calls).toMatchObject({ resume: [], saveBinding: 0, setPausedUntil: [] })
    expect(await retomar.state()).toEqual(antes)
    expect(await retoma.cardOf()).toMatchObject({ status: 'done', result: ATENDIMENTO_RETOMADO_TEXT })

    // Uma pausa nova (mais longa) que apareceu depois da proposta: "mudou", sem gravar.
    for (const text of [ligarA({ identificar: false }), conversa({ acao: 'retomar' })]) {
      const store = atendimentoStore()
      await pausado(store)
      const nova = setup(store, DUAS_HORAS)
      await nova.card(text)
      expect(await store.setPausedUntil(BRUNO, new Date(NOW + 3 * 3_600_000).toISOString())).toBe(true)
      const pedido = text.includes('"ligar"') ? { modo: 'draft' as const, identificar: false, retomar: true } : {}
      expect((await nova.actions.atendimento({ ...ref(), ...pedido })).ok).toBe(true)
      expect(await nova.cardOf()).toMatchObject({ status: 'failed', error: ATENDIMENTO_CONVERSA_MUDOU_TEXT })
      expect(nova.calls).toMatchObject({ resume: [], saveBinding: 0 })
    }
  })

  it('CA8: bloqueado, nenhum cartão de retomar nem de pausa por resposta; sem o atendimento nas dependências, recusado', async () => {
    for (const extra of [{ acao: 'retomar' }, { acao: 'pausa-resposta', pausaResposta: 0 }]) {
      const text = conversa(extra)
      expect(await extractActions(text, resolver(() => Promise.resolve(null)))).toEqual({ text, actions: [] })
    }
    const store = atendimentoStore()
    await pausado(store)
    const { chats, card } = setup(store)
    await card(conversa({ acao: 'retomar' }))
    const semAtendimento = createChatActions({ store: chats, timeZone: () => SP, now: () => NOW })
    expect(await semAtendimento.atendimento(ref())).toEqual({ ok: false, error: 'invalid' })
    expect((await store.state()).bindings[0]?.pausedUntil).toBe(UMA_HORA)
  })

  it('o histórico diz retomar, a pausa por resposta e o ligar que retoma', async () => {
    const store = atendimentoStore()
    await pausado(store)
    const { chats } = setup(store)
    const [ligar] = (await propor(store, ligarA())).actions
    const [retomar] = (await propor(store, conversa({ acao: 'retomar' }))).actions
    const [pausa] = (await propor(store, conversa({ acao: 'pausa-resposta', pausaResposta: 0 }))).actions
    const [pausa30] = (await propor(store, conversa({ acao: 'pausa-resposta', pausaResposta: 30 }))).actions
    if (!ligar || !retomar || !pausa || !pausa30) throw new Error('sem cartão')
    await chats.save(chatWith([ligar, { ...retomar, id: 'a2' }, { ...pausa, id: 'a3' }, { ...pausa30, id: 'a4' }]))
    const history = actionsHistory((await chats.get('c1'))?.messages[1]?.actions)
    expect(history).toContain('- atendimento da conversa com Bruno Lima: ligar com o agente Acompanhamento Bruno em Rascunho e retomar (tirar a pausa) (')
    expect(history).toContain('- atendimento da conversa com Bruno Lima: retomar (tirar a pausa) (')
    expect(history).toContain('- atendimento da conversa com Bruno Lima: pausar quando eu responder: Não pausar (')
    expect(history).toContain('- atendimento da conversa com Bruno Lima: pausar quando eu responder: 30 min (')
  })
})
