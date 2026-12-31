// O serviço como processo filho do app (contrato 24, CA2): `venv/bin/python -I bridge/server.py`, com o
// ambiente mínimo, o stdin num cano (o app morreu, o cano fecha e o serviço sai) e a primeira linha do stdout
// dizendo a porta. "Desligar" e a saída do app mandam SIGTERM e, se não sair em 3 s, SIGKILL. O fim do stderr do serviço
// fica na memória, para explicar uma falha ao subir, e o stderr inteiro vai para `userData/whatsapp/bridge.log` (contrato
// 179) linha a linha, enquanto o serviço roda (contrato 255), entre `[data] início` e `[data] saída <código>`; o arquivo
// fica em até 200 KB (corta o início). O serviço já não loga segredo nem texto de mensagem, as linhas escritas aqui só têm
// a data e o código, e as sequências de 8 ou mais dígitos do stderr saem mascaradas.
//
// Contrato 255: `listBridgePids` acha os serviços desta instalação que sobraram de outra execução, para serem encerrados
// antes de um novo subir (dois com a mesma sessão derrubam um ao outro).
import { spawn, type ChildProcess } from 'node:child_process'
import { appendFileSync, chmodSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { StringDecoder } from 'node:string_decoder'
import { pythonEnv, venvPython, WHATSAPP_PATHS, type Exec } from './install'

export const BRIDGE_READY_TIMEOUT_MS = 30_000
const KILL_AFTER_MS = 3_000
export const BRIDGE_STDERR_TAIL = 4000
export const BRIDGE_LOG_MAX_BYTES = 200 * 1024
/** Contrato 255: um pedaço sem quebra de linha espera completar até aqui. */
export const BRIDGE_LOG_LINE_MAX = 64 * 1024

const pad = (value: number): string => String(value).padStart(2, '0')

/** `AAAA-MM-DDTHH:MM:SS` no horário local. */
export function logStamp(at: Date): string {
  return `${String(at.getFullYear())}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}T${pad(at.getHours())}:${pad(at.getMinutes())}:${pad(at.getSeconds())}`
}

/** Contrato 179: toda sequência de 8 ou mais dígitos (números de telefone nos JIDs do whatsmeow) vira `…`. */
export const maskDigits = (text: string): string => text.replace(/\d{8,}/g, '…')

/** O conteúdo em até `maxBytes`: corta o início, a partir da primeira linha inteira que couber. */
export function trimBridgeLog(content: Buffer, maxBytes = BRIDGE_LOG_MAX_BYTES): Buffer {
  if (content.length <= maxBytes) return content
  const from = content.length - maxBytes
  // O corte caiu bem no começo de uma linha: nada mais a tirar.
  if (content[from - 1] === 0x0a) return content.subarray(from)
  const line = content.indexOf(0x0a, from)
  return line === -1 ? content.subarray(from) : content.subarray(line + 1)
}

export interface BridgeLog {
  /** Um pedaço do stderr, como chegou: só as linhas completas vão para o arquivo. */
  push(chunk: Buffer): void
  /** O processo saiu: o que faltava do stderr e a linha da saída. */
  end(exit: number | string | null): void
}

/**
 * Contrato 255: o `bridge.log` por acréscimo. Uma linha só é gravada completa (mascarada), para nenhum número escapar
 * partido entre dois pedaços do stderr. Falha ao gravar só avisa no log do app, uma vez.
 */
export function openBridgeLog(file: string, log?: (message: string) => void): BridgeLog {
  const decoder = new StringDecoder('utf8')
  let pending = ''
  /** O último trecho gravado não terminou em quebra de linha (o pedaço passou de `BRIDGE_LOG_LINE_MAX`). */
  let midLine = false
  let warned = false
  const attempt = (task: () => void): void => {
    try {
      task()
    } catch {
      if (!warned) log?.('[whatsapp] não deu para gravar o bridge.log')
      warned = true
    }
  }
  const append = (text: string): void => {
    if (text === '') return
    midLine = !text.endsWith('\n')
    const entry = Buffer.from(text, 'utf8')
    attempt(() => {
      const size = statSync(file, { throwIfNoEntry: false })?.size ?? 0
      if (size + entry.length <= BRIDGE_LOG_MAX_BYTES) appendFileSync(file, entry, { mode: 0o600 })
      else writeFileSync(file, trimBridgeLog(Buffer.concat([size > 0 ? readFileSync(file) : Buffer.alloc(0), entry])), { mode: 0o600 })
    })
  }
  append(`[${logStamp(new Date())}] início\n`)
  attempt(() => chmodSync(file, 0o600))
  return {
    push(chunk) {
      pending += decoder.write(chunk)
      const end = pending.lastIndexOf('\n') + 1
      append(maskDigits(pending.slice(0, end)))
      pending = pending.slice(end)
      if (pending.length <= BRIDGE_LOG_LINE_MAX) return
      // Os dígitos do fim esperam o resto do número; a partir de 8, os seguintes já não mudam a máscara.
      const digits = /\d*$/.exec(pending)?.[0] ?? ''
      append(maskDigits(pending.slice(0, pending.length - digits.length)))
      pending = digits.slice(0, 8)
    },
    end(exit) {
      const rest = maskDigits(pending + decoder.end())
      pending = ''
      append(rest)
      append(`${midLine ? '\n' : ''}[${logStamp(new Date())}] saída ${String(exit ?? '?')}\n`)
    },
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
  const bridgeLog = openBridgeLog(join(options.root, WHATSAPP_PATHS.log), options.log)
  let stderrTail = ''
  child.stderr?.on('data', (chunk: Buffer) => {
    bridgeLog.push(chunk)
    stderrTail = (stderrTail + chunk.toString('utf8')).slice(-BRIDGE_STDERR_TAIL)
  })
  // Contrato 179: no `close` (depois do `exit`, com o stderr lido até o fim), a linha da saída vai para o `bridge.log`.
  child.once('close', (code: number | null, signal: NodeJS.Signals | null) => {
    bridgeLog.end(code ?? signal)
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

/** O ambiente do `ps`: sem o `LC_ALL`, os acentos do caminho saem estragados e a comparação falha. */
const PS_ENV: NodeJS.ProcessEnv = { PATH: '/bin:/usr/bin', LC_ALL: 'en_US.UTF-8' }

/**
 * Contrato 255: os PIDs dos serviços desta instalação (o `server.py` e a pasta `session` dela no comando), sem o do app.
 * Sem conseguir listar, nenhum.
 */
export async function listBridgePids(exec: Exec, serverPath: string, dataDir: string): Promise<number[]> {
  const listed = await exec('/bin/ps', ['-axww', '-o', 'pid=,command='], { timeoutMs: 5000, env: PS_ENV })
  if (!listed.ok) return []
  return listed.stdout.split('\n').flatMap((line) => {
    const [, digits, command = ''] = /^\s*(\d+)\s+(.*)$/.exec(line) ?? []
    const pid = Number(digits)
    // O espaço no fim: outra pasta de dados cujo nome só começa igual não é a desta instalação.
    const ours = command.includes(serverPath) && `${command} `.includes(` --data-dir ${dataDir} `)
    return ours && pid !== process.pid ? [pid] : []
  })
}

/**
 * Para um serviço reencontrado (sobrou de uma execução anterior do app): só se o comando do PID for o `server.py`
 * desta instalação (`ps`), SIGTERM e, se não sair em 3 s, SIGKILL. Qualquer outro processo fica em paz.
 */
export async function killBridgePid(pid: number, serverPath: string, exec: Exec, waitMs = KILL_AFTER_MS): Promise<boolean> {
  if (!Number.isInteger(pid) || pid <= 1 || pid === process.pid) return false
  const found = await exec('/bin/ps', ['-p', String(pid), '-o', 'command='], { timeoutMs: 5000, env: PS_ENV })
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
