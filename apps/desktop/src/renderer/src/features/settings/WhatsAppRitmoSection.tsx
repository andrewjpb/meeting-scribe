import { TriangleAlert } from 'lucide-react'
import { create } from 'zustand'
import { WHATSAPP_RITMO_ANCHOR } from '@shared/routes'
import {
  WHATSAPP_RITMO_DESCRIPTION,
  WHATSAPP_RITMO_DIA_DESCRIPTION,
  WHATSAPP_RITMO_DIA_NAME,
  WHATSAPP_RITMO_DIVIDIR_DESCRIPTION,
  WHATSAPP_RITMO_DIVIDIR_NAME,
  WHATSAPP_RITMO_HORA_DESCRIPTION,
  WHATSAPP_RITMO_HORA_NAME,
  WHATSAPP_RITMO_LIDA_DESCRIPTION,
  WHATSAPP_RITMO_LIDA_NAME,
  WHATSAPP_RITMO_MAX_DESCRIPTION,
  WHATSAPP_RITMO_MAX_NAME,
  WHATSAPP_RITMO_MIN_DESCRIPTION,
  WHATSAPP_RITMO_MIN_NAME,
  WHATSAPP_RITMO_NAME,
  WHATSAPP_RITMO_SECTION,
  WHATSAPP_RITMO_SECTION_DESCRIPTION,
  WHATSAPP_RITMO_SILENCIO_DESCRIPTION,
  WHATSAPP_RITMO_SILENCIO_NAME,
} from '@shared/settings-index'
import { ritmoFrase, WHATSAPP_RITMO_AVISO, WHATSAPP_RITMO_PRESET_LABELS, WHATSAPP_RITMO_PRESETS, type WhatsAppRitmoSettings } from '@shared/whatsapp-ritmo'
import { useSettings } from '../../app/settingsStore'
import { CONTROL_CLASS, TextField } from '../../design/Field'
import { Note } from '../../design/Note'
import { Section } from '../../design/Section'
import { Segmented } from '../../design/Segmented'
import { SettingRow } from '../../design/SettingRow'
import { Switch } from '../../design/Switch'
import { draftDe, mesmoRitmo, mudancaDe, ritmoPedido, ritmoProblems, type RitmoCampo, type RitmoDraft, type RitmoMudanca, type RitmoUnidade } from './ritmoForm'

const PRESET_OPTIONS = WHATSAPP_RITMO_PRESETS.map((value) => ({ value, label: WHATSAPP_RITMO_PRESET_LABELS[value] }))
const UNIDADES: readonly RitmoUnidade[] = ['segundos', 'minutos']

/**
 * O que a seção guarda fora do que está gravado: o texto digitado ainda sem gravar, as frases dos campos com problema
 * e a falha da última gravação. O valor gravado vem sempre de `useSettings` (o que o main devolveu).
 */
interface RitmoTela {
  drafts: Partial<RitmoDraft>
  problemas: Partial<Record<RitmoCampo, string>>
  falhou: boolean
}

export const useRitmoTela = create<RitmoTela>()(() => ({ drafts: {}, problemas: {}, falhou: false }))

const gravado = (): WhatsAppRitmoSettings => useSettings.getState().settings.whatsappRitmo

/** Grava pelo canal do contrato 202; recusado ou sem resposta, a tela volta ao gravado com a frase de falha. */
function gravar(pedido: WhatsAppRitmoSettings): Promise<void> {
  useRitmoTela.setState({ falhou: false })
  return window.__scribeApi.invoke('scribe:whatsapp-ritmo-save', pedido).then(
    (result) => {
      if (result.ok) {
        useSettings.setState({ settings: result.settings, loaded: true })
        useRitmoTela.setState({ drafts: {}, problemas: {}, falhou: false })
      } else useRitmoTela.setState({ drafts: {}, problemas: {}, falhou: true })
    },
    () => useRitmoTela.setState({ drafts: {}, problemas: {}, falhou: true }),
  )
}

/**
 * As ações da seção, as mesmas do clique e do teclado (os testes renderizam sem DOM e chamam estas). `escolher`: botão
 * do Segmented e interruptores, gravam na hora. `editar`: o texto do campo. `sair`: saída do campo, Enter ou troca de
 * unidade; grava só sem problema.
 */
export const ritmoAcoes = {
  escolher(mudanca: RitmoMudanca): Promise<void> {
    return gravar(ritmoPedido(gravado(), mudanca))
  },
  editar<K extends keyof RitmoDraft>(campo: K, value: RitmoDraft[K]): void {
    useRitmoTela.setState((state) => ({ drafts: { ...state.drafts, [campo]: value } }))
  },
  sair(): Promise<void> {
    const atual = gravado()
    const draft = { ...draftDe(atual), ...useRitmoTela.getState().drafts }
    const problemas = ritmoProblems(draft)
    if (Object.keys(problemas).length > 0) {
      useRitmoTela.setState({ problemas })
      return Promise.resolve()
    }
    const pedido = ritmoPedido(atual, mudancaDe(draft))
    if (mesmoRitmo(pedido, atual)) {
      useRitmoTela.setState({ drafts: {}, problemas: {} })
      return Promise.resolve()
    }
    return gravar(pedido)
  },
}

/** A frase de problema junto do campo, em 12 --rec. */
function Problema({ text }: { text: string | undefined }) {
  if (!text) return null
  return (
    <p role="status" data-whatsapp-ritmo-problema className="basis-full text-12 text-rec">
      {text}
    </p>
  )
}

/** "Responde entre 2 e 5 minutos depois da mensagem.", com os números em peso 500. */
function Frase({ ritmo }: { ritmo: WhatsAppRitmoSettings }) {
  const frase = ritmoFrase(ritmo.minSeconds, ritmo.maxSeconds)
  const partes = /^(Responde (?:entre )?)(.+)( depois da mensagem\.)$/.exec(frase)
  return (
    <p data-whatsapp-ritmo-frase className="basis-full text-13 text-text">
      {partes ? (
        <>
          {partes[1]}
          <span className="font-medium">{partes[2]}</span>
          {partes[3]}
        </>
      ) : (
        frase
      )}
    </p>
  )
}

/** Campo de texto curto da seção: grava ao sair ou no Enter. */
function Campo({ campo, id, value, width, placeholder, ariaLabel, data }: { campo: RitmoCampo; id: string; value: string; width: string; placeholder?: string; ariaLabel?: string; data: `data-${string}` }) {
  return (
    <div className={`flex ${width} shrink-0`}>
      <TextField
        id={id}
        inputMode="numeric"
        value={value}
        {...(placeholder ? { placeholder } : {})}
        {...(ariaLabel ? { ariaLabel } : {})}
        onChange={(next) => ritmoAcoes.editar(campo, next)}
        onEnter={() => void ritmoAcoes.sair()}
        onBlur={() => void ritmoAcoes.sair()}
        maxLength={5}
        data={{ [data]: '' }}
      />
    </div>
  )
}

/** Mínimo ou Máximo do Personalizado: o número e a unidade. */
function AtrasoRow({ qual, draft, problema }: { qual: 'min' | 'max'; draft: RitmoDraft; problema: string | undefined }) {
  const unitKey = qual === 'min' ? 'minUnit' : 'maxUnit'
  const id = `settings-whatsapp-ritmo-${qual}`
  return (
    <SettingRow
      name={qual === 'min' ? WHATSAPP_RITMO_MIN_NAME : WHATSAPP_RITMO_MAX_NAME}
      nameId={`${id}-name`}
      htmlFor={id}
      description={qual === 'min' ? WHATSAPP_RITMO_MIN_DESCRIPTION : WHATSAPP_RITMO_MAX_DESCRIPTION}
    >
      <Campo campo={qual} id={id} value={draft[qual]} width="w-16" data={`data-whatsapp-ritmo-${qual}`} />
      <select
        aria-labelledby={`${id}-name`}
        {...{ [`data-whatsapp-ritmo-${qual}-unit`]: '' }}
        value={draft[unitKey]}
        onChange={(event) => {
          ritmoAcoes.editar(unitKey, event.target.value as RitmoUnidade)
          void ritmoAcoes.sair()
        }}
        className={`${CONTROL_CLASS} w-28 px-2.5`}
      >
        {UNIDADES.map((unit) => (
          <option key={unit} value={unit}>
            {unit}
          </option>
        ))}
      </select>
      <Problema text={problema} />
    </SettingRow>
  )
}

/**
 * Configurações › Contas (contrato 205, D15): o ritmo padrão das respostas automáticas do WhatsApp, logo depois do
 * bloco do WhatsApp. Cada mudança grava na hora pelo `scribe:whatsapp-ritmo-save` (o único caminho; nunca o patch das
 * configurações); número ou hora com problema mostra a frase junto do campo e não grava. Nenhuma conta de tempo aqui:
 * o sorteio, a espera e os limites rodam no main.
 */
export function WhatsAppRitmoSection() {
  const ritmo = useSettings((state) => state.settings.whatsappRitmo)
  const drafts = useRitmoTela((state) => state.drafts)
  const problemas = useRitmoTela((state) => state.problemas)
  const falhou = useRitmoTela((state) => state.falhou)
  const draft = { ...draftDe(ritmo), ...drafts }
  const personalizado = ritmo.preset === 'personalizado'

  return (
    <div data-whatsapp-ritmo>
      <Section title={WHATSAPP_RITMO_SECTION} description={WHATSAPP_RITMO_SECTION_DESCRIPTION} anchor={WHATSAPP_RITMO_ANCHOR}>
        <div data-whatsapp-ritmo-aviso className="py-3">
          <Note id="whatsapp-ritmo-aviso" icon={TriangleAlert}>
            {WHATSAPP_RITMO_AVISO}
          </Note>
        </div>
        <SettingRow name={WHATSAPP_RITMO_NAME} nameId="settings-whatsapp-ritmo" description={WHATSAPP_RITMO_DESCRIPTION}>
          <Segmented value={ritmo.preset} options={PRESET_OPTIONS} labelledBy="settings-whatsapp-ritmo" dataName="whatsapp-ritmo-preset" onChange={(preset) => void ritmoAcoes.escolher({ preset })} />
          <Frase ritmo={ritmo} />
        </SettingRow>
        {personalizado && <AtrasoRow qual="min" draft={draft} problema={problemas.min} />}
        {personalizado && <AtrasoRow qual="max" draft={draft} problema={problemas.max} />}
        {/* O invólucro de cada interruptor é uma caixa de verdade (não `contents`): o smoke mede o `x` do primeiro filho da coluna de controle. */}
        <SettingRow name={WHATSAPP_RITMO_LIDA_NAME} nameId="settings-whatsapp-ritmo-lida" description={WHATSAPP_RITMO_LIDA_DESCRIPTION}>
          <span data-whatsapp-ritmo-lida className="flex shrink-0">
            <Switch checked={ritmo.markRead} labelledBy="settings-whatsapp-ritmo-lida" onChange={(markRead) => void ritmoAcoes.escolher({ markRead })} />
          </span>
        </SettingRow>
        <SettingRow name={WHATSAPP_RITMO_DIVIDIR_NAME} nameId="settings-whatsapp-ritmo-dividir" description={WHATSAPP_RITMO_DIVIDIR_DESCRIPTION}>
          <span data-whatsapp-ritmo-dividir className="flex shrink-0">
            <Switch checked={ritmo.split} labelledBy="settings-whatsapp-ritmo-dividir" onChange={(split) => void ritmoAcoes.escolher({ split })} />
          </span>
        </SettingRow>
        <SettingRow name={WHATSAPP_RITMO_HORA_NAME} nameId="settings-whatsapp-ritmo-hora-name" htmlFor="settings-whatsapp-ritmo-hora" description={WHATSAPP_RITMO_HORA_DESCRIPTION}>
          <Campo campo="hora" id="settings-whatsapp-ritmo-hora" value={draft.hora} width="w-16" data="data-whatsapp-ritmo-hora" />
          <span className="text-13 text-text">por hora</span>
          <Problema text={problemas.hora} />
        </SettingRow>
        <SettingRow name={WHATSAPP_RITMO_DIA_NAME} nameId="settings-whatsapp-ritmo-dia-name" htmlFor="settings-whatsapp-ritmo-dia" description={WHATSAPP_RITMO_DIA_DESCRIPTION}>
          <Campo campo="dia" id="settings-whatsapp-ritmo-dia" value={draft.dia} width="w-16" data="data-whatsapp-ritmo-dia" />
          <span className="text-13 text-text">por dia</span>
          <Problema text={problemas.dia} />
        </SettingRow>
        <SettingRow name={WHATSAPP_RITMO_SILENCIO_NAME} nameId="settings-whatsapp-ritmo-silencio" description={WHATSAPP_RITMO_SILENCIO_DESCRIPTION}>
          <span data-whatsapp-ritmo-silencio className="flex shrink-0">
            <Switch checked={ritmo.quiet.enabled} labelledBy="settings-whatsapp-ritmo-silencio" onChange={(enabled) => void ritmoAcoes.escolher({ quiet: { enabled } })} />
          </span>
          {ritmo.quiet.enabled && (
            <>
              <Campo campo="inicio" id="settings-whatsapp-ritmo-silencio-inicio" value={draft.inicio} width="w-20" placeholder="HH:MM" ariaLabel="Início do horário sem resposta" data="data-whatsapp-ritmo-silencio-inicio" />
              <span className="text-13 text-text">e</span>
              <Campo campo="fim" id="settings-whatsapp-ritmo-silencio-fim" value={draft.fim} width="w-20" placeholder="HH:MM" ariaLabel="Fim do horário sem resposta" data="data-whatsapp-ritmo-silencio-fim" />
              <Problema text={problemas.inicio ?? problemas.fim} />
            </>
          )}
        </SettingRow>
        {falhou && (
          <p role="status" data-whatsapp-ritmo-falha className="py-2 text-12 text-rec">
            Não foi possível salvar. Tente de novo.
          </p>
        )}
      </Section>
    </div>
  )
}
