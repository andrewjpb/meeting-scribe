import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Icon } from './Icon'
import { Shortcut } from './Shortcut'

type Variant = 'primary' | 'secondary' | 'danger'

interface ButtonProps {
  children: ReactNode
  onClick: () => void
  variant?: Variant
  icon?: LucideIcon
  /** Atalho exibido à direita do rótulo, no formato do macOS (`⌘N`). */
  shortcut?: string
  /** Mesmo atalho no formato de `aria-keyshortcuts` (`Meta+N`). */
  ariaShortcut?: string
  /** Nome estável da ação (`data-action`), para o smoke achar o botão. */
  action?: string
  /** Contrato 69: ganchos `data-*` a mais para o smoke (`{ 'data-redes-connect': '' }`). */
  data?: Readonly<Record<`data-${string}`, string>>
  disabled?: boolean
  /** Contrato 216 (adendo 2): nome acessível mais específico que o rótulo ("Adicionar Beto"). */
  ariaLabel?: string
  /** Contrato 184: o botão abre um menu ("Mais…"): `aria-haspopup` e, com ele, `aria-expanded`. */
  menu?: { expanded: boolean }
}

// Primário: bloco azul (--accent) com texto --on-accent. Secundário: contorno, texto em --title.
// Perigo: só o texto em --rec, sem contorno (o "Excluir" dos mockups).
const VARIANT: Record<Variant, string> = {
  primary: 'bg-accent text-on-accent hover:opacity-90 active:opacity-80',
  secondary: 'border border-line-strong bg-bg-raised text-title hover:bg-bg-sunken active:bg-line',
  danger: 'text-rec hover:bg-bg-sunken active:bg-line',
}

export function Button({ children, onClick, variant = 'primary', icon, shortcut, ariaShortcut, ariaLabel, action, data, disabled = false, menu }: ButtonProps) {
  return (
    <button
      type="button"
      data-action={action}
      {...data}
      onClick={onClick}
      disabled={disabled}
      aria-keyshortcuts={ariaShortcut}
      aria-label={ariaLabel}
      aria-haspopup={menu ? 'menu' : undefined}
      aria-expanded={menu ? menu.expanded : undefined}
      className={`no-drag inline-flex h-8 shrink-0 items-center gap-2 rounded-[var(--radius-control)] px-3 text-13 font-medium whitespace-nowrap transition-[opacity,background-color] duration-[var(--duration-fast)] ease-[var(--ease-out)] disabled:pointer-events-none disabled:opacity-50 ${VARIANT[variant]}`}
    >
      {icon && <Icon icon={icon} />}
      <span>{children}</span>
      {shortcut && <Shortcut keys={shortcut} />}
    </button>
  )
}
