// Grade dos boards (contrato 180, D3): 12 colunas, linhas de 120 px. A IA nunca manda posição: o app põe cada widget
// novo no primeiro lugar livre, lendo linha a linha da esquerda para a direita, sem mexer nos que já estão.
import { GRADE_COLUNAS, WIDGET_H, WIDGET_W, type PosicaoWidget, type Widget } from './boards'

/** Os dois retângulos dividem ao menos uma célula. */
export function sobrepoe(a: PosicaoWidget, b: PosicaoWidget): boolean {
  return a.col < b.col + b.w && b.col < a.col + a.w && a.row < b.row + b.h && b.row < a.row + a.h
}

/** Inteiros, coluna 0..11 sem passar da 12ª, largura 3..12, altura 1..4, linha ≥ 0. */
export function dentroDaGrade(pos: PosicaoWidget): boolean {
  const { col, row, w, h } = pos
  if (![col, row, w, h].every(Number.isInteger)) return false
  return (
    col >= 0 &&
    col < GRADE_COLUNAS &&
    col + w <= GRADE_COLUNAS &&
    w >= WIDGET_W.min &&
    w <= WIDGET_W.max &&
    h >= WIDGET_H.min &&
    h <= WIDGET_H.max &&
    row >= 0
  )
}

/** Uma posição para cada novo, na ordem, contando os fixos e os já colocados; os fixos nunca mudam. */
export function posicionar(fixos: readonly Pick<Widget, 'pos'>[], novos: readonly { w: number; h: number }[]): PosicaoWidget[] {
  const ocupadas: PosicaoWidget[] = fixos.map((f) => f.pos)
  const postas: PosicaoWidget[] = []
  for (const { w, h } of novos) {
    // O esquema já recusa tamanho fora da faixa; o corte aqui só impede o laço sem fim com uma largura acima de 12.
    const pos = primeiroLivre(ocupadas, limitar(w, WIDGET_W), limitar(h, WIDGET_H))
    ocupadas.push(pos)
    postas.push(pos)
  }
  return postas
}

function limitar(n: number, faixa: { min: number; max: number }): number {
  return Number.isFinite(n) ? Math.min(faixa.max, Math.max(faixa.min, Math.round(n))) : faixa.min
}

function primeiroLivre(ocupadas: readonly PosicaoWidget[], w: number, h: number): PosicaoWidget {
  // Abaixo da última linha ocupada sempre cabe, então o laço termina.
  for (let row = 0; ; row++) {
    for (let col = 0; col + w <= GRADE_COLUNAS; col++) {
      const pos = { col, row, w, h }
      if (!ocupadas.some((o) => sobrepoe(o, pos))) return pos
    }
  }
}
