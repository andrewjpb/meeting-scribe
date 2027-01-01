import { KeyRound, TriangleAlert } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { settingsPath } from '@shared/routes'
import { WHATSAPP_NOTIFICATIONS_DESCRIPTION, WHATSAPP_ONLY_PEOPLE_DESCRIPTION, WHATSAPP_TYPING_SIGNAL_DESCRIPTION } from '@shared/settings-index'
import {
  WHATSAPP_FIXED_WARNING,
  WHATSAPP_NO_QR_TEXT,
  WHATSAPP_PAIR_HINT,
  WHATSAPP_UPDATE_FAILED_TEXT,
  whatsappRefusalText,
  whatsappStateLabel,
  type WhatsAppStatus,
} from '@shared/whatsapp'
import { useSettings } from '../../app/settingsStore'
import { Button } from '../../design/Button'
import { TextField } from '../../design/Field'
import { Icon } from '../../design/Icon'
import { Note, NOTE_ACTION_CLASS } from '../../design/Note'
import { Section } from '../../design/Section'
import { SettingRow } from '../../design/SettingRow'
import { Switch } from '../../design/Switch'
import { whatsappErrorText } from '../whatsapp/format'
import { CODIGO_FALHOU_TEXT, iniciarPareamento, pareamentoInicial, QR_ESPERA_TEXT, type Pareamento, type PareamentoEstado } from '../whatsapp/pareamento'
import { QrCode } from '../whatsapp/QrCode'
import { RiskPanel } from '../whatsapp/RiskPanel'
import { useWhatsApp } from '../whatsapp/whatsappStore'
import { UPDATES_ANCHOR } from './updatesStore'

export const WHATSAPP_PHONE_INPUT = 'whatsapp-phone'
/** Id do erro do código, para o `aria-describedby` do campo do número. */
const WHATSAPP_CODE_ERROR = 'whatsapp-code-error'
/** Contrato 257: o quadro do QR, que fica no lugar enquanto o conteúdo troca. */
const WHATSAPP_QR_FRAME = 'whatsapp-qr-frame'

export type Panel = 'risk-install' | 'risk-pair' | 'pairing' | 'remove' | null

type WhatsAppChannel = 'scribe:whatsapp-start' | 'scribe:whatsapp-stop' | 'scribe:whatsapp-logout' | 'scribe:whatsapp-remove' | 'scribe:whatsapp-install'

const chamar = (channel: WhatsAppChannel): Promise<void> =>
  window.__scribeApi.invoke(channel).then(
    (next) => useWhatsApp.setState({ status: next }),
    () => undefined,
  )

/** Contrato 256: as ações dos estados novos, as mesmas que os botões chamam (os testes não têm DOM). */
export const whatsappAcoes = {
  tentarAtualizar: (): Promise<void> => chamar('scribe:whatsapp-start'),
  cancelarPareamento: (): void => window.__scribeApi.send('scribe:whatsapp-pair-cancel', undefined),
  abrirAtualizacoes: (navigate: (path: string) => unknown): void => void navigate(settingsPath('geral', UPDATES_ANCHOR)),
}

/** Contrato 256: a versão foi recusada com a conta já pareada (sem conta, quem mostra a recusa é o painel de pareamento). */
const recusaComConta = (status: WhatsAppStatus | null): string | null => (status?.state === 'disconnected' ? whatsappRefusalText(status) : null)

/**
 * O que o estado do serviço faz com o painel aberto. `cancelar`: fecha como o botão "Cancelar" do pareamento, que também
 * avisa o main; `fechar`: só fecha.
 */
export function painelNoEstado(panel: Panel, status: WhatsAppStatus | null): 'manter' | 'fechar' | 'cancelar' {
  if (panel === null || !status) return 'manter'
  // Contrato 256: atualizando os componentes, ou sem conseguir, o bloco só mostra a linha e a nota.
  if (status.busy === 'updating' || status.error === 'update-failed') return 'fechar'
  if (recusaComConta(status) !== null) return panel === 'pairing' ? 'cancelar' : panel === 'risk-pair' ? 'fechar' : 'manter'
  // Conectou (ou o serviço parou) com o QR aberto: o painel fecha, e o próximo pareamento passa pela tela de risco.
  if (panel === 'pairing' && status.state !== 'pairing' && status.state !== 'disconnected') return 'fechar'
  return 'manter'
}

/** Contrato 256: os blocos do esqueleto do QR (`x y largura altura`), parados. */
const ESQUELETO: readonly (readonly [number, number, number, number])[] = [
  [0, 0, 52, 52],
  [140, 0, 52, 52],
  [0, 112, 52, 52],
  [64, 0, 64, 12],
  [64, 20, 40, 12],
  [64, 40, 64, 12],
  [0, 64, 192, 12],
  [0, 88, 128, 12],
  [140, 88, 52, 12],
  [64, 112, 128, 12],
  [64, 132, 88, 12],
  [64, 152, 128, 12],
]

const QUADRO_CLASS = 'flex size-[232px] shrink-0 flex-col rounded-[var(--radius-control)] bg-bg-raised p-5'

interface PareamentoViewProps {
  estado: PareamentoEstado
  phone: string
  onPhone: (value: string) => void
  onPedirCodigo: () => void
  onTentarDeNovo: () => void
  onAbrirAtualizacoes: () => void
  onCancelar: () => void
}

/** Contrato 256: o desenho do painel de pareamento, sem estado próprio. */
export function PareamentoView({ estado, phone, onPhone, onPedirCodigo, onTentarDeNovo, onAbrirAtualizacoes, onCancelar }: PareamentoViewProps) {
  const { quadro, qr, code, pedidoFalhou, codigoFalhou } = estado
  const recusado = quadro === 'recusado'
  return (
    <section data-whatsapp-pairing data-whatsapp-qr-state={quadro} aria-label="Conectar o WhatsApp" className="flex flex-col gap-3 rounded-[var(--radius-panel)] border border-line bg-bg-sunken p-3">
      {recusado ? (
        <Note id="whatsapp-outdated" icon={TriangleAlert} role="alert">
          {whatsappRefusalText({ state: 'pairing', reason: 'outdated' })}
        </Note>
      ) : (
        <div className="flex flex-wrap items-start gap-6">
          <div id={WHATSAPP_QR_FRAME} tabIndex={-1} className="flex shrink-0 rounded-[var(--radius-control)]">
            {quadro === 'qr' && qr && <QrCode text={qr} />}
            {quadro === 'esperando' && (
              <div className={`${QUADRO_CLASS} justify-between`}>
                <svg data-whatsapp-qr-loading aria-hidden="true" width={192} height={164} viewBox="0 0 192 164">
                  {ESQUELETO.map(([x, y, width, height]) => (
                    <rect key={`${x} ${y}`} x={x} y={y} width={width} height={height} fill="var(--bg-sunken)" />
                  ))}
                </svg>
                <p role="status" className="text-12 text-text-muted">
                  {QR_ESPERA_TEXT}
                </p>
              </div>
            )}
            {quadro === 'sem-qr' && (
              <div className={`${QUADRO_CLASS} items-start justify-center gap-3`}>
                <Icon icon={TriangleAlert} className="shrink-0 text-text-muted" />
                <p role="alert" className="text-13 text-pretty text-text">
                  {WHATSAPP_NO_QR_TEXT}
                </p>
                <Button action="whatsapp-qr-retry" variant="secondary" onClick={onTentarDeNovo}>
                  Tentar de novo
                </Button>
              </div>
            )}
          </div>
          <div className="flex min-w-0 flex-[1_1_240px] flex-col gap-3">
            <p data-whatsapp-pair-hint className="text-13 font-medium text-text">
              {WHATSAPP_PAIR_HINT}
            </p>
            <p className="text-12 text-text-muted">Aponte a câmera do celular para o QR code. Ele se renova sozinho enquanto esta tela estiver aberta.</p>
            <div className="flex flex-col gap-1.5">
              <label htmlFor={WHATSAPP_PHONE_INPUT} className="text-12 font-medium text-text">
                Ou conecte pelo número
              </label>
              <div className="flex flex-wrap gap-2">
                <div className="min-w-0 flex-[1_1_160px]">
                  <TextField
                    id={WHATSAPP_PHONE_INPUT}
                    value={phone}
                    onChange={onPhone}
                    onEnter={onPedirCodigo}
                    placeholder="+55 11 91234-5678"
                    describedBy={codigoFalhou ? WHATSAPP_CODE_ERROR : undefined}
                  />
                </div>
                <Button action="whatsapp-pair-code" variant="secondary" onClick={onPedirCodigo}>
                  Pedir código
                </Button>
              </div>
              {codigoFalhou && (
                <p id={WHATSAPP_CODE_ERROR} data-whatsapp-code-error role="alert" className="text-12 text-rec">
                  {CODIGO_FALHOU_TEXT}
                </p>
              )}
              {code && (
                <p className="text-13 text-text">
                  Digite no celular, em Aparelhos conectados › Conectar com número de telefone:{' '}
                  <span data-whatsapp-pair-code className="font-bold tracking-[0.14em] text-title tabular">
                    {code}
                  </span>
                </p>
              )}
            </div>
          </div>
        </div>
      )}
      {pedidoFalhou && !recusado && (
        <Note id="whatsapp-pair-failed" icon={TriangleAlert} role="alert">
          Não foi possível pedir o QR code ao serviço. Confira se ele está ligado.
        </Note>
      )}
      <div className="flex flex-wrap gap-2">
        {recusado && (
          <Button action="whatsapp-open-updates" onClick={onAbrirAtualizacoes}>
            Abrir Atualizações
          </Button>
        )}
        <Button action="whatsapp-pair-close" variant="secondary" onClick={onCancelar}>
          Cancelar
        </Button>
      </div>
    </section>
  )
}

/** QR (ou código por número) depois da tela de risco; fecha sozinho quando conecta. O prazo e os pedidos são do `pareamento.ts`. */
function PairingPanel({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate()
  const [estado, setEstado] = useState(() => pareamentoInicial(useWhatsApp.getState().status?.reason))
  const [phone, setPhone] = useState('')
  const pareamento = useRef<Pareamento | null>(null)

  useEffect(() => {
    const iniciado = iniciarPareamento({
      pedir: (request) => window.__scribeApi.invoke('scribe:whatsapp-pair', request),
      mudou: setEstado,
      reason: useWhatsApp.getState().status?.reason,
    })
    pareamento.current = iniciado
    return () => iniciado.parar()
  }, [])

  /** Contrato 257: o botão some com o clique; o foco vai para o quadro, que mostra "Gerando o QR…". */
  const tentarDeNovo = (): void => {
    pareamento.current?.tentarDeNovo()
    document.getElementById(WHATSAPP_QR_FRAME)?.focus()
  }

  const askCode = (): void => {
    const digits = phone.replace(/\D/g, '')
    if (digits.length < 8) {
      document.getElementById(WHATSAPP_PHONE_INPUT)?.focus()
      return
    }
    pareamento.current?.pedirCodigo(digits)
  }

  return (
    <PareamentoView
      estado={estado}
      phone={phone}
      onPhone={(value) => {
        setPhone(value)
        pareamento.current?.numeroMudou()
      }}
      onPedirCodigo={askCode}
      onTentarDeNovo={tentarDeNovo}
      onAbrirAtualizacoes={() => {
        // Contrato 257: a aba escondida continua montada; o painel fecha como em "Cancelar", para não seguir consultando.
        onClose()
        whatsappAcoes.abrirAtualizacoes(navigate)
      }}
      onCancelar={onClose}
    />
  )
}

/**
 * Configurações › Contas (contrato 24): o bloco "WhatsApp". Mostra o estado do serviço local, instala (depois do
 * aviso de risco), liga e desliga, pareia (o aviso de novo, antes de qualquer QR code), sai da conta e remove. O
 * aviso fixo fica sempre à vista; o recurso é experimental e fica desligado até a pessoa instalar.
 */
export function WhatsAppSection() {
  const status = useWhatsApp((state) => state.status)
  const loadFailed = useWhatsApp((state) => state.loadFailed)
  const [openPanel, setPanel] = useState<Panel>(null)
  /** Contrato 256: painéis de pareamento que a recusa com conta fechou. */
  const [cancelados, setCancelados] = useState(0)
  const notifications = useSettings((state) => state.settings.whatsappNotifications)
  const notifyGroups = useSettings((state) => state.settings.whatsappNotifyGroups)
  const typingSignal = useSettings((state) => state.settings.whatsappTypingSignal)
  const update = useSettings((state) => state.update)

  const state = status?.state ?? 'not-installed'
  const busy = status?.busy ?? null
  const invoke = (channel: WhatsAppChannel): void => void chamar(channel)

  const destino = painelNoEstado(openPanel, status)
  if (destino !== 'manter') setPanel(null)
  if (destino === 'cancelar') setCancelados(cancelados + 1)
  const panel = destino === 'manter' ? openPanel : null
  // O aviso ao main não pode sair durante o desenho: sai uma vez por painel que a recusa fechou.
  useEffect(() => {
    if (cancelados > 0) whatsappAcoes.cancelarPareamento()
  }, [cancelados])

  const closePairing = (): void => {
    whatsappAcoes.cancelarPareamento()
    setPanel(null)
  }

  const accept = (purpose: 'install' | 'pair'): void => {
    void window.__scribeApi.invoke('scribe:whatsapp-risk-accept', { purpose }).then(
      (next) => {
        useWhatsApp.setState({ status: next })
        if (purpose === 'install') {
          setPanel(null)
          invoke('scribe:whatsapp-install')
        } else setPanel('pairing')
      },
      () => setPanel(null),
    )
  }

  const updating = busy === 'updating'
  const updateFailed = status?.error === 'update-failed'
  const errorText = updateFailed ? null : whatsappErrorText(status?.error ?? null)
  const refusal = recusaComConta(status)
  const canPair = (state === 'pairing' || state === 'disconnected') && refusal === null
  const running = state === 'pairing' || state === 'connected' || state === 'disconnected' || state === 'banned'

  return (
    <Section title="WhatsApp">
      <div
        className="flex flex-col gap-2.5 py-3"
        data-setting-row
        data-setting-name="WhatsApp"
        data-setting-description="Ler as suas conversas e enviar mensagens só com o seu clique. Experimental."
        data-whatsapp-state={status ? state : 'loading'}
      >
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="truncate text-13 font-medium text-text">WhatsApp</p>
            <p className={`truncate text-12 ${state === 'banned' ? 'text-rec' : 'text-text-muted'}`} data-whatsapp-line aria-live="polite">
              {status ? whatsappStateLabel(status) : 'Não instalado'}
              {status?.progress ? ` · ${status.progress}` : ''}
            </p>
          </div>
          {/* Bloco composto, como o da conta Google: os botões não entram na coluna fixa das linhas de configuração. */}
          <div data-whatsapp-controls className="flex shrink-0 flex-wrap items-center gap-2">
            {state === 'not-installed' && panel === null && (
              <Button action="whatsapp-install" variant="secondary" disabled={busy !== null} onClick={() => setPanel('risk-install')}>
                Instalar
              </Button>
            )}
            {state === 'stopped' && !updating && !updateFailed && (
              <Button action="whatsapp-start" disabled={busy !== null} onClick={() => invoke('scribe:whatsapp-start')}>
                {busy === 'starting' ? 'Ligando…' : 'Ligar'}
              </Button>
            )}
            {canPair && panel === null && (
              <Button action="whatsapp-pair" disabled={busy !== null} onClick={() => setPanel('risk-pair')}>
                Parear
              </Button>
            )}
            {(state === 'connected' || state === 'banned') && (
              <Button action="whatsapp-logout" variant="secondary" disabled={busy !== null} onClick={() => invoke('scribe:whatsapp-logout')}>
                Sair da conta
              </Button>
            )}
            {running && (
              <Button action="whatsapp-stop" variant="secondary" disabled={busy !== null} onClick={() => invoke('scribe:whatsapp-stop')}>
                Desligar
              </Button>
            )}
            {(state === 'stopped' || state === 'banned') && !updating && !updateFailed && panel === null && (
              <Button action="whatsapp-remove" variant="danger" disabled={busy !== null} onClick={() => setPanel('remove')}>
                Remover
              </Button>
            )}
          </div>
        </div>

        <Note id="whatsapp-warning" icon={TriangleAlert}>
          {WHATSAPP_FIXED_WARNING}
        </Note>
        {updateFailed && (
          <Note
            id="whatsapp-update-failed"
            icon={TriangleAlert}
            role="alert"
            action={
              <button type="button" data-action="whatsapp-update-retry" className={NOTE_ACTION_CLASS} onClick={() => void whatsappAcoes.tentarAtualizar()}>
                Tentar de novo
              </button>
            }
          >
            {WHATSAPP_UPDATE_FAILED_TEXT}
          </Note>
        )}
        {refusal !== null && (
          <Note
            id="whatsapp-outdated"
            icon={TriangleAlert}
            role="alert"
            action={
              <Link to={settingsPath('geral', UPDATES_ANCHOR)} data-action="whatsapp-open-updates" className={NOTE_ACTION_CLASS}>
                Abrir Atualizações
              </Link>
            }
          >
            {refusal}
          </Note>
        )}

        {panel === 'risk-install' && <RiskPanel confirmLabel="Instalar" confirmAction="whatsapp-install-confirm" onConfirm={() => accept('install')} onCancel={() => setPanel(null)} />}
        {panel === 'risk-pair' && <RiskPanel confirmLabel="Mostrar QR code" confirmAction="whatsapp-show-qr" onConfirm={() => accept('pair')} onCancel={() => setPanel(null)} />}
        {panel === 'pairing' && <PairingPanel onClose={closePairing} />}
        {panel === 'remove' && (
          <div data-whatsapp-remove-confirm className="flex flex-col gap-3 rounded-[var(--radius-panel)] border border-line bg-bg-sunken p-3">
            <p className="text-13 text-text">Remover o WhatsApp deste Mac? O ambiente Python, a sessão e as mensagens guardadas são apagados.</p>
            <div className="flex flex-wrap gap-2">
              <Button
                action="whatsapp-remove-confirm"
                variant="danger"
                onClick={() => {
                  setPanel(null)
                  invoke('scribe:whatsapp-remove')
                }}
              >
                Remover
              </Button>
              <Button action="whatsapp-remove-cancel" variant="secondary" onClick={() => setPanel(null)}>
                Cancelar
              </Button>
            </div>
          </div>
        )}

        {errorText && (
          <Note id="whatsapp-error" icon={KeyRound} role="alert">
            {errorText}
          </Note>
        )}
        {loadFailed && (
          <Note id="whatsapp-load-failed" icon={TriangleAlert} role="alert">
            Não foi possível ler o estado do WhatsApp.
          </Note>
        )}
      </div>
      {/* Contrato 40: as notificações do macOS a cada mensagem recebida; "Só pessoas" deixa os grupos de fora. */}
      <SettingRow name="Notificações do WhatsApp" nameId="settings-whatsapp-notifications" description={WHATSAPP_NOTIFICATIONS_DESCRIPTION}>
        <Switch checked={notifications} labelledBy="settings-whatsapp-notifications" onChange={(whatsappNotifications) => void update({ whatsappNotifications })} />
      </SettingRow>
      {notifications && (
        <SettingRow name="Só pessoas (sem grupos)" nameId="settings-whatsapp-only-people" description={WHATSAPP_ONLY_PEOPLE_DESCRIPTION}>
          <Switch checked={!notifyGroups} labelledBy="settings-whatsapp-only-people" onChange={(onlyPeople) => void update({ whatsappNotifyGroups: !onlyPeople })} />
        </SettingRow>
      )}
      {/* Contrato 34: o "digitando…" da sua conta, só com este interruptor ligado (padrão desligado). */}
      <SettingRow name="Mostrar quando estou digitando" nameId="settings-whatsapp-typing-signal" description={WHATSAPP_TYPING_SIGNAL_DESCRIPTION}>
        <Switch checked={typingSignal} labelledBy="settings-whatsapp-typing-signal" onChange={(whatsappTypingSignal) => void update({ whatsappTypingSignal })} />
      </SettingRow>
    </Section>
  )
}
