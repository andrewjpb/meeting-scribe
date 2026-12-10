// Recuperação do atendimento a partir do `.corrupt-<ms>` (contrato 223, D9). Uma versão antiga que não entende o
// `atendimento.json` o guarda como `atendimento.json.corrupt-<ms>` e parte vazia; na volta, o que falta no arquivo atual
// sai do `.corrupt` mais novo que o esquema atual aceita. Só os carimbos acima de `corruptVistoAte` são examinados.
// Vínculos voltam desligados e sem pausa; nada do arquivo atual é apagado ou trocado (N4). Arquivo atual inválido:
// nada é tocado nem marcado. Sem Electron.
import { readdir, readFile, rename } from 'node:fs/promises'
import { join } from 'node:path'
import { ATENDIMENTO_FILE, ATENDIMENTO_VERSION } from '../../shared/atendimento'
import { atendimentoFileSchema } from '../../shared/atendimento-schema'
import { gravarAtomico, textoDoArquivo } from '../agents/store'
import { lerMarcador, marcarCorruptVisto } from './marcador'

type ArquivoAtendimento = ReturnType<typeof atendimentoFileSchema.parse>

const CORRUPT = new RegExp(`^${ATENDIMENTO_FILE.replace('.', '\\.')}\\.corrupt-(\\d+)$`)

const semArquivo = (error: unknown): boolean => typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT'

const ZERO = { agentes: 0, conversas: 0 }

/** O conteúdo do arquivo no esquema atual; `null` se não é JSON ou não passa. Erro de leitura sobe. */
async function lerValido(file: string): Promise<ArquivoAtendimento | null> {
  const raw = await readFile(file, 'utf8')
  let parsed: unknown
  try {
    parsed = JSON.parse(raw) as unknown
  } catch {
    return null
  }
  const content = atendimentoFileSchema.safeParse(parsed)
  return content.success ? content.data : null
}

export interface RecuperarAtendimentoOptions {
  /** `userData/whatsapp`, a pasta do `atendimento.json`. */
  dir: string
  /** A pasta do `recuperacao.json`. */
  userData: string
  now?: () => number
}

export async function recuperarAtendimento({ dir, userData, now = Date.now }: RecuperarAtendimentoOptions): Promise<{ agentes: number; conversas: number }> {
  let nomes: string[]
  try {
    nomes = await readdir(dir)
  } catch (error) {
    if (semArquivo(error)) return ZERO
    throw error
  }
  const vistoAte = lerMarcador(userData).corruptVistoAte
  const candidatos = nomes
    .map((nome) => ({ nome, carimbo: Number(CORRUPT.exec(nome)?.[1] ?? Number.NaN) }))
    .filter(({ carimbo }) => Number.isSafeInteger(carimbo) && carimbo > vistoAte)
    .sort((a, b) => b.carimbo - a.carimbo)
  const primeiro = candidatos[0]
  if (!primeiro) return ZERO
  const maiorCarimbo = primeiro.carimbo

  const file = join(dir, ATENDIMENTO_FILE)
  let atual: ArquivoAtendimento | null = null
  try {
    atual = await lerValido(file)
    // Arquivo atual que o app não entende: o store trata como hoje; nada é tocado nem marcado.
    if (!atual) return ZERO
  } catch (error) {
    if (!semArquivo(error)) throw error
  }

  let usado: { nome: string; conteudo: ArquivoAtendimento } | null = null
  for (const { nome } of candidatos) {
    const conteudo = await lerValido(join(dir, nome))
    if (conteudo) {
      usado = { nome, conteudo }
      break
    }
  }
  if (!usado) {
    await marcarCorruptVisto(userData, maiorCarimbo)
    return ZERO
  }

  const recuperado = usado.conteudo
  const base: ArquivoAtendimento = atual ?? { ...recuperado, agents: [], bindings: [] }
  const agents = [...base.agents]
  const idsAgentes = new Set(agents.map((agent) => agent.id))
  let agentes = 0
  for (const agent of recuperado.agents) {
    if (idsAgentes.has(agent.id)) continue
    idsAgentes.add(agent.id)
    agents.push(agent)
    agentes += 1
  }
  const bindings = [...base.bindings]
  const conversasAtuais = new Set(bindings.map((binding) => binding.chatId))
  let conversas = 0
  for (const binding of recuperado.bindings) {
    if (conversasAtuais.has(binding.chatId) || !idsAgentes.has(binding.agentId)) continue
    conversasAtuais.add(binding.chatId)
    // Nenhum vínculo recuperado volta ligado (N4): a pessoa religa conferindo.
    bindings.push({ ...binding, enabled: false, pausedUntil: null })
    conversas += 1
  }

  if (agentes + conversas > 0) {
    // A gravação é sempre a versão atual, como a do store.
    await gravarAtomico(file, textoDoArquivo({ ...base, version: ATENDIMENTO_VERSION, agents, bindings }))
    await rename(join(dir, usado.nome), join(dir, `${ATENDIMENTO_FILE}.recuperado-${now()}`))
  }
  await marcarCorruptVisto(userData, maiorCarimbo)
  return { agentes, conversas }
}
