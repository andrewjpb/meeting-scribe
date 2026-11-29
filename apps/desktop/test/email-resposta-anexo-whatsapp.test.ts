// Contrato 177 (whatsapp-arquivos C3, C4): a mídia de uma mensagem do WhatsApp como anexo do `email-resposta`. A
// resolução pela ponte com a mistura de pastas e os limites (CA1), o "Abrir no Composer" com os bytes de `whatsapp.media`
// e o `skipped` (CA2), o cartão gravado antes do 177 lido como pasta (CA3) e a instrução ao modelo (CA5).
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { emailReplyAttachmentSource, type ChatAction, type EmailReplyAction } from '../src/shared/assistant'
import { fileKindOf, type AssistantFolder, type FolderFileEntry } from '../src/shared/assistant-folders'
import type { EmailAccountStatus, EmailMessage } from '../src/shared/email'
import type { Chat } from '../src/shared/chat'
import type { WhatsAppMedia, WhatsAppMediaRequest, WhatsAppMediaResult } from '../src/shared/whatsapp'
import { actionsHistory, createChatActions, extractActions, type ActionResolver } from '../src/main/chat/actions'
import { folderFileId, type FolderIndex } from '../src/main/chat/folders'
import { chatActionSchema, createFileChatStore } from '../src/main/chat/store'
import { assistantSystemPrompt } from '../src/main/claude-cli/chat'
import { emailRef } from '../src/main/email/export'

const SP = 'America/Sao_Paulo'
const NOW = Date.parse('2026-11-29T10:00:00-03:00')
const ACCOUNT = '0a1b2c3d-1111-4222-8333-444455556666'
const OWN = 'andrew.teste@lap.example'
const CHAT = 'c1'
const BRUNO = '5511922220000@s.whatsapp.net'
const KB = 1024
const MB = 1024 * KB

const status: EmailAccountStatus = {
  account: {
    id: ACCOUNT,
    address: OWN,
    name: 'Andrew',
    username: OWN,
    incoming: { protocol: 'imap', host: 'imap.lap.example', port: 993, security: 'tls' },
    outgoing: { host: 'smtp.lap.example', port: 465, security: 'tls' },
    deleteFromServer: false,
  },
  state: 'connected',
  error: null,
  sentMailbox: 'Sent',
}
const received: EmailMessage = {
  id: '3',
  accountId: ACCOUNT,
  mailbox: 'INBOX',
  uid: 3,
  seen: false,
  flagged: false,
  answered: false,
  from: [{ name: 'Michel', address: 'michel@cliente.example' }],
  to: [{ name: null, address: OWN }],
  cc: [],
  subject: 'Proposta de migração da Tribecca',
  date: NOW - 3_600_000,
  messageId: '<m3@cliente.example>',
  inReplyTo: null,
  references: [],
}
const ref = emailRef(ACCOUNT, '3')
const block = (json: unknown): string => `\`\`\`lap-acao\n${JSON.stringify(json)}\n\`\`\``

const PDF: WhatsAppMedia = { kind: 'document', mime: 'application/pdf', size: 319 * KB, name: 'Proposta_Migracao_Tribecca_LAP.pdf', downloadable: true }
const MEDIA: Readonly<Record<string, WhatsAppMedia | null>> = {
  m9: PDF,
  // Sem as chaves do download.
  m10: { ...PDF, name: 'Antigo.pdf', downloadable: false },
  // Mensagem sem mídia.
  m11: null,
  // Sem o tamanho: não dá para conferir o limite.
  m12: { ...PDF, name: 'Sem-tamanho.pdf', size: null },
  // Sozinha acima de 20 MB.
  m13: { ...PDF, name: 'Video.mp4', kind: 'video', mime: 'video/mp4', size: 21 * MB },
  m14: { ...PDF, name: 'Planilha.xlsx', mime: 'application/vnd.ms-excel', size: 9 * MB },
  m15: { kind: 'image', mime: 'image/jpeg', size: 200 * KB, name: null, downloadable: true },
}

let root: string
let pasta: string
beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'resposta-anexo-whatsapp-')))
  pasta = join(root, 'Documentos LAP')
  mkdirSync(pasta)
})
afterEach(() => {
  rmSync(root, { recursive: true, force: true })
})

const folder = (): AssistantFolder => ({ id: 'f1', path: pasta, addedAt: '2026-11-29T10:00:00.000Z' })
function entryOf(relPath: string, size: number): FolderFileEntry {
  const name = relPath.slice(relPath.lastIndexOf('/') + 1)
  const kind = fileKindOf(name)
  if (!kind) throw new Error(`tipo fora do índice: ${name}`)
  return { id: folderFileId('f1', relPath), folderId: 'f1', relPath, name, ext: name.slice(name.lastIndexOf('.') + 1).toLowerCase(), kind: kind.kind, readable: kind.readable, size, mtime: 0 }
}
function put(relPath: string, size: number): FolderFileEntry {
  writeFileSync(join(pasta, relPath), Buffer.alloc(size, 'P'))
  return entryOf(relPath, size)
}
function indexOf(entries: readonly FolderFileEntry[]): FolderIndex {
  const map = new Map(entries.map((entry) => [entry.id, entry]))
  return {
    scans: () => Promise.resolve([]),
    markdown: () => Promise.resolve(null),
    resolve: (chatId, id) => (chatId === CHAT ? (map.get(id) ?? null) : null),
    folderOf: (entry) => (entry.folderId === 'f1' ? folder() : null),
    invalidate: () => undefined,
    forget: () => undefined,
    forgetAll: () => undefined,
  }
}

function resolver(entries: readonly FolderFileEntry[] = []): ActionResolver {
  const map = new Map(entries.map((entry) => [entry.id, entry]))
  return {
    email: (wanted) => Promise.resolve(wanted === ref ? { status, message: received, mailbox: null, pending: true } : null),
    folderFile: (id) => {
      const entry = map.get(id)
      return entry ? { entry, folderLabel: 'Documentos LAP' } : null
    },
    whatsappChat: (chatId) => Promise.resolve(chatId === BRUNO ? { name: 'Bruno Lima', kind: 'person' } : null),
    whatsappMedia: (chatId, messageId) => Promise.resolve(chatId === BRUNO ? (MEDIA[messageId] ?? null) : null),
    now: () => NOW,
    timeZone: () => SP,
    newId: () => 'a1',
  }
}

const wa = (midia: string, pedido?: string, conversa = BRUNO) => ({ whatsapp: { conversa, midia }, ...(pedido ? { pedido } : {}) })
const reply = async (json: Record<string, unknown>, entries: readonly FolderFileEntry[] = []): Promise<EmailReplyAction> => {
  const { actions } = await extractActions(block({ tipo: 'email-resposta', email: ref, texto: 'Segue a proposta.', ...json }), resolver(entries))
  const [action] = actions
  if (action?.kind !== 'email-resposta') throw new Error('sem cartão')
  return action
}

describe('anexo do WhatsApp resolvido pela ponte (CA1)', () => {
  it('a proposta do Bruno: source, conversa, mensagem, nome, tamanho, "WhatsApp · Bruno Lima", pedido e tipo', async () => {
    const action = await reply({ anexos: [wa('m9', 'proposta da Tribecca')] })
    expect(action.attachments).toHaveLength(1)
    expect(action.attachments[0]).toMatchObject({
      source: 'whatsapp',
      chatId: BRUNO,
      messageId: 'm9',
      name: 'Proposta_Migracao_Tribecca_LAP.pdf',
      relPath: 'Proposta_Migracao_Tribecca_LAP.pdf',
      bytes: 319 * KB,
      folderLabel: 'WhatsApp · Bruno Lima',
      requested: 'proposta da Tribecca',
      mediaKind: 'document',
    })
    expect(action.attachments[0]?.id).toMatch(/^[0-9a-f]{16}$/)
    expect(action.missing).toEqual([])
    // O cartão continua sem "Enviar": é o mesmo `email-resposta` do 168, proposto; e passa no esquema gravado.
    expect(action.status).toBe('proposed')
    expect(chatActionSchema.safeParse(action).success).toBe(true)
    // Nenhum caminho de arquivo no cartão.
    expect(JSON.stringify(action)).not.toMatch(/\/Users\/|userData|\.\.\//)
  })

  it('mídia inexistente, sem as chaves, sem tamanho, de outra conversa ou acima de 20 MB: em `missing` com o pedido', async () => {
    const action = await reply({
      anexos: [wa('m10', 'proposta antiga'), wa('m11', 'contrato'), wa('m12'), wa('m9', 'de outra conversa', '5511900000000@s.whatsapp.net'), wa('m13', 'vídeo da obra')],
    })
    expect(action.attachments).toEqual([])
    expect(action.missing).toEqual([
      'proposta antiga (arquivo do WhatsApp não encontrado)',
      'contrato (arquivo do WhatsApp não encontrado)',
      'Sem-tamanho.pdf (tamanho desconhecido)',
      'de outra conversa (arquivo do WhatsApp não encontrado)',
      'vídeo da obra (não coube no limite de 20 MB)',
    ])
  })

  it('imagem sem nome recebe o nome seguro do 176 e o ícone do tipo; a mesma mídia repetida entra uma vez', async () => {
    const action = await reply({ anexos: [wa('m15'), wa('m15', 'de novo')] })
    expect(action.attachments).toHaveLength(1)
    expect(action.attachments[0]).toMatchObject({ mediaKind: 'image', bytes: 200 * KB })
    expect(action.attachments[0]?.name).toMatch(/\.jpe?g$/)
  })

  it('mistura de pasta e WhatsApp no mesmo cartão, em ordem; os 20 MB contam os dois', async () => {
    const contrato = entryOf('Contrato.pdf', 9 * MB)
    const action = await reply({ anexos: [{ id: contrato.id, pedido: 'contrato' }, wa('m14', 'planilha'), wa('m9', 'proposta')] }, [contrato])
    // 9 MB + 9 MB cabem; a proposta (319 KB) também; total abaixo de 20 MB.
    expect(action.attachments.map((item) => [emailReplyAttachmentSource(item), item.name])).toEqual([
      ['pasta', 'Contrato.pdf'],
      ['whatsapp', 'Planilha.xlsx'],
      ['whatsapp', 'Proposta_Migracao_Tribecca_LAP.pdf'],
    ])
    const grande = entryOf('Grande.pdf', 12 * MB)
    const over = await reply({ anexos: [{ id: grande.id }, wa('m14', 'planilha'), wa('m9', 'proposta')] }, [grande])
    expect(over.attachments.map((item) => item.name)).toEqual(['Grande.pdf', 'Proposta_Migracao_Tribecca_LAP.pdf'])
    expect(over.missing).toEqual(['planilha (não coube no limite de 20 MB)'])
  })

  it('os 10 arquivos contam os dois: 9 da pasta e 2 do WhatsApp deixam o 11º de fora', async () => {
    const many = Array.from({ length: 9 }, (_, at) => entryOf(`d${at}.pdf`, 1000))
    const action = await reply({ anexos: [...many.map((entry) => ({ id: entry.id })), wa('m9', 'proposta'), wa('m15', 'foto')] }, many)
    expect(action.attachments).toHaveLength(10)
    expect(action.attachments[9]).toMatchObject({ source: 'whatsapp', messageId: 'm9' })
    expect(action.missing).toEqual(['foto (não coube no limite de 20 MB)'])
  })

  it('o histórico mostra a origem e o nome, como o cartão', async () => {
    const action = await reply({ anexos: [wa('m9', 'proposta da Tribecca')] })
    expect(actionsHistory([action])).toContain('com os anexos WhatsApp · Bruno Lima / Proposta_Migracao_Tribecca_LAP.pdf')
  })
})

describe('"Abrir no Composer" com o anexo do WhatsApp (CA2)', () => {
  const at = { chatId: CHAT, index: 1, actionId: 'a1' }
  async function setup(entries: readonly FolderFileEntry[], action: EmailReplyAction, media: (request: WhatsAppMediaRequest) => Promise<WhatsAppMediaResult>) {
    const store = createFileChatStore({ dir: join(root, 'conversas') })
    const chat: Chat = {
      id: CHAT,
      meetingId: null,
      title: 'Proposta para o Michel',
      createdAt: new Date(NOW).toISOString(),
      messages: [
        { role: 'user', text: 'responde o e-mail do Michel anexando a proposta que o Bruno mandou no WhatsApp', at: new Date(NOW).toISOString() },
        { role: 'assistant', text: 'Proponho.', at: new Date(NOW).toISOString(), actions: [action as ChatAction] },
      ],
      scope: { kind: 'all' },
      model: null,
      thinkMore: false,
    }
    await store.save(chat)
    const calls: WhatsAppMediaRequest[] = []
    const actions = createChatActions({
      store,
      timeZone: () => SP,
      now: () => NOW,
      folderIndex: indexOf(entries),
      whatsapp: {
        media: (request) => {
          calls.push(request)
          return media(request)
        },
      },
    })
    const stateOf = async (): Promise<ChatAction | undefined> => (await store.get(CHAT))?.messages[1]?.actions?.[0]
    return { actions, calls, stateOf }
  }

  it('pasta + WhatsApp: `whatsapp.media` só para o do WhatsApp, os dois em {name, bytes}; cartão `opened`', async () => {
    const contrato = put('Contrato.pdf', 1200)
    const action = await reply({ anexos: [{ id: contrato.id }, wa('m9', 'proposta da Tribecca')] }, [contrato])
    const bytes = new Uint8Array(319 * KB).fill(7)
    const { actions, calls, stateOf } = await setup([contrato], action, () => Promise.resolve({ ok: true, mime: 'application/pdf', bytes }))
    const result = await actions.emailCompose(at)
    expect(result).toMatchObject({ ok: true, skipped: [] })
    if (!result.ok) throw new Error('falhou')
    expect(calls).toEqual([{ chatId: BRUNO, messageId: 'm9' }])
    expect(result.attachments.map((item) => [item.name, item.bytes.byteLength])).toEqual([
      ['Contrato.pdf', 1200],
      ['Proposta_Migracao_Tribecca_LAP.pdf', 319 * KB],
    ])
    expect(await stateOf()).toMatchObject({ status: 'opened', result: 'Aberto no Composer' })
  })

  it('`{ok:false}` da mídia (ou a ponte que falha): o nome em `skipped`, o resto vai, o cartão abre', async () => {
    const contrato = put('Contrato.pdf', 100)
    const action = await reply({ anexos: [wa('m9', 'proposta'), { id: contrato.id }, wa('m15', 'foto')] }, [contrato])
    const photo = action.attachments[2]?.name ?? ''
    const { actions, calls, stateOf } = await setup([contrato], action, (request) =>
      request.messageId === 'm9' ? Promise.resolve({ ok: false, error: 'gone' }) : Promise.reject(new Error('ponte parada')),
    )
    const result = await actions.emailCompose(at)
    expect(calls.map((call) => call.messageId)).toEqual(['m9', 'm15'])
    expect(result).toMatchObject({ ok: true, skipped: ['Proposta_Migracao_Tribecca_LAP.pdf', photo] })
    if (!result.ok) throw new Error('falhou')
    expect(result.attachments.map((item) => item.name)).toEqual(['Contrato.pdf'])
    expect(await stateOf()).toMatchObject({ status: 'opened' })
  })

  it('a mídia baixada maior que o limite que sobra vai para `skipped`', async () => {
    const action = await reply({ anexos: [wa('m9', 'proposta')] })
    const { actions } = await setup([], action, () => Promise.resolve({ ok: true, mime: 'application/pdf', bytes: new Uint8Array(20 * MB + 1) }))
    expect(await actions.emailCompose(at)).toMatchObject({ ok: true, attachments: [], skipped: ['Proposta_Migracao_Tribecca_LAP.pdf'] })
  })
})

describe('cartão gravado antes do 177 (CA3)', () => {
  const old = {
    kind: 'email-resposta',
    id: 'a1',
    status: 'proposed',
    result: null,
    accountId: ACCOUNT,
    account: OWN,
    messageId: '3',
    mailbox: null,
    inReplyTo: null,
    to: ['michel@cliente.example'],
    toLabel: 'Michel',
    subject: 'Re: x',
    text: 'Ok',
    attachments: [{ id: '4492a3f272eebf5e', name: 'Contrato.pdf', relPath: 'Contratos/Contrato.pdf', folderLabel: 'Documentos LAP', bytes: 1200, requested: 'contrato' }],
    missing: [],
  }

  it('o anexo sem `source` é lido e tratado como pasta; o WhatsApp exige conversa, mensagem e tipo', () => {
    const parsed = chatActionSchema.parse(old)
    if (parsed.kind !== 'email-resposta') throw new Error('tipo')
    expect(parsed.attachments[0]?.source).toBeUndefined()
    expect(emailReplyAttachmentSource(parsed.attachments[0] ?? { source: undefined })).toBe('pasta')
    const item = old.attachments[0]
    expect(chatActionSchema.safeParse({ ...old, attachments: [{ ...item, source: 'whatsapp' }] }).success).toBe(false)
    expect(chatActionSchema.safeParse({ ...old, attachments: [{ ...item, chatId: BRUNO, messageId: 'm9', mediaKind: 'document' }] }).success).toBe(false)
    expect(chatActionSchema.safeParse({ ...old, attachments: [{ ...item, source: 'whatsapp', chatId: BRUNO, messageId: 'm9', mediaKind: 'document' }] }).success).toBe(true)
  })

  it('no "Abrir no Composer", o anexo antigo vai pelo índice das pastas, sem chamar a ponte', async () => {
    mkdirSync(join(pasta, 'Contratos'))
    const entry = put('Contratos/Contrato.pdf', 1200)
    const store = createFileChatStore({ dir: join(root, 'conversas') })
    await store.save({
      id: CHAT,
      meetingId: null,
      title: 'Antiga',
      createdAt: new Date(NOW).toISOString(),
      messages: [
        { role: 'user', text: 'Responda', at: new Date(NOW).toISOString() },
        { role: 'assistant', text: 'Proponho.', at: new Date(NOW).toISOString(), actions: [{ ...old, attachments: [{ ...old.attachments[0], id: entry.id }] } as ChatAction] },
      ],
      scope: { kind: 'all' },
      model: null,
      thinkMore: false,
    })
    let called = 0
    const actions = createChatActions({
      store,
      timeZone: () => SP,
      now: () => NOW,
      folderIndex: indexOf([entry]),
      whatsapp: {
        media: () => {
          called += 1
          return Promise.resolve({ ok: false, error: 'unavailable' })
        },
      },
    })
    const result = await actions.emailCompose({ chatId: CHAT, index: 1, actionId: 'a1' })
    expect(result).toMatchObject({ ok: true, skipped: [] })
    if (!result.ok) throw new Error('falhou')
    expect(result.attachments.map((item) => item.name)).toEqual(['Contrato.pdf'])
    expect(called).toBe(0)
  })
})

describe('a instrução ao modelo (CA5)', () => {
  const emailTool = '- buscar_emails: busca emails.'
  const pastaTool = '- ler_arquivo_pasta: abre um arquivo das pastas.'
  it('com o email na conversa: a forma `whatsapp` dos `anexos`, com exemplo; sem o email, nada', () => {
    for (const tools of [[emailTool], [emailTool, pastaTool]]) {
      const prompt = assistantSystemPrompt('all', false, false, tools)
      for (const text of ['Anexo do WhatsApp num e-mail', '{"whatsapp":{"conversa":"<id da conversa>","midia":"<id depois de mídia>"},"pedido":', 'os limites (20 MB e 10 arquivos) contam os dois', 'Enviar no Composer'])
        expect(prompt).toContain(text)
      expect(prompt).toContain('"anexos":[{"whatsapp":{"conversa":"5511911110000@s.whatsapp.net","midia":"<id depois de mídia>"},"pedido":"proposta da Tribecca"}]')
    }
    for (const tools of [[pastaTool], []]) expect(assistantSystemPrompt('all', false, false, tools)).not.toContain('Anexo do WhatsApp num e-mail')
  })

  it('o bloco do exemplo é aceito pelo app', async () => {
    const action = await reply({ anexos: [wa('m9', 'proposta da Tribecca')] })
    expect(action.attachments[0]).toMatchObject({ source: 'whatsapp' })
  })
})
