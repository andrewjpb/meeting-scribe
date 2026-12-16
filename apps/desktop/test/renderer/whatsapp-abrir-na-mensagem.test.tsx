// Contrato 230 (adendo 1): abrir a conversa do WhatsApp numa mensagem. `carregarAteMensagem` traz páginas antigas até a
// mensagem (com teto), `irParaMensagem` realça a achada por 3 s (uma de cada vez) e a tela, com `messageId` no estado
// da navegação, abre a conversa e marca a mensagem com `data-whatsapp-message-foco`. Sem DOM nos testes: a tela é
// renderizada com `react-dom/server` (os efeitos não rodam). A regra de estilo da faixa (CA10) está em
// `test/whatsapp-realce-estilo.test.ts`, que lê o CSS do disco.
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ROUTE_PATHS, type WhatsAppNavigationState } from '../../src/shared/routes'
import type { WhatsAppChat, WhatsAppMessage } from '../../src/shared/whatsapp'
import { WhatsAppScreen } from '../../src/renderer/src/features/whatsapp/WhatsAppScreen'
import telaFonte from '../../src/renderer/src/features/whatsapp/WhatsAppScreen.tsx?raw'
import detalhesFonte from '../../src/renderer/src/features/whatsapp/DetailsPanel.tsx?raw'
import atendimentoFonte from '../../src/renderer/src/features/atendimento/AtendimentoPanel.tsx?raw'
import automacoesFonte from '../../src/renderer/src/features/agents/AutomationsScreen.tsx?raw'
import { carregarAteMensagem, centralizarNaLista, irParaMensagem, PAGINAS_ATE_MENSAGEM, pedidoDeFocoVigente, REALCE_MS, useWhatsApp } from '../../src/renderer/src/features/whatsapp/whatsappStore'

vi.mock('zustand', async (original) => (await import('./zustand-ssr')).withCurrentState(await original()))

const C1 = '5511911110000@s.whatsapp.net'
const C2 = '5511922220000@s.whatsapp.net'
const msg = (n: number, chatId = C1): WhatsAppMessage => ({ id: `m${n}`, chatId, author: 'Ana', fromMe: false, at: n * 1000, type: 'text', text: `texto ${n}`, media: null })
const chat = (id: string, name: string): WhatsAppChat => ({ id, name, kind: 'person', unread: 0, lastMessage: null })
/** As mensagens `from` a `to` (inclusive), da mais antiga para a mais nova. */
const range = (from: number, to: number): WhatsAppMessage[] => Array.from({ length: to - from + 1 }, (_, i) => msg(from + i))

/** O serviço com `total` mensagens em c1: devolve as 50 anteriores a `before`, como o main. */
function servico(total: number, falha = false): ReturnType<typeof vi.fn> {
  const todas = range(1, total)
  return vi.fn(async (channel: string, payload: { chatId: string; before?: number }) => {
    if (channel !== 'scribe:whatsapp-messages') return null
    if (falha) throw new Error('ocupado')
    const antes = todas.filter((m) => payload.before === undefined || m.at < payload.before)
    return antes.slice(-50)
  })
}

const stubWindow = (invoke: ReturnType<typeof vi.fn>): void => {
  vi.stubGlobal('window', { innerWidth: 1600, __scribeApi: { invoke, send: vi.fn(), on: vi.fn(() => () => undefined) } })
}

/** c1 aberta com as 50 últimas de `total` (como `open` deixa). */
const aberta = (total: number): void => {
  useWhatsApp.setState({ messages: { [C1]: range(total - 49, total) }, exhausted: { [C1]: false }, foco: null })
}

const ids = (): string[] => (useWhatsApp.getState().messages[C1] ?? []).map((m) => m.id)

describe('carregarAteMensagem (contrato 230)', () => {
  const loadOlderReal = useWhatsApp.getState().loadOlder
  afterEach(() => {
    useWhatsApp.setState({ loadOlder: loadOlderReal })
    vi.unstubAllGlobals()
  })

  it('CA1: a mensagem já entre as 50 carregadas devolve true sem chamar loadOlder', async () => {
    stubWindow(servico(200))
    aberta(200)
    const loadOlder = vi.fn(async () => undefined)
    useWhatsApp.setState({ loadOlder })
    expect(await carregarAteMensagem(C1, 'm170')).toBe(true)
    expect(loadOlder).not.toHaveBeenCalled()
  })

  it('CA2: a mensagem na terceira página antiga: loadOlder até ela chegar, true, e as páginas ficam na conversa', async () => {
    // 200 mensagens: a aberta tem m151–m200; 1ª antiga m101–m150, 2ª m51–m100, 3ª m1–m50.
    stubWindow(servico(200))
    aberta(200)
    const loadOlder = vi.fn(loadOlderReal)
    useWhatsApp.setState({ loadOlder })
    expect(await carregarAteMensagem(C1, 'm20')).toBe(true)
    expect(loadOlder).toHaveBeenCalledTimes(3)
    expect(loadOlder).toHaveBeenCalledWith(C1)
    expect(ids()).toHaveLength(200)
    expect(ids()[0]).toBe('m1')
  })

  it('CA3: mensagem inexistente para quando a conversa acaba e devolve false', async () => {
    stubWindow(servico(120))
    aberta(120)
    const loadOlder = vi.fn(loadOlderReal)
    useWhatsApp.setState({ loadOlder })
    expect(await carregarAteMensagem(C1, 'nao-existe')).toBe(false)
    // m21–m70, depois m1–m20 (menos de 50: a conversa acabou).
    expect(loadOlder).toHaveBeenCalledTimes(2)
    expect(ids()).toHaveLength(120)
  })

  it('CA3: página que não traz nada mais antigo para na hora, sem laço', async () => {
    stubWindow(servico(200))
    aberta(200)
    // Um loadOlder que nunca avança (e nunca marca a conversa como acabada).
    const loadOlder = vi.fn(async () => undefined)
    useWhatsApp.setState({ loadOlder })
    expect(await carregarAteMensagem(C1, 'nao-existe')).toBe(false)
    expect(loadOlder).toHaveBeenCalledTimes(1)
  })

  it(`CA3: conversa enorme para depois de ${PAGINAS_ATE_MENSAGEM} páginas (constante nomeada) e devolve false`, async () => {
    expect(PAGINAS_ATE_MENSAGEM).toBe(20)
    stubWindow(servico(5000))
    aberta(5000)
    const loadOlder = vi.fn(loadOlderReal)
    useWhatsApp.setState({ loadOlder })
    expect(await carregarAteMensagem(C1, 'm1')).toBe(false)
    expect(loadOlder).toHaveBeenCalledTimes(PAGINAS_ATE_MENSAGEM)
    expect(ids()).toHaveLength(50 + PAGINAS_ATE_MENSAGEM * 50)
  })

  it('CA4: erro em loadOlder devolve false e a conversa continua utilizável', async () => {
    stubWindow(servico(200))
    aberta(200)
    useWhatsApp.setState({ loadOlder: vi.fn(async () => Promise.reject(new Error('caiu'))) })
    expect(await carregarAteMensagem(C1, 'm20')).toBe(false)
    expect(ids()).toHaveLength(50)
    // O erro do serviço (que o loadOlder de verdade engole) também devolve false.
    useWhatsApp.setState({ loadOlder: loadOlderReal })
    stubWindow(servico(200, true))
    expect(await carregarAteMensagem(C1, 'm20')).toBe(false)
    expect(ids()).toHaveLength(50)
    // Depois, a conversa segue: recebe mensagem e carrega as antigas normalmente.
    stubWindow(servico(200))
    useWhatsApp.getState().receive(msg(201), 'Ana')
    await useWhatsApp.getState().loadOlder(C1)
    expect(ids()).toHaveLength(101)
    expect(ids().at(-1)).toBe('m201')
  })
})

describe('o realce da mensagem pedida (contrato 230, adendo 1)', () => {
  const loadOlderReal = useWhatsApp.getState().loadOlder
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    vi.useRealTimers()
    useWhatsApp.setState({ loadOlder: loadOlderReal, foco: null })
    vi.unstubAllGlobals()
  })

  it(`CA5: achada, a mensagem fica realçada por ${REALCE_MS} ms (constante nomeada) e perde o realce sozinha`, async () => {
    expect(REALCE_MS).toBe(3000)
    stubWindow(servico(200))
    aberta(200)
    expect(await irParaMensagem(C1, 'm20', () => true)).toBe(true)
    expect(useWhatsApp.getState().foco).toEqual({ chatId: C1, messageId: 'm20' })
    vi.advanceTimersByTime(REALCE_MS - 1)
    expect(useWhatsApp.getState().foco).toEqual({ chatId: C1, messageId: 'm20' })
    vi.advanceTimersByTime(1)
    expect(useWhatsApp.getState().foco).toBeNull()
  })

  it('CA6: não achada, nenhum realce e nenhum erro (a conversa fica como abriu)', async () => {
    stubWindow(servico(120))
    aberta(120)
    await expect(irParaMensagem(C1, 'nao-existe', () => true)).resolves.toBe(false)
    expect(useWhatsApp.getState().foco).toBeNull()
  })

  it('CA8: depois do realce, mensagem nova não traz o realce de volta', async () => {
    stubWindow(servico(200))
    aberta(200)
    await irParaMensagem(C1, 'm190', () => true)
    vi.advanceTimersByTime(REALCE_MS)
    useWhatsApp.getState().receive(msg(201), 'Ana')
    vi.advanceTimersByTime(REALCE_MS)
    expect(useWhatsApp.getState().foco).toBeNull()
  })

  it('CA9: dois pedidos seguidos na mesma conversa com mensagens diferentes posicionam cada um na sua', async () => {
    stubWindow(servico(200))
    aberta(200)
    await irParaMensagem(C1, 'm190', () => true)
    expect(useWhatsApp.getState().foco?.messageId).toBe('m190')
    await irParaMensagem(C1, 'm20', () => true)
    expect(useWhatsApp.getState().foco?.messageId).toBe('m20')
    expect(ids()).toContain('m20')
  })

  it('CA12: o pedido novo tira o realce anterior na hora e o relógio do anterior não apaga o novo', async () => {
    stubWindow(servico(200))
    aberta(200)
    await irParaMensagem(C1, 'm190', () => true)
    vi.advanceTimersByTime(REALCE_MS - 500)
    await irParaMensagem(C1, 'm180', () => true)
    // Nunca duas: o estado guarda uma mensagem só.
    expect(useWhatsApp.getState().foco).toEqual({ chatId: C1, messageId: 'm180' })
    vi.advanceTimersByTime(500)
    expect(useWhatsApp.getState().foco).toEqual({ chatId: C1, messageId: 'm180' })
    vi.advanceTimersByTime(REALCE_MS - 500)
    expect(useWhatsApp.getState().foco).toBeNull()
  })

  it('CA12: trocar de conversa (a conversa fecha) tira o realce dela; o de outra conversa fica', async () => {
    stubWindow(servico(200))
    aberta(200)
    await irParaMensagem(C1, 'm190', () => true)
    useWhatsApp.getState().soltarRealce(C2)
    expect(useWhatsApp.getState().foco?.messageId).toBe('m190')
    useWhatsApp.getState().soltarRealce(C1)
    expect(useWhatsApp.getState().foco).toBeNull()
  })

  it('CA12: a conversa fecha depois da 3ª página: a busca para ali (3 loadOlder), devolve false e não realça', async () => {
    stubWindow(servico(5000))
    aberta(5000)
    const loadOlder = vi.fn(loadOlderReal)
    useWhatsApp.setState({ loadOlder })
    const vigente = (): boolean => loadOlder.mock.calls.length < 3
    expect(await irParaMensagem(C1, 'm1', vigente)).toBe(false)
    expect(loadOlder).toHaveBeenCalledTimes(3)
    expect(useWhatsApp.getState().foco).toBeNull()
    // Sem `continuar`, como antes: segue até o teto.
    aberta(5000)
    loadOlder.mockClear()
    expect(await carregarAteMensagem(C1, 'm1')).toBe(false)
    expect(loadOlder).toHaveBeenCalledTimes(PAGINAS_ATE_MENSAGEM)
  })

  it('CA12: a conversa fechou antes de achar a mensagem: nenhum realce', async () => {
    stubWindow(servico(200))
    aberta(200)
    expect(await irParaMensagem(C1, 'm20', () => false)).toBe(false)
    expect(useWhatsApp.getState().foco).toBeNull()
  })
})

describe('a tela com messageId na navegação (contrato 230)', () => {
  const render = (state: WhatsAppNavigationState | null): string =>
    renderToStaticMarkup(
      <MemoryRouter initialEntries={[{ pathname: ROUTE_PATHS.whatsapp, state }]}>
        <WhatsAppScreen />
      </MemoryRouter>,
    )
  /** A tag de abertura do elemento com o atributo e o valor. */
  const tag = (out: string, attr: string): string => new RegExp(`<[^>]*${attr}[^>]*>`).exec(out)?.[0] ?? ''

  beforeEach(() => {
    stubWindow(servico(200))
    useWhatsApp.setState({
      status: { state: 'connected' } as never,
      chats: [chat(C1, 'Ana Souza'), chat(C2, 'Bruno Lima')],
      messages: { [C1]: range(151, 200) },
      exhausted: { [C1]: false },
      foco: null,
    })
  })
  afterEach(() => {
    useWhatsApp.setState({ foco: null })
    vi.unstubAllGlobals()
  })

  it('CA5: navigate com chatId e messageId abre c1 selecionada; a mensagem realçada leva data-whatsapp-message-foco', () => {
    useWhatsApp.setState({ foco: { chatId: C1, messageId: 'm190' } })
    const out = render({ chatId: C1, messageId: 'm190' })
    expect(out).toContain(`data-whatsapp-conversation="${C1}"`)
    expect(tag(out, `data-whatsapp-chat="${C1}"`)).toContain('aria-current')
    expect(tag(out, 'data-whatsapp-message="m190"')).toContain('data-whatsapp-message-foco')
    // Uma só (CA12).
    expect(out.match(/data-whatsapp-message-foco/g)).toHaveLength(1)
    // O balão não muda: a mesma classe com e sem realce.
    const balao = (o: string): string => o.slice(o.indexOf('data-whatsapp-message="m190"')).match(/data-wa-bubble[^>]*class="[^"]*"/)?.[0] ?? ''
    useWhatsApp.setState({ foco: null })
    const semRealce = render({ chatId: C1, messageId: 'm190' })
    expect(balao(out)).toBe(balao(semRealce))
    expect(balao(out)).not.toBe('')
  })

  it('CA5: o realce de outra conversa não aparece nesta', () => {
    useWhatsApp.setState({ foco: { chatId: C2, messageId: 'm190' } })
    expect(render({ chatId: C1, messageId: 'm190' })).not.toContain('data-whatsapp-message-foco')
  })

  it('CA6: antes de achar (ou sem achar), a conversa abre sem realce e sem aviso novo', () => {
    const com = render({ chatId: C1, messageId: 'nao-existe' })
    const sem = render({ chatId: C1 })
    expect(com).not.toContain('data-whatsapp-message-foco')
    expect(com).not.toContain('role="alert"')
    expect(com).toBe(sem)
  })

  it('CA7: sem messageId, a navegação abre como hoje (conversa, texto no campo, aba e painel do atendimento)', () => {
    const out = render({ chatId: C1, text: 'Olá, Ana', aba: 'nao-lidas', atendimento: true })
    expect(out).toContain(`data-whatsapp-conversation="${C1}"`)
    expect(out).toContain('Olá, Ana')
    expect(tag(out, 'data-action="toggle-whatsapp-atendimento"')).toContain('aria-pressed="true"')
    expect(out).not.toContain('data-whatsapp-message-foco')
  })

  it('CA11: o clique na citação segue só rolando (scrollToMessage não realça) e o realce é só da navegação', () => {
    const fonte = telaFonte
    const scroll = fonte.slice(fonte.indexOf('const scrollToMessage ='), fonte.indexOf('const react ='))
    expect(scroll).toContain('scrollIntoView')
    expect(scroll).not.toMatch(/realcar|foco|irParaMensagem/)
    expect(fonte).toContain('onQuote={scrollToMessage}')
    // Quem realça é só `irParaMensagem`, chamado uma vez, pelo pedido da navegação.
    expect(fonte.match(/irParaMensagem\(/g)).toHaveLength(1)
    expect(fonte).not.toMatch(/\.realcar\(/)
    // A busca (hits) segue abrindo só a conversa.
    expect(fonte).toContain('onClick={() => setSelected(hit.chatId)}')
  })
})

describe('o pedido da navegação vale só para a abertura que ela fez (contrato 230)', () => {
  it('CA8: trocar de conversa antes de o pedido ser usado o descarta; voltar a c1 abre no fim', () => {
    const pedido = { chatId: C1, messageId: 'm20' }
    // c1 ainda é a selecionada: o pedido segue valendo.
    expect(pedidoDeFocoVigente(pedido, C1)).toBe(pedido)
    // A pessoa escolheu outra (ou nenhuma) antes de as mensagens de c1 chegarem: descartado.
    expect(pedidoDeFocoVigente(pedido, C2)).toBeNull()
    expect(pedidoDeFocoVigente(pedido, null)).toBeNull()
    // Já descartado, voltar a c1 não o traz de volta.
    expect(pedidoDeFocoVigente(null, C1)).toBeNull()
  })
})

describe('abrir na mensagem não desloca a janela (contrato 243)', () => {
  /** Uma caixa com só o que `centralizarNaLista` lê: o retângulo na janela e, na lista, a altura visível e a rolagem. */
  const caixa = (top: number, height: number, extra: { clientHeight?: number; scrollTop?: number } = {}) =>
    ({ getBoundingClientRect: () => ({ top, height }), scrollIntoView: vi.fn(), ...extra }) as unknown as HTMLElement & { scrollIntoView: ReturnType<typeof vi.fn> }

  it('CA1: centra a mensagem rolando só a lista, sem scrollIntoView (que rolava a raiz da janela junto)', () => {
    // A lista começa a 100 px do topo da janela, mostra 400 px e já está rolada 50 px; a mensagem está 900 px abaixo do
    // topo da lista (na janela), com 40 px: o meio dela vai para o meio da lista.
    const lista = caixa(100, 400, { clientHeight: 400, scrollTop: 50 })
    const alvo = caixa(1000, 40)
    centralizarNaLista(lista, alvo)
    expect(lista.scrollTop).toBe(50 + 900 - (400 - 40) / 2)
    expect(alvo.scrollIntoView).not.toHaveBeenCalled()
    expect(lista.scrollIntoView).not.toHaveBeenCalled()
  })

  it('CA1: a mensagem realçada rola com centralizarNaLista na lista; o scrollIntoView fica só na citação (CA4)', () => {
    const efeito = telaFonte.slice(telaFonte.indexOf('// Contrato 230: a mensagem realçada'), telaFonte.indexOf('const onScroll ='))
    expect(efeito).toContain('centralizarNaLista(el, target)')
    expect(efeito).not.toContain('scrollIntoView(')
    // O clique na citação (contrato 34) segue como era.
    expect(telaFonte.slice(telaFonte.indexOf('const scrollToMessage ='), telaFonte.indexOf('const react ='))).toContain("target.scrollIntoView({ block: 'center' })")
  })

  it('CA1: a lista de mensagens é relative: os textos só para leitor de tela (absolutos) não esticam a janela', () => {
    stubWindow(servico(200))
    useWhatsApp.setState({ status: { state: 'connected' } as never, chats: [chat(C1, 'Ana Souza')], messages: { [C1]: range(151, 200) }, exhausted: { [C1]: false }, foco: null })
    const out = renderToStaticMarkup(
      <MemoryRouter initialEntries={[{ pathname: ROUTE_PATHS.whatsapp, state: { chatId: C1 } }]}>
        <WhatsAppScreen />
      </MemoryRouter>,
    )
    vi.unstubAllGlobals()
    const lista = /<div[^>]*data-whatsapp-messages[^>]*>/.exec(out)?.[0] ?? ''
    expect(lista).toMatch(/class="[^"]*\brelative\b[^"]*\boverflow-y-auto\b/)
    // E as mensagens levam mesmo esses textos (o "Ana: " de cada uma), que antes ficavam fora da lista.
    expect(out.slice(out.indexOf('data-whatsapp-messages'))).toContain('<span class="sr-only">Ana: </span>')
  })

  it('CA1/CA4: as outras colunas com rolagem própria e textos só para leitor de tela também são relative', () => {
    // A lista de conversas, renderizada (o "Grupo:" de cada grupo fica nela).
    stubWindow(servico(200))
    useWhatsApp.setState({ status: { state: 'connected' } as never, chats: [{ ...chat(C1, 'Ana Souza'), kind: 'group' }], messages: {}, exhausted: {}, foco: null })
    const out = renderToStaticMarkup(
      <MemoryRouter initialEntries={[{ pathname: ROUTE_PATHS.whatsapp }]}>
        <WhatsAppScreen />
      </MemoryRouter>,
    )
    vi.unstubAllGlobals()
    const antes = out.slice(0, out.indexOf('data-whatsapp-chats'))
    const coluna = antes.slice(antes.lastIndexOf('<div'))
    expect(coluna).toMatch(/class="[^"]*\brelative\b[^"]*\boverflow-y-auto\b/)
    expect(out.slice(out.indexOf('data-whatsapp-chats'))).toContain('<span class="sr-only">Grupo:</span>')
    // Os painéis Detalhes e Atendimento e a aba das Automações (onde fica o Histórico): a tag de abertura no código.
    const tag = (fonte: string, marca: string): string => /<[a-z]+[^>]*>/.exec(fonte.slice(fonte.lastIndexOf('<', fonte.indexOf(marca))))?.[0] ?? ''
    expect(tag(detalhesFonte, 'data-wa-details aria-label="Detalhes"')).toMatch(/className="relative\b[^"]*\boverflow-y-auto\b/)
    expect(tag(atendimentoFonte, 'gap-4 overflow-y-auto px-3 py-3')).toMatch(/className="relative\b[^"]*\boverflow-y-auto\b/)
    expect(tag(automacoesFonte, 'role="tabpanel"')).toMatch(/className="relative\b[^"]*\boverflow-y-auto\b/)
  })
})
