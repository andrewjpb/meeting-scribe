// Contrato 214 (CA1 a CA6, mockups 05, 07 e 09): o personagem nos lugares pequenos, renderizado com `react-dom/server`
// (sem DOM nos testes) e as lojas semeadas. O selo e a etiqueta da conversa no WhatsApp, o campo "Agente" do painel, as
// colunas "Agente" de Execuções e Agendamentos e as linhas "Hoje"/"Depois" do cartão "Atendimento da conversa". Em 20 e
// 24 px é sempre o rosto da pose padrão (R6); sem personagem, como na 0.31.0 (ou o selo que o contrato pôs no lugar).
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ChatAction, ChatActionAtendimentoConversa } from '../../src/shared/assistant'
import { ATENDIMENTO_BINDING_DEFAULTS, type AtendimentoAgent, type AtendimentoBinding, type AtendimentoRuntime } from '../../src/shared/atendimento'
import type { Agent, AutomationRunListItem, ScheduledTask } from '../../src/shared/automations'
import type { CharacterId } from '../../src/shared/personagens'
import { DEFAULT_SETTINGS } from '../../src/shared/settings-defaults'
import type { WhatsAppChat } from '../../src/shared/whatsapp'
import { useSettings } from '../../src/renderer/src/app/settingsStore'
import { useAutomations } from '../../src/renderer/src/features/agents/automationsStore'
import { AtendimentoBadge, AtendimentoChip } from '../../src/renderer/src/features/atendimento/AtendimentoBadge'
import { AtendimentoPanel } from '../../src/renderer/src/features/atendimento/AtendimentoPanel'
import { useAtendimento } from '../../src/renderer/src/features/atendimento/atendimentoStore'
import { ActionCards } from '../../src/renderer/src/features/chat/ActionCards'
import { ATENDIMENTO_OPCOES_PADRAO } from '../../src/renderer/src/features/chat/atendimentoCard'
import type { ChatMeetings } from '../../src/renderer/src/features/chat/useChatMeetings'
import { RunsTab } from '../../src/renderer/src/features/schedules/RunsTab'
import { SchedulesTab } from '../../src/renderer/src/features/schedules/SchedulesTab'

vi.mock('zustand', async (original) => (await import('./zustand-ssr')).withCurrentState(await original()))

const AT = '2026-12-09T10:00:00.000Z'
const MARINA = '5511987651020@s.whatsapp.net'
const CHAT = { id: MARINA, name: 'Marina Alves', kind: 'person', unread: 0, lastMessage: null } as unknown as WhatsAppChat
const MEETINGS = {} as ChatMeetings

const atendente = (id: string, name: string, character?: CharacterId): AtendimentoAgent => ({
  id,
  name,
  instructions: 'Regras',
  tone: '',
  never: '',
  model: 'haiku',
  ...(character ? { character } : {}),
  createdAt: AT,
  updatedAt: AT,
})
const CAPI = atendente('ag-capi', 'Capi', 'atendente')
const RECADOS = atendente('ag-recados', 'Recados')
const GUI = atendente('ag-gui', 'Gui', 'suporte')

const binding = (patch: Partial<AtendimentoBinding> = {}): AtendimentoBinding => ({ ...ATENDIMENTO_BINDING_DEFAULTS, chatId: MARINA, agentId: CAPI.id, updatedAt: AT, ...patch })
const seed = (bindings: AtendimentoBinding[], runtime: AtendimentoRuntime = {}): void =>
  useAtendimento.setState({ loaded: true, failure: null, state: { agents: [CAPI, RECADOS, GUI], bindings, pausedAll: false, riskAcceptedAt: AT }, runtime, log: [], logChatId: null, resuming: null })

const agente = (id: string, name: string, patch: Partial<Agent> = {}): Agent => ({ id, name, icon: 'list-checks', color: 'green', ...patch }) as unknown as Agent
const BETO = agente('a-beto', 'Resumo da semana', { character: 'reunioes', icon: 'bot', color: 'blue' })
const TADEU = agente('a-tadeu', 'Tadeu', { character: 'triagem', icon: 'bot', color: 'orange' })
const TAREFAS = agente('a-tarefas', 'Minhas tarefas')

const run = (id: string, agentId: string | null, agentName: string): AutomationRunListItem => ({
  id,
  taskId: null,
  taskName: `Agendamento ${id}`,
  agentId,
  agentName,
  trigger: 'schedule',
  status: 'ok',
  startedAt: AT,
  endedAt: AT,
  durationMs: 4000,
  model: 'haiku',
  costUsd: 0.02,
  error: null,
  meetingId: null,
  outputResult: null,
})
const task = (id: string, agentId: string): ScheduledTask =>
  ({
    id,
    name: `Agendamento ${id}`,
    agentId,
    message: 'Resuma.',
    schedule: { kind: 'daily', time: '08:00' },
    timezone: 'America/Sao_Paulo',
    enabled: true,
    runOnce: false,
    runOnceAction: 'disable',
    timeoutS: 300,
    notify: 'always',
    output: null,
    lastRunAt: null,
    nextRunAt: null,
    lastStatus: null,
    lastResultPreview: null,
    lastError: null,
    consecutiveFailures: 0,
    autoPaused: false,
    reminder: null,
  }) as unknown as ScheduledTask

const conversa = (patch: Partial<ChatActionAtendimentoConversa> = {}): ChatActionAtendimentoConversa => ({
  id: 'a1',
  kind: 'atendimento-conversa',
  status: 'proposed',
  result: null,
  acao: 'trocar-agente',
  chat: { id: MARINA, name: 'Marina Alves', phone: '+55 11 98765-1020' },
  hoje: { agentId: CAPI.id, agentName: CAPI.name, enabled: true, mode: 'draft', identify: false, pausedUntil: null },
  agente: { id: GUI.id, name: GUI.name },
  modo: 'draft',
  identificar: false,
  pausarAte: null,
  opcoes: ATENDIMENTO_OPCOES_PADRAO,
  aceiteRiscoEm: null,
  error: null,
  ...patch,
})

const routed = (node: React.ReactNode): string => renderToStaticMarkup(<MemoryRouter>{node}</MemoryRouter>)
const card = (action: ChatAction): string => routed(<ActionCards chatId="c1" index={1} actions={[action]} />)
/** O texto que a pessoa lê, sem as marcas. */
const texto = (out: string): string => out.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, '')
/** As tags `<img>` do HTML. */
const imgs = (out: string): string[] => out.match(/<img[^>]*>/g) ?? []
const attr = (tag: string, name: string): string | null => new RegExp(`${name}="([^"]*)"`).exec(tag)?.[1] ?? null
/** O trecho do elemento `el` que tem o atributo, até o fechamento (sem filhos do mesmo nome). */
const trecho = (out: string, el: string, at: string): string => new RegExp(`<${el}[^>]*${at}[^>]*>[\\s\\S]*?</${el}>`).exec(out)?.[0] ?? ''
/** As células da coluna "Agente" (a 3ª de Execuções, a 2ª de Agendamentos) de cada linha com o atributo. */
const colunas = (out: string, rowAttr: string, index: number): string[] =>
  [...out.matchAll(new RegExp(`<tr[^>]*${rowAttr}[^>]*>([\\s\\S]*?)</tr>`, 'g'))].map((row) => (row[1] ?? '').match(/<td[^>]*>[\s\S]*?<\/td>/g)?.[index] ?? '')

// O HTML da 0.31.0 (antes deste contrato), gerado do componente daquela versão com o agente "Recados" sem personagem.
const CHIP_031 =
  '<span data-atendimento-chip="attending" title="Recados · atendendo" class="inline-flex h-[18px] max-w-[60%] min-w-0 shrink items-center gap-1 rounded-[var(--radius-control)] border px-1.5 text-12 leading-none border-line-strong bg-bg-sunken text-accent"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square" stroke-linejoin="miter" class="lucide lucide-bot shrink-0" aria-hidden="true" focusable="false"><path d="M12 8V4H8"></path><rect width="16" height="12" x="4" y="8" rx="2"></rect><path d="M2 14h2"></path><path d="M20 14h2"></path><path d="M15 13v2"></path><path d="M9 13v2"></path></svg><span class="min-w-0 truncate">Recados</span><span class="sr-only"> · atendendo</span></span>'
const BADGE_031 =
  '<p data-atendimento-badge="attending" title="Recados · atendendo" class="flex h-7 max-w-[280px] min-w-0 shrink-[1000] items-center gap-1.5 truncate rounded-[var(--radius-control)] border px-2 text-12 border-line-strong bg-bg-sunken text-accent"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square" stroke-linejoin="miter" class="lucide lucide-square shrink-0 fill-current" aria-hidden="true" focusable="false"><rect width="18" height="18" x="3" y="3" rx="2"></rect></svg><span class="min-w-0 truncate font-bold text-title">Recados</span><span class="min-w-0 truncate">· atendendo</span></p>'

/** Todos os HTML renderizados nos testes, para o CA6. */
const vistos: string[] = []
const visto = (out: string): string => {
  vistos.push(out)
  return out
}

beforeEach(() => {
  vi.stubGlobal('window', { __scribeApi: { invoke: vi.fn(), on: () => () => undefined } })
  useSettings.setState({ settings: { ...DEFAULT_SETTINGS }, loaded: true })
  seed([binding()])
  useAutomations.setState({ agents: [BETO, TADEU, TAREFAS], tasks: [], runs: [], openRunId: null, taskDraft: null })
})
afterEach(() => vi.unstubAllGlobals())

describe('o personagem no WhatsApp (contrato 214)', () => {
  it('CA1: o selo do cabeçalho mostra o rosto de 20 px no lugar do ícone e "Capi · atendendo"; passou para você continua o rosto', () => {
    const out = visto(renderToStaticMarkup(<AtendimentoBadge chatId={MARINA} />))
    expect(out).toContain('data-atendimento-badge="attending"')
    expect(attr(out, 'title')).toBe('Capi · atendendo')
    const [img] = imgs(out)
    expect(attr(img ?? '', 'data-agent-avatar')).toBe('atendente')
    expect(attr(img ?? '', 'data-agent-pose')).toBe('rosto')
    expect(attr(img ?? '', 'src')).toMatch(/rosto\.webp$/)
    expect(out).toContain('size-5')
    expect(out).not.toContain('lucide-square')
    expect(texto(out)).toBe('Capi· atendendo')
    expect(texto(out)).toContain('· atendendo')

    seed([binding()], { [MARINA]: { dueAt: null, draft: null, handedOffAt: AT } })
    const handed = visto(renderToStaticMarkup(<AtendimentoBadge chatId={MARINA} />))
    expect(handed).toContain('data-atendimento-badge="handed-off"')
    expect(attr(imgs(handed)[0] ?? '', 'src')).toMatch(/rosto\.webp$/)
    expect(texto(handed)).toContain('· passou para você')
  })

  it('CA1 (decisão 6): pausado, a etiqueta da lista também usa o rosto, nunca pausado.webp', () => {
    seed([binding({ agentId: GUI.id, pausedUntil: '2999-01-01T15:30:00.000Z' })])
    const out = visto(renderToStaticMarkup(<AtendimentoChip chatId={MARINA} />))
    expect(out).toContain('data-atendimento-chip="paused"')
    const [img] = imgs(out)
    expect(attr(img ?? '', 'data-agent-avatar')).toBe('suporte')
    expect(attr(img ?? '', 'data-agent-pose')).toBe('rosto')
    expect(out).not.toContain('pausado.webp')
  })

  it('CA2: a etiqueta da lista com o rosto de 20 à esquerda e "Capi · atendendo" escrito dentro; o nome é o primeiro span da etiqueta', () => {
    const out = visto(renderToStaticMarkup(<AtendimentoChip chatId={MARINA} />))
    const chip = trecho(out, 'span', 'data-atendimento-chip')
    expect(out.indexOf('<img')).toBeLessThan(out.indexOf('data-atendimento-chip'))
    expect(chip).not.toContain('<img')
    expect(attr(imgs(out)[0] ?? '', 'data-agent-avatar')).toBe('atendente')
    expect(out).toContain('size-5')
    expect(attr(chip, 'title')).toBe('Capi · atendendo')
    expect(out).not.toContain('sr-only')
    expect(texto(out)).toBe('Capi· atendendo')
    // O smoke lê `chip.querySelector('span').textContent` como o nome do agente.
    expect(/data-atendimento-chip[^>]*>\s*<span[^>]*>([^<]*)<\/span>/.exec(out)?.[1]).toBe('Capi')
  })

  it('CA2 e A3: agente sem personagem, a etiqueta e o selo ficam idênticos aos da 0.31.0', () => {
    seed([binding({ agentId: RECADOS.id })])
    expect(visto(renderToStaticMarkup(<AtendimentoChip chatId={MARINA} />))).toBe(CHIP_031)
    expect(visto(renderToStaticMarkup(<AtendimentoBadge chatId={MARINA} />))).toBe(BADGE_031)
  })

  it('A3: atendimento de um agente excluído mostra "Agente excluído" sem imagem', () => {
    seed([binding({ agentId: 'ag-apagado' })])
    const badge = visto(renderToStaticMarkup(<AtendimentoBadge chatId={MARINA} />))
    expect(attr(badge, 'title')).toBe('Agente excluído · atendendo')
    expect(imgs(badge)).toHaveLength(0)
    expect(imgs(visto(renderToStaticMarkup(<AtendimentoChip chatId={MARINA} />)))).toHaveLength(0)
  })
})

describe('o personagem no painel do atendimento (contrato 214)', () => {
  const painel = (): string => visto(routed(<AtendimentoPanel chat={CHAT} log={[]} onClose={() => undefined} />))

  it('CA3: o agente "Capi" escolhido tem o rosto de 24 antes do select; um agente sem personagem, o quadrado com Bot', () => {
    const out = painel()
    const campo = /<div class="flex items-center gap-2[^"]*">([\s\S]*?)<\/select>/.exec(out)?.[1] ?? ''
    expect(campo.indexOf('data-agent-avatar="atendente"')).toBeGreaterThan(-1)
    expect(campo.indexOf('data-agent-avatar')).toBeLessThan(campo.indexOf('<select'))
    expect(campo).toContain('size-6')
    expect(attr(imgs(campo)[0] ?? '', 'src')).toMatch(/rosto\.webp$/)

    seed([binding({ agentId: RECADOS.id })])
    const sem = /<div class="flex items-center gap-2[^"]*">([\s\S]*?)<\/select>/.exec(painel())?.[1] ?? ''
    expect(sem).not.toContain('<img')
    expect(sem.indexOf('lucide-bot')).toBeGreaterThan(-1)
    expect(sem.indexOf('lucide-bot')).toBeLessThan(sem.indexOf('<select'))
    expect(sem).toContain('size-6')
  })
})

describe('o personagem em Execuções e Agendamentos (contrato 214)', () => {
  it('CA4: Execuções com dois personagens e um selo antigo de 20 px antes do nome; agente excluído só o nome', () => {
    useAutomations.setState({ runs: [run('r1', BETO.id, BETO.name), run('r2', TADEU.id, TADEU.name), run('r3', TAREFAS.id, TAREFAS.name), run('r4', 'a-apagado', 'Agente apagado'), run('r5', null, 'Pedir agora')] })
    const out = visto(renderToStaticMarkup(<RunsTab meetings={MEETINGS} />))
    const [beto, tadeu, tarefas, apagado, semAgente] = colunas(out, 'data-run-row', 2)
    expect(attr(beto ?? '', 'data-agent-avatar')).toBe('reunioes')
    expect(attr(tadeu ?? '', 'data-agent-avatar')).toBe('triagem')
    expect(attr(tarefas ?? '', 'data-agent-badge')).toBe('green')
    for (const [cell, name] of [
      [beto, BETO.name],
      [tadeu, TADEU.name],
      [tarefas, TAREFAS.name],
    ] as const) {
      expect(cell).toContain('size-5')
      expect(cell?.indexOf('data-agent-')).toBeGreaterThan(-1)
      expect(cell?.indexOf('data-agent-')).toBeLessThan(cell?.indexOf(`>${name}<`) ?? -1)
    }
    expect(texto(beto ?? '')).toBe('Resumo da semana')
    expect(texto(tarefas ?? '')).toBe('Minhas tarefas')
    expect(out.match(/data-agent-avatar=/g)).toHaveLength(2)
    expect(out.match(/data-agent-badge=/g)).toHaveLength(1)
    expect(apagado).toBe('<td class="py-1.5 pr-4 text-text-muted">Agente apagado</td>')
    expect(semAgente).toBe('<td class="py-1.5 pr-4 text-text-muted">Pedir agora</td>')
    expect(out).toContain('data-run-row="r1"')
  })

  it('CA4: Agendamentos idem na coluna "Agente"', () => {
    useAutomations.setState({ tasks: [task('t1', BETO.id), task('t2', TADEU.id), task('t3', TAREFAS.id), task('t4', 'a-apagado')] })
    const out = visto(renderToStaticMarkup(<SchedulesTab meetings={MEETINGS} />))
    const [beto, tadeu, tarefas, apagado] = colunas(out, 'data-task-row', 1)
    expect(attr(beto ?? '', 'data-agent-avatar')).toBe('reunioes')
    expect(attr(tadeu ?? '', 'data-agent-avatar')).toBe('triagem')
    expect(attr(tarefas ?? '', 'data-agent-badge')).toBe('green')
    expect(tarefas).toContain('size-5')
    expect(texto(tadeu ?? '')).toBe('Tadeu')
    expect(apagado).toBe('<td class="py-1.5 pr-4 text-text-muted">Agente excluído</td>')
  })
})

describe('o personagem no cartão "Atendimento da conversa" (contrato 214)', () => {
  const linha = (out: string, campo: 'hoje' | 'depois'): string => trecho(out, 'p', `data-atendimento-${campo}`)

  it('CA5: trocar-agente mostra o rosto do agente de hoje em "Hoje" e o do novo em "Depois", sem mudar o texto', () => {
    const out = visto(card(conversa()))
    const hoje = linha(out, 'hoje')
    const depois = linha(out, 'depois')
    expect(attr(hoje, 'data-agent-avatar')).toBe('atendente')
    expect(attr(depois, 'data-agent-avatar')).toBe('suporte')
    expect(hoje).toContain('size-5')
    expect(hoje.indexOf('<img')).toBeGreaterThan(hoje.indexOf('Hoje:'))
    expect(hoje.indexOf('<img')).toBeLessThan(hoje.indexOf('Capi ·'))
    expect(texto(hoje)).toBe('Hoje: Capi · Rascunho · ligado')
    expect(texto(depois)).toBe('Depois: Gui · Rascunho · ligado')
  })

  it('CA5: pausar mostra o mesmo agente nas duas linhas', () => {
    const out = visto(card(conversa({ acao: 'pausar', agente: null, pausarAte: '2999-01-01T15:30:00.000Z' })))
    expect(attr(linha(out, 'hoje'), 'data-agent-avatar')).toBe('atendente')
    expect(attr(linha(out, 'depois'), 'data-agent-avatar')).toBe('atendente')
  })

  it('CA5: ligar sem atendimento hoje não tem rosto em "Hoje"; agente sem personagem ou fora do atendimento, nada antes do texto', () => {
    const ligar = visto(card(conversa({ acao: 'ligar', hoje: null, agente: { id: CAPI.id, name: CAPI.name } })))
    expect(linha(ligar, 'hoje')).not.toContain('<img')
    expect(texto(linha(ligar, 'hoje'))).toBe('Hoje: sem atendimento')
    expect(attr(linha(ligar, 'depois'), 'data-agent-avatar')).toBe('atendente')

    const semPersonagem = visto(card(conversa({ hoje: { agentId: RECADOS.id, agentName: RECADOS.name, enabled: true, mode: 'draft', identify: false, pausedUntil: null }, agente: { id: 'ag-apagado', name: 'Outro' } })))
    expect(linha(semPersonagem, 'hoje')).not.toContain('<img')
    expect(linha(semPersonagem, 'hoje')).not.toContain('lucide-bot')
    expect(linha(semPersonagem, 'depois')).not.toContain('<img')

    // Sem o atendimento lido, nada antes do texto (e o cartão de antes fica como era).
    useAtendimento.setState({ state: null, loaded: false })
    const semEstado = visto(card(conversa()))
    expect(linha(semEstado, 'hoje')).not.toContain('<img')
    expect(linha(semEstado, 'depois')).not.toContain('<img')
  })
})

describe('acessibilidade e forma (contrato 214, CA6)', () => {
  it('toda imagem tem alt vazio com aria-hidden, moldura com --radius-control, e nenhum HTML tem style=', () => {
    expect(vistos.length).toBeGreaterThan(10)
    const todas = vistos.flatMap(imgs)
    expect(todas.length).toBeGreaterThan(10)
    for (const img of todas) {
      expect(attr(img, 'alt')).toBe('')
      expect(attr(img, 'aria-hidden')).toBe('true')
    }
    for (const out of vistos) {
      expect(out).not.toMatch(/\sstyle=/)
      for (const moldura of out.match(/<span class="[^"]*"><img/g) ?? []) expect(moldura).toContain('rounded-[var(--radius-control)]')
    }
  })
})
