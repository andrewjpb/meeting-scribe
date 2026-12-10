// Agentes prontos na instalação nova (contrato 216, D13 a D15). A pergunta "é instalação nova?" é feita uma vez, no
// `whenReady`, antes de qualquer store gravar (`decidirInstalacao`), e a resposta fica no marcador
// `userData/agentes-prontos.json` para nunca mais ser refeita. Instalação nova ganha os seis prontos (Beto, Bia e Tuca
// em Agentes; Capi, Jaci e Gui em Atendimento) pelo mesmo `save` de um agente criado à mão; instalação que já existia
// nunca ganha agente sozinho (R14). Nada aqui cria agendamento, liga conversa nem aceita risco (N8). O log leva só o id
// do modelo, nunca texto. Sem Electron.
import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { mkdir, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { z } from 'zod'
import { modeloComoPedido, modeloPronto, SEMEADOS_NA_INSTALACAO, type ModeloAtendimento, type ModeloAutomacao } from '../../shared/agentes-prontos'
import type { AtendimentoAgentSaveResult, AtendimentoState } from '../../shared/atendimento'
import type { Agent, AgentInput, AgentSaveResult } from '../../shared/automations'
import type { CharacterId } from '../../shared/personagens'

/** D13: qualquer um destes em `userData` quer dizer que o app já foi usado. Os arquivos do próprio Electron não contam. */
export const SINAIS_DE_USO = ['settings.json', 'agents.json', 'schedules.json', 'meetings.json', 'meetings', 'chats', 'chat-corpus', 'whatsapp', 'email', 'tarefas.json', 'funil.json', 'lock.json'] as const

export const AGENTES_PRONTOS_FILE = 'agentes-prontos.json'
export const AGENTES_PRONTOS_VERSION = 1

export type Instalacao = 'nova' | 'existente'

export interface MarcadorProntos {
  version: typeof AGENTES_PRONTOS_VERSION
  instalacao: Instalacao
  /** ISO 8601. */
  decididoEm: string
  /** D15 (decisão 11): a faixa da instalação nova, uma decisão só para as duas abas. */
  faixaAberta: boolean
}

const marcadorSchema = z
  .object({ version: z.literal(AGENTES_PRONTOS_VERSION), instalacao: z.enum(['nova', 'existente']), decididoEm: z.string(), faixaAberta: z.boolean() })
  .strict()

/** Síncrona: chamada no `whenReady` antes de `createAppServices`. */
export function decidirInstalacao(userData: string): Instalacao {
  return SINAIS_DE_USO.some((sinal) => existsSync(join(userData, sinal))) ? 'existente' : 'nova'
}

export const temMarcador = (userData: string): boolean => existsSync(join(userData, AGENTES_PRONTOS_FILE))

/** O marcador gravado; `null` sem o arquivo ou com ele inválido. */
export function lerMarcador(userData: string): MarcadorProntos | null {
  try {
    const parsed = marcadorSchema.safeParse(JSON.parse(readFileSync(join(userData, AGENTES_PRONTOS_FILE), 'utf8')) as unknown)
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

/** Gravação atômica (temporário + `rename`), `0600`. */
export async function gravarMarcador(userData: string, marcador: MarcadorProntos): Promise<void> {
  await mkdir(userData, { recursive: true })
  const file = join(userData, AGENTES_PRONTOS_FILE)
  const temp = `${file}.tmp-${process.pid}-${randomUUID()}`
  await writeFile(temp, `${JSON.stringify(marcador, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
  await rename(temp, file)
}

/** D14: o `seed` do store de agentes na instalação nova: os três prontos de Automações no lugar dos exemplos. */
export const seedDaInstalacaoNova = (): Omit<AgentInput, 'id'>[] => SEMEADOS_NA_INSTALACAO.automacoes.map((id) => (modeloPronto(id) as ModeloAutomacao).agente)

/** O que a semeadura usa das Automações: o `list` e o `save` do store (ou do serviço, que avisa as janelas). */
export interface DestinoAutomacoes {
  list(): Promise<readonly Pick<Agent, 'name' | 'fromTemplate'>[]>
  save(input: unknown): Promise<AgentSaveResult>
}

/** O que a semeadura usa do atendimento: o estado e o `saveAgent` do store. */
export interface DestinoAtendimento {
  state(): Promise<AtendimentoState>
  saveAgent(input: unknown): Promise<AtendimentoAgentSaveResult>
}

export interface SemearDeps {
  agents: DestinoAutomacoes
  atendimento: DestinoAtendimento
  /** Grava o marcador depois da semeadura, mesmo se ela falhar em parte (no máximo uma tentativa, D13). */
  marcador?: (() => Promise<void>) | undefined
  log?: (message: string) => void
}

/** Cria, em ordem, os três de Automações e os três de atendimento que ainda não existem (pelo `fromTemplate`). */
export async function semearAgentesProntos({ agents, atendimento, marcador, log = () => undefined }: SemearDeps): Promise<{ automacoes: number; atendimento: number }> {
  const criados = { automacoes: 0, atendimento: 0 }
  const recusou = (id: CharacterId, motivo: unknown): void => log(`[agentes-prontos] ${id} não foi criado (${motivo instanceof Error ? 'erro' : String(motivo)})`)
  try {
    for (const id of SEMEADOS_NA_INSTALACAO.automacoes) {
      try {
        const lista = await agents.list()
        if (lista.some((agent) => agent.fromTemplate === id)) continue
        const result = await agents.save(
          modeloComoPedido(
            modeloPronto(id) as ModeloAutomacao,
            lista.map((agent) => agent.name),
          ),
        )
        if (result.ok) criados.automacoes++
        else recusou(id, result.error)
      } catch (error) {
        recusou(id, error)
      }
    }
    for (const id of SEMEADOS_NA_INSTALACAO.atendimento) {
      try {
        const { agents: lista } = await atendimento.state()
        if (lista.some((agent) => agent.fromTemplate === id)) continue
        const result = await atendimento.saveAgent(
          modeloComoPedido(
            modeloPronto(id) as ModeloAtendimento,
            lista.map((agent) => agent.name),
          ),
        )
        if (result.ok) criados.atendimento++
        else recusou(id, result.error)
      } catch (error) {
        recusou(id, error)
      }
    }
  } finally {
    if (marcador) await marcador()
  }
  return criados
}

export interface IniciarDeps {
  agents: DestinoAutomacoes
  atendimento: DestinoAtendimento
  now?: () => number
  log?: (message: string) => void
}

/**
 * Uma vez por instalação: com o marcador gravado, nada; instalação que já existia só grava o marcador (sem faixa);
 * instalação nova semeia e grava o marcador com a faixa aberta.
 */
export async function iniciarAgentesProntos(userData: string, decisao: Instalacao, { agents, atendimento, now = Date.now, log }: IniciarDeps): Promise<{ automacoes: number; atendimento: number } | null> {
  if (temMarcador(userData)) return null
  const decididoEm = new Date(now()).toISOString()
  if (decisao === 'existente') {
    await gravarMarcador(userData, { version: AGENTES_PRONTOS_VERSION, instalacao: 'existente', decididoEm, faixaAberta: false })
    return null
  }
  return semearAgentesProntos({
    agents,
    atendimento,
    marcador: () => gravarMarcador(userData, { version: AGENTES_PRONTOS_VERSION, instalacao: 'nova', decididoEm, faixaAberta: true }),
    ...(log ? { log } : {}),
  })
}

/** D15: fechar a faixa numa aba fecha nas duas, e ela não volta. */
export async function fecharFaixa(userData: string, now: () => number = Date.now): Promise<{ ok: boolean }> {
  const atual = lerMarcador(userData)
  await gravarMarcador(userData, atual ? { ...atual, faixaAberta: false } : { version: AGENTES_PRONTOS_VERSION, instalacao: 'existente', decididoEm: new Date(now()).toISOString(), faixaAberta: false })
  return { ok: true }
}

/** `scribe:agentes-prontos-estado`. */
export const estadoDaFaixa = (userData: string): { faixaAberta: boolean } => ({ faixaAberta: lerMarcador(userData)?.faixaAberta ?? false })
