// Contrato 255: a saída do app espera o serviço do WhatsApp encerrar. O serviço que sobra de uma execução anterior disputa a
// sessão com o novo; por isso o `will-quit` segura a saída uma vez, encerra tudo, espera (com prazo) e pede para sair de novo.

export interface SaidaComEspera {
  /** Tudo o que o `will-quit` encerra sem esperar. */
  encerrar: () => void
  /** O que precisa terminar antes de o app sair. */
  esperar: () => Promise<unknown>
  /** Pede a saída de novo (`app.quit()`). */
  sair: () => void
  prazoMs: number
}

/** O tratador de `will-quit`. Uma falha em `encerrar` ou em `esperar` nunca impede a saída. */
export function criarSaidaComEspera({ encerrar, esperar, sair, prazoMs }: SaidaComEspera): (event: { preventDefault: () => void }) => void {
  let chamado = false
  return (event) => {
    if (chamado) return
    chamado = true
    event.preventDefault()
    try {
      encerrar()
    } catch (error) {
      console.error('[sair] falha ao encerrar:', error instanceof Error ? error.name : 'erro')
    }
    let timer: ReturnType<typeof setTimeout> | undefined
    const prazo = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, prazoMs)
    })
    const fim = (async () => esperar())().catch(() => undefined)
    void Promise.race([fim, prazo]).then(() => {
      clearTimeout(timer)
      sair()
    })
  }
}
