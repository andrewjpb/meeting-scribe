// Reconciliação do `agents.json` com o espelho na abertura (contrato 222, D7 e D8). Roda antes de qualquer store ler
// e trabalha direto nos arquivos. Resumo diferente quer dizer que outro programa gravou o arquivo; se nenhum agente
// dele tem `character`, `fromTemplate` ou `tone`, quem gravou foi uma versão antiga, que descarta esses agentes ao ler,
// e eles voltam do espelho. Se algum tem, quem gravou entende os campos e o que falta foi apagado de propósito. Nunca
// apaga nem troca um agente que está no arquivo (N4). Sem Electron.
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { z } from 'zod'
import { agentSchema } from '../../shared/automations-schema'
import { AGENTS_ESPELHO_FILE, AGENTS_ESPELHO_VERSION, AGENTS_FILE, AGENTS_VERSION, gravarAtomico, gravarEspelho, resumoDosBytes, textoDoArquivo } from '../agents/store'

/** As chaves que só a 0.32.0 em diante grava. */
const CAMPOS_NOVOS = ['character', 'fromTemplate', 'tone'] as const

const arquivoSchema = z.object({ version: z.literal(AGENTS_VERSION), agents: z.array(z.unknown()) }).passthrough()
const espelhoSchema = z.object({ version: z.literal(AGENTS_ESPELHO_VERSION), sha256: z.string(), gravadoEm: z.string(), agents: z.array(z.unknown()) })

const objeto = (valor: unknown): valor is Record<string, unknown> => typeof valor === 'object' && valor !== null && !Array.isArray(valor)
const temCampoNovo = (valor: unknown): boolean => objeto(valor) && CAMPOS_NOVOS.some((campo) => Object.hasOwn(valor, campo))
const idDe = (valor: unknown): string | null => (objeto(valor) && typeof valor.id === 'string' ? valor.id : null)

const semArquivo = (error: unknown): boolean => objeto(error) && error.code === 'ENOENT'

export interface ReconciliarOptions {
  now?: () => number
}

export async function reconciliarAgentes(dir: string, { now = Date.now }: ReconciliarOptions = {}): Promise<{ recuperados: number }> {
  const file = join(dir, AGENTS_FILE)
  let bruto: Buffer
  try {
    bruto = await readFile(file)
  } catch (error) {
    // Instalação nova: a semeadura grava o arquivo e o espelho nasce junto.
    if (semArquivo(error)) return { recuperados: 0 }
    throw error
  }
  let lido: unknown
  try {
    lido = JSON.parse(bruto.toString('utf8'))
  } catch {
    lido = undefined
  }
  const arquivo = arquivoSchema.safeParse(lido)
  // Arquivo que o app não entende: nada é tocado (o store trata como hoje).
  if (!arquivo.success) return { recuperados: 0 }
  const agentes = arquivo.data.agents
  const gravadoEm = (): string => new Date(now()).toISOString()

  let espelho: z.infer<typeof espelhoSchema> | null = null
  try {
    const parsed = espelhoSchema.safeParse(JSON.parse(await readFile(join(dir, AGENTS_ESPELHO_FILE), 'utf8')) as unknown)
    if (parsed.success) espelho = parsed.data
  } catch {
    espelho = null
  }
  const refletirArquivo = (): Promise<void> => gravarEspelho(dir, bruto, agentes, gravadoEm())

  if (!espelho) {
    await refletirArquivo()
    return { recuperados: 0 }
  }
  if (espelho.sha256 === resumoDosBytes(bruto)) return { recuperados: 0 }
  if (agentes.some(temCampoNovo)) {
    await refletirArquivo()
    return { recuperados: 0 }
  }

  const ids = new Set(agentes.map(idDe).filter((id): id is string => id !== null))
  const voltam: unknown[] = []
  for (const entrada of espelho.agents) {
    const id = idDe(entrada)
    if (id === null || ids.has(id) || !temCampoNovo(entrada)) continue
    const agente = agentSchema.safeParse(entrada)
    if (!agente.success) continue
    ids.add(id)
    voltam.push(agente.data)
  }
  if (voltam.length === 0) {
    await refletirArquivo()
    return { recuperados: 0 }
  }
  const lista = [...agentes, ...voltam]
  const texto = textoDoArquivo({ ...arquivo.data, agents: lista })
  await gravarAtomico(file, texto)
  await gravarEspelho(dir, texto, lista, gravadoEm())
  return { recuperados: voltam.length }
}
