// Contrato 183, CA7 (D4): as classes da grade do renderer ficam escritas por extenso em `grade.ts`, para o Tailwind 4
// achar todas no texto do arquivo (a posição não pode ir em estilo inline por causa da CSP).
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const FONTE = readFileSync(resolve(__dirname, '../src/renderer/src/features/boards/grade.ts'), 'utf8')

describe('grade.ts do renderer', () => {
  it('tem as classes literais das pontas e a classe da grade', () => {
    for (const classe of ['col-start-1', 'col-start-12', 'col-span-3', 'col-span-12', 'row-start-1', 'row-start-64', 'row-span-1', 'row-span-4'])
      expect(FONTE).toContain(`'${classe}'`)
    expect(FONTE).toContain("'grid grid-cols-12 auto-rows-[120px] gap-4'")
  })
})
