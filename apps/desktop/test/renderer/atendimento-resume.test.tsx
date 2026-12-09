// Contrato 219 (CA5 e CA6): o "Retomar agora" no aviso da pausa por resposta minha. O painel renderizado com
// `react-dom/server` (sem DOM nos testes): o botão aparece só com a pausa valendo e sem a pausa geral, e fica desabilitado
// com o pedido em curso. A ação do store: um pedido só no canal novo com o `chatId`, mesmo com o clique duplo.
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ATENDIMENTO_BINDING_DEFAULTS, type AtendimentoBinding, type AtendimentoState } from '../../src/shared/atendimento'
import type { WhatsAppChat } from '../../src/shared/whatsapp'
import { AtendimentoPanel } from '../../src/renderer/src/features/atendimento/AtendimentoPanel'
import { useAtendimento } from '../../src/renderer/src/features/atendimento/atendimentoStore'
import { untilLabel } from '../../src/renderer/src/features/atendimento/status'

vi.mock('zustand', async (original) => (await import('./zustand-ssr')).withCurrentState(await original()))

const ANA = '5511911110000@s.whatsapp.net'
const CHAT = { id: ANA, name: 'Ana Souza', kind: 'person', unread: 0, lastMessage: null } as unknown as WhatsAppChat
const AT = '2026-12-09T10:00:00.000Z'

const binding = (pausedUntil: string | null): AtendimentoBinding => ({ ...ATENDIMENTO_BINDING_DEFAULTS, chatId: ANA, agentId: 'ag-1', mode: 'auto', pausedUntil, updatedAt: AT })
const stateWith = (pausedUntil: string | null, pausedAll = false): AtendimentoState => ({
  agents: [{ id: 'ag-1', name: 'Bia', instructions: 'Regras', tone: '', never: '', model: 'haiku', createdAt: AT, updatedAt: AT }],
  bindings: [binding(pausedUntil)],
  pausedAll,
  riskAcceptedAt: AT,
})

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

const invoke = vi.fn()

beforeEach(() => {
  invoke.mockReset()
  vi.stubGlobal('window', { __scribeApi: { invoke, on: () => () => undefined } })
  useAtendimento.setState({ loaded: true, failure: null, state: null, runtime: {}, log: [], logChatId: null, resuming: null })
})
afterEach(() => vi.unstubAllGlobals())

describe('renderer: o "Retomar agora" do atendimento pausado (contrato 219)', () => {
  it('CA5: conversa pausada e sem pausa geral: o aviso com a hora e o botão "Retomar agora" secundário, sem estilo inline', () => {
    const until = new Date(Date.now() + 30 * 60_000).toISOString()
    useAtendimento.setState({ state: stateWith(until) })
    const out = html()
    expect(texto(out)).toContain(`Pausado até ${untilLabel(until, new Date())} porque você respondeu.`)
    const aviso = /<div[^>]*data-notice="atendimento-paused"[\s\S]*?<\/div><\/div>/.exec(out)?.[0] ?? ''
    expect(aviso).toContain('data-action="atendimento-resume"')
    const botao = tag(out, 'data-action="atendimento-resume"')
    expect(botao).toContain('border-line-strong')
    expect(botao).not.toContain('disabled=""')
    expect(texto(aviso)).toContain('Retomar agora')
    expect(out).not.toContain('style=')
  })

  it('CA5: sem pausa (nula ou vencida) ou com a pausa geral ligada, o botão não existe', () => {
    for (const state of [stateWith(null), stateWith(new Date(Date.now() - 60_000).toISOString()), stateWith(new Date(Date.now() + 30 * 60_000).toISOString(), true)]) {
      useAtendimento.setState({ state })
      const out = html()
      expect(out).not.toContain('data-action="atendimento-resume"')
      expect(texto(out)).not.toContain('Retomar agora')
    }
  })

  it('CA6: com o pedido desta conversa em curso o botão fica desabilitado', () => {
    useAtendimento.setState({ state: stateWith(new Date(Date.now() + 30 * 60_000).toISOString()), resuming: ANA })
    expect(tag(html(), 'data-action="atendimento-resume"')).toContain('disabled=""')
  })

  it('CA6: resume invoca o canal uma vez com o chatId, marca o pedido em curso e o clique duplo não gera outro', async () => {
    const depois = stateWith(null)
    let answer: (value: unknown) => void = () => undefined
    invoke.mockImplementation(() => new Promise((done) => (answer = done)))
    const first = useAtendimento.getState().resume(ANA)
    const second = useAtendimento.getState().resume(ANA)
    expect(useAtendimento.getState().resuming).toBe(ANA)
    expect(invoke.mock.calls).toEqual([['scribe:atendimento-resume', { chatId: ANA }]])
    answer({ ok: true, state: depois })
    await expect(first).resolves.toEqual({ ok: true })
    await expect(second).resolves.toEqual({ ok: true })
    expect(invoke).toHaveBeenCalledTimes(1)
    // O estado devolvido substitui o daqui: o aviso some na hora.
    expect(useAtendimento.getState()).toMatchObject({ resuming: null, state: depois })
    expect(html()).not.toContain('data-notice="atendimento-paused"')
  })

  it('CA6: recusa do main vira frase e libera o botão', async () => {
    invoke.mockResolvedValue({ ok: false, error: 'invalid' })
    await expect(useAtendimento.getState().resume(ANA)).resolves.toEqual({ ok: false, reason: 'Confira os campos e tente de novo.' })
    expect(useAtendimento.getState().resuming).toBeNull()
  })
})
