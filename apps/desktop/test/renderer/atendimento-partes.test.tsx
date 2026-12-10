// Contrato 232, adendo 1 (CA14 a CA17): as três peças do atendimento renderizadas com `react-dom/server` (sem DOM nos
// testes): o desfecho com ícone e nome, a espera destacada só quando corre e os totais do período.
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { AtendimentoDesfecho, AtendimentoListado } from '../../src/shared/atendimento'
import { Desfecho, Espera, Totais } from '../../src/renderer/src/features/atendimento/AtendimentoPartes'
// O texto dos arquivos (`?raw`, como o teste estático do painel de email).
import fonte from '../../src/renderer/src/features/atendimento/AtendimentoPartes.tsx?raw'

const CHEGOU = '2026-12-10T19:41:00.000Z'
const T0 = Date.parse(CHEGOU)
const at = (extra: Partial<AtendimentoListado> = {}): AtendimentoListado => ({
  id: 'm1',
  chatId: '5511@s.whatsapp.net',
  agentId: 'ag-1',
  desfecho: 'nao-respondeu',
  chegouEm: CHEGOU,
  mensagens: 1,
  registradoEm: CHEGOU,
  ...extra,
})

/** O texto que a pessoa lê, sem as marcas. */
const texto = (out: string): string => out.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, '')
/** A tag de abertura do elemento com o atributo. */
const tag = (out: string, attr: string): string => new RegExp(`<[^>]*${attr}[^>]*>`).exec(out)?.[0] ?? ''
/** As classes do primeiro elemento com o atributo, ou da primeira tag com o nome. */
const classes = (fragment: string): string[] => (/class="([^"]*)"/.exec(fragment)?.[1] ?? '').split(/\s+/)

const CASOS: Array<[AtendimentoDesfecho, string, string, string]> = [
  ['respondeu', 'lucide-send', 'text-title', 'Respondeu'],
  ['propos', 'lucide-sparkles', 'text-title', 'Propôs'],
  ['passou', 'lucide-user-round', 'text-accent', 'Passou para você'],
  ['nao-respondeu', 'lucide-message-circle-off', 'text-rec', 'Não respondeu'],
  ['falhou', 'lucide-triangle-alert', 'text-rec', 'Falhou'],
  ['cancelou', 'lucide-ban', 'text-text-muted', 'Cancelou'],
]

describe('AtendimentoPartes', () => {
  it.each(CASOS)('CA14: Desfecho %s mostra o ícone em --text-muted e o nome em peso 500 na cor do desfecho, sem pílula', (desfecho, icone, cor, nome) => {
    const out = renderToStaticMarkup(<Desfecho desfecho={desfecho} />)
    const raiz = tag(out, `data-atendimento-desfecho="${desfecho}"`)
    expect(raiz).not.toBe('')
    expect(classes(raiz)).toEqual(expect.arrayContaining(['font-medium', cor]))
    const svg = /<svg[^>]*>/.exec(out)?.[0] ?? ''
    expect(svg).toContain(icone)
    expect(classes(svg)).toContain('text-text-muted')
    expect(texto(out)).toBe(nome)
    expect(out).not.toMatch(/\b(bg-|border|rounded)/)
  })

  it('CA15: sem espera (registro antigo) mostra "—"', () => {
    const out = renderToStaticMarkup(<Espera atendimento={at({ antigo: true })} agora={T0 + 4 * 60_000} />)
    expect(tag(out, 'data-atendimento-espera="sem"')).not.toBe('')
    expect(texto(out)).toBe('—')
  })

  it('CA15: espera encerrada mostra "esperou 42 s", ou só "42 s" com curto, sem ícone nem destaque', () => {
    const a = at({ desfecho: 'respondeu', respondidoEm: new Date(T0 + 42_000).toISOString() })
    const longo = renderToStaticMarkup(<Espera atendimento={a} agora={T0 + 4 * 60_000} />)
    expect(tag(longo, 'data-atendimento-espera="encerrada"')).not.toBe('')
    expect(texto(longo)).toBe('esperou 42 s')
    expect(longo).not.toContain('<svg')
    expect(longo).not.toContain('text-rec')
    const curto = renderToStaticMarkup(<Espera atendimento={a} agora={T0 + 4 * 60_000} curto />)
    expect(texto(curto)).toBe('42 s')
  })

  it('CA15: espera correndo mostra a ampulheta e o texto em --rec peso 500; com curto, "há 4 min" e a frase inteira com maiúscula no title', () => {
    const longo = renderToStaticMarkup(<Espera atendimento={at()} agora={T0 + 4 * 60_000} />)
    const raiz = tag(longo, 'data-atendimento-espera="correndo"')
    expect(classes(raiz)).toEqual(expect.arrayContaining(['text-rec', 'font-medium']))
    expect(raiz).not.toContain('title=')
    expect(longo).toContain('lucide-hourglass')
    expect(texto(longo)).toBe('esperando há 4 min')
    const curto = renderToStaticMarkup(<Espera atendimento={at()} agora={T0 + 4 * 60_000} curto />)
    expect(tag(curto, 'data-atendimento-espera="correndo"')).toContain('title="Esperando há 4 min"')
    expect(curto).toContain('lucide-hourglass')
    expect(texto(curto)).toBe('há 4 min')
  })

  it('CA16: Totais mostra as partes com o valor em peso 700 e algarismos tabulares, o rótulo em --text-muted e o alerta em --rec', () => {
    const out = renderToStaticMarkup(<Totais totais={{ chegaram: 10, respondidos: 5, naoRespondidos: 5, esperaMediaMs: 360_000 }} />)
    const raiz = tag(out, 'data-atendimento-totais')
    expect(classes(raiz)).toContain('text-text-muted')
    const valores = [...out.matchAll(/<b class="([^"]*)">([^<]*)<\/b>/g)].map(([, cls, valor]) => ({ cls: (cls ?? '').split(' '), valor }))
    expect(valores.map((v) => v.valor)).toEqual(['10', '5', '5', '6 min'])
    for (const v of valores) expect(v.cls).toEqual(expect.arrayContaining(['font-bold', 'tabular']))
    expect(valores.map((v) => v.cls.includes('text-rec'))).toEqual([false, false, true, false])
    expect(texto(out)).toBe('10 chegaram · 5 respondidos · 5 sem resposta · 6 min de espera média')
    expect(out).not.toContain('mr-1')
  })

  it('CA16: sem "sem resposta" o valor não fica em --rec; sem média, "sem dados"; com totais nulo nada é renderizado', () => {
    const out = renderToStaticMarkup(<Totais totais={{ chegaram: 1, respondidos: 1, naoRespondidos: 0, esperaMediaMs: null }} />)
    expect(out).not.toContain('text-rec')
    expect(texto(out)).toBe('1 chegou · 1 respondido · 0 sem resposta · sem dados de espera média')
    expect(renderToStaticMarkup(<Totais totais={null} />)).toBe('')
  })

  it('CA17: as peças só usam tokens (nenhum literal de cor, sombra, raio ou pílula), as mesmas cores nos dois temas', () => {
    expect(fonte).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(|var\(/)
    expect(fonte).not.toMatch(/\b(shadow|ring|rounded)(-|\b)|boxShadow|borderRadius/)
    // Toda cor é uma classe de token de design.md (text-<token>), que test/tokens.test.ts confere nos dois temas.
    const cores = [...new Set([...fonte.matchAll(/(?<=['"` ])(?:text|bg|border)-([a-z-]+)\b/g)].map(([, nome]) => nome).filter((nome) => !/^\d|^(left|center|right)$/.test(nome ?? '')))]
    expect(cores.sort()).toEqual(['accent', 'rec', 'text-faint', 'text-muted', 'title'])
  })
})
