// Contrato 205 (CA1 a CA10): Configurações › Contas › "Ritmo das respostas automáticas". Renderizado com
// `react-dom/server` (sem DOM nos testes); o clique, a digitação e a saída do campo são as ações de `ritmoAcoes`, as
// mesmas que o `onClick`, o `onChange` e o `onBlur` da tela chamam.
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { settingsPath } from '../../src/shared/routes'
import { DEFAULT_SETTINGS } from '../../src/shared/settings-defaults'
import {
  settingsIndex,
  WHATSAPP_RITMO_LIDA_DESCRIPTION,
  WHATSAPP_RITMO_SILENCIO_DESCRIPTION,
} from '../../src/shared/settings-index'
import { WHATSAPP_RITMO_AVISO, WHATSAPP_RITMO_DEFAULTS, type WhatsAppRitmoSettings } from '../../src/shared/whatsapp-ritmo'
import { useSettings } from '../../src/renderer/src/app/settingsStore'
import { segundosDe, ritmoProblems, draftDe, unidadeDe } from '../../src/renderer/src/features/settings/ritmoForm'
import { searchSettings } from '../../src/renderer/src/features/settings/settingsTabs'
import { SettingsScreen } from '../../src/renderer/src/features/settings/SettingsScreen'
import { ritmoAcoes, useRitmoTela, WhatsAppRitmoSection } from '../../src/renderer/src/features/settings/WhatsAppRitmoSection'
// O texto dos dois arquivos (o `?raw` do Vite: os testes do renderer não têm os tipos do Node para `readFileSync`).
import ritmoFormSource from '../../src/renderer/src/features/settings/ritmoForm.ts?raw'
import sectionSource from '../../src/renderer/src/features/settings/WhatsAppRitmoSection.tsx?raw'

vi.mock('zustand', async (original) => (await import('./zustand-ssr')).withCurrentState(await original()))

const PADRAO: WhatsAppRitmoSettings = { ...WHATSAPP_RITMO_DEFAULTS, quiet: { ...WHATSAPP_RITMO_DEFAULTS.quiet } }
const PERSONALIZADO: WhatsAppRitmoSettings = { ...PADRAO, preset: 'personalizado', minSeconds: 45, maxSeconds: 180 }

const semear = (whatsappRitmo: WhatsAppRitmoSettings): void => useSettings.setState({ settings: { ...DEFAULT_SETTINGS, whatsappRitmo }, loaded: true })
const render = (): string => renderToStaticMarkup(<WhatsAppRitmoSection />)
/** O texto que a pessoa lê, sem as marcas. */
const texto = (out: string): string => out.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, '')
/** A tag de abertura do elemento com o atributo. */
const tag = (out: string, attr: string): string => new RegExp(`<[^>]*${attr}[^>]*>`).exec(out)?.[0] ?? ''
/** O `textContent` do primeiro elemento com o atributo (sem elemento do mesmo nome dentro). */
const conteudo = (out: string, attr: string): string => texto(new RegExp(`<(\\w+)[^>]*${attr}[^>]*>([\\s\\S]*?)</\\1>`).exec(out)?.[2] ?? '')
/** O interruptor dentro do invólucro com o atributo. */
const interruptor = (out: string, attr: string): string => new RegExp(`${attr}[^>]*>\\s*(<button[^>]*>)`).exec(out)?.[1] ?? ''

const invoke = vi.fn()
const pedidos = (): unknown[] => invoke.mock.calls.filter((call) => call[0] === 'scribe:whatsapp-ritmo-save').map((call) => call[1])

beforeEach(() => {
  invoke.mockReset()
  invoke.mockImplementation((channel: string, pedido: WhatsAppRitmoSettings) =>
    Promise.resolve(channel === 'scribe:whatsapp-ritmo-save' ? { ok: true, settings: { ...DEFAULT_SETTINGS, whatsappRitmo: pedido } } : undefined),
  )
  vi.stubGlobal('window', { __scribeApi: { invoke, send: vi.fn(), on: () => () => undefined }, location: { hash: '' } })
  useRitmoTela.setState({ drafts: {}, problemas: {}, falhou: false })
  semear(PADRAO)
})
afterEach(() => vi.unstubAllGlobals())

describe('Configurações › Contas › Ritmo das respostas automáticas (contrato 205)', () => {
  it('CA1: a seção fica depois do WhatsApp e antes do Instagram, com título, descrição e o aviso inteiro', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={[settingsPath('contas')]}>
        <Routes>
          <Route path={settingsPath(':aba' as 'contas')} element={<SettingsScreen />} />
        </Routes>
      </MemoryRouter>,
    )
    const whatsapp = html.indexOf('aria-label="WhatsApp"')
    const ritmo = html.indexOf('data-settings-anchor="ritmo-whatsapp"')
    const instagram = html.indexOf('data-settings-anchor="instagram"')
    expect(whatsapp).toBeGreaterThan(-1)
    expect(ritmo).toBeGreaterThan(whatsapp)
    expect(instagram).toBeGreaterThan(ritmo)
    const secao = render()
    expect(secao).toMatch(/^<div data-whatsapp-ritmo="true"><section /)
    expect(secao).toContain('aria-label="Ritmo das respostas automáticas"')
    expect(texto(secao)).toContain('Vale para toda conversa em Responder sozinho que usa o ritmo padrão.')
    expect(conteudo(secao, 'data-notice="whatsapp-ritmo-aviso"')).toBe(WHATSAPP_RITMO_AVISO)
    expect(secao).toMatch(/data-whatsapp-ritmo-aviso[^>]*>\s*<div[^>]*data-notice="whatsapp-ritmo-aviso"/)
  })

  it('CA2: os quatro ritmos na ordem, só Natural marcado e sem os campos do Personalizado; "Calmo" grava o resto igual', async () => {
    const html = render()
    const botoes = [...html.matchAll(/<button[^>]*data-whatsapp-ritmo-preset="([^"]+)" aria-pressed="(true|false)"[^>]*>([^<]+)<\/button>/g)].map((m) => [m[1], m[2], m[3]])
    expect(botoes).toEqual([
      ['rapido', 'false', 'Rápido'],
      ['natural', 'true', 'Natural'],
      ['calmo', 'false', 'Calmo'],
      ['personalizado', 'false', 'Personalizado'],
    ])
    expect(html).not.toContain('data-whatsapp-ritmo-min')
    await ritmoAcoes.escolher({ preset: 'calmo' })
    expect(pedidos()).toEqual([{ ...PADRAO, preset: 'calmo' }])
    expect(invoke.mock.calls.some((call) => call[0] === 'scribe:settings-update')).toBe(false)
  })

  it('CA3: a frase do ritmo, com os números em peso 500', () => {
    expect(conteudo(render(), 'data-whatsapp-ritmo-frase')).toBe('Responde entre 2 e 5 minutos depois da mensagem.')
    expect(render()).toMatch(/data-whatsapp-ritmo-frase[^>]*>Responde entre <span class="font-medium">2 e 5 minutos<\/span> depois da mensagem\.</)
    semear(PERSONALIZADO)
    expect(conteudo(render(), 'data-whatsapp-ritmo-frase')).toBe('Responde entre 45 segundos e 3 minutos depois da mensagem.')
  })

  it('CA4: Personalizado mostra 45 segundos e 3 minutos; fora dos limites é null; máximo menor não grava', async () => {
    semear(PERSONALIZADO)
    const html = render()
    expect(tag(html, 'data-whatsapp-ritmo-min=""')).toContain('value="45"')
    expect(tag(html, 'data-whatsapp-ritmo-max=""')).toContain('value="3"')
    expect(html).toMatch(/data-whatsapp-ritmo-min-unit=""[^>]*>[\s\S]*?<option value="segundos" selected="">/)
    expect(html).toMatch(/data-whatsapp-ritmo-max-unit=""[^>]*>[\s\S]*?<option value="minutos" selected="">/)
    expect(unidadeDe(45)).toEqual({ value: '45', unit: 'segundos' })
    expect(unidadeDe(180)).toEqual({ value: '3', unit: 'minutos' })
    expect(segundosDe('4', 'segundos')).toBeNull()
    expect(segundosDe('121', 'minutos')).toBeNull()
    expect(segundosDe('2', 'minutos')).toBe(120)
    expect(ritmoProblems({ ...draftDe(PERSONALIZADO), min: '10', minUnit: 'minutos', max: '5', maxUnit: 'minutos' })).toEqual({ max: 'O máximo não pode ser menor que o mínimo.' })

    ritmoAcoes.editar('min', '10')
    ritmoAcoes.editar('minUnit', 'minutos')
    ritmoAcoes.editar('max', '5')
    ritmoAcoes.editar('maxUnit', 'minutos')
    await ritmoAcoes.sair()
    expect(invoke).not.toHaveBeenCalled()
    expect(conteudo(render(), 'data-whatsapp-ritmo-problema')).toBe('O máximo não pode ser menor que o mínimo.')
  })

  it('CA5: lida e dividir ligados, com os nomes e as descrições; o clique em lida manda markRead: false', async () => {
    const html = render()
    expect(interruptor(html, 'data-whatsapp-ritmo-lida')).toContain('aria-checked="true"')
    expect(interruptor(html, 'data-whatsapp-ritmo-dividir')).toContain('aria-checked="true"')
    const t = texto(html)
    expect(t).toContain('Marcar como lida antes de responder')
    expect(t).toContain('A mensagem aparece como lida, o agente “lê” por alguns segundos e só então mostra “digitando…”.')
    expect(t).toContain('Dividir respostas longas em mensagens curtas')
    expect(t).toContain('Resposta com mais de um parágrafo ou de 280 caracteres sai em até 3 mensagens, cada uma com o seu “digitando…”.')
    await ritmoAcoes.escolher({ markRead: false })
    expect(pedidos()).toEqual([{ ...PADRAO, markRead: false }])
  })

  it('CA6: por hora 30 e por dia 80; 61 e 301 mostram a frase sem gravar; 45 grava maxPerHour: 45', async () => {
    const html = render()
    expect(tag(html, 'data-whatsapp-ritmo-hora=""')).toContain('value="30"')
    expect(html).toMatch(/data-whatsapp-ritmo-hora=""[^>]*\/><\/div><span[^>]*>por hora<\/span>/)
    expect(tag(html, 'data-whatsapp-ritmo-dia=""')).toContain('value="80"')
    expect(html).toMatch(/data-whatsapp-ritmo-dia=""[^>]*\/><\/div><span[^>]*>por dia<\/span>/)
    expect(texto(html)).toContain('Respostas por hora, somando todas as conversas')
    expect(texto(html)).toContain('De 1 a 60. Passou disso, a conversa fica para você, com uma notificação.')
    expect(texto(html)).toContain('Respostas por dia')
    expect(texto(html)).toContain('De 1 a 300. Uma resposta dividida conta como uma.')

    ritmoAcoes.editar('hora', '61')
    await ritmoAcoes.sair()
    expect(invoke).not.toHaveBeenCalled()
    expect(tag(render(), 'data-whatsapp-ritmo-problema')).toContain('role="status"')
    expect(conteudo(render(), 'data-whatsapp-ritmo-problema')).toBe('Use um número de 1 a 60.')

    useRitmoTela.setState({ drafts: {}, problemas: {} })
    ritmoAcoes.editar('dia', '301')
    await ritmoAcoes.sair()
    expect(invoke).not.toHaveBeenCalled()
    expect(conteudo(render(), 'data-whatsapp-ritmo-problema')).toBe('Use um número de 1 a 300.')

    useRitmoTela.setState({ drafts: {}, problemas: {} })
    ritmoAcoes.editar('hora', '45')
    await ritmoAcoes.sair()
    expect(pedidos()).toEqual([{ ...PADRAO, maxPerHour: 45 }])
    expect(tag(render(), 'data-whatsapp-ritmo-hora=""')).toContain('value="45"')
  })

  it('CA7: silêncio desligado sem os campos; ligado com 22:00 e 07:00; hora igual ou inválida não grava', async () => {
    expect(render()).not.toContain('data-whatsapp-ritmo-silencio-inicio')
    semear({ ...PADRAO, quiet: { enabled: true, start: '22:00', end: '07:00' } })
    const html = render()
    expect(interruptor(html, 'data-whatsapp-ritmo-silencio')).toContain('aria-checked="true"')
    expect(html).toMatch(/data-whatsapp-ritmo-silencio-inicio=""[^>]*value="22:00"[^>]*\/><\/div><span[^>]*>e<\/span><div[^>]*><input[^>]*data-whatsapp-ritmo-silencio-fim=""[^>]*value="07:00"/)

    ritmoAcoes.editar('inicio', '07:00')
    await ritmoAcoes.sair()
    expect(invoke).not.toHaveBeenCalled()
    expect(conteudo(render(), 'data-whatsapp-ritmo-problema')).toBe('Início e fim não podem ser iguais.')

    useRitmoTela.setState({ drafts: {}, problemas: {} })
    ritmoAcoes.editar('inicio', '25:00')
    await ritmoAcoes.sair()
    expect(invoke).not.toHaveBeenCalled()
    expect(conteudo(render(), 'data-whatsapp-ritmo-problema')).toBe('Use horas no formato HH:MM, de 00:00 a 23:59.')
  })

  it('CA8: o canal recusa: a frase de falha e o ritmo gravado continua marcado; nenhuma conta de tempo no renderer', async () => {
    invoke.mockImplementation(() => Promise.resolve({ ok: false, error: 'invalid' }))
    await ritmoAcoes.escolher({ preset: 'rapido' })
    expect(pedidos()).toEqual([{ ...PADRAO, preset: 'rapido' }])
    const html = render()
    expect(tag(html, 'data-whatsapp-ritmo-falha')).toContain('role="status"')
    expect(texto(html)).toContain('Não foi possível salvar. Tente de novo.')
    expect(tag(html, 'data-whatsapp-ritmo-preset="natural"')).toContain('aria-pressed="true"')
    expect(tag(html, 'data-whatsapp-ritmo-preset="rapido"')).toContain('aria-pressed="false"')

    for (const source of [sectionSource, ritmoFormSource]) {
      expect(source.length).toBeGreaterThan(0)
      for (const palavra of ['setTimeout', 'setInterval', 'Date.now']) expect(source).not.toContain(palavra)
    }
  })

  it('CA9: "silêncio" e "lida" acham as linhas na aba contas, com as mesmas descrições da tela', () => {
    const index = settingsIndex('Claude')
    const achadas = (query: string): string[] => searchSettings(index, query).flatMap((group) => group.indexes.map((i) => `${index[i]?.tab}:${index[i]?.name}`))
    expect(achadas('silêncio')).toContain('contas:Não responder sozinho entre')
    expect(achadas('lida')).toContain('contas:Marcar como lida antes de responder')
    const silencio = index.find((entry) => entry.name === 'Não responder sozinho entre')
    const lida = index.find((entry) => entry.name === 'Marcar como lida antes de responder')
    expect(silencio).toMatchObject({ tab: 'contas', section: 'Ritmo das respostas automáticas', description: WHATSAPP_RITMO_SILENCIO_DESCRIPTION })
    expect(lida).toMatchObject({ tab: 'contas', section: 'Ritmo das respostas automáticas', description: WHATSAPP_RITMO_LIDA_DESCRIPTION })
    semear({ ...PADRAO, quiet: { ...PADRAO.quiet, enabled: true } })
    const html = render()
    expect(html).toContain(`data-setting-description="${WHATSAPP_RITMO_SILENCIO_DESCRIPTION}"`)
    expect(html).toContain(`data-setting-description="${WHATSAPP_RITMO_LIDA_DESCRIPTION}"`)
  })

  it('CA10: sem estilo inline nem cor literal, nos padrão e personalizado', () => {
    for (const ritmo of [PADRAO, { ...PERSONALIZADO, quiet: { enabled: true, start: '22:00', end: '07:00' } }]) {
      semear(ritmo)
      const html = render()
      expect(html).not.toContain('style=')
      expect(html).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i)
    }
    expect(sectionSource).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|style=/i)
  })

  it('alinhamento (devolução do layout.configuracoes): o primeiro filho de cada coluna de controle é uma caixa, nunca `contents`', () => {
    // O smoke mede o `x` do primeiro filho de `[data-setting-control]`; com `display: contents` ele não tem caixa (x = 0).
    for (const ritmo of [PADRAO, { ...PERSONALIZADO, quiet: { enabled: true, start: '22:00', end: '07:00' } }]) {
      semear(ritmo)
      const primeiros = [...render().matchAll(/data-setting-control="true"[^>]*>(<[^>]+>)/g)].map((match) => match[1] ?? '')
      expect(primeiros.length).toBe(ritmo.preset === 'personalizado' ? 8 : 6)
      for (const tagAbre of primeiros) expect(tagAbre).not.toMatch(/class="[^"]*\bcontents\b/)
    }
  })
})
