// Galeria "Agentes prontos" (contrato 216, D16, quadros 10 e 11 de `agentes-personagem`): os modelos do tipo da aba, na
// ordem do catálogo, com o personagem, o nome, o papel, o que faz, a nota e o "Adicionar". Abre no lugar da lista, como o
// formulário. Adicionar chama o `saveAgent` do store do tipo com `modeloComoPedido`: o agente criado é um agente comum
// (R13), parado e com as fontes desligadas (R15). Conteúdo fixo do pacote: nenhuma chamada de rede, nenhum dado da pessoa.
// Aqui também a faixa da instalação nova (D15, quadro 12), uma decisão só para as duas abas (`useFaixaProntos`).
import { ArrowLeft, Check, Globe, Info, Plus, Shield, X } from 'lucide-react'
import { useEffect, useRef, type KeyboardEvent } from 'react'
import { create } from 'zustand'
import { modeloComoPedido, modelosDoTipo, type ModeloPronto } from '@shared/agentes-prontos'
import { characterById, type CharacterId } from '@shared/personagens'
import { Button } from '../../design/Button'
import { Icon } from '../../design/Icon'
import { Note, NOTE_ACTION_CLASS } from '../../design/Note'
import { QUIET_BUTTON } from '../chat/ChatMessages'
import { atendimentoErrorReason, useAtendimento } from '../atendimento/atendimentoStore'
import { AgentAvatar } from './AgentAvatar'
import { useAutomations } from './automationsStore'

export type TipoPronto = ModeloPronto['tipo']

/** O que a galeria precisa de cada agente do tipo: o nome (para o "Cora 2") e o modelo de onde veio ("Já adicionado"). */
export interface AgenteExistente {
  name: string
  fromTemplate?: CharacterId | undefined
}

/** O controle que abriu a galeria: o botão "Agentes prontos" ou o link da faixa. */
export type OrigemGaleria = 'agentes-prontos-abrir' | 'agentes-prontos-faixa-abrir'

interface GaleriaState {
  /** A galeria aberta em cada aba (fecha ao sair da aba). */
  aberta: Readonly<Record<TipoPronto, boolean>>
  origem: Readonly<Record<TipoPronto, OrigemGaleria>>
  /** Adendo 2 (B3): a aba que, ao voltar para a lista, devolve o foco a quem abriu a galeria. */
  devolverFoco: TipoPronto | null
  /** O modelo sendo adicionado agora (o botão fica desabilitado). */
  salvando: Readonly<Partial<Record<CharacterId, boolean>>>
  /** A frase da recusa do store, no cartão do modelo. */
  falha: Readonly<Partial<Record<CharacterId, string>>>
  abrir: (tipo: TipoPronto, origem?: OrigemGaleria) => void
  /** `voltar`: pelo "← Agentes" ou pelo Esc (o foco volta a quem abriu); sem ele, a aba só saiu da tela. */
  fechar: (tipo: TipoPronto, voltar?: boolean) => void
  focoDevolvido: () => void
}

export const useGaleriaProntos = create<GaleriaState>()((set) => ({
  aberta: { automacoes: false, atendimento: false },
  origem: { automacoes: 'agentes-prontos-abrir', atendimento: 'agentes-prontos-abrir' },
  devolverFoco: null,
  salvando: {},
  falha: {},
  abrir: (tipo, origem = 'agentes-prontos-abrir') => set((state) => ({ aberta: { ...state.aberta, [tipo]: true }, origem: { ...state.origem, [tipo]: origem }, devolverFoco: null, falha: {} })),
  fechar: (tipo, voltar = false) => set((state) => ({ aberta: { ...state.aberta, [tipo]: false }, devolverFoco: voltar ? tipo : null, falha: {} })),
  focoDevolvido: () => set({ devolverFoco: null }),
}))

/**
 * Adendo 2 (B3): a tecla dentro da galeria. Esc fecha (como o "Novo contato" do funil: no próprio contêiner, só se
 * ninguém dentro já tratou o Esc) e não fecha com um "Adicionar" em curso.
 */
export function teclaDaGaleria(key: string, jaTratada: boolean, salvando: boolean): 'fechar' | null {
  return key === 'Escape' && !jaTratada && !salvando ? 'fechar' : null
}

/** Adendo 2 (B3): ao voltar à lista, o foco vai para quem abriu; sem a faixa (fechada no meio), para o botão. */
export function devolverFocoNaAba(raiz: HTMLElement | null, origem: OrigemGaleria): void {
  const alvo = raiz?.querySelector<HTMLElement>(`[data-action="${origem}"]`) ?? raiz?.querySelector<HTMLElement>('[data-action="agentes-prontos-abrir"]')
  alvo?.focus()
}

/** Sem detalhe técnico: a mesma frase genérica de "não salvou" que o app já usa. */
const FALHA_AO_SALVAR = atendimentoErrorReason('')

/** "Adicionar": cria o agente pela galeria, com um nome que ainda não existe; recusa fica no cartão. */
export async function adicionarPronto(modelo: ModeloPronto, existentes: readonly AgenteExistente[]): Promise<void> {
  const galeria = useGaleriaProntos
  if (galeria.getState().salvando[modelo.id]) return
  galeria.setState((state) => ({ salvando: { ...state.salvando, [modelo.id]: true }, falha: { ...state.falha, [modelo.id]: undefined } }))
  const nomes = existentes.map((agent) => agent.name)
  // Adendo 2 (B1): o salvar que rejeita (app bloqueado no meio, canal recusado) não deixa o cartão preso em "salvando".
  let falha: string | undefined = FALHA_AO_SALVAR
  try {
    const result = modelo.tipo === 'automacoes' ? await useAutomations.getState().saveAgent(modeloComoPedido(modelo, nomes)) : await useAtendimento.getState().saveAgent(modeloComoPedido(modelo, nomes))
    falha = result.ok ? undefined : result.reason
  } catch {
    // A frase genérica fica.
  } finally {
    galeria.setState((state) => ({ salvando: { ...state.salvando, [modelo.id]: false }, falha: { ...state.falha, [modelo.id]: falha } }))
  }
}

interface FaixaState {
  faixaAberta: boolean
  carregar: () => Promise<void>
  fechar: () => Promise<void>
}

/** D15: a faixa da instalação nova. Lida ao montar a aba; fechar some na hora nas duas abas e grava no marcador. */
export const useFaixaProntos = create<FaixaState>()((set) => ({
  faixaAberta: false,
  carregar: async () => {
    const result = await window.__scribeApi.invoke('scribe:agentes-prontos-estado').catch(() => null)
    set({ faixaAberta: result?.faixaAberta ?? false })
  },
  fechar: async () => {
    set({ faixaAberta: false })
    await window.__scribeApi.invoke('scribe:agentes-prontos-faixa-fechar').catch(() => null)
  },
}))

/** Quadro 12: acima da lista, nas duas abas, enquanto o marcador diz `faixaAberta`. */
export function FaixaProntos({ onAbrir }: { onAbrir: () => void }) {
  return (
    <div data-agentes-prontos-faixa>
      <Note
        id="agentes-prontos-faixa"
        icon={Info}
        action={
          <button type="button" data-action="agentes-prontos-faixa-fechar" aria-label="Fechar o aviso" title="Fechar o aviso" onClick={() => void useFaixaProntos.getState().fechar()} className={`${QUIET_BUTTON} w-7 justify-center px-0`}>
            <Icon icon={X} size={14} />
          </button>
        }
      >
        {'Estes três já vieram prontos. Veja os outros em '}
        <button type="button" data-action="agentes-prontos-faixa-abrir" onClick={onAbrir} className={NOTE_ACTION_CLASS}>
          Agentes prontos
        </button>
        {'.'}
      </Note>
    </div>
  )
}

const FRASE: Readonly<Record<TipoPronto, string>> = {
  automacoes: 'Cada agente pronto chega parado: sem agendamento, até você pedir ou agendar.',
  atendimento: 'Agente de atendimento só responde nas conversas em que você o colocar.',
}

const VOLTAR: Readonly<Record<TipoPronto, string>> = { automacoes: 'Agentes', atendimento: 'Atendimento' }

export function GaleriaProntos({ tipo, existentes, onVoltar }: { tipo: TipoPronto; existentes: readonly AgenteExistente[]; onVoltar: () => void }) {
  const salvando = useGaleriaProntos((state) => state.salvando)
  const falha = useGaleriaProntos((state) => state.falha)
  const voltarRef = useRef<HTMLButtonElement>(null)
  // Adendo 2 (B3): ao abrir, o foco vai para o "voltar", como o nível de seção da barra lateral (design.md, "Foco").
  useEffect(() => voltarRef.current?.focus(), [])
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (teclaDaGaleria(event.key, event.defaultPrevented, Object.values(useGaleriaProntos.getState().salvando).some(Boolean)) !== 'fechar') return
    event.preventDefault()
    onVoltar()
  }
  return (
    <div data-agentes-prontos={tipo} className="flex flex-col gap-4" onKeyDown={onKeyDown}>
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <button ref={voltarRef} type="button" data-action="agentes-prontos-voltar" onClick={onVoltar} className={QUIET_BUTTON}>
            <Icon icon={ArrowLeft} size={14} />
            {VOLTAR[tipo]}
          </button>
          <h2 className="text-15 font-semibold text-title">Agentes prontos</h2>
        </div>
        <p className="text-13 text-text-muted">{FRASE[tipo]}</p>
      </div>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-3">
        {modelosDoTipo(tipo).map((modelo) => (
          <CartaoPronto
            key={modelo.id}
            modelo={modelo}
            adicionado={existentes.some((agent) => agent.fromTemplate === modelo.id)}
            salvando={salvando[modelo.id] ?? false}
            falha={falha[modelo.id]}
            onAdicionar={() => void adicionarPronto(modelo, existentes)}
          />
        ))}
      </ul>
    </div>
  )
}

function CartaoPronto({ modelo, adicionado, salvando, falha, onAdicionar }: { modelo: ModeloPronto; adicionado: boolean; salvando: boolean; falha: string | undefined; onAdicionar: () => void }) {
  const { nome, papel, jeito } = characterById(modelo.id)
  const fallback = modelo.tipo === 'automacoes' ? { kind: 'automacoes' as const, icon: modelo.agente.icon, color: modelo.agente.color } : { kind: 'atendimento' as const }
  return (
    <li data-agente-pronto={modelo.id} className="flex flex-col gap-2 rounded-[var(--radius-panel)] border border-line-strong bg-bg-raised p-3">
      <div className="flex items-start gap-3">
        <AgentAvatar key={modelo.id} size={64} character={modelo.id} pose="padrao" fallback={fallback} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h3 className="text-15 font-semibold text-title">{nome}</h3>
          <p className="text-13 text-text-muted">{papel}</p>
          <p className="mt-1 text-13 text-text">{modelo.descricao}</p>
          {modelo.tipo === 'atendimento' && (
            <div className="mt-2 flex flex-col gap-0.5">
              <p className="text-12 text-text-muted">Tom</p>
              <p className="text-13 text-text">{jeito}</p>
            </div>
          )}
        </div>
      </div>
      {modelo.nota && (
        <p data-agente-pronto-nota className="flex items-start gap-1.5 text-12 text-text-muted">
          <Icon icon={modelo.precisa.includes('internet') ? Globe : Shield} size={14} className="mt-px shrink-0" />
          <span>{modelo.nota}</span>
        </p>
      )}
      {falha && (
        <p role="alert" className="text-12 text-rec">
          {falha}
        </p>
      )}
      <div className="mt-auto flex flex-wrap items-center gap-3 border-t border-line pt-2">
        <Button variant="secondary" icon={Plus} action="agente-pronto-adicionar" ariaLabel={`Adicionar ${nome}`} onClick={onAdicionar} disabled={salvando}>
          Adicionar
        </Button>
        {adicionado && (
          <span data-agente-pronto-adicionado className="inline-flex items-center gap-1 text-12 text-text-muted">
            <Icon icon={Check} size={14} />
            <span aria-hidden="true">Já adicionado</span>
            <span className="sr-only">{`${nome} já adicionado`}</span>
          </span>
        )}
      </div>
    </li>
  )
}
