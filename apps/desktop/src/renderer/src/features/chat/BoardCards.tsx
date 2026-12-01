// Cartões dos boards do Assistente (contrato 187, R15, D16, mockups 05 e 06). O main já validou cada widget pelo catálogo;
// aqui só a prévia em miniatura (`WidgetResumo`) e o "Confirmar", que grava pelo `scribe:chat-action-board`. Logo depois do
// clique que deu certo, o renderer abre o board (só no clique: recarregar a conversa não navega). "Descartar" é o de sempre.
import { Check, LayoutDashboard, Pencil, type LucideIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import type { ChatAction, ChatActionBoard, ChatActionBoardCriar, ChatActionBoardEditar, ChatActionRef, ChatActionResult } from '@shared/assistant'
import type { Chat } from '@shared/chat'
import { boardsPath } from '@shared/routes'
import { Button } from '../../design/Button'
import { Icon } from '../../design/Icon'
import { WidgetResumo } from '../boards/WidgetResumo'
import { CARD, CardError, DismissButton, Outcome } from './ActionCards'
import { useChat } from './chatStore'

const BOARD_CARD_ERRORS: Record<string, string> = {
  done: 'Este cartão já foi usado.',
  missing: 'Esta conversa não existe mais.',
  invalid: 'Não foi possível salvar o board. Tente de novo.',
}

const widgetsText = (n: number): string => `${n} ${n === 1 ? 'widget' : 'widgets'}`
/** O pé do editar: quantos widgets do board ficam como estão. */
const continuamText = (n: number): string => (n === 0 ? 'Nenhum outro widget fica' : n === 1 ? 'O outro widget continua' : `Os outros ${n} widgets continuam`)

/** O cartão como ficou gravado na conversa que o main devolveu. */
function cardIn(chat: Chat, ref: ChatActionRef): ChatAction | null {
  return chat.messages[ref.index]?.actions?.find((action) => action.id === ref.actionId) ?? null
}

/** "Confirmar": grava pelo main e, se o cartão virou `done`, abre o board. */
function useBoardConfirm(actionRef: ChatActionRef) {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const confirm = async (): Promise<void> => {
    if (busy) return
    setBusy(true)
    setFailure(null)
    const result: ChatActionResult = await useChat.getState().boardAction(actionRef)
    setBusy(false)
    if (!result.ok) {
      setFailure(BOARD_CARD_ERRORS[result.error] ?? BOARD_CARD_ERRORS['invalid'] ?? '')
      return
    }
    const saved = cardIn(result.chat, actionRef)
    if (saved?.status !== 'done') return
    const id = saved.kind === 'board-criar' ? saved.boardId : saved.kind === 'board-editar' ? saved.boardId : null
    if (id) void navigate(boardsPath(id))
  }
  return { busy, failure, confirm }
}

/** O cabeçalho: o ícone, "Criar board · <nome>" e a contagem à direita. */
function BoardCardTitle({ icon, title, count }: { icon: LucideIcon; title: string; count: string }) {
  return (
    <p className="flex items-center gap-2">
      <Icon icon={icon} size={14} className="shrink-0 text-text-muted" />
      <span data-chat-action-title className="min-w-0 flex-1 truncate text-13 font-semibold text-title">
        {title}
      </span>
      <span data-chat-board-count className="shrink-0 text-12 text-text-muted">
        {count}
      </span>
    </p>
  )
}

/** Os widgets em linhas, separados por fios (mockups 05 e 06). */
function BoardWidgetList({ children }: { children: ReactNode }) {
  return <div className="flex flex-col divide-y divide-line border-y border-line">{children}</div>
}

/** O pé do cartão `proposed`: "Confirmar", "Descartar" e a nota à direita. */
function BoardCardFooter({ actionRef, busy, blocked, note, onConfirm }: { actionRef: ChatActionRef; busy: boolean; blocked: boolean; note: string; onConfirm: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button action="chat-action-board" icon={Check} onClick={onConfirm} disabled={busy || blocked}>
        Confirmar
      </Button>
      <DismissButton actionRef={actionRef} disabled={busy} />
      <span className="ml-auto text-12 text-text-muted">{note}</span>
    </div>
  )
}

/** Depois do clique: "✓ Board criado · Abrir", o "Descartado" ou a frase do `failed`. */
function BoardOutcome({ action, boardId }: { action: ChatActionBoard; boardId: string | null }) {
  if (action.status === 'failed') return action.error ? <CardError text={action.error} /> : null
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Outcome action={action} />
      {action.status === 'done' && boardId && (
        <>
          <span aria-hidden="true" className="text-12 text-text-faint">
            ·
          </span>
          <Link to={boardsPath(boardId)} data-board-abrir="" className="text-12 text-accent underline decoration-1 underline-offset-3 hover:text-title">
            Abrir
          </Link>
        </>
      )}
    </div>
  )
}

function Failure({ text }: { text: string | null }) {
  return text ? (
    <p role="alert" data-chat-action-failure className="text-12 text-rec">
      {text}
    </p>
  ) : null
}

/** Mockup 05: "Criar board · <nome>", uma linha por widget, o aviso da IA e "Confirmar" (salva e abre o board). */
export function BoardCriarCard({ action, actionRef }: { action: ChatActionBoardCriar; actionRef: ChatActionRef }) {
  const { busy, failure, confirm } = useBoardConfirm(actionRef)
  const proposed = action.status === 'proposed'
  return (
    <div data-chat-action="board-criar" data-chat-action-status={action.status} className={CARD}>
      <BoardCardTitle icon={LayoutDashboard} title={`Criar board · ${action.nome}`} count={widgetsText(action.widgets.length)} />
      {proposed ? (
        <>
          {action.widgets.length > 0 && (
            <BoardWidgetList>
              {action.widgets.map((widget) => (
                <WidgetResumo key={widget.id} widget={widget} />
              ))}
            </BoardWidgetList>
          )}
          {action.aviso && (
            <p data-chat-board-aviso className="text-12 text-text-muted">
              {action.aviso}
            </p>
          )}
          {action.error && <CardError text={action.error} />}
          <BoardCardFooter actionRef={actionRef} busy={busy} blocked={action.error !== null} note="Salva e abre o board" onConfirm={() => void confirm()} />
        </>
      ) : (
        <BoardOutcome action={action} boardId={action.boardId} />
      )}
      <Failure text={failure} />
    </div>
  )
}

/** Uma seção do editar ("Entra", "Sai") com as linhas ou a frase de quando não há nenhuma. */
function BoardEditSection({ label, empty, children }: { label: string; empty: string; children: ReactNode[] }) {
  return (
    <div data-chat-board-section={label} className="flex flex-col gap-1">
      <p className="label">{label}</p>
      {children.length > 0 ? <BoardWidgetList>{children}</BoardWidgetList> : <p className="border-t border-line pt-2 text-13 text-text-muted">{empty}</p>}
    </div>
  )
}

/** Mockup 06: "Editar board · <nome>", "N → M widgets", o que entra, o que sai e o nome novo. */
export function BoardEditarCard({ action, actionRef }: { action: ChatActionBoardEditar; actionRef: ChatActionRef }) {
  const { busy, failure, confirm } = useBoardConfirm(actionRef)
  const proposed = action.status === 'proposed'
  const depois = action.antes - action.sai.length + action.entra.length
  const continuam = action.antes - action.sai.length - action.substitui.length
  const entra = [...action.substitui.map((item) => item.widget), ...action.entra].map((widget) => <WidgetResumo key={widget.id} widget={widget} marca="entra" />)
  const sai = [...action.sai, ...action.substitui.map((item) => item.antigo)].map((widget) => <WidgetResumo key={widget.id} widget={widget} marca="sai" />)
  return (
    <div data-chat-action="board-editar" data-chat-action-status={action.status} className={CARD}>
      <BoardCardTitle icon={Pencil} title={`Editar board · ${action.boardNome}`} count={`${action.antes} → ${widgetsText(depois)}`} />
      {proposed ? (
        <>
          {action.nomeNovo !== null && (
            <p data-chat-board-nome className="text-13 text-text">
              Nome: {action.boardNome} → {action.nomeNovo}
            </p>
          )}
          <BoardEditSection label="Entra" empty="Nenhum widget entra.">
            {entra}
          </BoardEditSection>
          <BoardEditSection label="Sai" empty="Nenhum widget sai.">
            {sai}
          </BoardEditSection>
          {action.error && <CardError text={action.error} />}
          <BoardCardFooter actionRef={actionRef} busy={busy} blocked={action.error !== null} note={continuamText(continuam)} onConfirm={() => void confirm()} />
        </>
      ) : (
        <BoardOutcome action={action} boardId={action.boardId} />
      )}
      <Failure text={failure} />
    </div>
  )
}
