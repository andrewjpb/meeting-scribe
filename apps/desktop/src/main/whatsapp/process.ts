// O serviço como processo filho do app (contrato 24, CA2): `venv/bin/python -I bridge/server.py`, com o
// ambiente mínimo, o stdin num cano (o app morreu, o cano fecha e o serviço sai) e a primeira linha do stdout
// dizendo a porta. "Desligar" e a saída do app mandam SIGTERM e, se não sair em 3 s, SIGKILL. O fim do stderr do serviço
// fica na memória, para explicar uma falha ao subir, e (contrato 179) vai para `userData/whatsapp/bridge.log` quando o
// processo sai, com a data e o código de saída; o arquivo fica em até 200 KB (corta o início). O serviço já não loga
// segredo nem texto de mensagem, o cabeçalho escrito aqui só tem a data e o código, e as sequências de 8 ou mais dígitos
// do stderr saem mascaradas.
import { spawn, type ChildProcess } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pythonEnv, venvPython, WHATSAPP_PATHS, type Exec } from './install'

export const BRIDGE_READY_TIMEOUT_MS = 30_000
const KILL_AFTER_MS = 3_000
export const BRIDGE_STDERR_TAIL = 4000
export const BRIDGE_LOG_MAX_BYTES = 200 * 1024

const pad = (value: number): string => String(value).padStart(2, '0')

/** `AAAA-MM-DDTHH:MM:SS` no horário local. */
export function logStamp(at: Date): string {
  return `${String(at.getFullYear())}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}T${pad(at.getHours())}:${pad(at.getMinutes())}:${pad(at.getSeconds())}`
}

/** Contrato 179: toda sequência de 8 ou mais dígitos (números de telefone nos JIDs do whatsmeow) vira `…`. */
export const maskDigits = (text: string): string => text.replace(/\d{8,}/g, '…')

/**
 * Contrato 179: o `bridge.log` com a entrada nova no fim (`[data] saída <código>` e o fim do stderr, com os números
 * mascarados antes do corte, para nenhum pedaço de número sobrar no começo). Passando de `maxBytes`, corta o início, a
 * partir da primeira linha inteira que couber.
 */
export function appendBridgeLog(existing: string, exit: number | string | null, stderrTail: string, at: Date, maxBytes = BRIDGE_LOG_MAX_BYTES): string {
  const tail = maskDigits(stderrTail).slice(-BRIDGE_STDERR_TAIL)
  const entry = `[${logStamp(at)}] saída ${String(exit ?? '?')}\n${tail}${tail === '' || tail.endsWith('\n') ? '' : '\n'}`
  const whole = Buffer.from(existing + entry, 'utf8')
  if (whole.length <= maxBytes) return whole.toString('utf8')
  const cut = whole.subarray(whole.length - maxBytes)
  const line = cut.indexOf(0x0a)
  return (line === -1 ? cut : cut.subarray(line + 1)).toString('utf8')
}

function writeBridgeLog(file: string, exit: number | string | null, stderrTail: string, log?: (message: string) => void): void {
  let existing = ''
  try {
    existing = readFileSync(file, 'utf8')
  } catch {
    // Primeira saída: o arquivo ainda não existe.
  }
  try {
    writeFileSync(file, appendBridgeLog(existing, exit, stderrTail, new Date()), { mode: 0o600 })
  } catch {
    log?.('[whatsapp] não deu para gravar o bridge.log')
  }
}

export type BridgeBackend = 'neonize' | 'fake'

export interface BridgeProcess {
  readonly port: number
  readonly pid: number | undefined
  /** Termina quando o processo sai. */
  readonly exited: Promise<number | null>
  stop(): Promise<void>
}

export type StartResult = { ok: true; process: BridgeProcess } | { ok: false; error: 'libmagic' | 'start-failed' }

export type SpawnBridge = (python: string, args: readonly string[], env: NodeJS.ProcessEnv) => ChildProcess

export const nodeSpawnBridge: SpawnBridge = (python, args, env) => spawn(python, [...args], { env, stdio: ['pipe', 'pipe', 'pipe'], detached: false })

export interface StartOptions {
  root: string
  bridgeDir: string
  tokenFile: string
  /** Id aleatório da instalação: o `/health` sem token responde com ele. */
  instanceId: string
  backend: BridgeBackend
  baseEnv: NodeJS.ProcessEnv
  spawn?: SpawnBridge
  timeoutMs?: number
  log?: (message: string) => void
}

export function startBridge(options: StartOptions): Promise<StartResult> {
  const args = ['-I', join(options.bridgeDir, 'server.py'), '--data-dir', join(options.root, WHATSAPP_PATHS.session), '--token-file', options.tokenFile, '--backend', options.backend, '--instance-id', options.instanceId]
  const child = (options.spawn ?? nodeSpawnBridge)(venvPython(options.root), args, pythonEnv(options.baseEnv))
  const exited = new Promise<number | null>((resolve) => {
    child.once('exit', (code) => resolve(code))
    child.once('error', () => resolve(null))
  })
  let stderrTail = ''
  child.stderr?.on('data', (chunk: Buffer) => {
    stderrTail = (stderrTail + chunk.toString('utf8')).slice(-BRIDGE_STDERR_TAIL)
  })
  // Contrato 179: no `close` (depois do `exit`, com o stderr lido até o fim), o fim dele vai para o `bridge.log`.
  child.once('close', (code: number | null, signal: NodeJS.Signals | null) => {
    writeBridgeLog(join(options.root, WHATSAPP_PATHS.log), code ?? signal, stderrTail, options.log)
  })
  child.stdin?.on('error', () => undefined)

  const stop = async (): Promise<void> => {
    if (child.exitCode !== null || child.signalCode !== null) return
    child.kill('SIGTERM')
    const timer = setTimeout(() => child.kill('SIGKILL'), KILL_AFTER_MS)
    await exited
    clearTimeout(timer)
  }

  return new Promise((resolve) => {
    let settled = false
    let stdout = ''
    const done = (result: StartResult): void => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (!result.ok) void stop()
      resolve(result)
    }
    const timer = setTimeout(() => {
      options.log?.('[whatsapp] o serviço não disse a porta a tempo')
      done({ ok: false, error: 'start-failed' })
    }, options.timeoutMs ?? BRIDGE_READY_TIMEOUT_MS)
    child.stdout?.setEncoding('utf8')
    child.stdout?.on('data', (chunk: string) => {
      if (settled) return
      stdout += chunk
      const end = stdout.indexOf('\n')
      if (end === -1) {
        if (stdout.length > 4000) done({ ok: false, error: 'start-failed' })
        return
      }
      let line: unknown
      try {
        line = JSON.parse(stdout.slice(0, end))
      } catch {
        done({ ok: false, error: 'start-failed' })
        return
      }
      const event = line as { event?: unknown; port?: unknown; error?: unknown }
      if (event.event === 'ready' && typeof event.port === 'number' && Number.isInteger(event.port) && event.port > 0 && event.port < 65_536) {
        const port = event.port
        done({ ok: true, process: { port, pid: child.pid, exited, stop } })
        return
      }
      done({ ok: false, error: event.event === 'error' && event.error === 'libmagic' ? 'libmagic' : 'start-failed' })
    })
    void exited.then((code) => {
      if (settled) return
      options.log?.(`[whatsapp] o serviço saiu ao subir (código ${String(code)})`)
      done({ ok: false, error: /libmagic/i.test(stderrTail) ? 'libmagic' : 'start-failed' })
    })
  })
}

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

/**
 * Para um serviço reencontrado (sobrou de uma execução anterior do app): só se o comando do PID for o `server.py`
 * desta instalação (`ps`), SIGTERM e, se não sair em 3 s, SIGKILL. Qualquer outro processo fica em paz.
 */
export async function killBridgePid(pid: number, serverPath: string, exec: Exec, waitMs = KILL_AFTER_MS): Promise<boolean> {
  if (!Number.isInteger(pid) || pid <= 1 || pid === process.pid) return false
  const found = await exec('/bin/ps', ['-p', String(pid), '-o', 'command='], { timeoutMs: 5000, env: { PATH: '/bin:/usr/bin' } })
  if (!found.ok || !found.stdout.includes(serverPath)) return false
  try {
    process.kill(pid, 'SIGTERM')
  } catch {
    return false
  }
  const deadline = Date.now() + waitMs
  while (Date.now() < deadline) {
    if (!alive(pid)) return true
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  try {
    process.kill(pid, 'SIGKILL')
  } catch {
    // Saiu entre a conferência e o sinal.
  }
  return true
}
