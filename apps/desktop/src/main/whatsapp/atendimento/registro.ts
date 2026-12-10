// Registro dos atendimentos do WhatsApp (contrato 228): `userData/whatsapp/atendimentos.jsonl`, uma linha JSON por
// versão de um atendimento, `0o600`. Atualizar é acrescentar uma linha com o mesmo `id`; na leitura vale a última. Ficam
// os 5.000 atendimentos de `chegouEm` mais recente: a gravação (ou a leitura) que encontra o arquivo além do teto com
// folga o compacta (temporário + `rename`), uma linha por `id`, a última, com as chaves desconhecidas preservadas e,
// na primeira linha, a marca do corte das linhas antigas (`inicioDaMarca`), que não anda para frente. O que
// sai para o app só tem as chaves conhecidas. Linha que não é JSON ou não passa no esquema é ignorada. Fila serial, como
// o histórico (`log.ts`), que não muda: as linhas dele anteriores ao registro entram na lista convertidas, como
// atendimentos `antigo`. Nenhum texto de mensagem. Sem Electron.
import { createHash, randomUUID } from 'node:crypto'
import { appendFile, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  ATENDIMENTOS_FILE,
  ATENDIMENTOS_LIST_DEFAULT,
  ATENDIMENTOS_MAX,
  type Atendimento,
  type AtendimentoListado,
  type AtendimentoLogEntry,
  type AtendimentosListRequest,
  type AtendimentosListResult,
  type AtendimentosTotais,
} from '../../../shared/atendimento'
import { atendimentoConhecido, atendimentoRegistroSchema, atendimentosListRequestSchema } from '../../../shared/atendimento-schema'

/** Quantas linhas além do teto o arquivo tolera antes de compactar. */
const REGISTRO_SLACK = 100

export interface AtendimentosLista {
  atendimentos: AtendimentoListado[]
  /** Quantos casam com o filtro, antes do corte de `limit`. */
  total: number
  /** Sobre todos os que casam com o filtro, não sobre a página. */
  totais: AtendimentosTotais
}

export interface AtendimentosRegistro {
  /** Acrescenta uma versão do atendimento; `false` se não passa no esquema (nada é gravado). */
  gravar(atendimento: Atendimento): Promise<boolean>
  /** A versão mais recente do atendimento, ou `null`. */
  obter(id: string): Promise<Atendimento | null>
  /** Os atendimentos da conversa sem `respondidoEm` e sem `encerradoEm`, de qualquer desfecho (versão mais recente). */
  abertos(chatId: string): Promise<Atendimento[]>
  /** Do mais novo para o mais velho por `chegouEm`, com as linhas antigas do histórico; o pedido já validado. */
  listar(request?: AtendimentosListRequest): Promise<AtendimentosLista>
}

export interface AtendimentosRegistroOptions {
  /** `userData/whatsapp`. */
  dir: string
  /** O histórico antigo (`atendimento-log.jsonl`), do mais antigo para o mais recente. */
  antigas: () => Promise<readonly AtendimentoLogEntry[]>
  now?: () => number
}

const codigo = (error: unknown): unknown => (error instanceof Error && 'code' in error ? error.code : undefined)

const instante = (iso: string): number => Date.parse(iso)

/** Sem caractere de controle: o `detalhe` é numa linha só. */
const numaLinha = (texto: string): string => [...texto].map((char) => (char.charCodeAt(0) < 0x20 || char.charCodeAt(0) === 0x7f ? ' ' : char)).join('').trim()

/** O atendimento que uma linha do histórico antigo vira, sem `id`; `null` para as que não são atendimento. */
function deLinhaAntiga(entry: AtendimentoLogEntry): Omit<Atendimento, 'id'> | null {
  const base = { chatId: entry.chatId, agentId: entry.agentId, chegouEm: entry.at, mensagens: 1, registradoEm: entry.at }
  switch (entry.action) {
    case 'sent':
      // Sem hora de chegada confiável: a espera seria zero, e a média ignora os antigos.
      return { ...base, desfecho: 'respondeu', respondidoEm: entry.at }
    case 'drafted':
      return { ...base, desfecho: 'propos' }
    case 'handed-off': {
      const detalhe = entry.reason === undefined ? '' : numaLinha(entry.reason)
      return { ...base, desfecho: 'passou', ...(detalhe === '' ? {} : { detalhe }) }
    }
    case 'failed':
      return { ...base, desfecho: 'falhou' }
    case 'cancelled':
      return { ...base, desfecho: 'cancelou' }
    case 'rate-limited':
      return { ...base, desfecho: 'nao-respondeu', semResposta: 'limite', ...(entry.motivo === undefined ? {} : { limite: entry.motivo }) }
    case 'out-of-hours':
      return { ...base, desfecho: 'nao-respondeu', semResposta: 'fora-do-horario', ...(entry.motivo === undefined ? {} : { limite: entry.motivo }) }
    default:
      return null
  }
}

/**
 * As linhas do histórico antigo como atendimentos listados. O `id` vem do conteúdo da linha (não da posição, que muda
 * quando o histórico compacta); linhas iguais ganham `-2`, `-3`… na ordem do arquivo.
 */
export function atendimentosDeLinhasAntigas(entries: readonly AtendimentoLogEntry[]): AtendimentoListado[] {
  const vistos = new Map<string, number>()
  const out: AtendimentoListado[] = []
  for (const entry of entries) {
    const atendimento = deLinhaAntiga(entry)
    if (!atendimento) continue
    const hash = createHash('sha256')
      .update(JSON.stringify([entry.at, entry.chatId, entry.agentId, entry.action, entry.messageId ?? null, entry.reason ?? null, entry.motivo ?? null]))
      .digest('hex')
      .slice(0, 20)
    const vezes = (vistos.get(hash) ?? 0) + 1
    vistos.set(hash, vezes)
    out.push({ id: vezes === 1 ? `antigo-${hash}` : `antigo-${hash}-${vezes}`, ...atendimento, antigo: true, ...(entry.messageId === undefined ? {} : { abrirEm: entry.messageId }) })
  }
  return out
}

/**
 * A marca de início (adendo 3 do contrato 228): `{"inicio": "<ISO>"}`, sem `id`, gravada pela compactação na primeira
 * linha com o corte que valia antes de descartar qualquer linha. Fica fixa para as linhas antigas do histórico não
 * voltarem à lista quando a compactação apaga versões superadas ou atendimentos velhos. Não é atendimento.
 */
function inicioDaMarca(parsed: unknown): number | null {
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null
  const linha = parsed as Record<string, unknown>
  if (Object.hasOwn(linha, 'id') || typeof linha.inicio !== 'string') return null
  const inicio = instante(linha.inicio)
  return Number.isNaN(inicio) ? null : inicio
}

/** A meia-noite local de `dias − 1` dias atrás (hoje: `dias = 1`). */
function inicioDoPeriodo(agora: number, dias: number): number {
  const data = new Date(agora)
  data.setHours(0, 0, 0, 0)
  data.setDate(data.getDate() - (dias - 1))
  return data.getTime()
}

const DIAS_DO_PERIODO = { hoje: 1, '7d': 7, '30d': 30 } as const

/** Chegou ao contato: `respondeu`, ou a proposta enviada. */
const respondido = (atendimento: Atendimento): boolean => atendimento.desfecho === 'respondeu' || (atendimento.desfecho === 'propos' && atendimento.proposta === 'enviada')

export function totaisDe(atendimentos: readonly AtendimentoListado[]): AtendimentosTotais {
  const respondidos = atendimentos.filter(respondido).length
  let soma = 0
  let contados = 0
  for (const atendimento of atendimentos) {
    if (atendimento.antigo || atendimento.respondidoEm === undefined) continue
    soma += instante(atendimento.respondidoEm) - instante(atendimento.chegouEm)
    contados += 1
  }
  return { chegaram: atendimentos.length, respondidos, naoRespondidos: atendimentos.length - respondidos, esperaMediaMs: contados === 0 ? null : Math.round(soma / contados) }
}

export function createAtendimentosRegistro({ dir, antigas, now = Date.now }: AtendimentosRegistroOptions): AtendimentosRegistro {
  const file = join(dir, ATENDIMENTOS_FILE)
  let queue: Promise<unknown> = Promise.resolve()
  /** Linhas no arquivo, depois da primeira leitura. */
  let lines: number | null = null

  const serial = <T>(task: () => Promise<T>): Promise<T> => {
    const run = queue.then(task, task)
    queue = run.catch(() => undefined)
    return run
  }

  /**
   * Cada linha válida, na ordem do arquivo, com as chaves desconhecidas, e a menor marca de início. `lines` não conta as
   * marcas, que não são atendimento.
   */
  async function readAll(): Promise<{ registros: Atendimento[]; lines: number; marca: number | null }> {
    let raw: string
    try {
      raw = await readFile(file, 'utf8')
    } catch (error) {
      if (codigo(error) !== 'ENOENT') throw error
      return { registros: [], lines: 0, marca: null }
    }
    const rows = raw.split('\n').filter((row) => row.trim() !== '')
    const registros: Atendimento[] = []
    let marca: number | null = null
    let marcas = 0
    for (const row of rows) {
      let parsed: unknown
      try {
        parsed = JSON.parse(row) as unknown
      } catch {
        continue
      }
      const inicio = inicioDaMarca(parsed)
      if (inicio !== null) {
        marcas += 1
        if (marca === null || inicio < marca) marca = inicio
        continue
      }
      const registro = atendimentoRegistroSchema.safeParse(parsed)
      if (registro.success) registros.push(registro.data as Atendimento)
    }
    return { registros, lines: rows.length - marcas, marca }
  }

  /** A última versão de cada `id`, na ordem da última linha de cada um. */
  function ultimas(registros: readonly Atendimento[]): Atendimento[] {
    const porId = new Map<string, Atendimento>()
    for (const registro of registros) {
      porId.delete(registro.id)
      porId.set(registro.id, registro)
    }
    return [...porId.values()]
  }

  /** Reescreve o arquivo com a marca do corte (se houver) na primeira linha e os atendimentos que ficam. */
  async function compact(atuais: Atendimento[], desde: number | null): Promise<Atendimento[]> {
    let kept = atuais
    if (atuais.length > ATENDIMENTOS_MAX) {
      const recentes = new Set(
        atuais
          .map((registro, index) => ({ registro, index }))
          .sort((a, b) => instante(b.registro.chegouEm) - instante(a.registro.chegouEm) || b.index - a.index)
          .slice(0, ATENDIMENTOS_MAX)
          .map(({ registro }) => registro),
      )
      kept = atuais.filter((registro) => recentes.has(registro))
    }
    const temp = `${file}.tmp-${process.pid}-${randomUUID()}`
    const marca = desde === null ? '' : `${JSON.stringify({ inicio: new Date(desde).toISOString() })}\n`
    await writeFile(temp, marca + kept.map((registro) => `${JSON.stringify(registro)}\n`).join(''), { encoding: 'utf8', mode: 0o600 })
    await rename(temp, file)
    lines = kept.length
    return kept
  }

  /**
   * A última versão de cada atendimento e o corte das linhas antigas: a marca, ou o menor `registradoEm` das linhas
   * válidas (antes de qualquer descarte); compacta se passou do teto com folga.
   */
  async function load(): Promise<{ atuais: Atendimento[]; desde: number | null }> {
    const all = await readAll()
    lines = all.lines
    let desde: number | null = all.marca
    if (desde === null) {
      for (const registro of all.registros) {
        const registrado = instante(registro.registradoEm)
        if (desde === null || registrado < desde) desde = registrado
      }
    }
    const atuais = ultimas(all.registros)
    if (all.lines <= ATENDIMENTOS_MAX + REGISTRO_SLACK) return { atuais, desde }
    return { atuais: await compact(atuais, desde), desde }
  }

  /** O histórico antigo ilegível não apaga a lista: sem ele, só os atendimentos do registro. */
  async function lerAntigas(): Promise<readonly AtendimentoLogEntry[]> {
    try {
      return await antigas()
    } catch {
      return []
    }
  }

  return {
    gravar: (atendimento) =>
      serial(async () => {
        const parsed = atendimentoRegistroSchema.safeParse(atendimento)
        if (!parsed.success) return false
        await mkdir(dir, { recursive: true })
        if (lines === null) lines = (await readAll()).lines
        await appendFile(file, `${JSON.stringify(atendimentoConhecido(parsed.data as Atendimento))}\n`, { encoding: 'utf8', mode: 0o600 })
        lines += 1
        if (lines > ATENDIMENTOS_MAX + REGISTRO_SLACK) await load()
        return true
      }),

    obter: (id) =>
      serial(async () => {
        const { atuais } = await load()
        const registro = atuais.find((atual) => atual.id === id)
        return registro ? atendimentoConhecido(registro) : null
      }),

    abertos: (chatId) =>
      serial(async () => {
        const { atuais } = await load()
        return atuais.filter((registro) => registro.chatId === chatId && registro.respondidoEm === undefined && registro.encerradoEm === undefined).map(atendimentoConhecido)
      }),

    listar: (request) =>
      serial(async (): Promise<AtendimentosLista> => {
        const { atuais, desde } = await load()
        const novos: AtendimentoListado[] = atuais.map((registro) => ({ ...atendimentoConhecido(registro), abrirEm: registro.id }))
        const velhos = atendimentosDeLinhasAntigas(await lerAntigas()).filter((antigo) => desde === null || instante(antigo.chegouEm) < desde)
        const periodo = request?.periodo
        const corte = periodo === undefined || periodo === 'tudo' ? null : inicioDoPeriodo(now(), DIAS_DO_PERIODO[periodo])
        const filtrados = [...velhos, ...novos]
          .map((atendimento, index) => ({ atendimento, index }))
          .filter(
            ({ atendimento }) =>
              (request?.chatId === undefined || atendimento.chatId === request.chatId) &&
              (request?.agentId === undefined || atendimento.agentId === request.agentId) &&
              (request?.desfecho === undefined || atendimento.desfecho === request.desfecho) &&
              (corte === null || instante(atendimento.chegouEm) >= corte),
          )
          .sort((a, b) => instante(b.atendimento.chegouEm) - instante(a.atendimento.chegouEm) || b.index - a.index)
          .map(({ atendimento }) => atendimento)
        return { atendimentos: filtrados.slice(0, request?.limit ?? ATENDIMENTOS_LIST_DEFAULT), total: filtrados.length, totais: totaisDe(filtrados) }
      }),
  }
}

/** `scribe:atendimentos-list`: valida o pedido antes de ler qualquer coisa; fora do formato, `invalid`. */
export async function listarAtendimentosPedido(registro: Pick<AtendimentosRegistro, 'listar'>, request: unknown): Promise<AtendimentosListResult> {
  const parsed = atendimentosListRequestSchema.safeParse(request)
  if (!parsed.success) return { ok: false, error: 'invalid' }
  // Chave presente com `undefined` (o zod aceita) vale como ausente nos filtros.
  return { ok: true, ...(await registro.listar(parsed.data as AtendimentosListRequest | undefined)) }
}
