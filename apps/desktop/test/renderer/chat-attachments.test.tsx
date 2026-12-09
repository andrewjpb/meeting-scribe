// Contrato 197 (mockups 01, 03, 04 e 05): a tela do campo do Assistente com anexos. As regras puras (o que passa do limite
// antes do IPC, a pasta solta, quando colar vira anexo, quando a pergunta pode sair) e a conversa renderizada com
// `react-dom/server` (sem DOM nos testes): o clipe antes do seletor de modelo, os três estados do chip, os chips na
// mensagem enviada, nada disso bloqueado nem na aba da reunião, e nenhum caminho de arquivo no renderer.
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CHAT_ATTACH_REFUSAL_TEXT, CHAT_ATTACHMENT_BYTES_MAX } from '../../src/shared/chat-attachments'
import { LOCK_STATUS_INITIAL } from '../../src/shared/lock'
import { useLock } from '../../src/renderer/src/app/lockStore'
import { canSend, isFolderItem, pasteKind, preCheck, readyIds, refusalText, type PendingAttachment } from '../../src/renderer/src/features/chat/attachmentsInput'
import { ChatConversation } from '../../src/renderer/src/features/chat/ChatConversation'
import { UserMessage } from '../../src/renderer/src/features/chat/ChatMessages'
import { useChat } from '../../src/renderer/src/features/chat/chatStore'
import type { ChatMeetings } from '../../src/renderer/src/features/chat/useChatMeetings'

vi.mock('zustand', async (original) => (await import('./zustand-ssr')).withCurrentState(await original()))

const KB = 1024
const MB = 1024 * KB
const file = (size: number, name = 'a.pdf'): { name: string; size: number } => ({ name, size })

const CONFERINDO: PendingAttachment = { localId: 'l1', name: 'Contrato de matrícula.docx', size: 86 * KB, kind: null, state: 'conferindo' }
const PRONTO: PendingAttachment = { localId: 'l2', id: '0123456789abcdef', name: 'Descritivo do curso.pdf', size: Math.round(1.2 * MB), kind: 'pdf', state: 'pronto' }
const RECUSADO: PendingAttachment = { localId: 'l3', name: 'Apresentacao.key', size: 3 * MB, state: 'recusado', error: 'tipo' }

const MEETINGS: ChatMeetings = { list: [], byId: new Map(), participant: null, topic: null }

const conversation = (meetingId: string | null = null): string =>
  renderToStaticMarkup(
    <MemoryRouter>
      <ChatConversation chatId={null} meetingId={meetingId} meetings={MEETINGS} contextOpen={false} onContextOpen={() => undefined} />
    </MemoryRouter>,
  )

const count = (html: string, needle: string): number => html.split(needle).length - 1

beforeEach(() => {
  vi.stubGlobal('window', { __scribeApi: { invoke: vi.fn(() => new Promise(() => undefined)), send: vi.fn(), on: vi.fn(() => () => undefined) } })
  useChat.setState({ claude: 'found', chats: {}, answers: {}, drafts: {}, sending: {}, redoing: {}, failures: {}, pendingAttachments: {} })
  useLock.setState({ status: LOCK_STATUS_INITIAL })
})

afterEach(() => {
  vi.unstubAllGlobals()
  useChat.setState({ pendingAttachments: {} })
  useLock.setState({ status: LOCK_STATUS_INITIAL })
})

describe('limites antes do IPC e o envio (CA1)', () => {
  it('acima de 20 MB é grande; do 9º em diante, limite', () => {
    expect(preCheck([file(21 * MB), file(KB)], 0)).toEqual(['grande', 'ok'])
    expect(preCheck([file(KB), file(KB), file(KB)], 7)).toEqual(['ok', 'limite', 'limite'])
    expect(preCheck([file(CHAT_ATTACHMENT_BYTES_MAX)], 0)).toEqual(['ok'])
    // O grande não ocupa lugar no limite.
    expect(preCheck([file(21 * MB), file(KB)], 7)).toEqual(['grande', 'ok'])
  })

  it('sai com texto ou um pronto; nunca com um conferindo; só recusado não basta', () => {
    const base = { busy: false, claude: true, noneChosen: false }
    expect(canSend({ ...base, text: '', list: [PRONTO] })).toBe(true)
    expect(canSend({ ...base, text: '', list: [PRONTO, CONFERINDO] })).toBe(false)
    expect(canSend({ ...base, text: 'Resuma', list: [CONFERINDO] })).toBe(false)
    expect(canSend({ ...base, text: '', list: [RECUSADO] })).toBe(false)
    expect(canSend({ ...base, text: 'Resuma', list: [RECUSADO] })).toBe(true)
    expect(canSend({ ...base, text: '   ', list: [] })).toBe(false)
    expect(canSend({ ...base, text: 'Oi', list: [], busy: true })).toBe(false)
    expect(canSend({ ...base, text: 'Oi', list: [], claude: false })).toBe(false)
    expect(canSend({ ...base, text: 'Oi', list: [], noneChosen: true })).toBe(false)
    expect(readyIds([CONFERINDO, PRONTO, RECUSADO])).toEqual(['0123456789abcdef'])
  })
})

describe('colar (CA2)', () => {
  it('print, Finder e imagem do navegador anexam; texto do Word e texto puro entram como texto', () => {
    expect(pasteKind(['Files'], '', 1)).toBe('arquivos')
    expect(pasteKind(['Files', 'text/plain'], 'relatorio.pdf', 1)).toBe('arquivos')
    expect(pasteKind(['text/plain', 'text/html', 'text/rtf', 'Files'], 'Cláusula 3…', 1)).toBe('texto')
    expect(pasteKind(['Files', 'text/html'], '', 1)).toBe('arquivos')
    expect(pasteKind(['text/plain'], 'oi', 0)).toBe('texto')
  })
})

describe('pasta solta (CA3)', () => {
  it('só a entrada que diz isDirectory é pasta', () => {
    expect(isFolderItem({ webkitGetAsEntry: () => ({ isDirectory: true }) })).toBe(true)
    expect(isFolderItem({ webkitGetAsEntry: () => ({ isDirectory: false }) })).toBe(false)
    expect(isFolderItem({ webkitGetAsEntry: () => null })).toBe(false)
    expect(isFolderItem({})).toBe(false)
  })
})

describe('o campo do Assistente (CA4, CA9)', () => {
  it('o clipe vem antes do seletor de modelo; a aba da reunião não tem clipe', () => {
    const html = conversation()
    expect(html).toContain('data-action="chat-attach"')
    expect(html).toContain('aria-label="Anexar arquivos"')
    expect(html.indexOf('data-action="chat-attach"')).toBeLessThan(html.indexOf('data-chat-model-select'))
    expect(html).not.toContain('data-chat-attachments')
    expect(conversation('m1')).not.toContain('chat-attach')
  })

  it('os três estados do chip, o motivo da recusa e "Enviar" desabilitado com um conferindo', () => {
    useChat.setState({ pendingAttachments: { 'new:all': [CONFERINDO, PRONTO, RECUSADO] } })
    const html = conversation()
    expect(html).toContain('aria-label="Anexos da pergunta"')
    expect(count(html, 'data-chat-attachment="')).toBe(3)
    expect(html).toContain('data-chat-attachment-state="conferindo"')
    expect(html).toContain('data-chat-attachment-state="pronto"')
    expect(html).toContain('data-chat-attachment-state="recusado"')
    expect(html).toContain('conferindo…')
    expect(html).toContain('1,2 MB')
    expect(html).toContain('O Assistente ainda não lê este tipo de arquivo.')
    expect(count(html, 'aria-label="Tirar o anexo ')).toBe(3)
    // A faixa fica acima do campo.
    expect(html.indexOf('data-chat-attachments')).toBeLessThan(html.indexOf('data-chat-input'))
    expect(html).toMatch(/<button[^>]*data-action="chat-send"[^>]*disabled=""/)
    // CA9: nada de estilo inline nem sombra, e o raio dos chips é o do controle.
    expect(html).not.toContain('style=')
    const chips = [...html.matchAll(/<li data-chat-attachment="[^"]*"[^>]*class="([^"]*)"/g)].map((match) => match[1] ?? '')
    expect(chips).toHaveLength(3)
    for (const classes of chips) {
      expect(classes).toContain('rounded-[var(--radius-control)]')
      expect(classes).not.toMatch(/shadow|ring-|rounded-(lg|xl|full)/)
    }
  })

  it('só com um pronto e sem texto, "Enviar" fica habilitado', () => {
    useChat.setState({ pendingAttachments: { 'new:all': [PRONTO] } })
    expect(conversation()).not.toMatch(/<button[^>]*data-action="chat-send"[^>]*disabled=""/)
  })

  it('o texto de cada recusa vem do shared', () => {
    for (const [error, text] of Object.entries(CHAT_ATTACH_REFUSAL_TEXT)) expect(refusalText(error as keyof typeof CHAT_ATTACH_REFUSAL_TEXT)).toBe(text)
  })
})

describe('a mensagem enviada (CA5)', () => {
  const ANEXOS = [
    { id: '0123456789abcdef', name: 'Descritivo do curso.pdf', kind: 'pdf' as const, size: Math.round(2.4 * MB) },
    { id: 'fedcba9876543210', name: 'Print da grade.png', kind: 'imagem' as const, size: 380 * KB },
  ]

  it('só com anexos: dois chips sem X e nenhum balão vazio', () => {
    const html = renderToStaticMarkup(<UserMessage text="" attachments={ANEXOS} card />)
    expect(html).toContain('data-chat-message-attachments')
    expect(count(html, 'data-chat-attachment="')).toBe(2)
    expect(html).not.toContain('aria-label="Tirar o anexo')
    expect(html).not.toMatch(/<p[\s>]/)
    expect(html).toContain('2,4 MB')
    expect(html).toContain('380 KB')
  })

  it('com texto: os chips antes do texto', () => {
    const html = renderToStaticMarkup(<UserMessage text="Resuma o descritivo" attachments={ANEXOS} card />)
    expect(html.indexOf('data-chat-message-attachments')).toBeLessThan(html.indexOf('Resuma o descritivo'))
    expect(html).toMatch(/<p[\s>]/)
  })

  it('sem anexos, a mensagem de sempre', () => {
    expect(renderToStaticMarkup(<UserMessage text="Oi" />)).toBe(renderToStaticMarkup(<UserMessage text="Oi" attachments={[]} />))
    expect(renderToStaticMarkup(<UserMessage text="Oi" />)).not.toContain('data-chat-message-attachments')
  })
})

describe('bloqueado (CA6)', () => {
  it('sem clipe e sem faixa', () => {
    useChat.setState({ pendingAttachments: { 'new:all': [PRONTO] } })
    useLock.setState({ status: { ...LOCK_STATUS_INITIAL, locked: true } })
    const html = conversation()
    expect(html).not.toContain('chat-attach')
    expect(html).not.toContain('data-chat-attachments')
  })
})

describe('nenhum caminho de arquivo no renderer (CA8)', () => {
  it('os arquivos da conversa não usam webUtils, getPathForFile nem o .path de um File', () => {
    // O texto de cada arquivo da pasta (o `?raw` do Vite: os testes do renderer não têm os tipos do Node para `readFileSync`).
    const sources = import.meta.glob<string>('../../src/renderer/src/features/chat/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true })
    expect(Object.keys(sources).length).toBeGreaterThan(5)
    expect(Object.keys(sources).some((name) => name.endsWith('/ChatConversation.tsx'))).toBe(true)
    for (const [name, source] of Object.entries(sources)) {
      expect(source, name).not.toContain('webUtils')
      expect(source, name).not.toContain('getPathForFile')
      expect(source, name).not.toMatch(/\b(file|item|entry|dropped|pasted)\.path\b/)
    }
  })
})
