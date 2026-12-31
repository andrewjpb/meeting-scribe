// WhatsApp pessoal no app (contrato 24): o que o renderer e o main trocam. O serviço local (`services/
// whatsapp-bridge`, neonize/whatsmeow, cliente NÃO OFICIAL) roda no Mac; o main fala com ele por HTTP em
// 127.0.0.1 com token e o renderer só vê o que está aqui. Nenhuma IA envia mensagem: o envio sai só do clique da
// pessoa em "Enviar", com o token de clique de uso único (`WhatsAppSendRequest.clickToken`).

/** Título e texto da tela de risco, mostrada antes de instalar e antes de cada QR code (CA2). */
export const WHATSAPP_RISK_TITLE = 'Antes de conectar o seu WhatsApp'
export const WHATSAPP_RISK_TEXT =
  'Este recurso usa um cliente não oficial do WhatsApp (neonize/whatsmeow). O WhatsApp pode suspender ou bloquear o seu número, de forma temporária ou definitiva, sem aviso. A LAP não tem como desfazer um bloqueio. Use por sua conta e risco.'
export const WHATSAPP_RISK_CHECKBOX = 'Entendo o risco e quero continuar'
/** Aviso fixo do bloco em Configurações (CA6). A tela "WhatsApp" não repete o aviso desde o contrato 33. */
export const WHATSAPP_FIXED_WARNING = 'Este recurso usa um cliente não oficial do WhatsApp. O WhatsApp pode bloquear o seu número. Use por sua conta e risco.'
export const WHATSAPP_PAIR_HINT = 'Abra o WhatsApp no celular › Aparelhos conectados › Conectar um aparelho'

/** Id de conversa do WhatsApp (`5511…@s.whatsapp.net`, `1203…@g.us`). */
export const WHATSAPP_CHAT_ID_PATTERN = /^[\w.+:-]{1,120}@[\w.-]{1,60}$/

/** Estados do bloco "WhatsApp" (CA2). `pairing`, `connected`, `disconnected` e `banned` vêm do serviço. */
export const WHATSAPP_STATES = ['not-installed', 'installing', 'stopped', 'pairing', 'connected', 'disconnected', 'banned'] as const
export type WhatsAppState = (typeof WHATSAPP_STATES)[number]

/** Estados que o próprio serviço informa em `GET /health`. */
export const WHATSAPP_SERVICE_STATES = ['pairing', 'connected', 'disconnected', 'banned'] as const
export type WhatsAppServiceState = (typeof WHATSAPP_SERVICE_STATES)[number]

/**
 * `python-missing`: não há `python3` no Mac; `python-old`: há, mas é anterior ao 3.12; `install-failed`: o
 * ambiente ou o `pip` falharam; `libmagic`: o neonize não abre sem a `libmagic`; `start-failed`: o serviço não
 * subiu; `service`: o serviço não respondeu; `risk`: ação que exige o aceite do aviso, sem ele; `update-failed`
 * (contrato 255): os componentes não puderam ser refeitos, e os de antes continuam no lugar.
 */
export const WHATSAPP_ERRORS = ['python-missing', 'python-old', 'install-failed', 'libmagic', 'start-failed', 'service', 'risk', 'update-failed'] as const
export type WhatsAppError = (typeof WHATSAPP_ERRORS)[number]

/** Contrato 255: por que o WhatsApp recusou a conexão. `outdated`: a versão do cliente ficou velha. */
export const WHATSAPP_REASONS = ['outdated'] as const
export type WhatsAppReason = (typeof WHATSAPP_REASONS)[number]

export const WHATSAPP_UPDATING_TEXT = 'Atualizando os componentes do WhatsApp…'
export const WHATSAPP_UPDATE_FAILED_TEXT = 'Não foi possível atualizar os componentes do WhatsApp. Verifique a internet e tente de novo.'
export const WHATSAPP_NO_QR_TEXT = 'O QR não chegou. Verifique a internet e tente de novo.'

/** Versão mínima do `python3` do sistema. */
export const WHATSAPP_PYTHON_MIN: readonly [number, number] = [3, 12]

export interface WhatsAppMe {
  name: string
  phone: string
}

export interface WhatsAppStatus {
  state: WhatsAppState
  /** Conectado: nome e número da conta. */
  me: WhatsAppMe | null
  /** "Ligar" ou "Instalar" em andamento; `updating` (contrato 255): os componentes sendo refeitos, antes de ligar. */
  busy: 'installing' | 'updating' | 'starting' | 'stopping' | 'logging-out' | 'removing' | null
  error: WhatsAppError | null
  /** Linha curta do andamento da instalação ("Criando o ambiente…", "Baixando do PyPI…"). */
  progress: string | null
  /** Última aceitação do aviso de risco (ISO 8601). */
  riskAcceptedAt: string | null
  /** Contrato 255: o motivo da recusa do WhatsApp; ausente sem recusa. */
  reason?: WhatsAppReason | undefined
}

export type WhatsAppChatKind = 'person' | 'group'
export type WhatsAppMessageType = 'text' | 'image' | 'video' | 'audio' | 'document' | 'sticker' | 'other'

/** Mídia como metadado (CA3); contrato 37: imagem, vídeo e áudio com `downloadable` baixam só no clique. */
export interface WhatsAppMedia {
  kind: WhatsAppMessageType
  mime: string | null
  size: number | null
  name: string | null
  /** Contrato 37: o serviço guardou as chaves do download (mensagens a partir desta versão). */
  downloadable?: boolean | undefined
  /** Contrato 37: duração do áudio em segundos, quando o WhatsApp informa. */
  seconds?: number | undefined
}

/** Contrato 34: as reações de uma mensagem, juntas por emoji (`mine`: a sua está entre elas). */
export interface WhatsAppReaction {
  emoji: string
  count: number
  mine: boolean
}

export interface WhatsAppMessage {
  id: string
  chatId: string
  author: string
  fromMe: boolean
  /** Milissegundos desde 1970. */
  at: number
  type: WhatsAppMessageType
  text: string
  media: WhatsAppMedia | null
  /** Contrato 34: a mensagem responde outra: o id da citada e um trecho dela (até 120, o texto ou o rótulo da mídia). */
  replyToId?: string | undefined
  replyPreview?: string | undefined
  /** Contrato 34: as reações, quando há. */
  reactions?: WhatsAppReaction[] | undefined
}

export interface WhatsAppChat {
  id: string
  name: string
  kind: WhatsAppChatKind
  unread: number
  lastMessage: WhatsAppMessage | null
  /** Contrato 25: o número de uma conversa `@lid`, quando o serviço sabe (a de `@s.whatsapp.net` sai do id). */
  phone?: string | undefined
}

/** Resultado da busca: a mensagem e o nome da conversa. */
export interface WhatsAppSearchHit extends WhatsAppMessage {
  chatName: string
}

/** `/pair`: o QR em texto (o app desenha) ou o código de pareamento por número. */
export interface WhatsAppPairing {
  state: WhatsAppState
  qr: string | null
  code: string | null
  /** Contrato 255: o motivo da recusa do WhatsApp; ausente sem recusa. */
  reason?: WhatsAppReason | undefined
}

/** Enviar: só com o token de clique (gerado no preload no clique, uso único, 10 s), em todo envio. */
export interface WhatsAppSendRequest {
  chatId: string
  text: string
  clickToken: string
  /** Contrato 34: a resposta cita esta mensagem (a que não está guardada no serviço sai sem citação). */
  replyToId?: string | undefined
}

export type WhatsAppSendResult = { ok: true; id: string } | { ok: false; error: 'click' | 'state' | 'invalid' | 'failed' }

/** Contrato 34: os únicos emojis de reação que o app envia (o vazio tira a sua). */
export const WHATSAPP_REACTION_EMOJIS = ['\u{1F44D}', '\u2764\uFE0F', '\u{1F602}', '\u{1F62E}', '\u{1F622}', '\u{1F64F}'] as const
export type WhatsAppReactionEmoji = (typeof WHATSAPP_REACTION_EMOJIS)[number]

/** Contrato 34: reagir é envio: só com o token de clique, como o texto. `emoji: ''` tira a sua reação. */
export interface WhatsAppReactRequest {
  chatId: string
  messageId: string
  emoji: WhatsAppReactionEmoji | ''
  clickToken: string
}

/** `missing`: a mensagem não está guardada no serviço (ou, num grupo, sem quem mandou). */
export type WhatsAppReactResult = { ok: true; reactions: WhatsAppReaction[] } | { ok: false; error: 'click' | 'state' | 'invalid' | 'missing' | 'failed' }

/** Contrato 34: alguém digitando (ou parou) numa conversa; num grupo, o nome de quem, quando o serviço sabe. */
export interface WhatsAppPresence {
  chatId: string
  state: 'composing' | 'paused'
  author: string | null
}

/** Contrato 34: o "digitando…" some 10 s depois do último aviso (o WhatsApp nem sempre manda o "parou"). */
export const WHATSAPP_TYPING_TTL_MS = 10_000
/** Contrato 34: o "digitando…" da sua conta: "parou" depois de 3 s sem digitar. */
export const WHATSAPP_TYPING_IDLE_MS = 3_000
/** Contrato 34: o trecho da mensagem citada. */
export const WHATSAPP_REPLY_PREVIEW_MAX = 120

/** Validade do token de clique do envio. */
export const WHATSAPP_CLICK_TTL_MS = 10_000
/** Texto de uma mensagem enviada pelo app. */
export const WHATSAPP_SEND_TEXT_MAX = 4096

/** "Rascunho com o Claude": a instrução livre, a conversa e, se escolhida, uma reunião como contexto. */
export interface WhatsAppDraftRequest {
  chatId: string
  instruction: string
  meetingId: string | null
}
export const WHATSAPP_DRAFT_INSTRUCTION_MAX = 1000

export type WhatsAppDraftResult = { ok: true; text: string } | { ok: false; error: 'not-found' | 'timeout' | 'failed' | 'agent' | 'chat' }

/** Conversa ligada a uma reunião (CA5): o grupo do projeto, por exemplo. */
export interface WhatsAppMeetingLink {
  chatId: string
  chatName: string
  /** O resumo e a análise usam as mensagens do dia como material (padrão desligado). */
  useInSummary: boolean
}

/** "Assistente" › "Só estas conversas": até 10 conversas no escopo, últimos N dias, até 2 000 mensagens no total. */
export const WHATSAPP_SCOPE_CHATS_MAX = 10
export const WHATSAPP_EXPORT_MESSAGES_MAX = 2000
export const WHATSAPP_SCOPE_DAYS = [7, 30, 90] as const
export const WHATSAPP_DEFAULT_SCOPE_DAYS = 30
/** Prefixo dos arquivos das conversas na pasta de escopo do chat. */
export const WHATSAPP_EXPORT_PREFIX = 'WhatsApp - '
/** Contrato 25 (CA2): o Assistente lê as conversas com mensagem nos últimos 14 dias, até 40 conversas e 3 000 mensagens. */
export const WHATSAPP_RECENT_DAYS = 14
export const WHATSAPP_RECENT_CHATS_MAX = 40
export const WHATSAPP_RECENT_MESSAGES_MAX = 3000
/** Uma linha por conversa recente, com "pendente de resposta". */
export const WHATSAPP_OVERVIEW_FILE = 'CONVERSAS-WHATSAPP.md'

/** Contrato 37: id de mensagem do WhatsApp (`3EB0…`, `m7` no serviço falso). */
export const WHATSAPP_MESSAGE_ID_PATTERN = /^[A-Za-z0-9_.:+-]{1,200}$/
/** Contrato 37: o maior arquivo que baixa no clique. */
export const WHATSAPP_MEDIA_MAX = 64 * 1024 * 1024
/**
 * Contrato 37: tipos que a tela do WhatsApp baixa no clique. Contrato 174: também o documento e a figurinha (as chaves
 * do download deles existem desde o contrato 148), para Abrir e Salvar.
 */
export const WHATSAPP_DOWNLOADABLE_KINDS = ['image', 'video', 'audio', 'document', 'sticker'] as const satisfies readonly WhatsAppMessageType[]
/**
 * Contrato 149: o que o Assistente pode pedir ao serviço (ver ou transcrever), com a função "A IA pode abrir imagens e
 * transcrever áudios" ligada. Outra lista que a da tela: o botão "Baixar" continua só com imagem, vídeo e áudio.
 */
export const WHATSAPP_ASSISTANT_MEDIA_KINDS = ['image', 'sticker', 'document', 'audio', 'video'] as const satisfies readonly WhatsAppMessageType[]
/** Contrato 37: texto da transcrição guardado (o resto é cortado). */
export const WHATSAPP_TRANSCRIPT_MAX = 20_000

/** Contrato 37: a mídia de uma mensagem pedida no clique. */
export interface WhatsAppMediaRequest {
  chatId: string
  messageId: string
}

/**
 * `too-big`: acima de 64 MB; `gone`: o WhatsApp não tem mais o arquivo; `unavailable`: sem as chaves do download, o
 * serviço parado ou outra falha.
 */
export type WhatsAppMediaError = 'too-big' | 'gone' | 'unavailable'
export type WhatsAppMediaResult = { ok: true; mime: string; bytes: Uint8Array } | { ok: false; error: WhatsAppMediaError }

/**
 * Contrato 174: as extensões que o "Abrir" entrega ao app padrão do Mac (lista fechada). Fora dela (sem extensão,
 * `app`, `pkg`, `dmg`, `sh`, `command`, `py`, `js`, `html`, `svg`, `xml`, `jar`, `exe`…) o arquivo só pode ser salvo. `svg` e
 * `xml` ficam de fora porque abrem no navegador e podem rodar script.
 */
export const WHATSAPP_OPENABLE_EXTENSIONS = [
  'pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'heic', 'heif', 'bmp', 'tif', 'tiff',
  'mp4', 'mov', 'm4v', 'webm', 'mp3', 'm4a', 'aac', 'ogg', 'opus', 'wav', 'flac',
  'docx', 'doc', 'xlsx', 'xls', 'pptx', 'ppt', 'odt', 'ods', 'odp', 'rtf', 'txt', 'csv', 'md', 'json', 'zip',
] as const

/** Contrato 174: o arquivo de uma mensagem para Abrir, Salvar ou Mostrar no Finder. O caminho fica só no main. */
export type WhatsAppFileRequest = WhatsAppMediaRequest

/**
 * Contrato 174: além dos da mídia, `not-openable` (extensão fora da lista do Abrir), `open-failed` (o Mac não abriu),
 * `write-failed` (não gravou), `cancelled` (fechou o diálogo de salvar) e `missing` (o arquivo salvo não existe mais).
 */
export type WhatsAppFileError = WhatsAppMediaError | 'not-openable' | 'open-failed' | 'write-failed' | 'cancelled' | 'missing'
export type WhatsAppFileOpenResult = { ok: true } | { ok: false; error: WhatsAppFileError }
/** `folderLabel`: a pasta onde ficou, com `~` no lugar da pasta pessoal (ex.: `~/Downloads`). */
export type WhatsAppFileSaveResult = { ok: true; name: string; folderLabel: string } | { ok: false; error: WhatsAppFileError }
export type WhatsAppFileRevealResult = { ok: true } | { ok: false; error: WhatsAppFileError }
/** Contrato 174: a mensagem com arquivo salvo que ainda existe no disco (`at` em milissegundos). */
export interface WhatsAppFileState {
  messageId: string
  saved: { name: string; folderLabel: string; at: number }
}

/** Contrato 37: transcrever um áudio; com `peek`, só lê o que já foi transcrito (nada é baixado nem enviado). */
export interface WhatsAppTranscribeRequest extends WhatsAppMediaRequest {
  peek?: boolean | undefined
}

/**
 * Além dos da mídia: `not-cached` (o `peek` sem transcrição guardada), `no-key` (sem a chave da AssemblyAI), `key`
 * (chave recusada), `timeout` (passou de 120 s) e `failed`.
 */
export type WhatsAppTranscribeError = WhatsAppMediaError | 'not-cached' | 'no-key' | 'key' | 'timeout' | 'failed'
export type WhatsAppTranscribeResult = { ok: true; text: string } | { ok: false; error: WhatsAppTranscribeError }

/** Mudança vinda do serviço: estado, mensagem nova (com o nome da conversa). */
export type WhatsAppEvent = { type: 'status'; status: WhatsAppStatus } | { type: 'message'; message: WhatsAppMessage; chatName: string }

/** Tamanho legível da mídia: "120 KB", "1,4 MB". */
export function mediaSizeLabel(size: number | null): string | null {
  if (size === null || !Number.isFinite(size) || size < 0) return null
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`
  return `${(size / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`
}

const MEDIA_LABELS: Record<WhatsAppMessageType, string> = {
  text: 'texto',
  image: 'imagem',
  video: 'vídeo',
  audio: 'áudio',
  document: 'documento',
  sticker: 'figurinha',
  other: 'anexo',
}

/** "imagem · 120 KB" (a tela põe o clipe antes). */
export function mediaLabel(media: WhatsAppMedia): string {
  const size = mediaSizeLabel(media.size)
  const kind = MEDIA_LABELS[media.kind]
  return [media.name ? `${kind} ${media.name}` : kind, size].filter(Boolean).join(' · ')
}

/** Linha do estado no bloco de Configurações (CA2). Diz só o estado: a recusa do WhatsApp é do `whatsappRefusalText`. */
export function whatsappStateLabel(status: Pick<WhatsAppStatus, 'state' | 'me'> & Partial<Pick<WhatsAppStatus, 'busy'>>): string {
  if (status.busy === 'updating') return WHATSAPP_UPDATING_TEXT
  switch (status.state) {
    case 'not-installed':
      return 'Não instalado'
    case 'installing':
      return 'Instalando…'
    case 'stopped':
      return 'Parado'
    case 'pairing':
      return 'Aguardando pareamento'
    case 'connected':
      return status.me ? `Conectado como ${status.me.name || 'você'} (${status.me.phone})` : 'Conectado'
    case 'disconnected':
      return 'Desconectado'
    case 'banned':
      return 'Número bloqueado pelo WhatsApp'
  }
}

/** Contrato 255: a frase da recusa por versão, para o main e o renderer; `null` sem recusa. */
export function whatsappRefusalText(status: Pick<WhatsAppStatus, 'state' | 'reason'>): string | null {
  if (status.reason !== 'outdated') return null
  if (status.state === 'pairing') return 'O WhatsApp recusou esta versão do app. Atualize o LAP Reuniões para parear de novo.'
  if (status.state === 'disconnected') return 'O WhatsApp recusou esta versão do app. Atualize o LAP Reuniões para conectar de novo.'
  return null
}

/** Contrato 255: o estado no contexto do Assistente: o rótulo e, com recusa, a frase dela. */
export function whatsappStateSummary(status: Parameters<typeof whatsappStateLabel>[0] & Pick<WhatsAppStatus, 'reason'>): string {
  const refusal = whatsappRefusalText(status)
  return refusal === null ? whatsappStateLabel(status) : `${whatsappStateLabel(status)}. ${refusal}`
}

/** O serviço está instalado (a tela "WhatsApp" aparece na barra lateral). */
export const whatsappInstalled = (state: WhatsAppState): boolean => state !== 'not-installed' && state !== 'installing'
