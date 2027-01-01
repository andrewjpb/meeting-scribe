// Contrato 256 (CA10 a CA26): os estados novos do WhatsApp em Configurações › Contas, no painel de pareamento e no aviso
// da tela do WhatsApp. Renderizado com `react-dom/server` (sem DOM nos testes); o clique é a ação exportada que o botão
// chama. Os números são fictícios.
import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '../../src/shared/settings-defaults'
import { WHATSAPP_ERRORS, WHATSAPP_STATES, whatsappInstalled, type WhatsAppState, type WhatsAppStatus } from '../../src/shared/whatsapp'
import { useSettings } from '../../src/renderer/src/app/settingsStore'
import { painelNoEstado, PareamentoView, whatsappAcoes, WhatsAppSection } from '../../src/renderer/src/features/settings/WhatsAppSection'
import type { PareamentoEstado } from '../../src/renderer/src/features/whatsapp/pareamento'
import { useWhatsApp } from '../../src/renderer/src/features/whatsapp/whatsappStore'
import { WhatsAppScreen } from '../../src/renderer/src/features/whatsapp/WhatsAppScreen'
import pareamentoSource from '../../src/renderer/src/features/whatsapp/pareamento.ts?raw'
import sectionSource from '../../src/renderer/src/features/settings/WhatsAppSection.tsx?raw'

vi.mock('zustand', async (original) => (await import('./zustand-ssr')).withCurrentState(await original()))

const PAREAR = 'O WhatsApp recusou esta versão do app. Atualize o LAP Reuniões para parear de novo.'
const CONECTAR = 'O WhatsApp recusou esta versão do app. Atualize o LAP Reuniões para conectar de novo.'
const DESTINO = '/configuracoes/geral#atualizacoes'

const PARADO: WhatsAppStatus = { state: 'stopped', me: null, busy: null, error: null, progress: null, riskAcceptedAt: null }
const status = (mudanca: Partial<WhatsAppStatus>): WhatsAppStatus => ({ ...PARADO, ...mudanca })
const RECUSA_COM_CONTA = status({ state: 'disconnected', reason: 'outdated' })
const RECUSA_SEM_CONTA = status({ state: 'pairing', reason: 'outdated' })

const noRouter = (tela: ReactNode): string => renderToStaticMarkup(<MemoryRouter>{tela}</MemoryRouter>)
const secao = (atual: WhatsAppStatus): string => {
  useWhatsApp.setState({ status: atual, loadFailed: false })
  return noRouter(<WhatsAppSection />)
}
const tela = (atual: WhatsAppStatus): string => {
  useWhatsApp.setState({ status: atual })
  return noRouter(<WhatsAppScreen />)
}

const texto = (out: string): string => out.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, '')
/** A tag de abertura do elemento com o atributo. */
const tag = (out: string, attr: string): string => new RegExp(`<[^>]*${attr}[^>]*>`).exec(out)?.[0] ?? ''
/** O HTML do elemento com o atributo, com os filhos, contando os de mesmo nome dentro dele. */
function elemento(out: string, attr: string): string {
  const inicio = new RegExp(`<(\\w+)[^>]*${attr}[^>]*>`).exec(out)
  if (!inicio) return ''
  const resto = out.slice(inicio.index)
  let nivel = 0
  for (const marca of resto.matchAll(new RegExp(`<(/?)${inicio[1] ?? ''}\\b[^>]*>`, 'g'))) {
    nivel += marca[1] ? -1 : 1
    if (nivel === 0) return resto.slice(0, marca.index + marca[0].length)
  }
  return resto
}
const linha = (out: string): string => texto(elemento(out, 'data-whatsapp-line'))
const botoes = (out: string): string[] => [...out.matchAll(/<button[^>]*>([\s\S]*?)<\/button>/g)].map((m) => texto(m[1] ?? ''))
const controles = (out: string): string[] => botoes(elemento(out, 'data-whatsapp-controls'))

const nada = (): void => undefined
const acoesDaView = { onPhone: nada, onPedirCodigo: nada, onTentarDeNovo: nada, onAbrirAtualizacoes: nada, onCancelar: nada }
const ESPERANDO: PareamentoEstado = { quadro: 'esperando', qr: null, code: null, pedidoFalhou: false, codigoFalhou: false }
const painel = (mudanca: Partial<PareamentoEstado>, phone = ''): string =>
  renderToStaticMarkup(<PareamentoView estado={{ ...ESPERANDO, ...mudanca }} phone={phone} {...acoesDaView} />)

/** Clica no `Button` com a ação, na árvore que a parte sem estado devolve. */
function clicar(no: ReactNode, action: string): boolean {
  if (Array.isArray(no)) return no.some((filho: ReactNode) => clicar(filho, action))
  if (!isValidElement(no)) return false
  const { props } = no as ReactElement<{ action?: ReactNode; onClick?: () => void; children?: ReactNode }>
  if (props.action === action) {
    props.onClick?.()
    return true
  }
  return clicar(props.children, action)
}

const invoke = vi.fn()
const send = vi.fn()

beforeEach(() => {
  invoke.mockReset()
  invoke.mockResolvedValue(PARADO)
  send.mockReset()
  vi.stubGlobal('window', { __scribeApi: { invoke, send, on: () => () => undefined }, innerWidth: 1120, location: { hash: '' } })
  useSettings.setState({ settings: { ...DEFAULT_SETTINGS }, loaded: true })
})
afterEach(() => vi.unstubAllGlobals())

describe('Configurações › Contas › WhatsApp, fora do painel (contrato 256)', () => {
  const ATUALIZANDO = status({ busy: 'updating', progress: 'Baixando e instalando do PyPI…' })

  it('CA10: atualizando, a linha diz o andamento e o bloco não tem botão', () => {
    const html = secao(ATUALIZANDO)
    expect(linha(html)).toBe('Atualizando os componentes do WhatsApp… · Baixando e instalando do PyPI…')
    expect(html).toContain('data-whatsapp-controls')
    expect(elemento(html, 'data-whatsapp-controls')).not.toContain('<button')
  })

  it('CA11: atualizando, o item da barra lateral continua', () => {
    expect(whatsappInstalled(ATUALIZANDO.state)).toBe(true)
  })

  it('CA12: não foi possível atualizar: a nota com "Tentar de novo", sem Ligar, Remover nem a nota de erro', () => {
    const html = secao(status({ error: 'update-failed' }))
    expect(linha(html)).toBe('Parado')
    const nota = elemento(html, 'data-notice="whatsapp-update-failed"')
    expect(tag(nota, 'data-notice')).toContain('role="alert"')
    expect(texto(elemento(nota, 'class="min-w-0'))).toBe('Não foi possível atualizar os componentes do WhatsApp. Verifique a internet e tente de novo.')
    expect(texto(elemento(nota, 'data-action="whatsapp-update-retry"'))).toBe('Tentar de novo')
    for (const fora of ['data-action="whatsapp-start"', 'data-action="whatsapp-remove"', 'data-notice="whatsapp-error"']) expect(html).not.toContain(fora)
  })

  it('CA13: "Tentar de novo" chama whatsapp-start uma vez, e a nota some no estado seguinte', async () => {
    useWhatsApp.setState({ status: status({ error: 'update-failed' }) })
    invoke.mockResolvedValue(ATUALIZANDO)
    await whatsappAcoes.tentarAtualizar()
    expect(invoke.mock.calls).toEqual([['scribe:whatsapp-start']])
    expect(useWhatsApp.getState().status).toEqual(ATUALIZANDO)
    expect(noRouter(<WhatsAppSection />)).not.toContain('whatsapp-update-failed')
    expect(sectionSource).toMatch(/data-action="whatsapp-update-retry"[^>]*onClick=\{\(\) => void whatsappAcoes\.tentarAtualizar\(\)\}/)
  })

  it('CA14: os outros erros continuam com a nota de erro, Ligar e Remover', () => {
    for (const error of WHATSAPP_ERRORS.filter((item) => item !== 'update-failed')) {
      const html = secao(status({ error }))
      expect(html, error).toContain('data-notice="whatsapp-error"')
      expect(controles(html), error).toEqual(['Ligar', 'Remover'])
      expect(html, error).not.toContain('whatsapp-update-failed')
    }
  })

  it('CA15: recusa com conta: Desconectado, a nota abaixo do aviso fixo, sem Parear e com Desligar', () => {
    const html = secao(RECUSA_COM_CONTA)
    expect(linha(html)).toBe('Desconectado')
    const nota = elemento(html, 'data-notice="whatsapp-outdated"')
    expect(texto(elemento(nota, 'class="min-w-0'))).toBe(CONECTAR)
    expect(texto(elemento(nota, 'data-action="whatsapp-open-updates"'))).toBe('Abrir Atualizações')
    expect(html.indexOf('data-notice="whatsapp-outdated"')).toBeGreaterThan(html.indexOf('data-notice="whatsapp-warning"'))
    expect(html).not.toContain('data-action="whatsapp-pair"')
    expect(controles(html)).toEqual(['Desligar'])
  })

  it('CA15: a recusa com conta fecha o painel e a tela de risco como em "Cancelar"; a recusa sem conta, não', () => {
    expect(painelNoEstado('pairing', RECUSA_COM_CONTA)).toBe('cancelar')
    expect(painelNoEstado('risk-pair', RECUSA_COM_CONTA)).toBe('fechar')
    expect(painelNoEstado(null, RECUSA_COM_CONTA)).toBe('manter')
    for (const panel of ['pairing', 'risk-pair'] as const) {
      expect(painelNoEstado(panel, RECUSA_SEM_CONTA)).toBe('manter')
      expect(painelNoEstado(panel, status({ state: 'disconnected' }))).toBe('manter')
    }
    whatsappAcoes.cancelarPareamento()
    expect(send.mock.calls).toEqual([['scribe:whatsapp-pair-cancel', undefined]])
  })

  it('o painel fecha ao conectar ou parar, como antes; atualizando ou sem conseguir, nenhum painel fica', () => {
    expect(painelNoEstado('pairing', status({ state: 'connected' }))).toBe('fechar')
    expect(painelNoEstado('pairing', PARADO)).toBe('fechar')
    expect(painelNoEstado('remove', PARADO)).toBe('manter')
    expect(painelNoEstado('risk-install', status({ state: 'not-installed' }))).toBe('manter')
    expect(painelNoEstado('remove', ATUALIZANDO)).toBe('fechar')
    expect(painelNoEstado('remove', status({ error: 'update-failed' }))).toBe('fechar')
  })

  it('CA25: sem motivo, busy nem erro, a linha e os botões são os de antes', () => {
    const esperado: Record<WhatsAppState, [string, string[]]> = {
      'not-installed': ['Não instalado', ['Instalar']],
      installing: ['Instalando…', []],
      stopped: ['Parado', ['Ligar', 'Remover']],
      pairing: ['Aguardando pareamento', ['Parear', 'Desligar']],
      connected: ['Conectado', ['Sair da conta', 'Desligar']],
      disconnected: ['Desconectado', ['Parear', 'Desligar']],
      banned: ['Número bloqueado pelo WhatsApp', ['Sair da conta', 'Desligar', 'Remover']],
    }
    for (const state of WHATSAPP_STATES) {
      const html = secao(status({ state }))
      expect([linha(html), controles(html)], state).toEqual(esperado[state])
      expect([...html.matchAll(/data-notice="([^"]+)"/g)].map((m) => m[1]), state).toEqual(['whatsapp-warning'])
    }
  })
})

describe('o painel de pareamento (contrato 256)', () => {
  it('CA16: a recusa sem conta troca o painel inteiro pela nota, "Abrir Atualizações" e "Cancelar"', () => {
    const html = painel({ quadro: 'recusado', code: 'ABCD-1234', pedidoFalhou: true })
    expect(tag(html, 'data-whatsapp-pairing')).toContain('data-whatsapp-qr-state="recusado"')
    expect(texto(elemento(html, 'data-notice="whatsapp-outdated"'))).toBe(PAREAR)
    expect(botoes(html)).toEqual(['Abrir Atualizações', 'Cancelar'])
    expect(tag(html, 'data-action="whatsapp-open-updates"')).toContain('bg-accent')
    for (const fora of ['data-whatsapp-qr=', 'data-whatsapp-qr-loading', 'data-whatsapp-pair-hint', 'Aponte a câmera', 'id="whatsapp-phone"', 'Pedir código', 'data-whatsapp-pair-code', 'whatsapp-pair-failed'])
      expect(html).not.toContain(fora)
    const bloco = secao(RECUSA_SEM_CONTA)
    expect(linha(bloco)).toBe('Aguardando pareamento')
    expect(controles(bloco)).toEqual(['Parear', 'Desligar'])
    expect(bloco).not.toContain('whatsapp-outdated')
  })

  it('CA17: todo "Abrir Atualizações" leva ao bloco de atualizações', () => {
    const navigate = vi.fn()
    const view = PareamentoView({ estado: { ...ESPERANDO, quadro: 'recusado' }, phone: '', ...acoesDaView, onAbrirAtualizacoes: () => whatsappAcoes.abrirAtualizacoes(navigate) })
    expect(clicar(view, 'whatsapp-open-updates')).toBe(true)
    expect(navigate.mock.calls).toEqual([[DESTINO]])
    // Contrato 257: o botão do painel fecha o pareamento, como "Cancelar", antes de sair da aba.
    expect(sectionSource).toMatch(/onAbrirAtualizacoes=\{\(\) => \{[^}]*\n\s*onClose\(\)\n\s*whatsappAcoes\.abrirAtualizacoes\(navigate\)\n\s*\}\}/)
    expect(tag(secao(RECUSA_COM_CONTA), 'data-action="whatsapp-open-updates"')).toContain(`href="${DESTINO}"`)
    expect(tag(tela(RECUSA_COM_CONTA), 'data-action="whatsapp-open-updates"')).toContain(`href="${DESTINO}"`)
  })

  it('CA18: esperando, o esqueleto parado de 12 blocos e a legenda', () => {
    const html = painel({})
    expect(html).toContain('data-whatsapp-qr-state="esperando"')
    const esqueleto = elemento(html, 'data-whatsapp-qr-loading')
    expect(tag(esqueleto, 'data-whatsapp-qr-loading')).toMatch(/aria-hidden="true" width="192" height="164"/)
    expect([...esqueleto.matchAll(/<rect x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)" fill="var\(--bg-sunken\)"/g)].map((m) => m.slice(1).join(' '))).toEqual([
      '0 0 52 52',
      '140 0 52 52',
      '0 112 52 52',
      '64 0 64 12',
      '64 20 40 12',
      '64 40 64 12',
      '0 64 192 12',
      '0 88 128 12',
      '140 88 52 12',
      '64 112 128 12',
      '64 132 88 12',
      '64 152 128 12',
    ])
    expect(texto(elemento(html, 'role="status"'))).toBe('Gerando o QR…')
    expect(html).not.toMatch(/animate|<animate|is-loading|skeleton/)
  })

  it('CA19: o QR não chegou: o aviso e "Tentar de novo" no quadro, sem o esqueleto', () => {
    const html = painel({ quadro: 'sem-qr' })
    expect(texto(elemento(html, 'role="alert"'))).toBe('O QR não chegou. Verifique a internet e tente de novo.')
    const botao = elemento(html, 'data-action="whatsapp-qr-retry"')
    expect(texto(botao)).toBe('Tentar de novo')
    expect(botao).toContain('border-line-strong')
    expect(html).not.toContain('data-whatsapp-qr-loading')
    const onTentarDeNovo = vi.fn()
    clicar(PareamentoView({ estado: { ...ESPERANDO, quadro: 'sem-qr' }, phone: '', ...acoesDaView, onTentarDeNovo }), 'whatsapp-qr-retry')
    expect(onTentarDeNovo).toHaveBeenCalledTimes(1)
  })

  it('CA20: esperando, sem QR ou com QR, as instruções, o número e "Cancelar" continuam', () => {
    for (const estado of [{ quadro: 'esperando' }, { quadro: 'sem-qr' }, { quadro: 'qr', qr: 'qr-de-teste' }] as const) {
      const html = painel(estado)
      for (const dentro of ['data-whatsapp-pair-hint', 'Aponte a câmera do celular', 'id="whatsapp-phone"', 'Pedir código', 'data-action="whatsapp-pair-close"']) expect(html, estado.quadro).toContain(dentro)
      expect(html.includes('data-whatsapp-qr="true"'), estado.quadro).toBe(estado.quadro === 'qr')
      expect(html, estado.quadro).not.toContain('whatsapp-outdated')
    }
  })

  it('CA6: o aviso do pedido que falhou continua, junto do quadro', () => {
    expect(texto(elemento(painel({ pedidoFalhou: true }), 'data-notice="whatsapp-pair-failed"'))).toBe('Não foi possível pedir o QR code ao serviço. Confira se ele está ligado.')
    expect(painel({})).not.toContain('whatsapp-pair-failed')
  })

  it('CA21: o erro do código fica abaixo do campo, ligado a ele, e o número continua', () => {
    const html = painel({ quadro: 'qr', qr: 'qr-de-teste', codigoFalhou: true }, '+55 11 90000-0000')
    const erro = tag(html, 'data-whatsapp-code-error')
    expect(erro).toContain('role="alert"')
    expect(erro).toContain('class="text-12 text-rec"')
    expect(texto(elemento(html, 'data-whatsapp-code-error'))).toBe('Não foi possível pedir o código. Confira o número e tente de novo.')
    const campo = tag(html, 'id="whatsapp-phone"')
    expect(campo).toContain('value="+55 11 90000-0000"')
    const id = / id="([^"]+)"/.exec(erro)?.[1] ?? 'sem id'
    expect(campo).toContain(`aria-describedby="${id}"`)
    expect(html.indexOf('data-whatsapp-code-error')).toBeGreaterThan(html.indexOf('id="whatsapp-phone"'))
    expect(html).not.toContain('data-whatsapp-pair-code')

    const sem = painel({ quadro: 'qr', qr: 'qr-de-teste' }, '+55 11 90000-0000')
    expect(sem).not.toContain('data-whatsapp-code-error')
    expect(sem).not.toContain('aria-describedby')
  })
})

describe('o aviso da tela do WhatsApp (contrato 256)', () => {
  const aviso = (atual: WhatsAppStatus): string => elemento(tela(atual), 'data-notice="whatsapp-not-connected"')

  it('CA22 e CA23: com a recusa, a frase do estado e "Abrir Atualizações"', () => {
    for (const [atual, frase] of [
      [RECUSA_COM_CONTA, CONECTAR],
      [RECUSA_SEM_CONTA, PAREAR],
    ] as const) {
      const nota = aviso(atual)
      expect(texto(nota)).toBe(`${frase}Abrir Atualizações`)
      expect(tag(nota, 'data-action="whatsapp-open-updates"')).toContain(`href="${DESTINO}"`)
      expect(nota).not.toContain('Abrir Contas')
    }
  })

  it('CA24: sem motivo, o aviso e "Abrir Contas" de antes', () => {
    for (const state of ['disconnected', 'pairing', 'stopped'] as const) {
      const nota = aviso(status({ state }))
      expect(texto(nota)).toBe('O WhatsApp não está conectado. Ligue o serviço e pareie o celular em Configurações › Contas.Abrir Contas')
      expect(nota).toContain('href="/configuracoes/contas"')
      expect(nota).not.toContain('whatsapp-open-updates')
    }
  })
})

it('CA26: sem estilo em linha, cor literal nem animação no código novo', () => {
  for (const source of [sectionSource, pareamentoSource]) expect(source).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|style=|animate-/i)
})
