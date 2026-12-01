// Barra lateral em pilha (contratos 65, 66, 67, 72 e 112): de qual nível é cada rota, o deslize entre um nível e outro e o último
// email (e a última seção das redes) aberto na sessão. Sem DOM: testado em test/renderer/sidebar-stack.test.ts. O nome não
// é `sidebarStack.ts` porque, no disco do Mac (sem distinção de maiúsculas), `./SidebarStack` resolveria para ele e não
// para o componente.
import { matchPath } from 'react-router'
import { BOARDS_ROOT_PATH, DEFAULT_REDES_SECTION, EMAIL_ROOT_PATH, emailPainelPath, FUNIL_ROOT_PATH, isEmailPainelPath, isRedesSection, REDES_ROOT_PATH, redesPath, ROUTE_PATHS } from '@shared/routes'

/**
 * Seções com nível próprio na barra lateral (contrato 66: Configurações, com as abas; contrato 67: Assistente, com as
 * conversas; contrato 72: Redes, com as contas e as seções de cada uma; contrato 112: Funil, com Oportunidades, Contatos
 * e Empresas; contrato 184: Boards, com "Novo board" e os boards salvos).
 */
export const SIDEBAR_SECTIONS = ['email', 'configuracoes', 'assistente', 'redes', 'funil', 'boards'] as const
export type SidebarSection = (typeof SIDEBAR_SECTIONS)[number]
export type SidebarLevel = 'root' | SidebarSection
export type SidebarTransition = 'push' | 'pop' | null

/** Duração do deslize: igual a `--duration-slow` de tokens.css. */
export const SIDEBAR_SLIDE_MS = 180
/** Reserva para tirar o nível que sai quando o `animationend` não chega (com movimento reduzido nunca chega). */
export const SIDEBAR_SLIDE_FALLBACK_MS = SIDEBAR_SLIDE_MS + 80

// Os padrões de shared/routes.ts direto no `matchPath`: o `routeIdOf` de routes.tsx importa as telas, e este arquivo
// fica puro para o teste.
const EMAIL_SECTION_PATTERN = `${EMAIL_ROOT_PATH}/*`
const EMAIL_FOLDER_PATTERN = `${EMAIL_ROOT_PATH}/:conta/:pasta`
const SETTINGS_SECTION_PATTERN = `${ROUTE_PATHS.configuracoes}/*`
const ASSISTANT_SECTION_PATTERN = `${ROUTE_PATHS.assistente}/*`
const REDES_SECTION_PATTERN = `${REDES_ROOT_PATH}/*`
const REDES_PAGE_PATTERN = `${REDES_ROOT_PATH}/:conta/:secao`
const FUNIL_SECTION_PATTERN = `${FUNIL_ROOT_PATH}/*`
const BOARDS_SECTION_PATTERN = `${BOARDS_ROOT_PATH}/*`

export function isSidebarSection(id: string): id is SidebarSection {
  return (SIDEBAR_SECTIONS as readonly string[]).includes(id)
}

/**
 * A seção da rota: `email` em `/email` e `/email/*`, `configuracoes` em `/configuracoes` e `/configuracoes/*`,
 * `assistente` em `/assistente` e `/assistente/*`, `redes` em `/redes` e `/redes/*`, `funil` em `/funil` e `/funil/*`
 * (contrato 112), `boards` em `/boards` e `/boards/*` (contrato 184; sem board nenhum o `Sidebar` mostra a raiz); as
 * outras rotas não têm nível próprio.
 */
export function sectionOf(pathname: string): SidebarSection | null {
  if (matchPath(EMAIL_SECTION_PATTERN, pathname)) return 'email'
  if (matchPath(SETTINGS_SECTION_PATTERN, pathname)) return 'configuracoes'
  if (matchPath(REDES_SECTION_PATTERN, pathname)) return 'redes'
  if (matchPath(FUNIL_SECTION_PATTERN, pathname)) return 'funil'
  if (matchPath(BOARDS_SECTION_PATTERN, pathname)) return 'boards'
  return matchPath(ASSISTANT_SECTION_PATTERN, pathname) ? 'assistente' : null
}

/**
 * Contrato 184: o foco depois do clique num item de seção é o cabeçalho-voltar do nível que entra; Boards sem board
 * nenhum não tem nível (a raiz fica), então não pede foco nenhum (fica no próprio item clicado).
 */
export function focusOnOpen(section: SidebarSection, semBoards: boolean): '[data-sidebar-back]' | null {
  return section === 'boards' && semBoards ? null : '[data-sidebar-back]'
}

/**
 * O item marcado na raiz: o da seção da rota (o mesmo padrão do nível, para `/email/...` marcar "Email" em qualquer
 * profundidade) ou, fora das seções, o da rota (`routeIdOf` de routes.tsx, passado por quem chama).
 */
export function activeNavId<T extends string>(pathname: string, routeId: T | null): SidebarSection | T | null {
  return sectionOf(pathname) ?? routeId
}

/**
 * O nível mostrado sai da rota, menos quando o cabeçalho-voltar levou à raiz nesta mesma navegação (`poppedKey` é o
 * `location.key` de quando ele foi acionado). Qualquer navegação seguinte tem outro `key` e desfaz o "voltar".
 */
export function levelFor(pathname: string, poppedKey: string | null, locationKey: string): SidebarLevel {
  return poppedKey === locationKey ? 'root' : (sectionOf(pathname) ?? 'root')
}

/** Como o nível troca: nada na primeira pintura nem sem troca; entra numa seção deslizando da direita; volta à raiz pela esquerda. */
export function transitionOf(previous: SidebarLevel | null, next: SidebarLevel): SidebarTransition {
  if (previous === null || previous === next) return null
  return next === 'root' ? 'pop' : 'push'
}

// Vale para esta janela enquanto o app está aberto, como a aba lembrada de Configurações (`settingsTabs.ts`).
let rememberedEmailPath: string | null = null
let rememberedRedesPath: string | null = null

/** Guarda a pasta aberta (`/email/<conta>/<pasta>`); outras rotas, e `/email` sozinho, não trocam o lembrado. */
export function rememberEmailPath(pathname: string): void {
  if (matchPath(EMAIL_FOLDER_PATTERN, pathname)) rememberedEmailPath = pathname
}

/** Destino do item "Email": a última pasta aberta, se a conta dela ainda existe; senão `/email`. */
export function lastEmailPath(accountIds: readonly string[]): string {
  if (!rememberedEmailPath) return EMAIL_ROOT_PATH
  const conta = matchPath(EMAIL_FOLDER_PATTERN, rememberedEmailPath)?.params.conta
  return conta !== undefined && accountIds.includes(conta) ? rememberedEmailPath : EMAIL_ROOT_PATH
}

/**
 * Contrato 157 (R11): para onde vai o clique no item "Email"; `null` só mostra o nível, sem navegar. Com conta: de fora
 * do Email ou de uma pasta, o Painel; no Painel, a última pasta aberta (sem ela, só o nível). Antes de as contas chegarem
 * (`null`), também o Painel: a tela decide quando elas chegam (sem conta, a nota de sempre). Sem conta nenhuma, o de antes:
 * no Email, só o nível; de fora, `lastEmailPath`.
 */
export function emailNavTarget(pathname: string, accountIds: readonly string[] | null): string | null {
  if (accountIds?.length === 0) return sectionOf(pathname) === 'email' ? null : lastEmailPath([])
  if (!isEmailPainelPath(pathname)) return emailPainelPath()
  const last = lastEmailPath(accountIds ?? [])
  return last === EMAIL_ROOT_PATH ? null : last
}

/** Contrato 72: guarda a seção aberta das redes (`/redes/<conta>/<secao>`); outras rotas, e `/redes` sozinho, não trocam o lembrado. */
export function rememberRedesPath(pathname: string): void {
  const match = matchPath(REDES_PAGE_PATTERN, pathname)
  if (match && isRedesSection(match.params.secao)) rememberedRedesPath = pathname
}

/**
 * Contrato 72: destino do item "Redes": a última seção vista, se a conta dela ainda existe; senão as publicações da
 * primeira conta; sem conta, `/redes` (o estado vazio).
 */
export function lastRedesPath(accountIds: readonly string[]): string {
  const conta = rememberedRedesPath ? matchPath(REDES_PAGE_PATTERN, rememberedRedesPath)?.params.conta : undefined
  if (rememberedRedesPath && conta !== undefined && accountIds.includes(conta)) return rememberedRedesPath
  const first = accountIds[0]
  return first === undefined ? REDES_ROOT_PATH : redesPath(first, DEFAULT_REDES_SECTION)
}

/** Só para os testes. */
export function resetSidebarMemory(): void {
  rememberedEmailPath = null
  rememberedRedesPath = null
}
