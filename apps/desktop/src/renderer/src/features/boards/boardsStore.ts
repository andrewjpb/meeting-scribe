// Boards no renderer (contrato 184): a lista que o main grava em `boards.json` (contrato 182). Carrega pelo
// `scribe:boards-list` e troca a view a cada `scribe:boards-changed` (o main manda a view inteira depois de cada
// gravação). As ações chamam um canal cada e devolvem o resultado como veio; o pedido que nem chega ao main vira
// `falhou` com o texto de sempre. O último board aberto fica nas Configurações (`boardsUltimoAberto`, D8).
import { create } from 'zustand'
import { BOARDS_ERRO_TEXTO, type Board, type BoardInput, type BoardsActionResult, type BoardsView } from '@shared/boards'
import { BOARDS_NOVO } from '@shared/routes'
import { rereadWhenUnlocked } from '../../app/lockStore'
import { useSettings } from '../../app/settingsStore'

const FALHA: BoardsActionResult = { ok: false, erro: 'falhou', mensagem: BOARDS_ERRO_TEXTO.falhou }

interface BoardsStoreState {
  view: BoardsView | null
  /** A última carga falhou (texto para a tela); `null` depois de uma carga ou de um evento. */
  erro: string | null
  /**
   * O board que está sendo apagado: enquanto o main não responde, a tela não redireciona sozinha quando o
   * `scribe:boards-changed` chega primeiro (quem apagou navega uma vez só, para o próximo).
   */
  apagando: string | null
  load: () => Promise<void>
  /** Assina `scribe:boards-changed`; devolve o cancelamento. */
  watch: () => () => void
  salvar: (input: BoardInput) => Promise<BoardsActionResult>
  apagar: (id: string) => Promise<BoardsActionResult>
  duplicar: (id: string) => Promise<BoardsActionResult>
  /** Grava o board aberto como o último (só quando muda). */
  lembrar: (id: string) => void
}

/** A chamada ao main; a promessa rejeitada (canal recusado, janela fechando) vira `falhou`. */
async function chamar(run: () => Promise<BoardsActionResult>): Promise<BoardsActionResult> {
  try {
    return await run()
  } catch {
    return FALHA
  }
}

let reread: (() => void) | null = null

export const useBoards = create<BoardsStoreState>()((set) => ({
  view: null,
  erro: null,
  apagando: null,

  load: async () => {
    try {
      const result = await window.__scribeApi.invoke('scribe:boards-list')
      // A falha do main vem tipada (`ok: false`); a view não tem `ok`.
      if ('ok' in result) set({ erro: result.mensagem })
      else set({ view: result, erro: null })
    } catch (error) {
      // Recusado com o app bloqueado: relê no desbloqueio, sem mostrar erro.
      reread ??= rereadWhenUnlocked(error, () => {
        reread = null
        void useBoards.getState().load()
      })
      if (!reread) set({ erro: BOARDS_ERRO_TEXTO.falhou })
    }
  },

  watch: () => window.__scribeApi.on('scribe:boards-changed', (view) => set({ view, erro: null })),

  salvar: (input) => chamar(() => window.__scribeApi.invoke('scribe:boards-save', { board: input })),
  apagar: async (id) => {
    set({ apagando: id })
    const result = await chamar(() => window.__scribeApi.invoke('scribe:boards-delete', { id }))
    // Apagado, o id não volta à lista: a marca fica até o próximo apagar. Falhou, a tela volta a seguir a lista.
    if (!result.ok) set({ apagando: null })
    return result
  },
  duplicar: (id) => chamar(() => window.__scribeApi.invoke('scribe:boards-duplicate', { id })),

  lembrar: (id) => {
    const settings = useSettings.getState()
    if (settings.settings.boardsUltimoAberto === id) return
    void settings.update({ boardsUltimoAberto: id })
  },
}))

/**
 * Para onde vão o item "Boards" e o ⌘⇧B (D8, R13): o último board aberto, se ainda existe; senão o primeiro da lista;
 * sem boards (ou antes de a lista chegar), `null` (a tela mostra o estado vazio).
 */
export function alvoPadrao(view: Pick<BoardsView, 'boards'> | null, ultimo: string | null): string | null {
  const boards = view?.boards ?? []
  if (ultimo !== null && boards.some((board) => board.id === ultimo)) return ultimo
  return boards[0]?.id ?? null
}

/** Para onde ir depois de apagar `id`: o seguinte da lista, senão o anterior; sem outro, `null` (o estado vazio). */
export function proximoAposApagar(boards: readonly Pick<Board, 'id'>[], id: string): string | null {
  const at = boards.findIndex((board) => board.id === id)
  if (at < 0) return null
  return (boards[at + 1] ?? boards[at - 1])?.id ?? null
}

export type DestinoDaTela =
  | { tipo: 'board'; board: Board }
  | { tipo: 'redirecionar'; id: string }
  | { tipo: 'vazio' }
  | { tipo: 'novo' }
  | { tipo: 'carregando' }
  /** O board da rota está sendo apagado: espera a resposta, sem redirecionar. */
  | { tipo: 'esperar' }

/**
 * O que a tela mostra para o `:id` da rota (R13, D8): `novo` é a página de criar; o board que existe abre; o que está
 * sendo apagado espera; sem id ou com id que não existe, o último aberto (ou o primeiro); sem boards, o vazio.
 */
export function destinoDaTela(view: BoardsView | null, id: string | undefined, ultimo: string | null, apagando: string | null): DestinoDaTela {
  if (id === BOARDS_NOVO) return { tipo: 'novo' }
  const board = id === undefined ? undefined : view?.boards.find((item) => item.id === id)
  if (board) return { tipo: 'board', board }
  if (id !== undefined && id === apagando) return { tipo: 'esperar' }
  if (!view) return { tipo: 'carregando' }
  const alvo = alvoPadrao(view, ultimo)
  return alvo === null ? { tipo: 'vazio' } : { tipo: 'redirecionar', id: alvo }
}
