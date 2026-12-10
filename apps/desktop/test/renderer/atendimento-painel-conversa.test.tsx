// Contrato 234 (CA1 a CA13): o painel Atendimento da conversa com "Atendendo desde" e a seção "Atendimentos desta
// conversa". Sem DOM nos testes: o painel e a seção renderizados com `react-dom/server` (os efeitos não rodam); o pedido,
// a escuta e o clique saem das funções puras de `AtendimentosDaConversa.tsx`, chamadas aqui com um canal falso.
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ATENDIMENTO_BINDING_DEFAULTS, ATENDIMENTOS_LIST_MAX, type AtendimentoBinding, type AtendimentoListado, type AtendimentosTotais, type AtendimentoState } from '../../src/shared/atendimento'
import { partesDosTotais } from '../../src/shared/atendimento-texto'
import type { WhatsAppChat } from '../../src/shared/whatsapp'
import { AtendimentoPanel } from '../../src/renderer/src/features/atendimento/AtendimentoPanel'
import {
  acompanharAtendimentosDaConversa,
  ATENDIMENTO_ANTIGO_TEXTO,
  ATENDIMENTOS_FALHA,
  ATENDIMENTOS_VAZIO_PERIODO,
  AtendimentosDaConversaVista,
  criarAbridor,
  itensVisiveis,
  linhasDoItem,
  nomeDoVazio,
  pedidoDaConversa,
  pedidoDeAlgumAtendimento,
  textoAtendendoDesde,
  textoVazio,
  type AtendimentosDaConversaVistaProps,
  type LeituraDaConversa,
} from '../../src/renderer/src/features/atendimento/AtendimentosDaConversa'
import { useAtendimento } from '../../src/renderer/src/features/atendimento/atendimentoStore'
import { logWhen } from '../../src/renderer/src/features/atendimento/format'
// O texto dos arquivos (`?raw`, como o teste estático do painel de email).
import secaoFonte from '../../src/renderer/src/features/atendimento/AtendimentosDaConversa.tsx?raw'
import painelFonte from '../../src/renderer/src/features/atendimento/AtendimentoPanel.tsx?raw'

vi.mock('zustand', async (original) => (await import('./zustand-ssr')).withCurrentState(await original()))

const ANA = '5511911110000@s.whatsapp.net'
const CHAT = { id: ANA, name: 'Ana Souza', kind: 'person', unread: 0, lastMessage: null } as unknown as WhatsAppChat
const AT = '2026-12-09T10:00:00.000Z'
/** "Agora" do desenho: 10/12 às 19:45, no fuso local. */
const AGORA = new Date(2026, 11, 10, 19, 45).getTime()
const local = (dia: number, h: number, min: number, s = 0): string => new Date(2026, 11, dia, h, min, s).toISOString()

const binding = (extra: Partial<AtendimentoBinding> = {}): AtendimentoBinding => ({ ...ATENDIMENTO_BINDING_DEFAULTS, chatId: ANA, agentId: 'ag-1', updatedAt: AT, ...extra })
const stateWith = (bindings: AtendimentoBinding[]): AtendimentoState => ({
  agents: [{ id: 'ag-1', name: 'Capi', instructions: 'Regras', tone: '', never: '', model: 'haiku', createdAt: AT, updatedAt: AT }],
  bindings,
  pausedAll: false,
  riskAcceptedAt: AT,
})

const at = (id: string, extra: Partial<AtendimentoListado> = {}): AtendimentoListado => ({
  id,
  chatId: ANA,
  agentId: 'ag-1',
  desfecho: 'respondeu',
  chegouEm: local(10, 16, 1),
  mensagens: 1,
  registradoEm: local(10, 16, 2),
  ...extra,
})
const TOTAIS: AtendimentosTotais = { chegaram: 10, respondidos: 5, naoRespondidos: 5, esperaMediaMs: 6 * 60_000 }
const lida = (atendimentos: AtendimentoListado[], totais: AtendimentosTotais = TOTAIS): LeituraDaConversa => ({ chatId: ANA, periodo: '7d', ok: true, atendimentos, totais })

const painel = (): string =>
  renderToStaticMarkup(
    <MemoryRouter>
      <AtendimentoPanel chat={CHAT} onClose={() => undefined} />
    </MemoryRouter>,
  )
const vista = (extra: Partial<AtendimentosDaConversaVistaProps> = {}): string =>
  renderToStaticMarkup(
    <AtendimentosDaConversaVista
      nome="Ana Souza"
      periodo="7d"
      onPeriodo={() => undefined}
      leitura={lida([])}
      agora={AGORA}
      aberta={false}
      onAlternar={() => undefined}
      atual={null}
      onAbrir={() => undefined}
      {...extra}
    />,
  )

/** O texto que a pessoa lê, sem as marcas. */
const texto = (out: string): string => out.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, '')
/** A tag de abertura do elemento com o atributo. */
const tag = (out: string, attr: string): string => new RegExp(`<[^>]*${attr}[^>]*>`).exec(out)?.[0] ?? ''
const classes = (fragment: string): string[] => (/class="([^"]*)"/.exec(fragment)?.[1] ?? '').split(/\s+/)
/** Cada `<li>` da lista, inteiro. */
const itens = (out: string): string[] => out.match(/<li[\s\S]*?<\/li>/g) ?? []

/** O canal falso: guarda os pedidos e os ouvintes, e responde com `responder`. */
function canal(responder: (request: unknown) => unknown) {
  const ouvintes = new Map<string, ((event: never) => void)[]>()
  const invoke = vi.fn(async (_channel: string, request: unknown) => responder(request))
  const on = vi.fn((evento: string, ouvinte: (event: never) => void) => {
    ouvintes.set(evento, [...(ouvintes.get(evento) ?? []), ouvinte])
    return () => ouvintes.set(evento, (ouvintes.get(evento) ?? []).filter((item) => item !== ouvinte))
  })
  const emitir = (evento: string, payload: unknown): void => (ouvintes.get(evento) ?? []).forEach((ouvinte) => ouvinte(payload as never))
  return { api: { invoke, on } as unknown as Parameters<typeof acompanharAtendimentosDaConversa>[0], invoke, emitir }
}
const esperar = (): Promise<void> => new Promise((done) => setTimeout(done, 0))

beforeEach(() => {
  vi.stubGlobal('window', { __scribeApi: { invoke: vi.fn(), on: () => () => undefined } })
  useAtendimento.setState({ loaded: true, failure: null, state: null, runtime: {}, log: [], logChatId: null, resuming: null })
})
afterEach(() => vi.unstubAllGlobals())

describe('painel Atendimento: "Atendendo desde" (contrato 234)', () => {
  it('CA1: vínculo ligado com ligadoEm de 10/12 às 08:37: a dica do interruptor em data-atendimento-desde, sem "respostas hoje"', () => {
    useAtendimento.setState({ state: stateWith([binding({ enabled: true, ligadoEm: local(10, 8, 37) })]) })
    const out = painel()
    expect(tag(out, 'data-atendimento-desde')).not.toBe('')
    expect(texto(out)).toContain('Atendendo desde 10/12 às 08:37. Mensagens anteriores não são respondidas.')
    expect(out).not.toContain('respostas hoje')
    expect(out).not.toContain('resposta hoje')
    expect(out).not.toContain('data-atendimento-replies-today')
    // A dica fica sob o interruptor "Atender esta conversa", antes da nota "Só responde com o app aberto…".
    expect(out.indexOf('Atender esta conversa')).toBeLessThan(out.indexOf('data-atendimento-desde'))
    expect(out.indexOf('data-atendimento-desde')).toBeLessThan(out.indexOf('data-notice="atendimento-app-open"'))
    expect(painelFonte).not.toMatch(/respostas hoje`|'1 resposta hoje'|repliesToday/)
  })

  it('CA2: ligado sem ligadoEm, desligado ou sem vínculo: nenhuma dica de data', () => {
    for (const bindings of [[binding({ enabled: true })], [binding({ enabled: false, ligadoEm: local(10, 8, 37) })], []]) {
      useAtendimento.setState({ state: stateWith(bindings) })
      const out = painel()
      expect(out).not.toContain('data-atendimento-desde')
      expect(texto(out)).not.toContain('Atendendo desde')
    }
    expect(textoAtendendoDesde(binding({ enabled: true }))).toBeNull()
    expect(textoAtendendoDesde(binding({ enabled: true, ligadoEm: 'não é data' }))).toBeNull()
    expect(textoAtendendoDesde(binding({ enabled: false, ligadoEm: local(10, 8, 37) }))).toBeNull()
    expect(textoAtendendoDesde(undefined)).toBeNull()
  })
})

describe('painel Atendimento: a seção "Atendimentos desta conversa" (contrato 234)', () => {
  it('CA3: com vínculo (ligado ou não) a seção vem depois dos avisos e antes das opções, com o período começando em 7 dias', () => {
    for (const enabled of [true, false]) {
      useAtendimento.setState({ state: stateWith([binding({ enabled })]) })
      const out = painel()
      const secao = out.indexOf('data-atendimentos-conversa')
      expect(secao).toBeGreaterThan(out.indexOf('data-notice="atendimento-app-open"'))
      expect(secao).toBeLessThan(out.indexOf('>Agente<'))
      expect(texto(out)).toContain('Atendimentos desta conversa')
      expect([...out.matchAll(/data-atendimentos-periodo="([^"]+)"/g)].map((m) => m[1])).toEqual(['hoje', '7d', '30d'])
      expect(tag(out, 'data-atendimentos-periodo="7d"')).toContain('aria-pressed="true"')
    }
  })

  it('CA3: conversa sem vínculo salvo: a seção não aparece', () => {
    useAtendimento.setState({ state: stateWith([]) })
    expect(painel()).not.toContain('data-atendimentos-conversa')
  })

  it('CA3: com a resposta, o período, a peça Totais e a lista, nessa ordem', () => {
    const out = vista({ leitura: lida([at('a1')]) })
    const periodo = out.indexOf('data-atendimentos-periodo')
    const totais = out.indexOf('data-atendimento-totais')
    const lista = out.indexOf('data-atendimentos-lista')
    expect(periodo).toBeGreaterThan(-1)
    expect(periodo).toBeLessThan(totais)
    expect(totais).toBeLessThan(lista)
  })

  it('CA4: o pedido leva chatId, período e o teto; trocar o período é outro pedido; os totais são os da resposta', async () => {
    expect(pedidoDaConversa(ANA, '7d')).toEqual({ chatId: ANA, periodo: '7d', limit: ATENDIMENTOS_LIST_MAX })
    const { api, invoke } = canal(() => ({ ok: true, atendimentos: [at('a1')], total: 1, totais: TOTAIS }))
    const lidas: LeituraDaConversa[] = []
    const parar = acompanharAtendimentosDaConversa(api, ANA, '7d', (leitura) => lidas.push(leitura))
    expect(invoke.mock.calls).toEqual([['scribe:atendimentos-list', { chatId: ANA, periodo: '7d', limit: ATENDIMENTOS_LIST_MAX }]])
    await esperar()
    expect(lidas).toEqual([{ chatId: ANA, periodo: '7d', ok: true, atendimentos: [at('a1')], totais: TOTAIS }])
    parar()
    // O componente refaz o acompanhamento a cada período (efeito com `periodo` nas dependências).
    acompanharAtendimentosDaConversa(api, ANA, '30d', () => undefined)()
    expect(invoke.mock.calls[1]).toEqual(['scribe:atendimentos-list', { chatId: ANA, periodo: '30d', limit: ATENDIMENTOS_LIST_MAX }])
    expect(secaoFonte).toMatch(/useEffect\(\(\) => acompanharAtendimentosDaConversa\(window\.__scribeApi, chatId, periodo, setLeitura\), \[chatId, periodo\]\)/)
    const out = texto(vista({ leitura: lida([at('a1')], { chegaram: 3, respondidos: 2, naoRespondidos: 1, esperaMediaMs: 42_000 }) }))
    for (const parte of partesDosTotais({ chegaram: 3, respondidos: 2, naoRespondidos: 1, esperaMediaMs: 42_000 })) expect(out).toContain(`${parte.valor} ${parte.rotulo}`)
  })

  it('CA4: a resposta de um pedido antigo ou chegada depois de parar não vale', async () => {
    const respostas: ((value: unknown) => void)[] = []
    const invoke = vi.fn(() => new Promise((done) => respostas.push(done)))
    const ouvintes: ((event: { chatId: string }) => void)[] = []
    const api = { invoke, on: (evento: string, fn: never) => (evento === 'scribe:atendimento-changed' && ouvintes.push(fn), () => undefined) } as unknown as Parameters<typeof acompanharAtendimentosDaConversa>[0]
    const lidas: LeituraDaConversa[] = []
    const parar = acompanharAtendimentosDaConversa(api, ANA, '7d', (leitura) => lidas.push(leitura))
    ouvintes[0]?.({ chatId: ANA })
    respostas[1]?.({ ok: true, atendimentos: [at('novo')], total: 1, totais: TOTAIS })
    respostas[0]?.({ ok: true, atendimentos: [at('velho')], total: 1, totais: TOTAIS })
    await esperar()
    expect(lidas.map((l) => (l.ok ? l.atendimentos.map((a) => a.id) : []))).toEqual([['novo']])
    ouvintes[0]?.({ chatId: ANA })
    parar()
    respostas[2]?.({ ok: true, atendimentos: [at('tarde')], total: 1, totais: TOTAIS })
    await esperar()
    expect(lidas).toHaveLength(1)
  })

  it('CA5: a lista na ordem da resposta (do mais novo para o mais velho), com desfecho e quando na primeira linha', () => {
    const lista = [at('a1', { chegouEm: local(10, 19, 41), desfecho: 'nao-respondeu', semResposta: 'fora-do-horario' }), at('a2', { chegouEm: local(10, 16, 1) }), at('a3', { chegouEm: local(9, 21, 5) })]
    const out = vista({ leitura: lida(lista) })
    expect([...out.matchAll(/data-atendimento-item="([^"]+)"/g)].map((m) => m[1])).toEqual(['nao-respondeu', 'respondeu', 'respondeu'])
    const linhas = itens(out)
    expect(linhas.map((li) => /data-atendimento-quando[^>]*>([^<]*)</.exec(li)?.[1])).toEqual(lista.map((a) => logWhen(a.chegouEm, new Date(AGORA))))
    expect(linhas.map((li) => /data-atendimento-quando[^>]*>([^<]*)</.exec(li)?.[1])).toEqual(['Hoje, 19:41', 'Hoje, 16:01', 'Ontem, 21:05'])
    // O desfecho vem antes do "quando", na mesma linha.
    expect(linhas[0]?.indexOf('data-atendimento-desfecho="nao-respondeu"')).toBeLessThan(linhas[0]?.indexOf('data-atendimento-quando') ?? -1)
  })

  it('CA5: com tema, o tema na segunda linha (até 2 linhas) e espera · mensagens · motivo na terceira, pequena e apagada', () => {
    const a = at('a1', { desfecho: 'cancelou', cortado: 'dono', tema: 'Horário da reunião de sexta', chegouEm: local(10, 11, 15), respondidoEm: undefined, encerradoEm: local(10, 11, 17), mensagens: 3 })
    const li = itens(vista({ leitura: lida([a]) }))[0] ?? ''
    const segunda = tag(li, 'data-atendimento-segunda')
    expect(classes(segunda)).toEqual(expect.arrayContaining(['line-clamp-2', 'text-13', 'text-text']))
    expect(segunda).toContain('title="Horário da reunião de sexta"')
    expect(texto(/data-atendimento-segunda[^>]*>([\s\S]*?)<\/span>/.exec(li)?.[1] ?? '')).toContain('Horário da reunião de sexta')
    const terceira = tag(li, 'data-atendimento-terceira')
    expect(classes(terceira)).toEqual(expect.arrayContaining(['text-12', 'text-text-muted']))
    expect(texto(li)).toContain('esperou 2 min · 3 mensagens · você escreveu antes de a resposta sair')
  })

  it('CA5: sem tema, o motivo na segunda linha e a terceira sem ele; sem partes vazias', () => {
    const a = at('a1', { desfecho: 'nao-respondeu', semResposta: 'desligado', chegouEm: local(9, 21, 5), encerradoEm: local(9, 21, 19), mensagens: 1 })
    const li = itens(vista({ leitura: lida([a]) }))[0] ?? ''
    expect(texto(/data-atendimento-segunda[^>]*>([\s\S]*?)<\/span>/.exec(li)?.[1] ?? '')).toBe('atendimento desligado nesta conversa')
    expect(tag(li, 'data-atendimento-segunda')).not.toContain('title=')
    expect(texto(/data-atendimento-terceira[^>]*>([\s\S]*)<\/span><\/span>/.exec(li)?.[1] ?? '')).toBe('esperou 14 min')
    expect(texto(li)).not.toMatch(/·\s*·|·\s*$|^\s*·/)
    // Sem tema e sem motivo (respondeu sem corte): nenhuma segunda linha; sem espera válida: nenhum "—".
    expect(linhasDoItem(at('a2', { chegouEm: 'não é data' }), AGORA, () => '')).toEqual({ segunda: null, tema: false, espera: false, partes: [] })
    const sem = itens(vista({ leitura: lida([at('a2', { chegouEm: 'não é data' })]) }))[0] ?? ''
    expect(sem).not.toContain('data-atendimento-segunda')
    expect(sem).not.toContain('data-atendimento-terceira')
  })

  it('CA6: item antigo: desfecho, quando e a frase do registro antigo, sem a terceira linha', () => {
    const li = itens(vista({ leitura: lida([at('old', { antigo: true, chegouEm: local(8, 15, 10), tema: 'não aparece' })]) }))[0] ?? ''
    expect(li).toContain('data-atendimento-desfecho="respondeu"')
    expect(tag(li, 'data-atendimento-antigo')).not.toBe('')
    expect(texto(li)).toContain('08/12, 15:10')
    expect(texto(li)).toContain(ATENDIMENTO_ANTIGO_TEXTO)
    expect(ATENDIMENTO_ANTIGO_TEXTO).toBe('Registro de antes da atualização, sem espera e sem tema.')
    expect(classes(tag(li, 'data-atendimento-antigo'))).toEqual(expect.arrayContaining(['text-12', 'text-text-faint']))
    expect(li).not.toContain('data-atendimento-terceira')
    expect(li).not.toContain('data-atendimento-espera')
    expect(texto(li)).not.toContain('não aparece')
  })

  it('CA7: com mais de 4, os 4 primeiros e "Mostrar mais N"; aberta, a lista inteira e "Mostrar menos"; com 4, nenhum link', () => {
    const seis = Array.from({ length: 6 }, (_, i) => at(`a${i}`))
    const fechada = vista({ leitura: lida(seis) })
    expect(itens(fechada)).toHaveLength(4)
    expect(tag(fechada, 'data-action="atendimentos-mais"')).toContain('aria-expanded="false"')
    expect(texto(fechada)).toContain('Mostrar mais 2')
    const aberta = vista({ leitura: lida(seis), aberta: true })
    expect(itens(aberta)).toHaveLength(6)
    expect(texto(aberta)).toContain('Mostrar menos')
    expect(tag(aberta, 'data-action="atendimentos-mais"')).toContain('aria-expanded="true"')
    for (const quatro of [vista({ leitura: lida(seis.slice(0, 4)) }), vista({ leitura: lida(seis.slice(0, 4)), aberta: true })]) {
      expect(itens(quatro)).toHaveLength(4)
      expect(quatro).not.toContain('data-action="atendimentos-mais"')
    }
    expect(itensVisiveis(seis, false)).toEqual({ itens: seis.slice(0, 4), resto: 2 })
    expect(itensVisiveis(seis, true)).toEqual({ itens: seis, resto: 0 })
  })

  it('CA8a: período vazio faz o segundo pedido (tudo, limit 1); também vazio: só o título e a frase do quadro 03, sem período nem totais', async () => {
    const ZERO: AtendimentosTotais = { chegaram: 0, respondidos: 0, naoRespondidos: 0, esperaMediaMs: null }
    const { api, invoke } = canal(() => ({ ok: true, atendimentos: [], total: 0, totais: ZERO }))
    const lidas: LeituraDaConversa[] = []
    acompanharAtendimentosDaConversa(api, ANA, '7d', (l) => lidas.push(l))
    await esperar()
    await esperar()
    expect(invoke.mock.calls).toEqual([
      ['scribe:atendimentos-list', { chatId: ANA, periodo: '7d', limit: ATENDIMENTOS_LIST_MAX }],
      ['scribe:atendimentos-list', { chatId: ANA, periodo: 'tudo', limit: 1 }],
    ])
    expect(pedidoDeAlgumAtendimento(ANA)).toEqual({ chatId: ANA, periodo: 'tudo', limit: 1 })
    expect(lidas).toEqual([{ chatId: ANA, periodo: '7d', ok: true, atendimentos: [], totais: ZERO, vazio: 'nunca' }])
    const out = vista({ nome: 'Elisa Torres', leitura: lidas[0] ?? null })
    expect(tag(out, 'data-atendimentos-vazio="nunca"')).not.toBe('')
    expect(texto(out)).toBe('Atendimentos desta conversa' + 'Nenhum atendimento ainda. Cada mensagem que Elisa mandar aparece aqui, com o que o agente fez e quanto esperou.')
    expect(textoVazio('Elisa Torres')).toBe(texto(/data-atendimentos-vazio[^>]*>([\s\S]*?)<\/p>/.exec(out)?.[1] ?? ''))
    expect(out).not.toContain('data-atendimentos-periodo')
    expect(out).not.toContain('data-atendimento-totais')
    expect(out).not.toContain('data-atendimentos-lista')
    expect(nomeDoVazio('5511911110000')).toBe('esta pessoa')
    expect(nomeDoVazio('  ')).toBe('esta pessoa')
  })

  it('CA8b: o segundo pedido traz algum atendimento: o período continua, sem totais, e a frase do período', async () => {
    const { api, invoke } = canal((request) => ((request as { periodo: string }).periodo === 'tudo' ? { ok: true, atendimentos: [at('velho')], total: 9, totais: TOTAIS } : { ok: true, atendimentos: [], total: 0, totais: TOTAIS }))
    const lidas: LeituraDaConversa[] = []
    acompanharAtendimentosDaConversa(api, ANA, 'hoje', (l) => lidas.push(l))
    await esperar()
    await esperar()
    expect(invoke).toHaveBeenCalledTimes(2)
    expect(lidas).toEqual([{ chatId: ANA, periodo: 'hoje', ok: true, atendimentos: [], totais: TOTAIS, vazio: 'periodo' }])
    const out = vista({ periodo: 'hoje', leitura: lidas[0] ?? null })
    expect(tag(out, 'data-atendimentos-vazio="periodo"')).not.toBe('')
    expect(texto(/data-atendimentos-vazio[^>]*>([\s\S]*?)<\/p>/.exec(out)?.[1] ?? '')).toBe(ATENDIMENTOS_VAZIO_PERIODO)
    expect(ATENDIMENTOS_VAZIO_PERIODO).toBe('Nenhum atendimento neste período.')
    expect(tag(out, 'data-atendimentos-periodo="hoje"')).toContain('aria-pressed="true"')
    expect(out).not.toContain('data-atendimento-totais')
    expect(texto(out)).not.toContain('Nenhum atendimento ainda')
  })

  it('CA8: lista não vazia não faz o segundo pedido', async () => {
    const { api, invoke } = canal(() => ({ ok: true, atendimentos: [at('a1')], total: 1, totais: TOTAIS }))
    acompanharAtendimentosDaConversa(api, ANA, '7d', () => undefined)
    await esperar()
    await esperar()
    expect(invoke).toHaveBeenCalledTimes(1)
  })

  it('CA8: enquanto o segundo pedido não responde, nenhum vazio aparece; o erro dele é o erro da seção; fora de ordem não vale', async () => {
    const respostas: ((value: unknown) => void)[] = []
    const invoke = vi.fn(() => new Promise((done) => respostas.push(done)))
    const ouvintes: ((event: { chatId: string }) => void)[] = []
    const api = { invoke, on: (evento: string, fn: never) => (evento === 'scribe:atendimento-changed' && ouvintes.push(fn), () => undefined) } as unknown as Parameters<typeof acompanharAtendimentosDaConversa>[0]
    const lidas: LeituraDaConversa[] = []
    acompanharAtendimentosDaConversa(api, ANA, '7d', (l) => lidas.push(l))
    respostas[0]?.({ ok: true, atendimentos: [], total: 0, totais: TOTAIS })
    await esperar()
    expect(invoke).toHaveBeenCalledTimes(2)
    expect(lidas).toEqual([])
    // Na tela, sem leitura: só o título e o período, nenhum dos dois vazios.
    const espera = vista({ leitura: null })
    expect(espera).not.toContain('data-atendimentos-vazio')
    expect(espera).toContain('aria-busy="true"')
    respostas[1]?.({ ok: false, error: 'invalid' })
    await esperar()
    expect(lidas).toEqual([{ chatId: ANA, periodo: '7d', ok: false }])
    // Um aviso de mudança refaz tudo; a resposta atrasada do segundo pedido do ciclo anterior não vale mais.
    ouvintes[0]?.({ chatId: ANA })
    respostas[2]?.({ ok: true, atendimentos: [], total: 0, totais: TOTAIS })
    await esperar()
    ouvintes[0]?.({ chatId: ANA })
    respostas[3]?.({ ok: true, atendimentos: [], total: 0, totais: TOTAIS })
    respostas[4]?.({ ok: true, atendimentos: [at('novo')], total: 1, totais: TOTAIS })
    await esperar()
    expect(lidas).toHaveLength(2)
    expect(lidas[1]).toEqual({ chatId: ANA, periodo: '7d', ok: true, atendimentos: [at('novo')], totais: TOTAIS })
    // Com a lista de volta, a seção volta ao normal: período e totais.
    const normal = vista({ leitura: lidas[1] ?? null })
    expect(normal).toContain('data-atendimentos-periodo')
    expect(normal).toContain('data-atendimento-totais')
    expect(normal).not.toContain('data-atendimentos-vazio')
  })

  it('CA9: item com abrirEm é um botão com a seta, fundo --bg-sunken e seta --accent no hover; sem abrirEm, nem botão nem seta', () => {
    const out = vista({ leitura: lida([at('a1', { abrirEm: 'msg-1' }), at('a2')]) })
    const [com, sem] = itens(out)
    const botao = tag(com ?? '', 'data-action="atendimentos-abrir"')
    expect(botao).toMatch(/^<button type="button"/)
    expect(classes(botao)).toEqual(expect.arrayContaining(['group', 'hover:bg-bg-sunken', 'w-full', 'rounded-[var(--radius-control)]']))
    const seta = /<svg[^>]*lucide-chevron-right[^>]*>/.exec(com ?? '')?.[0] ?? ''
    expect(classes(seta)).toEqual(expect.arrayContaining(['group-hover:text-accent', 'text-text-faint']))
    expect(sem).not.toContain('<button')
    expect(sem).not.toContain('lucide-chevron-right')
    expect(out).not.toContain('data-atendimento-item-atual')
  })

  it('CA9: o item atual leva data-atendimento-item-atual, o fundo e a seta em --accent', () => {
    const out = vista({ leitura: lida([at('a1', { abrirEm: 'msg-1' }), at('a2', { abrirEm: 'msg-2' })]), atual: 'a2' })
    const [outro, atual] = itens(out)
    expect(outro).not.toContain('data-atendimento-item-atual')
    expect(tag(atual ?? '', 'data-atendimento-item=')).toContain('data-atendimento-item-atual')
    expect(classes(tag(atual ?? '', 'data-action="atendimentos-abrir"'))).toContain('bg-bg-sunken')
    expect(classes(/<svg[^>]*lucide-chevron-right[^>]*>/.exec(atual ?? '')?.[0] ?? '')).toContain('text-accent')
  })

  it('CA9: clicar marca o item e chama irParaMensagem(chatId, abrirEm, vigente); outro clique invalida o anterior; sem abrirEm, nada', async () => {
    const ir = vi.fn(async () => true)
    const marcar = vi.fn()
    let aberta = true
    const abrir = criarAbridor(ANA, () => aberta, marcar, ir)
    await abrir(at('a1', { abrirEm: 'msg-1' }))
    expect(marcar).toHaveBeenLastCalledWith('a1')
    expect(ir).toHaveBeenLastCalledWith(ANA, 'msg-1', expect.any(Function))
    const vigentePrimeiro = (ir.mock.calls[0] as unknown as [string, string, () => boolean])[2]
    expect(vigentePrimeiro()).toBe(true)
    await abrir(at('a2', { abrirEm: 'msg-2' }))
    const vigenteSegundo = (ir.mock.calls[1] as unknown as [string, string, () => boolean])[2]
    expect(vigentePrimeiro()).toBe(false)
    expect(vigenteSegundo()).toBe(true)
    aberta = false
    expect(vigenteSegundo()).toBe(false)
    await expect(abrir(at('a3'))).resolves.toBe(false)
    expect(ir).toHaveBeenCalledTimes(2)
    expect(marcar).toHaveBeenCalledTimes(2)
    // O componente usa o `irParaMensagem` do contrato 230 (padrão do `criarAbridor`) e guarda o atual no próprio estado.
    expect(secaoFonte).toContain("import { irParaMensagem } from '../whatsapp/whatsappStore'")
    expect(secaoFonte).toContain('criarAbridor(chatId, () => montada.current, setAtual)')
  })

  it('CA10: relê no aviso de mudança desta conversa e na mensagem minha nela; outros avisos não', async () => {
    const { api, invoke, emitir } = canal(() => ({ ok: true, atendimentos: [at('a1')], total: 1, totais: TOTAIS }))
    const parar = acompanharAtendimentosDaConversa(api, ANA, '7d', () => undefined)
    expect(invoke).toHaveBeenCalledTimes(1)
    emitir('scribe:atendimento-changed', { chatId: 'outra@s.whatsapp.net' })
    emitir('scribe:whatsapp-message', { message: { chatId: ANA, fromMe: false }, chatName: '' })
    emitir('scribe:whatsapp-message', { message: { chatId: 'outra@s.whatsapp.net', fromMe: true }, chatName: '' })
    expect(invoke).toHaveBeenCalledTimes(1)
    emitir('scribe:atendimento-changed', { chatId: ANA })
    expect(invoke).toHaveBeenCalledTimes(2)
    emitir('scribe:whatsapp-message', { message: { chatId: ANA, fromMe: true }, chatName: '' })
    expect(invoke).toHaveBeenCalledTimes(3)
    parar()
    emitir('scribe:atendimento-changed', { chatId: ANA })
    expect(invoke).toHaveBeenCalledTimes(3)
  })

  it('CA10: a espera que corre segue o relógio do painel (useAtendimentoNow); a encerrada não muda', () => {
    const lista = [at('a1', { desfecho: 'nao-respondeu', semResposta: 'dono-respondeu', chegouEm: local(10, 19, 41) }), at('a2', { respondidoEm: local(10, 16, 1, 42) })]
    const antes = vista({ leitura: lida(lista), agora: AGORA })
    const depois = vista({ leitura: lida(lista), agora: AGORA + 60_000 })
    expect(texto(itens(antes)[0] ?? '')).toContain('esperando há 4 min')
    expect(texto(itens(depois)[0] ?? '')).toContain('esperando há 5 min')
    expect(itens(antes)[0]).toContain('data-atendimento-espera="correndo"')
    expect(itens(antes)[1]).toContain('data-atendimento-espera="encerrada"')
    expect(texto(itens(depois)[1] ?? '')).toContain('esperou 42 s')
    expect(secaoFonte).toContain('const agora = useAtendimentoNow()')
  })

  it('CA11: { ok: false } mostra a seção com a nota de erro do painel; o período continua para tentar outro', async () => {
    const { api } = canal(() => ({ ok: false, error: 'invalid' }))
    const lidas: LeituraDaConversa[] = []
    acompanharAtendimentosDaConversa(api, ANA, '30d', (l) => lidas.push(l))
    await esperar()
    expect(lidas).toEqual([{ chatId: ANA, periodo: '30d', ok: false }])
    const out = vista({ leitura: lidas[0] ?? null, periodo: '30d' })
    expect(tag(out, 'data-notice="atendimentos-conversa-erro"')).toContain('role="alert"')
    expect(texto(out)).toContain(ATENDIMENTOS_FALHA)
    expect(out).toContain('data-atendimentos-periodo="30d"')
    expect(out).not.toContain('data-atendimento-totais')
    expect(out).not.toContain('data-atendimentos-vazio')
  })

  it('CA11: o resto do formulário continua no painel com a seção (Salvar, Cancelar, Ver histórico, as opções)', () => {
    useAtendimento.setState({ state: stateWith([binding({ enabled: true, ligadoEm: local(10, 8, 37) })]) })
    const out = painel()
    for (const marca of ['data-atendimentos-conversa', 'data-action="atendimento-binding-save"', 'data-action="atendimento-binding-cancel"', 'data-action="atendimento-open-history"', 'data-atendimento-mode="draft"', 'data-notice="atendimento-app-open"'])
      expect(out).toContain(marca)
  })

  it('CA12: "Ver histórico" continua no rodapé e leva às Automações com a pessoa filtrada', () => {
    useAtendimento.setState({ state: stateWith([binding()]) })
    const out = painel()
    expect(texto(/<button[^>]*data-action="atendimento-open-history"[^>]*>[\s\S]*?<\/button>/.exec(out)?.[0] ?? '')).toBe('Ver histórico')
    // O clique (sem DOM aqui): o filtro da pessoa, a aba Atendimento e a rota das Automações, como antes.
    expect(painelFonte).toMatch(/data-action="atendimento-open-history"\s+onClick=\{\(\) => \{\s+void useAtendimento\.getState\(\)\.setLogChatId\(chat\.id\)\s+useAutomations\.getState\(\)\.setTab\('atendimento'\)\s+void navigate\(ROUTE_PATHS\.automacoes\)/)
  })

  it('CA13: só tokens, sem sombra, raio até 6 px, sem pílula; textos longos quebram em vez de cortar', () => {
    const lista = [at('a1', { abrirEm: 'm1', tema: 'Erro ao abrir o aplicativo no celular novo da empresa', desfecho: 'passou', detalhe: 'pediu para falar com uma pessoa', respondidoEm: local(10, 16, 2) }), at('a2', { antigo: true })]
    const outs = [vista({ leitura: lida(lista), atual: 'a1' }), vista({ leitura: lida([]) }), vista({ leitura: { chatId: ANA, periodo: '7d', ok: false } })]
    for (const out of outs) {
      expect(out).not.toContain('style=')
      expect(out).not.toMatch(/shadow|rounded-(full|lg|xl|2xl|3xl|md)|#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/)
      for (const cls of out.match(/rounded-\S+/g) ?? []) expect(cls).toMatch(/^rounded-\[var\(--radius-control\)\]/)
    }
    for (const fonte of [secaoFonte, painelFonte]) expect(fonte).not.toMatch(/shadow|rounded-full|#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/)
    // As cores da seção são só classes dos tokens (--bg-sunken, --accent, --line, --text-*, --title).
    const cores = new Set((outs[0] ?? '').match(/\b(?:text|bg|border(?:-b)?)-(?:bg-sunken|accent|line|text-faint|text-muted|text|title|rec|transparent)\b/g) ?? [])
    expect([...cores]).toEqual(expect.arrayContaining(['bg-bg-sunken', 'text-accent', 'border-line', 'text-text-faint', 'text-text-muted', 'text-title']))
    // Na largura de 300 px: a segunda linha quebra em até 2 linhas, o "quando" não quebra e o conteúdo pode encolher.
    const li = itens(outs[0] ?? '')[0] ?? ''
    expect(classes(tag(li, 'data-atendimento-segunda'))).toEqual(expect.arrayContaining(['line-clamp-2', 'text-pretty']))
    expect(classes(tag(li, 'data-atendimento-quando'))).toContain('whitespace-nowrap')
    expect(li).toMatch(/class="flex min-w-0 flex-1 flex-col gap-0\.5"/)
  })
})
