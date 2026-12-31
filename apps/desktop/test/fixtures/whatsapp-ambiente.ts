// Contrato 255: uma instalação do WhatsApp de mentira numa pasta temporária, para os testes do ambiente refeito, da saída e
// do serviço duplicado. O `python` e o `pip` são um `exec` substituto que só cria as pastas (nada é baixado), e o serviço é
// um processo do Node criado pelo próprio teste. Nenhum processo do Mac é listado.
import { spawn as spawnChild, type ChildProcess } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { createVault } from '../../src/main/accounts/vault'
import { memorySafeStorage } from '../../src/main/secrets'
import type { Exec } from '../../src/main/whatsapp/install'
import type { SpawnBridge } from '../../src/main/whatsapp/process'
import { createWhatsAppService, type WhatsAppServiceDeps } from '../../src/main/whatsapp/service'
import type { WhatsAppStatus } from '../../src/shared/whatsapp'

export const TOKEN = '0123456789abcdef'.repeat(4)
export const INSTANCE = 'a1b2c3d4'.repeat(4)
export const LISTA = 'pacote-um==1.2.3 \\\n    --hash=sha256:00\npacote-dois==4.5 \\\n    --hash=sha256:11\n'
export const sha256 = (text: string): string => createHash('sha256').update(text).digest('hex')

/** O serviço do teste: diz a porta (depois de `ATRASO`), responde o `/health` como o `server.py` e fica no ar. */
const SERVICO = `
const { createServer } = require('node:http')
const { readFileSync } = require('node:fs')
const args = process.argv.slice(1)
const value = (name) => args[args.indexOf(name) + 1]
const token = readFileSync(value('--token-file'), 'utf8').trim()
const id = value('--instance-id')
const server = createServer((req, res) => {
  const known = req.headers.authorization === 'Bearer ' + token
  if (req.url === '/events') { res.writeHead(200, { 'Content-Type': 'text/event-stream' }); res.write(': ping\\n\\n'); return }
  res.writeHead(known || req.url === '/health' ? 200 : 401, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify(known ? { version: '0.1.0', state: 'pairing', me: null, id, pid: process.pid } : { id }))
})
server.listen(0, '127.0.0.1', () => setTimeout(() => console.log(JSON.stringify({ event: 'ready', port: server.address().port })), Number(process.env.ATRASO ?? 0)))
process.stdin.on('end', () => process.exit(0)).resume()
`

export type Falha = 'venv' | 'pip' | 'conferencia' | 'troca'

export interface Chamada {
  file: string
  args: readonly string[]
}

export interface Ambiente {
  root: string
  source: string
  safe: ReturnType<typeof memorySafeStorage>
  calls: Chamada[]
  spawned: ChildProcess[]
  statuses: WhatsAppStatus[]
  logs: string[]
  /** Muda entre uma tentativa e outra. */
  control: { falha: Falha | null; python: string; duranteOPip: (() => Promise<void>) | null; atrasoMs: number }
  exec: Exec
  spawn: SpawnBridge
  service(extra?: Partial<WhatsAppServiceDeps>): ReturnType<typeof createWhatsAppService>
  /** O cofre com a porta e o "ligado" da execução anterior. */
  cofre(port: number | null, on: boolean): void
  lerCofre(): { token: string; port: number | null; on: boolean } | null
  limpar(): void
}

/** `marca`: o conteúdo do `installed.json`; `null` deixa sem instalação. */
export function criarAmbiente(marca: Record<string, unknown> | null): Ambiente {
  const base = mkdtempSync(join(tmpdir(), 'scribe-wa-ambiente-'))
  const root = join(base, 'whatsapp')
  const source = join(base, 'app')
  mkdirSync(root)
  mkdirSync(source)
  writeFileSync(join(source, 'requirements.txt'), LISTA)
  writeFileSync(join(source, 'server.py'), '')
  const python = join(base, 'python3')
  writeFileSync(python, '')
  if (marca) {
    mkdirSync(join(root, 'venv', 'bin'), { recursive: true })
    writeFileSync(join(root, 'venv', 'bin', 'python'), '')
    writeFileSync(join(root, 'venv', 'ANTIGO'), 'o de antes')
    writeFileSync(join(root, 'installed.json'), `${JSON.stringify(marca)}\n`)
  }
  const safe = memorySafeStorage()
  const vault = createVault(join(root, 'service.bin'), safe, (raw) => raw as { token: string; port: number | null; on: boolean })
  const calls: Chamada[] = []
  const spawned: ChildProcess[] = []
  const statuses: WhatsAppStatus[] = []
  const logs: string[] = []
  const control: Ambiente['control'] = { falha: null, python: '3.12.4', duranteOPip: null, atrasoMs: 0 }
  const no = { ok: false, stderr: '' } as const
  const yes = { ok: true, stdout: '' } as const
  const exec: Exec = async (file, args) => {
    calls.push({ file, args })
    if (args.some((arg) => arg.includes('sys.version_info'))) return { ok: true, stdout: `${control.python}\n` }
    if (args.includes('venv')) {
      const venv = args.at(-1) ?? ''
      mkdirSync(join(venv, 'bin'), { recursive: true })
      if (control.falha === 'venv') return no
      writeFileSync(join(venv, 'bin', 'python'), '')
      writeFileSync(join(venv, 'NOVO'), 'o refeito')
      return yes
    }
    if (args.includes('pip')) {
      await control.duranteOPip?.()
      return control.falha === 'pip' ? no : yes
    }
    if (args.some((arg) => arg.includes('importlib.metadata'))) {
      if (control.falha === 'conferencia') return no
      // Sem `venv.novo`, o segundo `rename` falha.
      if (control.falha === 'troca') rmSync(dirname(dirname(file)), { recursive: true })
      return yes
    }
    return no
  }
  const spawn: SpawnBridge = (_python, args) => {
    const child = spawnChild(process.execPath, ['-e', SERVICO, '--', ...args.slice(1)], { env: { ATRASO: String(control.atrasoMs) }, stdio: ['pipe', 'pipe', 'pipe'] })
    spawned.push(child)
    return child
  }
  return {
    root,
    source,
    safe,
    calls,
    spawned,
    statuses,
    logs,
    control,
    exec,
    spawn,
    service: (extra = {}) =>
      createWhatsAppService({
        root,
        bridgeSource: source,
        bridgeFiles: ['requirements.txt', 'server.py'],
        backend: 'fake',
        index: { kind: 'pypi' },
        pythonCandidates: [python],
        exec,
        spawn,
        listProcesses: () => Promise.resolve([]),
        safeStorage: safe,
        baseEnv: {},
        draft: () => Promise.resolve({ ok: false, error: 'failed' }),
        meeting: () => Promise.resolve(null),
        onStatus: (status) => statuses.push(status),
        onMessage: () => undefined,
        log: (message) => logs.push(message),
        ...extra,
      }),
    cofre: (port, on) => vault.write({ token: TOKEN, port, on, instanceId: INSTANCE } as never),
    lerCofre: () => createVault(join(root, 'service.bin'), safe, (raw) => raw as { token: string; port: number | null; on: boolean }).read(),
    limpar: () => {
      for (const child of spawned) child.kill('SIGKILL')
      if (!basename(base).startsWith('scribe-wa-ambiente-')) throw new Error('pasta inesperada')
      rmSync(base, { recursive: true, force: true })
    },
  }
}
