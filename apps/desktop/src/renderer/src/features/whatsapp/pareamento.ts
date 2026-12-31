// Contrato 256: o pareamento do WhatsApp fora do React. Pede o QR na hora e a cada 3 s, conta os 15 s sem QR e decide o
// que o quadro mostra: a recusa da versão, o QR, "o QR não chegou" ou a espera. Também pede o código por número. A tela
// (`WhatsAppSection.tsx`) só desenha o estado que sai daqui.
import type { WhatsAppError, WhatsAppPairing, WhatsAppReason } from '@shared/whatsapp'

/** Quanto tempo sem QR até a tela dizer que ele não chegou. */
export const QR_PRAZO_MS = 15_000
/** Intervalo em que o QR é pedido de novo (o WhatsApp troca o código a cada ~20 s). */
export const PAIR_POLL_MS = 3000

export const QR_ESPERA_TEXT = 'Gerando o QR…'
export const CODIGO_FALHOU_TEXT = 'Não foi possível pedir o código. Confira o número e tente de novo.'

export type QuadroDoQr = 'recusado' | 'qr' | 'sem-qr' | 'esperando'

interface QuadroEntrada {
  qr: string | null
  reason: WhatsAppReason | undefined
  /** Desde quando não há QR: a abertura do painel, ou o momento em que o QR que havia sumiu. */
  semQrDesde: number
  agora: number
}

export function quadroDoQr({ qr, reason, semQrDesde, agora }: QuadroEntrada): QuadroDoQr {
  if (reason === 'outdated') return 'recusado'
  if (qr) return 'qr'
  return agora - semQrDesde >= QR_PRAZO_MS ? 'sem-qr' : 'esperando'
}

/** O que o painel mostra. */
export interface PareamentoEstado {
  quadro: QuadroDoQr
  qr: string | null
  code: string | null
  /** O último pedido de QR falhou (a nota `whatsapp-pair-failed`). */
  pedidoFalhou: boolean
  /** O último pedido de código por número falhou, sem recusa da versão. */
  codigoFalhou: boolean
}

type Resposta = WhatsAppPairing | { error: WhatsAppError; reason?: WhatsAppReason | undefined }

interface PareamentoEntrada {
  pedir: (request: { phone?: string }) => Promise<Resposta>
  mudou: (estado: PareamentoEstado) => void
  /** O motivo que o estado do app já trazia ao abrir o painel: a recusa aparece sem esperar a primeira resposta. */
  reason?: WhatsAppReason | undefined
}

export interface Pareamento {
  /** Pede o QR na hora e recomeça os 15 s. */
  tentarDeNovo: () => void
  /** Pede o código de pareamento (só os dígitos do número). */
  pedirCodigo: (numero: string) => void
  /** A pessoa editou o número: o erro do código sai. */
  numeroMudou: () => void
  parar: () => void
}

/** O estado do painel ao abrir, antes de qualquer resposta. */
export function pareamentoInicial(reason: WhatsAppReason | undefined): PareamentoEstado {
  return { quadro: quadroDoQr({ qr: null, reason, semQrDesde: 0, agora: 0 }), qr: null, code: null, pedidoFalhou: false, codigoFalhou: false }
}

export function iniciarPareamento({ pedir, mudou, reason: reasonInicial }: PareamentoEntrada): Pareamento {
  let estado = pareamentoInicial(reasonInicial)
  let reason = reasonInicial
  let semQrDesde = Date.now()
  let parado = false
  let prazo: ReturnType<typeof setTimeout> | null = null
  // Os pedidos podem voltar fora de ordem: a resposta mais velha que a última usada não vale.
  let pedidos = 0
  let usado = 0
  let ultimoCodigo = 0

  /** Junta a mudança, refaz a decisão do quadro, arma o prazo e avisa a tela, só se algo mudou. */
  const aplicar = (mudanca: Partial<Omit<PareamentoEstado, 'quadro'>>): void => {
    const agora = Date.now()
    const novo = { ...estado, ...mudanca }
    if (estado.qr && !novo.qr) semQrDesde = agora
    novo.quadro = quadroDoQr({ qr: novo.qr, reason, semQrDesde, agora })
    if (novo.quadro === 'recusado') novo.codigoFalhou = false
    if (prazo) clearTimeout(prazo)
    prazo = novo.quadro === 'esperando' ? setTimeout(() => aplicar({}), semQrDesde + QR_PRAZO_MS - agora) : null
    const igual = (Object.keys(novo) as (keyof PareamentoEstado)[]).every((campo) => novo[campo] === estado[campo])
    if (igual) return
    estado = novo
    mudou(novo)
  }

  const pedirQr = (): void => {
    const pedido = ++pedidos
    const vale = (): boolean => {
      if (parado || pedido < usado) return false
      usado = pedido
      return true
    }
    void pedir({}).then(
      (resposta) => {
        if (!vale()) return
        if ('error' in resposta) {
          reason = resposta.reason ?? reason
          aplicar({ pedidoFalhou: true })
        } else {
          reason = resposta.reason
          aplicar({ qr: resposta.qr, pedidoFalhou: false })
        }
      },
      () => {
        if (vale()) aplicar({ pedidoFalhou: true })
      },
    )
  }

  const pedirCodigo = (numero: string): void => {
    if (parado) return
    const pedido = ++pedidos
    ultimoCodigo = pedido
    aplicar({ codigoFalhou: false })
    const terminou = (code: string | null): void => {
      if (!parado && pedido === ultimoCodigo) aplicar({ code, codigoFalhou: code === null })
    }
    void pedir({ phone: numero }).then(
      (resposta) => {
        if (parado) return
        if (resposta.reason) {
          reason = resposta.reason
          usado = Math.max(usado, pedido)
        }
        terminou('error' in resposta ? null : resposta.code)
        // Um pedido de código mais velho também traz a recusa.
        aplicar({})
      },
      () => terminou(null),
    )
  }

  aplicar({})
  pedirQr()
  const relogio = setInterval(pedirQr, PAIR_POLL_MS)

  return {
    tentarDeNovo: () => {
      if (parado) return
      semQrDesde = Date.now()
      aplicar({})
      pedirQr()
    },
    pedirCodigo,
    numeroMudou: () => {
      if (!parado) aplicar({ codigoFalhou: false })
    },
    parar: () => {
      parado = true
      clearInterval(relogio)
      if (prazo) clearTimeout(prazo)
    },
  }
}
