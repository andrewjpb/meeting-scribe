// Contrato 255: o ambiente Python do WhatsApp refeito quando a lista de pacotes do app muda, sem perder o de antes numa
// falha e sem tocar em `session/`. O `python` e o `pip` são substitutos (fixtures/whatsapp-ambiente.ts): nada é baixado.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { installBridge, needsRefresh, pythonEnv } from '../src/main/whatsapp/install'
import { criarAmbiente, INSTANCE, LISTA, sha256, TOKEN, type Ambiente, type Falha } from './fixtures/whatsapp-ambiente'

const abertos: Ambiente[] = []
const ambiente = (marca: Record<string, unknown> | null): Ambiente => {
  const novo = criarAmbiente(marca)
  abertos.push(novo)
  return novo
}
afterEach(() => {
  for (const item of abertos.splice(0)) item.limpar()
})

const ATUAL = { installedAt: '2026-12-01T00:00:00.000Z', python: '3.12.4', requirements: sha256(LISTA) }
const DA_0350 = { installedAt: '2026-12-01T00:00:00.000Z', python: '3.12.4' }
const OUTRA = { ...DA_0350, requirements: sha256('outra lista') }
const FALHAS: Falha[] = ['venv', 'pip', 'conferencia', 'troca']

const marca = (item: Ambiente): Record<string, unknown> => JSON.parse(readFileSync(join(item.root, 'installed.json'), 'utf8')) as Record<string, unknown>
const has = (item: Ambiente, ...path: string[]): boolean => existsSync(join(item.root, ...path))
const pipCalls = (item: Ambiente) => item.calls.filter(({ args }) => args.includes('pip'))
const venvCalls = (item: Ambiente) => item.calls.filter(({ args }) => args.includes('venv'))

describe('identidade do ambiente', () => {
  it('CA1: a instalação grava o hash da lista usada, com a data e o Python de hoje', async () => {
    const item = ambiente(null)
    const service = item.service()
    await service.acceptRisk({ purpose: 'install' })
    expect((await service.install()).error).toBeNull()
    expect(marca(item)).toEqual({ installedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/) as string, python: '3.12.4', requirements: sha256(LISTA) })
    expect(statSync(join(item.root, 'installed.json')).mode & 0o777).toBe(0o600)
    // No smoke, a lista em uso é a do índice falso.
    const falsa = join(item.source, 'falsa.txt')
    writeFileSync(falsa, 'smoke==0.0.1\n')
    const deps = { root: item.root, exec: item.exec, pythonCandidates: [join(item.root, '..', 'python3')], bridgeSource: item.source, bridgeFiles: ['requirements.txt'], requirements: falsa, index: { kind: 'local', dir: item.source } as const, baseEnv: {}, onProgress: () => undefined }
    expect((await installBridge(deps)).ok).toBe(true)
    expect(marca(item)['requirements']).toBe(sha256('smoke==0.0.1\n'))
    expect(await needsRefresh(deps)).toBe(false)
    expect(await needsRefresh({ root: item.root, bridgeSource: item.source })).toBe(true)
  })

  it('CA2: com a identidade igual, não refaz', async () => {
    const item = ambiente(ATUAL)
    const service = item.service()
    expect((await service.start()).state).toBe('pairing')
    expect([...venvCalls(item), ...pipCalls(item)]).toEqual([])
    expect(item.statuses.some((status) => status.busy === 'updating')).toBe(false)
    expect(has(item, 'venv', 'ANTIGO')).toBe(true)
    await service.dispose()
  })

  it.each([['da 0.35.0, sem identidade', DA_0350], ['com outra lista', OUTRA]])('CA3: instalação %s, refaz e o serviço sobe', async (_nome, antes) => {
    const item = ambiente(antes)
    const service = item.service()
    const status = await service.start()
    expect(status).toMatchObject({ state: 'pairing', busy: null, error: null, progress: null })
    const updating = item.statuses.filter((entry) => entry.busy === 'updating')
    expect(updating.every((entry) => entry.state === 'stopped')).toBe(true)
    expect(updating.map((entry) => entry.progress)).toEqual([null, 'Criando o ambiente Python…', 'Baixando e instalando do PyPI…'])
    // Depois de refazer, volta ao "Ligar" de antes.
    expect(item.statuses[item.statuses.indexOf(updating.at(-1) ?? status) + 1]).toMatchObject({ busy: 'starting', progress: null })
    expect(has(item, 'venv', 'NOVO')).toBe(true)
    expect(has(item, 'venv', 'ANTIGO')).toBe(false)
    expect(marca(item)).toMatchObject({ python: '3.12.4', requirements: sha256(LISTA) })
    expect(statSync(join(item.root, 'installed.json')).mode & 0o777).toBe(0o600)
    expect(has(item, 'venv.novo') || has(item, 'venv.antigo')).toBe(false)
    expect(item.spawned).toHaveLength(1)
    await service.dispose()
  })

  it('CA3: refazendo, o estado é "parado" mesmo sem a pasta do ambiente (o instante da troca)', async () => {
    const item = ambiente(OUTRA)
    const service = item.service()
    let noMeio: unknown = null
    item.control.duranteOPip = () => {
      renameSync(join(item.root, 'venv'), join(item.root, 'fora'))
      noMeio = service.status()
      renameSync(join(item.root, 'fora'), join(item.root, 'venv'))
      return Promise.resolve()
    }
    expect((await service.start()).state).toBe('pairing')
    expect(noMeio).toMatchObject({ state: 'stopped', busy: 'updating' })
    await service.dispose()
  })

  it('CA4: o pip roda pelo Python do venv.novo, com as travas de sempre, e a conferência recebe cada versão', async () => {
    const item = ambiente(OUTRA)
    const service = item.service()
    await service.start()
    const python = join(item.root, 'venv.novo', 'bin', 'python')
    expect(pipCalls(item)).toEqual([
      {
        file: python,
        args: ['-I', '-m', 'pip', 'install', '--isolated', '--disable-pip-version-check', '--no-input', '--no-cache-dir', '--require-hashes', '--only-binary=:all:', '--index-url', 'https://pypi.org/simple/', '-r', join(item.root, 'bridge', 'requirements.txt')],
      },
    ])
    const check = item.calls.find(({ args }) => args.some((arg) => arg.includes('importlib.metadata')))
    expect(check?.file).toBe(python)
    expect(check?.args.slice(3)).toEqual(['pacote-um==1.2.3', 'pacote-dois==4.5'])
    expect(check?.args[2]).not.toContain('neonize')
    await service.dispose()
  })
})

describe('falha ao refazer', () => {
  it.each(FALHAS)('CA5 e CA6: falha em "%s" deixa o ambiente de antes, e tentar de novo refaz', async (falha) => {
    const item = ambiente(OUTRA)
    item.cofre(null, true)
    const antes = readFileSync(join(item.root, 'installed.json'))
    item.control.falha = falha
    const service = item.service()
    await service.init()
    expect(service.status()).toMatchObject({ state: 'stopped', error: 'update-failed', busy: null, progress: null })
    expect(has(item, 'venv', 'ANTIGO')).toBe(true)
    expect(readFileSync(join(item.root, 'installed.json')).equals(antes)).toBe(true)
    expect(has(item, 'venv.novo') || has(item, 'venv.antigo')).toBe(false)
    expect(item.spawned).toHaveLength(0)
    expect(item.lerCofre()?.on).toBe(true)
    // CA6: agora a internet voltou.
    item.control.falha = null
    expect(await service.start()).toMatchObject({ state: 'pairing', error: null })
    expect(has(item, 'venv', 'NOVO')).toBe(true)
    expect(marca(item)['requirements']).toBe(sha256(LISTA))
    await service.dispose()
  })

  it('CA10: só com o Python 3.11, o erro é o dele e nada é criado', async () => {
    const item = ambiente(OUTRA)
    item.control.python = '3.11.9'
    const service = item.service()
    expect(await service.start()).toMatchObject({ state: 'stopped', error: 'python-old' })
    expect(venvCalls(item)).toEqual([])
    expect(readdirSync(item.root).sort()).toEqual(['installed.json', 'venv'])
    expect(has(item, 'venv', 'ANTIGO')).toBe(true)
    expect(item.spawned).toHaveLength(0)
  })

  it('CA11: sem o requirements.txt do app, não refaz e o log diz', async () => {
    const item = ambiente(OUTRA)
    rmSync(join(item.source, 'requirements.txt'))
    const service = item.service({ bridgeFiles: ['server.py'] })
    expect((await service.start()).state).toBe('pairing')
    expect(venvCalls(item)).toEqual([])
    expect(item.logs.some((line) => line.includes('requirements.txt'))).toBe(true)
    await service.dispose()
  })
})

describe('o que não pode se perder', () => {
  const retrato = (dir: string): unknown => ({
    inode: statSync(dir).ino,
    files: readdirSync(dir, { recursive: true, withFileTypes: true })
      .map((entry) => join(entry.parentPath, entry.name))
      .sort()
      .map((path) => (statSync(path).isDirectory() ? [path, statSync(path).ino] : [path, readFileSync(path).toString('hex')])),
  })

  it.each([['refeito', OUTRA, null], ['igual', ATUAL, null], ...FALHAS.map((falha) => [`com falha em ${falha}`, OUTRA, falha] as const)] as const)('CA7: session/ fica intocada com o ambiente %s', async (_nome, antes, falha) => {
    const item = ambiente(antes)
    const session = join(item.root, 'session')
    mkdirSync(join(session, 'midia'), { recursive: true })
    writeFileSync(join(session, 'messages.db'), 'mensagens fictícias')
    writeFileSync(join(session, 'session.sqlite3'), Buffer.from([0, 1, 2, 255]))
    writeFileSync(join(session, 'midia', 'a.bin'), 'x')
    const before = retrato(session)
    item.control.falha = falha
    const service = item.service()
    const status = await service.start()
    expect(status.error).toBe(falha ? 'update-failed' : null)
    await service.dispose()
    expect(retrato(session)).toEqual(before)
  })

  it('CA8: fechado no meio da troca, o ambiente de antes volta; a sobra do venv.novo sai antes de refazer', async () => {
    const item = ambiente(ATUAL)
    renameSync(join(item.root, 'venv'), join(item.root, 'venv.antigo'))
    const service = item.service()
    await service.init()
    expect(service.status().state).toBe('stopped')
    expect(has(item, 'venv', 'ANTIGO')).toBe(true)
    expect(has(item, 'venv.antigo')).toBe(false)

    const outro = ambiente(OUTRA)
    outro.cofre(null, true)
    mkdirSync(join(outro.root, 'venv.novo'))
    writeFileSync(join(outro.root, 'venv.novo', 'SOBRA'), '')
    // Sobra ao ligar sem passar pela abertura: também sai antes de refazer.
    const segundo = outro.service()
    expect((await segundo.start()).state).toBe('pairing')
    expect(has(outro, 'venv', 'SOBRA')).toBe(false)
    expect(has(outro, 'venv', 'NOVO')).toBe(true)
    await segundo.dispose()

    // Na abertura com o ambiente em dia, as duas sobras saem.
    const terceiro = ambiente(ATUAL)
    mkdirSync(join(terceiro.root, 'venv.novo'))
    mkdirSync(join(terceiro.root, 'venv.antigo'))
    await terceiro.service().init()
    expect(has(terceiro, 'venv.novo') || has(terceiro, 'venv.antigo')).toBe(false)
    expect(has(terceiro, 'venv', 'ANTIGO')).toBe(true)
  })

  const real = ['/opt/homebrew/bin/python3', '/usr/local/bin/python3'].find((path) => existsSync(path))
  it.skipIf(!real)('CA9: um ambiente de verdade funciona depois de renomeado', () => {
    const item = ambiente(null)
    const novo = join(item.root, 'venv.novo')
    const env = pythonEnv(process.env)
    execFileSync(real ?? '', ['-I', '-m', 'venv', '--without-pip', novo], { env })
    renameSync(novo, join(item.root, 'venv'))
    const prefix = execFileSync(join(item.root, 'venv', 'bin', 'python'), ['-I', '-c', 'import sys; print(sys.prefix)'], { env, encoding: 'utf8' }).trim()
    expect(prefix.endsWith('/venv')).toBe(true)
    expect(realpathSync(prefix)).toBe(realpathSync(join(item.root, 'venv')))
  })

  it('CA13: "Remover" leva também o venv.novo e o venv.antigo', async () => {
    const item = ambiente(ATUAL)
    mkdirSync(join(item.root, 'venv.novo'))
    mkdirSync(join(item.root, 'venv.antigo'))
    await item.service().remove()
    expect(['venv', 'venv.novo', 'venv.antigo'].filter((name) => has(item, name))).toEqual([])
  })
})

describe('serviço antigo rodando', () => {
  it('CA12: com outra lista, o token não vai a ele e o ambiente é refeito; com a mesma, é reencontrado', async () => {
    const auths: string[] = []
    const server = createServer((req, res) => {
      auths.push(req.headers.authorization ?? '')
      res.writeHead(200, { 'Content-Type': req.url === '/events' ? 'text/event-stream' : 'application/json' })
      if (req.url === '/events') return void res.write(': ping\n\n')
      res.end(JSON.stringify(req.headers.authorization === `Bearer ${TOKEN}` ? { version: '0.1.0', state: 'disconnected', me: null, id: INSTANCE } : { id: INSTANCE }))
    })
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
    const address = server.address()
    const port = typeof address === 'object' && address ? address.port : 0
    try {
      const antigo = ambiente(OUTRA)
      antigo.cofre(port, true)
      const service = antigo.service()
      await service.init()
      expect(auths.filter((auth) => auth !== '')).toEqual([])
      expect(service.status().state).toBe('pairing')
      expect(pipCalls(antigo)).toHaveLength(1)
      expect(antigo.spawned).toHaveLength(1)
      await service.dispose()

      const igual = ambiente(ATUAL)
      igual.cofre(port, true)
      const mesmo = igual.service()
      await mesmo.init()
      expect(mesmo.status().state).toBe('disconnected')
      expect(auths).toContain(`Bearer ${TOKEN}`)
      expect(igual.spawned).toHaveLength(0)
      await mesmo.dispose()
    } finally {
      server.closeAllConnections()
      server.close()
    }
  })
})

describe('biblioteca fixada', () => {
  it('CA14: o neonize-fixado.json diz a versão do requirements.txt', () => {
    const dir = resolve(__dirname, '../../../services/whatsapp-bridge')
    const fixado = JSON.parse(readFileSync(join(dir, 'neonize-fixado.json'), 'utf8')) as { versao: string }
    expect(/^neonize==(\S+)/m.exec(readFileSync(join(dir, 'requirements.txt'), 'utf8'))?.[1]).toBe(fixado.versao)
  })
})
