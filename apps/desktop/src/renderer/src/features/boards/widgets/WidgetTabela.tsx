// Widget `tabela` (contrato 183, mockup 02): cabeçalho em `.label`, linhas densas com fio --line, a primeira coluna em
// --title, texto truncado com reticências e datas e números à direita em `tabular-nums`. As colunas da direita têm largura
// fixa que cabe o valor inteiro ("R$ 45.000", "1 h 08 min") e nunca cortam; quem encolhe são as de texto.
// Contrato 190: o cabeçalho é o rótulo curto do catálogo ("De", "Mensagem") ou o rótulo com a primeira letra maiúscula;
// havendo uma coluna de texto longo (mensagem, assunto), ela fica com o espaço que sobra e as outras de texto têm largura
// limitada; e só entram as linhas que cabem inteiras na altura do cartão, com o resto em "+N".
import type { TipoCampo } from '@shared/boards'
import { formatarCelula } from '../boardsFormat'
import { linhasQueCabem } from '../grade'
import { MaisLinhas } from './MaisLinhas'
import { campoDoWidget, TIPOS_A_DIREITA, type CorpoProps } from './tipos'

const CELULA_TEXTO = 'overflow-hidden text-ellipsis whitespace-nowrap text-left'
const CELULA_DIREITA = 'whitespace-nowrap text-right'
const LARGURA_DIREITA: Readonly<Partial<Record<TipoCampo, string>>> = { moeda: 'w-24', duracao: 'w-24', numero: 'w-20' }
/** Ao lado de uma coluna longa: a primeira (o nome, mockup 02 "Conversa") até 28 % e as outras de texto até 18 % ("De"). */
const LARGURA_PRIMEIRA = 'w-[28%]'
const LARGURA_TEXTO = 'w-[18%]'
/** O cabeçalho (16 do `.label`, `pb-1` e o fio) e cada linha (`h-7`, com o fio dentro). */
const ALTURA_CABECALHO = 21
const ALTURA_LINHA = 28

function rotuloDaColuna(rotulo: string, curto: string | undefined): string {
  return curto ?? `${rotulo.charAt(0).toLocaleUpperCase('pt-BR')}${rotulo.slice(1)}`
}

export function WidgetTabela({ widget, resultado, agora, timeZone }: CorpoProps<'linhas'>) {
  const colunas = resultado.colunas.map((c) => {
    const campoCatalogo = campoDoWidget(widget, c.campo)
    return { ...c, direita: TIPOS_A_DIREITA.includes(c.tipo), campoCatalogo, longo: campoCatalogo?.longo === true, cabecalho: rotuloDaColuna(c.rotulo, campoCatalogo?.rotuloColuna) }
  })
  const temLonga = colunas.some((c) => !c.direita && c.longo)
  const largura = (c: (typeof colunas)[number], i: number): string => {
    if (c.direita) return LARGURA_DIREITA[c.tipo] ?? 'w-16'
    if (!temLonga || c.longo) return ''
    return i === 0 ? LARGURA_PRIMEIRA : LARGURA_TEXTO
  }
  const cabem = linhasQueCabem(widget.pos.h, ALTURA_LINHA, resultado.linhas.length, ALTURA_CABECALHO)
  const linhas = resultado.linhas.slice(0, cabem)
  return (
    <>
      <table className="w-full shrink-0 table-fixed border-separate border-spacing-0">
        <thead>
          <tr>
            {colunas.map((c, i) => (
              <th key={c.campo} scope="col" className={`label border-b border-line pb-1 ${c.direita ? CELULA_DIREITA : CELULA_TEXTO} ${largura(c, i)} ${i > 0 ? 'pl-3' : ''}`}>
                {c.cabecalho}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.map((linha, n) => (
            <tr key={linha.id} data-board-linha="">
              {colunas.map((c, i) => {
                const tom = i === 0 ? 'font-medium text-title' : c.direita ? 'text-text-muted' : 'text-text'
                const fio = n < linhas.length - 1 ? 'border-b border-line' : ''
                return (
                  <td key={c.campo} className={`h-7 py-0 text-13 ${fio} ${tom} ${c.direita ? `${CELULA_DIREITA} tabular` : CELULA_TEXTO} ${i > 0 ? 'pl-3' : ''}`}>
                    {formatarCelula(linha.celulas[i] ?? null, c.tipo, c.campoCatalogo, agora, timeZone)}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <MaisLinhas n={resultado.linhas.length - cabem} />
    </>
  )
}
