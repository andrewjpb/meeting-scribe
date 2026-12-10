// Esquema zod das automações (contrato 23, CA1 e CA3). Separado de `automations.ts` para o renderer, que só
// usa os tipos e as frases, não carregar o zod. O main valida o que o formulário manda e os arquivos
// `agents.json`, `schedules.json` e `schedule-runs/<id>.json` com estes esquemas.
import { z } from 'zod'
import {
  AFTER_MEETING_MAX_DELAY,
  AGENT_COLORS,
  AGENT_DESCRIPTION_MAX,
  AGENT_ICONS,
  AGENT_INSTRUCTIONS_MAX,
  AGENT_MODELS,
  AGENT_NAME_MAX,
  AGENT_OUTPUT_KINDS,
  AGENT_SCOPE_KINDS,
  AGENT_TEMPLATE_IDS_AUTOMACOES,
  AGENT_TONE_MAX,
  EVERY_MAX_MINUTES,
  EVERY_MIN_MINUTES,
  isValidTimeZone,
  NOTIFY_POLICIES,
  parseCron,
  RUN_ONCE_ACTIONS,
  RUN_STATUSES,
  RUN_TRIGGERS,
  TASK_ERROR_MAX,
  TASK_MESSAGE_MAX,
  TASK_NAME_MAX,
  TASK_PREVIEW_MAX,
  TASK_TIMEOUT_MAX_S,
  TASK_TIMEOUT_MIN_S,
  TIME_PATTERN,
  type Agent,
  type AgentInput,
  type AutomationRun,
  type ScheduledTask,
  type TaskInput,
} from './automations'
import { REMINDER_TEXT_MAX } from './assistant'
import { CHAT_SCOPE_MEETINGS_MAX, CHAT_TEXT_MAX } from './chat'
import { EMAIL_ACCOUNT_ID_PATTERN, EMAIL_SUBJECT_MAX } from './email'
import { RUN_ORGANIZE_REFUSED_MAX } from './email-organize'
import { CHARACTER_IDS } from './personagens'
import { AGENT_PROFILES } from './settings-defaults'
import { TRIAGEM_ESPERA_SEG } from './triagem'
import { allowEntryValid, normalizeAllowEntry, RUN_EMAILS_MAX, TASK_EMAIL_ALLOW_MAX, TASK_EMAIL_ALLOW_MIN, TASK_EMAIL_MAX_PER_RUN_MAX, type RunEmail, type TaskEmailInput, type TaskEmailPermission } from './task-email'

export const automationIdSchema = z.string().regex(/^[\w-]{1,100}$/)
const meetingIdSchema = z.string().regex(/^[\w-]{1,200}$/)
const isoDate = z.string().refine((value) => !Number.isNaN(Date.parse(value)), 'data inválida')

/** Sem caractere de controle (quebra de linha inclusive): nome numa linha só. */
const oneLine = (value: string): boolean => ![...value].some((char) => char.charCodeAt(0) < 0x20 || char.charCodeAt(0) === 0x7f)

export const agentScopeSchema = z
  .object({
    kind: z.enum(AGENT_SCOPE_KINDS),
    meetingIds: z.array(meetingIdSchema).max(CHAT_SCOPE_MEETINGS_MAX).optional(),
  })
  .strict()

export const agentOutputSchema = z
  .object({
    kind: z.enum(AGENT_OUTPUT_KINDS),
    meetingId: meetingIdSchema.nullable().optional(),
  })
  .strict()

// Contrato 224 (D11): no arquivo, o escopo e a saída guardam a chave que uma versão mais nova gravou; o formulário e as
// tarefas continuam com os estritos.
const agentScopeFileSchema = agentScopeSchema.passthrough()
const agentOutputFileSchema = agentOutputSchema.passthrough()

const agentFields = {
  name: z.string().trim().min(1).max(AGENT_NAME_MAX).refine(oneLine),
  description: z.string().trim().max(AGENT_DESCRIPTION_MAX),
  icon: z.enum(AGENT_ICONS),
  color: z.enum(AGENT_COLORS),
  instructions: z.string().max(AGENT_INSTRUCTIONS_MAX),
  profile: z.enum(AGENT_PROFILES),
  model: z.enum(AGENT_MODELS),
  thinkMore: z.boolean(),
  scope: agentScopeSchema,
  // Contrato 26: agente salvo antes (sem o campo) lê como desligado.
  web: z.boolean().default(false),
  // Contrato 115: agente salvo antes (sem o campo) não lê o funil.
  funil: z.boolean().default(false),
  // Contrato 128: agente salvo antes (sem o campo) não lê as tarefas.
  tarefas: z.boolean().default(false),
  // Contrato 21 (MCP) ainda não existe: nenhuma conexão é aceita.
  mcpServers: z.array(z.string()).max(0),
  output: agentOutputSchema,
  // Contrato 210 (D2, N1): o personagem e o modelo pronto só da lista fechada do catálogo; o Jeito até 500 caracteres.
  character: z.enum(CHARACTER_IDS).nullable().optional(),
  fromTemplate: z.enum(AGENT_TEMPLATE_IDS_AUTOMACOES).optional(),
  tone: z.string().trim().max(AGENT_TONE_MAX).optional(),
}

export const agentInputSchema = z.object({ id: automationIdSchema.nullable(), ...agentFields }).strict()
// Contrato 210: no arquivo, um id fora da lista ou um Jeito inválido tira só o campo, nunca o agente (adendo 2).
/** O agente do arquivo sem chave a mais: a base do `agentSchema` e a forma conferida contra o tipo `Agent`. */
const agentStrictSchema = z
  .object({ id: automationIdSchema, ...agentFields, character: agentFields.character.catch(undefined), fromTemplate: agentFields.fromTemplate.catch(undefined), tone: agentFields.tone.catch(undefined), createdAt: isoDate, updatedAt: isoDate })
  .strict()
// Contrato 224 (D11): chave desconhecida (de uma versão mais nova) não derruba o agente e volta ao arquivo na regravação.
export const agentSchema = agentStrictSchema.extend({ scope: agentScopeFileSchema, output: agentOutputFileSchema }).passthrough()

/** As chaves de `objeto` que estão em `shape`. */
const soConhecidas = <T extends object>(objeto: T, shape: object): T => Object.fromEntries(Object.entries(objeto).filter(([chave]) => Object.hasOwn(shape, chave))) as T

/**
 * Contrato 224 (adendo 1): o agente lido do arquivo como o store entrega ao app, só com as chaves que esta versão conhece
 * (no topo, no escopo e na saída). A chave desconhecida fica no store, para a regravação; fora dele, um pedido feito a
 * partir do agente listado (editar, duplicar, testar) bateria no `agentInputSchema`, que a recusa.
 */
export const agenteConhecido = (agent: Agent): Agent => ({
  ...soConhecidas(agent, agentStrictSchema.shape),
  scope: soConhecidas(agent.scope, agentScopeSchema.shape),
  output: soConhecidas(agent.output, agentOutputSchema.shape),
})

const timeSchema = z.string().regex(TIME_PATTERN)

export const scheduleSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('every'), minutes: z.number().int().min(EVERY_MIN_MINUTES).max(EVERY_MAX_MINUTES) }).strict(),
  z.object({ kind: z.literal('daily'), time: timeSchema }).strict(),
  z
    .object({
      kind: z.literal('weekly'),
      days: z
        .array(z.number().int().min(0).max(6))
        .min(1)
        .max(7)
        .refine((days) => new Set(days).size === days.length, 'dia repetido'),
      time: timeSchema,
    })
    .strict(),
  z.object({ kind: z.literal('monthly'), day: z.number().int().min(1).max(28), time: timeSchema }).strict(),
  z.object({ kind: z.literal('once'), at: isoDate }).strict(),
  z
    .object({
      kind: z.literal('cron'),
      expr: z
        .string()
        .max(100)
        .refine((expr) => parseCron(expr) !== null, 'expressão cron inválida'),
    })
    .strict(),
  z.object({ kind: z.literal('after-meeting'), delayMin: z.number().int().min(0).max(AFTER_MEETING_MAX_DELAY) }).strict(),
  // Contrato 159: "Quando chega mensagem do WhatsApp" (a triagem).
  z.object({ kind: z.literal('whatsapp-message'), esperaSeg: z.number().int().min(TRIAGEM_ESPERA_SEG.min).max(TRIAGEM_ESPERA_SEG.max), grupos: z.boolean() }).strict(),
])

const taskFields = {
  name: z.string().trim().min(1).max(TASK_NAME_MAX).refine(oneLine),
  agentId: automationIdSchema,
  message: z
    .string()
    .max(TASK_MESSAGE_MAX)
    .refine((value) => value.trim() !== ''),
  schedule: scheduleSchema,
  timezone: z.string().refine(isValidTimeZone, 'fuso inválido'),
  enabled: z.boolean(),
  runOnce: z.boolean(),
  runOnceAction: z.enum(RUN_ONCE_ACTIONS),
  timeoutS: z.number().int().min(TASK_TIMEOUT_MIN_S).max(TASK_TIMEOUT_MAX_S),
  notify: z.enum(NOTIFY_POLICIES),
  output: agentOutputSchema.nullable(),
}

/**
 * Id da conversa do lembrete, no formato de `WHATSAPP_CHAT_ID_PATTERN` (repetido aqui: as automações não importam
 * nada do WhatsApp; o teste do contrato 25 confere que os dois são o mesmo).
 */
export const REMINDER_CHAT_ID_PATTERN = /^[\w.+:-]{1,120}@[\w.-]{1,60}$/

/** Contrato 25: o lembrete do Assistente (tarefa sem agente). Só guarda o id e o nome da conversa para o "Abrir". */
export const taskReminderSchema = z
  .object({
    text: z.string().trim().min(1).max(REMINDER_TEXT_MAX),
    whatsappChatId: z.string().regex(REMINDER_CHAT_ID_PATTERN).nullable(),
    whatsappChatName: z.string().max(200).nullable(),
    // Contrato 45: a mensagem de email do lembrete (a conta e o id dela no cache, e o rótulo lido do app).
    email: z
      .object({ accountId: z.string().regex(EMAIL_ACCOUNT_ID_PATTERN), messageId: z.string().min(1).max(1000), label: z.string().max(300), mailbox: z.string().max(200).nullable().optional() })
      .strict()
      .nullable()
      .optional(),
  })
  .strict()

/**
 * Contrato 51: "Pode enviar email". A conta, de 1 a 50 destinatários permitidos (endereços exatos e domínios
 * `@empresa.com`, gravados em minúsculas, sem repetir) e o teto de envios por execução (1 a 20).
 */
const taskEmailFields = {
  accountId: z.string().regex(EMAIL_ACCOUNT_ID_PATTERN),
  allow: z
    .array(z.string().max(320).refine(allowEntryValid, 'destinatário inválido').transform(normalizeAllowEntry))
    .min(TASK_EMAIL_ALLOW_MIN)
    .max(TASK_EMAIL_ALLOW_MAX)
    .refine((list) => new Set(list).size === list.length, 'destinatário repetido'),
  maxPerRun: z.number().int().min(1).max(TASK_EMAIL_MAX_PER_RUN_MAX),
}
export const taskEmailInputSchema = z.object(taskEmailFields).strict()
export const taskEmailSchema = z.object({ ...taskEmailFields, grantedAt: isoDate }).strict()

export const taskInputSchema = z.object({ id: automationIdSchema.nullable(), ...taskFields, email: taskEmailInputSchema.nullable().optional() }).strict()
export const taskSchema = z
  .object({
    id: automationIdSchema,
    ...taskFields,
    // O lembrete (contrato 25) não tem agente: `agentId` vazio.
    agentId: z.union([automationIdSchema, z.literal('')]),
    reminder: taskReminderSchema.nullable().default(null),
    // Contrato 51: tarefa salva antes (sem o campo) não envia nada.
    email: taskEmailSchema.nullable().default(null),
    lastRunAt: isoDate.nullable(),
    nextRunAt: isoDate.nullable(),
    lastStatus: z.enum(RUN_STATUSES).nullable(),
    lastResultPreview: z.string().max(TASK_PREVIEW_MAX).nullable(),
    lastError: z.string().max(TASK_ERROR_MAX).nullable(),
    consecutiveFailures: z.number().int().min(0).max(1_000_000),
    autoPaused: z.boolean(),
    createdAt: isoDate,
    updatedAt: isoDate,
  })
  .strict()

const runAddress = z.string().max(320)
const runEmailSchema = z
  .object({
    at: isoDate,
    to: z.array(runAddress).max(100),
    cc: z.array(runAddress).max(100),
    bcc: z.array(runAddress).max(100),
    subject: z.string().max(EMAIL_SUBJECT_MAX),
    ok: z.boolean(),
    messageId: z.string().max(400).nullable(),
    error: z.string().max(TASK_ERROR_MAX).nullable(),
  })
  .strict()

/** Resposta guardada com a execução: o mesmo formato da mensagem do chat (passos, raciocínio, rodapé). */
const answerSchema = z.object({ role: z.literal('assistant'), text: z.string().max(CHAT_TEXT_MAX), at: isoDate }).passthrough()

export const runSchema = z
  .object({
    id: automationIdSchema,
    taskId: automationIdSchema.nullable(),
    taskName: z.string().max(TASK_NAME_MAX * 2).nullable(),
    agentId: automationIdSchema.nullable(),
    agentName: z.string().max(AGENT_NAME_MAX * 2),
    trigger: z.enum(RUN_TRIGGERS),
    status: z.enum(RUN_STATUSES),
    startedAt: isoDate,
    endedAt: isoDate.nullable(),
    durationMs: z.number().min(0).max(1e10),
    model: z.enum(AGENT_MODELS),
    costUsd: z.number().min(0).max(1e6),
    prompt: z.string().max(TASK_MESSAGE_MAX + 500),
    answer: answerSchema.nullable(),
    error: z.string().max(TASK_ERROR_MAX).nullable(),
    meetingId: meetingIdSchema.nullable(),
    outputResult: z.string().max(500).nullable(),
    // Contrato 51: os envios e as recusas da execução.
    emails: z.array(runEmailSchema).max(RUN_EMAILS_MAX).optional(),
    // Contrato 56 (D19): os pedidos de organizar o email recusados.
    organizeRefused: z
      .array(z.object({ at: isoDate, request: z.string().max(300) }).strict())
      .max(RUN_ORGANIZE_REFUSED_MAX)
      .optional(),
  })
  .strict()

// O tipo escrito à mão e o que o esquema produz têm que ser o mesmo.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false
const agentMatches: Same<z.infer<typeof agentStrictSchema>, Agent> = true
const agentInputMatches: Same<z.infer<typeof agentInputSchema>, AgentInput> = true
const taskMatches: Same<z.infer<typeof taskSchema>, ScheduledTask> = true
const taskInputMatches: Same<z.infer<typeof taskInputSchema>, TaskInput> = true
const taskEmailMatches: Same<z.infer<typeof taskEmailSchema>, TaskEmailPermission> = true
const taskEmailInputMatches: Same<z.infer<typeof taskEmailInputSchema>, TaskEmailInput> = true
const runEmailMatches: Same<z.infer<typeof runEmailSchema>, RunEmail> = true
void agentMatches
void agentInputMatches
void taskMatches
void taskInputMatches
void taskEmailMatches
void taskEmailInputMatches
void runEmailMatches
/** A execução lida do disco: a resposta passa como veio (já foi gravada pelo próprio app). */
export const parseRun = (raw: unknown): AutomationRun | null => {
  const parsed = runSchema.safeParse(raw)
  return parsed.success ? (parsed.data as unknown as AutomationRun) : null
}
