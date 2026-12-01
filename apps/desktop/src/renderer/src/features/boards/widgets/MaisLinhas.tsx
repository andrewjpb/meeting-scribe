// O rodapé das linhas que não couberam no cartão (contrato 190): "+N" em 11/16 `--text-muted`, logo abaixo da última linha
// inteira, com a altura de `RODAPE_MAIS_PX` (16). Nenhum widget corta uma linha no meio; o que sobra é contado aqui.
export function MaisLinhas({ n }: { n: number }) {
  if (n <= 0) return null
  return (
    <p data-board-mais={n} className="h-4 shrink-0 text-11 leading-4 text-text-muted tabular">
      {`+${n}`}
    </p>
  )
}
