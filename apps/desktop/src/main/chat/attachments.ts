// A guarda dos anexos da pergunta do Assistente (contrato 195, assistente-anexos D3 e D4), sem Electron:
// - uma pasta por conversa, `<dir>/chat-attachments/<chatId>/`, e a da conversa nova (ainda sem id) em `.nova/` (o ponto
//   no começo nunca casa `chatIdSchema`); pastas 0700, arquivos 0600, gravação temporário + `rename` numa fila serial;
// - em cada pasta, `<id>.<ext>` com os bytes, `<id>.txt` com o texto extraído (Word, planilha, texto; a transcrição do
//   áudio entra depois, pelo `saveText`) e o `index.json`. O id é aleatório: o nome do arquivo nunca vai ao caminho (R10);
// - o tipo é conferido pelos bytes (`classifyAttachment`); pasta da guarda que é link simbólico, ou arquivo dela que virou
//   link, é recusado e nada é lido (`lstat` antes, `readNoFollow` na leitura);
// - o caminho do arquivo escolhido só chega aqui pelo seletor aberto no main (`pick`) e nunca volta ao renderer (N1);
// - em preparo, o anexo vive enquanto o app está aberto (`clearPreparo` na abertura); enviado, até a conversa ser apagada
//   (`dropChat`, e `sweep` na abertura para as que já não existem).
// Os esquemas dos três canais ficam aqui (`attachAddRequest`, `attachPickRequest`, `attachRemoveRequest`). Nada daqui vai
// para log: nem nome de arquivo, nem conteúdo.
import { randomBytes, randomUUID } from 'node:crypto'
import { chmod, lstat, mkdir, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { z } from 'zod'
import { ASSISTANT_MEDIA_TEXT_CHARS_MAX } from '../../shared/assistant'
import {
  CHAT_ATTACHMENT_BYTES_MAX,
  CHAT_ATTACHMENT_ID_PATTERN,
  CHAT_ATTACHMENT_KINDS,
  CHAT_ATTACHMENT_NAME_MAX,
  CHAT_ATTACHMENTS_PER_QUESTION_MAX,
  attachmentDisplayName,
  type ChatAttachAddResult,
  type ChatAttachmentInfo,
  type ChatAttachPickItem,
  type ChatAttachPickResult,
} from '../../shared/chat-attachments'
import { classifyAttachment, wordFormat } from './attachment-kind'
import { readNoFollow } from './folder-tools'
import { sniffMedia } from './media-files'
import { chatIdSchema } from './store'
import { textutilToText } from './textutil'
import { xlsxToText } from './xlsx-text'

export const CHAT_ATTACHMENTS_DIR = 'chat-attachments'
/** A pasta dos anexos da conversa nova, antes de ela ter id. */
const PREPARO_DIR = '.nova'
const INDEX_FILE = 'index.json'
/** O índice maior que isto não é lido (vale como inválido: nada daquela pasta é regravado nem apagado). */
const INDEX_MAX_BYTES = 16 * 1024 * 1024
/** Anexos por conversa: com isto no índice, nada mais entra nela (o teto vale na escrita, não na leitura). */
export const CHAT_ATTACHMENTS_PER_CHAT_MAX = 1000
/** O `textutil` num documento: 20 s, como nas pastas. */
const TEXTUTIL_TIMEOUT_MS = 20_000
/** Abas lidas de uma planilha. */
const SHEETS_MAX = 50
const SITE_MAX = 253

/** Uma linha do `index.json` da guarda. `texto: null` em PDF e imagem; `'pendente'` no áudio até a primeira pergunta. */
export type StoredAttachment = ChatAttachmentInfo & {
  ext: string
  state: 'preparo' | 'enviado'
  origem: 'arquivo' | 'link'
  site: string | null
  addedAt: string
  texto: 'pronto' | 'pendente' | 'falhou' | null
}

export interface ChatAttachments {
  /** Bytes soltos ou colados (ou lidos pelo `pick`) para a pergunta em preparo de `key` (`null`: a conversa nova). */
  add(key: string | null, name: string, bytes: Uint8Array): Promise<ChatAttachAddResult>
  /** Os caminhos do seletor do main: lidos sem seguir link, até o que ainda cabe no limite; `[]` é cancelar (`null`). */
  pick(key: string | null, paths: readonly string[]): Promise<ChatAttachPickResult>
  /** Tira um anexo em preparo; enviado, desconhecido ou de outra conversa, `{ ok: false }`. */
  remove(key: string | null, id: string): Promise<{ ok: boolean }>
  /**
   * Preparo → enviado, levando de `.nova` para a pasta da conversa quando ela acabou de nascer. Todos ou nenhum: um id fora
   * do preparo de `fromKey` devolve `null` e nada muda. Devolve os anexos na ordem dos ids.
   */
  claim(fromKey: string | null, toChatId: string, ids: readonly string[]): Promise<ChatAttachmentInfo[] | null>
  /** Os anexos enviados da conversa, na ordem de chegada. */
  sent(chatId: string): Promise<StoredAttachment[]>
  /** Os bytes de um anexo da conversa (sem seguir link); não existe, `null`. */
  bytes(chatId: string, id: string): Promise<Uint8Array | null>
  /** O texto extraído (ou a transcrição) de um anexo; não há, `null`. */
  text(chatId: string, id: string): Promise<string | null>
  /** Grava a transcrição do áudio (ou o estado de falha). */
  saveText(chatId: string, id: string, text: string, estado: 'pronto' | 'falhou'): Promise<boolean>
  /** O PDF baixado por link (D12): só PDF pelos bytes, já enviado, fora do limite da pergunta. */
  addDownloaded(chatId: string, name: string, bytes: Uint8Array, site: string): Promise<ChatAttachAddResult>
  /** A conversa apagada leva a pasta dos anexos. */
  dropChat(chatId: string): Promise<void>
  /** Na abertura do app: a `.nova` e as linhas em preparo de todas as guardas saem (e os arquivos sem linha no índice). */
  clearPreparo(): Promise<void>
  /** Na abertura do app: a guarda de toda conversa que não existe mais sai. */
  sweep(): Promise<void>
}

/** O que o serviço do chat recebe (contrato 196): enviar, ler e apagar com a conversa. */
export type ChatAttachmentsForService = Pick<ChatAttachments, 'claim' | 'sent' | 'bytes' | 'text' | 'saveText' | 'dropChat'>

/** Se a conversa existe, para a guarda decidir anexar e apagar. */
export type ChatPresence = 'existe' | 'nao-existe' | 'nao-sei'

export interface ChatAttachmentsDeps {
  /** O `userData`: a guarda fica em `<dir>/chat-attachments/`. */
  dir: string
  /**
   * A conversa existe e é do Assistente (`existe`), com certeza não existe ou é de uma reunião (`nao-existe`), ou não deu
   * para saber (`nao-sei`). Só `nao-existe` autoriza apagar a guarda; só `existe` aceita anexo.
   */
  chatExists(chatId: string): Promise<ChatPresence>
  /** Há chave de transcrição (o áudio só é aceito com ela, R5). */
  hasTranscriptionKey(): boolean
  /** `textutilToText` (o teste troca). */
  textutil?: (path: string, signal?: AbortSignal) => Promise<string>
  now?: () => number
  newId?: () => string
}

const storedSchema = z
  .object({
    id: z.string().regex(CHAT_ATTACHMENT_ID_PATTERN),
    name: z.string().min(1).max(CHAT_ATTACHMENT_NAME_MAX * 2),
    kind: z.enum(CHAT_ATTACHMENT_KINDS),
    size: z.number().int().min(0).max(CHAT_ATTACHMENT_BYTES_MAX),
    ext: z.enum(['pdf', 'png', 'jpg', 'gif', 'webp', 'bin']),
    state: z.enum(['preparo', 'enviado']),
    origem: z.enum(['arquivo', 'link']),
    site: z.string().max(SITE_MAX).nullable(),
    addedAt: z.string().max(40),
    texto: z.enum(['pronto', 'pendente', 'falhou']).nullable(),
  })
  .strict()
const indexSchema = z.object({ version: z.literal(1), items: z.array(storedSchema) }).strict()

const isChatId = (value: string): boolean => chatIdSchema.safeParse(value).success
const isId = (value: string): boolean => CHAT_ATTACHMENT_ID_PATTERN.test(value)

/** O texto extraído no limite das mídias, com a marca do corte. */
function cutText(text: string): string {
  return text.length > ASSISTANT_MEDIA_TEXT_CHARS_MAX ? `${text.slice(0, ASSISTANT_MEDIA_TEXT_CHARS_MAX)}\n\n[cortado em ${ASSISTANT_MEDIA_TEXT_CHARS_MAX.toLocaleString('pt-BR')} caracteres]` : text
}

const info = (item: StoredAttachment): ChatAttachmentInfo => ({ id: item.id, name: item.name, kind: item.kind, size: item.size })

/** O texto ficou sem leitor (o `textutil` ou a planilha lançou). */
class Unreadable extends Error {}

export function createChatAttachments(deps: ChatAttachmentsDeps): ChatAttachments {
  const root = join(deps.dir, CHAT_ATTACHMENTS_DIR)
  const now = deps.now ?? Date.now
  const newId = deps.newId ?? (() => randomBytes(8).toString('hex'))
  const textutil = deps.textutil ?? ((path: string, signal?: AbortSignal) => textutilToText(path, { timeoutMs: TEXTUTIL_TIMEOUT_MS, maxChars: ASSISTANT_MEDIA_TEXT_CHARS_MAX + 1, signal }))
  /** Os anexos que estão sendo conferidos (fora da fila) por chave: contam no limite da pergunta. */
  const reserved = new Map<string, number>()

  // A fila serial: toda leitura e gravação do índice passa por ela, uma de cada vez.
  let queue: Promise<unknown> = Promise.resolve()
  const serial = <T>(work: () => Promise<T>): Promise<T> => {
    const run = queue.then(work, work)
    queue = run.catch(() => undefined)
    return run
  }

  const folderName = (key: string | null): string => key ?? PREPARO_DIR
  const folderOf = (key: string | null): string => join(root, folderName(key))

  /** Existe e é pasta de verdade? Não existe, `false`; link simbólico ou outra coisa, lança. */
  const safeDir = async (path: string): Promise<boolean> => {
    const found = await lstat(path).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return null
      throw error
    })
    if (found === null) return false
    if (found.isSymbolicLink() || !found.isDirectory()) throw new Error('pasta da guarda inválida')
    return true
  }

  /** A pasta da chave, conferida (sem link no caminho da guarda); `create` cria com 0700. Não existe, `null`. */
  const guardDir = async (key: string | null, create: boolean): Promise<string | null> => {
    const folder = folderOf(key)
    if (!(await safeDir(root))) {
      if (!create) return null
      await mkdir(root, { recursive: true, mode: 0o700 })
      if (!(await safeDir(root))) throw new Error('pasta da guarda inválida')
      await chmod(root, 0o700)
    }
    if (!(await safeDir(folder))) {
      if (!create) return null
      await mkdir(folder, { mode: 0o700 })
      if (!(await safeDir(folder))) throw new Error('pasta da guarda inválida')
      await chmod(folder, 0o700)
    }
    return folder
  }

  /**
   * O índice da pasta: ausente (ou a pasta ausente), a guarda vazia; presente mas ilegível ou fora do esquema, `null`, e
   * então nada daquela pasta é regravado nem apagado (os anexos dela continuam no disco).
   */
  const readIndex = async (folder: string | null): Promise<StoredAttachment[] | null> => {
    if (folder === null) return []
    const file = join(folder, INDEX_FILE)
    const found = await lstat(file).catch((error: NodeJS.ErrnoException) => (error.code === 'ENOENT' ? 'ausente' : null))
    if (found === 'ausente') return []
    if (found === null) return null
    const read = await readNoFollow(file, INDEX_MAX_BYTES)
    if (read === null || read === 'grande') return null
    try {
      const parsed = indexSchema.safeParse(JSON.parse(new TextDecoder('utf-8').decode(read.bytes)))
      return parsed.success ? parsed.data.items : null
    } catch {
      return null
    }
  }

  /** O índice para escrever: inválido, lança (a escrita é recusada e o índice não é regravado). */
  const writableIndex = async (folder: string | null): Promise<StoredAttachment[]> => {
    const items = await readIndex(folder)
    if (items === null) throw new Error('índice da guarda inválido')
    return items
  }

  /** Grava na pasta (temporário exclusivo + `rename`, 0600). */
  const writeAtomic = async (folder: string, name: string, content: Uint8Array | string): Promise<void> => {
    const file = join(folder, name)
    const temp = `${file}.tmp-${process.pid}-${randomUUID()}`
    try {
      await writeFile(temp, content, typeof content === 'string' ? { encoding: 'utf8', mode: 0o600, flag: 'wx' } : { mode: 0o600, flag: 'wx' })
      await rename(temp, file)
    } catch (error) {
      await rm(temp, { force: true }).catch(() => undefined)
      throw error
    }
    await chmod(file, 0o600)
  }

  const writeIndex = (folder: string, items: readonly StoredAttachment[]): Promise<void> => writeAtomic(folder, INDEX_FILE, `${JSON.stringify({ version: 1, items }, null, 2)}\n`)

  const filesOf = (item: StoredAttachment): string[] => [`${item.id}.${item.ext}`, `${item.id}.txt`]
  const removeFiles = async (folder: string, item: StoredAttachment): Promise<void> => {
    for (const name of filesOf(item)) await rm(join(folder, name), { force: true })
  }

  /** Os em preparo (guardados e sendo conferidos) da chave. Índice inválido ou conversa no teto de anexos: lança. */
  const preparoCount = async (key: string | null): Promise<number> => {
    const items = await writableIndex(await guardDir(key, false))
    if (items.length + (reserved.get(folderName(key)) ?? 0) >= CHAT_ATTACHMENTS_PER_CHAT_MAX) throw new Error('teto de anexos da conversa')
    return items.filter((item) => item.state === 'preparo').length + (reserved.get(folderName(key)) ?? 0)
  }

  /** A conversa existe com certeza? `nao-sei` (ou o `chatExists` que lança) vale como dúvida. */
  const presence = (chatId: string): Promise<ChatPresence> => (isChatId(chatId) ? deps.chatExists(chatId).catch((): ChatPresence => 'nao-sei') : Promise.resolve('nao-existe'))
  /** A recusa da chave antes de anexar: conversa que não existe, `conversa`; dúvida, `falhou`; senão `null`. */
  const keyRefusal = async (key: string | null): Promise<'conversa' | 'falhou' | null> => {
    if (key === null) return null
    const state = await presence(key)
    return state === 'existe' ? null : state === 'nao-existe' ? 'conversa' : 'falhou'
  }

  /** O texto de Word, planilha ou texto, lido agora (local, sem terceiros). Sem texto extraível, `Unreadable`. */
  const extractText = async (folder: string, id: string, name: string, kind: ChatAttachmentInfo['kind'], bytes: Uint8Array): Promise<string> => {
    if (kind === 'texto') return cutText(new TextDecoder('utf-8').decode(bytes))
    if (kind === 'planilha') {
      try {
        return xlsxToText(bytes, { maxChars: ASSISTANT_MEDIA_TEXT_CHARS_MAX, maxSheets: SHEETS_MAX })
      } catch {
        throw new Unreadable()
      }
    }
    // Word: o `textutil` lê uma cópia temporária dos bytes já conferidos, na própria guarda, e ela sai depois.
    const temp = join(folder, `${id}.tmp-${randomUUID()}.${wordFormat(name, bytes) ?? 'doc'}`)
    try {
      await writeFile(temp, bytes, { mode: 0o600, flag: 'wx' })
      return cutText(await textutil(temp))
    } catch {
      throw new Unreadable()
    } finally {
      await rm(temp, { force: true }).catch(() => undefined)
    }
  }

  /** Grava os bytes, o texto e a linha do índice; falhou no meio, os arquivos saem. */
  const store = async (key: string | null, item: StoredAttachment, bytes: Uint8Array, text: string | null): Promise<void> => {
    const folder = await guardDir(key, true)
    if (folder === null) throw new Error('pasta da guarda inválida')
    // Antes de gravar qualquer arquivo: índice inválido ou conversa no teto, nada entra.
    const items = await writableIndex(folder)
    if (items.length >= CHAT_ATTACHMENTS_PER_CHAT_MAX) throw new Error('teto de anexos da conversa')
    try {
      await writeAtomic(folder, `${item.id}.${item.ext}`, bytes)
      if (text !== null) await writeAtomic(folder, `${item.id}.txt`, text)
      await writeIndex(folder, [...items, item])
    } catch (error) {
      await removeFiles(folder, item).catch(() => undefined)
      throw error
    }
  }

  const add = async (key: string | null, rawName: string, bytes: Uint8Array): Promise<ChatAttachAddResult> => {
    const refusal = await keyRefusal(key)
    if (refusal) return { ok: false, error: refusal }
    if (bytes.byteLength === 0) return { ok: false, error: 'ilegivel' }
    if (bytes.byteLength > CHAT_ATTACHMENT_BYTES_MAX) return { ok: false, error: 'grande' }
    const slot = folderName(key)
    // O limite conta o que já está guardado e o que ainda está sendo conferido nesta chave.
    let full: boolean
    try {
      full = await serial(async () => {
        if ((await preparoCount(key)) >= CHAT_ATTACHMENTS_PER_QUESTION_MAX) return true
        reserved.set(slot, (reserved.get(slot) ?? 0) + 1)
        return false
      })
    } catch {
      return { ok: false, error: 'falhou' }
    }
    if (full) return { ok: false, error: 'limite' }
    try {
      const name = attachmentDisplayName(rawName)
      const found = classifyAttachment(name, bytes)
      if (!found.ok) return { ok: false, error: found.error }
      if (found.kind === 'audio' && !deps.hasTranscriptionKey()) return { ok: false, error: 'audio-sem-chave' }
      const id = newId()
      if (!isId(id)) return { ok: false, error: 'falhou' }
      let text: string | null = null
      if (found.kind === 'word' || found.kind === 'planilha' || found.kind === 'texto') {
        const folder = await serial(() => guardDir(key, true))
        if (folder === null) return { ok: false, error: 'falhou' }
        text = await extractText(folder, id, name, found.kind, bytes)
      }
      const item: StoredAttachment = {
        id,
        name,
        kind: found.kind,
        size: bytes.byteLength,
        ext: found.ext,
        state: 'preparo',
        origem: 'arquivo',
        site: null,
        addedAt: new Date(now()).toISOString(),
        texto: found.kind === 'audio' ? 'pendente' : text !== null ? 'pronto' : null,
      }
      await serial(() => store(key, item, bytes, text))
      return { ok: true, attachment: info(item) }
    } catch (error) {
      return { ok: false, error: error instanceof Unreadable ? 'ilegivel' : 'falhou' }
    } finally {
      const left = (reserved.get(slot) ?? 1) - 1
      if (left > 0) reserved.set(slot, left)
      else reserved.delete(slot)
    }
  }

  /** O item da conversa pelo id, com a pasta conferida. */
  const locate = async (chatId: string, id: string): Promise<{ folder: string; item: StoredAttachment } | null> => {
    if (!isChatId(chatId) || !isId(id)) return null
    const folder = await guardDir(chatId, false)
    const item = (await readIndex(folder))?.find((entry) => entry.id === id)
    return folder !== null && item ? { folder, item } : null
  }

  return {
    add,

    async pick(key, paths) {
      if (paths.length === 0) return null
      const items: ChatAttachPickItem[] = []
      const refusal = await keyRefusal(key)
      if (refusal) return { items: paths.map((path) => ({ name: attachmentDisplayName(basename(path)), size: null, result: { ok: false, error: refusal } })) }
      let room: number
      try {
        room = CHAT_ATTACHMENTS_PER_QUESTION_MAX - (await serial(() => preparoCount(key)))
      } catch {
        return { items: paths.map((path) => ({ name: attachmentDisplayName(basename(path)), size: null, result: { ok: false, error: 'falhou' } })) }
      }
      for (const [index, path] of paths.entries()) {
        const name = attachmentDisplayName(basename(path))
        if (index >= room) {
          items.push({ name, size: null, result: { ok: false, error: 'limite' } })
          continue
        }
        const read = await readNoFollow(path, CHAT_ATTACHMENT_BYTES_MAX)
        if (read === null) items.push({ name, size: null, result: { ok: false, error: 'ilegivel' } })
        else if (read === 'grande') items.push({ name, size: null, result: { ok: false, error: 'grande' } })
        else items.push({ name, size: read.size, result: await add(key, name, read.bytes) })
      }
      return { items }
    },

    remove(key, id) {
      return serial(async () => {
        if ((key !== null && !isChatId(key)) || !isId(id)) return { ok: false }
        try {
          const folder = await guardDir(key, false)
          const items = await readIndex(folder)
          const item = items?.find((entry) => entry.id === id)
          if (folder === null || items === null || !item || item.state !== 'preparo') return { ok: false }
          await writeIndex(
            folder,
            items.filter((entry) => entry !== item),
          )
          await removeFiles(folder, item)
          return { ok: true }
        } catch {
          return { ok: false }
        }
      })
    },

    claim(fromKey, toChatId, ids) {
      return serial(async () => {
        if ((fromKey !== null && !isChatId(fromKey)) || !isChatId(toChatId) || ids.some((id) => !isId(id)) || new Set(ids).size !== ids.length) return null
        if (ids.length === 0) return []
        try {
          const from = await guardDir(fromKey, false)
          if (from === null) return null
          const fromItems = await readIndex(from)
          if (fromItems === null) return null
          const chosen = ids.map((id) => fromItems.find((entry) => entry.id === id && entry.state === 'preparo'))
          if (chosen.some((item) => item === undefined)) return null
          const claimed = (chosen as StoredAttachment[]).map((item) => ({ ...item, state: 'enviado' as const }))
          if (fromKey === toChatId) {
            await writeIndex(
              from,
              fromItems.map((entry) => claimed.find((item) => item.id === entry.id) ?? entry),
            )
            return claimed.map(info)
          }
          const to = await guardDir(toChatId, true)
          if (to === null) return null
          // O índice de destino inválido não é regravado; a conversa no teto não recebe mais.
          const toItems = await readIndex(to)
          if (toItems === null || toItems.length + claimed.length > CHAT_ATTACHMENTS_PER_CHAT_MAX) return null
          // Os arquivos têm de ser arquivos de verdade antes de mudar de pasta.
          for (const item of claimed) {
            for (const name of filesOf(item)) {
              const found = await lstat(join(from, name)).catch(() => null)
              if (found && !found.isFile()) return null
            }
          }
          const moved: [string, string][] = []
          try {
            for (const item of claimed) {
              for (const name of filesOf(item)) {
                const source = join(from, name)
                if (!(await lstat(source).catch(() => null))) continue
                await rename(source, join(to, name))
                moved.push([source, join(to, name)])
              }
            }
            await writeIndex(to, [...toItems, ...claimed])
          } catch {
            for (const [source, target] of moved.reverse()) await rename(target, source).catch(() => undefined)
            return null
          }
          await writeIndex(
            from,
            fromItems.filter((entry) => !ids.includes(entry.id)),
          ).catch(() => undefined)
          return claimed.map(info)
        } catch {
          return null
        }
      })
    },

    sent(chatId) {
      return serial(async () => {
        if (!isChatId(chatId)) return []
        const folder = await guardDir(chatId, false).catch(() => null)
        return ((await readIndex(folder)) ?? []).filter((item) => item.state === 'enviado')
      })
    },

    bytes(chatId, id) {
      return serial(async () => {
        const found = await locate(chatId, id).catch(() => null)
        if (!found) return null
        const read = await readNoFollow(join(found.folder, `${found.item.id}.${found.item.ext}`), CHAT_ATTACHMENT_BYTES_MAX)
        return read === null || read === 'grande' ? null : read.bytes
      })
    },

    text(chatId, id) {
      return serial(async () => {
        const found = await locate(chatId, id).catch(() => null)
        if (!found) return null
        const read = await readNoFollow(join(found.folder, `${found.item.id}.txt`), ASSISTANT_MEDIA_TEXT_CHARS_MAX * 4 + 1024)
        return read === null || read === 'grande' ? null : new TextDecoder('utf-8').decode(read.bytes)
      })
    },

    saveText(chatId, id, text, estado) {
      return serial(async () => {
        try {
          const found = await locate(chatId, id)
          if (!found) return false
          if (estado === 'pronto') await writeAtomic(found.folder, `${id}.txt`, cutText(text))
          else await rm(join(found.folder, `${id}.txt`), { force: true })
          const items = await writableIndex(found.folder)
          await writeIndex(
            found.folder,
            items.map((entry) => (entry.id === id ? { ...entry, texto: estado } : entry)),
          )
          return true
        } catch {
          return false
        }
      })
    },

    async addDownloaded(chatId, rawName, bytes, site) {
      const refusal = await keyRefusal(chatId)
      if (refusal) return { ok: false, error: refusal }
      if (bytes.byteLength === 0) return { ok: false, error: 'ilegivel' }
      if (bytes.byteLength > CHAT_ATTACHMENT_BYTES_MAX) return { ok: false, error: 'grande' }
      if (sniffMedia(bytes) !== 'pdf') return { ok: false, error: 'tipo' }
      const id = newId()
      if (!isId(id)) return { ok: false, error: 'falhou' }
      const item: StoredAttachment = {
        id,
        name: attachmentDisplayName(rawName),
        kind: 'pdf',
        size: bytes.byteLength,
        ext: 'pdf',
        state: 'enviado',
        origem: 'link',
        site: attachmentDisplayName(site).slice(0, SITE_MAX),
        addedAt: new Date(now()).toISOString(),
        texto: null,
      }
      try {
        await serial(() => store(chatId, item, bytes, null))
        return { ok: true, attachment: info(item) }
      } catch {
        return { ok: false, error: 'falhou' }
      }
    },

    dropChat(chatId) {
      return serial(async () => {
        if (!isChatId(chatId)) return
        await rm(folderOf(chatId), { recursive: true, force: true })
      })
    },

    clearPreparo() {
      return serial(async () => {
        if (!(await safeDir(root))) return
        await rm(folderOf(null), { recursive: true, force: true })
        for (const name of await readdir(root)) {
          if (!isChatId(name)) continue
          const folder = join(root, name)
          // Link simbólico ou arquivo no lugar da pasta: sai (o `rm` não segue o link).
          if (!(await safeDir(folder).catch(() => false))) {
            await rm(folder, { recursive: true, force: true })
            continue
          }
          const all = await readIndex(folder)
          // Índice inválido: nada desta pasta é apagado nem regravado.
          if (all === null) continue
          const items = all.filter((item) => item.state === 'enviado')
          if (items.length === 0) {
            await rm(folder, { recursive: true, force: true })
            continue
          }
          // Os arquivos sem linha no índice (o preparo que sai, temporários, índice perdido) saem junto.
          const keep = new Set([INDEX_FILE, ...items.flatMap(filesOf)])
          for (const entry of await readdir(folder)) if (!keep.has(entry)) await rm(join(folder, entry), { recursive: true, force: true })
          await writeIndex(folder, items)
        }
      })
    },

    sweep() {
      return serial(async () => {
        if (!(await safeDir(root))) return
        for (const name of await readdir(root)) {
          if (name === PREPARO_DIR) continue
          // Só a certeza de que a conversa não existe apaga; na dúvida, a guarda fica.
          if (isChatId(name) && (await presence(name)) !== 'nao-existe') continue
          // Pasta de conversa com o índice inválido também fica (link simbólico ou arquivo no lugar sai: o `rm` não segue).
          if (isChatId(name) && (await safeDir(join(root, name)).catch(() => false)) && (await readIndex(join(root, name))) === null) continue
          await rm(join(root, name), { recursive: true, force: true })
        }
      })
    },
  }
}

const keySchema = chatIdSchema.nullable()
const addRequestSchema = z.object({ chatId: keySchema, name: z.string().min(1).max(1000), bytes: z.instanceof(Uint8Array) }).strict()
const pickRequestSchema = z.object({ chatId: keySchema }).strict()
const removeRequestSchema = z.object({ chatId: keySchema, id: z.string().regex(CHAT_ATTACHMENT_ID_PATTERN) }).strict()

/** `scribe:chat-attach-add`: fora do formato, `falhou` sem tocar no disco. */
export async function attachAddRequest(guard: Pick<ChatAttachments, 'add'>, request: unknown): Promise<ChatAttachAddResult> {
  const parsed = addRequestSchema.safeParse(request)
  if (!parsed.success) return { ok: false, error: 'falhou' }
  return guard.add(parsed.data.chatId, parsed.data.name, parsed.data.bytes).catch((): ChatAttachAddResult => ({ ok: false, error: 'falhou' }))
}

/** `scribe:chat-attach-pick`: o seletor é aberto pelo main (`choose`); fora do formato, `null` sem abrir. */
export async function attachPickRequest(guard: Pick<ChatAttachments, 'pick'>, choose: () => Promise<string[]>, request: unknown): Promise<ChatAttachPickResult> {
  const parsed = pickRequestSchema.safeParse(request)
  if (!parsed.success) return null
  const paths = await choose()
  return guard.pick(parsed.data.chatId, paths).catch(() => null)
}

/** `scribe:chat-attach-remove`: fora do formato, `{ ok: false }` sem tocar no disco. */
export async function attachRemoveRequest(guard: Pick<ChatAttachments, 'remove'>, request: unknown): Promise<{ ok: boolean }> {
  const parsed = removeRequestSchema.safeParse(request)
  if (!parsed.success) return { ok: false }
  return guard.remove(parsed.data.chatId, parsed.data.id).catch(() => ({ ok: false }))
}
