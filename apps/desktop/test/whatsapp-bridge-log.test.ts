// Contrato 179: o fim do stderr do serviço do WhatsApp vai para `userData/whatsapp/bridge.log` quando o processo sai.
import { spawn as spawnChild } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { appendBridgeLog, BRIDGE_LOG_MAX_BYTES, logStamp, maskDigits, startBridge } from '../src/main/whatsapp/process'

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

const AT = new Date(2026, 10, 28, 19, 5, 7)
const HEADER = /^\[\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\] saída \S+$/

describe('bridge.log (contrato 179)', () => {
  it('a entrada tem a data, o código e os últimos 4000 caracteres do stderr', () => {
    const stderr = `${'a'.repeat(1000)}${'b'.repeat(4000)}`
    const log = appendBridgeLog('', 1, stderr, AT)
    const [header, ...rest] = log.split('\n')
    expect(header).toBe(`[${logStamp(AT)}] saída 1`)
    expect(header).toBe('[2026-11-28T19:05:07] saída 1')
    expect(rest.join('\n')).toBe(`${'b'.repeat(4000)}\n`)
    // A entrada seguinte vem depois da anterior.
    const next = appendBridgeLog(log, 'SIGKILL', 'Traceback\n', AT)
    expect(next.startsWith(log)).toBe(true)
    expect(next.slice(log.length)).toBe('[2026-11-28T19:05:07] saída SIGKILL\nTraceback\n')
  })

  it('os números do stderr saem mascarados (8 ou mais dígitos)', () => {
    expect(maskDigits('paired 5511999998888@s.whatsapp.net')).toBe('paired …@s.whatsapp.net')
    expect(maskDigits('porta 61474, pid 1234567, 12345678')).toBe('porta 61474, pid 1234567, …')
    const log = appendBridgeLog('', 0, '19:21:22.501 [whatsmeow.Client INFO] - paired 5511999998888@s.whatsapp.net\n', AT)
    expect(log).toBe('[2026-11-28T19:05:07] saída 0\n19:21:22.501 [whatsmeow.Client INFO] - paired …@s.whatsapp.net\n')
    // O corte dos 4000 caracteres vem depois da máscara: nenhum pedaço de número sobra no começo.
    const cut = appendBridgeLog('', 1, `5511999998888${'y'.repeat(3995)}`, AT)
    expect(cut.split('\n')[1]).toBe(`…${'y'.repeat(3995)}`)
  })

  it('passando de 200 KB, corta o início e começa numa linha inteira', () => {
    const old = Array.from({ length: 4000 }, (_, index) => `linha antiga ${String(index).padStart(5, '0')} ${'x'.repeat(40)}`).join('\n') + '\n'
    expect(Buffer.byteLength(old)).toBeGreaterThan(BRIDGE_LOG_MAX_BYTES)
    const log = appendBridgeLog(old, 1, 'z'.repeat(5000), AT)
    expect(Buffer.byteLength(log)).toBeLessThanOrEqual(BRIDGE_LOG_MAX_BYTES)
    expect(Buffer.byteLength(log)).toBeGreaterThan(BRIDGE_LOG_MAX_BYTES - 200)
    expect(log.startsWith('linha antiga ')).toBe(true)
    expect(log.endsWith(`[2026-11-28T19:05:07] saída 1\n${'z'.repeat(4000)}\n`)).toBe(true)
    expect(log).not.toContain('linha antiga 00000')
  })

  it('o processo que sai com código 1 deixa a entrada no arquivo, e o cabeçalho não leva segredo', async () => {
    const root = mkdtempSync(join(tmpdir(), 'bridge-log-'))
    dirs.push(root)
    writeFileSync(join(root, 'bridge.log'), 'x'.repeat(BRIDGE_LOG_MAX_BYTES - 10) + '\n', { mode: 0o600 })
    // 5 KB no stderr e saída 1 antes de dizer a porta.
    const script = "process.stderr.write('e'.repeat(1024) + 'f'.repeat(4096)); process.exit(1)"
    const result = await startBridge({
      root,
      bridgeDir: root,
      tokenFile: join(root, 'token'),
      instanceId: 'id',
      backend: 'fake',
      baseEnv: {},
      spawn: () => spawnChild(process.execPath, ['-e', script], { stdio: ['pipe', 'pipe', 'pipe'] }),
    })
    expect(result).toEqual({ ok: false, error: 'start-failed' })
    const file = join(root, 'bridge.log')
    // O `close` vem logo depois do `exit`.
    for (let attempt = 0; attempt < 50 && !readFileSync(file, 'utf8').includes('saída'); attempt += 1) await new Promise((done) => setTimeout(done, 20))
    const log = readFileSync(file, 'utf8')
    expect(Buffer.byteLength(log)).toBeLessThanOrEqual(BRIDGE_LOG_MAX_BYTES)
    const lines = log.split('\n')
    const headerAt = lines.findIndex((line) => line.includes('saída'))
    expect(lines[headerAt]).toMatch(HEADER)
    expect(lines[headerAt]).toMatch(/ saída 1$/)
    expect(lines[headerAt + 1]).toBe('f'.repeat(4000))
    // CA9: nas linhas que o main escreve, nada de QR, token ou telefone.
    const headers = lines.filter((line) => HEADER.test(line))
    expect(headers.filter((line) => /qr|token|phone/i.test(line))).toHaveLength(0)
    expect(statSync(file).mode & 0o077).toBe(0)
  })
})
