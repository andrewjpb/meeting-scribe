// Cadastro de agentes (contrato 23, CA1) em `userData/agents.json`. Gravação atômica (temporário + `rename`)
// em fila, como os outros stores. Na primeira vez (sem o arquivo), os três agentes de exemplo entram, editáveis
// e removíveis; depois disso o arquivo manda (apagar os exemplos não os traz de volta). Arquivo inválido: os
// agentes inválidos ficam de fora e o resto vale. Nome único (sem diferenciar maiúsculas); modelo só um dos que
// o perfil oferece; nenhuma conexão MCP (o contrato 21 ainda não existe). Contrato 222 (D6): cada gravação deixa ao
// lado o espelho `agents.espelho.json`, que a reconciliação da abertura (`main/recuperacao/`) compara. Sem Electron.
import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { z } from 'zod'
import { AGENTS_MAX, EXAMPLE_AGENTS, isOfferedModel, type Agent, type AgentInput, type AgentSaveResult } from '../../shared/automations'
import { agenteConhecido, agentInputSchema, agentSchema, automationIdSchema } from '../../shared/automations-schema'

export const AGENTS_FILE = 'agents.json'
export const AGENTS_VERSION = 1
/** Contrato 222 (D6): a última lista gravada pelo app, com o resumo dos bytes do `agents.json` que a acompanha. */
export const AGENTS_ESPELHO_FILE = 'agents.espelho.json'
export const AGENTS_ESPELHO_VERSION = 1

export interface AgentsEspelho {
  version: typeof AGENTS_ESPELHO_VERSION
  /** Resumo SHA-256 (hex) dos bytes do `agents.json` gravado junto. */
  sha256: string
  /** ISO 8601. */
  gravadoEm: string
  agents: unknown[]
}

/** O texto do `agents.json` (e do espelho), como o store sempre gravou. */
export const textoDoArquivo = (content: object): string => `${JSON.stringify(content, null, 2)}\n`

export const resumoDosBytes = (bytes: string | Buffer): string => createHash('sha256').update(bytes).digest('hex')

/** Gravação atômica (temporário + `rename`), `0600`; o temporário não fica para trás se o `rename` falhar. */
export async function gravarAtomico(file: string, text: string): Promise<void> {
  const temp = `${file}.tmp-${process.pid}-${randomUUID()}`
  try {
    await writeFile(temp, text, { encoding: 'utf8', mode: 0o600 })
    await rename(temp, file)
  } catch (error) {
    await rm(temp, { force: true }).catch(() => undefined)
    throw error
  }
}

/** Grava o espelho do `agents.json` cujos bytes são `conteudo`. */
export async function gravarEspelho(dir: string, conteudo: string | Buffer, agents: readonly unknown[], gravadoEm: string): Promise<void> {
  const espelho: AgentsEspelho = { version: AGENTS_ESPELHO_VERSION, sha256: resumoDosBytes(conteudo), gravadoEm, agents: [...agents] }
  await gravarAtomico(join(dir, AGENTS_ESPELHO_FILE), textoDoArquivo(espelho))
}

export interface AgentsStore {
  list(): Promise<Agent[]>
  get(id: string): Promise<Agent | null>
  /** Cria (`id: null`) ou troca; o pedido vem do formulário e é validado aqui. */
  save(input: unknown): Promise<AgentSaveResult>
  /** Só apaga; quem confere se uma tarefa usa o agente é o serviço das automações. */
  remove(id: unknown): Promise<boolean>
}

export interface AgentsStoreOptions {
  dir: string
  now?: () => number
  newId?: () => string
  /** Contrato 216 (D14): os agentes da primeira vez (sem o arquivo); padrão, os exemplos de hoje. */
  seed?: () => readonly Omit<AgentInput, 'id'>[]
}

const fileSchema = z.object({ version: z.literal(AGENTS_VERSION), agents: z.array(z.unknown()) })

/** Nome para comparar: sem espaços nas pontas e sem diferenciar maiúsculas. */
const nameKey = (name: string): string => name.trim().toLocaleLowerCase('pt-BR')

export function createFileAgentsStore({ dir, now = Date.now, newId = randomUUID, seed = () => EXAMPLE_AGENTS }: AgentsStoreOptions): AgentsStore {
  const file = join(dir, AGENTS_FILE)
  let queue: Promise<unknown> = Promise.resolve()
  let cache: Agent[] | null = null

  const serial = <T>(task: () => Promise<T>): Promise<T> => {
    const run = queue.then(task, task)
    queue = run.catch(() => undefined)
    return run
  }
  const stamp = (): string => new Date(now()).toISOString()

  async function write(agents: Agent[]): Promise<void> {
    await mkdir(dir, { recursive: true })
    const texto = textoDoArquivo({ version: AGENTS_VERSION, agents })
    const temp = `${file}.tmp-${process.pid}-${randomUUID()}`
    await writeFile(temp, texto, { encoding: 'utf8', mode: 0o600 })
    await rename(temp, file)
    cache = agents
    // D6: depois do `agents.json`; falhar aqui não desfaz nem derruba o salvamento.
    try {
      await gravarEspelho(dir, texto, agents, stamp())
    } catch (error) {
      console.warn(`[agents] o espelho não foi gravado (${error instanceof Error ? error.message : 'erro'})`)
    }
  }

  async function load(): Promise<Agent[]> {
    if (cache) return cache
    let raw: string
    try {
      raw = await readFile(file, 'utf8')
    } catch {
      // Primeira vez: os exemplos (ou, na instalação nova, os agentes prontos; contrato 216).
      const at = stamp()
      const seeded = seed().map((example): Agent => ({ ...example, id: newId(), scope: { ...example.scope }, output: { ...example.output }, mcpServers: [], createdAt: at, updatedAt: at }))
      await write(seeded)
      return seeded
    }
    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch {
      parsed = undefined
    }
    const content = fileSchema.safeParse(parsed)
    if (!content.success) {
      console.warn(`[agents] ${file} inválido; a lista fica vazia até o próximo salvar`)
      cache = []
      return cache
    }
    const agents: Agent[] = []
    for (const entry of content.data.agents) {
      const agent = agentSchema.safeParse(entry)
      if (agent.success && !agents.some((known) => known.id === agent.data.id)) agents.push(agent.data)
    }
    cache = agents
    return agents
  }

  return {
    // Contrato 224 (adendo 1): o cache guarda o agente como veio do arquivo (para a regravação); o app recebe só as chaves
    // conhecidas.
    list: () => serial(async () => (await load()).map(agenteConhecido)),

    get: (id) =>
      serial(async () => {
        const agents = await load()
        const agent = agents.find((known) => known.id === id)
        return agent ? agenteConhecido(agent) : null
      }),

    save: (input) =>
      serial(async (): Promise<AgentSaveResult> => {
        const parsed = agentInputSchema.safeParse(input)
        if (!parsed.success) return { ok: false, error: 'invalid' }
        const { id, ...fields } = parsed.data
        if (!isOfferedModel(fields.profile, fields.model)) return { ok: false, error: 'model' }
        const agents = await load()
        const at = stamp()
        if (agents.some((agent) => agent.id !== id && nameKey(agent.name) === nameKey(fields.name))) return { ok: false, error: 'duplicate' }
        const scope = fields.scope.kind === 'meetings' ? { kind: fields.scope.kind, meetingIds: fields.scope.meetingIds ?? [] } : { kind: fields.scope.kind }
        if (id === null) {
          if (agents.length >= AGENTS_MAX) return { ok: false, error: 'full' }
          const agent: Agent = { ...fields, scope, id: newId(), createdAt: at, updatedAt: at }
          await write([...agents, agent])
          return { ok: true, agent }
        }
        const current = agents.find((agent) => agent.id === id)
        if (!current) return { ok: false, error: 'missing' }
        const agent: Agent = { ...fields, scope, id, createdAt: current.createdAt, updatedAt: at }
        await write(agents.map((known) => (known.id === id ? agent : known)))
        return { ok: true, agent }
      }),

    remove: (input) =>
      serial(async () => {
        const id = automationIdSchema.safeParse(input)
        if (!id.success) return false
        const agents = await load()
        if (!agents.some((agent) => agent.id === id.data)) return false
        await write(agents.filter((agent) => agent.id !== id.data))
        return true
      }),
  }
}
