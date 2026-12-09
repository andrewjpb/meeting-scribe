// O que a tela "Perguntar" e a aba "Perguntar" do detalhe pedem ao main (contrato 15, CA2 a CA7). Uma
// conversa tem no máximo um processo do `claude`, aberto na primeira pergunta e mantido entre as perguntas.
// Fechar a conversa mata o processo (depois da resposta em curso); sair da tela mata em 5 min; sair do app
// mata na hora. A pergunta é gravada antes de ir ao processo; a resposta, quando termina (inteira, parada ou
// com erro). Sem o `claude`, nada é gravado nem enviado. Sem Electron: `claude`, relógio e eventos chegam
// injetados.
//
// Contrato 16: o raciocínio, os passos, as negações e os detalhes da resposta vão à tela enquanto chegam e
// ficam gravados com ela. A conversa da tela tem escopo (todas, 7 dias, 30 dias ou as escolhidas: as três
// últimas rodam numa pasta só com aquelas reuniões) e modelo; trocar um ou outro fecha o processo (depois da
// resposta em curso) e a próxima pergunta abre outro com o histórico. "Refazer" tira a última resposta e
// pergunta de novo num processo novo, só desta conversa.
//
// Contrato 17: com a "Conexão com o Claude" no agente (padrão), a conversa fala ACP com o adaptador oficial
// (`acp/chat.ts`), uma sessão por conversa no mesmo ciclo de vida; trocar o modelo ou "Pensar mais" vale na
// mesma sessão, pelo protocolo. Com "Linha de comando", nada muda. Uma conversa aberta num transporte e
// perguntada depois da troca nas Configurações recomeça no outro, com o histórico.
//
// Contrato 25: com `assistant`, a conversa da tela "Assistente" roda sempre numa pasta própria (as reuniões do
// escopo), que a cada pergunta recebe de novo as fontes do app (estado, guia, automações, WhatsApp), com a
// instrução do Assistente. Os blocos `lap-acao` do fim da resposta viram ações propostas, gravadas com ela; nenhuma
// roda aqui. A conversa de uma reunião e as conversas criadas pelas automações não passam por isso.
//
// Contrato 45 (CA7): o Assistente também pode pedir uma ferramenta do app (só leitura: buscar e ler emails) com um
// bloco `lap-ferramenta` no fim da resposta; ela roda aqui e a resposta continua na mesma sessão (`tools.ts`).
//
// Contrato 47: a sessão ACP do Assistente abre com as ferramentas do navegador só se "Ativar ponte" (`navegadorPlugin`)
// estiver ligado e a extensão conectada naquele momento; sem isso, abre como antes. A conversa já aberta segue como
// abriu: a ponte que cai no meio vira erro da ferramenta, explicado ao agente.
//
// Contrato 56: a ferramenta recebe o turno (a conversa, o pedido e o sinal do "Parar"). O turno que usa uma ferramenta de
// organizar o email tem até 40 rodadas; "Parar" também aborta a ferramenta em curso (e conta como parada mesmo sem o
// motor responder); os cartões que a ferramenta monta (o lote) entram no fim da resposta; e o fim do turno (parado ou
// não) é avisado a `assistant.endTurn`, antes de a resposta ser gravada.
//
// Contrato 149 (CA13): no turno em que uma ferramenta de mídia devolveu resultado, ou em que a IA leu um arquivo de mídia
// da pasta, as ferramentas que mudam (`changes`) ou criam (`creates`) algo não rodam: o modelo recebe a recusa e pede à
// pessoa que confirme numa nova pergunta. As de leitura continuam.
//
// Contrato 196: a pergunta da conversa do Assistente pode levar anexos (os ids do que está em preparo na guarda, com o texto
// vazio quando há ao menos um). Antes de gravar, a guarda os passa a enviados (`claim`, tudo ou nada); a pergunta guarda o
// nome, o tipo e o tamanho. A cada pergunta, os enviados da conversa vão à pasta dela (`attachment-turn.ts`) e a linha dos
// anexos vai no fim do texto que o modelo recebe; o texto gravado, o pedido da ferramenta e a pergunta do `extract`
// continuam só o da pessoa. A pergunta com anexo começa como a que já viu mídia (D8). Excluir a conversa leva os anexos.
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { ACTIONS_PER_MESSAGE_MAX, withoutActionBlocks, type ChatAction } from '../../shared/assistant'
import {
  CHAT_SOURCE_KINDS,
  CHAT_TEXT_MAX,
  CHAT_TITLE_MAX,
  chatSourcesOf,
  chatTitle,
  chatTitleOf,
  chatWhatsAppModeOf,
  type Chat,
  type ChatDetail,
  type ChatEvent,
  type ChatListItem,
  type ChatMessage,
  type ChatMeta,
  type ChatPlanEntry,
  type ChatProgress,
  type ChatScope,
  type ChatSendResult,
  type ChatStep,
} from '../../shared/chat'
import { CHAT_ATTACHMENT_ID_PATTERN, CHAT_ATTACHMENTS_PER_QUESTION_MAX, type ChatAttachmentInfo } from '../../shared/chat-attachments'
import type { ClaudeLocateResult } from '../../shared/claude-cli'
import { CHAT_MODELS, type ChatModel, type ClaudeTransport } from '../../shared/settings-defaults'
import { MCP_APPROVAL_DECISIONS } from '../../shared/mcp'
import { WHATSAPP_DEFAULT_SCOPE_DAYS } from '../../shared/whatsapp'
import type { AcpOpenResult, AcpSessionRequest } from '../acp/agent'
import { AcpChat, type ChatEngine } from '../acp/chat'
import { assistantSystemPrompt, ClaudeChat, isMediaReadStep, type ChatAnswer } from '../claude-cli/chat'
import { claudeEnv } from '../claude-cli/locate'
import type { SpawnClaude, Timers } from '../claude-cli/translator'
import type { MeetingsStore } from '../meetings/store'
import type { SettingsStore } from '../settings/store'
import { actionsHistory } from './actions'
import { historyAttachmentsLine, prepareAttachmentsTurn, questionForModel } from './attachment-turn'
import type { ChatAttachmentsForService } from './attachments'
import { toolCallOf, toolFollowUp, TOOL_ROUNDS_MAX, toolsInstructions, withoutToolCalls, type AssistantTool, type ToolResult } from './tools'
import { scopeMeetingIds, type ChatCorpus } from './corpus'
import { chatIdSchema, chatScopeSchema, type ChatStore } from './store'

/**
 * Contrato 45 (CA7): os detalhes de duas rodadas da mesma resposta somados: custo, tokens, tempo e turnos; as reuniões
 * consultadas sem repetir, na ordem; o modelo é o da última.
 */
export function sumMeta(a: ChatMeta, b: ChatMeta): ChatMeta {
  return {
    model: b.model || a.model,
    durationMs: a.durationMs + b.durationMs,
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    cacheReadTokens: a.cacheReadTokens + b.cacheReadTokens,
    costUsd: a.costUsd + b.costUsd,
    turns: a.turns + b.turns,
    consulted: [...new Set([...a.consulted, ...b.consulted])],
  }
}

/** Contrato 149 (CA13): a nota da ferramenta que muda ou cria algo, pedida numa pergunta que já viu mídia. */
export const MEDIA_ACTION_REFUSAL = 'Recusado: nesta pergunta uma mídia foi aberta. Diga à pessoa o que você faria e peça que ela confirme numa nova pergunta.'

/** Fora da tela do chat por 5 min: o processo da conversa morre. */
export const CHAT_LEAVE_MS = 5 * 60_000

export interface ChatServiceDeps {
  store: ChatStore
  corpus: Pick<ChatCorpus, 'dir' | 'ensure' | 'scope' | 'scopeMany' | 'dropScope' | 'remove'> & Partial<Pick<ChatCorpus, 'reindexScope' | 'refreshScope'>>
  /**
   * Contrato 24 (CA5): as conversas do WhatsApp escolhidas vão como `.md` para a pasta de escopo da conversa. Só
   * leitura: o chat não tem acesso ao envio.
   */
  whatsapp?: { exportChats(folder: string, chatIds: readonly string[], days: number): Promise<string[]> }
  /**
   * Contrato 25: o Assistente. `prepare` escreve as fontes do app na pasta da conversa antes de cada pergunta;
   * `extract` tira os blocos de ação do fim da resposta e devolve as ações validadas. Sem ele, a tela segue o chat
   * dos contratos 15 a 24. Contrato 168: `extract` recebe a conversa (os anexos das pastas resolvem pelo índice dela). Contrato 192 (D3):
   * e a pergunta da pessoa que disparou a resposta, e se o turno leu mídia ou material (`mediaSeen`, do contrato 149).
   */
  assistant?: {
    prepare(folder: string, scope: ChatScope): Promise<unknown>
    extract(text: string, chatId: string, pergunta: string, midiaNoTurno: boolean): Promise<{ text: string; actions: ChatAction[] }>
    /**
     * Contrato 45 (CA7): as ferramentas do app (só leitura) que a conversa do Assistente pode pedir no fim da
     * resposta (`tools.ts`), pelo escopo (a fonte desligada não dá ferramenta). Relidas a cada pergunta; sem elas,
     * nenhum pedido de ferramenta roda.
     */
    tools?: (scope: ChatScope) => readonly AssistantTool[]
    /** Contrato 56: o turno terminou (`stopped`: "Parar", conversa excluída ou erro no meio); antes de gravar a resposta. */
    endTurn?: (turn: { chatId: string; turnId: string }, outcome: 'done' | 'stopped') => Promise<void>
  }
  /**
   * Contrato 196: a guarda dos anexos da pergunta (contrato 195) e o transcritor do áudio anexado, que só roda quando a
   * pergunta é enviada. Sem ela, a pergunta com anexo é recusada.
   */
  attachments?: ChatAttachmentsForService & { transcribe(bytes: Uint8Array): Promise<string> }
  settings: Pick<SettingsStore, 'get'>
  meetings: Pick<MeetingsStore, 'get' | 'list'>
  /** "Copiar" de uma resposta (a área de transferência do main). */
  clipboard?: { writeText: (text: string) => void }
  /** O mesmo `locate` do tradutor e do resumo. */
  locate: () => Promise<ClaudeLocateResult>
  spawn: SpawnClaude
  baseEnv: NodeJS.ProcessEnv
  /**
   * Fábrica de sessões do ACP (contrato 17) para o `claude` encontrado. Sem ela, a conversa usa sempre a
   * linha de comando.
   */
  openAcp?: (claudePath: string) => (request: AcpSessionRequest) => Promise<AcpOpenResult>
  /** Contrato 47: a ponte do navegador (contrato 46); a extensão conectada agora. Sem ela, nunca há navegador. */
  navegador?: { connected(): boolean }
  /** Resposta crescendo ou terminada, para todas as janelas. */
  onEvent: (event: ChatEvent) => void
  log?: (message: string) => void
  now?: () => number
  newId?: () => string
  timers?: Timers
  idleTimeoutMs?: number
  leaveMs?: number
}

export interface ChatService {
  /** Conversas da tela (`meetingId: null`) ou da aba de uma reunião. */
  list(request: unknown): Promise<ChatListItem[]>
  /** Abrir uma conversa cancela o fim marcado por `leave`. */
  get(id: unknown): Promise<Chat | null>
  /** Grava a pergunta e começa a responder; a resposta chega por `onEvent`. */
  send(request: unknown): Promise<ChatSendResult>
  /** Renomear, trocar o escopo ou o modelo; `null` se a conversa não existe. */
  update(request: unknown): Promise<Chat | null>
  /** "Refazer" / "Tentar de novo" / ↑ (com o texto novo): a última resposta sai e a pergunta vai de novo. */
  redo(request: unknown): Promise<ChatSendResult>
  /** "Copiar" uma resposta: o texto dela na área de transferência. */
  copy(request: unknown): Promise<boolean>
  /** "Parar": a resposta em curso termina como `stopped` e o processo morre. */
  stop(id: unknown): boolean
  /** Fechar a conversa (trocar de conversa, "Nova conversa"): o processo morre, depois da resposta em curso. */
  close(id: unknown): void
  /** Sair da tela: o processo morre em 5 min, se a conversa não for aberta de novo. */
  leave(id: unknown): void
  /** Janela principal fechada (o app segue aberto no macOS): `leave` em todas as conversas abertas. */
  leaveAll(): void
  /** Excluir a conversa: mata o processo e apaga o arquivo. */
  remove(id: unknown): Promise<boolean>
  /** Excluir a reunião: as conversas dela (com os processos) e o `.md` do acervo. */
  removeMeeting(meetingId: string): Promise<void>
  /** Teste: termina quando a resposta em curso daquela conversa for gravada. */
  settled(id: string): Promise<void>
  /** Processos vivos (teste e smoke). */
  sessions(): string[]
  /** Sair do app: mata todos os processos. */
  dispose(): void
  /** Contrato 21: a resposta ao cartão de aprovação de uma ferramenta MCP; `false` se ele já saiu. */
  answerApproval(request: unknown): boolean
  /**
   * Contrato 21: os servidores MCP mudaram (ligar, desligar, regra, salvar, remover): toda sessão aberta fecha (a em curso,
   * depois da resposta) e a próxima pergunta abre outra com o que vale agora.
   */
  mcpChanged(): void
}

const listSchema = z.object({ meetingId: z.string().min(1).max(200).nullable() }).strict()
const questionSchema = z
  .string()
  .max(CHAT_TEXT_MAX)
  .refine((value) => value.trim() !== '')
/**
 * Contrato 196 (R7, R8): com anexos (1 a 8 ids, só na conversa do Assistente e só com a guarda), o texto pode ser vazio; sem
 * eles, vale o `questionSchema` de sempre.
 */
function sendSchemaOf(attachmentsOn: boolean) {
  return z
    .object({
      chatId: chatIdSchema.nullable(),
      meetingId: z.string().min(1).max(200).nullable(),
      text: z.string().max(CHAT_TEXT_MAX),
      scope: chatScopeSchema.optional(),
      model: z.enum(CHAT_MODELS).optional(),
      thinkMore: z.boolean().optional(),
      attachments: z.array(z.string().regex(CHAT_ATTACHMENT_ID_PATTERN)).min(1).max(CHAT_ATTACHMENTS_PER_QUESTION_MAX).optional(),
    })
    .strict()
    .superRefine((value, context) => {
      if (!value.attachments && !questionSchema.safeParse(value.text).success) context.addIssue({ code: 'custom', path: ['text'], message: 'pergunta vazia' })
      if (!value.attachments) return
      if (value.meetingId !== null) context.addIssue({ code: 'custom', path: ['attachments'], message: 'anexo só na conversa do Assistente' })
      if (new Set(value.attachments).size !== value.attachments.length) context.addIssue({ code: 'custom', path: ['attachments'], message: 'anexo repetido' })
      if (!attachmentsOn) context.addIssue({ code: 'custom', path: ['attachments'], message: 'sem a guarda dos anexos' })
    })
}
const updateSchema = z
  .object({
    id: chatIdSchema,
    title: z
      .string()
      .max(CHAT_TITLE_MAX * 4)
      .refine((value) => value.trim() !== '')
      .optional(),
    scope: chatScopeSchema.optional(),
    model: z.enum(CHAT_MODELS).optional(),
    thinkMore: z.boolean().optional(),
  })
  .strict()
const redoSchema = z.object({ id: chatIdSchema, text: questionSchema.optional() }).strict()
const copySchema = z.object({ id: chatIdSchema, index: z.number().int().min(0).max(10_000) }).strict()
const approvalSchema = z.object({ chatId: chatIdSchema, id: z.string().regex(/^mcp-\d{1,9}$/), decision: z.enum(MCP_APPROVAL_DECISIONS) }).strict()

/** Contrato 196: a pergunta com a linha dos anexos, para o histórico reenviado (só a linha, quando não há texto). */
const withAttachmentsLine = (text: string, attachments: readonly ChatAttachmentInfo[]): string => (text ? `${text}\n\n${historyAttachmentsLine(attachments)}` : historyAttachmentsLine(attachments))

const sameScope = (a: ChatScope, b: ChatScope): boolean =>
  a.kind === b.kind &&
  (a.meetingIds ?? []).join(',') === (b.meetingIds ?? []).join(',') &&
  (a.whatsappChats ?? []).join(',') === (b.whatsappChats ?? []).join(',') &&
  (a.whatsappDays ?? null) === (b.whatsappDays ?? null) &&
  chatWhatsAppModeOf(a) === chatWhatsAppModeOf(b) &&
  CHAT_SOURCE_KINDS.every((kind) => chatSourcesOf(a)[kind] === chatSourcesOf(b)[kind]) &&
  [...(a.mcpOff ?? [])].sort().join('\n') === [...(b.mcpOff ?? [])].sort().join('\n')

/**
 * O escopo depois de uma troca: a conversa de uma reunião é sempre só dela e, do escopo, só guarda os servidores MCP
 * desligados (contrato 21, CA6).
 */
function nextScopeOf(chat: Chat, scope: ChatScope | undefined): ChatScope {
  if (!scope) return chat.scope
  if (!chat.meetingId) return scope
  const { mcpOff: _previous, ...rest } = chat.scope
  return scope.mcpOff?.length ? { ...rest, mcpOff: scope.mcpOff } : rest
}

interface Session {
  claude: ChatEngine
  /** Transporte em que a conversa abriu: trocado nas Configurações, a próxima pergunta recomeça no outro. */
  transport: ClaudeTransport
  /** Pasta temporária da conversa de uma reunião, apagada quando o processo sai de uso. */
  scope: string | null
  leaveTimer: unknown
  /** Resposta em curso, gravada ao terminar. */
  answering: Promise<void> | null
  /** Fechada enquanto respondia: morre quando a resposta terminar. */
  closeAfter: boolean
  /** Conversa excluída: nada mais é gravado. */
  cancelled: boolean
  /** Modelo pedido ao processo (`--model`) ou à sessão ACP. */
  model: ChatModel
  /** "Pensar mais" pedido à sessão ACP. */
  thinkMore: boolean
  /** Títulos das reuniões, para o rótulo "Abrindo «<título>»"; relidos a cada pergunta. */
  titles: Map<string, string>
  /** Contrato 25: conversa do Assistente (fontes antes de cada pergunta, ações no fim da resposta). */
  assistant: boolean
  /** Contrato 56: o turno em curso: o "Parar" aborta a ferramenta que estiver rodando. */
  turn: { abort: AbortController; stopped: boolean; toolRunning: boolean } | null
}

const defaultTimers: Timers = {
  setTimeout: (handler, ms) => setTimeout(handler, ms),
  clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
}

export function createChatService(deps: ChatServiceDeps): ChatService {
  const now = deps.now ?? Date.now
  const newId = deps.newId ?? randomUUID
  const timers = deps.timers ?? defaultTimers
  const leaveMs = deps.leaveMs ?? CHAT_LEAVE_MS
  const sessions = new Map<string, Session>()
  const sendSchema = sendSchemaOf(deps.attachments !== undefined)
  /** Conversas com pergunta em andamento antes de o processo existir (procura do `claude`, acervo). */
  const starting = new Set<string>()

  const stamp = (): string => new Date(now()).toISOString()
  const idOf = (input: unknown): string | null => {
    const parsed = chatIdSchema.safeParse(input)
    return parsed.success ? parsed.data : null
  }

  function end(id: string, session: Session): void {
    if (session.leaveTimer !== null) timers.clearTimeout(session.leaveTimer)
    session.leaveTimer = null
    session.claude.kill()
    if (sessions.get(id) === session) sessions.delete(id)
    if (session.scope) void deps.corpus.dropScope(id).catch(() => undefined)
  }

  function close(id: string): void {
    const session = sessions.get(id)
    if (!session) return
    if (session.answering) session.closeAfter = true
    else end(id, session)
  }

  function leave(id: string): void {
    const session = sessions.get(id)
    if (!session) return
    if (session.leaveTimer !== null) timers.clearTimeout(session.leaveTimer)
    session.leaveTimer = timers.setTimeout(() => {
      session.leaveTimer = null
      if (sessions.get(id) === session) close(id)
    }, leaveMs)
  }

  /** Processo morre agora, ou depois da resposta em curso: a próxima pergunta abre outro com o histórico. */
  function restart(id: string): void {
    const session = sessions.get(id)
    if (!session) return
    if (session.answering) session.closeAfter = true
    else end(id, session)
  }

  /**
   * Modelo ou "Pensar mais" trocados: pelo ACP, a mesma sessão aplica na próxima pergunta (contrato 17, CA2 e
   * CA5); pela linha de comando, o processo é refeito.
   */
  function reconfigure(id: string, model: ChatModel, thinkMore: boolean): void {
    const session = sessions.get(id)
    if (!session) return
    if (session.model === model && session.thinkMore === thinkMore) return
    if (session.claude.configure?.(model, thinkMore)) {
      session.model = model
      session.thinkMore = thinkMore
      return
    }
    restart(id)
  }

  /** O modelo da conversa; a do contrato 15 (`null`) segue as Configurações. */
  async function modelOf(chat: Chat): Promise<ChatModel> {
    return chat.model ?? (await deps.settings.get()).chatModel
  }

  async function openSession(chat: Chat, binaryPath: string): Promise<Session | null> {
    const { claudeTransport, navegadorPlugin } = await deps.settings.get()
    const transport: ClaudeTransport = claudeTransport === 'acp' && deps.openAcp ? 'acp' : 'cli'
    const existing = sessions.get(chat.id)
    if (existing && existing.transport === transport) return existing
    // Conexão trocada nas Configurações: a conversa recomeça no outro transporte, com o histórico.
    if (existing) {
      if (existing.answering) return null
      end(chat.id, existing)
    }
    let cwd: string
    let scope: string | null = null
    let folder: 'all' | 'subset' | 'meeting' = 'all'
    // Contrato 25: o Assistente monta as fontes (o WhatsApp inclusive) a cada pergunta, em `answer`.
    const assistant = !chat.meetingId && deps.assistant !== undefined
    // Contrato 24: conversas do WhatsApp só na tela do chat, e só com o serviço ligado.
    const whatsappChats = chat.meetingId || assistant || !deps.whatsapp ? [] : (chat.scope.whatsappChats ?? [])
    let whatsapp = false
    if (chat.meetingId) {
      scope = await deps.corpus.scope(chat.meetingId, chat.id)
      if (!scope) return null
      cwd = scope
      folder = 'meeting'
    } else if (assistant || chat.scope.kind !== 'all' || whatsappChats.length) {
      // Só as reuniões do escopo (e as conversas do WhatsApp), numa pasta da conversa com o índice delas. O
      // Assistente usa o acervo como fonte das cópias: refeito se faltar, como no "Todas as reuniões" de antes.
      if (assistant) await deps.corpus.ensure()
      const ids = scopeMeetingIds(chat.scope, await deps.meetings.list(), now())
      scope = await deps.corpus.scopeMany(ids, chat.id)
      if (!scope) return null
      if (whatsappChats.length && deps.whatsapp) {
        const written = await deps.whatsapp.exportChats(scope, whatsappChats, chat.scope.whatsappDays ?? WHATSAPP_DEFAULT_SCOPE_DAYS).catch(() => [])
        whatsapp = written.length > 0
        if (whatsapp) await deps.corpus.reindexScope?.(chat.id)
      }
      cwd = scope
      folder = chat.scope.kind === 'all' ? 'all' : 'subset'
    } else {
      await deps.corpus.ensure()
      cwd = deps.corpus.dir
    }
    const model = await modelOf(chat)
    const titles = new Map<string, string>()
    const titleOf = (meetingId: string): string | null => titles.get(meetingId) ?? null
    // Contrato 26: a fonte "Internet" do Assistente (ligada por padrão) só vale pelo ACP, onde o app confere cada
    // página; pela linha de comando a busca e a página continuam negadas, e a instrução diz isso.
    const web = assistant && transport === 'acp' && chatSourcesOf(chat.scope).internet
    // Contrato 45 (CA7): as ferramentas do app que esta conversa pode pedir, descritas na instrução.
    const toolLines = assistant ? toolsInstructions(deps.assistant?.tools?.(chat.scope) ?? []) : []
    // Contrato 47: o navegador, só pelo ACP, com a ponte ligada e a extensão conectada agora.
    const navegador = assistant && transport === 'acp' && folder !== 'meeting' && navegadorPlugin && deps.navegador?.connected() === true
    const systemPrompt =
      assistant && folder !== 'meeting' ? { systemPrompt: assistantSystemPrompt(folder, transport === 'acp' ? web : 'cli', navegador, toolLines) } : {}
    const claude: ChatEngine =
      transport === 'acp' && deps.openAcp
        ? new AcpChat({
            open: deps.openAcp(binaryPath),
            model,
            thinkMore: chat.thinkMore,
            scope: folder,
            whatsapp,
            ...systemPrompt,
            ...(web ? { web: true } : {}),
            // Contrato 21: os servidores MCP ligados para o chat, menos os desligados nesta conversa.
            mcp: { off: chat.scope.mcpOff ?? [] },
            // Servidor do navegador que não abre: a sessão segue sem ele e com a instrução sem ele.
            ...(navegador && folder !== 'meeting' ? { navegador: true, systemPromptSemNavegador: assistantSystemPrompt(folder, web, false, toolLines) } : {}),
            cwd,
            titleOf,
            now,
            ...(deps.timers ? { timers: deps.timers } : {}),
            ...(deps.idleTimeoutMs !== undefined ? { idleTimeoutMs: deps.idleTimeoutMs } : {}),
            ...(deps.log ? { log: deps.log } : {}),
          })
        : new ClaudeChat({
            binaryPath,
            model,
            scope: folder,
            whatsapp,
            ...systemPrompt,
            cwd,
            titleOf,
            env: claudeEnv(deps.baseEnv, binaryPath),
            spawn: deps.spawn,
            ...(deps.timers ? { timers: deps.timers } : {}),
            ...(deps.idleTimeoutMs !== undefined ? { idleTimeoutMs: deps.idleTimeoutMs } : {}),
            ...(deps.log ? { log: deps.log } : {}),
          })
    const session: Session = {
      claude,
      transport,
      scope,
      leaveTimer: null,
      answering: null,
      closeAfter: false,
      cancelled: false,
      model,
      thinkMore: chat.thinkMore,
      titles,
      assistant,
      turn: null,
    }
    sessions.set(chat.id, session)
    return session
  }

  async function answer(chat: Chat, question: string, session: Session): Promise<void> {
    // Contrato 25: os cartões propostos vão no histórico (o Claude sabe o que já foi criado ou enviado).
    // Contrato 196: e a pergunta com anexos leva a linha deles (o processo novo sabe o que foi anexado onde).
    const history = chat.messages.slice(0, -1).map(({ role, text, actions, attachments }) => {
      const said = role === 'user' && attachments?.length ? withAttachmentsLine(text, attachments) : text
      return { role, text: actions?.length ? `${said}\n\n${actionsHistory(actions)}`.trim() : said }
    })
    // Contrato 196: os anexos desta pergunta (a última da pessoa na conversa).
    const attached = chat.messages.findLast((message) => message.role === 'user')?.attachments ?? []
    // Contrato 25: as fontes do app de agora na pasta da conversa, antes de a pergunta sair. Fonte que falha fica de fora.
    if (session.assistant && session.scope && deps.assistant) {
      await deps.assistant.prepare(session.scope, chat.scope).catch((error: unknown) => deps.log?.(`[assistente] fontes: ${error instanceof Error ? error.message : String(error)}`))
      // As reuniões do escopo de agora (a gravada depois de a conversa abrir entra) e o índice com as fontes.
      const ids = scopeMeetingIds(chat.scope, await deps.meetings.list().catch(() => []), now())
      if (deps.corpus.refreshScope) await deps.corpus.refreshScope(ids, chat.id).catch(() => undefined)
      else await deps.corpus.reindexScope?.(chat.id).catch(() => undefined)
    }
    // Títulos de agora (a reunião renomeada aparece com o nome novo no passo), sem atrasar a pergunta: até
    // chegarem, vale o título do nome do arquivo.
    void deps.meetings.list().then(
      (meetings) => {
        session.titles.clear()
        for (const meeting of meetings) session.titles.set(meeting.id, meeting.title)
      },
      () => undefined,
    )
    const steps: ChatStep[] = []
    let thinking = ''
    let denied = 0
    let meta: ChatMeta | null = null
    let plan: ChatPlanEntry[] = []
    // Contrato 45 (CA7): com as rodadas de ferramenta, o que as rodadas anteriores já gastaram (o custo, os tokens, o
    // tempo, as negações e as fontes) e o texto que elas escreveram antes do pedido, que entra na resposta final.
    let spent: ChatMeta | null = null
    let deniedBefore = 0
    let earlier = ''
    // Contrato 149 (CA13): a pergunta viu mídia (a ferramenta de mídia devolveu algo, ou a IA leu um arquivo de mídia da
    // pasta): daí em diante, nenhuma ferramenta que muda ou cria algo roda neste turno.
    // Contrato 196 (D8): a pergunta com anexo começa como a que já viu mídia (o anexo também é material).
    let mediaSeen = attached.length > 0
    const onDetail = (detail: ChatDetail): void => {
      if (detail.type === 'step' && isMediaReadStep(detail.step)) mediaSeen = true
      if (detail.type === 'step') {
        // Pelo ACP o mesmo passo volta com estado novo: troca no lugar.
        const at = detail.step.id ? steps.findIndex((step) => step.id === detail.step.id) : -1
        if (at === -1) steps.push(detail.step)
        else steps[at] = detail.step
      } else if (detail.type === 'plan') plan = detail.entries
      else if (detail.type === 'thinking') thinking += detail.delta
      else if (detail.type === 'denied') denied = deniedBefore + detail.count
      else if (detail.type === 'meta') meta = spent ? sumMeta(spent, detail.meta) : detail.meta
      if (session.cancelled) return
      if (detail.type === 'denied') deps.onEvent({ chatId: chat.id, type: 'denied', count: denied })
      else if (detail.type === 'meta' && meta) deps.onEvent({ chatId: chat.id, type: 'meta', meta })
      else deps.onEvent({ chatId: chat.id, ...detail })
    }
    const joined = (text: string): string => (earlier && text ? `${earlier}\n\n${text}` : earlier || text)
    const onProgress = (progress: ChatProgress): void => {
      if (!session.cancelled) deps.onEvent({ type: 'answer', chatId: chat.id, ...progress, text: joined(progress.text) })
    }
    // Contrato 56: o turno, com o sinal do "Parar" para a ferramenta em curso e o aviso de fim (uma vez só).
    const turn = { abort: new AbortController(), stopped: false, toolRunning: false }
    session.turn = turn
    const turnId = randomUUID()
    let ended = false
    const endTurn = async (outcome: 'done' | 'stopped'): Promise<void> => {
      if (ended) return
      ended = true
      await deps.assistant?.endTurn?.({ chatId: chat.id, turnId }, outcome).catch((error: unknown) => deps.log?.(`[assistente] fim do turno: ${error instanceof Error ? error.message : String(error)}`))
    }
    try {
      await respond()
    } finally {
      if (session.turn === turn) session.turn = null
      // Saída antes da hora (conversa excluída, erro no meio): o lote não fica `running`.
      await endTurn('stopped')
    }

    async function respond(): Promise<void> {
      // Contrato 196 (D6): os anexos enviados da conversa na pasta dela e a linha deles no fim da pergunta. Fora do limite de
      // mídias das ferramentas: eles já são limitados a 8 por pergunta e foram escolhidos pela pessoa.
      let asked = question
      if (session.assistant && session.scope && deps.attachments) {
        const turnAttachments = await prepareAttachmentsTurn({
          folder: session.scope,
          chatId: chat.id,
          current: attached,
          deps: deps.attachments,
          onStep: (step) => onDetail({ type: 'step', step }),
        })
        if (turnAttachments.failed) deps.log?.(`[assistente] anexos: ${turnAttachments.failed} não chegaram inteiros ao modelo`)
        asked = questionForModel(question, turnAttachments.block)
        if (session.cancelled) return
      }
      let result: ChatAnswer = await session.claude.ask(asked, history, onProgress, onDetail)
      // Contrato 45 (CA7): o pedido de uma ferramenta do app no fim da resposta roda aqui (só leitura) e a resposta
      // continua na mesma sessão, com o arquivo do resultado na pasta. Até `TOOL_ROUNDS_MAX` rodadas; contrato 56: o turno
      // que chama uma ferramenta com `rounds` (organizar o email) passa a ter até essas.
      const tools = session.assistant ? (deps.assistant?.tools?.(chat.scope) ?? []) : []
      let roundsMax = TOOL_ROUNDS_MAX
      /** Contrato 56: os cartões que as ferramentas montaram, sem repetir. */
      const toolActions: ChatAction[] = []
      for (let round = 1; session.assistant && tools.length && session.scope && result.ok && round <= roundsMax; round++) {
        const call = toolCallOf(result.text, tools)
        if (!call || session.cancelled || turn.stopped) break
        roundsMax = Math.max(roundsMax, call.tool.rounds ?? 0)
        const stepId = call.tool.stepId ?? `ferramenta-${round}`
        const shown = steps.find((step) => step.id === stepId)
        onDetail({ type: 'step', step: { tool: call.tool.step, label: shown?.label ?? call.tool.pending, meetingId: null, id: stepId, status: 'in_progress' } })
        turn.toolRunning = true
        // Contrato 149 (CA13): depois de uma mídia, o que muda ou cria algo não roda (a mídia pode ter induzido o pedido).
        const blocked = mediaSeen && (call.tool.changes === true || call.tool.creates !== undefined)
        const done: ToolResult = blocked
          ? { file: null, label: `${call.tool.pending}: recusado depois de uma mídia`, note: MEDIA_ACTION_REFUSAL }
          : await call.tool.run(call.args, session.scope, { chatId: chat.id, turnId, request: question, signal: turn.abort.signal }).catch((error: unknown) => {
              deps.log?.(`[assistente] ferramenta ${call.tool.name} falhou: ${error instanceof Error ? error.message : String(error)}`)
              return { file: null, label: `${call.tool.pending}: falhou`, note: 'A ferramenta falhou: responda com o que já tem.' }
            })
        if (call.tool.media && !blocked) mediaSeen = true
        turn.toolRunning = false
        onDetail({ type: 'step', step: { tool: call.tool.step, label: done.label, meetingId: null, id: stepId, status: done.file || done.ok ? 'completed' : 'failed' } })
        for (const action of done.actions ?? []) if (!toolActions.some((known) => known.id === action.id)) toolActions.push(action)
        if (session.cancelled) return
        // O texto e os blocos de ação antes do pedido ficam (os cartões das rodadas se juntam no fim).
        earlier = joined(call.before)
        spent = meta
        deniedBefore = denied
        // Contrato 56: "Parar" no meio da ferramenta: o que ela já fez fica, e a resposta para aqui.
        if (turn.stopped) {
          result = { ok: false, error: 'stopped', text: '' }
          break
        }
        result = await session.claude.ask(toolFollowUp(call.tool.name, done), [...history, { role: 'user', text: attached.length ? withAttachmentsLine(question, attached) : question }], onProgress, onDetail)
      }
      if (session.cancelled) return
      if (earlier) result = { ...result, text: joined(result.text) }
      if (tools.length && result.ok) result = { ...result, text: withoutToolCalls(result.text) }
      // Contrato 25: os blocos `lap-acao` da resposta inteira viram ações propostas (nunca executadas aqui).
      let text = result.text
      let actions: ChatAction[] = []
      if (session.assistant && result.ok && deps.assistant) {
        const extracted = await deps.assistant.extract(result.text, chat.id, question, mediaSeen).catch(() => ({ text: result.text, actions: [] as ChatAction[] }))
        text = extracted.text
        actions = extracted.actions
      } else if (session.assistant) text = withoutActionBlocks(result.text)
      // Contrato 56: os cartões das ferramentas (o lote do email) primeiro, também na resposta parada.
      if (toolActions.length) actions = [...toolActions, ...actions].slice(0, ACTIONS_PER_MESSAGE_MAX)
      if (session.cancelled) return
      // Contrato 56: o lote fecha (`done` ou `stopped`) antes de a resposta com o cartão ser gravada.
      await endTurn(turn.stopped || (!result.ok && result.error === 'stopped') ? 'stopped' : 'done')
      if (session.cancelled) return
      const message: ChatMessage = {
        role: 'assistant',
        text,
        at: stamp(),
        ...(result.ok ? {} : { error: result.error }),
        ...(steps.length ? { steps } : {}),
        ...(thinking ? { thinking } : {}),
        ...(denied ? { denied } : {}),
        ...(plan.length ? { plan } : {}),
        ...(meta ? { meta } : {}),
        model: session.model,
        ...(actions.length ? { actions } : {}),
      }
      // Lida e gravada na mesma vez da fila: o que outra janela ou um "Renomear" gravou no meio fica.
      const saved = await deps.store.mutate(chat.id, (current) => {
        const base = current ?? chat
        return { ...base, messages: [...base.messages, message] }
      })
      if (saved && !session.cancelled) deps.onEvent({ type: 'done', chatId: chat.id, chat: saved })
    }
  }

  /** Pergunta gravada: começa a responder e marca a conversa ocupada até a resposta ser gravada. */
  function start(saved: Chat, question: string, session: Session): void {
    if (session.leaveTimer !== null) timers.clearTimeout(session.leaveTimer)
    session.leaveTimer = null
    session.closeAfter = false
    const run = answer(saved, question, session)
      .catch(() => undefined)
      .then(() => {
        session.answering = null
        if (session.closeAfter) end(saved.id, session)
      })
    session.answering = run
  }

  return {
    async list(request) {
      const { meetingId } = listSchema.parse(request)
      return (await deps.store.list()).filter((item) => item.meetingId === meetingId)
    },

    async get(input) {
      const id = idOf(input)
      if (!id) return null
      const session = sessions.get(id)
      if (session && session.leaveTimer !== null) {
        timers.clearTimeout(session.leaveTimer)
        session.leaveTimer = null
      }
      const chat = await deps.store.get(id)
      return chat ? { ...chat, model: await modelOf(chat) } : null
    },

    async send(request) {
      const { chatId, meetingId, text, scope, model, thinkMore, attachments } = sendSchema.parse(request)
      const question = text.trim()
      // Marcada antes do primeiro `await`: duas perguntas seguidas na mesma conversa nunca correm juntas.
      const id = chatId ?? newId()
      if (starting.has(id) || sessions.get(id)?.answering) return { ok: false, error: 'busy' }
      starting.add(id)
      try {
        let chat: Chat
        if (chatId) {
          const found = await deps.store.get(chatId)
          if (!found) return { ok: false, error: 'missing' }
          chat = found
        } else {
          // A conversa de uma reunião é sempre só dela: o escopo não vale ali.
          chat = { id, meetingId, title: chatTitle(question), createdAt: stamp(), messages: [], scope: { kind: 'all' }, model: null, thinkMore: false }
        }
        // Escopo e modelo da barra do campo; trocados, o processo da conversa é refeito.
        const nextScope = nextScopeOf(chat, scope)
        const currentModel = await modelOf(chat)
        const nextModel = model ?? currentModel
        const nextThinkMore = thinkMore ?? chat.thinkMore
        const scopeChanged = !sameScope(nextScope, chat.scope)
        chat = { ...chat, scope: nextScope, model: nextModel, thinkMore: nextThinkMore }
        if (scopeChanged) restart(chat.id)
        else reconfigure(chat.id, nextModel, nextThinkMore)
        // Sem o `claude`, nada é gravado nem enviado (CA7).
        const found = await deps.locate().catch((): ClaudeLocateResult => ({ ok: false, error: 'not-found' }))
        if (!found.ok) return { ok: false, error: 'not-found' }
        // A reunião e a pasta do processo antes de gravar: reunião que sumiu não deixa pergunta gravada.
        if (chat.meetingId && !(await deps.meetings.get(chat.meetingId))) return { ok: false, error: 'missing' }
        const session = await openSession(chat, found.path)
        if (!session) return { ok: false, error: 'missing' }
        // Contrato 196 (D7): os anexos passam a enviados antes de a pergunta ser gravada, todos ou nenhum. A guarda que não
        // levou (um id fora do preparo, índice ilegível, disco) recusa a pergunta inteira: nada é gravado.
        const claimed = attachments && deps.attachments ? await deps.attachments.claim(chatId ?? null, id, attachments).catch(() => null) : undefined
        if (claimed === null) {
          if (!chatId) end(id, session)
          return { ok: false, error: 'anexo' }
        }
        const asked: ChatMessage = { role: 'user', text: question, at: stamp(), ...(claimed?.length ? { attachments: claimed } : {}) }
        // A conversa nova só com anexos ganha o título "Anexos: <nomes>".
        if (!chatId) chat = { ...chat, title: chatTitleOf(question, claimed) }
        const prepared = chat
        // Relida na fila: um título trocado entre a leitura de cima e aqui não se perde.
        const saved = await deps.store.mutate(id, (current) => {
          if (!current) return chatId ? null : { ...prepared, messages: [asked] }
          return { ...current, scope: prepared.scope, model: prepared.model, thinkMore: prepared.thinkMore, messages: [...current.messages, asked] }
        })
        if (!saved) {
          end(id, session)
          // A conversa não existe (apagada no meio, ou a nova que não foi gravada): os anexos levados vão junto.
          if (claimed?.length) await deps.attachments?.dropChat(id).catch(() => deps.log?.('[assistente] anexos: a guarda da conversa não foi apagada'))
          return { ok: false, error: 'missing' }
        }
        start(saved, question, session)
        return { ok: true, chat: saved }
      } finally {
        starting.delete(id)
      }
    },

    async update(request) {
      const { id, title, scope, model, thinkMore } = updateSchema.parse(request)
      if (starting.has(id)) return null
      const fallback = (await deps.settings.get()).chatModel
      let scopeChanged = false
      // Leitura, mudança e gravação na mesma vez da fila (a resposta que termina no meio fica).
      const saved = await deps.store.mutate(id, (chat) => {
        if (!chat) return null
        const nextScope = nextScopeOf(chat, scope)
        scopeChanged = !sameScope(nextScope, chat.scope)
        return {
          ...chat,
          ...(title !== undefined ? { title: chatTitle(title) } : {}),
          scope: nextScope,
          model: model ?? chat.model,
          thinkMore: thinkMore ?? chat.thinkMore,
        }
      })
      if (!saved) return null
      // O escopo muda a pasta: processo novo. Modelo e "Pensar mais" seguem na mesma sessão pelo ACP.
      if (scopeChanged) restart(id)
      else reconfigure(id, saved.model ?? fallback, saved.thinkMore)
      return { ...saved, model: saved.model ?? fallback }
    },

    async redo(request) {
      const { id, text } = redoSchema.parse(request)
      if (starting.has(id) || sessions.get(id)?.answering) return { ok: false, error: 'busy' }
      starting.add(id)
      try {
        const chat = await deps.store.get(id)
        if (!chat) return { ok: false, error: 'missing' }
        const last = chat.messages.findLastIndex((message) => message.role === 'user')
        const asked = chat.messages[last]
        if (!asked) return { ok: false, error: 'missing' }
        const found = await deps.locate().catch((): ClaudeLocateResult => ({ ok: false, error: 'not-found' }))
        if (!found.ok) return { ok: false, error: 'not-found' }
        if (chat.meetingId && !(await deps.meetings.get(chat.meetingId))) return { ok: false, error: 'missing' }
        // Processo novo: o que já respondeu esta pergunta nunca é reaproveitado.
        const old = sessions.get(id)
        if (old) end(id, old)
        const question = text?.trim() ?? asked.text
        const session = await openSession(chat, found.path)
        if (!session) return { ok: false, error: 'missing' }
        const asking: ChatMessage = { role: 'user', text: question, at: stamp() }
        // Relida na fila: corta a partir da última pergunta da conversa como está agora. Contrato 196 (D7): a pergunta
        // refeita leva os anexos dela, com ou sem o texto novo.
        const saved = await deps.store.mutate(id, (current) => {
          if (!current) return null
          const at = current.messages.findLastIndex((message) => message.role === 'user')
          const attached = current.messages[at]?.attachments
          return at === -1 ? null : { ...current, messages: [...current.messages.slice(0, at), attached?.length ? { ...asking, attachments: attached } : asking] }
        })
        if (!saved) {
          end(id, session)
          return { ok: false, error: 'missing' }
        }
        start(saved, question, session)
        return { ok: true, chat: saved }
      } finally {
        starting.delete(id)
      }
    },

    async copy(request) {
      const { id, index } = copySchema.parse(request)
      const message = (await deps.store.get(id))?.messages[index]
      if (!message || !deps.clipboard) return false
      deps.clipboard.writeText(message.text)
      return true
    },

    stop(input) {
      const id = idOf(input)
      const session = id ? sessions.get(id) : undefined
      if (!session?.answering) return false
      // Só `true` se o motor de fato tinha o que parar (contrato 17) ou, no contrato 56, uma ferramenta rodando: o turno
      // fica parado e a ferramenta em curso é abortada.
      const engine = session.claude.stop()
      const turn = session.turn
      const tool = turn?.toolRunning ?? false
      if (turn && (engine || tool)) {
        turn.stopped = true
        turn.abort.abort()
      }
      return engine || tool
    },

    close(input) {
      const id = idOf(input)
      if (id) close(id)
    },

    leave(input) {
      const id = idOf(input)
      if (id) leave(id)
    },

    leaveAll() {
      for (const id of [...sessions.keys()]) leave(id)
    },

    async remove(input) {
      const id = idOf(input)
      if (!id) return false
      const session = sessions.get(id)
      if (session) {
        session.cancelled = true
        end(id, session)
        await session.answering
      }
      const removed = await deps.store.remove(id)
      // Contrato 196 (R10): a conversa apagada leva os anexos dela.
      if (removed) await deps.attachments?.dropChat(id).catch(() => deps.log?.('[assistente] anexos: a guarda da conversa não foi apagada'))
      return removed
    },

    async removeMeeting(meetingId) {
      const linked = (await deps.store.list()).filter((item) => item.meetingId === meetingId)
      for (const item of linked) {
        const session = sessions.get(item.id)
        if (!session) continue
        session.cancelled = true
        end(item.id, session)
        await session.answering
      }
      for (const item of linked) await deps.store.remove(item.id)
      await deps.corpus.remove(meetingId)
    },

    settled: async (id) => {
      await sessions.get(id)?.answering
    },

    sessions: () => [...sessions.keys()],

    dispose() {
      for (const [id, session] of [...sessions]) end(id, session)
    },

    mcpChanged() {
      for (const id of [...sessions.keys()]) restart(id)
    },

    answerApproval(request) {
      const parsed = approvalSchema.safeParse(request)
      if (!parsed.success) return false
      return sessions.get(parsed.data.chatId)?.claude.answerApproval?.(parsed.data.id, parsed.data.decision) ?? false
    },
  }
}
