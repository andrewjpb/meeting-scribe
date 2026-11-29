// Mídia no balão do WhatsApp (contrato 37): tudo só no clique. Imagem, vídeo e áudio com as chaves do download viram
// o botão "Baixar"; os bytes vêm pelo IPC, viram blob (guardado na sessão) e um object URL que cada elemento revoga ao
// sair da tela. O áudio ganha o player do app e "Transcrever" (o áudio vai só à AssemblyAI, pelo main); a imagem abre
// em tamanho natural numa sobreposição (Esc fecha); o vídeo usa os controles nativos. Mensagem de antes desta versão
// continua como chip. Os bytes são só dado: nunca HTML, nunca script.
// Contrato 175: o documento vira um bloco com "Abrir" e "Salvar…"; a figurinha baixa como a imagem; imagem, vídeo e
// áudio, depois de mostrados, ganham a mesma linha. Os botões só mandam `chatId`/`messageId`: o main baixa, grava e abre;
// daqui só se vê o nome e a pasta com `~` ("Salvo em ~/Downloads" e "Mostrar no Finder").
import { Download, ExternalLink, FileText, Folder, Image as ImageIcon, LoaderCircle, Mic, Pause, Paperclip, Play, Sticker, Video, X, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { mediaLabel, mediaSizeLabel, type WhatsAppFileError, type WhatsAppMedia, type WhatsAppMessage, type WhatsAppMessageType } from '@shared/whatsapp'
import { ActionButton } from '../../design/ActionButton'
import { Icon } from '../../design/Icon'
import {
  canDownload,
  createRequestGate,
  FILE_MISSING_MS,
  FILE_MISSING_TEXT,
  fileErrorText,
  isOpenable,
  knownDuration,
  mediaErrorFinal,
  mediaErrorText,
  mediaKey,
  nextRate,
  objectUrls,
  OLD_MEDIA_TITLE,
  rateLabel,
  savedFiles,
  savedLabel,
  seekRatio,
  sessionBlobs,
  sessionTranscripts,
  supportsDownload,
  timeLabel,
  toBlob,
  TRANSCRIBE_TITLE,
  transcribeErrorText,
} from './media'

const MEDIA_ICONS: Record<WhatsAppMessageType, LucideIcon> = {
  text: Paperclip,
  image: ImageIcon,
  video: Video,
  audio: Mic,
  document: FileText,
  sticker: Sticker,
  other: Paperclip,
}

/** O object URL do blob enquanto o elemento está na tela; revogado quando o último elemento que o usa sai. */
function useObjectUrl(blob: Blob | undefined): string | null {
  const url = blob ? objectUrls.urlFor(blob) : null
  useEffect(() => {
    if (!blob) return
    objectUrls.acquire(blob)
    return () => objectUrls.release(blob)
  }, [blob])
  return url
}

/** Sobreposição simples com a imagem em tamanho natural; Esc, o fundo e o "Fechar" fecham. */
function ImageOverlay({ url, onClose }: { url: string; onClose: () => void }) {
  const close = useRef<HTMLButtonElement | null>(null)
  useEffect(() => {
    close.current?.focus()
    const onKey = (event: globalThis.KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Imagem em tamanho natural"
      data-wa-image-overlay
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
      className="no-drag fixed inset-0 z-[90] flex items-center justify-center overflow-auto bg-[var(--lock-veil)] p-8"
    >
      <button
        ref={close}
        type="button"
        data-action="wa-image-close"
        aria-label="Fechar"
        onClick={onClose}
        className="absolute top-4 right-4 inline-flex size-8 items-center justify-center rounded-[var(--radius-control)] border border-line-strong bg-bg-raised text-title hover:bg-bg-sunken"
      >
        <Icon icon={X} size={16} />
      </button>
      <img src={url} alt="" className="max-w-none rounded-[var(--radius-panel)]" />
    </div>
  )
}

/** Player do áudio: tocar/pausar, a barra (clique ou setas mudam a posição), o tempo e a velocidade. */
function AudioPlayer({ url, seconds, mine }: { url: string; seconds: number | undefined; mine: boolean }) {
  const audio = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState(false)
  const [current, setCurrent] = useState(0)
  const [duration, setDuration] = useState(knownDuration(NaN, seconds))
  const [rate, setRate] = useState(1)
  const progress = duration > 0 ? Math.min(100, (current / duration) * 100) : 0

  const toggle = (): void => {
    const el = audio.current
    if (!el) return
    if (el.paused) void el.play().catch(() => setPlaying(false))
    else el.pause()
  }
  const seekTo = (time: number): void => {
    const el = audio.current
    if (!el || !(duration > 0)) return
    el.currentTime = Math.min(duration, Math.max(0, time))
    setCurrent(el.currentTime)
  }
  const onBar = (event: MouseEvent<HTMLDivElement>): void => {
    const box = event.currentTarget.getBoundingClientRect()
    seekTo(seekRatio(event.clientX, box.left, box.width) * duration)
  }
  const onBarKey = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault()
      seekTo(current + (event.key === 'ArrowRight' ? 5 : -5))
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      seekTo(event.key === 'Home' ? 0 : duration)
    }
  }
  const changeRate = (): void => {
    const next = nextRate(rate)
    setRate(next)
    if (audio.current) audio.current.playbackRate = next
  }
  const control = 'inline-flex shrink-0 items-center justify-center rounded-[var(--radius-control)] text-title hover:bg-bg-sunken'

  return (
    <div data-wa-audio className={`flex w-[300px] max-w-full items-center gap-2 rounded-[var(--radius-control)] px-1.5 py-1 text-text ${mine ? 'bg-bg-raised' : 'bg-bg-sunken'}`}>
      <audio
        ref={audio}
        src={url}
        preload="metadata"
        className="hidden"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onTimeUpdate={(event) => setCurrent(event.currentTarget.currentTime)}
        onLoadedMetadata={(event) => setDuration(knownDuration(event.currentTarget.duration, seconds))}
        onDurationChange={(event) => setDuration(knownDuration(event.currentTarget.duration, seconds))}
      />
      <button type="button" data-wa-audio-toggle aria-label={playing ? 'Pausar' : 'Ouvir'} onClick={toggle} className={`${control} size-7`}>
        <Icon icon={playing ? Pause : Play} size={16} />
      </button>
      <div
        role="slider"
        tabIndex={0}
        data-wa-audio-bar
        aria-label="Posição do áudio"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(current)}
        aria-valuetext={`${timeLabel(current)} de ${timeLabel(duration)}`}
        onClick={onBar}
        onKeyDown={onBarKey}
        className="flex h-6 min-w-0 flex-1 cursor-pointer items-center"
      >
        <div className="relative h-1 w-full overflow-hidden rounded-[var(--radius-control)] bg-line-strong">
          <div data-wa-audio-progress className="absolute inset-y-0 left-0 bg-accent" style={{ width: `${progress}%` }} />
        </div>
      </div>
      <span data-wa-audio-time className="shrink-0 text-12 text-text-muted tabular">
        {timeLabel(current)} / {timeLabel(duration)}
      </span>
      <button type="button" data-wa-audio-rate aria-label={`Velocidade ${rateLabel(rate)}`} onClick={changeRate} className={`${control} h-7 min-w-9 px-1 text-12 font-medium tabular`}>
        {rateLabel(rate)}
      </button>
    </div>
  )
}

/**
 * "Transcrever" e o texto do áudio (o que já foi transcrito aparece sem clicar; o main lê do arquivo dele). Contrato 175:
 * virou hook para o botão ficar na mesma linha do "Abrir" e do "Salvar…".
 */
function useTranscript(chatId: string, messageId: string, enabled: boolean) {
  const key = mediaKey(chatId, messageId)
  const [text, setText] = useState<string | null>(() => sessionTranscripts.get(key) ?? null)
  const [checked, setChecked] = useState(() => sessionTranscripts.has(key))
  const [running, setRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Só lê o que já foi transcrito: nada é baixado nem enviado sem o clique.
  useEffect(() => {
    if (!enabled || sessionTranscripts.has(key)) return
    let alive = true
    void window.__scribeApi.invoke('scribe:whatsapp-transcribe', { chatId, messageId, peek: true }).then(
      (result) => {
        const found = result.ok ? result.text : null
        sessionTranscripts.set(key, found)
        if (!alive) return
        setText(found)
        setChecked(true)
      },
      () => {
        if (alive) setChecked(true)
      },
    )
    return () => {
      alive = false
    }
  }, [enabled, chatId, messageId, key])

  const run = (): void => {
    if (running) return
    setRunning(true)
    setError(null)
    void window.__scribeApi.invoke('scribe:whatsapp-transcribe', { chatId, messageId }).then(
      (result) => {
        setRunning(false)
        if (result.ok) {
          sessionTranscripts.set(key, result.text)
          setText(result.text)
        } else setError(transcribeErrorText(result.error))
      },
      () => {
        setRunning(false)
        setError(transcribeErrorText('failed'))
      },
    )
  }
  return { text, checked, running, error, run }
}

function TranscribeButton({ running, onClick }: { running: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      data-wa-transcribe
      title={TRANSCRIBE_TITLE}
      onClick={onClick}
      disabled={running}
      aria-busy={running || undefined}
      className="no-drag inline-flex h-7 items-center gap-1.5 self-start rounded-[var(--radius-control)] border border-current/30 px-2 text-12 font-medium hover:bg-current/10 disabled:opacity-60"
    >
      {running && <Icon icon={LoaderCircle} size={14} className="animate-spin" />}
      {running ? 'Transcrevendo…' : 'Transcrever'}
    </button>
  )
}

type FileAction = 'open' | 'save' | 'reveal'

/**
 * Contrato 175: um botão de arquivo. No balão recebido (e no bloco do documento) é o `ActionButton`; no enviado, por
 * cima do `--accent`, a mesma medida na cor do texto do balão com a borda a 35%, como o "Transcrever".
 */
function FileButton({
  icon,
  label,
  action,
  hook,
  onClick,
  disabled,
  busy,
  onAccent,
}: {
  icon: LucideIcon
  label: string
  action: string
  hook: `data-${string}`
  onClick: () => void
  disabled: boolean
  busy: boolean
  onAccent: boolean
}) {
  const shown = busy ? 'Baixando…' : label
  if (!onAccent)
    return <ActionButton icon={busy ? LoaderCircle : icon} label={shown} action={action} onClick={onClick} disabled={disabled} data={{ [hook]: '' }} />
  return (
    <button
      type="button"
      data-action={action}
      {...{ [hook]: '' }}
      onClick={onClick}
      disabled={disabled}
      aria-busy={busy || undefined}
      className="no-drag inline-flex h-7 shrink-0 items-center gap-1.5 rounded-[var(--radius-control)] border border-current/35 px-2 text-12 font-medium whitespace-nowrap transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out)] hover:bg-current/10 disabled:pointer-events-none disabled:opacity-50"
    >
      <Icon icon={busy ? LoaderCircle : icon} size={14} className={busy ? 'animate-spin' : undefined} />
      {shown}
    </button>
  )
}

/** O que já foi salvo desta mensagem (a lista do main ao abrir a conversa, ou o "Salvar…" desta sessão). */
function useSavedFile(key: string) {
  const get = useCallback(() => savedFiles.get(key), [key])
  return useSyncExternalStore(savedFiles.subscribe, get, get)
}

/**
 * Contrato 175: "Abrir", "Salvar…" e, depois de salvo, "Salvo em ~/Downloads" e "Mostrar no Finder". Um pedido por
 * vez: o botão clicado mostra "Baixando…" e os outros ficam desabilitados até a resposta.
 */
function useFileActions(chatId: string, messageId: string, onError: (text: string | null) => void) {
  const key = mediaKey(chatId, messageId)
  const saved = useSavedFile(key)
  const [busy, setBusy] = useState<FileAction | null>(null)
  const [missing, setMissing] = useState(false)
  const [gate] = useState(createRequestGate)

  useEffect(() => {
    if (!missing) return
    const timer = setTimeout(() => setMissing(false), FILE_MISSING_MS)
    return () => clearTimeout(timer)
  }, [missing])

  const fail = (error: WhatsAppFileError): void => onError(fileErrorText(error))
  const start = (action: FileAction): boolean => {
    if (!gate.start()) return false
    setBusy(action)
    setMissing(false)
    onError(null)
    return true
  }
  const done = (): void => {
    gate.done()
    setBusy(null)
  }
  const request = { chatId, messageId }

  const open = (): void => {
    if (!start('open')) return
    void window.__scribeApi.invoke('scribe:whatsapp-file-open', request).then(
      (result) => {
        done()
        if (!result.ok) fail(result.error)
      },
      () => {
        done()
        fail('unavailable')
      },
    )
  }
  const save = (): void => {
    if (!start('save')) return
    void window.__scribeApi.invoke('scribe:whatsapp-file-save', request).then(
      (result) => {
        done()
        if (result.ok) savedFiles.put(chatId, messageId, { name: result.name, folderLabel: result.folderLabel, at: Date.now() })
        else fail(result.error)
      },
      () => {
        done()
        fail('unavailable')
      },
    )
  }
  const reveal = (): void => {
    if (!start('reveal')) return
    void window.__scribeApi.invoke('scribe:whatsapp-file-reveal', request).then(
      (result) => {
        done()
        if (result.ok) return
        if (result.error === 'missing') {
          savedFiles.remove(chatId, messageId)
          setMissing(true)
        } else fail(result.error)
      },
      () => {
        done()
        fail('unavailable')
      },
    )
  }
  return { saved, busy, missing, open, save, reveal }
}

/** A linha de ações de arquivo (com o "Transcrever" do áudio antes, quando houver). */
function FileActionsRow({
  files,
  openable,
  onAccent,
  alertClass,
  before,
}: {
  files: ReturnType<typeof useFileActions>
  openable: boolean
  onAccent: boolean
  alertClass: string
  before?: ReactNode
}) {
  const { saved, busy, missing } = files
  const locked = busy !== null
  return (
    <div data-wa-file-actions className="flex flex-wrap items-center gap-1.5">
      {before}
      {openable && (
        <FileButton icon={ExternalLink} label="Abrir" action="wa-file-open" hook="data-wa-open" onClick={files.open} disabled={locked} busy={busy === 'open'} onAccent={onAccent} />
      )}
      {saved ? (
        <>
          <span role="status" data-wa-saved className={`text-12 ${onAccent ? 'opacity-80' : 'text-text-muted'}`}>
            {savedLabel(saved)}
          </span>
          <FileButton icon={Folder} label="Mostrar no Finder" action="wa-file-reveal" hook="data-wa-reveal" onClick={files.reveal} disabled={locked} busy={false} onAccent={onAccent} />
        </>
      ) : (
        <FileButton icon={Download} label="Salvar…" action="wa-file-save" hook="data-wa-save" onClick={files.save} disabled={locked} busy={busy === 'save'} onAccent={onAccent} />
      )}
      {missing && (
        <span role="alert" data-wa-file-missing className={`text-12 ${alertClass}`}>
          {FILE_MISSING_TEXT}
        </span>
      )}
    </div>
  )
}

/** O chip de antes (metadado): as mídias sem as chaves do download (mensagens de antes do contrato 37) e o tipo `other`. */
function MediaChip({ media, mine }: { media: WhatsAppMedia; mine: boolean }) {
  return (
    <span
      data-whatsapp-media
      title={supportsDownload(media) ? OLD_MEDIA_TITLE : undefined}
      className={`flex items-center gap-1.5 rounded-[var(--radius-control)] px-2 py-1 text-13 ${mine ? 'bg-bg-raised text-text' : 'bg-bg-sunken text-text-muted'}`}
    >
      <Icon icon={MEDIA_ICONS[media.kind]} size={14} className="shrink-0" />
      {mediaLabel(media)}
    </span>
  )
}

/** A mídia da mensagem no balão: o chip, o documento, o "Baixar" ou, baixada, a imagem, o vídeo ou o player. */
export function MessageMedia({ message, mine }: { message: WhatsAppMessage; mine: boolean }) {
  const media = message.media
  const key = mediaKey(message.chatId, message.id)
  const [blob, setBlob] = useState<Blob | undefined>(() => sessionBlobs.get(key))
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<{ text: string; final: boolean } | null>(null)
  const [zoomed, setZoomed] = useState(false)
  const url = useObjectUrl(blob)
  const active = Boolean(media && canDownload(media))
  const transcript = useTranscript(message.chatId, message.id, active && media?.kind === 'audio')
  const files = useFileActions(message.chatId, message.id, (text) => setError(text ? { text, final: false } : null))
  if (!media) return null
  if (!canDownload(media)) return <MediaChip media={media} mine={mine} />
  const label = mediaLabel(media)
  const openable = isOpenable(media)
  // No balão enviado o texto é `--on-accent`: o vermelho não aparece nele (como no erro do "Baixar").
  const alertOnBubble = mine ? '' : 'text-rec'
  const errorLine = error && (
    <span role="alert" data-wa-media-error className={`text-12 ${alertOnBubble}`}>
      {error.text}
    </span>
  )

  if (media.kind === 'document') {
    const size = mediaSizeLabel(media.size)
    return (
      <div data-wa-media={media.kind} className="flex flex-col gap-1.5 whitespace-normal">
        <div data-wa-document className={`flex flex-col gap-1.5 rounded-[var(--radius-control)] px-2 py-1.5 text-text ${mine ? 'bg-bg-raised' : 'bg-bg-sunken'}`}>
          <span className="flex min-w-0 items-center gap-1.5 text-13">
            <Icon icon={FileText} size={14} className="shrink-0 text-text-muted" />
            <span data-wa-file-name className="min-w-0 truncate" title={media.name ?? undefined}>
              {media.name || 'documento'}
            </span>
            {size && <span className="shrink-0 text-text-faint">· {size}</span>}
          </span>
          <FileActionsRow files={files} openable={openable} onAccent={false} alertClass="text-rec" />
        </div>
        {errorLine}
      </div>
    )
  }

  const download = (): void => {
    if (loading) return
    setLoading(true)
    setError(null)
    void window.__scribeApi.invoke('scribe:whatsapp-media', { chatId: message.chatId, messageId: message.id }).then(
      (result) => {
        setLoading(false)
        if (result.ok) {
          const made = toBlob(result.bytes, result.mime)
          sessionBlobs.put(key, made)
          setBlob(made)
        } else setError({ text: mediaErrorText(result.error), final: mediaErrorFinal(result.error) })
      },
      () => {
        setLoading(false)
        setError({ text: mediaErrorText('unavailable'), final: false })
      },
    )
  }

  let body
  if (!url) {
    body = (
      <button
        type="button"
        data-wa-download
        onClick={download}
        disabled={loading || error?.final === true}
        aria-busy={loading || undefined}
        aria-label={`Baixar ${label}`}
        title="Baixar e mostrar aqui"
        className={`no-drag flex items-center gap-1.5 self-start rounded-[var(--radius-control)] px-2 py-1 text-left text-13 disabled:opacity-70 ${mine ? 'bg-bg-raised text-text hover:bg-bg-sunken' : 'bg-bg-sunken text-text-muted hover:text-text'}`}
      >
        <Icon icon={loading ? LoaderCircle : Download} size={14} className={`shrink-0 ${loading ? 'animate-spin' : ''}`} />
        <Icon icon={MEDIA_ICONS[media.kind]} size={14} className="shrink-0" />
        <span>{label}</span>
        <span className="font-medium text-accent">{loading ? 'Baixando…' : 'Baixar'}</span>
      </button>
    )
  } else if (media.kind === 'image' || media.kind === 'sticker') {
    const sticker = media.kind === 'sticker'
    body = (
      <>
        <button type="button" data-wa-image-open aria-label="Abrir a imagem em tamanho natural" onClick={() => setZoomed(true)} className="no-drag self-start">
          <img data-wa-image src={url} alt="" className={`${sticker ? 'max-h-[160px] max-w-[160px]' : 'max-h-[320px] max-w-full'} rounded-[var(--radius-panel)] object-contain`} />
        </button>
        {zoomed && <ImageOverlay url={url} onClose={() => setZoomed(false)} />}
      </>
    )
  } else if (media.kind === 'video') {
    body = <video data-wa-video src={url} controls preload="metadata" className="max-h-[320px] max-w-full rounded-[var(--radius-panel)]" />
  } else {
    body = <AudioPlayer url={url} seconds={media.seconds} mine={mine} />
  }

  // O "Transcrever" entra na linha só com o áudio baixado e ainda sem texto (o que já foi transcrito aparece sozinho).
  const audio = media.kind === 'audio'
  const transcribe = audio && transcript.text === null && Boolean(blob) && transcript.checked
  return (
    <div data-wa-media={media.kind} className="flex flex-col gap-1.5">
      {body}
      {url && media.kind !== 'sticker' && (
        <FileActionsRow
          files={files}
          openable={openable}
          onAccent={mine}
          alertClass={alertOnBubble}
          before={transcribe ? <TranscribeButton running={transcript.running} onClick={transcript.run} /> : undefined}
        />
      )}
      {errorLine}
      {audio && transcript.error && (
        <span role="alert" data-wa-transcribe-error className={`text-12 ${alertOnBubble}`}>
          {transcript.error}
        </span>
      )}
      {audio && transcript.text !== null && (
        <p data-wa-transcript className="border-t border-current/20 pt-1.5 text-13 whitespace-pre-wrap select-text">
          {transcript.text || 'Sem fala reconhecida neste áudio.'}
        </p>
      )}
    </div>
  )
}
