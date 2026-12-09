// Contrato 193 (CA12, mockups 01, 02, 04, 05 e 06): os dois cartões de atendimento do Assistente renderizados com
// `react-dom/server` (sem DOM nos testes). O "Atendimento da conversa" em `ligar`, `trocar-modo` com "Responder sozinho",
// `desligar`, feito e com erro; o "Criar agente de atendimento" com "Responder sozinho": a caixa do risco nunca nasce
// marcada e o botão fica desabilitado sem ela. Nada de estilo inline.
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import type { ChatAction, ChatActionAtendimentoConversa, ChatActionAtendimentoCriar } from '../../src/shared/assistant'
import { ATENDIMENTO_BINDING_DEFAULTS } from '../../src/shared/atendimento'
import { ActionCards } from '../../src/renderer/src/features/chat/ActionCards'
import { ATENDIMENTO_OPCOES_PADRAO } from '../../src/renderer/src/features/chat/atendimentoCard'

const BRUNO = { id: '5511922220000@s.whatsapp.net', name: 'Bruno Lima', phone: '+55 11 92222-0000' }
const HOJE = { agentId: 'ag1', agentName: 'Acompanhamento Bruno', enabled: true, mode: 'draft' as const, identify: false, pausedUntil: null }
const OPCOES = `Responde depois de ${ATENDIMENTO_BINDING_DEFAULTS.delayMinSeconds / 60} a ${ATENDIMENTO_BINDING_DEFAULTS.delayMaxSeconds / 60} minutos · até ${ATENDIMENTO_BINDING_DEFAULTS.maxPerHour} respostas por hora · pausa ${ATENDIMENTO_BINDING_DEFAULTS.pauseOnMyReplyMinutes} minutos quando você responde`

const conversa = (patch: Partial<ChatActionAtendimentoConversa> = {}): ChatActionAtendimentoConversa => ({
  id: 'a1',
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

const criar = (patch: Partial<ChatActionAtendimentoCriar> = {}): ChatActionAtendimentoCriar => ({
  id: 'a2',
  kind: 'atendimento-agente-criar',
  status: 'proposed',
  result: null,
  nome: 'Acompanhamento Ana',
  regras: 'Tratar só do andamento.',
  tom: '',
  nunca: '',
  modelo: 'haiku',
  chat: { id: '5511911110000@s.whatsapp.net', name: 'Ana Souza', phone: '+55 11 91111-0000' },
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

const html = (action: ChatAction): string =>
  renderToStaticMarkup(
    <MemoryRouter>
      <ActionCards chatId="c1" index={1} actions={[action]} />
    </MemoryRouter>,
  )
/** O texto do cartão, sem as marcas (o que a pessoa lê). */
const texto = (out: string): string => out.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, '')
/** A tag de abertura do elemento com o atributo. */
const tag = (out: string, attr: string): string => new RegExp(`<[^>]*${attr}[^>]*>`).exec(out)?.[0] ?? ''

describe('renderer: o cartão "Atendimento da conversa" (contrato 193)', () => {
  it('ligar em Rascunho: título, Hoje, Modo, "Apresenta-se", a linha das opções, "Confirmar" e "Descartar", sem o aviso de risco', () => {
    const out = html(conversa())
    const lido = texto(out)
    expect(out).toContain('data-chat-action="atendimento-conversa"')
    expect(out).toContain('data-chat-action-status="proposed"')
    expect(lido).toContain('Ligar atendimento · Bruno Lima')
    expect(lido).toContain('+55 11 92222-0000')
    expect(lido).toContain('Hoje: sem atendimento')
    expect(lido).toContain('Depois: Acompanhamento Bruno · Rascunho · ligado')
    expect(lido).toContain('Rascunho para eu aprovar')
    expect(tag(out, 'data-atendimento-card-modo="draft"')).toContain('aria-pressed="true"')
    expect(lido).toContain('Apresenta-se como assistente')
    expect(out).toContain('data-atendimento-card-identificar="off"')
    expect(lido).toContain(OPCOES)
    expect(lido).toContain('Ajustar no painel da conversa')
    expect(tag(out, 'data-action="chat-action-atendimento-conversa"')).not.toContain('disabled=""')
    expect(lido).toContain('Confirmar')
    expect(lido).toContain('Descartar')
    expect(out).not.toContain('data-atendimento-card-risco')
    expect(out).not.toContain('style=')
  })

  it('trocar-modo com modo auto: o aviso, a caixa sem checked e "Confirmar" desabilitado', () => {
    const out = html(conversa({ acao: 'trocar-modo', hoje: HOJE, modo: 'auto' }))
    const lido = texto(out)
    expect(lido).toContain('Trocar modo · Bruno Lima')
    expect(lido).toContain('Hoje: Acompanhamento Bruno · Rascunho · ligado')
    expect(lido).toContain('Depois: Acompanhamento Bruno · Responder sozinho · ligado')
    expect(tag(out, 'data-atendimento-card-modo="auto"')).toContain('aria-pressed="true"')
    expect(lido).toContain('Antes de deixar um agente responder sozinho')
    expect(lido).toContain('O WhatsApp do app funciona com um cliente não oficial.')
    expect(lido).toContain('Para diminuir o risco, nesta conversa o agente:')
    expect(lido).toContain('espera de 2 a 5 minutos antes de responder;')
    expect(lido).toContain('mostra “digitando…” antes de enviar;')
    expect(lido).toContain('responde no máximo 6 vezes por hora.')
    expect(lido).toContain('Mesmo assim o risco continua.')
    expect(lido).toContain('Entendo o risco e quero que ele envie sozinho')
    const caixa = tag(out, 'data-atendimento-card-risco=')
    expect(caixa).toContain('type="checkbox"')
    expect(caixa).not.toContain('checked')
    expect(tag(out, 'data-action="chat-action-atendimento-conversa"')).toContain('disabled=""')
    expect(out).toContain('lucide-triangle-alert')
    expect(out).not.toContain('style=')
  })

  it('desligar: Hoje e Depois, sem Modo, sem aviso, sem caixa e sem "Apresenta-se"', () => {
    const out = html(conversa({ acao: 'desligar', hoje: HOJE }))
    const lido = texto(out)
    expect(lido).toContain('Desligar atendimento · Bruno Lima')
    expect(lido).toContain('Depois: Acompanhamento Bruno · desligado')
    expect(out).not.toContain('data-atendimento-card-modo')
    expect(out).not.toContain('data-atendimento-card-risco')
    expect(lido).not.toContain('Apresenta-se como assistente')
    expect(tag(out, 'data-action="chat-action-atendimento-conversa"')).not.toContain('disabled=""')
    expect(out).not.toContain('style=')
  })

  it('pausar: "Depois: … · pausado até hh:mm", sem Modo', () => {
    const ate = new Date(Date.now() + 2 * 3_600_000)
    const hhmm = `${String(ate.getHours()).padStart(2, '0')}:${String(ate.getMinutes()).padStart(2, '0')}`
    const out = html(conversa({ acao: 'pausar', hoje: HOJE, pausarAte: ate.toISOString() }))
    expect(texto(out)).toContain('Pausar atendimento · Bruno Lima')
    expect(texto(out)).toMatch(new RegExp(`Depois: Acompanhamento Bruno · Rascunho · pausado até (\\d\\d/\\d\\d )?${hhmm}`))
    expect(out).not.toContain('data-atendimento-card-modo')
  })

  it('feito: o resultado do main e "Abrir a conversa"', () => {
    const out = html(conversa({ acao: 'desligar', hoje: HOJE, status: 'done', result: 'Atendimento desligado.' }))
    const lido = texto(out)
    expect(lido).toContain('Atendimento desligado.')
    expect(out).toContain('data-action="chat-action-atendimento-open-chat"')
    expect(lido).toContain('Abrir a conversa')
    expect(out).not.toContain('data-action="chat-action-atendimento-conversa"')
    expect(out).not.toContain('style=')
  })

  it('com error: a frase e o "Confirmar" desabilitado', () => {
    const out = html(conversa({ agente: null, error: 'O agente citado não existe. Confira o nome em Automações › Atendimento.' }))
    expect(texto(out)).toContain('O agente citado não existe. Confira o nome em Automações › Atendimento.')
    expect(out).toContain('role="alert"')
    expect(tag(out, 'data-action="chat-action-atendimento-conversa"')).toContain('disabled=""')
    expect(out).not.toContain('style=')
  })
})

describe('renderer: o cartão "Criar agente de atendimento" com o Modo (contrato 193)', () => {
  it('Rascunho: o Modo, "Apresenta-se" e a linha das opções; sem a nota antiga e sem o aviso', () => {
    const out = html(criar())
    const lido = texto(out)
    expect(tag(out, 'data-atendimento-card-modo="draft"')).toContain('aria-pressed="true"')
    expect(lido).toContain('Apresenta-se como assistente')
    expect(lido).toContain(OPCOES)
    expect(lido).not.toContain('Responder sozinho se liga no painel da conversa')
    expect(out).not.toContain('data-atendimento-card-risco')
    expect(tag(out, 'data-action="chat-action-atendimento-create"')).not.toContain('disabled=""')
    expect(out).not.toContain('style=')
  })

  it('com conversa e modo auto: a caixa sem checked e "Criar agente" desabilitado', () => {
    const out = html(criar({ modo: 'auto', aceiteRiscoEm: '2026-12-09T12:00:00.000Z' }))
    const caixa = tag(out, 'data-atendimento-card-risco=')
    expect(caixa).toContain('type="checkbox"')
    expect(caixa).not.toContain('checked')
    expect(texto(out)).toContain('Entendo o risco e quero que ele envie sozinho')
    expect(tag(out, 'data-action="chat-action-atendimento-create"')).toContain('disabled=""')
    expect(out).not.toContain('style=')
  })

  it('caixa da conversa desmarcada: nada do Modo', () => {
    const out = html(criar({ bind: false, modo: 'auto' }))
    expect(out).not.toContain('data-atendimento-card-modo')
    expect(out).not.toContain('data-atendimento-card-risco')
    expect(texto(out)).not.toContain('Apresenta-se como assistente')
    expect(html(criar({ chat: null, bind: false }))).not.toContain('data-atendimento-card-modo')
  })

  it('feito em Responder sozinho: o resultado e o modo gravado, só leitura', () => {
    const out = html(criar({ status: 'done', result: 'Agente criado e conversa marcada em Responder sozinho.', agentId: 'ag9', bound: true, modo: 'auto', aceiteRiscoEm: '2026-12-09T12:00:00.000Z' }))
    const lido = texto(out)
    expect(lido).toContain('Agente criado e conversa marcada em Responder sozinho.')
    expect(lido).toContain('Conversa com Ana Souza (+55 11 91111-0000) · Responder sozinho')
    expect(out).not.toContain('data-atendimento-card-modo')
    expect(out).not.toContain('style=')
  })
})
