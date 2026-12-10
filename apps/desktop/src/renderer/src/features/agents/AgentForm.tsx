// Formulário de agente (contrato 23, CA2): nome, descrição, ícone e cor, instruções (campo grande, com contador),
// modelo, "Pensar mais", escopo, saída padrão, "Pode pesquisar na internet" (contrato 26) e "Testar agora", que roda o agente do formulário (salvo ou não)
// com uma mensagem e mostra a resposta aqui mesmo, com raciocínio, passos e rodapé (componentes do chat 16).
// Conexões MCP só aparecem quando o contrato 21 existir. Contrato 213: o seletor "Personagem" no topo, o "Jeito" com
// os quatro atalhos depois da descrição e "Ícone e cor" num bloco que abre e fecha (vale quando não há personagem).
import { ArrowLeft, ChevronDown, ChevronRight, Play } from 'lucide-react'
import { useState } from 'react'
import {
  AGENT_COLORS,
  AGENT_DESCRIPTION_MAX,
  AGENT_ICONS,
  AGENT_INSTRUCTIONS_COUNTER_FROM,
  AGENT_INSTRUCTIONS_MAX,
  AGENT_MODEL_LABELS,
  AGENT_NAME_MAX,
  AGENT_OUTPUT_KINDS,
  AGENT_SCOPE_KINDS,
  AGENT_TONE_MAX,
  OUTPUT_LABELS,
  SCOPE_LABELS,
  TASK_MESSAGE_MAX,
  type Agent,
  type AgentInput,
  type AgentOutputKind,
  type AgentScopeKind,
} from '@shared/automations'
import { NOTE_COLOR_LABELS } from '@shared/meeting-notes'
import { CHARACTER_DEFAULT } from '@shared/personagens'
import { Button } from '../../design/Button'
import { Select, TextField } from '../../design/Field'
import { Icon } from '../../design/Icon'
import { COLOR_CLASS } from '../../design/StickyNote'
import { Segmented } from '../../design/Segmented'
import { Switch } from '../../design/Switch'
import { QUIET_BUTTON } from '../chat/ChatMessages'
import type { ChatMeetings } from '../chat/useChatMeetings'
import { AgentAvatar } from './AgentAvatar'
import { useAutomations } from './automationsStore'
import { blocoIconeAberto, escolherPersonagem, SeletorPersonagem } from './SeletorPersonagem'
import { AGENT_ICON_GLYPHS, AGENT_ICON_LABELS, AREA_CLASS, FormField, RunAnswer } from './parts'

const COUNT = new Intl.NumberFormat('pt-BR')

export function blankAgent(): AgentInput {
  return {
    id: null,
    name: '',
    description: '',
    icon: 'bot',
    color: 'blue',
    instructions: '',
    profile: 'claude',
    model: 'sonnet',
    thinkMore: false,
    scope: { kind: 'all' },
    web: false,
    funil: false,
    tarefas: false,
    mcpServers: [],
    output: { kind: 'chat' },
    // Contrato 213 (R2): agente novo nasce com o bem-te-vi e o Jeito vazio.
    character: CHARACTER_DEFAULT.automacoes,
    tone: '',
  }
}

/** Contrato 213 (D9, R4): os atalhos do Jeito, na ordem do quadro 04. Só trocam o texto do campo. */
export const JEITO_ATALHOS = [
  { id: 'direto', label: 'Direto', texto: 'Direto e objetivo, frases curtas e sem rodeios.' },
  { id: 'acolhedor', label: 'Acolhedor', texto: 'Acolhedor e gentil, escreve com calma e atenção.' },
  { id: 'formal', label: 'Formal', texto: 'Formal e respeitoso, sem gírias nem abreviações.' },
  { id: 'descontraido', label: 'Descontraído', texto: 'Descontraído e leve, como numa conversa entre colegas.' },
] as const

/** Clicar um atalho troca o texto inteiro do campo (D9); não grava nada. */
export function atalhoDoJeito(agent: AgentInput, id: (typeof JEITO_ATALHOS)[number]['id']): AgentInput {
  return { ...agent, tone: JEITO_ATALHOS.find((atalho) => atalho.id === id)?.texto ?? agent.tone }
}

/** O pedido de salvar: o agente do formulário com o Jeito aparado; `character` e `fromTemplate` vão como estão. */
export function pedidoDoAgente(agent: AgentInput): AgentInput {
  return agent.tone === undefined ? agent : { ...agent, tone: agent.tone.trim() }
}

export const salvarAgente = (agent: AgentInput): ReturnType<ReturnType<typeof useAutomations.getState>['saveAgent']> => useAutomations.getState().saveAgent(pedidoDoAgente(agent))

/** "Resumo da semana (cópia)", "(cópia 2)"…, até 40 caracteres. */
export function copyName(name: string, agents: readonly Pick<Agent, 'name'>[]): string {
  const taken = new Set(agents.map((agent) => agent.name.toLocaleLowerCase('pt-BR')))
  for (let n = 1; ; n++) {
    const suffix = n === 1 ? ' (cópia)' : ` (cópia ${n})`
    const candidate = `${name.slice(0, AGENT_NAME_MAX - suffix.length).trimEnd()}${suffix}`
    if (!taken.has(candidate.toLocaleLowerCase('pt-BR'))) return candidate
  }
}

export function AgentForm({ initial, meetings, onClose }: { initial: AgentInput; meetings: ChatMeetings; onClose: () => void }) {
  const models = useAutomations((state) => state.models)
  const mcp = useAutomations((state) => state.mcp)
  const [agent, setAgent] = useState<AgentInput>(initial)
  // Fechado por padrão quando há personagem; aberto quando `character` é `null` ou ausente.
  const [lookOpen, setLookOpen] = useState(initial.character === null || initial.character === undefined)
  const [failure, setFailure] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [testText, setTestText] = useState('')
  const [test, setTest] = useState<{ runId: string; prompt: string } | null>(null)
  const [testFailure, setTestFailure] = useState<string | null>(null)
  const testing = useAutomations((state) => (test ? state.live[test.runId] !== undefined && !state.finished[test.runId] : false))
  const patch = (next: Partial<AgentInput>): void => setAgent((current) => ({ ...current, ...next }))

  const meetingList = meetings.list ?? []
  const tone = agent.tone ?? ''
  const valid =
    agent.name.trim() !== '' &&
    agent.name.length <= AGENT_NAME_MAX &&
    agent.instructions.length <= AGENT_INSTRUCTIONS_MAX &&
    tone.length <= AGENT_TONE_MAX &&
    (agent.output.kind !== 'note' || Boolean(agent.output.meetingId) || agent.scope.kind !== 'none')

  const save = async (): Promise<void> => {
    setSaving(true)
    setFailure(null)
    const result = await salvarAgente(agent)
    setSaving(false)
    if (!result.ok) setFailure(result.reason)
    else onClose()
  }

  const runTest = async (): Promise<void> => {
    setTestFailure(null)
    const text = testText.trim()
    const started = await useAutomations.getState().testAgent({ ...agent, name: agent.name.trim() || 'Agente sem nome' }, text)
    if ('reason' in started) setTestFailure(started.reason)
    else setTest({ runId: started.runId, prompt: text })
  }

  const scopeOptions = AGENT_SCOPE_KINDS.map((kind) => ({ value: kind, label: SCOPE_LABELS[kind] }))
  const outputOptions = AGENT_OUTPUT_KINDS.map((kind) => ({ value: kind, label: OUTPUT_LABELS[kind] }))
  const meetingOptions = [{ value: '', label: 'Escolha a reunião' }, ...meetingList.map((entry) => ({ value: entry.meeting.id, label: entry.meeting.title }))]
  const chosen = new Set(agent.scope.meetingIds ?? [])

  return (
    <div data-agent-form className="flex max-w-[760px] flex-col gap-4">
      <div className="flex items-center gap-2">
        <button type="button" data-action="agent-form-back" onClick={onClose} className={QUIET_BUTTON}>
          <Icon icon={ArrowLeft} size={14} />
          Agentes
        </button>
        <h2 className="text-15 font-bold text-title">{initial.id ? 'Editar agente' : 'Novo agente'}</h2>
      </div>

      <SeletorPersonagem
        value={agent.character ?? null}
        labelId="agent-character"
        hint="Num agente novo, o personagem preenche o nome e o jeito sugeridos. O que você já escreveu não muda."
        onChange={(character) => {
          setAgent((current) => escolherPersonagem(current, character))
          setLookOpen((open) => blocoIconeAberto(open, character))
        }}
      />

      <FormField label="Nome" htmlFor="agent-name">
        <TextField id="agent-name" value={agent.name} onChange={(name) => patch({ name })} maxLength={AGENT_NAME_MAX} placeholder="Ex.: Resumo da semana" />
      </FormField>
      <FormField label="Descrição" htmlFor="agent-description">
        <TextField id="agent-description" value={agent.description} onChange={(description) => patch({ description })} maxLength={AGENT_DESCRIPTION_MAX} placeholder="O que este agente faz, numa frase" />
      </FormField>

      <div className="flex flex-col gap-1.5 [&>input]:flex-none" data-form-field="Jeito">
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor="agent-tone" className="text-13 font-medium text-text">
            Jeito
          </label>
          <span className="text-12 text-text-muted tabular" data-agent-tone-count>
            {COUNT.format(tone.length)}/{COUNT.format(AGENT_TONE_MAX)}
          </span>
        </div>
        <TextField id="agent-tone" value={tone} onChange={(next) => patch({ tone: next })} maxLength={AGENT_TONE_MAX} placeholder="Ex.: Direto e objetivo, frases curtas" />
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-12 text-text-muted">Atalhos</span>
          {JEITO_ATALHOS.map((atalho) => (
            <button
              key={atalho.id}
              type="button"
              data-agent-tone-atalho={atalho.id}
              onClick={() => setAgent((current) => atalhoDoJeito(current, atalho.id))}
              className="no-drag inline-flex h-7 shrink-0 items-center rounded-[var(--radius-control)] border border-line-strong bg-bg-raised px-2.5 text-13 font-medium whitespace-nowrap text-title transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out)] hover:bg-bg-sunken active:bg-line"
            >
              {atalho.label}
            </button>
          ))}
        </div>
        <p className="text-12 text-text-muted">Como ele escreve. Entra nas instruções como estilo, depois das regras. Os atalhos só preenchem o campo.</p>
      </div>

      <div className="flex flex-col rounded-[var(--radius-panel)] border border-line" data-form-field="Ícone e cor">
        <button
          type="button"
          aria-expanded={lookOpen}
          aria-controls="agent-look-panel"
          data-agent-look-toggle
          onClick={() => setLookOpen((open) => !open)}
          className="no-drag flex h-10 items-center gap-2 px-3 text-left hover:bg-bg-sunken"
        >
          <Icon icon={lookOpen ? ChevronDown : ChevronRight} size={14} />
          <span id="agent-look" className="text-13 font-medium text-text">
            Ícone e cor
          </span>
          <AgentAvatar size={20} character={null} fallback={{ kind: 'automacoes', icon: agent.icon, color: agent.color }} />
          <span className="ml-auto truncate text-12 text-text-muted">Vale quando o agente está sem personagem.</span>
        </button>
        {/* Fechado, o bloco só some da tela (`hidden`): os botões continuam no documento, como o smoke espera. */}
        <div id="agent-look-panel" hidden={!lookOpen} className="border-t border-line px-3 py-3">
          <div className="flex flex-wrap items-center gap-4" role="group" aria-labelledby="agent-look">
            <div className="flex gap-1">
              {AGENT_ICONS.map((icon) => (
                <button
                  key={icon}
                  type="button"
                  data-agent-icon={icon}
                  aria-pressed={agent.icon === icon}
                  aria-label={AGENT_ICON_LABELS[icon]}
                  onClick={() => patch({ icon })}
                  className={`no-drag flex size-8 items-center justify-center rounded-[var(--radius-control)] border transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out)] ${agent.icon === icon ? 'border-title bg-bg-sunken text-title' : 'border-line text-text-muted hover:bg-bg-sunken'}`}
                >
                  <Icon icon={AGENT_ICON_GLYPHS[icon]} />
                </button>
              ))}
            </div>
            <div className="flex gap-1.5">
              {AGENT_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  data-agent-color={color}
                  aria-pressed={agent.color === color}
                  aria-label={NOTE_COLOR_LABELS[color]}
                  onClick={() => patch({ color })}
                  className={`no-drag size-6 rounded-[var(--radius-control)] border-2 ${COLOR_CLASS[color].swatch} ${agent.color === color ? 'border-title' : COLOR_CLASS[color].edge}`}
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      <FormField
        label="Instruções"
        htmlFor="agent-instructions"
        hint={
          <>
            O que o agente deve fazer a cada pedido. Ele lê as reuniões do escopo, sem escrever nada e sem enviar nada a ninguém.
            {agent.instructions.length >= AGENT_INSTRUCTIONS_COUNTER_FROM && (
              <span data-agent-instructions-count className="ml-2 tabular">
                {COUNT.format(agent.instructions.length)} / {COUNT.format(AGENT_INSTRUCTIONS_MAX)}
              </span>
            )}
          </>
        }
      >
        <textarea id="agent-instructions" rows={10} value={agent.instructions} maxLength={AGENT_INSTRUCTIONS_MAX} onChange={(event) => patch({ instructions: event.target.value })} className={AREA_CLASS} />
      </FormField>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-4">
        <FormField label="Modelo" labelId="agent-model">
          <Segmented value={agent.model} options={models.map((model) => ({ value: model, label: AGENT_MODEL_LABELS[model] }))} labelledBy="agent-model" dataName="agent-model-option" onChange={(model) => patch({ model })} />
        </FormField>
        <FormField label="Pensar mais" labelId="agent-think-more" hint="O modelo raciocina mais antes de responder. Demora mais.">
          <Switch checked={agent.thinkMore} labelledBy="agent-think-more" onChange={(thinkMore) => patch({ thinkMore })} />
        </FormField>
      </div>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-4">
        <FormField label="Escopo" htmlFor="agent-scope" hint="As reuniões que o agente lê.">
          <Select
            id="agent-scope"
            value={agent.scope.kind}
            options={scopeOptions}
            onChange={(kind: AgentScopeKind) => patch({ scope: kind === 'meetings' ? { kind, meetingIds: agent.scope.meetingIds ?? [] } : { kind } })}
          />
        </FormField>
        <FormField label="Saída padrão" htmlFor="agent-output" hint="Toda execução também fica em Execuções.">
          <Select id="agent-output" value={agent.output.kind} options={outputOptions} onChange={(kind: AgentOutputKind) => patch({ output: kind === 'note' ? { kind, meetingId: agent.output.meetingId ?? null } : { kind } })} />
        </FormField>
      </div>

      <FormField label="Pode pesquisar na internet" labelId="agent-web" hint="Busca na web e abre as páginas que encontrar. Não abre endereços inventados.">
        <div data-agent-web>
          <Switch checked={agent.web} labelledBy="agent-web" onChange={(web) => patch({ web })} />
        </div>
      </FormField>

      <FormField label="Pode ler o funil" labelId="agent-funil" hint="Recebe FUNIL.md com as oportunidades e os contatos em cada execução.">
        <div data-agent-funil>
          <Switch checked={agent.funil} labelledBy="agent-funil" onChange={(funil) => patch({ funil })} />
        </div>
      </FormField>

      <FormField label="Pode ler as tarefas" labelId="agent-tarefas" hint="Recebe TAREFAS.md com as tarefas abertas (vencidas, hoje, próximas e sem prazo) em cada execução.">
        <div data-agent-tarefas>
          <Switch checked={agent.tarefas} labelledBy="agent-tarefas" onChange={(tarefas) => patch({ tarefas })} />
        </div>
      </FormField>

      {agent.scope.kind === 'meetings' && (
        <fieldset data-agent-scope-meetings className="flex max-h-56 flex-col gap-1 overflow-y-auto rounded-[var(--radius-panel)] border border-line-strong p-3">
          <legend className="px-1 text-12 text-text-muted">Reuniões escolhidas</legend>
          {meetingList.length === 0 && <p className="text-12 text-text-muted">Nenhuma reunião neste Mac.</p>}
          {meetingList.map((entry) => (
            <label key={entry.meeting.id} className="flex items-center gap-2 text-13 text-text">
              <input
                type="checkbox"
                checked={chosen.has(entry.meeting.id)}
                onChange={(event) => {
                  const next = new Set(chosen)
                  if (event.target.checked) next.add(entry.meeting.id)
                  else next.delete(entry.meeting.id)
                  patch({ scope: { kind: 'meetings', meetingIds: [...next] } })
                }}
              />
              <span className="truncate">{entry.meeting.title}</span>
            </label>
          ))}
        </fieldset>
      )}

      {agent.output.kind === 'note' && (
        <FormField label="Reunião do post-it" htmlFor="agent-output-meeting" hint="Nos agendamentos “Depois de cada reunião”, o post-it vai para a reunião que acabou.">
          <Select id="agent-output-meeting" value={agent.output.meetingId ?? ''} options={meetingOptions} onChange={(meetingId) => patch({ output: { kind: 'note', meetingId: meetingId || null } })} />
        </FormField>
      )}

      {/* Contrato 21: as conexões MCP do agente aparecem aqui quando existirem. */}
      {mcp && <FormField label="Conexões MCP">{null}</FormField>}

      {failure && (
        <p role="alert" data-agent-form-error className="text-13 text-rec">
          {failure}
        </p>
      )}
      <div className="flex items-center gap-2">
        <Button action="agent-save" onClick={() => void save()} disabled={!valid || saving}>
          Salvar agente
        </Button>
        <Button action="agent-cancel" variant="secondary" onClick={onClose}>
          Cancelar
        </Button>
      </div>

      <section aria-label="Testar agora" data-agent-test className="flex flex-col gap-2 border-t border-line pt-4">
        <h3 className="text-14 leading-5 font-semibold text-title">Testar agora</h3>
        <p className="text-12 text-text-muted">Roda o agente como está no formulário, sem salvar, e mostra a resposta aqui. Não entra em Execuções.</p>
        <textarea
          id="agent-test-text"
          aria-label="Mensagem para o teste"
          rows={3}
          value={testText}
          maxLength={TASK_MESSAGE_MAX}
          placeholder="Ex.: O que ficou decidido esta semana?"
          onChange={(event) => setTestText(event.target.value)}
          className={AREA_CLASS}
        />
        <div>
          <Button action="agent-test" variant="secondary" icon={Play} onClick={() => void runTest()} disabled={!testText.trim() || testing}>
            {testing ? 'Testando…' : 'Testar agora'}
          </Button>
        </div>
        {testFailure && <p className="text-13 text-rec">{testFailure}</p>}
        {test && <RunAnswer runId={test.runId} prompt={test.prompt} meetings={meetings} />}
      </section>
    </div>
  )
}
