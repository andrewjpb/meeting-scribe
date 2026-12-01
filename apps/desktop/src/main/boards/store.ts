// Boards (contrato 182, D5, D7): o store de `userData/boards.json`, no padrão de `tarefas/store.ts`. Fila serial,
// temporário + `rename`, `0o600`, cache em memória; cada gravação escreve o arquivo inteiro. Antes da primeira gravação
// de cada dia, cópia `boards.json.bak-<AAAA-MM-DD>` (as 7 mais recentes). Envelope inválido vira
// `boards.json.corrupt-<stamp>` e a lista parte vazia. A leitura é tolerante por widget: o que não passa no esquema
// fica no arquivo como veio e é entregue com `erro` (R9). O log leva só ids e contagens, nunca nome de board, título
// ou texto de widget. Sem Electron.
import { randomUUID } from 'node:crypto'
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  BOARD_INVALIDO_TEXTO,
  BOARD_NOME_MAX,
  BOARDS_ERRO_TEXTO,
  BOARDS_FILE,
  BOARDS_MAX,
  BOARDS_VERSION,
  WIDGET_ID_TAMANHO,
  type Board,
  type BoardsActionResult,
  type BoardsErro,
  type BoardsView,
  type Widget,
} from '../../shared/boards'
import { boardsArquivoSchema, validarBoardInput, validarWidget } from '../../shared/boards-schema'

const BOARDS_BACKUPS_MAX = 7

export interface BoardsStore {
  /** Cópia da lista; arquivo ausente vale a lista vazia (sem gravar). */
  list(): Promise<BoardsView>
  get(id: string): Promise<Board | null>
  /** Cria no fim ou atualiza no lugar (D7); com qualquer erro, nada é gravado. */
  save(input: unknown): Promise<BoardsActionResult>
  delete(id: string): Promise<BoardsActionResult>
  /** "<nome> (cópia)", ids novos, `origem: 'manual'`, logo depois do original; devolve o id do novo. */
  duplicate(id: string): Promise<BoardsActionResult>
}

export interface BoardsStoreOptions {
  dir: string
  now?: () => number
  newId?: () => string
  log?: (message: string) => void
  /** Depois de toda gravação bem-sucedida, a view nova (o `index.ts` manda às janelas só desbloqueado). */
  onChange?: (view: BoardsView) => void
}

/** O board como está no arquivo: os widgets como vieram (a leitura tolerante decide cada um). */
interface BoardGravado extends Omit<Board, 'widgets'> {
  widgets: unknown[]
}

interface ArquivoGravado {
  version: typeof BOARDS_VERSION
  boards: BoardGravado[]
}

function serialQueue(): <T>(task: () => Promise<T>) => Promise<T> {
  let queue: Promise<unknown> = Promise.resolve()
  return (task) => {
    const run = queue.then(task, task)
    queue = run.catch(() => undefined)
    return run
  }
}

async function atomicWrite(file: string, data: unknown): Promise<void> {
  const temp = `${file}.tmp-${process.pid}-${randomUUID()}`
  await writeFile(temp, `${JSON.stringify(data, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
  await rename(temp, file)
}

const codigo = (error: unknown): unknown => (error instanceof Error && 'code' in error ? error.code : undefined)

const DIA = /^\d{4}-\d{2}-\d{2}$/
const BACKUP_PREFIXO = `${BOARDS_FILE}.bak-`

/** `AAAA-MM-DD` no fuso do Mac. */
function diaLocal(at: number): string {
  const data = new Date(at)
  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}-${String(data.getDate()).padStart(2, '0')}`
}

const ehObjeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

const falha = (erro: BoardsErro, mensagem: string = BOARDS_ERRO_TEXTO[erro]): BoardsActionResult => ({ ok: false, erro, mensagem })

/** Leitura tolerante (D5): o widget que não passa volta como veio, com o primeiro motivo em `erro`. */
function widgetDaLeitura(raw: unknown): Widget {
  const validado = validarWidget(raw)
  if (validado.ok) return validado.widget
  const motivo = validado.problemas[0]?.motivo ?? BOARD_INVALIDO_TEXTO
  return { ...(ehObjeto(raw) ? structuredClone(raw) : {}), erro: motivo } as unknown as Widget
}

const boardDaLeitura = (gravado: BoardGravado): Board => ({ ...structuredClone(gravado), widgets: gravado.widgets.map(widgetDaLeitura) })

/** O widget como vai ao arquivo: sem o `erro`, que só a leitura põe. */
function paraGravar(widget: unknown): Record<string, unknown> {
  if (!ehObjeto(widget)) return {}
  const { erro: _erro, ...resto } = widget
  return structuredClone(resto)
}

/** A primeira mensagem dos problemas, com o caminho quando há (`widgets[0].titulo: não pode ficar vazio`). */
function primeiraMensagem(problemas: readonly { caminho: string; motivo: string }[]): string {
  const primeiro = problemas[0]
  if (!primeiro) return BOARDS_ERRO_TEXTO.invalido
  return primeiro.caminho ? `${primeiro.caminho}: ${primeiro.motivo}` : primeiro.motivo
}

export function createBoardsStore({ dir, now = Date.now, newId = randomUUID, log = () => undefined, onChange }: BoardsStoreOptions): BoardsStore {
  const file = join(dir, BOARDS_FILE)
  const serial = serialQueue()
  let cache: ArquivoGravado | null = null
  /** Dia em que a cópia diária já foi conferida. */
  let backupConferido: string | null = null

  const vazio = (): ArquivoGravado => ({ version: BOARDS_VERSION, boards: [] })

  async function load(): Promise<ArquivoGravado> {
    if (cache) return cache
    let raw: string
    try {
      raw = await readFile(file, 'utf8')
    } catch (error) {
      if (codigo(error) !== 'ENOENT') throw error
      cache = vazio()
      return cache
    }
    let parsed: unknown
    try {
      parsed = JSON.parse(raw) as unknown
    } catch {
      parsed = undefined
    }
    const content = boardsArquivoSchema.safeParse(parsed)
    if (content.success) {
      cache = content.data as ArquivoGravado
      return cache
    }
    // Nunca sobrescrever o inválido: sem o `rename`, a leitura falha e nada é gravado por cima.
    const stamp = now()
    await rename(file, `${file}.corrupt-${stamp}`)
    log(`[boards] ${BOARDS_FILE} inválido; guardado como ${BOARDS_FILE}.corrupt-${stamp} e a lista parte vazia`)
    cache = vazio()
    return cache
  }

  /** Antes da primeira gravação do dia: copia o arquivo atual para `.bak-<dia>` e deixa só as 7 cópias mais recentes. */
  async function backupDoDia(at: number): Promise<void> {
    const dia = diaLocal(at)
    if (backupConferido === dia) return
    let atual: Buffer
    try {
      atual = await readFile(file)
    } catch (error) {
      if (codigo(error) !== 'ENOENT') throw error
      backupConferido = dia
      return
    }
    try {
      await writeFile(`${file}.bak-${dia}`, atual, { mode: 0o600, flag: 'wx' })
    } catch (error) {
      if (codigo(error) !== 'EEXIST') throw error
    }
    const copias = (await readdir(dir)).filter((nome) => nome.startsWith(BACKUP_PREFIXO) && DIA.test(nome.slice(BACKUP_PREFIXO.length))).sort()
    for (const nome of copias.slice(0, Math.max(0, copias.length - BOARDS_BACKUPS_MAX))) await rm(join(dir, nome), { force: true })
    backupConferido = dia
  }

  const view = (arquivo: ArquivoGravado): BoardsView => ({ boards: arquivo.boards.map(boardDaLeitura) })

  /** Id de widget de 8 caracteres que ainda não está em `usados`. */
  function idDeWidget(usados: Set<string>): string {
    for (let tentativa = 0; tentativa < 100; tentativa++) {
      const candidato = newId().slice(0, WIDGET_ID_TAMANHO)
      if (candidato.length === WIDGET_ID_TAMANHO && !usados.has(candidato)) {
        usados.add(candidato)
        return candidato
      }
    }
    throw new Error('newId não deu um id livre de 8 caracteres')
  }

  /**
   * Lê, muda uma cópia e, se o envelope continua valendo, grava o arquivo inteiro na mesma vez da fila e avisa. Um
   * ouvinte com erro não desfaz o que já foi gravado.
   */
  function mutate(fn: (draft: ArquivoGravado, at: number) => BoardsActionResult): Promise<BoardsActionResult> {
    return serial(async () => {
      const atual = await load()
      const draft = structuredClone(atual)
      const at = now()
      const result = fn(draft, at)
      if (!result.ok) return result
      if (draft.boards.length > BOARDS_MAX) return falha('limite')
      const valid = boardsArquivoSchema.safeParse(draft)
      if (!valid.success) {
        log(`[boards] alteração fora do formato (${valid.error.issues[0]?.path.join('.') ?? '?'}); nada gravado`)
        return falha('invalido')
      }
      await mkdir(dir, { recursive: true })
      await backupDoDia(at)
      await atomicWrite(file, draft)
      cache = draft
      try {
        onChange?.(view(draft))
      } catch (error) {
        log(`[boards] aviso de mudança falhou: ${error instanceof Error ? error.message : String(error)}`)
      }
      return result
    })
  }

  return {
    list: () => serial(async () => view(await load())),

    get: (id) =>
      serial(async () => {
        const gravado = (await load()).boards.find((board) => board.id === id)
        return gravado ? boardDaLeitura(gravado) : null
      }),

    save: async (input) => {
      let criado = false
      const result = await mutate((draft, at) => {
        const pedidoId = ehObjeto(input) && typeof input.id === 'string' ? input.id : undefined
        const indice = pedidoId === undefined ? -1 : draft.boards.findIndex((board) => board.id === pedidoId)
        const existente = indice >= 0 ? (draft.boards[indice] as BoardGravado) : null
        const validado = validarBoardInput(input, existente ? boardDaLeitura(existente) : null)
        if (!validado.ok) return falha('invalido', primeiraMensagem(validado.problemas))
        if (!existente && draft.boards.length >= BOARDS_MAX) return falha('limite')
        const pedido = validado.input
        const usados = new Set(pedido.widgets.map((w) => w.id).filter((wid): wid is string => wid !== undefined))
        const widgets = pedido.widgets.map((w) => ({ ...paraGravar(w), id: w.id ?? idDeWidget(usados) }))
        if (existente) {
          existente.nome = pedido.nome
          existente.widgets = widgets
          existente.atualizadoEm = at
          return { ok: true, id: existente.id }
        }
        const board: BoardGravado = { id: newId(), nome: pedido.nome, criadoEm: at, atualizadoEm: at, origem: pedido.origem, widgets }
        draft.boards.push(board)
        criado = true
        return { ok: true, id: board.id }
      })
      if (result.ok) log(`[boards] ${criado ? 'criado' : 'atualizado'} ${result.id ?? '?'}`)
      return result
    },

    delete: async (id) => {
      const result = await mutate((draft) => {
        const indice = draft.boards.findIndex((board) => board.id === id)
        if (indice < 0) return falha('nao-encontrado')
        draft.boards.splice(indice, 1)
        return { ok: true, id: null }
      })
      if (result.ok) log(`[boards] apagado ${id}`)
      return result
    },

    duplicate: async (id) => {
      const result = await mutate((draft, at) => {
        const indice = draft.boards.findIndex((board) => board.id === id)
        const original = draft.boards[indice]
        if (indice < 0 || !original) return falha('nao-encontrado')
        if (draft.boards.length >= BOARDS_MAX) return falha('limite')
        const usados = new Set<string>()
        const copia: BoardGravado = {
          id: newId(),
          nome: `${original.nome} (cópia)`.slice(0, BOARD_NOME_MAX).trimEnd(),
          criadoEm: at,
          atualizadoEm: at,
          origem: 'manual',
          // O widget quebrado também vai, com id novo e o resto como estava gravado.
          widgets: original.widgets.map((w) => ({ ...paraGravar(w), id: idDeWidget(usados) })),
        }
        draft.boards.splice(indice + 1, 0, copia)
        return { ok: true, id: copia.id }
      })
      if (result.ok) log(`[boards] duplicado ${id} como ${result.id ?? '?'}`)
      return result
    },
  }
}
