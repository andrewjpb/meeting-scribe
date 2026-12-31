// Contrato 179: o stderr do serviço do WhatsApp vai para `userData/whatsapp/bridge.log`. Contrato 255: linha a linha,
// enquanto o processo roda, entre o `[data] início` e o `[data] saída <código>`.
import { spawn as spawnChild, type ChildProcess } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BRIDGE_LOG_LINE_MAX, BRIDGE_LOG_MAX_BYTES, logStamp, maskDigits, openBridgeLog, startBridge, trimBridgeLog } from '../src/main/whatsapp/process'

const dirs: string[] = []
const children: ChildProcess[] = []
afterEach(() => {
  for (const child of children.splice(0)) child.kill('SIGKILL')
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

const tempDir = (): string => {
  const dir = mkdtempSync(join(tmpdir(), 'bridge-log-'))
  dirs.push(dir)
  return dir
}
const START = /^\[\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\] início$/
const EXIT = /^\[\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\] saída \S+$/

/** O serviço trocado por um processo do Node com este script. */
const start = (root: string, script: string) =>
  startBridge({
    root,
    bridgeDir: root,
    tokenFile: join(root, 'token'),
    instanceId: 'id',
    backend: 'fake',
    baseEnv: {},
    spawn: () => {
      const child = spawnChild(process.execPath, ['-e', script], { stdio: ['pipe', 'pipe', 'pipe'] })
      children.push(child)
      return child
    },
  })
const ended = (file: string): Promise<string> =>
  vi.waitFor(() => {
    const log = readFileSync(file, 'utf8')
    expect(log).toContain('] saída ')
    return log
  })

describe('bridge.log (contratos 179 e 255)', () => {
  it('a data é a do horário local', () => {
    expect(logStamp(new Date(2026, 10, 28, 19, 5, 7))).toBe('2026-11-28T19:05:07')
  })

  it('CA24: a linha está no arquivo com o processo ainda rodando', async () => {
    const root = tempDir()
    const file = join(root, 'bridge.log')
    const result = await start(root, `process.stderr.write('conectando\\n'); console.log(JSON.stringify({ event: 'ready', port: 4000 })); setInterval(() => {}, 1000)`)
    expect(result.ok).toBe(true)
    await vi.waitFor(() => expect(readFileSync(file, 'utf8').split('\n')).toContain('conectando'), { timeout: 1000 })
    expect(children[0]?.exitCode === null && children[0].signalCode === null).toBe(true)
    if (result.ok) await result.process.stop()
    expect((await ended(file)).split('\n').at(-2)).toMatch(/ saída SIGTERM$/)
  })

  it('CA25: um número partido entre dois pedaços sai mascarado, e o pedaço espera a linha', () => {
    expect(maskDigits('porta 61474, pid 1234567, 12345678')).toBe('porta 61474, pid 1234567, …')
    const file = join(tempDir(), 'bridge.log')
    const log = openBridgeLog(file)
    log.push(Buffer.from('paired 55119'))
    expect(readFileSync(file, 'utf8')).not.toContain('paired')
    log.push(Buffer.from('99998888@s.whatsapp.net\n'))
    const text = readFileSync(file, 'utf8')
    expect(text.split('\n')[1]).toBe('paired …@s.whatsapp.net')
    expect(text).not.toMatch(/\d{8}/)
    // Um acento partido entre dois pedaços também chega inteiro.
    const accent = Buffer.from('não conectou\n')
    log.push(accent.subarray(0, 2))
    log.push(accent.subarray(2))
    expect(readFileSync(file, 'utf8').split('\n')[2]).toBe('não conectou')
  })

  it('um pedaço de mais de 64 KB sem quebra de linha sai mascarado, sem partir o número do fim', () => {
    const file = join(tempDir(), 'bridge.log')
    const log = openBridgeLog(file)
    log.push(Buffer.from(`${'x'.repeat(BRIDGE_LOG_LINE_MAX)}55119`))
    expect(readFileSync(file, 'utf8').endsWith('x')).toBe(true)
    log.push(Buffer.from('99998888 fim'))
    log.end(0)
    const lines = readFileSync(file, 'utf8').split('\n')
    expect(lines[1]).toBe(`${'x'.repeat(BRIDGE_LOG_LINE_MAX)}… fim`)
    expect(lines[2]).toMatch(/ saída 0$/)
    // Só dígitos: nunca passam, nem com o pedaço enorme.
    const digits = join(tempDir(), 'bridge.log')
    const other = openBridgeLog(digits)
    other.push(Buffer.from('5'.repeat(BRIDGE_LOG_LINE_MAX + 1)))
    other.push(Buffer.from('5'.repeat(20)))
    other.end(0)
    expect(readFileSync(digits, 'utf8').split('\n')[1]).toBe('…')
  })

  it('CA26 e CA28: início, o stderr uma vez só, com o texto sem quebra no fim, e a saída por último', async () => {
    const root = tempDir()
    const result = await start(root, `process.stderr.write('primeira\\nsegunda\\nTraceback sem quebra'); process.exitCode = 1`)
    expect(result).toEqual({ ok: false, error: 'start-failed' })
    const file = join(root, 'bridge.log')
    const lines = (await ended(file)).split('\n')
    expect(lines).toEqual([expect.stringMatching(START), 'primeira', 'segunda', 'Traceback sem quebra', expect.stringMatching(EXIT), ''])
    expect(lines[4]).toMatch(/ saída 1$/)
    // CA9 do contrato 179: nas linhas que o main escreve, nada de QR, token ou telefone.
    expect(lines.filter((line) => START.test(line) || EXIT.test(line)).filter((line) => /qr|token|phone/i.test(line))).toEqual([])
    expect(statSync(file).mode & 0o777).toBe(0o600)
  })

  it('CA27: nunca passa de 200 KB, começa numa linha inteira, guarda a última linha e fica em 0600', () => {
    const file = join(tempDir(), 'bridge.log')
    // O arquivo de uma versão anterior, com outro modo.
    writeFileSync(file, 'linha antiga\n', { mode: 0o644 })
    const log = openBridgeLog(file)
    const line = (index: number): string => `linha ${String(index).padStart(5, '0')} ${'ç'.repeat(40)}`
    const total = Math.ceil((300 * 1024) / Buffer.byteLength(`${line(0)}\n`))
    let largest = 0
    for (let index = 0; index < total; index += 1) {
      log.push(Buffer.from(`${line(index)}\n`))
      largest = Math.max(largest, statSync(file).size)
    }
    expect(largest).toBeLessThanOrEqual(BRIDGE_LOG_MAX_BYTES)
    expect(largest).toBeGreaterThan(BRIDGE_LOG_MAX_BYTES - 200)
    const lines = readFileSync(file, 'utf8').split('\n')
    expect(lines[0]).toMatch(/^linha \d{5} ç{40}$/)
    expect(lines.at(-2)).toBe(line(total - 1))
    expect(statSync(file).mode & 0o777).toBe(0o600)
    // O corte que cai no começo de uma linha não perde essa linha.
    expect(trimBridgeLog(Buffer.from('aa\nbb\ncc\n'), 6).toString()).toBe('bb\ncc\n')
    expect(trimBridgeLog(Buffer.from('aa\nbb\ncc\n'), 5).toString()).toBe('cc\n')
  })

  it('sem conseguir gravar, avisa uma vez no log do app e segue', () => {
    const file = join(tempDir(), 'bridge.log')
    mkdirSync(file)
    const warnings: string[] = []
    const log = openBridgeLog(file, (message) => warnings.push(message))
    log.push(Buffer.from('linha\n'))
    log.end(0)
    expect(warnings).toEqual(['[whatsapp] não deu para gravar o bridge.log'])
  })
})
