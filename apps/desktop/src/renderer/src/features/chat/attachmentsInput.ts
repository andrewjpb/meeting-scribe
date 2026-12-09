// Contrato 197 (assistente-anexos D10): as regras da tela do campo, sem tela. O que passa do limite antes de ir ao main,
// o que é pasta ao soltar, quando colar vira anexo, quando a pergunta pode sair e o ícone e o texto de cada chip.
// O arquivo vai ao main só como bytes e nome (nunca o caminho, N1); o main confere tudo de novo.
import { File as FileGlyph, FileAudio, FileCode, FileSpreadsheet, FileText, FileType, Image as ImageGlyph, type LucideIcon } from 'lucide-react'
import {
  CHAT_ATTACH_REFUSAL_TEXT,
  CHAT_ATTACHMENT_BYTES_MAX,
  CHAT_ATTACHMENTS_PER_QUESTION_MAX,
  type ChatAttachmentKind,
  type ChatAttachRefusal,
} from '@shared/chat-attachments'

/**
 * Um chip da faixa: `conferindo` enquanto o main não responde, `pronto` com o id que o main deu, `recusado` com o motivo.
 * `localId` só existe na tela (a chave do chip).
 */
export type PendingAttachment =
  | { localId: string; name: string; size: number; kind: ChatAttachmentKind | null; state: 'conferindo' }
  | { localId: string; id: string; name: string; size: number; kind: ChatAttachmentKind; state: 'pronto' }
  | { localId: string; name: string; size: number | null; state: 'recusado'; error: ChatAttachRefusal }

export type PreCheck = 'ok' | 'grande' | 'limite'

/**
 * R7 antes do IPC: acima de 20 MB, `grande`; do 9º em diante (contando os que já estão conferindo ou prontos em
 * `already`), `limite`. O que passa vai ao main, que confere de novo.
 */
export function preCheck(files: readonly { name: string; size: number }[], already: number): PreCheck[] {
  let taken = already
  return files.map((file) => {
    if (file.size > CHAT_ATTACHMENT_BYTES_MAX) return 'grande'
    if (taken >= CHAT_ATTACHMENTS_PER_QUESTION_MAX) return 'limite'
    taken += 1
    return 'ok'
  })
}

/** Quantos chips contam no limite da pergunta: os que conferem e os prontos (o recusado não conta). */
export const countedAttachments = (list: readonly PendingAttachment[]): number => list.filter((item) => item.state !== 'recusado').length

/** R2: um item solto é pasta só quando a entrada dele diz `isDirectory` (sem ler caminho nenhum). */
export function isFolderItem(item: { webkitGetAsEntry?: () => { isDirectory: boolean } | null }): boolean {
  return item.webkitGetAsEntry?.()?.isDirectory === true
}

/**
 * R3 (D10, decisão da coordenadora): colar com arquivo e sem texto rico (`text/html` ou `text/rtf`) acompanhado de texto
 * não vazio vira anexo (print de tela, imagem do navegador, arquivo copiado no Finder); o trecho copiado do Word, que traz
 * uma imagem dele junto, entra como texto. Sem arquivo, texto.
 */
export function pasteKind(types: readonly string[], plainText: string, fileCount: number): 'arquivos' | 'texto' {
  if (fileCount === 0) return 'texto'
  const rich = types.includes('text/html') || types.includes('text/rtf')
  return rich && plainText.trim() !== '' ? 'texto' : 'arquivos'
}

/** Os ids (do main) dos anexos prontos, na ordem da faixa. */
export const readyIds = (list: readonly PendingAttachment[]): string[] => list.flatMap((item) => (item.state === 'pronto' ? [item.id] : []))

/**
 * R8: a pergunta sai com texto ou com ao menos um anexo pronto, e nunca com um chip ainda conferindo (o recusado não
 * segura). `claude`: o Claude está disponível para esta chamada (o botão exige achado; o ↵ só recusa o não achado).
 */
export function canSend({ text, list, busy, claude, noneChosen }: { text: string; list: readonly PendingAttachment[]; busy: boolean; claude: boolean; noneChosen: boolean }): boolean {
  if (busy || !claude || noneChosen) return false
  if (list.some((item) => item.state === 'conferindo')) return false
  return text.trim() !== '' || list.some((item) => item.state === 'pronto')
}

const KIND_ICON: Readonly<Record<ChatAttachmentKind, LucideIcon>> = {
  pdf: FileText,
  imagem: ImageGlyph,
  word: FileType,
  planilha: FileSpreadsheet,
  texto: FileCode,
  audio: FileAudio,
}

/** O ícone do tipo; `File` enquanto o tipo não é conhecido. */
export const attachmentIcon = (kind: ChatAttachmentKind | null): LucideIcon => (kind ? KIND_ICON[kind] : FileGlyph)

/** O motivo da recusa, como o chip mostra. */
export const refusalText = (error: ChatAttachRefusal): string => CHAT_ATTACH_REFUSAL_TEXT[error]
