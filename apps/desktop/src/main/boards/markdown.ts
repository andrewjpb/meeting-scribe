// O `BOARDS.md` (contrato 182, R17, D18): o gerador do texto que o Assistente lê para editar o board certo (a fonte é
// ligada no 187). Puro: recebe a lista e o fuso. Só a especificação de cada board, nunca um valor das views (N3, N4).
import type { BoardsView, Widget } from '../../shared/boards'
import { descreverConsulta } from '../../shared/boards-catalogo'

const TEXTO_NO_MD = 200

/** Uma linha só: quebra de linha vira espaço (o texto da pessoa não abre seção nova no Markdown). */
const linha = (texto: string): string => texto.replace(/\s*\n\s*/g, ' ').trim()

/** `dd/mm` no fuso pedido. */
function diaMes(at: number, timeZone: string): string {
  const partes = new Intl.DateTimeFormat('en-GB', { timeZone, month: '2-digit', day: '2-digit' }).formatToParts(new Date(at))
  const parte = (tipo: Intl.DateTimeFormatPartTypes): string => partes.find((item) => item.type === tipo)?.value ?? ''
  return `${parte('day')}/${parte('month')}`
}

function linhaDoWidget(w: Widget): string {
  const cabeca = `- ${String(w.id)} · ${String(w.tipo)} · ${linha(String(w.titulo ?? ''))}`
  if (w.erro !== undefined) return `${cabeca} · não pôde ser montado`
  if (w.tipo === 'texto') {
    const texto = (w.opcoes as { texto?: unknown } | undefined)?.texto
    return `${cabeca} · ${linha(typeof texto === 'string' ? texto : '').slice(0, TEXTO_NO_MD)}`
  }
  return `${cabeca} · ${descreverConsulta(w.consulta)}`
}

export function boardsMarkdown(view: BoardsView, timeZone: string): string {
  const saida: string[] = [
    '# Boards',
    '',
    'Os boards do app: páginas de widgets que o app desenha com os dados das outras telas. Aqui só a especificação de cada um, sem os valores.',
    'Para mudar um board, proponha um bloco `board-editar` com o id dele (o inteiro, os 8 primeiros caracteres ou o nome) e os ids dos widgets.',
  ]
  if (view.boards.length === 0) {
    saida.push('', 'Nenhum board ainda.')
    return `${saida.join('\n')}\n`
  }
  for (const board of view.boards) {
    const n = board.widgets.length
    saida.push('', `## ${linha(board.nome)} · id: ${board.id}`, `${board.origem} · criado ${diaMes(board.criadoEm, timeZone)} · ${n} ${n === 1 ? 'widget' : 'widgets'}`)
    for (const w of board.widgets) saida.push(linhaDoWidget(w))
  }
  return `${saida.join('\n')}\n`
}
