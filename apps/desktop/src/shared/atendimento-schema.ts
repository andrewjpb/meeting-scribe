// Esquema zod dos agentes de atendimento no WhatsApp (contrato 138). Separado de `atendimento.ts` para o renderer,
// que só usa os tipos, não carregar o zod. O main valida com estes esquemas o que o renderer manda e o arquivo
// `whatsapp/atendimento.json`; as linhas do histórico também.
import { z } from 'zod'
import {
  ATENDIMENTO_ABOUT_MAX,
  ATENDIMENTO_BINDING_DEFAULTS,
  ATENDIMENTO_DELAY_MAX_SECONDS,
  ATENDIMENTO_DELAY_MIN_SECONDS,
  ATENDIMENTO_DESFECHOS,
  ATENDIMENTO_INSTRUCTIONS_MAX,
  ATENDIMENTO_LOG_ACTIONS,
  ATENDIMENTO_LOG_LIST_MAX,
  ATENDIMENTO_MAX_PER_HOUR_MAX,
  ATENDIMENTO_MAX_PER_HOUR_MIN,
  ATENDIMENTO_MODELS,
  ATENDIMENTO_MODES,
  ATENDIMENTO_MOTIVOS,
  ATENDIMENTO_NAME_MAX,
  ATENDIMENTO_NEVER_MAX,
  ATENDIMENTO_PAUSE_ON_MY_REPLY_MAX,
  ATENDIMENTO_REASON_MAX,
  ATENDIMENTO_RITMOS,
  ATENDIMENTO_SEM_RESPOSTA,
  ATENDIMENTO_TEMA_MAX,
  ATENDIMENTO_TEST_MESSAGE_MAX,
  ATENDIMENTO_TIME_PATTERN,
  ATENDIMENTO_TONE_MAX,
  ATENDIMENTO_VERSION,
  ATENDIMENTOS_LIST_MAX,
  ATENDIMENTOS_PERIODOS,
  type Atendimento,
  type AtendimentoAgent,
  type AtendimentoBinding,
} from './atendimento'
import { AGENT_TEMPLATE_IDS_ATENDIMENTO } from './automations'
import { CHARACTER_IDS } from './personagens'
import { WHATSAPP_CHAT_ID_PATTERN, WHATSAPP_SEND_TEXT_MAX } from './whatsapp'
import { ritmoDeMinutosLegados } from './whatsapp-ritmo'

export const atendimentoIdSchema = z.string().regex(/^[\w-]{1,100}$/)
export const atendimentoChatIdSchema = z.string().regex(WHATSAPP_CHAT_ID_PATTERN)
const isoDate = z.string().refine((value) => !Number.isNaN(Date.parse(value)), 'data inválida')

/** Sem caractere de controle (quebra de linha inclusive): nome numa linha só. */
const oneLine = (value: string): boolean => ![...value].some((char) => char.charCodeAt(0) < 0x20 || char.charCodeAt(0) === 0x7f)

const agentFields = {
  name: z.string().trim().min(1).max(ATENDIMENTO_NAME_MAX).refine(oneLine),
  instructions: z.string().trim().min(1).max(ATENDIMENTO_INSTRUCTIONS_MAX),
  tone: z.string().trim().max(ATENDIMENTO_TONE_MAX),
  never: z.string().trim().max(ATENDIMENTO_NEVER_MAX),
  model: z.enum(ATENDIMENTO_MODELS),
  // Contrato 210 (D2, N1): o personagem e o modelo pronto só da lista fechada do catálogo.
  character: z.enum(CHARACTER_IDS).nullable().optional(),
  fromTemplate: z.enum(AGENT_TEMPLATE_IDS_ATENDIMENTO).optional(),
}

// Contrato 210: no arquivo, um id fora da lista tira só o campo, nunca o agente (nem manda o arquivo para `.corrupt`).
// Contrato 224 (D11): a chave desconhecida (de uma versão mais nova) também não; ela volta ao arquivo na regravação.
export const atendimentoAgentSchema = z
  .object({ id: atendimentoIdSchema, ...agentFields, character: agentFields.character.catch(undefined), fromTemplate: agentFields.fromTemplate.catch(undefined), createdAt: isoDate, updatedAt: isoDate })
  .passthrough()

export const atendimentoAgentInputSchema = z
  .object({ id: atendimentoIdSchema.nullable(), ...agentFields, tone: agentFields.tone.default(''), never: agentFields.never.default('') })
  .strict()

export const atendimentoHoursSchema = z
  .object({
    days: z
      .array(z.number().int().min(0).max(6))
      .min(1)
      .max(7)
      .refine((days) => new Set(days).size === days.length, 'dia repetido'),
    start: z.string().regex(ATENDIMENTO_TIME_PATTERN),
    end: z.string().regex(ATENDIMENTO_TIME_PATTERN),
  })
  .strict()
/** Contrato 224 (D11): os horários gravados no arquivo; o pedido do painel continua com o estrito. */
const atendimentoHoursFileSchema = atendimentoHoursSchema.passthrough()

// Contrato 202: o atraso em segundos, de 5 a 7200; os minutos de antes não são mais aceitos.
const delaySeconds = z.number().int().min(ATENDIMENTO_DELAY_MIN_SECONDS).max(ATENDIMENTO_DELAY_MAX_SECONDS)
const maxPerHour = z.number().int().min(ATENDIMENTO_MAX_PER_HOUR_MIN).max(ATENDIMENTO_MAX_PER_HOUR_MAX)
const pauseOnMyReply = z.number().int().min(0).max(ATENDIMENTO_PAUSE_ON_MY_REPLY_MAX)
const about = z.string().trim().max(ATENDIMENTO_ABOUT_MAX)
const delayOrder = (binding: { delayMinSeconds: number; delayMaxSeconds: number }): boolean => binding.delayMaxSeconds >= binding.delayMinSeconds

export const atendimentoBindingSchema = z
  .object({
    chatId: atendimentoChatIdSchema,
    agentId: atendimentoIdSchema,
    enabled: z.boolean(),
    mode: z.enum(ATENDIMENTO_MODES),
    ritmo: z.enum(ATENDIMENTO_RITMOS),
    delayMinSeconds: delaySeconds,
    delayMaxSeconds: delaySeconds,
    typing: z.boolean(),
    identify: z.boolean(),
    about,
    hours: atendimentoHoursFileSchema.nullable(),
    maxPerHour,
    pauseOnMyReplyMinutes: pauseOnMyReply,
    // Contrato 150: arquivo de antes do campo vale `false`.
    media: z.boolean().default(false),
    pausedUntil: isoDate.nullable(),
    updatedAt: isoDate,
    // Contrato 227: gravado só pelo store; vínculo de antes do campo fica sem ele.
    ligadoEm: isoDate.optional(),
  })
  // Contrato 224 (D11): chave desconhecida passa e volta ao arquivo.
  .passthrough()
  .refine(delayOrder, 'atraso máximo menor que o mínimo')

/** As chaves de `objeto` que estão em `shape`. */
const soConhecidas = <T extends object>(objeto: T, shape: object): T => Object.fromEntries(Object.entries(objeto).filter(([chave]) => Object.hasOwn(shape, chave))) as T

/**
 * Contrato 224 (adendo 1): o agente e o vínculo lidos do arquivo como o store entrega ao app, só com as chaves que esta
 * versão conhece (no vínculo, também nos horários). A chave desconhecida fica no store, para a regravação; fora dele, um
 * pedido feito a partir do estado (`atendimentoBindingInputDe`, o formulário) bateria nos esquemas de entrada, que a recusam.
 */
export const atendimentoAgenteConhecido = (agent: AtendimentoAgent): AtendimentoAgent => soConhecidas(agent, atendimentoAgentSchema.shape)
export const atendimentoVinculoConhecido = (binding: AtendimentoBinding): AtendimentoBinding => ({
  ...soConhecidas(binding, atendimentoBindingSchema.shape),
  hours: binding.hours ? soConhecidas(binding.hours, atendimentoHoursSchema.shape) : null,
})

/** O pedido do painel: o que faltar vale o padrão de um atendimento novo. */
export const atendimentoBindingInputSchema = z
  .object({
    chatId: atendimentoChatIdSchema,
    agentId: atendimentoIdSchema,
    enabled: z.boolean().default(ATENDIMENTO_BINDING_DEFAULTS.enabled),
    mode: z.enum(ATENDIMENTO_MODES).default(ATENDIMENTO_BINDING_DEFAULTS.mode),
    ritmo: z.enum(ATENDIMENTO_RITMOS).default(ATENDIMENTO_BINDING_DEFAULTS.ritmo),
    delayMinSeconds: delaySeconds.default(ATENDIMENTO_BINDING_DEFAULTS.delayMinSeconds),
    delayMaxSeconds: delaySeconds.default(ATENDIMENTO_BINDING_DEFAULTS.delayMaxSeconds),
    typing: z.boolean().default(ATENDIMENTO_BINDING_DEFAULTS.typing),
    identify: z.boolean().default(ATENDIMENTO_BINDING_DEFAULTS.identify),
    about: about.default(ATENDIMENTO_BINDING_DEFAULTS.about),
    hours: atendimentoHoursSchema.nullable().default(ATENDIMENTO_BINDING_DEFAULTS.hours),
    maxPerHour: maxPerHour.default(ATENDIMENTO_BINDING_DEFAULTS.maxPerHour),
    pauseOnMyReplyMinutes: pauseOnMyReply.default(ATENDIMENTO_BINDING_DEFAULTS.pauseOnMyReplyMinutes),
    media: z.boolean().default(ATENDIMENTO_BINDING_DEFAULTS.media),
  })
  .strict()
  .refine(delayOrder, 'atraso máximo menor que o mínimo')

/**
 * Contrato 202 (D2): um vínculo da versão 1, com o atraso em minutos, no formato da 2 (`ritmoDeMinutosLegados`). O que não
 * tiver os dois números inteiros passa como veio, e o esquema do vínculo o recusa.
 */
function bindingV1ParaV2(raw: unknown): unknown {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return raw
  const { delayMinMinutes, delayMaxMinutes, ...rest } = raw as Record<string, unknown>
  if (!Number.isInteger(delayMinMinutes) || !Number.isInteger(delayMaxMinutes)) return raw
  return { ...rest, ...ritmoDeMinutosLegados(delayMinMinutes as number, delayMaxMinutes as number) }
}

/** O arquivo `atendimento.json`: a versão 1 tem os vínculos convertidos antes de validar; a gravação é sempre a atual. */
export const atendimentoFileSchema = z.preprocess(
  (raw) => {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return raw
    const file = raw as Record<string, unknown>
    if (file.version !== 1 || !Array.isArray(file.bindings)) return raw
    return { ...file, bindings: file.bindings.map(bindingV1ParaV2) }
  },
  z
    .object({
      version: z.union([z.literal(1), z.literal(ATENDIMENTO_VERSION)]),
      agents: z.array(atendimentoAgentSchema),
      bindings: z.array(atendimentoBindingSchema),
      pausedAll: z.boolean(),
      riskAcceptedAt: isoDate.nullable(),
    })
    // Contrato 224 (D11): chave desconhecida no topo não manda o arquivo para `.corrupt`.
    .passthrough(),
)

export const atendimentoLogEntrySchema = z
  .object({
    at: isoDate,
    chatId: atendimentoChatIdSchema,
    agentId: atendimentoIdSchema,
    action: z.enum(ATENDIMENTO_LOG_ACTIONS),
    messageId: z.string().min(1).max(200).optional(),
    reason: z.string().max(ATENDIMENTO_REASON_MAX).optional(),
    motivo: z.enum(ATENDIMENTO_MOTIVOS).optional(),
  })
  .strict()

// Contrato 227: uma linha de `atendimentos.jsonl`. Chave desconhecida (de uma versão mais nova) passa e é guardada, como
// no vínculo; o que sai para o app passa por `atendimentoConhecido`.
export const atendimentoRegistroSchema = z
  .object({
    id: z.string().min(1).max(200),
    chatId: atendimentoChatIdSchema,
    agentId: atendimentoIdSchema,
    desfecho: z.enum(ATENDIMENTO_DESFECHOS),
    chegouEm: isoDate,
    mensagens: z.number().int().min(1),
    registradoEm: isoDate,
    respondidoEm: isoDate.optional(),
    encerradoEm: isoDate.optional(),
    semResposta: z.enum(ATENDIMENTO_SEM_RESPOSTA).optional(),
    ate: isoDate.optional(),
    limite: z.enum(ATENDIMENTO_MOTIVOS).optional(),
    tema: z.string().max(ATENDIMENTO_TEMA_MAX).optional(),
    detalhe: z.string().max(ATENDIMENTO_REASON_MAX).refine(oneLine).optional(),
    proposta: z.enum(['enviada', 'descartada']).optional(),
    cortado: z.enum(['dono', 'contato']).optional(),
  })
  .passthrough()

/** Contrato 227: o atendimento lido do arquivo como sai para o app, só com as chaves que esta versão conhece. */
export const atendimentoConhecido = (registro: Atendimento): Atendimento => soConhecidas(registro, atendimentoRegistroSchema.shape)

/** Contrato 227: o pedido da lista de atendimentos; `limit` padrão 200, até 1.000. */
export const atendimentosListRequestSchema = z
  .object({
    chatId: atendimentoChatIdSchema.optional(),
    agentId: atendimentoIdSchema.optional(),
    desfecho: z.enum(ATENDIMENTO_DESFECHOS).optional(),
    periodo: z.enum(ATENDIMENTOS_PERIODOS).optional(),
    limit: z.number().int().min(1).max(ATENDIMENTOS_LIST_MAX).optional(),
  })
  .strict()
  .optional()

/** Pedidos dos canais. */
export const atendimentoIdRequestSchema = z.object({ id: atendimentoIdSchema }).strict()
export const atendimentoChatRequestSchema = z.object({ chatId: atendimentoChatIdSchema }).strict()
export const atendimentoPauseAllRequestSchema = z.object({ paused: z.boolean() }).strict()
export const atendimentoLogListRequestSchema = z
  .object({ limit: z.number().int().min(1).max(ATENDIMENTO_LOG_LIST_MAX).optional(), chatId: atendimentoChatIdSchema.optional() })
  .strict()
  .optional()

/** Contrato 141: "Testar agente", com os campos do formulário (o `id` é opcional: agente ainda não salvo). */
export const atendimentoAgentTestRequestSchema = z
  .object({
    agent: z.object({ id: atendimentoIdSchema.nullable().optional(), ...agentFields, tone: agentFields.tone.default(''), never: agentFields.never.default('') }).strict(),
    about: about.default(''),
    message: z.string().trim().min(1).max(ATENDIMENTO_TEST_MESSAGE_MAX),
  })
  .strict()

/** Contrato 141: enviar a proposta, com o token de clique (o mesmo esquema do `scribe:whatsapp-send`). */
export const atendimentoDraftSendRequestSchema = z
  .object({ chatId: atendimentoChatIdSchema, text: z.string().max(WHATSAPP_SEND_TEXT_MAX).refine((value) => value.trim() !== ''), clickToken: z.string().max(100) })
  .strict()
