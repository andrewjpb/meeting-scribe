// Contrato 193: o atendimento do WhatsApp nos cartões do Assistente. `AtendimentoModoCampos` é o bloco do Modo (D15,
// mockups 01, 02, 03 e 07), usado pelo "Criar agente de atendimento" (`ActionCards.tsx`) e pelo "Atendimento da conversa"
// (D16, mockups 04, 05 e 06), que mora aqui no padrão de `BoardCards.tsx`. A caixa do risco é só do componente: nasce
// desmarcada, nunca vem do main e volta a desmarcada quando o modo volta a Rascunho. Nada grava sem o clique, pelo
// `scribe:chat-action-atendimento`, que confere tudo de novo no main. Contrato 238: o "Editar agente de atendimento"
// (quadros 01, 02 e 03 de `docs/specs/assistente-edita-atendimento/mockups/`), com o antes e o depois de cada campo que muda.
// Contrato 239 (quadros 04, 05 e 06 do mesmo desenho): no cartão da conversa, a nota da pausa com "Retomar agora" no `ligar`,
// o `retomar` com a frase do que ele não faz e a `pausa-resposta` com "Pausar | Não pausar" e os minutos.
import { ArrowRight, Bot, Check, CircleAlert, Info, Pause, Pencil, TriangleAlert } from 'lucide-react'
import { useEffect, useId, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import {
  ATENDIMENTO_AGENTE_NADA_MUDA_TEXT,
  ATENDIMENTO_EDITAR_TITULO,
  ATENDIMENTO_NOME_EXISTE_TEXT,
  ATENDIMENTO_RETOMAR_FRASE,
  atendimentoEditarValeText,
  atendimentoPausaRespostaLabel,
  pausaRespostaDeHoje,
  type AtendimentoAgenteCampos,
  type AtendimentoConversaAcao,
  type ChatActionAtendimentoConversa,
  type ChatActionAtendimentoEditar,
  type ChatActionRef,
} from '@shared/assistant'
import {
  ATENDIMENTO_INSTRUCTIONS_MAX,
  ATENDIMENTO_MODELS,
  ATENDIMENTO_NAME_MAX,
  ATENDIMENTO_NEVER_MAX,
  ATENDIMENTO_PAUSE_ON_MY_REPLY_MAX,
  ATENDIMENTO_TONE_MAX,
  type AtendimentoMode,
} from '@shared/atendimento'
import { isCharacterId } from '@shared/personagens'
import { ROUTE_PATHS, settingsPath, WHATSAPP_RITMO_ANCHOR, type WhatsAppNavigationState } from '@shared/routes'
import { Button } from '../../design/Button'
import { CONTROL_CLASS } from '../../design/Field'
import { Icon } from '../../design/Icon'
import { Note } from '../../design/Note'
import { Segmented } from '../../design/Segmented'
import { Switch } from '../../design/Switch'
import { useSettings } from '../../app/settingsStore'
import { AgentAvatar } from '../agents/AgentAvatar'
import { useAutomations } from '../agents/automationsStore'
import { useAtendimento } from '../atendimento/atendimentoStore'
import { ATENDIMENTO_MODEL_LABELS } from '../atendimento/format'
import { untilLabel } from '../atendimento/status'
import { RISCO_CLIENTE, RISCO_DIMINUIR, RISCO_MESMO_ASSIM, RISCO_TITULO, riscoLinhas } from '../atendimento/riscoTextos'
import {
  aceiteAposMudanca,
  ATENDIMENTO_CONVERSA_COM_MODO,
  atendimentoCardForm,
  atendimentoConversaExtra,
  atendimentoConversaPedido,
  atendimentoEditarIgualAntes,
  atendimentoEditarMudancas,
  atendimentoEditarNomeDeOutro,
  atendimentoEditarNomeTomado,
  atendimentoEditarPedido,
  comRetomarAgora,
  hojeDepoisTexto,
  opcoesTexto,
  pausaRespostaMinutos,
  podeConfirmar,
  podeSalvarEdicao,
  riscoDoCartao,
  ritmoLinha,
  type AtendimentoCardForm,
  type AtendimentoConversaExtra,
  type AtendimentoEditarCampo,
  type AtendimentoEscolha,
} from './atendimentoCard'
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
  // Contrato 239 (quadros 05 e 06).
  retomar: 'Retomar atendimento',
  'pausa-resposta': 'Ajustar a pausa',
}

/** Contrato 239 (quadro 06): o segmentado "Pausar | Não pausar" (o 0 do painel é "Não pausar"). */
const PAUSA_RESPOSTA_OPCOES: readonly { value: 'pausar' | 'nao-pausar'; label: string }[] = [
  { value: 'pausar', label: 'Pausar' },
  { value: 'nao-pausar', label: 'Não pausar' },
]
/** O campo de minutos do painel da conversa (`AtendimentoPanel.tsx`). */
const MINUTOS_CLASS = `${CONTROL_CLASS} w-14 px-2 text-center tabular select-text`

/**
 * Contrato 239 (R8, quadro 04): a nota da pausa do painel ("Pausado até 12:13 porque você respondeu.") com a caixa "Retomar
 * agora" (marcada por padrão) e a frase do que retomar não faz.
 */
function NotaDaPausa({ ate, retomar, disabled, onChange }: { ate: string; retomar: boolean; disabled: boolean; onChange: (retomar: boolean) => void }) {
  return (
    <div data-atendimento-conversa-pausa>
      <Note
        id="atendimento-conversa-pausa"
        icon={Pause}
        layout="stacked"
        action={
          <>
            <label className="flex items-center gap-2 text-13 text-text">
              <input
                type="checkbox"
                data-atendimento-conversa-retomar
                checked={retomar}
                disabled={disabled}
                onChange={(event) => onChange(event.target.checked)}
                className="no-drag size-4 shrink-0 accent-accent"
              />
              Retomar agora
            </label>
            <p className="text-12 text-text-muted">{ATENDIMENTO_RETOMAR_FRASE}</p>
          </>
        }
      >
        Pausado até {ate} porque você respondeu.
      </Note>
    </div>
  )
}

/**
 * Contrato 239 (R9, CA5, quadro 06): "Pausar quando eu responder" com "60 min → Não pausar" e o segmentado "Pausar | Não
 * pausar"; em "Pausar", ao lado, o campo de minutos do painel (os mesmos limites). Feito, só o antes e o depois.
 */
function PausaResposta({ antes, extra, editavel, disabled, onChange }: { antes: number | null; extra: AtendimentoConversaExtra; editavel: boolean; disabled: boolean; onChange: (extra: AtendimentoConversaExtra) => void }) {
  const ids = useId()
  const minutos = pausaRespostaMinutos(extra.pausa)
  const depois = minutos === null ? null : atendimentoPausaRespostaLabel(minutos)
  return (
    <div data-atendimento-conversa-pausa-resposta={extra.pausa.pausar ? 'pausar' : 'nao-pausar'} className="flex flex-col gap-1.5">
      <p id={`${ids}-rotulo`} className="text-12 font-medium text-text-muted">
        Pausar quando eu responder
      </p>
      <p className="flex flex-wrap items-center gap-2 text-13 leading-5">
        <span data-atendimento-conversa-pausa-antes className="text-text-muted">
          {antes === null ? '—' : atendimentoPausaRespostaLabel(antes)}
        </span>
        <Icon icon={ArrowRight} size={14} className="shrink-0 text-text-faint" />
        <span data-atendimento-conversa-pausa-depois className={editavel ? 'font-medium text-title' : 'text-text-muted'}>
          {depois ?? '—'}
        </span>
      </p>
      {editavel && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <Segmented
              value={extra.pausa.pausar ? 'pausar' : 'nao-pausar'}
              options={PAUSA_RESPOSTA_OPCOES}
              labelledBy={`${ids}-rotulo`}
              dataName="atendimento-conversa-pausa-resposta-opcao"
              disabled={disabled}
              onChange={(valor) => onChange({ ...extra, pausa: { ...extra.pausa, pausar: valor === 'pausar' } })}
            />
            {extra.pausa.pausar && (
              <span className="flex items-center gap-2 text-13 text-text">
                <input
                  type="text"
                  inputMode="numeric"
                  aria-labelledby={`${ids}-rotulo`}
                  aria-invalid={minutos === null || undefined}
                  data-atendimento-conversa-pausa-minutos
                  value={extra.pausa.minutos}
                  disabled={disabled}
                  onChange={(event) => onChange({ ...extra, pausa: { ...extra.pausa, minutos: event.target.value } })}
                  className={MINUTOS_CLASS}
                />
                minutos
              </span>
            )}
          </div>
          {minutos === null && (
            <p role="alert" className="text-12 text-rec">
              Use minutos inteiros de 0 a {ATENDIMENTO_PAUSE_ON_MY_REPLY_MAX}.
            </p>
          )}
        </>
      )}
    </div>
  )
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
  // Contrato 239: a caixa "Retomar agora" e o "Pausar quando eu responder" da tela.
  const [extra, setExtra] = useState<AtendimentoConversaExtra>(() => atendimentoConversaExtra(action))
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const abrir = useAbrirConversa(action.chat.id)
  const proposed = action.status === 'proposed'
  const comModo = ATENDIMENTO_CONVERSA_COM_MODO.has(action.acao)
  const agora = new Date()
  const { hoje, depois } = hojeDepoisTexto(action, escolha.modo, agora, extra.retomar)
  const pode = podeConfirmar(action, escolha, extra)
  const pausaResposta = action.acao === 'pausa-resposta'
  // Contrato 214: os personagens das linhas "Hoje" e "Depois" vêm do atendimento; fora do WhatsApp ele pode não ter sido lido.
  const atendimentoLido = useAtendimento((store) => store.loaded)
  useEffect(() => {
    if (!atendimentoLido) void useAtendimento.getState().load()
  }, [atendimentoLido])

  const confirm = async (): Promise<void> => {
    const pedido = atendimentoConversaPedido(action, escolha, extra)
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
          {pausaResposta ? (
            // Contrato 239 (quadro 06): o agente e o modo só para leitura, sem "Hoje"/"Depois".
            <>
              <p data-atendimento-hoje className="text-12 text-text-muted">
                {hoje}
              </p>
              <PausaResposta antes={pausaRespostaDeHoje(action)} extra={extra} editavel disabled={busy} onChange={setExtra} />
            </>
          ) : (
            <div className="flex flex-col gap-0.5">
              <HojeDepoisLinha campo="hoje" rotulo="Hoje" valor={hoje} agentId={action.hoje?.agentId ?? null} />
              <HojeDepoisLinha campo="depois" rotulo="Depois" valor={depois} agentId={action.agente?.id ?? action.hoje?.agentId ?? null} />
            </div>
          )}
          {comRetomarAgora(action) && action.hoje?.pausedUntil && (
            <NotaDaPausa ate={untilLabel(action.hoje.pausedUntil, agora)} retomar={extra.retomar} disabled={busy} onChange={(retomar) => setExtra({ ...extra, retomar })} />
          )}
          {action.acao === 'retomar' && (
            // Contrato 239 (R7, quadro 05): a frase fixa do que retomar não faz.
            <div data-atendimento-conversa-retomar-frase>
              <Note id="atendimento-conversa-retomar" icon={Info} layout="stacked">
                {ATENDIMENTO_RETOMAR_FRASE}
              </Note>
            </div>
          )}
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
          {/* Contrato 239 (quadro 06): feito, o antes e o depois da pausa por resposta acima do resultado. */}
          {pausaResposta && action.status === 'done' && (
            <div className="basis-full">
              <PausaResposta antes={pausaRespostaDeHoje(action)} extra={atendimentoConversaExtra(action)} editavel={false} disabled onChange={setExtra} />
            </div>
          )}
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

// --- Contrato 238: "Editar agente de atendimento" -----------------------------------------------------------------

/** Os rótulos dos campos, os mesmos do cartão de criar (CA11). */
const EDITAR_ROTULOS: Readonly<Record<AtendimentoEditarCampo, string>> = { nome: 'Nome', regras: 'Regras', tom: 'Tom', nunca: 'Nunca diga ou prometa', modelo: 'Modelo' }
const EDITAR_MODELOS = ATENDIMENTO_MODELS.map((model) => ({ value: model, label: ATENDIMENTO_MODEL_LABELS[model] }))
const EDITAR_TEXTO = 'text-13 leading-5 break-words whitespace-pre-wrap select-text'
const EDITAR_AREA = 'no-drag resize-y rounded-[var(--radius-control)] border border-line-strong bg-bg px-2 py-1.5 text-13 leading-5 text-text select-text'
const EDITAR_INPUT = `${CONTROL_CLASS} w-full min-w-0 px-2.5 select-text`
const MILHAR = new Intl.NumberFormat('pt-BR')
const VAZIO: AtendimentoAgenteCampos = { nome: '', regras: '', tom: '', nunca: '', modelo: 'haiku' }
const SEM_AGENTES: readonly { id: string; name: string }[] = []

/** Os erros do canal (o clique não chegou a gravar), no padrão de `CONVERSA_CARD_ERRORS`. */
const EDITAR_CARD_ERRORS: Record<string, string> = {
  done: 'Este cartão já foi usado.',
  missing: 'Esta conversa não existe mais.',
  invalid: 'Confira os campos e tente de novo.',
}

/** O valor de um campo como a pessoa lê (o modelo pelo nome do painel). */
const valorDe = (campos: AtendimentoAgenteCampos, campo: AtendimentoEditarCampo): string => (campo === 'modelo' ? ATENDIMENTO_MODEL_LABELS[campos.modelo] : campos[campo])

interface EditarCampoProps {
  campo: AtendimentoEditarCampo
  /** O campo tem antes e depois. */
  muda: boolean
  /** No "Editar": o campo que o rótulo nomeia, ou o id do rótulo (o segmentado do modelo). */
  htmlFor?: string
  rotuloId?: string
  /** No "Editar", nas áreas de texto: "219/8.000" à direita do rótulo. */
  contador?: { atual: number; max: number }
  children: ReactNode
}

/** Um campo do cartão: o rótulo em 12, cinza (com o contador no "Editar"), e o conteúdo. */
function EditarCampo({ campo, muda, htmlFor, rotuloId, contador, children }: EditarCampoProps) {
  return (
    <div data-atendimento-editar-campo={campo} {...(muda ? { 'data-atendimento-editar-muda': '' } : {})} className="flex min-w-0 flex-col gap-0.5">
      <span className="flex items-baseline justify-between gap-3 text-12 text-text-muted">
        {htmlFor ? (
          <label htmlFor={htmlFor}>{EDITAR_ROTULOS[campo]}</label>
        ) : (
          <span id={rotuloId}>{EDITAR_ROTULOS[campo]}</span>
        )}
        {contador && (
          <span data-atendimento-editar-contador className="tabular">
            {MILHAR.format(contador.atual)}/{MILHAR.format(contador.max)}
          </span>
        )}
      </span>
      {children}
    </div>
  )
}

/** "antes → depois" numa linha, para os valores curtos (nome e modelo), como em "Alterar lembrete". */
function AntesSetaDepois({ antes, depois, muted }: { antes: string; depois: string; muted: boolean }) {
  return (
    <span className="flex flex-wrap items-center gap-2 text-13 leading-5">
      <span data-atendimento-editar-antes className="text-text-muted">
        {antes}
      </span>
      <Icon icon={ArrowRight} size={14} className="shrink-0 text-text-faint" />
      <span data-atendimento-editar-depois className={muted ? 'text-text-muted' : 'font-medium text-title'}>
        {depois}
      </span>
    </span>
  )
}

/** "Antes:" esmaecido e, com o depois, "Depois:" logo abaixo, na coluna de 52 do "Hoje:" (regras, tom e "nunca"). */
function AntesSobreDepois({ antes, depois, muted }: { antes: string; depois?: string; muted?: boolean }) {
  return (
    <div className="grid grid-cols-[52px_minmax(0,1fr)] items-baseline gap-y-0.5">
      <span className="text-12 leading-5 font-medium text-text-muted">Antes:</span>
      <span data-atendimento-editar-antes className={`${EDITAR_TEXTO} text-text-muted`}>
        {antes}
      </span>
      {depois !== undefined && (
        <>
          <span className="text-12 leading-5 font-medium text-text-muted">Depois:</span>
          <span data-atendimento-editar-depois className={`${EDITAR_TEXTO} ${muted ? 'text-text-muted' : 'text-text'}`}>
            {depois}
          </span>
        </>
      )}
    </div>
  )
}

/** Um aviso do cartão: em --rec (o nome já usado, o agente que não existe) ou cinza ("nada muda"). */
function EditarAviso({ tipo, texto, rec }: { tipo: 'nome' | 'nada' | 'agente'; texto: string; rec: boolean }) {
  return (
    <p data-atendimento-editar-aviso={tipo} className={`flex items-start gap-1.5 text-12 ${rec ? 'text-rec' : 'text-text-muted'}`}>
      <Icon icon={rec ? CircleAlert : Info} size={14} className="mt-px shrink-0" />
      <span>{texto}</span>
    </p>
  )
}

/** Um campo fora do "Editar": só o valor, ou o antes e o depois quando muda. */
function EditarValor({ campo, antes, depois, muda, muted }: { campo: AtendimentoEditarCampo; antes: AtendimentoAgenteCampos; depois: AtendimentoAgenteCampos; muda: boolean; muted: boolean }) {
  if (!muda)
    return (
      <span data-atendimento-editar-valor className={`${EDITAR_TEXTO} ${muted ? 'text-text-muted' : 'text-text'}`}>
        {valorDe(depois, campo)}
      </span>
    )
  if (campo === 'nome' || campo === 'modelo') return <AntesSetaDepois antes={valorDe(antes, campo)} depois={valorDe(depois, campo)} muted={muted} />
  return <AntesSobreDepois antes={valorDe(antes, campo)} depois={valorDe(depois, campo)} muted={muted} />
}

interface AtendimentoEditarCardProps {
  action: ChatActionAtendimentoEditar
  actionRef: ChatActionRef
  /** Para os testes sem DOM: o cartão já abre no "Editar" (quadro 02). */
  editandoInicial?: boolean
}

/**
 * Contrato 238 (R1 a R5, CA8 a CA11, quadros 01, 02 e 03): "Editar agente de atendimento · <nome>". Os campos na ordem do
 * cartão de criar, com Nome e Modelo lado a lado; os que mudam com o antes e o depois (nome e modelo numa linha com a seta;
 * regras, tom e "nunca" um sobre o outro); os que não mudam, só o valor. Acima dos botões, em quantas conversas o agente
 * vale. "Editar" abre os campos do depois (o antes fica acima, para ler) e "Salvar alterações" manda os cinco campos da
 * tela; nada grava sem o clique. Os avisos: o nome já usado sob o Nome, "nada muda" no lugar da linha das conversas e o
 * agente que não existe sozinho, sem campos e sem "Editar". Salvo, os valores em cinza, o resultado e o atalho para
 * Automações › Atendimento.
 */
export function AtendimentoEditarCard({ action, actionRef, editandoInicial = false }: AtendimentoEditarCardProps) {
  const ids = useId()
  const navigate = useNavigate()
  const { agente, antes, depois } = action
  const [editing, setEditing] = useState(editandoInicial)
  const [form, setForm] = useState<AtendimentoCardForm>(() => atendimentoCardForm(depois ?? VAZIO))
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const proposed = action.status === 'proposed'
  const aberto = proposed && editing && depois !== null
  // Devolução do 238: o nome digitado no "Editar" é conferido contra os agentes do atendimento (fora do WhatsApp a lista
  // pode não ter sido lida, como no cartão da conversa); sem a lista, vale só o aviso da proposta e o main confere no clique.
  const agentes = useAtendimento((store) => store.state?.agents) ?? SEM_AGENTES
  const atendimentoLido = useAtendimento((store) => store.loaded)
  useEffect(() => {
    if (!atendimentoLido) void useAtendimento.getState().load()
  }, [atendimentoLido])
  const pode = !busy && podeSalvarEdicao(action, aberto ? form : null, agentes)
  const change = (patch: Partial<AtendimentoCardForm>): void => setForm((current) => ({ ...current, ...patch }))

  const save = async (): Promise<void> => {
    if (!pode || !depois) return
    setBusy(true)
    setFailure(null)
    const result = await useChat.getState().atendimentoAction(actionRef, atendimentoEditarPedido(depois, aberto ? form : null))
    setBusy(false)
    if (!result.ok) setFailure(EDITAR_CARD_ERRORS[result.error] ?? EDITAR_CARD_ERRORS['invalid'] ?? '')
  }
  const openAutomacoes = (): void => {
    useAutomations.getState().setTab('atendimento')
    void navigate(ROUTE_PATHS.automacoes)
  }

  const raiz = { 'data-chat-action': 'atendimento-agente-editar', 'data-chat-action-status': action.status, 'data-atendimento-editar': '', ...(aberto ? { 'data-editing': '' } : {}) }
  const cabecalho = (
    <p className="flex items-center gap-2 text-13 font-medium text-title">
      <Icon icon={Bot} size={14} className="shrink-0 text-text-muted" />
      <span data-chat-action-title className="min-w-0 flex-1 truncate">
        {ATENDIMENTO_EDITAR_TITULO} · {agente?.name ?? action.citado}
      </span>
    </p>
  )
  const falha = failure && (
    <p role="alert" data-chat-action-failure className="pl-[22px] text-12 text-rec">
      {failure}
    </p>
  )

  // O agente citado não existe (quadro 03): só o aviso, "Salvar alterações" desabilitado e "Descartar".
  if (!agente || !antes || !depois) {
    return (
      <div {...raiz} className={CARD}>
        {cabecalho}
        <div className="flex flex-col gap-2 pl-[22px]">
          {proposed ? (
            <>
              {action.error && <EditarAviso tipo="agente" texto={action.error} rec />}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button action="chat-action-atendimento-editar-salvar" icon={Check} onClick={() => undefined} disabled>
                  Salvar alterações
                </Button>
                <DismissButton actionRef={actionRef} disabled={busy} />
              </div>
            </>
          ) : action.status === 'failed' ? (
            action.error && <CardError text={action.error} />
          ) : (
            <Outcome action={action} />
          )}
        </div>
        {falha}
      </div>
    )
  }

  const muda = atendimentoEditarMudancas(antes, depois)
  const muted = !proposed
  const nomeTomado = proposed && (atendimentoEditarNomeTomado(action, aberto ? form.nome : depois.nome) || (aberto && atendimentoEditarNomeDeOutro(agentes, agente.id, form.nome)))
  const nadaMuda = proposed && (aberto ? atendimentoEditarIgualAntes(antes, form) : action.error === ATENDIMENTO_AGENTE_NADA_MUDA_TEXT)
  const outroErro = proposed && !aberto && action.error !== null && action.error !== ATENDIMENTO_NOME_EXISTE_TEXT && action.error !== ATENDIMENTO_AGENTE_NADA_MUDA_TEXT ? action.error : null
  const avisoNome = nomeTomado && <EditarAviso tipo="nome" texto={ATENDIMENTO_NOME_EXISTE_TEXT} rec />
  const valor = (campo: AtendimentoEditarCampo): ReactNode => <EditarValor campo={campo} antes={antes} depois={depois} muda={muda.has(campo)} muted={muted} />

  const campos = aberto ? (
    <div className="flex flex-col gap-2.5 pl-[22px]">
      <EditarCampo campo="nome" muda={muda.has('nome')} htmlFor={`${ids}-nome`}>
        {muda.has('nome') && <AntesSobreDepois antes={antes.nome} />}
        <input
          id={`${ids}-nome`}
          type="text"
          data-atendimento-editar-input="nome"
          value={form.nome}
          maxLength={ATENDIMENTO_NAME_MAX}
          disabled={busy}
          onChange={(event) => change({ nome: event.target.value })}
          className={EDITAR_INPUT}
        />
        {avisoNome}
      </EditarCampo>
      <EditarCampo campo="regras" muda={muda.has('regras')} htmlFor={`${ids}-regras`} contador={{ atual: form.regras.length, max: ATENDIMENTO_INSTRUCTIONS_MAX }}>
        {muda.has('regras') && <AntesSobreDepois antes={antes.regras} />}
        <textarea
          id={`${ids}-regras`}
          data-atendimento-editar-input="regras"
          value={form.regras}
          rows={5}
          maxLength={ATENDIMENTO_INSTRUCTIONS_MAX}
          disabled={busy}
          onChange={(event) => change({ regras: event.target.value })}
          className={`${EDITAR_AREA} min-h-24`}
        />
      </EditarCampo>
      <EditarCampo campo="tom" muda={muda.has('tom')} htmlFor={`${ids}-tom`}>
        {muda.has('tom') && <AntesSobreDepois antes={antes.tom} />}
        <input
          id={`${ids}-tom`}
          type="text"
          data-atendimento-editar-input="tom"
          value={form.tom}
          maxLength={ATENDIMENTO_TONE_MAX}
          disabled={busy}
          onChange={(event) => change({ tom: event.target.value })}
          className={EDITAR_INPUT}
        />
      </EditarCampo>
      <EditarCampo campo="nunca" muda={muda.has('nunca')} htmlFor={`${ids}-nunca`} contador={{ atual: form.nunca.length, max: ATENDIMENTO_NEVER_MAX }}>
        {muda.has('nunca') && <AntesSobreDepois antes={antes.nunca} />}
        <textarea
          id={`${ids}-nunca`}
          data-atendimento-editar-input="nunca"
          value={form.nunca}
          rows={2}
          maxLength={ATENDIMENTO_NEVER_MAX}
          disabled={busy}
          onChange={(event) => change({ nunca: event.target.value })}
          className={`${EDITAR_AREA} min-h-14`}
        />
      </EditarCampo>
      <EditarCampo campo="modelo" muda={muda.has('modelo')} rotuloId={`${ids}-modelo`}>
        {muda.has('modelo') && <AntesSobreDepois antes={valorDe(antes, 'modelo')} />}
        <div className="flex">
          <Segmented value={form.modelo} options={EDITAR_MODELOS} labelledBy={`${ids}-modelo`} dataName="atendimento-editar-modelo" disabled={busy} onChange={(modelo) => change({ modelo })} />
        </div>
      </EditarCampo>
    </div>
  ) : (
    <div data-atendimento-editar-campos className="flex flex-col gap-2 pl-[22px]">
      {muda.has('nome') ? (
        <>
          <EditarCampo campo="nome" muda>
            {valor('nome')}
            {avisoNome}
          </EditarCampo>
          <EditarCampo campo="modelo" muda={muda.has('modelo')}>
            {valor('modelo')}
          </EditarCampo>
        </>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)_120px] gap-x-4">
          <EditarCampo campo="nome" muda={false}>
            {valor('nome')}
            {avisoNome}
          </EditarCampo>
          <EditarCampo campo="modelo" muda={muda.has('modelo')}>
            {valor('modelo')}
          </EditarCampo>
        </div>
      )}
      <EditarCampo campo="regras" muda={muda.has('regras')}>
        {valor('regras')}
      </EditarCampo>
      {(depois.tom || muda.has('tom')) && (
        <EditarCampo campo="tom" muda={muda.has('tom')}>
          {valor('tom')}
        </EditarCampo>
      )}
      {(depois.nunca || muda.has('nunca')) && (
        <EditarCampo campo="nunca" muda={muda.has('nunca')}>
          {valor('nunca')}
        </EditarCampo>
      )}
    </div>
  )

  // Acima dos botões: "nada muda" ou outro aviso no lugar da linha das conversas (quadro 03); senão, em quantas vale (R3).
  const rodape = nadaMuda ? (
    <div className="pl-[22px]">
      <EditarAviso tipo="nada" texto={ATENDIMENTO_AGENTE_NADA_MUDA_TEXT} rec={false} />
    </div>
  ) : outroErro ? (
    <div className="pl-[22px]">
      <CardError text={outroErro} />
    </div>
  ) : (
    <div className="ml-[22px] border-t border-line pt-2.5">
      <p data-atendimento-editar-vale={action.vale} className="flex items-start gap-1.5 text-12 text-text-muted">
        <Icon icon={Info} size={14} className="mt-px shrink-0" />
        <span>{atendimentoEditarValeText(action.vale)}</span>
      </p>
    </div>
  )

  return (
    <div {...raiz} className={CARD}>
      {cabecalho}
      {campos}
      {proposed ? (
        <>
          {rodape}
          <div className="flex flex-wrap items-center gap-2 pt-1 pl-[22px]">
            <Button action="chat-action-atendimento-editar-salvar" icon={Check} onClick={() => void save()} disabled={!pode}>
              {busy ? 'Salvando…' : 'Salvar alterações'}
            </Button>
            {aberto ? (
              <Button
                action="chat-action-atendimento-editar-cancelar"
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  setForm(atendimentoCardForm(depois))
                  setEditing(false)
                  setFailure(null)
                }}
              >
                Cancelar
              </Button>
            ) : (
              <Button action="chat-action-edit" variant="secondary" icon={Pencil} disabled={busy} onClick={() => setEditing(true)}>
                Editar
              </Button>
            )}
            <DismissButton actionRef={actionRef} disabled={busy} />
          </div>
        </>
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
              <button type="button" data-action="chat-action-atendimento-open-automacoes" onClick={openAutomacoes} className={LINK}>
                Abrir em Automações › Atendimento
              </button>
            </>
          )}
        </div>
      )}
      {falha}
    </div>
  )
}
