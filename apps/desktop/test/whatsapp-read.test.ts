// Contrato 203: `agentMarkRead` (o recibo de leitura pelo atendimento) recusa grupo e id inválido sem chamar a ponte, só
// sai conectado e nunca lança; `markRead` só é chamado por ele, e nenhum canal do renderer chega a ele.
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createServer, type IncomingMessage, type Server } from 'node:http'
import { tmpdir } from 'node:os'
import { join, relative, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { createVault } from '../src/main/accounts/vault'
import { memorySafeStorage } from '../src/main/secrets'
import { createWhatsAppService, type WhatsAppService } from '../src/main/whatsapp/service'

const ANA = '5511@s.whatsapp.net'
const TOKEN = '0123456789abcdef'.repeat(4)
const INSTANCE = 'a1b2c3d4'.repeat(4)

type FakeBridge = { server: Server; port: number; reads: { path: string; body: unknown }[] }

function fakeBridge(state: 'connected' | 'disconnected', fail = false): Promise<FakeBridge> {
  const reads: { path: string; body: unknown }[] = []
  const server = createServer((req: IncomingMessage, res) => {
    let body = ''
    req.on('data', (chunk: Buffer) => (body += chunk.toString('utf8')))
    req.on('end', () => {
      const json = (status: number, value: unknown): void => {
        res.writeHead(status, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify(value))
      }
      const url = new URL(req.url ?? '/', 'http://127.0.0.1')
      if (url.pathname === '/health' && req.headers.authorization !== `Bearer ${TOKEN}`) return json(200, { id: INSTANCE })
      if (req.headers.authorization !== `Bearer ${TOKEN}`) return json(401, { error: 'unauthorized' })
      const me = state === 'connected' ? { name: 'Andrea', phone: '+5511900000000' } : null
      if (url.pathname === '/health') return json(200, { version: '0.1.0', state, me, id: INSTANCE, pid: 999_999 })
      if (url.pathname === '/chats') return json(200, { chats: [] })
      if (url.pathname.endsWith('/read')) {
        const parsed = JSON.parse(body) as { messageIds: string[] }
        reads.push({ path: req.url ?? '', body: parsed })
        return fail ? json(502, { error: 'read' }) : json(200, { ok: true, count: parsed.messageIds.length })
      }
      if (url.pathname === '/events') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream' })
        res.write(`event: state\ndata: ${JSON.stringify({ version: '0.1.0', state, me })}\n\n`)
        return undefined
      }
      return json(404, { error: 'not-found' })
    })
  })
  return new Promise((done) =>
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      done({ server, port: typeof address === 'object' && address ? address.port : 0, reads })
    }),
  )
}

const dirs: string[] = []
const servers: Server[] = []
const services: WhatsAppService[] = []

afterEach(async () => {
  for (const service of services.splice(0)) await service.dispose()
  for (const server of servers.splice(0)) server.close()
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

async function serviceWith(bridge: FakeBridge, logs: string[] = []): Promise<WhatsAppService> {
  servers.push(bridge.server)
  const root = mkdtempSync(join(tmpdir(), 'scribe-read-'))
  dirs.push(root)
  const safe = memorySafeStorage()
  createVault(join(root, 'service.bin'), safe, (raw) => raw).write({ token: TOKEN, port: bridge.port, on: true, instanceId: INSTANCE })
  mkdirSync(join(root, 'venv', 'bin'), { recursive: true })
  writeFileSync(join(root, 'venv', 'bin', 'python'), '')
  writeFileSync(join(root, 'installed.json'), '{}')
  const whatsapp = createWhatsAppService({
    root,
    bridgeSource: root,
    bridgeFiles: [],
    backend: 'fake',
    index: { kind: 'local', dir: root },
    pythonCandidates: [],
    exec: () => Promise.resolve({ ok: false, stderr: '' }),
    safeStorage: safe,
    baseEnv: {},
    draft: () => Promise.resolve({ ok: false, error: 'failed' }),
    correct: (text) => Promise.resolve(text),
    meeting: () => Promise.resolve(null),
    onStatus: () => undefined,
    onMessage: () => undefined,
    log: (line) => logs.push(line),
  })
  services.push(whatsapp)
  await whatsapp.init()
  return whatsapp
}

describe('agentMarkRead', () => {
  it('CA6: grupo, lista vazia, mais de 20 ids, id inválido ou desconectado devolvem false sem chamar a ponte', async () => {
    const bridge = await fakeBridge('connected')
    const whatsapp = await serviceWith(bridge)
    expect(await whatsapp.agentMarkRead('1203@g.us', ['a'])).toBe(false)
    expect(await whatsapp.agentMarkRead(ANA, [])).toBe(false)
    expect(await whatsapp.agentMarkRead(ANA, Array.from({ length: 21 }, (_, index) => `id${index}`))).toBe(false)
    expect(await whatsapp.agentMarkRead(ANA, ['a b'])).toBe(false)
    expect(await whatsapp.agentMarkRead('sem-arroba', ['a'])).toBe(false)
    expect(bridge.reads).toEqual([])
    const offline = await fakeBridge('disconnected')
    const disconnected = await serviceWith(offline)
    expect(await disconnected.agentMarkRead(ANA, ['a'])).toBe(false)
    expect(offline.reads).toEqual([])
  })

  it('CA6: conectado, chama POST /chats/<id>/read com os ids e devolve true; com a ponte falhando, false', async () => {
    const bridge = await fakeBridge('connected')
    const logs: string[] = []
    const whatsapp = await serviceWith(bridge, logs)
    expect(await whatsapp.agentMarkRead(ANA, ['a', 'b'])).toBe(true)
    expect(bridge.reads).toEqual([{ path: '/chats/5511%40s.whatsapp.net/read', body: { messageIds: ['a', 'b'] } }])
    // O log diz o que aconteceu, sem id de mensagem nem conversa.
    expect(logs.filter((line) => line.includes('lidas'))).toEqual(['[whatsapp] mensagens marcadas como lidas pelo agente de atendimento'])
    expect(logs.join('\n')).not.toContain('5511')
    const broken = await fakeBridge('connected', true)
    const failing = await serviceWith(broken)
    expect(await failing.agentMarkRead(ANA, ['a'])).toBe(false)
    expect(broken.reads).toHaveLength(1)
  })
})

describe('quem chama markRead', () => {
  const src = resolve(__dirname, '../src')
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const path = join(dir, name)
      return statSync(path).isDirectory() ? files(path) : /\.tsx?$/.test(name) ? [path] : []
    })

  it('CA7: só o agentMarkRead do serviço chama o markRead da ponte, e nenhum canal do renderer chega ao agentMarkRead', () => {
    // O e-mail e as redes têm um `markRead` próprio (outro serviço); o da ponte só é alcançável por quem está na pasta do
    // WhatsApp ou importa o cliente dela.
    const bridgeSide = files(src).filter((path) => {
      const text = readFileSync(path, 'utf8')
      return path.startsWith(join(src, 'main', 'whatsapp')) || /from '[./]*(main\/)?whatsapp\/client'/.test(text)
    })
    const calls = bridgeSide.flatMap((path) => {
      const text = readFileSync(path, 'utf8')
      return [...text.matchAll(/\.markRead\(/g)].map((match) => ({ file: relative(src, path), before: text.slice(0, match.index) }))
    })
    expect(calls.map((call) => call.file)).toEqual([join('main', 'whatsapp', 'service.ts')])
    const before = calls[0]?.before ?? ''
    // A chamada está dentro do `agentMarkRead`: nenhum outro método do serviço abre entre ele e a chamada.
    const start = before.lastIndexOf('async agentMarkRead(')
    expect(start).toBeGreaterThan(0)
    expect(before.slice(start + 1).match(/\n {4}(async )?\w+\(/g)).toBeNull()
    const ipc = readFileSync(join(src, 'shared', 'ipc.ts'), 'utf8')
    expect(ipc).not.toContain('agentMarkRead')
    expect(ipc).not.toMatch(/'scribe:whatsapp[^']*read[^']*'/)
    expect(readFileSync(join(src, 'preload', 'index.ts'), 'utf8')).not.toContain('agentMarkRead')
  })
})
