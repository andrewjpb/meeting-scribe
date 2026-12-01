import { AtSign, Building2, ChevronLeft, Funnel, LayoutDashboard, Mail, Settings, Sparkles, SquareKanban, Users, type LucideIcon } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { NavLink } from 'react-router'
import { FUNIL_SECTIONS, funilPath, settingsPath, SETTINGS_TABS, type FunilSection } from '@shared/routes'
import { Icon } from '../design/Icon'
import { Shortcut } from '../design/Shortcut'
import { BoardsNav } from '../features/boards/BoardsNav'
import { ChatHistory } from '../features/chat/ChatHistory'
import { EmailNav } from '../features/email/EmailNav'
import { useEmail } from '../features/email/emailStore'
import { RedesNav } from '../features/redes/RedesNav'
import { SETTINGS_TAB_LABELS } from '../features/settings/settingsTabs'
import { SIDEBAR_SLIDE_FALLBACK_MS, transitionOf, type SidebarLevel, type SidebarSection } from './sidebarLevels'

/** Para onde vai o foco depois da troca de nível: o cabeçalho-voltar do nível novo ou o item da seção na raiz. */
export type SidebarFocus = '[data-sidebar-back]' | `[data-nav="${SidebarSection}"]`

const LEVEL_LABELS: Record<SidebarLevel, string> = { root: 'Navegação principal', email: 'Email', configuracoes: 'Configurações', assistente: 'Assistente', redes: 'Redes', funil: 'Funil', boards: 'Boards' }
// A raiz é a lista dos itens, como o `<nav>` de antes; os níveis de seção arrumam o cabeçalho e a lista deles.
const LEVEL_CLASSES: Record<SidebarLevel, string> = { root: 'gap-0.5', email: '', configuracoes: '', assistente: '', redes: '', funil: '', boards: '' }
const levelClass = (level: SidebarLevel, slide: string | null): string | undefined => [LEVEL_CLASSES[level], slide].filter(Boolean).join(' ') || undefined

interface Shown {
  current: SidebarLevel
  leaving: { level: SidebarLevel; transition: 'push' | 'pop' } | null
}

const reducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Coluna do meio da barra lateral em pilha (contrato 65; contrato 66, o nível Configurações; contrato 67, o nível Assistente;
 * contrato 72, o nível Redes): a raiz ou o nível de uma seção, entre a marca e o rodapé, que
 * ficam parados. O nível vem pronto do `Sidebar` (sai da rota); aqui só o deslize: durante ele, o nível que sai fica no
 * DOM, inerte, até o `animationend` do que entra ou a reserva de tempo (com movimento reduzido a troca é instantânea e
 * nunca há dois níveis). `focusRef` é a marca posta pelo clique que trocou o nível, lida depois da troca.
 */
export function SidebarStack({ level, root, onBack, focusRef }: { level: SidebarLevel; root: ReactNode; onBack: () => void; focusRef: RefObject<SidebarFocus | null> }) {
  const [shown, setShown] = useState<Shown>({ current: level, leaving: null })
  const currentRef = useRef<HTMLElement>(null)

  // Nível novo: o anterior sai deslizando (o `matchMedia` é lido na troca, para valer o ajuste do sistema de agora).
  if (shown.current !== level) {
    const transition = transitionOf(shown.current, level)
    setShown({ current: level, leaving: transition && !reducedMotion() ? { level: shown.current, transition } : null })
  }

  // Reserva: com movimento reduzido no meio do deslize (ou a animação zerada) o `animationend` não chega. Trocar de nível
  // de novo, ou o `animationend`, cancela esta.
  useEffect(() => {
    if (!shown.leaving) return
    const timer = window.setTimeout(() => setShown((state) => ({ ...state, leaving: null })), SIDEBAR_SLIDE_FALLBACK_MS)
    return () => window.clearTimeout(timer)
  }, [shown.leaving])

  // O foco só se mexe quando o clique no sidebar pediu (navegação de fora não mexe).
  const { current, leaving } = shown
  useEffect(() => {
    const target = focusRef.current
    focusRef.current = null
    if (target) currentRef.current?.querySelector<HTMLElement>(target)?.focus({ preventScroll: true })
  }, [current, focusRef])

  const content = (item: SidebarLevel): ReactNode => {
    switch (item) {
      case 'root':
        return root
      case 'email':
        return <EmailLevel onBack={onBack} />
      case 'configuracoes':
        return <SettingsLevel onBack={onBack} />
      case 'assistente':
        return <AssistantLevel onBack={onBack} />
      case 'redes':
        return <RedesLevel onBack={onBack} />
      case 'funil':
        return <FunilLevel onBack={onBack} />
      case 'boards':
        return <BoardsLevel onBack={onBack} />
      default: {
        const never: never = item
        return never
      }
    }
  }
  const entering = (
    <nav
      key={current}
      ref={currentRef}
      data-sidebar-level={current}
      aria-label={LEVEL_LABELS[current]}
      className={levelClass(current, leaving && `side-level-${leaving.transition}-in`)}
      // O 2º clique de um duplo clique em "Email", "Configurações" ou "Assistente" (ou no cabeçalho-voltar) cai no nível que
      // acabou de entrar, no lugar do item clicado: abriria a pasta, a aba ou a conversa que estiver ali. Com ou sem
      // deslize, ele não vale.
      onClickCapture={(event) => {
        if (event.detail < 2) return
        event.preventDefault()
        event.stopPropagation()
      }}
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget) setShown((state) => ({ ...state, leaving: null }))
      }}
    >
      {content(current)}
    </nav>
  )
  const exiting = leaving && (
    <nav key={leaving.level} data-sidebar-level={leaving.level} data-sidebar-leaving aria-label={LEVEL_LABELS[leaving.level]} aria-hidden="true" inert className={levelClass(leaving.level, `side-level-${leaving.transition}-out`)}>
      {content(leaving.level)}
    </nav>
  )
  // No `push` o nível novo cobre a raiz; no `pop` o que sai passa por cima da raiz que volta.
  return (
    <div data-sidebar-stack className={`side-stack -mx-3 mt-4 flex-1 px-3${leaving ? ' is-sliding' : ''}`}>
      {leaving?.transition === 'pop' ? [entering, exiting] : [exiting, entering]}
    </div>
  )
}

/** Nível Email: o cabeçalho-voltar parado em cima e as contas com as pastas, que rolam sozinhas. */
function EmailLevel({ onBack }: { onBack: () => void }) {
  const empty = useEmail((state) => state.accounts?.length === 0)
  // Conta quantas árvores de pasta já chegaram: antes delas só existem Caixa de Entrada e Enviados.
  const treesLoaded = useEmail((state) => Object.keys(state.trees).length)
  const ref = useRef<HTMLDivElement>(null)

  // A pasta aberta à vista ao entrar e de novo quando a árvore da conta chega, porque uma pasta `p~...`
  // só aparece depois dela (sem `scrollIntoView`, que rolaria a coluna cortada durante o deslize).
  useLayoutEffect(() => {
    const list = ref.current?.querySelector<HTMLElement>('[data-email-nav]')
    const active = list?.querySelector<HTMLElement>('[aria-current="page"]')
    if (!list || !active) return
    const box = list.getBoundingClientRect()
    const item = active.getBoundingClientRect()
    if (item.top < box.top || item.bottom > box.bottom) list.scrollTop += item.top - box.top - (box.height - item.height) / 2
  }, [treesLoaded])

  return (
    <div ref={ref} className="flex min-h-0 flex-1 flex-col">
      <BackHeader icon={Mail} label="Email" onBack={onBack} />
      {empty && <p className="px-2.5 text-12 text-side-muted">Nenhuma conta de email ainda.</p>}
      <EmailNav />
    </div>
  )
}

/** O cabeçalho-voltar de um nível de seção: mostra a raiz sem navegar. */
function BackHeader({ icon, label, onBack }: { icon: LucideIcon; label: string; onBack: () => void }) {
  return (
    <button
      type="button"
      data-sidebar-back
      aria-label={`${label}: voltar ao menu`}
      onClick={onBack}
      className="no-drag mb-1 flex h-[var(--side-row)] shrink-0 items-center gap-2 rounded-[var(--radius-control)] px-2.5 text-13 font-medium text-side-text transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out)] hover:bg-side-active"
    >
      <Icon icon={ChevronLeft} className="shrink-0" />
      <Icon icon={icon} className="shrink-0" />
      <span className="min-w-0 truncate">{label}</span>
    </button>
  )
}

/** Linha de aba: 28 px, sem ícone, com o recuo de 28 das linhas de nível sem ícone; a aberta marcada pelo `NavLink`. */
const tabLinkClass = ({ isActive }: { isActive: boolean }): string =>
  `flex h-[var(--side-subrow)] min-w-0 shrink-0 items-center gap-2 rounded-[var(--radius-control)] pr-2.5 pl-[var(--side-indent)] text-13 transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out)] ${
    isActive ? 'bg-side-active font-medium text-side-text' : 'text-side-muted hover:text-side-text'
  }`

/**
 * Nível Configurações (contrato 66): o cabeçalho-voltar e uma linha por aba de `SETTINGS_TABS`, na ordem, com a dica
 * de ⌘1 a ⌘9 (o atalho é do `SettingsScreen`); só as linhas rolam.
 */
function SettingsLevel({ onBack }: { onBack: () => void }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <BackHeader icon={Settings} label="Configurações" onBack={onBack} />
      <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto">
        {SETTINGS_TABS.map((tab, index) => {
          const shortcut = index < 9 ? index + 1 : null
          return (
            <NavLink key={tab} to={settingsPath(tab)} data-settings-tab-link={tab} draggable={false} aria-keyshortcuts={shortcut ? `Meta+${shortcut}` : undefined} className={tabLinkClass}>
              <span className="min-w-0 flex-1 truncate">{SETTINGS_TAB_LABELS[tab]}</span>
              {shortcut && <Shortcut keys={`⌘${shortcut}`} />}
            </NavLink>
          )
        })}
      </div>
    </div>
  )
}

/**
 * Nível Assistente (contrato 67): o cabeçalho-voltar e o histórico das conversas ("Nova conversa", a busca e a lista por
 * dia); só a lista rola.
 */
function AssistantLevel({ onBack }: { onBack: () => void }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <BackHeader icon={Sparkles} label="Assistente" onBack={onBack} />
      <ChatHistory />
    </div>
  )
}

/**
 * Nível Redes (contrato 72): o cabeçalho-voltar, as contas com as seções (só elas rolam) e, preso no pé, "Conectar
 * conta…". Sem conta (a rota aberta à mão), só o cabeçalho e o "Conectar conta…".
 */
function RedesLevel({ onBack }: { onBack: () => void }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <BackHeader icon={AtSign} label="Redes" onBack={onBack} />
      <RedesNav />
    </div>
  )
}

const FUNIL_SECTION_ROWS: Record<FunilSection, { label: string; icon: LucideIcon }> = {
  oportunidades: { label: 'Oportunidades', icon: SquareKanban },
  contatos: { label: 'Contatos', icon: Users },
  empresas: { label: 'Empresas', icon: Building2 },
}

/**
 * Linha de seção do Funil (contrato 112, artboard 00b): 28 px como as abas, com o ícone da seção no lugar do recuo de 28
 * (`tabLinkClass`); a aberta marcada pelo `NavLink`, que também vale com um item aberto (`/funil/oportunidades/<id>`).
 */
const funilLinkClass = ({ isActive }: { isActive: boolean }): string =>
  `flex h-[var(--side-subrow)] min-w-0 shrink-0 items-center gap-2 rounded-[var(--radius-control)] px-2.5 text-13 transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out)] ${
    isActive ? 'bg-side-active font-medium text-side-text' : 'text-side-muted hover:text-side-text'
  }`

/** Nível Funil (contrato 112, R18): o cabeçalho-voltar e uma linha por seção, Oportunidades, Contatos e Empresas. */
function FunilLevel({ onBack }: { onBack: () => void }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <BackHeader icon={Funnel} label="Funil" onBack={onBack} />
      <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto">
        {FUNIL_SECTIONS.map((section) => (
          <NavLink key={section} to={funilPath(section)} data-funil-section={section} draggable={false} className={funilLinkClass}>
            <Icon icon={FUNIL_SECTION_ROWS[section].icon} className="shrink-0" />
            <span className="min-w-0 flex-1 truncate">{FUNIL_SECTION_ROWS[section].label}</span>
          </NavLink>
        ))}
      </div>
    </div>
  )
}

/** Nível Boards (contrato 184, D21): o cabeçalho-voltar, "Novo board" e um item por board; só a lista rola. */
function BoardsLevel({ onBack }: { onBack: () => void }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <BackHeader icon={LayoutDashboard} label="Boards" onBack={onBack} />
      <BoardsNav />
    </div>
  )
}
