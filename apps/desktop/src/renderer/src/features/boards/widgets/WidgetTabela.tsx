// Widget `tabela` (contrato 183, mockup 02): cabeçalho em `.label`, linhas densas com fio --line, a primeira coluna em
// --title, texto truncado com reticências e datas e números à direita em `tabular-nums`. As colunas da direita têm largura
// fixa que cabe o valor inteiro ("R$ 45.000", "1 h 08 min") e nunca cortam; quem encolhe são as de texto.
import type { TipoCampo } from '@shared/boards'
import { formatarCelula } from '../boardsFormat'
import { campoDoWidget, TIPOS_A_DIREITA, type CorpoProps } from './tipos'

const CELULA_TEXTO = 'overflow-hidden text-ellipsis whitespace-nowrap text-left'
const CELULA_DIREITA = 'whitespace-nowrap text-right'
const LARGURA_DIREITA: Readonly<Partial<Record<TipoCampo, string>>> = { moeda: 'w-24', duracao: 'w-24', numero: 'w-20' }

export function WidgetTabela({ widget, resultado, agora, timeZone }: CorpoProps<'linhas'>) {
  const colunas = resultado.colunas.map((c) => ({ ...c, direita: TIPOS_A_DIREITA.includes(c.tipo), campoCatalogo: campoDoWidget(widget, c.campo) }))
  return (
    <table className="w-full table-fixed border-collapse">
      <thead>
        <tr className="border-b border-line">
          {colunas.map((c, i) => (
            <th key={c.campo} scope="col" className={`label pb-1 ${c.direita ? `${CELULA_DIREITA} ${LARGURA_DIREITA[c.tipo] ?? 'w-16'}` : CELULA_TEXTO} ${i > 0 ? 'pl-3' : ''}`}>
              {c.rotulo}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {resultado.linhas.map((linha) => (
          <tr key={linha.id} data-board-linha="" className="border-b border-line last:border-b-0">
            {colunas.map((c, i) => {
              const tom = i === 0 ? 'font-medium text-title' : c.direita ? 'text-text-muted' : 'text-text'
              return (
                <td key={c.campo} className={`py-1.5 text-13 ${tom} ${c.direita ? `${CELULA_DIREITA} tabular` : CELULA_TEXTO} ${i > 0 ? 'pl-3' : ''}`}>
                  {formatarCelula(linha.celulas[i] ?? null, c.tipo, c.campoCatalogo, agora, timeZone)}
                </td>
              )
            })}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
