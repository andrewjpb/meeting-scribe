import { useEffect, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { chatSourcesOf, chatSourcesToKeep, chatWhatsAppModeOf, type ChatScope, type ChatSourceKind } from '@shared/chat'
import { settingsPath } from '@shared/routes'
import { WHATSAPP_RECENT_CHATS_MAX, WHATSAPP_RECENT_DAYS } from '@shared/whatsapp'
import { useSettings } from '../../app/settingsStore'
import { Switch } from '../../design/Switch'
import { useEmail } from '../email/emailStore'
import { useRedes } from '../redes/redesStore'
import { useWhatsApp } from '../whatsapp/whatsappStore'
import { WhatsAppScopeSection } from './WhatsAppScopeSection'

const SOURCE_TEXT: Readonly<Record<ChatSourceKind, { name: string; description: string }>> = {
  // Contrato 127 (R27): o texto do artboard 13.
  tarefas: { name: 'Tarefas', description: 'Abertas: vencidas, hoje, próximas e sem prazo (até 200), com os vínculos.' },
  // Contrato 187 (R17): a linha logo depois de Tarefas.
  boards: { name: 'Boards', description: 'Os boards salvos e os widgets de cada um (só a especificação, sem os dados).' },
  funil: { name: 'Funil', description: 'Etapas, oportunidades abertas, ganhas e perdidas dos últimos 90 dias e até 500 contatos.' },
  whatsapp: { name: 'WhatsApp', description: `As conversas com mensagem nos últimos ${WHATSAPP_RECENT_DAYS} dias (até ${WHATSAPP_RECENT_CHATS_MAX}), com o que está pendente de resposta.` },
  email: { name: 'Email', description: 'Os emails recebidos nos últimos 30 dias, com o que está pendente de resposta, e a busca em todas as pastas do servidor.' },
  redes: { name: 'Redes', description: 'Contas, as 10 últimas publicações com métricas e os comentários e mensagens não lidos.' },
  // Contrato 165: o texto; contrato 167: a linha, logo depois do Email.
  pastas: { name: 'Pastas', description: 'Arquivos das pastas que você escolheu em Configurações; só leitura' },
  automations: { name: 'Automações', description: 'Agentes, agendamentos e as últimas 20 execuções.' },
  guide: { name: 'Guia do app', description: 'Cada tela, cada aba de Configurações, os atalhos e o que cada recurso faz.' },
  internet: { name: 'Internet', description: 'Busca na web quando a pergunta pedir. Os links aparecem na resposta.' },
}

function SourceRow({ kind, checked, onChange, unavailable }: { kind: ChatSourceKind; checked: boolean; onChange: (checked: boolean) => void; unavailable?: ReactNode }) {
  const id = `chat-source-${kind}`
  return (
    <div data-chat-source={kind} data-chat-source-unavailable={unavailable ? '' : undefined} className="flex items-start justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-0.5">
        <span id={id} className="text-13 text-text">
          {SOURCE_TEXT[kind].name}
        </span>
        <span className="text-12 text-text-faint">{unavailable ?? SOURCE_TEXT[kind].description}</span>
      </div>
      <Switch checked={unavailable ? false : checked} onChange={onChange} labelledBy={id} disabled={unavailable !== undefined} />
    </div>
  )
}

/**
 * "Fontes" do painel "Contexto" do Assistente (contrato 25, CA2): além das reuniões, o WhatsApp (só com ele conectado
 * ou com conversas já escolhidas), o Email (contrato 45, só com conta de email), as Redes (contrato 76, só com conta do
 * Instagram), as Automações, o Guia do app e (contrato 26) a Internet, cada um com interruptor, todos ligados por padrão
 * menos as Redes. Contrato 117: o Funil, desligado por padrão (leva nomes, e-mails e telefones ao modelo). Contrato 127: as
 * Tarefas, a primeira e ligada por padrão. Contrato 167: as Pastas, desligadas por padrão e desabilitadas sem pasta escolhida.
 * No WhatsApp, "Conversas recentes" (o padrão) ou "Só estas conversas" (a escolha manual do contrato 24). O estado
 * atual (data, hora, fuso e conexões) vai sempre. A troca vale a partir da próxima pergunta.
 */
export function SourcesSection({ scope, onScope }: { scope: ChatScope; onScope: (scope: ChatScope) => void }) {
  const connected = useWhatsApp((state) => state.status?.state === 'connected')
  // Contrato 26: pela linha de comando a internet não existe (o app não teria como conferir cada página).
  const cli = useSettings((state) => state.settings.claudeTransport) === 'cli'
  const sources = chatSourcesOf(scope)
  const mode = chatWhatsAppModeOf(scope)
  const showWhatsApp = connected || (scope.whatsappChats?.length ?? 0) > 0
  // Contrato 45: o email só aparece com conta de email.
  const hasEmail = useEmail((state) => (state.accounts?.length ?? 0) > 0)
  // Contrato 76: as redes só aparecem com conta do Instagram.
  const hasRedes = useRedes((state) => (state.state?.accounts.length ?? 0) > 0)
  // Contrato 167: sem pasta escolhida, a linha das Pastas fica desabilitada e leva às Configurações › Claude.
  const hasFolders = useSettings((state) => state.settings.assistant.folders.length > 0)
  const navigate = useNavigate()

  useEffect(() => {
    if (connected) void useWhatsApp.getState().loadChats()
  }, [connected])

  const toggle = (kind: ChatSourceKind, on: boolean): void => {
    // Só o que difere do padrão fica guardado (as desligadas e, da Redes e do Funil, a ligada).
    const next = chatSourcesToKeep({ ...(scope.sources ?? {}), [kind]: on })
    const { sources: _sources, ...rest } = scope
    onScope(Object.keys(next).length ? { ...rest, sources: next } : rest)
  }
  const pickMode = (next: 'recent' | 'chosen'): void => {
    const { whatsappMode: _mode, whatsappChats: _chats, whatsappDays: _days, ...rest } = scope
    onScope(next === 'recent' ? rest : { ...rest, whatsappMode: 'chosen' })
  }

  return (
    <section aria-label="Fontes" data-chat-sources className="flex flex-col gap-2 border-b border-line px-3 py-3">
      <h3 className="label">Fontes</h3>
      <SourceRow kind="tarefas" checked={sources.tarefas} onChange={(on) => toggle('tarefas', on)} />
      <SourceRow kind="boards" checked={sources.boards} onChange={(on) => toggle('boards', on)} />
      <SourceRow kind="funil" checked={sources.funil} onChange={(on) => toggle('funil', on)} />
      {showWhatsApp && (
        <>
          <SourceRow kind="whatsapp" checked={sources.whatsapp} onChange={(on) => toggle('whatsapp', on)} />
          {sources.whatsapp && (
            <div role="radiogroup" aria-label="Quais conversas do WhatsApp" className="flex flex-col gap-1 pl-1">
              {(
                [
                  ['recent', 'Conversas recentes'],
                  ['chosen', 'Só estas conversas'],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={mode === value}
                  data-chat-whatsapp-mode={value}
                  onClick={() => pickMode(value)}
                  className={`no-drag flex h-7 items-center gap-2 rounded-[var(--radius-control)] px-1 text-left text-13 hover:bg-bg-sunken ${mode === value ? 'font-medium text-title' : 'text-text'}`}
                >
                  <span aria-hidden="true" className={`size-2 shrink-0 border ${mode === value ? 'border-accent bg-accent' : 'border-line-strong'}`} />
                  {label}
                </button>
              ))}
            </div>
          )}
          {sources.whatsapp && mode === 'chosen' && <WhatsAppScopeSection scope={scope} onScope={onScope} />}
        </>
      )}
      {hasEmail && <SourceRow kind="email" checked={sources.email} onChange={(on) => toggle('email', on)} />}
      <SourceRow
        kind="pastas"
        checked={sources.pastas}
        onChange={(on) => toggle('pastas', on)}
        unavailable={
          hasFolders ? undefined : (
            <>
              Nenhuma pasta escolhida ·{' '}
              <button
                type="button"
                data-action="chat-source-pastas-settings"
                onClick={() => void navigate(settingsPath('claude'))}
                className="no-drag text-accent underline decoration-1 underline-offset-3 hover:text-title"
              >
                Configurações
              </button>
            </>
          )
        }
      />
      {hasRedes && <SourceRow kind="redes" checked={sources.redes} onChange={(on) => toggle('redes', on)} />}
      <SourceRow kind="automations" checked={sources.automations} onChange={(on) => toggle('automations', on)} />
      <SourceRow kind="guide" checked={sources.guide} onChange={(on) => toggle('guide', on)} />
      <SourceRow kind="internet" checked={sources.internet} onChange={(on) => toggle('internet', on)} unavailable={cli ? 'Só com o motor ACP (Configurações › Claude)' : undefined} />
      <p className="text-12 text-text-faint">O estado do app (data, hora, fuso e conexões) vai sempre. Vale a partir da próxima pergunta.</p>
    </section>
  )
}
