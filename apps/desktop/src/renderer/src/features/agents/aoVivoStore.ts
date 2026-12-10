// Agentes ao vivo no renderer (contrato 212, plan D6): os fatos que o main mandou (`scribe:agents-live` uma vez ao montar a
// lista, depois só o aviso `scribe:agents-live-changed`) e o relógio de 30 s que refaz os textos relativos ("há 3 min",
// "Pausado até 15:30" que vence) chamando a visão pura de novo, sem IPC. Um relógio só para a tela inteira, ligado
// enquanto uma lista de agentes está montada. Nada é gravado daqui (N6).
import { useEffect, useMemo } from 'react'
import { create } from 'zustand'
import { visaoAtendimento, visaoAutomacao, type AgentesAoVivo, type VisaoAoVivo } from '@shared/agentes-ao-vivo'
import { chatLabel } from '../atendimento/format'

export const AO_VIVO_TICK_MS = 30_000

interface AoVivoState {
  /** `null` até a primeira leitura (ou com o app bloqueado). */
  fatos: AgentesAoVivo | null
  /** O "agora" dos textos, no passo do relógio. */
  agora: number
  carregar: () => Promise<void>
}

let ouvindo = false

/** Uma vez só: o aviso do main troca os fatos inteiros. */
function ouvir(): void {
  if (ouvindo) return
  ouvindo = true
  window.__scribeApi.on('scribe:agents-live-changed', (fatos) => useAoVivo.setState({ fatos, agora: Date.now() }))
}

export const useAoVivo = create<AoVivoState>()((set) => ({
  fatos: null,
  agora: Date.now(),
  carregar: async () => {
    ouvir()
    try {
      set({ fatos: await window.__scribeApi.invoke('scribe:agents-live'), agora: Date.now() })
    } catch {
      // Recusado (app bloqueado) ou falhou: sem fatos, o cartão fica sem estado e sem "Hoje" (nada de texto velho no
      // relógio). Sem nova tentativa: o próximo aviso do main (inclusive o do desbloqueio) ou a próxima montagem repõe.
      set({ fatos: null })
    }
  },
}))

let montadas = 0
let relogio: ReturnType<typeof setInterval> | null = null

/**
 * Uma lista entrou na tela: liga o relógio se for a primeira. Devolve a saída, que desliga o relógio quando a última
 * sai. Separado do hook para o teste com relógio falso.
 */
export function entrarNaTela(): () => void {
  montadas += 1
  if (relogio === null) {
    useAoVivo.setState({ agora: Date.now() })
    relogio = setInterval(() => useAoVivo.setState({ agora: Date.now() }), AO_VIVO_TICK_MS)
  }
  let saiu = false
  return () => {
    if (saiu) return
    saiu = true
    montadas -= 1
    if (montadas === 0 && relogio !== null) {
      clearInterval(relogio)
      relogio = null
    }
  }
}

/** O relógio de 30 s, só enquanto quem chama está montado. */
export function useAoVivoTicker(): void {
  useEffect(() => entrarNaTela(), [])
}

/** O fuso do Mac. */
const fuso = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone

/** O cartão de um agente das Automações; `null` sem fatos. */
export function useVisaoAutomacao(agentId: string): VisaoAoVivo | null {
  const fatos = useAoVivo((state) => state.fatos?.automacoes.find((item) => item.agentId === agentId) ?? null)
  const agora = useAoVivo((state) => state.agora)
  return useMemo(() => (fatos ? visaoAutomacao(fatos, agora, fuso()) : null), [fatos, agora])
}

/**
 * O cartão de um agente de atendimento; o nome da conversa vem da lista do WhatsApp (sem nome, o número). Quem chama
 * passa os `chats` do store do WhatsApp: nada em `features/agents` importa o WhatsApp (contrato 23, CA10).
 */
export function useVisaoAtendimento(agentId: string, chats: readonly { id: string; name: string }[] | null): VisaoAoVivo | null {
  const fatos = useAoVivo((state) => state.fatos?.atendimento.find((item) => item.agentId === agentId) ?? null)
  const agora = useAoVivo((state) => state.agora)
  return useMemo(() => (fatos ? visaoAtendimento(fatos, agora, fuso(), (chatId) => chatLabel(chatId, chats ?? [])) : null), [fatos, agora, chats])
}
