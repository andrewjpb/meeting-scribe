// Marcador da recuperação na volta de versão (contrato 222, D10): `userData/recuperacao.json`. Guarda se o aviso está
// aberto, quanto voltou desde a última vez que a pessoa o fechou e até onde os `.corrupt-<ms>` do atendimento já foram
// examinados. Arquivo ausente ou inválido vale o padrão, sem lançar. Gravação atômica, `0600`. Sem Electron.
import { readFileSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { z } from 'zod'
import { gravarAtomico, textoDoArquivo } from '../agents/store'

export const RECUPERACAO_FILE = 'recuperacao.json'
export const RECUPERACAO_VERSION = 1

export interface MarcadorRecuperacao {
  version: typeof RECUPERACAO_VERSION
  avisoAberto: boolean
  agentes: number
  conversas: number
  /** ISO 8601 da última recuperação; `null` antes da primeira. */
  em: string | null
  /** Carimbo (ms) do `.corrupt-<ms>` mais novo já examinado. */
  corruptVistoAte: number
}

const contagem = z.number().int().min(0)
const marcadorSchema = z
  .object({ version: z.literal(RECUPERACAO_VERSION), avisoAberto: z.boolean(), agentes: contagem, conversas: contagem, em: z.string().nullable(), corruptVistoAte: z.number().min(0) })
  .strict()

const PADRAO: MarcadorRecuperacao = { version: RECUPERACAO_VERSION, avisoAberto: false, agentes: 0, conversas: 0, em: null, corruptVistoAte: 0 }

export function lerMarcador(dir: string): MarcadorRecuperacao {
  try {
    const parsed = marcadorSchema.safeParse(JSON.parse(readFileSync(join(dir, RECUPERACAO_FILE), 'utf8')) as unknown)
    return parsed.success ? parsed.data : { ...PADRAO }
  } catch {
    return { ...PADRAO }
  }
}

async function gravar(dir: string, marcador: MarcadorRecuperacao): Promise<MarcadorRecuperacao> {
  await mkdir(dir, { recursive: true })
  await gravarAtomico(join(dir, RECUPERACAO_FILE), textoDoArquivo(marcador))
  return marcador
}

/** Com o aviso aberto, soma ao que ele já mostra; fechado, substitui. Abre o aviso. */
export function registrarRecuperacao(dir: string, { agentes, conversas }: { agentes: number; conversas: number }, now: () => number = Date.now): Promise<MarcadorRecuperacao> {
  const atual = lerMarcador(dir)
  const base = atual.avisoAberto ? atual : { agentes: 0, conversas: 0 }
  return gravar(dir, { ...atual, avisoAberto: true, agentes: base.agentes + agentes, conversas: base.conversas + conversas, em: new Date(now()).toISOString() })
}

/** Fecha o aviso e zera as contagens; `corruptVistoAte` (e a data da última recuperação) ficam. */
export function fecharAviso(dir: string): Promise<MarcadorRecuperacao> {
  return gravar(dir, { ...lerMarcador(dir), avisoAberto: false, agentes: 0, conversas: 0 })
}

/** Nunca volta para trás. */
export async function marcarCorruptVisto(dir: string, ms: number): Promise<MarcadorRecuperacao> {
  const atual = lerMarcador(dir)
  return ms > atual.corruptVistoAte ? gravar(dir, { ...atual, corruptVistoAte: ms }) : atual
}
