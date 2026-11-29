// Contrato 174 (whatsapp-arquivos, CA1–CA6): o nome seguro do arquivo de uma mensagem, o serviço de arquivos com `deps`
// falsos numa pasta temporária (Abrir com cache e lista fechada, Salvar com o diálogo e o registro, Mostrar no Finder,
// os salvos da conversa, o `clear()` e os pedidos iguais em paralelo), o `findMedia` do serviço do WhatsApp contra uma
// ponte falsa e os canais novos recusados com o app bloqueado.
import { spawn as spawnChild } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { INVOKE_CHANNELS, WHEN_LOCKED } from '../../src/shared/ipc'
import { WHATSAPP_DOWNLOADABLE_KINDS, WHATSAPP_OPENABLE_EXTENSIONS, type WhatsAppMedia, type WhatsAppMediaResult, type WhatsAppMessage } from '../../src/shared/whatsapp'
import { isOpenableFileName, safeFileName } from '../../src/shared/whatsapp-files'
import { createVault } from '../../src/main/accounts/vault'
import { memorySafeStorage } from '../../src/main/secrets'
import { createWhatsAppFiles, fileKey, folderLabel, quarantineValue, type WhatsAppFilesDeps } from '../../src/main/whatsapp/files'
import { removeBridge, WHATSAPP_PATHS } from '../../src/main/whatsapp/install'
import { createWhatsAppService } from '../../src/main/whatsapp/service'

const BRUNO = '5511922220000@s.whatsapp.net'
const ANA = '5511911110000@s.whatsapp.net'
const NOW = Date.parse('2026-11-29T12:00:00.000Z')
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n', 'latin1')

const dirs: string[] = []
const tempDir = (): string => {
  const dir = mkdtempSync(join(tmpdir(), 'scribe-wa-files-'))
  dirs.push(dir)
  return dir
}
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

const mode = (path: string): number => statSync(path).mode & 0o777

function setup(options: { media?: Record<string, WhatsAppMedia>; download?: (messageId: string) => Promise<WhatsAppMediaResult>; savePath?: string | null; openFails?: 'string' | 'reject' } = {}) {
  const base = tempDir()
  const home = join(base, 'home')
  const downloads = join(home, 'Downloads')
  mkdirSync(downloads, { recursive: true })
  const media: Record<string, WhatsAppMedia> = options.media ?? {
    m9: { kind: 'document', mime: 'application/pdf', size: PDF.byteLength, name: 'contrato-revisado.pdf', downloadable: true },
  }
  const calls = { download: [] as string[], quarantine: [] as string[], opened: [] as string[], revealed: [] as string[], dialogs: [] as string[], logs: [] as string[] }
  const order: string[] = []
  const state = { savePath: options.savePath === undefined ? join(downloads, 'contrato-revisado.pdf') : options.savePath }
  const deps: WhatsAppFilesDeps = {
    download: ({ messageId }) => {
      calls.download.push(messageId)
      return options.download ? options.download(messageId) : Promise.resolve({ ok: true, mime: 'application/pdf', bytes: new Uint8Array(PDF) })
    },
    lookup: ({ messageId }) => Promise.resolve(media[messageId] ? { media: media[messageId] } : null),
    fileOpener: {
      openPath: (path) => {
        calls.opened.push(path)
        order.push('open')
        if (options.openFails === 'reject') return Promise.reject(new Error('falhou'))
        return Promise.resolve(options.openFails === 'string' ? 'Nenhum app abre este arquivo' : '')
      },
      showItemInFolder: (path) => void calls.revealed.push(path),
    },
    chooseSavePath: (defaultPath) => {
      calls.dialogs.push(defaultPath)
      return Promise.resolve(state.savePath)
    },
    dir: join(base, 'whatsapp', 'arquivos'),
    registryPath: join(base, 'whatsapp', 'arquivos.json'),
    downloadsDir: downloads,
    homeDir: home,
    quarantine: (path) => {
      calls.quarantine.push(path)
      order.push('quarantine')
      return Promise.resolve()
    },
    now: () => NOW,
    log: (message) => void calls.logs.push(message),
  }
  return { files: createWhatsAppFiles(deps), deps, calls, order, state, base, home, downloads }
}

describe('nome seguro do arquivo (CA1)', () => {
  it('só o último segmento, sem ponto inicial nem controle, até 120 mantendo a extensão', () => {
    expect(safeFileName('../../x/Proposta.pdf', 'application/pdf', 'document')).toBe('Proposta.pdf')
    expect(safeFileName('..\\..\\Windows\\Proposta.pdf', null, 'document')).toBe('Proposta.pdf')
    expect(safeFileName('.env', null, 'document')).toBe('env')
    expect(safeFileName('..', null, 'document')).toBe('arquivo')
    expect(safeFileName('Pro\u0000pos\u0007ta\n.pdf', null, 'document')).toBe('Proposta.pdf')
    // O caractere de direção que faz `fdp.exe` parecer `exe.pdf` some.
    expect(safeFileName('fatura‮fdp.exe', null, 'document')).toBe('faturafdp.exe')
    const longo = safeFileName(`${'a'.repeat(200)}.pdf`, 'application/pdf', 'document')
    expect(longo.length).toBeLessThanOrEqual(120)
    expect(longo.endsWith('.pdf')).toBe(true)
    // Emoji não é cortado ao meio.
    expect(Array.from(safeFileName(`${'😀'.repeat(150)}.pdf`, null, 'document')).length).toBe(120)
  })

  it('sem nome: "arquivo" com a extensão do mime (imagem, áudio, vídeo, pdf; figurinha sempre webp) ou sem extensão', () => {
    expect(safeFileName('', 'image/jpeg', 'image')).toBe('arquivo.jpg')
    expect(safeFileName(null, 'audio/ogg; codecs=opus', 'audio')).toBe('arquivo.ogg')
    expect(safeFileName(null, 'video/mp4', 'video')).toBe('arquivo.mp4')
    expect(safeFileName('', 'application/octet-stream', 'document')).toBe('arquivo')
    expect(safeFileName('Proposta', 'application/pdf', 'document')).toBe('Proposta.pdf')
    expect(safeFileName(null, null, 'sticker')).toBe('arquivo.webp')
    expect(safeFileName(null, 'image/webp', 'sticker')).toBe('arquivo.webp')
    // A extensão do nome vence a do mime.
    expect(safeFileName('foto.png', 'image/jpeg', 'image')).toBe('foto.png')
  })

  it('o "Abrir" só aceita a lista fechada', () => {
    expect(isOpenableFileName('Proposta.PDF')).toBe(true)
    expect(isOpenableFileName('planilha.xlsx')).toBe(true)
    for (const name of ['instalador.command', 'sem-extensao', 'App.app', 'setup.pkg', 'x.dmg', 'run.sh', 'a.py', 'a.js', 'pagina.html', 'a.jar', 'a.apk', 'a.exe'])
      expect(isOpenableFileName(name)).toBe(false)
    expect(isOpenableFileName('desenho.svg')).toBe(false)
    expect(isOpenableFileName('dados.xml')).toBe(false)
    for (const extension of ['html', 'svg', 'xml']) expect(WHATSAPP_OPENABLE_EXTENSIONS as readonly string[]).not.toContain(extension)
    // A1: documento e figurinha também baixam.
    expect([...WHATSAPP_DOWNLOADABLE_KINDS]).toEqual(['image', 'video', 'audio', 'document', 'sticker'])
  })
})

describe('serviço de arquivos do WhatsApp', () => {
  it('CA2: abre o PDF pelo cache (0700/0600, quarentena antes de abrir); a segunda vez não baixa de novo', async () => {
    const { files, deps, calls, order } = setup()
    expect(await files.open({ chatId: BRUNO, messageId: 'm9' })).toEqual({ ok: true })
    const path = join(deps.dir, fileKey(BRUNO, 'm9'), 'contrato-revisado.pdf')
    expect(calls.opened).toEqual([path])
    expect(calls.quarantine).toEqual([path])
    expect(order).toEqual(['quarantine', 'open'])
    expect(Buffer.compare(readFileSync(path), PDF)).toBe(0)
    expect(mode(path)).toBe(0o600)
    expect(mode(dirname(path))).toBe(0o700)
    expect(mode(deps.dir)).toBe(0o700)
    expect(fileKey(BRUNO, 'm9')).toMatch(/^[0-9a-f]{16}$/)
    expect(await files.open({ chatId: BRUNO, messageId: 'm9' })).toEqual({ ok: true })
    expect(calls.download).toEqual(['m9'])
    expect(calls.opened).toEqual([path, path])
    // Nada de nome nem de conversa no log.
    expect(calls.logs.join('\n')).not.toMatch(/contrato|5511/)
  })

  it('CA2: o Mac não abriu → open-failed (texto de erro ou rejeição)', async () => {
    expect(await setup({ openFails: 'string' }).files.open({ chatId: BRUNO, messageId: 'm9' })).toEqual({ ok: false, error: 'open-failed' })
    const rejected = setup({ openFails: 'reject' })
    expect(await rejected.files.open({ chatId: BRUNO, messageId: 'm9' })).toEqual({ ok: false, error: 'open-failed' })
    expect(rejected.calls.logs.join('\n')).not.toMatch(/contrato|5511/)
  })

  it('CA2: extensão fora da lista → not-openable sem baixar nem gravar nada', async () => {
    const { files, deps, calls } = setup({
      media: {
        c1: { kind: 'document', mime: 'application/octet-stream', size: 10, name: 'instalador.command', downloadable: true },
        c2: { kind: 'document', mime: 'application/octet-stream', size: 10, name: 'sem-extensao', downloadable: true },
      },
    })
    expect(await files.open({ chatId: BRUNO, messageId: 'c1' })).toEqual({ ok: false, error: 'not-openable' })
    expect(await files.open({ chatId: BRUNO, messageId: 'c2' })).toEqual({ ok: false, error: 'not-openable' })
    expect(calls.download).toEqual([])
    expect(calls.opened).toEqual([])
    expect(existsSync(deps.dir)).toBe(false)
  })

  it('CA2: os erros do download passam; pedido fora do formato ou mensagem sem mídia → unavailable', async () => {
    for (const error of ['too-big', 'gone', 'unavailable'] as const) {
      const { files, deps } = setup({ download: () => Promise.resolve({ ok: false, error }) })
      expect(await files.open({ chatId: BRUNO, messageId: 'm9' })).toEqual({ ok: false, error })
      expect(existsSync(join(deps.dir, fileKey(BRUNO, 'm9')))).toBe(false)
    }
    const { files, calls } = setup()
    expect(await files.open({ chatId: BRUNO, messageId: 'nao-existe' })).toEqual({ ok: false, error: 'unavailable' })
    expect(await files.open({ chatId: BRUNO, messageId: 'm9', path: '/etc/passwd' })).toEqual({ ok: false, error: 'unavailable' })
    expect(await files.open({ chatId: '../x', messageId: 'm9' })).toEqual({ ok: false, error: 'unavailable' })
    expect(calls.download).toEqual([])
  })

  it('CA3: salva pelo diálogo (começa em Downloads), 0600, quarentena e registro; o caminho completo não volta', async () => {
    const { files, deps, calls, downloads } = setup()
    const result = await files.save({ chatId: BRUNO, messageId: 'm9' })
    expect(result).toEqual({ ok: true, name: 'contrato-revisado.pdf', folderLabel: '~/Downloads' })
    expect(JSON.stringify(result)).not.toContain(downloads)
    const target = join(downloads, 'contrato-revisado.pdf')
    expect(calls.dialogs).toEqual([target])
    expect(Buffer.compare(readFileSync(target), PDF)).toBe(0)
    expect(mode(target)).toBe(0o600)
    expect(calls.quarantine).toEqual([target])
    const registry = JSON.parse(readFileSync(deps.registryPath, 'utf8')) as Record<string, unknown>
    expect(registry).toEqual({ [fileKey(BRUNO, 'm9')]: { chatId: BRUNO, messageId: 'm9', path: target, name: 'contrato-revisado.pdf', at: NOW } })
    expect(mode(deps.registryPath)).toBe(0o600)
    // Nenhum temporário largado na pasta escolhida.
    expect(existsSync(join(downloads, 'contrato-revisado.pdf'))).toBe(true)
    // Já no cache do "Abrir": o salvar lê de lá, sem baixar.
    await files.open({ chatId: BRUNO, messageId: 'm9' })
    calls.download.length = 0
    expect((await files.save({ chatId: BRUNO, messageId: 'm9' })).ok).toBe(true)
    expect(calls.download).toEqual([])
  })

  it('CA3: o nome trocado no diálogo e uma pasta fora da pessoal', async () => {
    const { files, base, state } = setup()
    const outside = join(base, 'Volumes', 'Pendrive')
    mkdirSync(outside, { recursive: true })
    state.savePath = join(outside, 'Contrato final.pdf')
    expect(await files.save({ chatId: BRUNO, messageId: 'm9' })).toEqual({ ok: true, name: 'Contrato final.pdf', folderLabel: outside })
    expect(folderLabel('/Users/x', '/Users/x')).toBe('~')
    expect(folderLabel('/Users/x/Documents/A', '/Users/x')).toBe('~/Documents/A')
    expect(folderLabel('/Users/xy', '/Users/x')).toBe('/Users/xy')
  })

  it('CA3: fechou o diálogo → cancelled sem baixar nem gravar; pasta que não existe → write-failed', async () => {
    const cancelled = setup({ savePath: null })
    expect(await cancelled.files.save({ chatId: BRUNO, messageId: 'm9' })).toEqual({ ok: false, error: 'cancelled' })
    expect(cancelled.calls.download).toEqual([])
    expect(existsSync(cancelled.deps.registryPath)).toBe(false)
    const broken = setup()
    broken.state.savePath = join(broken.base, 'nao', 'existe', 'x.pdf')
    expect(await broken.files.save({ chatId: BRUNO, messageId: 'm9' })).toEqual({ ok: false, error: 'write-failed' })
    expect(existsSync(broken.deps.registryPath)).toBe(false)
    expect(broken.calls.quarantine).toEqual([])
    expect(broken.calls.logs.join('\n')).not.toMatch(/contrato|5511|nao\/existe/)
  })

  it('CA4: Mostrar no Finder revela o caminho do registro; apagado ou sem entrada → missing e a entrada sai', async () => {
    const { files, deps, calls, downloads } = setup()
    expect(await files.reveal({ chatId: BRUNO, messageId: 'm9' })).toEqual({ ok: false, error: 'missing' })
    await files.save({ chatId: BRUNO, messageId: 'm9' })
    const target = join(downloads, 'contrato-revisado.pdf')
    expect(await files.reveal({ chatId: BRUNO, messageId: 'm9' })).toEqual({ ok: true })
    expect(calls.revealed).toEqual([target])
    rmSync(target)
    expect(await files.reveal({ chatId: BRUNO, messageId: 'm9' })).toEqual({ ok: false, error: 'missing' })
    expect(JSON.parse(readFileSync(deps.registryPath, 'utf8'))).toEqual({})
    expect(calls.revealed).toEqual([target])
  })

  it('CA4: os salvos da conversa, só os que existem no disco; registro corrompido vira vazio', async () => {
    const media: Record<string, WhatsAppMedia> = {
      m9: { kind: 'document', mime: 'application/pdf', size: 1, name: 'contrato-revisado.pdf', downloadable: true },
      m8: { kind: 'image', mime: 'image/jpeg', size: 1, name: null, downloadable: true },
    }
    const { files, deps, state, downloads } = setup({ media })
    await files.save({ chatId: BRUNO, messageId: 'm9' })
    state.savePath = join(downloads, 'arquivo.jpg')
    await files.save({ chatId: BRUNO, messageId: 'm8' })
    state.savePath = join(downloads, 'da-ana.pdf')
    await files.save({ chatId: ANA, messageId: 'm9' })
    expect((await files.list(BRUNO)).sort((a, b) => a.messageId.localeCompare(b.messageId))).toEqual([
      { messageId: 'm8', saved: { name: 'arquivo.jpg', folderLabel: '~/Downloads', at: NOW } },
      { messageId: 'm9', saved: { name: 'contrato-revisado.pdf', folderLabel: '~/Downloads', at: NOW } },
    ])
    rmSync(join(downloads, 'arquivo.jpg'))
    expect(await files.list(BRUNO)).toEqual([{ messageId: 'm9', saved: { name: 'contrato-revisado.pdf', folderLabel: '~/Downloads', at: NOW } }])
    expect(await files.list(ANA)).toEqual([{ messageId: 'm9', saved: { name: 'da-ana.pdf', folderLabel: '~/Downloads', at: NOW } }])
    expect(await files.list('../x')).toEqual([])
    writeFileSync(deps.registryPath, '{ quebrado')
    expect(await files.list(BRUNO)).toEqual([])
    // Entrada com a chave de outra mensagem (ou caminho relativo) não vale.
    writeFileSync(deps.registryPath, JSON.stringify({ errada: { chatId: BRUNO, messageId: 'm9', path: join(downloads, 'contrato-revisado.pdf'), name: 'x', at: NOW }, [fileKey(BRUNO, 'm9')]: { chatId: BRUNO, messageId: 'm9', path: 'relativo.pdf', name: 'x', at: NOW } }))
    expect(await files.list(BRUNO)).toEqual([])
    expect(await files.reveal({ chatId: BRUNO, messageId: 'm9' })).toEqual({ ok: false, error: 'missing' })
  })

  it('dois "Salvar" ao mesmo tempo, de mensagens diferentes, ficam os dois no registro', async () => {
    const media: Record<string, WhatsAppMedia> = {
      m9: { kind: 'document', mime: 'application/pdf', size: 1, name: 'contrato-revisado.pdf', downloadable: true },
      m12: { kind: 'document', mime: 'application/pdf', size: 1, name: 'aditivo.pdf', downloadable: true },
    }
    const { files, deps, downloads } = setup({ media })
    deps.chooseSavePath = (defaultPath) => Promise.resolve(defaultPath)
    const results = await Promise.all([files.save({ chatId: BRUNO, messageId: 'm9' }), files.save({ chatId: BRUNO, messageId: 'm12' })])
    expect(results.every((result) => result.ok)).toBe(true)
    expect(existsSync(join(downloads, 'aditivo.pdf'))).toBe(true)
    expect((await files.list(BRUNO)).map((item) => item.messageId).sort()).toEqual(['m12', 'm9'])
  })

  it('CA5: clear() apaga o cache e o registro (os arquivos salvos ficam); o download que termina depois não grava', async () => {
    let release: (() => void) | null = null
    const { files, deps, downloads } = setup({
      download: (messageId) =>
        messageId === 'm9'
          ? Promise.resolve({ ok: true, mime: 'application/pdf', bytes: new Uint8Array(PDF) })
          : new Promise((done) => (release = () => done({ ok: true, mime: 'application/pdf', bytes: new Uint8Array(PDF) }))),
      media: {
        m9: { kind: 'document', mime: 'application/pdf', size: 1, name: 'contrato-revisado.pdf', downloadable: true },
        m11: { kind: 'document', mime: 'application/pdf', size: 1, name: 'lento.pdf', downloadable: true },
      },
    })
    await files.open({ chatId: BRUNO, messageId: 'm9' })
    await files.save({ chatId: BRUNO, messageId: 'm9' })
    expect(existsSync(deps.dir) && existsSync(deps.registryPath)).toBe(true)
    const slow = files.open({ chatId: BRUNO, messageId: 'm11' })
    await new Promise((done) => setTimeout(done, 10))
    await files.clear()
    expect(existsSync(deps.dir)).toBe(false)
    expect(existsSync(deps.registryPath)).toBe(false)
    expect(existsSync(join(downloads, 'contrato-revisado.pdf'))).toBe(true)
    ;(release as (() => void) | null)?.()
    expect(await slow).toEqual({ ok: false, error: 'unavailable' })
    expect(existsSync(deps.dir)).toBe(false)
    expect(await files.list(BRUNO)).toEqual([])
  })

  it('CA5: "Sair da conta" e "Remover" chamam o clear(); o "Remover" do serviço também apaga arquivos/ e arquivos.json', async () => {
    const index = readFileSync(join(import.meta.dirname, '../../src/main/index.ts'), 'utf8')
    expect(index).toContain("whatsappFiles.clear().catch(() => undefined)")
    expect(index).toContain("handle('scribe:whatsapp-logout', appOrigin, () => whatsapp.logout().finally(forgetWhatsApp))")
    expect(index).toContain("handle('scribe:whatsapp-remove', appOrigin, () => whatsapp.remove().finally(forgetWhatsApp))")
    const root = tempDir()
    mkdirSync(join(root, WHATSAPP_PATHS.files, 'abc'), { recursive: true })
    writeFileSync(join(root, WHATSAPP_PATHS.files, 'abc', 'x.pdf'), PDF)
    writeFileSync(join(root, WHATSAPP_PATHS.filesRegistry), '{}')
    await removeBridge(root)
    expect(existsSync(join(root, WHATSAPP_PATHS.files))).toBe(false)
    expect(existsSync(join(root, WHATSAPP_PATHS.filesRegistry))).toBe(false)
  })

  it('CA5: os 4 canais existem e são recusados com o app bloqueado', () => {
    for (const channel of ['scribe:whatsapp-file-open', 'scribe:whatsapp-file-save', 'scribe:whatsapp-file-reveal', 'scribe:whatsapp-files'] as const) {
      expect(INVOKE_CHANNELS).toContain(channel)
      expect(WHEN_LOCKED[channel]).toBe('refused')
    }
  })

  it('CA6: dois "Abrir" iguais ao mesmo tempo baixam uma vez', async () => {
    let release: (() => void) | null = null
    const { files, calls } = setup({ download: () => new Promise((done) => (release = () => done({ ok: true, mime: 'application/pdf', bytes: new Uint8Array(PDF) }))) })
    const first = files.open({ chatId: BRUNO, messageId: 'm9' })
    const second = files.open({ chatId: BRUNO, messageId: 'm9' })
    await new Promise((done) => setTimeout(done, 10))
    ;(release as (() => void) | null)?.()
    expect(await Promise.all([first, second])).toEqual([{ ok: true }, { ok: true }])
    expect(calls.download).toEqual(['m9'])
    expect(calls.quarantine).toHaveLength(1)
  })

  it('a quarentena falhando não impede abrir nem salvar', async () => {
    const { files, deps, calls } = setup()
    deps.quarantine = () => Promise.reject(new Error('xattr'))
    expect(await files.open({ chatId: BRUNO, messageId: 'm9' })).toEqual({ ok: true })
    expect((await files.save({ chatId: BRUNO, messageId: 'm9' })).ok).toBe(true)
    expect(calls.logs.filter((line) => line.includes('quarentena'))).toHaveLength(2)
    expect(quarantineValue(NOW)).toBe(`0083;${Math.floor(NOW / 1000).toString(16)};LAP Reunioes;`)
  })
})

describe('findMedia do serviço do WhatsApp (o lookup do Abrir e do Salvar)', () => {
  const TOKEN = '0123456789abcdef'.repeat(4)
  const INSTANCE = 'a1b2c3d4'.repeat(4)
  const message = (id: string, at: number, media: WhatsAppMedia | null): WhatsAppMessage => ({ id, chatId: BRUNO, author: 'Bruno', fromMe: false, at, type: media ? media.kind : 'text', text: '', media })

  /** Ponte falsa com 450 mensagens na conversa do Bruno; a `m0` (a mais antiga) é o documento. */
  function fakeBridge(): Promise<{ server: Server; port: number; requests: string[] }> {
    const requests: string[] = []
    const all = Array.from({ length: 450 }, (_, i) => message(`m${i}`, 1_000 + i, i === 0 ? { kind: 'document', mime: 'application/pdf', size: 10, name: 'antigo.pdf', downloadable: true } : null))
    const server = createServer((req, res) => {
      req.resume()
      req.on('end', () => {
        const url = new URL(req.url ?? '/', 'http://x')
        requests.push(`${url.pathname}${url.search}`)
        const json = (status: number, value: unknown): void => {
          res.writeHead(status, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify(value))
        }
        if (url.pathname === '/health' && req.headers.authorization !== `Bearer ${TOKEN}`) return json(200, { id: INSTANCE })
        if (req.headers.authorization !== `Bearer ${TOKEN}`) return json(401, { error: 'unauthorized' })
        if (url.pathname === '/health') return json(200, { version: '0.1.0', state: 'connected', me: { name: 'Andrea', phone: '+5511900000000' }, id: INSTANCE, pid: 999_999 })
        if (url.pathname === '/events') {
          res.writeHead(200, { 'Content-Type': 'text/event-stream' })
          return undefined
        }
        if (url.pathname === `/chats/${encodeURIComponent(BRUNO)}/messages`) {
          const before = url.searchParams.get('before')
          const limit = Number(url.searchParams.get('limit') ?? 50)
          const beforeId = url.searchParams.get('beforeId')
          const older = all.filter((item) => before === null || item.at < Number(before) || (beforeId !== null && item.at === Number(before) && item.id < beforeId))
          return json(200, { messages: older.slice(-limit) })
        }
        return json(404, { error: 'missing' })
      })
    })
    return new Promise((done) =>
      server.listen(0, '127.0.0.1', () => {
        const address = server.address()
        done({ server, port: typeof address === 'object' && address ? address.port : 0, requests })
      }),
    )
  }

  it('acha nas páginas lidas pela tela sem ir à ponte; senão pagina com `before` (nunca zera as não lidas) até achar', async () => {
    const bridge = await fakeBridge()
    const root = tempDir()
    try {
      const safe = memorySafeStorage()
      createVault(join(root, 'service.bin'), safe, (raw) => raw).write({ token: TOKEN, port: bridge.port, on: true, instanceId: INSTANCE })
      mkdirSync(join(root, 'venv', 'bin'), { recursive: true })
      writeFileSync(join(root, 'venv', 'bin', 'python'), '')
      writeFileSync(join(root, 'installed.json'), '{}')
      const service = createWhatsAppService({
        root,
        bridgeSource: root,
        bridgeFiles: [],
        backend: 'fake',
        index: { kind: 'local', dir: root },
        pythonCandidates: [],
        exec: () => Promise.resolve({ ok: false, stderr: '' }),
        spawn: () => spawnChild(process.execPath, ['-e', 'process.exit(1)']),
        safeStorage: safe,
        baseEnv: {},
        draft: () => Promise.resolve({ ok: false, error: 'failed' }),
        meeting: () => Promise.resolve(null),
        onStatus: () => undefined,
        onMessage: () => undefined,
      })
      await service.init()
      expect((await service.findMedia(BRUNO, 'm0'))?.name).toBe('antigo.pdf')
      const pages = bridge.requests.filter((path) => path.includes('/messages'))
      expect(pages.length).toBe(3)
      expect(pages.every((path) => path.includes('before='))).toBe(true)
      expect(await service.findMedia(BRUNO, 'm5')).toBeNull()
      expect(await service.findMedia(BRUNO, '../x')).toBeNull()
      // A página que a tela leu fica lembrada.
      bridge.requests.length = 0
      const seen = await service.messages({ chatId: BRUNO, before: 1_001 })
      expect(seen.map((item) => item.id)).toEqual(['m0'])
      bridge.requests.length = 0
      expect((await service.findMedia(BRUNO, 'm0'))?.kind).toBe('document')
      expect(bridge.requests).toEqual([])
      await service.dispose()
    } finally {
      bridge.server.close()
    }
  })
})
