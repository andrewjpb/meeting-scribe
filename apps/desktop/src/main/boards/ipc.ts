// Canais dos boards (contrato 182, D6, D9). Cada pedido passa por um esquema zod `.strict()` antes do store: fora do
// formato devolve `invalido` (`null` no get, `desligado` nas mensagens) sem tocar em nada. O board em si é validado
// pelo store (`validarBoardInput`), com a mensagem do primeiro problema. Exceção ao gravar vira `falhou`. Todos os
// canais são recusados com o app bloqueado (`WHEN_LOCKED`, aplicado pelo `handle`); o `scribe:boards-changed` sai do
// `onChange` do store, ligado no `index.ts`.
import { z } from 'zod'
import { BOARDS_ERRO_TEXTO, MENSAGENS_JANELA_MAX, type BoardsActionResult, type BoardsFalha } from '../../shared/boards'
import type { InvokeChannels } from '../../shared/ipc'
import { handle } from '../ipc'
import type { BoardsMensagensResult } from './mensagens'
import type { BoardsStore } from './store'

const id = z.string().min(1).max(64)
const pedidoDeId = z.object({ id }).strict()

/** O esquema de cada canal com pedido; o `board` fica `unknown` aqui porque o store confere tudo. */
export const BOARDS_PEDIDOS = {
  'scribe:boards-get': pedidoDeId,
  'scribe:boards-save': z.object({ board: z.unknown() }).strict(),
  'scribe:boards-delete': pedidoDeId,
  'scribe:boards-duplicate': pedidoDeId,
  'scribe:boards-whatsapp-mensagens': z.object({ dias: z.number().int().min(1).max(MENSAGENS_JANELA_MAX) }).strict(),
} as const

type Pedidos = typeof BOARDS_PEDIDOS

function parseBoardsPedido<C extends keyof Pedidos>(channel: C, request: unknown): z.infer<Pedidos[C]> | null {
  const parsed = BOARDS_PEDIDOS[channel].safeParse(request)
  return parsed.success ? (parsed.data as z.infer<Pedidos[C]>) : null
}

const INVALIDO: BoardsActionResult = { ok: false, erro: 'invalido', mensagem: BOARDS_ERRO_TEXTO.invalido }
const FALHOU: BoardsActionResult = { ok: false, erro: 'falhou', mensagem: BOARDS_ERRO_TEXTO.falhou }
const LEITURA_FALHOU: BoardsFalha = { ok: false, erro: 'falhou', mensagem: BOARDS_ERRO_TEXTO.falhou }
const DESLIGADO: BoardsMensagensResult = { estado: 'desligado' }

export interface BoardsIpcDeps {
  appOrigin: string
  store: BoardsStore
  /** As mensagens do WhatsApp com as dependências já ligadas (`boardsMensagens`). */
  mensagens: (dias: number) => Promise<BoardsMensagensResult>
  log?: (message: string) => void
}

export function registerBoardsIpc({ appOrigin, store, mensagens, log = () => undefined }: BoardsIpcDeps): void {
  /** Só o canal e a mensagem do erro: nunca o pedido (que leva nome de board e texto de widget). */
  const falhou = (channel: string, error: unknown): void => log(`[boards] ${channel} falhou: ${error instanceof Error ? error.message : String(error)}`)

  /** Canal de gravação: esquema, store e o `falhou` tipado na exceção. */
  function acao<C extends 'scribe:boards-save' | 'scribe:boards-delete' | 'scribe:boards-duplicate'>(channel: C, run: (request: z.infer<Pedidos[C]>) => Promise<BoardsActionResult>): void {
    const handler = async (_event: unknown, request: unknown): Promise<InvokeChannels[C]['response']> => {
      const pedido = parseBoardsPedido(channel, request)
      if (pedido === null) return INVALIDO
      return run(pedido).catch((error: unknown) => {
        falhou(channel, error)
        return FALHOU
      })
    }
    handle(channel, appOrigin, handler as never)
  }

  handle('scribe:boards-list', appOrigin, () =>
    store.list().catch((error: unknown) => {
      falhou('scribe:boards-list', error)
      return LEITURA_FALHOU
    }),
  )
  handle('scribe:boards-get', appOrigin, (async (_event: unknown, request: unknown) => {
    const pedido = parseBoardsPedido('scribe:boards-get', request)
    if (pedido === null) return null
    return store.get(pedido.id).catch((error: unknown) => {
      falhou('scribe:boards-get', error)
      return null
    })
  }) as never)
  acao('scribe:boards-save', (request) => store.save(request.board))
  acao('scribe:boards-delete', (request) => store.delete(request.id))
  acao('scribe:boards-duplicate', (request) => store.duplicate(request.id))
  handle('scribe:boards-whatsapp-mensagens', appOrigin, (async (_event: unknown, request: unknown) => {
    const pedido = parseBoardsPedido('scribe:boards-whatsapp-mensagens', request)
    if (pedido === null) return DESLIGADO
    return mensagens(pedido.dias).catch((error: unknown) => {
      falhou('scribe:boards-whatsapp-mensagens', error)
      return DESLIGADO
    })
  }) as never)
}
