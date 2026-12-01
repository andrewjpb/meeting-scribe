// As mensagens do domínio `whatsapp-mensagens` dos Boards (contrato 184, D9). Carregadas pelo canal próprio dos boards,
// que lê as últimas mensagens sem zerar as não lidas (contrato 182); depois, cada mensagem nova que o main avisa entra
// na hora nas janelas já carregadas, sem pedir de novo. Fora de "conectado", as janelas ficam desligadas e vazias.
import { create } from 'zustand'
import { MENSAGENS_JANELA_MAX, type BoardMensagem } from '@shared/boards'
import type { WhatsAppMessage } from '@shared/whatsapp'
import { rereadWhenUnlocked } from '../../app/lockStore'
import { useWhatsApp } from '../whatsapp/whatsappStore'

const DIA_MS = 24 * 60 * 60 * 1000
/** O mesmo teto do main (contrato 182). */
export const MENSAGENS_MAX = 500

export type EstadoMensagens = 'carregando' | 'ligado' | 'desligado'

export interface JanelaMensagens {
  estado: EstadoMensagens
  mensagens: BoardMensagem[]
}

interface MensagensStoreState {
  /** Por janela em dias (a maior `janela.dias` dos widgets do board). */
  porDias: Record<number, JanelaMensagens>
  carregar: (dias: number) => Promise<void>
}

/**
 * A lista com a mensagem nova: a mais nova primeiro, sem repetir o id (a nova troca a de antes), sem as que saíram da
 * janela e com no máximo 500.
 */
export function acrescentarMensagem(lista: readonly BoardMensagem[], item: BoardMensagem, dias: number, now: number): BoardMensagem[] {
  const desde = now - dias * DIA_MS
  return [item, ...lista.filter((m) => m.id !== item.id)]
    .filter((m) => m.at >= desde)
    .sort((a, b) => b.at - a.at)
    .slice(0, MENSAGENS_MAX)
}

/** A mensagem do aviso do main no formato dos boards; o tipo da conversa sai da lista do WhatsApp ou do id. */
function paraBoard(message: WhatsAppMessage, chatName: string): BoardMensagem {
  const chat = useWhatsApp.getState().chats?.find((c) => c.id === message.chatId)
  return {
    id: message.id,
    chatId: message.chatId,
    chatName: chat?.name ?? chatName,
    chatKind: chat?.kind ?? (message.chatId.endsWith('@g.us') ? 'group' : 'person'),
    author: message.author,
    fromMe: message.fromMe,
    at: message.at,
    type: message.type,
    text: message.text,
  }
}

const relendo = new Map<number, () => void>()

export const useMensagensBoards = create<MensagensStoreState>()((set) => ({
  porDias: {},

  carregar: async (dias) => {
    const janela = Math.min(MENSAGENS_JANELA_MAX, Math.max(1, Math.round(dias)))
    set((state) => (state.porDias[janela] ? {} : { porDias: { ...state.porDias, [janela]: { estado: 'carregando', mensagens: [] } } }))
    try {
      const result = await window.__scribeApi.invoke('scribe:boards-whatsapp-mensagens', { dias: janela })
      const valor: JanelaMensagens = result.estado === 'ligado' ? { estado: 'ligado', mensagens: result.mensagens } : { estado: 'desligado', mensagens: [] }
      set((state) => ({ porDias: { ...state.porDias, [janela]: valor } }))
    } catch (error) {
      // Recusado com o app bloqueado: relê no desbloqueio.
      if (relendo.has(janela)) return
      const off = rereadWhenUnlocked(error, () => {
        relendo.delete(janela)
        void useMensagensBoards.getState().carregar(janela)
      })
      if (off) relendo.set(janela, off)
      else set((state) => ({ porDias: { ...state.porDias, [janela]: { estado: 'desligado', mensagens: [] } } }))
    }
  },
}))

/**
 * Acompanha o WhatsApp para as janelas carregadas: a mensagem nova entra na hora; fora de "conectado" as janelas ficam
 * desligadas e vazias, e a volta ao "conectado" relê cada uma. Devolve o cancelamento.
 */
export function watchMensagens(): () => void {
  const offMessage = window.__scribeApi.on('scribe:whatsapp-message', ({ message, chatName }) => {
    const { porDias } = useMensagensBoards.getState()
    const now = Date.now()
    const item = paraBoard(message, chatName)
    const proximo: Record<number, JanelaMensagens> = {}
    for (const [chave, janela] of Object.entries(porDias)) {
      const dias = Number(chave)
      proximo[dias] = janela.estado === 'ligado' ? { estado: 'ligado', mensagens: acrescentarMensagem(janela.mensagens, item, dias, now) } : janela
    }
    useMensagensBoards.setState({ porDias: proximo })
  })
  const offState = window.__scribeApi.on('scribe:whatsapp-state', (status) => {
    const { porDias, carregar } = useMensagensBoards.getState()
    const janelas = Object.keys(porDias).map(Number)
    if (status.state !== 'connected') {
      useMensagensBoards.setState({ porDias: Object.fromEntries(janelas.map((dias) => [dias, { estado: 'desligado', mensagens: [] }])) })
      return
    }
    for (const dias of janelas) if (porDias[dias]?.estado === 'desligado') void carregar(dias)
  })
  return () => {
    offMessage()
    offState()
  }
}
