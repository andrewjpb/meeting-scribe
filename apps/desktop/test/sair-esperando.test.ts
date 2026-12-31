// Contrato 255: a saída do app espera o serviço do WhatsApp encerrar, com prazo.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { criarSaidaComEspera } from '../src/main/sair-esperando'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const montar = (esperar: () => Promise<unknown>, encerrar: () => void = () => undefined) => {
  const feito = { encerrar: vi.fn(encerrar), sair: vi.fn(), preventDefault: vi.fn() }
  const tratador = criarSaidaComEspera({ encerrar: feito.encerrar, esperar, sair: feito.sair, prazoMs: 4_000 })
  return { ...feito, disparar: () => tratador({ preventDefault: feito.preventDefault }) }
}

describe('sair esperando (CA19)', () => {
  it('segura a saída, encerra uma vez e sai quando a espera termina; no segundo will-quit, deixa passar', async () => {
    const saida = montar(() => new Promise((done) => setTimeout(done, 1_000)))
    saida.disparar()
    expect(saida.preventDefault).toHaveBeenCalledTimes(1)
    expect(saida.encerrar).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(999)
    expect(saida.sair).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(saida.sair).toHaveBeenCalledTimes(1)
    saida.disparar()
    await vi.advanceTimersByTimeAsync(10_000)
    expect(saida.preventDefault).toHaveBeenCalledTimes(1)
    expect(saida.encerrar).toHaveBeenCalledTimes(1)
    expect(saida.sair).toHaveBeenCalledTimes(1)
  })

  it('a espera que nunca termina sai aos 4 s', async () => {
    const saida = montar(() => new Promise(() => undefined))
    saida.disparar()
    await vi.advanceTimersByTimeAsync(3_999)
    expect(saida.sair).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(saida.sair).toHaveBeenCalledTimes(1)
  })

  it('uma falha ao esperar ou ao encerrar não prende o app', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const falhas = [
      montar(() => Promise.reject(new Error('x'))),
      montar(() => {
        throw new Error('x')
      }),
      montar(
        () => Promise.resolve(),
        () => {
          throw new Error('x')
        },
      ),
    ]
    for (const saida of falhas) {
      saida.disparar()
      await vi.advanceTimersByTimeAsync(0)
      expect(saida.preventDefault).toHaveBeenCalledTimes(1)
      expect(saida.sair).toHaveBeenCalledTimes(1)
    }
  })
})
