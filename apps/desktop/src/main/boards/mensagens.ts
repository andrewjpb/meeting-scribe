// As mensagens do domínio `whatsapp-mensagens` (contrato 182, D9): as 10 conversas mais recentes da janela, até 50
// mensagens de cada pela leitura que não zera as não lidas (`lastMessages`), juntas e da mais nova para a mais antiga,
// no máximo 500. Nunca o `messages()` da conversa aberta, que marca como lida. Dependências injetadas: sem Electron.
import type { BoardMensagem } from '../../shared/boards'
import type { InvokeChannels } from '../../shared/ipc'
import { WHATSAPP_SCOPE_CHATS_MAX, type WhatsAppChat, type WhatsAppMessage, type WhatsAppState } from '../../shared/whatsapp'

const MENSAGENS_POR_CONVERSA = 50
const MENSAGENS_MAX = 500
const DIA_MS = 24 * 60 * 60 * 1000

export interface BoardsMensagensDeps {
  status(): Promise<{ state: WhatsAppState }>
  chats(): Promise<WhatsAppChat[]>
  lastMessages(chatId: string, max: number): Promise<WhatsAppMessage[]>
  now(): number
}

export type BoardsMensagensResult = InvokeChannels['scribe:boards-whatsapp-mensagens']['response']

export async function boardsMensagens(deps: BoardsMensagensDeps, dias: number): Promise<BoardsMensagensResult> {
  const { state } = await deps.status()
  if (state !== 'connected') return { estado: 'desligado' }
  const desde = deps.now() - dias * DIA_MS
  const conversas = (await deps.chats())
    .filter((chat) => chat.lastMessage !== null && chat.lastMessage.at >= desde)
    .sort((a, b) => (b.lastMessage?.at ?? 0) - (a.lastMessage?.at ?? 0))
    .slice(0, WHATSAPP_SCOPE_CHATS_MAX)
  // A conversa cuja leitura falha fica vazia; as outras vêm.
  const porConversa = await Promise.all(
    conversas.map(async (chat) => {
      const lidas = await deps.lastMessages(chat.id, MENSAGENS_POR_CONVERSA).catch((): WhatsAppMessage[] => [])
      return lidas
        .filter((m) => m.at >= desde)
        .map(
          (m): BoardMensagem => ({
            id: m.id,
            chatId: chat.id,
            chatName: chat.name,
            chatKind: chat.kind,
            author: m.author,
            fromMe: m.fromMe,
            at: m.at,
            type: m.type,
            text: m.text,
          }),
        )
    }),
  )
  const mensagens = porConversa.flat().sort((a, b) => b.at - a.at)
  return { estado: 'ligado', mensagens: mensagens.slice(0, MENSAGENS_MAX) }
}
