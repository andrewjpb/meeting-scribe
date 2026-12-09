// Adendo do contrato 200: a conferência da etapa 5 dos gates (scripts/check-smoke.mjs). Cada caso monta uma pasta de smoke
// de mentira (report.json e PNGs vazios) e o script tem de reprovar ou aprovar; nenhum smoke de verdade roda aqui.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

const SCRIPT = resolve(__dirname, '../scripts/check-smoke.mjs')
const dirs: string[] = []

function smokeDir(report: unknown, pngs: number, when = new Date()): string {
  const dir = mkdtempSync(join(tmpdir(), 'check-smoke-'))
  dirs.push(dir)
  if (report !== null) {
    const path = join(dir, 'report.json')
    writeFileSync(path, JSON.stringify(report))
    utimesSync(path, when, when)
  }
  for (let index = 0; index < pngs; index++) writeFileSync(join(dir, `tela-${index}.png`), '')
  return dir
}

function check(dir: string, startedAt: number): { status: number; out: string } {
  const run = spawnSync(process.execPath, [SCRIPT, dir, String(startedAt)], { encoding: 'utf8' })
  return { status: run.status ?? -1, out: `${run.stdout}${run.stderr}` }
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe('check-smoke.mjs', () => {
  const started = Date.now() - 60_000
  const report = (extra: Record<string, unknown> = {}): Record<string, unknown> => ({ generatedAt: new Date().toISOString(), expectedShots: 3, navigation: { home: { ok: true, detail: '' } }, ...extra })

  it('reprova sem report.json', () => {
    const result = check(smokeDir(null, 3), started)
    expect(result.status).not.toBe(0)
    expect(result.out).toContain('smoke sem report.json desta execução')
  })

  it('reprova o report.json de uma execução anterior', () => {
    const old = new Date(started - 3_600_000)
    const result = check(smokeDir(report({ generatedAt: old.toISOString() }), 3, old), started)
    expect(result.status).not.toBe(0)
    expect(result.out).toContain('smoke sem report.json desta execução')
  })

  it('reprova e lista os checks com "ok": false', () => {
    const result = check(smokeDir(report({ anexos: { campo: { ok: true, detail: '' }, limites: { ok: false, detail: '{}' } }, lock: { recusados: { ok: false, detail: '' } } }), 3), started)
    expect(result.status).not.toBe(0)
    expect(result.out).toContain('anexos.limites')
    expect(result.out).toContain('lock.recusados')
    expect(result.out).not.toContain('anexos.campo')
  })

  it('reprova quando os PNGs não batem com o esperado e mostra os dois números', () => {
    const result = check(smokeDir(report(), 2), started)
    expect(result.status).not.toBe(0)
    expect(result.out).toContain('2 PNGs')
    expect(result.out).toContain('esperado é 3')
  })

  it('reprova o report.json sem o total esperado', () => {
    const result = check(smokeDir(report({ expectedShots: undefined }), 3), started)
    expect(result.status).not.toBe(0)
    expect(result.out).toContain('3 PNGs')
  })

  it('aprova o report.json desta execução, sem falha e com os PNGs esperados', () => {
    const result = check(smokeDir(report(), 3), started)
    expect(result.status).toBe(0)
    expect(result.out).toContain('smoke conferido')
  })
})
