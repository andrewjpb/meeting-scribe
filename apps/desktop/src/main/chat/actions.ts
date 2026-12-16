// Ações do Assistente (contrato 25, CA3 e CA5). Duas partes, as duas no main:
// - `extractActions`: no fim de uma resposta do Assistente, os blocos cercados `lap-acao` com JSON viram ações. O
//   JSON é validado aqui (zod); o que o cartão mostra (o nome e o número da conversa, o nome do agente, o título da
//   reunião) é lido do app, nunca do texto do modelo. Bloco inválido, de conversa ou agente que não existe, ou acima
//   do limite fica no texto como veio (texto comum). Ação nenhuma roda aqui: o cartão só é gravado como `proposed`.
// - `createChatActions`: o que o clique no cartão faz. "Criar lembrete" cria a tarefa "uma vez" das Automações (23);
//   "Descartar", "Enviar" (que já passou pelo envio do contrato 24, com o token de clique e o diálogo nativo) e a
//   tarefa salva no formulário só gravam o estado. Cartão usado não roda de novo (recarregar a conversa não repete).
// Nada daqui importa o serviço do WhatsApp: o nome das conversas chega por uma função de leitura injetada.
// Contrato 45: os cartões de email (a lista e o rascunho de resposta) e o lembrete de responder um email. O que o cartão
// mostra (quem mandou, o assunto, a conta, o destinatário, o Message-ID) vem do cache do app pela referência "em-…";
// nada daqui importa o serviço do email nem envia: o "Enviar" do rascunho passa pelo `emailSend` do preload (o token de
// clique do contrato 42) e aqui só grava "Enviado às hh:mm".
// Contrato 78: o evento no Calendário do Mac (a agenda resolvida pelo nome entre as graváveis, gravado pelo `lap-calendar`
// só no clique em "Pôr na agenda") e os cartões de alterar e apagar um lembrete, que só aceitam o id de um lembrete que
// existe nas Automações. O modelo nunca vê o id de uma agenda: ele escreve o nome.
// Contrato 76: o rascunho para o Instagram. A conta é resolvida entre as conectadas (a única, ou a nomeada pelo @); o clique
// em "Criar rascunho" só põe o rascunho, sem mídia, na fila da conta (pela função injetada, que usa o `savePublication`
// das redes): nada daqui importa o serviço das redes, publica ou agenda.
// Contrato 117: os cartões do funil de vendas. Oportunidade, etapa e contato são resolvidos pelo funil do app (o id que
// não existe e a etapa que não bate viram cartão `failed` com a razão); o clique grava só pelo serviço do funil (110).
// Contrato 127: as tarefas. O cartão `lembrete` cria uma tarefa com `lembreteEm` (não mais a tarefa "uma vez" das
// Automações) e `lembrete-editar`/`-apagar` mexem na tarefa aberta com lembrete; os cartões `tarefa-criar`, `-concluir` e
// `-adiar` resolvem o id (inteiro ou curto) nas tarefas do app e a oportunidade e o contato pelo nome no funil. O clique
// grava só pelo serviço das tarefas (122).
// Contrato 168 (pastas-assistente E): a resposta de email com anexos das pastas permitidas. O modelo só escreve os ids de
// `PASTAS.md`; o main os resolve pelo índice da conversa (nunca um caminho do texto), aplica os limites do Composer e, no
// "Abrir no Composer", relê cada arquivo (caminho real dentro da pasta, sem link, com o tamanho gravado) e devolve os
// bytes ao Composer. Daqui nada é enviado: o envio continua o "Enviar" do Composer, com o token de clique.
// Contrato 163: a triagem do WhatsApp. `triagem-agente` lê o agente e a tarefa da triagem nas Automações e, no clique, cria
// pelo modelo pronto, edita, pausa ou retoma pelas funções injetadas das Automações; `triagem-etiqueta` lê a conversa e a
// etiqueta de agora e, no clique, grava pelo `set` da triagem (a escolha do dono). Nenhum dos dois envia mensagem.
// Contrato 176: o arquivo de uma mensagem do WhatsApp (`whatsapp-arquivo`). O modelo só escreve a conversa e o id da
// mensagem; o main confere pela ponte (`findMedia`) que ela tem mídia que baixa e lê o nome, o tipo, o tamanho e a conversa.
// O clique no cartão vai direto aos `scribe:whatsapp-file-*`; aqui só grava o estado depois (aberto, salvo, falhou).
// Contrato 187: os boards (`board-criar`, `board-editar`). Os widgets propostos passam pelo catálogo aqui (o inválido vira o
// cartão com o erro); o board do editar é resolvido pelo id inteiro, o curto ou o nome no store. O clique grava só pelo
// store dos boards (182): o editar reaplica sobre o board de agora, sem mexer na posição de quem fica.
// Contrato 153: o agente de atendimento do WhatsApp. A conversa (nome, telefone, tipo) e os agentes que já existem vêm do
// app; o clique cria o agente e, com a conversa, a marca sempre em modo Rascunho, pelas funções injetadas (o store do
// atendimento, montado em `index.ts`): nada daqui importa o atendimento. As regras do agente nunca vão para o log.
// Contrato 192: o modo e o "Apresenta-se como assistente" no cartão de criar e o cartão `atendimento-conversa` (ligar,
// trocar o agente ou o modo, pausar, desligar). O bloco da IA só propõe: "sozinho" sem o pedido da pessoa neste turno vira
// Rascunho (`pediuSozinho`), o bloco com campo de aceite é descartado, e o clique grava o automático só com `aceiteRisco`
// no próprio pedido, registrado pelo mesmo `acceptRisk` do painel antes de gravar o atendimento.
// Contrato 199: o PDF atrás de um endereço que veio de material (`pdf-baixar`). O cartão mostra o endereço normalizado; só
// o clique baixa (pela função injetada, `downloadPdf`) e grava o anexo na conversa (`addDownloaded`).
// Contrato 238: editar um agente de atendimento que já existe (`atendimento-agente-editar`). O agente é achado pelo nome
// no estado do atendimento; o "antes" é o gravado e o "depois", o antes com o que o bloco muda. O clique relê o agente pelo
// id e grava pelo `saveAgent` com o id, mantendo o personagem; nenhum atendimento de conversa muda.
// Contrato 239: no cartão da conversa, `retomar` (o `resume` do serviço, o mesmo "Retomar agora" do painel), a caixa
// "Retomar agora" no `ligar` de uma conversa pausada e `pausa-resposta` ("Pausar quando eu responder", pelo `saveBinding`).
// O resultado do `ligar` sempre diz se a pausa continua.
import { createHash, randomUUID } from 'node:crypto'
import { z } from 'zod'
import {
  ACTION_FENCE,
  ACTIONS_PER_MESSAGE_MAX,
  BOARD_ACTION_KINDS,
  BOARD_ATUALIZADO_TEXT,
  BOARD_CRIADO_TEXT,
  BOARD_MUDOU_TEXT,
  BOARD_PASSARIA_TEXT,
  BOARD_SUMIU_TEXT,
  boardWidgetInexistenteText,
  ATENDIMENTO_ACTION_KINDS,
  ATENDIMENTO_AGENTE_ATUALIZADO_TEXT,
  ATENDIMENTO_AGENTE_CITADO_TEXT,
  ATENDIMENTO_AGENTE_NADA_MUDA_TEXT,
  ATENDIMENTO_AGENTE_CRIADO_TEXT,
  ATENDIMENTO_AGENTE_MARCADO_AUTO_TEXT,
  ATENDIMENTO_AGENTE_MARCADO_TEXT,
  ATENDIMENTO_CARD_PAUSA_MAX_DIAS,
  ATENDIMENTO_CONVERSA_ACOES,
  ATENDIMENTO_CONVERSA_MUDOU_TEXT,
  ATENDIMENTO_DESLIGADO_AVISO_TEXT,
  ATENDIMENTO_DESLIGADO_TEXT,
  ATENDIMENTO_GRUPO_TEXT,
  ATENDIMENTO_MARCAR_FALHOU_TEXT,
  ATENDIMENTO_MODO_LABELS,
  ATENDIMENTO_NADA_MUDA_TEXT,
  ATENDIMENTO_NAO_PAUSADO_TEXT,
  ATENDIMENTO_NOME_EXISTE_TEXT,
  ATENDIMENTO_PAUSA_FAIXA_TEXT,
  ATENDIMENTO_PAUSADO_TEXT,
  ATENDIMENTO_RETOMADO_TEXT,
  ATENDIMENTO_SEM_ATENDIMENTO_TEXT,
  atendimentoAgenteTrocadoText,
  atendimentoAteLabel,
  atendimentoLigadoPausadoText,
  atendimentoLigadoSemPausaText,
  atendimentoLigadoText,
  atendimentoPausaRespostaLabel,
  atendimentoPausaRespostaText,
  pausaRespostaDeHoje,
  atendimentoModoTrocadoText,
  EMAIL_CARD_ITEMS_MAX,
  emailSentText,
  AUTOMATIONS_TABS,
  CHAT_ACTION_ERROR_MAX,
  DISMISSED_TEXT,
  EMAIL_REPLY_ATTACHMENTS_MAX,
  EMAIL_REPLY_MISSING_MAX,
  EMAIL_REPLY_MISSING_TEXT_MAX,
  EMAIL_REPLY_OPENED_TEXT,
  EMAIL_REPLY_REQUESTED_MAX,
  EVENT_DEFAULT_DURATION_MS,
  EVENT_LOCATION_MAX,
  EVENT_NOTES_MAX,
  EVENT_TITLE_MAX,
  eventAlreadyText,
  eventCreatedText,
  FUNIL_ACTION_KINDS,
  FUNIL_CARD_CONTATOS_MAX,
  FUNIL_CARD_NOTA_MAX,
  FUNIL_CARD_PASSO_MAX,
  FUNIL_CONTATO_COMPLETADO_TEXT,
  FUNIL_CONTATO_CRIADO_TEXT,
  FUNIL_CONTATO_SEM_CANAL,
  FUNIL_ETAPA_NAO_ENCONTRADA,
  FUNIL_OPORTUNIDADE_CRIADA_TEXT,
  FUNIL_OPORTUNIDADE_NAO_ENCONTRADA,
  funilMovidaText,
  INSTAGRAM_DRAFT_CAPTION_MAX,
  INSTAGRAM_DRAFT_CREATED_TEXT,
  openLabel,
  OPEN_SCREENS,
  OPORTUNIDADE_FECHADA_TEXT,
  phoneOfChatId,
  REMINDER_TEXT_MAX,
  reminderChangedText,
  reminderCreatedText,
  REMINDER_DELETED_TEXT,
  REMINDER_GONE_TEXT,
  sentText,
  TAREFA_ACTION_KINDS,
  TAREFA_ESCOLHA_CONTATO_TEXT,
  TAREFA_ESCOLHA_OPORTUNIDADE_TEXT,
  TAREFA_GONE_TEXT,
  tarefaAdiadaText,
  tarefaConcluidaText,
  tarefaCriadaText,
  tarefaJaExistiaText,
  tarefaPrazoAtualizadoText,
  TASK_CREATED_TEXT,
  isTriagemOpenTab,
  TRIAGEM_ACTION_KINDS,
  TRIAGEM_AGENTE_ACOES,
  TRIAGEM_AGENTE_RESULT,
  TRIAGEM_CONVERSA_NAO_ENCONTRADA_TEXT,
  TRIAGEM_INSTRUCOES_PREVIEW,
  TRIAGEM_JA_EXISTIA_TEXT,
  TRIAGEM_RETOMADO_PAUSADOS_TEXT,
  TRIAGEM_SEM_AGENTE_TEXT,
  triagemEtiquetaText,
  triagemTabOpenLabel,
  WHATSAPP_CHOICES_MAX,
  WHATSAPP_FILE_FOLDER_LABEL_MAX,
  WHATSAPP_FILE_NOTE_MAX,
  type AtendimentoAgenteCampos,
  type AtendimentoCardAviso,
  type ChatAction,
  type ChatActionBoard,
  type ChatActionBoardEditar,
  type AtendimentoConversaAcao,
  type AtendimentoConversaHoje,
  type ChatActionAtendimento,
  type ChatActionAtendimentoCampos,
  type ChatActionAtendimentoConversa,
  type ChatActionAtendimentoEditar,
  type ChatActionPdfBaixar,
  type ChatActionAtendimentoCriar,
  type ChatActionCalendar,
  type ChatActionEvent,
  type ChatActionFunil,
  type ChatActionFunilContato,
  type ChatActionOportunidadeCriar,
  type ChatActionAtendimentoRequest,
  type ChatActionResult,
  type ChatActionTarefa,
  type ChatActionTriagem,
  type ChatActionTriagemAgente,
  type ChatCalendarAccess,
  type TriagemAgenteAviso,
  type EmailCardItem,
  type EmailComposeFromAction,
  type EmailReplyAction,
  type EmailReplyAttachment,
  emailReplyAttachmentSource,
  type OpenScreen,
  type ReminderEmail,
} from '../../shared/assistant'
import { EMAIL_ATTACH_MAX_BYTES, EMAIL_ATTACH_MAX_FILES, EMAIL_REF_PATTERN, EMAIL_TEXT_MAX, isSent, prefixedSubject, type EmailAccountStatus, type EmailMessage, type EmailOutgoingAttachment } from '../../shared/email'
import type { FolderFileEntry } from '../../shared/assistant-folders'
import {
  AGENT_INSTRUCTIONS_MAX,
  describeSchedule,
  TASK_MESSAGE_MAX,
  TASK_NAME_MAX,
  TRIAGEM_TEMPLATE,
  wallTime,
  zonedInstant,
  type Agent,
  type AgentInput,
  type AgentSaveResult,
  type ScheduledTask,
  type TaskInput,
  type TaskSaveResult,
  type TaskToggleResult,
} from '../../shared/automations'
import { automationIdSchema, scheduleSchema } from '../../shared/automations-schema'
import {
  ATENDIMENTO_BINDING_DEFAULTS,
  ATENDIMENTO_INSTRUCTIONS_MAX,
  ATENDIMENTO_MODELS,
  ATENDIMENTO_MODES,
  ATENDIMENTO_NAME_MAX,
  ATENDIMENTO_NEVER_MAX,
  ATENDIMENTO_PAUSE_ON_MY_REPLY_MAX,
  ATENDIMENTO_TONE_MAX,
  atendimentoBindingInputDe,
  isGroupChat,
  type AtendimentoAgent,
  type AtendimentoAgentInput,
  type AtendimentoAgentSaveResult,
  type AtendimentoBindingInput,
  type AtendimentoBindingSaveResult,
  type AtendimentoError,
  type AtendimentoMode,
  type AtendimentoResult,
  type AtendimentoState,
} from '../../shared/atendimento'
import { atendimentoAgentInputSchema } from '../../shared/atendimento-schema'
import type { Chat, ChatMessage } from '../../shared/chat'
import { FUNIL_ETAPA_NOME_MAX, FUNIL_NOME_MAX, type Etapa, type FunilActionResult, type FunilState, type FunilView, type Oportunidade } from '../../shared/funil'
import { mesmoTelefone, normalizarEmail, normalizarTelefone, semAcento } from '../../shared/funil-logic'
import { CHARACTER_DEFAULT, CHARACTER_IDS, isCharacterId, type CharacterId } from '../../shared/personagens'
import { SETTINGS_TABS } from '../../shared/routes'
import { TAREFA_DETALHE_MAX, TAREFA_ID_CURTO, TAREFA_TITULO_MAX, type Tarefa } from '../../shared/tarefas'
import { chipsDe, etiquetaVazia, TRIAGEM_ESPERA_SEG, type Etiqueta, type EtiquetaPatch, type TriagemStatus } from '../../shared/triagem'
import { diaNoFuso, diaValido } from '../../shared/tarefas-logic'
import {
  WHATSAPP_CHAT_ID_PATTERN,
  WHATSAPP_DOWNLOADABLE_KINDS,
  WHATSAPP_MESSAGE_ID_PATTERN,
  WHATSAPP_SEND_TEXT_MAX,
  type WhatsAppChatKind,
  type WhatsAppMedia,
  type WhatsAppMediaRequest,
  type WhatsAppMediaResult,
} from '../../shared/whatsapp'
import { safeFileName, whatsappFileErrorText } from '../../shared/whatsapp-files'
import { normalizeWhen } from '../invites/map'
import type { MacCalendar } from '../mac-calendar/process'
import type { MacCalendarCreateArgs, MacCalendarError } from '../mac-calendar/protocol'
import type { FunilService } from '../funil/service'
import type { TarefasService } from '../tarefas/service'
import type { ChatEventsStore } from './events-store'
import { attachmentName } from '../email/attach'
import { locateFolderFile, readNoFollow } from './folder-tools'
import type { FolderIndex } from './folders'
import { calendarIdSchema, CHAT_CALENDARS_MAX, chatIdSchema, type ChatStore } from './store'
import { captionStats } from '../../shared/redes-rules'
import { AVISO_MAX, BOARD_NOME_MAX, BOARD_WIDGETS_MAX, PROPOSTA_WIDGETS_MAX, WIDGET_ID_TAMANHO, type Board, type PosicaoWidget, type Widget } from '../../shared/boards'
import { textoDosProblemas } from '../../shared/boards-catalogo'
import { dentroDaGrade, posicionar, sobrepoe } from '../../shared/boards-grade'
import { validarBoardProposto } from '../../shared/boards-schema'
import type { BoardsStore } from '../boards/store'
import { PDF_CARD_NOTE_MAX, PDF_CARD_SITE_MAX, PDF_LINK_ERROR_TEXT, type ChatAttachAddResult } from '../../shared/chat-attachments'
import { fetchableUrl } from '../acp/web'
import { siteOf, type PdfLinkResult } from './pdf-link'

/** Bloco ```lap-acao … ``` numa linha própria, com o JSON dentro. */
const FENCE_PATTERN = new RegExp(`(^|\\n)[ \\t]*\`\`\`${ACTION_FENCE}[ \\t]*\\n([\\s\\S]*?)\\n[ \\t]*\`\`\`[ \\t]*(?=\\n|$)`, 'g')

/** Horário com o fuso explícito (`…-03:00` ou `…Z`): "amanhã às 9" já resolvido pelo assistente. */
const zonedIso = z
  .string()
  .max(40)
  .regex(/(Z|[+-]\d{2}:\d{2})$/)
  .refine((value) => !Number.isNaN(Date.parse(value)), 'data inválida')
const whatsappChatId = z.string().regex(WHATSAPP_CHAT_ID_PATTERN)
const emailRef = z.string().regex(EMAIL_REF_PATTERN)
const line = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .transform((value) => value.replace(/\s+/g, ' '))

/**
 * Contrato 78: a data do evento. ISO 8601 com ou sem o fuso (sem ele, vale o fuso do Mac), ou só o dia ("2026-11-20",
 * que vira dia inteiro).
 */
const EVENT_WHEN = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2})?)?$/
const eventWhenText = z.string().trim().max(40).regex(EVENT_WHEN)

/** Contrato 117: um dia `AAAA-MM-DD` que existe. */
const funilDia = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const [year = 0, month = 0, day = 0] = value.split('-').map(Number)
    return month >= 1 && month <= 12 && day >= 1 && day <= new Date(Date.UTC(year, month, 0)).getUTCDate()
  }, 'dia inválido')
const funilId = z.string().trim().min(1).max(200)
/** Contrato 127: o id de uma tarefa (o uuid, ou os 8 primeiros caracteres dele). */
const tarefaIdSchema = z.string().trim().regex(/^[\w-]{1,100}$/)
/** Texto opcional de uma linha: vazio vale como ausente. */
const funilOpcional = (max: number) =>
  z
    .string()
    .max(max * 4)
    .nullable()
    .optional()
    .transform((value) => (value ? value.replace(/\s+/g, ' ').trim().slice(0, max).trim() || null : null))

/** Contrato 192 (D1): o modo no bloco da IA, nas palavras do cartão; o cartão guarda o do store (`draft`, `auto`). */
const ATENDIMENTO_BLOCO_MODOS = ['rascunho', 'sozinho'] as const
/** Contrato 192 (D2): as chaves dos blocos de atendimento que o app conhece; nenhuma é de aceite. */
const ATENDIMENTO_BLOCO_CHAVES: readonly string[] = ['tipo', 'nome', 'regras', 'tom', 'nunca', 'modelo', 'conversa', 'modo', 'identificar', 'acao', 'agente', 'pausarAte', 'retomar', 'pausaResposta']
/** Contrato 192 (D8), contrato 239: as ações do cartão da conversa sem modo nem "Apresenta-se" (nem no bloco, nem no clique). */
const ATENDIMENTO_CONVERSA_SEM_MODO: ReadonlySet<AtendimentoConversaAcao> = new Set(['pausar', 'desligar', 'retomar', 'pausa-resposta'])
/** Contrato 192 (D2): a frase da recusa do bloco com campo de aceite (também a marca para o log em `extractActions`). */
const ATENDIMENTO_ACEITE_NO_BLOCO = 'campo de aceite no bloco'
/**
 * Contrato 192 (D2, N3): o bloco de atendimento que traz uma chave desconhecida com cara de aceite do risco é reprovado
 * inteiro (fica no texto); a chave desconhecida inofensiva continua ignorada.
 */
function semCampoDeAceite(value: Record<string, unknown>, ctx: z.RefinementCtx): void {
  if (Object.keys(value).some((key) => !ATENDIMENTO_BLOCO_CHAVES.includes(key) && /aceit|risc|risk|accept/i.test(key))) ctx.addIssue({ code: 'custom', message: ATENDIMENTO_ACEITE_NO_BLOCO })
}

/**
 * Contrato 215 (D11): o personagem no bloco é texto livre, lido só pela lista em `personagemDoBloco`; o valor de tipo
 * errado ou longo demais vira ausente, para um id ruim não derrubar o bloco.
 */
const personagemNoBloco = z.string().max(40).optional().catch(undefined)

/**
 * Contrato 215 (D11, R9): o personagem do cartão a partir do bloco. O id do catálogo vale como sugestão do Assistente;
 * ausente, vazio ou fora do catálogo, o padrão do tipo (nunca o texto que o modelo escreveu).
 */
export function personagemDoBloco(valor: string | undefined, padrao: CharacterId): { personagem: CharacterId; personagemSugerido: boolean } {
  return isCharacterId(valor) ? { personagem: valor, personagemSugerido: true } : { personagem: padrao, personagemSugerido: false }
}

/**
 * Contrato 215 (Adendo 2, B2): o personagem que o cartão guarda depois do clique; "sugerido" só fica quando é o mesmo que o
 * Assistente sugeriu.
 */
export function personagemDoCartao(
  card: Pick<ChatActionAtendimentoCriar, 'personagem' | 'personagemSugerido'>,
  personagem: CharacterId | null,
): { personagem: CharacterId | null; personagemSugerido: boolean } {
  return { personagem, personagemSugerido: card.personagemSugerido === true && card.personagem === personagem }
}

/** O JSON que o Claude escreve, com os nomes do contrato. Campo a mais é ignorado. */
const proposedSchema = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('lembrete'), quando: zonedIso, texto: line(REMINDER_TEXT_MAX), conversaWhatsApp: whatsappChatId.nullable().optional(), horaPadrao: z.boolean().optional(), email: emailRef.nullable().optional() }),
  z.object({ tipo: z.literal('whatsapp-resposta'), chatId: whatsappChatId, texto: z.string().trim().min(1).max(WHATSAPP_SEND_TEXT_MAX) }),
  z.object({ tipo: z.literal('agendamento'), nome: line(TASK_NAME_MAX), agente: z.string().trim().min(1).max(100), mensagem: z.string().trim().min(1).max(TASK_MESSAGE_MAX), schedule: scheduleSchema }),
  z.object({ tipo: z.literal('abrir'), tela: z.enum(OPEN_SCREENS), alvo: z.string().trim().max(200).nullable().optional() }),
  // Contrato 45.
  z.object({ tipo: z.literal('emails'), mensagens: z.array(emailRef).min(1).max(EMAIL_CARD_ITEMS_MAX * 2) }),
  // Contrato 168: `anexos` com os ids de PASTAS.md e `faltando` com o que não foi achado. O que passa dos limites do cartão
  // (o 11º anexo, o item longo, o 11º faltante) não recusa o bloco: é cortado ou vira faltante na resolução. Contrato 177:
  // o anexo também pode ser a mídia de uma mensagem do WhatsApp (`whatsapp: {conversa, midia}`), resolvida pela ponte.
  z.object({
    tipo: z.literal('email-resposta'),
    email: emailRef,
    texto: z.string().trim().min(1).max(EMAIL_TEXT_MAX),
    anexos: z
      .array(
        z.union([
          z.object({ id: z.string().regex(/^[0-9a-f]{16}$/), pedido: z.string().max(EMAIL_REPLY_REQUESTED_MAX * 4).optional() }),
          z.object({
            whatsapp: z.object({ conversa: whatsappChatId, midia: z.string().regex(WHATSAPP_MESSAGE_ID_PATTERN) }),
            pedido: z.string().max(EMAIL_REPLY_REQUESTED_MAX * 4).optional(),
          }),
        ]),
      )
      .max(EMAIL_REPLY_ATTACHMENTS_MAX * 2)
      .optional(),
    faltando: z
      .array(z.string().max(EMAIL_REPLY_MISSING_TEXT_MAX * 4))
      .max(EMAIL_REPLY_MISSING_MAX * 2)
      .optional(),
  }),
  // Contrato 78: o título e as notas a mais são cortados (não recusados).
  z.object({
    tipo: z.literal('evento'),
    titulo: z.string().trim().min(1).max(EVENT_TITLE_MAX * 10),
    inicio: eventWhenText,
    fim: eventWhenText.nullable().optional(),
    diaInteiro: z.boolean().optional(),
    local: z.string().max(EVENT_LOCATION_MAX * 4).nullable().optional(),
    notas: z.string().max(EVENT_NOTES_MAX * 4).nullable().optional(),
    agenda: z.string().trim().max(300).nullable().optional(),
  }),
  z.object({ tipo: z.literal('lembrete-editar'), id: automationIdSchema, quando: zonedIso.optional(), texto: line(REMINDER_TEXT_MAX).optional() }),
  z.object({ tipo: z.literal('lembrete-apagar'), id: automationIdSchema }),
  // Contrato 76: a legenda mantém as quebras de linha; a acima dos limites do Instagram vira cartão com o problema marcado.
  z.object({
    tipo: z.literal('instagram-rascunho'),
    conta: z.string().trim().max(100).nullable().optional(),
    legenda: z.string().max(INSTAGRAM_DRAFT_CAPTION_MAX),
    quando: zonedIso.nullable().optional(),
  }),
  // Contrato 117: o funil de vendas. O valor vem em reais; a etapa, pelo nome; o id, copiado do FUNIL.md.
  z.object({
    tipo: z.literal('oportunidade-criar'),
    titulo: line(FUNIL_NOME_MAX),
    empresa: funilOpcional(FUNIL_NOME_MAX),
    contatos: z
      .array(z.object({ nome: line(FUNIL_NOME_MAX), email: z.string().max(320).nullable().optional() }))
      .max(FUNIL_CARD_CONTATOS_MAX)
      .optional(),
    etapa: funilOpcional(FUNIL_ETAPA_NOME_MAX),
    valor: z.number().min(0).max(1e12).nullable().optional(),
    previsao: funilDia.nullable().optional(),
    proximoPasso: z.object({ texto: line(FUNIL_CARD_PASSO_MAX), data: funilDia.nullable().optional() }).nullable().optional(),
  }),
  z.object({ tipo: z.literal('oportunidade-mover'), oportunidadeId: funilId, etapa: line(FUNIL_ETAPA_NOME_MAX * 2), nota: funilOpcional(FUNIL_CARD_NOTA_MAX) }),
  z.object({ tipo: z.literal('oportunidade-proximo-passo'), oportunidadeId: funilId, texto: line(FUNIL_CARD_PASSO_MAX), data: funilDia.nullable().optional() }),
  z.object({
    tipo: z.literal('contato-criar'),
    nome: line(FUNIL_NOME_MAX),
    email: z.string().max(320).nullable().optional(),
    telefone: z.string().max(40).nullable().optional(),
    empresa: funilOpcional(FUNIL_NOME_MAX),
    cargo: funilOpcional(FUNIL_NOME_MAX),
  }),
  // Contrato 127 (R28): as tarefas. A oportunidade e o contato pelo nome; o id, inteiro ou curto, copiado do TAREFAS.md.
  z.object({
    tipo: z.literal('tarefa-criar'),
    titulo: line(TAREFA_TITULO_MAX),
    prazo: funilDia.nullable().optional(),
    lembrete: zonedIso.nullable().optional(),
    oportunidade: funilOpcional(FUNIL_NOME_MAX),
    contato: funilOpcional(FUNIL_NOME_MAX),
  }),
  z.object({ tipo: z.literal('tarefa-concluir'), id: tarefaIdSchema }),
  z.object({ tipo: z.literal('tarefa-adiar'), id: tarefaIdSchema, prazo: funilDia }),
  // Contrato 163: a triagem do WhatsApp. A etiqueta pede ao menos um dos dois eixos; "nenhum" limpa o âmbito.
  z.object({
    tipo: z.literal('triagem-agente'),
    acao: z.enum(TRIAGEM_AGENTE_ACOES),
    instrucoes: z.string().trim().min(1).max(AGENT_INSTRUCTIONS_MAX).optional(),
    esperaSeg: z.number().int().min(TRIAGEM_ESPERA_SEG.min).max(TRIAGEM_ESPERA_SEG.max).optional(),
    grupos: z.boolean().optional(),
    // Contrato 215 (D11): só lido com `acao: 'criar'`.
    personagem: personagemNoBloco,
  }),
  z
    .object({ tipo: z.literal('triagem-etiqueta'), chatId: whatsappChatId, urgente: z.boolean().optional(), ambito: z.enum(['pessoal', 'profissional', 'nenhum']).optional() })
    .refine((value) => value.urgente !== undefined || value.ambito !== undefined, 'urgente ou ambito'),
  // Contrato 176: `midia` é o id da mensagem (o que vem depois de "mídia" na linha do anexo).
  z.object({ tipo: z.literal('whatsapp-arquivo'), conversa: whatsappChatId, midia: z.string().regex(WHATSAPP_MESSAGE_ID_PATTERN), nota: funilOpcional(WHATSAPP_FILE_NOTE_MAX) }),
  // Contrato 187 (D16): os boards. Aqui só a forma e as contagens; cada widget passa pelo catálogo na resolução (o widget
  // inválido vira o cartão com o erro, não o bloco em texto). O board do editar: o id inteiro, o curto ou o nome.
  z.object({
    tipo: z.literal('board-criar'),
    nome: line(BOARD_NOME_MAX),
    widgets: z.array(z.unknown()).min(1).max(PROPOSTA_WIDGETS_MAX),
    aviso: z.string().max(AVISO_MAX).nullable().optional(),
  }),
  z
    .object({
      tipo: z.literal('board-editar'),
      board: z.string().trim().min(1).max(100),
      nome: line(BOARD_NOME_MAX).optional(),
      adicionar: z.array(z.unknown()).max(PROPOSTA_WIDGETS_MAX).optional(),
      remover: z.array(z.string().trim().min(1).max(64)).max(BOARD_WIDGETS_MAX).optional(),
      substituir: z
        .array(z.object({ id: z.string().trim().min(1).max(64), widget: z.unknown() }))
        .max(PROPOSTA_WIDGETS_MAX)
        .optional(),
    })
    .refine((value) => value.nome !== undefined || Boolean(value.adicionar?.length || value.remover?.length || value.substituir?.length), 'nome, adicionar, remover ou substituir'),
  // Contrato 153: o agente de atendimento. Contrato 192 (D1, D2): o modo e o "identificar" são só proposta (quem decide é o
  // clique); um campo de aceite no bloco o descarta inteiro.
  z
    .object({
      tipo: z.literal('atendimento-agente-criar'),
      nome: line(ATENDIMENTO_NAME_MAX),
      regras: z.string().max(ATENDIMENTO_INSTRUCTIONS_MAX),
      tom: z.string().max(ATENDIMENTO_TONE_MAX).nullable().optional(),
      nunca: z.string().max(ATENDIMENTO_NEVER_MAX).nullable().optional(),
      modelo: z.enum(ATENDIMENTO_MODELS),
      conversa: whatsappChatId.nullable().optional(),
      modo: z.enum(ATENDIMENTO_BLOCO_MODOS).optional(),
      identificar: z.boolean().optional(),
      // Contrato 215 (D11).
      personagem: personagemNoBloco,
    })
    .loose()
    .superRefine(semCampoDeAceite),
  // Contrato 192 (D8): o atendimento de uma conversa, com um agente que já existe. `agente` em ligar e trocar-agente; `modo`
  // em trocar-modo; `pausarAte` só em pausar; pausar e desligar sem modo nem "identificar". Contrato 239: `retomar`
  // (booleano) só no ligar; `pausaResposta` (minutos, 0 a 1440; 0 = "Não pausar") obrigatório em pausa-resposta e só nela;
  // retomar e pausa-resposta também sem modo nem "identificar".
  z
    .object({
      tipo: z.literal('atendimento-conversa'),
      conversa: whatsappChatId,
      acao: z.enum(ATENDIMENTO_CONVERSA_ACOES),
      agente: z.string().trim().min(1).max(100).optional(),
      modo: z.enum(ATENDIMENTO_BLOCO_MODOS).optional(),
      identificar: z.boolean().optional(),
      pausarAte: zonedIso.optional(),
      retomar: z.boolean().optional(),
      pausaResposta: z.number().int().min(0).max(ATENDIMENTO_PAUSE_ON_MY_REPLY_MAX).optional(),
    })
    .loose()
    .superRefine(semCampoDeAceite)
    .refine((value) => (value.acao === 'ligar' || value.acao === 'trocar-agente' ? value.agente !== undefined : true), 'agente')
    .refine((value) => (value.acao === 'trocar-modo' ? value.modo !== undefined : true), 'modo')
    .refine((value) => (value.acao === 'pausar' ? value.pausarAte !== undefined : value.pausarAte === undefined), 'pausarAte')
    .refine(
      (value) => (ATENDIMENTO_CONVERSA_SEM_MODO.has(value.acao) ? value.modo === undefined && value.identificar === undefined : true),
      'modo em pausar, desligar, retomar ou pausa-resposta',
    )
    .refine((value) => (value.acao === 'ligar' ? true : value.retomar === undefined), 'retomar fora do ligar')
    .refine((value) => (value.acao === 'pausa-resposta' ? value.pausaResposta !== undefined : value.pausaResposta === undefined), 'pausaResposta'),
  // Contrato 238 (D2): editar um agente de atendimento que já existe, citado pelo nome de hoje (`agente`), só com os campos
  // que mudam, nas chaves do bloco de criar. Estrito: uma chave desconhecida reprova o bloco inteiro. `tom` e `nunca`
  // nulos ficam como estão (vazio apaga).
  z
    .object({
      tipo: z.literal('atendimento-agente-editar'),
      agente: z.string().trim().min(1).max(100),
      nome: line(ATENDIMENTO_NAME_MAX).optional(),
      regras: z.string().max(ATENDIMENTO_INSTRUCTIONS_MAX).optional(),
      tom: z.string().max(ATENDIMENTO_TONE_MAX).nullable().optional(),
      nunca: z.string().max(ATENDIMENTO_NEVER_MAX).nullable().optional(),
      modelo: z.enum(ATENDIMENTO_MODELS).optional(),
    })
    .strict(),
  // Contrato 199 (D12): o PDF atrás de um endereço que veio de material; o endereço passa por `fetchableUrl` na resolução.
  z.object({ tipo: z.literal('pdf-baixar'), url: z.string().min(1).max(4_000), nota: z.string().min(1).max(PDF_CARD_NOTE_MAX).optional() }),
])
type Proposed = z.infer<typeof proposedSchema>
type FunilProposed = Extract<Proposed, { tipo: ChatActionFunil['kind'] }>

/** O que o main lê do app para montar o cartão. */
export interface ActionResolver {
  /** Nome e tipo de uma conversa do WhatsApp; `null` se ela não existe (ou o WhatsApp não está conectado). */
  whatsappChat?: (chatId: string) => Promise<{ name: string; kind: WhatsAppChatKind; phone?: string | undefined } | null>
  agents?: () => Promise<readonly { id: string; name: string }[]>
  meeting?: (meetingId: string) => Promise<{ title: string } | null>
  /** Contrato 45: o email de uma referência "em-…" (do cache, ou achado pela busca); `null` se não existe ou bloqueado. */
  email?: (ref: string) => Promise<{ status: EmailAccountStatus; message: EmailMessage; mailbox: string | null; pending: boolean } | null>
  /** Contrato 78: o Calendário do Mac, só para ler o acesso e as agendas (montar o cartão não grava nada). */
  calendar?: Pick<MacCalendar, 'status' | 'calendars'>
  /** Contrato 78: a agenda padrão de Configurações › Email › Convites (`inviteCalendarId`). */
  preferredCalendar?: () => Promise<string | null>
  /**
   * Contrato 127: as tarefas do app, só para ler (o lembrete que o cartão de alterar ou apagar aceita, a tarefa de concluir,
   * adiar ou abrir); `null` com o app bloqueado.
   */
  tarefas?: () => Promise<readonly Tarefa[] | null>
  /** Contrato 76: as contas do Instagram conectadas (o id e o @), para o cartão do rascunho. */
  instagramAccounts?: () => Promise<readonly InstagramDraftAccount[]>
  /** Contrato 117: o funil de vendas, só para ler (montar o cartão não grava nada); `null` com o app bloqueado. */
  funil?: () => Promise<FunilView | null>
  /**
   * Contrato 168: um arquivo do último índice das pastas desta conversa, pelo id, e o nome da pasta permitida dele; `null`
   * se o id não está no índice ou a pasta saiu da lista.
   */
  folderFile?: (id: string) => { entry: FolderFileEntry; folderLabel: string } | null
  /**
   * Contrato 163: a triagem, só para ler: o estado do motor e o agente e a tarefa dela (das Automações); `null` com o app
   * bloqueado (o bloco fica como texto).
   */
  triagem?: () => Promise<{ status: TriagemStatus; agent: Agent | null; task: ScheduledTask | null } | null>
  /** Contrato 163: as etiquetas de agora, por conversa; `null` com o app bloqueado. */
  triagemEtiquetas?: () => Promise<Readonly<Record<string, Etiqueta>> | null>
  /** Contrato 187: os boards do app, só para ler (o board do editar e do "Abrir"); `null` com o app bloqueado. */
  boards?: () => Promise<readonly Board[] | null>
  /** Contrato 176: a mídia de uma mensagem da conversa (o `findMedia` da ponte); `null` se não existe ou bloqueado. */
  whatsappMedia?: (chatId: string, messageId: string) => Promise<WhatsAppMedia | null>
  /** Contrato 153: o estado do atendimento no WhatsApp, só para ler (os avisos do cartão); `null` com o app bloqueado. */
  atendimento?: () => Promise<AtendimentoState | null>
  /**
   * Contrato 192 (D3): a pergunta da pessoa neste turno (a mensagem `user` que disparou a resposta). Sem ela, vale como
   * "não pediu": o "sozinho" proposto vira Rascunho.
   */
  pergunta?: string
  /**
   * Contrato 192 (devolução): o turno leu mídia ou material (a marca do contrato 149, `mediaSeen` do serviço do chat):
   * nenhum cartão de atendimento nasce em "sozinho".
   */
  midiaNoTurno?: boolean
  /** Contrato 192: as linhas sem conteúdo das travas do atendimento (bloco descartado, "sozinho" sem o pedido). */
  log?: (message: string) => void
  now: () => number
  timeZone: () => string
  newId?: () => string
}

const SETTINGS_LABELS: Readonly<Record<string, string>> = { geral: 'Geral', gravacao: 'Gravação', claude: 'Claude', arquivos: 'Arquivos', contas: 'Contas', plugins: 'Plugins', conexoes: 'Conexões', sobre: 'Sobre' }
const AUTOMATIONS_LABELS: Readonly<Record<string, string>> = { agentes: 'Agentes', tarefas: 'Agendamentos', execucoes: 'Execuções', atendimento: 'Atendimento' }
/** Contrato 128 (D15): `agendamentos` é sinônimo da aba `tarefas` (o id interno não muda). */
const AUTOMATIONS_ALIASES: Readonly<Record<string, string>> = { agendamentos: 'tarefas' }

async function openTarget(screen: OpenScreen, target: string | null, resolver: ActionResolver): Promise<{ target: string | null; name: string | null } | null> {
  if (screen === 'reuniao') {
    if (!target || !/^[\w-]{1,200}$/.test(target)) return null
    const meeting = await resolver.meeting?.(target).catch(() => null)
    return meeting ? { target, name: meeting.title } : null
  }
  if (screen === 'whatsapp') {
    if (!target) return { target: null, name: null }
    // Contrato 163: uma aba da triagem (sem conversa).
    if (isTriagemOpenTab(target)) return { target, name: null }
    if (!WHATSAPP_CHAT_ID_PATTERN.test(target)) return null
    const chat = await resolver.whatsappChat?.(target).catch(() => null)
    return chat ? { target, name: chat.name } : null
  }
  if (screen === 'configuracoes') {
    if (!target) return { target: null, name: null }
    return (SETTINGS_TABS as readonly string[]).includes(target) ? { target, name: SETTINGS_LABELS[target] ?? target } : null
  }
  if (screen === 'automacoes') {
    if (!target) return { target: null, name: null }
    const tab = AUTOMATIONS_ALIASES[target] ?? target
    return (AUTOMATIONS_TABS as readonly string[]).includes(tab) ? { target: tab, name: AUTOMATIONS_LABELS[tab] ?? tab } : null
  }
  // Contrato 117 (R20): a oportunidade e o contato pelo id do funil (que existe e não está arquivado), com o nome dele.
  if (screen === 'oportunidade' || screen === 'contato') {
    if (!target) return null
    const state = (await resolver.funil?.().catch(() => null))?.state
    if (!state) return null
    if (screen === 'oportunidade') {
      const oportunidade = oportunidadeViva(state, target)
      return oportunidade ? { target, name: oportunidade.titulo } : null
    }
    const contato = state.contatos.find((item) => item.id === target && !item.arquivado)
    return contato ? { target, name: contato.nome } : null
  }
  // Contrato 127 (R30): a tarefa pelo id inteiro ou curto (aberta ou não), com o título dela; o alvo vira o id inteiro.
  if (screen === 'tarefa') {
    if (!target) return null
    const tarefas = await resolver.tarefas?.().catch(() => null)
    const tarefa = tarefas ? tarefaPorId(tarefas, target, () => true) : null
    return tarefa ? { target: tarefa.id, name: tarefa.titulo } : null
  }
  // Contrato 187 (R18, D17): sem alvo, a tela Boards; com alvo, o board pelo id inteiro, o curto ou o nome (o alvo vira o id).
  if (screen === 'boards') {
    if (!target) return { target: null, name: null }
    const boards = await resolver.boards?.().catch(() => null)
    const board = boards ? boardPorRef(boards, target) : null
    return board ? { target: board.id, name: board.nome } : null
  }
  // Reuniões, Gravação, o Funil e as Tarefas não têm alvo.
  return { target: null, name: null }
}

type FoundEmail = NonNullable<Awaited<ReturnType<NonNullable<ActionResolver['email']>>>>

const nameOf = (address: { name: string | null; address: string } | undefined): string => (address ? (address.name ?? '').replace(/\s+/g, ' ').trim() || address.address : 'Remetente desconhecido')

/** "Marina Rocha · Proposta revisada": o rótulo do lembrete de um email. */
const emailLabel = (found: FoundEmail): string => `${nameOf(found.message.from[0])} · ${found.message.subject.replace(/\s+/g, ' ').trim() || '(sem assunto)'}`.slice(0, 300)

function cardItem(found: FoundEmail): EmailCardItem {
  const from = found.message.from[0]
  return {
    accountId: found.status.account.id,
    messageId: found.message.id,
    account: found.status.account.address,
    from: nameOf(from).slice(0, 300),
    fromAddress: (from?.address ?? '').slice(0, 320),
    subject: found.message.subject.slice(0, 500),
    date: found.message.date,
    seen: found.message.seen,
    pending: found.pending,
    mailbox: found.mailbox ? found.mailbox.slice(0, 200) : null,
  }
}

// --- Contrato 76: rascunho para o Instagram ---------------------------------------------------------------------

/** Uma conta do Instagram como o cartão do rascunho precisa (nunca o token). */
export interface InstagramDraftAccount {
  id: string
  username: string
}

/** A legenda sem caracteres de controle (as quebras de linha ficam), sem espaço nas pontas. */
export const instagramCaption = (value: string): string => withoutControls(value, true).trim()

/**
 * Contrato 76: a conta do rascunho. Sem nome, a única conectada (com duas ou mais, nenhuma); com nome, a do @ (com ou sem
 * "@", sem caixa) ou do id.
 */
export function chooseInstagramAccount(accounts: readonly InstagramDraftAccount[], wanted: string | null | undefined): InstagramDraftAccount | null {
  const name = wanted?.trim().replace(/^@/, '').toLocaleLowerCase('pt-BR') ?? ''
  if (!name) return accounts.length === 1 ? (accounts[0] ?? null) : null
  return accounts.find((item) => item.username.toLocaleLowerCase('pt-BR') === name || item.id === name) ?? null
}

// --- Contrato 78: evento e lembretes ----------------------------------------------------------------------------

/** O instante de uma data do evento; sem fuso, no fuso do Mac. `day`: veio só o dia. `null` se não existe. */
function parseEventWhen(text: string, timeZone: string): { at: number; day: boolean } | null {
  const match = EVENT_WHEN.exec(text.trim())
  if (!match) return null
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  if (month < 1 || month > 12 || day < 1 || day > new Date(Date.UTC(year, month, 0)).getUTCDate()) return null
  if (match[4] === undefined) return { at: zonedInstant(year, month, day, 0, 0, timeZone), day: true }
  const [hour, minute] = [Number(match[4]), Number(match[5])]
  if (hour > 23 || minute > 59 || Number(match[6] ?? 0) > 59) return null
  if (match[7] !== undefined) {
    const at = Date.parse(text.trim().replace(' ', 'T'))
    return Number.isNaN(at) ? null : { at, day: false }
  }
  return { at: zonedInstant(year, month, day, hour, minute, timeZone), day: false }
}

/** A meia-noite do dia de `ms` no fuso, e a do dia seguinte. */
function dayBounds(ms: number, timeZone: string): { start: number; next: number } {
  const wall = wallTime(ms, timeZone)
  const following = new Date(Date.UTC(wall.year, wall.month - 1, wall.day + 1))
  return { start: zonedInstant(wall.year, wall.month, wall.day, 0, 0, timeZone), next: zonedInstant(following.getUTCFullYear(), following.getUTCMonth() + 1, following.getUTCDate(), 0, 0, timeZone) }
}

const withoutControls = (value: string, keepLines: boolean): string => [...value].filter((char) => (keepLines && (char === '\n' || char === '\t')) || (char.charCodeAt(0) >= 0x20 && char.charCodeAt(0) !== 0x7f)).join('')
const cleanLine = (value: string, max: number): string => withoutControls(value, false).replace(/\s+/g, ' ').trim().slice(0, max).trim()
const cleanOptional = (value: string | null | undefined, max: number, keepLines = false): string | null => {
  if (!value) return null
  const text = keepLines ? withoutControls(value, true).trim().slice(0, max).trim() : cleanLine(value, max)
  return text || null
}

type EventDraft = Pick<ChatActionEvent, 'title' | 'start' | 'end' | 'allDay' | 'location' | 'notes'>

/**
 * Contrato 78 (R1): as regras do evento, na proposta e de novo no clique (com o "Editar"). Início hoje ou depois (a
 * meia-noite de hoje no fuso do Mac), fim depois do início (sem fim, uma hora); dia inteiro vai da meia-noite do dia à do
 * dia seguinte. Título e notas cortados nos limites.
 */
export function eventDraft(
  input: { title: string; start: string; end?: string | null | undefined; allDay?: boolean | undefined; location?: string | null | undefined; notes?: string | null | undefined },
  now: number,
  timeZone: string,
): EventDraft | { error: 'past' | 'invalid' } {
  const title = cleanLine(input.title, EVENT_TITLE_MAX)
  const start = parseEventWhen(input.start, timeZone)
  if (!title || !start) return { error: 'invalid' }
  const allDay = input.allDay === true || start.day
  if (start.at < dayBounds(now, timeZone).start) return { error: 'past' }
  let from = start.at
  let to: number
  if (allDay) {
    const bounds = dayBounds(start.at, timeZone)
    from = bounds.start
    to = bounds.next
  } else if (input.end) {
    const end = parseEventWhen(input.end, timeZone)
    if (!end) return { error: 'invalid' }
    to = end.at
  } else to = from + EVENT_DEFAULT_DURATION_MS
  if (to <= from) return { error: 'invalid' }
  return {
    title,
    start: new Date(from).toISOString(),
    end: new Date(to).toISOString(),
    allDay,
    location: cleanOptional(input.location, EVENT_LOCATION_MAX),
    notes: cleanOptional(input.notes, EVENT_NOTES_MAX, true),
  }
}

/** Contrato 78: o acesso do helper como o cartão mostra (`writeOnly` e `restricted` contam como negado). */
async function calendarAccess(calendar: Pick<MacCalendar, 'status'> | undefined): Promise<ChatCalendarAccess> {
  const status = await calendar?.status().catch(() => null)
  if (!status?.ok) return 'unavailable'
  const { access } = status.value
  return access === 'full' ? 'full' : access === 'notDetermined' ? 'not-determined' : 'denied'
}

/** Sem acento e sem caixa, para achar a agenda pelo nome que o modelo escreveu. */
const plainName = (value: string): string => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('pt-BR')

/** As agendas graváveis do Mac, no formato do cartão (`null`: o helper não respondeu). */
async function writableCalendars(calendar: Pick<MacCalendar, 'calendars'>): Promise<ChatActionCalendar[] | null> {
  const listed = await calendar.calendars().catch(() => null)
  if (!listed?.ok) return null
  return listed.value.calendars
    .filter((item) => item.writable)
    .slice(0, CHAT_CALENDARS_MAX)
    .map((item) => ({ id: item.id, title: item.title.slice(0, 300), source: item.sourceTitle.slice(0, 300), color: item.color, isDefault: item.isDefault }))
}

/** R1: a agenda pedida pelo nome, se gravável; senão a das Configurações; senão a padrão do Mac; senão a primeira. */
export function chooseCalendar(calendars: readonly ChatActionCalendar[], wanted: string | null, preferred: string | null): ChatActionCalendar | null {
  const named = wanted ? calendars.find((item) => plainName(item.title) === plainName(wanted)) : undefined
  return named ?? calendars.find((item) => item.id === preferred) ?? calendars.find((item) => item.isDefault) ?? calendars[0] ?? null
}

/** Contrato 78: quanto o `ESTADO.md` reaproveita o acesso e as agendas lidos do helper. */
export const CALENDAR_READS_TTL_MS = 30_000

export interface CachedCalendarReads extends Pick<MacCalendar, 'status' | 'calendars'> {
  /** Esquece o que leu ("Pedir acesso", a janela voltou ao foco). */
  invalidate(): void
  /** Um `status` lido na hora por outro caminho: acesso diferente do guardado esquece tudo (a permissão mudou). */
  observe(outcome: Awaited<ReturnType<MacCalendar['status']>>): void
}

/**
 * Contrato 78: o `status` e o `calendars` do helper guardados por `ttlMs`, para a pergunta do Assistente não esperar o
 * helper a cada vez. Resposta com erro não fica guardada. Só para o `ESTADO.md`: o cartão e o clique leem na hora.
 */
export function cachedCalendarReads(calendar: Pick<MacCalendar, 'status' | 'calendars'>, ttlMs = CALENDAR_READS_TTL_MS, now: () => number = Date.now): CachedCalendarReads {
  let status: { at: number; value: ReturnType<MacCalendar['status']> } | null = null
  let calendars: { at: number; value: ReturnType<MacCalendar['calendars']> } | null = null
  const fresh = (entry: { at: number } | null): boolean => entry !== null && now() - entry.at < ttlMs
  return {
    status() {
      if (status && fresh(status)) return status.value
      const entry = { at: now(), value: calendar.status() }
      status = entry
      void entry.value.then(
        (outcome) => {
          if (!outcome.ok && status === entry) status = null
        },
        () => {
          if (status === entry) status = null
        },
      )
      return entry.value
    },
    calendars() {
      if (calendars && fresh(calendars)) return calendars.value
      const entry = { at: now(), value: calendar.calendars() }
      calendars = entry
      void entry.value.then(
        (outcome) => {
          if (!outcome.ok && calendars === entry) calendars = null
        },
        () => {
          if (calendars === entry) calendars = null
        },
      )
      return entry.value
    },
    invalidate() {
      status = null
      calendars = null
    },
    observe(outcome) {
      const cached = status
      if (!cached || !outcome.ok) return
      void cached.value.then((before) => {
        if (status === cached && (!before.ok || before.value.access !== outcome.value.access)) {
          status = null
          calendars = null
        }
      })
    },
  }
}

/**
 * Contrato 78 (R3): as agendas para o `ESTADO.md`: o nome, a conta e a que o cartão escolhe sem nome pedido (nunca o id).
 */
export async function calendarOverview(
  calendar: Pick<MacCalendar, 'status' | 'calendars'>,
  preferred: () => Promise<string | null>,
): Promise<{ access: ChatCalendarAccess; calendars: { title: string; source: string; isDefault: boolean }[] }> {
  const access = await calendarAccess(calendar)
  if (access !== 'full') return { access, calendars: [] }
  const calendars = await writableCalendars(calendar)
  if (!calendars) return { access: 'unavailable', calendars: [] }
  const chosen = chooseCalendar(calendars, null, await preferred().catch(() => null))
  return { access, calendars: calendars.map((item) => ({ title: item.title, source: item.source, isDefault: item.id === chosen?.id })) }
}

// --- Contrato 127: as tarefas --------------------------------------------------------------------------------------

/**
 * Contrato 127 (D-13): a tarefa do id inteiro, ou do curto (8 caracteres) que casa com exatamente uma, entre as que passam
 * no `filtro` (por padrão, as abertas). Nenhuma ou mais de uma: `null`.
 */
export function tarefaPorId(tarefas: readonly Tarefa[], id: string, filtro: (tarefa: Tarefa) => boolean = (tarefa) => tarefa.status === 'aberta'): Tarefa | null {
  const candidatas = tarefas.filter((tarefa) => filtro(tarefa) && (tarefa.id === id || (id.length === TAREFA_ID_CURTO && tarefa.id.startsWith(id))))
  return candidatas.length === 1 ? (candidatas[0] ?? null) : null
}

/** Contrato 127 (R13, D-14): o lembrete que os cartões de alterar e apagar aceitam: a tarefa aberta com `lembreteEm`. */
const comLembrete = (tarefa: Tarefa): boolean => tarefa.status === 'aberta' && tarefa.lembreteEm !== null

/** Contrato 127: o item do funil com o nome (sem acento, sem caixa), só se for exatamente um. */
function unicoPorNome<T>(itens: readonly T[], nomeDe: (item: T) => string, nome: string): T | null {
  const achados = itens.filter((item) => chaveEtapa(nomeDe(item)) === chaveEtapa(nome))
  return achados.length === 1 ? (achados[0] ?? null) : null
}

type TarefaProposed = Extract<Proposed, { tipo: ChatActionTarefa['kind'] }>

/**
 * Contrato 127 (R28): o cartão das tarefas, com o que o app tem agora. No de criar, a oportunidade (aberta, não arquivada) e
 * o contato (não arquivado) pelo nome; nenhum ou mais de um com o nome (ou o funil indisponível) vira `ambiguo`, a
 * oportunidade primeiro. Nos de concluir e adiar, o id que não casa com exatamente uma tarefa aberta nasce `failed`.
 */
async function resolveTarefa(proposed: TarefaProposed, base: { id: string; status: 'proposed'; result: null }, tarefas: readonly Tarefa[], resolver: ActionResolver): Promise<ChatAction | null> {
  if (proposed.tipo === 'tarefa-criar') {
    const lembreteEm = proposed.lembrete ? Date.parse(proposed.lembrete) : null
    if (lembreteEm !== null && lembreteEm <= resolver.now()) return null
    const state = proposed.oportunidade || proposed.contato ? ((await resolver.funil?.().catch(() => null))?.state ?? null) : null
    let oportunidade: { id: string; titulo: string } | null = null
    let contato: { id: string; nome: string } | null = null
    let ambiguo: { campo: 'oportunidade' | 'contato'; texto: string } | null = null
    let ambiguoContato: string | null = null
    if (proposed.oportunidade) {
      const abertas = state ? state.oportunidades.filter((item) => !item.arquivado && state.etapas.find((etapa) => etapa.id === item.etapaId)?.tipo === 'aberta') : []
      const achada = unicoPorNome(abertas, (item) => item.titulo, proposed.oportunidade)
      if (achada) oportunidade = { id: achada.id, titulo: cardText(achada.titulo, FUNIL_NOME_MAX) }
      else ambiguo = { campo: 'oportunidade', texto: proposed.oportunidade }
    }
    if (proposed.contato) {
      const achado = unicoPorNome(state ? state.contatos.filter((item) => !item.arquivado) : [], (item) => item.nome, proposed.contato)
      if (achado) contato = { id: achado.id, nome: cardText(achado.nome, FUNIL_NOME_MAX) }
      // Com a oportunidade já por escolher, o contato citado fica à parte (o cartão pede os dois).
      else if (ambiguo) ambiguoContato = proposed.contato
      else ambiguo = { campo: 'contato', texto: proposed.contato }
    }
    return { ...base, kind: 'tarefa-criar', titulo: proposed.titulo, prazo: proposed.prazo ?? null, lembreteEm, oportunidade, contato, ambiguo, ...(ambiguoContato ? { ambiguoContato } : {}), tarefaId: null, error: null }
  }
  const tarefa = tarefaPorId(tarefas, proposed.id)
  const failed = tarefa ? {} : { status: 'failed' as const, error: TAREFA_GONE_TEXT }
  const ref = { tarefaId: tarefa?.id ?? proposed.id, titulo: tarefa?.titulo ?? '', error: null }
  if (proposed.tipo === 'tarefa-concluir') return { ...base, kind: 'tarefa-concluir', ...ref, ...failed }
  return { ...base, kind: 'tarefa-adiar', ...ref, prazoAntes: tarefa?.prazo ?? null, prazo: proposed.prazo, ...failed }
}

// --- Contrato 117: o funil de vendas ----------------------------------------------------------------------------

/** O nome de uma etapa comparável: sem acento, sem caixa e com espaços simples. */
const chaveEtapa = (nome: string): string => semAcento(nome).replace(/\s+/g, ' ').trim().toLocaleLowerCase('pt-BR')

/** As etapas na ordem do quadro. */
const etapasEmOrdem = (state: FunilState): Etapa[] => [...state.etapas].sort((a, b) => a.ordem - b.ordem)

/** A etapa pelo nome que o modelo escreveu (sem acento e sem caixa), entre as de `etapas`. */
const etapaPorNome = (etapas: readonly Etapa[], nome: string): Etapa | null => etapas.find((etapa) => chaveEtapa(etapa.nome) === chaveEtapa(nome)) ?? null

/** A oportunidade que o cartão pode mexer: existe e não está arquivada. */
const oportunidadeViva = (state: FunilState, id: string): Oportunidade | null => state.oportunidades.find((item) => item.id === id && !item.arquivado) ?? null

const cardText = (value: string, max: number): string => value.replace(/\s+/g, ' ').trim().slice(0, max).trim()

/**
 * Contrato 117: os contatos do cartão de criar oportunidade. O e-mail normalizado (o que não é e-mail fica sem); com o
 * e-mail de um contato do funil, o id dele. O mesmo e-mail (ou o mesmo contato) não entra duas vezes.
 */
function funilContatos(input: readonly { nome: string; email?: string | null | undefined }[], state: FunilState): ChatActionFunilContato[] {
  const contatos: ChatActionFunilContato[] = []
  for (const item of input.slice(0, FUNIL_CARD_CONTATOS_MAX)) {
    const nome = cardText(item.nome, FUNIL_NOME_MAX)
    if (!nome) continue
    const email = item.email ? normalizarEmail(item.email) : null
    const existente = email ? state.contatos.find((contato) => !contato.arquivado && contato.emails.includes(email)) : undefined
    if (email && contatos.some((known) => known.email === email)) continue
    if (existente && contatos.some((known) => known.contatoId === existente.id)) continue
    contatos.push({ nome, email, contatoId: existente?.id ?? null })
  }
  return contatos
}

/** Contrato 117: as outras razões de um cartão de criar oportunidade que não vale (a etapa tem o texto da R42). */
const FUNIL_CRIAR_INVALIDO: Record<'titulo' | 'valor', string> = {
  titulo: 'Não foi possível montar a oportunidade: o título está vazio.',
  valor: 'Não foi possível montar a oportunidade: o valor está fora do formato.',
}

type CriarDraft = Pick<ChatActionOportunidadeCriar, 'titulo' | 'empresa' | 'contatos' | 'etapaId' | 'valor' | 'previsao' | 'proximoPasso'>

/**
 * Contrato 117 (R42): o cartão de criar oportunidade, na proposta e de novo no clique (com o que o cartão mudou). A etapa
 * é uma das abertas do funil agora; o que não vale volta como `error` (o chamador diz qual é a razão).
 */
function criarDraft(input: CriarDraft, state: FunilState): CriarDraft | { error: 'titulo' | 'etapa' | 'valor' } {
  const titulo = cardText(input.titulo, FUNIL_NOME_MAX)
  if (!titulo) return { error: 'titulo' }
  const etapa = etapasEmOrdem(state).find((item) => item.id === input.etapaId && item.tipo === 'aberta')
  if (!etapa) return { error: 'etapa' }
  if (input.valor !== null && !(Number.isSafeInteger(input.valor) && input.valor >= 0)) return { error: 'valor' }
  const empresa = input.empresa ? cardText(input.empresa, FUNIL_NOME_MAX) || null : null
  const passo = input.proximoPasso ? cardText(input.proximoPasso.texto, FUNIL_CARD_PASSO_MAX) : ''
  return {
    titulo,
    empresa,
    contatos: funilContatos(input.contatos, state),
    etapaId: etapa.id,
    valor: input.valor,
    previsao: input.previsao,
    proximoPasso: passo ? { texto: passo, data: input.proximoPasso?.data ?? null } : null,
  }
}

/** As etapas abertas, como o seletor do cartão mostra. */
const etapasAbertas = (state: FunilState): { id: string; nome: string }[] => etapasEmOrdem(state).filter((etapa) => etapa.tipo === 'aberta').map((etapa) => ({ id: etapa.id, nome: etapa.nome }))

/**
 * Contrato 117 (R42): o cartão do funil, com o que o funil do app tem agora. Oportunidade que não existe (ou arquivada) e
 * etapa que não bate viram o cartão `failed` com a razão; `contato-criar` sem e-mail nem telefone também. Nada é gravado.
 */
function resolveFunil(proposed: FunilProposed, base: { id: string; status: 'proposed'; result: null }, state: FunilState): ChatAction {
  const failed = { status: 'failed' as const }
  const etapas = etapasEmOrdem(state)
  switch (proposed.tipo) {
    case 'oportunidade-criar': {
      const abertas = etapas.filter((etapa) => etapa.tipo === 'aberta')
      const etapa = proposed.etapa ? etapaPorNome(abertas, proposed.etapa) : (abertas[0] ?? null)
      const valor = proposed.valor === null || proposed.valor === undefined ? null : Math.round(proposed.valor * 100)
      const fields: CriarDraft = {
        titulo: proposed.titulo,
        empresa: proposed.empresa,
        contatos: funilContatos(proposed.contatos ?? [], state),
        etapaId: etapa?.id ?? '',
        valor,
        previsao: proposed.previsao ?? null,
        proximoPasso: proposed.proximoPasso ? { texto: proposed.proximoPasso.texto, data: proposed.proximoPasso.data ?? null } : null,
      }
      const card = { ...base, kind: 'oportunidade-criar' as const, ...fields, etapas: etapasAbertas(state), oportunidadeId: null, error: null }
      const draft = criarDraft(fields, state)
      if ('error' in draft) return { ...card, ...failed, error: draft.error === 'etapa' ? FUNIL_ETAPA_NAO_ENCONTRADA : FUNIL_CRIAR_INVALIDO[draft.error] }
      return { ...card, ...draft }
    }
    case 'oportunidade-mover': {
      const oportunidade = oportunidadeViva(state, proposed.oportunidadeId)
      const para = etapaPorNome(etapas, proposed.etapa)
      const card = {
        ...base,
        kind: 'oportunidade-mover' as const,
        oportunidadeId: proposed.oportunidadeId,
        titulo: oportunidade?.titulo ?? '',
        de: (oportunidade && etapas.find((etapa) => etapa.id === oportunidade.etapaId)?.nome) ?? '',
        paraEtapaId: para?.id ?? '',
        para: para?.nome ?? cardText(proposed.etapa, FUNIL_ETAPA_NOME_MAX),
        nota: proposed.nota,
        error: null,
      }
      if (!oportunidade) return { ...card, ...failed, error: FUNIL_OPORTUNIDADE_NAO_ENCONTRADA }
      if (!para) return { ...card, ...failed, error: FUNIL_ETAPA_NAO_ENCONTRADA }
      return card
    }
    case 'oportunidade-proximo-passo': {
      const oportunidade = oportunidadeViva(state, proposed.oportunidadeId)
      // Contrato 127 (R17): o clique cria uma tarefa; o passo de antes não entra mais no cartão.
      const card = {
        ...base,
        kind: 'oportunidade-proximo-passo' as const,
        oportunidadeId: proposed.oportunidadeId,
        titulo: oportunidade?.titulo ?? '',
        texto: proposed.texto,
        data: proposed.data ?? null,
        anterior: null,
        error: null,
      }
      return oportunidade ? card : { ...card, ...failed, error: FUNIL_OPORTUNIDADE_NAO_ENCONTRADA }
    }
    case 'contato-criar': {
      const email = proposed.email ? normalizarEmail(proposed.email) : null
      const telefone = proposed.telefone ? normalizarTelefone(proposed.telefone) : null
      // R4: o contato com o mesmo e-mail ou telefone (arquivado também: o clique traz de volta) é completado, não repetido.
      const existente = state.contatos.find((contato) => (email !== null && contato.emails.includes(email)) || (telefone !== null && contato.telefones.some((conhecido) => mesmoTelefone(conhecido, telefone))))
      const card = {
        ...base,
        kind: 'contato-criar' as const,
        nome: proposed.nome,
        email,
        telefone,
        empresa: proposed.empresa,
        cargo: proposed.cargo,
        existenteId: existente?.id ?? null,
        existenteNome: existente ? cardText(existente.nome, FUNIL_NOME_MAX) : null,
        contatoId: null,
        error: null,
      }
      return email === null && telefone === null ? { ...card, ...failed, error: FUNIL_CONTATO_SEM_CANAL } : card
    }
  }
}

/** Contrato 168: o item pedido numa linha, sem controle, cortado. */
const requestedText = (value: string, max: number): string =>
  [...value]
    .map((char) => (char.charCodeAt(0) < 0x20 || char.charCodeAt(0) === 0x7f ? ' ' : char))
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
    .trim()

/** Contrato 177: o arquivo de uma mensagem do WhatsApp, como o cartão mostra (o nome seguro, o tipo, o tamanho, a conversa). */
export interface WhatsAppMediaFile {
  chatName: string
  name: string
  mediaKind: (typeof WHATSAPP_DOWNLOADABLE_KINDS)[number]
  size: number | null
}

/**
 * Contratos 176 e 177: a mídia de uma mensagem que a conversa tem, de um tipo que baixa e com as chaves guardadas
 * (`findMedia` da ponte); `null` se a conversa ou a mídia não existe (ou o WhatsApp não está conectado).
 */
async function resolveWhatsAppMediaFile(resolver: ActionResolver, chatId: string, messageId: string): Promise<WhatsAppMediaFile | null> {
  const chat = await resolver.whatsappChat?.(chatId).catch(() => null)
  if (!chat) return null
  const media = await resolver.whatsappMedia?.(chatId, messageId).catch(() => null)
  if (!media || media.downloadable !== true || !(WHATSAPP_DOWNLOADABLE_KINDS as readonly string[]).includes(media.kind)) return null
  return {
    chatName: chat.name.slice(0, 200),
    name: safeFileName(media.name, media.mime, media.kind),
    mediaKind: media.kind as WhatsAppMediaFile['mediaKind'],
    size: media.size !== null && Number.isInteger(media.size) && media.size >= 0 ? media.size : null,
  }
}

type EmailReplyAnexo = { id: string; pedido?: string | undefined } | { whatsapp: { conversa: string; midia: string }; pedido?: string | undefined }
const whatsappAnexoKey = (chatId: string, messageId: string): string => `${chatId}\n${messageId}`
/** Contrato 177: o id do anexo do WhatsApp no cartão (hash16, como o do índice das pastas). */
const whatsappAttachmentId = (chatId: string, messageId: string): string => createHash('sha256').update(`whatsapp\n${chatId}\n${messageId}`).digest('hex').slice(0, 16)

/** Contrato 177: os anexos do WhatsApp de uma resposta, resolvidos antes (a resolução das pastas é síncrona). */
async function whatsappReplyFiles(anexos: readonly EmailReplyAnexo[] | undefined, resolver: ActionResolver): Promise<Map<string, WhatsAppMediaFile | null>> {
  const files = new Map<string, WhatsAppMediaFile | null>()
  for (const anexo of anexos ?? []) {
    if (!('whatsapp' in anexo)) continue
    const { conversa, midia } = anexo.whatsapp
    const key = whatsappAnexoKey(conversa, midia)
    if (!files.has(key)) files.set(key, await resolveWhatsAppMediaFile(resolver, conversa, midia))
  }
  return files
}

/**
 * Contrato 168 (E2): os anexos e os faltantes de uma resposta. Cada id só vale pelo índice da conversa; o que não está nele
 * (ou cuja pasta saiu) vira faltante. Em ordem, entram os que cabem em 20 MB e 10 arquivos; o resto vira faltante. Os
 * `faltando` do modelo vêm depois, até 10 itens no total. Contrato 177: a mídia do WhatsApp (já resolvida pela ponte em
 * `whatsappFile`) entra na mesma ordem e nos mesmos limites; sem ela, sem o tamanho ou sozinha acima de 20 MB, é faltante.
 */
export function emailReplyAttachments(
  anexos: readonly EmailReplyAnexo[] | undefined,
  faltando: readonly string[] | undefined,
  folderFile: ActionResolver['folderFile'],
  whatsappFile?: (chatId: string, messageId: string) => WhatsAppMediaFile | null,
): { attachments: EmailReplyAttachment[]; missing: string[] } {
  const attachments: EmailReplyAttachment[] = []
  const missing: string[] = []
  const seen = new Set<string>()
  let total = 0
  for (const anexo of anexos ?? []) {
    const requested = anexo.pedido ? requestedText(anexo.pedido, EMAIL_REPLY_REQUESTED_MAX) || null : null
    if ('whatsapp' in anexo) {
      const { conversa: chatId, midia: messageId } = anexo.whatsapp
      const key = `whatsapp\n${whatsappAnexoKey(chatId, messageId)}`
      if (seen.has(key)) continue
      seen.add(key)
      const file = whatsappFile?.(chatId, messageId) ?? null
      if (!file) {
        missing.push(`${requested ?? 'arquivo do WhatsApp'} (arquivo do WhatsApp não encontrado)`)
        continue
      }
      if (file.size === null) {
        missing.push(`${requested ?? file.name} (tamanho desconhecido)`)
        continue
      }
      if (total + file.size > EMAIL_ATTACH_MAX_BYTES || attachments.length === EMAIL_ATTACH_MAX_FILES) {
        missing.push(`${requested ?? file.name} (não coube no limite de 20 MB)`)
        continue
      }
      total += file.size
      attachments.push({
        id: whatsappAttachmentId(chatId, messageId),
        source: 'whatsapp',
        chatId,
        messageId,
        mediaKind: file.mediaKind,
        name: file.name,
        relPath: file.name,
        folderLabel: `WhatsApp · ${file.chatName}`,
        bytes: file.size,
        requested,
      })
      continue
    }
    const { id } = anexo
    if (seen.has(id)) continue
    seen.add(id)
    const found = folderFile?.(id) ?? null
    if (!found) {
      missing.push(`${requested ?? id} (arquivo não está no índice)`)
      continue
    }
    const { entry } = found
    if (total + entry.size > EMAIL_ATTACH_MAX_BYTES || attachments.length === EMAIL_ATTACH_MAX_FILES) {
      missing.push(`${requested ?? entry.name} (não coube no limite de 20 MB)`)
      continue
    }
    total += entry.size
    attachments.push({ id, source: 'pasta', name: entry.name, relPath: entry.relPath, folderLabel: found.folderLabel, bytes: entry.size, requested })
  }
  for (const item of faltando ?? []) {
    const text = requestedText(item, EMAIL_REPLY_MISSING_TEXT_MAX)
    if (text) missing.push(text)
  }
  return { attachments, missing: missing.map((item) => item.slice(0, EMAIL_REPLY_MISSING_TEXT_MAX)).slice(0, EMAIL_REPLY_MISSING_MAX) }
}

// --- Contrato 163: a triagem do WhatsApp -------------------------------------------------------------------------

type TriagemAgenteProposed = Extract<Proposed, { tipo: 'triagem-agente' }>
/** O gatilho já é a permissão de leitura: só a conversa que recebeu a mensagem vai ao agente. */
export const TRIAGEM_PERMISSAO_CONVERSA = 'lê só a conversa que recebeu a mensagem'
export const TRIAGEM_PERMISSAO_FUNIL = 'Pode ler o funil'

/** Os primeiros 140 caracteres das instruções, numa linha, com "…" quando cortadas. */
export function triagemInstrucoesPreview(text: string): string {
  const line = text.replace(/\s+/g, ' ').trim()
  return line.length > TRIAGEM_INSTRUCOES_PREVIEW ? `${line.slice(0, TRIAGEM_INSTRUCOES_PREVIEW)}…` : line
}

/**
 * O cartão do agente: "criar" com o agente e a tarefa já existentes vira "editar" (`ja-existe`); editar, pausar ou
 * retomar sem eles fica com `sem-agente` (o botão desabilitado). O interruptor desligado só avisa: dá para criar.
 */
function resolveTriagemAgente(proposed: TriagemAgenteProposed, base: { id: string; status: 'proposed'; result: null }, leitura: { status: TriagemStatus; agent: Agent | null; task: ScheduledTask | null }): ChatActionTriagemAgente {
  const { agent, task, status } = leitura
  const existe = agent !== null && task !== null
  const avisos: TriagemAgenteAviso[] = []
  if (proposed.acao === 'criar' && existe) avisos.push('ja-existe')
  if (proposed.acao !== 'criar' && !existe) avisos.push('sem-agente')
  if (status.motivo === 'desligado') avisos.push('desligado')
  // A pausa geral das Automações: a tarefa ligada e sem a pausa automática, e mesmo assim "pausado" (o interruptor e o
  // agente em ordem). Retomar só o agente não faz a triagem voltar.
  if (proposed.acao === 'retomar' && existe && task?.enabled === true && !task.autoPaused && status.motivo === 'pausado') avisos.push('agendamentos-pausados')
  const schedule = task?.schedule.kind === 'whatsapp-message' ? task.schedule : null
  const funil = agent ? agent.funil : TRIAGEM_TEMPLATE.funil
  return {
    ...base,
    kind: 'triagem-agente',
    acao: proposed.acao === 'criar' && existe ? 'editar' : proposed.acao,
    agente: agent ? { id: agent.id, nome: agent.name.slice(0, 200), modelo: agent.model } : null,
    tarefa: task && schedule ? { id: task.id, esperaSeg: schedule.esperaSeg, grupos: schedule.grupos, enabled: task.enabled } : null,
    pedido: { instrucoes: proposed.instrucoes ?? null, esperaSeg: proposed.esperaSeg ?? null, grupos: proposed.grupos ?? null },
    permissoes: [...(funil ? [TRIAGEM_PERMISSAO_FUNIL] : []), TRIAGEM_PERMISSAO_CONVERSA],
    instrucoesPreview: triagemInstrucoesPreview(proposed.instrucoes ?? agent?.instructions ?? TRIAGEM_TEMPLATE.instructions),
    avisos,
    // Contrato 215 (D11): o personagem só no cartão que cria.
    ...(proposed.acao === 'criar' && !existe ? personagemDoBloco(proposed.personagem, CHARACTER_DEFAULT.triagem) : {}),
    error: null,
  }
}

// --- Contrato 153: o agente de atendimento no WhatsApp ---------------------------------------------------------------

/** O nome de um agente comparável, como o store do atendimento: sem espaços nas pontas e sem diferenciar maiúsculas. */
const atendimentoNameKey = (name: string): string => name.trim().toLocaleLowerCase('pt-BR')

type AtendimentoDraft = Pick<ChatActionAtendimentoCriar, 'nome' | 'regras' | 'tom' | 'nunca' | 'modelo'>

/**
 * Contrato 153: os campos do agente dentro dos limites do atendimento, na proposta e de novo no clique (com o que o cartão
 * mudou). O nome numa linha; as regras, o tom e o "nunca" sem caractere de controle (as quebras de linha ficam). `null` se
 * algum não vale (nome ou regras vazios, texto acima do limite, modelo fora da lista).
 */
function atendimentoDraft(input: AtendimentoDraft): AtendimentoDraft | null {
  const nome = withoutControls(input.nome, false).replace(/\s+/g, ' ').trim()
  const regras = withoutControls(input.regras, true).trim()
  const tom = withoutControls(input.tom, true).trim()
  const nunca = withoutControls(input.nunca, true).trim()
  if (!nome || nome.length > ATENDIMENTO_NAME_MAX || !regras || regras.length > ATENDIMENTO_INSTRUCTIONS_MAX) return null
  if (tom.length > ATENDIMENTO_TONE_MAX || nunca.length > ATENDIMENTO_NEVER_MAX || !(ATENDIMENTO_MODELS as readonly string[]).includes(input.modelo)) return null
  return { nome, regras, tom, nunca, modelo: input.modelo }
}

type AtendimentoProposed = Extract<Proposed, { tipo: 'atendimento-agente-criar' }>
type AtendimentoConversaProposed = Extract<Proposed, { tipo: 'atendimento-conversa' }>

/**
 * Contrato 192 (D3): os termos com que a pessoa pede "Responder sozinho", sem acento e sem caixa. A lista é defesa a mais
 * (a instrução e o clique com a caixa são as outras): termo que falta só faz o cartão nascer em Rascunho. "direto" vale
 * como palavra inteira ("diretoria" não conta).
 */
const SOZINHO_TERMOS = ['sozinh', 'sem eu aprovar', 'sem aprovar', 'sem aprovacao', 'sem eu revisar', 'sem revisao', 'sem revisar', 'automatic', 'por conta propria']
const SOZINHO_PALAVRAS = /\bdireto\b/g
/** Contrato 192 (devolução): a negação até 4 palavras antes do termo, no mesmo trecho da frase, desfaz o pedido. */
const SOZINHO_NEGACOES = new Set(['nao', 'nunca', 'sem', 'jamais'])
const SOZINHO_NEGACAO_JANELA = 4

/** As posições de um termo no trecho. */
function posicoes(trecho: string, termo: string): number[] {
  const achadas: number[] = []
  for (let at = trecho.indexOf(termo); at !== -1; at = trecho.indexOf(termo, at + 1)) achadas.push(at)
  return achadas
}

/**
 * Contrato 192 (D3, R3, N2): a pergunta da pessoa neste turno pede que o agente responda sozinho. Devolução: o termo
 * negado ("não responda sozinho", "nunca envie direto", "sem responder sozinho") não conta; a negação vale até 4 palavras
 * antes do termo e não atravessa vírgula ou ponto ("responda sozinho, não precisa me perguntar" pede).
 */
export function pediuSozinho(pergunta: string): boolean {
  const texto = semAcento(pergunta).toLocaleLowerCase('pt-BR')
  return texto.split(/[,.;:!?\n]+/).some((parte) => {
    const trecho = parte.replace(/\s+/g, ' ').trim()
    const achadas = [...SOZINHO_TERMOS.flatMap((termo) => posicoes(trecho, termo)), ...[...trecho.matchAll(SOZINHO_PALAVRAS)].map((match) => match.index)]
    return achadas.some((at) => !trecho.slice(0, at).split(' ').filter(Boolean).slice(-SOZINHO_NEGACAO_JANELA).some((palavra) => SOZINHO_NEGACOES.has(palavra)))
  })
}

/**
 * Contrato 192 (D1, D3): o modo do cartão a partir do bloco. "sozinho" só quando a pessoa pediu com as palavras dela neste
 * turno; sem isso, Rascunho (e uma linha de log sem conteúdo). Sem `modo` no bloco, `null`. Devolução (extensão do
 * contrato 149): o turno que leu mídia ou material nunca propõe "sozinho", nem com o pedido da pessoa; a pessoa ainda
 * troca o modo no cartão, com o aceite.
 */
function modoProposto(modo: (typeof ATENDIMENTO_BLOCO_MODOS)[number] | undefined, resolver: ActionResolver): AtendimentoMode | null {
  if (modo === undefined) return null
  if (modo === 'rascunho') return 'draft'
  if (resolver.midiaNoTurno) {
    resolver.log?.('[assistente] atendimento: "sozinho" proposto num turno que leu mídia; o cartão nasce em Rascunho')
    return 'draft'
  }
  if (pediuSozinho(resolver.pergunta ?? '')) return 'auto'
  resolver.log?.('[assistente] atendimento: "sozinho" proposto sem o pedido da pessoa; o cartão nasce em Rascunho')
  return 'draft'
}

/**
 * Contrato 192 (D8): o atendimento da conversa agora, como o cartão o guarda em `hoje` (a pausa só se ainda vale); `null`
 * sem atendimento. O nome do agente que sumiu: "agente excluído". Contrato 239: com o "Pausar quando eu responder".
 */
export function hojeDaConversa(state: AtendimentoState, chatId: string, now: number): AtendimentoConversaHoje | null {
  const binding = state.bindings.find((item) => item.chatId === chatId)
  if (!binding) return null
  const pausedUntil = binding.pausedUntil !== null && Date.parse(binding.pausedUntil) > now ? binding.pausedUntil : null
  const agentName = state.agents.find((agent) => agent.id === binding.agentId)?.name ?? 'agente excluído'
  return { agentId: binding.agentId, agentName, enabled: binding.enabled, mode: binding.mode, identify: binding.identify, pausedUntil, pauseOnMyReplyMinutes: binding.pauseOnMyReplyMinutes }
}

/**
 * Contrato 192: o mesmo atendimento, sem olhar o nome do agente (o estado relido no clique contra o do cartão). Contrato 239
 * (CA6): a pausa e o "Pausar quando eu responder" também contam.
 */
const mesmoHoje = (a: AtendimentoConversaHoje | null, b: AtendimentoConversaHoje | null): boolean =>
  a === null || b === null
    ? a === b
    : a.agentId === b.agentId &&
      a.enabled === b.enabled &&
      a.mode === b.mode &&
      a.identify === b.identify &&
      a.pausedUntil === b.pausedUntil &&
      (a.pauseOnMyReplyMinutes === undefined || b.pauseOnMyReplyMinutes === undefined || a.pauseOnMyReplyMinutes === b.pauseOnMyReplyMinutes)

/**
 * Contrato 192 (D8): o depois do clique igual ao de hoje (ligar o que já está ligado com o mesmo agente, modo e
 * "identificar"; desligar o desligado; trocar para o agente e o modo de hoje). Pausar sempre muda. Contrato 239 (CA6): o
 * `ligar` de uma conversa pausada com "Retomar agora" muda (tira a pausa); `retomar` sem pausa que ainda vale e
 * `pausa-resposta` com os minutos de hoje não mudam nada.
 */
function nadaMuda(action: Pick<ChatActionAtendimentoConversa, 'acao' | 'hoje' | 'agente' | 'modo' | 'identificar' | 'retomar' | 'pausaResposta' | 'opcoes'>): boolean {
  const { hoje } = action
  if (!hoje || action.acao === 'pausar') return false
  if (action.acao === 'desligar') return !hoje.enabled
  if (action.acao === 'retomar') return hoje.pausedUntil === null
  if (action.acao === 'pausa-resposta') return action.pausaResposta === pausaRespostaDeHoje(action)
  if (action.acao === 'ligar' && action.retomar === true && hoje.pausedUntil !== null) return false
  const agentId = action.acao === 'trocar-modo' ? hoje.agentId : (action.agente?.id ?? null)
  const enabled = action.acao === 'ligar' ? true : hoje.enabled
  return agentId === hoje.agentId && enabled === hoje.enabled && action.modo === hoje.mode && action.identificar === hoje.identify
}

/**
 * Contrato 192 (D8, R8 a R10, N4, N5): o cartão "Atendimento da conversa", com o que o app tem agora. Conversa desconhecida:
 * o bloco fica como texto; grupo, agente que não existe e as ações que não cabem no atendimento de hoje viram o cartão com
 * o aviso em `error` (sem repetir o que o modelo escreveu). Nada é gravado.
 */
async function resolveAtendimentoConversa(proposed: AtendimentoConversaProposed, base: { id: string; status: 'proposed'; result: null }, state: AtendimentoState, resolver: ActionResolver): Promise<ChatActionAtendimentoConversa | null> {
  const id = proposed.conversa
  const found = await resolver.whatsappChat?.(id).catch(() => null)
  if (!found) return null
  const now = resolver.now()
  const grupo = found.kind === 'group' || isGroupChat(id)
  const hoje = grupo ? null : hojeDaConversa(state, id, now)
  const binding = grupo ? undefined : state.bindings.find((item) => item.chatId === id)
  const citaAgente = proposed.acao === 'ligar' || proposed.acao === 'trocar-agente'
  const pedido = proposed.agente ?? ''
  const citado = citaAgente ? (state.agents.find((agent) => agent.id === pedido) ?? state.agents.find((agent) => atendimentoNameKey(agent.name) === atendimentoNameKey(pedido))) : undefined
  const deHoje = hoje ? state.agents.find((agent) => agent.id === hoje.agentId) : undefined
  const agente = citaAgente ? citado : deHoje
  const muda = !ATENDIMENTO_CONVERSA_SEM_MODO.has(proposed.acao)
  const modo = (muda ? modoProposto(proposed.modo, resolver) : null) ?? hoje?.mode ?? 'draft'
  const identificar = (muda ? proposed.identificar : undefined) ?? hoje?.identify ?? false
  const pausa = proposed.pausarAte !== undefined ? Date.parse(proposed.pausarAte) : null
  const opcoesDe = binding ?? ATENDIMENTO_BINDING_DEFAULTS
  const action: ChatActionAtendimentoConversa = {
    ...base,
    kind: 'atendimento-conversa',
    acao: proposed.acao,
    chat: { id, name: cardText(found.name, 200), phone: grupo ? null : (found.phone ?? phoneOfChatId(id)) },
    hoje,
    agente: agente ? { id: agente.id, name: agente.name } : null,
    modo,
    identificar,
    pausarAte: pausa === null ? null : new Date(pausa).toISOString(),
    opcoes: {
      ritmo: opcoesDe.ritmo,
      delayMinSeconds: opcoesDe.delayMinSeconds,
      delayMaxSeconds: opcoesDe.delayMaxSeconds,
      typing: opcoesDe.typing,
      maxPerHour: opcoesDe.maxPerHour,
      pauseOnMyReplyMinutes: opcoesDe.pauseOnMyReplyMinutes,
    },
    aceiteRiscoEm: null,
    // Contrato 239 (R8, CA1): no `ligar`, "Retomar agora" marcado por padrão quando há pausa que ainda vale (ou o do bloco);
    // sem pausa, `false`. Em `pausa-resposta`, os minutos do bloco.
    ...(proposed.acao === 'ligar' ? { retomar: hoje?.pausedUntil ? (proposed.retomar ?? true) : false } : {}),
    ...(proposed.acao === 'pausa-resposta' ? { pausaResposta: proposed.pausaResposta ?? null } : {}),
    error: null,
  }
  const error = grupo
    ? ATENDIMENTO_GRUPO_TEXT
    : citaAgente && !citado
      ? ATENDIMENTO_AGENTE_CITADO_TEXT
      : proposed.acao !== 'ligar' && !hoje
        ? ATENDIMENTO_SEM_ATENDIMENTO_TEXT
        : proposed.acao === 'pausar' && hoje && !hoje.enabled
          ? ATENDIMENTO_DESLIGADO_AVISO_TEXT
          : pausa !== null && (pausa <= now || pausa > now + ATENDIMENTO_CARD_PAUSA_MAX_DIAS * 86_400_000)
            ? ATENDIMENTO_PAUSA_FAIXA_TEXT
            : proposed.acao === 'retomar' && nadaMuda(action)
              ? ATENDIMENTO_NAO_PAUSADO_TEXT
              : nadaMuda(action)
                ? ATENDIMENTO_NADA_MUDA_TEXT
                : null
  return { ...action, error }
}

/**
 * Contrato 153 (R3, R5, N4): o cartão do agente de atendimento, com o que o app tem agora. A conversa (nome e telefone) vem
 * do WhatsApp do app: desconhecida, o bloco fica como texto; grupo, o cartão sai sem ela e com o aviso. Os avisos do nome
 * repetido e da conversa já atendida saem do estado do atendimento. Nada é gravado. Contrato 192 (D1, D3): com a conversa,
 * o modo e o "identificar" propostos; sem ela, Rascunho e `false`.
 */
async function resolveAtendimento(proposed: AtendimentoProposed, base: { id: string; status: 'proposed'; result: null }, state: AtendimentoState, resolver: ActionResolver): Promise<ChatAction | null> {
  const draft = atendimentoDraft({ nome: proposed.nome, regras: proposed.regras, tom: proposed.tom ?? '', nunca: proposed.nunca ?? '', modelo: proposed.modelo })
  if (!draft) return null
  const avisos: AtendimentoCardAviso[] = []
  if (state.agents.some((agent) => atendimentoNameKey(agent.name) === atendimentoNameKey(draft.nome))) avisos.push('nome-existe')
  let chat: ChatActionAtendimentoCriar['chat'] = null
  let atendidaPor: string | null = null
  if (proposed.conversa) {
    const id = proposed.conversa
    const found = await resolver.whatsappChat?.(id).catch(() => null)
    if (!found) return null
    if (found.kind === 'group' || isGroupChat(id)) avisos.push('grupo')
    else {
      chat = { id, name: cardText(found.name, 200), phone: found.phone ?? phoneOfChatId(id) }
      const binding = state.bindings.find((item) => item.chatId === id)
      const agent = binding ? state.agents.find((item) => item.id === binding.agentId) : undefined
      if (agent) {
        avisos.push('ja-atendida')
        atendidaPor = agent.name
      }
    }
  }
  const modo = chat ? (modoProposto(proposed.modo, resolver) ?? 'draft') : 'draft'
  const identificar = chat ? (proposed.identificar ?? false) : false
  // Contrato 215 (D11): o personagem sugerido, ou o padrão do agente de atendimento.
  const personagem = personagemDoBloco(proposed.personagem, CHARACTER_DEFAULT.atendimento)
  return { ...base, kind: 'atendimento-agente-criar', ...draft, chat, bind: chat !== null, avisos, atendidaPor, agentId: null, bound: false, modo, identificar, aceiteRiscoEm: null, ...personagem, error: null }
}

// --- Contrato 238: editar um agente de atendimento -------------------------------------------------------------------

type AtendimentoEditarProposed = Extract<Proposed, { tipo: 'atendimento-agente-editar' }>

/** Os cinco campos de um agente gravado, nos nomes do cartão. */
const camposDoAgente = (agent: AtendimentoAgent): AtendimentoAgenteCampos => ({ nome: agent.name, regras: agent.instructions, tom: agent.tone, nunca: agent.never, modelo: agent.model })

const mesmosCampos = (a: AtendimentoAgenteCampos, b: AtendimentoAgenteCampos): boolean => a.nome === b.nome && a.regras === b.regras && a.tom === b.tom && a.nunca === b.nunca && a.modelo === b.modelo

/** R3: as conversas em que o agente está ligado. */
const conversasLigadas = (state: AtendimentoState, agentId: string): number => state.bindings.filter((binding) => binding.agentId === agentId && binding.enabled).length

/** Outro agente (não o editado) já tem o nome, sem diferenciar maiúsculas, como o store. */
const nomeDeOutro = (state: AtendimentoState, agentId: string, nome: string): boolean => state.agents.some((agent) => agent.id !== agentId && atendimentoNameKey(agent.name) === atendimentoNameKey(nome))

/**
 * Contrato 238 (R1, R3 a R5, CA1 a CA4): o cartão "Editar agente de atendimento", com o que o app tem agora. O agente pelo
 * nome (a chave de `atendimentoNameKey`); o que não existe vira o cartão com o aviso, sem antes nem depois. O depois é o
 * gravado com os campos que o bloco traz, nos limites do agente (fora deles, o bloco fica como texto); só os campos que o
 * bloco traz passam pela limpeza, para o que não muda continuar igual ao gravado. Nada é gravado.
 */
function resolveAtendimentoEditar(proposed: AtendimentoEditarProposed, base: { id: string; status: 'proposed'; result: null }, state: AtendimentoState): ChatActionAtendimentoEditar | null {
  const citado = cardText(proposed.agente, 100)
  const agent = state.agents.find((item) => atendimentoNameKey(item.name) === atendimentoNameKey(proposed.agente))
  if (!agent) return { ...base, kind: 'atendimento-agente-editar', citado, agente: null, antes: null, depois: null, vale: 0, error: ATENDIMENTO_AGENTE_CITADO_TEXT }
  const antes = camposDoAgente(agent)
  const tom = proposed.tom ?? undefined
  const nunca = proposed.nunca ?? undefined
  const pedido = atendimentoDraft({ nome: proposed.nome ?? antes.nome, regras: proposed.regras ?? antes.regras, tom: tom ?? antes.tom, nunca: nunca ?? antes.nunca, modelo: proposed.modelo ?? antes.modelo })
  if (!pedido) return null
  const depois: AtendimentoAgenteCampos = {
    nome: proposed.nome !== undefined ? pedido.nome : antes.nome,
    regras: proposed.regras !== undefined ? pedido.regras : antes.regras,
    tom: tom !== undefined ? pedido.tom : antes.tom,
    nunca: nunca !== undefined ? pedido.nunca : antes.nunca,
    modelo: pedido.modelo,
  }
  const error = nomeDeOutro(state, agent.id, depois.nome) ? ATENDIMENTO_NOME_EXISTE_TEXT : mesmosCampos(antes, depois) ? ATENDIMENTO_AGENTE_NADA_MUDA_TEXT : null
  return { ...base, kind: 'atendimento-agente-editar', citado, agente: { id: agent.id, name: agent.name }, antes, depois, vale: conversasLigadas(state, agent.id), error }
}

/** A ação validada, com o que o app leu; `null` se ela não vale (o bloco fica como texto). */
// --- Contrato 187: os boards --------------------------------------------------------------------------------------

/** O nome de um board comparável: sem acento, sem caixa e com espaços simples. */
const chaveBoard = (nome: string): string => semAcento(nome).replace(/\s+/g, ' ').trim().toLocaleLowerCase('pt-BR')

/** D17: o board do id inteiro, do curto (8 caracteres) ou do nome, só se for exatamente um. */
function boardPorRef(boards: readonly Board[], ref: string): Board | null {
  const exato = boards.find((board) => board.id === ref)
  if (exato) return exato
  const curtos = ref.length === WIDGET_ID_TAMANHO ? boards.filter((board) => board.id.startsWith(ref)) : []
  if (curtos.length === 1) return curtos[0] ?? null
  const porNome = boards.filter((board) => chaveBoard(board.nome) === chaveBoard(ref))
  return porNome.length === 1 ? (porNome[0] ?? null) : null
}

const isBoardAction = (action: ChatAction): action is ChatActionBoard => (BOARD_ACTION_KINDS as readonly string[]).includes(action.kind)
/** Contrato 192 (D7): os dois cartões do atendimento, que o mesmo canal executa pelo tipo gravado. */
const isAtendimentoAction = (action: ChatAction): action is ChatActionAtendimento => (ATENDIMENTO_ACTION_KINDS as readonly string[]).includes(action.kind)

/** O widget gravado com uma posição que a grade entende (o quebrado pode não ter). */
const temPosicao = (widget: Widget): boolean => typeof widget.pos === 'object' && widget.pos !== null && dentroDaGrade(widget.pos)

type BoardEditarProposed = Extract<Proposed, { tipo: 'board-editar' }>

/**
 * D16: o cartão do editar sobre o board de agora. O id a remover ou substituir que não existe, o widget proposto que não
 * passa no catálogo e o board que passaria de 16 viram `error` (o cartão aparece, o "Confirmar" não vale). `entra` passa com
 * os que ficam como fixos (ids sem colidir); as substituições, com os que ficam e os que entram.
 */
function resolveBoardEditar(proposed: BoardEditarProposed, base: { id: string; status: 'proposed'; result: null }, board: Board, now: number): ChatActionBoardEditar {
  const existe = new Map(board.widgets.map((widget) => [widget.id, widget]))
  const resumo = (widget: Widget): ChatActionBoardEditar['sai'][number] => ({ id: widget.id, tipo: widget.tipo, titulo: widget.titulo, consulta: widget.consulta })
  const substituirIds = [...new Set((proposed.substituir ?? []).map((item) => item.id))]
  const removerIds = [...new Set(proposed.remover ?? [])].filter((id) => !substituirIds.includes(id))
  const desconhecido = [...removerIds, ...substituirIds].find((id) => !existe.has(id))
  const sai = removerIds.flatMap((id) => {
    const widget = existe.get(id)
    return widget ? [resumo(widget)] : []
  })
  const nomeNovo = proposed.nome !== undefined && proposed.nome !== board.nome ? proposed.nome : null
  const cartao = (campos: Pick<ChatActionBoardEditar, 'entra' | 'substitui' | 'error'>): ChatActionBoardEditar => ({
    ...base,
    kind: 'board-editar',
    boardId: board.id,
    boardNome: board.nome,
    nomeNovo,
    antes: board.widgets.length,
    sai,
    ...campos,
  })
  if (desconhecido !== undefined) return cartao({ entra: [], substitui: [], error: boardWidgetInexistenteText(desconhecido) })
  const saindo = new Set([...removerIds, ...substituirIds])
  const ficam = board.widgets.filter((widget) => !saindo.has(widget.id))
  const newId = (): string => randomUUID()
  const nome = nomeNovo ?? board.nome
  let entra: Widget[] = []
  if (proposed.adicionar?.length) {
    const validado = validarBoardProposto({ nome, widgets: proposed.adicionar, aviso: null }, { fixos: ficam.filter(temPosicao), now, newId })
    if (!validado.ok) return cartao({ entra: [], substitui: [], error: textoDosProblemas(validado.problemas, 1) })
    entra = validado.rascunho.widgets
  }
  const pedidos = substituirIds.map((id) => (proposed.substituir ?? []).find((item) => item.id === id)?.widget)
  let substitui: ChatActionBoardEditar['substitui'] = []
  if (pedidos.length) {
    const validado = validarBoardProposto({ nome, widgets: pedidos, aviso: null }, { fixos: [...ficam.filter(temPosicao), ...entra], now, newId })
    if (!validado.ok) return cartao({ entra, substitui: [], error: textoDosProblemas(validado.problemas, 1).replace(/^widgets\[/, 'substituir[') })
    substitui = validado.rascunho.widgets.map((widget, i) => {
      const de = substituirIds[i] as string
      return { de, widget, antigo: resumo(existe.get(de) as Widget) }
    })
  }
  const depois = ficam.length + substitui.length + entra.length
  return cartao({ entra, substitui, error: depois > BOARD_WIDGETS_MAX ? BOARD_PASSARIA_TEXT : null })
}

/**
 * D16: os widgets do board editado sobre o de agora. Quem fica mantém a posição; a substituição herda a do substituído
 * quando o tamanho dela cabe ali sem sobrepor (senão vai para o primeiro lugar livre); os novos vão para o primeiro lugar
 * livre, depois. A ordem é a do board, com a substituição no lugar do substituído e os novos no fim.
 */
export function aplicarEdicaoDoBoard(atual: Board, action: Pick<ChatActionBoardEditar, 'entra' | 'sai' | 'substitui'>): Widget[] {
  const sai = new Set(action.sai.map((item) => item.id))
  const trocas = new Map(action.substitui.map((item) => [item.de, item.widget]))
  const ocupadas: Pick<Widget, 'pos'>[] = atual.widgets.filter((widget) => !sai.has(widget.id) && !trocas.has(widget.id) && temPosicao(widget))
  const lugar = new Map<string, PosicaoWidget>()
  const semLugar: Widget[] = []
  for (const widget of atual.widgets) {
    const novo = trocas.get(widget.id)
    if (!novo) continue
    const pos = temPosicao(widget) ? { col: widget.pos.col, row: widget.pos.row, w: novo.pos.w, h: novo.pos.h } : null
    if (pos && dentroDaGrade(pos) && !ocupadas.some((outro) => sobrepoe(outro.pos, pos))) {
      lugar.set(novo.id, pos)
      ocupadas.push({ pos })
    } else semLugar.push(novo)
  }
  const fim = [...semLugar, ...action.entra]
  const livres = posicionar(
    ocupadas,
    fim.map((widget) => ({ w: widget.pos.w, h: widget.pos.h })),
  )
  fim.forEach((widget, i) => lugar.set(widget.id, livres[i] as PosicaoWidget))
  const comPos = (widget: Widget): Widget => ({ ...widget, pos: lugar.get(widget.id) ?? widget.pos })
  const ficam = atual.widgets.flatMap((widget): Widget[] => {
    if (sai.has(widget.id)) return []
    const novo = trocas.get(widget.id)
    return [novo ? comPos(novo) : widget]
  })
  return [...ficam, ...action.entra.map(comPos)]
}

async function resolve(proposed: Proposed, id: string, resolver: ActionResolver): Promise<ChatAction | null> {
  const base = { id, status: 'proposed' as const, result: null }
  switch (proposed.tipo) {
    case 'lembrete': {
      const at = Date.parse(proposed.quando)
      if (at <= resolver.now()) return null
      let chat: { name: string } | null = null
      if (proposed.conversaWhatsApp) {
        chat = (await resolver.whatsappChat?.(proposed.conversaWhatsApp).catch(() => null)) ?? null
        if (!chat) return null
      }
      let email: ReminderEmail | null = null
      if (proposed.email) {
        const found = await resolver.email?.(proposed.email).catch(() => null)
        if (!found) return null
        email = { accountId: found.status.account.id, messageId: found.message.id, label: emailLabel(found), ...(found.mailbox ? { mailbox: found.mailbox.slice(0, 200) } : {}) }
      }
      return {
        ...base,
        kind: 'lembrete',
        at: proposed.quando,
        text: proposed.texto,
        whatsappChatId: chat ? (proposed.conversaWhatsApp ?? null) : null,
        whatsappChatName: chat?.name ?? null,
        defaultTime: proposed.horaPadrao === true,
        ...(email ? { email } : {}),
      }
    }
    case 'whatsapp-resposta': {
      const chat = await resolver.whatsappChat?.(proposed.chatId).catch(() => null)
      if (!chat) return null
      return { ...base, kind: 'whatsapp-resposta', chatId: proposed.chatId, chatName: chat.name, phone: chat.kind === 'group' ? null : (chat.phone ?? phoneOfChatId(proposed.chatId)), group: chat.kind === 'group', text: proposed.texto }
    }
    case 'agendamento': {
      const agents = (await resolver.agents?.().catch(() => [])) ?? []
      const wanted = proposed.agente.toLocaleLowerCase('pt-BR')
      const agent = agents.find((candidate) => candidate.id === proposed.agente) ?? agents.find((candidate) => candidate.name.toLocaleLowerCase('pt-BR') === wanted)
      if (!agent) return null
      // Frequência que não se descreve (cron inválido já não passa no esquema) também não vale.
      if (!describeSchedule(proposed.schedule, resolver.timeZone())) return null
      return { ...base, kind: 'agendamento', name: proposed.nome, agentId: agent.id, agentName: agent.name, message: proposed.mensagem, schedule: proposed.schedule }
    }
    case 'abrir': {
      const found = await openTarget(proposed.tela, proposed.alvo ?? null, resolver)
      if (!found) return null
      const label = proposed.tela === 'whatsapp' && isTriagemOpenTab(found.target) ? triagemTabOpenLabel(found.target) : openLabel(proposed.tela, found.name)
      return { ...base, kind: 'abrir', screen: proposed.tela, target: found.target, label }
    }
    case 'emails': {
      // As referências que não existem ficam de fora; nenhuma que vale, o bloco fica como texto.
      const items: EmailCardItem[] = []
      for (const ref of [...new Set(proposed.mensagens)]) {
        if (items.length >= EMAIL_CARD_ITEMS_MAX) break
        const found = await resolver.email?.(ref).catch(() => null)
        if (found) items.push(cardItem(found))
      }
      return items.length ? { ...base, kind: 'emails', items } : null
    }
    case 'email-resposta': {
      const found = await resolver.email?.(proposed.email).catch(() => null)
      if (!found) return null
      const { message, status } = found
      // Para quem mandou (ou, num enviado, os mesmos destinatários), sem a própria conta.
      const own = status.account.address.toLowerCase()
      const targets = (isSent(message, status) ? message.to : message.from).filter((item) => item.address.toLowerCase() !== own)
      const to = [...new Set(targets.map((item) => item.address))].slice(0, 10)
      if (!to.length) return null
      const inReplyTo = message.messageId && /^<[^<>\s]{1,250}>$/.test(message.messageId) ? message.messageId : null
      // Contrato 177: a mídia de cada anexo do WhatsApp, pela ponte (a mesma resolução do `whatsapp-arquivo`).
      const whatsappFiles = await whatsappReplyFiles(proposed.anexos, resolver)
      return {
        ...base,
        kind: 'email-resposta',
        accountId: status.account.id,
        account: status.account.address,
        messageId: message.id,
        mailbox: found.mailbox ? found.mailbox.slice(0, 200) : null,
        inReplyTo,
        to,
        toLabel: targets.map((item) => (item.name ? `${nameOf(item)} <${item.address}>` : item.address)).join(', ').slice(0, 500),
        subject: prefixedSubject('Re:', message.subject).slice(0, 998),
        text: proposed.texto,
        ...emailReplyAttachments(proposed.anexos, proposed.faltando, resolver.folderFile, (chatId, messageId) => whatsappFiles.get(whatsappAnexoKey(chatId, messageId)) ?? null),
      }
    }
    case 'evento': {
      const draft = eventDraft({ title: proposed.titulo, start: proposed.inicio, end: proposed.fim, allDay: proposed.diaInteiro, location: proposed.local, notes: proposed.notas }, resolver.now(), resolver.timeZone())
      if ('error' in draft) return null
      const access = await calendarAccess(resolver.calendar)
      // Sem acesso, nada de agendas: o cartão mostra o aviso e o "Pedir acesso".
      const calendars = access === 'full' && resolver.calendar ? ((await writableCalendars(resolver.calendar)) ?? []) : []
      const preferred = calendars.length ? ((await resolver.preferredCalendar?.().catch(() => null)) ?? null) : null
      const chosen = chooseCalendar(calendars, proposed.agenda ?? null, preferred)
      return { ...base, kind: 'evento', ...draft, calendarId: chosen?.id ?? null, calendarTitle: chosen?.title ?? null, calendars, access, error: null }
    }
    // Contrato 127 (R13, D-14): o lembrete é o de uma tarefa aberta (já disparado ou não), pelo id inteiro ou curto.
    case 'lembrete-editar': {
      if (proposed.quando === undefined && proposed.texto === undefined) return null
      if (proposed.quando !== undefined && Date.parse(proposed.quando) <= resolver.now()) return null
      const tarefa = tarefaPorId((await resolver.tarefas?.().catch(() => null)) ?? [], proposed.id, comLembrete)
      if (!tarefa) return null
      return { ...base, kind: 'lembrete-editar', taskId: tarefa.id, currentText: tarefa.titulo, currentAt: new Date(tarefa.lembreteEm ?? 0).toISOString(), text: proposed.texto ?? null, at: proposed.quando ?? null, error: null }
    }
    case 'lembrete-apagar': {
      const tarefa = tarefaPorId((await resolver.tarefas?.().catch(() => null)) ?? [], proposed.id, comLembrete)
      if (!tarefa) return null
      return { ...base, kind: 'lembrete-apagar', taskId: tarefa.id, text: tarefa.titulo, at: new Date(tarefa.lembreteEm ?? 0).toISOString(), error: null }
    }
    case 'instagram-rascunho': {
      const caption = instagramCaption(proposed.legenda)
      if (!caption) return null
      if (proposed.quando && Date.parse(proposed.quando) <= resolver.now()) return null
      const account = chooseInstagramAccount((await resolver.instagramAccounts?.().catch(() => [])) ?? [], proposed.conta)
      if (!account) return null
      return { ...base, kind: 'instagram-rascunho', accountId: account.id, username: account.username.slice(0, 100), caption, at: proposed.quando ?? null, publicationId: null }
    }
    // Contrato 117: sem o funil (o app bloqueado), o bloco fica como texto.
    case 'oportunidade-criar':
    case 'oportunidade-mover':
    case 'oportunidade-proximo-passo':
    case 'contato-criar': {
      const view = await resolver.funil?.().catch(() => null)
      return view ? resolveFunil(proposed, base, view.state) : null
    }
    // Contrato 127: sem as tarefas (o app bloqueado), o bloco fica como texto.
    case 'tarefa-criar':
    case 'tarefa-concluir':
    case 'tarefa-adiar': {
      const tarefas = await resolver.tarefas?.().catch(() => null)
      return tarefas ? resolveTarefa(proposed, base, tarefas, resolver) : null
    }
    // Contrato 163: sem a triagem (o app bloqueado), o bloco fica como texto.
    case 'triagem-agente': {
      const semMudanca = proposed.instrucoes === undefined && proposed.esperaSeg === undefined && proposed.grupos === undefined
      if (proposed.acao === 'editar' && semMudanca) return null
      const leitura = await resolver.triagem?.().catch(() => null)
      return leitura ? resolveTriagemAgente(proposed, base, leitura) : null
    }
    case 'triagem-etiqueta': {
      const etiquetas = await resolver.triagemEtiquetas?.().catch(() => null)
      if (!etiquetas) return null
      const chat = (await resolver.whatsappChat?.(proposed.chatId).catch(() => null)) ?? null
      const antes = etiquetas[proposed.chatId] ?? null
      const pedido = { urgente: proposed.urgente ?? null, ambito: proposed.ambito ?? null }
      const depois = { urgente: pedido.urgente ?? antes?.urgente ?? false, ambito: pedido.ambito === 'nenhum' ? null : (pedido.ambito ?? antes?.ambito ?? null) }
      return {
        ...base,
        kind: 'triagem-etiqueta',
        chatId: proposed.chatId,
        chat: chat ? { id: proposed.chatId, name: chat.name.slice(0, 200), kind: chat.kind } : null,
        antes,
        depois,
        pedido,
        avisos: chat ? [] : ['conversa-nao-encontrada'],
        error: null,
      }
    }
    // Contrato 187 (D16): o criar valida os widgets pelo catálogo (inválido: o cartão com o erro e sem widgets).
    case 'board-criar': {
      const aviso = proposed.aviso ?? null
      const validado = validarBoardProposto({ nome: proposed.nome, widgets: proposed.widgets, aviso }, { fixos: [], now: resolver.now(), newId: () => randomUUID() })
      if (!validado.ok) return { ...base, kind: 'board-criar', nome: proposed.nome, widgets: [], aviso: aviso?.trim() || null, boardId: null, error: textoDosProblemas(validado.problemas, 1) }
      const { rascunho } = validado
      return { ...base, kind: 'board-criar', nome: rascunho.nome, widgets: rascunho.widgets, aviso: rascunho.aviso, boardId: null, error: null }
    }
    // Sem os boards (o app bloqueado) ou com o board que não existe, o bloco fica como texto.
    case 'board-editar': {
      const boards = await resolver.boards?.().catch(() => null)
      const board = boards ? boardPorRef(boards, proposed.board) : null
      return board ? resolveBoardEditar(proposed, base, board, resolver.now()) : null
    }
    // Contrato 176: só a mensagem que existe na conversa, com mídia de um tipo que baixa e as chaves guardadas.
    case 'whatsapp-arquivo': {
      const file = await resolveWhatsAppMediaFile(resolver, proposed.conversa, proposed.midia)
      if (!file) return null
      return {
        ...base,
        kind: 'whatsapp-arquivo',
        chatId: proposed.conversa,
        messageId: proposed.midia,
        name: file.name,
        mediaKind: file.mediaKind,
        size: file.size,
        chatName: file.chatName,
        note: proposed.nota,
        savedFolderLabel: null,
        error: null,
      }
    }
    // Contrato 153: sem o atendimento (o app bloqueado), o bloco fica como texto.
    case 'atendimento-agente-criar': {
      const state = await resolver.atendimento?.().catch(() => null)
      return state ? resolveAtendimento(proposed, base, state, resolver) : null
    }
    // Contrato 192 (N5): bloqueado, sem cartão.
    case 'atendimento-conversa': {
      const state = await resolver.atendimento?.().catch(() => null)
      return state ? resolveAtendimentoConversa(proposed, base, state, resolver) : null
    }
    // Contrato 238: bloqueado, sem cartão.
    case 'atendimento-agente-editar': {
      const state = await resolver.atendimento?.().catch(() => null)
      return state ? resolveAtendimentoEditar(proposed, base, state) : null
    }
    // Contrato 199 (D12): só o endereço que pode ser baixado (`http(s)`, sem credencial, fora da rede local), normalizado.
    case 'pdf-baixar': {
      const url = pdfCardUrl(proposed.url)
      if (!url) return null
      const site = siteOf(url)
      if (!site || site.length > PDF_CARD_SITE_MAX) return null
      return { ...base, kind: 'pdf-baixar', url: url.href, site, note: cleanOptional(proposed.nota?.replace(/\s+/g, ' '), PDF_CARD_NOTE_MAX), attachment: null, error: null }
    }
  }
}

/** Contrato 199: o endereço do cartão do PDF, normalizado e dentro do limite gravado; `null` se não pode ser baixado. */
function pdfCardUrl(raw: string): URL | null {
  const url = fetchableUrl(raw)
  return url && url.href.length <= 4_000 ? url : null
}

/**
 * Os blocos `lap-acao` de uma resposta do Assistente: os válidos saem do texto e viram ações `proposed`; os
 * inválidos (JSON quebrado, campo errado, conversa ou agente que não existe, data no passado) e os acima do limite
 * ficam no texto como vieram. Nada é executado.
 */
export async function extractActions(text: string, resolver: ActionResolver): Promise<{ text: string; actions: ChatAction[] }> {
  const newId = resolver.newId ?? (() => randomUUID().slice(0, 8))
  const actions: ChatAction[] = []
  const kept: string[] = []
  let cursor = 0
  for (const match of text.matchAll(FENCE_PATTERN)) {
    const start = match.index + (match[1]?.length ?? 0)
    const end = match.index + match[0].length
    kept.push(text.slice(cursor, start))
    cursor = end
    let action: ChatAction | null = null
    if (actions.length < ACTIONS_PER_MESSAGE_MAX) {
      let json: unknown
      try {
        json = JSON.parse(match[2] ?? '')
      } catch {
        json = undefined
      }
      const parsed = proposedSchema.safeParse(json)
      // Contrato 192 (D2): o bloco de atendimento com campo de aceite fica no texto; a linha do log não leva o conteúdo.
      if (!parsed.success && parsed.error.issues.some((issue) => issue.message === ATENDIMENTO_ACEITE_NO_BLOCO)) resolver.log?.('[assistente] atendimento: bloco com campo de aceite descartado')
      const choices = actions.filter((known) => known.kind === 'whatsapp-resposta').length
      // Contrato 187 (R16): no máximo um cartão de board por resposta; o segundo bloco fica no texto.
      const boardBlock = parsed.success && (parsed.data.tipo === 'board-criar' || parsed.data.tipo === 'board-editar')
      const boardTaken = boardBlock && actions.some(isBoardAction)
      // Contrato 192 (D8): no máximo um cartão de atendimento (criar ou da conversa) por resposta; o segundo fica no texto.
      // Contrato 238: o de editar o agente conta também.
      const atendimentoBlock = parsed.success && (parsed.data.tipo === 'atendimento-agente-criar' || parsed.data.tipo === 'atendimento-conversa' || parsed.data.tipo === 'atendimento-agente-editar')
      const atendimentoTaken = atendimentoBlock && actions.some(isAtendimentoAction)
      // Contrato 199 (D12): no máximo um cartão do PDF por endereço numa resposta; o repetido fica no texto.
      const pdfHref = parsed.success && parsed.data.tipo === 'pdf-baixar' ? pdfCardUrl(parsed.data.url)?.href : undefined
      const pdfTaken = pdfHref !== undefined && actions.some((known) => known.kind === 'pdf-baixar' && known.url === pdfHref)
      if (parsed.success && !(parsed.data.tipo === 'whatsapp-resposta' && choices >= WHATSAPP_CHOICES_MAX) && !boardTaken && !atendimentoTaken && !pdfTaken) action = await resolve(parsed.data, newId(), resolver)
    }
    if (action) actions.push(action)
    else kept.push(text.slice(start, end))
  }
  kept.push(text.slice(cursor))
  const rest = actions.length ? kept.join('').replace(/\n{3,}/g, '\n\n').trim() : text
  return { text: rest, actions }
}

/**
 * Contrato 168: os anexos e os faltantes de uma resposta no histórico (só o nome e o caminho dentro da pasta). Contrato
 * 177: o do WhatsApp como o cartão mostra ("WhatsApp · <conversa> / <nome>").
 */
function emailReplyHistory(action: EmailReplyAction): string {
  const attached = action.attachments.map((item) => (emailReplyAttachmentSource(item) === 'whatsapp' ? `${item.folderLabel} / ${item.relPath}` : `${item.folderLabel}/${item.relPath}`))
  return `${attached.length ? `, com os anexos ${attached.join('; ')}` : ''}${action.missing.length ? `, sem ${action.missing.join('; ')}` : ''}`
}

/** Contrato 192 (D13): "ligar com o agente X em Responder sozinho", "pausar até 15/12 15:40" (na hora local), "desligar". */
function atendimentoConversaHistorico(action: ChatActionAtendimentoConversa): string {
  const agente = action.agente?.name ?? 'agente excluído'
  switch (action.acao) {
    case 'ligar':
      // Contrato 239: com "Retomar agora", também tira a pausa.
      return `ligar com o agente ${agente} em ${ATENDIMENTO_MODO_LABELS[action.modo]}${action.retomar === true ? ' e retomar (tirar a pausa)' : ''}`
    case 'trocar-agente':
      return `trocar o agente para ${agente}`
    case 'trocar-modo':
      return `trocar o modo para ${ATENDIMENTO_MODO_LABELS[action.modo]}`
    case 'pausar': {
      const ms = action.pausarAte ? Date.parse(action.pausarAte) : Number.NaN
      if (Number.isNaN(ms)) return 'pausar'
      const date = new Date(ms)
      const two = (value: number): string => String(value).padStart(2, '0')
      return `pausar até ${two(date.getDate())}/${two(date.getMonth() + 1)} ${two(date.getHours())}:${two(date.getMinutes())}`
    }
    case 'desligar':
      return 'desligar'
    // Contrato 239.
    case 'retomar':
      return 'retomar (tirar a pausa)'
    case 'pausa-resposta':
      return `pausar quando eu responder: ${action.pausaResposta === null || action.pausaResposta === undefined ? '—' : atendimentoPausaRespostaLabel(action.pausaResposta)}`
  }
}

/** Contrato 238: ': muda o nome para "Novo", as regras e o modelo para Sonnet', sem o texto das regras, do tom e do "nunca". */
function atendimentoEditarHistorico(action: ChatActionAtendimentoEditar): string {
  const { antes, depois } = action
  if (!antes || !depois) return ''
  const muda: string[] = []
  if (antes.nome !== depois.nome) muda.push(`o nome para "${depois.nome}"`)
  if (antes.regras !== depois.regras) muda.push('as regras')
  if (antes.tom !== depois.tom) muda.push('o tom')
  if (antes.nunca !== depois.nunca) muda.push('o "nunca diga ou prometa"')
  if (antes.modelo !== depois.modelo) muda.push(`o modelo para ${depois.modelo === 'sonnet' ? 'Sonnet' : 'Haiku'}`)
  return muda.length ? `: muda ${muda.join(', ')}` : ''
}

/** Contrato 199 (D12): "anexado como «x.pdf»", "proposto", "falhou: <motivo>" ou "descartado". */
function pdfCardHistory(action: ChatActionPdfBaixar): string {
  if (action.status === 'done' && action.attachment) return `anexado como «${action.attachment.name}»`
  if (action.status === 'failed') return `falhou: ${action.error ?? PDF_LINK_ERROR_TEXT.recusado}`
  if (action.status === 'dismissed') return 'descartado'
  return 'proposto'
}

/** Para o histórico de um processo novo: o que foi proposto e o que a pessoa fez com cada cartão. */
export function actionsHistory(actions: readonly ChatAction[] | undefined): string {
  if (!actions?.length) return ''
  const lines = actions.map((action) => {
    const state =
      action.status === 'proposed' ? 'esperando o clique' : action.status === 'failed' && 'error' in action && action.error ? `não deu certo: ${action.error}` : (action.result ?? action.status)
    switch (action.kind) {
      case 'lembrete':
        return `- lembrete "${action.text}" para ${action.at}${action.email ? ` sobre o email ${action.email.label}` : ''} (${state})`
      case 'whatsapp-resposta':
        return `- resposta no WhatsApp para ${action.chatName}: "${action.text.replace(/\s+/g, ' ').slice(0, 200)}" (${state})`
      case 'agendamento':
        return `- agendamento "${action.name}" com o agente ${action.agentName} (${state})`
      case 'abrir':
        return `- botão "${action.label}"`
      case 'emails':
        return `- cartão com ${action.items.length} email(s): ${action.items.map((item) => `${item.from} · "${item.subject.replace(/\s+/g, ' ').slice(0, 80)}"`).join('; ')}`
      case 'email-resposta':
        return `- resposta por email para ${action.toLabel} ("${action.subject}"): "${action.text.replace(/\s+/g, ' ').slice(0, 200)}"${emailReplyHistory(action)} (${state})`
      case 'email-lote':
        return `- lote de emails movidos na conta ${action.account} (${action.status === 'proposed' ? 'com Desfazer' : state})`
      case 'evento':
        return `- evento "${action.title}" em ${action.start}${action.allDay ? ' (dia inteiro)' : ` até ${action.end}`}${action.calendarTitle ? ` na agenda ${action.calendarTitle}` : ''} (${state})`
      case 'lembrete-editar':
        return `- alterar o lembrete "${action.currentText}" (id: ${action.taskId}) de ${action.currentAt}${action.at ? ` para ${action.at}` : ''}${action.text ? ` com o texto "${action.text}"` : ''} (${state})`
      case 'lembrete-apagar':
        return `- apagar o lembrete "${action.text}" (id: ${action.taskId}) de ${action.at} (${state})`
      case 'instagram-rascunho':
        return `- rascunho para o Instagram @${action.username}${action.at ? ` (data proposta ${action.at})` : ''}: "${action.caption.replace(/\s+/g, ' ').slice(0, 200)}" (${state})`
      // Contrato 117.
      case 'oportunidade-criar':
        return `- Oportunidade criada: ${action.titulo} (${state})`
      case 'oportunidade-mover':
        return `- Oportunidade movida: ${action.titulo || action.oportunidadeId} para ${action.para} (${state})`
      case 'oportunidade-proximo-passo':
        return `- Próximo passo de ${action.titulo || action.oportunidadeId}: ${action.texto} (${state})`
      case 'contato-criar':
        return `- Contato criado: ${action.nome} (${state})`
      // Contrato 127.
      case 'tarefa-criar':
        return `- criar a tarefa "${action.titulo}"${action.prazo ? ` com prazo ${action.prazo}` : ''}${action.oportunidade ? ` ligada à oportunidade ${action.oportunidade.titulo}` : ''} (${state})`
      case 'tarefa-concluir':
        return `- concluir a tarefa "${action.titulo || action.tarefaId}" (${state})`
      case 'tarefa-adiar':
        return `- adiar a tarefa "${action.titulo || action.tarefaId}" para ${action.prazo} (${state})`
      // Contrato 163.
      case 'triagem-agente':
        return `- ${action.acao} o agente de triagem do WhatsApp${action.pedido.esperaSeg !== null ? ` com espera de ${action.pedido.esperaSeg} s` : ''}${action.pedido.grupos !== null ? (action.pedido.grupos ? ', com grupos' : ', sem grupos') : ''}${action.pedido.instrucoes !== null ? ', com instruções novas' : ''} (${state})`
      case 'triagem-etiqueta': {
        const chips = chipsDe({ ...etiquetaVazia(0), ...action.depois })
        return `- etiquetar a conversa ${action.chat?.name ?? action.chatId} como ${chips.length ? chips.join(' · ') : 'sem etiqueta'} (${state})`
      }
      // Contrato 176.
      case 'whatsapp-arquivo':
        return `- arquivo "${action.name}" da conversa do WhatsApp ${action.chatName}${action.savedFolderLabel ? `, salvo em ${action.savedFolderLabel}` : ''} (${state})`
      // Contrato 187.
      case 'board-criar':
        return `- board "${action.nome}" com ${action.widgets.length} widgets (${state})`
      case 'board-editar':
        return `- edição do board "${action.nomeNovo ?? action.boardNome}": entra ${action.entra.length + action.substitui.length}, sai ${action.sai.length + action.substitui.length} (${state})`
      // Contrato 153: sem as regras do agente.
      case 'atendimento-agente-criar': {
        // O agente criado num clique que não marcou a conversa existe, mesmo com o cartão descartado ou em falha.
        const partial = action.agentId && (action.status === 'failed' || action.status === 'dismissed') ? `; o agente foi criado${action.chat ? ' e a conversa não foi marcada' : ''}` : ''
        // Contrato 192 (D13): com o modo.
        const modo = action.modo === 'auto' ? 'em Responder sozinho' : 'em modo Rascunho'
        return `- criar o agente de atendimento "${action.nome}" (modelo ${action.modelo === 'sonnet' ? 'Sonnet' : 'Haiku'})${action.chat ? (action.bind ? ` para atender a conversa com ${action.chat.name} ${modo}` : ` sem marcar a conversa com ${action.chat.name}`) : ''} (${state}${partial})`
      }
      // Contrato 192 (D13): o que o cartão da conversa faz, sem as regras do agente.
      case 'atendimento-conversa':
        return `- atendimento da conversa com ${action.chat.name}: ${atendimentoConversaHistorico(action)} (${state})`
      // Contrato 199 (D12): só o site e o nome do anexo, nunca o endereço inteiro.
      case 'pdf-baixar':
        return `- baixar o PDF de ${action.site}: ${pdfCardHistory(action)}`
      // Contrato 238: o que muda, sem as regras, o tom ou o "nunca" do agente.
      case 'atendimento-agente-editar':
        return `- editar o agente de atendimento "${action.agente?.name ?? action.citado}"${atendimentoEditarHistorico(action)} (${state})`
    }
  })
  return ['[Cartões propostos nesta resposta:', ...lines, ']'].join('\n')
}

/**
 * Contrato 56: o cartão do lote de emails depois do Desfazer: `done`, com a frase do estado ("Desfeito às 14:40"), em
 * toda resposta da conversa que tem o cartão daquele lote. `null` se a conversa não tem nenhum.
 */
export async function markEmailBatchCard(store: Pick<ChatStore, 'mutate'>, chatId: string, batchId: string, result: string): Promise<Chat | null> {
  return store.mutate(chatId, (chat) => {
    if (!chat) return null
    const has = (message: ChatMessage): boolean => message.actions?.some((action) => action.kind === 'email-lote' && action.batchId === batchId) ?? false
    if (!chat.messages.some(has)) return null
    return {
      ...chat,
      messages: chat.messages.map((message) =>
        has(message) ? { ...message, actions: (message.actions ?? []).map((action) => (action.kind === 'email-lote' && action.batchId === batchId ? { ...action, status: 'done' as const, result } : action)) } : message,
      ),
    }
  })
}

export interface ChatActionsDeps {
  store: Pick<ChatStore, 'get' | 'mutate'>
  timeZone: () => string
  now?: () => number
  /** Contrato 78: o Calendário do Mac, que grava o evento só no clique em "Pôr na agenda". */
  calendar?: Pick<MacCalendar, 'calendars' | 'find' | 'create'>
  /** Contrato 78: o registro dos eventos que o Assistente gravou (`chat-events.json`). */
  events?: Pick<ChatEventsStore, 'add'>
  /**
   * Contrato 76: o rascunho do Instagram, só no clique: as contas conectadas, se um rascunho já existe na fila e o rascunho
   * sem mídia na fila com o id que o cartão gravou antes (o `savePublication` das redes). `missing`: a conta saiu;
   * `invalid`: a legenda ou a data recusadas.
   */
  instagram?: {
    accounts: () => readonly InstagramDraftAccount[]
    exists: (publicationId: string) => boolean
    createDraft: (input: { accountId: string; caption: string; at: string | null; publicationId: string }) => Promise<{ ok: true; publicationId: string } | { ok: false; error: 'missing' | 'invalid' }>
  }
  /** Contrato 117: o serviço do funil (110): a leitura e as gravações, só no clique de um cartão do funil. */
  funil?: Pick<FunilService, 'view' | 'contatoSave' | 'oportunidadeSave' | 'oportunidadeMove' | 'eventoAdd'>
  /**
   * Contrato 127: o serviço das tarefas (122), só no clique: o lembrete criado como tarefa, alterar e apagar o lembrete de
   * uma tarefa e os cartões das tarefas.
   */
  tarefas?: Pick<TarefasService, 'todas' | 'criar' | 'salvar' | 'status' | 'apagar'>
  /** Contrato 168: o índice das pastas (o mapa da conversa e a lista vigente), para o "Abrir no Composer". */
  folderIndex?: FolderIndex
  /** Contrato 177: os bytes da mídia do WhatsApp anexa à resposta (o mesmo `media` do `scribe:whatsapp-media`), no "Abrir no Composer". */
  whatsapp?: { media: (request: WhatsAppMediaRequest) => Promise<WhatsAppMediaResult> }
  /**
   * Contrato 163: a triagem do WhatsApp, só no clique: o agente e a tarefa de agora e o modelo pronto, o salvar e o
   * ligar/desligar das Automações (com as regras delas) e a etiqueta pelo `set` da triagem. Nada aqui envia mensagem.
   */
  triagem?: {
    /** `motivo`: o das Automações (`pausado` com a tarefa ligada e sem a pausa automática é a pausa geral). */
    situacao: () => Promise<{ agent: Agent | null; task: ScheduledTask | null; motivo?: 'sem-agente' | 'pausado' | null | undefined }>
    /** Contrato 215: com o personagem do cartão (padrão: o da triagem); `null` = sem personagem. */
    createFromTemplate: (character?: CharacterId | null) => Promise<{ ok: true; agentId: string; taskId: string } | { ok: false; error: string }>
    saveAgent: (input: AgentInput) => Promise<AgentSaveResult>
    saveTask: (input: TaskInput) => Promise<TaskSaveResult>
    toggleTask: (input: { id: string; enabled: boolean }) => Promise<TaskToggleResult>
    set: (chatId: string, patch: EtiquetaPatch) => Promise<{ ok: true; etiqueta: Etiqueta } | { ok: false; error: string }>
  }
  /** Contrato 187: o store dos boards (182), só no clique de um cartão de board (o `save` já avisa as janelas). */
  boards?: Pick<BoardsStore, 'list' | 'save'>
  /**
   * Contrato 153: o atendimento no WhatsApp, só no clique do cartão do agente: criar o agente e marcar a conversa (o store
   * do atendimento valida de novo) e `saved`, chamada com o estado depois de cada gravação (quem monta avisa o serviço do
   * atendimento, como os canais `scribe:atendimento-*`, e as janelas).
   */
  atendimento?: {
    /** O estado agora: no clique, o atendimento que a conversa ganhou depois da proposta vira aviso antes de gravar. */
    state: () => Promise<AtendimentoState>
    saveAgent: (input: AtendimentoAgentInput) => Promise<AtendimentoAgentSaveResult>
    saveBinding: (input: AtendimentoBindingInput) => Promise<AtendimentoBindingSaveResult>
    /** Contrato 192 (D6): o mesmo aceite do risco do painel (`riskAcceptedAt`, a primeira data vale), antes do automático. */
    acceptRisk: () => Promise<AtendimentoResult>
    /** Contrato 192 (D9): a pausa da conversa, a mesma que o atendimento grava quando o dono responde. */
    setPausedUntil: (chatId: string, iso: string) => Promise<boolean>
    /**
     * Contrato 239 (D5): o "Retomar agora" do painel (`resume` do serviço, contrato 219): limpa a pausa e grava `resumed` no
     * registro; não envia nada e não responde o que chegou durante a pausa. Sem ela, o `retomar` é recusado e o `ligar`
     * diz que a pausa continua.
     */
    resume?: (chatId: string) => Promise<AtendimentoResult>
    saved: (state: AtendimentoState) => void
  }
  /**
   * Contrato 199 (D12): o "Baixar e ler" do cartão do PDF: o download (`downloadPdf` com a rede do app) e o anexo enviado na
   * conversa (`chatAttachments.addDownloaded`).
   */
  pdf?: {
    download(url: string): Promise<PdfLinkResult>
    attach(chatId: string, name: string, bytes: Uint8Array, site: string): Promise<ChatAttachAddResult>
  }
  log?: (message: string) => void
}

export interface ChatActions {
  /** "Criar lembrete" (com a data e o texto do "Editar"). */
  reminder(request: unknown): Promise<ChatActionResult>
  /** "Descartar", "Enviada" (depois do envio do contrato 24) e "Agendamento criado" (depois do formulário). */
  setState(request: unknown): Promise<ChatActionResult>
  /** Contrato 78: "Pôr na agenda" e "Tentar de novo" (com o que o "Editar" mudou). */
  event(request: unknown): Promise<ChatActionResult>
  /** Contrato 78: "Salvar" no cartão de alterar um lembrete e "Apagar lembrete". */
  reminderChange(request: unknown): Promise<ChatActionResult>
  /**
   * Contrato 76: "Criar rascunho" (com a legenda e a data do "Editar"). `onCreated` recebe a conta e o rascunho criado (quem
   * monta abre o editor em Redes).
   */
  instagramDraft(request: unknown, onCreated?: (target: { accountId: string; publicationId: string }) => void): Promise<ChatActionResult>
  /** Contrato 117 (D9): "Mover", "Criar" e "Salvar" nos cartões do funil, pelo tipo gravado (`campos`: o de criar). */
  funil(request: unknown): Promise<ChatActionResult>
  /** Contrato 127 (D14): "Criar", "Concluir" e "Adiar" nos cartões das tarefas, pelo tipo gravado (`campos`: o de criar). */
  tarefa(request: unknown): Promise<ChatActionResult>
  /**
   * Contrato 168 (E4): "Abrir no Composer" na resposta de email com anexos. Relê cada anexo pelo índice da conversa (o
   * caminho real dentro da pasta, sem link, com o tamanho gravado), lê os bytes e marca o cartão `opened`; a segunda vez
   * devolve o mesmo rascunho. Nada é enviado.
   */
  emailCompose(request: unknown): Promise<EmailComposeFromAction>
  /** Contrato 163: "Criar agente", "Salvar", "Pausar", "Retomar" e "Aplicar" nos cartões da triagem, pelo tipo gravado. */
  triagem(request: unknown): Promise<ChatActionResult>
  /** Contrato 187 (D16): "Confirmar" nos cartões dos boards, pelo tipo gravado. */
  board(request: unknown): Promise<ChatActionResult>
  /**
   * Contrato 153: "Criar agente" e "Tentar de novo" no cartão do agente de atendimento (`campos`, `bind`). Contrato 192
   * (D7): também o "Confirmar" do cartão da conversa, pelo tipo gravado; `modo`, `identificar` e `aceiteRisco` pelo D4.
   */
  atendimento(request: unknown): Promise<ChatActionResult>
  /**
   * Contrato 199 (D12): "Baixar e ler" e "Tentar de novo" no cartão do PDF: baixa, grava o anexo na conversa e marca o
   * cartão `done` (ou `failed` com a frase). O segundo clique enquanto o primeiro baixa não baixa de novo.
   */
  pdf(request: unknown): Promise<ChatActionResult>
}

/** Contrato 78: a frase do erro do helper no cartão do evento, sem termo técnico. */
export function eventErrorText(error: Pick<MacCalendarError, 'code' | 'reason'>): string {
  if (error.code === 'denied' || error.code === 'restricted') return 'O app não tem acesso ao Calendário.'
  if ((error.code === 'not-found' && error.reason === 'calendar') || (error.code === 'invalid' && error.reason === 'read-only-calendar')) return 'Nenhuma agenda gravável escolhida.'
  const reason: string =
    error.reason === 'timeout'
      ? 'o Calendário não respondeu a tempo'
      : error.reason === 'platform' || error.reason === 'no-binary' || error.reason === 'dev' || error.reason === 'gave-up' || error.reason === 'disposed'
        ? 'o Calendário do Mac não está disponível'
        : error.reason === 'dates' || error.reason === 'timezone'
          ? 'o Calendário recusou a data'
          : error.reason === 'busy'
            ? 'o Calendário está ocupado'
            : 'o Calendário recusou o evento'
  return `Não consegui gravar na agenda: ${reason}. Nada foi criado.`
}

const NO_CALENDAR_TEXT = 'Nenhuma agenda gravável escolhida.'

/** O que o helper grava: o dia inteiro em datas (o fim exclusivo); o resto em UTC, com o fuso do Mac. */
function createArgs(draft: EventDraft, calendarId: string, timeZone: string): MacCalendarCreateArgs {
  const day = (iso: string): string => {
    const wall = wallTime(Date.parse(iso), timeZone)
    return `${wall.year}-${String(wall.month).padStart(2, '0')}-${String(wall.day).padStart(2, '0')}`
  }
  return {
    calendarId,
    title: draft.title,
    start: draft.allDay ? day(draft.start) : normalizeWhen(draft.start),
    end: draft.allDay ? day(draft.end) : normalizeWhen(draft.end),
    allDay: draft.allDay,
    timeZone: draft.allDay ? null : timeZone,
    availability: 'busy',
    ...(draft.location ? { location: draft.location } : {}),
    ...(draft.notes ? { notes: draft.notes } : {}),
  }
}

const refFields = { chatId: chatIdSchema, index: z.number().int().min(0).max(10_000), actionId: z.string().regex(/^[\w-]{1,40}$/) }
const reminderRequestSchema = z.object({ ...refFields, at: zonedIso.optional(), text: z.string().max(REMINDER_TEXT_MAX * 2).optional() }).strict()
/** Contrato 168: o "Abrir no Composer", com o texto do cartão (a edição da pessoa). */
const composeRequestSchema = z.object({ ...refFields, text: z.string().max(EMAIL_TEXT_MAX).optional() }).strict()
const stateRequestSchema = z
  .object({
    ...refFields,
    state: z.enum(['dismissed', 'sent', 'task-created', 'file-opened', 'file-saved', 'file-failed']),
    text: z.string().max(Math.max(WHATSAPP_SEND_TEXT_MAX, EMAIL_TEXT_MAX)).optional(),
    // Contrato 176: o que o `scribe:whatsapp-file-*` devolveu ao cartão do arquivo.
    // Só exibido, mas vem do renderer: uma linha, sem caracteres de controle.
    folderLabel: z
      .string()
      .min(1)
      .max(WHATSAPP_FILE_FOLDER_LABEL_MAX)
      // eslint-disable-next-line no-control-regex
      .regex(/^[^\u0000-\u001f\u007f-\u009f\u2028\u2029]+$/)
      .optional(),
    error: z.enum(['too-big', 'gone', 'unavailable', 'not-openable', 'open-failed', 'write-failed', 'missing']).optional(),
  })
  .strict()
/** Contrato 176: a frase do estado do cartão do arquivo (para o histórico; o cartão mostra as ações). */
const WHATSAPP_FILE_OPENED_TEXT = 'Aberto'
const WHATSAPP_FILE_SAVED_TEXT = 'Salvo'
const isoText = z.string().max(40)
const eventRequestSchema = z
  .object({
    ...refFields,
    calendarId: calendarIdSchema,
    fields: z
      .object({
        title: z.string().max(EVENT_TITLE_MAX * 2).optional(),
        start: isoText.optional(),
        end: isoText.optional(),
        allDay: z.boolean().optional(),
        location: z
          .string()
          .max(EVENT_LOCATION_MAX * 2)
          .nullable()
          .optional(),
        notes: z
          .string()
          .max(EVENT_NOTES_MAX * 2)
          .nullable()
          .optional(),
      })
      .strict()
      .optional(),
  })
  .strict()
const reminderChangeRequestSchema = z.object({ ...refFields, op: z.enum(['update', 'delete']), at: zonedIso.optional(), text: z.string().max(REMINDER_TEXT_MAX * 2).optional() }).strict()
const instagramDraftRequestSchema = z.object({ ...refFields, caption: z.string().max(INSTAGRAM_DRAFT_CAPTION_MAX).optional(), at: z.iso.datetime({ offset: true }).nullable().optional() }).strict()
/** Contrato 117: o que o cartão de criar oportunidade mudou (o valor em centavos), conferido de novo por `criarDraft`. */
const funilCamposSchema = z
  .object({
    titulo: z.string().max(FUNIL_NOME_MAX * 2).optional(),
    empresa: z.string().max(FUNIL_NOME_MAX * 2).nullable().optional(),
    etapaId: z.string().max(200).optional(),
    valor: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).nullable().optional(),
    previsao: funilDia.nullable().optional(),
    proximoPasso: z
      .object({ texto: z.string().max(FUNIL_CARD_PASSO_MAX * 2), data: funilDia.nullable() })
      .strict()
      .nullable()
      .optional(),
    contatos: z
      .array(z.object({ nome: z.string().max(FUNIL_NOME_MAX * 2), email: z.string().max(320).nullable(), contatoId: z.string().max(200).nullable() }).strict())
      .max(FUNIL_CARD_CONTATOS_MAX)
      .optional(),
  })
  .strict()
const funilRequestSchema = z.object({ ...refFields, campos: funilCamposSchema.optional() }).strict()
const isFunilAction = (action: ChatAction): action is ChatActionFunil => (FUNIL_ACTION_KINDS as readonly string[]).includes(action.kind)
/** Contrato 127: o que o "Editar" do cartão de criar tarefa mudou, conferido de novo no clique (as regras do 121). */
const tarefaCamposSchema = z
  .object({
    titulo: z.string().max(TAREFA_TITULO_MAX * 2).optional(),
    prazo: z.string().max(20).nullable().optional(),
    lembreteEm: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).nullable().optional(),
    oportunidadeId: z.string().max(200).nullable().optional(),
    contatoId: z.string().max(200).nullable().optional(),
  })
  .strict()
const tarefaRequestSchema = z.object({ ...refFields, campos: tarefaCamposSchema.optional() }).strict()
const isTarefaAction = (action: ChatAction): action is ChatActionTarefa => (TAREFA_ACTION_KINDS as readonly string[]).includes(action.kind)
/** Contrato 127: o erro do serviço das tarefas como o canal devolve (o limite é o `full` do lembrete). */
const tarefaErro = (erro: string): 'full' | 'invalid' => (erro === 'limite' ? 'full' : 'invalid')
/** Contrato 215 (N1): o personagem do clique, só da lista; fora dela o pedido é inválido e nada é criado. */
const personagemDoPedido = z.enum(CHARACTER_IDS).nullable().optional()
const triagemRequestSchema = z.object({ ...refFields, personagem: personagemDoPedido }).strict()
const isTriagemAction = (action: ChatAction): action is ChatActionTriagem => (TRIAGEM_ACTION_KINDS as readonly string[]).includes(action.kind)
const boardRequestSchema = z.object(refFields).strict()
const pdfRequestSchema = z.object(refFields).strict()
const TRIAGEM_FALHOU_TEXT = 'Não foi possível salvar o agente de triagem.'
const TRIAGEM_ETIQUETA_FALHOU_TEXT = 'Não foi possível aplicar a etiqueta.'

/** O agente como o formulário das Automações manda, com as instruções novas. */
const agentInputOf = (agent: Agent, instructions: string): AgentInput => {
  const { createdAt: _createdAt, updatedAt: _updatedAt, ...fields } = agent
  return { ...fields, instructions }
}

/** A tarefa como o formulário das Automações manda (sem o estado das execuções), com o gatilho novo. */
function taskInputOf(task: ScheduledTask, schedule: ScheduledTask['schedule']): TaskInput {
  return {
    id: task.id,
    name: task.name,
    agentId: task.agentId,
    message: task.message,
    schedule,
    timezone: task.timezone,
    enabled: task.enabled,
    runOnce: task.runOnce,
    runOnceAction: task.runOnceAction,
    timeoutS: task.timeoutS,
    notify: task.notify,
    output: task.output,
    email: task.email ? { accountId: task.email.accountId, allow: [...task.email.allow], maxPerRun: task.email.maxPerRun } : null,
  }
}

/** Contrato 153: o que o cartão do agente de atendimento mudou, conferido de novo no clique (os limites do atendimento). */
const atendimentoCamposSchema = z
  .object({
    nome: z.string().max(ATENDIMENTO_NAME_MAX * 2).optional(),
    regras: z.string().max(ATENDIMENTO_INSTRUCTIONS_MAX * 2).optional(),
    tom: z.string().max(ATENDIMENTO_TONE_MAX * 2).optional(),
    nunca: z.string().max(ATENDIMENTO_NEVER_MAX * 2).optional(),
    modelo: z.enum(ATENDIMENTO_MODELS).optional(),
  })
  .strict()
/** Estrito: qualquer outro campo no pedido o torna inválido. Contrato 192 (D4): o aceite só como `true`. */
const atendimentoRequestSchema = z
  .object({
    ...refFields,
    campos: atendimentoCamposSchema.optional(),
    bind: z.boolean().optional(),
    modo: z.enum(ATENDIMENTO_MODES).optional(),
    identificar: z.boolean().optional(),
    aceiteRisco: z.literal(true).optional(),
    personagem: personagemDoPedido,
    // Contrato 239: a caixa "Retomar agora" (só no ligar) e os minutos de "Pausar quando eu responder" (só em pausa-resposta).
    retomar: z.boolean().optional(),
    pausaResposta: z.number().int().min(0).max(ATENDIMENTO_PAUSE_ON_MY_REPLY_MAX).optional(),
  })
  .strict()
/**
 * Contrato 192: o pedido do clique sem a referência do cartão. Contrato 215: com o personagem (só no de criar). Contrato
 * 239: com o "Retomar agora" e os minutos da pausa por resposta (só no cartão da conversa).
 */
export type AtendimentoPedido = Pick<ChatActionAtendimentoRequest, 'campos' | 'bind' | 'modo' | 'identificar' | 'aceiteRisco' | 'personagem' | 'retomar' | 'pausaResposta'>

/**
 * Contrato 192 (D4, D5): a regra do pedido por cartão (a tabela do D4). O clique que grava um atendimento leva `modo` e
 * `identificar`, e `aceiteRisco: true` se e só se o modo é o automático, mesmo com um aceite antigo gravado; o que não grava
 * não leva nenhum dos três; `campos` e `bind` só no de criar. `grava`: o modo e o "identificar" do atendimento gravado, ou
 * `null` quando o clique não grava atendimento.
 */
export function checarPedidoAtendimento(
  card: ChatActionAtendimento,
  pedido: AtendimentoPedido,
): { ok: true; grava: { modo: AtendimentoMode; identificar: boolean } | null } | { ok: false } {
  // Contrato 239: o "Retomar agora" só no ligar de uma conversa pausada (o cartão diz se está); os minutos só em pausa-resposta.
  if (pedido.retomar !== undefined && (card.kind !== 'atendimento-conversa' || card.acao !== 'ligar' || (pedido.retomar && !card.hoje?.pausedUntil))) return { ok: false }
  if (pedido.pausaResposta !== undefined && (card.kind !== 'atendimento-conversa' || card.acao !== 'pausa-resposta')) return { ok: false }
  // Contrato 238: o "Salvar alterações" do cartão de editar só leva os campos; nenhum atendimento é gravado.
  if (card.kind === 'atendimento-agente-editar') {
    const soCampos = pedido.bind === undefined && pedido.modo === undefined && pedido.identificar === undefined && pedido.aceiteRisco === undefined && pedido.personagem === undefined
    return soCampos ? { ok: true, grava: null } : { ok: false }
  }
  let grava: boolean
  if (card.kind === 'atendimento-agente-criar') grava = (pedido.bind ?? card.bind) && card.chat !== null
  else {
    if (pedido.campos !== undefined || pedido.bind !== undefined || pedido.personagem !== undefined) return { ok: false }
    grava = !ATENDIMENTO_CONVERSA_SEM_MODO.has(card.acao)
  }
  if (!grava) return pedido.modo === undefined && pedido.identificar === undefined && pedido.aceiteRisco === undefined ? { ok: true, grava: null } : { ok: false }
  if (pedido.modo === undefined || pedido.identificar === undefined) return { ok: false }
  if ((pedido.modo === 'auto') !== (pedido.aceiteRisco === true)) return { ok: false }
  return { ok: true, grava: { modo: pedido.modo, identificar: pedido.identificar } }
}
/**
 * Contrato 153 (CA7): a frase de cada recusa do atendimento no cartão, a mesma da tela do atendimento
 * (`atendimentoErrorReason`, no renderer).
 */
export function atendimentoErrorText(error: AtendimentoError): string {
  switch (error) {
    case 'name-taken':
      return 'Já existe um agente com esse nome.'
    case 'agent-not-found':
      return 'Esse agente não existe mais.'
    case 'group-not-allowed':
      return 'Atendimento não funciona em grupos.'
    case 'not-found':
      return 'Não encontrado. Atualize a tela.'
    case 'invalid':
      return 'Confira os campos e tente de novo.'
    // Contrato 192: o store recusou o automático sem o aceite gravado.
    case 'risk-required':
      return 'Marque a caixa do aviso de risco para ele responder sozinho.'
    default:
      return ATENDIMENTO_SALVAR_FALHOU_TEXT
  }
}
/** Contrato 192 (D6): o aceite do risco (ou a gravação) que não deu certo. */
const ATENDIMENTO_SALVAR_FALHOU_TEXT = 'Não foi possível salvar.'
/** Contrato 117 (R39): os contatos sem e-mail do cartão de criar ficam numa nota da oportunidade. */
export const funilNotaCitados = (nomes: readonly string[]): string => `Citados na conversa com o Assistente: ${nomes.join(', ')}`

type Ref = { chatId: string; index: number; actionId: string }

export function createChatActions(deps: ChatActionsDeps): ChatActions {
  const now = deps.now ?? Date.now
  /** Cartões com um clique em andamento: o segundo clique não cria outro lembrete. */
  const busy = new Set<string>()
  const keyOf = (ref: Ref): string => `${ref.chatId}:${ref.index}:${ref.actionId}`

  function actionIn(chat: Chat | null, ref: Ref): ChatAction | null {
    const message: ChatMessage | undefined = chat?.messages[ref.index]
    if (!message || message.role !== 'assistant') return null
    return message.actions?.find((action) => action.id === ref.actionId) ?? null
  }

  /**
   * Contrato 78: o cartão ainda aceita o clique (o evento que falhou aceita "Tentar de novo" e "Descartar"). Contrato 153:
   * o agente de atendimento que falhou também.
   */
  // Contrato 176: o cartão do arquivo continua aceitando Abrir, Salvar… e Mostrar no Finder depois de feito ou de falhar.
  const open = (action: ChatAction, retry: boolean): boolean =>
    action.status === 'proposed' ||
    (retry && action.status === 'failed' && (action.kind === 'evento' || action.kind === 'atendimento-agente-criar' || action.kind === 'pdf-baixar')) ||
    (retry && action.kind === 'whatsapp-arquivo' && action.status !== 'dismissed')

  /**
   * Troca a ação (e, com `others`, as outras da mesma resposta) na conversa, na mesma vez da fila. `retry`: vale também
   * para o evento que falhou.
   */
  async function write(ref: Ref, change: (action: ChatAction) => ChatAction | null, others?: (action: ChatAction, before: ChatAction) => ChatAction, retry = false): Promise<ChatActionResult> {
    let error: 'missing' | 'done' | null = null
    const saved = await deps.store.mutate(ref.chatId, (chat) => {
      const current = actionIn(chat, ref)
      if (!chat || !current) {
        error = 'missing'
        return null
      }
      if (!open(current, retry)) {
        error = 'done'
        return null
      }
      const next = change(current)
      if (!next) {
        error = 'done'
        return null
      }
      return {
        ...chat,
        messages: chat.messages.map((message, at) =>
          at !== ref.index ? message : { ...message, actions: (message.actions ?? []).map((action) => (action.id === ref.actionId ? next : others ? others(action, current) : action)) },
        ),
      }
    })
    if (error) return { ok: false, error }
    return saved ? { ok: true, chat: saved } : { ok: false, error: 'missing' }
  }

  /**
   * Contrato 192 (D8, D9, D12): o "Confirmar" do cartão da conversa. O estado é relido: o atendimento que mudou depois da
   * proposta (ou o agente de depois que sumiu) vira falha sem gravar nada. Só muda o que a ação pede; o resto do atendimento
   * fica como está (`atendimentoBindingInputDe`). O automático registra o aceite antes de gravar (D6).
   */
  async function atendimentoConversa(
    ref: Ref,
    current: ChatActionAtendimentoConversa,
    grava: { modo: AtendimentoMode; identificar: boolean } | null,
    pedido: Pick<AtendimentoPedido, 'retomar' | 'pausaResposta'>,
    atendimento: NonNullable<ChatActionsDeps['atendimento']>,
  ): Promise<ChatActionResult> {
    if (current.error) return { ok: false, error: 'invalid' }
    // Contrato 239: o "Retomar agora" e os minutos do clique (ausentes, os do cartão) ficam no cartão feito.
    const retomar = current.acao === 'ligar' ? (pedido.retomar ?? current.retomar ?? false) : undefined
    const pausaResposta = current.acao === 'pausa-resposta' ? (pedido.pausaResposta ?? current.pausaResposta ?? null) : undefined
    const doClique = { ...(retomar === undefined ? {} : { retomar }), ...(pausaResposta === undefined ? {} : { pausaResposta }) }
    const failed = (error: string): Promise<ChatActionResult> =>
      write(ref, (action) => (action.kind === 'atendimento-conversa' ? { ...action, status: 'failed', result: null, error: error.slice(0, CHAT_ACTION_ERROR_MAX) } : null))
    const done = (result: string, aceiteRiscoEm: string | null = null): Promise<ChatActionResult> =>
      write(ref, (action) =>
        action.kind === 'atendimento-conversa'
          ? { ...action, ...(grava ? { modo: grava.modo, identificar: grava.identificar } : {}), ...doClique, aceiteRiscoEm, status: 'done', result, error: null }
          : null,
      )
    const chatId = current.chat.id
    const state = await atendimento.state()
    // Contrato 239 (CA6, CA7): o cartão gravado antes do "Pausar quando eu responder" no `hoje` compara pelo de `opcoes`.
    // Devolução: a pausa do cartão que venceu antes do clique conta como sem pausa (o estado de agora também já a ignora);
    // uma pausa nova que apareceu depois da proposta continua sendo "mudou".
    const pausaDoCartao = current.hoje?.pausedUntil && Date.parse(current.hoje.pausedUntil) > now() ? current.hoje.pausedUntil : null
    const hojeDoCartao = current.hoje ? { ...current.hoje, pausedUntil: pausaDoCartao, pauseOnMyReplyMinutes: pausaRespostaDeHoje(current) ?? undefined } : null
    if (!mesmoHoje(hojeDaConversa(state, chatId, now()), hojeDoCartao)) return await failed(ATENDIMENTO_CONVERSA_MUDOU_TEXT)
    const binding = state.bindings.find((item) => item.chatId === chatId)

    // Contrato 239 (R7, D5): o mesmo "Retomar agora" do painel. Só vale se a pausa saiu de fato.
    if (current.acao === 'retomar') {
      if (!atendimento.resume) return { ok: false, error: 'invalid' }
      if (!binding) return await failed(ATENDIMENTO_CONVERSA_MUDOU_TEXT)
      // Devolução: a pausa venceu antes do clique; o atendimento já voltou a responder e nada é gravado.
      if (!pausaDoCartao) return await done(ATENDIMENTO_RETOMADO_TEXT)
      const resumed = await atendimento.resume(chatId)
      if (!resumed.ok) return await failed(atendimentoErrorText(resumed.error))
      atendimento.saved(resumed.state)
      if (hojeDaConversa(resumed.state, chatId, now())?.pausedUntil) return await failed(ATENDIMENTO_SALVAR_FALHOU_TEXT)
      return await done(ATENDIMENTO_RETOMADO_TEXT)
    }

    // Contrato 239 (R9, D6): o vínculo de hoje com só o "Pausar quando eu responder" diferente.
    if (current.acao === 'pausa-resposta') {
      if (!binding) return await failed(ATENDIMENTO_CONVERSA_MUDOU_TEXT)
      if (pausaResposta === null || pausaResposta === undefined || !Number.isInteger(pausaResposta) || pausaResposta < 0 || pausaResposta > ATENDIMENTO_PAUSE_ON_MY_REPLY_MAX) return { ok: false, error: 'invalid' }
      // O mesmo valor de hoje não grava nada (o cartão trava o "Confirmar" antes).
      if (pausaResposta === binding.pauseOnMyReplyMinutes) return { ok: false, error: 'invalid' }
      const saved = await atendimento.saveBinding({ ...atendimentoBindingInputDe(binding), pauseOnMyReplyMinutes: pausaResposta })
      if (!saved.ok) {
        deps.log?.(`[assistente] atendimento: a pausa por resposta não foi gravada (${saved.error})`)
        return await failed(atendimentoErrorText(saved.error))
      }
      atendimento.saved(saved.state)
      return await done(atendimentoPausaRespostaText(pausaResposta))
    }

    if (current.acao === 'pausar') {
      const ate = current.pausarAte ? Date.parse(current.pausarAte) : Number.NaN
      // Devolução: a faixa inteira de novo no clique (o cartão gravado pode ter sido mexido): de agora até o teto de dias.
      if (!current.pausarAte || Number.isNaN(ate) || ate <= now() || ate > now() + ATENDIMENTO_CARD_PAUSA_MAX_DIAS * 86_400_000) return await failed(ATENDIMENTO_PAUSA_FAIXA_TEXT)
      if (!(await atendimento.setPausedUntil(chatId, current.pausarAte))) return await failed(ATENDIMENTO_SALVAR_FALHOU_TEXT)
      atendimento.saved(await atendimento.state())
      return await done(ATENDIMENTO_PAUSADO_TEXT)
    }

    let input: AtendimentoBindingInput
    let result: string
    let aceiteRiscoEm: string | null = null
    if (current.acao === 'desligar') {
      if (!binding) return await failed(ATENDIMENTO_CONVERSA_MUDOU_TEXT)
      input = { ...atendimentoBindingInputDe(binding), enabled: false }
      result = ATENDIMENTO_DESLIGADO_TEXT
    } else {
      if (!grava) return { ok: false, error: 'invalid' }
      const agentId = current.acao === 'trocar-modo' ? binding?.agentId : current.agente?.id
      const agent = agentId ? state.agents.find((item) => item.id === agentId) : undefined
      if (!agent) return await failed(atendimentoErrorText('agent-not-found'))
      const base = binding ? atendimentoBindingInputDe(binding) : { chatId, agentId: agent.id }
      input = { ...base, agentId: agent.id, mode: grava.modo, identify: grava.identificar, ...(current.acao === 'ligar' ? { enabled: true } : {}) }
      result = current.acao === 'ligar' ? atendimentoLigadoText(grava.modo) : current.acao === 'trocar-agente' ? atendimentoAgenteTrocadoText(agent.name) : atendimentoModoTrocadoText(grava.modo)
      if (grava.modo === 'auto') {
        const accepted = await atendimento.acceptRisk()
        if (!accepted.ok) {
          deps.log?.(`[assistente] atendimento: o aceite do risco não foi gravado (${accepted.error})`)
          return await failed(ATENDIMENTO_SALVAR_FALHOU_TEXT)
        }
        atendimento.saved(accepted.state)
        aceiteRiscoEm = new Date(now()).toISOString()
      }
    }
    const saved = await atendimento.saveBinding(input)
    if (!saved.ok) {
      deps.log?.(`[assistente] atendimento: o atendimento da conversa não foi gravado (${saved.error})`)
      return await failed(atendimentoErrorText(saved.error))
    }
    atendimento.saved(saved.state)
    // Contrato 239 (R8, D5, CA2): o `ligar` de uma conversa pausada diz sempre se a pausa continua. Com "Retomar agora",
    // depois de gravar, o `resume` do serviço; o resultado sai do estado de depois (a pausa que não saiu continua dita).
    // Devolução: a pausa que venceu antes do clique não chama o `resume` e o resultado diz "sem pausa".
    if (current.acao === 'ligar' && current.hoje?.pausedUntil) {
      let depois = saved.state
      if (retomar && pausaDoCartao) {
        const resumed = atendimento.resume ? await atendimento.resume(chatId) : null
        if (resumed?.ok) {
          atendimento.saved(resumed.state)
          depois = resumed.state
        } else deps.log?.(`[assistente] atendimento: retomar no ligar não foi gravado (${resumed?.error ?? 'sem resume'})`)
      }
      const modo = grava?.modo ?? current.modo
      const pausa = hojeDaConversa(depois, chatId, now())?.pausedUntil ?? null
      result = pausa ? atendimentoLigadoPausadoText(modo, atendimentoAteLabel(pausa, now(), deps.timeZone())) : atendimentoLigadoSemPausaText(modo)
    }
    return await done(result, aceiteRiscoEm)
  }

  /**
   * Contrato 238 (D3, CA5, CA6): o "Salvar alterações" do cartão de editar. O agente é relido pelo id: apagado depois da
   * proposta, o nome tomado por outro ou o pedido igual ao gravado viram falha sem gravar. O pedido (os cinco campos do
   * "depois", com o que o cartão mudou) passa pelos limites da proposta e pelo esquema do agente; o `saveAgent` com o id
   * troca o agente inteiro, então o personagem e o modelo pronto gravados vão junto. Nenhum atendimento de conversa muda.
   */
  async function atendimentoEditar(
    ref: Ref,
    current: ChatActionAtendimentoEditar,
    campos: ChatActionAtendimentoCampos | undefined,
    atendimento: NonNullable<ChatActionsDeps['atendimento']>,
  ): Promise<ChatActionResult> {
    // Sem o agente, nada a gravar. O aviso do nome repetido ou do "nada muda" da proposta não trava aqui: o "Editar" do cartão
    // pode ter mudado os campos, e as duas coisas são conferidas de novo abaixo, contra o agente gravado agora.
    const { agente, depois } = current
    if (!agente || !depois) return { ok: false, error: 'invalid' }
    const draft = atendimentoDraft({ nome: campos?.nome ?? depois.nome, regras: campos?.regras ?? depois.regras, tom: campos?.tom ?? depois.tom, nunca: campos?.nunca ?? depois.nunca, modelo: campos?.modelo ?? depois.modelo })
    if (!draft) return { ok: false, error: 'invalid' }
    const failed = (error: string): Promise<ChatActionResult> =>
      write(ref, (action) => (action.kind === 'atendimento-agente-editar' ? { ...action, status: 'failed', result: null, error: error.slice(0, CHAT_ACTION_ERROR_MAX) } : null))
    const state = await atendimento.state()
    const agent = state.agents.find((item) => item.id === agente.id)
    if (!agent) return await failed(atendimentoErrorText('not-found'))
    if (nomeDeOutro(state, agent.id, draft.nome)) return await failed(atendimentoErrorText('name-taken'))
    if (mesmosCampos(camposDoAgente(agent), draft)) return await failed(ATENDIMENTO_AGENTE_NADA_MUDA_TEXT)
    const input: AtendimentoAgentInput = {
      id: agent.id,
      name: draft.nome,
      instructions: draft.regras,
      tone: draft.tom,
      never: draft.nunca,
      model: draft.modelo,
      ...(agent.character !== undefined ? { character: agent.character } : {}),
      ...(agent.fromTemplate !== undefined ? { fromTemplate: agent.fromTemplate } : {}),
    }
    if (!atendimentoAgentInputSchema.safeParse(input).success) return { ok: false, error: 'invalid' }
    const saved = await atendimento.saveAgent(input)
    if (!saved.ok) {
      deps.log?.(`[assistente] atendimento: o agente não foi atualizado (${saved.error})`)
      return await failed(atendimentoErrorText(saved.error))
    }
    atendimento.saved(saved.state)
    return await write(ref, (action) => (action.kind === 'atendimento-agente-editar' ? { ...action, depois: draft, status: 'done', result: ATENDIMENTO_AGENTE_ATUALIZADO_TEXT, error: null } : null))
  }

  /**
   * Contrato 168: os anexos que ainda batem com o cartão (o id no índice da conversa, a pasta na lista, o caminho real sem
   * link) lidos sem seguir link, cada um só se o tamanho lido for o gravado e dentro dos limites; os outros, pelo nome, em
   * `skipped`. O caminho que vira link entre a conferência e a leitura falha na abertura (`O_NOFOLLOW`). Contrato 177: os
   * do WhatsApp vêm da ponte (`whatsapp.media`), dentro dos mesmos limites; a mídia que não baixa vai para `skipped`.
   */
  async function composeAttachments(chatId: string, action: EmailReplyAction): Promise<{ attachments: EmailOutgoingAttachment[]; skipped: string[] }> {
    const attachments: EmailOutgoingAttachment[] = []
    const skipped: string[] = []
    let total = 0
    for (const item of action.attachments) {
      if (emailReplyAttachmentSource(item) === 'whatsapp') {
        const fits = attachments.length < EMAIL_ATTACH_MAX_FILES && total + item.bytes <= EMAIL_ATTACH_MAX_BYTES
        const media = fits && deps.whatsapp && item.chatId && item.messageId ? await deps.whatsapp.media({ chatId: item.chatId, messageId: item.messageId }).catch(() => null) : null
        if (!media?.ok || total + media.bytes.byteLength > EMAIL_ATTACH_MAX_BYTES) {
          skipped.push(item.name)
          continue
        }
        total += media.bytes.byteLength
        attachments.push({ name: attachmentName(item.name), bytes: media.bytes })
        continue
      }
      const found = deps.folderIndex ? await locateFolderFile(deps.folderIndex, chatId, item.id).catch(() => 'sumiu' as const) : 'sumiu'
      const fits = attachments.length < EMAIL_ATTACH_MAX_FILES && total + item.bytes <= EMAIL_ATTACH_MAX_BYTES
      const read = typeof found === 'string' || !fits ? null : await readNoFollow(found.real, EMAIL_ATTACH_MAX_BYTES - total).catch(() => null)
      if (!read || read === 'grande' || read.size !== item.bytes) {
        skipped.push(item.name)
        continue
      }
      total += read.size
      attachments.push({ name: attachmentName(item.name), bytes: read.bytes })
    }
    return { attachments, skipped }
  }

  return {
    async emailCompose(request) {
      const parsed = composeRequestSchema.safeParse(request)
      if (!parsed.success) return { ok: false, error: 'nao-encontrado' }
      const ref = parsed.data
      const current = actionIn(await deps.store.get(ref.chatId), ref)
      if (!current || current.kind !== 'email-resposta') return { ok: false, error: 'nao-encontrado' }
      if (current.status !== 'proposed' && current.status !== 'opened') return { ok: false, error: 'estado' }
      // Nenhum anexo lido: o Composer abre sem eles e diz quais ficaram de fora; quem decide é a pessoa.
      const { attachments, skipped } = await composeAttachments(ref.chatId, current)
      const edited = parsed.data.text
      let text = current.text
      if (current.status === 'proposed') {
        // Como o "Enviado": o cartão guarda o texto que foi para o Composer (a edição da pessoa).
        text = edited?.trim() ? edited : current.text
        const marked = await write(ref, (action) => (action.kind === 'email-resposta' ? { ...action, text, status: 'opened', result: EMAIL_REPLY_OPENED_TEXT } : null))
        if (!marked.ok) {
          // Outro clique pode ter aberto antes; enviado ou descartado no meio, não abre.
          const after = actionIn(await deps.store.get(ref.chatId), ref)
          if (!after) return { ok: false, error: 'nao-encontrado' }
          if (after.status !== 'opened') return { ok: false, error: 'estado' }
        }
      }
      return { ok: true, accountId: current.accountId, mailbox: current.mailbox, to: current.to, subject: current.subject, text, inReplyTo: current.inReplyTo, attachments, skipped }
    },

    async reminder(request) {
      const parsed = reminderRequestSchema.safeParse(request)
      if (!parsed.success) return { ok: false, error: 'invalid' }
      const ref = parsed.data
      const key = keyOf(ref)
      if (busy.has(key)) return { ok: false, error: 'done' }
      busy.add(key)
      try {
        const current = actionIn(await deps.store.get(ref.chatId), ref)
        if (!current || current.kind !== 'lembrete') return { ok: false, error: 'missing' }
        if (current.status !== 'proposed') return { ok: false, error: 'done' }
        const at = parsed.data.at ?? current.at
        const text = (parsed.data.text ?? current.text).replace(/\s+/g, ' ').trim()
        if (!text || text.length > REMINDER_TEXT_MAX) return { ok: false, error: 'invalid' }
        if (Date.parse(at) <= now()) return { ok: false, error: 'past' }
        if (!deps.tarefas) return { ok: false, error: 'invalid' }
        // Contrato 127 (R13, D-7): a tarefa do lembrete, com o prazo no dia local do aviso e os vínculos da conversa e do
        // email. O título leva até 200 caracteres; o resto do texto vai para o detalhe.
        const when = Date.parse(at)
        const titulo = text.slice(0, TAREFA_TITULO_MAX).trim()
        const email = current.email ? { accountId: current.email.accountId, id: current.email.messageId, assunto: current.email.label, mailbox: current.email.mailbox ?? null } : null
        const created = await deps.tarefas.criar({
          titulo,
          detalhe: text.slice(TAREFA_TITULO_MAX).trim().slice(0, TAREFA_DETALHE_MAX),
          prazo: diaNoFuso(when, deps.timeZone()),
          lembrete: when,
          origem: { tipo: 'assistente' },
          vinculos: { whatsappChatId: current.whatsappChatId, email },
        })
        if (!created.ok) return { ok: false, error: tarefaErro(created.erro) }
        const tarefaId = created.id
        return await write(ref, (action) => (action.kind === 'lembrete' ? { ...action, at, text, tarefaId, status: 'done', result: reminderCreatedText(at, deps.timeZone()) } : null))
      } finally {
        busy.delete(key)
      }
    },

    async setState(request) {
      const parsed = stateRequestSchema.safeParse(request)
      if (!parsed.success) return { ok: false, error: 'invalid' }
      const { state, text } = parsed.data
      const ref = parsed.data
      if (busy.has(keyOf(ref))) return { ok: false, error: 'done' }
      // Contrato 176: o arquivo já foi aberto, salvo ou falhou pelo `scribe:whatsapp-file-*`; aqui só o estado do cartão.
      if (state === 'file-opened' || state === 'file-saved' || state === 'file-failed') {
        const { folderLabel, error } = parsed.data
        if ((state === 'file-saved' && !folderLabel) || (state === 'file-failed' && !error)) return { ok: false, error: 'invalid' }
        return write(
          ref,
          (action) => {
            if (action.kind !== 'whatsapp-arquivo') return null
            if (state === 'file-opened') return { ...action, status: 'done', result: action.savedFolderLabel ? WHATSAPP_FILE_SAVED_TEXT : WHATSAPP_FILE_OPENED_TEXT, error: null }
            if (state === 'file-saved') return { ...action, status: 'done', result: WHATSAPP_FILE_SAVED_TEXT, savedFolderLabel: folderLabel ?? null, error: null }
            // O arquivo salvo que sumiu volta a "Salvar…".
            return { ...action, status: 'failed', result: null, savedFolderLabel: error === 'missing' ? null : action.savedFolderLabel, error: error ? whatsappFileErrorText(error) : null }
          },
          undefined,
          true,
        )
      }
      // Contrato 56: o cartão do lote não se descarta (o Desfazer é o caminho dele). Contrato 78: o evento que falhou
      // também se descarta.
      if (state === 'dismissed')
        return write(ref, (action) => (action.kind === 'abrir' || action.kind === 'emails' || action.kind === 'email-lote' || action.kind === 'whatsapp-arquivo' ? null : { ...action, status: 'dismissed', result: DISMISSED_TEXT }), undefined, true)
      if (state === 'task-created') return write(ref, (action) => (action.kind === 'agendamento' ? { ...action, status: 'done', result: TASK_CREATED_TEXT } : null))
      // "Enviar" passou pelo contrato 24: grava o texto que foi e a hora; as outras escolhas "É esta conversa?" com o
      // mesmo texto saem.
      const sentAt = now()
      // Contrato 45: o email já saiu pelo `emailSend` (o token de clique do contrato 42); aqui só o estado.
      if ((await deps.store.get(ref.chatId).then((chat) => actionIn(chat, ref)))?.kind === 'email-resposta') {
        if (text !== undefined && text.length > EMAIL_TEXT_MAX) return { ok: false, error: 'invalid' }
        return write(
          ref,
          (action) => (action.kind === 'email-resposta' ? { ...action, text: text?.trim() ? text : action.text, status: 'done', result: emailSentText(sentAt) } : null),
          (other, before) =>
            other.kind === 'email-resposta' && other.status === 'proposed' && before.kind === 'email-resposta' && other.messageId !== before.messageId && other.text === before.text
              ? { ...other, status: 'dismissed', result: DISMISSED_TEXT }
              : other,
        )
      }
      if (text !== undefined && text.length > WHATSAPP_SEND_TEXT_MAX) return { ok: false, error: 'invalid' }
      return write(
        ref,
        (action) => (action.kind === 'whatsapp-resposta' ? { ...action, text: text?.trim() ? text : action.text, status: 'done', result: sentText(sentAt) } : null),
        (other, before) =>
          other.kind === 'whatsapp-resposta' && other.status === 'proposed' && before.kind === 'whatsapp-resposta' && other.chatId !== before.chatId && other.text === before.text
            ? { ...other, status: 'dismissed', result: DISMISSED_TEXT }
            : other,
      )
    },

    async event(request) {
      const parsed = eventRequestSchema.safeParse(request)
      if (!parsed.success) return { ok: false, error: 'invalid' }
      const ref = parsed.data
      const key = keyOf(ref)
      if (busy.has(key)) return { ok: false, error: 'done' }
      busy.add(key)
      try {
        const current = actionIn(await deps.store.get(ref.chatId), ref)
        if (!current || current.kind !== 'evento') return { ok: false, error: 'missing' }
        if (!open(current, true)) return { ok: false, error: 'done' }
        const timeZone = deps.timeZone()
        const fields = parsed.data.fields ?? {}
        // O "Editar" passa pelas mesmas regras da proposta (R1).
        const draft = eventDraft(
          {
            title: fields.title ?? current.title,
            start: fields.start ?? current.start,
            end: fields.end ?? current.end,
            allDay: fields.allDay ?? current.allDay,
            location: fields.location === undefined ? current.location : fields.location,
            notes: fields.notes === undefined ? current.notes : fields.notes,
          },
          now(),
          timeZone,
        )
        if ('error' in draft) return { ok: false, error: draft.error }
        if (!deps.calendar) return { ok: false, error: 'invalid' }
        const failed = (text: string, calendar: { id: string; title: string } | null): Promise<ChatActionResult> =>
          write(
            ref,
            (action) => (action.kind === 'evento' ? { ...action, ...draft, ...(calendar ? { calendarId: calendar.id, calendarTitle: calendar.title } : {}), status: 'failed', result: null, error: text.slice(0, CHAT_ACTION_ERROR_MAX) } : null),
            undefined,
            true,
          )
        // A agenda escolhida tem que existir e aceitar eventos agora (a lista do cartão pode ter envelhecido).
        const listed = await deps.calendar.calendars().catch(() => null)
        if (!listed) return failed(eventErrorText({ code: 'unavailable', reason: 'exited' }), null)
        if (!listed.ok) return failed(eventErrorText(listed.error), null)
        const calendar = listed.value.calendars.find((item) => item.id === parsed.data.calendarId)
        if (!calendar?.writable) return failed(NO_CALENDAR_TEXT, null)
        const chosen = { id: calendar.id, title: calendar.title.slice(0, 300) }
        const args = createArgs(draft, chosen.id, timeZone)
        const record = (ids: { eventIdentifier: string | null; calendarItemIdentifier: string; externalIdentifier: string | null }): Promise<void> =>
          deps.events
            ? deps.events
                .add({
                  actionId: ref.actionId,
                  chatId: ref.chatId,
                  calendarId: chosen.id,
                  eventIdentifier: ids.eventIdentifier,
                  calendarItemIdentifier: ids.calendarItemIdentifier,
                  externalIdentifier: ids.externalIdentifier,
                  title: draft.title,
                  start: draft.start,
                  end: draft.end,
                  allDay: draft.allDay,
                  createdAt: new Date(now()).toISOString(),
                })
                .catch(() => deps.log?.('[assistente] evento: o registro do evento não foi gravado'))
            : Promise.resolve()
        const finish = (result: string): Promise<ChatActionResult> =>
          write(ref, (action) => (action.kind === 'evento' ? { ...action, ...draft, calendarId: chosen.id, calendarTitle: chosen.title, status: 'done', result, error: null } : null), undefined, true)
        // Antes de criar (e sobretudo no "Tentar de novo"): o `create` que estourou o prazo ou caiu pode ter gravado no
        // EventKit. O mesmo título, início e fim na agenda escolhida já é este evento: registra e não cria outro.
        const found = await deps.calendar
          .find({ uid: `lap-assistente:${ref.chatId}:${ref.actionId}`, title: args.title, start: args.start, end: args.end, allDay: args.allDay })
          .catch(() => null)
        if (!found) return failed(eventErrorText({ code: 'unavailable', reason: 'exited' }), chosen)
        if (!found.ok) {
          deps.log?.(`[assistente] evento, procurar: ${found.error.code}/${found.error.reason}`)
          return failed(eventErrorText(found.error), chosen)
        }
        const already = found.value.matches.find(
          (item) => item.calendarId === chosen.id && item.allDay === args.allDay && item.title.trim() === args.title.trim() && normalizeWhen(item.start) === args.start && normalizeWhen(item.end) === args.end,
        )
        if (already) {
          await record(already)
          return await finish(eventAlreadyText(draft, chosen.title, timeZone))
        }
        const created = await deps.calendar.create(args).catch(() => null)
        if (!created) return failed(eventErrorText({ code: 'unavailable', reason: 'exited' }), chosen)
        if (!created.ok) deps.log?.(`[assistente] evento: ${created.error.code}/${created.error.reason}`)
        // O helper gravou e falhou depois (60): o evento está na agenda, então o cartão fica feito e não cria outro.
        const ids = created.ok ? created.value.event : created.error.saved
        if (!ids) return failed(created.ok ? NO_CALENDAR_TEXT : eventErrorText(created.error), chosen)
        await record(ids)
        return await finish(eventCreatedText(draft, chosen.title, timeZone))
      } finally {
        busy.delete(key)
      }
    },

    async reminderChange(request) {
      const parsed = reminderChangeRequestSchema.safeParse(request)
      if (!parsed.success) return { ok: false, error: 'invalid' }
      const ref = parsed.data
      const key = keyOf(ref)
      if (busy.has(key)) return { ok: false, error: 'done' }
      busy.add(key)
      try {
        const current = actionIn(await deps.store.get(ref.chatId), ref)
        const kind = parsed.data.op === 'update' ? 'lembrete-editar' : 'lembrete-apagar'
        if (!current || current.kind !== kind) return { ok: false, error: 'missing' }
        if (current.status !== 'proposed') return { ok: false, error: 'done' }
        if (!deps.tarefas) return { ok: false, error: 'invalid' }
        const tarefas = deps.tarefas
        const timeZone = deps.timeZone()
        // Contrato 127 (R13): a tarefa foi concluída ou apagada entre a proposta e o clique: o cartão fica assim.
        const gone = (): Promise<ChatActionResult> =>
          write(ref, (action) => (action.kind === 'lembrete-editar' || action.kind === 'lembrete-apagar' ? { ...action, status: 'failed', result: null, error: REMINDER_GONE_TEXT } : null))
        const tarefa = (await tarefas.todas()).find((item) => item.id === current.taskId && comLembrete(item))
        if (!tarefa) return await gone()
        if (current.kind === 'lembrete-apagar') {
          const removed = await tarefas.apagar({ id: tarefa.id })
          if (!removed.ok) return removed.erro === 'nao-encontrado' ? await gone() : { ok: false, error: 'invalid' }
          return await write(ref, (action) => (action.kind === 'lembrete-apagar' ? { ...action, status: 'done', result: REMINDER_DELETED_TEXT, error: null } : null))
        }
        if (current.kind !== 'lembrete-editar') return { ok: false, error: 'missing' }
        const at = parsed.data.at ?? current.at ?? undefined
        const text = parsed.data.text ?? current.text ?? undefined
        if (at === undefined && text === undefined) return { ok: false, error: 'invalid' }
        if (at !== undefined && Date.parse(at) <= now()) return { ok: false, error: 'past' }
        const titulo = text === undefined ? undefined : text.replace(/\s+/g, ' ').trim().slice(0, TAREFA_TITULO_MAX).trim()
        if (titulo === '') return { ok: false, error: 'invalid' }
        // D-14: o lembrete novo zera o disparo (o store faz isso quando `lembreteEm` muda).
        const changed = await tarefas.salvar({ id: tarefa.id, ...(at !== undefined ? { lembrete: Date.parse(at) } : {}), ...(titulo !== undefined && titulo !== tarefa.titulo ? { titulo } : {}) })
        if (!changed.ok) return changed.erro === 'nao-encontrado' ? await gone() : { ok: false, error: 'invalid' }
        const savedAt = at === undefined ? current.currentAt : new Date(Date.parse(at)).toISOString()
        const savedText = titulo ?? current.currentText
        return await write(ref, (action) =>
          action.kind === 'lembrete-editar'
            ? { ...action, at: savedAt, text: savedText === action.currentText ? action.text : savedText, status: 'done', result: reminderChangedText(savedAt, timeZone), error: null }
            : null,
        )
      } finally {
        busy.delete(key)
      }
    },

    async instagramDraft(request, onCreated) {
      const parsed = instagramDraftRequestSchema.safeParse(request)
      if (!parsed.success) return { ok: false, error: 'invalid' }
      const ref = parsed.data
      const key = keyOf(ref)
      if (busy.has(key)) return { ok: false, error: 'done' }
      busy.add(key)
      try {
        const current = actionIn(await deps.store.get(ref.chatId), ref)
        if (!current || current.kind !== 'instagram-rascunho') return { ok: false, error: 'missing' }
        if (current.status !== 'proposed') return { ok: false, error: 'done' }
        if (!deps.instagram) return { ok: false, error: 'invalid' }
        // O "Editar" passa pelas mesmas regras da proposta: a legenda dentro dos limites do Instagram e a data no futuro.
        const caption = instagramCaption(parsed.data.caption ?? current.caption)
        const at = parsed.data.at === undefined ? current.at : parsed.data.at
        if (!caption || captionStats(caption).problems.length) return { ok: false, error: 'invalid' }
        if (at !== null && Date.parse(at) <= now()) return { ok: false, error: 'past' }
        const instagram = deps.instagram
        const finish = async (publicationId: string, fields: { caption: string; at: string | null }): Promise<ChatActionResult> => {
          const saved = await write(ref, (action) => (action.kind === 'instagram-rascunho' ? { ...action, ...fields, publicationId, status: 'done', result: INSTAGRAM_DRAFT_CREATED_TEXT } : null))
          if (saved.ok) onCreated?.({ accountId: current.accountId, publicationId })
          return saved
        }
        // O clique anterior criou o rascunho e não chegou a marcar o cartão: marca agora e reabre o mesmo, sem criar outro.
        if (current.publicationId && instagram.exists(current.publicationId)) return await finish(current.publicationId, { caption: current.caption, at: current.at })
        if (!instagram.accounts().some((item) => item.id === current.accountId)) return { ok: false, error: 'missing' }
        // O id do rascunho fica no cartão antes de criar: se a gravação de depois falhar, o próximo clique acha o rascunho.
        const publicationId = current.publicationId ?? randomUUID()
        if (!current.publicationId) {
          const reserved = await write(ref, (action) => (action.kind === 'instagram-rascunho' ? { ...action, publicationId } : null))
          if (!reserved.ok) return reserved
        }
        const created = await instagram.createDraft({ accountId: current.accountId, caption, at, publicationId })
        if (!created.ok) return { ok: false, error: created.error }
        return await finish(created.publicationId, { caption, at })
      } finally {
        busy.delete(key)
      }
    },

    async funil(request) {
      const parsed = funilRequestSchema.safeParse(request)
      if (!parsed.success) return { ok: false, error: 'invalid' }
      const ref = parsed.data
      const key = keyOf(ref)
      if (busy.has(key)) return { ok: false, error: 'done' }
      busy.add(key)
      try {
        const current = actionIn(await deps.store.get(ref.chatId), ref)
        if (!current || !isFunilAction(current)) return { ok: false, error: 'missing' }
        if (current.status !== 'proposed') return { ok: false, error: 'done' }
        if (!deps.funil || (parsed.data.campos && current.kind !== 'oportunidade-criar')) return { ok: false, error: 'invalid' }
        const funil = deps.funil
        const kind = current.kind
        /** O clique que o funil recusou: o cartão fica `failed`, com a frase do funil. */
        const failed = (error: string): Promise<ChatActionResult> =>
          write(ref, (action) => (action.kind === kind ? { ...action, status: 'failed', result: null, error: error.slice(0, CHAT_ACTION_ERROR_MAX) } : null))
        const done = (change: (action: ChatActionFunil) => ChatActionFunil): Promise<ChatActionResult> => write(ref, (action) => (action.kind === kind && isFunilAction(action) ? change(action) : null))
        const refused = (result: FunilActionResult): string | null => (result.ok ? null : result.mensagem)
        const { state } = await funil.view()

        if (current.kind === 'oportunidade-mover') {
          // O funil pode ter mudado entre a proposta e o clique.
          if (!oportunidadeViva(state, current.oportunidadeId)) return await failed(FUNIL_OPORTUNIDADE_NAO_ENCONTRADA)
          const etapa = state.etapas.find((item) => item.id === current.paraEtapaId)
          if (!etapa) return await failed(FUNIL_ETAPA_NAO_ENCONTRADA)
          // Para Perdido, a nota é o motivo da perda; nas outras etapas, uma nota na linha do tempo.
          const perdido = etapa.tipo === 'perdido'
          const moved = await funil.oportunidadeMove({ id: current.oportunidadeId, etapaId: etapa.id, ordem: 0, ...(perdido ? { motivoPerda: current.nota } : {}) })
          const movedError = refused(moved)
          if (movedError) return await failed(movedError)
          if (current.nota && !perdido) {
            const nota = await funil.eventoAdd({ oportunidadeId: current.oportunidadeId, texto: current.nota })
            if (!nota.ok) deps.log?.(`[assistente] funil: a nota da oportunidade movida não foi gravada (${nota.erro})`)
          }
          return await done((action) => ({ ...action, para: etapa.nome, status: 'done', result: funilMovidaText(etapa.nome), error: null }))
        }

        if (current.kind === 'oportunidade-proximo-passo') {
          const oportunidade = oportunidadeViva(state, current.oportunidadeId)
          if (!oportunidade) return await failed(FUNIL_OPORTUNIDADE_NAO_ENCONTRADA)
          // Contrato 127 (R17): ganha ou perdida não recebe tarefa; aberta, o passo vira tarefa pelo funil (124).
          if (state.etapas.find((etapa) => etapa.id === oportunidade.etapaId)?.tipo !== 'aberta') return await failed(OPORTUNIDADE_FECHADA_TEXT)
          const saved = await funil.oportunidadeSave({ oportunidade: { id: oportunidade.id, titulo: oportunidade.titulo, proximoPasso: { texto: current.texto, data: current.data } } })
          const savedError = refused(saved)
          if (savedError) return await failed(savedError)
          // Contrato 127 (R17): o `done` diz o que aconteceu com a tarefa do passo; a que falhou deixa o cartão `failed`.
          const tarefa = saved.ok ? saved.tarefa : undefined
          if (tarefa?.acao === 'falhou') return await failed(tarefa.mensagem)
          const result = tarefa?.acao === 'atualizada' ? tarefaPrazoAtualizadoText(current.texto) : tarefa?.acao === 'existente' ? tarefaJaExistiaText(current.texto) : tarefaCriadaText(current.texto)
          return await done((action) => ({ ...action, status: 'done', result, error: null }))
        }

        if (current.kind === 'contato-criar') {
          const saved = await funil.contatoSave({
            contato: { nome: current.nome, emails: current.email ? [current.email] : [], telefones: current.telefone ? [current.telefone] : [], empresaNome: current.empresa, cargo: current.cargo },
            origem: 'assistente',
          })
          if (!saved.ok) return await failed(saved.mensagem)
          const contatoId = saved.id
          const result = saved.mesclado ? FUNIL_CONTATO_COMPLETADO_TEXT : FUNIL_CONTATO_CRIADO_TEXT
          return await done((action) => (action.kind === 'contato-criar' ? { ...action, contatoId, status: 'done', result, error: null } : action))
        }

        // `oportunidade-criar`: o que o cartão mudou passa pelas mesmas regras da proposta.
        const campos = parsed.data.campos ?? {}
        const draft = criarDraft(
          {
            titulo: campos.titulo ?? current.titulo,
            empresa: campos.empresa === undefined ? current.empresa : campos.empresa,
            contatos: campos.contatos ?? current.contatos,
            etapaId: campos.etapaId ?? current.etapaId,
            valor: campos.valor === undefined ? current.valor : campos.valor,
            previsao: campos.previsao === undefined ? current.previsao : campos.previsao,
            proximoPasso: campos.proximoPasso === undefined ? current.proximoPasso : campos.proximoPasso,
          },
          state,
        )
        if ('error' in draft) return { ok: false, error: 'invalid' }
        // Os contatos com e-mail que ainda não estão no funil entram (ou completam o que já tem o e-mail, R4); os sem
        // e-mail ficam numa nota da oportunidade (R39).
        const contatoIds: string[] = []
        const citados: string[] = []
        for (const contato of draft.contatos) {
          if (contato.contatoId) {
            contatoIds.push(contato.contatoId)
            continue
          }
          if (!contato.email) {
            citados.push(contato.nome)
            continue
          }
          const saved = await funil.contatoSave({ contato: { nome: contato.nome, emails: [contato.email], telefones: [] }, origem: 'assistente' })
          if (!saved.ok) return await failed(saved.mensagem)
          if (saved.id) contatoIds.push(saved.id)
        }
        const created = await funil.oportunidadeSave({
          oportunidade: {
            titulo: draft.titulo,
            empresaNome: draft.empresa,
            contatoIds: [...new Set(contatoIds)],
            etapaId: draft.etapaId,
            valor: draft.valor,
            previsao: draft.previsao,
            proximoPasso: draft.proximoPasso,
            origem: 'assistente',
          },
        })
        if (!created.ok) return await failed(created.mensagem)
        const oportunidadeId = created.id
        if (oportunidadeId && citados.length) {
          const nota = await funil.eventoAdd({ oportunidadeId, texto: funilNotaCitados(citados) })
          if (!nota.ok) deps.log?.(`[assistente] funil: a nota dos citados não foi gravada (${nota.erro})`)
        }
        return await done((action) => (action.kind === 'oportunidade-criar' ? { ...action, ...draft, oportunidadeId, status: 'done', result: FUNIL_OPORTUNIDADE_CRIADA_TEXT, error: null } : action))
      } catch (error) {
        deps.log?.(`[assistente] funil: ${error instanceof Error ? error.message : String(error)}`)
        return { ok: false, error: 'invalid' }
      } finally {
        busy.delete(key)
      }
    },

    async tarefa(request) {
      const parsed = tarefaRequestSchema.safeParse(request)
      if (!parsed.success) return { ok: false, error: 'invalid' }
      const ref = parsed.data
      const key = keyOf(ref)
      if (busy.has(key)) return { ok: false, error: 'done' }
      busy.add(key)
      try {
        const current = actionIn(await deps.store.get(ref.chatId), ref)
        if (!current || !isTarefaAction(current)) return { ok: false, error: 'missing' }
        if (current.status !== 'proposed') return { ok: false, error: 'done' }
        if (!deps.tarefas || (parsed.data.campos && current.kind !== 'tarefa-criar')) return { ok: false, error: 'invalid' }
        const tarefas = deps.tarefas
        const kind = current.kind
        /** O clique que não pode mais valer: o cartão fica `failed`, com a frase. */
        const failed = (error: string): Promise<ChatActionResult> =>
          write(ref, (action) => (action.kind === kind ? { ...action, status: 'failed', result: null, error: error.slice(0, CHAT_ACTION_ERROR_MAX) } : null))

        if (current.kind === 'tarefa-concluir' || current.kind === 'tarefa-adiar') {
          // A tarefa pode ter fechado ou sumido entre a proposta e o clique.
          const aberta = (await tarefas.todas()).find((item) => item.id === current.tarefaId && item.status === 'aberta')
          if (!aberta) return await failed(TAREFA_GONE_TEXT)
          const result = current.kind === 'tarefa-concluir' ? await tarefas.status({ id: aberta.id, status: 'feita' }) : await tarefas.salvar({ id: aberta.id, prazo: current.prazo })
          if (!result.ok) return result.erro === 'nao-encontrado' || result.erro === 'fechada' ? await failed(TAREFA_GONE_TEXT) : { ok: false, error: 'invalid' }
          return await write(ref, (action) =>
            action.kind === 'tarefa-concluir'
              ? { ...action, titulo: aberta.titulo, status: 'done', result: tarefaConcluidaText(aberta.titulo), error: null }
              : action.kind === 'tarefa-adiar'
                ? { ...action, titulo: aberta.titulo, prazoAntes: aberta.prazo, status: 'done', result: tarefaAdiadaText(action.prazo), error: null }
                : null,
          )
        }

        // `tarefa-criar`: o que o "Editar" mudou passa pelas regras do 121 (título de 1 a 200, dia que existe, lembrete no
        // futuro) e a oportunidade e o contato escolhidos têm de existir no funil.
        const campos = parsed.data.campos ?? {}
        const titulo = (campos.titulo ?? current.titulo).replace(/\s+/g, ' ').trim()
        if (!titulo || titulo.length > TAREFA_TITULO_MAX) return { ok: false, error: 'invalid' }
        const prazo = campos.prazo === undefined ? current.prazo : campos.prazo
        if (prazo !== null && !diaValido(prazo)) return { ok: false, error: 'invalid' }
        const lembreteEm = campos.lembreteEm === undefined ? current.lembreteEm : campos.lembreteEm
        if (lembreteEm !== null && lembreteEm <= now()) return { ok: false, error: 'past' }
        if (current.ambiguo?.campo === 'oportunidade' && campos.oportunidadeId === undefined) return await failed(TAREFA_ESCOLHA_OPORTUNIDADE_TEXT)
        if ((current.ambiguo?.campo === 'contato' || current.ambiguoContato) && campos.contatoId === undefined) return await failed(TAREFA_ESCOLHA_CONTATO_TEXT)
        let oportunidade = campos.oportunidadeId === undefined ? current.oportunidade : null
        let contato = campos.contatoId === undefined ? current.contato : null
        if (campos.oportunidadeId || campos.contatoId) {
          const state = (await deps.funil?.view())?.state
          if (!state) return { ok: false, error: 'invalid' }
          if (campos.oportunidadeId) {
            const achada = oportunidadeViva(state, campos.oportunidadeId)
            if (!achada) return { ok: false, error: 'invalid' }
            oportunidade = { id: achada.id, titulo: cardText(achada.titulo, FUNIL_NOME_MAX) }
          }
          if (campos.contatoId) {
            const achado = state.contatos.find((item) => item.id === campos.contatoId && !item.arquivado)
            if (!achado) return { ok: false, error: 'invalid' }
            contato = { id: achado.id, nome: cardText(achado.nome, FUNIL_NOME_MAX) }
          }
        }
        const created = await tarefas.criar({
          titulo,
          prazo,
          lembrete: lembreteEm ?? 'padrao',
          origem: { tipo: 'assistente' },
          vinculos: { oportunidadeId: oportunidade?.id ?? null, contatoIds: contato ? [contato.id] : [] },
        })
        if (!created.ok) return { ok: false, error: tarefaErro(created.erro) }
        const tarefaId = created.id
        return await write(ref, (action) =>
          action.kind === 'tarefa-criar' ? { ...action, titulo, prazo, lembreteEm, oportunidade, contato, ambiguo: null, ambiguoContato: null, tarefaId, status: 'done', result: tarefaCriadaText(titulo), error: null } : null,
        )
      } catch (error) {
        deps.log?.(`[assistente] tarefas: ${error instanceof Error ? error.message : String(error)}`)
        return { ok: false, error: 'invalid' }
      } finally {
        busy.delete(key)
      }
    },

    async triagem(request) {
      const parsed = triagemRequestSchema.safeParse(request)
      if (!parsed.success) return { ok: false, error: 'invalid' }
      const ref = parsed.data
      const key = keyOf(ref)
      // O segundo clique, enquanto o primeiro roda, não cria outro agente.
      if (busy.has(key)) return { ok: false, error: 'done' }
      busy.add(key)
      try {
        const current = actionIn(await deps.store.get(ref.chatId), ref)
        if (!current || !isTriagemAction(current)) return { ok: false, error: 'missing' }
        if (current.status !== 'proposed') return { ok: false, error: 'done' }
        if (!deps.triagem) return { ok: false, error: 'invalid' }
        const triagem = deps.triagem
        const kind = current.kind
        const failed = (error: string): Promise<ChatActionResult> =>
          write(ref, (action) => (action.kind === kind ? { ...action, status: 'failed', result: null, error: error.slice(0, CHAT_ACTION_ERROR_MAX) } : null))

        if (current.kind === 'triagem-etiqueta') {
          // A conversa que não existia quando o cartão nasceu: nada é gravado.
          if (!current.chat) return await failed(TRIAGEM_CONVERSA_NAO_ENCONTRADA_TEXT)
          const patch: EtiquetaPatch = {}
          if (current.pedido.urgente !== null) patch.urgente = current.pedido.urgente
          if (current.pedido.ambito !== null) patch.ambito = current.pedido.ambito === 'nenhum' ? null : current.pedido.ambito
          const saved = await triagem.set(current.chatId, patch)
          if (!saved.ok) return await failed(TRIAGEM_ETIQUETA_FALHOU_TEXT)
          const { etiqueta } = saved
          return await write(ref, (action) =>
            action.kind === 'triagem-etiqueta' ? { ...action, depois: { urgente: etiqueta.urgente, ambito: etiqueta.ambito }, status: 'done', result: triagemEtiquetaText(chipsDe(etiqueta)), error: null } : null,
          )
        }

        // `triagem-agente`: o estado de agora (o agente pode ter sido criado ou apagado depois da proposta).
        let { agent, task } = await triagem.situacao()
        // Contrato 215 (D11): o personagem gravado no "Criar agente" fica no cartão feito.
        let personagemGravado: Pick<ChatActionTriagemAgente, 'personagem' | 'personagemSugerido'> | null = null
        const done = (acao: ChatActionTriagemAgente['acao'], result: string = TRIAGEM_AGENTE_RESULT[acao]): Promise<ChatActionResult> =>
          write(ref, (action) => (action.kind === 'triagem-agente' ? { ...action, ...personagemGravado, acao, status: 'done', result, error: null } : null))
        const { pedido } = current
        if (current.acao === 'pausar' || current.acao === 'retomar') {
          if (!agent || !task) return await failed(TRIAGEM_SEM_AGENTE_TEXT)
          const toggled = await triagem.toggleTask({ id: task.id, enabled: current.acao === 'retomar' })
          if (!toggled) return await failed(TRIAGEM_FALHOU_TEXT)
          if ('ok' in toggled) return await failed(toggled.error)
          // Retomada com a pausa geral dos agendamentos: a tarefa liga, mas o motor segue parado; o cartão diz isso.
          if (current.acao === 'retomar' && (await triagem.situacao()).motivo === 'pausado') return await done('retomar', TRIAGEM_RETOMADO_PAUSADOS_TEXT)
          return await done(current.acao)
        }
        let acao: ChatActionTriagemAgente['acao'] = 'editar'
        if (current.acao === 'criar' && (!agent || !task)) {
          // Contrato 215 (D11): o do pedido quando veio, senão o do cartão, senão o da triagem; `null` = sem personagem. Nas
          // outras ações o personagem do pedido é ignorado.
          const personagem = parsed.data.personagem !== undefined ? parsed.data.personagem : current.personagem !== undefined ? current.personagem : CHARACTER_DEFAULT.triagem
          // O personagem só vale para o agente criado agora; o "Triagem do WhatsApp" reaproveitado pelo nome fica como está.
          const created = await triagem.createFromTemplate(personagem)
          if (!created.ok) return await failed(created.error)
          acao = 'criar'
          ;({ agent, task } = await triagem.situacao())
          // O cartão feito mostra o personagem que o agente tem de fato.
          personagemGravado = personagemDoCartao(current, agent?.character ?? null)
          if (pedido.instrucoes === null && pedido.esperaSeg === null && pedido.grupos === null) return await done(acao)
        }
        if (!agent || !task) return await failed(TRIAGEM_SEM_AGENTE_TEXT)
        // Só os campos pedidos mudam; o resto fica como está agora. Sem mudança nenhuma, o cartão diz isso (nunca "atualizado").
        let mudou = false
        if (pedido.instrucoes !== null && pedido.instrucoes !== agent.instructions) {
          const saved = await triagem.saveAgent(agentInputOf(agent, pedido.instrucoes))
          if (!saved.ok) return await failed(TRIAGEM_FALHOU_TEXT)
          mudou = true
        }
        const atual = task.schedule.kind === 'whatsapp-message' ? task.schedule : null
        if (atual && (pedido.esperaSeg !== null || pedido.grupos !== null)) {
          const schedule = { kind: 'whatsapp-message' as const, esperaSeg: pedido.esperaSeg ?? atual.esperaSeg, grupos: pedido.grupos ?? atual.grupos }
          if (schedule.esperaSeg !== atual.esperaSeg || schedule.grupos !== atual.grupos) {
            const saved = await triagem.saveTask(taskInputOf(task, schedule))
            if (!saved.ok) return await failed(TRIAGEM_FALHOU_TEXT)
            mudou = true
          }
        }
        return await done(acao, acao === 'editar' && !mudou ? TRIAGEM_JA_EXISTIA_TEXT : TRIAGEM_AGENTE_RESULT[acao])
      } catch (error) {
        deps.log?.(`[assistente] triagem: ${error instanceof Error ? error.message : String(error)}`)
        return { ok: false, error: 'invalid' }
      } finally {
        busy.delete(key)
      }
    },

    async board(request) {
      const parsed = boardRequestSchema.safeParse(request)
      if (!parsed.success) return { ok: false, error: 'invalid' }
      const ref = parsed.data
      const key = keyOf(ref)
      // O segundo clique, enquanto o primeiro roda, não grava outro board.
      if (busy.has(key)) return { ok: false, error: 'done' }
      busy.add(key)
      try {
        const current = actionIn(await deps.store.get(ref.chatId), ref)
        if (!current || !isBoardAction(current)) return { ok: false, error: 'missing' }
        if (current.status !== 'proposed') return { ok: false, error: 'done' }
        if (!deps.boards || current.error) return { ok: false, error: 'invalid' }
        const boards = deps.boards
        const kind = current.kind
        const failed = (error: string): Promise<ChatActionResult> =>
          write(ref, (action) => (action.kind === kind ? { ...action, status: 'failed', result: null, error: error.slice(0, CHAT_ACTION_ERROR_MAX) } : null))

        if (current.kind === 'board-criar') {
          const saved = await boards.save({ nome: current.nome, origem: 'assistente', widgets: current.widgets })
          if (!saved.ok) return await failed(saved.mensagem)
          const boardId = saved.id
          return await write(ref, (action) => (action.kind === 'board-criar' ? { ...action, boardId, status: 'done', result: BOARD_CRIADO_TEXT, error: null } : null))
        }

        // `board-editar`: sobre o board de agora (ele pode ter mudado ou sumido depois da proposta).
        const atual = (await boards.list()).boards.find((board) => board.id === current.boardId)
        if (!atual) return await failed(BOARD_SUMIU_TEXT)
        const ids = new Set(atual.widgets.map((widget) => widget.id))
        if ([...current.sai.map((item) => item.id), ...current.substitui.map((item) => item.de)].some((id) => !ids.has(id))) return await failed(BOARD_MUDOU_TEXT)
        const saved = await boards.save({ id: atual.id, nome: current.nomeNovo ?? atual.nome, origem: atual.origem, widgets: aplicarEdicaoDoBoard(atual, current) })
        if (!saved.ok) return await failed(saved.mensagem)
        return await write(ref, (action) => (action.kind === 'board-editar' ? { ...action, status: 'done', result: BOARD_ATUALIZADO_TEXT, error: null } : null))
      } catch (error) {
        deps.log?.(`[assistente] boards: ${error instanceof Error ? error.message : String(error)}`)
        return { ok: false, error: 'invalid' }
      } finally {
        busy.delete(key)
      }
    },

    async atendimento(request) {
      const parsed = atendimentoRequestSchema.safeParse(request)
      if (!parsed.success) return { ok: false, error: 'invalid' }
      const ref = parsed.data
      const key = keyOf(ref)
      if (busy.has(key)) return { ok: false, error: 'done' }
      busy.add(key)
      try {
        const current = actionIn(await deps.store.get(ref.chatId), ref)
        if (!current || !isAtendimentoAction(current)) return { ok: false, error: 'missing' }
        if (!open(current, true)) return { ok: false, error: 'done' }
        if (!deps.atendimento) return { ok: false, error: 'invalid' }
        // D4: o pedido fora da tabela não grava nada (nem muda o cartão).
        const checado = checarPedidoAtendimento(current, parsed.data)
        if (!checado.ok) return { ok: false, error: 'invalid' }
        if (current.kind === 'atendimento-conversa') return await atendimentoConversa(ref, current, checado.grava, parsed.data, deps.atendimento)
        if (current.kind === 'atendimento-agente-editar') return await atendimentoEditar(ref, current, parsed.data.campos, deps.atendimento)
        const atendimento = deps.atendimento
        // O que o cartão mudou passa pelos mesmos limites da proposta.
        const campos = parsed.data.campos ?? {}
        const draft = atendimentoDraft({ nome: campos.nome ?? current.nome, regras: campos.regras ?? current.regras, tom: campos.tom ?? current.tom, nunca: campos.nunca ?? current.nunca, modelo: campos.modelo ?? current.modelo })
        if (!draft) return { ok: false, error: 'invalid' }
        const chat = current.chat
        const grava = checado.grava
        const bind = grava !== null
        // O agente já criado num clique anterior não muda mais pelo cartão: só falta marcar a conversa. Contrato 192: o modo e
        // o "identificar" do clique ficam no cartão.
        // Contrato 215 (D11, N2): o personagem do pedido quando veio, senão o do cartão, senão o padrão; `null` = sem
        // personagem. Só a aparência: nome, regras, tom, modo, "identificar" e aceite seguem o caminho de sempre.
        const personagem = parsed.data.personagem !== undefined ? parsed.data.personagem : current.personagem !== undefined ? current.personagem : CHARACTER_DEFAULT.atendimento
        const fields: Partial<ChatActionAtendimentoCriar> = { ...(current.agentId ? {} : { ...draft, ...personagemDoCartao(current, personagem) }), bind, ...(grava ? { modo: grava.modo, identificar: grava.identificar } : {}) }
        const change = (patch: Partial<ChatActionAtendimentoCriar>): Promise<ChatActionResult> =>
          write(ref, (action) => (action.kind === 'atendimento-agente-criar' ? { ...action, ...fields, ...patch } : null), undefined, true)
        const failed = (error: string, patch: Partial<ChatActionAtendimentoCriar> = {}): Promise<ChatActionResult> => change({ ...patch, status: 'failed', result: null, error: error.slice(0, CHAT_ACTION_ERROR_MAX) })
        // A conversa ganhou um atendimento depois da proposta (e o cartão não avisava): nada é criado neste clique; o cartão
        // ganha o aviso e espera o clique de novo.
        if (bind && chat && !current.avisos.includes('ja-atendida')) {
          const now = await atendimento.state()
          const existing = now.bindings.find((item) => item.chatId === chat.id)
          if (existing && existing.agentId !== current.agentId) {
            const atendidaPor = now.agents.find((item) => item.id === existing.agentId)?.name ?? 'um agente excluído'
            return await write(ref, (action) => (action.kind === 'atendimento-agente-criar' ? { ...action, ...fields, avisos: [...action.avisos, 'ja-atendida'], atendidaPor, status: 'proposed', result: null, error: null } : null), undefined, true)
          }
        }
        let agentId = current.agentId
        if (!agentId) {
          const created = await atendimento.saveAgent({ id: null, name: draft.nome, instructions: draft.regras, tone: draft.tom, never: draft.nunca, model: draft.modelo, character: personagem })
          if (!created.ok) return await failed(atendimentoErrorText(created.error))
          agentId = created.agent.id
          atendimento.saved(created.state)
          // O agente fica no cartão antes de marcar a conversa: o "Tentar de novo" não cria outro.
          if (bind) {
            const reserved = await change({ agentId })
            if (!reserved.ok) return reserved
          }
        }
        let aceiteRiscoEm: string | null = null
        if (grava && chat) {
          // Contrato 192 (D6): o automático registra o aceite pelo mesmo serviço do painel e só então grava o atendimento
          // (o store confere de novo: `risk-required`). A hora do clique fica no cartão.
          if (grava.modo === 'auto') {
            const accepted = await atendimento.acceptRisk()
            if (!accepted.ok) {
              deps.log?.(`[assistente] atendimento: o aceite do risco não foi gravado (${accepted.error})`)
              return await failed(ATENDIMENTO_SALVAR_FALHOU_TEXT, { agentId })
            }
            atendimento.saved(accepted.state)
            aceiteRiscoEm = new Date(now()).toISOString()
          }
          // D3 do 153, R4: o resto, os padrões de um atendimento novo (o store completa).
          const marked = await atendimento.saveBinding({ chatId: chat.id, agentId, enabled: true, mode: grava.modo, identify: grava.identificar })
          if (!marked.ok) {
            deps.log?.(`[assistente] atendimento: a conversa não foi marcada (${marked.error})`)
            // O agente sumiu (excluído no painel): o próximo clique cria de novo, com os campos do cartão.
            if (marked.error === 'agent-not-found') return await failed(atendimentoErrorText(marked.error), { agentId: null })
            if (marked.error === 'risk-required') return await failed(atendimentoErrorText(marked.error), { agentId })
            return await failed(ATENDIMENTO_MARCAR_FALHOU_TEXT, { agentId })
          }
          atendimento.saved(marked.state)
        }
        const result = !bind ? ATENDIMENTO_AGENTE_CRIADO_TEXT : grava?.modo === 'auto' ? ATENDIMENTO_AGENTE_MARCADO_AUTO_TEXT : ATENDIMENTO_AGENTE_MARCADO_TEXT
        return await change({ agentId, bound: bind, aceiteRiscoEm, status: 'done', result, error: null })
      } catch (error) {
        deps.log?.(`[assistente] atendimento: ${error instanceof Error ? error.message : String(error)}`)
        return { ok: false, error: 'invalid' }
      } finally {
        busy.delete(key)
      }
    },

    async pdf(request) {
      const parsed = pdfRequestSchema.safeParse(request)
      if (!parsed.success) return { ok: false, error: 'invalid' }
      const ref = parsed.data
      const key = keyOf(ref)
      // O segundo clique, enquanto o primeiro baixa, não baixa de novo.
      if (busy.has(key)) return { ok: false, error: 'done' }
      busy.add(key)
      try {
        const current = actionIn(await deps.store.get(ref.chatId), ref)
        if (!current || current.kind !== 'pdf-baixar') return { ok: false, error: 'missing' }
        if (!open(current, true)) return { ok: false, error: 'done' }
        if (!deps.pdf) return { ok: false, error: 'invalid' }
        const failed = (error: string): Promise<ChatActionResult> =>
          write(ref, (action) => (action.kind === 'pdf-baixar' ? { ...action, status: 'failed', result: null, error: error.slice(0, CHAT_ACTION_ERROR_MAX) } : null), undefined, true)
        const got = await deps.pdf.download(current.url)
        if (!got.ok) return await failed(PDF_LINK_ERROR_TEXT[got.error])
        const added = await deps.pdf.attach(ref.chatId, got.name, got.bytes, got.site)
        if (!added.ok) return added.error === 'conversa' ? { ok: false, error: 'missing' } : await failed(PDF_LINK_ERROR_TEXT['nao-pdf'])
        const attachment = added.attachment
        return await write(
          ref,
          (action) => (action.kind === 'pdf-baixar' ? { ...action, status: 'done', result: `Anexado: ${attachment.name}`.slice(0, 200), attachment, error: null } : null),
          undefined,
          true,
        )
      } catch (error) {
        // Sem o endereço nem o nome do arquivo.
        deps.log?.(`[assistente] pdf por link: ${error instanceof Error ? error.name : 'erro'}`)
        return { ok: false, error: 'invalid' }
      } finally {
        busy.delete(key)
      }
    },
  }
}
