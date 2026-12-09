// Contrato 195 (assistente-anexos D3 e D4, CA3 a CA8): a guarda dos anexos por conversa numa pasta temporária. A leitura
// sem seguir link (`readNoFollow`) é espiada para provar que o que passa do limite nem é lido.
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFileChatStore } from '../src/main/chat/store'
import { CHAT_ATTACHMENT_BYTES_MAX } from '../src/shared/chat-attachments'
import { DOCX, M4A, XLSX } from './fixtures/attachment-bytes'
import { PNG } from './fixtures/media-bytes'
import type * as FolderTools from '../src/main/chat/folder-tools'

const readSpy = vi.hoisted(() => ({ paths: [] as string[] }))
vi.mock('../src/main/chat/folder-tools', async (importOriginal) => {
  const real = await importOriginal<typeof FolderTools>()
  return {
    ...real,
    readNoFollow: (path: string, max: number) => {
      readSpy.paths.push(path)
      return real.readNoFollow(path, max)
    },
  }
})

const { attachAddRequest, attachPickRequest, attachRemoveRequest, createChatAttachments } = await import('../src/main/chat/attachments')
type Deps = Parameters<typeof createChatAttachments>[0]

const PDF = new Uint8Array(Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF\n', 'latin1'))
let root: string
let guardRoot: string
let chats: Set<string>

const guard = (over: Partial<Deps> = {}) =>
  createChatAttachments({
    dir: root,
    chatExists: async (id) => (chats.has(id) ? 'existe' : 'nao-existe'),
    hasTranscriptionKey: () => true,
    textutil: async () => 'Olá',
    ...over,
  })

const mode = (path: string): number => statSync(path).mode & 0o777
const index = (folder: string): { items: { id: string; state: string; texto: string | null; origem: string; site: string | null }[] } => JSON.parse(readFileSync(join(guardRoot, folder, 'index.json'), 'utf8'))
const addedId = (result: { ok: boolean; attachment?: { id: string } }): string => {
  if (!result.ok || !result.attachment) throw new Error(`não anexou: ${JSON.stringify(result)}`)
  return result.attachment.id
}

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'anexos-guarda-')))
  guardRoot = join(root, 'chat-attachments')
  chats = new Set(['c1'])
  readSpy.paths.length = 0
})

afterEach(() => {
  rmSync(root, { recursive: true, force: true })
})

describe('add: gravação, limites e permissões (contrato 195, CA3)', () => {
  it('PDF na conversa nova: id aleatório, 0600 em .nova, pasta 0700, nome do arquivo fora do caminho', async () => {
    const attachments = guard()
    const result = await attachments.add(null, 'Relatório Q4.pdf', PDF)
    expect(result).toEqual({ ok: true, attachment: { id: expect.stringMatching(/^[0-9a-f]{16}$/), name: 'Relatório Q4.pdf', kind: 'pdf', size: PDF.byteLength } })
    const id = addedId(result)
    const folder = join(guardRoot, '.nova')
    expect(mode(join(folder, `${id}.pdf`))).toBe(0o600)
    expect(mode(join(folder, 'index.json'))).toBe(0o600)
    expect(mode(folder)).toBe(0o700)
    expect(mode(guardRoot)).toBe(0o700)
    expect(readdirSync(folder).some((name) => name.includes('Relatório'))).toBe(false)
    expect(readFileSync(join(folder, `${id}.pdf`))).toEqual(Buffer.from(PDF))
  })

  it('o 9º anexo na mesma chave é `limite` e nada é gravado', async () => {
    const attachments = guard()
    const results = await Promise.all(Array.from({ length: 8 }, (_, i) => attachments.add(null, `p${i}.pdf`, PDF)))
    expect(results.every((result) => result.ok)).toBe(true)
    const before = readdirSync(join(guardRoot, '.nova')).sort()
    expect(await attachments.add(null, 'nono.pdf', PDF)).toEqual({ ok: false, error: 'limite' })
    expect(readdirSync(join(guardRoot, '.nova')).sort()).toEqual(before)
    expect(index('.nova').items).toHaveLength(8)
  })

  it('exatamente 20 MB é aceito', async () => {
    const exact = new Uint8Array(CHAT_ATTACHMENT_BYTES_MAX)
    exact.set(PDF)
    expect(await guard().add(null, 'limite.pdf', exact)).toMatchObject({ ok: true, attachment: { kind: 'pdf', size: CHAT_ATTACHMENT_BYTES_MAX } })
  })

  it('20 MB + 1 byte é `grande`; 0 bytes é `ilegivel`; nada gravado', async () => {
    const attachments = guard()
    const big = new Uint8Array(CHAT_ATTACHMENT_BYTES_MAX + 1)
    big.set(PDF)
    expect(await attachments.add(null, 'grande.pdf', big)).toEqual({ ok: false, error: 'grande' })
    expect(await attachments.add(null, 'vazio.pdf', new Uint8Array(0))).toEqual({ ok: false, error: 'ilegivel' })
    expect(existsSync(join(guardRoot, '.nova'))).toBe(false)
  })
})

describe('add: áudio, Word e planilha (contrato 195, CA4)', () => {
  it('áudio sem chave de transcrição é `audio-sem-chave` e nada é gravado; com a chave, `pendente`', async () => {
    expect(await guard({ hasTranscriptionKey: () => false }).add(null, 'audio.m4a', M4A)).toEqual({ ok: false, error: 'audio-sem-chave' })
    expect(existsSync(join(guardRoot, '.nova'))).toBe(false)
    const result = await guard().add(null, 'audio.m4a', M4A)
    expect(result).toMatchObject({ ok: true, attachment: { kind: 'audio' } })
    const id = addedId(result)
    expect(index('.nova').items).toEqual([expect.objectContaining({ id, texto: 'pendente', state: 'preparo' })])
    expect(existsSync(join(guardRoot, '.nova', `${id}.bin`))).toBe(true)
    expect(existsSync(join(guardRoot, '.nova', `${id}.txt`))).toBe(false)
  })

  it('Word sem texto extraível é `ilegivel` (e a cópia temporária sai); com texto, `<id>.txt` e `pronto`', async () => {
    const failing = guard({
      textutil: async () => {
        throw new Error('textutil falhou')
      },
    })
    expect(await failing.add(null, 'doc.docx', DOCX)).toEqual({ ok: false, error: 'ilegivel' })
    expect(readdirSync(join(guardRoot, '.nova'))).toEqual([])
    const seen: string[] = []
    const result = await guard({
      textutil: async (path) => {
        seen.push(path)
        expect(mode(path)).toBe(0o600)
        return 'Olá'
      },
    }).add(null, 'doc.docx', DOCX)
    const id = addedId(result)
    expect(seen[0]).toMatch(/\.docx$/)
    expect(existsSync(seen[0] ?? '')).toBe(false)
    expect(readFileSync(join(guardRoot, '.nova', `${id}.txt`), 'utf8')).toBe('Olá')
    expect(mode(join(guardRoot, '.nova', `${id}.txt`))).toBe(0o600)
    expect(index('.nova').items[0]).toMatchObject({ id, texto: 'pronto' })
  })

  it('planilha xlsx pequena: `<id>.txt` com o conteúdo da célula', async () => {
    const id = addedId(await guard().add(null, 'plan.xlsx', XLSX))
    const text = readFileSync(join(guardRoot, '.nova', `${id}.txt`), 'utf8')
    expect(text).toContain('## Resumo')
    expect(text).toContain('Receita de dezembro | 4200')
  })

  it('tipo recusado e disfarce chegam do classificador', async () => {
    const attachments = guard()
    expect(await attachments.add(null, 'relatorio.pdf', new Uint8Array(PNG))).toEqual({ ok: false, error: 'disfarcado' })
    expect(await attachments.add(null, 'logo.svg', new Uint8Array(Buffer.from('<svg/>')))).toEqual({ ok: false, error: 'tipo' })
  })
})

describe('conversa apagada, remove e claim (contrato 195, CA5)', () => {
  it('add numa conversa que não existe é `conversa`', async () => {
    chats.delete('c1')
    expect(await guard().add('c1', 'a.pdf', PDF)).toEqual({ ok: false, error: 'conversa' })
    expect(existsSync(guardRoot)).toBe(false)
  })

  it('remove de preparo apaga os arquivos; de novo, `{ ok: false }`', async () => {
    const attachments = guard()
    const id = addedId(await attachments.add(null, 'doc.docx', DOCX))
    expect(await attachments.remove(null, id)).toEqual({ ok: true })
    expect(readdirSync(join(guardRoot, '.nova'))).toEqual(['index.json'])
    expect(index('.nova').items).toEqual([])
    expect(await attachments.remove(null, id)).toEqual({ ok: false })
  })

  it('claim leva os dois para c1 como enviados; com um id de fora, nada muda; enviado não sai pelo remove; dropChat apaga', async () => {
    const attachments = guard()
    const a = addedId(await attachments.add(null, 'a.pdf', PDF))
    const b = addedId(await attachments.add(null, 'b.docx', DOCX))
    const c = addedId(await attachments.add(null, 'c.pdf', PDF))
    expect(await attachments.claim(null, 'c1', [c, 'ffffffffffffffff'])).toBeNull()
    expect(index('.nova').items.map((item) => item.id)).toEqual([a, b, c])
    expect(existsSync(join(guardRoot, 'c1'))).toBe(false)

    const claimed = await attachments.claim(null, 'c1', [a, b])
    expect(claimed).toEqual([
      { id: a, name: 'a.pdf', kind: 'pdf', size: PDF.byteLength },
      { id: b, name: 'b.docx', kind: 'word', size: DOCX.byteLength },
    ])
    expect(index('c1').items.map((item) => [item.id, item.state])).toEqual([
      [a, 'enviado'],
      [b, 'enviado'],
    ])
    expect(readdirSync(join(guardRoot, 'c1')).sort()).toEqual([`${a}.pdf`, `${b}.bin`, `${b}.txt`, 'index.json'].sort())
    expect(index('.nova').items.map((item) => item.id)).toEqual([c])
    expect(readdirSync(join(guardRoot, '.nova')).sort()).toEqual([`${c}.pdf`, 'index.json'].sort())
    expect(mode(join(guardRoot, 'c1'))).toBe(0o700)

    expect((await attachments.sent('c1')).map((item) => item.id)).toEqual([a, b])
    expect(Buffer.from((await attachments.bytes('c1', a)) ?? [])).toEqual(Buffer.from(PDF))
    expect(await attachments.text('c1', b)).toBe('Olá')
    expect(await attachments.remove('c1', a)).toEqual({ ok: false })

    await attachments.dropChat('c1')
    expect(existsSync(join(guardRoot, 'c1'))).toBe(false)
  })

  it('claim na própria conversa marca enviado sem mover; saveText grava a transcrição', async () => {
    const attachments = guard()
    const a = addedId(await attachments.add('c1', 'voz.m4a', M4A))
    expect(await attachments.claim('c1', 'c1', [a])).toEqual([{ id: a, name: 'voz.m4a', kind: 'audio', size: M4A.byteLength }])
    expect(index('c1').items[0]).toMatchObject({ state: 'enviado', texto: 'pendente' })
    expect(await attachments.saveText('c1', a, 'o que foi dito', 'pronto')).toBe(true)
    expect(await attachments.text('c1', a)).toBe('o que foi dito')
    expect(index('c1').items[0]).toMatchObject({ texto: 'pronto' })
    expect(await attachments.saveText('c1', 'ffffffffffffffff', 'x', 'falhou')).toBe(false)
  })
})

describe('link simbólico (contrato 195, CA6)', () => {
  it('pick de um link simbólico para um PDF é `ilegivel` e o alvo não é lido', async () => {
    const target = join(root, 'alvo.pdf')
    writeFileSync(target, PDF)
    const link = join(root, 'link.pdf')
    symlinkSync(target, link)
    const result = await guard().pick(null, [link])
    expect(result).toEqual({ items: [{ name: 'link.pdf', size: null, result: { ok: false, error: 'ilegivel' } }] })
    expect(readSpy.paths).not.toContain(target)
    expect(existsSync(join(guardRoot, '.nova'))).toBe(false)
  })

  it('a pasta da conversa como link simbólico para outra pasta: `falhou` e nada gravado no alvo', async () => {
    chats.add('c2')
    const elsewhere = join(root, 'outra')
    mkdirSync(elsewhere)
    mkdirSync(guardRoot, { mode: 0o700 })
    symlinkSync(elsewhere, join(guardRoot, 'c2'))
    expect(await guard().add('c2', 'a.pdf', PDF)).toEqual({ ok: false, error: 'falhou' })
    expect(readdirSync(elsewhere)).toEqual([])
  })

  it('bytes de um anexo trocado por link simbólico: `null`', async () => {
    const attachments = guard()
    const a = addedId(await attachments.add('c1', 'a.pdf', PDF))
    const file = join(guardRoot, 'c1', `${a}.pdf`)
    const target = join(root, 'segredo.pdf')
    writeFileSync(target, PDF)
    unlinkSync(file)
    symlinkSync(target, file)
    expect(await attachments.bytes('c1', a)).toBeNull()
  })
})

describe('pick, limpeza da abertura e PDF baixado (contrato 195, CA7)', () => {
  it('10 caminhos com 0 em preparo: 8 lidos, 2 `limite` sem leitura; [] é cancelar', async () => {
    const paths = Array.from({ length: 10 }, (_, i) => {
      const path = join(root, `p${i + 1}.pdf`)
      writeFileSync(path, PDF)
      return path
    })
    const result = await guard().pick(null, paths)
    expect(result?.items).toHaveLength(10)
    expect(result?.items.slice(0, 8).every((item) => item.result.ok && item.size === PDF.byteLength)).toBe(true)
    expect(result?.items.slice(8)).toEqual([
      { name: 'p9.pdf', size: null, result: { ok: false, error: 'limite' } },
      { name: 'p10.pdf', size: null, result: { ok: false, error: 'limite' } },
    ])
    for (const path of paths.slice(0, 8)) expect(readSpy.paths).toContain(path)
    for (const path of paths.slice(8)) expect(readSpy.paths).not.toContain(path)
    expect(await guard().pick(null, [])).toBeNull()
  })

  it('pick conta o que já está em preparo; arquivo acima de 20 MB é `grande` sem ler', async () => {
    const attachments = guard()
    for (let i = 0; i < 7; i++) addedId(await attachments.add(null, `p${i}.pdf`, PDF))
    const one = join(root, 'um.pdf')
    const two = join(root, 'dois.pdf')
    writeFileSync(one, PDF)
    writeFileSync(two, PDF)
    const result = await attachments.pick(null, [one, two])
    expect(result?.items.map((item) => item.result.ok || item.result.error)).toEqual([true, 'limite'])
    const big = join(root, 'grande.pdf')
    writeFileSync(big, Buffer.alloc(CHAT_ATTACHMENT_BYTES_MAX + 1))
    expect((await guard().pick('c1', [big]))?.items).toEqual([{ name: 'grande.pdf', size: null, result: { ok: false, error: 'grande' } }])
  })

  it('clearPreparo tira a .nova e as linhas em preparo (o enviado fica); sweep tira a guarda de conversa que não existe', async () => {
    chats.add('c3')
    const attachments = guard()
    addedId(await attachments.add(null, 'novo.pdf', PDF))
    const sent = addedId(await attachments.add('c1', 'enviado.pdf', PDF))
    await attachments.claim('c1', 'c1', [sent])
    const pending = addedId(await attachments.add('c1', 'preparo.pdf', PDF))
    addedId(await attachments.add('c3', 'outro.pdf', PDF))
    writeFileSync(join(guardRoot, 'c1', 'resto.tmp-1-x'), 'x')

    await attachments.clearPreparo()
    expect(existsSync(join(guardRoot, '.nova'))).toBe(false)
    expect(index('c1').items.map((item) => item.id)).toEqual([sent])
    expect(readdirSync(join(guardRoot, 'c1')).sort()).toEqual([`${sent}.pdf`, 'index.json'].sort())
    expect(existsSync(join(guardRoot, 'c1', `${pending}.pdf`))).toBe(false)

    // A c3 só tinha preparo e saiu inteira; um anexo novo nela para o sweep.
    addedId(await attachments.add('c3', 'outro.pdf', PDF))
    chats.delete('c3')
    await attachments.sweep()
    expect(existsSync(join(guardRoot, 'c3'))).toBe(false)
    expect(existsSync(join(guardRoot, 'c1'))).toBe(true)
  })

  it('addDownloaded: PDF entra enviado com origem link e site, fora do limite; PNG é `tipo`', async () => {
    const attachments = guard()
    for (let i = 0; i < 8; i++) addedId(await attachments.add('c1', `p${i}.pdf`, PDF))
    const result = await attachments.addDownloaded('c1', 'doc.pdf', PDF, 'exemplo.com')
    const id = addedId(result)
    expect(index('c1').items.find((item) => item.id === id)).toMatchObject({ state: 'enviado', origem: 'link', site: 'exemplo.com', texto: null })
    expect((await attachments.sent('c1')).map((item) => item.id)).toEqual([id])
    expect(await attachments.addDownloaded('c1', 'foto.pdf', new Uint8Array(PNG), 'exemplo.com')).toEqual({ ok: false, error: 'tipo' })
  })
})

describe('os pedidos dos canais (contrato 195, CA8)', () => {
  const spyGuard = () => {
    const calls: string[] = []
    return {
      calls,
      add: async () => {
        calls.push('add')
        return { ok: false, error: 'tipo' } as const
      },
      pick: async () => {
        calls.push('pick')
        return null
      },
      remove: async () => {
        calls.push('remove')
        return { ok: true }
      },
    }
  }

  it('add com campo a mais ou bytes como array comum é `falhou` sem chamar a guarda', async () => {
    const spy = spyGuard()
    expect(await attachAddRequest(spy, { chatId: null, name: 'a.pdf', bytes: PDF, extra: 1 })).toEqual({ ok: false, error: 'falhou' })
    expect(await attachAddRequest(spy, { chatId: null, name: 'a.pdf', bytes: [...PDF] })).toEqual({ ok: false, error: 'falhou' })
    expect(await attachAddRequest(spy, { chatId: '../x', name: 'a.pdf', bytes: PDF })).toEqual({ ok: false, error: 'falhou' })
    expect(spy.calls).toEqual([])
    expect(await attachAddRequest(spy, { chatId: null, name: 'a.pdf', bytes: PDF })).toEqual({ ok: false, error: 'tipo' })
    expect(spy.calls).toEqual(['add'])
  })

  it('remove com id "../x" é `{ ok: false }` sem chamar a guarda; pick fora do formato não abre o seletor', async () => {
    const spy = spyGuard()
    expect(await attachRemoveRequest(spy, { chatId: null, id: '../x' })).toEqual({ ok: false })
    expect(spy.calls).toEqual([])
    let opened = 0
    const choose = async () => {
      opened++
      return []
    }
    expect(await attachPickRequest(spy, choose, { chatId: null, path: '/etc/passwd' })).toBeNull()
    expect(opened).toBe(0)
    expect(await attachPickRequest(spy, choose, { chatId: null })).toBeNull()
    expect(opened).toBe(1)
    expect(spy.calls).toEqual(['pick'])
  })
})

describe('índice inválido e teto por conversa (contrato 195, devolução)', () => {
  /** c1 com dois enviados (a.pdf e b.docx) e o índice trocado por `conteudo`. */
  const sentThenBreak = async (conteudo: string) => {
    const attachments = guard()
    const a = addedId(await attachments.add('c1', 'a.pdf', PDF))
    const b = addedId(await attachments.add('c1', 'b.docx', DOCX))
    await attachments.claim('c1', 'c1', [a, b])
    writeFileSync(join(guardRoot, 'c1', 'index.json'), conteudo)
    return { attachments, files: [`${a}.pdf`, `${b}.bin`, `${b}.txt`] }
  }

  it.each([
    ['JSON inválido', '{ isto não é json'],
    ['JSON fora do esquema', JSON.stringify({ version: 2, items: [{ id: 'x' }] })],
  ])('%s: add recusa sem regravar e clearPreparo/sweep não apagam nada', async (_label, conteudo) => {
    const { attachments, files } = await sentThenBreak(conteudo)
    expect(await attachments.add('c1', 'novo.pdf', PDF)).toEqual({ ok: false, error: 'falhou' })
    expect(await attachments.addDownloaded('c1', 'link.pdf', PDF, 'exemplo.com')).toEqual({ ok: false, error: 'falhou' })
    expect(await attachments.claim(null, 'c1', [])).toEqual([])
    await attachments.clearPreparo()
    chats.delete('c1')
    await attachments.sweep()
    expect(readFileSync(join(guardRoot, 'c1', 'index.json'), 'utf8')).toBe(conteudo)
    expect(readdirSync(join(guardRoot, 'c1')).sort()).toEqual([...files, 'index.json'].sort())
  })

  it('conversa com 1000 anexos: add, pick e addDownloaded recusam com `falhou` sem gravar', async () => {
    mkdirSync(join(guardRoot, 'c1'), { recursive: true, mode: 0o700 })
    const items = Array.from({ length: 1000 }, (_, i) => ({ id: i.toString(16).padStart(16, '0'), name: `p${i}.pdf`, kind: 'pdf', size: 10, ext: 'pdf', state: 'enviado', origem: 'arquivo', site: null, addedAt: '2026-12-09T00:00:00.000Z', texto: null }))
    const conteudo = `${JSON.stringify({ version: 1, items }, null, 2)}\n`
    writeFileSync(join(guardRoot, 'c1', 'index.json'), conteudo)
    const attachments = guard()
    expect(await attachments.add('c1', 'novo.pdf', PDF)).toEqual({ ok: false, error: 'falhou' })
    expect(await attachments.addDownloaded('c1', 'link.pdf', PDF, 'exemplo.com')).toEqual({ ok: false, error: 'falhou' })
    const path = join(root, 'escolhido.pdf')
    writeFileSync(path, PDF)
    expect((await attachments.pick('c1', [path]))?.items).toEqual([{ name: 'escolhido.pdf', size: null, result: { ok: false, error: 'falhou' } }])
    expect(readSpy.paths).not.toContain(path)
    expect(readdirSync(join(guardRoot, 'c1'))).toEqual(['index.json'])
    expect(readFileSync(join(guardRoot, 'c1', 'index.json'), 'utf8')).toBe(conteudo)
    expect(await attachments.sent('c1')).toHaveLength(1000)
  })
})

describe('sweep só apaga com certeza de que a conversa não existe (contrato 195, devolução)', () => {
  it.each([
    ['não sei', async () => 'nao-sei' as const, true],
    ['lança', async (): Promise<'existe'> => Promise.reject(new Error('disco')), true],
    ['não existe', async () => 'nao-existe' as const, false],
  ])('chatExists %s', async (_label, chatExists, fica) => {
    addedId(await guard().add('c1', 'a.pdf', PDF))
    await guard({ chatExists }).sweep()
    expect(existsSync(join(guardRoot, 'c1'))).toBe(fica)
  })

  it('add com chatExists em dúvida é `falhou`, sem gravar', async () => {
    expect(await guard({ chatExists: async () => 'nao-sei' }).add('c1', 'a.pdf', PDF)).toEqual({ ok: false, error: 'falhou' })
    expect(existsSync(guardRoot)).toBe(false)
  })
})

describe('ChatStore.presence (contrato 195, devolução)', () => {
  it('arquivo ausente ou id inválido: `nao-existe`; presente (mesmo ilegível): `existe`; pasta sem leitura: `nao-sei`', async () => {
    const store = createFileChatStore({ dir: root })
    expect(await store.presence('c1')).toBe('nao-existe')
    expect(await store.presence('../x')).toBe('nao-existe')
    mkdirSync(join(root, 'chats'), { mode: 0o700 })
    writeFileSync(join(root, 'chats', 'c1.json'), '{ quebrado')
    expect(await store.presence('c1')).toBe('existe')
    expect(await store.get('c1')).toBeNull()
    chmodSync(join(root, 'chats'), 0o000)
    try {
      expect(await store.presence('c1')).toBe('nao-sei')
    } finally {
      chmodSync(join(root, 'chats'), 0o700)
    }
  })
})
