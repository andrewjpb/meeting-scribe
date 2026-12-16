// Contrato 193 (CA12, mockups 01, 02, 04, 05 e 06): os dois cartões de atendimento do Assistente renderizados com
// `react-dom/server` (sem DOM nos testes). O "Atendimento da conversa" em `ligar`, `trocar-modo` com "Responder sozinho",
// `desligar`, feito e com erro; o "Criar agente de atendimento" com "Responder sozinho": a caixa do risco nunca nasce
// marcada e o botão fica desabilitado sem ela. Nada de estilo inline. Contrato 207 (CA1, CA3, CA4, CA5, mockup 06): a
// linha do ritmo com "Mudar o ritmo" (o clique é o `href` do link levado a um roteador em memória, como o `Link` faz no
// app), a linha das opções sem o atraso, nenhum controle de ritmo no cartão e a caixa do risco com o ritmo que vale.
// Contrato 239 (CA9, quadros 04, 05 e 06 de `assistente-edita-atendimento`): a nota da pausa com "Retomar agora" no ligar,
// o retomar com a frase fixa e a pausa por resposta com "Pausar | Não pausar" e os minutos.
import { renderToStaticMarkup } from 'react-dom/server'
import { createMemoryRouter, MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ChatAction, ChatActionAtendimentoConversa, ChatActionAtendimentoCriar } from '../../src/shared/assistant'
import { ATENDIMENTO_BINDING_DEFAULTS } from '../../src/shared/atendimento'
import { DEFAULT_SETTINGS } from '../../src/shared/settings-defaults'
import type { WhatsAppRitmoSettings } from '../../src/shared/whatsapp-ritmo'
import { useSettings } from '../../src/renderer/src/app/settingsStore'
import { ActionCards } from '../../src/renderer/src/features/chat/ActionCards'
import { ATENDIMENTO_OPCOES_PADRAO, atendimentoPedido } from '../../src/renderer/src/features/chat/atendimentoCard'

vi.mock('zustand', async (original) => (await import('./zustand-ssr')).withCurrentState(await original()))

const BRUNO = { id: '5511922220000@s.whatsapp.net', name: 'Bruno Lima', phone: '+55 11 92222-0000' }
const HOJE = { agentId: 'ag1', agentName: 'Acompanhamento Bruno', enabled: true, mode: 'draft' as const, identify: false, pausedUntil: null }
// Contrato 207: a linha das opções sem o atraso (mockup 06).
const OPCOES = `Até ${ATENDIMENTO_BINDING_DEFAULTS.maxPerHour} respostas por hora · pausa ${ATENDIMENTO_BINDING_DEFAULTS.pauseOnMyReplyMinutes} min quando você responde`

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

describe('renderer: retomar e a pausa por resposta no cartão da conversa (contrato 239, quadros 04, 05 e 06)', () => {
  const ate = new Date(Date.now() + 3_600_000)
  const hhmm = `${String(ate.getHours()).padStart(2, '0')}:${String(ate.getMinutes()).padStart(2, '0')}`
  const PAUSADO = { ...HOJE, mode: 'auto' as const, pausedUntil: ate.toISOString(), pauseOnMyReplyMinutes: 60 }

  it('quadro 04: ligar pausado: a nota da pausa, "Retomar agora" marcado, a frase, "Depois" sem pausa, antes do Modo', () => {
    const out = html(conversa({ hoje: PAUSADO, modo: 'auto', retomar: true }))
    const lido = texto(out)
    expect(lido).toContain('Ligar atendimento · Bruno Lima')
    expect(lido).toMatch(new RegExp(`Hoje: Acompanhamento Bruno · Responder sozinho · ligado · pausado até (\\d\\d/\\d\\d )?${hhmm}`))
    expect(lido).toContain('Depois: Acompanhamento Bruno · Responder sozinho · ligado · sem pausa')
    expect(out).toContain('data-atendimento-conversa-pausa="true"')
    expect(lido).toMatch(new RegExp(`Pausado até (\\d\\d/\\d\\d )?${hhmm} porque você respondeu\\.`))
    const caixa = tag(out, 'data-atendimento-conversa-retomar')
    expect(caixa).toContain('type="checkbox"')
    expect(caixa).toContain('checked=""')
    expect(lido).toContain('Retomar agora')
    expect(lido).toContain('Retomar não envia nada e não responde o que chegou durante a pausa.')
    expect(out).toContain('lucide-pause')
    // A ordem do quadro: "Hoje"/"Depois", a nota, o Modo, o aviso do risco.
    expect(out.indexOf('data-atendimento-depois')).toBeLessThan(out.indexOf('data-atendimento-conversa-pausa'))
    expect(out.indexOf('data-atendimento-conversa-pausa')).toBeLessThan(out.indexOf('data-atendimento-card-modo-campos'))
    // O aceite do risco continua nascendo desmarcado.
    expect(tag(out, 'data-atendimento-card-risco=')).not.toContain('checked')
    expect(out).not.toContain('style=')
  })

  it('quadro 04: a caixa desmarcada no cartão gravado diz "pausado até" no "Depois"; sem pausa, nada da nota', () => {
    const desmarcado = texto(html(conversa({ hoje: PAUSADO, retomar: false })))
    expect(desmarcado).toMatch(new RegExp(`Depois: Acompanhamento Bruno · Rascunho · ligado · pausado até (\\d\\d/\\d\\d )?${hhmm}`))
    expect(tag(html(conversa({ hoje: PAUSADO, retomar: false })), 'data-atendimento-conversa-retomar')).not.toContain('checked')
    const livre = html(conversa({ hoje: { ...HOJE, enabled: false }, retomar: false }))
    expect(livre).not.toContain('data-atendimento-conversa-pausa')
    expect(livre).not.toContain('data-atendimento-conversa-retomar')
  })

  it('quadro 04: feito, o resultado que diz a pausa', () => {
    const out = html(conversa({ hoje: PAUSADO, retomar: true, status: 'done', result: 'Ligado em Responder sozinho, sem pausa.' }))
    expect(texto(out)).toContain('Ligado em Responder sozinho, sem pausa.')
    expect(out).toContain('data-action="chat-action-atendimento-open-chat"')
    expect(out).not.toContain('data-atendimento-conversa-pausa')
  })

  it('quadro 05: retomar: título, "Hoje" pausado, "Depois" sem pausa, a frase com o ícone de informação, sem Modo nem aviso', () => {
    const out = html(conversa({ acao: 'retomar', hoje: PAUSADO }))
    const lido = texto(out)
    expect(lido).toContain('Retomar atendimento · Bruno Lima')
    expect(lido).toContain('Depois: Acompanhamento Bruno · Responder sozinho · ligado · sem pausa')
    expect(out).toContain('data-atendimento-conversa-retomar-frase')
    expect(lido).toContain('Retomar não envia nada e não responde o que chegou durante a pausa.')
    expect(out).toContain('lucide-info')
    expect(out).not.toContain('data-atendimento-card-modo')
    expect(out).not.toContain('data-atendimento-card-risco')
    expect(out).not.toContain('data-atendimento-conversa-retomar=')
    expect(tag(out, 'data-action="chat-action-atendimento-conversa"')).not.toContain('disabled=""')
    expect(texto(html(conversa({ acao: 'retomar', hoje: PAUSADO, status: 'done', result: 'Atendimento retomado.' })))).toContain('Atendimento retomado.')
    // Sem pausa, o aviso e o "Confirmar" desabilitado.
    const nada = html(conversa({ acao: 'retomar', hoje: HOJE, error: 'Nada muda: a conversa não está pausada.' }))
    expect(texto(nada)).toContain('Nada muda: a conversa não está pausada.')
    expect(tag(nada, 'data-action="chat-action-atendimento-conversa"')).toContain('disabled=""')
    expect(out).not.toContain('style=')
  })

  it('quadro 06: pausa-resposta: "Ajustar a pausa", o agente só leitura, "60 min → Não pausar" e o segmentado, sem minutos', () => {
    const out = html(conversa({ acao: 'pausa-resposta', hoje: { ...HOJE, mode: 'auto', pauseOnMyReplyMinutes: 60 }, pausaResposta: 0 }))
    const lido = texto(out)
    expect(lido).toContain('Ajustar a pausa · Bruno Lima')
    expect(lido).toContain('Acompanhamento Bruno · Responder sozinho · ligado')
    expect(lido).not.toContain('Hoje:')
    expect(lido).not.toContain('Depois:')
    expect(lido).toContain('Pausar quando eu responder')
    expect(lido).toContain('60 minNão pausar')
    expect(out).toContain('lucide-arrow-right')
    expect(out).toContain('data-atendimento-conversa-pausa-resposta="nao-pausar"')
    expect(tag(out, 'data-atendimento-conversa-pausa-resposta-opcao="nao-pausar"')).toContain('aria-pressed="true"')
    expect(tag(out, 'data-atendimento-conversa-pausa-resposta-opcao="pausar"')).toContain('aria-pressed="false"')
    expect(out).not.toContain('data-atendimento-conversa-pausa-minutos')
    expect(out).not.toContain('data-atendimento-card-modo')
    expect(tag(out, 'data-action="chat-action-atendimento-conversa"')).not.toContain('disabled=""')
    expect(out).not.toContain('style=')
  })

  it('quadro 06: em "Pausar", o campo de minutos do painel; feito, o antes e o depois e o resultado', () => {
    const out = html(conversa({ acao: 'pausa-resposta', hoje: { ...HOJE, pauseOnMyReplyMinutes: 0 }, pausaResposta: 30 }))
    expect(texto(out)).toContain('Não pausar30 min')
    expect(out).toContain('data-atendimento-conversa-pausa-resposta="pausar"')
    const minutos = tag(out, 'data-atendimento-conversa-pausa-minutos')
    expect(minutos).toContain('value="30"')
    expect(minutos).toContain('inputMode="numeric"')
    expect(texto(out)).toContain('minutos')
    const feito = html(conversa({ acao: 'pausa-resposta', hoje: { ...HOJE, pauseOnMyReplyMinutes: 60 }, pausaResposta: 0, status: 'done', result: 'Não pausa mais quando você responde.' }))
    const lido = texto(feito)
    expect(lido).toContain('Pausar quando eu responder')
    expect(lido).toContain('60 minNão pausar')
    expect(lido).toContain('Não pausa mais quando você responde.')
    expect(feito).not.toContain('data-atendimento-conversa-pausa-resposta-opcao')
    expect(feito).not.toContain('data-action="chat-action-atendimento-conversa"')
    expect(feito).not.toContain('style=')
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

describe('renderer: o ritmo nos cartões do Assistente (contrato 207)', () => {
  const invoke = vi.fn()
  const ritmo = (patch: Partial<WhatsAppRitmoSettings>): void =>
    useSettings.setState({ settings: { ...DEFAULT_SETTINGS, whatsappRitmo: { ...DEFAULT_SETTINGS.whatsappRitmo, ...patch } }, loaded: true })
  /** O texto do `<p>` com o atributo. */
  const textoDe = (out: string, attr: string): string => texto(new RegExp(`<p[^>]*${attr}[^>]*>([\\s\\S]*?)</p>`).exec(out)?.[1] ?? '')
  /** Os `li` da lista do risco do cartão, em ordem. */
  const riscoLis = (out: string): string[] => {
    const lista = /<ul[^>]*data-atendimento-card-risco-lista[^>]*>([\s\S]*?)<\/ul>/.exec(out)?.[1] ?? ''
    return [...lista.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map((m) => texto(m[1] ?? ''))
  }
  /** "Criar agente de atendimento" com a conversa marcada e "Responder sozinho" (mockup 06). */
  const sozinho = (): ChatActionAtendimentoCriar =>
    criar({ nome: 'Vendas da loja', chat: { id: '5519981234567@s.whatsapp.net', name: 'Marina Alves', phone: '+55 19 98123-4567' }, modo: 'auto' })

  beforeEach(() => {
    invoke.mockReset()
    vi.stubGlobal('window', { __scribeApi: { invoke, send: vi.fn(), on: () => () => undefined } })
    ritmo({ preset: 'natural', markRead: true, split: true })
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    useSettings.setState({ settings: { ...DEFAULT_SETTINGS } })
  })

  it('CA1: a linha do ritmo padrão com "Mudar o ritmo", antes da linha das opções com "Ajustar no painel da conversa"', () => {
    const out = html(sozinho())
    expect(textoDe(out, 'data-atendimento-card-ritmo')).toBe('Ritmo padrão: responde em 2 a 5 min, em mensagens curtas · Mudar o ritmo')
    expect(textoDe(out, 'data-atendimento-card-opcoes')).toBe('Até 6 respostas por hora · pausa 60 min quando você responde · Ajustar no painel da conversa')
    expect(out.indexOf('data-atendimento-card-ritmo')).toBeGreaterThan(-1)
    expect(out.indexOf('data-atendimento-card-ritmo')).toBeLessThan(out.indexOf('data-atendimento-card-opcoes'))
    expect(out).toContain('data-action="chat-action-atendimento-ajustar"')
    expect(out).not.toContain('style=')
  })

  it('CA3: "Mudar o ritmo" leva a Configurações › Contas, na seção do ritmo, sem gravar nada', async () => {
    const out = html(sozinho())
    const link = tag(out, 'data-action="chat-action-atendimento-ritmo"')
    expect(link.startsWith('<a ')).toBe(true)
    const href = /href="([^"]*)"/.exec(link)?.[1] ?? ''
    const router = createMemoryRouter([{ path: '*', element: null }], { initialEntries: ['/assistente'] })
    await router.navigate(href)
    expect(`${router.state.location.pathname}${router.state.location.hash}`).toBe('/configuracoes/contas#ritmo-whatsapp')
    router.dispose()
    expect(invoke.mock.calls).toEqual([])
  })

  it('CA4: nenhum controle de ritmo no cartão, e o pedido do "Criar agente" não leva ritmo (vale o padrão)', () => {
    for (const out of [html(sozinho()), html(conversa({ modo: 'auto' }))]) {
      expect(out).not.toContain('<select')
      // Os únicos campos do cartão: a caixa da conversa (só no de criar) e a do aceite do risco.
      const campos = [...out.matchAll(/<input[^>]*>/g)].map((m) => /data-atendimento-card-[\w-]+/.exec(m[0])?.[0] ?? m[0])
      expect(campos.length).toBeGreaterThan(0)
      expect(campos.every((campo) => campo === 'data-atendimento-card-bind' || campo === 'data-atendimento-card-risco')).toBe(true)
      expect(out).not.toMatch(/<input[^>]*data-atendimento-card-(ritmo|atraso|delay|lida|dividir|split|limite|silencio)/)
      expect(out).not.toMatch(/data-action="[^"]*(atraso|delay|lida|dividir|split|silencio)[^"]*"/)
    }
    // O cartão mostra as opções de um atendimento novo (ritmo padrão); o pedido só leva o modo e o aceite, e o main grava
    // os padrões de `ATENDIMENTO_BINDING_DEFAULTS`.
    expect(ATENDIMENTO_OPCOES_PADRAO).toEqual({
      ritmo: 'padrao',
      delayMinSeconds: ATENDIMENTO_BINDING_DEFAULTS.delayMinSeconds,
      delayMaxSeconds: ATENDIMENTO_BINDING_DEFAULTS.delayMaxSeconds,
      typing: ATENDIMENTO_BINDING_DEFAULTS.typing,
      maxPerHour: ATENDIMENTO_BINDING_DEFAULTS.maxPerHour,
      pauseOnMyReplyMinutes: ATENDIMENTO_BINDING_DEFAULTS.pauseOnMyReplyMinutes,
    })
    expect(atendimentoPedido(sozinho(), null, true, { modo: 'auto', identificar: false, aceite: true })).toEqual({ bind: true, modo: 'auto', identificar: false, aceiteRisco: true })
    expect(invoke).not.toHaveBeenCalled()
  })

  it('CA5: a caixa do risco com as cinco linhas do ritmo padrão e, com ritmo próprio 45/180, a espera da conversa', () => {
    expect(riscoLis(html(sozinho()))).toEqual([
      'espera de 2 a 5 minutos antes de responder;',
      'marca como lida e “lê” por alguns segundos;',
      'mostra “digitando…” antes de enviar;',
      'manda respostas longas em até 3 mensagens curtas;',
      'responde no máximo 6 vezes por hora.',
    ])
    const proprio = html(conversa({ modo: 'auto', opcoes: { ...ATENDIMENTO_OPCOES_PADRAO, ritmo: 'proprio', delayMinSeconds: 45, delayMaxSeconds: 180 } }))
    expect(riscoLis(proprio)[0]).toBe('espera de 45 segundos a 3 minutos antes de responder;')
    expect(textoDe(proprio, 'data-atendimento-card-ritmo')).toBe('Ritmo desta conversa: responde em 45 s a 3 min, em mensagens curtas')
    // Lida e divisão desligadas nas configurações saem da lista.
    ritmo({ markRead: false, split: false })
    expect(riscoLis(html(sozinho()))).toEqual(['espera de 2 a 5 minutos antes de responder;', 'mostra “digitando…” antes de enviar;', 'responde no máximo 6 vezes por hora.'])
  })
})
