// Boards no renderer (contrato 184): a lista que o main grava em `boards.json` (contrato 182). Carrega pelo
// `scribe:boards-list` e troca a view a cada `scribe:boards-changed` (o main manda a view inteira depois de cada
// gravação). As ações chamam um canal cada e devolvem o resultado como veio; o pedido que nem chega ao main vira
// `falhou` com o texto de sempre. O último board aberto fica nas Configurações (`boardsUltimoAberto`, D8).
// O "Pedir um board…" (contrato 186, R14, N1) mora aqui também: o pedido vai ao `scribe:boards-pedir`, o rascunho fica
// só na memória para a prévia, e o único caminho que grava é o `salvarRascunho` (o clique em Salvar).
import { create } from 'zustand'
import { BOARDS_ERRO_TEXTO, type Board, type BoardInput, type BoardRascunho, type BoardsActionResult, type BoardsView } from '@shared/boards'
import { BOARDS_NOVO } from '@shared/routes'
import { rereadWhenUnlocked } from '../../app/lockStore'
import { useSettings } from '../../app/settingsStore'

const FALHA: BoardsActionResult = { ok: false, erro: 'falhou', mensagem: BOARDS_ERRO_TEXTO.falhou }

/** O pedido que nem chegou ao main (canal recusado, janela fechando): o mesmo texto do `falhou` do main. */
export const PEDIDO_SEM_IA_TEXTO = 'Não foi possível falar com a IA agora.'

export interface PedidoBoard {
  texto: string
  estado: 'parado' | 'pedindo' | 'previa' | 'erro'
  rascunho: BoardRascunho | null
  /** Valeu na segunda chamada (D15); a prévia não mostra nada a mais por isso. */
  reparado: boolean
  /** A frase do erro do pedido ou da gravação do rascunho; `null` sem erro. */
  erro: string | null
}

const PEDIDO_VAZIO: PedidoBoard = { texto: '', estado: 'parado', rascunho: null, reparado: false, erro: null }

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
  pedido: PedidoBoard
  setTextoPedido: (texto: string) => void
  /** Manda o texto ao `scribe:boards-pedir`; vazio, com outro pedido em andamento ou com a prévia aberta, não faz nada. */
  pedir: () => Promise<void>
  /** Grava o rascunho da prévia (o único caminho que grava, N1); devolve o id do board, ou `null` se não gravou. */
  salvarRascunho: () => Promise<string | null>
  /** Joga fora o pedido e o rascunho; nada vai ao main. */
  descartar: () => void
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
/** Cada pedido ganha um número; a resposta de um pedido descartado (ou trocado por outro) é ignorada. */
let pedidoAtual = 0
let salvandoRascunho = false

export const useBoards = create<BoardsStoreState>()((set, get) => ({
  view: null,
  erro: null,
  apagando: null,
  pedido: PEDIDO_VAZIO,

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

  setTextoPedido: (texto) => set((state) => ({ pedido: { ...state.pedido, texto } })),

  pedir: async () => {
    const { texto, estado } = get().pedido
    const aparado = texto.trim()
    // Com uma prévia aberta (ou gravando), um novo pedido só depois de Descartar: a página não pula de layout.
    if (!aparado || estado === 'pedindo' || estado === 'previa' || salvandoRascunho) return
    const numero = ++pedidoAtual
    set({ pedido: { texto, estado: 'pedindo', rascunho: null, reparado: false, erro: null } })
    let pedido: PedidoBoard
    try {
      const result = await window.__scribeApi.invoke('scribe:boards-pedir', { pedido: aparado })
      pedido = result.ok
        ? { texto, estado: 'previa', rascunho: result.rascunho, reparado: result.reparado, erro: null }
        : { texto, estado: 'erro', rascunho: null, reparado: false, erro: result.mensagem }
    } catch {
      pedido = { texto, estado: 'erro', rascunho: null, reparado: false, erro: PEDIDO_SEM_IA_TEXTO }
    }
    // Descartado (ou a página saiu) enquanto a IA respondia: a resposta não volta para a tela.
    if (numero === pedidoAtual) set({ pedido })
  },

  salvarRascunho: async () => {
    const { rascunho, estado } = get().pedido
    if (estado !== 'previa' || !rascunho || salvandoRascunho) return null
    salvandoRascunho = true
    const result = await get().salvar({ nome: rascunho.nome, origem: 'assistente', widgets: rascunho.widgets })
    salvandoRascunho = false
    // Descartado enquanto gravava: o board já foi gravado, mas a tela não volta para a prévia.
    if (get().pedido.rascunho !== rascunho) return result.ok ? result.id : null
    if (!result.ok) {
      set((state) => ({ pedido: { ...state.pedido, erro: result.mensagem } }))
      return null
    }
    pedidoAtual++
    set({ pedido: PEDIDO_VAZIO })
    return result.id
  },

  descartar: () => {
    pedidoAtual++
    if (get().pedido !== PEDIDO_VAZIO) set({ pedido: PEDIDO_VAZIO })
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
