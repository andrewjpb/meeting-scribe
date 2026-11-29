// Contrato 174: Abrir, Salvar e Mostrar no Finder o arquivo de uma mensagem do WhatsApp. O renderer manda só a conversa
// e a mensagem; os bytes vêm sempre do `download()` do serviço (a mesma rota da tela e da IA) e o caminho fica no main:
// o do cache do "Abrir" (`userData/whatsapp/arquivos/<hash16>/<nome>`) ou o do registro dos salvos (`arquivos.json`).
// Nada é executado: só `openPath`, numa lista fechada de extensões, e `showItemInFolder`. Todo arquivo gravado recebe a
// quarentena do macOS (melhor esforço). Nos logs, nem nome de arquivo nem conversa.
import { createHash, randomUUID } from 'node:crypto'
import { statSync } from 'node:fs'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, sep } from 'node:path'
import { z } from 'zod'
import {
  WHATSAPP_CHAT_ID_PATTERN,
  WHATSAPP_MESSAGE_ID_PATTERN,
  type WhatsAppFileError,
  type WhatsAppFileOpenResult,
  type WhatsAppFileRequest,
  type WhatsAppFileRevealResult,
  type WhatsAppFileSaveResult,
  type WhatsAppFileState,
  type WhatsAppMedia,
  type WhatsAppMediaResult,
} from '../../shared/whatsapp'
import { isOpenableFileName, safeFileName } from '../../shared/whatsapp-files'
import type { FileOpener } from '../audio-files/service'

export interface WhatsAppFilesDeps {
  /** O `media()` do serviço: pedidos iguais em curso já viram um só lá. */
  download(request: WhatsAppFileRequest): Promise<WhatsAppMediaResult>
  /** A mídia da mensagem (nome, mime, tipo), para o nome seguro; `null` se não achou. */
  lookup(request: WhatsAppFileRequest): Promise<{ media: WhatsAppMedia } | null>
  fileOpener: FileOpener
  /** Diálogo nativo de salvar ("Salvar arquivo"), começando em `defaultPath`; `null` se cancelado. */
  chooseSavePath(defaultPath: string): Promise<string | null>
  /** `userData/whatsapp/arquivos`. */
  dir: string
  /** `userData/whatsapp/arquivos.json`. */
  registryPath: string
  downloadsDir: string
  /** Pasta pessoal, trocada por `~` no `folderLabel`. */
  homeDir: string
  /** Atributo `com.apple.quarantine` no arquivo gravado; quem chama não espera dar certo. */
  quarantine(path: string): Promise<void>
  now?: () => number
  log?: (message: string) => void
}

export interface WhatsAppFiles {
  open(request: unknown): Promise<WhatsAppFileOpenResult>
  save(request: unknown): Promise<WhatsAppFileSaveResult>
  reveal(request: unknown): Promise<WhatsAppFileRevealResult>
  list(chatId: unknown): Promise<WhatsAppFileState[]>
  /** "Sair da conta" e "Remover": apaga o cache e o registro. */
  clear(): Promise<void>
}

const requestSchema = z.object({ chatId: z.string().regex(WHATSAPP_CHAT_ID_PATTERN), messageId: z.string().regex(WHATSAPP_MESSAGE_ID_PATTERN) }).strict()
const chatIdSchema = z.string().regex(WHATSAPP_CHAT_ID_PATTERN)
const entrySchema = z.object({
  chatId: z.string().regex(WHATSAPP_CHAT_ID_PATTERN),
  messageId: z.string().regex(WHATSAPP_MESSAGE_ID_PATTERN),
  path: z.string().min(1).max(4096).refine(isAbsolute),
  name: z.string().min(1).max(1024),
  at: z.number().int().nonnegative(),
})
type Entry = z.infer<typeof entrySchema>
type Registry = Record<string, Entry>

/** A chave da mensagem: 16 hexadecimais do SHA-256 da conversa e do id (nome da pasta do cache e chave do registro). */
export function fileKey(chatId: string, messageId: string): string {
  return createHash('sha256').update(`${chatId}\n${messageId}`).digest('hex').slice(0, 16)
}

/** A pasta com `~` no lugar da pasta pessoal: `~/Downloads`. */
export function folderLabel(folder: string, homeDir: string): string {
  if (folder === homeDir) return '~'
  const prefix = homeDir.endsWith(sep) ? homeDir : `${homeDir}${sep}`
  return folder.startsWith(prefix) ? `~/${folder.slice(prefix.length)}` : folder
}

const isFile = (path: string): boolean => {
  try {
    return statSync(path).isFile()
  } catch {
    return false
  }
}

const failureCode = (failure: unknown): string => (failure instanceof Error ? ((failure as NodeJS.ErrnoException).code ?? failure.name) : 'erro')

/** Grava num temporário ao lado e troca de nome: quem abre nunca vê o arquivo pela metade. */
async function writeAtomic(path: string, data: Uint8Array | string): Promise<void> {
  const temp = join(dirname(path), `.${randomUUID()}.tmp`)
  try {
    await writeFile(temp, data, { mode: 0o600, flag: 'wx' })
    await rename(temp, path)
  } catch (failure) {
    await rm(temp, { force: true }).catch(() => undefined)
    throw failure
  }
}

export function createWhatsAppFiles(deps: WhatsAppFilesDeps): WhatsAppFiles {
  const now = deps.now ?? Date.now
  const log = (message: string): void => deps.log?.(`[whatsapp-arquivos] ${message}`)
  /** Gravações do cache em curso, por chave: dois "Abrir" iguais ao mesmo tempo baixam uma vez. */
  const caching = new Map<string, Promise<{ ok: true; path: string } | { ok: false; error: WhatsAppFileError }>>()
  /** Sobe a cada `clear()`: o download que terminar depois não grava nada. */
  let generation = 0

  async function readRegistry(): Promise<Registry> {
    try {
      const raw: unknown = JSON.parse(await readFile(deps.registryPath, 'utf8'))
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
      const registry: Registry = {}
      for (const [key, value] of Object.entries(raw)) {
        const parsed = entrySchema.safeParse(value)
        if (parsed.success && key === fileKey(parsed.data.chatId, parsed.data.messageId)) registry[key] = parsed.data
      }
      return registry
    } catch {
      return {}
    }
  }

  async function writeRegistry(registry: Registry): Promise<void> {
    await mkdir(dirname(deps.registryPath), { recursive: true, mode: 0o700 })
    await writeAtomic(deps.registryPath, `${JSON.stringify(registry, null, 2)}\n`)
  }

  /** Uma alteração do registro por vez (ler, mudar, gravar): dois "Salvar" ao mesmo tempo não perdem entrada. */
  let registryQueue: Promise<unknown> = Promise.resolve()
  function inRegistryQueue<T>(task: () => Promise<T>): Promise<T> {
    const run = registryQueue.then(task, task)
    registryQueue = run.catch(() => undefined)
    return run
  }
  const updateRegistry = (change: (registry: Registry) => Registry): Promise<void> => inRegistryQueue(async () => writeRegistry(change(await readRegistry())))

  async function quarantine(path: string): Promise<void> {
    await deps.quarantine(path).catch((failure: unknown) => log(`quarentena falhou: ${failureCode(failure)}`))
  }

  /** O nome seguro da mídia da mensagem, ou `null` (mensagem sem mídia ou não encontrada). */
  async function nameOf(request: WhatsAppFileRequest): Promise<string | null> {
    const found = await deps.lookup(request).catch(() => null)
    if (!found) return null
    return safeFileName(found.media.name, found.media.mime, found.media.kind)
  }

  /** Os bytes já no cache do "Abrir" (sem baixar de novo), ou do `download()`. */
  async function bytesOf(request: WhatsAppFileRequest, cached: string): Promise<{ ok: true; bytes: Uint8Array } | { ok: false; error: WhatsAppFileError }> {
    if (isFile(cached)) {
      try {
        return { ok: true, bytes: await readFile(cached) }
      } catch {
        // Some no meio: baixa.
      }
    }
    const result = await deps.download(request).catch((): WhatsAppMediaResult => ({ ok: false, error: 'unavailable' }))
    return result.ok ? { ok: true, bytes: result.bytes } : result
  }

  function cache(request: WhatsAppFileRequest, key: string, name: string): Promise<{ ok: true; path: string } | { ok: false; error: WhatsAppFileError }> {
    const folder = join(deps.dir, key)
    const path = join(folder, name)
    if (isFile(path)) return Promise.resolve({ ok: true, path })
    const running = caching.get(key)
    if (running) return running
    const started = generation
    const task = (async (): Promise<{ ok: true; path: string } | { ok: false; error: WhatsAppFileError }> => {
      const result = await deps.download(request).catch((): WhatsAppMediaResult => ({ ok: false, error: 'unavailable' }))
      if (!result.ok) return result
      if (started !== generation) return { ok: false, error: 'unavailable' }
      try {
        await mkdir(deps.dir, { recursive: true, mode: 0o700 })
        await mkdir(folder, { recursive: true, mode: 0o700 })
        await writeAtomic(path, result.bytes)
      } catch (failure) {
        log(`gravar no cache falhou: ${failureCode(failure)}`)
        return { ok: false, error: 'write-failed' }
      }
      await quarantine(path)
      return { ok: true, path }
    })()
    const done = task.finally(() => caching.delete(key))
    caching.set(key, done)
    return done
  }

  return {
    async open(request) {
      const parsed = requestSchema.safeParse(request)
      if (!parsed.success) return { ok: false, error: 'unavailable' }
      const name = await nameOf(parsed.data)
      if (name === null) return { ok: false, error: 'unavailable' }
      // Fora da lista: nada é baixado nem gravado.
      if (!isOpenableFileName(name)) return { ok: false, error: 'not-openable' }
      const cached = await cache(parsed.data, fileKey(parsed.data.chatId, parsed.data.messageId), name)
      if (!cached.ok) return cached
      try {
        const failure = await deps.fileOpener.openPath(cached.path)
        if (failure) {
          log('abrir falhou')
          return { ok: false, error: 'open-failed' }
        }
        return { ok: true }
      } catch {
        log('abrir falhou')
        return { ok: false, error: 'open-failed' }
      }
    },

    async save(request) {
      const parsed = requestSchema.safeParse(request)
      if (!parsed.success) return { ok: false, error: 'unavailable' }
      const { chatId, messageId } = parsed.data
      const name = await nameOf(parsed.data)
      if (name === null) return { ok: false, error: 'unavailable' }
      const key = fileKey(chatId, messageId)
      const target = await deps.chooseSavePath(join(deps.downloadsDir, name)).catch(() => null)
      if (!target || !isAbsolute(target)) return { ok: false, error: 'cancelled' }
      const bytes = await bytesOf(parsed.data, join(deps.dir, key, name))
      if (!bytes.ok) return bytes
      try {
        await writeAtomic(target, bytes.bytes)
      } catch (failure) {
        log(`salvar falhou: ${failureCode(failure)}`)
        return { ok: false, error: 'write-failed' }
      }
      await quarantine(target)
      const saved = { name: basename(target), folderLabel: folderLabel(dirname(target), deps.homeDir), at: now() }
      try {
        await updateRegistry((registry) => ({ ...registry, [key]: { chatId, messageId, path: target, name: saved.name, at: saved.at } }))
      } catch (failure) {
        // O arquivo ficou salvo; só o "Mostrar no Finder" não vai achar.
        log(`registro falhou: ${failureCode(failure)}`)
      }
      return { ok: true, name: saved.name, folderLabel: saved.folderLabel }
    },

    async reveal(request) {
      const parsed = requestSchema.safeParse(request)
      if (!parsed.success) return { ok: false, error: 'missing' }
      const key = fileKey(parsed.data.chatId, parsed.data.messageId)
      const registry = await readRegistry()
      const entry = registry[key]
      if (entry && isFile(entry.path)) {
        deps.fileOpener.showItemInFolder(entry.path)
        return { ok: true }
      }
      if (entry) {
        await updateRegistry((current) => Object.fromEntries(Object.entries(current).filter(([other]) => other !== key))).catch((failure: unknown) => log(`registro falhou: ${failureCode(failure)}`))
      }
      return { ok: false, error: 'missing' }
    },

    async list(chatId) {
      if (!chatIdSchema.safeParse(chatId).success) return []
      const registry = await readRegistry()
      return Object.values(registry)
        .filter((entry) => entry.chatId === chatId && isFile(entry.path))
        .map((entry) => ({ messageId: entry.messageId, saved: { name: entry.name, folderLabel: folderLabel(dirname(entry.path), deps.homeDir), at: entry.at } }))
    },

    async clear() {
      generation++
      await rm(deps.dir, { recursive: true, force: true })
      await inRegistryQueue(() => rm(deps.registryPath, { force: true }))
    },
  }
}

/** O valor do `com.apple.quarantine`: baixado agora, por este app (o Gatekeeper pergunta ao abrir). */
export function quarantineValue(now: number): string {
  return `0083;${Math.floor(now / 1000).toString(16)};LAP Reunioes;`
}
