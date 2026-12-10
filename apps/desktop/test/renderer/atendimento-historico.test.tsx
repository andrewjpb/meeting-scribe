// Contrato 235 (CA1 a CA12): o histórico da aba Atendimento com uma linha por atendimento, renderizado com
// `react-dom/server` (sem DOM nos testes). O que depende de clique, Enter e hover está nas funções puras de `format.ts`
// (`destinoDaLinha`, `teclaAbreALinha`) e em `acompanharAtendimentos`; o resto se confere no HTML.
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ATENDIMENTO_BINDING_DEFAULTS, type AtendimentoListado, type AtendimentoState, type AtendimentosTotais } from '../../src/shared/atendimento'
import { ROUTE_PATHS } from '../../src/shared/routes'
import type { WhatsAppChat } from '../../src/shared/whatsapp'
import { acompanharAtendimentos, AtendimentoLog } from '../../src/renderer/src/features/atendimento/AtendimentoLog'
import { ATENDIMENTOS_FILTROS_INICIAIS, useAtendimento } from '../../src/renderer/src/features/atendimento/atendimentoStore'
import { destinoDaLinha, opcoesDesfechos, opcoesPessoas, teclaAbreALinha, temFiltro, textoCorte, vazioDoHistorico } from '../../src/renderer/src/features/atendimento/format'
import { useWhatsApp } from '../../src/renderer/src/features/whatsapp/whatsappStore'
// O texto do arquivo (`?raw`), para as classes que só o print real mostra funcionando.
import fonte from '../../src/renderer/src/features/atendimento/AtendimentoLog.tsx?raw'

vi.mock('zustand', async (original) => (await import('./zustand-ssr')).withCurrentState(await original()))

const ANA = '5511911110000@s.whatsapp.net'
const BRUNO = '5511922220000@s.whatsapp.net'
const CARLA = '5511933330000@s.whatsapp.net'
const CHATS = [
  { id: ANA, name: 'Ana Souza', kind: 'person', unread: 0, lastMessage: null },
  { id: BRUNO, name: 'Bruno Lima', kind: 'person', unread: 0, lastMessage: null },
] as unknown as WhatsAppChat[]
const AT = '2026-12-09T10:00:00.000Z'
const STATE: AtendimentoState = {
  agents: [
    { id: 'ag-1', name: 'Capi', instructions: 'Regras', tone: '', never: '', model: 'haiku', createdAt: AT, updatedAt: AT },
    { id: 'ag-2', name: 'Jaci', instructions: 'Regras', tone: '', never: '', model: 'haiku', createdAt: AT, updatedAt: AT },
  ],
  bindings: [{ ...ATENDIMENTO_BINDING_DEFAULTS, chatId: ANA, agentId: 'ag-1', mode: 'auto', pausedUntil: null, updatedAt: AT }],
  pausedAll: false,
  riskAcceptedAt: AT,
}
const TOTAIS: AtendimentosTotais = { chegaram: 3, respondidos: 1, naoRespondidos: 2, esperaMediaMs: 42_000 }
const AGORA = Date.now()
const iso = (msAtras: number): string => new Date(AGORA - msAtras).toISOString()
/** Um texto de mensagem que nunca pode aparecer na tabela (CA11). */
const MENSAGEM = 'Deixei o pacote na portaria.'

const at = (extra: Partial<AtendimentoListado> = {}): AtendimentoListado => ({
  id: 'm1',
  chatId: ANA,
  agentId: 'ag-1',
  desfecho: 'respondeu',
  chegouEm: iso(10 * 60_000),
  mensagens: 1,
  registradoEm: iso(9 * 60_000),
  ...extra,
})

const LISTA: AtendimentoListado[] = [
  at({ id: 'm3', desfecho: 'nao-respondeu', semResposta: 'limite', chegouEm: iso(4 * 60_000 + 30_000), abrirEm: 'm3' }),
  at({ id: 'm2', chatId: BRUNO, agentId: 'ag-2', desfecho: 'propos', proposta: 'enviada', tema: 'Orçamento de site institucional', mensagens: 2, respondidoEm: iso(9 * 60_000), abrirEm: 'm2' }),
  at({ id: 'm1', chatId: CARLA, agentId: 'apagado', desfecho: 'respondeu', antigo: true }),
]

const html = (): string =>
  renderToStaticMarkup(
    <MemoryRouter>
      <AtendimentoLog />
    </MemoryRouter>,
  )
/** O texto que a pessoa lê, sem as marcas. */
const texto = (out: string): string => out.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, '')
/** A tag de abertura do primeiro elemento com o atributo. */
const tag = (out: string, attr: string): string => new RegExp(`<[^>]*${attr}[^>]*>`).exec(out)?.[0] ?? ''
const classes = (fragment: string): string[] => (/class="([^"]*)"/.exec(fragment)?.[1] ?? '').replace(/&amp;/g, '&').replace(/&gt;/g, '>').split(/\s+/)
/** As linhas do corpo, cada uma com o HTML inteiro do `<tr>`. */
const linhas = (out: string): string[] => out.match(/<tr data-atendimento-log-row[\s\S]*?<\/tr>/g) ?? []
/** As células de uma linha, pelo `data-atendimento-log-cell`. */
const celula = (linha: string, nome: string): string => new RegExp(`<td data-atendimento-log-cell="${nome}"[\\s\\S]*?</td>`).exec(linha)?.[0] ?? ''

beforeEach(() => {
  vi.stubGlobal('window', { __scribeApi: { invoke: vi.fn(), on: () => () => undefined } })
  useWhatsApp.setState({ chats: CHATS })
  useAtendimento.setState({ loaded: true, state: STATE, atendimentos: LISTA, atendimentosTotal: LISTA.length, totais: TOTAIS, filtros: ATENDIMENTOS_FILTROS_INICIAIS })
})
afterEach(() => vi.unstubAllGlobals())

describe('renderer: o histórico com uma linha por atendimento (contrato 235)', () => {
  it('CA1: título, a frase à direita, os filtros, os totais e a tabela com as colunas na ordem', () => {
    const out = html()
    expect(tag(out, 'data-atendimento-log="true"')).toContain('<section')
    const lido = texto(out)
    expect(lido).toContain('Histórico')
    expect(lido).toContain('Uma linha por atendimento. Clique para abrir na conversa.')
    expect(out).toContain('data-atendimento-log-filtros')
    expect(out).toContain('data-atendimento-totais')
    const thead = /<thead>[\s\S]*?<\/thead>/.exec(out)?.[0] ?? ''
    expect([...thead.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((m) => texto(m[1] ?? ''))).toEqual(['Quando', 'Pessoa', 'Agente', 'Desfecho', 'Espera', 'Tema', 'Detalhe', 'Abrir'])
    // A ordem: título, filtros, totais, tabela.
    const ordem = ['Uma linha por atendimento', 'data-atendimento-log-filtros', 'data-atendimento-totais', 'data-atendimento-log-table'].map((marca) => out.indexOf(marca))
    expect(ordem).toEqual([...ordem].sort((a, b) => a - b))
  })

  it('CA2: cada linha traz desfecho e conversa nos atributos, quando, pessoa, agente, as peças, o tema ou "—" e o detalhe', () => {
    const [semResposta, proposta, antiga] = linhas(html())
    expect(tag(semResposta ?? '', 'data-atendimento-log-row')).toContain(`data-atendimento-log-chat="${ANA}"`)
    expect(tag(semResposta ?? '', 'data-atendimento-log-row="nao-respondeu"')).toContain('data-atendimento-log-motivo="limite"')
    expect(texto(celula(semResposta ?? '', 'quando'))).toMatch(/^Hoje, \d\d:\d\d$/)
    expect(texto(celula(semResposta ?? '', 'pessoa'))).toBe('Ana Souza')
    expect(texto(celula(semResposta ?? '', 'agente'))).toBe('Capi')
    expect(celula(semResposta ?? '', 'desfecho')).toContain('data-atendimento-desfecho="nao-respondeu"')
    // A espera correndo, no modo curto ("há 4 min"; o relógio dos selos é o do carregamento do módulo, alguns ms antes).
    expect(celula(semResposta ?? '', 'espera')).toContain('data-atendimento-espera="correndo"')
    expect(texto(celula(semResposta ?? '', 'espera'))).toBe('há 4 min')
    expect(texto(celula(semResposta ?? '', 'tema'))).toBe('—')
    expect(texto(celula(semResposta ?? '', 'detalhe'))).toBe('limite de respostas atingido')

    expect(tag(proposta ?? '', 'data-atendimento-log-row')).toContain('data-atendimento-log-row="propos"')
    expect(tag(proposta ?? '', 'data-atendimento-log-row')).not.toContain('data-atendimento-log-motivo')
    expect(texto(celula(proposta ?? '', 'agente'))).toBe('Jaci')
    expect(texto(celula(proposta ?? '', 'espera'))).toBe('1 min')
    expect(texto(celula(proposta ?? '', 'tema'))).toBe('Orçamento de site institucional')
    expect(texto(celula(proposta ?? '', 'detalhe'))).toBe('você enviou a proposta · 2 mensagens')

    // Sem nome na lista, o número; agente apagado; a linha antiga com o detalhe apagado.
    expect(texto(celula(antiga ?? '', 'pessoa'))).toBe('5511933330000')
    expect(texto(celula(antiga ?? '', 'agente'))).toBe('Agente excluído')
    expect(texto(celula(antiga ?? '', 'espera'))).toBe('—')
    expect(texto(celula(antiga ?? '', 'detalhe'))).toBe('registro de antes da atualização')
    expect(classes(/<div[^>]*>/.exec(celula(antiga ?? '', 'detalhe'))?.[0] ?? '')).toContain('text-text-faint')
    expect(classes(/<div[^>]*>/.exec(celula(proposta ?? '', 'detalhe'))?.[0] ?? '')).toContain('text-text')
  })

  it('CA3: três seletores com as opções fixas e o período em segmentado; o filtro ativo ganha a borda --accent e o "Limpar filtros"', () => {
    let out = html()
    const pessoas = /<select id="atendimento-log-pessoa"[\s\S]*?<\/select>/.exec(out)?.[0] ?? ''
    // Com vínculo (Ana) e com atendimento carregado (Bruno, e a Carla pelo número), em ordem de nome.
    expect([...pessoas.matchAll(/<option[^>]*>([^<]*)<\/option>/g)].map((m) => m[1])).toEqual(['Todas as pessoas', '5511933330000', 'Ana Souza', 'Bruno Lima'])
    const agentes = /<select id="atendimento-log-agente"[\s\S]*?<\/select>/.exec(out)?.[0] ?? ''
    expect([...agentes.matchAll(/<option[^>]*>([^<]*)<\/option>/g)].map((m) => m[1])).toEqual(['Todos os agentes', 'Capi', 'Jaci'])
    expect(opcoesDesfechos().map((o) => o.label)).toEqual(['Todos os desfechos', 'Respondeu', 'Propôs', 'Passou para você', 'Não respondeu', 'Cancelou', 'Falhou'])
    for (const [valor, rotulo] of [
      ['hoje', 'Hoje'],
      ['7d', '7 dias'],
      ['30d', '30 dias'],
    ]) {
      expect(tag(out, `data-atendimento-log-periodo="${valor}"`)).toContain(`aria-pressed="${valor === '7d'}"`)
      expect(out).toMatch(new RegExp(`data-atendimento-log-periodo="${valor}"[^>]*>${rotulo}<`))
    }
    expect(out).not.toContain('data-atendimento-log-filtro-ativo')
    expect(out).not.toContain('Limpar filtros')

    useAtendimento.setState({ filtros: { periodo: '7d', chatId: ANA, desfecho: 'nao-respondeu' } })
    out = html()
    expect(classes(tag(out, 'data-atendimento-log-filtro="pessoa"'))).toContain('[&>select]:border-accent')
    expect(classes(tag(out, 'data-atendimento-log-filtro="desfecho"'))).toContain('[&>select]:border-accent')
    expect(classes(tag(out, 'data-atendimento-log-filtro="agente"'))).not.toContain('[&>select]:border-accent')
    expect(tag(out, 'data-action="atendimento-log-limpar"')).toContain('text-accent')
    expect(texto(out)).toContain('Limpar filtros')
    // Só o período trocado não conta como filtro.
    const soPeriodo: { chatId?: string; periodo: string } = { periodo: '30d' }
    expect(temFiltro(soPeriodo)).toBe(false)
  })

  it('CA3: cada mudança chama setFiltros com o campo (vazio tira o filtro) e "Limpar filtros" chama limparFiltros', async () => {
    // Sem DOM não há onChange; confere-se o caminho no código e a ação do store que ele chama.
    expect(fonte).toContain("setFiltros({ chatId: value || undefined })")
    expect(fonte).toContain("setFiltros({ agentId: value || undefined })")
    expect(fonte).toContain('setFiltros({ desfecho: (value || undefined)')
    expect(fonte).toContain('setFiltros({ periodo })')
    expect(fonte).toContain('limparFiltros()')
    const invoke = vi.fn().mockResolvedValue({ ok: true, atendimentos: [], total: 0, totais: TOTAIS })
    vi.stubGlobal('window', { __scribeApi: { invoke, on: () => () => undefined } })
    const vazio: string = ''
    await useAtendimento.getState().setFiltros({ chatId: vazio || undefined })
    expect(useAtendimento.getState().filtros).toEqual({ periodo: '7d' })
  })

  it('CA4: a peça Totais mostra os totais do store', () => {
    const totais = texto(/<p data-atendimento-totais[\s\S]*?<\/p>/.exec(html())?.[0] ?? '')
    expect(totais).toContain('3 chegaram')
    expect(totais).toContain('1 respondido')
    expect(totais).toContain('2 sem resposta')
    expect(totais).toContain('42 s de espera média')
  })

  it('CA5: linha com abrirEm é focável, com a dica, o hover em --bg-sunken e a seta que vai a --accent; sem abrirEm, nada disso', () => {
    const [comAbrir, , semAbrir] = linhas(html())
    const tr = tag(comAbrir ?? '', 'data-atendimento-log-row')
    expect(tr).toContain('tabindex="0"')
    expect(tr).toContain('data-atendimento-log-abrir="m3"')
    expect(tr).toContain('title="Abrir na conversa"')
    expect(classes(tr)).toEqual(expect.arrayContaining(['group', 'cursor-pointer', 'hover:bg-bg-sunken']))
    const seta = /<svg[^>]*lucide-chevron-right[^>]*>/.exec(comAbrir ?? '')?.[0] ?? ''
    expect(classes(seta)).toEqual(expect.arrayContaining(['text-text-faint', 'group-hover:text-accent']))
    const trSem = tag(semAbrir ?? '', 'data-atendimento-log-row')
    expect(trSem).not.toContain('tabindex')
    expect(trSem).not.toContain('cursor-pointer')
    expect(semAbrir).not.toContain('lucide-chevron-right')
  })

  it('CA5: o clique e o Enter levam ao WhatsApp com a conversa e a mensagem; outra tecla não', () => {
    expect(destinoDaLinha({ chatId: ANA, abrirEm: 'm3' })).toEqual({ to: ROUTE_PATHS.whatsapp, state: { chatId: ANA, messageId: 'm3' } })
    expect(destinoDaLinha({ chatId: ANA })).toBeNull()
    expect(teclaAbreALinha('Enter')).toBe(true)
    expect(teclaAbreALinha(' ')).toBe(false)
    expect(teclaAbreALinha('Tab')).toBe(false)
    expect(fonte).toContain('navigate(para.to, { state: para.state })')
  })

  it('CA6: sem atendimento e sem filtro, o vazio de hoje; com filtro, a frase do quadro 07 com "Limpar filtros", sem totais nem tabela', () => {
    useAtendimento.setState({ atendimentos: [], atendimentosTotal: 0 })
    let out = html()
    expect(tag(out, 'data-atendimento-log-empty')).toContain('data-atendimento-log-empty="nenhum"')
    expect(texto(out)).toContain('Nada aconteceu ainda.')
    expect(out).not.toContain('data-atendimento-log-table')

    useAtendimento.setState({ filtros: { periodo: 'hoje', chatId: BRUNO, desfecho: 'cancelou' } })
    out = html()
    const vazio = /<p data-atendimento-log-empty="filtros"[\s\S]*?<\/p>/.exec(out)?.[0] ?? ''
    expect(texto(vazio)).toBe('Nenhum atendimento com estes filtros. Limpar filtros')
    expect(vazio).toContain('data-action="atendimento-log-limpar"')
    expect(out).not.toContain('data-atendimento-totais')
    expect(out).not.toContain('data-atendimento-log-table')
    expect(vazioDoHistorico(0, { periodo: '7d' })).toBe('nenhum')
    expect(vazioDoHistorico(0, { periodo: '30d' })).toBe('filtros')
    expect(vazioDoHistorico(2, { periodo: '7d', agentId: 'x' })).toBeNull()
  })

  it('CA7: com mais atendimentos que a lista, o rodapé do corte', () => {
    useAtendimento.setState({ atendimentosTotal: 340 })
    expect(texto(/<p data-atendimento-log-corte[^>]*>[^<]*<\/p>/.exec(html())?.[0] ?? '')).toBe('Mostrando os 3 mais recentes de 340.')
    expect(textoCorte(200, 200)).toBeNull()
    useAtendimento.setState({ atendimentosTotal: 3 })
    expect(html()).not.toContain('data-atendimento-log-corte')
  })

  it('CA8: larguras fixas, corte com reticências em Pessoa e Agente, Tema em 2 linhas e Detalhe em 3, filtros de 200 px que quebram', () => {
    const out = html()
    expect(classes(tag(out, 'data-atendimento-log-table'))).toEqual(expect.arrayContaining(['w-full', 'table-fixed']))
    const cols = [...(/<colgroup>[\s\S]*?<\/colgroup>/.exec(out)?.[0] ?? '').matchAll(/<col(?: class="([^"]*)")?\/>/g)].map((m) => m[1] ?? '')
    expect(cols).toEqual(['w-[104px]', 'w-[120px]', 'w-[72px]', 'w-[148px]', 'w-[84px]', '', '', 'w-[22px]'])
    const [linha] = linhas(out)
    expect(classes(celula(linha ?? '', 'pessoa'))).toContain('truncate')
    expect(classes(celula(linha ?? '', 'agente'))).toContain('truncate')
    const [, proposta] = linhas(out)
    expect(celula(proposta ?? '', 'tema')).toContain('line-clamp-2')
    expect(celula(proposta ?? '', 'detalhe')).toContain('line-clamp-3')
    expect(classes(tag(out, 'data-atendimento-log-filtros'))).toEqual(expect.arrayContaining(['flex', 'flex-wrap']))
    expect(classes(tag(out, 'data-atendimento-log-filtro="pessoa"'))).toEqual(expect.arrayContaining(['[&>select]:w-[200px]', '[&>select]:min-w-0']))
  })

  it('CA9: ao montar lê os atendimentos e relê a cada "scribe:atendimento-changed"; desmontada, para de ouvir; o relógio anda', () => {
    const ouvintes = new Map<string, () => void>()
    const desligar = vi.fn()
    const on = vi.fn((canal: string, ouvinte: () => void) => {
      ouvintes.set(canal, ouvinte)
      return desligar
    })
    vi.stubGlobal('window', { __scribeApi: { invoke: vi.fn().mockResolvedValue({ ok: true, atendimentos: [], total: 0, totais: TOTAIS }), on } })
    const load = vi.fn().mockResolvedValue(undefined)
    useAtendimento.setState({ loadAtendimentos: load })
    const parar = acompanharAtendimentos()
    expect(load).toHaveBeenCalledTimes(1)
    expect(on).toHaveBeenCalledWith('scribe:atendimento-changed', expect.any(Function))
    ouvintes.get('scribe:atendimento-changed')?.()
    expect(load).toHaveBeenCalledTimes(2)
    parar()
    expect(desligar).toHaveBeenCalledTimes(1)
    expect(fonte).toContain('useEffect(acompanharAtendimentos, [])')
    expect(fonte).toContain('useAtendimentoTicker()')
    expect(fonte).toContain('useAtendimentoNow()')
  })

  it('CA10: vindo de "Ver histórico", o seletor de pessoas mostra a pessoa (mesmo sem vínculo nem atendimento na lista)', () => {
    const DIEGO = '5511944440000@s.whatsapp.net'
    useWhatsApp.setState({ chats: [...CHATS, { id: DIEGO, name: 'Diego Prado', kind: 'person', unread: 0, lastMessage: null } as unknown as WhatsAppChat] })
    useAtendimento.setState({ filtros: { periodo: '7d', chatId: DIEGO }, atendimentos: [] })
    const out = html()
    expect(out).toMatch(new RegExp(`<option value="${DIEGO}" selected="">Diego Prado</option>`))
    expect(opcoesPessoas({ vinculos: [], atendimentos: [], filtrada: DIEGO }, []).map((o) => o.value)).toEqual(['', DIEGO])
  })

  it('CA11: nenhuma célula mostra texto de mensagem, nem o telefone de quem tem nome', () => {
    useAtendimento.setState({ atendimentos: [at({ id: MENSAGEM, abrirEm: MENSAGEM, desfecho: 'passou', detalhe: 'pediu para falar com você' })] })
    const out = html()
    const corpo = texto(/<tbody>[\s\S]*?<\/tbody>/.exec(out)?.[0] ?? '')
    expect(corpo).not.toContain(MENSAGEM)
    expect(corpo).not.toContain('5511911110000')
    expect(corpo).toContain('Ana Souza')
  })

  it('CA12: só tokens, sem sombra, raio até 6 px e sem pílula; nada de estilo em linha', () => {
    const out = html()
    expect(out).not.toContain('style=')
    expect(fonte).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/)
    expect(fonte).not.toMatch(/\b(shadow|ring)-/)
    expect(fonte).not.toMatch(/rounded-(full|lg|xl|md|\[(?:[7-9]|\d\d)px\])/)
    // As cores usadas vêm todas das utilidades ligadas aos tokens.
    const cores = new Set([...fonte.matchAll(/\b(?:text|bg|border)-(?!\[|collapse|left|\d)([a-z-]+)/g)].map((m) => m[1]).filter((cor) => cor !== 'b'))
    expect([...cores].sort()).toEqual(['accent', 'bg-sunken', 'line', 'line-strong', 'text', 'text-faint', 'text-muted', 'title'].sort())
  })
})
