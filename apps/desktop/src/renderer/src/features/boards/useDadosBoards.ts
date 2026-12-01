// Os dados do board aberto (contrato 184, D9): só os domínios que os widgets dele usam, lidos dos stores que já existem
// e atualizados pelos eventos que eles já ouvem. Nada de polling (R8): o objeto muda quando um store usado muda, e cada
// fatia mantém a referência quando o domínio dela não mudou (a grade recalcula só os widgets daquele domínio).
import { useCallback, useEffect, useMemo } from 'react'
import type { Board, DadosBoards, Dominio } from '@shared/boards'
import { montarNotificacoes } from '@shared/notificacoes'
import { useSettings } from '../../app/settingsStore'
import { usePainel } from '../email/painelStore'
import { useEmail } from '../email/emailStore'
import { useFunil } from '../funil/funilStore'
import { useAutomations } from '../agents/automationsStore'
import { useMeetingsOverview } from '../meetings/useMeetingsOverview'
import { useTarefas } from '../tarefas/tarefasStore'
import { useTriagem } from '../whatsapp/triagemStore'
import { useWhatsApp } from '../whatsapp/whatsappStore'
import { useMensagensBoards, watchMensagens } from './mensagensStore'

/** Os domínios que o board lê; `reunioes` puxa `tarefas` (as tarefas abertas de cada reunião), `texto` não lê nada. */
export function dominiosDoBoard(board: Pick<Board, 'widgets'> | null): Set<Dominio> {
  const dominios = new Set<Dominio>()
  for (const widget of board?.widgets ?? []) {
    const dominio = widget.consulta?.dominio
    if (widget.tipo === 'texto' || !dominio) continue
    dominios.add(dominio)
    if (dominio === 'reunioes') dominios.add('tarefas')
  }
  return dominios
}

/** A maior janela em dias dos widgets de `whatsapp-mensagens` (sem janela, 7). */
function janelaDasMensagens(board: Pick<Board, 'widgets'> | null): number {
  let dias = 0
  for (const widget of board?.widgets ?? []) {
    if (widget.consulta?.dominio === 'whatsapp-mensagens') dias = Math.max(dias, widget.consulta.janela?.dias ?? 7)
  }
  return dias
}

function diaLocal(ms: number): string {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const VAZIO = {} as const

type Fatias = { [K in Exclude<keyof DadosBoards, 'now' | 'hoje' | 'timeZone'>]: DadosBoards[K] | undefined }

/**
 * Os dados do motor com a hora de agora (a da mudança): só os domínios usados entram; os outros ficam ausentes (com
 * `exactOptionalPropertyTypes`, sem `undefined` explícito).
 */
function montarDados(hojeDasTarefas: string | null, fatias: Fatias): DadosBoards {
  const now = Date.now()
  const dados: DadosBoards = { now, hoje: hojeDasTarefas ?? diaLocal(now), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }
  if (fatias.whatsapp) dados.whatsapp = fatias.whatsapp
  if (fatias.whatsappMensagens) dados.whatsappMensagens = fatias.whatsappMensagens
  if (fatias.triagem) dados.triagem = fatias.triagem
  if (fatias.email !== undefined) dados.email = fatias.email
  if (fatias.tarefas) dados.tarefas = fatias.tarefas
  if (fatias.funil) dados.funil = fatias.funil
  if (fatias.reunioes) dados.reunioes = fatias.reunioes
  if (fatias.automacoes) dados.automacoes = fatias.automacoes
  if (fatias.notificacoes) dados.notificacoes = fatias.notificacoes
  return dados
}

export interface DadosDoBoard {
  dados: DadosBoards
  /** A hora da última mudança de `dados`. */
  atualizadoEm: number
  /** Relê o que os stores usados leem (o "Atualizar" do cabeçalho). */
  recarregar: () => void
}

export function useDadosBoards(board: Pick<Board, 'widgets'> | null): DadosDoBoard {
  const chave = [...dominiosDoBoard(board)].sort().join(',')
  const usa = useMemo(() => new Set(chave ? (chave.split(',') as Dominio[]) : []), [chave])
  const dias = janelaDasMensagens(board)
  const comWhatsApp = usa.has('whatsapp') || usa.has('whatsapp-mensagens') || usa.has('notificacoes')
  const comEmail = usa.has('email') || usa.has('email-contas')

  // Cada seletor devolve uma constante quando o domínio não é usado: o board não renderiza de novo por eles.
  const whatsappStatus = useWhatsApp((state) => (comWhatsApp ? state.status : null))
  const chats = useWhatsApp((state) => (usa.has('whatsapp') || usa.has('notificacoes') ? state.chats : null))
  const etiquetas = useTriagem((state) => (usa.has('whatsapp') || usa.has('notificacoes') ? state.etiquetas : VAZIO))
  const triagemStatus = useTriagem((state) => (usa.has('triagem') ? state.status : null))
  const painel = usePainel((state) => (comEmail ? state.view : null))
  const painelErro = usePainel((state) => (comEmail ? state.error : null))
  const tarefasView = useTarefas((state) => state.view)
  const funilView = useFunil((state) => (usa.has('funil') ? state.view : null))
  const automacoesLoaded = useAutomations((state) => (usa.has('automacoes') ? state.loaded : false))
  const automacoesTasks = useAutomations((state) => (usa.has('automacoes') ? state.tasks : null))
  const automacoesStatus = useAutomations((state) => (usa.has('automacoes') ? state.status : null))
  const emailAccounts = useEmail((state) => (usa.has('notificacoes') ? state.accounts : null))
  const emailFolders = useEmail((state) => (usa.has('notificacoes') ? state.folders : VAZIO))
  const incluirGrupos = useSettings((state) => (usa.has('notificacoes') ? state.settings.whatsappNotifyGroups : false))
  const janela = useMensagensBoards((state) => (dias > 0 ? state.porDias[dias] : undefined))
  const reunioes = useMeetingsOverview(usa.has('reunioes'))
  const conectado = whatsappStatus?.state === 'connected'

  // As conversas não vêm no `load()` do Shell (só o status): pede uma vez, quando conectado (como as Notificações).
  useEffect(() => {
    if ((usa.has('whatsapp') || usa.has('notificacoes')) && conectado && chats === null) void useWhatsApp.getState().loadChats()
  }, [usa, conectado, chats])
  // Email: o Painel carrega e ouve as mudanças enquanto o board estiver aberto.
  useEffect(() => {
    if (!comEmail) return
    const { load, subscribe } = usePainel.getState()
    const off = subscribe()
    void load()
    return off
  }, [comEmail])
  // Funil: a view carregada e acompanhada (o `useFunilView`, só quando o board usa).
  const comFunil = usa.has('funil')
  useEffect(() => {
    if (!comFunil) return
    const { load, watch } = useFunil.getState()
    const off = watch()
    void load()
    return off
  }, [comFunil])
  // Automações: o store se acompanha sozinho depois da primeira carga.
  useEffect(() => {
    if (usa.has('automacoes') && !useAutomations.getState().loaded) void useAutomations.getState().load()
  }, [usa])
  // Mensagens: a maior janela do board, com as mensagens novas entrando na hora.
  useEffect(() => {
    if (dias <= 0) return
    const off = watchMensagens()
    void useMensagensBoards.getState().carregar(dias)
    return off
  }, [dias])

  const whatsapp = useMemo<DadosBoards['whatsapp']>(() => {
    if (!usa.has('whatsapp') || whatsappStatus === null) return undefined
    if (!conectado) return { estado: 'desligado', chats: [], etiquetas }
    return chats === null ? undefined : { estado: 'ligado', chats, etiquetas }
  }, [usa, whatsappStatus, conectado, chats, etiquetas])
  const whatsappMensagens = useMemo<DadosBoards['whatsappMensagens']>(() => {
    if (!usa.has('whatsapp-mensagens')) return undefined
    // A ponte fora do ar já se sabe pelo status, sem esperar o canal.
    if (whatsappStatus !== null && !conectado) return { estado: 'desligado', mensagens: [] }
    if (!janela || janela.estado === 'carregando') return undefined
    return { estado: janela.estado, mensagens: janela.mensagens }
  }, [usa, whatsappStatus, conectado, janela])
  const triagem = useMemo<DadosBoards['triagem']>(() => (usa.has('triagem') ? { status: triagemStatus } : undefined), [usa, triagemStatus])
  const email = comEmail ? (painel ?? (painelErro ? null : undefined)) : undefined
  const tarefas = usa.has('tarefas') ? (tarefasView ?? undefined) : undefined
  const funil = comFunil ? (funilView ?? undefined) : undefined
  const listaReunioes = reunioes.list
  const reunioesDados = useMemo<DadosBoards['reunioes']>(
    () => (usa.has('reunioes') && listaReunioes !== null && tarefasView !== null ? { lista: listaReunioes, tarefas: tarefasView.tarefas } : undefined),
    [usa, listaReunioes, tarefasView],
  )
  const automacoes = useMemo<DadosBoards['automacoes']>(
    () => (automacoesLoaded && automacoesTasks !== null && automacoesStatus !== null ? { tasks: automacoesTasks, status: automacoesStatus } : undefined),
    [automacoesLoaded, automacoesTasks, automacoesStatus],
  )
  const notificacoes = useMemo<DadosBoards['notificacoes']>(() => {
    if (!usa.has('notificacoes')) return undefined
    const contas = (emailAccounts ?? []).map(({ account }) => ({ id: account.id, label: account.address }))
    return montarNotificacoes({ chats: chats ?? [], incluirGrupos, etiquetas, contas, folders: emailFolders })
  }, [usa, chats, incluirGrupos, etiquetas, emailAccounts, emailFolders])
  const hojeDasTarefas = tarefasView?.hoje ?? null

  const dados = useMemo(
    () => montarDados(hojeDasTarefas, { whatsapp, whatsappMensagens, triagem, email, tarefas, funil, reunioes: reunioesDados, automacoes, notificacoes }),
    [hojeDasTarefas, whatsapp, whatsappMensagens, triagem, email, tarefas, funil, reunioesDados, automacoes, notificacoes],
  )

  const retryReunioes = reunioes.retry
  const recarregar = useCallback((): void => {
    if (usa.has('whatsapp') || usa.has('notificacoes')) {
      if (useWhatsApp.getState().status?.state === 'connected') void useWhatsApp.getState().loadChats()
      void useTriagem.getState().load()
    }
    if (usa.has('triagem')) void useTriagem.getState().load()
    if (comEmail) void usePainel.getState().load()
    if (usa.has('tarefas')) void useTarefas.getState().load()
    if (comFunil) void useFunil.getState().load()
    if (usa.has('reunioes')) retryReunioes()
    if (usa.has('automacoes')) void useAutomations.getState().load()
    if (dias > 0) void useMensagensBoards.getState().carregar(dias)
  }, [usa, comEmail, comFunil, dias, retryReunioes])

  return { dados, atualizadoEm: dados.now, recarregar }
}
