// Contrato 154: as contas do cartão "Criar agente de atendimento" (CA4 e CA5) e a ação do clique no store do chat (CA9):
// só os campos que o "Editar" mudou vão em `campos`, `bind` vai conforme a caixa e só com conversa, o nome repetido trava
// "Criar agente" até mudar de verdade, e o erro do canal volta como recusa. Canal falso. Contrato 192 (CA26): o pedido que
// marca a conversa leva `modo: 'draft'` e o "identificar" do cartão, e o store do chat os passa adiante. Contrato 193
// (CA11): o pedido com o modo, o "Apresenta-se" e o aceite da tela nos dois cartões, as linhas "Hoje"/"Depois", o
// "Confirmar" travado e a linha das opções. Contrato 207 (CA2): a linha do ritmo e a das opções sem o atraso. Contrato 239
// (CA1 a CA5, CA10): "Retomar agora" no ligar pausado, o retomar, a pausa por resposta e o store do chat levando os dois.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ChatActionAtendimentoConversa, ChatActionAtendimentoCriar } from '@shared/assistant'
import { ATENDIMENTO_BINDING_DEFAULTS } from '@shared/atendimento'
import type { Chat } from '@shared/chat'
import { DEFAULT_SETTINGS } from '@shared/settings-defaults'
import { WHATSAPP_RITMO_DEFAULTS, type WhatsAppRitmoSettings } from '@shared/whatsapp-ritmo'
import {
  aceiteAposMudanca,
  ATENDIMENTO_OPCOES_PADRAO,
  atendimentoCamposAlterados,
  atendimentoCardForm,
  atendimentoConversaExtra,
  atendimentoConversaPedido,
  atendimentoFormValido,
  atendimentoNomeBloqueado,
  atendimentoPedido,
  comRetomarAgora,
  hojeDepoisTexto,
  opcoesTexto,
  pausaRespostaMinutos,
  podeConfirmar,
  ritmoLinha,
  type AtendimentoEscolha,
} from '../../src/renderer/src/features/chat/atendimentoCard'
import { useChat } from '../../src/renderer/src/features/chat/chatStore'
import { AtendimentoConversaCard } from '../../src/renderer/src/features/chat/AtendimentoCards'
import { useSettings } from '../../src/renderer/src/app/settingsStore'

vi.mock('zustand', async (original) => (await import('./zustand-ssr')).withCurrentState(await original()))

const AT = '2026-11-23T15:00:00.000Z'
/** Contrato 193: o bloco do Modo em Rascunho, sem "Apresenta-se" (o que a tela mostra por padrão). */
const RASCUNHO: AtendimentoEscolha = { modo: 'draft', identificar: false, aceite: false }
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
    expect(atendimentoPedido(action, null, true, RASCUNHO)).toEqual({ bind: true, modo: 'draft', identificar: false })
    expect(atendimentoPedido(action, form, false, RASCUNHO)).toEqual({ campos: { nome: 'Outro nome' }, bind: false })
    expect(atendimentoPedido(card({ chat: null, bind: false }), form, true, RASCUNHO)).toEqual({ campos: { nome: 'Outro nome' } })
    expect(atendimentoPedido(card({ agentId: 'ag1', status: 'failed' }), form, true, RASCUNHO)).toEqual({ bind: true, modo: 'draft', identificar: false })
  })

  it('CA26: o pedido que marca a conversa leva modo Rascunho e o "identificar" do cartão; sem conversa, nenhum dos dois', () => {
    const action = card({ identificar: true, modo: 'auto' })
    const form = { ...atendimentoCardForm(action), regras: 'Outras regras' }
    expect(atendimentoPedido(action, form, true, { ...RASCUNHO, identificar: true })).toEqual({ campos: { regras: 'Outras regras' }, bind: true, modo: 'draft', identificar: true })
    expect(atendimentoPedido(action, null, true, { ...RASCUNHO, identificar: true })).toEqual({ bind: true, modo: 'draft', identificar: true })
    const semConversa = atendimentoPedido(card({ chat: null, bind: false, identificar: true }), null, true, { ...RASCUNHO, identificar: true }) ?? { modo: 'draft' }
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

const BRUNO = { id: CHAT_ID, name: 'Bruno Lima', phone: '+55 11 92222-0000' }
const HOJE = { agentId: 'ag1', agentName: 'Acompanhamento Bruno', enabled: true, mode: 'draft' as const, identify: false, pausedUntil: null }
const conversa = (patch: Partial<ChatActionAtendimentoConversa> = {}): ChatActionAtendimentoConversa => ({
  id: 'a2',
  kind: 'atendimento-conversa',
  status: 'proposed',
  result: null,
  acao: 'ligar',
  chat: BRUNO,
  hoje: null,
  agente: { id: 'ag1', name: 'Acompanhamento Bruno' },
  modo: 'draft',
  identificar: false,
  pausarAte: null,
  opcoes: ATENDIMENTO_OPCOES_PADRAO,
  aceiteRiscoEm: null,
  error: null,
  ...patch,
})
const SOZINHO: AtendimentoEscolha = { modo: 'auto', identificar: false, aceite: false }
const ACEITO: AtendimentoEscolha = { modo: 'auto', identificar: false, aceite: true }

describe('contrato 193 (CA11): o pedido do cartão de criar', () => {
  it('Rascunho leva modo e "Apresenta-se" sem aceite; Responder sozinho só com a caixa e com aceiteRisco: true', () => {
    expect(atendimentoPedido(card(), null, true, { ...RASCUNHO, identificar: true })).toEqual({ bind: true, modo: 'draft', identificar: true })
    expect(atendimentoPedido(card(), null, true, ACEITO)).toEqual({ bind: true, modo: 'auto', identificar: false, aceiteRisco: true })
    // Sem a caixa, não há pedido para mandar ("Criar agente" desabilitado).
    expect(atendimentoPedido(card(), null, true, SOZINHO)).toBeNull()
    // A caixa marcada não vale em Rascunho: nunca `aceiteRisco` com Rascunho.
    expect(atendimentoPedido(card(), null, true, { ...RASCUNHO, aceite: true })).toEqual({ bind: true, modo: 'draft', identificar: false })
  })

  it('caixa da conversa desmarcada: só bind false (e campos, se houve edição), qualquer que seja o modo', () => {
    const form = { ...atendimentoCardForm(card()), tom: 'Formal' }
    expect(atendimentoPedido(card(), null, false, SOZINHO)).toEqual({ bind: false })
    expect(atendimentoPedido(card(), form, false, ACEITO)).toEqual({ campos: { tom: 'Formal' }, bind: false })
  })

  it('devolução: marcado e o clique falhou, a caixa volta desmarcada e não há pedido até marcar de novo', () => {
    const retry = card({ status: 'failed', agentId: 'ag1', modo: 'auto' })
    const aceite = aceiteAposMudanca({ status: 'proposed', bind: true }, { status: 'failed', bind: true }, true)
    expect(aceite).toBe(false)
    expect(atendimentoPedido(retry, null, true, { ...ACEITO, aceite })).toBeNull()
    // Marcado de novo depois da falha (sem outra mudança), vale.
    const remarcado = aceiteAposMudanca({ status: 'failed', bind: true }, { status: 'failed', bind: true }, true)
    expect(remarcado).toBe(true)
    expect(atendimentoPedido(retry, null, true, { ...ACEITO, aceite: remarcado })).toEqual({ bind: true, modo: 'auto', identificar: false, aceiteRisco: true })
  })

  it('devolução: desmarcar "Atender a conversa" zera o aceite; remarcar traz a caixa desmarcada', () => {
    const desmarcou = aceiteAposMudanca({ status: 'proposed', bind: true }, { status: 'proposed', bind: false }, true)
    expect(desmarcou).toBe(false)
    const remarcou = aceiteAposMudanca({ status: 'proposed', bind: false }, { status: 'proposed', bind: true }, desmarcou)
    expect(remarcou).toBe(false)
    expect(atendimentoPedido(card(), null, true, { ...ACEITO, aceite: remarcou })).toBeNull()
    // Sem mudança nenhuma, o aceite fica.
    expect(aceiteAposMudanca({ status: 'proposed', bind: true }, { status: 'proposed', bind: true }, true)).toBe(true)
  })

  it('nunca aceiteRisco: false, e aceiteRisco só com Responder sozinho', () => {
    for (const escolha of [RASCUNHO, SOZINHO, ACEITO, { ...RASCUNHO, aceite: true }]) {
      for (const bind of [true, false]) {
        const pedido = atendimentoPedido(card(), null, bind, escolha)
        expect(pedido === null || pedido.aceiteRisco === undefined || pedido.aceiteRisco === true).toBe(true)
        expect(pedido?.aceiteRisco === true ? pedido.modo === 'auto' : true).toBe(true)
      }
    }
  })
})

describe('contrato 193 (CA11): o cartão "Atendimento da conversa"', () => {
  it('ligar e trocar-* levam o modo da tela; pausar e desligar, só a referência', () => {
    for (const acao of ['ligar', 'trocar-agente', 'trocar-modo'] as const) {
      expect(atendimentoConversaPedido(conversa({ acao }), { ...RASCUNHO, identificar: true })).toEqual({ modo: 'draft', identificar: true })
      expect(atendimentoConversaPedido(conversa({ acao }), ACEITO)).toEqual({ modo: 'auto', identificar: false, aceiteRisco: true })
      expect(atendimentoConversaPedido(conversa({ acao }), SOZINHO)).toBeNull()
    }
    for (const acao of ['pausar', 'desligar'] as const) {
      expect(atendimentoConversaPedido(conversa({ acao }), ACEITO)).toEqual({})
      expect(atendimentoConversaPedido(conversa({ acao }), SOZINHO)).toEqual({})
    }
  })

  it('podeConfirmar: falso com error, em sozinho sem a caixa e quando o Depois fica igual ao Hoje', () => {
    expect(podeConfirmar(conversa(), RASCUNHO)).toBe(true)
    expect(podeConfirmar(conversa({ error: 'O agente citado não existe. Confira o nome em Automações › Atendimento.' }), RASCUNHO)).toBe(false)
    expect(podeConfirmar(conversa({ acao: 'trocar-modo', hoje: HOJE }), SOZINHO)).toBe(false)
    expect(podeConfirmar(conversa({ acao: 'trocar-modo', hoje: HOJE }), ACEITO)).toBe(true)
    // Trocar para o modo de hoje: nada muda.
    expect(podeConfirmar(conversa({ acao: 'trocar-modo', hoje: HOJE }), RASCUNHO)).toBe(false)
    // Só o "Apresenta-se" mudou: muda.
    expect(podeConfirmar(conversa({ acao: 'trocar-modo', hoje: HOJE }), { ...RASCUNHO, identificar: true })).toBe(true)
    expect(podeConfirmar(conversa({ acao: 'desligar', hoje: HOJE }), RASCUNHO)).toBe(true)
    expect(podeConfirmar(conversa({ acao: 'desligar', hoje: { ...HOJE, enabled: false } }), RASCUNHO)).toBe(false)
    expect(podeConfirmar(conversa({ acao: 'ligar', hoje: { ...HOJE, enabled: false } }), RASCUNHO)).toBe(true)
  })

  it('hojeDepoisTexto nas cinco ações, com e sem atendimento de hoje, com pausa', () => {
    const now = new Date(2026, 11, 9, 14, 0)
    const pausa = new Date(2026, 11, 9, 15, 40).toISOString()
    const ana = { id: 'ag2', name: 'Acompanhamento Ana' }
    expect(hojeDepoisTexto(conversa(), 'draft', now)).toEqual({ hoje: 'sem atendimento', depois: 'Acompanhamento Bruno · Rascunho · ligado' })
    expect(hojeDepoisTexto(conversa(), 'auto', now).depois).toBe('Acompanhamento Bruno · Responder sozinho · ligado')
    expect(hojeDepoisTexto(conversa({ hoje: { ...HOJE, enabled: false }, agente: ana }), 'draft', now)).toEqual({
      hoje: 'Acompanhamento Bruno · Rascunho · desligado',
      depois: 'Acompanhamento Ana · Rascunho · ligado',
    })
    expect(hojeDepoisTexto(conversa({ acao: 'trocar-agente', hoje: HOJE, agente: ana }), 'draft', now).depois).toBe('Acompanhamento Ana · Rascunho · ligado')
    expect(hojeDepoisTexto(conversa({ acao: 'trocar-modo', hoje: HOJE }), 'auto', now)).toEqual({
      hoje: 'Acompanhamento Bruno · Rascunho · ligado',
      depois: 'Acompanhamento Bruno · Responder sozinho · ligado',
    })
    expect(hojeDepoisTexto(conversa({ acao: 'pausar', hoje: HOJE, pausarAte: pausa }), 'draft', now).depois).toBe('Acompanhamento Bruno · Rascunho · pausado até 15:40')
    expect(hojeDepoisTexto(conversa({ acao: 'desligar', hoje: HOJE }), 'draft', now)).toEqual({ hoje: 'Acompanhamento Bruno · Rascunho · ligado', depois: 'Acompanhamento Bruno · desligado' })
    // Uma pausa que ainda vale aparece no "Hoje".
    expect(hojeDepoisTexto(conversa({ acao: 'desligar', hoje: { ...HOJE, pausedUntil: pausa } }), 'draft', now).hoje).toBe('Acompanhamento Bruno · Rascunho · ligado · pausado até 15:40')
    // Sem atendimento, as ações que precisam dele chegam com o erro do main; o "Depois" não inventa nada.
    expect(hojeDepoisTexto(conversa({ acao: 'desligar' }), 'draft', now)).toEqual({ hoje: 'sem atendimento', depois: 'sem atendimento' })
  })

  it('contrato 207: opcoesTexto sem o atraso, com a pausa em "min" (mockup 06); os padrões de ATENDIMENTO_BINDING_DEFAULTS', () => {
    expect(ATENDIMENTO_OPCOES_PADRAO.delayMinSeconds).toBe(ATENDIMENTO_BINDING_DEFAULTS.delayMinSeconds)
    expect(ATENDIMENTO_OPCOES_PADRAO.ritmo).toBe('padrao')
    expect(opcoesTexto(ATENDIMENTO_OPCOES_PADRAO)).toBe('Até 6 respostas por hora · pausa 60 min quando você responde')
    expect(opcoesTexto({ maxPerHour: 1, pauseOnMyReplyMinutes: 0 })).toBe('Até 1 resposta por hora · sem pausa quando você responde')
    expect(opcoesTexto({ maxPerHour: 12, pauseOnMyReplyMinutes: 1 })).toBe('Até 12 respostas por hora · pausa 1 min quando você responde')
  })
})

describe('contrato 239: "Retomar agora", retomar e "Pausar quando eu responder" no cartão da conversa', () => {
  const now = new Date(2026, 11, 9, 11, 0)
  const pausa = new Date(2026, 11, 9, 12, 13).toISOString()
  const PAUSADO = { ...HOJE, pausedUntil: pausa, pauseOnMyReplyMinutes: 60 }

  it('CA1: no ligar pausado, o "Depois" diz "sem pausa" com "Retomar agora" e "pausado até" sem; sem pausa, como antes', () => {
    const ligar = conversa({ hoje: PAUSADO, modo: 'auto', retomar: true })
    expect(hojeDepoisTexto(ligar, 'auto', now, true)).toEqual({
      hoje: 'Acompanhamento Bruno · Rascunho · ligado · pausado até 12:13',
      depois: 'Acompanhamento Bruno · Responder sozinho · ligado · sem pausa',
    })
    expect(hojeDepoisTexto(ligar, 'auto', now, false).depois).toBe('Acompanhamento Bruno · Responder sozinho · ligado · pausado até 12:13')
    expect(hojeDepoisTexto(conversa({ hoje: HOJE }), 'draft', now, true).depois).toBe('Acompanhamento Bruno · Rascunho · ligado')
    expect(comRetomarAgora(ligar)).toBe(true)
    expect(comRetomarAgora(conversa({ hoje: HOJE }))).toBe(false)
    expect(comRetomarAgora(conversa({ acao: 'desligar', hoje: PAUSADO }))).toBe(false)
  })

  it('CA2: o pedido do ligar pausado leva a caixa; sem pausa, não leva; podeConfirmar com tudo igual só com "Retomar agora"', () => {
    const ligar = conversa({ hoje: PAUSADO, retomar: true })
    const extra = atendimentoConversaExtra(ligar)
    expect(extra.retomar).toBe(true)
    expect(atendimentoConversaPedido(ligar, RASCUNHO, extra)).toEqual({ modo: 'draft', identificar: false, retomar: true })
    expect(atendimentoConversaPedido(ligar, RASCUNHO, { ...extra, retomar: false })).toEqual({ modo: 'draft', identificar: false, retomar: false })
    expect(atendimentoConversaPedido(ligar, RASCUNHO)).toEqual({ modo: 'draft', identificar: false, retomar: true })
    expect(atendimentoConversaPedido(ligar, SOZINHO, extra)).toBeNull()
    expect(atendimentoConversaPedido(conversa({ hoje: HOJE }), RASCUNHO, { ...extra, retomar: true })).toEqual({ modo: 'draft', identificar: false })
    // Tudo igual ao de hoje: só "Retomar agora" muda alguma coisa.
    expect(podeConfirmar(ligar, RASCUNHO, extra)).toBe(true)
    expect(podeConfirmar(ligar, RASCUNHO, { ...extra, retomar: false })).toBe(false)
  })

  it('CA3: retomar: "sem pausa" no "Depois", pedido só com a referência, "Confirmar" só com pausa e sem aviso', () => {
    const retomar = conversa({ acao: 'retomar', hoje: PAUSADO })
    expect(hojeDepoisTexto(retomar, 'draft', now).depois).toBe('Acompanhamento Bruno · Rascunho · ligado · sem pausa')
    expect(atendimentoConversaPedido(retomar, ACEITO, atendimentoConversaExtra(retomar))).toEqual({})
    expect(podeConfirmar(retomar, RASCUNHO, atendimentoConversaExtra(retomar))).toBe(true)
    expect(podeConfirmar(conversa({ acao: 'retomar', hoje: HOJE }), RASCUNHO)).toBe(false)
    expect(podeConfirmar(conversa({ acao: 'retomar', hoje: PAUSADO, error: 'Nada muda: a conversa não está pausada.' }), RASCUNHO)).toBe(false)
  })

  it('CA4/CA5: pausa-resposta: o estado inicial, os minutos com os limites do painel, o pedido e o "Confirmar"', () => {
    const naoPausar = conversa({ acao: 'pausa-resposta', hoje: { ...HOJE, pauseOnMyReplyMinutes: 60 }, pausaResposta: 0 })
    const inicial = atendimentoConversaExtra(naoPausar)
    // Proposto "Não pausar": o "Pausar" guarda os minutos de hoje.
    expect(inicial.pausa).toEqual({ pausar: false, minutos: '60' })
    expect(atendimentoConversaExtra(conversa({ acao: 'pausa-resposta', hoje: HOJE, pausaResposta: 30 })).pausa).toEqual({ pausar: true, minutos: '30' })
    // Cartão sem `pauseOnMyReplyMinutes` no "Hoje" (gravado antes): o de `opcoes`.
    expect(atendimentoConversaExtra(conversa({ acao: 'pausa-resposta', hoje: HOJE, opcoes: { ...ATENDIMENTO_OPCOES_PADRAO, pauseOnMyReplyMinutes: 15 }, pausaResposta: 0 })).pausa).toEqual({ pausar: false, minutos: '15' })
    expect(pausaRespostaMinutos({ pausar: false, minutos: 'x' })).toBe(0)
    expect(pausaRespostaMinutos({ pausar: true, minutos: ' 45 ' })).toBe(45)
    expect(pausaRespostaMinutos({ pausar: true, minutos: '0' })).toBe(0)
    expect(pausaRespostaMinutos({ pausar: true, minutos: '1440' })).toBe(1440)
    for (const minutos of ['1441', '-1', '1.5', '', 'trinta', '123456']) expect(pausaRespostaMinutos({ pausar: true, minutos }), minutos).toBeNull()
    expect(atendimentoConversaPedido(naoPausar, RASCUNHO, inicial)).toEqual({ pausaResposta: 0 })
    expect(atendimentoConversaPedido(naoPausar, RASCUNHO, { ...inicial, pausa: { pausar: true, minutos: '20' } })).toEqual({ pausaResposta: 20 })
    expect(atendimentoConversaPedido(naoPausar, RASCUNHO, { ...inicial, pausa: { pausar: true, minutos: '2000' } })).toBeNull()
    expect(atendimentoConversaPedido(naoPausar, RASCUNHO)).toEqual({ pausaResposta: 0 })
    expect(podeConfirmar(naoPausar, RASCUNHO, inicial)).toBe(true)
    // Os minutos de hoje (60) ou inválidos travam o "Confirmar".
    expect(podeConfirmar(naoPausar, RASCUNHO, { ...inicial, pausa: { pausar: true, minutos: '60' } })).toBe(false)
    expect(podeConfirmar(naoPausar, RASCUNHO, { ...inicial, pausa: { pausar: true, minutos: '2000' } })).toBe(false)
    expect(podeConfirmar(naoPausar, RASCUNHO, { ...inicial, pausa: { pausar: true, minutos: '30' } })).toBe(true)
    expect(hojeDepoisTexto(naoPausar, 'draft', now).hoje).toBe('Acompanhamento Bruno · Rascunho · ligado')
  })

  it('as ações de antes continuam iguais com o terceiro argumento', () => {
    for (const acao of ['pausar', 'desligar'] as const) expect(atendimentoConversaPedido(conversa({ acao, hoje: PAUSADO }), ACEITO, atendimentoConversaExtra(conversa({ acao })))).toEqual({})
    expect(atendimentoConversaPedido(conversa({ acao: 'trocar-modo', hoje: PAUSADO }), ACEITO, { retomar: true, pausa: { pausar: true, minutos: '60' } })).toEqual({ modo: 'auto', identificar: false, aceiteRisco: true })
    expect(podeConfirmar(conversa({ acao: 'trocar-modo', hoje: PAUSADO }), RASCUNHO, { retomar: true, pausa: { pausar: true, minutos: '60' } })).toBe(false)
  })
})

describe('contrato 207 (CA2): a linha do ritmo nos cartões', () => {
  const ritmo = (patch: Partial<WhatsAppRitmoSettings>): WhatsAppRitmoSettings => ({ ...WHATSAPP_RITMO_DEFAULTS, ...patch })
  const invoke = vi.fn()

  beforeEach(() => {
    invoke.mockReset()
    vi.stubGlobal('window', { __scribeApi: { invoke, send: vi.fn(), on: () => () => undefined } })
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    useSettings.setState({ settings: { ...DEFAULT_SETTINGS } })
  })

  /** O cartão "Atendimento da conversa" com as configurações do ritmo dadas, renderizado sem DOM. */
  const html = (action: ChatActionAtendimentoConversa, whatsappRitmo: WhatsAppRitmoSettings): string => {
    useSettings.setState({ settings: { ...DEFAULT_SETTINGS, whatsappRitmo }, loaded: true })
    return renderToStaticMarkup(createElement(MemoryRouter, null, createElement(AtendimentoConversaCard, { action, actionRef: { chatId: 'c1', index: 1, actionId: action.id } })))
  }
  const textoDe = (out: string, attr: string): string => (new RegExp(`<p[^>]*${attr}[^>]*>([\\s\\S]*?)</p>`).exec(out)?.[1] ?? '').replace(/<!-- -->/g, '').replace(/<[^>]+>/g, '')

  it('ritmoLinha: padrão com o ritmo das configurações e o link; próprio com o atraso da conversa, sem link', () => {
    expect(ritmoLinha(ATENDIMENTO_OPCOES_PADRAO, ritmo({ preset: 'natural', split: true }))).toEqual({ texto: 'Ritmo padrão: responde em 2 a 5 min, em mensagens curtas', link: true })
    expect(ritmoLinha(ATENDIMENTO_OPCOES_PADRAO, ritmo({ preset: 'rapido', split: false }))).toEqual({ texto: 'Ritmo padrão: responde em 20 s a 1 min', link: true })
    // Personalizado fora dos limites vale com os pisos de `ritmoEfetivo` (5 s).
    expect(ritmoLinha(ATENDIMENTO_OPCOES_PADRAO, ritmo({ preset: 'personalizado', minSeconds: 0, maxSeconds: 0, split: false })).texto).toBe('Ritmo padrão: responde em 5 s')
    expect(ritmoLinha({ ritmo: 'proprio', delayMinSeconds: 60, delayMaxSeconds: 180 }, ritmo({ split: true }))).toEqual({ texto: 'Ritmo desta conversa: responde em 1 a 3 min, em mensagens curtas', link: false })
  })

  it('CA2: no cartão, Rápido sem divisão com "Mudar o ritmo"; ritmo próprio 60/180 com divisão, sem o link; nada é chamado', () => {
    const padrao = html(conversa({ opcoes: { ...ATENDIMENTO_OPCOES_PADRAO, ritmo: 'padrao' } }), ritmo({ preset: 'rapido', split: false }))
    expect(textoDe(padrao, 'data-atendimento-card-ritmo')).toBe('Ritmo padrão: responde em 20 s a 1 min · Mudar o ritmo')
    expect(padrao).toContain('data-action="chat-action-atendimento-ritmo"')
    const proprio = html(conversa({ opcoes: { ...ATENDIMENTO_OPCOES_PADRAO, ritmo: 'proprio', delayMinSeconds: 60, delayMaxSeconds: 180 } }), ritmo({ preset: 'rapido', split: true }))
    expect(textoDe(proprio, 'data-atendimento-card-ritmo')).toBe('Ritmo desta conversa: responde em 1 a 3 min, em mensagens curtas')
    expect(proprio).not.toContain('data-action="chat-action-atendimento-ritmo"')
    expect(invoke).not.toHaveBeenCalled()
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

  it('contrato 193: o aceite vai ao canal só marcado', async () => {
    invoke.mockResolvedValue({ ok: false, error: 'invalid' })
    await useChat.getState().atendimentoAction(ref, { modo: 'auto', identificar: false, aceiteRisco: true })
    expect(invoke).toHaveBeenCalledWith('scribe:chat-action-atendimento', { ...ref, modo: 'auto', identificar: false, aceiteRisco: true })
  })

  it('contrato 239: "Retomar agora" e os minutos da pausa por resposta vão ao canal (o falso também)', async () => {
    invoke.mockResolvedValue({ ok: false, error: 'invalid' })
    await useChat.getState().atendimentoAction(ref, { modo: 'draft', identificar: false, retomar: false })
    expect(invoke).toHaveBeenLastCalledWith('scribe:chat-action-atendimento', { ...ref, modo: 'draft', identificar: false, retomar: false })
    await useChat.getState().atendimentoAction(ref, { pausaResposta: 0 })
    expect(invoke).toHaveBeenLastCalledWith('scribe:chat-action-atendimento', { ...ref, pausaResposta: 0 })
  })

  it('o canal recusado (app bloqueado) vira invalid', async () => {
    invoke.mockRejectedValue(new Error('locked'))
    expect(await useChat.getState().atendimentoAction(ref, { bind: true })).toEqual({ ok: false, error: 'invalid' })
  })
})
