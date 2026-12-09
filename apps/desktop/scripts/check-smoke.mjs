// Etapa 5 dos gates (adendo do contrato 200): o smoke só passa com o `report.json` desta execução, sem nenhum check com
// `"ok": false` e com o número de PNGs que o próprio smoke declara (`expectedShots`). Um smoke morto no meio (20 PNGs, sem
// relatório) não pode terminar com "gates ok".
// Uso: node check-smoke.mjs <pasta do smoke> <início da etapa em ms desde 1970>
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import process from 'node:process'

/** Os caminhos dos objetos com `ok: false` no relatório (`recording.start`, `anexos.campo`…). */
function failedChecks(value, path, found) {
  if (Array.isArray(value)) value.forEach((item, index) => failedChecks(item, `${path}[${index}]`, found))
  else if (value && typeof value === 'object') {
    if (value.ok === false) found.push(path || '(raiz)')
    for (const [key, item] of Object.entries(value)) failedChecks(item, path ? `${path}.${key}` : key, found)
  }
  return found
}

/** Confere a pasta do smoke; devolve as linhas do erro (vazia: passou). */
function checkSmoke(outDir, startedAtMs) {
  const reportPath = join(outDir, 'report.json')
  let report
  try {
    const info = statSync(reportPath)
    report = JSON.parse(readFileSync(reportPath, 'utf8'))
    const generated = Date.parse(report?.generatedAt ?? '')
    if (!(info.mtimeMs >= startedAtMs) || !(generated >= startedAtMs)) report = null
  } catch {
    report = null
  }
  if (!report) return ['smoke sem report.json desta execução']
  const failed = failedChecks(report, '', [])
  if (failed.length) return [`smoke com ${failed.length} check(s) com "ok": false:`, ...failed.map((name) => `  - ${name}`)]
  const pngs = readdirSync(outDir).filter((name) => name.endsWith('.png')).length
  const expected = report.expectedShots
  if (typeof expected !== 'number' || pngs !== expected) return [`smoke com ${pngs} PNGs, o esperado é ${typeof expected === 'number' ? expected : '(não declarado no report.json)'}`]
  return []
}

const [outDir, started] = process.argv.slice(2)
const errors = checkSmoke(outDir ?? '', Number(started))
if (errors.length) {
  for (const line of errors) console.error(line)
  process.exit(1)
}
console.log('smoke conferido: report.json desta execução, nenhum check com "ok": false, PNGs iguais ao esperado')
