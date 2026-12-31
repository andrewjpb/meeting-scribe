// Contrato 254: o aviso de 60 dias da biblioteca do WhatsApp (scripts/idade-biblioteca.mjs) e a chamada dele no release.sh.
// O script roda sempre com `--hoje`, para o resultado não depender do dia; o release.sh nunca é executado aqui.
import { execFileSync } from 'node:child_process'
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

const SCRIPT = resolve(__dirname, '../scripts/idade-biblioteca.mjs')
const RELEASE = resolve(__dirname, '../scripts/release.sh')
const FIXADO = resolve(__dirname, '../../../services/whatsapp-bridge/neonize-fixado.json')
const AVISO_61 = 'A biblioteca do WhatsApp tem 61 dias: confira se há versão nova antes de publicar.\n'
const AVISO_ARQUIVO = 'Não deu para conferir a idade da biblioteca do WhatsApp: confira neonize-fixado.json.\n'
const dirs: string[] = []

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'idade-biblioteca-'))
  dirs.push(dir)
  return dir
}

function arquivo(texto: string): string {
  const path = join(tempDir(), 'neonize-fixado.json')
  writeFileSync(path, texto)
  return path
}

const publicada = (publicadaEm: string): string => arquivo(JSON.stringify({ pacote: 'neonize', versao: '0.15.0', publicadaEm }))

/** O stdout do script; o `execFileSync` lança se o código de saída não for 0. */
function idade(hoje: string, path: string, tz?: string): string {
  return execFileSync(process.execPath, [SCRIPT, '--hoje', hoje, '--arquivo', path], { encoding: 'utf8', env: { ...process.env, ...(tz ? { TZ: tz } : {}) } })
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe('idade-biblioteca.mjs', () => {
  it('CA1: avisa com 61 dias', () => {
    expect(idade('2027-02-24', publicada('2026-12-25'))).toBe(AVISO_61)
  })

  it('CA2: não diz nada com 60 dias', () => {
    expect(idade('2027-02-23', publicada('2026-12-25'))).toBe('')
  })

  it.each(['2026-12-31', '2026-12-01'])('CA3: não diz nada com a biblioteca nova ou a data no futuro (%s)', (hoje) => {
    expect(idade(hoje, publicada('2026-12-25'))).toBe('')
  })

  it.each([
    ['inexistente', () => join(tempDir(), 'nao-existe.json')],
    ['com JSON inválido', () => arquivo('{ "publicadaEm": ')],
    ['sem publicadaEm', () => arquivo('{"pacote":"neonize","versao":"0.15.0"}')],
    ['com null no lugar do objeto', () => arquivo('null')],
    ['com publicadaEm "ontem"', () => publicada('ontem')],
    ['com publicadaEm "2026-02-31"', () => publicada('2026-02-31')]
  ])('CA4: pede para conferir o arquivo %s', (_caso, montar) => {
    expect(idade('2027-02-24', montar())).toBe(AVISO_ARQUIVO)
  })

  it.each(['America/Sao_Paulo', 'Pacific/Auckland'])('CA5: o fuso %s não muda a conta', (tz) => {
    const path = publicada('2026-12-25')
    expect(idade('2027-02-24', path, tz)).toBe(AVISO_61)
    expect(idade('2027-02-23', path, tz)).toBe('')
  })

  it('CA6: o arquivo do repositório tem as três chaves, e é ele que o script lê sem --arquivo', () => {
    expect(JSON.parse(readFileSync(FIXADO, 'utf8'))).toEqual({ pacote: 'neonize', versao: '0.15.0', publicadaEm: '2026-12-25' })
    expect(execFileSync(process.execPath, [SCRIPT, '--hoje', '2027-02-24'], { encoding: 'utf8' })).toBe(AVISO_61)
  })
})

describe('release.sh', () => {
  const linhas = readFileSync(RELEASE, 'utf8').trimEnd().split('\n')
  const chamada = linhas.findIndex((linha) => linha.includes('idade-biblioteca.mjs'))
  const gates = linhas.findIndex((linha) => linha.startsWith('bash ') && linha.includes('gates.sh'))
  const [primeira = -1, ultima = -1, ...outras] = linhas.flatMap((linha, index) => (linha.includes('echo "$AVISO_BIBLIOTECA" >&2') ? [index] : []))

  it('CA7: chama o script antes dos gates e imprime o aviso antes deles e no fim', () => {
    expect(chamada).toBeGreaterThan(-1)
    expect(linhas[chamada]).toContain('|| true')
    expect(outras).toEqual([])
    expect(primeira).toBeGreaterThan(chamada)
    expect(primeira).toBeLessThan(gates)
    expect(ultima).toBe(linhas.length - 1)
    execFileSync('bash', ['-n', RELEASE])
  })

  it.each([
    ['com aviso', 'echo aviso', 'aviso\nfim\naviso\n'],
    ['sem aviso', 'exit 0', 'fim\n'],
    ['com o node falhando', 'exit 7', 'fim\n']
  ])('CA7: as linhas do aviso não derrubam o release.sh %s', (_caso, corpo, esperado) => {
    const dir = tempDir()
    writeFileSync(join(dir, 'node'), `#!/bin/bash\n${corpo}\n`)
    chmodSync(join(dir, 'node'), 0o755)
    const trecho = ['set -euo pipefail', 'exec 2>&1', 'DESKTOP=/nao-existe', linhas[chamada], linhas[primeira], 'echo fim', linhas[ultima]].join('\n')
    expect(execFileSync('bash', ['-c', trecho], { encoding: 'utf8', env: { ...process.env, PATH: `${dir}:${process.env['PATH'] ?? ''}` } })).toBe(esperado)
  })
})
