// Contrato 154: as contas do cartão "Criar agente de atendimento" (CA4 e CA5) e a ação do clique no store do chat (CA9):
// só os campos que o "Editar" mudou vão em `campos`, `bind` vai conforme a caixa e só com conversa, o nome repetido trava
// "Criar agente" até mudar de verdade, e o erro do canal volta como recusa. Canal falso. Contrato 192 (CA26): o pedido que
// marca a conversa leva `modo: 'draft'` e o "identificar" do cartão, e o store do chat os passa adiante.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ChatActionAtendimentoCriar } from '@shared/assistant'
import type { Chat } from '@shared/chat'
import { atendimentoCamposAlterados, atendimentoCardForm, atendimentoFormValido, atendimentoNomeBloqueado, atendimentoPedido } from '../../src/renderer/src/features/chat/atendimentoCard'
import { useChat } from '../../src/renderer/src/features/chat/chatStore'

const AT = '2026-11-23T15:00:00.000Z'
const CHAT_ID = '5511922220000@s.whatsapp.net'

const card = (patch: Partial<ChatActionAtendimentoCriar> = {}): ChatActionAtendimentoCriar => ({
  id: 'a1',
  kind: 'atendimento-agente-criar',
  status: 'proposed',
  result: null,
  nome: 'Acompanhamento Bruno',
  regras: 'Tratar só do andamento.\nPassar para mim quando pedir decisão.',
  tom: 'Informal',
  nunca: '',
  modelo: 'haiku',
  chat: { id: CHAT_ID, name: 'Bruno Lima', phone: '+55 11 92222-0000' },
  bind: true,
  avisos: [],
  atendidaPor: null,
  agentId: null,
  bound: false,
  modo: 'draft',
  identificar: false,
  aceiteRiscoEm: null,
  error: null,
  ...patch,
})

describe('cartão do agente de atendimento (contrato 154)', () => {
  it('CA4: sem edição, nada vai em campos; editado, só o que mudou', () => {
    const action = card()
    const form = atendimentoCardForm(action)
    expect(atendimentoCamposAlterados(action, form)).toBeUndefined()
    expect(atendimentoCamposAlterados(action, { ...form, regras: `${form.regras}\nSem promessas.`, modelo: 'sonnet' })).toEqual({ regras: `${form.regras}\nSem promessas.`, modelo: 'sonnet' })
    expect(atendimentoCamposAlterados(action, { ...form, tom: '' })).toEqual({ tom: '' })
  })

  it('CA4: o pedido leva bind conforme a caixa só com conversa; com o agente já criado, sem campos', () => {
    const action = card()
    const form = { ...atendimentoCardForm(action), nome: 'Outro nome' }
    // Contrato 192 (CA26): com `bind` verdadeiro, também o modo (Rascunho, até o 193) e o "identificar" do cartão.
    expect(atendimentoPedido(action, null, true)).toEqual({ bind: true, modo: 'draft', identificar: false })
    expect(atendimentoPedido(action, form, false)).toEqual({ campos: { nome: 'Outro nome' }, bind: false })
    expect(atendimentoPedido(card({ chat: null, bind: false }), form, true)).toEqual({ campos: { nome: 'Outro nome' } })
    expect(atendimentoPedido(card({ agentId: 'ag1', status: 'failed' }), form, true)).toEqual({ bind: true, modo: 'draft', identificar: false })
  })

  it('CA26: o pedido que marca a conversa leva modo Rascunho e o "identificar" do cartão; sem conversa, nenhum dos dois', () => {
    const action = card({ identificar: true, modo: 'auto' })
    const form = { ...atendimentoCardForm(action), regras: 'Outras regras' }
    expect(atendimentoPedido(action, form, true)).toEqual({ campos: { regras: 'Outras regras' }, bind: true, modo: 'draft', identificar: true })
    expect(atendimentoPedido(action, null, true)).toEqual({ bind: true, modo: 'draft', identificar: true })
    const semConversa = atendimentoPedido(card({ chat: null, bind: false, identificar: true }), null, true)
    expect(semConversa).toEqual({})
    expect('modo' in semConversa || 'identificar' in semConversa).toBe(false)
  })

  it('CA5: nome repetido trava até o nome mudar de verdade (caixa e espaços não contam)', () => {
    const action = card({ avisos: ['nome-existe'] })
    expect(atendimentoNomeBloqueado(action, action.nome)).toBe(true)
    expect(atendimentoNomeBloqueado(action, '  acompanhamento BRUNO ')).toBe(true)
    expect(atendimentoNomeBloqueado(action, 'Acompanhamento Bruno 2')).toBe(false)
    expect(atendimentoNomeBloqueado(card({ avisos: ['ja-atendida'] }), 'Acompanhamento Bruno')).toBe(false)
  })

  it('CA4: o "Editar" só cria com nome e regras', () => {
    const form = atendimentoCardForm(card())
    expect(atendimentoFormValido(form)).toBe(true)
    expect(atendimentoFormValido({ ...form, nome: '  ' })).toBe(false)
    expect(atendimentoFormValido({ ...form, regras: '' })).toBe(false)
  })
})

describe('store do chat: atendimentoAction (contrato 154, CA9)', () => {
  const invoke = vi.fn()
  const chat: Chat = { id: 'c1', meetingId: null, title: 'Agente', createdAt: AT, messages: [{ role: 'user', text: 'Crie um agente', at: AT }], scope: { kind: 'all' }, model: 'sonnet', thinkMore: false }
  const ref = { chatId: 'c1', index: 1, actionId: 'a1' }

  beforeEach(() => {
    invoke.mockReset()
    vi.stubGlobal('window', { __scribeApi: { invoke, send: vi.fn(), on: () => () => undefined } })
    useChat.setState({ chats: {} })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('chama o canal com o pedido e guarda a conversa devolvida', async () => {
    const saved: Chat = { ...chat, title: 'Gravada' }
    invoke.mockResolvedValue({ ok: true, chat: saved })
    const result = await useChat.getState().atendimentoAction(ref, { campos: { nome: 'Outro' }, bind: false })
    expect(result.ok).toBe(true)
    expect(invoke).toHaveBeenCalledWith('scribe:chat-action-atendimento', { ...ref, campos: { nome: 'Outro' }, bind: false })
    expect(useChat.getState().chats['c1']).toEqual(saved)
  })

  it('sem campos nem caixa, o pedido vai só com a referência (estrito no main)', async () => {
    invoke.mockResolvedValue({ ok: false, error: 'done' })
    expect(await useChat.getState().atendimentoAction(ref)).toEqual({ ok: false, error: 'done' })
    expect(invoke).toHaveBeenCalledWith('scribe:chat-action-atendimento', ref)
    expect(useChat.getState().chats['c1']).toBeUndefined()
  })

  it('contrato 192 (CA26): o modo e o "identificar" do pedido vão ao canal', async () => {
    invoke.mockResolvedValue({ ok: false, error: 'invalid' })
    await useChat.getState().atendimentoAction(ref, { bind: true, modo: 'draft', identificar: false })
    expect(invoke).toHaveBeenCalledWith('scribe:chat-action-atendimento', { ...ref, bind: true, modo: 'draft', identificar: false })
  })

  it('o canal recusado (app bloqueado) vira invalid', async () => {
    invoke.mockRejectedValue(new Error('locked'))
    expect(await useChat.getState().atendimentoAction(ref, { bind: true })).toEqual({ ok: false, error: 'invalid' })
  })
})
