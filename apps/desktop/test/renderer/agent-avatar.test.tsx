// Contrato 209 (CA5): o avatar do agente renderizado com `react-dom/server`. Em 64 px vale a pose pedida e o raio do
// painel; em 20 e 24, o rosto da padrão com o raio do controle; sem personagem (ou fora da lista), o selo de hoje das
// Automações ou o quadrado com `Bot` do atendimento. Nenhum tamanho usa `style`.
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { AgentAvatar } from '../../src/renderer/src/features/agents/AgentAvatar'

const AUTOMACOES = { kind: 'automacoes', icon: 'list-checks', color: 'green' } as const
const ATENDIMENTO = { kind: 'atendimento' } as const

const attr = (html: string, name: string): string | null => html.match(new RegExp(`${name}="([^"]*)"`))?.[1] ?? null

describe('AgentAvatar (CA5)', () => {
  it('mostra a pose pedida em 64, com o raio do painel', () => {
    const html = renderToStaticMarkup(<AgentAvatar size={64} character="atendente" pose="pausado" fallback={ATENDIMENTO} />)
    expect(attr(html, 'src')).toMatch(/personagens\/atendente\/pausado\.webp$/)
    expect(attr(html, 'data-agent-pose')).toBe('pausado')
    expect(attr(html, 'data-agent-avatar')).toBe('atendente')
    expect(attr(html, 'alt')).toBe('Capivara, atendente, pausado')
    expect(html).toContain('--radius-panel')
    expect(html).toContain('size-16')
    expect(html).not.toContain('loading=')
  })

  it('mostra o rosto da padrão em 24, com o raio do controle', () => {
    const html = renderToStaticMarkup(<AgentAvatar size={24} character="atendente" pose="chamando" fallback={ATENDIMENTO} />)
    expect(attr(html, 'src')).toMatch(/rosto\.webp$/)
    expect(attr(html, 'data-agent-pose')).toBe('rosto')
    expect(attr(html, 'alt')).toBe('Capivara, atendente')
    expect(html).toContain('--radius-control')
    expect(html).toContain('size-6')
    expect(attr(html, 'loading')).toBe('lazy')
  })

  it('faz o mesmo em 20', () => {
    const html = renderToStaticMarkup(<AgentAvatar size={20} character="atendente" pose="chamando" fallback={ATENDIMENTO} />)
    expect(attr(html, 'src')).toMatch(/rosto\.webp$/)
    expect(attr(html, 'data-agent-pose')).toBe('rosto')
    expect(html).toContain('--radius-control')
    expect(html).toContain('size-5')
  })

  it('usa a pose padrão em 40 e 56', () => {
    for (const size of [40, 56] as const) {
      const html = renderToStaticMarkup(<AgentAvatar size={size} character="vendas" pose="trabalhando" fallback={ATENDIMENTO} />)
      expect(attr(html, 'src')).toMatch(/personagens\/vendas\/padrao\.webp$/)
      expect(attr(html, 'data-agent-pose')).toBe('padrao')
      expect(html).toContain('--radius-panel')
    }
  })

  it('sem personagem, desenha o selo das Automações', () => {
    const html = renderToStaticMarkup(<AgentAvatar size={64} character={null} fallback={AUTOMACOES} />)
    expect(html).not.toContain('<img')
    expect(attr(html, 'data-agent-badge')).toBe('green')
    expect(html).toContain('lucide-list-checks')
  })

  it('com um id fora da lista, desenha o selo', () => {
    const html = renderToStaticMarkup(<AgentAvatar size={24} character={'dragao' as never} fallback={AUTOMACOES} />)
    expect(html).not.toContain('<img')
    expect(attr(html, 'data-agent-badge')).toBe('green')
  })

  it('sem personagem no atendimento, desenha o quadrado com Bot', () => {
    const html = renderToStaticMarkup(<AgentAvatar size={40} fallback={ATENDIMENTO} />)
    expect(html).not.toContain('<img')
    expect(html).toContain('lucide-bot')
    expect(html).not.toContain('data-agent-badge')
  })

  it('ao lado do nome escrito, fica decorativo', () => {
    const html = renderToStaticMarkup(<AgentAvatar size={56} character="juridico" fallback={AUTOMACOES} decorative />)
    expect(attr(html, 'alt')).toBe('')
    expect(attr(html, 'aria-hidden')).toBe('true')
  })

  it('nunca usa style', () => {
    const cases = [
      <AgentAvatar key="a" size={64} character="atendente" pose="chamando" fallback={ATENDIMENTO} />,
      <AgentAvatar key="b" size={20} character="geral" fallback={AUTOMACOES} />,
      <AgentAvatar key="c" size={40} fallback={AUTOMACOES} />,
      <AgentAvatar key="d" size={24} fallback={ATENDIMENTO} />,
    ]
    for (const element of cases) expect(renderToStaticMarkup(element)).not.toContain('style=')
  })
})
