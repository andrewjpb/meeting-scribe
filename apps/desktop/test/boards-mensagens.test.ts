// Contrato 182 (boards, CA4): as mensagens de `whatsapp-mensagens` com dependências falsas. Desligado não lê nada; as
// 10 conversas mais recentes da janela, 50 de cada pelo `lastMessages`; a conversa que falha fica vazia; no máximo 500,
// da mais nova para a mais antiga. O falso não tem `messages` (que zera as não lidas): chamar quebraria o teste.
import { describe, expect, it, vi } from 'vitest'
import { boardsMensagens } from '../src/main/boards/mensagens'
import type { WhatsAppChat, WhatsAppMessage, WhatsAppState } from '../src/shared/whatsapp'

const AGORA = Date.UTC(2026, 11, 1, 15)
const HORA = 60 * 60 * 1000
const DIA = 24 * HORA

const mensagem = (chatId: string, at: number, i: number): WhatsAppMessage => ({ id: `${chatId}-${i}`, chatId, author: 'Ana Souza', fromMe: i % 2 === 0, at, type: 'text', text: `oi ${i}`, media: null })

const conversa = (n: number, ultimaEm: number): WhatsAppChat => ({
  id: `55119999900${String(n).padStart(2, '0')}@s.whatsapp.net`,
  name: `Conversa ${n}`,
  kind: n % 2 === 0 ? 'group' : 'person',
  unread: 1,
  lastMessage: mensagem(`c${n}`, ultimaEm, 0),
})

function falso(state: WhatsAppState, chats: WhatsAppChat[], porConversa: (chatId: string, max: number) => Promise<WhatsAppMessage[]>) {
  const deps = {
    status: vi.fn(() => Promise.resolve({ state })),
    chats: vi.fn(() => Promise.resolve(chats)),
    lastMessages: vi.fn(porConversa),
    now: () => AGORA,
  }
  expect('messages' in deps).toBe(false)
  return deps
}

describe('mensagens do WhatsApp para os boards', () => {
  it('CA4: ponte parada devolve desligado sem ler conversas', async () => {
    const deps = falso('stopped', [conversa(1, AGORA)], () => Promise.resolve([]))
    expect(await boardsMensagens(deps, 7)).toEqual({ estado: 'desligado' })
    expect(deps.chats).not.toHaveBeenCalled()
    expect(deps.lastMessages).not.toHaveBeenCalled()
  })

  it('CA4: 12 recentes e 1 fora da janela → as 10 mais recentes, 50 de cada; a que falha fica vazia', async () => {
    const recentes = Array.from({ length: 12 }, (_, i) => conversa(i + 1, AGORA - (i + 1) * HORA))
    const antiga = conversa(99, AGORA - 8 * DIA)
    const falha = recentes[0]?.id
    const deps = falso('connected', [antiga, ...recentes.slice().reverse()], (chatId) => {
      if (chatId === falha) return Promise.reject(new Error('sem resposta'))
      return Promise.resolve([mensagem(chatId, AGORA - 2 * HORA, 1), mensagem(chatId, AGORA - 9 * DIA, 2)])
    })
    const result = await boardsMensagens(deps, 7)
    expect(deps.lastMessages).toHaveBeenCalledTimes(10)
    for (const call of deps.lastMessages.mock.calls) expect(call[1]).toBe(50)
    const pedidas = deps.lastMessages.mock.calls.map((call) => call[0])
    expect(new Set(pedidas)).toEqual(new Set(recentes.slice(0, 10).map((c) => c.id)))
    expect(pedidas).not.toContain(antiga.id)
    if (result.estado !== 'ligado') throw new Error('esperava ligado')
    // 9 conversas com uma mensagem dentro da janela cada; a de 9 dias atrás fica fora.
    expect(result.mensagens).toHaveLength(9)
    expect(result.mensagens.some((m) => m.chatId === falha)).toBe(false)
    const segunda = recentes[1] as WhatsAppChat
    expect(result.mensagens.find((m) => m.chatId === segunda.id)).toEqual({
      id: `${segunda.id}-1`,
      chatId: segunda.id,
      chatName: segunda.name,
      chatKind: segunda.kind,
      author: 'Ana Souza',
      fromMe: false,
      at: AGORA - 2 * HORA,
      type: 'text',
      text: 'oi 1',
    })
  })

  it('CA4: 600 mensagens viram 500, da mais nova para a mais antiga', async () => {
    const chats = Array.from({ length: 10 }, (_, i) => conversa(i + 1, AGORA - i * 1000))
    const deps = falso('connected', chats, (chatId) => {
      const n = Number(chatId.slice(11, 13))
      return Promise.resolve(Array.from({ length: 60 }, (_, j) => mensagem(chatId, AGORA - (j * 10 + n) * 60_000, j)))
    })
    const result = await boardsMensagens(deps, 1)
    if (result.estado !== 'ligado') throw new Error('esperava ligado')
    expect(result.mensagens).toHaveLength(500)
    const ats = result.mensagens.map((m) => m.at)
    expect(ats).toEqual([...ats].sort((a, b) => b - a))
    expect(ats[0]).toBe(Math.max(...ats))
    expect(result.mensagens[0]?.at).toBe(AGORA - 60_000)
  })
})
