// Contrato 213 (CA1 a CA8): os formulários de agente com o seletor "Personagem" e o "Jeito" (quadros 03 e 04).
// Renderizado com `react-dom/server`, sem DOM: o preencher (`escolherPersonagem`), o teclado (`teclaDoSeletor` e o
// `onKeyDown` das casas, chamado com um evento falso), os atalhos e o pedido de salvar são testados pelas funções que
// os formulários usam.
import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AGENT_TONE_MAX, type AgentInput } from '../../src/shared/automations'
import type { AtendimentoAgentInput } from '../../src/shared/atendimento'
import { CHARACTER_IDS } from '../../src/shared/personagens'
import { AgentForm, atalhoDoJeito, blankAgent, JEITO_ATALHOS, pedidoDoAgente, salvarAgente } from '../../src/renderer/src/features/agents/AgentForm'
import { useAutomations } from '../../src/renderer/src/features/agents/automationsStore'
import { blocoIconeAberto, escolherPersonagem, SeletorPersonagem, teclaDoSeletor } from '../../src/renderer/src/features/agents/SeletorPersonagem'
import { AtendimentoAgentForm, blankAtendimentoAgent, salvarAgenteAtendimento } from '../../src/renderer/src/features/atendimento/AtendimentoAgentForm'
import { useAtendimento } from '../../src/renderer/src/features/atendimento/atendimentoStore'
import agentFormSource from '../../src/renderer/src/features/agents/AgentForm.tsx?raw'

vi.mock('zustand', async (original) => (await import('./zustand-ssr')).withCurrentState(await original()))

const MEETINGS = { list: [] } as never

const agentForm = (initial: AgentInput): string => renderToStaticMarkup(<AgentForm initial={initial} meetings={MEETINGS} onClose={() => {}} />)
const atendimentoForm = (initial: AtendimentoAgentInput): string => renderToStaticMarkup(<AtendimentoAgentForm initial={initial} onClose={() => {}} />)

/** A tag de abertura do elemento com o atributo dado. */
const tagWith = (html: string, attribute: string): string => html.match(new RegExp(`<[a-z]+[^>]*${attribute}[^>]*>`))?.[0] ?? ''
const opcoes = (html: string): string[] => [...html.matchAll(/data-personagem-opcao="([^"]+)"/g)].map((match) => match[1] ?? '')

/** As casas da grade, em ordem, a partir da árvore que o seletor devolve (ele não usa hooks). */
function casas(tree: ReactNode): ReactElement<{ onKeyDown: (event: unknown) => void; onClick: () => void; 'data-personagem-opcao': string }>[] {
  const found: ReactElement<{ onKeyDown: (event: unknown) => void; onClick: () => void; 'data-personagem-opcao': string }>[] = []
  const walk = (node: ReactNode): void => {
    if (Array.isArray(node)) return node.forEach(walk)
    if (!isValidElement<{ children?: ReactNode; role?: string; onKeyDown?: unknown }>(node)) return
    if (node.props.role === 'radio' && node.props.onKeyDown) found.push(node as never)
    walk(node.props.children)
  }
  walk(tree)
  return found
}

describe('CA1: o personagem sugerido no agente novo e a grade na ordem do catálogo', () => {
  it('marca o bem-te-vi nas Automações e a capivara no atendimento', () => {
    const automacoes = agentForm(blankAgent())
    expect(tagWith(automacoes, 'data-personagem-opcao="geral"')).toContain('aria-checked="true"')
    expect(automacoes.match(/aria-checked="true"/g)).toHaveLength(1)
    const atendimento = atendimentoForm(blankAtendimentoAgent())
    expect(tagWith(atendimento, 'data-personagem-opcao="atendente"')).toContain('aria-checked="true"')
    expect(atendimento.match(/aria-checked="true"/g)).toHaveLength(1)
  })

  it('traz "Sem personagem" e os 18 na ordem do catálogo', () => {
    for (const html of [agentForm(blankAgent()), atendimentoForm(blankAtendimentoAgent())]) {
      expect(opcoes(html)).toEqual(['nenhum', ...CHARACTER_IDS])
      expect(html).toContain('Sem personagem')
    }
  })

  it('põe o seletor antes do "Nome", com a dica de cada quadro', () => {
    const automacoes = agentForm(blankAgent())
    expect(automacoes.indexOf('data-seletor-personagem')).toBeLessThan(automacoes.indexOf('id="agent-name"'))
    expect(automacoes).toContain('Num agente novo, o personagem preenche o nome e o jeito sugeridos. O que você já escreveu não muda.')
    const atendimento = atendimentoForm(blankAtendimentoAgent())
    expect(atendimento.indexOf('data-seletor-personagem')).toBeLessThan(atendimento.indexOf('id="atendimento-agent-name"'))
    expect(atendimento).toContain('Num agente novo, o personagem preenche o nome e o tom sugeridos. O que você já escreveu não muda.')
  })
})

describe('CA2: escolher preenche só os campos vazios, só no agente novo', () => {
  it('preenche nome e jeito no agente novo vazio', () => {
    const next = escolherPersonagem(blankAgent(), 'analise')
    expect(next.character).toBe('analise')
    expect(next.name).toBe('Cora')
    expect(next.tone).toBe('Atenta e ponderada, mostra os números antes da opinião.')
  })

  it('não troca o nome já escrito e preenche o jeito vazio', () => {
    const next = escolherPersonagem({ ...blankAgent(), name: 'Meu analista' }, 'analise')
    expect(next.name).toBe('Meu analista')
    expect(next.tone).toBe('Atenta e ponderada, mostra os números antes da opinião.')
  })

  it('não troca o jeito já escrito', () => {
    const next = escolherPersonagem({ ...blankAgent(), tone: 'Seco.' }, 'analise')
    expect(next.name).toBe('Cora')
    expect(next.tone).toBe('Seco.')
  })

  it('no agente existente só muda o personagem', () => {
    const existing: AgentInput = { ...blankAgent(), id: 'ag-1', character: null }
    expect(escolherPersonagem(existing, 'analise')).toEqual({ ...existing, character: 'analise' })
  })

  it('nunca muda modelo, escopo, saída nem permissões', () => {
    const before: AgentInput = { ...blankAgent(), model: 'haiku', scope: { kind: 'none' }, output: { kind: 'notify' } as never, web: true, funil: true, tarefas: true }
    const { character: _c, name: _n, tone: _t, ...rest } = escolherPersonagem(before, 'pesquisa')
    const { character: _c2, name: _n2, tone: _t2, ...restBefore } = before
    expect(rest).toEqual(restBefore)
  })

  it('preenche nome e tom no atendimento novo vazio, sem mexer no "Nunca"', () => {
    const next = escolherPersonagem({ ...blankAtendimentoAgent(), never: 'Preço.' }, 'vendas')
    expect(next).toEqual({ ...blankAtendimentoAgent(), never: 'Preço.', character: 'vendas', name: 'Jaci', tone: 'Confiante e cordial, conduz a conversa até o próximo passo.' })
  })
})

describe('CA3: o seletor pelo teclado', () => {
  it('tem uma parada de Tab na grade, na casa marcada', () => {
    const html = atendimentoForm(blankAtendimentoAgent())
    const grade = html.slice(html.indexOf('data-seletor-personagem'))
    expect(grade.match(/tabindex="0"/g)).toHaveLength(1)
    expect(tagWith(html, 'data-personagem-opcao="atendente"')).toContain('tabindex="0"')
    expect(grade.match(/tabindex="-1"/g)).toHaveLength(17)
  })

  it('sem personagem, a parada fica na primeira casa', () => {
    const html = renderToStaticMarkup(<SeletorPersonagem value={null} onChange={() => {}} labelId="x" hint="" />)
    expect(tagWith(html, 'data-personagem-opcao="atendente"')).toContain('tabindex="0"')
    expect(tagWith(html, 'data-personagem-opcao="nenhum"')).toContain('aria-checked="true"')
  })

  it('anda na grade: direita uma casa, baixo seis, Home e End nas pontas', () => {
    expect(teclaDoSeletor(0, 'ArrowRight')).toEqual({ kind: 'focus', index: 1 })
    expect(teclaDoSeletor(0, 'ArrowDown')).toEqual({ kind: 'focus', index: 6 })
    expect(teclaDoSeletor(7, 'ArrowUp')).toEqual({ kind: 'focus', index: 1 })
    expect(teclaDoSeletor(7, 'ArrowLeft')).toEqual({ kind: 'focus', index: 6 })
    expect(teclaDoSeletor(9, 'Home')).toEqual({ kind: 'focus', index: 0 })
    expect(teclaDoSeletor(0, 'End')).toEqual({ kind: 'focus', index: 17 })
    expect(teclaDoSeletor(0, 'ArrowLeft')).toEqual({ kind: 'focus', index: 0 })
    expect(teclaDoSeletor(14, 'ArrowDown')).toEqual({ kind: 'focus', index: 14 })
    expect(teclaDoSeletor(3, ' ')).toEqual({ kind: 'choose', index: 3 })
    expect(teclaDoSeletor(3, 'Enter')).toEqual({ kind: 'choose', index: 3 })
    expect(teclaDoSeletor(3, 'a')).toBeNull()
  })

  it('o foco anda nas casas certas e Espaço escolhe', () => {
    const onChange = vi.fn()
    const items = casas(SeletorPersonagem({ value: 'atendente', onChange, labelId: 'l', hint: '' }))
    expect(items.map((item) => item.props['data-personagem-opcao'])).toEqual([...CHARACTER_IDS])
    const focus = CHARACTER_IDS.map(() => vi.fn())
    const event = (key: string) => ({ key, preventDefault: vi.fn(), currentTarget: { parentElement: { children: focus.map((fn) => ({ focus: fn })) } } })
    items[0]?.props.onKeyDown(event('ArrowRight'))
    expect(focus[CHARACTER_IDS.indexOf('triagem')]).toHaveBeenCalledOnce()
    items[0]?.props.onKeyDown(event('ArrowDown'))
    expect(focus[CHARACTER_IDS.indexOf('vendas')]).toHaveBeenCalledOnce()
    items[0]?.props.onKeyDown(event('End'))
    expect(focus[CHARACTER_IDS.indexOf('geral')]).toHaveBeenCalledOnce()
    expect(onChange).not.toHaveBeenCalled()
    const space = event(' ')
    items[5]?.props.onKeyDown(space)
    expect(onChange).toHaveBeenCalledWith('analise')
    expect(space.preventDefault).toHaveBeenCalled()
  })

  it('é um radiogroup ligado ao rótulo "Personagem", com um radio com nome por casa', () => {
    const html = atendimentoForm(blankAtendimentoAgent())
    const group = tagWith(html, 'data-seletor-personagem')
    expect(group).toContain('role="radiogroup"')
    const labelledBy = group.match(/aria-labelledby="([^"]+)"/)?.[1] ?? ''
    expect(html).toContain(`id="${labelledBy}" class="text-13 font-medium text-text">Personagem</p>`)
    for (const id of CHARACTER_IDS) expect(tagWith(html, `data-personagem-opcao="${id}"`)).toContain('role="radio"')
    expect(tagWith(html, 'data-personagem-opcao="vendas"')).toContain('aria-label="Onça, Vendas"')
  })
})

describe('CA4: "Sem personagem" e o bloco "Ícone e cor"', () => {
  afterEach(() => vi.restoreAllMocks())

  it('manda character: null no pedido de salvar', async () => {
    const saveAgent = vi.fn(async (input: AgentInput) => ({ ok: true as const, agent: input as never }))
    useAutomations.setState({ saveAgent })
    await salvarAgente(escolherPersonagem(blankAgent(), null))
    expect(saveAgent.mock.calls[0]?.[0].character).toBeNull()
    const saveAtendimento = vi.fn(async () => ({ ok: true as const, agent: null }))
    useAtendimento.setState({ saveAgent: saveAtendimento })
    await salvarAgenteAtendimento(escolherPersonagem(blankAtendimentoAgent(), null))
    expect((saveAtendimento.mock.calls[0] as unknown as [AtendimentoAgentInput])[0].character).toBeNull()
  })

  it('sem personagem o bloco vem aberto, com os ícones à mostra', () => {
    for (const character of [null, undefined]) {
      const html = agentForm({ ...blankAgent(), character })
      expect(tagWith(html, 'data-agent-look-toggle')).toContain('aria-expanded="true"')
      expect(tagWith(html, 'id="agent-look-panel"')).not.toContain('hidden')
      expect(html.match(/data-agent-icon=/g)).toHaveLength(8)
    }
  })

  it('com personagem vem fechado, com a dica', () => {
    const html = agentForm(blankAgent())
    expect(tagWith(html, 'data-agent-look-toggle')).toContain('aria-expanded="false"')
    expect(tagWith(html, 'id="agent-look-panel"')).toContain('hidden')
    expect(html).toContain('Vale quando o agente está sem personagem.')
    // Fechado, os botões continuam no documento (o smoke clica neles pelo seletor).
    expect(html).toContain('data-agent-icon="sparkles"')
    expect(html).toContain('data-agent-color="purple"')
  })
})

describe('CA5: editar e salvar sem mexer preserva personagem, modelo de origem e Jeito', () => {
  it('nas Automações', async () => {
    const saveAgent = vi.fn(async (input: AgentInput) => ({ ok: true as const, agent: input as never }))
    useAutomations.setState({ saveAgent })
    const initial: AgentInput = { ...blankAgent(), id: 'ag-1', name: 'Tuca', character: 'pesquisa', fromTemplate: 'pesquisa', tone: 'Curioso.' }
    const html = agentForm(initial)
    expect(tagWith(html, 'data-personagem-opcao="pesquisa"')).toContain('aria-checked="true"')
    expect(tagWith(html, 'id="agent-tone"')).toContain('value="Curioso."')
    await salvarAgente(initial)
    const sent = saveAgent.mock.calls[0]?.[0]
    expect(sent).toMatchObject({ character: 'pesquisa', fromTemplate: 'pesquisa', tone: 'Curioso.' })
    expect(sent).toEqual(initial)
  })

  it('no atendimento', async () => {
    const saveAgent = vi.fn(async () => ({ ok: true as const, agent: null }))
    useAtendimento.setState({ saveAgent })
    const initial: AtendimentoAgentInput = { id: 'at-1', name: 'Jaci', instructions: 'Regras', tone: 'Cordial.', never: '', model: 'haiku', character: 'vendas', fromTemplate: 'vendas' }
    const html = atendimentoForm(initial)
    expect(tagWith(html, 'data-personagem-opcao="vendas"')).toContain('aria-checked="true"')
    await salvarAgenteAtendimento(initial)
    expect((saveAgent.mock.calls[0] as unknown as [AtendimentoAgentInput])[0]).toEqual(initial)
  })
})

describe('CA6: o campo "Jeito" e o limite', () => {
  it('tem maxlength do esquema e o contador do quadro 04', () => {
    expect(AGENT_TONE_MAX).toBe(500)
    const tone = 'Atenta e ponderada, mostra os números antes da opinião.'
    expect(tone).toHaveLength(55)
    const html = agentForm({ ...blankAgent(), tone })
    expect(tagWith(html, 'id="agent-tone"')).toMatch(/maxlength="500"/i)
    expect(html.replaceAll('<!-- -->', '')).toMatch(/data-agent-tone-count="true">55\/500</)
    expect(tagWith(html, 'data-form-field="Jeito"')).toBeTruthy()
    expect(html.indexOf('id="agent-description"')).toBeLessThan(html.indexOf('id="agent-tone"'))
    expect(html.indexOf('id="agent-tone"')).toBeLessThan(html.indexOf('data-agent-look-toggle'))
    expect(html.indexOf('data-agent-look-toggle')).toBeLessThan(html.indexOf('id="agent-instructions"'))
  })

  it('o pedido de salvar leva o Jeito aparado', async () => {
    const saveAgent = vi.fn(async (input: AgentInput) => ({ ok: true as const, agent: input as never }))
    useAutomations.setState({ saveAgent })
    await salvarAgente({ ...blankAgent(), name: 'Cora', tone: '  Atenta.  ' })
    expect(saveAgent.mock.calls[0]?.[0].tone).toBe('Atenta.')
    expect(pedidoDoAgente({ ...blankAgent(), tone: undefined }).tone).toBeUndefined()
  })

  it('acima do limite o "Salvar agente" fica desligado', () => {
    const save = (html: string) => tagWith(html, 'data-action="agent-save"')
    expect(save(agentForm({ ...blankAgent(), name: 'Cora', tone: 'x'.repeat(500) }))).not.toContain('disabled=""')
    expect(save(agentForm({ ...blankAgent(), name: 'Cora', tone: 'x'.repeat(501) }))).toContain('disabled=""')
  })
})

describe('CA7: os atalhos do Jeito', () => {
  it('trocam o campo inteiro pelo texto do D9, palavra por palavra', () => {
    expect(JEITO_ATALHOS.map((atalho) => [atalho.id, atalho.label, atalho.texto])).toEqual([
      ['direto', 'Direto', 'Direto e objetivo, frases curtas e sem rodeios.'],
      ['acolhedor', 'Acolhedor', 'Acolhedor e gentil, escreve com calma e atenção.'],
      ['formal', 'Formal', 'Formal e respeitoso, sem gírias nem abreviações.'],
      ['descontraido', 'Descontraído', 'Descontraído e leve, como numa conversa entre colegas.'],
    ])
    const atento: AgentInput = { ...blankAgent(), id: 'ag-1', name: 'Cora', tone: 'Atento.' }
    expect(atalhoDoJeito(atento, 'formal')).toEqual({ ...atento, tone: 'Formal e respeitoso, sem gírias nem abreviações.' })
    expect(atalhoDoJeito(atento, 'direto').tone).toBe('Direto e objetivo, frases curtas e sem rodeios.')
    expect(atalhoDoJeito(atento, 'acolhedor').tone).toBe('Acolhedor e gentil, escreve com calma e atenção.')
    expect(atalhoDoJeito(atento, 'descontraido').tone).toBe('Descontraído e leve, como numa conversa entre colegas.')
    const html = agentForm(atento)
    expect([...html.matchAll(/data-agent-tone-atalho="([^"]+)"[^>]*>([^<]+)</g)].map((match) => [match[1], match[2]])).toEqual(JEITO_ATALHOS.map((atalho) => [atalho.id, atalho.label]))
    expect(html).toContain('Como ele escreve. Entra nas instruções como estilo, depois das regras. Os atalhos só preenchem o campo.')
  })

  it('o formulário de atendimento não tem atalhos', () => {
    expect(atendimentoForm(blankAtendimentoAgent())).not.toContain('data-agent-tone-atalho')
  })
})

describe('CA8: sem estilo em linha', () => {
  it('nenhum dos formulários usa style=', () => {
    for (const html of [agentForm(blankAgent()), agentForm({ ...blankAgent(), character: null }), atendimentoForm(blankAtendimentoAgent())]) expect(html).not.toContain('style=')
  })
})

describe('Adendo 2 (B1): a sugestão acompanha a troca de personagem no agente novo', () => {
  const CORUJA = { nome: 'Cora', jeito: 'Atenta e ponderada, mostra os números antes da opinião.' }
  const TUCANO = { nome: 'Tuca', jeito: 'Curioso e minucioso, sempre diz de onde tirou.' }

  it('(a) Coruja → Tucano sem mexer: nome e jeito viram os do Tucano', () => {
    const next = escolherPersonagem(escolherPersonagem(blankAgent(), 'analise'), 'pesquisa')
    expect(next).toMatchObject({ character: 'pesquisa', name: TUCANO.nome, tone: TUCANO.jeito })
  })

  it('(b) nome editado fica; jeito não editado troca', () => {
    const coruja = { ...escolherPersonagem(blankAgent(), 'analise'), name: 'Minha Cora' }
    expect(escolherPersonagem(coruja, 'pesquisa')).toMatchObject({ name: 'Minha Cora', tone: TUCANO.jeito })
  })

  it('(c) jeito editado fica, mesmo por um caractere; o nome troca', () => {
    const coruja = { ...escolherPersonagem(blankAgent(), 'analise'), tone: `${CORUJA.jeito} ` }
    expect(escolherPersonagem(coruja, 'pesquisa')).toMatchObject({ name: TUCANO.nome, tone: `${CORUJA.jeito} ` })
  })

  it('(d) Coruja → "Sem personagem": nome e jeito ficam', () => {
    expect(escolherPersonagem(escolherPersonagem(blankAgent(), 'analise'), null)).toMatchObject({ character: null, name: CORUJA.nome, tone: CORUJA.jeito })
  })

  it('(e) agente existente com a sugestão do personagem atual: nada muda', () => {
    const existing: AgentInput = { ...blankAgent(), id: 'ag-1', character: 'analise', name: CORUJA.nome, tone: CORUJA.jeito }
    expect(escolherPersonagem(existing, 'pesquisa')).toEqual({ ...existing, character: 'pesquisa' })
  })

  it('(f) atendimento novo, Onça → Sagui sem mexer: nome e tom viram os do Sagui', () => {
    const next = escolherPersonagem(escolherPersonagem(blankAtendimentoAgent(), 'vendas'), 'suporte')
    expect(next).toMatchObject({ character: 'suporte', name: 'Gui', tone: 'Prestativo e rápido, explica passo a passo.' })
  })
})

describe('Adendo 2 (B2): "Sem personagem" abre "Ícone e cor"', () => {
  it('com personagem começa fechado; "Sem personagem" abre; personagem depois não fecha', () => {
    const fechado = agentForm(blankAgent())
    expect(tagWith(fechado, 'data-agent-look-toggle')).toContain('aria-expanded="false"')
    expect(tagWith(fechado, 'id="agent-look-panel"')).toContain('hidden')
    expect(blocoIconeAberto(false, null)).toBe(true)
    expect(blocoIconeAberto(true, 'analise')).toBe(true)
    expect(blocoIconeAberto(false, 'analise')).toBe(false)
    // O formulário passa a escolha do seletor por `blocoIconeAberto`; aberto, o bloco vem sem `hidden`.
    expect(agentFormSource).toContain('setLookOpen((open) => blocoIconeAberto(open, character))')
    const aberto = agentForm({ ...blankAgent(), character: null })
    expect(tagWith(aberto, 'data-agent-look-toggle')).toContain('aria-expanded="true"')
    expect(tagWith(aberto, 'id="agent-look-panel"')).not.toContain('hidden')
  })
})
