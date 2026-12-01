import { useState, type KeyboardEvent } from 'react'

interface EditableTitleProps {
  value: string
  onCommit: (value: string) => void
  maxLength: number
  /** Nome do campo para o leitor de tela. */
  label?: string
  /** Contrato 184: `pagina` é o título de página (20/26), como o do board; o padrão é o de sempre (15/20). */
  size?: 'pagina'
  /** Contrato 184: cada valor novo abre o campo com o texto selecionado (o "Renomear" de um menu). */
  editRequest?: number
}

const TITLE_CLASS = 'text-15 font-bold tracking-[-0.2px] text-title'
const PAGE_TITLE_CLASS = 'text-20 leading-[26px] font-bold tracking-[-0.3px] text-title'

/** Título da reunião ou da conversa (15/20, negrito azul) que vira campo ao clicar. Enter confirma, Esc cancela. */
export function EditableTitle({ value, onCommit, maxLength, label = 'Título da reunião', size, editRequest }: EditableTitleProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const titleClass = size === 'pagina' ? PAGE_TITLE_CLASS : TITLE_CLASS

  // Só o pedido novo abre (ajuste durante a renderização, sem efeito); o valor que muda com o campo aberto não reabre.
  const [request, setRequest] = useState(editRequest)
  if (editRequest !== request) {
    setRequest(editRequest)
    if (editRequest) setDraft(value)
  }

  const commit = (): void => {
    if (draft === null) return
    const next = draft.trim()
    setDraft(null)
    if (next && next !== value) onCommit(next)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Enter') {
      event.preventDefault()
      commit()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      setDraft(null)
    }
  }

  if (draft !== null) {
    return (
      <input
        // Campo aberto pelo próprio clique do usuário: o foco vai para ele.
        autoFocus
        aria-label={label}
        value={draft}
        maxLength={maxLength}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={onKeyDown}
        onFocus={(event) => event.target.select()}
        className={`no-drag -mx-1.5 w-full rounded-[var(--radius-control)] border border-line-strong bg-bg-raised px-1.5 outline-none select-text focus-visible:outline-2 ${titleClass}`}
      />
    )
  }

  // O `-mx-1.5` tira 12 px da largura intrínseca do botão: num invólucro que encolhe ao conteúdo (o cabeçalho da
  // oportunidade, ao lado do Select de etapa), o título truncava com a linha livre. O `pr-3` devolve os 12 px ao `h1` e o
  // `max-w` maior desconta; com largura definida (os outros usos), o botão fica do mesmo tamanho de antes.
  return (
    <h1 className="min-w-0 pr-3">
      <button
        type="button"
        title="Clique para renomear"
        onClick={() => setDraft(value)}
        className={`no-drag -mx-1.5 max-w-[calc(100%+12px)] truncate rounded-[var(--radius-control)] border border-transparent px-1.5 text-left transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out)] hover:bg-bg-sunken ${titleClass}`}
      >
        {value}
      </button>
    </h1>
  )
}
