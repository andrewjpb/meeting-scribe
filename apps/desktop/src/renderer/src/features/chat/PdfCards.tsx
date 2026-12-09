// Cartão do PDF por link do Assistente (contrato 199, assistente-anexos D12, R17, mockup 07). O endereço veio de material
// (mensagem, email, página, arquivo): o cartão mostra o site e o endereço inteiro, sem encurtar, e só o clique em "Baixar e
// ler" baixa, pelo `scribe:chat-action-pdf` (o main baixa o endereço gravado no cartão, nunca um que venha daqui). Feito, o
// PDF vira anexo da conversa e vale da pergunta seguinte em diante; com falha, a frase e "Tentar de novo".
// O chip do anexo segue as classes do D10 (o do campo é do 197; a unificação fica para o 201).
import { Download, FileDown, FileText, Globe, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import type { ChatActionPdfBaixar, ChatActionRef, ChatActionResult } from '@shared/assistant'
import { attachmentSizeLabel, type ChatAttachmentInfo } from '@shared/chat-attachments'
import { Button } from '../../design/Button'
import { Icon } from '../../design/Icon'
import { CARD, CardError, DismissButton, Outcome } from './ActionCards'
import { useChat } from './chatStore'

const PDF_CARD_ERRORS: Record<string, string> = {
  done: 'Este cartão já foi usado.',
  missing: 'Esta conversa não existe mais.',
  invalid: 'Não foi possível baixar. Tente de novo.',
}

/** "Baixar e ler" e "Tentar de novo": o main baixa e devolve a conversa com o cartão atualizado. */
function usePdfDownload(actionRef: ChatActionRef) {
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const download = async (): Promise<void> => {
    if (busy) return
    setBusy(true)
    setFailure(null)
    let result: ChatActionResult
    try {
      result = await window.__scribeApi.invoke('scribe:chat-action-pdf', { chatId: actionRef.chatId, index: actionRef.index, actionId: actionRef.actionId })
    } catch {
      result = { ok: false, error: 'invalid' }
    }
    setBusy(false)
    if (!result.ok) {
      setFailure(PDF_CARD_ERRORS[result.error] ?? PDF_CARD_ERRORS['invalid'] ?? '')
      return
    }
    const chat = result.chat
    // Como os outros cartões: a conversa devolvida pelo main substitui a da tela.
    useChat.setState((state) => ({ chats: { ...state.chats, [chat.id]: chat } }))
  }
  return { busy, failure, download }
}

/** O anexo que o clique gravou (o mesmo desenho do chip do campo, sem o "Tirar"). */
function PdfAttachmentChip({ attachment }: { attachment: ChatAttachmentInfo }) {
  return (
    <span data-pdf-attachment={attachment.id} className="flex min-w-0 items-center gap-2 rounded-[var(--radius-control)] border border-line bg-bg-sunken px-2.5 py-1.5 text-12 text-text">
      <Icon icon={FileText} size={14} className="shrink-0 text-text-muted" />
      <span className="max-w-[220px] truncate">{attachment.name}</span>
      <span className="shrink-0 tabular text-text-faint">{attachmentSizeLabel(attachment.size)}</span>
    </span>
  )
}

/** Mockup 07: "Baixar e ler o PDF", o site, o endereço inteiro e a nota; "Baixar e ler" e "Descartar". */
export function PdfBaixarCard({ action, actionRef }: { action: ChatActionPdfBaixar; actionRef: ChatActionRef }) {
  const { busy, failure, download } = usePdfDownload(actionRef)
  const status = busy ? 'baixando' : action.status
  const open = action.status === 'proposed' || action.status === 'failed'
  return (
    <div data-chat-action="pdf-baixar" data-chat-action-status={action.status} data-pdf-card={status} className={CARD}>
      <p className="flex items-center gap-2">
        <Icon icon={FileDown} size={14} className="shrink-0 text-text-muted" />
        <span data-chat-action-title className="shrink-0 text-13 font-semibold text-title">
          Baixar e ler o PDF
        </span>
        {action.note && (
          <span data-pdf-note title={action.note} className="ml-auto min-w-0 truncate text-12 text-text-muted">
            {action.note}
          </span>
        )}
      </p>
      <div className="flex items-start gap-2">
        <Icon icon={Globe} size={14} className="mt-0.5 shrink-0 text-text-muted" />
        <div className="flex min-w-0 flex-col gap-0.5">
          <span data-pdf-site className="text-13 font-semibold text-title">
            {action.site}
          </span>
          <span data-pdf-url={action.url} className="text-12 break-all text-text-muted select-text">
            {action.url}
          </span>
        </div>
      </div>
      {action.status === 'proposed' && <p className="text-12 text-text-muted">O arquivo é baixado para este Mac e vira anexo desta conversa.</p>}
      {action.status === 'failed' && action.error && <CardError text={action.error} />}
      {open ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button action="chat-action-pdf-baixar" icon={action.status === 'failed' && !busy ? RotateCcw : Download} onClick={() => void download()} disabled={busy}>
            {busy ? <span role="status">Baixando…</span> : action.status === 'failed' ? 'Tentar de novo' : 'Baixar e ler'}
          </Button>
          <DismissButton actionRef={actionRef} disabled={busy} />
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <Outcome action={action} />
          {action.status === 'done' && action.attachment && <PdfAttachmentChip attachment={action.attachment} />}
        </div>
      )}
      {failure && (
        <p role="alert" data-chat-action-failure className="text-12 text-rec">
          {failure}
        </p>
      )}
    </div>
  )
}
