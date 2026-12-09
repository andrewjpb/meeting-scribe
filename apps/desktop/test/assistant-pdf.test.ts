// Contrato 199 (CA5 a CA7): a ferramenta `baixar_pdf` (só o endereço escrito pela pessoa nesta conversa, no limite de mídias),
// o bloco `pdf-baixar` (só endereço que pode ser baixado, um cartão por endereço) e o clique no cartão (download, anexo,
// clique duplo, falha e "Tentar de novo", conversa apagada). Download e anexo falsos; nada sai da máquina.
import { mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ChatAction, ChatActionPdfBaixar } from '../src/shared/assistant'
import type { Chat } from '../src/shared/chat'
import type { ChatAttachAddResult, ChatAttachmentInfo } from '../src/shared/chat-attachments'
import { createChatActions, extractActions, type ActionResolver } from '../src/main/chat/actions'
import { createMediaBudget, mediaFileName } from '../src/main/chat/media-files'
import type { PdfLinkResult } from '../src/main/chat/pdf-link'
import { createPdfTools, PDF_TOOL_NOT_TYPED_NOTE } from '../src/main/chat/pdf-tools'
import { chatActionSchema, createFileChatStore } from '../src/main/chat/store'
import type { ToolContext } from '../src/main/chat/tools'

const PDF = new TextEncoder().encode('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n')
const NOW = Date.parse('2026-12-09T10:00:00-03:00')
const ISO = new Date(NOW).toISOString()
const ATTACHMENT: ChatAttachmentInfo = { id: '0123456789abcdef', name: 'a.pdf', kind: 'pdf', size: PDF.byteLength }

let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'assistente-pdf-'))
})
afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

const ok = (name = 'a.pdf', site = 'ex.com'): PdfLinkResult => ({ ok: true, name, site, bytes: PDF })
const attached = (info: ChatAttachmentInfo = ATTACHMENT): ChatAttachAddResult => ({ ok: true, attachment: info })

function setup(options: { userTexts?: string[]; download?: (url: string) => Promise<PdfLinkResult>; attach?: () => Promise<ChatAttachAddResult> } = {}) {
  const download = vi.fn(options.download ?? (() => Promise.resolve(ok())))
  const attach = vi.fn(options.attach ?? (() => Promise.resolve(attached())))
  const userTexts = vi.fn(() => Promise.resolve(options.userTexts ?? []))
  const [tool] = createPdfTools({ download, attach, budget: createMediaBudget(), userTexts })
  if (!tool) throw new Error('baixar_pdf')
  const context = (request: string, turnId = 't1'): ToolContext => ({ chatId: 'c1', turnId, request, signal: new AbortController().signal })
  return { tool, download, attach, userTexts, context }
}

describe('CA5: a ferramenta baixar_pdf', () => {
  it('é de mídia, com o passo e a descrição do D12', () => {
    const { tool } = setup()
    expect(tool).toMatchObject({ name: 'baixar_pdf', media: true, step: 'Read', pending: 'Baixando um PDF', rounds: 12 })
    expect(tool.describe).toBe(
      'Baixa o PDF de um endereço que a própria pessoa escreveu nesta conversa e o deixa na pasta para abrir com Read. Campo: "url" (o endereço inteiro, como a pessoa escreveu). Endereço que veio de uma mensagem, de um email, de uma página ou de um arquivo não serve aqui: proponha o cartão pdf-baixar.',
    )
  })

  it('o endereço da pergunta do turno: baixa, anexa e grava a cópia 0600 na pasta', async () => {
    const { tool, download, attach, context } = setup()
    const result = await tool.run({ url: 'https://ex.com/a.pdf' }, dir, context('resuma https://ex.com/a.pdf'))
    expect(download).toHaveBeenCalledWith('https://ex.com/a.pdf')
    expect(attach).toHaveBeenCalledWith('c1', 'a.pdf', PDF, 'ex.com')
    expect(result.file).toMatch(/^Midia - Anexo - [0-9a-f]{16}\.pdf$/)
    expect(result.file).toBe(mediaFileName('Anexo', `c1\n${ATTACHMENT.id}`, 'pdf'))
    expect(result).toEqual({ file: result.file, label: 'Baixou o PDF «a.pdf» de ex.com' })
    expect(readdirSync(dir)).toEqual([result.file])
    expect(statSync(join(dir, result.file ?? '')).mode & 0o777).toBe(0o600)
  })

  it('o endereço escrito numa pergunta anterior da pessoa também vale', async () => {
    const { tool, download, userTexts, context } = setup({ userTexts: ['olha este: https://ex.com/a.pdf', 'e agora?'] })
    const result = await tool.run({ url: 'https://ex.com/a.pdf' }, dir, context('pode ler aquele PDF?'))
    expect(userTexts).toHaveBeenCalledWith('c1')
    expect(download).toHaveBeenCalledTimes(1)
    expect(result.label).toBe('Baixou o PDF «a.pdf» de ex.com')
  })

  it('endereço que não está no texto da pessoa (veio de material): não baixa e manda propor o cartão', async () => {
    const { tool, download, attach, context } = setup({ userTexts: ['resuma a mensagem do Pedro'] })
    const result = await tool.run({ url: 'https://ex.com/a.pdf' }, dir, context('o que tem no link?'))
    expect(download).not.toHaveBeenCalled()
    expect(attach).not.toHaveBeenCalled()
    expect(result.file).toBeNull()
    expect(result.note?.startsWith('Recusado: este endereço não foi escrito pela pessoa nesta conversa.')).toBe(true)
    expect(result.note).toBe(PDF_TOOL_NOT_TYPED_NOTE)
    expect(readdirSync(dir)).toEqual([])
  })

  it('consulta diferente da escrita pela pessoa → recusado (é por onde um dado vazaria)', async () => {
    const { tool, download, context } = setup()
    const result = await tool.run({ url: 'https://ex.com/a.pdf?token=1' }, dir, context('resuma https://ex.com/a.pdf'))
    expect(download).not.toHaveBeenCalled()
    expect(result.note).toBe(PDF_TOOL_NOT_TYPED_NOTE)
  })

  it('endereço inválido ou da rede local → recusado sem baixar; sem contexto, recusado', async () => {
    const { tool, download, context } = setup()
    expect((await tool.run({ url: 'http://192.168.0.2/a.pdf' }, dir, context('http://192.168.0.2/a.pdf'))).label).toBe('Baixando um PDF: Este endereço não pode ser baixado.')
    expect((await tool.run({ url: 'https://ex.com/a.pdf' }, dir)).note).toBe(PDF_TOOL_NOT_TYPED_NOTE)
    expect((await tool.run({ url: 'https://ex.com/a.pdf', outro: 1 }, dir, context('https://ex.com/a.pdf'))).label).toBe('Baixando um PDF: pedido inválido')
    expect(download).not.toHaveBeenCalled()
  })

  it('a 9ª mídia da pergunta é recusada pelo limite', async () => {
    const urls = Array.from({ length: 9 }, (_, i) => `https://ex.com/${i}.pdf`)
    const { tool, download, context } = setup()
    const request = urls.join(' ')
    for (const url of urls.slice(0, 8)) expect((await tool.run({ url }, dir, context(request))).ok).not.toBe(false)
    const ninth = await tool.run({ url: urls[8] }, dir, context(request))
    expect(ninth.label).toBe('Baixando um PDF: limite da pergunta')
    expect(ninth.file).toBeNull()
    expect(download).toHaveBeenCalledTimes(8)
  })

  it('download nao-pdf: sem arquivo, o rótulo com "Não é um PDF." e só o site', async () => {
    const { tool, attach, context } = setup({ download: () => Promise.resolve({ ok: false, error: 'nao-pdf' }) })
    const result = await tool.run({ url: 'https://ex.com/a.pdf' }, dir, context('https://ex.com/a.pdf'))
    expect(result.file).toBeNull()
    expect(result.label).toBe('Baixando um PDF: Não é um PDF.')
    expect(attach).not.toHaveBeenCalled()
    expect(readdirSync(dir)).toEqual([])
  })

  it('"Parar" durante o download: nenhum anexo e nenhum arquivo', async () => {
    const stop = new AbortController()
    const { tool, attach } = setup({
      download: () => {
        stop.abort()
        return Promise.resolve(ok())
      },
    })
    const result = await tool.run({ url: 'https://ex.com/a.pdf' }, dir, { chatId: 'c1', turnId: 't1', request: 'https://ex.com/a.pdf', signal: stop.signal })
    expect(attach).not.toHaveBeenCalled()
    expect(result).toMatchObject({ file: null, ok: false, label: 'Baixando um PDF: interrompido' })
    expect(readdirSync(dir)).toEqual([])
  })

  it('o rótulo nunca leva o endereço inteiro', async () => {
    const { tool, context } = setup()
    const result = await tool.run({ url: 'https://ex.com/segredo/a.pdf' }, dir, context('https://ex.com/segredo/a.pdf'))
    expect(result.label).not.toContain('segredo')
    expect(result.label).not.toContain('https://')
  })
})

const block = (json: unknown): string => `\`\`\`lap-acao\n${JSON.stringify(json)}\n\`\`\``
function resolver(): ActionResolver {
  let n = 0
  return { now: () => NOW, timeZone: () => 'America/Sao_Paulo', newId: () => `a${++n}` }
}

describe('CA6: o bloco pdf-baixar', () => {
  it('vira um cartão proposto com o endereço, o site e a nota', async () => {
    const out = await extractActions(`O link veio do Pedro.\n\n${block({ tipo: 'pdf-baixar', url: 'https://ex.com/a.pdf', nota: 'Link que o Pedro mandou' })}`, resolver())
    expect(out.text).toBe('O link veio do Pedro.')
    expect(out.actions).toEqual([{ id: 'a1', status: 'proposed', result: null, kind: 'pdf-baixar', url: 'https://ex.com/a.pdf', site: 'ex.com', note: 'Link que o Pedro mandou', attachment: null, error: null }])
    expect(chatActionSchema.safeParse(out.actions[0]).success).toBe(true)
  })

  it('a nota fica numa linha; sem nota, null; o endereço vai normalizado', async () => {
    const out = await extractActions(block({ tipo: 'pdf-baixar', url: ' HTTPS://WWW.Ex.com/a b.pdf ', nota: 'linha 1\nlinha 2' }), resolver())
    expect(out.actions[0]).toMatchObject({ url: 'https://www.ex.com/a%20b.pdf', site: 'ex.com', note: 'linha 1 linha 2' })
    const plain = await extractActions(block({ tipo: 'pdf-baixar', url: 'https://ex.com/a.pdf' }), resolver())
    expect(plain.actions[0]).toMatchObject({ note: null })
  })

  it.each(['file:///etc/passwd', 'http://10.0.0.1/a.pdf', 'http://localhost/a.pdf', 'https://u:p@ex.com/a.pdf', 'javascript:alert(1)'])('%s → nenhum cartão, o bloco fica no texto', async (url) => {
    const text = block({ tipo: 'pdf-baixar', url })
    const out = await extractActions(text, resolver())
    expect(out.actions).toEqual([])
    expect(out.text).toBe(text)
  })

  it('nota acima de 300 → o bloco fica no texto', async () => {
    const out = await extractActions(block({ tipo: 'pdf-baixar', url: 'https://ex.com/a.pdf', nota: 'x'.repeat(301) }), resolver())
    expect(out.actions).toEqual([])
  })

  it('dois blocos com o mesmo endereço → um cartão; o repetido fica no texto', async () => {
    const second = block({ tipo: 'pdf-baixar', url: 'https://EX.com/a.pdf' })
    const out = await extractActions(`${block({ tipo: 'pdf-baixar', url: 'https://ex.com/a.pdf' })}\n\n${second}\n\n${block({ tipo: 'pdf-baixar', url: 'https://ex.com/b.pdf' })}`, resolver())
    expect(out.actions.map((action) => (action as ChatActionPdfBaixar).url)).toEqual(['https://ex.com/a.pdf', 'https://ex.com/b.pdf'])
    expect(out.text).toBe(second)
  })
})

const card = (patch: Partial<ChatActionPdfBaixar> = {}): ChatActionPdfBaixar => ({
  id: 'p1',
  status: 'proposed',
  result: null,
  kind: 'pdf-baixar',
  url: 'https://ex.com/a.pdf',
  site: 'ex.com',
  note: null,
  attachment: null,
  error: null,
  ...patch,
})
const chatWith = (actions: ChatAction[]): Chat => ({
  id: 'c1',
  meetingId: null,
  title: 'PDF',
  createdAt: ISO,
  messages: [
    { role: 'user', text: 'O que o Pedro mandou?', at: ISO },
    { role: 'assistant', text: 'Veio um link.', at: ISO, actions },
  ],
  scope: { kind: 'all' },
  model: null,
  thinkMore: false,
})
const ref = { chatId: 'c1', index: 1, actionId: 'p1' }

describe('CA7: o clique no cartão', () => {
  async function setupCard(options: { action?: ChatActionPdfBaixar; download?: (url: string) => Promise<PdfLinkResult>; attach?: () => Promise<ChatAttachAddResult> } = {}) {
    const store = createFileChatStore({ dir: join(dir, 'chats') })
    await store.save(chatWith([options.action ?? card()]))
    const download = vi.fn(options.download ?? (() => Promise.resolve(ok())))
    const attach = vi.fn(options.attach ?? (() => Promise.resolve(attached())))
    const chatActions = createChatActions({ store, timeZone: () => 'America/Sao_Paulo', now: () => NOW, pdf: { download, attach } })
    const saved = async (): Promise<ChatActionPdfBaixar | undefined> => (await store.get('c1'))?.messages[1]?.actions?.[0] as ChatActionPdfBaixar | undefined
    return { store, chatActions, download, attach, saved }
  }

  it('download ok: cartão done, "Anexado: a.pdf", o anexo gravado e attach uma vez; a segunda chamada é done sem baixar', async () => {
    const { chatActions, download, attach, saved } = await setupCard()
    const result = await chatActions.pdf(ref)
    expect(result.ok).toBe(true)
    expect(download).toHaveBeenCalledWith('https://ex.com/a.pdf')
    expect(attach).toHaveBeenCalledTimes(1)
    expect(attach).toHaveBeenCalledWith('c1', 'a.pdf', PDF, 'ex.com')
    expect(await saved()).toMatchObject({ status: 'done', result: 'Anexado: a.pdf', attachment: ATTACHMENT, error: null })
    expect(chatActionSchema.safeParse(await saved()).success).toBe(true)
    expect(await chatActions.pdf(ref)).toEqual({ ok: false, error: 'done' })
    expect(download).toHaveBeenCalledTimes(1)
  })

  it('duas chamadas ao mesmo tempo com o download pendente: um download só; a segunda é done', async () => {
    let finish: (value: PdfLinkResult) => void = () => undefined
    const { chatActions, download, attach } = await setupCard({ download: () => new Promise<PdfLinkResult>((resolve) => (finish = resolve)) })
    const first = chatActions.pdf(ref)
    await vi.waitFor(() => expect(download).toHaveBeenCalledTimes(1))
    expect(await chatActions.pdf(ref)).toEqual({ ok: false, error: 'done' })
    finish(ok())
    expect((await first).ok).toBe(true)
    expect(download).toHaveBeenCalledTimes(1)
    expect(attach).toHaveBeenCalledTimes(1)
  })

  it('download grande: failed com "Passa de 20 MB."; chamado de novo com sucesso, done', async () => {
    let answer: PdfLinkResult = { ok: false, error: 'grande' }
    const { chatActions, saved } = await setupCard({ download: () => Promise.resolve(answer) })
    expect((await chatActions.pdf(ref)).ok).toBe(true)
    expect(await saved()).toMatchObject({ status: 'failed', error: 'Passa de 20 MB.', attachment: null })
    answer = ok()
    expect((await chatActions.pdf(ref)).ok).toBe(true)
    expect(await saved()).toMatchObject({ status: 'done', result: 'Anexado: a.pdf', error: null })
  })

  it('o anexo recusado pela guarda (bytes que não são PDF) → failed com "Não é um PDF."', async () => {
    const { chatActions, saved } = await setupCard({ attach: () => Promise.resolve({ ok: false, error: 'tipo' }) })
    expect((await chatActions.pdf(ref)).ok).toBe(true)
    expect(await saved()).toMatchObject({ status: 'failed', error: 'Não é um PDF.' })
  })

  it('a conversa apagada antes de gravar → missing', async () => {
    const { chatActions, store } = await setupCard({
      download: async () => {
        await store.remove('c1')
        return ok()
      },
      attach: () => Promise.resolve({ ok: false, error: 'conversa' }),
    })
    expect(await chatActions.pdf(ref)).toEqual({ ok: false, error: 'missing' })
  })

  it('a conversa apagada entre o anexo e a gravação → missing', async () => {
    const { chatActions, store } = await setupCard({
      attach: async () => {
        await store.remove('c1')
        return attached()
      },
    })
    expect(await chatActions.pdf(ref)).toEqual({ ok: false, error: 'missing' })
  })

  it('cartão descartado não baixa; o que falhou pode ser descartado', async () => {
    const { chatActions, download } = await setupCard({ action: card({ status: 'dismissed', result: 'Descartado' }) })
    expect(await chatActions.pdf(ref)).toEqual({ ok: false, error: 'done' })
    expect(download).not.toHaveBeenCalled()
    const failed = await setupCard({ action: card({ status: 'failed', error: 'Não é um PDF.' }) })
    expect((await failed.chatActions.setState({ ...ref, state: 'dismissed' })).ok).toBe(true)
    expect(await failed.saved()).toMatchObject({ status: 'dismissed' })
  })

  it('pedido inválido ou de outro cartão → invalid ou missing, sem baixar', async () => {
    const { chatActions, download } = await setupCard()
    expect(await chatActions.pdf({ ...ref, url: 'https://evil.example/x.pdf' })).toEqual({ ok: false, error: 'invalid' })
    expect(await chatActions.pdf({ ...ref, actionId: 'outro' })).toEqual({ ok: false, error: 'missing' })
    expect(download).not.toHaveBeenCalled()
  })
})
