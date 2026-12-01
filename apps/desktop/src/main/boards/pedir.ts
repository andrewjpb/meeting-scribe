// Contrato 185 (D13, D15): o "Pedir um board…". Uma chamada ao modelo com a instrução do `board-spec`; resposta sem
// JSON, fora do esquema ou reprovada pelo catálogo ganha uma (e só uma) segunda chamada com os problemas e o começo da
// resposta anterior. Falha de transporte (`timeout`, `failed`, `agent`, `format`) não repara. Nada é gravado aqui: o
// rascunho vai para a prévia e só o "Salvar" chama o `scribe:boards-save` (N1). As dependências vêm de fora (o
// `index.ts` liga o `runClaudeOneShot`), para os testes usarem um `runOneShot` falso.
import { PEDIDO_MAX, type BoardsPedidoResult } from '../../shared/boards'
import type { Problema } from '../../shared/boards-catalogo'
import { diaNoFuso } from '../../shared/tarefas-logic'
import { boardSpecSystemPrompt, buildBoardSpecPrompt, buildBoardSpecRepair, lerBoardSpec, type BoardSpecLido } from '../claude-cli/boards'
import type { OneShotResult } from '../claude-cli/summary'

/** Cada chamada ao modelo (D13). */
export const BOARD_SPEC_TIMEOUT_MS = 60_000

export const PEDIDO_TEXTO = {
  invalido: `Escreva o pedido em até ${PEDIDO_MAX} caracteres.`,
  timeout: 'A IA demorou demais para responder. Tente de novo.',
  falhou: 'Não foi possível falar com a IA agora.',
  semClaude: 'O Claude não foi encontrado neste Mac. Veja em Configurações › Claude.',
} as const

export interface PedirBoardDeps {
  runOneShot(request: { systemPrompt: string; input: string; timeoutMs: number; signal: AbortSignal }): Promise<OneShotResult<string>>
  now(): number
  newId(): string
  timeZone(): string
  /** O app bloqueou enquanto o Claude respondia: a resposta é jogada fora (molde de `invites/suggest.ts`). */
  isLocked?: (() => boolean) | undefined
  log?: ((message: string) => void) | undefined
}

const DIAS_DA_SEMANA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado']

function diaDaSemana(dia: string): string {
  const [ano, mes, d] = dia.split('-').map(Number)
  return DIAS_DA_SEMANA[new Date(Date.UTC(ano ?? 1970, (mes ?? 1) - 1, d ?? 1)).getUTCDay()] ?? ''
}

const primeiroProblema = (problemas: readonly Problema[]): string => {
  const p = problemas[0]
  if (!p) return 'resposta fora do formato'
  return p.caminho ? `${p.caminho}: ${p.motivo}` : p.motivo
}

const transporte = (error: 'timeout' | 'format' | 'failed' | 'agent'): BoardsPedidoResult =>
  error === 'timeout' ? { ok: false, erro: 'timeout', mensagem: PEDIDO_TEXTO.timeout } : FALHOU

/** O resumo de uma leitura para o log: só contagens, nunca o texto do pedido nem o da resposta. */
const resumo = (lido: BoardSpecLido): string => (lido.ok ? `${lido.rascunho.widgets.length} widgets` : 'semDado' in lido ? 'sem dado' : `${lido.problemas.length} problemas`)

const FALHOU: BoardsPedidoResult = { ok: false, erro: 'falhou', mensagem: PEDIDO_TEXTO.falhou }

export async function pedirBoard(deps: PedirBoardDeps, pedido: string): Promise<BoardsPedidoResult> {
  const result = await pedirSemTrava(deps, pedido)
  // Bloqueado enquanto o Claude respondia: nada do rascunho volta à janela bloqueada.
  return deps.isLocked?.() ? FALHOU : result
}

async function pedirSemTrava(deps: PedirBoardDeps, pedido: string): Promise<BoardsPedidoResult> {
  const log = deps.log ?? (() => undefined)
  const aparado = pedido.trim()
  if (!aparado || aparado.length > PEDIDO_MAX) return { ok: false, erro: 'invalido', mensagem: PEDIDO_TEXTO.invalido }

  const hoje = diaNoFuso(deps.now(), deps.timeZone())
  const base = { pedido: aparado, hoje, diaSemana: diaDaSemana(hoje) }
  const systemPrompt = boardSpecSystemPrompt()
  const signal = new AbortController().signal

  type Chamada = { ok: true; texto: string; lido: BoardSpecLido } | { ok: false; error: 'timeout' | 'format' | 'failed' | 'agent' }
  const chamar = async (passo: 1 | 2, input: string): Promise<Chamada> => {
    const inicio = Date.now()
    const result = await deps.runOneShot({ systemPrompt, input, timeoutMs: BOARD_SPEC_TIMEOUT_MS, signal })
    const chamada: Chamada = result.ok ? { ok: true, texto: result.content, lido: lerBoardSpec(result.content, { now: deps.now(), newId: deps.newId }) } : result
    log(`[boards] pedir: chamada ${passo} em ${Date.now() - inicio} ms, ${chamada.ok ? resumo(chamada.lido) : chamada.error}`)
    return chamada
  }

  const primeira = await chamar(1, buildBoardSpecPrompt(base))
  if (!primeira.ok) return transporte(primeira.error)
  if (primeira.lido.ok) return { ok: true, rascunho: primeira.lido.rascunho, reparado: false }
  if ('semDado' in primeira.lido) return { ok: false, erro: 'sem-dado', mensagem: primeira.lido.semDado }
  // Bloqueado depois da primeira: não vale gastar o reparo.
  if (deps.isLocked?.()) return FALHOU

  const segunda = await chamar(2, buildBoardSpecRepair({ ...base, problemas: primeira.lido.problemas, anterior: primeira.texto }))
  if (!segunda.ok) return transporte(segunda.error)
  if (segunda.lido.ok) return { ok: true, rascunho: segunda.lido.rascunho, reparado: true }
  if ('semDado' in segunda.lido) return { ok: false, erro: 'sem-dado', mensagem: segunda.lido.semDado }
  return { ok: false, erro: 'invalido', mensagem: `A IA não montou um board válido: ${primeiroProblema(segunda.lido.problemas)}.` }
}
