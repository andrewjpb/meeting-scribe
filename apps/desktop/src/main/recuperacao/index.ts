// Recuperação na abertura (contratos 222 e 223, D7): o que uma versão antiga do app descartou ao reescrever os arquivos
// volta antes de qualquer store ler, e o marcador abre o aviso quando algo voltou. Os agentes e o atendimento são
// recuperados um independente do outro: erro num não impede o outro. Nunca lança: o app abre de qualquer jeito.
// O log leva só contagens e o motivo, nunca conteúdo. Sem Electron.
import { join } from 'node:path'
import { WHATSAPP_DIR } from '../whatsapp/install'
import { reconciliarAgentes } from './agentes'
import { recuperarAtendimento } from './atendimento'
import { registrarRecuperacao } from './marcador'

export interface RecuperarDeps {
  /** A pasta de dados, onde fica o `recuperacao.json`. */
  userData: string
  /** A pasta do `agents.json` (no app, a própria pasta de dados). */
  agentsDir: string
  /** A pasta do `atendimento.json` (no app, `userData/whatsapp`, a mesma do store do atendimento). */
  atendimentoDir?: string
  now?: () => number
  log?: (message: string) => void
}

const motivo = (error: unknown): string => (error instanceof Error ? error.message : 'erro')

export async function recuperarAoAbrir({
  userData,
  agentsDir,
  atendimentoDir = join(userData, WHATSAPP_DIR),
  now = Date.now,
  log = (message) => console.warn(message),
}: RecuperarDeps): Promise<{ agentes: number; conversas: number }> {
  const total = { agentes: 0, conversas: 0 }
  try {
    total.agentes += (await reconciliarAgentes(agentsDir, { now })).recuperados
  } catch (error) {
    log(`[recuperacao] a recuperação dos agentes falhou (${motivo(error)})`)
  }
  try {
    const atendimento = await recuperarAtendimento({ dir: atendimentoDir, userData, now })
    total.agentes += atendimento.agentes
    total.conversas += atendimento.conversas
  } catch (error) {
    log(`[recuperacao] a recuperação do atendimento falhou (${motivo(error)})`)
  }
  if (total.agentes + total.conversas > 0) {
    try {
      await registrarRecuperacao(userData, total, now)
      log(`[recuperacao] voltaram ${total.agentes} agente(s) e ${total.conversas} conversa(s)`)
    } catch (error) {
      log(`[recuperacao] o marcador da recuperação não foi gravado (${motivo(error)})`)
    }
  }
  return total
}
