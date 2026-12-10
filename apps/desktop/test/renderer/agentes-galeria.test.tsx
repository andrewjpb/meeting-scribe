// Contrato 216 (CA6 a CA9): a galeria "Agentes prontos", o botão nas duas abas e a faixa da instalação nova (quadros 10,
// 11 e 12). Renderizado com `react-dom/server`, sem DOM: o clique é o `onClick` que o elemento recebeu na renderização (o
// `jsx` do React fica envolvido e guarda, por `data-action`, os `onClick` na ordem do HTML). O estado que um clique muda
// mora nos stores, então renderizar de novo mostra o efeito.
import type * as JsxRuntime from 'react/jsx-runtime'
import type * as JsxDevRuntime from 'react/jsx-dev-runtime'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { AGENTES_PRONTOS, modeloComoPedido, type ModeloAutomacao } from '../../src/shared/agentes-prontos'
import type { AtendimentoAgent } from '../../src/shared/atendimento'
import { EMPTY_AUTOMATIONS_STATUS, EXAMPLE_AGENTS, type Agent } from '../../src/shared/automations'
import { AgentsTab } from '../../src/renderer/src/features/agents/AgentsTab'
import { useAoVivo } from '../../src/renderer/src/features/agents/aoVivoStore'
import { useAutomations } from '../../src/renderer/src/features/agents/automationsStore'
import { devolverFocoNaAba, GaleriaProntos, teclaDaGaleria, useFaixaProntos, useGaleriaProntos } from '../../src/renderer/src/features/agents/GaleriaProntos'
import { AtendimentoTab } from '../../src/renderer/src/features/atendimento/AtendimentoTab'
import { useAtendimento } from '../../src/renderer/src/features/atendimento/atendimentoStore'
import { useWhatsApp } from '../../src/renderer/src/features/whatsapp/whatsappStore'
import type { ChatMeetings } from '../../src/renderer/src/features/chat/useChatMeetings'

vi.mock('zustand', async (original) => (await import('./zustand-ssr')).withCurrentState(await original()))

type Props = { 'data-action'?: string; 'data-agentes-prontos'?: string; onClick?: () => void; onKeyDown?: (event: unknown) => void } | null
const { cliques, teclas, guardar } = vi.hoisted(() => {
  const cliques = new Map<string, (() => void)[]>()
  /** O `onKeyDown` do contêiner da galeria, por tipo. */
  const teclas = new Map<string, (event: unknown) => void>()
  const guardar = (props: Props): void => {
    if (props?.['data-action'] && typeof props.onClick === 'function') cliques.set(props['data-action'], [...(cliques.get(props['data-action']) ?? []), props.onClick])
    if (props?.['data-agentes-prontos'] && typeof props.onKeyDown === 'function') teclas.set(props['data-agentes-prontos'], props.onKeyDown)
  }
  return { cliques, teclas, guardar }
})
vi.mock('react/jsx-runtime', async (original) => {
  const real = await original<typeof JsxRuntime>()
  const guarda =
    <F extends (...args: never[]) => unknown>(fn: F): F =>
    ((type: unknown, props: Props, ...rest: unknown[]) => {
      guardar(props)
      return (fn as unknown as (...args: unknown[]) => unknown)(type, props, ...rest)
    }) as unknown as F
  return { ...real, jsx: guarda(real.jsx), jsxs: guarda(real.jsxs) }
})
vi.mock('react/jsx-dev-runtime', async (original) => {
  const real = await original<typeof JsxDevRuntime>()
  const jsxDEV = (type: unknown, props: Props, ...rest: unknown[]): unknown => {
    guardar(props)
    return (real.jsxDEV as unknown as (...args: unknown[]) => unknown)(type, props, ...rest)
  }
  return { ...real, jsxDEV }
})

const AT = '2026-12-10T08:00:00.000Z'
const MEETINGS = {} as ChatMeetings
const agente = (id: string, campos: Partial<Agent> = {}): Agent => ({ ...(EXAMPLE_AGENTS[0] as Omit<Agent, 'id' | 'createdAt' | 'updatedAt'>), id, name: id, character: null, createdAt: AT, updatedAt: AT, ...campos })
const agenteAtendimento = (id: string, campos: Partial<AtendimentoAgent> = {}): AtendimentoAgent => ({ id, name: id, instructions: 'Regras', tone: '', never: '', model: 'haiku', character: null, createdAt: AT, updatedAt: AT, ...campos })

/** O texto que a pessoa lê, sem as marcas. */
const texto = (out: string): string => out.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, '')
const cartao = (out: string, id: string): string => new RegExp(`<li[^>]*data-agente-pronto="${id}"[\\s\\S]*?</li>`).exec(out)?.[0] ?? ''
const ids = (out: string): string[] => [...out.matchAll(/data-agente-pronto="([^"]+)"/g)].map((match) => match[1] ?? '')

/** Renderiza e devolve o HTML; os `onClick` da renderização ficam em `cliques`. */
function render(node: React.ReactNode): string {
  cliques.clear()
  teclas.clear()
  return renderToStaticMarkup(node)
}
const clicar = (action: string, index = 0): void => {
  const fn = cliques.get(action)?.[index]
  if (!fn) throw new Error(`sem clique em ${action}[${index}]`)
  fn()
}

const abaAgentes = (agents: Agent[] = []): string => {
  useAutomations.setState({ loaded: true, agents, usage: {} })
  return render(<AgentsTab meetings={MEETINGS} />)
}
const abaAtendimento = (agents: AtendimentoAgent[] = []): string => {
  useAtendimento.setState({ loaded: true, failure: null, state: { agents, bindings: [], pausedAll: false, riskAcceptedAt: null }, runtime: {}, log: [], logChatId: null })
  return render(<AtendimentoTab />)
}

const invoke = vi.fn()
/** O que o main responde: salvar devolve `salvar`; a releitura das Automações devolve a lista vazia. */
let salvar: unknown = { ok: true }
beforeAll(() => {
  vi.stubGlobal('window', { __scribeApi: { invoke, on: () => () => undefined } })
})
beforeEach(() => {
  salvar = { ok: true }
  invoke.mockReset()
  invoke.mockImplementation(async (channel: string) => {
    if (channel === 'scribe:agents-save') return salvar
    if (channel === 'scribe:atendimento-agent-save') return salvar
    if (channel === 'scribe:agents-list') return { agents: useAutomations.getState().agents, usage: {}, models: ['haiku', 'sonnet', 'opus'], mcp: false }
    if (channel === 'scribe:tasks-list' || channel === 'scribe:runs-list') return []
    if (channel === 'scribe:automations-status') return { ...EMPTY_AUTOMATIONS_STATUS }
    if (channel === 'scribe:agentes-prontos-faixa-fechar') return { ok: true }
    return undefined
  })
  useGaleriaProntos.setState({ aberta: { automacoes: false, atendimento: false }, origem: { automacoes: 'agentes-prontos-abrir', atendimento: 'agentes-prontos-abrir' }, devolverFoco: null, salvando: {}, falha: {} })
  useFaixaProntos.setState({ faixaAberta: false })
  useAoVivo.setState({ fatos: null, agora: Date.parse(AT) })
  useWhatsApp.setState({ chats: [] })
})

describe('CA6: a galeria de cada tipo', () => {
  it('Automações: os 15 na ordem do quadro 10, a frase e as quatro notas do anexo', () => {
    const out = render(<GaleriaProntos tipo="automacoes" existentes={[]} onVoltar={() => undefined} />)
    expect(ids(out)).toEqual(['triagem', 'pesquisa', 'agenda', 'redacao', 'analise', 'financeiro', 'reunioes', 'social', 'ensino', 'juridico', 'compras', 'saude', 'pessoas', 'viagens', 'geral'])
    expect(ids(out).map((id) => /<h3[^>]*>([^<]+)<\/h3>/.exec(cartao(out, id))?.[1])).toEqual(['Tadeu', 'Tuca', 'Bia', 'Lara', 'Cora', 'Tito', 'Beto', 'Guto', 'Lia', 'Joca', 'Quim', 'Graça', 'Mica', 'Nina', 'Bento'])
    const lido = texto(out)
    expect(lido).toContain('Agentes prontos')
    expect(lido).toContain('Cada agente pronto chega parado: sem agendamento, até você pedir ou agendar.')
    expect(texto(cartao(out, 'pesquisa'))).toContain('Precisa da fonte Internet ligada.')
    expect(texto(cartao(out, 'financeiro'))).toContain('Organiza e resume. Não recomenda investimento.')
    expect(texto(cartao(out, 'juridico'))).toContain('Organiza e resume. Não dá parecer jurídico.')
    expect(texto(cartao(out, 'saude'))).toContain('Organiza e resume. Não dá diagnóstico.')
    expect(out.match(/data-agente-pronto-nota/g)).toHaveLength(4)
    // O papel e o que faz, do catálogo e do anexo.
    expect(texto(cartao(out, 'analise'))).toContain('Análise')
    expect(texto(cartao(out, 'analise'))).toContain('Compara os números citados nas reuniões e aponta o que mudou.')
    expect(out.match(/data-action="agente-pronto-adicionar"/g)).toHaveLength(15)
    expect(texto(out)).not.toContain('Já adicionado')
    expect(out).toContain('data-action="agentes-prontos-voltar"')
    expect(texto(out)).toContain('Agentes')
    expect(out).not.toContain('style=')
  })

  it('Atendimento: Capi, Jaci e Gui, com "Tom" e o jeito, e a frase do atendimento', () => {
    const out = render(<GaleriaProntos tipo="atendimento" existentes={[]} onVoltar={() => undefined} />)
    expect(ids(out)).toEqual(['atendente', 'vendas', 'suporte'])
    const jeitos = { atendente: 'Acolhedora e paciente, responde com calma.', vendas: 'Confiante e cordial, conduz a conversa até o próximo passo.', suporte: 'Prestativo e rápido, explica passo a passo.' }
    for (const [id, jeito] of Object.entries(jeitos)) {
      const lido = texto(cartao(out, id))
      expect(lido).toContain('Tom')
      expect(lido).toContain(jeito)
    }
    expect(texto(out)).toContain('Agente de atendimento só responde nas conversas em que você o colocar.')
    expect(texto(out)).toContain('Atendimento')
    expect(out).not.toContain('data-agente-pronto-nota')
  })
})

describe('CA7: "Já adicionado" e o "Adicionar"', () => {
  it('com um agente vindo da Tuca, o cartão dela diz "Já adicionado" e o botão continua habilitado', () => {
    const out = render(<GaleriaProntos tipo="automacoes" existentes={[{ name: 'Tuca', fromTemplate: 'pesquisa' }]} onVoltar={() => undefined} />)
    const tuca = cartao(out, 'pesquisa')
    expect(tuca).toContain('data-agente-pronto-adicionado')
    expect(texto(tuca)).toContain('Já adicionado')
    expect(/<button[^>]*data-action="agente-pronto-adicionar"[^>]*>/.exec(tuca)?.[0]).not.toContain('disabled=""')
    expect(out.match(/data-agente-pronto-adicionado/g)).toHaveLength(1)
  })

  it('a cópia (sem `fromTemplate`) não conta como adicionado', () => {
    const out = render(<GaleriaProntos tipo="automacoes" existentes={[{ name: 'Tuca (cópia)' }]} onVoltar={() => undefined} />)
    expect(out).not.toContain('data-agente-pronto-adicionado')
  })

  it('"Adicionar" na Cora manda o pedido do CA2 pelo canal de salvar de sempre; com uma Cora, "Cora 2"', async () => {
    const cora = AGENTES_PRONTOS.find((item) => item.id === 'analise') as ModeloAutomacao
    render(<GaleriaProntos tipo="automacoes" existentes={[]} onVoltar={() => undefined} />)
    clicar('agente-pronto-adicionar', 4)
    await vi.waitFor(() => expect(invoke).toHaveBeenCalledWith('scribe:agents-save', modeloComoPedido(cora, [])))
    expect(modeloComoPedido(cora, []).name).toBe('Cora')
    invoke.mockClear()
    render(<GaleriaProntos tipo="automacoes" existentes={[{ name: 'Cora', fromTemplate: 'analise' }]} onVoltar={() => undefined} />)
    await vi.waitFor(() => expect(useGaleriaProntos.getState().salvando.analise).toBe(false))
    clicar('agente-pronto-adicionar', 4)
    await vi.waitFor(() => expect(invoke).toHaveBeenCalledWith('scribe:agents-save', expect.objectContaining({ id: null, name: 'Cora 2', fromTemplate: 'analise', character: 'analise' })))
    expect(invoke.mock.calls.filter(([channel]) => String(channel).startsWith('scribe:schedules') || String(channel).startsWith('scribe:tasks-save'))).toEqual([])
  })

  it('o de atendimento manda `scribe:atendimento-agent-save` com o personagem', async () => {
    salvar = { ok: true, agent: agenteAtendimento('jaci'), state: { agents: [], bindings: [], pausedAll: false, riskAcceptedAt: null } }
    render(<GaleriaProntos tipo="atendimento" existentes={[]} onVoltar={() => undefined} />)
    clicar('agente-pronto-adicionar', 1)
    await vi.waitFor(() => expect(invoke).toHaveBeenCalledWith('scribe:atendimento-agent-save', expect.objectContaining({ id: null, name: 'Jaci', character: 'vendas', fromTemplate: 'vendas' })))
    const [, pedido] = invoke.mock.calls.find(([channel]) => channel === 'scribe:atendimento-agent-save') ?? []
    expect(Object.keys(pedido as object).sort()).toEqual(['character', 'fromTemplate', 'id', 'instructions', 'model', 'name', 'never', 'tone'])
  })

  it('enquanto salva, o botão fica desabilitado; a recusa aparece no cartão, numa linha `role="alert"`', async () => {
    let responder: (value: unknown) => void = () => undefined
    invoke.mockImplementation((channel: string) => (channel === 'scribe:agents-save' ? new Promise((done) => (responder = done)) : Promise.resolve(undefined)))
    render(<GaleriaProntos tipo="automacoes" existentes={[]} onVoltar={() => undefined} />)
    clicar('agente-pronto-adicionar', 4)
    const salvando = render(<GaleriaProntos tipo="automacoes" existentes={[]} onVoltar={() => undefined} />)
    expect(/<button[^>]*data-action="agente-pronto-adicionar"[^>]*>/.exec(cartao(salvando, 'analise'))?.[0]).toContain('disabled=""')
    responder({ ok: false, error: 'full' })
    await vi.waitFor(() => expect(useGaleriaProntos.getState().salvando.analise).toBe(false))
    const out = render(<GaleriaProntos tipo="automacoes" existentes={[]} onVoltar={() => undefined} />)
    const cora = cartao(out, 'analise')
    expect(cora).toMatch(/<p role="alert"[^>]*>Limite de agentes atingido\.<\/p>/)
    expect(cora).toContain('text-rec')
    expect(out.match(/role="alert"/g)).toHaveLength(1)
  })
})

describe('CA8: o botão "Agentes prontos" nas duas abas', () => {
  it('Agentes: antes de "Novo agente"; abre a galeria no lugar da lista; "← Agentes" volta', () => {
    const lista = abaAgentes([agente('beto', { name: 'Beto' })])
    expect(lista.indexOf('data-action="agentes-prontos-abrir"')).toBeGreaterThan(-1)
    expect(lista.indexOf('data-action="agentes-prontos-abrir"')).toBeLessThan(lista.indexOf('data-action="agent-new"'))
    expect(lista).toContain('data-agent-card="beto"')
    clicar('agentes-prontos-abrir')
    const galeria = abaAgentes([agente('beto', { name: 'Beto' })])
    expect(galeria).toContain('data-agentes-prontos="automacoes"')
    expect(galeria).not.toContain('data-agent-card')
    expect(galeria).not.toContain('data-action="agent-new"')
    clicar('agentes-prontos-voltar')
    const volta = abaAgentes([agente('beto', { name: 'Beto' })])
    expect(volta).toContain('data-agent-card="beto"')
    expect(volta).not.toContain('data-agentes-prontos=')
  })

  it('Atendimento: antes de "Novo agente"; abre a galeria no lugar da lista; "← Atendimento" volta', () => {
    const lista = abaAtendimento()
    expect(lista.indexOf('data-action="agentes-prontos-abrir"')).toBeGreaterThan(-1)
    expect(lista.indexOf('data-action="agentes-prontos-abrir"')).toBeLessThan(lista.indexOf('data-action="atendimento-agent-new"'))
    expect(lista).toContain('data-atendimento-empty')
    clicar('agentes-prontos-abrir')
    const galeria = abaAtendimento()
    expect(galeria).toContain('data-agentes-prontos="atendimento"')
    expect(galeria).not.toContain('data-atendimento-empty')
    clicar('agentes-prontos-voltar')
    expect(abaAtendimento()).toContain('data-atendimento-empty')
  })

  it('a galeria do atendimento marca "Já adicionado" pelos agentes da aba', () => {
    useGaleriaProntos.setState({ aberta: { automacoes: false, atendimento: true } })
    const out = abaAtendimento([agenteAtendimento('capi', { name: 'Capi', character: 'atendente', fromTemplate: 'atendente' })])
    expect(cartao(out, 'atendente')).toContain('data-agente-pronto-adicionado')
    expect(cartao(out, 'vendas')).not.toContain('data-agente-pronto-adicionado')
  })
})

describe('CA9: a faixa da instalação nova', () => {
  const FRASE = 'Estes três já vieram prontos. Veja os outros em Agentes prontos.'

  it('aberta, aparece nas duas abas acima da lista; o X na aba Agentes fecha pelo canal, sem corpo, e some nas duas', async () => {
    useFaixaProntos.setState({ faixaAberta: true })
    const agentes = abaAgentes([agente('beto', { name: 'Beto' })])
    const atendimento = abaAtendimento([agenteAtendimento('capi', { name: 'Capi' })])
    for (const out of [agentes, atendimento]) {
      expect(out).toContain('data-agentes-prontos-faixa')
      const faixa = /<div data-agentes-prontos-faixa[\s\S]*?<\/div><\/div>/.exec(out)?.[0] ?? ''
      expect(texto(faixa)).toContain(FRASE)
      expect(faixa).toContain('aria-label="Fechar o aviso"')
    }
    expect(agentes.indexOf('data-agentes-prontos-faixa')).toBeLessThan(agentes.indexOf('data-agent-card'))
    expect(atendimento.indexOf('data-agentes-prontos-faixa')).toBeLessThan(atendimento.indexOf('data-atendimento-agent='))
    abaAgentes([agente('beto', { name: 'Beto' })])
    clicar('agentes-prontos-faixa-fechar')
    await vi.waitFor(() => expect(invoke).toHaveBeenCalledWith('scribe:agentes-prontos-faixa-fechar'))
    expect(invoke.mock.calls.find(([channel]) => channel === 'scribe:agentes-prontos-faixa-fechar')).toEqual(['scribe:agentes-prontos-faixa-fechar'])
    expect(abaAgentes([agente('beto', { name: 'Beto' })])).not.toContain('data-agentes-prontos-faixa')
    expect(abaAtendimento([agenteAtendimento('capi', { name: 'Capi' })])).not.toContain('data-agentes-prontos-faixa')
  })

  it('o link "Agentes prontos" da faixa abre a galeria da aba', () => {
    useFaixaProntos.setState({ faixaAberta: true })
    abaAtendimento()
    clicar('agentes-prontos-faixa-abrir')
    expect(useGaleriaProntos.getState().aberta).toEqual({ automacoes: false, atendimento: true })
  })

  it('fechada, não aparece em nenhuma aba', () => {
    expect(abaAgentes([agente('beto', { name: 'Beto' })])).not.toContain('data-agentes-prontos-faixa')
    expect(abaAtendimento()).not.toContain('data-agentes-prontos-faixa')
  })

  it('o estado vem de `scribe:agentes-prontos-estado`', async () => {
    invoke.mockImplementation(async (channel: string) => (channel === 'scribe:agentes-prontos-estado' ? { faixaAberta: true } : undefined))
    await useFaixaProntos.getState().carregar()
    expect(invoke).toHaveBeenCalledWith('scribe:agentes-prontos-estado')
    expect(useFaixaProntos.getState().faixaAberta).toBe(true)
  })
})

describe('adendo 2 (B1): "Adicionar" nunca fica preso em "salvando"', () => {
  it('o salvar rejeita: o cartão mostra a falha genérica, o botão volta e o segundo clique cria e vira "Já adicionado"', async () => {
    invoke.mockImplementationOnce(() => Promise.reject(new Error('locked')))
    render(<GaleriaProntos tipo="automacoes" existentes={[]} onVoltar={() => undefined} />)
    clicar('agente-pronto-adicionar', 4)
    await vi.waitFor(() => expect(useGaleriaProntos.getState().salvando.analise).toBe(false))
    const falhou = cartao(render(<GaleriaProntos tipo="automacoes" existentes={[]} onVoltar={() => undefined} />), 'analise')
    expect(falhou).toMatch(/<p role="alert"[^>]*>Não foi possível salvar\.<\/p>/)
    expect(falhou).not.toContain('locked')
    expect(/<button[^>]*data-action="agente-pronto-adicionar"[^>]*>/.exec(falhou)?.[0]).not.toContain('disabled=""')
    clicar('agente-pronto-adicionar', 4)
    await vi.waitFor(() => expect(invoke.mock.calls.filter(([channel]) => channel === 'scribe:agents-save')).toHaveLength(2))
    await vi.waitFor(() => expect(useGaleriaProntos.getState().salvando.analise).toBe(false))
    const depois = cartao(render(<GaleriaProntos tipo="automacoes" existentes={[{ name: 'Cora', fromTemplate: 'analise' }]} onVoltar={() => undefined} />), 'analise')
    expect(depois).not.toContain('role="alert"')
    expect(depois).toContain('data-agente-pronto-adicionado')
  })

  it('dois cliques seguidos criam um agente só', async () => {
    render(<GaleriaProntos tipo="automacoes" existentes={[]} onVoltar={() => undefined} />)
    clicar('agente-pronto-adicionar', 4)
    clicar('agente-pronto-adicionar', 4)
    await vi.waitFor(() => expect(useGaleriaProntos.getState().salvando.analise).toBe(false))
    expect(invoke.mock.calls.filter(([channel]) => channel === 'scribe:agents-save')).toHaveLength(1)
  })
})

describe('adendo 2 (B2): cada botão diz o que adiciona', () => {
  it('"Adicionar Beto" no nome acessível, "Adicionar" visível; "Beto já adicionado" para o leitor de tela', () => {
    const out = render(<GaleriaProntos tipo="automacoes" existentes={[{ name: 'Beto', fromTemplate: 'reunioes' }]} onVoltar={() => undefined} />)
    const beto = cartao(out, 'reunioes')
    expect(/<button[^>]*data-action="agente-pronto-adicionar"[^>]*>/.exec(beto)?.[0]).toContain('aria-label="Adicionar Beto"')
    expect(texto(/<button[^>]*data-action="agente-pronto-adicionar"[\s\S]*?<\/button>/.exec(beto)?.[0] ?? '')).toBe('Adicionar')
    expect(beto).toContain('<span aria-hidden="true">Já adicionado</span><span class="sr-only">Beto já adicionado</span>')
    expect(out.match(/aria-label="Adicionar [^"]+"/g)).toHaveLength(15)
    const atendimento = render(<GaleriaProntos tipo="atendimento" existentes={[]} onVoltar={() => undefined} />)
    expect(atendimento).toContain('aria-label="Adicionar Jaci"')
  })
})

describe('adendo 2 (B3): foco e Esc na galeria', () => {
  it('a tecla: Esc fecha; não fecha com o Esc já tratado dentro, com um "Adicionar" em curso, nem com outra tecla', () => {
    expect(teclaDaGaleria('Escape', false, false)).toBe('fechar')
    expect(teclaDaGaleria('Escape', true, false)).toBeNull()
    expect(teclaDaGaleria('Escape', false, true)).toBeNull()
    expect(teclaDaGaleria('Enter', false, false)).toBeNull()
  })

  it('o Esc no contêiner da galeria chama o voltar e marca o evento como tratado', () => {
    const voltar = vi.fn()
    render(<GaleriaProntos tipo="automacoes" existentes={[]} onVoltar={voltar} />)
    const tecla = teclas.get('automacoes')
    const preventDefault = vi.fn()
    tecla?.({ key: 'Escape', defaultPrevented: false, preventDefault })
    expect(voltar).toHaveBeenCalledTimes(1)
    expect(preventDefault).toHaveBeenCalledTimes(1)
    tecla?.({ key: 'Escape', defaultPrevented: true, preventDefault })
    useGaleriaProntos.setState({ salvando: { analise: true } })
    tecla?.({ key: 'Escape', defaultPrevented: false, preventDefault })
    expect(voltar).toHaveBeenCalledTimes(1)
  })

  it('o "voltar" da aba fecha pedindo o foco de volta para quem abriu (o botão ou o link da faixa)', () => {
    abaAgentes()
    clicar('agentes-prontos-abrir')
    expect(useGaleriaProntos.getState()).toMatchObject({ aberta: { automacoes: true }, origem: { automacoes: 'agentes-prontos-abrir' }, devolverFoco: null })
    abaAgentes()
    clicar('agentes-prontos-voltar')
    expect(useGaleriaProntos.getState()).toMatchObject({ aberta: { automacoes: false }, devolverFoco: 'automacoes' })
    useGaleriaProntos.getState().focoDevolvido()
    useFaixaProntos.setState({ faixaAberta: true })
    abaAtendimento()
    clicar('agentes-prontos-faixa-abrir')
    expect(useGaleriaProntos.getState().origem.atendimento).toBe('agentes-prontos-faixa-abrir')
    abaAtendimento()
    clicar('agentes-prontos-voltar')
    expect(useGaleriaProntos.getState().devolverFoco).toBe('atendimento')
  })

  it('devolverFocoNaAba foca quem abriu e, sem ele, o botão "Agentes prontos"', () => {
    const botao = { focus: vi.fn() }
    const link = { focus: vi.fn() }
    const raiz = { querySelector: (sel: string) => (sel === '[data-action="agentes-prontos-faixa-abrir"]' ? link : sel === '[data-action="agentes-prontos-abrir"]' ? botao : null) }
    devolverFocoNaAba(raiz as unknown as HTMLElement, 'agentes-prontos-faixa-abrir')
    expect(link.focus).toHaveBeenCalledTimes(1)
    const semFaixa = { querySelector: (sel: string) => (sel === '[data-action="agentes-prontos-abrir"]' ? botao : null) }
    devolverFocoNaAba(semFaixa as unknown as HTMLElement, 'agentes-prontos-faixa-abrir')
    expect(botao.focus).toHaveBeenCalledTimes(1)
  })
})
