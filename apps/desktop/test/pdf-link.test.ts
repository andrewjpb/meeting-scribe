// Contrato 199 (CA1 a CA4): o download do PDF por link (`downloadPdf`) com o DNS e a rede falsos: endereço recusado sem
// pedido, DNS para a rede local recusado, conexão no endereço conferido, tipo pelos bytes, limite de 20 MB durante a
// leitura, status, prazo, redirecionamentos conferidos do zero e o nome do arquivo. E o `pinnedGet` de verdade contra um
// servidor local (só para conferir que conecta no endereço fixado, sem cookie e sem credencial). Nada sai da máquina.
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CHAT_ATTACHMENT_BYTES_MAX, PDF_LINK_ERRORS, PDF_LINK_ERROR_TEXT } from '../src/shared/chat-attachments'
import { downloadPdf, pdfNameOf, pinnedGet, siteOf, type PinnedAddress, type PinnedGet, type PinnedResponse } from '../src/main/chat/pdf-link'
import type { HostLookup } from '../src/main/email/remote-images'

const PDF = new TextEncoder().encode('%PDF-1.4\n%âãÏÓ\n1 0 obj\n<<>>\nendobj\n%%EOF\n')
const PUBLIC = '93.184.216.34'

const stream = (bytes: Uint8Array): ReadableStream<Uint8Array> =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes)
      controller.close()
    },
  })

/** Um corpo de `total` bytes em pedaços de 1 MB, contando quanto foi lido. */
function bigBody(total: number): { body: ReadableStream<Uint8Array>; read: () => number } {
  let sent = 0
  const chunk = new Uint8Array(1024 * 1024)
  chunk.set(PDF)
  return {
    read: () => sent,
    body: new ReadableStream<Uint8Array>({
      pull(controller) {
        if (sent >= total) {
          controller.close()
          return
        }
        const size = Math.min(chunk.byteLength, total - sent)
        controller.enqueue(chunk.slice(0, size))
        sent += size
      },
    }),
  }
}

const reply = (status: number, contentType: string, bytes: Uint8Array, extra: Partial<PinnedResponse> = {}, headers: Record<string, string> = {}): PinnedResponse => ({
  status,
  headers: { 'content-type': contentType, ...headers },
  location: null,
  body: stream(bytes),
  ...extra,
})
const redirect = (location: string): PinnedResponse => ({ status: 302, headers: {}, location, body: null })

const lookupOf =
  (table: Record<string, string[]>, fallback: string[] = [PUBLIC]): HostLookup =>
  (host) =>
    Promise.resolve((table[host] ?? fallback).map((address) => ({ address, family: address.includes(':') ? 6 : 4 })))

function fakeGet(answer: (url: URL, address: PinnedAddress) => PinnedResponse | Promise<PinnedResponse>) {
  return vi.fn<PinnedGet>((url, address) => Promise.resolve(answer(url, address)))
}

describe('CA1: endereço e DNS', () => {
  it.each(['ftp://x/a.pdf', 'https://user:pw@x.com/a.pdf', 'http://localhost/a.pdf', 'http://192.168.0.2/a.pdf', 'https://intranet/a.pdf', 'http://169.254.169.254/latest/meta-data', 'http://[::1]/a.pdf', 42])(
    '%s → endereco, sem pedido nem DNS',
    async (raw) => {
      const lookup = vi.fn(lookupOf({}))
      const get = fakeGet(() => reply(200, 'application/pdf', PDF))
      expect(await downloadPdf(raw, { lookup, get })).toEqual({ ok: false, error: 'endereco' })
      expect(get).not.toHaveBeenCalled()
      expect(lookup).not.toHaveBeenCalled()
    },
  )

  it.each([[['10.0.0.5']], [[PUBLIC, '127.0.0.1']], [['169.254.169.254']], [['fd00::1']], [['::ffff:10.0.0.1']], [['100.64.0.1']]])('o nome resolve para %j → rede-local, sem pedido', async (addresses) => {
    const get = fakeGet(() => reply(200, 'application/pdf', PDF))
    expect(await downloadPdf('https://ex.com/a.pdf', { lookup: lookupOf({ 'ex.com': addresses }), get })).toEqual({ ok: false, error: 'rede-local' })
    expect(get).not.toHaveBeenCalled()
  })

  it('o nome que resolve para um endereço público: o pedido vai para esse endereço (o fixado)', async () => {
    const get = fakeGet(() => reply(200, 'application/pdf', PDF))
    const result = await downloadPdf('https://ex.com/a.pdf', { lookup: lookupOf({ 'ex.com': [PUBLIC] }), get })
    expect(result.ok).toBe(true)
    expect(get).toHaveBeenCalledTimes(1)
    const [url, address] = get.mock.calls[0] ?? []
    expect(url?.href).toBe('https://ex.com/a.pdf')
    expect(address).toEqual({ address: PUBLIC, family: 4 })
  })

  it('DNS que falha → sem-resposta', async () => {
    const get = fakeGet(() => reply(200, 'application/pdf', PDF))
    expect(await downloadPdf('https://ex.com/a.pdf', { lookup: () => Promise.reject(new Error('ENOTFOUND')), get })).toEqual({ ok: false, error: 'sem-resposta' })
    expect(get).not.toHaveBeenCalled()
  })

  it('os seis erros têm os textos do D12', () => {
    expect(PDF_LINK_ERRORS.map((error) => PDF_LINK_ERROR_TEXT[error])).toEqual([
      'Este endereço não pode ser baixado.',
      'Endereço da rede local: não é baixado.',
      'Não é um PDF.',
      'Passa de 20 MB.',
      'O site não respondeu.',
      'O site recusou o download.',
    ])
  })
})

describe('CA2: tipo, tamanho, status e prazo', () => {
  const lookup = lookupOf({})

  it('200 text/html com <html> → nao-pdf (o tipo vale pelos bytes)', async () => {
    const get = fakeGet(() => reply(200, 'text/html', new TextEncoder().encode('<html><body>Entrar</body></html>')))
    expect(await downloadPdf('https://ex.com/a.pdf', { lookup, get })).toEqual({ ok: false, error: 'nao-pdf' })
  })

  it('HTML disfarçado de PDF (content-type application/pdf) → nao-pdf', async () => {
    const get = fakeGet(() => reply(200, 'application/pdf', new TextEncoder().encode('<!doctype html><html>%PDF-1.4</html>')))
    expect(await downloadPdf('https://ex.com/a.pdf', { lookup, get })).toEqual({ ok: false, error: 'nao-pdf' })
  })

  it('200 application/octet-stream com %PDF-1.4 → ok, a.pdf de ex.com', async () => {
    const get = fakeGet(() => reply(200, 'application/octet-stream', PDF))
    const result = await downloadPdf('https://ex.com/a.pdf', { lookup, get })
    expect(result).toMatchObject({ ok: true, name: 'a.pdf', site: 'ex.com' })
    expect(result.ok && Buffer.from(result.bytes).equals(Buffer.from(PDF))).toBe(true)
  })

  it('content-length de 25 MB → grande, sem ler o corpo', async () => {
    const big = bigBody(25 * 1024 * 1024)
    const get = fakeGet(() => ({ status: 200, headers: { 'content-type': 'application/pdf', 'content-length': String(25 * 1024 * 1024) }, location: null, body: big.body }))
    expect(await downloadPdf('https://ex.com/a.pdf', { lookup, get })).toEqual({ ok: false, error: 'grande' })
    expect(big.read()).toBeLessThanOrEqual(1024 * 1024)
  })

  it('corpo de 20 MB + 1 sem content-length → grande, cortado durante a leitura', async () => {
    const big = bigBody(CHAT_ATTACHMENT_BYTES_MAX + 1)
    const get = fakeGet(() => ({ status: 200, headers: { 'content-type': 'application/pdf' }, location: null, body: big.body }))
    expect(await downloadPdf('https://ex.com/a.pdf', { lookup, get })).toEqual({ ok: false, error: 'grande' })
  })

  it('corpo infinito sem content-length: corta logo depois de 20 MB (não lê tudo)', async () => {
    const big = bigBody(Number.MAX_SAFE_INTEGER)
    const get = fakeGet(() => ({ status: 200, headers: {}, location: null, body: big.body }))
    expect(await downloadPdf('https://ex.com/a.pdf', { lookup, get })).toEqual({ ok: false, error: 'grande' })
    expect(big.read()).toBeLessThanOrEqual(CHAT_ATTACHMENT_BYTES_MAX + 3 * 1024 * 1024)
  })

  it('exatamente 20 MB passa', async () => {
    const big = bigBody(CHAT_ATTACHMENT_BYTES_MAX)
    const get = fakeGet(() => ({ status: 200, headers: {}, location: null, body: big.body }))
    expect((await downloadPdf('https://ex.com/a.pdf', { lookup, get })).ok).toBe(true)
  })

  it.each([404, 401, 500, 304])('status %i → recusado', async (status) => {
    const get = fakeGet(() => reply(status, 'application/pdf', PDF))
    expect(await downloadPdf('https://ex.com/a.pdf', { lookup, get })).toEqual({ ok: false, error: 'recusado' })
  })

  it('status 0 (a resposta não veio) → sem-resposta', async () => {
    const get = fakeGet(() => ({ status: 0, headers: {}, location: null, body: null }))
    expect(await downloadPdf('https://ex.com/a.pdf', { lookup, get })).toEqual({ ok: false, error: 'sem-resposta' })
  })

  it('get que nunca responde, com timeoutMs 50 → sem-resposta, e o sinal é abortado', async () => {
    let signal: AbortSignal | null = null
    const get = vi.fn<PinnedGet>((_url, _address, given) => {
      signal = given
      return new Promise<PinnedResponse>(() => undefined)
    })
    expect(await downloadPdf('https://ex.com/a.pdf', { lookup, get, timeoutMs: 50 })).toEqual({ ok: false, error: 'sem-resposta' })
    expect((signal as AbortSignal | null)?.aborted).toBe(true)
  })

  it('corpo que para no meio, com timeoutMs 50 → sem-resposta', async () => {
    const get = fakeGet(() => ({
      status: 200,
      headers: {},
      location: null,
      body: new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(PDF)
        },
      }),
    }))
    expect(await downloadPdf('https://ex.com/a.pdf', { lookup, get, timeoutMs: 50 })).toEqual({ ok: false, error: 'sem-resposta' })
  })

  it('get que rejeita → sem-resposta', async () => {
    const get = vi.fn<PinnedGet>(() => Promise.reject(new Error('ECONNRESET')))
    expect(await downloadPdf('https://ex.com/a.pdf', { lookup, get })).toEqual({ ok: false, error: 'sem-resposta' })
  })
})

describe('CA3: redirecionamentos', () => {
  it('302 para https://cdn.ex.com/b.pdf (público): confere o DNS do nome novo e baixa de lá', async () => {
    const lookup = vi.fn(lookupOf({ 'ex.com': [PUBLIC], 'cdn.ex.com': ['93.184.216.35'] }))
    const get = fakeGet((url) => (url.hostname === 'ex.com' ? redirect('https://cdn.ex.com/b.pdf') : reply(200, 'application/pdf', PDF)))
    const result = await downloadPdf('https://ex.com/a.pdf', { lookup, get })
    expect(result).toMatchObject({ ok: true, name: 'b.pdf', site: 'ex.com' })
    expect(lookup.mock.calls.map(([host]) => host)).toEqual(['ex.com', 'cdn.ex.com'])
    expect(get.mock.calls[1]?.[0].href).toBe('https://cdn.ex.com/b.pdf')
    expect(get.mock.calls[1]?.[1]).toEqual({ address: '93.184.216.35', family: 4 })
  })

  it('Location relativo é resolvido contra o endereço atual', async () => {
    const get = fakeGet((url) => (url.pathname === '/a' ? redirect('/docs/b.pdf') : reply(200, 'application/pdf', PDF)))
    expect(await downloadPdf('https://ex.com/a', { lookup: lookupOf({}), get })).toMatchObject({ ok: true, name: 'b.pdf' })
    expect(get.mock.calls[1]?.[0].href).toBe('https://ex.com/docs/b.pdf')
  })

  it.each(['http://127.0.0.1/x', 'http://localhost/x', 'http://169.254.169.254/latest/meta-data/', 'http://[::1]/x', 'http://10.1.2.3/a.pdf'])('302 para %s → rede-local, sem o segundo pedido', async (location) => {
    const get = fakeGet(() => redirect(location))
    expect(await downloadPdf('https://ex.com/a.pdf', { lookup: lookupOf({}), get })).toEqual({ ok: false, error: 'rede-local' })
    expect(get).toHaveBeenCalledTimes(1)
  })

  it('302 para um nome público que resolve para a rede local (DNS rebinding) → rede-local, sem o segundo pedido', async () => {
    const get = fakeGet(() => redirect('https://evil.example/a.pdf'))
    expect(await downloadPdf('https://ex.com/a.pdf', { lookup: lookupOf({ 'evil.example': ['192.168.1.1'] }), get })).toEqual({ ok: false, error: 'rede-local' })
    expect(get).toHaveBeenCalledTimes(1)
  })

  it.each(['file:///etc/passwd', 'ftp://ex.com/a.pdf', 'https://u:p@ex.com/a.pdf'])('302 para %s → endereco', async (location) => {
    const get = fakeGet(() => redirect(location))
    expect(await downloadPdf('https://ex.com/a.pdf', { lookup: lookupOf({}), get })).toEqual({ ok: false, error: 'endereco' })
    expect(get).toHaveBeenCalledTimes(1)
  })

  it('302 sem Location → recusado', async () => {
    const get = fakeGet(() => ({ status: 302, headers: {}, location: null, body: null }))
    expect(await downloadPdf('https://ex.com/a.pdf', { lookup: lookupOf({}), get })).toEqual({ ok: false, error: 'recusado' })
  })

  it('três 302 seguidos passam; quatro → recusado', async () => {
    const chain = (hops: number) => fakeGet((url) => (Number(url.pathname.slice(1)) < hops ? redirect(`https://ex.com/${Number(url.pathname.slice(1)) + 1}`) : reply(200, 'application/pdf', PDF)))
    const three = chain(3)
    expect((await downloadPdf('https://ex.com/0', { lookup: lookupOf({}), get: three })).ok).toBe(true)
    expect(three).toHaveBeenCalledTimes(4)
    const four = chain(4)
    expect(await downloadPdf('https://ex.com/0', { lookup: lookupOf({}), get: four })).toEqual({ ok: false, error: 'recusado' })
    expect(four).toHaveBeenCalledTimes(4)
  })

  it('o get nunca recebe cabeçalho (nem cookie, nem authorization): só o endereço, o IP e o sinal', async () => {
    const get = fakeGet((url) => (url.hostname === 'ex.com' ? redirect('https://cdn.ex.com/b.pdf') : reply(200, 'application/pdf', PDF)))
    await downloadPdf('https://ex.com/a.pdf', { lookup: lookupOf({}), get })
    for (const call of get.mock.calls) {
      expect(call).toHaveLength(3)
      expect(JSON.stringify(call[0])).not.toMatch(/cookie|authorization/i)
      expect(call[0].username + call[0].password).toBe('')
    }
  })
})

describe('CA4: nome e site', () => {
  it('o nome pelo caminho, pelo content-disposition, ou documento.pdf', () => {
    expect(pdfNameOf('https://ex.com/docs/Relat%C3%B3rio%20Q4', null)).toBe('Relatório Q4.pdf')
    expect(pdfNameOf('https://ex.com/x', "attachment; filename*=UTF-8''Contrato%20final.pdf")).toBe('Contrato final.pdf')
    expect(pdfNameOf('https://ex.com/x', 'attachment; filename="Proposta 2027.pdf"')).toBe('Proposta 2027.pdf')
    expect(pdfNameOf('https://ex.com/', null)).toBe('documento.pdf')
    expect(pdfNameOf('https://ex.com', null)).toBe('documento.pdf')
    expect(pdfNameOf('https://ex.com/a.PDF', null)).toBe('a.PDF')
    // Caminho e marcas de direção não passam para o nome.
    expect(pdfNameOf('https://ex.com/x', 'attachment; filename="../../etc/passwd"')).toBe('.. .. etc passwd.pdf')
    expect(pdfNameOf('https://ex.com/x', 'attachment; filename="fatura‮fdp.exe"')).toBe('faturafdp.exe.pdf')
  })

  it('o site sem www.', () => {
    expect(siteOf('https://www.ex.com/a')).toBe('ex.com')
    expect(siteOf('https://CDN.Ex.com./a')).toBe('cdn.ex.com')
  })
})

describe('pinnedGet contra um servidor local', () => {
  let server: Server | null = null
  afterEach(async () => {
    await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()))
    server = null
  })

  it('conecta no endereço fixado (o nome não passa pelo DNS), com o Host do nome e sem cookie nem credencial', async () => {
    let seen: IncomingHttpHeaders | null = null
    server = createServer((request, response) => {
      seen = request.headers
      response.writeHead(200, { 'content-type': 'application/pdf', 'content-disposition': 'attachment; filename="x.pdf"' })
      response.end(Buffer.from(PDF))
    })
    await new Promise<void>((resolve) => server?.listen(0, '127.0.0.1', resolve))
    const port = (server.address() as AddressInfo).port
    // Um nome que não existe: só chega ao servidor porque a conexão vai ao endereço dado.
    const response = await pinnedGet(new URL(`http://nao-existe.invalid:${port}/a.pdf`), { address: '127.0.0.1', family: 4 }, new AbortController().signal)
    expect(response.status).toBe(200)
    expect(response.headers['content-disposition']).toContain('x.pdf')
    const reader = response.body?.getReader()
    const chunks: Uint8Array[] = []
    for (;;) {
      const next = await reader?.read()
      if (!next || next.done) break
      chunks.push(next.value)
    }
    expect(Buffer.concat(chunks).equals(Buffer.from(PDF))).toBe(true)
    const headers = seen as IncomingHttpHeaders | null
    expect(headers?.host).toBe(`nao-existe.invalid:${port}`)
    expect(headers?.cookie).toBeUndefined()
    expect(headers?.authorization).toBeUndefined()
    expect(headers?.['user-agent']).toBe('LAP Reunioes')
    expect(headers?.['accept-encoding']).toBe('identity')
  })

  it('redirecionamento não é seguido pelo pinnedGet (quem segue e confere é o downloadPdf)', async () => {
    server = createServer((_request, response) => {
      response.writeHead(302, { location: 'http://127.0.0.1:1/x' })
      response.end()
    })
    await new Promise<void>((resolve) => server?.listen(0, '127.0.0.1', resolve))
    const port = (server.address() as AddressInfo).port
    const response = await pinnedGet(new URL(`http://site.invalid:${port}/a.pdf`), { address: '127.0.0.1', family: 4 }, new AbortController().signal)
    expect(response.status).toBe(302)
    expect(response.location).toBe('http://127.0.0.1:1/x')
    await response.body?.cancel()
  })
})
