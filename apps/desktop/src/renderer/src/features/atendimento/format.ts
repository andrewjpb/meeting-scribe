// Textos da aba "Atendimento" das Automações (contrato 142): quando aconteceu, em quantas conversas um agente atua, o
// nome da cópia de um agente e o rótulo de uma conversa. Contrato 235: as decisões do histórico com uma linha por
// atendimento (filtros, vazio, corte e o clique que abre a conversa). Tudo puro, testado em
// `test/renderer/atendimento-format.test.ts` e `test/renderer/atendimento-historico.test.tsx`.
import { ATENDIMENTO_DESFECHOS, ATENDIMENTO_NAME_MAX, type AtendimentoBinding, type AtendimentoListado, type AtendimentoModel } from '@shared/atendimento'
import { rotuloDesfecho } from '@shared/atendimento-texto'
import { ROUTE_PATHS, type WhatsAppNavigationState } from '@shared/routes'
import type { WhatsAppChat } from '@shared/whatsapp'

export const ATENDIMENTO_MODEL_LABELS: Readonly<Record<AtendimentoModel, string>> = { haiku: 'Haiku', sonnet: 'Sonnet' }

const pad = (value: number): string => String(value).padStart(2, '0')
const startOfDay = (date: Date): number => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()

/** "Hoje, 14:51", "Ontem, 23:10" ou "20/11, 09:02", no fuso local. */
export function logWhen(iso: string, now: Date): string {
  const date = new Date(iso)
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`
  // Arredonda: a troca de horário de verão deixa o dia com 23 ou 25 horas.
  const days = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000)
  if (days === 0) return `Hoje, ${time}`
  if (days === 1) return `Ontem, ${time}`
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}, ${time}`
}

/** "Nenhuma conversa", "1 conversa · Responder sozinho", "2 conversas · Rascunho", "3 conversas · Rascunho e sozinho". Só os ligados contam. */
export function agentUsage(agentId: string, bindings: readonly Pick<AtendimentoBinding, 'agentId' | 'enabled' | 'mode'>[]): string {
  const used = bindings.filter((binding) => binding.agentId === agentId && binding.enabled)
  if (used.length === 0) return 'Nenhuma conversa'
  const count = used.length === 1 ? '1 conversa' : `${used.length} conversas`
  const auto = used.some((binding) => binding.mode === 'auto')
  const draft = used.some((binding) => binding.mode === 'draft')
  return `${count} · ${auto && draft ? 'Rascunho e sozinho' : auto ? 'Responder sozinho' : 'Rascunho'}`
}

/** "Recados (cópia)", "Recados (cópia 2)"…, sem repetir nome (sem diferenciar maiúsculas) e até 60 caracteres. */
export function duplicateName(name: string, existing: readonly string[]): string {
  const taken = new Set(existing.map((item) => item.toLocaleLowerCase('pt-BR')))
  for (let n = 1; ; n++) {
    const suffix = n === 1 ? ' (cópia)' : ` (cópia ${n})`
    const candidate = `${name.slice(0, ATENDIMENTO_NAME_MAX - suffix.length).trimEnd()}${suffix}`
    if (!taken.has(candidate.toLocaleLowerCase('pt-BR'))) return candidate
  }
}

/** O nome da conversa na lista do WhatsApp; fora dela, o número (o id sem o "@…"). */
export function chatLabel(chatId: string, chats: readonly Pick<WhatsAppChat, 'id' | 'name'>[]): string {
  const name = chats.find((chat) => chat.id === chatId)?.name.trim()
  return name || (chatId.split('@')[0] ?? chatId)
}

/** Contrato 235: os filtros do histórico que contam como filtro (o período sempre existe e não conta). */
export const temFiltro = (filtros: { chatId?: string | undefined; agentId?: string | undefined; desfecho?: string | undefined }): boolean =>
  filtros.chatId !== undefined || filtros.agentId !== undefined || filtros.desfecho !== undefined

/** Por que a tabela está vazia: `nenhum` sem filtro nenhum (nem o período trocado), `filtros` com algum; `null` com linhas. */
export function vazioDoHistorico(total: number, filtros: { chatId?: string | undefined; agentId?: string | undefined; desfecho?: string | undefined; periodo: string }): 'nenhum' | 'filtros' | null {
  if (total > 0) return null
  return temFiltro(filtros) || filtros.periodo !== '7d' ? 'filtros' : 'nenhum'
}

/** "Mostrando os 200 mais recentes de 340."; `null` quando a lista traz todos. */
export const textoCorte = (mostrados: number, total: number): string | null => (total > mostrados ? `Mostrando os ${mostrados} mais recentes de ${total}.` : null)

type Opcao = { value: string; label: string }

/** "Todas as pessoas" e as conversas com vínculo, com atendimento na lista ou filtradas, pelo nome. */
export function opcoesPessoas(
  chatIds: { vinculos: readonly string[]; atendimentos: readonly string[]; filtrada?: string | undefined },
  chats: readonly Pick<WhatsAppChat, 'id' | 'name'>[],
): Opcao[] {
  const ids = [...new Set([...chatIds.vinculos, ...chatIds.atendimentos, ...(chatIds.filtrada ? [chatIds.filtrada] : [])])]
  const pessoas = ids.map((chatId) => ({ value: chatId, label: chatLabel(chatId, chats) })).sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'))
  return [{ value: '', label: 'Todas as pessoas' }, ...pessoas]
}

/** "Todos os agentes" e os agentes de atendimento, na ordem da lista. */
export const opcoesAgentes = (agents: readonly { id: string; name: string }[]): Opcao[] => [{ value: '', label: 'Todos os agentes' }, ...agents.map((agent) => ({ value: agent.id, label: agent.name }))]

/** "Todos os desfechos" e os seis. */
export const opcoesDesfechos = (): Opcao[] => [{ value: '', label: 'Todos os desfechos' }, ...ATENDIMENTO_DESFECHOS.map((desfecho) => ({ value: desfecho, label: rotuloDesfecho(desfecho) }))]

/** O período no segmentado do histórico ("Tudo" não aparece). */
export const PERIODOS_DO_HISTORICO = [
  { value: 'hoje', label: 'Hoje' },
  { value: '7d', label: '7 dias' },
  { value: '30d', label: '30 dias' },
] as const

/** Para onde o clique numa linha leva: a conversa, rolada até a mensagem. Sem `abrirEm`, a linha não abre. */
export function destinoDaLinha(a: Pick<AtendimentoListado, 'chatId' | 'abrirEm'>): { to: string; state: WhatsAppNavigationState } | null {
  return a.abrirEm ? { to: ROUTE_PATHS.whatsapp, state: { chatId: a.chatId, messageId: a.abrirEm } } : null
}

/** A tecla que abre a linha pelo teclado. */
export const teclaAbreALinha = (key: string): boolean => key === 'Enter'
