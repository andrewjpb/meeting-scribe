// Contrato 256 (CA1 a CA9): o pareamento fora do React, com relógio falso. Nenhum QR nem número de verdade.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { WhatsAppPairing } from '../../src/shared/whatsapp'
import {
  CODIGO_FALHOU_TEXT,
  iniciarPareamento,
  PAIR_POLL_MS,
  pareamentoInicial,
  QR_ESPERA_TEXT,
  QR_PRAZO_MS,
  quadroDoQr,
  type Pareamento,
  type PareamentoEstado,
} from '../../src/renderer/src/features/whatsapp/pareamento'

type Resposta = Awaited<ReturnType<Parameters<typeof iniciarPareamento>[0]['pedir']>>

const NUMERO = '5511900000000'
const par = (mudanca: Partial<WhatsAppPairing> = {}): WhatsAppPairing => ({ state: 'pairing', qr: null, code: null, ...mudanca })
const QR = par({ qr: 'qr-de-teste' })

const pedir = vi.fn<(request: { phone?: string }) => Promise<Resposta>>()
/** O que o pedido de QR e o de código respondem agora. */
let respostaQr: () => Promise<Resposta>
let respostaCodigo: () => Promise<Resposta>
let estados: PareamentoEstado[]
let aberto: Pareamento | null

const estado = (): PareamentoEstado => estados.at(-1) ?? pareamentoInicial(undefined)
const abrir = (reason?: 'outdated'): Pareamento => (aberto = iniciarPareamento({ pedir, mudou: (novo) => estados.push(novo), reason }))
const passar = (ms: number): Promise<unknown> => vi.advanceTimersByTimeAsync(ms)
const pedidosDeQr = (): number => pedir.mock.calls.filter(([request]) => request.phone === undefined).length
/** Uma promessa que o teste resolve na hora que quiser. */
function adiada(): { promessa: Promise<Resposta>; resolver: (resposta: Resposta) => void } {
  let resolver: (resposta: Resposta) => void = () => undefined
  const promessa = new Promise<Resposta>((resolve) => (resolver = resolve))
  return { promessa, resolver }
}

beforeEach(() => {
  vi.useFakeTimers()
  estados = []
  aberto = null
  respostaQr = () => Promise.resolve(par())
  respostaCodigo = () => Promise.resolve(par({ code: 'ABCD-1234' }))
  pedir.mockReset()
  pedir.mockImplementation((request) => (request.phone === undefined ? respostaQr() : respostaCodigo()))
})
afterEach(() => {
  aberto?.parar()
  vi.useRealTimers()
})

describe('o prazo e a decisão do quadro (contrato 256)', () => {
  it('quadroDoQr segue a precedência recusado, qr, sem-qr, esperando', () => {
    expect(QR_PRAZO_MS).toBe(15_000)
    expect(PAIR_POLL_MS).toBe(3000)
    expect(QR_ESPERA_TEXT).toBe('Gerando o QR…')
    expect(CODIGO_FALHOU_TEXT).toBe('Não foi possível pedir o código. Confira o número e tente de novo.')
    const base = { qr: null, reason: undefined, semQrDesde: 1000, agora: 1000 + QR_PRAZO_MS }
    expect(quadroDoQr({ ...base, qr: 'x', reason: 'outdated' })).toBe('recusado')
    expect(quadroDoQr({ ...base, qr: 'x' })).toBe('qr')
    expect(quadroDoQr(base)).toBe('sem-qr')
    expect(quadroDoQr({ ...base, agora: base.agora - 1 })).toBe('esperando')
  })

  it('pede já e a cada 3 s', async () => {
    abrir()
    expect(pedidosDeQr()).toBe(1)
    await passar(2999)
    expect(pedidosDeQr()).toBe(1)
    await passar(1)
    expect(pedidosDeQr()).toBe(2)
  })

  it('CA1: sem QR, esperando até 14 999 ms e sem-qr aos 15 000 ms', async () => {
    abrir()
    await passar(14_999)
    expect(estado().quadro).toBe('esperando')
    await passar(1)
    expect(estado().quadro).toBe('sem-qr')
  })

  it('CA1: o prazo vale também com o pedido preso, sem resposta', async () => {
    respostaQr = () => new Promise(() => undefined)
    abrir()
    await passar(14_999)
    expect(estado().quadro).toBe('esperando')
    await passar(1)
    expect(estado().quadro).toBe('sem-qr')
  })

  it('CA2: tentar de novo pede na hora, volta a esperar e recomeça os 15 s', async () => {
    const pareamento = abrir()
    await passar(16_000)
    expect(estado().quadro).toBe('sem-qr')
    const antes = pedidosDeQr()
    pareamento.tentarDeNovo()
    expect(pedidosDeQr()).toBe(antes + 1)
    expect(estado().quadro).toBe('esperando')
    await passar(14_999)
    expect(estado().quadro).toBe('esperando')
    await passar(1)
    expect(estado().quadro).toBe('sem-qr')
  })

  it('CA3: o QR que chega depois do prazo aparece sem clique', async () => {
    abrir()
    await passar(15_500)
    expect(estado().quadro).toBe('sem-qr')
    respostaQr = () => Promise.resolve(QR)
    await passar(PAIR_POLL_MS)
    expect(estado()).toMatchObject({ quadro: 'qr', qr: 'qr-de-teste' })
  })

  it('CA4: o QR some e os 15 s contam desse momento', async () => {
    respostaQr = () => Promise.resolve(QR)
    abrir()
    await passar(29_000)
    expect(estado().quadro).toBe('qr')
    respostaQr = () => Promise.resolve(par())
    await passar(1000)
    expect(estado().quadro).toBe('esperando')
    await passar(14_999)
    expect(estado().quadro).toBe('esperando')
    await passar(1)
    expect(estado().quadro).toBe('sem-qr')
  })

  it('CA5: a recusa aparece na hora, pela resposta (com ou sem erro) ou pelo estado que o app já trazia', async () => {
    for (const resposta of [par({ reason: 'outdated' }), { error: 'service', reason: 'outdated' } as const]) {
      estados = []
      respostaQr = () => Promise.resolve(resposta)
      const pareamento = abrir()
      await passar(0)
      expect(estado().quadro).toBe('recusado')
      pareamento.parar()
    }

    expect(pareamentoInicial('outdated').quadro).toBe('recusado')
    estados = []
    abrir('outdated')
    await passar(20_000)
    expect(estados.every((item) => item.quadro === 'recusado')).toBe(true)
  })

  it('CA6: o pedido de QR que falha marca o aviso, e o quadro segue os 15 s', async () => {
    for (const falha of [() => Promise.reject(new Error('caiu')), () => Promise.resolve({ error: 'service' } as const)]) {
      estados = []
      respostaQr = falha
      const pareamento = abrir()
      await passar(14_999)
      expect(estado()).toMatchObject({ quadro: 'esperando', pedidoFalhou: true })
      await passar(1)
      expect(estado()).toMatchObject({ quadro: 'sem-qr', pedidoFalhou: true })
      respostaQr = () => Promise.resolve(QR)
      await passar(PAIR_POLL_MS)
      expect(estado()).toMatchObject({ quadro: 'qr', pedidoFalhou: false })
      pareamento.parar()
    }
  })

  it('CA7: parado, nenhum pedido sai e a resposta em curso não muda nada', async () => {
    const qr = adiada()
    const codigo = adiada()
    respostaQr = () => qr.promessa
    respostaCodigo = () => codigo.promessa
    const pareamento = abrir()
    pareamento.pedirCodigo(NUMERO)
    pareamento.parar()
    const chamadas = pedir.mock.calls.length
    const avisos = estados.length
    qr.resolver(QR)
    codigo.resolver({ error: 'service', reason: 'outdated' })
    pareamento.tentarDeNovo()
    pareamento.pedirCodigo(NUMERO)
    pareamento.numeroMudou()
    await passar(60_000)
    expect(pedir.mock.calls.length).toBe(chamadas)
    expect(estados.length).toBe(avisos)
  })

  it('uma resposta velha que volta depois da mais nova não vale', async () => {
    const velha = adiada()
    respostaQr = () => velha.promessa
    abrir()
    respostaQr = () => Promise.resolve(QR)
    await passar(PAIR_POLL_MS)
    expect(estado().quadro).toBe('qr')
    velha.resolver(par())
    await passar(0)
    expect(estado().quadro).toBe('qr')
  })
})

describe('o código por número (contrato 256, CA8)', () => {
  it('traz o código', async () => {
    const pareamento = abrir()
    pareamento.pedirCodigo(NUMERO)
    await passar(0)
    expect(pedir).toHaveBeenCalledWith({ phone: NUMERO })
    expect(estado()).toMatchObject({ code: 'ABCD-1234', codigoFalhou: false })
  })

  it('a falha marca o erro sem mexer no quadro nem nos 15 s', async () => {
    for (const falha of [() => Promise.reject(new Error('caiu')), () => Promise.resolve({ error: 'service' } as const), () => Promise.resolve(par())]) {
      estados = []
      respostaCodigo = falha
      const pareamento = abrir()
      await passar(10_000)
      pareamento.pedirCodigo(NUMERO)
      await passar(0)
      expect(estado()).toMatchObject({ quadro: 'esperando', codigoFalhou: true, code: null, pedidoFalhou: false })
      await passar(4999)
      expect(estado().quadro).toBe('esperando')
      await passar(1)
      expect(estado()).toMatchObject({ quadro: 'sem-qr', codigoFalhou: true })
      pareamento.parar()
    }
  })

  it('a recusa vira o quadro, sem marcar o erro', async () => {
    respostaCodigo = () => Promise.resolve({ error: 'service', reason: 'outdated' })
    const pareamento = abrir()
    await passar(0)
    pareamento.pedirCodigo(NUMERO)
    await passar(0)
    expect(estado()).toMatchObject({ quadro: 'recusado', codigoFalhou: false })
    expect(estados.some((item) => item.codigoFalhou)).toBe(false)
  })

  it('um pedido novo, editar o número ou a recusa limpam o erro', async () => {
    respostaCodigo = () => Promise.resolve({ error: 'service' })
    const pareamento = abrir()
    const falhar = async (): Promise<void> => {
      pareamento.pedirCodigo(NUMERO)
      await passar(0)
      expect(estado().codigoFalhou).toBe(true)
    }
    await falhar()
    pareamento.numeroMudou()
    expect(estado().codigoFalhou).toBe(false)

    await falhar()
    respostaCodigo = () => new Promise(() => undefined)
    pareamento.pedirCodigo(NUMERO)
    expect(estado().codigoFalhou).toBe(false)

    respostaCodigo = () => Promise.resolve({ error: 'service' })
    await falhar()
    respostaQr = () => Promise.resolve(par({ reason: 'outdated' }))
    await passar(PAIR_POLL_MS)
    expect(estado()).toMatchObject({ quadro: 'recusado', codigoFalhou: false })
  })
})

it('CA9: a frase da recusa não está escrita no renderer; as duas telas usam whatsappRefusalText', () => {
  const sources = import.meta.glob<string>('../../src/renderer/src/**/*.{ts,tsx,css,html}', { query: '?raw', import: 'default', eager: true })
  expect(Object.keys(sources).length).toBeGreaterThan(100)
  expect(Object.keys(sources).filter((path) => sources[path]?.includes('recusou esta versão'))).toEqual([])
  for (const tela of ['settings/WhatsAppSection.tsx', 'whatsapp/WhatsAppScreen.tsx']) {
    expect(sources[`../../src/renderer/src/features/${tela}`]).toContain('whatsappRefusalText(')
  }
})
