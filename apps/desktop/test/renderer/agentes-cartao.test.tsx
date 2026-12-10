// Contrato 212 (agentes-personagem, CA1 a CA7): as listas de agentes em cartões ao vivo, renderizadas com
// `react-dom/server` (sem DOM) e os stores semeados por `setState`. Os horários são de parede no fuso do processo, o
// mesmo que a tela usa (`Intl.DateTimeFormat().resolvedOptions().timeZone`); o "agora" é 09/12/2026 11:00.
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeAll, beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest'
import type { AgentesAoVivo, FatosAtendimento, FatosAutomacao, PoseAoVivo } from '../../src/shared/agentes-ao-vivo'
import { ATENDIMENTO_BINDING_DEFAULTS, type AtendimentoAgent, type AtendimentoBinding } from '../../src/shared/atendimento'
import { EXAMPLE_AGENTS, type Agent } from '../../src/shared/automations'
import { CHARACTER_POSES, type CharacterId, type CharacterPose } from '../../src/shared/personagens'
import type { WhatsAppChat } from '../../src/shared/whatsapp'
import { AgentsTab, duplicateAgentInput, toInput as agentToInput } from '../../src/renderer/src/features/agents/AgentsTab'
import { AO_VIVO_TICK_MS, entrarNaTela, useAoVivo } from '../../src/renderer/src/features/agents/aoVivoStore'
import { useAutomations } from '../../src/renderer/src/features/agents/automationsStore'
import { AtendimentoTab, duplicateInput, toInput } from '../../src/renderer/src/features/atendimento/AtendimentoTab'
import { useAtendimento } from '../../src/renderer/src/features/atendimento/atendimentoStore'
import { useWhatsApp } from '../../src/renderer/src/features/whatsapp/whatsappStore'
import type { ChatMeetings } from '../../src/renderer/src/features/chat/useChatMeetings'

vi.mock('zustand', async (original) => (await import('./zustand-ssr')).withCurrentState(await original()))

/** Hora de parede no fuso do processo, em 09/12/2026 (ou no dia pedido). */
const as = (hora: number, minuto = 0, segundo = 0, dia = 9): number => new Date(2026, 11, dia, hora, minuto, segundo).getTime()
const iso = (ms: number): string => new Date(ms).toISOString()
const AGORA = as(11)
const AT = iso(as(8))

const MARINA = '5511911110000@s.whatsapp.net'
const CHATS = [{ id: MARINA, name: 'Marina Alves', kind: 'person', unread: 0, lastMessage: null }] as unknown as WhatsAppChat[]

const automacao = (agentId: string, fatos: Partial<FatosAutomacao> = {}): FatosAutomacao => ({
  agentId,
  rodandoDesde: null,
  ultimaFalhouEm: null,
  ultimaExecucaoEm: null,
  proximaEm: null,
  gatilho: 'horario',
  agendamentos: { total: 1, ligados: 1 },
  pausaGeral: false,
  hoje: { execucoes: 0, falhas: 0 },
  ...fatos,
})

const atendimento = (agentId: string, fatos: Partial<FatosAtendimento> = {}): FatosAtendimento => ({
  agentId,
  respondendo: [],
  passadas: [],
  conversas: { ligadas: 2, ativas: 2, pausadoAte: null },
  pausaGeral: false,
  ultimaRespostaEm: null,
  hoje: { respostas: 0, passadas: 0 },
  ...fatos,
})

const aoVivo = (automacoes: FatosAutomacao[], atendimentos: FatosAtendimento[] = []): AgentesAoVivo => ({ geradoEm: iso(AGORA), automacoes, atendimento: atendimentos })

const agente = (id: string, campos: Partial<Agent> = {}): Agent => ({ ...(EXAMPLE_AGENTS[0] as Omit<Agent, 'id' | 'createdAt' | 'updatedAt'>), id, name: id, character: null, web: false, createdAt: AT, updatedAt: AT, ...campos })

const agenteAtendimento = (id: string, character: CharacterId | null, campos: Partial<AtendimentoAgent> = {}): AtendimentoAgent => ({
  id,
  name: id,
  instructions: 'Tira dúvidas de preço e prazo da loja\nSegunda linha',
  tone: '',
  never: '',
  model: 'haiku',
  character,
  createdAt: AT,
  updatedAt: AT,
  ...campos,
})

const ligacao = (agentId: string, chatId: string, mode: 'auto' | 'draft' = 'auto'): AtendimentoBinding => ({ ...ATENDIMENTO_BINDING_DEFAULTS, chatId, agentId, mode, updatedAt: AT })

/** O texto que a pessoa lê, sem as marcas. */
const texto = (out: string): string => out.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, '')
/** O HTML do cartão (o `<li>`) com o atributo. */
const cartao = (out: string, attr: string): string => new RegExp(`<li[^>]*${attr}[\\s\\S]*?</li>`).exec(out)?.[0] ?? ''
const valor = (out: string, name: string): string | null => new RegExp(`${name}="([^"]*)"`).exec(out)?.[1] ?? null

const agentes = (lista: Agent[], usage: Record<string, string[]> = {}): string => {
  useAutomations.setState({ loaded: true, agents: lista, usage })
  return renderToStaticMarkup(<AgentsTab meetings={{} as ChatMeetings} />)
}

const atendimentos = (lista: AtendimentoAgent[], bindings: AtendimentoBinding[]): string => {
  useAtendimento.setState({ loaded: true, failure: null, state: { agents: lista, bindings, pausedAll: false, riskAcceptedAt: AT }, runtime: {}, log: [], logChatId: null })
  return renderToStaticMarkup(<AtendimentoTab />)
}

const handlers = new Map<string, (payload: unknown) => void>()
const invoke = vi.fn()

beforeAll(() => {
  // Um `window` só no arquivo: o aviso `scribe:agents-live-changed` é assinado uma vez por processo.
  vi.stubGlobal('window', { __scribeApi: { invoke, on: (channel: string, fn: (payload: unknown) => void) => (handlers.set(channel, fn), () => undefined) } })
})

beforeEach(() => {
  invoke.mockReset()
  useAoVivo.setState({ fatos: null, agora: AGORA })
  useWhatsApp.setState({ chats: CHATS })
})

afterEach(() => vi.useRealTimers())

describe('cartões ao vivo (contrato 212)', () => {
  it('CA1: Automações trabalhando com o personagem e a pose do estado', () => {
    useAoVivo.setState({ fatos: aoVivo([automacao('resumo', { rodandoDesde: iso(as(10, 42)), hoje: { execucoes: 2, falhas: 0 } })]) })
    const out = cartao(agentes([agente('resumo', { name: 'Resumo da semana', character: 'reunioes' })], { resumo: ['Segunda 9h'] }), 'data-agent-card="resumo"')
    expect(out).toContain('data-agent-name="Resumo da semana"')
    expect(valor(out, 'data-agent-avatar')).toBe('reunioes')
    expect(valor(out, 'data-agent-pose')).toBe('trabalhando')
    expect(valor(out, 'data-agente-estado')).toBe('trabalhando')
    const lido = texto(out)
    expect(lido).toContain('Trabalhando')
    expect(lido).toContain('· rodando agora')
    expect(lido).toContain('Começou às 10:42')
    expect(valor(out, 'data-agent-tasks')).toBe('1')
  })

  it('CA1: Automações ligado com a última execução de hoje: "Rodou às 08:00", nunca "Rodou hoje às"', () => {
    useAoVivo.setState({ fatos: aoVivo([automacao('tuca', { ultimaExecucaoEm: iso(as(8)), proximaEm: iso(as(14)) })]) })
    const lido = texto(cartao(agentes([agente('tuca', { character: 'pesquisa', web: true })], { tuca: ['Toda manhã'] }), 'data-agent-card="tuca"'))
    expect(lido).toContain('Ligado')
    expect(lido).toContain('· próxima execução às 14:00')
    expect(lido).toContain('Rodou às 08:00')
    expect(lido).not.toContain('Rodou hoje às')
  })

  it('CA1: atendimento ligado com 2 conversas e a última resposta há 3 min', () => {
    useAoVivo.setState({ fatos: aoVivo([], [atendimento('jaci', { ultimaRespostaEm: iso(AGORA - 3 * 60_000), hoje: { respostas: 5, passadas: 0 } })]) })
    const out = cartao(atendimentos([agenteAtendimento('jaci', 'vendas')], [ligacao('jaci', MARINA, 'draft'), ligacao('jaci', 'outra@s.whatsapp.net', 'draft')]), 'data-atendimento-agent="jaci"')
    expect(valor(out, 'data-agent-avatar')).toBe('vendas')
    expect(valor(out, 'data-agente-estado')).toBe('ligado')
    const lido = texto(out)
    expect(lido).toContain('Ligado')
    expect(lido).toContain('· atendendo 2 conversas')
    expect(lido).toContain('Respondeu há 3 min')
    expect(lido).toContain('Tira dúvidas de preço e prazo da loja')
  })

  it('CA1 (decisão 5): atendimento respondendo uma de 4 conversas: "Respondendo", não "Atendendo 4 conversas"', () => {
    useAoVivo.setState({ fatos: aoVivo([], [atendimento('capi', { respondendo: [MARINA], conversas: { ligadas: 4, ativas: 4, pausadoAte: null } })]) })
    const out = cartao(atendimentos([agenteAtendimento('capi', 'atendente')], [ligacao('capi', MARINA)]), 'data-atendimento-agent="capi"')
    const lido = texto(out)
    expect(lido).toContain('Respondendo')
    expect(lido).toContain('· atendendo 4 conversas')
    expect(lido).toContain('Respondendo Marina Alves agora')
    expect(out).not.toContain('Atendendo 4 conversas')
    expect(valor(out, 'data-agent-pose')).toBe('trabalhando')
  })

  it('CA2: Automações sem agendamento: Parado, sem a contagem no rodapé; o pronto da pesquisa sem internet avisa', () => {
    useAoVivo.setState({ fatos: aoVivo([automacao('beto', { agendamentos: { total: 0, ligados: 0 } }), automacao('tuca', { agendamentos: { total: 0, ligados: 0 } })]) })
    const html = agentes([agente('beto', { character: 'reunioes' }), agente('tuca', { character: 'pesquisa', fromTemplate: 'pesquisa', web: false })])
    const beto = cartao(html, 'data-agent-card="beto"')
    const lido = texto(beto)
    expect(lido).toContain('Parado')
    expect(lido).toContain('· sem agendamento')
    expect(lido).toContain('Ainda não rodou')
    expect(valor(beto, 'data-agent-pose')).toBe('pausado')
    expect(html).not.toContain('data-agent-tasks')
    expect(lido).not.toContain('agendamento ')
    expect(lido).not.toContain('Nenhum agendamento')
    const tuca = cartao(html, 'data-agent-card="tuca"')
    expect(tuca).toContain('data-agent-web-off')
    expect(texto(tuca)).toContain('Internet desligada')
    expect(beto).not.toContain('Internet desligada')
  })

  it('CA2: atendimento sem conversa: Parado · nenhuma conversa', () => {
    useAoVivo.setState({ fatos: aoVivo([], [atendimento('gui', { conversas: { ligadas: 0, ativas: 0, pausadoAte: null } })]) })
    const lido = texto(cartao(atendimentos([agenteAtendimento('gui', 'suporte')], []), 'data-atendimento-agent="gui"'))
    expect(lido).toContain('Parado')
    expect(lido).toContain('· nenhuma conversa')
    expect(lido).toContain('Nenhuma conversa')
  })

  it('CA3: as quatro poses seguem o estado, com o texto ao lado e o alt com o bicho e a função', () => {
    useAoVivo.setState({
      fatos: aoVivo(
        [],
        [
          atendimento('padrao'),
          atendimento('trabalhando', { respondendo: [MARINA] }),
          atendimento('pausado', { pausaGeral: true }),
          atendimento('chamando', { passadas: [{ chatId: MARINA, em: iso(AGORA - 60_000), motivo: 'pediu pagamento' }] }),
        ],
      ),
    })
    const ids = ['padrao', 'trabalhando', 'pausado', 'chamando'] as const
    const html = atendimentos(
      ids.map((id) => agenteAtendimento(id, 'atendente')),
      [],
    )
    const rotulos = { padrao: 'Ligado', trabalhando: 'Respondendo', pausado: 'Pausado', chamando: 'Passou para você' }
    for (const id of ids) {
      const out = cartao(html, `data-atendimento-agent="${id}"`)
      expect(valor(out, 'data-agent-pose')).toBe(id)
      expect(valor(out, 'alt')).toBe(id === 'padrao' ? 'Capivara, atendente' : `Capivara, atendente, ${id}`)
      expect(out).toMatch(/<img[^>]*alt="Capivara, atendente/)
      expect(out).toContain('data-agente-estado=')
      expect(texto(out)).toContain(rotulos[id])
    }
    expect(texto(cartao(html, 'data-atendimento-agent="chamando"'))).toContain('Marina Alves pediu pagamento')
    // Automações falhou: Chamando, com o link para a aba Execuções.
    useAoVivo.setState({ fatos: aoVivo([automacao('tadeu', { ultimaFalhouEm: iso(as(10, 15)), hoje: { execucoes: 14, falhas: 1 } })]) })
    const tadeu = cartao(agentes([agente('tadeu', { character: 'triagem' })], { tadeu: ['A cada mensagem'] }), 'data-agent-card="tadeu"')
    expect(valor(tadeu, 'data-agent-pose')).toBe('chamando')
    expect(texto(tadeu)).toContain('Chamando')
    expect(texto(tadeu)).toContain('Falhou às 10:15 ·Ver em Execuções')
    // Adendo 2 (B3): o link é um botão nativo (Enter e Espaço), nada zera o contorno do foco e quem o contém não corta
    // (`overflow-hidden`/`truncate`), para o `:focus-visible` do base.css aparecer inteiro.
    const link = /<button[^>]*data-action="agente-ver-execucoes"[^>]*>/.exec(tadeu)?.[0] ?? ''
    expect(link).toContain('type="button"')
    expect(link).not.toMatch(/outline-none|outline-0|focus:outline|focus-visible:outline-none/)
    const ultima = /<div[^>]*data-agente-ultima[^>]*>/.exec(tadeu)?.[0] ?? ''
    expect(ultima).not.toMatch(/truncate|overflow-hidden/)
    expect(tadeu).toMatch(/<button[^>]*data-action="agente-ver-execucoes"[^>]*>Ver em Execuções<\/button>/)
  })

  it('CA3: PoseAoVivo é o mesmo conjunto de CHARACTER_POSES', () => {
    expectTypeOf<PoseAoVivo>().toEqualTypeOf<CharacterPose>()
    const poses: Record<PoseAoVivo, true> = { padrao: true, trabalhando: true, pausado: true, chamando: true }
    expect(Object.keys(poses).sort()).toEqual([...CHARACTER_POSES].sort())
  })

  it('CA4: a linha "Hoje" com os números do dia; zeros, "nada ainda"', () => {
    useAoVivo.setState({ fatos: aoVivo([automacao('a', { hoje: { execucoes: 14, falhas: 1 } }), automacao('b')]) })
    const html = agentes([agente('a'), agente('b')])
    const hoje = (out: string): string => texto(/<div[^>]*data-agente-hoje[\s\S]*?<\/div>/.exec(out)?.[0] ?? '')
    const a = hoje(cartao(html, 'data-agent-card="a"'))
    for (const parte of ['Hoje', '14', 'execuções', '1', 'falha']) expect(a).toContain(parte)
    expect(a).not.toContain('nada ainda')
    expect(hoje(cartao(html, 'data-agent-card="b"'))).toBe('Hojenada ainda')
    useAoVivo.setState({ fatos: aoVivo([], [atendimento('capi', { hoje: { respostas: 12, passadas: 1 } })]) })
    const capi = hoje(cartao(atendimentos([agenteAtendimento('capi', 'atendente')], []), 'data-atendimento-agent="capi"'))
    for (const parte of ['Hoje', '12', 'respostas', '1', 'passada']) expect(capi).toContain(parte)
    expect(capi).not.toContain('passadas')
  })

  it('CA4/CA1: sem fatos, o estado e o "Hoje" não aparecem', () => {
    const out = cartao(agentes([agente('x', { character: 'geral' })]), 'data-agent-card="x"')
    expect(out).not.toContain('data-agente-estado')
    expect(out).not.toContain('data-agente-hoje')
    expect(valor(out, 'data-agent-pose')).toBe('padrao')
  })

  it('CA5: o aviso troca o estado e o relógio de 30 s refaz "há N min", sem pedir as listas', async () => {
    vi.useFakeTimers({ now: AGORA })
    const antes = aoVivo([], [atendimento('jaci', { ultimaRespostaEm: iso(AGORA - (3 * 60 + 50) * 1000) })])
    invoke.mockImplementation(async (channel: string) => (channel === 'scribe:agents-live' ? antes : undefined))
    await useAoVivo.getState().carregar()
    const html = (): string => cartao(atendimentos([agenteAtendimento('jaci', 'vendas')], [ligacao('jaci', MARINA)]), 'data-atendimento-agent="jaci"')
    expect(texto(html())).toContain('Respondeu há 3 min')
    // A2: um relógio só para a tela inteira, mesmo com duas listas montadas; nenhum com a tela fechada.
    const saiA = entrarNaTela()
    const saiB = entrarNaTela()
    expect(vi.getTimerCount()).toBe(1)
    vi.advanceTimersByTime(AO_VIVO_TICK_MS)
    expect(texto(html())).toContain('Respondeu há 4 min')
    // O aviso do main com fatos novos: o cartão muda no próximo render.
    handlers.get('scribe:agents-live-changed')?.(aoVivo([], [atendimento('jaci', { respondendo: [MARINA] })]))
    const depois = html()
    expect(valor(depois, 'data-agente-estado')).toBe('trabalhando')
    expect(texto(depois)).toContain('Respondendo Marina Alves agora')
    saiA()
    expect(vi.getTimerCount()).toBe(1)
    saiB()
    expect(vi.getTimerCount()).toBe(0)
    const canais = invoke.mock.calls.map(([channel]) => channel)
    expect(canais).toEqual(['scribe:agents-live'])
    expect(canais).not.toContain('scribe:agents-list')
    expect(canais).not.toContain('scribe:atendimento-state')
  })

  it('CA5 (A2): a pausa que vence vira "Ligado" no passo do relógio, sem aviso do main', () => {
    vi.useFakeTimers({ now: AGORA })
    useAoVivo.setState({ fatos: aoVivo([], [atendimento('gui', { conversas: { ligadas: 1, ativas: 0, pausadoAte: iso(AGORA + 20_000) } })]) })
    const sai = entrarNaTela()
    const html = (): string => texto(cartao(atendimentos([agenteAtendimento('gui', 'suporte')], [ligacao('gui', MARINA)]), 'data-atendimento-agent="gui"'))
    expect(html()).toContain(`Pausado até ${new Date(AGORA + 20_000).toTimeString().slice(0, 5)}`)
    vi.advanceTimersByTime(AO_VIVO_TICK_MS)
    expect(html()).toContain('Ligado')
    expect(html()).not.toContain('Pausado até')
    sai()
    expect(invoke).not.toHaveBeenCalled()
  })

  it('CA6: agente antigo sem personagem fica com o selo; o resto do cartão igual', () => {
    useAoVivo.setState({ fatos: aoVivo([automacao('antigo', { ultimaExecucaoEm: iso(as(8)), hoje: { execucoes: 1, falhas: 0 } })]) })
    const out = cartao(agentes([agente('antigo', { name: 'Minhas tarefas', character: undefined, icon: 'list-checks', color: 'green' })], { antigo: ['Toda manhã'] }), 'data-agent-card="antigo"')
    expect(out).not.toContain('<img')
    expect(valor(out, 'data-agent-badge')).toBe('green')
    expect(texto(out)).toContain('Ligado')
    expect(out).toContain('data-agente-hoje')
    expect(out).toContain('data-action="agent-edit"')
    expect(out).toContain('data-action="agent-duplicate"')
    expect(out).toContain('data-action="agent-delete"')
  })

  it('CA6 (A4): Editar e Duplicar de um agente de atendimento levam o personagem; a cópia não leva o modelo de origem', () => {
    const gui = agenteAtendimento('gui', 'suporte', { fromTemplate: 'suporte', tone: 'Calmo', never: 'Preço' })
    expect(toInput(gui)).toEqual({ id: 'gui', name: 'gui', instructions: gui.instructions, tone: 'Calmo', never: 'Preço', model: 'haiku', character: 'suporte', fromTemplate: 'suporte' })
    const copia = duplicateInput(gui, 'gui (cópia)')
    expect(copia).toEqual({ id: null, name: 'gui (cópia)', instructions: gui.instructions, tone: 'Calmo', never: 'Preço', model: 'haiku', character: 'suporte' })
    expect('fromTemplate' in copia).toBe(false)
    // Agente antigo: nenhum campo novo aparece no pedido.
    expect(Object.keys(toInput(agenteAtendimento('velho', null)))).toEqual(['id', 'name', 'instructions', 'tone', 'never', 'model'])
  })

  it('adendo 2 (B1): a leitura recusada limpa os fatos; a seguinte boa repõe', async () => {
    const bons = aoVivo([automacao('a', { rodandoDesde: iso(as(10, 42)), hoje: { execucoes: 2, falhas: 0 } })])
    invoke.mockResolvedValueOnce(bons)
    await useAoVivo.getState().carregar()
    expect(cartao(agentes([agente('a')]), 'data-agent-card="a"')).toContain('data-agente-estado="trabalhando"')
    invoke.mockRejectedValueOnce(new Error('refused'))
    await useAoVivo.getState().carregar()
    expect(useAoVivo.getState().fatos).toBeNull()
    const semFatos = cartao(agentes([agente('a')]), 'data-agent-card="a"')
    expect(semFatos).not.toContain('data-agente-estado')
    expect(semFatos).not.toContain('data-agente-hoje')
    expect(invoke).toHaveBeenCalledTimes(2)
    invoke.mockResolvedValueOnce(bons)
    await useAoVivo.getState().carregar()
    expect(cartao(agentes([agente('a')]), 'data-agent-card="a"')).toContain('data-agente-estado="trabalhando"')
  })

  it('adendo 2 (B2): duplicar um agente das Automações leva o personagem e o Jeito, sem o modelo de origem; editar leva os três', () => {
    const tuca = agente('tuca', { character: 'pesquisa', fromTemplate: 'pesquisa', tone: 'Curioso' })
    const editar = agentToInput(tuca)
    expect(editar).toMatchObject({ id: 'tuca', character: 'pesquisa', fromTemplate: 'pesquisa', tone: 'Curioso' })
    const copia = duplicateAgentInput(tuca, 'Tuca (cópia)')
    expect(copia).toMatchObject({ id: null, name: 'Tuca (cópia)', character: 'pesquisa', tone: 'Curioso' })
    expect('fromTemplate' in copia).toBe(false)
    expect('createdAt' in copia).toBe(false)
  })

  it('adendo 2 (B4): o agente chamado a cada mensagem diz isso no rodapé, logo depois do período', () => {
    useAoVivo.setState({ fatos: aoVivo([automacao('tadeu', { gatilho: 'mensagem' }), automacao('bia')]) })
    const html = agentes([agente('tadeu', { character: 'triagem' }), agente('bia', { character: 'agenda' })], { tadeu: ['Triagem'], bia: ['Toda manhã'] })
    const tadeu = cartao(html, 'data-agent-card="tadeu"')
    expect(tadeu).toMatch(/<span>Últimos 7 dias<\/span><span aria-hidden="true">·<\/span><span data-agent-trigger="mensagem">A cada mensagem<\/span>/)
    expect(texto(cartao(html, 'data-agent-card="bia"'))).not.toContain('A cada mensagem')
  })

  it('CA7: sem style=, sem classe de tema no cartão, e os atributos do smoke no lugar', () => {
    useAoVivo.setState({ fatos: aoVivo([automacao('a', { hoje: { execucoes: 2, falhas: 0 } })], [atendimento('capi')]) })
    const html = agentes([agente('a', { character: 'reunioes', web: true })], { a: ['Toda manhã'] }) + atendimentos([agenteAtendimento('capi', 'atendente')], [ligacao('capi', MARINA, 'draft')])
    expect(html).not.toContain('style=')
    expect(html).not.toMatch(/\bdark:/)
    expect(html).toMatch(/<span[^>]*data-agent-web-badge[^>]*>Internet<\/span>/)
    // O smoke do atendimento lê o modelo como o primeiro filho do pai do uso, e as regras em `h3 + p`.
    expect(html).toMatch(/<p[^>]*><span>Haiku<\/span><span aria-hidden="true">·<\/span><span data-atendimento-agent-usage="true">1 conversa · Rascunho<\/span><\/p>/)
    expect(html).toMatch(/<h3[^>]*>capi<\/h3><p[^>]*>Tira dúvidas de preço e prazo da loja<\/p>/)
    // O tema escuro só troca tokens: nenhuma classe nem atributo de tema no HTML do cartão.
    expect(html).not.toMatch(/data-theme|theme-/)
  })
})
