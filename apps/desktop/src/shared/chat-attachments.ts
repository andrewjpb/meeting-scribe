// Anexos da pergunta do Assistente (contrato 195, assistente-anexos D1): os tipos, os limites, os textos das recusas e as
// regras puras de nome e tamanho. O arquivo é conferido e guardado só no main (`main/chat/attachment-kind.ts` e
// `main/chat/attachments.ts`); o renderer vê só id, nome, tipo e tamanho, nunca o caminho. Sem zod, sem Node e sem
// Electron: roda no main, no renderer e nos testes.

export const CHAT_ATTACHMENT_KINDS = ['pdf', 'imagem', 'word', 'planilha', 'texto', 'audio'] as const
export type ChatAttachmentKind = (typeof CHAT_ATTACHMENT_KINDS)[number]

export const CHAT_ATTACHMENT_KIND_LABELS: Readonly<Record<ChatAttachmentKind, string>> = {
  pdf: 'PDF',
  imagem: 'Imagem',
  word: 'Word',
  planilha: 'Planilha',
  texto: 'Texto',
  audio: 'Áudio',
}

/** R7: 20 MB por arquivo. */
export const CHAT_ATTACHMENT_BYTES_MAX = 20 * 1024 * 1024
/** R7: 8 anexos por pergunta. */
export const CHAT_ATTACHMENTS_PER_QUESTION_MAX = 8
export const CHAT_ATTACHMENT_NAME_MAX = 200
/** O id de um anexo: 8 bytes aleatórios em hex, gerado no main (nunca o nome do arquivo). */
export const CHAT_ATTACHMENT_ID_PATTERN = /^[0-9a-f]{16}$/

/** O que o renderer vê e o que a mensagem guarda (R10: só nome, tipo e tamanho). */
export interface ChatAttachmentInfo {
  id: string
  name: string
  kind: ChatAttachmentKind
  size: number
}

export const CHAT_ATTACH_REFUSALS = ['tipo', 'disfarcado', 'grande', 'limite', 'audio-sem-chave', 'ilegivel', 'conversa', 'falhou'] as const
export type ChatAttachRefusal = (typeof CHAT_ATTACH_REFUSALS)[number]

export const CHAT_ATTACH_REFUSAL_TEXT: Readonly<Record<ChatAttachRefusal, string>> = {
  tipo: 'O Assistente ainda não lê este tipo de arquivo.',
  disfarcado: 'O conteúdo não corresponde ao tipo do arquivo.',
  grande: 'Passa de 20 MB, o limite por arquivo.',
  limite: 'Já são 8 anexos nesta pergunta, o limite.',
  'audio-sem-chave': 'Para áudio, configure a transcrição em Configurações.',
  ilegivel: 'Não foi possível ler este arquivo.',
  conversa: 'Esta conversa não existe mais.',
  falhou: 'Não foi possível anexar. Tente de novo.',
}

/** Resposta de `scribe:chat-attach-add` (e de cada arquivo escolhido pelo clipe). */
export type ChatAttachAddResult = { ok: true; attachment: ChatAttachmentInfo } | { ok: false; error: ChatAttachRefusal }

/** Um arquivo escolhido pelo clipe: o nome (sem o caminho), o tamanho lido (`null` quando não chegou a ser lido) e o resultado. */
export interface ChatAttachPickItem {
  name: string
  size: number | null
  result: ChatAttachAddResult
}

/** Resposta de `scribe:chat-attach-pick`; `null`: a pessoa cancelou. */
export type ChatAttachPickResult = { items: ChatAttachPickItem[] } | null

/** R2: a pasta arrastada sobre a conversa não é anexada. */
export const CHAT_ATTACH_FOLDER_NOTICE = 'Para pastas, use Adicionar pasta… no Contexto.'
/** R2: o realce ao arrastar arquivos sobre a conversa. */
export const CHAT_DROP_LABEL = 'Solte para anexar'

/** A extensão do arquivo pelo nome, minúscula e sem o ponto; `''` sem extensão (ou só com o ponto no começo). */
export function attachmentExt(name: string): string {
  const dot = name.lastIndexOf('.')
  return dot > 0 && dot < name.length - 1 ? name.slice(dot + 1).toLowerCase() : ''
}

/**
 * O nome do anexo para mostrar e guardar no índice: sem caractere de controle nem de direção ou invisível, sem `/` e `:` (viram espaço), sem crase,
 * aspas e as marcas « » (viram `'`), espaços juntados; acima de `CHAT_ATTACHMENT_NAME_MAX`, cortado com a extensão (até
 * 12 caracteres) preservada. Vazio, `'anexo'`.
 */
export function attachmentDisplayName(name: string): string {
  const clean = [...name]
    .map((char) => (char.charCodeAt(0) < 0x20 || char.charCodeAt(0) === 0x7f ? ' ' : char))
    .join('')
    // Direção e invisíveis (largura zero, marcas e isolamentos bidi, BOM): falsificam a extensão na tela.
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .replace(/[/:]/g, ' ')
    .replace(/[`"«»]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
  if (!clean) return 'anexo'
  const chars = [...clean]
  if (chars.length <= CHAT_ATTACHMENT_NAME_MAX) return clean
  const dot = clean.lastIndexOf('.')
  const extension = dot > 0 && clean.length - dot <= 12 ? clean.slice(dot) : ''
  return `${chars
    .slice(0, CHAT_ATTACHMENT_NAME_MAX - [...extension].length)
    .join('')
    .trimEnd()}${extension}`
}

/** O tamanho no chip: "820 bytes", "240 KB", "1,4 MB". */
export function attachmentSizeLabel(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 bytes'
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`
  return `${Math.round(bytes)} bytes`
}

// Contrato 199 (D12): o PDF atrás de um link, baixado no main (`main/chat/pdf-link.ts`) pela ferramenta `baixar_pdf` ou
// pelo clique no cartão "Baixar e ler o PDF".
export const PDF_LINK_ERRORS = ['endereco', 'rede-local', 'nao-pdf', 'grande', 'sem-resposta', 'recusado'] as const
export type PdfLinkError = (typeof PDF_LINK_ERRORS)[number]

export const PDF_LINK_ERROR_TEXT: Readonly<Record<PdfLinkError, string>> = {
  endereco: 'Este endereço não pode ser baixado.',
  'rede-local': 'Endereço da rede local: não é baixado.',
  'nao-pdf': 'Não é um PDF.',
  grande: 'Passa de 20 MB.',
  'sem-resposta': 'O site não respondeu.',
  recusado: 'O site recusou o download.',
}

/** O download inteiro (DNS, conexão, redirecionamentos e corpo): 30 s. */
export const PDF_LINK_TIMEOUT_MS = 30_000
/** Redirecionamentos seguidos; o 4º é recusado. */
export const PDF_LINK_REDIRECTS_MAX = 3
/** A nota do cartão (de onde veio o endereço). */
export const PDF_CARD_NOTE_MAX = 300
/** O site do cartão: o tamanho máximo de um nome na internet. */
export const PDF_CARD_SITE_MAX = 253
