// Contrato 206 (CA1, CA2, CA3, CA6 na tela, CA7, CA8, CA9): o painel da conversa com "Usar o ritmo padrão" (mockups 04 e
// 05). Renderizado com `react-dom/server`, sem DOM: o clique no "Mudar o ritmo padrão" é o `href` do link levado a um
// roteador em memória, como o `Link` faz no app. Contrato 235: os testes do histórico com uma linha por ação (os motivos
// do 206 e a resposta dividida do 220) saíram com a tabela; o histórico novo está em `atendimento-historico.test.tsx`.
import { renderToStaticMarkup } from 'react-dom/server'
import { createMemoryRouter, MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ATENDIMENTO_BINDING_DEFAULTS, type AtendimentoBinding, type AtendimentoState } from '../../src/shared/atendimento'
import { DEFAULT_SETTINGS } from '../../src/shared/settings-defaults'
import type { WhatsAppRitmoSettings } from '../../src/shared/whatsapp-ritmo'
import type { WhatsAppChat } from '../../src/shared/whatsapp'
import { useSettings } from '../../src/renderer/src/app/settingsStore'
import { AtendimentoPanel } from '../../src/renderer/src/features/atendimento/AtendimentoPanel'
import { useAtendimento } from '../../src/renderer/src/features/atendimento/atendimentoStore'
import { untilLabel } from '../../src/renderer/src/features/atendimento/status'
import panelSource from '../../src/renderer/src/features/atendimento/AtendimentoPanel.tsx?raw'
import statusSource from '../../src/renderer/src/features/atendimento/status.ts?raw'

vi.mock('zustand', async (original) => (await import('./zustand-ssr')).withCurrentState(await original()))

const ANA = '5511911110000@s.whatsapp.net'
const CHAT = { id: ANA, name: 'Ana Souza', kind: 'person', unread: 0, lastMessage: null } as unknown as WhatsAppChat
const AT = '2026-12-09T10:00:00.000Z'

const binding = (patch: Partial<AtendimentoBinding> = {}): AtendimentoBinding => ({ ...ATENDIMENTO_BINDING_DEFAULTS, chatId: ANA, agentId: 'ag-1', mode: 'auto', updatedAt: AT, ...patch })
const stateWith = (bindings: AtendimentoBinding[]): AtendimentoState => ({
  agents: [{ id: 'ag-1', name: 'Bia', instructions: 'Regras', tone: '', never: '', model: 'haiku', createdAt: AT, updatedAt: AT }],
  bindings,
  pausedAll: false,
  riskAcceptedAt: AT,
})
const ritmo = (patch: Partial<WhatsAppRitmoSettings>): void => useSettings.setState({ settings: { ...DEFAULT_SETTINGS, whatsappRitmo: { ...DEFAULT_SETTINGS.whatsappRitmo, ...patch } } })

const html = (): string =>
  renderToStaticMarkup(
    <MemoryRouter>
      <AtendimentoPanel chat={CHAT} log={[]} onClose={() => undefined} />
    </MemoryRouter>,
  )
/** O texto que a pessoa lê, sem as marcas. */
const texto = (out: string): string => out.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, '')
/** A tag de abertura do elemento com o atributo. */
const tag = (out: string, attr: string): string => new RegExp(`<[^>]*${attr}[^>]*>`).exec(out)?.[0] ?? ''
/** O texto do elemento (sem filhos do mesmo nome) que tem o atributo. */
const textoDe = (out: string, el: string, attr: string): string => texto(new RegExp(`<${el}[^>]*${attr}[^>]*>([\\s\\S]*?)</${el}>`).exec(out)?.[1] ?? '')
const valor = (out: string, attr: string): string => /value="([^"]*)"/.exec(tag(out, attr))?.[1] ?? ''
/** A opção marcada do `<select>` com o atributo. */
const unidade = (out: string, attr: string): string => new RegExp(`<select[^>]*${attr}[^>]*>[\\s\\S]*?<option value="(\\w+)" selected=""`).exec(out)?.[1] ?? ''

const DICA = 'Sorteado a cada resposta. De 5 segundos a 120 minutos; iguais, o atraso é fixo.'
const NOTA = 'Marcar como lida, mensagens curtas, limites gerais e horário de silêncio vêm de Configurações › Contas › WhatsApp.'

const invoke = vi.fn()

beforeEach(() => {
  invoke.mockReset()
  vi.stubGlobal('window', { __scribeApi: { invoke, on: () => () => undefined } })
  useSettings.setState({ settings: { ...DEFAULT_SETTINGS }, loaded: true })
  useAtendimento.setState({ loaded: true, failure: null, state: stateWith([]), runtime: {}, log: [], logChatId: null, resuming: null })
})
afterEach(() => vi.unstubAllGlobals())

describe('painel da conversa: o ritmo (contrato 206)', () => {
  it('CA1: conversa sem atendimento nasce com "Usar o ritmo padrão" ligado, a linha do padrão e sem os campos do atraso', () => {
    const out = html()
    const row = /<div[^>]*data-atendimento-ritmo-padrao="on"[\s\S]*?<\/button>/.exec(out)?.[0] ?? ''
    expect(row).toContain('aria-checked="true"')
    expect(row).toContain('data-action="atendimento-binding-ritmo"')
    expect(out).toContain('data-atendimento-ritmo-padrao-linha')
    expect(out).not.toContain('data-atendimento-delay-min')
    expect(out).not.toContain('data-atendimento-ritmo-nota')
  })

  it('CA2: a linha do padrão (Natural com mensagens curtas; Rápido sem) e o link para a seção do ritmo nas Configurações', async () => {
    useAtendimento.setState({ state: stateWith([binding({ ritmo: 'padrao' })]) })
    ritmo({ preset: 'natural', split: true })
    const natural = html()
    expect(textoDe(natural, 'p', 'data-atendimento-ritmo-padrao-linha')).toBe('Natural: responde em 2 a 5 min, em mensagens curtas')
    const link = tag(natural, 'data-action="atendimento-ritmo-configuracoes"')
    expect(textoDe(natural, 'a', 'data-action="atendimento-ritmo-configuracoes"')).toBe('Mudar o ritmo padrão')
    ritmo({ preset: 'rapido', split: false })
    expect(textoDe(html(), 'p', 'data-atendimento-ritmo-padrao-linha')).toBe('Rápido: responde em 20 s a 1 min')
    // O clique no link: o destino dele num roteador em memória.
    const href = /href="([^"]*)"/.exec(link)?.[1] ?? ''
    const router = createMemoryRouter([{ path: '*', element: null }], { initialEntries: ['/whatsapp'] })
    await router.navigate(href)
    expect(`${router.state.location.pathname}${router.state.location.hash}`).toBe('/configuracoes/contas#ritmo-whatsapp')
    router.dispose()
  })

  it('CA3: ritmo próprio 60/180 s: desligado, 1 e 3 em minutos, a dica e a nota, e a ordem do mockup 05', () => {
    useAtendimento.setState({ state: stateWith([binding({ ritmo: 'proprio', delayMinSeconds: 60, delayMaxSeconds: 180 })]) })
    const out = html()
    expect(tag(out, 'data-atendimento-ritmo-padrao="off"')).not.toBe('')
    expect(/<div[^>]*data-atendimento-ritmo-padrao="off"[\s\S]*?<\/button>/.exec(out)?.[0]).toContain('aria-checked="false"')
    expect(out).not.toContain('data-atendimento-ritmo-padrao-linha')
    expect(valor(out, 'data-atendimento-delay-min="true"')).toBe('1')
    expect(valor(out, 'data-atendimento-delay-max="true"')).toBe('3')
    expect(unidade(out, 'data-atendimento-delay-min-unit')).toBe('minutos')
    expect(unidade(out, 'data-atendimento-delay-max-unit')).toBe('minutos')
    const lido = texto(out)
    expect(lido).toContain(DICA)
    expect(textoDe(out, 'p', 'data-atendimento-ritmo-nota')).toBe(NOTA)
    const ordem = [out.indexOf('data-atendimento-ritmo="true"'), lido.indexOf('Limite de respostas por hora'), lido.indexOf('Pausar quando eu responder'), lido.indexOf(NOTA), lido.indexOf('Mostrar “digitando…” antes de enviar')]
    expect(ordem.every((pos) => pos >= 0)).toBe(true)
    // O bloco do ritmo vem antes de tudo no HTML; os outros, em ordem no texto.
    expect(out.indexOf('data-atendimento-ritmo="true"')).toBeLessThan(out.indexOf('data-atendimento-max-per-hour'))
    expect(ordem.slice(1)).toEqual([...ordem.slice(1)].sort((a, b) => a - b))
    expect(out.indexOf('data-atendimento-pause')).toBeLessThan(out.indexOf('data-action="atendimento-binding-typing"'))
    // 45 s fica em segundos.
    useAtendimento.setState({ state: stateWith([binding({ ritmo: 'proprio', delayMinSeconds: 45, delayMaxSeconds: 180 })]) })
    const misto = html()
    expect(valor(misto, 'data-atendimento-delay-min="true"')).toBe('45')
    expect(unidade(misto, 'data-atendimento-delay-min-unit')).toBe('segundos')
    expect(unidade(misto, 'data-atendimento-delay-max-unit')).toBe('minutos')
  })

  it('CA1/CA3: com o ritmo padrão, "Limite" e "Pausar" continuam, no fim do formulário (mockup 04), sem a nota', () => {
    const out = html()
    const lido = texto(out)
    expect(out).toContain('data-atendimento-max-per-hour')
    expect(out).toContain('data-atendimento-pause')
    expect(lido.indexOf('Horário de atendimento')).toBeLessThan(lido.indexOf('Limite de respostas por hora'))
    expect(lido.indexOf('Limite de respostas por hora')).toBeLessThan(lido.indexOf('Pausar quando eu responder'))
    expect(lido.indexOf('Pausar quando eu responder')).toBeLessThan(lido.indexOf('Salvar'))
  })

  it('CA4: atraso de 4 segundos trava o "Salvar" com a frase junto do campo', () => {
    useAtendimento.setState({ state: stateWith([binding({ ritmo: 'proprio', delayMinSeconds: 4, delayMaxSeconds: 180 })]) })
    const out = html()
    expect(texto(out)).toContain('Use de 5 segundos a 120 minutos.')
    expect(tag(out, 'data-action="atendimento-binding-save"')).toContain('disabled=""')
    // Com o ritmo padrão, o mesmo número guardado não trava.
    useAtendimento.setState({ state: stateWith([binding({ ritmo: 'padrao', delayMinSeconds: 4, delayMaxSeconds: 180 })]) })
    expect(tag(html(), 'data-action="atendimento-binding-save"')).not.toContain('disabled=""')
  })

  it('CA8: sem estilo inline nos dois estados; nenhum relógio novo ligado ao atraso no painel nem em status.ts', () => {
    useAtendimento.setState({ state: stateWith([binding({ ritmo: 'padrao' })]) })
    expect(html()).not.toContain('style=')
    useAtendimento.setState({ state: stateWith([binding({ ritmo: 'proprio', delayMinSeconds: 60, delayMaxSeconds: 180 })]) })
    expect(html()).not.toContain('style=')
    // Lista do relatório do contrato 206: zero `setTimeout` e zero `Date.now` nos dois arquivos antes da mudança.
    // O texto dos arquivos pelo `?raw` do Vite (os testes do renderer não têm os tipos do Node).
    for (const source of [statusSource, panelSource]) {
      expect(source.match(/setTimeout/g) ?? []).toHaveLength(0)
      expect(source.match(/Date\.now/g) ?? []).toHaveLength(0)
    }
  })

  it('CA9: o aviso da pausa com "Retomar agora" continua como o 219 deixou, com o bloco do ritmo presente', () => {
    const until = new Date(Date.now() + 30 * 60_000).toISOString()
    useAtendimento.setState({ state: stateWith([binding({ ritmo: 'proprio', delayMinSeconds: 60, delayMaxSeconds: 180, pausedUntil: until })]) })
    const out = html()
    expect(texto(out)).toContain(`Pausado até ${untilLabel(until, new Date())} porque você respondeu.`)
    const aviso = /<div[^>]*data-notice="atendimento-paused"[\s\S]*?<\/div><\/div>/.exec(out)?.[0] ?? ''
    expect(aviso).toContain('data-action="atendimento-resume"')
    expect(texto(aviso)).toContain('Retomar agora')
    expect(out).toContain('data-atendimento-ritmo="true"')
  })
})
