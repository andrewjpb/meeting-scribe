// Recuperação na abertura (contrato 222, D7): o que uma versão antiga do app descartou ao reescrever os arquivos volta
// antes de qualquer store ler, e o marcador abre o aviso quando algo voltou. Nunca lança: o app abre de qualquer jeito.
// O log leva só contagens e o motivo, nunca conteúdo. Sem Electron.
import { reconciliarAgentes } from './agentes'
import { registrarRecuperacao } from './marcador'

export interface RecuperarDeps {
  /** A pasta de dados, onde fica o `recuperacao.json`. */
  userData: string
  /** A pasta do `agents.json` (no app, a própria pasta de dados). */
  agentsDir: string
  now?: () => number
  log?: (message: string) => void
}

export async function recuperarAoAbrir({ userData, agentsDir, now = Date.now, log = (message) => console.warn(message) }: RecuperarDeps): Promise<{ agentes: number; conversas: number }> {
  try {
    const { recuperados } = await reconciliarAgentes(agentsDir, { now })
    const total = { agentes: recuperados, conversas: 0 }
    if (total.agentes + total.conversas > 0) {
      await registrarRecuperacao(userData, total, now)
      log(`[recuperacao] voltaram ${total.agentes} agente(s) e ${total.conversas} conversa(s)`)
    }
    return total
  } catch (error) {
    log(`[recuperacao] a recuperação falhou (${error instanceof Error ? error.message : 'erro'})`)
    return { agentes: 0, conversas: 0 }
  }
}
