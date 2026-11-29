// Contrato 174: o nome do arquivo de uma mensagem do WhatsApp é dado de quem mandou. Antes de virar arquivo no Mac
// (no cache do "Abrir" ou no "Salvar…"), fica só o último segmento, sem caracteres de controle, sem ponto no começo e
// com no máximo 120 caracteres, mantendo a extensão.
import { WHATSAPP_OPENABLE_EXTENSIONS, type WhatsAppFileError, type WhatsAppMessageType } from './whatsapp'

/** O maior nome gravado, com a extensão. */
export const WHATSAPP_FILE_NAME_MAX = 120
/** Nome vazio (ou que some depois de limpo). */
export const WHATSAPP_FILE_DEFAULT_NAME = 'arquivo'

/** A extensão vinda do mime, só para imagem, áudio, vídeo e figurinha (e `pdf`); o resto fica sem extensão. */
const MIME_EXTENSIONS: Readonly<Record<string, string>> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/webm': 'webm',
  'video/3gpp': '3gp',
  'audio/ogg': 'ogg',
  'audio/opus': 'opus',
  'audio/mpeg': 'mp3',
  'audio/mp4': 'm4a',
  'audio/aac': 'aac',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/flac': 'flac',
  'audio/webm': 'webm',
}

/** Controle C0/C1, DEL e os de direção do texto (o `‮` faz `fdp.exe` aparecer como `exe.pdf`). */
// eslint-disable-next-line no-control-regex
const UNSAFE_CHARACTERS = /[\u0000-\u001f\u007f-\u009f‎‏‪-‮⁦-⁩]/g
const EXTENSION = /^[A-Za-z0-9]{1,10}$/

/** A extensão do nome (sem o ponto), ou `null`. */
export function fileExtension(name: string): string | null {
  const dot = name.lastIndexOf('.')
  if (dot <= 0) return null
  const extension = name.slice(dot + 1)
  return EXTENSION.test(extension) ? extension : null
}

function mimeExtension(mime: string | null, kind: WhatsAppMessageType): string | null {
  if (kind === 'sticker') return 'webp'
  const base = (mime ?? '').split(';')[0]?.trim().toLowerCase() ?? ''
  if (base === 'application/pdf') return 'pdf'
  if (kind !== 'image' && kind !== 'audio' && kind !== 'video') return null
  return MIME_EXTENSIONS[base] ?? null
}

/** Corta por caractere (nunca no meio de um emoji). */
function clip(text: string, max: number): string {
  const characters = Array.from(text)
  return characters.length > max ? characters.slice(0, max).join('') : text
}

/**
 * O nome seguro: `../../x/Proposta.pdf` → `Proposta.pdf`, `.env` → `env`; vazio → `arquivo`. Sem extensão no nome, a
 * do mime (imagem, áudio, vídeo, `pdf`; figurinha sempre `webp`); senão, sem extensão.
 */
export function safeFileName(name: string | null, mime: string | null, kind: WhatsAppMessageType): string {
  const last = (name ?? '').split(/[\\/]/).pop() ?? ''
  const cleaned = last
    .replace(UNSAFE_CHARACTERS, '')
    // O Finder mostra `:` como `/`.
    .replace(/:/g, '-')
    .trim()
    .replace(/^[.\s]+/, '')
    .replace(/[.\s]+$/, '')
  const own = fileExtension(cleaned)
  const extension = own ?? mimeExtension(mime, kind)
  let stem = own ? cleaned.slice(0, cleaned.length - own.length - 1) : cleaned
  if (!stem) stem = WHATSAPP_FILE_DEFAULT_NAME
  if (!extension) return clip(stem, WHATSAPP_FILE_NAME_MAX)
  return `${clip(stem, WHATSAPP_FILE_NAME_MAX - extension.length - 1)}.${extension}`
}

/** O "Abrir" só entrega ao app padrão as extensões da lista fechada. */
export function isOpenableFileName(name: string): boolean {
  const extension = fileExtension(name)?.toLowerCase()
  return extension !== undefined && (WHATSAPP_OPENABLE_EXTENSIONS as readonly string[]).includes(extension)
}

/**
 * Contrato 176: a frase de um erro de Abrir, Salvar… ou Mostrar no Finder (o `cancelled` não mostra nada). As três novas
 * do contrato 175; as da mídia (`too-big`, `gone`, `unavailable`) são as mesmas do `mediaErrorText` da tela do WhatsApp.
 */
export function whatsappFileErrorText(error: Exclude<WhatsAppFileError, 'cancelled'>): string {
  switch (error) {
    case 'not-openable':
      return 'Esse tipo de arquivo não abre pelo app; salve e abra você mesmo.'
    case 'open-failed':
      return 'O Mac não conseguiu abrir o arquivo.'
    case 'write-failed':
      return 'Não foi possível gravar o arquivo.'
    case 'missing':
      return 'Arquivo não encontrado'
    case 'gone':
      return 'Este arquivo não está mais disponível no WhatsApp'
    case 'too-big':
      return 'Arquivo grande demais'
    case 'unavailable':
      return 'Não foi possível baixar agora. Tente de novo.'
  }
}
