// Contrato 215 (D11, R2, R9, N1, N2): o Assistente propõe o personagem nos dois cartões que criam agente. O bloco aceita
// "personagem" como texto livre e só o id do catálogo vira sugestão (o resto, de qualquer tipo, cai no padrão do tipo sem
// derrubar o bloco); o clique passa pela lista de novo (fora dela, nada é criado); o personagem só muda a aparência: as
// regras, o tom, o modelo, o vínculo e o aceite do risco seguem o caminho de sempre. Conversa antiga abre igual.
import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ChatAction, ChatActionAtendimentoCriar, ChatActionTriagemAgente } from '../src/shared/assistant'
import type { AtendimentoState } from '../src/shared/atendimento'
import { TRIAGEM_TEMPLATE, type Agent, type ScheduledTask } from '../src/shared/automations'
import type { Chat } from '../src/shared/chat'
import type { TriagemStatus } from '../src/shared/triagem'
import { createChatActions, extractActions, personagemDoBloco, personagemDoCartao, type ActionResolver, type ChatActionsDeps } from '../src/main/chat/actions'
import { chatActionSchema, createFileChatStore } from '../src/main/chat/store'
import { AGENTS_FILE, createFileAgentsStore } from '../src/main/agents/store'
import { createAutomationsService } from '../src/main/schedules/service'
import { createFileRunsStore, createFileSchedulesStore } from '../src/main/schedules/store'
import { createAtendimentoStore, type AtendimentoStore } from '../src/main/whatsapp/atendimento/store'

const SP = 'America/Sao_Paulo'
const NOW = Date.parse('2026-12-10T10:00:00-03:00')
const ISO = new Date(NOW).toISOString()
const PEDRO = '5511933330000@s.whatsapp.net'
const BRUNO = '5511922220000@s.whatsapp.net'
const STATUS: TriagemStatus = { ativo: false, motivo: 'sem-agente', agenteNome: null, tarefaId: null, hoje: 0, teto: 300 }

const block = (json: unknown): string => `\`\`\`lap-acao\n${JSON.stringify(json)}\n\`\`\``
const atendimentoBloco = (patch: Record<string, unknown> = {}): string =>
  block({ tipo: 'atendimento-agente-criar', nome: 'Vendas da loja', regras: 'Responda preço e prazo.', tom: 'Cordial', nunca: 'Desconto.', modelo: 'haiku', ...patch })

const dirs: string[] = []
let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'assistente-personagem-'))
  dirs.push(dir)
})
afterEach(() => {
  for (const item of dirs.splice(0)) rmSync(item, { recursive: true, force: true })
})

function atendimentoStore(): AtendimentoStore {
  const own = mkdtempSync(join(tmpdir(), 'atendimento-personagem-'))
  dirs.push(own)
  let seq = 0
  return createAtendimentoStore({ dir: own, now: () => NOW, newId: () => `ag-${++seq}` })
}

function resolver(patch: Partial<ActionResolver> = {}): ActionResolver {
  let n = 0
  return {
    whatsappChat: (chatId) => Promise.resolve(chatId === PEDRO ? { name: 'Pedro Alves', kind: 'person', phone: '+55 11 93333-0000' } : chatId === BRUNO ? { name: 'Bruno Lima', kind: 'person' } : null),
    triagem: () => Promise.resolve({ status: STATUS, agent: null, task: null }),
    now: () => NOW,
    timeZone: () => SP,
    newId: () => `a${++n}`,
    ...patch,
  }
}

async function cartaoDe(text: string, using: ActionResolver): Promise<{ text: string; actions: ChatAction[] }> {
  return extractActions(`Vou propor.\n\n${text}`, using)
}

const chatWith = (actions: ChatAction[]): Chat => ({
  id: 'c1',
  meetingId: null,
  title: 'Personagem',
  createdAt: ISO,
  messages: [
    { role: 'user', text: 'Crie um agente', at: ISO },
    { role: 'assistant', text: 'Proposta', at: ISO, actions },
  ],
  scope: { kind: 'all' },
  model: null,
  thinkMore: false,
})
const ref = (actionId: string) => ({ chatId: 'c1', index: 1, actionId })

const criar = (patch: Partial<ChatActionAtendimentoCriar> = {}): ChatActionAtendimentoCriar => ({
  id: 'a1',
  status: 'proposed',
  result: null,
  kind: 'atendimento-agente-criar',
  nome: 'Vendas da loja',
  regras: 'Responda preço e prazo.',
  tom: 'Cordial',
  nunca: 'Desconto.',
  modelo: 'haiku',
  chat: null,
  bind: false,
  avisos: [],
  atendidaPor: null,
  agentId: null,
  bound: false,
  modo: 'draft',
  identificar: false,
  aceiteRiscoEm: null,
  personagem: 'vendas',
  personagemSugerido: true,
  error: null,
  ...patch,
})

/** O atendimento real em disco, ligado ao clique. */
function setupAtendimento(cards: ChatAction[]) {
  const store = atendimentoStore()
  const atendimento: NonNullable<ChatActionsDeps['atendimento']> = {
    state: () => store.state(),
    saveAgent: (input) => store.saveAgent(input),
    saveBinding: (input) => store.saveBinding(input),
    acceptRisk: () => store.acceptRisk(),
    setPausedUntil: (chatId, iso) => store.setPausedUntil(chatId, iso),
    saved: () => undefined,
  }
  const chats = createFileChatStore({ dir })
  const actions = createChatActions({ store: chats, timeZone: () => SP, now: () => NOW, atendimento })
  const ready = chats.save(chatWith(cards))
  const cardOf = async (id: string) => (await chats.get('c1'))?.messages[1]?.actions?.find((item) => item.id === id) as ChatActionAtendimentoCriar
  return { store, actions, ready, cardOf }
}

const agenteTriagem = (patch: Partial<Agent> = {}): Agent => ({ ...TRIAGEM_TEMPLATE, id: 'ag-1', createdAt: ISO, updatedAt: ISO, ...patch })
const tarefaTriagem = (): ScheduledTask =>
  ({
    id: 't-1',
    name: 'Triagem do WhatsApp',
    agentId: 'ag-1',
    message: 'Classificar a conversa do WhatsApp que recebeu mensagem.',
    schedule: { kind: 'whatsapp-message', esperaSeg: 30, grupos: false },
    timezone: SP,
    enabled: true,
    runOnce: false,
    runOnceAction: 'disable',
    timeoutS: 300,
    notify: 'never',
    output: null,
    reminder: null,
    email: null,
    lastRunAt: null,
    nextRunAt: null,
    lastStatus: null,
    lastResultPreview: null,
    lastError: null,
    consecutiveFailures: 0,
    autoPaused: false,
    createdAt: ISO,
    updatedAt: ISO,
  }) as ScheduledTask

/** As Automações em memória; `repassa`: quem cria pelo modelo usa o personagem do pedido (senão, sempre o tamanduá). */
function fakeTriagem(repassa: boolean) {
  const state: { agent: Agent | null; task: ScheduledTask | null } = { agent: null, task: null }
  const deps = {
    situacao: vi.fn(() => Promise.resolve({ agent: state.agent, task: state.task, motivo: state.agent && state.task ? null : ('sem-agente' as const) })),
    createFromTemplate: vi.fn((character?: Agent['character']) => {
      state.agent = agenteTriagem(repassa ? { character: character === undefined ? 'triagem' : character } : { character: 'triagem' })
      state.task = tarefaTriagem()
      return Promise.resolve({ ok: true as const, agentId: 'ag-1', taskId: 't-1' })
    }),
    saveAgent: vi.fn((input: Parameters<NonNullable<ChatActionsDeps['triagem']>['saveAgent']>[0]) => {
      state.agent = { ...agenteTriagem(), ...input, id: input.id ?? 'ag-1' }
      return Promise.resolve({ ok: true as const, agent: state.agent })
    }),
    saveTask: vi.fn(() => Promise.resolve({ ok: true as const, task: tarefaTriagem() })),
    toggleTask: vi.fn(() => Promise.resolve(tarefaTriagem())),
    set: vi.fn(() => Promise.resolve({ ok: false as const, error: 'nao-usado' })),
  }
  return { state, deps }
}

describe('CA1: personagemDoBloco', () => {
  it('o id do catálogo vira sugestão; ausente, vazio ou fora do catálogo, o padrão do tipo sem sugestão', () => {
    expect(personagemDoBloco('vendas', 'atendente')).toEqual({ personagem: 'vendas', personagemSugerido: true })
    expect(personagemDoBloco('dragao', 'atendente')).toEqual({ personagem: 'atendente', personagemSugerido: false })
    expect(personagemDoBloco(undefined, 'atendente')).toEqual({ personagem: 'atendente', personagemSugerido: false })
    expect(personagemDoBloco('', 'atendente')).toEqual({ personagem: 'atendente', personagemSugerido: false })
    expect(personagemDoBloco('', 'triagem')).toEqual({ personagem: 'triagem', personagemSugerido: false })
    // A2: nada parecido com caminho, marca ou id com espaço passa.
    for (const ruim of ['../vendas', 'vendas/../../etc', '<img src=x>', ' vendas', 'Vendas', 'vendas ', 'constructor', '__proto__']) {
      expect(personagemDoBloco(ruim, 'atendente')).toEqual({ personagem: 'atendente', personagemSugerido: false })
    }
  })
})

describe('CA2: o bloco vira o cartão com o personagem', () => {
  it('atendimento: o sugerido do catálogo; fora dele, o bloco não fica no texto e vale a capivara; sem o campo, a capivara', async () => {
    const store = atendimentoStore()
    const using = resolver({ atendimento: () => store.state() })
    const vendas = await cartaoDe(atendimentoBloco({ personagem: 'vendas' }), using)
    expect(vendas.actions[0]).toMatchObject({ kind: 'atendimento-agente-criar', personagem: 'vendas', personagemSugerido: true })
    const dragao = await cartaoDe(atendimentoBloco({ personagem: 'dragao' }), using)
    expect(dragao.text).toBe('Vou propor.')
    expect(dragao.actions[0]).toMatchObject({ kind: 'atendimento-agente-criar', personagem: 'atendente', personagemSugerido: false })
    const sem = await cartaoDe(atendimentoBloco(), using)
    expect(sem.actions[0]).toMatchObject({ personagem: 'atendente', personagemSugerido: false })
    // Nada é criado antes do clique.
    expect((await store.state()).agents).toEqual([])
  })

  it('A2: tipo errado, texto longo, caminho e marca no "personagem" não derrubam o bloco nem chegam ao cartão', async () => {
    const store = atendimentoStore()
    const using = resolver({ atendimento: () => store.state() })
    for (const valor of [7, true, null, { id: 'vendas' }, ['vendas'], 'x'.repeat(41), '../../personagens/vendas', '<script>alert(1)</script>', 'vendas onça']) {
      const { text, actions } = await cartaoDe(atendimentoBloco({ personagem: valor }), using)
      expect(text).toBe('Vou propor.')
      expect(actions).toHaveLength(1)
      expect(actions[0]).toMatchObject({ kind: 'atendimento-agente-criar', nome: 'Vendas da loja', personagem: 'atendente', personagemSugerido: false })
      expect(chatActionSchema.safeParse(actions[0]).success).toBe(true)
    }
    const triagem = await cartaoDe(block({ tipo: 'triagem-agente', acao: 'criar', personagem: 42 }), resolver())
    expect(triagem.actions[0]).toMatchObject({ kind: 'triagem-agente', acao: 'criar', personagem: 'triagem', personagemSugerido: false })
  })

  it('triagem: criar com o jabuti vira o cartão com ele; sem o campo, o tamanduá; nas outras ações, sem personagem', async () => {
    const juridico = await cartaoDe(block({ tipo: 'triagem-agente', acao: 'criar', personagem: 'juridico' }), resolver())
    expect(juridico.actions[0]).toMatchObject({ kind: 'triagem-agente', acao: 'criar', personagem: 'juridico', personagemSugerido: true })
    const sem = await cartaoDe(block({ tipo: 'triagem-agente', acao: 'criar' }), resolver())
    expect(sem.actions[0]).toMatchObject({ personagem: 'triagem', personagemSugerido: false })
    const existe = resolver({ triagem: () => Promise.resolve({ status: { ...STATUS, ativo: true, motivo: null }, agent: agenteTriagem(), task: tarefaTriagem() }) })
    const pausar = (await cartaoDe(block({ tipo: 'triagem-agente', acao: 'pausar', personagem: 'vendas' }), existe)).actions[0] as ChatActionTriagemAgente
    expect(pausar.acao).toBe('pausar')
    expect(pausar.personagem).toBeUndefined()
    // "criar" com a triagem já existente vira "editar": o agente que existe não troca de personagem pelo cartão.
    const jaExiste = (await cartaoDe(block({ tipo: 'triagem-agente', acao: 'criar', personagem: 'vendas', esperaSeg: 45 }), existe)).actions[0] as ChatActionTriagemAgente
    expect(jaExiste.acao).toBe('editar')
    expect(jaExiste.personagem).toBeUndefined()
  })

  it('a conversa salva antes do 215 abre igual; o id estranho no disco tira só o campo', () => {
    const { personagem: _p, personagemSugerido: _s, ...antigo } = criar()
    expect(chatActionSchema.safeParse(antigo).success).toBe(true)
    const estranho = chatActionSchema.safeParse({ ...criar(), personagem: '../dragao' })
    expect(estranho.success).toBe(true)
    expect(estranho.data).not.toHaveProperty('personagem', '../dragao')
    expect((estranho.data as ChatActionAtendimentoCriar).personagem).toBeUndefined()
    expect(chatActionSchema.safeParse({ ...criar(), personagem: null }).success).toBe(true)
  })
})

describe('CA3: o clique de criar confere o personagem pela lista', () => {
  it('fora do catálogo: invalid e nada criado; do catálogo, o pedido; null, sem personagem; sem o campo, o do cartão', async () => {
    const { store, actions, ready, cardOf } = setupAtendimento([criar({ id: 'a1', nome: 'Um' }), criar({ id: 'a2', nome: 'Dois' }), criar({ id: 'a3', nome: 'Três' }), criar({ id: 'a4', nome: 'Quatro' })])
    await ready
    for (const ruim of ['onca', '../vendas', 7, '', 'Vendas']) {
      expect(await actions.atendimento({ ...ref('a1'), personagem: ruim })).toEqual({ ok: false, error: 'invalid' })
    }
    expect((await store.state()).agents).toEqual([])
    expect((await cardOf('a1')).status).toBe('proposed')

    expect((await actions.atendimento({ ...ref('a2'), personagem: 'suporte' })).ok).toBe(true)
    expect((await actions.atendimento({ ...ref('a3'), personagem: null })).ok).toBe(true)
    expect((await actions.atendimento(ref('a4'))).ok).toBe(true)
    const agentes = (await store.state()).agents
    expect(agentes.find((agent) => agent.name === 'Dois')?.character).toBe('suporte')
    expect(agentes.find((agent) => agent.name === 'Três')?.character).toBeNull()
    expect(agentes.find((agent) => agent.name === 'Quatro')?.character).toBe('vendas')
    // O cartão feito guarda o personagem gravado.
    expect(await cardOf('a2')).toMatchObject({ status: 'done', personagem: 'suporte' })
    expect(await cardOf('a3')).toMatchObject({ status: 'done', personagem: null })
    expect(await cardOf('a4')).toMatchObject({ status: 'done', personagem: 'vendas' })
  })

  it('o cartão salvo antes do 215 (sem o campo) cria com a capivara', async () => {
    const { personagem: _p, personagemSugerido: _s, ...antigo } = criar()
    const { store, actions, ready } = setupAtendimento([antigo])
    await ready
    expect((await actions.atendimento(ref('a1'))).ok).toBe(true)
    expect((await store.state()).agents[0]?.character).toBe('atendente')
  })

  it('o cartão "Atendimento da conversa" não aceita personagem no pedido', async () => {
    const store = atendimentoStore()
    const agent = await store.saveAgent({ id: null, name: 'Suporte', instructions: 'r', tone: '', never: '', model: 'haiku' })
    if (!agent.ok) throw new Error('agente')
    const using = resolver({ atendimento: () => store.state() })
    const { actions: cards } = await cartaoDe(block({ tipo: 'atendimento-conversa', conversa: PEDRO, acao: 'ligar', agente: 'Suporte' }), using)
    const chats = createFileChatStore({ dir })
    await chats.save(chatWith(cards))
    const actions = createChatActions({
      store: chats,
      timeZone: () => SP,
      now: () => NOW,
      atendimento: { state: () => store.state(), saveAgent: (i) => store.saveAgent(i), saveBinding: (i) => store.saveBinding(i), acceptRisk: () => store.acceptRisk(), setPausedUntil: (c, i) => store.setPausedUntil(c, i), saved: () => undefined },
    })
    expect(await actions.atendimento({ ...ref('a1'), modo: 'draft', identificar: false, personagem: 'vendas' })).toEqual({ ok: false, error: 'invalid' })
    expect((await store.state()).bindings).toEqual([])
  })

  it('triagem: o criar leva o personagem do pedido, o do cartão ou nenhum; nas outras ações é ignorado', async () => {
    const [card] = (await cartaoDe(block({ tipo: 'triagem-agente', acao: 'criar', personagem: 'saude' }), resolver())).actions
    const cards: ChatAction[] = [{ ...(card as ChatAction), id: 'j' }, { ...(card as ChatAction), id: 'n' }]
    const chats = createFileChatStore({ dir })
    await chats.save(chatWith(cards))

    // Quem cria pelo modelo repassa o personagem (o parâmetro novo de `criarTriagemDoModelo`).
    const repassa = fakeTriagem(true)
    const comRepasse = createChatActions({ store: chats, timeZone: () => SP, now: () => NOW, triagem: repassa.deps })
    expect(await comRepasse.triagem({ ...ref('j'), personagem: 'onca' })).toEqual({ ok: false, error: 'invalid' })
    expect(repassa.deps.createFromTemplate).not.toHaveBeenCalled()
    expect((await comRepasse.triagem({ ...ref('j'), personagem: 'juridico' })).ok).toBe(true)
    expect(repassa.deps.createFromTemplate).toHaveBeenCalledWith('juridico')
    expect(repassa.state.agent?.character).toBe('juridico')
    expect(repassa.deps.saveAgent).not.toHaveBeenCalled()
    expect((await chats.get('c1'))?.messages[1]?.actions?.find((item) => item.id === 'j')).toMatchObject({ status: 'done', acao: 'criar', personagem: 'juridico' })

    // `null` = sem personagem, repassado a quem cria pelo modelo.
    const outra = fakeTriagem(true)
    const outrasAcoes = createChatActions({ store: chats, timeZone: () => SP, now: () => NOW, triagem: outra.deps })
    expect((await outrasAcoes.triagem({ ...ref('n'), personagem: null })).ok).toBe(true)
    expect(outra.deps.createFromTemplate).toHaveBeenCalledWith(null)
    expect(outra.state.agent?.character).toBeNull()
    expect(outra.deps.saveAgent).not.toHaveBeenCalled()
    expect((await chats.get('c1'))?.messages[1]?.actions?.find((item) => item.id === 'n')).toMatchObject({ status: 'done', personagem: null, personagemSugerido: false })
  })

  it('triagem: sem o campo vale o do cartão; pausar com personagem no pedido é ignorado', async () => {
    const [sugerida] = (await cartaoDe(block({ tipo: 'triagem-agente', acao: 'criar', personagem: 'saude' }), resolver())).actions
    const existe = resolver({ triagem: () => Promise.resolve({ status: { ...STATUS, ativo: true, motivo: null }, agent: agenteTriagem({ character: 'triagem' }), task: tarefaTriagem() }) })
    const [pausar] = (await cartaoDe(block({ tipo: 'triagem-agente', acao: 'pausar' }), existe)).actions
    const chats = createFileChatStore({ dir })
    await chats.save(chatWith([{ ...(sugerida as ChatAction), id: 's' }, { ...(pausar as ChatAction), id: 'p' }]))
    const { state, deps } = fakeTriagem(true)
    const actions = createChatActions({ store: chats, timeZone: () => SP, now: () => NOW, triagem: deps })
    expect((await actions.triagem(ref('s'))).ok).toBe(true)
    expect(deps.createFromTemplate).toHaveBeenCalledWith('saude')
    expect(state.agent?.character).toBe('saude')
    expect((await actions.triagem({ ...ref('p'), personagem: 'vendas' })).ok).toBe(true)
    expect(state.task?.enabled).toBe(true)
    expect(state.agent?.character).toBe('saude')
    expect(deps.saveAgent).not.toHaveBeenCalled()
  })
})

describe('CA5: o personagem é só aparência (N2)', () => {
  it('dois cliques iguais, com a garça e sem personagem, criam o mesmo agente e o mesmo vínculo; no "sozinho" sem aceite, os dois são recusados', async () => {
    const igual = { nome: 'Agente', bind: true, modo: 'draft' as const }
    const { store, actions, ready } = setupAtendimento([
      criar({ id: 'a1', ...igual, nome: 'Agente A', chat: { id: PEDRO, name: 'Pedro Alves', phone: null } }),
      criar({ id: 'a2', ...igual, nome: 'Agente B', chat: { id: BRUNO, name: 'Bruno Lima', phone: null } }),
      criar({ id: 'a3', ...igual, nome: 'Agente C', chat: { id: PEDRO, name: 'Pedro Alves', phone: null }, modo: 'auto' }),
      criar({ id: 'a4', ...igual, nome: 'Agente D', chat: { id: BRUNO, name: 'Bruno Lima', phone: null }, modo: 'auto' }),
    ])
    await ready
    // "Responder sozinho" sem o aceite: recusado com e sem personagem, nada gravado.
    const antes: AtendimentoState = await store.state()
    expect(await actions.atendimento({ ...ref('a3'), modo: 'auto', identificar: true, personagem: 'saude' })).toEqual({ ok: false, error: 'invalid' })
    expect(await actions.atendimento({ ...ref('a4'), modo: 'auto', identificar: true, personagem: null })).toEqual({ ok: false, error: 'invalid' })
    expect(await store.state()).toEqual(antes)

    expect((await actions.atendimento({ ...ref('a1'), modo: 'draft', identificar: true, personagem: 'saude' })).ok).toBe(true)
    expect((await actions.atendimento({ ...ref('a2'), modo: 'draft', identificar: true, personagem: null })).ok).toBe(true)
    const { agents, bindings } = await store.state()
    const a = agents.find((agent) => agent.name === 'Agente A')
    const b = agents.find((agent) => agent.name === 'Agente B')
    expect(a?.character).toBe('saude')
    expect(b?.character).toBeNull()
    const semAparencia = (agent: typeof a) => ({ instructions: agent?.instructions, tone: agent?.tone, never: agent?.never, model: agent?.model })
    expect(semAparencia(a)).toEqual(semAparencia(b))
    const vinculoA = bindings.find((binding) => binding.chatId === PEDRO)
    const vinculoB = bindings.find((binding) => binding.chatId === BRUNO)
    expect(vinculoA).toMatchObject({ agentId: a?.id, mode: 'draft', identify: true, enabled: true })
    expect(vinculoB).toMatchObject({ agentId: b?.id, mode: 'draft', identify: true, enabled: true })
    const { chatId: _ca, agentId: _aa, ...restoA } = vinculoA ?? ({} as Record<string, unknown>)
    const { chatId: _cb, agentId: _ab, ...restoB } = vinculoB ?? ({} as Record<string, unknown>)
    expect(restoA).toEqual(restoB)
  })
})

describe('CA7: as formas do cartão', () => {
  it('check-shapes.sh passa nos dois arquivos do cartão do Assistente', () => {
    const shapes = mkdtempSync(join(tmpdir(), 'personagem-shapes-'))
    dirs.push(shapes)
    for (const file of ['PersonagemNoCartao.tsx', 'ActionCards.tsx']) copyFileSync(resolve(__dirname, '../src/renderer/src/features/chat', file), join(shapes, file))
    const result = spawnSync('bash', [resolve(__dirname, '../scripts/check-shapes.sh'), shapes], { encoding: 'utf8' })
    expect(result.stderr).toBe('')
    expect(result.status).toBe(0)
  })
})

/**
 * Adendo 2 (B1): as Automações de verdade em disco (`criarTriagemDoModelo` e `triagemSituacao`), ligadas ao clique como o
 * `index` liga, com os salvamentos de agente contados. `agentes`: o `agents.json` de antes (vazio: sem os exemplos).
 */
function automacoesReais(agentes: Agent[]) {
  const own = mkdtempSync(join(tmpdir(), 'triagem-personagem-'))
  dirs.push(own)
  writeFileSync(join(own, AGENTS_FILE), JSON.stringify({ version: 1, agents: agentes }))
  let seq = 0
  const base = createFileAgentsStore({ dir: own, now: () => NOW, newId: () => `ag-${++seq}` })
  const saves: unknown[] = []
  const agents: typeof base = { ...base, save: (input) => (saves.push(input), base.save(input)) }
  const service = createAutomationsService({
    agents,
    schedules: createFileSchedulesStore({ dir: own }),
    runs: createFileRunsStore({ dir: own }),
    runner: { run: () => new Promise(() => undefined), dispose: () => undefined },
    applyOutput: () => Promise.resolve(''),
    notify: () => undefined,
    dailyLimit: () => Promise.resolve(50),
    timeZone: () => SP,
    onChange: () => undefined,
    onEvent: () => undefined,
    now: () => NOW,
    newId: () => `tk-${++seq}`,
    timers: { setInterval: () => 0, clearInterval: () => undefined },
  })
  const triagem: NonNullable<ChatActionsDeps['triagem']> = {
    situacao: async () => {
      const { agent, task, motivo } = await service.triagemSituacao()
      return { agent, task, motivo }
    },
    createFromTemplate: (character) => service.criarTriagemDoModelo(character),
    saveAgent: (input) => service.saveAgent(input),
    saveTask: (input) => service.saveTask(input),
    toggleTask: (input) => service.toggleTask(input),
    set: () => Promise.resolve({ ok: false as const, error: 'nao-usado' }),
  }
  return { service, saves, triagem }
}

async function cliqueDeCriar(triagem: NonNullable<ChatActionsDeps['triagem']>, pedido: { personagem?: Agent['character'] } = {}) {
  const [card] = (await cartaoDe(block({ tipo: 'triagem-agente', acao: 'criar' }), resolver())).actions
  const chats = createFileChatStore({ dir })
  await chats.save(chatWith([card as ChatAction]))
  const actions = createChatActions({ store: chats, timeZone: () => SP, now: () => NOW, triagem })
  const result = await actions.triagem({ ...ref('a1'), ...pedido })
  const feito = (await chats.get('c1'))?.messages[1]?.actions?.[0] as ChatActionTriagemAgente
  return { result, feito }
}

describe('Adendo 2 (B1): o clique de criar a triagem não muda o agente que já existia', () => {
  it('(a) sem agente e sem tarefa: o agente nasce com o personagem trocado, num salvamento só', async () => {
    const { service, saves, triagem } = automacoesReais([])
    const { result, feito } = await cliqueDeCriar(triagem, { personagem: 'juridico' })
    expect(result.ok).toBe(true)
    expect(saves).toHaveLength(1)
    const { agents } = await service.listAgents()
    expect(agents).toHaveLength(1)
    expect(agents[0]?.character).toBe('juridico')
    expect(feito).toMatchObject({ status: 'done', acao: 'criar', personagem: 'juridico', personagemSugerido: false })
  })

  it('(b) o "Triagem do WhatsApp" com o jabuti e sem tarefa: continua igual, a tarefa volta e o cartão mostra o jabuti', async () => {
    const existente: Agent = { ...TRIAGEM_TEMPLATE, character: 'juridico', tone: 'Seco e direto.', instructions: 'Minhas regras.', id: 'ag-velho', createdAt: ISO, updatedAt: ISO }
    const { service, saves, triagem } = automacoesReais([existente])
    const { result, feito } = await cliqueDeCriar(triagem, { personagem: 'triagem' })
    expect(result.ok).toBe(true)
    expect(saves).toEqual([])
    const { agents } = await service.listAgents()
    expect(agents).toEqual([existente])
    const situacao = await service.triagemSituacao()
    expect(situacao.agent?.id).toBe('ag-velho')
    expect(situacao.task).toMatchObject({ agentId: 'ag-velho', enabled: true })
    expect(feito).toMatchObject({ status: 'done', personagem: 'juridico', personagemSugerido: false })
  })

  it('(c) o agente existente sem personagem continua sem', async () => {
    const existente: Agent = { ...TRIAGEM_TEMPLATE, id: 'ag-velho', createdAt: ISO, updatedAt: ISO }
    const { service, saves, triagem } = automacoesReais([existente])
    const { result, feito } = await cliqueDeCriar(triagem)
    expect(result.ok).toBe(true)
    expect(saves).toEqual([])
    const { agents } = await service.listAgents()
    expect(agents).toEqual([existente])
    expect(agents[0]).not.toHaveProperty('character')
    expect(feito).toMatchObject({ status: 'done', personagem: null, personagemSugerido: false })
  })

  it('(d) `criarTriagemDoModelo` sem argumento (os chamadores antigos) cria com o tamanduá', async () => {
    const { service, saves } = automacoesReais([])
    const criado = await service.criarTriagemDoModelo()
    expect(criado.ok).toBe(true)
    expect(saves).toHaveLength(1)
    expect((await service.listAgents()).agents[0]?.character).toBe('triagem')
  })
})

describe('Adendo 2 (B2): "Sugerido pelo Assistente" só com o personagem sugerido', () => {
  it('personagemDoCartao: o mesmo sugerido fica sugerido; outro, nenhum ou o cartão sem sugestão, não', () => {
    expect(personagemDoCartao({ personagem: 'vendas', personagemSugerido: true }, 'vendas')).toEqual({ personagem: 'vendas', personagemSugerido: true })
    expect(personagemDoCartao({ personagem: 'vendas', personagemSugerido: true }, 'suporte')).toEqual({ personagem: 'suporte', personagemSugerido: false })
    expect(personagemDoCartao({ personagem: 'vendas', personagemSugerido: true }, null)).toEqual({ personagem: null, personagemSugerido: false })
    expect(personagemDoCartao({ personagem: 'atendente', personagemSugerido: false }, 'atendente')).toEqual({ personagem: 'atendente', personagemSugerido: false })
    expect(personagemDoCartao({}, 'atendente')).toEqual({ personagem: 'atendente', personagemSugerido: false })
  })

  it('atendimento: o clique que falha ou volta com "ja-atendida" guarda o trocado sem a sugestão', async () => {
    const pedro = { id: PEDRO, name: 'Pedro Alves', phone: null }
    const { store, actions, ready, cardOf } = setupAtendimento([criar({ id: 'a1', nome: 'Repetido' }), criar({ id: 'a2', nome: 'Novo', chat: pedro, bind: true })])
    await ready
    // Falha: o nome já existe no store.
    const outro = await store.saveAgent({ id: null, name: 'Repetido', instructions: 'r', tone: '', never: '', model: 'haiku' })
    if (!outro.ok) throw new Error('agente')
    expect((await actions.atendimento({ ...ref('a1'), personagem: 'suporte' })).ok).toBe(true)
    expect(await cardOf('a1')).toMatchObject({ status: 'failed', personagem: 'suporte', personagemSugerido: false })
    // "ja-atendida": a conversa ganhou um atendimento depois da proposta.
    const marcada = await store.saveBinding({ chatId: PEDRO, agentId: outro.agent.id, enabled: true, mode: 'draft', identify: false })
    if (!marcada.ok) throw new Error('vínculo')
    expect((await actions.atendimento({ ...ref('a2'), modo: 'draft', identificar: false, personagem: null })).ok).toBe(true)
    expect(await cardOf('a2')).toMatchObject({ status: 'proposed', avisos: ['ja-atendida'], personagem: null, personagemSugerido: false })
    // O mesmo sugerido continua sugerido.
    const mesmo = setupAtendimento([criar({ id: 'a3', nome: 'Terceiro' })])
    await mesmo.ready
    expect((await mesmo.actions.atendimento({ ...ref('a3'), personagem: 'vendas' })).ok).toBe(true)
    expect(await mesmo.cardOf('a3')).toMatchObject({ status: 'done', personagem: 'vendas', personagemSugerido: true })
  })

  it('triagem: o cartão feito com outro personagem perde a sugestão', async () => {
    const { triagem } = automacoesReais([])
    const [card] = (await cartaoDe(block({ tipo: 'triagem-agente', acao: 'criar', personagem: 'saude' }), resolver())).actions
    const chats = createFileChatStore({ dir })
    await chats.save(chatWith([card as ChatAction]))
    const actions = createChatActions({ store: chats, timeZone: () => SP, now: () => NOW, triagem })
    expect((await actions.triagem({ ...ref('a1'), personagem: 'pessoas' })).ok).toBe(true)
    expect((await chats.get('c1'))?.messages[1]?.actions?.[0]).toMatchObject({ status: 'done', personagem: 'pessoas', personagemSugerido: false })
  })
})
