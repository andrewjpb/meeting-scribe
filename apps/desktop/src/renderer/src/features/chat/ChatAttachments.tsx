import { TriangleAlert, X } from 'lucide-react'
import { attachmentSizeLabel, CHAT_DROP_LABEL, type ChatAttachmentKind, type ChatAttachRefusal } from '@shared/chat-attachments'
import { Icon } from '../../design/Icon'
import { attachmentIcon, refusalText, type PendingAttachment } from './attachmentsInput'

interface AttachmentChipProps {
  name: string
  size: number | null
  kind: ChatAttachmentKind | null
  state: PendingAttachment['state']
  error?: ChatAttachRefusal | undefined
  /** Sem ela, o chip não tem `X` (a mensagem enviada). */
  onRemove?: (() => void) | undefined
  /** O id do chip na faixa (`data-chat-attachment`). */
  id?: string | undefined
}

/**
 * Contrato 197 (mockups 03 e 04): um anexo no padrão do chip do email (fio, fundo rebaixado, 12 px): ícone do tipo, nome
 * truncado, tamanho; "conferindo…" enquanto o main confere; recusado com fio vermelho e o motivo numa segunda linha.
 */
export function AttachmentChip({ name, size, kind, state, error, onRemove, id }: AttachmentChipProps) {
  const refused = state === 'recusado'
  return (
    <li
      data-chat-attachment={id ?? ''}
      data-chat-attachment-state={state}
      className={`flex min-w-0 flex-col gap-0.5 rounded-[var(--radius-control)] border bg-bg-sunken px-2.5 py-1.5 text-12 text-text ${refused ? 'border-rec' : 'border-line'}`}
    >
      <div className="flex min-w-0 items-center gap-2">
        <Icon icon={refused ? TriangleAlert : attachmentIcon(state === 'conferindo' ? null : kind)} size={14} className={`shrink-0 ${refused ? 'text-rec' : 'text-text-muted'}`} />
        <span className="max-w-[220px] truncate" title={name}>
          {name}
        </span>
        {state === 'conferindo' ? (
          <span className="shrink-0 text-text-faint">conferindo…</span>
        ) : (
          size !== null && <span className="shrink-0 tabular text-text-faint">{attachmentSizeLabel(size)}</span>
        )}
        {onRemove && (
          <button
            type="button"
            aria-label={`Tirar o anexo ${name}`}
            onClick={onRemove}
            className="no-drag inline-flex size-4 shrink-0 items-center justify-center text-text-muted hover:text-title"
          >
            <Icon icon={X} size={14} />
          </button>
        )}
      </div>
      {refused && error && <span className="text-rec">{refusalText(error)}</span>}
    </li>
  )
}

/** Contrato 197: a faixa dos anexos da pergunta, acima do campo, com quebra de linha. */
export function AttachmentStrip({ list, onRemove }: { list: readonly PendingAttachment[]; onRemove: (localId: string) => void }) {
  if (!list.length) return null
  return (
    <ul data-chat-attachments aria-label="Anexos da pergunta" className="flex flex-wrap gap-2 px-3 pt-2.5">
      {list.map((item) => (
        <AttachmentChip
          key={item.localId}
          id={item.localId}
          name={item.name}
          size={item.size}
          kind={item.state === 'recusado' ? null : item.kind}
          state={item.state}
          error={item.state === 'recusado' ? item.error : undefined}
          onRemove={() => onRemove(item.localId)}
        />
      ))}
    </ul>
  )
}

/** Contrato 197 (mockup 02): a sobreposição enquanto arquivos são arrastados sobre a conversa. */
export function DropOverlay() {
  return (
    <div
      data-chat-drop
      aria-hidden="true"
      className="pointer-events-none absolute inset-3 z-10 flex items-center justify-center rounded-[var(--radius-panel)] border-2 border-dashed border-accent bg-bg-raised/90 text-15 font-medium text-title"
    >
      {CHAT_DROP_LABEL}
    </div>
  )
}
