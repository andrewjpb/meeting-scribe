// Grade dos boards no renderer (contrato 183, D4): a CSP (`style-src 'self'`) não deixa posição em estilo inline, então
// cada widget recebe classes literais destas tabelas. Elas ficam escritas por extenso para o Tailwind 4 achar todas no
// texto do arquivo; 64 linhas = 16 widgets × 4 de altura.
import { GRADE_LINHA_PX, type PosicaoWidget } from '@shared/boards'
import { dentroDaGrade } from '@shared/boards-grade'

export const GRADE_CLASSES = 'grid grid-cols-12 auto-rows-[120px] gap-4'

/** Pela coluna 0..11. */
export const COL_START: readonly string[] = [
  'col-start-1', 'col-start-2', 'col-start-3', 'col-start-4', 'col-start-5', 'col-start-6',
  'col-start-7', 'col-start-8', 'col-start-9', 'col-start-10', 'col-start-11', 'col-start-12',
]

/** Pela largura 3..12. */
export const COL_SPAN: Readonly<Record<number, string>> = {
  3: 'col-span-3', 4: 'col-span-4', 5: 'col-span-5', 6: 'col-span-6', 7: 'col-span-7',
  8: 'col-span-8', 9: 'col-span-9', 10: 'col-span-10', 11: 'col-span-11', 12: 'col-span-12',
}

/** Pela linha 0..63. */
export const ROW_START: readonly string[] = [
  'row-start-1', 'row-start-2', 'row-start-3', 'row-start-4', 'row-start-5', 'row-start-6', 'row-start-7', 'row-start-8',
  'row-start-9', 'row-start-10', 'row-start-11', 'row-start-12', 'row-start-13', 'row-start-14', 'row-start-15', 'row-start-16',
  'row-start-17', 'row-start-18', 'row-start-19', 'row-start-20', 'row-start-21', 'row-start-22', 'row-start-23', 'row-start-24',
  'row-start-25', 'row-start-26', 'row-start-27', 'row-start-28', 'row-start-29', 'row-start-30', 'row-start-31', 'row-start-32',
  'row-start-33', 'row-start-34', 'row-start-35', 'row-start-36', 'row-start-37', 'row-start-38', 'row-start-39', 'row-start-40',
  'row-start-41', 'row-start-42', 'row-start-43', 'row-start-44', 'row-start-45', 'row-start-46', 'row-start-47', 'row-start-48',
  'row-start-49', 'row-start-50', 'row-start-51', 'row-start-52', 'row-start-53', 'row-start-54', 'row-start-55', 'row-start-56',
  'row-start-57', 'row-start-58', 'row-start-59', 'row-start-60', 'row-start-61', 'row-start-62', 'row-start-63', 'row-start-64',
]

/** Pela altura 1..4. */
export const ROW_SPAN: Readonly<Record<number, string>> = { 1: 'row-span-1', 2: 'row-span-2', 3: 'row-span-3', 4: 'row-span-4' }

/** O espaço entre as linhas da grade (`gap-4`). */
const GRADE_GAP_PX = 16
/** O que o cartão gasta fora do corpo: os fios (2), `pt-2.5` (10), o cabeçalho de 24 com `mb-1` (28) e `pb-3` (12). */
const CARTAO_FORA_DO_CORPO_PX = 52
/** O rodapé "+N" (11/16). */
export const RODAPE_MAIS_PX = 16

/** A altura do corpo de um cartão de `h` linhas da grade. */
export function alturaDoCorpo(h: number): number {
  const linhas = limitar(h, 1, 4)
  return linhas * GRADE_LINHA_PX + (linhas - 1) * GRADE_GAP_PX - CARTAO_FORA_DO_CORPO_PX
}

/**
 * Quantas das `total` linhas de `alturaLinha` cabem inteiras no corpo de um cartão de `h` linhas (contrato 190): nenhuma
 * sai cortada no meio. Se nem todas cabem, sobra lugar para o rodapé "+N". `fixo` é o que vem antes das linhas (o
 * cabeçalho da tabela).
 */
export function linhasQueCabem(h: number, alturaLinha: number, total: number, fixo = 0): number {
  const util = alturaDoCorpo(h) - fixo
  if (total * alturaLinha <= util) return total
  return Math.max(0, Math.floor((util - RODAPE_MAIS_PX) / alturaLinha))
}

function limitar(n: number, min: number, max: number): number {
  return Number.isInteger(n) ? Math.min(max, Math.max(min, n)) : min
}

/** As quatro classes da posição; fora da grade, a linha inteira na mesma linha e altura (nunca quebra). */
export function classesDaPosicao(pos: PosicaoWidget): string {
  const row = limitar(pos.row, 0, ROW_START.length - 1)
  const h = limitar(pos.h, 1, 4)
  const { col, w } = dentroDaGrade(pos) ? pos : { col: 0, w: 12 }
  return `${COL_START[col]} ${COL_SPAN[w]} ${ROW_START[row]} ${ROW_SPAN[h]}`
}
