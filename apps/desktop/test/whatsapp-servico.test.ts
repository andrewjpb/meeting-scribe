// Contrato 255: o motivo da recusa do WhatsApp (do serviço até o estado), a saída com o serviço subindo e o serviço
// duplicado de outra execução. Só processos criados aqui; a lista de processos do Mac é sempre substituída.
import { spawn as spawnChild } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createServer, type ServerResponse } from 'node:http'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Exec } from '../src/main/whatsapp/install'
import { listBridgePids } from '../src/main/whatsapp/process'
import { criarAmbiente, INSTANCE, LISTA, sha256, TOKEN, type Ambiente } from './fixtures/whatsapp-ambiente'

const ATUAL = { requirements: sha256(LISTA) }
const fechar: (() => void)[] = []
const ambiente = (marca: Record<string, unknown> = ATUAL): Ambiente => {
  const novo = criarAmbiente(marca)
  fechar.push(() => novo.limpar())
  return novo
}
afterEach(() => {
  for (const close of fechar.splice(0)) close()
})

/** O serviço já rodando na porta salva: `health` e `pair` são o que ele responde agora. */
async function ligado() {
  const control = { health: { version: '0.1.0', state: 'pairing', me: null } as Record<string, unknown>, pair: { status: 200, body: {} as unknown } }
  let events: ServerResponse | null = null
  const server = createServer((req, res) => {
    const json = (status: number, value: unknown): void => {
      res.writeHead(status, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(value))
    }
    if (req.headers.authorization !== `Bearer ${TOKEN}`) return json(200, { id: INSTANCE })
    if (req.url === '/health') return json(200, { ...control.health, id: INSTANCE })
    if (req.url?.startsWith('/pair')) return json(control.pair.status, control.pair.body)
    res.writeHead(200, { 'Content-Type': 'text/event-stream' })
    res.write(': ping\n\n')
    events = res
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  fechar.push(() => {
    server.closeAllConnections()
    server.close()
  })
  const address = server.address()
  const item = ambiente()
  item.cofre(typeof address === 'object' && address ? address.port : 0, true)
  const service = item.service()
  return { item, service, control, emit: (health: unknown) => events?.write(`event: state\ndata: ${JSON.stringify(health)}\n\n`), pronto: () => vi.waitFor(() => expect(events).not.toBeNull()) }
}

describe('motivo da recusa', () => {
  it('CA15: o /health e o evento state levam o motivo ao estado, mesmo que só ele mude', async () => {
    const { item, service, control, emit, pronto } = await ligado()
    control.health = { version: '0.1.0', state: 'disconnected', me: null, reason: 'outdated' }
    await service.init()
    expect(service.status()).toMatchObject({ state: 'disconnected', reason: 'outdated' })
    expect(item.statuses.at(-1)?.reason).toBe('outdated')
    await pronto()
    const antes = item.statuses.length
    emit({ version: '0.1.0', state: 'disconnected', me: null })
    await vi.waitFor(() => expect(item.statuses).toHaveLength(antes + 1))
    expect('reason' in service.status()).toBe(false)
    emit({ version: '0.1.0', state: 'disconnected', me: null, reason: 'outdated' })
    await vi.waitFor(() => expect(item.statuses).toHaveLength(antes + 2))
    expect(service.status()).toMatchObject({ state: 'disconnected', reason: 'outdated' })
    await service.dispose()
  })

  it('CA16: o /pair repassa o motivo, na resposta e na falha', async () => {
    const { service, control } = await ligado()
    await service.init()
    await service.acceptRisk({ purpose: 'pair' })
    control.pair = { status: 200, body: { state: 'pairing', qr: null, code: null, reason: 'outdated' } }
    expect(await service.pair({})).toStrictEqual({ state: 'pairing', qr: null, code: null, reason: 'outdated' })
    control.pair = { status: 502, body: { error: 'pair', reason: 'outdated' } }
    expect(await service.pair({ phone: '5500000000000' })).toStrictEqual({ error: 'service', reason: 'outdated' })
    control.pair = { status: 502, body: { error: 'pair' } }
    expect(await service.pair({ phone: '5500000000000' })).toStrictEqual({ error: 'service' })
    await service.dispose()
  })

  it('CA17: sem o campo, ou com um motivo desconhecido, a resposta vale e o motivo fica ausente', async () => {
    const { service, control } = await ligado()
    control.health = { version: '0.1.0', state: 'pairing', me: null, reason: 'outra-coisa' }
    await service.init()
    expect(service.status().state).toBe('pairing')
    expect('reason' in service.status()).toBe(false)
    await service.acceptRisk({ purpose: 'pair' })
    for (const extra of [{}, { reason: 'outra-coisa' }]) {
      control.pair = { status: 200, body: { state: 'pairing', qr: null, code: null, ...extra } }
      expect(await service.pair({})).toStrictEqual({ state: 'pairing', qr: null, code: null })
      control.pair = { status: 502, body: { error: 'pair', ...extra } }
      expect(await service.pair({})).toStrictEqual({ error: 'service' })
    }
    await service.dispose()
  })
})

describe('sair do app', () => {
  it('CA20: com o serviço ainda subindo, ele é encerrado quando diz a porta', async () => {
    const item = ambiente()
    item.control.atrasoMs = 400
    const service = item.service()
    const starting = service.start()
    await vi.waitFor(() => expect(item.spawned).toHaveLength(1))
    await service.dispose()
    // O `dispose` só termina com o processo parado.
    const child = item.spawned[0]
    expect(child?.exitCode !== null || child?.signalCode !== null).toBe(true)
    expect((await starting).state).toBe('stopped')
    expect(item.statuses.some((status) => status.state === 'pairing')).toBe(false)
    // E nada sobe depois.
    await service.start()
    expect(item.spawned).toHaveLength(1)
  })

  it('CA20: durante o refazer, nenhum serviço sobe depois', async () => {
    const item = ambiente({ requirements: 'outra' })
    let soltar = (): void => undefined
    const preso = new Promise<void>((done) => (soltar = done))
    item.control.duranteOPip = () => preso
    const service = item.service()
    const starting = service.start()
    await vi.waitFor(() => expect(service.status().progress).toContain('PyPI'))
    await service.dispose()
    soltar()
    expect((await starting).state).toBe('stopped')
    expect(item.spawned).toHaveLength(0)
  })
})

describe('serviço duplicado', () => {
  it('CA21: listBridgePids só devolve o serviço desta instalação', async () => {
    const root = '/Usuários/josé/Dados do App/whatsapp'
    const server = `${root}/bridge/server.py`
    const linha = (pid: number, serverPath: string, data: string): string => `${String(pid).padStart(6)} ${root}/venv/bin/python -I ${serverPath} --data-dir ${data} --token-file ${root}/token --backend neonize`
    const stdout = [
      '    1 /sbin/launchd',
      linha(501, server, `${root}/session`),
      linha(502, server, '/outra/pasta/session'),
      linha(503, server, `${root}/session-2`),
      linha(504, '/outro/server.py', `${root}/session`),
      '  505 /usr/bin/python3 server.py',
      linha(process.pid, server, `${root}/session`),
      '',
    ].join('\n')
    const calls: unknown[] = []
    const ps: Exec = (file, args, options) => {
      calls.push({ file, args, options })
      return Promise.resolve({ ok: true, stdout })
    }
    expect(await listBridgePids(ps, server, `${root}/session`)).toEqual([501])
    expect(calls).toEqual([{ file: '/bin/ps', args: ['-axww', '-o', 'pid=,command='], options: { timeoutMs: 5000, env: { PATH: '/bin:/usr/bin', LC_ALL: 'en_US.UTF-8' } } }])
    expect(await listBridgePids(() => Promise.resolve({ ok: false, stderr: '' }), server, `${root}/session`)).toEqual([])
  })

  it('CA22: o que sobrou é encerrado antes de o novo subir; um PID que não é dele continua vivo', async () => {
    const item = ambiente()
    const serverPath = join(item.root, 'bridge', 'server.py')
    const nosso = spawnChild(process.execPath, ['-e', 'setInterval(() => {}, 1000)', serverPath])
    const alheio = spawnChild(process.execPath, ['-e', 'setInterval(() => {}, 1000)', '/outro/server.py'])
    fechar.push(
      () => void nosso.kill('SIGKILL'),
      () => void alheio.kill('SIGKILL'),
    )
    const comandos = new Map([
      [String(nosso.pid), `node ${serverPath}`],
      [String(alheio.pid), 'node /outro/server.py'],
    ])
    const vivo = (pid: number | undefined): boolean => {
      try {
        return process.kill(pid ?? -1, 0)
      } catch {
        return false
      }
    }
    let nossoVivoAoSubir: boolean | null = null
    const service = item.service({
      listProcesses: () => Promise.resolve([nosso.pid ?? 0, alheio.pid ?? 0]),
      exec: (file, args, options) => {
        const comando = file === '/bin/ps' ? comandos.get(args[1] ?? '') : undefined
        return comando ? Promise.resolve({ ok: true, stdout: `${comando}\n` }) : item.exec(file, args, options)
      },
      spawn: (python, args, env) => {
        nossoVivoAoSubir = vivo(nosso.pid)
        return item.spawn(python, args, env)
      },
    })
    expect((await service.start()).state).toBe('pairing')
    expect(nossoVivoAoSubir).toBe(false)
    expect(vivo(alheio.pid)).toBe(true)
    await service.dispose()
  })

  it('CA23: no smoke, a lista de processos é vazia', () => {
    const index = readFileSync(resolve(__dirname, '../src/main/index.ts'), 'utf8')
    expect(index).toContain('...(smokeFixtures ? { listProcesses: () => Promise.resolve([]) } : {}),')
  })
})
