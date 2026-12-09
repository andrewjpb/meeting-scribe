// O tipo de um anexo da pergunta do Assistente (contrato 195, assistente-anexos D2): decidido pelos bytes; a extensão só
// desempata (texto, `.doc` antigo) e denuncia o disfarce. Pura, sem disco e sem log.
// - Assinaturas, nesta ordem: imagem e PDF (`sniffMedia`), RTF, OLE (só com extensão `doc`: xls e ppt antigos ficam de
//   fora), ZIP pelas entradas (docx, xlsx e o ODT de texto; qualquer outro pacote fica de fora), áudio; vídeo (`ftyp` que
//   não é de áudio, EBML) e o resto ficam de fora.
// - Sem assinatura: texto só com extensão de texto e UTF-8 válido sem byte nulo.
// - Extensão de um tipo legível diferente do tipo achado nos bytes: disfarce. Sem extensão ou com extensão fora das
//   listas, vale o que os bytes dizem.
import { attachmentExt, type ChatAttachmentKind } from '../../shared/chat-attachments'
import { sniffMedia } from './media-files'
import { zipEntryNames, zipEntryText } from './xlsx-text'

/** As extensões de cada tipo legível (as que denunciam o disfarce). */
export const ATTACHMENT_EXTS: Readonly<Record<ChatAttachmentKind, readonly string[]>> = {
  pdf: ['pdf'],
  imagem: ['png', 'jpg', 'jpeg', 'gif', 'webp'],
  word: ['docx', 'doc', 'rtf', 'odt'],
  planilha: ['xlsx'],
  texto: ['csv', 'tsv', 'txt', 'md', 'json'],
  audio: ['mp3', 'm4a', 'wav', 'ogg', 'opus', 'oga', 'flac', 'aac', 'amr', 'caf'],
}

export type AttachmentClass = { ok: true; kind: ChatAttachmentKind; ext: string } | { ok: false; error: 'tipo' | 'disfarcado' }

/** O formato de um documento Word pelos bytes (a extensão da cópia que o `textutil` lê). */
export type WordFormat = 'rtf' | 'doc' | 'docx' | 'odt'

const ODT_MIMETYPE = 'application/vnd.oasis.opendocument.text'
const OLE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]
const EBML = [0x1a, 0x45, 0xdf, 0xa3]
/** As marcas `ftyp` de áudio (M4A, livro, protegido, Flash); as outras são vídeo. */
const AUDIO_BRANDS = new Set(['M4A ', 'M4B ', 'M4P ', 'F4A '])

const ascii = (text: string): number[] => [...text].map((char) => char.charCodeAt(0))
const startsWith = (bytes: Uint8Array, signature: readonly number[], at = 0): boolean => bytes.length >= at + signature.length && signature.every((value, index) => bytes[at + index] === value)
const text4 = (bytes: Uint8Array, at: number): string => (bytes.length >= at + 4 ? String.fromCharCode(...bytes.subarray(at, at + 4)) : '')

type Sniffed = { kind: ChatAttachmentKind; ext: string; word?: WordFormat } | 'tipo' | null

/** O ZIP pelas entradas: docx, xlsx ou o ODT de texto; qualquer outro pacote (ou zip quebrado), `tipo`. */
function zipKind(bytes: Uint8Array): Sniffed {
  const names = zipEntryNames(bytes)
  if (!names) return 'tipo'
  if (names.includes('word/document.xml')) return { kind: 'word', ext: 'bin', word: 'docx' }
  if (names.includes('xl/workbook.xml')) return { kind: 'planilha', ext: 'bin' }
  if (names.includes('mimetype') && zipEntryText(bytes, 'mimetype', 200)?.trim() === ODT_MIMETYPE) return { kind: 'word', ext: 'bin', word: 'odt' }
  return 'tipo'
}

/** Áudio pelas assinaturas: ID3, quadro MPEG/ADTS, WAVE, Ogg, FLAC, AMR, CAF e `ftyp` de áudio. */
function isAudio(bytes: Uint8Array): boolean {
  if (startsWith(bytes, ascii('ID3'))) return true
  // Quadro MPEG (e o ADTS do AAC): 11 bits de sincronia, `FF Ex` ou `FF Fx` (o JPEG, `FF D8`, já saiu antes).
  if (bytes.length >= 2 && bytes[0] === 0xff && ((bytes[1] ?? 0) & 0xe0) === 0xe0) return true
  if (startsWith(bytes, ascii('RIFF')) && startsWith(bytes, ascii('WAVE'), 8)) return true
  if (startsWith(bytes, ascii('OggS')) || startsWith(bytes, ascii('fLaC')) || startsWith(bytes, ascii('#!AMR')) || startsWith(bytes, ascii('caff'))) return true
  return startsWith(bytes, ascii('ftyp'), 4) && AUDIO_BRANDS.has(text4(bytes, 8))
}

/** O tipo pelos bytes; `null` quando não há assinatura binária (pode ser texto). */
function sniff(ext: string, bytes: Uint8Array): Sniffed {
  const media = sniffMedia(bytes)
  if (media === 'pdf') return { kind: 'pdf', ext: 'pdf' }
  if (media) return { kind: 'imagem', ext: media }
  if (startsWith(bytes, ascii('{\\rtf'))) return { kind: 'word', ext: 'bin', word: 'rtf' }
  if (startsWith(bytes, OLE)) return ext === 'doc' ? { kind: 'word', ext: 'bin', word: 'doc' } : 'tipo'
  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) return zipKind(bytes)
  if (isAudio(bytes)) return { kind: 'audio', ext: 'bin' }
  // Vídeo (MP4, MOV, 3GP pela `ftyp`; WebM e MKV pelo EBML): sem leitor.
  if (startsWith(bytes, ascii('ftyp'), 4) || startsWith(bytes, EBML)) return 'tipo'
  return null
}

/** UTF-8 válido e sem byte nulo. */
function isText(bytes: Uint8Array): boolean {
  if (bytes.includes(0)) return false
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    return true
  } catch {
    return false
  }
}

/**
 * O tipo de um anexo pelo nome e pelos bytes. `ext` é a extensão da cópia guardada: a do PDF ou da imagem achada nos
 * bytes, `bin` nos outros (o texto vai à parte).
 */
export function classifyAttachment(name: string, bytes: Uint8Array): AttachmentClass {
  const ext = attachmentExt(name)
  const sniffed = sniff(ext, bytes)
  if (sniffed === 'tipo') return { ok: false, error: 'tipo' }
  if (sniffed === null) {
    if (!ATTACHMENT_EXTS.texto.includes(ext) || !isText(bytes)) return { ok: false, error: 'tipo' }
    return { ok: true, kind: 'texto', ext: 'bin' }
  }
  const declared = (Object.keys(ATTACHMENT_EXTS) as ChatAttachmentKind[]).find((kind) => ATTACHMENT_EXTS[kind].includes(ext))
  if (declared !== undefined && declared !== sniffed.kind) return { ok: false, error: 'disfarcado' }
  return { ok: true, kind: sniffed.kind, ext: sniffed.ext }
}

/** O formato do documento Word pelos bytes (para a cópia que o `textutil` lê); não é Word, `null`. */
export function wordFormat(name: string, bytes: Uint8Array): WordFormat | null {
  const sniffed = sniff(attachmentExt(name), bytes)
  return sniffed !== null && sniffed !== 'tipo' ? (sniffed.word ?? null) : null
}
