// Contrato 193: o atendimento do WhatsApp nos cartões do Assistente. `AtendimentoModoCampos` é o bloco do Modo (D15,
// mockups 01, 02, 03 e 07), usado pelo "Criar agente de atendimento" (`ActionCards.tsx`) e pelo "Atendimento da conversa"
// (D16, mockups 04, 05 e 06), que mora aqui no padrão de `BoardCards.tsx`. A caixa do risco é só do componente: nasce
// desmarcada, nunca vem do main e volta a desmarcada quando o modo volta a Rascunho. Nada grava sem o clique, pelo
// `scribe:chat-action-atendimento`, que confere tudo de novo no main.
import { Bot, Check, TriangleAlert } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import type { AtendimentoConversaAcao, ChatActionAtendimentoConversa, ChatActionRef } from '@shared/assistant'
import type { AtendimentoMode } from '@shared/atendimento'
import { isCharacterId } from '@shared/personagens'
import { ROUTE_PATHS, settingsPath, WHATSAPP_RITMO_ANCHOR, type WhatsAppNavigationState } from '@shared/routes'
import { Button } from '../../design/Button'
import { Icon } from '../../design/Icon'
import { Segmented } from '../../design/Segmented'
import { Switch } from '../../design/Switch'
import { useSettings } from '../../app/settingsStore'
import { AgentAvatar } from '../agents/AgentAvatar'
import { useAtendimento } from '../atendimento/atendimentoStore'
import { RISCO_CLIENTE, RISCO_DIMINUIR, RISCO_MESMO_ASSIM, RISCO_TITULO, riscoLinhas } from '../atendimento/riscoTextos'
import { aceiteAposMudanca, ATENDIMENTO_CONVERSA_COM_MODO, atendimentoConversaPedido, hojeDepoisTexto, opcoesTexto, podeConfirmar, riscoDoCartao, ritmoLinha, type AtendimentoEscolha } from './atendimentoCard'
import { CARD, CardError, DismissButton, Outcome } from './ActionCards'
import { useChat } from './chatStore'

/** Os rótulos do painel da conversa (`AtendimentoPanel.tsx`). */
const MODOS: readonly { value: AtendimentoMode; label: string }[] = [
  { value: 'draft', label: 'Rascunho para eu aprovar' },
  { value: 'auto', label: 'Responder sozinho' },
]

/** O texto da caixa do aceite (aprovado nos mockups). */
export const ATENDIMENTO_ACEITE_TEXTO = 'Entendo o risco e quero que ele envie sozinho'

const LINK = 'text-12 text-accent underline decoration-1 underline-offset-3 hover:text-title'

/** Abre a conversa no WhatsApp; com `painel`, já com o painel do atendimento aberto (D17). */
function useAbrirConversa(chatId: string | null): (painel: boolean) => void {
  const navigate = useNavigate()
  return (painel) => {
    if (!chatId) return
    const state: WhatsAppNavigationState = { chatId, ...(painel ? { atendimento: true as const } : {}) }
    void navigate(ROUTE_PATHS.whatsapp, { state })
  }
}

interface AtendimentoModoCamposProps {
  chatId: string
  escolha: AtendimentoEscolha
  opcoes: ChatActionAtendimentoConversa['opcoes']
  disabled: boolean
  onChange: (escolha: AtendimentoEscolha) => void
}

/**
 * Contrato 193 (D15, CA1, CA2): "Modo" com as duas opções do painel, "Apresenta-se como assistente" com a dica do painel, a
 * linha só leitura das opções com "Ajustar no painel da conversa" e, em "Responder sozinho", o aviso do painel e a caixa
 * do aceite. Trocar para Rascunho desmarca a caixa. Contrato 207 (R10, mockup 06): antes das opções, a linha só leitura
 * do ritmo que vai valer; com o ritmo padrão, "Mudar o ritmo" só navega até a seção do ritmo nas Configurações (o
 * cartão não muda o ritmo). O aviso descreve o ritmo que vale (`riscoLinhas`, Decisão 1).
 */
export function AtendimentoModoCampos({ chatId, escolha, opcoes, disabled, onChange }: AtendimentoModoCamposProps) {
  const ids = useId()
  const abrir = useAbrirConversa(chatId)
  const auto = escolha.modo === 'auto'
  const ritmo = useSettings((store) => store.settings.whatsappRitmo)
  const linhaRitmo = ritmoLinha(opcoes, ritmo)
  const linhas = riscoLinhas(riscoDoCartao(opcoes, ritmo))
  return (
    <div data-atendimento-card-modo-campos className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3">
        <span id={`${ids}-modo`} className="w-11 shrink-0 text-12 font-medium text-text-muted">
          Modo
        </span>
        <Segmented
          value={escolha.modo}
          options={MODOS}
          labelledBy={`${ids}-modo`}
          dataName="atendimento-card-modo"
          disabled={disabled}
          onChange={(modo) => onChange({ ...escolha, modo, aceite: modo === 'auto' ? escolha.aceite : false })}
        />
      </div>
      <div data-atendimento-card-identificar={escolha.identificar ? 'on' : 'off'} className="flex flex-col gap-0.5">
        <div className="flex items-center justify-between gap-3">
          <span id={`${ids}-identificar`} className="text-13 text-text">
            Apresenta-se como assistente
          </span>
          <Switch checked={escolha.identificar} onChange={(identificar) => onChange({ ...escolha, identificar })} labelledBy={`${ids}-identificar`} action="atendimento-card-identificar" disabled={disabled} />
        </div>
        <p className="text-12 text-text-muted">A primeira resposta do dia começa com “Aqui é o assistente”.</p>
      </div>
      <p data-atendimento-card-ritmo className="text-12 text-text-muted">
        {linhaRitmo.texto}
        {linhaRitmo.link && (
          <>
            {' '}·{' '}
            <Link to={settingsPath('contas', WHATSAPP_RITMO_ANCHOR)} data-action="chat-action-atendimento-ritmo" draggable={false} className={LINK}>
              Mudar o ritmo
            </Link>
          </>
        )}
      </p>
      <p data-atendimento-card-opcoes className="text-12 text-text-muted">
        {opcoesTexto(opcoes)} ·{' '}
        <button type="button" data-action="chat-action-atendimento-ajustar" onClick={() => abrir(true)} className={LINK}>
          Ajustar no painel da conversa
        </button>
      </p>
      {auto && (
        <>
          <div data-atendimento-card-risco-aviso className="flex items-start gap-2.5 border-l-3 border-title bg-bg-sunken px-3 py-2 text-13 text-pretty">
            <Icon icon={TriangleAlert} className="mt-0.5 shrink-0 text-rec" />
            <div className="flex min-w-0 flex-col gap-1.5">
              <p className="font-medium text-title">{RISCO_TITULO}</p>
              <p className="text-text">{RISCO_CLIENTE}</p>
              <p className="text-text">{RISCO_DIMINUIR}</p>
              <ul data-atendimento-card-risco-lista className="flex flex-col gap-1">
                {linhas.map((linha) => (
                  <li key={linha} className="flex gap-2 text-text">
                    <span aria-hidden="true" className="mt-[9px] size-1 shrink-0 bg-text-faint" />
                    <span className="min-w-0">{linha}</span>
                  </li>
                ))}
              </ul>
              <p className="text-text-muted">{RISCO_MESMO_ASSIM}</p>
            </div>
          </div>
          <label className="flex cursor-default items-center gap-2 rounded-[var(--radius-control)] border border-line-strong px-3 py-2 text-13 font-medium text-title">
            <input
              type="checkbox"
              data-atendimento-card-risco
              checked={escolha.aceite}
              disabled={disabled}
              onChange={(event) => onChange({ ...escolha, aceite: event.target.checked })}
              className="no-drag size-4 shrink-0 accent-accent"
            />
            {ATENDIMENTO_ACEITE_TEXTO}
          </label>
        </>
      )}
    </div>
  )
}

/** O título do cartão pela ação (CA6). */
const CONVERSA_TITULOS: Readonly<Record<AtendimentoConversaAcao, string>> = {
  ligar: 'Ligar atendimento',
  'trocar-agente': 'Trocar agente',
  'trocar-modo': 'Trocar modo',
  pausar: 'Pausar atendimento',
  desligar: 'Desligar atendimento',
}

/** Os erros do canal (o clique não chegou a gravar), no padrão de `BOARD_CARD_ERRORS`. */
const CONVERSA_CARD_ERRORS: Record<string, string> = {
  done: 'Este cartão já foi usado.',
  missing: 'Esta conversa não existe mais.',
  invalid: 'Não foi possível salvar o atendimento. Tente de novo.',
}

/**
 * Uma linha "Hoje"/"Depois": o rótulo numa coluna e o valor (cinza quando não há atendimento). Contrato 214 (R8): com o
 * agente da linha achado no atendimento e com personagem, o rosto em 20 px antes do valor; senão, nada.
 */
function HojeDepoisLinha({ campo, rotulo, valor, agentId }: { campo: 'hoje' | 'depois'; rotulo: string; valor: string; agentId: string | null }) {
  const character = useAtendimento((store) => (agentId ? store.state?.agents.find((agent) => agent.id === agentId)?.character : undefined))
  const semAtendimento = valor === 'sem atendimento'
  return (
    <p {...{ [`data-atendimento-${campo}`]: '' }} className="text-13 leading-5">
      <span className="inline-block w-[52px] text-12 font-medium text-text-muted">{rotulo}:</span>{' '}
      {!semAtendimento && isCharacterId(character) && (
        <span className="mr-1.5 inline-flex align-top">
          <AgentAvatar key={character} size={20} character={character} fallback={{ kind: 'atendimento' }} decorative />
        </span>
      )}
      <span className={semAtendimento ? 'text-text-muted' : 'text-text'}>{valor}</span>
    </p>
  )
}

/**
 * Contrato 193 (D16, CA6 a CA10, mockups 04, 05 e 06): "Atendimento da conversa". O título pela ação, a conversa e o
 * telefone do app; "Hoje" e "Depois" (recalculado quando o modo muda); em `ligar` e `trocar-*`, o bloco do Modo com as
 * opções que a conversa já tem; em `pausar` e `desligar`, nada disso. "Confirmar" grava pelo main; feito, o resultado e
 * "Abrir a conversa".
 */
export function AtendimentoConversaCard({ action, actionRef }: { action: ChatActionAtendimentoConversa; actionRef: ChatActionRef }) {
  const [escolha, setEscolha] = useState<AtendimentoEscolha>({ modo: action.modo, identificar: action.identificar, aceite: false })
  // Devolução do 193: o estado do cartão mudou: a caixa do risco volta a desmarcada (ajustado durante a renderização).
  const [status, setStatus] = useState(action.status)
  if (status !== action.status) {
    setStatus(action.status)
    const aceite = aceiteAposMudanca({ status, bind: true }, { status: action.status, bind: true }, escolha.aceite)
    if (aceite !== escolha.aceite) setEscolha({ ...escolha, aceite })
  }
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const abrir = useAbrirConversa(action.chat.id)
  const proposed = action.status === 'proposed'
  const comModo = ATENDIMENTO_CONVERSA_COM_MODO.has(action.acao)
  const { hoje, depois } = hojeDepoisTexto(action, escolha.modo, new Date())
  const pode = podeConfirmar(action, escolha)
  // Contrato 214: os personagens das linhas "Hoje" e "Depois" vêm do atendimento; fora do WhatsApp ele pode não ter sido lido.
  const atendimentoLido = useAtendimento((store) => store.loaded)
  useEffect(() => {
    if (!atendimentoLido) void useAtendimento.getState().load()
  }, [atendimentoLido])

  const confirm = async (): Promise<void> => {
    const pedido = atendimentoConversaPedido(action, escolha)
    if (busy || !pode || !pedido) return
    setBusy(true)
    setFailure(null)
    const result = await useChat.getState().atendimentoAction(actionRef, pedido)
    setBusy(false)
    if (!result.ok) setFailure(CONVERSA_CARD_ERRORS[result.error] ?? CONVERSA_CARD_ERRORS['invalid'] ?? '')
  }

  return (
    <div data-chat-action="atendimento-conversa" data-chat-action-status={action.status} data-chat-action-acao={action.acao} className={CARD}>
      <p className="flex items-center gap-2 text-13 font-medium text-title">
        <Icon icon={Bot} size={14} className="shrink-0 text-text-muted" />
        <span data-chat-action-title className="min-w-0 flex-1 truncate">
          {CONVERSA_TITULOS[action.acao]} · {action.chat.name}
        </span>
        {action.chat.phone && <span className="shrink-0 text-12 font-normal text-text-muted tabular">{action.chat.phone}</span>}
      </p>
      {proposed ? (
        <div className="flex flex-col gap-2 pl-[22px]">
          <div className="flex flex-col gap-0.5">
            <HojeDepoisLinha campo="hoje" rotulo="Hoje" valor={hoje} agentId={action.hoje?.agentId ?? null} />
            <HojeDepoisLinha campo="depois" rotulo="Depois" valor={depois} agentId={action.agente?.id ?? action.hoje?.agentId ?? null} />
          </div>
          {comModo && <AtendimentoModoCampos chatId={action.chat.id} escolha={escolha} opcoes={action.opcoes} disabled={busy} onChange={setEscolha} />}
          {action.error && <CardError text={action.error} />}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button action="chat-action-atendimento-conversa" icon={Check} onClick={() => void confirm()} disabled={busy || !pode}>
              {busy ? 'Confirmando…' : 'Confirmar'}
            </Button>
            <DismissButton actionRef={actionRef} disabled={busy} />
          </div>
        </div>
      ) : action.status === 'failed' ? (
        <div className="pl-[22px]">{action.error && <CardError text={action.error} />}</div>
      ) : (
        <div className="flex flex-wrap items-center gap-1.5 pl-[22px]">
          <Outcome action={action} />
          {action.status === 'done' && (
            <>
              <span aria-hidden="true" className="text-12 text-text-faint">
                ·
              </span>
              <button type="button" data-action="chat-action-atendimento-open-chat" onClick={() => abrir(false)} className={LINK}>
                Abrir a conversa
              </button>
            </>
          )}
        </div>
      )}
      {failure && (
        <p role="alert" data-chat-action-failure className="pl-[22px] text-12 text-rec">
          {failure}
        </p>
      )}
    </div>
  )
}
