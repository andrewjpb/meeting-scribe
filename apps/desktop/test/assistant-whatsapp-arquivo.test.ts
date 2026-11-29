// Contrato 176: o cartão `whatsapp-arquivo` do Assistente. O bloco e a resolução pela mídia da mensagem (CA1), o estado
// gravado depois do Abrir, do Salvar… e da falha pelo `scribe:chat-action-state` (CA2), as frases dos erros, a instrução
// ao modelo (CA3) e o esquema gravado.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { CHAT_ACTION_KINDS, type ChatAction, type WhatsAppFileAction } from '../src/shared/assistant'
import type { Chat } from '../src/shared/chat'
import type { WhatsAppMedia } from '../src/shared/whatsapp'
import { whatsappFileErrorText } from '../src/shared/whatsapp-files'
import { actionsHistory, createChatActions, extractActions, type ActionResolver } from '../src/main/chat/actions'
import { chatActionSchema, createFileChatStore } from '../src/main/chat/store'
import { assistantSystemPrompt } from '../src/main/claude-cli/chat'

const SP = 'America/Sao_Paulo'
const BRUNO = '5511922220000@s.whatsapp.net'
const NOW = Date.parse('2026-11-29T10:00:00-03:00')
const ISO = new Date(NOW).toISOString()

const PDF: WhatsAppMedia = { kind: 'document', mime: 'application/pdf', size: 319 * 1024, name: 'Proposta_Migracao_Tribecca_LAP.pdf', downloadable: true }
const MEDIA: Readonly<Record<string, WhatsAppMedia | null>> = {
  m9: PDF,
  // Sem as chaves do download (mensagem de antes do contrato 148).
  m10: { ...PDF, name: 'Antigo.pdf', downloadable: false },
  // Mensagem sem mídia.
  m11: null,
  // Nome com caminho: só o último segmento vira o nome do cartão.
  m12: { ...PDF, name: '../../segredo/Cronograma.pdf', size: null },
}

const block = (json: unknown): string => `Achei o PDF.\n\n\`\`\`lap-acao\n${JSON.stringify(json)}\n\`\`\``

function resolver(patch: Partial<ActionResolver> = {}): ActionResolver {
  let n = 0
  return {
    whatsappChat: (chatId) => Promise.resolve(chatId === BRUNO ? { name: 'Bruno Lima', kind: 'person' } : null),
    whatsappMedia: (chatId, messageId) => Promise.resolve(chatId === BRUNO ? (MEDIA[messageId] ?? null) : null),
    now: () => NOW,
    timeZone: () => SP,
    newId: () => `a${++n}`,
    ...patch,
  }
}

async function cartoes(text: string, using: ActionResolver = resolver()): Promise<ChatAction[]> {
  return (await extractActions(text, using)).actions
}

let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'assistente-whatsapp-arquivo-'))
})
afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

const chatWith = (actions: ChatAction[]): Chat => ({
  id: 'c1',
  meetingId: null,
  title: 'PDF do Bruno',
  createdAt: ISO,
  messages: [
    { role: 'user', text: 'abre o PDF que o Bruno mandou', at: ISO },
    { role: 'assistant', text: 'Achei o PDF.', at: ISO, actions },
  ],
  scope: { kind: 'all' },
  model: null,
  thinkMore: false,
})
const ref = { chatId: 'c1', index: 1, actionId: 'a1' }

async function setup() {
  const [card] = await cartoes(block({ tipo: 'whatsapp-arquivo', conversa: BRUNO, midia: 'm9' }))
  const store = createFileChatStore({ dir })
  await store.save(chatWith([card as ChatAction]))
  const actions = createChatActions({ store, timeZone: () => SP, now: () => NOW })
  const saved = async (): Promise<WhatsAppFileAction> => (await store.get('c1'))?.messages[1]?.actions?.[0] as WhatsAppFileAction
  return { actions, saved }
}

describe('contrato 176, CA1: o bloco e a resolução pela mídia da mensagem', () => {
  it('documento que baixa → cartão com o nome, o tipo, o tamanho e a conversa lidos do app, `proposed`', async () => {
    const extracted = await extractActions(block({ tipo: 'whatsapp-arquivo', conversa: BRUNO, midia: 'm9', nota: 'Proposta de migração enviada ontem às 12:58.' }), resolver())
    expect(extracted.text).toBe('Achei o PDF.')
    expect(extracted.actions).toEqual([
      {
        id: 'a1',
        status: 'proposed',
        result: null,
        kind: 'whatsapp-arquivo',
        chatId: BRUNO,
        messageId: 'm9',
        name: 'Proposta_Migracao_Tribecca_LAP.pdf',
        mediaKind: 'document',
        size: 319 * 1024,
        chatName: 'Bruno Lima',
        note: 'Proposta de migração enviada ontem às 12:58.',
        savedFolderLabel: null,
        error: null,
      },
    ])
    // O cartão gravado passa pelo esquema da conversa.
    expect(chatActionSchema.safeParse(extracted.actions[0]).success).toBe(true)
  })

  it('o nome é o seguro (sem a pasta do remetente); sem nota, `null`; tamanho desconhecido, `null`', async () => {
    const [card] = (await cartoes(block({ tipo: 'whatsapp-arquivo', conversa: BRUNO, midia: 'm12' }))) as WhatsAppFileAction[]
    expect(card).toMatchObject({ name: 'Cronograma.pdf', size: null, note: null })
  })

  it('mídia que não existe, mensagem sem mídia e `downloadable:false` → nenhum cartão (o bloco fica como texto, sem erro)', async () => {
    for (const midia of ['m404', 'm11', 'm10']) {
      const extracted = await extractActions(block({ tipo: 'whatsapp-arquivo', conversa: BRUNO, midia }), resolver())
      expect(extracted.actions).toEqual([])
      expect(extracted.text).toContain(`"midia":"${midia}"`)
    }
  })

  it('conversa que não existe, id fora do padrão e sem a ponte (app bloqueado) → nenhum cartão', async () => {
    expect(await cartoes(block({ tipo: 'whatsapp-arquivo', conversa: '5511900000000@s.whatsapp.net', midia: 'm9' }))).toEqual([])
    expect(await cartoes(block({ tipo: 'whatsapp-arquivo', conversa: BRUNO, midia: '../m9' }))).toEqual([])
    expect(await cartoes(block({ tipo: 'whatsapp-arquivo', conversa: BRUNO }))).toEqual([])
    expect(await cartoes(block({ tipo: 'whatsapp-arquivo', conversa: BRUNO, midia: 'm9' }), resolver({ whatsappMedia: () => Promise.resolve(null) }))).toEqual([])
    expect(await cartoes(block({ tipo: 'whatsapp-arquivo', conversa: BRUNO, midia: 'm9' }), resolver({ whatsappMedia: () => Promise.reject(new Error('locked')) }))).toEqual([])
  })

  it('o tipo está na lista dos cartões', () => {
    expect(CHAT_ACTION_KINDS).toContain('whatsapp-arquivo')
  })
})

describe('contrato 176, CA2: o estado gravado depois do clique', () => {
  it('aberto → `done`; salvo → `done` com a pasta; abrir de novo continua valendo', async () => {
    const { actions, saved } = await setup()
    expect((await actions.setState({ ...ref, state: 'file-opened' })).ok).toBe(true)
    expect(await saved()).toMatchObject({ status: 'done', result: 'Aberto', savedFolderLabel: null, error: null })
    expect((await actions.setState({ ...ref, state: 'file-saved', folderLabel: '~/Downloads' })).ok).toBe(true)
    expect(await saved()).toMatchObject({ status: 'done', result: 'Salvo', savedFolderLabel: '~/Downloads', error: null })
    expect((await actions.setState({ ...ref, state: 'file-opened' })).ok).toBe(true)
    expect(await saved()).toMatchObject({ status: 'done', savedFolderLabel: '~/Downloads' })
    expect(actionsHistory([await saved()])).toContain('- arquivo "Proposta_Migracao_Tribecca_LAP.pdf" da conversa do WhatsApp Bruno Lima, salvo em ~/Downloads (Salvo)')
  })

  it('erro → `failed` com a frase; o arquivo salvo que sumiu volta a "Salvar…"; depois, abrir de novo grava `done`', async () => {
    const { actions, saved } = await setup()
    await actions.setState({ ...ref, state: 'file-saved', folderLabel: '~/Downloads' })
    expect((await actions.setState({ ...ref, state: 'file-failed', error: 'open-failed' })).ok).toBe(true)
    expect(await saved()).toMatchObject({ status: 'failed', error: 'O Mac não conseguiu abrir o arquivo.', savedFolderLabel: '~/Downloads' })
    await actions.setState({ ...ref, state: 'file-failed', error: 'missing' })
    expect(await saved()).toMatchObject({ status: 'failed', error: 'Arquivo não encontrado', savedFolderLabel: null })
    await actions.setState({ ...ref, state: 'file-opened' })
    expect(await saved()).toMatchObject({ status: 'done', error: null })
  })

  it('recusa: salvo sem pasta, falha sem erro ou `cancelled`, campo a mais e o estado do arquivo em outro cartão', async () => {
    const { actions, saved } = await setup()
    expect(await actions.setState({ ...ref, state: 'file-saved' })).toEqual({ ok: false, error: 'invalid' })
    expect(await actions.setState({ ...ref, state: 'file-failed' })).toEqual({ ok: false, error: 'invalid' })
    expect(await actions.setState({ ...ref, state: 'file-failed', error: 'cancelled' })).toEqual({ ok: false, error: 'invalid' })
    expect(await actions.setState({ ...ref, state: 'file-saved', folderLabel: '~/Downloads', path: '/Users/x/Downloads/a.pdf' })).toEqual({ ok: false, error: 'invalid' })
    // O cartão do arquivo não tem "Descartar".
    expect(await actions.setState({ ...ref, state: 'dismissed' })).toEqual({ ok: false, error: 'done' })
    expect((await saved()).status).toBe('proposed')
    // A pasta vinda do renderer: uma linha, sem controle, até 200.
    for (const folderLabel of ['~/Downloads\nfalso', '~/Down\u0000loads', '~/Down\u0085loads', `~/${'a'.repeat(199)}`]) {
      expect(await actions.setState({ ...ref, state: 'file-saved', folderLabel })).toEqual({ ok: false, error: 'invalid' })
    }
    expect((await actions.setState({ ...ref, state: 'file-saved', folderLabel: `~/${'a'.repeat(198)}` })).ok).toBe(true)

    const [lembrete] = await cartoes(`\`\`\`lap-acao\n${JSON.stringify({ tipo: 'lembrete', quando: '2026-11-30T09:00:00-03:00', texto: 'Ligar' })}\n\`\`\``)
    const store = createFileChatStore({ dir: join(dir, 'outro') })
    await store.save(chatWith([lembrete as ChatAction]))
    const outras = createChatActions({ store, timeZone: () => SP, now: () => NOW })
    expect(await outras.setState({ ...ref, state: 'file-opened' })).toEqual({ ok: false, error: 'done' })
  })

  it('as frases dos erros: as três novas do 175 e as da mídia', () => {
    expect(whatsappFileErrorText('not-openable')).toBe('Esse tipo de arquivo não abre pelo app; salve e abra você mesmo.')
    expect(whatsappFileErrorText('open-failed')).toBe('O Mac não conseguiu abrir o arquivo.')
    expect(whatsappFileErrorText('write-failed')).toBe('Não foi possível gravar o arquivo.')
    expect(whatsappFileErrorText('missing')).toBe('Arquivo não encontrado')
    expect(whatsappFileErrorText('gone')).toBe('Este arquivo não está mais disponível no WhatsApp')
    expect(whatsappFileErrorText('too-big')).toBe('Arquivo grande demais')
    expect(whatsappFileErrorText('unavailable')).toBe('Não foi possível baixar agora. Tente de novo.')
  })
})

describe('contrato 176, CA3: a instrução ao modelo', () => {
  it('o tipo, o exemplo e a regra (só com "mídia <id>", nunca inventar, vale com mídia aberta, não envia)', () => {
    const prompt = assistantSystemPrompt('all')
    expect(prompt).toContain('"whatsapp-arquivo" com "conversa"')
    expect(prompt).toContain('{"tipo": "whatsapp-arquivo", "conversa": "5511911110000@s.whatsapp.net", "midia": "<id depois de mídia>"')
    expect(prompt).toContain('Nunca invente um id')
    expect(prompt).toContain('numa pergunta em que uma mídia foi aberta')
    expect(prompt).toContain('ele não envia nada')
  })
})

describe('contrato 176, CA2 e CA4: o cartão no renderer', () => {
  it('os cliques vão aos `scribe:whatsapp-file-*` e o estado ao `scribe:chat-action-state`; nada envia', () => {
    const source = readFileSync(join(import.meta.dirname, '../src/renderer/src/features/chat/ActionCards.tsx'), 'utf8')
    const fileCard = source.slice(source.indexOf('// --- Contrato 176'), source.indexOf('/** O cartão de uma ação, pelo tipo. */'))
    for (const channel of ['scribe:whatsapp-file-open', 'scribe:whatsapp-file-save', 'scribe:whatsapp-file-reveal']) expect(fileCard).toContain(`invoke('${channel}', request)`)
    expect(fileCard).toContain("setActionState(actionRef, state, undefined, file)")
    expect(fileCard).not.toMatch(/whatsappSend|whatsapp-send|emailSend|'scribe:chat-action-/)
    // A recusa do app bloqueado (o `invoke` rejeita com LOCKED_ERROR) mostra o mesmo aviso dos outros cartões.
    expect(fileCard).toContain("'Não foi possível concluir. Tente de novo.'")
  })
})
