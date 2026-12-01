// Widget `lista` (contrato 183, mockups 02 e 03): linhas de 32 com o título, o apoio e a direita; com dois apoios ou mais,
// linhas de 44 com o título em cima e os apoios embaixo (reuniões). As colunas chegam na ordem título, apoios, direita.
// Só entram as linhas que cabem inteiras na altura do cartão; o resto vira "+N" (contrato 190).
import type { Celula, OpcoesLista } from '@shared/boards'
import { formatarCelula, formatarDataLonga } from '../boardsFormat'
import { linhasQueCabem } from '../grade'
import { MaisLinhas } from './MaisLinhas'
import { campoDoWidget, type CorpoProps } from './tipos'

const LINHA = 'flex min-w-0 border-t border-line first:border-t-0'
const TITULO = 'min-w-0 truncate text-13 font-medium text-title'
const APOIO = 'min-w-0 flex-1 truncate text-13 text-text-muted'
const DIREITA = 'ml-auto shrink-0 pl-2 text-12 text-text-muted tabular'
/** `h-11` e `h-8`, com o fio de cima dentro. */
const ALTURA_DUAS_LINHAS = 44
const ALTURA_UMA_LINHA = 32

export function WidgetLista({ widget, resultado, agora, timeZone }: CorpoProps<'linhas'>) {
  const opcoes = (widget.opcoes ?? { titulo: '' }) as OpcoesLista
  const colunas = resultado.colunas
  const nApoios = Math.min(opcoes.apoio?.length ?? Math.max(0, colunas.length - 1), Math.max(0, colunas.length - 1))
  const comDireita = Boolean(opcoes.direita) && colunas.length > 1 + nApoios
  const duasLinhas = nApoios >= 2
  const campos = colunas.map((c) => campoDoWidget(widget, c.campo))
  const cabem = linhasQueCabem(widget.pos.h, duasLinhas ? ALTURA_DUAS_LINHAS : ALTURA_UMA_LINHA, resultado.linhas.length)

  const texto = (celula: Celula | undefined, i: number, longa = false): string | null => {
    const coluna = colunas[i]
    if (!coluna || celula === undefined || celula === null || celula === '') return null
    if (longa && coluna.tipo === 'data' && typeof celula === 'number') return formatarDataLonga(celula, timeZone)
    return formatarCelula(celula, coluna.tipo, campos[i], agora, timeZone)
  }

  return (
    <>
      <ul className="flex min-w-0 shrink-0 flex-col">
        {resultado.linhas.slice(0, cabem).map((linha) => {
          const titulo = texto(linha.celulas[0], 0) ?? '—'
          const apoios = Array.from({ length: nApoios }, (_, k) => texto(linha.celulas[1 + k], 1 + k, duasLinhas))
            .filter((t): t is string => t !== null)
            .join(' · ')
          const direita = comDireita ? texto(linha.celulas[1 + nApoios], 1 + nApoios) : null
          return duasLinhas ? (
            <li key={linha.id} data-board-linha="" className={`${LINHA} h-11 flex-col justify-center`}>
              <span className="flex min-w-0 items-center gap-2">
                <span className={TITULO}>{titulo}</span>
                {direita && <span className={DIREITA}>{direita}</span>}
              </span>
              {apoios && <span className="truncate text-13 text-text-muted">{apoios}</span>}
            </li>
          ) : (
            <li key={linha.id} data-board-linha="" className={`${LINHA} h-8 items-center gap-2`}>
              <span className={`${TITULO} max-w-[50%] shrink-0`}>{titulo}</span>
              {apoios && <span className={APOIO}>{apoios}</span>}
              {direita && <span className={DIREITA}>{direita}</span>}
            </li>
          )
        })}
      </ul>
      <MaisLinhas n={resultado.linhas.length - cabem} />
    </>
  )
}
