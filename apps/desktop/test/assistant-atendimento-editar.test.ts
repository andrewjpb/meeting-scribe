// Contrato 238: o cartão "Editar agente de atendimento" no main. O bloco `atendimento-agente-editar` resolvido pelo estado do
// atendimento (o agente pelo nome, o antes gravado, o depois com o que muda, em quantas conversas vale e os avisos de agente
// que não existe, nome já usado e "nada muda"), o bloco estrito, um cartão de atendimento por resposta, o clique que relê o
// agente e grava pelo `saveAgent` com o id (mantendo o personagem e o modelo pronto, sem mexer nas conversas), as falhas do
// clique, o pedido recusado fora da regra e com o app bloqueado, o esquema persistido e a linha do histórico.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  ATENDIMENTO_ACTION_KINDS,
  ATENDIMENTO_AGENTE_ATUALIZADO_TEXT,
  ATENDIMENTO_AGENTE_CITADO_TEXT,
  ATENDIMENTO_AGENTE_NADA_MUDA_TEXT,
  ATENDIMENTO_NOME_EXISTE_TEXT,
  atendimentoEditarValeText,
  CHAT_ACTION_KINDS,
  type ChatAction,
  type ChatActionAtendimentoEditar,
} from '../src/shared/assistant'
import type { AtendimentoState } from '../src/shared/atendimento'
import type { Chat } from '../src/shared/chat'
import { INVOKE_CHANNELS, WHEN_LOCKED } from '../src/shared/ipc'
import { actionsHistory, atendimentoErrorText, checarPedidoAtendimento, createChatActions, extractActions, type ActionResolver, type ChatActionsDeps } from '../src/main/chat/actions'
import { chatActionSchema, createFileChatStore } from '../src/main/chat/store'
import { createAtendimentoStore, type AtendimentoStore } from '../src/main/whatsapp/atendimento/store'

const SP = 'America/Sao_Paulo'
const NOW = Date.parse('2026-12-16T11:20:00-03:00')
const BRUNO = '5511922220000@s.whatsapp.net'
const ANA = '5511911110000@s.whatsapp.net'
const PEDRO = '5511933330000@s.whatsapp.net'
const REGRAS = 'Anotar o recado, o nome e o melhor horário para retorno.'
const REGRAS_NOVAS = `${REGRAS} Se pedirem e-mail, informar ana@exemplo.com.br.`

const block = (json: unknown): string => `\`\`\`lap-acao\n${JSON.stringify(json)}\n\`\`\``
const editar = (extra: Record<string, unknown> = {}) => block({ tipo: 'atendimento-agente-editar', agente: 'Recados', ...extra })

const dirs: string[] = []
let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'assistente-editar-'))
  dirs.push(dir)
})
afterEach(() => {
  for (const item of dirs.splice(0)) rmSync(item, { recursive: true, force: true })
})

function atendimentoStore(): AtendimentoStore {
  const own = mkdtempSync(join(tmpdir(), 'atendimento-editar-'))
  dirs.push(own)
  let seq = 0
  return createAtendimentoStore({ dir: own, now: () => NOW, newId: () => `ag-${++seq}` })
}

/** O agente "Recados" (com personagem e modelo pronto) ligado em duas conversas e desligado numa; o "Cadastro Aurora". */
async function comAgentes(store = atendimentoStore()) {
  const recados = await store.saveAgent({ id: null, name: 'Recados', instructions: REGRAS, tone: 'Cordial e curto.', never: 'Prometer prazo.', model: 'haiku', character: 'atendente', fromTemplate: 'atendente' })
  const aurora = await store.saveAgent({ id: null, name: 'Cadastro Aurora', instructions: 'Responder o cadastro.', model: 'sonnet' })
  if (!recados.ok || !aurora.ok) throw new Error('agentes')
  for (const [chatId, enabled] of [
    [BRUNO, true],
    [ANA, true],
    [PEDRO, false],
  ] as const) {
    const saved = await store.saveBinding({ chatId, agentId: recados.agent.id, enabled })
    if (!saved.ok) throw new Error('vínculo')
  }
  return { store, recados: recados.agent, aurora: aurora.agent }
}

function resolver(atendimento: () => Promise<AtendimentoState | null>): ActionResolver {
  let n = 0
  return { atendimento, now: () => NOW, timeZone: () => SP, newId: () => `a${++n}` }
}

const propor = async (store: AtendimentoStore, text: string): Promise<ChatActionAtendimentoEditar | undefined> =>
  (await extractActions(text, resolver(() => store.state()))).actions[0] as ChatActionAtendimentoEditar | undefined

const chatWith = (actions: ChatAction[]): Chat => ({
  id: 'c1',
  meetingId: null,
  title: 'Mudar o agente Recados',
  createdAt: new Date(NOW).toISOString(),
  messages: [
    { role: 'user', text: 'Mude o agente Recados', at: new Date(NOW).toISOString() },
    { role: 'assistant', text: 'Proposta', at: new Date(NOW).toISOString(), actions },
  ],
  scope: { kind: 'all' },
  model: null,
  thinkMore: false,
})
const ref = { chatId: 'c1', index: 1, actionId: 'a1' }

/** O store real do atendimento com contadores, e o que o clique avisou. */
function setup(store: AtendimentoStore) {
  const calls = { saveAgent: [] as unknown[], saveBinding: 0, acceptRisk: 0, setPausedUntil: 0 }
  const saved: AtendimentoState[] = []
  const atendimento: NonNullable<ChatActionsDeps['atendimento']> = {
    state: () => store.state(),
    saveAgent: async (input) => {
      calls.saveAgent.push(input)
      return store.saveAgent(input)
    },
    saveBinding: async (input) => {
      calls.saveBinding++
      return store.saveBinding(input)
    },
    acceptRisk: async () => {
      calls.acceptRisk++
      return store.acceptRisk()
    },
    setPausedUntil: async (chatId, iso) => {
      calls.setPausedUntil++
      return store.setPausedUntil(chatId, iso)
    },
    saved: (state) => void saved.push(state),
  }
  const chats = createFileChatStore({ dir })
  const actions = createChatActions({ store: chats, timeZone: () => SP, now: () => NOW, atendimento })
  const cardOf = async () => (await chats.get('c1'))?.messages[1]?.actions?.[0] as ChatActionAtendimentoEditar
  return { chats, actions, calls, saved, cardOf }
}

describe('contrato 238: a proposta do cartão de editar', () => {
  it('CA1: o bloco que muda só as regras traz o agente, o antes gravado, o depois com as regras novas e as conversas ligadas', async () => {
    const { store, recados } = await comAgentes()
    const { text, actions } = await extractActions(`Mudei só as regras.\n\n${editar({ regras: REGRAS_NOVAS })}`, resolver(() => store.state()))
    expect(text).toBe('Mudei só as regras.')
    const antes = { nome: 'Recados', regras: REGRAS, tom: 'Cordial e curto.', nunca: 'Prometer prazo.', modelo: 'haiku' }
    expect(actions).toEqual([
      {
        id: 'a1',
        status: 'proposed',
        result: null,
        kind: 'atendimento-agente-editar',
        citado: 'Recados',
        agente: { id: recados.id, name: 'Recados' },
        antes,
        depois: { ...antes, regras: REGRAS_NOVAS },
        // Duas conversas ligadas; a desligada não conta.
        vale: 2,
        error: null,
      },
    ])
    // Nada foi gravado na proposta.
    expect((await store.state()).agents.find((agent) => agent.id === recados.id)?.instructions).toBe(REGRAS)
  })

  it('CA1: cada campo do bloco muda só o seu; o que não vem fica como está; tom e "nunca" nulos ficam, vazios apagam', async () => {
    const { store } = await comAgentes()
    const card = await propor(store, editar({ nome: '  Recados   novo ', tom: '', nunca: null, modelo: 'sonnet' }))
    expect(card?.depois).toEqual({ nome: 'Recados novo', regras: REGRAS, tom: '', nunca: 'Prometer prazo.', modelo: 'sonnet' })
    expect(card?.error).toBeNull()
  })

  it('CA2: o agente achado pelo nome sem caixa e sem os espaços das pontas; o que não existe vira o aviso, sem antes nem depois', async () => {
    const { store, recados } = await comAgentes()
    expect((await propor(store, block({ tipo: 'atendimento-agente-editar', agente: '  recados ', regras: REGRAS_NOVAS })))?.agente).toEqual({ id: recados.id, name: 'Recados' })
    const sumiu = await propor(store, block({ tipo: 'atendimento-agente-editar', agente: 'Recepção', regras: 'Responder em inglês.' }))
    expect(sumiu).toMatchObject({ kind: 'atendimento-agente-editar', citado: 'Recepção', agente: null, vale: 0, error: ATENDIMENTO_AGENTE_CITADO_TEXT })
    expect(sumiu?.error).toBe('O agente citado não existe. Confira o nome em Automações › Atendimento.')
    expect(sumiu?.depois).toEqual(sumiu?.antes)
  })

  it('CA3: o nome novo de outro agente (sem caixa) dá o aviso; a mesma pessoa com outra caixa não', async () => {
    const { store } = await comAgentes()
    const tomado = await propor(store, editar({ nome: 'cadastro aurora' }))
    expect(tomado?.error).toBe(ATENDIMENTO_NOME_EXISTE_TEXT)
    expect(tomado?.error).toBe('Já existe um agente com esse nome.')
    expect(tomado?.depois?.nome).toBe('cadastro aurora')
    expect((await propor(store, editar({ nome: 'RECADOS' })))?.error).toBeNull()
  })

  it('CA4: o depois igual ao antes em todos os campos dá "Nada muda"; o bloco só com o agente também', async () => {
    const { store } = await comAgentes()
    const igual = await propor(store, editar({ modelo: 'haiku', regras: `  ${REGRAS}\n` }))
    expect(igual?.error).toBe(ATENDIMENTO_AGENTE_NADA_MUDA_TEXT)
    expect(igual?.error).toBe('Nada muda: o agente já está assim.')
    expect(igual?.depois).toEqual(igual?.antes)
    expect((await propor(store, editar()))?.error).toBe(ATENDIMENTO_AGENTE_NADA_MUDA_TEXT)
  })

  it('o bloco fora do esquema fica como texto: chave desconhecida, campo fora do limite, regras ou nome vazios, modelo estranho', async () => {
    const { store } = await comAgentes()
    for (const bad of [
      { regras: REGRAS_NOVAS, conversa: BRUNO },
      { regras: REGRAS_NOVAS, aceiteRisco: true },
      { regras: 'x'.repeat(8001) },
      { regras: '   ' },
      { nome: 'x'.repeat(61) },
      { nome: '' },
      { tom: 'x'.repeat(501) },
      { nunca: 'x'.repeat(2001) },
      { modelo: 'opus' },
    ]) {
      const text = editar(bad)
      expect(await extractActions(text, resolver(() => store.state())), JSON.stringify(bad).slice(0, 60)).toEqual({ text, actions: [] })
    }
    // Sem o agente citado, também.
    const semAgente = block({ tipo: 'atendimento-agente-editar', regras: REGRAS_NOVAS })
    expect((await extractActions(semAgente, resolver(() => store.state()))).actions).toEqual([])
  })

  it('um cartão de atendimento por resposta: o de editar conta junto com o de criar e o da conversa', async () => {
    const { store } = await comAgentes()
    const criar = block({ tipo: 'atendimento-agente-criar', nome: 'Novo', regras: 'r', modelo: 'haiku' })
    const out = await extractActions(`${editar({ regras: REGRAS_NOVAS })}\n\n${criar}`, resolver(() => store.state()))
    expect(out.actions.map((action) => action.kind)).toEqual(['atendimento-agente-editar'])
    expect(out.text).toBe(criar)
    const antes = await extractActions(`${criar}\n\n${editar({ regras: REGRAS_NOVAS })}`, resolver(() => store.state()))
    expect(antes.actions.map((action) => action.kind)).toEqual(['atendimento-agente-criar'])
  })

  it('CA7: com o app bloqueado (o resolver devolve nulo ou falha), o bloco fica como texto', async () => {
    const text = editar({ regras: REGRAS_NOVAS })
    expect(await extractActions(text, resolver(() => Promise.resolve(null)))).toEqual({ text, actions: [] })
    expect(await extractActions(text, resolver(() => Promise.reject(new Error('bloqueado'))))).toEqual({ text, actions: [] })
  })

  it('R3: as frases de em quantas conversas o agente vale', () => {
    expect(atendimentoEditarValeText(2)).toBe('Vale em 2 conversas, a partir da próxima mensagem.')
    expect(atendimentoEditarValeText(1)).toBe('Vale em 1 conversa, a partir da próxima mensagem.')
    expect(atendimentoEditarValeText(0)).toBe('Não está ligado em nenhuma conversa.')
  })
})

describe('contrato 238: o clique em "Salvar alterações"', () => {
  it('CA5: relê o agente pelo id e grava os cinco campos com o id, mantendo personagem e modelo pronto; as conversas não mudam', async () => {
    const { store, recados } = await comAgentes()
    const card = await propor(store, editar({ regras: REGRAS_NOVAS }))
    if (!card) throw new Error('cartão')
    const bindings = (await store.state()).bindings
    const { chats, actions, calls, saved, cardOf } = setup(store)
    await chats.save(chatWith([card]))
    // O "Editar" do cartão mudou o tom além das regras: vai o que está na tela.
    const campos = { nome: 'Recados', regras: REGRAS_NOVAS, tom: 'Cordial, curto e sem gíria.', nunca: 'Prometer prazo.', modelo: 'haiku' as const }
    const result = await actions.atendimento({ ...ref, campos })
    expect(result.ok).toBe(true)
    expect(calls.saveAgent).toEqual([
      { id: recados.id, name: 'Recados', instructions: REGRAS_NOVAS, tone: 'Cordial, curto e sem gíria.', never: 'Prometer prazo.', model: 'haiku', character: 'atendente', fromTemplate: 'atendente' },
    ])
    const agora = await store.state()
    expect(agora.agents.find((agent) => agent.id === recados.id)).toMatchObject({ id: recados.id, instructions: REGRAS_NOVAS, tone: 'Cordial, curto e sem gíria.', character: 'atendente', fromTemplate: 'atendente' })
    expect(agora.agents).toHaveLength(2)
    // O vínculo das conversas não muda; nenhum atendimento é gravado.
    expect(agora.bindings).toEqual(bindings)
    expect(calls).toMatchObject({ saveBinding: 0, acceptRisk: 0, setPausedUntil: 0 })
    expect(saved).toHaveLength(1)
    expect(await cardOf()).toMatchObject({ status: 'done', result: ATENDIMENTO_AGENTE_ATUALIZADO_TEXT, error: null, depois: campos, antes: card.antes })
    expect(ATENDIMENTO_AGENTE_ATUALIZADO_TEXT).toBe('Agente de atendimento atualizado')
    // O cartão feito não grava de novo.
    expect(await actions.atendimento({ ...ref, campos })).toEqual({ ok: false, error: 'done' })
    expect(calls.saveAgent).toHaveLength(1)
  })

  it('CA5: sem campos no pedido, vale o depois do cartão; o agente sem personagem continua sem', async () => {
    const { store, aurora } = await comAgentes()
    const card = await propor(store, block({ tipo: 'atendimento-agente-editar', agente: 'Cadastro Aurora', modelo: 'haiku' }))
    if (!card) throw new Error('cartão')
    const { chats, actions, calls, cardOf } = setup(store)
    await chats.save(chatWith([card]))
    expect((await actions.atendimento(ref)).ok).toBe(true)
    expect(calls.saveAgent).toEqual([{ id: aurora.id, name: 'Cadastro Aurora', instructions: 'Responder o cadastro.', tone: '', never: '', model: 'haiku' }])
    expect((await store.state()).agents.find((agent) => agent.id === aurora.id)).toMatchObject({ model: 'haiku' })
    expect((await store.state()).agents.find((agent) => agent.id === aurora.id)?.character).toBeUndefined()
    expect((await cardOf()).status).toBe('done')
  })

  it('CA6: o agente apagado depois da proposta vira a falha de "not-found", sem gravar', async () => {
    const { store, recados } = await comAgentes()
    const card = await propor(store, editar({ regras: REGRAS_NOVAS }))
    if (!card) throw new Error('cartão')
    expect((await store.deleteAgent({ id: recados.id })).ok).toBe(true)
    const { chats, actions, calls, cardOf } = setup(store)
    await chats.save(chatWith([card]))
    expect((await actions.atendimento(ref)).ok).toBe(true)
    expect(calls.saveAgent).toEqual([])
    expect(await cardOf()).toMatchObject({ status: 'failed', result: null, error: atendimentoErrorText('not-found') })
  })

  it('CA6: o nome tomado por outro agente depois da proposta vira a falha de "name-taken", sem gravar', async () => {
    const { store } = await comAgentes()
    const card = await propor(store, editar({ nome: 'Recepção' }))
    if (!card) throw new Error('cartão')
    expect((await store.saveAgent({ id: null, name: 'recepção', instructions: 'x', model: 'haiku' })).ok).toBe(true)
    const { chats, actions, calls, cardOf } = setup(store)
    await chats.save(chatWith([card]))
    expect((await actions.atendimento(ref)).ok).toBe(true)
    expect(calls.saveAgent).toEqual([])
    expect(await cardOf()).toMatchObject({ status: 'failed', error: atendimentoErrorText('name-taken') })
  })

  it('CA6: o pedido igual ao gravado (mudado por fora, ou o "Editar" que voltou ao de hoje) dá "Nada muda" sem gravar', async () => {
    const { store, recados } = await comAgentes()
    const card = await propor(store, editar({ regras: REGRAS_NOVAS }))
    if (!card?.antes) throw new Error('cartão')
    // O "Editar" voltou tudo ao de hoje.
    const { chats, actions, calls, cardOf } = setup(store)
    await chats.save(chatWith([card]))
    expect((await actions.atendimento({ ...ref, campos: card.antes })).ok).toBe(true)
    expect(calls.saveAgent).toEqual([])
    expect(await cardOf()).toMatchObject({ status: 'failed', error: ATENDIMENTO_AGENTE_NADA_MUDA_TEXT })
    // O painel gravou as mesmas regras depois da proposta.
    const outro = await propor(store, editar({ regras: REGRAS_NOVAS }))
    if (!outro) throw new Error('cartão')
    expect((await store.saveAgent({ id: recados.id, name: 'Recados', instructions: REGRAS_NOVAS, tone: 'Cordial e curto.', never: 'Prometer prazo.', model: 'haiku', character: 'atendente', fromTemplate: 'atendente' })).ok).toBe(true)
    await chats.save(chatWith([outro]))
    expect((await actions.atendimento(ref)).ok).toBe(true)
    expect(calls.saveAgent).toEqual([])
    expect(await cardOf()).toMatchObject({ status: 'failed', error: ATENDIMENTO_AGENTE_NADA_MUDA_TEXT })
  })

  it('o aviso do nome da proposta não trava o clique com outro nome no "Editar"; o mesmo nome falha sem gravar', async () => {
    const { store, recados } = await comAgentes()
    const card = await propor(store, editar({ nome: 'Cadastro Aurora' }))
    if (!card?.depois) throw new Error('cartão')
    const { chats, actions, calls, cardOf } = setup(store)
    await chats.save(chatWith([card]))
    expect((await actions.atendimento({ ...ref, campos: card.depois })).ok).toBe(true)
    expect(calls.saveAgent).toEqual([])
    expect(await cardOf()).toMatchObject({ status: 'failed', error: ATENDIMENTO_NOME_EXISTE_TEXT })
    await chats.save(chatWith([card]))
    expect((await actions.atendimento({ ...ref, campos: { ...card.depois, nome: 'Recados da Ana' } })).ok).toBe(true)
    expect((await store.state()).agents.find((agent) => agent.id === recados.id)?.name).toBe('Recados da Ana')
  })

  it('o agente que não existe e os campos fora do limite no clique são recusados sem gravar e sem mudar o cartão', async () => {
    const { store } = await comAgentes()
    const sumiu = await propor(store, block({ tipo: 'atendimento-agente-editar', agente: 'Recepção', regras: 'r' }))
    const card = await propor(store, editar({ regras: REGRAS_NOVAS }))
    if (!sumiu || !card?.depois) throw new Error('cartão')
    const { chats, actions, calls, cardOf } = setup(store)
    await chats.save(chatWith([sumiu]))
    expect(await actions.atendimento(ref)).toEqual({ ok: false, error: 'invalid' })
    expect((await cardOf()).status).toBe('proposed')
    await chats.save(chatWith([card]))
    expect(await actions.atendimento({ ...ref, campos: { ...card.depois, regras: '  ' } })).toEqual({ ok: false, error: 'invalid' })
    expect(await actions.atendimento({ ...ref, campos: { ...card.depois, nome: 'x'.repeat(61) } })).toEqual({ ok: false, error: 'invalid' })
    expect(calls.saveAgent).toEqual([])
    expect((await cardOf()).status).toBe('proposed')
  })

  it('CA7: o pedido fora da regra (modo, aceite, conversa, personagem) é recusado sem gravar; sem o atendimento, também', async () => {
    const { store } = await comAgentes()
    const card = await propor(store, editar({ regras: REGRAS_NOVAS }))
    if (!card) throw new Error('cartão')
    const { chats, actions, calls, cardOf } = setup(store)
    await chats.save(chatWith([card]))
    for (const extra of [{ modo: 'draft', identificar: false }, { modo: 'auto', identificar: false, aceiteRisco: true }, { bind: true }, { personagem: 'vendas' }]) {
      expect(await actions.atendimento({ ...ref, ...extra }), JSON.stringify(extra)).toEqual({ ok: false, error: 'invalid' })
      expect(checarPedidoAtendimento(card, extra as Parameters<typeof checarPedidoAtendimento>[1])).toEqual({ ok: false })
    }
    expect(checarPedidoAtendimento(card, { campos: { regras: 'r' } })).toEqual({ ok: true, grava: null })
    expect(calls.saveAgent).toEqual([])
    expect((await cardOf()).status).toBe('proposed')
    // Sem o atendimento nas dependências (o app bloqueado no main), nada grava.
    const semAtendimento = createChatActions({ store: chats, timeZone: () => SP, now: () => NOW })
    expect(await semAtendimento.atendimento(ref)).toEqual({ ok: false, error: 'invalid' })
    // O canal é o mesmo dos outros cartões de atendimento, recusado com o app bloqueado.
    expect(INVOKE_CHANNELS).toContain('scribe:chat-action-atendimento')
    expect(WHEN_LOCKED['scribe:chat-action-atendimento']).toBe('refused')
    expect(ATENDIMENTO_ACTION_KINDS).toContain('atendimento-agente-editar')
    expect(CHAT_ACTION_KINDS).toContain('atendimento-agente-editar')
  })
})

describe('contrato 238: o cartão gravado e o histórico', () => {
  it('CA10: o esquema persistido aceita o cartão proposto, feito, com falha e sem o agente; a conversa reabre com ele', async () => {
    const { store } = await comAgentes()
    const card = await propor(store, editar({ regras: REGRAS_NOVAS, modelo: 'sonnet' }))
    const sumiu = await propor(store, block({ tipo: 'atendimento-agente-editar', agente: 'Recepção', regras: 'r' }))
    if (!card || !sumiu) throw new Error('cartão')
    for (const item of [card, sumiu, { ...card, status: 'done', result: ATENDIMENTO_AGENTE_ATUALIZADO_TEXT }, { ...card, status: 'failed', error: atendimentoErrorText('not-found') }, { ...card, status: 'dismissed', result: 'Descartado' }])
      expect(chatActionSchema.safeParse(item).success, `${item.status}`).toBe(true)
    // O antes e o depois fora dos limites do agente não passam.
    expect(chatActionSchema.safeParse({ ...card, depois: { ...card.depois, regras: 'x'.repeat(8001) } }).success).toBe(false)
    expect(chatActionSchema.safeParse({ ...card, vale: -1 }).success).toBe(false)
    // Depois do clique, a conversa relida do disco traz o cartão salvo.
    const { chats, actions } = setup(store)
    await chats.save(chatWith([card]))
    expect((await actions.atendimento(ref)).ok).toBe(true)
    const relida = createFileChatStore({ dir })
    expect((await relida.get('c1'))?.messages[1]?.actions?.[0]).toMatchObject({ kind: 'atendimento-agente-editar', status: 'done', result: ATENDIMENTO_AGENTE_ATUALIZADO_TEXT, depois: card.depois, antes: card.antes, vale: 2 })
  })

  it('o histórico diz o que muda e o estado, sem o texto das regras, do tom ou do "nunca"', async () => {
    const { store } = await comAgentes()
    const card = await propor(store, editar({ nome: 'Recados da Ana', regras: REGRAS_NOVAS, tom: 'Seco.', modelo: 'sonnet' }))
    const sumiu = await propor(store, block({ tipo: 'atendimento-agente-editar', agente: 'Recepção', regras: 'r' }))
    if (!card || !sumiu) throw new Error('cartão')
    const history = actionsHistory([card, { ...sumiu, id: 'a2' }])
    expect(history).toContain('- editar o agente de atendimento "Recados": muda o nome para "Recados da Ana", as regras, o tom, o modelo para Sonnet (esperando o clique)')
    expect(history).toContain(`- editar o agente de atendimento "Recepção" (esperando o clique)`)
    expect(history).not.toContain('ana@exemplo.com.br')
    expect(history).not.toContain('Seco.')
    expect(actionsHistory([{ ...card, status: 'done', result: ATENDIMENTO_AGENTE_ATUALIZADO_TEXT }])).toContain(`(${ATENDIMENTO_AGENTE_ATUALIZADO_TEXT})`)
  })
})
