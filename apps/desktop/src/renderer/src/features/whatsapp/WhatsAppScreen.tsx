import { Bot, Paperclip, PanelRight, Pause, Play, Plus, Reply, Search, Settings, SmilePlus, Sparkles, TriangleAlert, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type DragEvent, type KeyboardEvent, type RefObject, type UIEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { ROUTE_PATHS, settingsPath, type WhatsAppNavigationState } from '@shared/routes'
import { isGroupChat } from '@shared/atendimento'
import type { Meeting } from '@shared/meetings'
import { contagensAbas, naAba, type Etiqueta, type TriagemAba, type TriagemStatus } from '@shared/triagem'
import {
  WHATSAPP_DRAFT_INSTRUCTION_MAX,
  WHATSAPP_REACTION_EMOJIS,
  WHATSAPP_SEND_TEXT_MAX,
  whatsappRefusalText,
  type WhatsAppChat,
  type WhatsAppMessage,
  type WhatsAppReactionEmoji,
  type WhatsAppReactResult,
  type WhatsAppSearchHit,
} from '@shared/whatsapp'
import { attachErrorText, attachName, WHATSAPP_ATTACH_HEAD, type WhatsAppAttachment, type WhatsAppSendMediaResult } from '@shared/whatsapp-attach'
import { useSettings } from '../../app/settingsStore'
import { Button } from '../../design/Button'
import { Icon } from '../../design/Icon'
import { Note, NOTE_ACTION_CLASS } from '../../design/Note'
import { AtendimentoBadge, AtendimentoChip, useAtendimentoTicker } from '../atendimento/AtendimentoBadge'
import { AtendimentoPanel, useAtendimentoChatLog } from '../atendimento/AtendimentoPanel'
import { AtendimentoProposal } from '../atendimento/AtendimentoProposal'
import { useAtendimento } from '../atendimento/atendimentoStore'
import { agentMessageIds } from '../atendimento/status'
import { useAutomations } from '../agents/automationsStore'
import { UPDATES_ANCHOR } from '../settings/updatesStore'
import { AttachCard } from './AttachCard'
import { carriesFiles, chooseDropped, DROP_FILES_MAX, previewFor, type AttachPreview } from './attach'
import { Avatar } from './Avatar'
import { DetailsPanel } from './DetailsPanel'
import { EtiquetaBar } from './EtiquetaBar'
import { EtiquetaChips } from './EtiquetaChips'
import { savedFiles, toBlob } from './media'
import { MessageMedia } from './MessageMedia'
import { chatPhone, clockLabel, detailsStartOpen, messageTimeLabel, previewText, startsRun } from './format'
import { createTypingSignal, quotedBlock, quoteFor, reactionToSend, typingLabel, type ReplyQuote, type TypingSignal } from './interactions'
import { visibleMessages, visiblePending, type PendingSend } from './pending'
import { TriagemTabs } from './TriagemTabs'
import { useTriagem } from './triagemStore'
import { centralizarNaLista, irParaMensagem, pedidoDeFocoVigente, useWhatsApp } from './whatsappStore'

const SEND_ERRORS: Record<'click' | 'state' | 'invalid' | 'failed', string> = {
  click: 'A mensagem só sai com o seu clique em "Enviar". Clique de novo.',
  state: 'O WhatsApp não está conectado. Confira em Configurações › Contas.',
  invalid: 'A mensagem está vazia ou passou de 4 096 caracteres.',
  failed: 'O WhatsApp não aceitou a mensagem. Tente de novo.',
}

/** Contrato 39: o envio do anexo. */
const MEDIA_SEND_ERRORS: Record<Extract<WhatsAppSendMediaResult, { ok: false }>['error'], string> = {
  click: 'O arquivo só sai com o seu clique em "Enviar". Clique de novo.',
  state: SEND_ERRORS.state,
  invalid: 'O arquivo não é uma imagem ou um vídeo aceito.',
  'too-big': 'O arquivo passa do limite do WhatsApp (imagem até 16 MB, vídeo até 64 MB).',
  timeout: 'Demorou demais — confira na conversa se chegou antes de tentar de novo.',
  ffmpeg: 'Instale o ffmpeg para enviar vídeos (brew install ffmpeg).',
  failed: 'O WhatsApp não aceitou o arquivo. Tente de novo.',
}

/** Contrato 34: a reação. */
const REACT_ERRORS: Record<Extract<WhatsAppReactResult, { ok: false }>['error'], string> = {
  click: 'A reação só sai com o seu clique. Clique de novo.',
  state: SEND_ERRORS.state,
  invalid: 'Essa reação não está disponível.',
  missing: 'Não dá para reagir a esta mensagem (ela chegou antes desta versão do app).',
  failed: 'O WhatsApp não aceitou a reação. Tente de novo.',
}

const isReactionEmoji = (emoji: string): emoji is WhatsAppReactionEmoji => (WHATSAPP_REACTION_EMOJIS as readonly string[]).includes(emoji)

const DRAFT_ERRORS: Record<'not-found' | 'timeout' | 'failed' | 'agent' | 'chat', string> = {
  'not-found': 'O Claude não foi encontrado neste Mac. Confira em Configurações › Claude.',
  timeout: 'O Claude demorou demais para escrever o rascunho. Tente de novo.',
  failed: 'O Claude não conseguiu escrever o rascunho. Tente de novo.',
  agent: 'O agente do Claude não abriu. Confira em Configurações › Claude.',
  chat: 'A conversa não está mais disponível.',
}

/** Pede a foto da conversa quando o elemento aparece na tela (sem `IntersectionObserver` ou na conversa aberta, logo ao montar). */
function usePhoto(chatId: string, target: RefObject<Element | null>, again = false): string | null | undefined {
  const photo = useWhatsApp((state) => state.photos[chatId])
  useEffect(() => {
    const el = target.current
    // A conversa aberta (`again`) pede de novo a que veio sem foto, uma vez por abertura.
    if (again || !el || typeof IntersectionObserver === 'undefined') {
      useWhatsApp.getState().requestPhoto(chatId, again)
      return
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        useWhatsApp.getState().requestPhoto(chatId)
        observer.disconnect()
      }
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [chatId, target, again])
  return photo
}

/** Uma linha da lista de conversas: foto (ou iniciais), nome, hora, prévia, etiquetas da triagem e não lidas. */
function ChatRow({ chat, etiqueta, active, onOpen }: { chat: WhatsAppChat; etiqueta: Etiqueta | null; active: boolean; onOpen: () => void }) {
  const ref = useRef<HTMLButtonElement | null>(null)
  const photo = usePhoto(chat.id, ref)
  const group = chat.kind === 'group'
  // Contrato 34: "digitando…" no lugar da prévia enquanto a pessoa escreve (o aviso vence sozinho).
  const typing = useWhatsApp((state) => typingLabel(state.typing, chat.id, group, Date.now()))
  return (
    <button
      ref={ref}
      type="button"
      data-whatsapp-chat={chat.id}
      aria-current={active ? 'true' : undefined}
      onClick={onOpen}
      className={`no-drag flex w-full min-w-0 items-center gap-2.5 rounded-[var(--radius-control)] px-2 py-1.5 text-left ${active ? 'bg-bg-sunken' : 'hover:bg-bg-sunken'}`}
    >
      <span className="flex shrink-0" {...(group ? { 'data-whatsapp-group': '', title: 'Grupo' } : {})}>
        <Avatar id={chat.id} name={chat.name} photo={photo} group={group} size={8} />
        {group && <span className="sr-only">Grupo:</span>}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-center gap-2">
          <span className={`min-w-0 flex-1 truncate text-13 ${chat.unread ? 'font-bold text-title' : 'font-medium text-text'}`}>{chat.name}</span>
          <span className={`shrink-0 text-12 tabular ${chat.unread ? 'text-accent' : 'text-text-faint'}`}>{chat.lastMessage ? messageTimeLabel(chat.lastMessage.at) : ''}</span>
        </span>
        <span className="flex items-center gap-2">
          {typing ? (
            <span data-wa-typing className="min-w-0 flex-1 truncate text-12 text-accent">
              {typing}
            </span>
          ) : (
            <span className="min-w-0 flex-1 truncate text-12 text-text-muted">{previewText(chat.lastMessage)}</span>
          )}
          {/* Contrato 162: as etiquetas da triagem, na linha da prévia (o nome não perde espaço). */}
          <EtiquetaChips etiqueta={etiqueta} />
          {/* Contrato 143: a etiqueta do atendimento ligado, sem empurrar a hora nem as não lidas. */}
          <AtendimentoChip chatId={chat.id} />
          {chat.unread > 0 && (
            <span data-whatsapp-unread className="shrink-0 rounded-[var(--radius-control)] bg-accent px-1.5 text-12 font-medium text-on-accent tabular">
              {chat.unread}
            </span>
          )}
        </span>
      </span>
    </button>
  )
}

interface MessageItemProps {
  message: WhatsAppMessage
  first: boolean
  group: boolean
  photo: string | null | undefined
  swapped: boolean
  /** Contrato 34: a mensagem citada carregada na tela (para o autor e o rolar até ela). */
  loaded: readonly WhatsAppMessage[] | undefined
  /** O seletor dos 6 emojis está aberto neste balão. */
  picking: boolean
  onReply: (message: WhatsAppMessage) => void
  onPick: (messageId: string | null) => void
  onReact: (message: WhatsAppMessage, emoji: WhatsAppReactionEmoji) => void
  onQuote: (messageId: string) => void
  /** Contrato 143: a mensagem minha que o agente de atendimento enviou leva o nome dele junto da hora. */
  agentName?: string | undefined
  /** Contrato 230: a mensagem pedida pela navegação, realçada por 3 s (uma faixa atrás do balão, em `base.css`). */
  realce: boolean
}

const ACTION_BUTTON_CLASS =
  'no-drag inline-flex size-7 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-text-muted transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out)] hover:bg-bg-sunken hover:text-title'

/** Contrato 34: "Responder" e "Reagir", à vista ao passar o mouse (ou com o foco) no balão. */
function MessageActions({ message, picking, onReply, onPick }: Pick<MessageItemProps, 'message' | 'picking' | 'onReply' | 'onPick'>) {
  return (
    <span className={`flex shrink-0 items-center gap-0.5 self-center transition-opacity duration-[var(--duration-fast)] ${picking ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'}`}>
      <button type="button" data-wa-reply={message.id} aria-label="Responder" title="Responder" onClick={() => onReply(message)} className={ACTION_BUTTON_CLASS}>
        <Icon icon={Reply} size={16} />
      </button>
      <button type="button" data-wa-react-open={message.id} aria-label="Reagir" title="Reagir" aria-expanded={picking} onClick={() => onPick(picking ? null : message.id)} className={ACTION_BUTTON_CLASS}>
        <Icon icon={SmilePlus} size={16} />
      </button>
    </span>
  )
}

/**
 * Uma mensagem: o texto sempre como texto e a mídia como metadado (ícone do tipo, nome e tamanho) ou, no contrato 37,
 * o "Baixar" que a mostra no balão (`MessageMedia`), só no clique. As suas à
 * direita, em azul; as dos outros à esquerda, com a foto (ou as iniciais) e, num grupo, o autor, só na primeira de
 * uma sequência do mesmo autor. Contrato 34: a citação em cima do texto (clicar rola até a citada, se carregada), as
 * reações embaixo do balão e, no hover, "Responder" e "Reagir" (os 6 emojis fixos; tocar na sua de novo tira).
 */
function MessageItem({ message, first, group, photo, swapped, loaded, picking, onReply, onPick, onReact, onQuote, agentName, realce }: MessageItemProps) {
  const mine = message.fromMe
  const author = mine ? 'Você' : message.author
  const quote = quotedBlock(message, loaded)
  const reactions = message.reactions ?? []
  return (
    <li
      data-whatsapp-message={message.id}
      data-from-me={mine ? 'true' : 'false'}
      {...(realce ? { 'data-whatsapp-message-foco': '' } : {})}
      className={`group flex items-end gap-2 ${mine ? 'justify-end' : 'justify-start'} ${first ? 'mt-3 first:mt-0' : 'mt-1'}`}
    >
      {!mine && (
        <span className="flex size-8 shrink-0" aria-hidden={first ? undefined : 'true'}>
          {first && <Avatar id={group ? `${message.chatId}:${message.author}` : message.chatId} name={message.author} photo={group ? null : photo} />}
        </span>
      )}
      {mine && <MessageActions message={message} picking={picking} onReply={onReply} onPick={onPick} />}
      <div className={`flex max-w-[560px] min-w-0 flex-col gap-1 ${mine ? 'items-end' : 'items-start'}`}>
        <div data-wa-bubble className={`flex max-w-full min-w-0 flex-col gap-1 rounded-[var(--radius-panel)] px-3 py-1.5 text-14 whitespace-pre-wrap select-text ${mine ? 'bg-accent text-on-accent' : 'border border-line bg-bg-raised text-text'}`}>
          {group && !mine && first ? <span className="text-12 font-bold text-accent">{author}</span> : <span className="sr-only">{author}: </span>}
          {quote && (
            <button
              type="button"
              data-wa-quote={quote.id}
              disabled={!quote.loaded}
              onClick={() => onQuote(quote.id)}
              title={quote.loaded ? 'Ir para a mensagem respondida' : undefined}
              className={`no-drag flex min-w-0 flex-col items-start rounded-[var(--radius-control)] border-l-2 px-2 py-1 text-left whitespace-normal disabled:cursor-default ${mine ? 'border-on-accent/60 bg-on-accent/10' : 'border-accent bg-bg-sunken'}`}
            >
              <span className="sr-only">Respondendo a </span>
              {quote.author && <span className={`text-12 font-bold ${mine ? 'text-on-accent' : 'text-accent'}`}>{quote.author}</span>}
              <span data-wa-quote-text className={`line-clamp-2 text-12 ${mine ? 'opacity-80' : 'text-text-muted'}`}>
                {quote.preview}
              </span>
            </button>
          )}
          {message.media && <MessageMedia message={message} mine={mine} />}
          {/* Contrato 36: entrou no lugar do balão temporário; o texto (o corrigido) troca com um fade curto. */}
          {message.text && (
            <span data-whatsapp-text className={swapped ? 'wa-swap-in' : undefined}>
              {message.text}
            </span>
          )}
          {mine && agentName ? (
            <span data-atendimento-agent-mark className="flex items-center gap-1 self-end text-12 tabular opacity-80">
              <Icon icon={Bot} size={14} className="shrink-0" />
              {agentName} · {clockLabel(message.at)}
            </span>
          ) : (
            <span className={`self-end text-12 tabular ${mine ? 'opacity-80' : 'text-text-faint'}`}>{clockLabel(message.at)}</span>
          )}
        </div>
        {reactions.length > 0 && (
          <ul data-wa-reactions aria-label="Reações" className="flex flex-wrap gap-1">
            {reactions.map((reaction) => {
              const label = `${reaction.emoji} ${reaction.count}${reaction.mine ? ', a sua' : ''}`
              const chipClass = `inline-flex h-6 items-center gap-1 rounded-[var(--radius-control)] border px-1.5 text-12 tabular ${reaction.mine ? 'border-accent bg-bg-sunken font-medium text-title' : 'border-line bg-bg-raised text-text'}`
              // Só os 6 fixos viram botão (tocar de novo tira a sua); os outros que chegam são só texto.
              return (
                <li key={reaction.emoji}>
                  {isReactionEmoji(reaction.emoji) ? (
                    <button
                      type="button"
                      data-wa-reaction={reaction.emoji}
                      data-mine={reaction.mine ? 'true' : 'false'}
                      aria-pressed={reaction.mine}
                      aria-label={label}
                      onClick={() => onReact(message, reaction.emoji as WhatsAppReactionEmoji)}
                      className={`no-drag ${chipClass} hover:bg-bg-sunken`}
                    >
                      <span aria-hidden="true">{reaction.emoji}</span>
                      <span aria-hidden="true">{reaction.count}</span>
                    </button>
                  ) : (
                    <span data-wa-reaction={reaction.emoji} data-mine={reaction.mine ? 'true' : 'false'} aria-label={label} className={chipClass}>
                      <span aria-hidden="true">{reaction.emoji}</span>
                      <span aria-hidden="true">{reaction.count}</span>
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
        )}
        {picking && (
          <div role="group" aria-label="Reagir com" data-wa-react-picker={message.id} className="flex items-center gap-0.5 rounded-[var(--radius-control)] border border-line bg-bg-raised p-1">
            {WHATSAPP_REACTION_EMOJIS.map((emoji) => {
              const isMine = reactions.some((reaction) => reaction.mine && reaction.emoji === emoji)
              return (
                <button
                  key={emoji}
                  type="button"
                  data-wa-react-emoji={emoji}
                  aria-pressed={isMine}
                  aria-label={isMine ? `Tirar a reação ${emoji}` : `Reagir com ${emoji}`}
                  onClick={() => onReact(message, emoji)}
                  className={`no-drag inline-flex size-8 items-center justify-center rounded-[var(--radius-control)] text-15 hover:bg-bg-sunken ${isMine ? 'bg-bg-sunken' : ''}`}
                >
                  {emoji}
                </button>
              )
            })}
          </div>
        )}
      </div>
      {!mine && <MessageActions message={message} picking={picking} onReply={onReply} onPick={onPick} />}
    </li>
  )
}

/**
 * Contrato 36: o balão temporário do envio com "Corrigir ao enviar" ligado. O texto como foi digitado, com um brilho
 * discreto e a linha da IA enquanto ela ajusta; o eco do serviço (com o texto corrigido) entra no lugar dele. Se o eco
 * demorar, o brilho para e a linha diz "Enviada" (o texto continua o digitado: nada é inventado).
 */
function PendingItem({ item }: { item: PendingSend }) {
  const correcting = item.phase === 'correcting'
  return (
    <li data-wa-pending={item.key} data-wa-pending-phase={item.phase} className="mt-3 flex items-end justify-end gap-2 first:mt-0">
      <div className={`flex max-w-[560px] min-w-0 flex-col gap-1 rounded-[var(--radius-panel)] bg-accent px-3 py-1.5 text-14 whitespace-pre-wrap text-on-accent select-text ${correcting ? 'wa-pending-shimmer' : ''}`}>
        <span className="sr-only">Você: </span>
        <span data-wa-pending-text>{item.text}</span>
        <span data-wa-pending-status role="status" className="flex items-center gap-1 self-end text-12 opacity-80">
          <Icon icon={Sparkles} size={14} className="shrink-0" />
          {correcting ? 'A IA está ajustando o texto…' : 'Enviada'}
        </span>
      </div>
    </li>
  )
}

/** O texto que voltou de um envio que falhou, antes do que já estiver no campo (nada se perde). */
function joinRestored(back: string | undefined, current: string): string {
  if (!back) return current
  return current.trim() ? `${back}\n${current}` : back
}

interface ConversationProps {
  chat: WhatsAppChat
  /** Contrato 25: "Abrir no WhatsApp" do cartão do Assistente traz o texto para o campo (nada é enviado). */
  initialText?: string | undefined
  /** Contrato 32: o painel Detalhes está aberto (o botão do cabeçalho o abre e fecha). */
  detailsOpen: boolean
  onDetails: (open: boolean) => void
  /** Contrato 143: o painel Atendimento (só conversa individual); um painel lateral por vez. */
  atendimentoOpen: boolean
  onAtendimento: (open: boolean) => void
  /** Id da mensagem → nome do agente que a enviou (do histórico do atendimento desta conversa). */
  agentNames: ReadonlyMap<string, string>
  /** Contrato 230: a navegação pediu a conversa nesta mensagem (vale só ao montar). */
  focusMessageId?: string | undefined
  /** O pedido foi usado: não volta a valer ao reabrir a conversa. */
  onFocusTaken: () => void
}

/** O botão de painel do cabeçalho ("Atendimento", "Detalhes"). */
const PANEL_BUTTON_CLASS =
  'no-drag inline-flex h-7 shrink-0 items-center gap-1.5 rounded-[var(--radius-control)] border border-line-strong px-2 text-12 font-medium text-title transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out)] hover:bg-bg-sunken'

/** Contrato 34: a linha da mensagem na lista, se ela estiver carregada. */
function messageElement(list: HTMLElement | null, messageId: string): HTMLElement | undefined {
  return [...(list?.querySelectorAll<HTMLElement>('[data-whatsapp-message]') ?? [])].find((el) => el.dataset['whatsappMessage'] === messageId)
}

/** A conversa aberta: mensagens (mais antigas ao rolar para cima), o campo, "Enviar" e "Rascunho com o Claude". */
function Conversation({ chat, initialText, detailsOpen, onDetails, atendimentoOpen, onAtendimento, agentNames, focusMessageId, onFocusTaken }: ConversationProps) {
  const messages = useWhatsApp((state) => state.messages[chat.id])
  const pendingAll = useWhatsApp((state) => state.pending[chat.id])
  const swapped = useWhatsApp((state) => state.swapped)
  const autoCorrect = useSettings((state) => state.settings.whatsappAutoCorrect)
  const typingSignalOn = useSettings((state) => state.settings.whatsappTypingSignal)
  const pending = visiblePending(pendingAll, messages)
  const shown = visibleMessages(messages, pendingAll)
  const header = useRef<HTMLElement | null>(null)
  const photo = usePhoto(chat.id, header, true)
  const group = chat.kind === 'group'
  const individual = !group && !isGroupChat(chat.id)
  const phone = chatPhone(chat)
  // Contrato 34: "digitando…" no cabeçalho, a citação do envio, o seletor de reação aberto e o erro da reação.
  const typing = useWhatsApp((state) => typingLabel(state.typing, chat.id, group, Date.now()))
  const [replyTo, setReplyTo] = useState<ReplyQuote | null>(null)
  const [picking, setPicking] = useState<string | null>(null)
  const [reactError, setReactError] = useState<string | null>(null)
  const composer = useRef<HTMLTextAreaElement | null>(null)
  const typingSignal = useRef<TypingSignal | null>(null)
  // Contrato 36: o envio otimista desta conversa falhou com ela fechada: o texto e o erro voltam ao abrir.
  const [restored] = useState(() => useWhatsApp.getState().restore[chat.id] ?? null)
  const [text, setText] = useState(() => joinRestored(restored?.text, initialText ?? ''))
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(restored?.error ?? null)
  const [draftOpen, setDraftOpen] = useState(false)
  const [instruction, setInstruction] = useState('')
  const [meetingId, setMeetingId] = useState('')
  const [meetings, setMeetings] = useState<Meeting[]>([])
  const [drafting, setDrafting] = useState(false)
  const [draftError, setDraftError] = useState<string | null>(null)
  const list = useRef<HTMLDivElement | null>(null)
  const atBottom = useRef(true)
  const olderFrom = useRef<number | null>(null)
  // Contrato 230: o pedido da navegação (só o da montagem) e a mensagem realçada agora nesta conversa.
  const [focusAsked] = useState(focusMessageId)
  const focusDone = useRef(false)
  const realce = useWhatsApp((state) => (state.foco?.chatId === chat.id ? state.foco.messageId : null))
  const loadedOnce = messages !== undefined
  // Contrato 39: a prévia do anexo (só na memória desta tela), a recusa e a sobreposição "Solte para anexar".
  const [previewState, setPreview] = useState<AttachPreview | null>(null)
  const preview = previewFor(previewState, chat.id)
  const [attachError, setAttachError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const dragDepth = useRef(0)
  // A leitura do arquivo (soltar ou clipe) termina depois: só vira prévia com a conversa ainda aberta e fora de um envio.
  const mounted = useRef(true)
  const sendingNow = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  // Cada conversa monta o seu próprio campo (`key`): trocar de conversa começa tudo do zero.
  useEffect(() => {
    void useWhatsApp.getState().open(chat.id)
  }, [chat.id])

  // Contrato 230: com as mensagens à mão, busca a pedida nas páginas antigas (uma vez só); trocar de conversa ou navegar
  // de novo desmonta esta e tira o realce dela.
  useEffect(() => {
    if (!focusAsked || !loadedOnce || focusDone.current) return
    focusDone.current = true
    onFocusTaken()
    void irParaMensagem(chat.id, focusAsked, () => mounted.current)
  }, [focusAsked, loadedOnce, chat.id, onFocusTaken])
  useEffect(() => () => useWhatsApp.getState().soltarRealce(chat.id), [chat.id])

  // Contrato 175: o que já foi salvo desta conversa (só nome e pasta com `~`), um pedido ao abrir; sem resposta, nada muda.
  useEffect(() => {
    const chatId = chat.id
    void window.__scribeApi.invoke('scribe:whatsapp-files', { chatId }).then(
      (states) => savedFiles.hydrate(chatId, states),
      () => undefined,
    )
  }, [chat.id])

  useEffect(() => {
    if (!draftOpen) return
    void window.__scribeApi.invoke('scribe:meetings-list').then(
      (all) => setMeetings([...all].sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt)).slice(0, 30)),
      () => setMeetings([]),
    )
  }, [draftOpen])

  // Contrato 36: um envio otimista desta conversa falhou com ela aberta: o texto volta ao campo, sem apagar o que a
  // pessoa já tiver escrito depois, e o erro aparece como no envio sem correção.
  useEffect(() => {
    if (restored && useWhatsApp.getState().restore[chat.id] === restored) useWhatsApp.getState().takeRestore(chat.id)
    return useWhatsApp.subscribe((state) => {
      if (!state.restore[chat.id]) return
      const back = state.takeRestore(chat.id)
      if (!back) return
      setText((current) => joinRestored(back.text, current))
      setSendError(back.error)
    })
  }, [restored, chat.id])

  // Contrato 34: o seu "digitando…" só existe com o interruptor ligado; trocar de conversa, sair ou desligar manda "parou".
  useEffect(() => {
    if (!typingSignalOn) return
    const chatId = chat.id
    const signal = createTypingSignal({
      send: (state) => {
        void window.__scribeApi.invoke('scribe:whatsapp-typing', { chatId, state }).catch(() => false)
      },
    })
    typingSignal.current = signal
    return () => {
      signal.stop()
      if (typingSignal.current === signal) typingSignal.current = null
    }
  }, [typingSignalOn, chat.id])

  // Contrato 34: Esc fecha o seletor de reação aberto (antes de qualquer outra coisa).
  useEffect(() => {
    if (!picking) return
    const onKey = (event: globalThis.KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      event.preventDefault()
      setPicking(null)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [picking])

  // Contrato 39: o object URL da miniatura sai junto com a prévia (descartada, enviada ou a conversa fechada).
  useEffect(() => {
    if (!previewState) return
    return () => URL.revokeObjectURL(previewState.url)
  }, [previewState])

  // Esc descarta a prévia (a sobreposição da imagem do contrato 37, aberta por cima, fecha antes).
  useEffect(() => {
    if (!previewState || sending) return
    const onKey = (event: globalThis.KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      setPreview(null)
      setAttachError(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [previewState, sending])

  // Fim da lista ao abrir e a cada mensagem nova (se a pessoa já estava no fim); mais antigas mantêm a posição.
  useLayoutEffect(() => {
    const el = list.current
    if (!el) return
    if (olderFrom.current !== null) {
      el.scrollTop = el.scrollHeight - olderFrom.current
      olderFrom.current = null
    } else if (atBottom.current) el.scrollTop = el.scrollHeight
  }, [messages, pendingAll])

  // Contrato 230: a mensagem realçada (já na lista) fica à vista; depois, a conversa não volta sozinha para ela. Contrato
  // 243: rola só a lista (o `scrollIntoView` levava a janela inteira junto).
  useLayoutEffect(() => {
    const el = list.current
    if (!realce || !el) return
    const target = messageElement(el, realce)
    if (!target) return
    atBottom.current = false
    centralizarNaLista(el, target)
  }, [realce])

  const onScroll = (event: UIEvent<HTMLDivElement>): void => {
    const el = event.currentTarget
    atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40
    if (el.scrollTop < 40 && olderFrom.current === null && messages?.length) {
      olderFrom.current = el.scrollHeight - el.scrollTop
      void useWhatsApp
        .getState()
        .loadOlder(chat.id)
        .finally(() => {
          // Nada novo chegou: a posição fica como está.
          if (olderFrom.current !== null && list.current && list.current.scrollHeight - list.current.scrollTop === olderFrom.current) olderFrom.current = null
        })
    }
  }

  /** Contrato 39: o arquivo aceito vira a prévia; nada é enviado. Conversa fechada ou envio em curso: descarta. */
  const showAttachment = (attachment: WhatsAppAttachment): void => {
    if (!mounted.current || sendingNow.current) return
    setAttachError(null)
    setSendError(null)
    setPreview({ ...attachment, chatId: chat.id, url: URL.createObjectURL(toBlob(attachment.bytes, attachment.mime)) })
  }

  /** Soltar: o primeiro arquivo aceito pelos primeiros bytes (a extensão e o tipo do navegador não contam). */
  const attachFiles = async (files: File[]): Promise<void> => {
    const heads = await Promise.all(files.map(async (file) => ({ size: file.size, head: new Uint8Array(await file.slice(0, WHATSAPP_ATTACH_HEAD).arrayBuffer()) })))
    const choice = chooseDropped(heads)
    if (!choice || !mounted.current) return
    if (!choice.ok) {
      setAttachError(attachErrorText(choice.error, choice.kind))
      return
    }
    const file = files[choice.index]
    if (!file) return
    showAttachment({ name: attachName(file.name), mime: choice.mime, kind: choice.kind, bytes: new Uint8Array(await file.arrayBuffer()) })
  }

  const onDragEnter = (event: DragEvent<HTMLElement>): void => {
    if (!carriesFiles([...event.dataTransfer.types])) return
    event.preventDefault()
    dragDepth.current += 1
    setDragging(true)
  }
  const onDragOver = (event: DragEvent<HTMLElement>): void => {
    if (!carriesFiles([...event.dataTransfer.types])) return
    event.preventDefault()
    event.dataTransfer.dropEffect = sending ? 'none' : 'copy'
  }
  const onDragLeave = (event: DragEvent<HTMLElement>): void => {
    if (!carriesFiles([...event.dataTransfer.types])) return
    dragDepth.current = Math.max(0, dragDepth.current - 1)
    if (dragDepth.current === 0) setDragging(false)
  }
  const onDrop = (event: DragEvent<HTMLElement>): void => {
    if (!carriesFiles([...event.dataTransfer.types])) return
    event.preventDefault()
    dragDepth.current = 0
    setDragging(false)
    if (sending) return
    const files = [...event.dataTransfer.files].slice(0, DROP_FILES_MAX)
    if (files.length) void attachFiles(files).catch(() => setAttachError(attachErrorText('type')))
  }

  /** O clipe: o seletor do macOS no main, que devolve o arquivo já conferido. */
  const pickAttachment = (): void => {
    if (sending) return
    void window.__scribeApi.invoke('scribe:whatsapp-attach-pick').then(
      (result) => {
        if (!result || !mounted.current || sendingNow.current) return
        if (result.ok) showAttachment(result.attachment)
        else setAttachError(attachErrorText(result.error, result.kind))
      },
      () => {
        if (mounted.current) setAttachError(attachErrorText('type'))
      },
    )
  }

  /**
   * Contrato 39: o anexo sai pelo mesmo caminho do texto (o token do clique no preload, o guarda no main), com a legenda
   * como foi digitada: sem o balão otimista e sem a correção do contrato 35. Falhou, a prévia fica para tentar de novo.
   */
  const sendMedia = (current: AttachPreview): void => {
    const chatId = chat.id
    sendingNow.current = true
    setSending(true)
    setSendError(null)
    void window.__scribeApi.whatsappSendMedia({ chatId, name: current.name, mime: current.mime, bytes: current.bytes, caption: text.trim() ? text : undefined }).then(
      (result) => {
        sendingNow.current = false
        setSending(false)
        if (result.ok) {
          setPreview(null)
          setText('')
          atBottom.current = true
          void useWhatsApp.getState().open(chatId)
        } else setSendError(MEDIA_SEND_ERRORS[result.error])
      },
      () => {
        sendingNow.current = false
        setSending(false)
        setSendError(MEDIA_SEND_ERRORS.failed)
      },
    )
  }

  /** Contrato 34: "Responder" num balão: a citação vai para a barra acima do campo, e o foco para o campo. */
  const startReply = (message: WhatsAppMessage): void => {
    setReplyTo(quoteFor(message))
    setPicking(null)
    composer.current?.focus()
  }

  /**
   * Contrato 34: a citada carregada na tela: rola até ela, direto (a rolagem suave depende de quadros que a janela em
   * segundo plano não pinta, e o que importa é a mensagem ficar à vista).
   */
  const scrollToMessage = (messageId: string): void => {
    const target = messageElement(list.current, messageId)
    if (!target) return
    atBottom.current = false
    target.scrollIntoView({ block: 'center' })
  }

  /**
   * Contrato 34: reagir é envio, só daqui, no clique da pessoa: o preload confere a ativação e gera o token, e o main só
   * envia com ele. Tocar na sua reação de novo tira (vai o emoji vazio).
   */
  const react = (message: WhatsAppMessage, emoji: WhatsAppReactionEmoji): void => {
    const chatId = chat.id
    setPicking(null)
    setReactError(null)
    void window.__scribeApi.whatsappReact({ chatId, messageId: message.id, emoji: reactionToSend(message.reactions, emoji) }).then(
      (result) => {
        if (result.ok) useWhatsApp.getState().setReactions(chatId, message.id, result.reactions)
        else if (mounted.current) setReactError(REACT_ERRORS[result.error])
      },
      () => {
        if (mounted.current) setReactError(REACT_ERRORS.failed)
      },
    )
  }

  /**
   * O envio de verdade: só daqui, no clique (ou ⌘↵) da pessoa. O preload confere a ativação do usuário e o main só
   * envia com o token desse clique (sem diálogo de confirmação desde o contrato 33). Contrato 34: com a barra de
   * citação, o texto sai como resposta (a mídia não: responder com mídia fica de fora).
   */
  const sendNow = (): void => {
    if (preview) {
      if (!sending) sendMedia(preview)
      return
    }
    const body = text
    if (!body.trim() || sending) return
    const replyToId = replyTo?.id
    typingSignal.current?.stop()
    if (autoCorrect) {
      // Contrato 36: com a correção ligada, o campo limpa na hora e o balão temporário entra com o texto digitado
      // enquanto a IA ajusta; o eco do serviço (com o `id` que o envio devolve) troca um pelo outro.
      const chatId = chat.id
      const key = useWhatsApp.getState().startPending(chatId, body)
      setText('')
      setReplyTo(null)
      setSendError(null)
      atBottom.current = true
      void window.__scribeApi.whatsappSend({ chatId, text: body, replyToId }).then(
        (result) => {
          const store = useWhatsApp.getState()
          if (result.ok) {
            store.confirmPending(chatId, key, result.id)
            void store.open(chatId)
          } else store.failPending(chatId, key, SEND_ERRORS[result.error])
        },
        () => useWhatsApp.getState().failPending(chatId, key, SEND_ERRORS.failed),
      )
      return
    }
    setSending(true)
    setSendError(null)
    void window.__scribeApi.whatsappSend({ chatId: chat.id, text: body, replyToId }).then(
      (result) => {
        setSending(false)
        if (result.ok) {
          setText('')
          setReplyTo(null)
          atBottom.current = true
          void useWhatsApp.getState().open(chat.id)
        } else setSendError(SEND_ERRORS[result.error])
      },
      () => {
        setSending(false)
        setSendError(SEND_ERRORS.failed)
      },
    )
  }

  const onKey = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    // Contrato 34: Esc no campo tira a citação (antes de descartar o anexo).
    if (event.key === 'Escape' && replyTo && !preview && !event.defaultPrevented) {
      event.preventDefault()
      setReplyTo(null)
      return
    }
    // Enter só pula linha; ⌘↵ envia.
    if (event.key === 'Enter' && event.metaKey) {
      event.preventDefault()
      sendNow()
    }
  }

  const draft = (): void => {
    if (!instruction.trim() || drafting) return
    setDrafting(true)
    setDraftError(null)
    void window.__scribeApi.invoke('scribe:whatsapp-draft', { chatId: chat.id, instruction: instruction.trim(), meetingId: meetingId || null }).then(
      (result) => {
        setDrafting(false)
        if (result.ok) {
          // O rascunho vai para o campo; quem envia é a pessoa.
          setText(result.text)
          setDraftOpen(false)
          setInstruction('')
        } else setDraftError(DRAFT_ERRORS[result.error])
      },
      () => {
        setDrafting(false)
        setDraftError(DRAFT_ERRORS.failed)
      },
    )
  }

  return (
    <section
      data-whatsapp-conversation={chat.id}
      aria-label={chat.name}
      onDragEnter={onDragEnter}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className="relative flex min-h-0 min-w-0 flex-1 flex-col"
    >
      {dragging && (
        <div data-wa-drop aria-hidden="true" className="pointer-events-none absolute inset-3 z-10 flex items-center justify-center rounded-[var(--radius-panel)] border-2 border-dashed border-accent bg-bg/90 text-15 font-medium text-title">
          Solte para anexar
        </div>
      )}
      <header ref={header} className="flex h-11 shrink-0 items-center gap-2.5 border-b border-line px-5">
        <Avatar id={chat.id} name={chat.name} photo={photo} group={group} size={8} />
        <div className="mr-auto flex max-w-[min(360px,50%)] min-w-0 flex-col">
          <h2 data-whatsapp-chat-title className="truncate text-15 font-bold text-title">
            {chat.name}
          </h2>
          {typing ? (
            <span data-wa-typing role="status" className="truncate text-12 text-accent">
              {typing}
            </span>
          ) : (
            <span data-whatsapp-chat-subtitle className="truncate text-12 text-text-muted tabular">
              {group ? 'grupo' : (phone ?? 'pessoa')}
            </span>
          )}
        </div>
        {individual && <AtendimentoBadge chatId={chat.id} />}
        {individual && (
          <button type="button" data-action="toggle-whatsapp-atendimento" aria-pressed={atendimentoOpen} onClick={() => onAtendimento(!atendimentoOpen)} className={`${PANEL_BUTTON_CLASS} ${atendimentoOpen ? 'bg-bg-sunken' : ''}`}>
            <Icon icon={Bot} size={14} />
            Atendimento
          </button>
        )}
        <button type="button" data-action="toggle-whatsapp-details" aria-pressed={detailsOpen} onClick={() => onDetails(!detailsOpen)} className={`${PANEL_BUTTON_CLASS} ${detailsOpen ? 'bg-bg-sunken' : ''}`}>
          <Icon icon={PanelRight} size={14} />
          Detalhes
        </button>
      </header>
      {/* Contrato 162: a etiqueta da triagem (pessoa ou grupo), à mão, e o "Triar agora". */}
      <EtiquetaBar chatId={chat.id} />
      {/* Contrato 243: `relative` prende na lista os textos só para leitor de tela (absolutos), que esticavam a janela. */}
      <div ref={list} onScroll={onScroll} data-whatsapp-messages className="relative min-h-0 flex-1 overflow-y-auto px-5 py-3">
        {messages === undefined ? (
          <div className="flex flex-col gap-3" aria-hidden="true">
            {[0, 1, 2].map((key) => (
              <div key={key} className="h-10 w-2/3 rounded-[var(--radius-panel)] bg-bg-sunken" />
            ))}
          </div>
        ) : shown?.length || pending.length ? (
          <ol className="flex flex-col">
            {shown?.map((message, index) => (
              <MessageItem
                key={message.id}
                message={message}
                first={startsRun(message, shown[index - 1])}
                group={group}
                photo={photo}
                swapped={swapped[message.id] === true}
                loaded={messages}
                picking={picking === message.id}
                onReply={startReply}
                onPick={setPicking}
                onReact={react}
                onQuote={scrollToMessage}
                agentName={message.fromMe ? agentNames.get(message.id) : undefined}
                realce={realce === message.id}
              />
            ))}
            {pending.map((item) => (
              <PendingItem key={item.key} item={item} />
            ))}
          </ol>
        ) : (
          <p className="text-13 text-text-muted">Nenhuma mensagem guardada nesta conversa ainda.</p>
        )}
      </div>
      <div className="flex shrink-0 flex-col gap-2 border-t border-line px-4 py-3">
        {/* Contrato 143: a proposta do agente de atendimento (modo rascunho), acima de tudo o que é do campo. */}
        {individual && (
          <AtendimentoProposal
            chatId={chat.id}
            onSent={() => {
              atBottom.current = true
              void useWhatsApp.getState().open(chat.id)
            }}
          />
        )}
        {draftOpen && (
          <div data-whatsapp-draft-panel className="flex flex-col gap-2 rounded-[var(--radius-panel)] border border-line bg-bg-sunken p-3">
            <label htmlFor="whatsapp-draft-instruction" className="text-12 font-medium text-text">
              O que o Claude deve escrever?
            </label>
            <input
              id="whatsapp-draft-instruction"
              type="text"
              value={instruction}
              maxLength={WHATSAPP_DRAFT_INSTRUCTION_MAX}
              placeholder="responda confirmando a reunião de sexta"
              autoComplete="off"
              onChange={(event) => setInstruction(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  draft()
                }
              }}
              className="no-drag h-8 rounded-[var(--radius-control)] border border-line-strong bg-bg-raised px-2.5 text-13 text-text select-text placeholder:text-text-faint"
            />
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="whatsapp-draft-meeting" className="text-12 text-text-muted">
                Reunião como contexto
              </label>
              <select
                id="whatsapp-draft-meeting"
                value={meetingId}
                onChange={(event) => setMeetingId(event.target.value)}
                className="no-drag h-8 min-w-0 flex-[1_1_200px] rounded-[var(--radius-control)] border border-line-strong bg-bg-raised px-2 text-12 text-text"
              >
                <option value="">Nenhuma</option>
                {meetings.map((meeting) => (
                  <option key={meeting.id} value={meeting.id}>
                    {meeting.title}
                  </option>
                ))}
              </select>
            </div>
            <p className="text-12 text-text-faint">O Claude só escreve o rascunho no campo. Nada é enviado sem o seu clique.</p>
            <div className="flex flex-wrap gap-2">
              <Button action="whatsapp-draft-run" icon={Sparkles} onClick={draft} disabled={drafting || !instruction.trim()}>
                {drafting ? 'Escrevendo…' : 'Escrever rascunho'}
              </Button>
              <Button action="whatsapp-draft-cancel" variant="secondary" onClick={() => setDraftOpen(false)}>
                Cancelar
              </Button>
            </div>
            {draftError && (
              <p role="alert" data-whatsapp-draft-error className="text-12 text-rec">
                {draftError}
              </p>
            )}
          </div>
        )}
        {preview && (
          <AttachCard
            preview={preview}
            sending={sending}
            onDiscard={() => {
              setPreview(null)
              setAttachError(null)
            }}
          />
        )}
        {attachError && (
          <p role="alert" data-wa-attach-error className="text-12 text-rec">
            {attachError}
          </p>
        )}
        {reactError && (
          <p role="alert" data-wa-react-error className="text-12 text-rec">
            {reactError}
          </p>
        )}
        {/* Contrato 34: a barra de citação: quem mandou e o trecho; o X (ou Esc no campo) tira. */}
        {replyTo && !preview && (
          <div data-wa-reply-bar={replyTo.id} className="flex items-center gap-2 rounded-[var(--radius-control)] border-l-2 border-accent bg-bg-sunken py-1.5 pr-1 pl-3">
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-12 font-bold text-accent">Respondendo a {replyTo.author}</span>
              <span data-wa-reply-bar-text className="truncate text-12 text-text-muted">
                {replyTo.preview}
              </span>
            </span>
            <button
              type="button"
              data-wa-reply-cancel
              aria-label="Não responder a esta mensagem"
              title="Cancelar a resposta (Esc)"
              onClick={() => {
                setReplyTo(null)
                composer.current?.focus()
              }}
              className="no-drag inline-flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-text-muted hover:bg-bg-raised hover:text-title"
            >
              <Icon icon={X} size={16} />
            </button>
          </div>
        )}
        <label htmlFor="whatsapp-composer" className="sr-only">
          {preview ? `Legenda para ${chat.name}` : `Mensagem para ${chat.name}`}
        </label>
        <textarea
          id="whatsapp-composer"
          ref={composer}
          data-whatsapp-composer
          value={text}
          rows={3}
          maxLength={WHATSAPP_SEND_TEXT_MAX}
          placeholder={preview ? 'Legenda (opcional)' : 'Escreva uma mensagem'}
          onChange={(event) => {
            setText(event.target.value)
            // Contrato 34: só a digitação da pessoa (não o rascunho do Claude) vira "digitando…", e só com o interruptor.
            typingSignal.current?.input(event.target.value)
          }}
          onKeyDown={onKey}
          className="no-drag min-h-[72px] resize-none rounded-[var(--radius-control)] border border-line-strong bg-bg-raised px-3 py-2 text-14 text-text select-text placeholder:text-text-faint"
        />
        {sendError && (
          <p role="alert" data-whatsapp-send-error className="text-12 text-rec">
            {sendError}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-wa-attach-pick
              aria-label="Anexar imagem ou vídeo"
              title="Anexar imagem ou vídeo (ou arraste para a conversa)"
              onClick={pickAttachment}
              disabled={sending}
              className="no-drag inline-flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-line-strong bg-bg-raised text-title transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out)] hover:bg-bg-sunken disabled:pointer-events-none disabled:opacity-50"
            >
              <Icon icon={Paperclip} />
            </button>
            <Button action="whatsapp-draft" variant="secondary" icon={Sparkles} onClick={() => setDraftOpen(true)} disabled={draftOpen}>
              Rascunho com o Claude
            </Button>
          </div>
          <div className="flex items-center gap-3" title="Nenhuma mensagem sai sem o seu clique em Enviar.">
            <span className="text-12 text-text-faint">Enter pula linha</span>
            <Button action="whatsapp-send" onClick={sendNow} disabled={(!text.trim() && !preview) || sending} shortcut="⌘↵" ariaShortcut="Meta+Enter">
              {sending && preview ? 'Enviando…' : 'Enviar'}
            </Button>
          </div>
        </div>
      </div>
    </section>
  )
}

/**
 * Contrato 143: abaixo da busca, quantas conversas têm atendimento ligado e "Pausar todos os atendimentos" (um clique,
 * sem confirmação); com a pausa geral, "Todos os atendimentos pausados" e "Retomar atendimentos". Sem nenhum atendimento
 * ligado, nada aparece.
 */
function AtendimentoPauseBar() {
  const enabled = useAtendimento((state) => state.state?.bindings.filter((binding) => binding.enabled).length ?? 0)
  const pausedAll = useAtendimento((state) => state.state?.pausedAll ?? false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  if (enabled === 0) return null
  const toggle = async (): Promise<void> => {
    setBusy(true)
    setFailure(null)
    const result = await useAtendimento
      .getState()
      .pauseAll(!pausedAll)
      .catch(() => ({ ok: false as const, reason: 'Não foi possível salvar.' }))
    setBusy(false)
    if (!result.ok) setFailure(result.reason)
  }
  return (
    <div data-atendimento-pause-bar={pausedAll ? 'paused' : 'on'} className="flex flex-col gap-1 px-2 pb-2">
      <div className="flex items-center gap-2">
        {pausedAll ? (
          <span className="min-w-0 flex-1 truncate rounded-[var(--radius-control)] border border-dashed border-line-strong px-2 py-1 text-12 text-text-muted">Todos os atendimentos pausados</span>
        ) : (
          <span className="min-w-0 flex-1 truncate text-12 text-text-muted tabular">{enabled === 1 ? '1 atendida' : `${enabled} atendidas`}</span>
        )}
        <button
          type="button"
          data-action="atendimento-pause-all"
          aria-pressed={pausedAll}
          disabled={busy}
          onClick={() => void toggle()}
          className={`${PANEL_BUTTON_CLASS} disabled:pointer-events-none disabled:opacity-50`}
        >
          <Icon icon={pausedAll ? Play : Pause} size={14} />
          {pausedAll ? 'Retomar atendimentos' : 'Pausar todos os atendimentos'}
        </button>
      </div>
      {failure && (
        <p role="alert" className="text-12 text-rec">
          {failure}
        </p>
      )}
    </div>
  )
}

/**
 * Contrato 162 (R12): a aba Urgentes, Pessoal ou Profissional sem conversa. Desligada em Configurações > sem agente de
 * triagem ativo > vazia (a ordem do `status.motivo`); ainda sem o status, só a frase. Contrato 171 (C1): a tarefa
 * pausada conta como sem agente ativo, e com a tarefa existente o botão abre Automações em vez de criar outra.
 */
function TriagemVazia({ status }: { status: TriagemStatus | null }) {
  const navigate = useNavigate()
  const [creating, setCreating] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const motivo = status?.motivo === 'desligado' ? 'desligado' : status?.motivo === 'sem-agente' || status?.motivo === 'pausado' ? 'sem-agente' : 'vazio'
  const abrirAutomacoes = (): void => {
    useAutomations.getState().setTab('tarefas')
    void navigate(ROUTE_PATHS.automacoes)
  }
  const criar = (): void => {
    if (creating) return
    setCreating(true)
    setFailure(null)
    void useTriagem
      .getState()
      .createFromTemplate()
      .then(
        (result) => {
          setCreating(false)
          if (!result.ok) {
            setFailure('Não foi possível criar o agente de triagem.')
            return
          }
          abrirAutomacoes()
        },
        () => {
          setCreating(false)
          setFailure('Não foi possível criar o agente de triagem.')
        },
      )
  }
  if (status === null || motivo === 'vazio') {
    return (
      <p data-triagem-vazio="vazio" className="px-2 text-12 text-text-muted">
        Nenhuma conversa aqui.
      </p>
    )
  }
  if (motivo === 'desligado') {
    return (
      <div data-triagem-vazio="desligado" className="flex flex-col items-start gap-3 px-2 pt-1">
        <p className="text-12 text-text-muted">A triagem está desligada em Configurações.</p>
        <Button action="triagem-configuracoes" variant="secondary" icon={Settings} data={{ 'data-triagem-configuracoes': '' }} onClick={() => void navigate(settingsPath('claude'))}>
          Abrir Configurações
        </Button>
      </div>
    )
  }
  return (
    <div data-triagem-vazio="sem-agente" data-triagem-vazio-acao={status.tarefaId ? 'abrir' : 'criar'} className="flex flex-col items-start gap-3 px-2 pt-1">
      <p className="text-12 text-text-muted">Nenhum agente de triagem ativo. Um agente das Automações etiqueta cada conversa que recebe mensagem.</p>
      {status.tarefaId ? (
        <Button action="triagem-abrir-automacoes" variant="secondary" icon={Bot} data={{ 'data-triagem-abrir-automacoes': '' }} onClick={abrirAutomacoes}>
          Abrir Automações
        </Button>
      ) : (
        <Button action="triagem-criar" icon={Plus} data={{ 'data-triagem-criar': '' }} disabled={creating} onClick={criar}>
          Criar agente de triagem
        </Button>
      )}
      {failure && (
        <p role="alert" className="text-12 text-rec">
          {failure}
        </p>
      )}
    </div>
  )
}

/** O painel Detalhes da conversa aberta, com as mensagens carregadas dela. */
function OpenDetails({ chat, onClose }: { chat: WhatsAppChat; onClose: () => void }) {
  const messages = useWhatsApp((state) => state.messages[chat.id])
  return <DetailsPanel chat={chat} messages={messages} onClose={onClose} />
}

/** Contrato 230: a navegação com conversa e mensagem. */
function focusRequest(asked: WhatsAppNavigationState | null): { chatId: string; messageId: string } | null {
  return asked?.chatId && asked.messageId ? { chatId: asked.chatId, messageId: asked.messageId } : null
}

/**
 * Tela "WhatsApp" (contrato 24, CA3; três colunas no contrato 32: conversas, a conversa aberta e os Detalhes): conversas à esquerda (busca, não lidas, grupos marcados) e a conversa aberta.
 * Mensagens novas chegam pelo `/events` do serviço. Só aparece na barra lateral com o serviço instalado.
 */
export function WhatsAppScreen() {
  const status = useWhatsApp((state) => state.status)
  const chats = useWhatsApp((state) => state.chats)
  // Contrato 25: o cartão do Assistente e a notificação de um lembrete abrem uma conversa (com o texto no campo).
  const location = useLocation()
  const asked = (location.state ?? null) as WhatsAppNavigationState | null
  const [selected, setSelected] = useState<string | null>(asked?.chatId ?? null)
  // Já na tela, um pedido novo (outra navegação) troca a conversa aberta.
  const [seenKey, setSeenKey] = useState(location.key)
  // Contrato 162: a aba de triagem pedida na navegação (sem ela, "Todas"); trocar de aba não persiste.
  const [aba, setAba] = useState<TriagemAba>(asked?.aba ?? 'todas')
  // Contrato 193 (D17): "Ajustar no painel da conversa" do Assistente abre a conversa com o painel do atendimento aberto.
  const [atendimentoOpen, setAtendimentoOpen] = useState(asked?.atendimento === true)
  // Contrato 230: a mensagem pedida na navegação, até a conversa usar o pedido (reabrir a conversa não o repete); trocar
  // de conversa antes disso descarta o pedido.
  const [focusAsked, setFocusAsked] = useState(() => focusRequest(asked))
  if (seenKey !== location.key) {
    setSeenKey(location.key)
    setFocusAsked(focusRequest(asked))
    if (asked?.chatId) setSelected(asked.chatId)
    if (asked?.aba) setAba(asked.aba)
    if (asked?.atendimento) setAtendimentoOpen(true)
  } else if (focusAsked && !pedidoDeFocoVigente(focusAsked, selected)) setFocusAsked(null)
  const etiquetas = useTriagem((state) => state.etiquetas)
  const triagemStatus = useTriagem((state) => state.status)
  const [query, setQuery] = useState('')
  // Contrato 33: o painel Detalhes começa aberto com a janela larga (fechado abaixo) e, depois, fica como a pessoa
  // deixou, ao trocar de conversa e ao redimensionar, enquanto a tela está montada.
  const [detailsOpen, setDetailsOpen] = useState(() => asked?.atendimento !== true && detailsStartOpen(window.innerWidth))
  const [hits, setHits] = useState<{ term: string; found: WhatsAppSearchHit[] } | null>(null)
  const connected = status?.state === 'connected'
  // Contrato 256: a versão recusada pelo WhatsApp troca o texto e a ação do aviso.
  const refusal = status ? whatsappRefusalText(status) : null
  // Contrato 143: o painel Atendimento nunca abre sozinho (só pelo botão ou, no 193, pela navegação); abrir um painel
  // lateral fecha o outro.
  if (atendimentoOpen && detailsOpen) setDetailsOpen(false)
  const openDetails = (next: boolean): void => {
    setDetailsOpen(next)
    if (next) setAtendimentoOpen(false)
  }
  const openAtendimento = (next: boolean): void => {
    setAtendimentoOpen(next)
    if (next) setDetailsOpen(false)
  }

  // Contrato 143: os atendimentos ao abrir a tela, e de novo a cada aviso do serviço (a pausa que ele grava na conversa
  // muda o estado, não só o que ele sabe agora); o relógio dos selos anda enquanto a tela está montada.
  useAtendimentoTicker()
  useEffect(() => {
    void useAtendimento.getState().load()
    return window.__scribeApi.on('scribe:atendimento-changed', () => void useAtendimento.getState().load())
  }, [])

  useEffect(() => {
    if (connected) void useWhatsApp.getState().loadChats()
  }, [connected])

  // Busca nas mensagens a partir de 2 letras; o nome filtra a lista na hora.
  const searchTerm = query.trim()
  const searching = searchTerm.length >= 2 && connected
  useEffect(() => {
    if (!searching) return
    const timer = setTimeout(() => {
      void window.__scribeApi.invoke('scribe:whatsapp-search', { term: searchTerm }).then(
        (found) => setHits({ term: searchTerm, found }),
        () => setHits(null),
      )
    }, 250)
    return () => clearTimeout(timer)
  }, [searchTerm, searching])
  const shownHits = searching && hits?.term === searchTerm ? hits.found : null

  // Mensagem nova na conversa aberta não conta como não lida.
  useEffect(() => {
    if (!selected) return
    return window.__scribeApi.on('scribe:whatsapp-message', ({ message }) => {
      if (message.chatId === selected) useWhatsApp.setState((state) => ({ chats: state.chats?.map((chat) => (chat.id === selected ? { ...chat, unread: 0 } : chat)) ?? null }))
    })
  }, [selected])

  // Contrato 40: o main sabe qual conversa está aberta aqui; com a janela em foco, ela não vira notificação.
  const viewing = connected ? selected : null
  useEffect(() => window.__scribeApi.send('scribe:whatsapp-viewing', { chatId: viewing }), [viewing])
  useEffect(() => () => window.__scribeApi.send('scribe:whatsapp-viewing', { chatId: null }), [])

  const term = query.trim().toLocaleLowerCase('pt-BR')
  // Contrato 162: a aba filtra antes da busca; as contagens são sobre todas as conversas.
  const naAbaAtual = (chats ?? []).filter((chat) => naAba(chat, etiquetas[chat.id] ?? null, aba))
  const shown = naAbaAtual.filter((chat) => !term || chat.name.toLocaleLowerCase('pt-BR').includes(term))
  const contagens = contagensAbas(chats ?? [], etiquetas)
  const vazioTriagem = (aba === 'urgentes' || aba === 'pessoal' || aba === 'profissional') && chats !== null && !naAbaAtual.length
  const open = chats?.find((chat) => chat.id === selected) ?? null
  const openIndividual = open !== null && open.kind !== 'group' && !isGroupChat(open.id)
  // Em grupo, o painel Atendimento fecha.
  if (atendimentoOpen && open && !openIndividual) setAtendimentoOpen(false)
  const atendimentoShown = atendimentoOpen && openIndividual
  const hasBinding = useAtendimento((state) => Boolean(open && state.state?.bindings.some((binding) => binding.chatId === open.id)))
  const chatLog = useAtendimentoChatLog(openIndividual ? open.id : null, hasBinding)
  const agents = useAtendimento((state) => state.state?.agents)
  const takeFocus = (): void => setFocusAsked(null)
  const agentNames = new Map([...agentMessageIds(chatLog)].map(([messageId, agentId]) => [messageId, agents?.find((agent) => agent.id === agentId)?.name ?? 'Agente']))

  return (
    // Contrato 33: sem título nem aviso no topo (o aviso do cliente não oficial fica no pareamento); as colunas
    // começam no topo da área.
    <div className="flex min-h-0 flex-1 flex-col">
      {!connected ? (
        <div className="px-8 pt-5 pb-8">
          <Note
            id="whatsapp-not-connected"
            icon={TriangleAlert}
            role="status"
            action={
              refusal === null ? (
                <Link to={settingsPath('contas')} className={NOTE_ACTION_CLASS}>
                  Abrir Contas
                </Link>
              ) : (
                <Link to={settingsPath('geral', UPDATES_ANCHOR)} data-action="whatsapp-open-updates" className={NOTE_ACTION_CLASS}>
                  Abrir Atualizações
                </Link>
              )
            }
          >
            {refusal ?? 'O WhatsApp não está conectado. Ligue o serviço e pareie o celular em Configurações › Contas.'}
          </Note>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1">
          <aside aria-label="Conversas do WhatsApp" className={`flex w-[300px] shrink-0 flex-col border-r border-line ${open && (detailsOpen || atendimentoShown) ? 'max-[1279px]:hidden' : ''}`}>
            <div className="p-2">
              <div className="no-drag flex h-7 items-center gap-2 rounded-[var(--radius-control)] border border-line-strong bg-bg-raised px-2 text-text-faint has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-focus">
                <Icon icon={Search} size={14} />
                <input
                  type="text"
                  data-whatsapp-search
                  value={query}
                  placeholder="Buscar conversas e mensagens"
                  aria-label="Buscar conversas e mensagens"
                  autoComplete="off"
                  spellCheck={false}
                  onChange={(event) => setQuery(event.target.value)}
                  className="min-w-0 flex-1 bg-transparent text-12 text-text select-text placeholder:text-text-faint focus-visible:outline-none"
                />
              </div>
              <div className="mt-2">
                <TriagemTabs value={aba} naoLidas={contagens.naoLidas} urgentes={contagens.urgentes} onChange={setAba} />
              </div>
            </div>
            <AtendimentoPauseBar />
            <div className="relative min-h-0 flex-1 overflow-y-auto px-2 pb-3">
              {chats === null ? (
                <p className="px-2 text-12 text-text-muted">Carregando…</p>
              ) : vazioTriagem ? (
                <TriagemVazia status={triagemStatus} />
              ) : (
                <ul data-whatsapp-chats className="flex flex-col gap-0.5">
                  {shown.map((chat) => (
                    <li key={chat.id}>
                      <ChatRow chat={chat} etiqueta={etiquetas[chat.id] ?? null} active={chat.id === selected} onOpen={() => setSelected(chat.id)} />
                    </li>
                  ))}
                  {!shown.length && <li className="px-2 text-12 text-text-muted">{naAbaAtual.length ? 'Nenhuma conversa com esse nome.' : chats.length ? 'Nenhuma conversa aqui.' : 'Nenhuma conversa ainda.'}</li>}
                </ul>
              )}
              {shownHits && (
                <section aria-label="Mensagens encontradas" className="mt-4 flex flex-col gap-1">
                  <h3 className="label px-2">Mensagens</h3>
                  {shownHits.length ? (
                    <ul data-whatsapp-hits className="flex flex-col gap-0.5">
                      {shownHits.map((hit) => (
                        <li key={`${hit.chatId}:${hit.id}`}>
                          <button type="button" onClick={() => setSelected(hit.chatId)} className="no-drag flex w-full min-w-0 flex-col rounded-[var(--radius-control)] px-2.5 py-1.5 text-left hover:bg-bg-sunken">
                            <span className="truncate text-12 font-medium text-text">
                              {hit.chatName} · {messageTimeLabel(hit.at)}
                            </span>
                            <span className="truncate text-12 text-text-muted">{hit.text}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="px-2 text-12 text-text-muted">Nada encontrado.</p>
                  )}
                </section>
              )}
            </div>
          </aside>
          {open ? (
            <>
              <Conversation
                key={`${open.id}:${location.key}`}
                chat={open}
                initialText={asked?.chatId === open.id ? asked.text : undefined}
                detailsOpen={detailsOpen}
                onDetails={openDetails}
                atendimentoOpen={atendimentoShown}
                onAtendimento={openAtendimento}
                agentNames={agentNames}
                focusMessageId={focusAsked?.chatId === open.id ? focusAsked.messageId : undefined}
                onFocusTaken={takeFocus}
              />
              {detailsOpen && <OpenDetails key={open.id} chat={open} onClose={() => setDetailsOpen(false)} />}
              {atendimentoShown && <AtendimentoPanel chat={open} onClose={() => setAtendimentoOpen(false)} />}
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center p-8">
              <p className="text-13 text-text-muted">Escolha uma conversa.</p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
