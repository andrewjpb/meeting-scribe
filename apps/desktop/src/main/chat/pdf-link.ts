// O PDF atrás de um link (contrato 199, assistente-anexos D12): o download no main, para a ferramenta `baixar_pdf` (endereço
// escrito pela pessoa) e para o clique no cartão "Baixar e ler o PDF" (endereço que veio de material). Sem Electron.
// - Só `http(s)` sem usuário e senha e sem nome de rede local (`fetchableUrl`); o nome é resolvido antes e TODOS os
//   endereços têm de ser públicos (`isPrivateAddress`: loopback, privadas, link-local, metadados de nuvem em 169.254,
//   CGNAT, ULA, IPv4 dentro de IPv6). A conexão é feita no endereço já conferido (`pinnedGet`: o `lookup` devolve só ele e o
//   `servername` continua sendo o nome, para o certificado valer): o DNS não troca entre a conferência e a conexão.
// - Até `PDF_LINK_REDIRECTS_MAX` redirecionamentos, cada `Location` conferido do zero (endereço e DNS).
// - Sem cookie, sem credencial, `User-Agent` genérico, sem compressão. Status fora de 2xx é recusa.
// - Acima de 20 MB pelo `content-length`, recusa sem ler; o corpo é lido aos pedaços e cortado ao passar de 20 MB.
// - O tipo vale pelos bytes (`%PDF-`), nunca pelo `content-type`.
// - Tudo dentro de `PDF_LINK_TIMEOUT_MS` (DNS, conexão, redirecionamentos e corpo).
// Nada daqui vai para log (nem o endereço, nem o nome do arquivo).
import { request as httpRequest, type IncomingMessage } from 'node:http'
import { request as httpsRequest } from 'node:https'
import { isIP, type LookupFunction } from 'node:net'
import { Readable } from 'node:stream'
import { CHAT_ATTACHMENT_BYTES_MAX, PDF_LINK_REDIRECTS_MAX, PDF_LINK_TIMEOUT_MS, attachmentDisplayName, type PdfLinkError } from '../../shared/chat-attachments'
import { fetchableUrl, privateHost } from '../acp/web'
import { isPrivateAddress, normalizeHost, readLimited, type HostLookup } from '../email/remote-images'
import { sniffMedia } from './media-files'

export type PdfLinkResult = { ok: true; name: string; site: string; bytes: Uint8Array } | { ok: false; error: PdfLinkError }

/** Um endereço resolvido, já conferido. */
export interface PinnedAddress {
  address: string
  family: number
}

/** A resposta de um pedido: status, cabeçalhos em minúsculas, o `Location` (se houver) e o corpo. */
export interface PinnedResponse {
  status: number
  headers: Record<string, string>
  location: string | null
  body: ReadableStream<Uint8Array> | null
}

/** Um GET no endereço já conferido (no app, `pinnedGet`; no teste e no smoke, falso). Sem cabeçalho vindo de fora. */
export type PinnedGet = (url: URL, address: PinnedAddress, signal: AbortSignal) => Promise<PinnedResponse>

export interface PdfLinkDeps {
  lookup: HostLookup
  get: PinnedGet
  timeoutMs?: number | undefined
  now?: (() => number) | undefined
}

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308])
export const PDF_LINK_USER_AGENT = 'LAP Reunioes'

/** O nome do servidor sem `www.` ("ex.com"). */
export function siteOf(url: string | URL): string {
  const host = normalizeHost((typeof url === 'string' ? new URL(url) : url).hostname)
  return host.startsWith('www.') ? host.slice(4) : host
}

const decoded = (value: string): string => {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

/** O nome dado pelo `content-disposition`: `filename*` (RFC 5987) antes de `filename`; `null` sem nenhum. */
function dispositionName(header: string | null): string | null {
  if (!header) return null
  const extended = /filename\*\s*=\s*([^']*)'[^']*'([^;]+)/i.exec(header)
  if (extended?.[2]) {
    const charset = (extended[1] ?? '').trim().toLowerCase()
    const raw = extended[2].trim().replace(/^"|"$/g, '')
    if (!charset || charset === 'utf-8') return decoded(raw)
    // Outro charset (ISO-8859-1): um byte por caractere.
    return raw.replace(/%([0-9a-f]{2})/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
  }
  const plain = /filename\s*=\s*("((?:[^"\\]|\\.)*)"|[^;]+)/i.exec(header)
  if (!plain) return null
  return (plain[2] !== undefined ? plain[2].replace(/\\(.)/g, '$1') : (plain[1] ?? '')).trim()
}

/**
 * O nome do PDF: o do `content-disposition`, senão o último pedaço do caminho decodificado; limpo por
 * `attachmentDisplayName` e terminado em `.pdf`. Nada disso, `documento.pdf`.
 */
export function pdfNameOf(url: string | URL, contentDisposition: string | null): string {
  const path = (typeof url === 'string' ? new URL(url) : url).pathname
  const fromPath = decoded(path.split('/').pop() ?? '')
  const given = dispositionName(contentDisposition)
  const raw = (given && given.trim() ? given : fromPath).replace(/[\\/]/g, ' ').trim()
  // Sem nada que vire nome (só espaços, pontos ou caracteres invisíveis).
  const probe = attachmentDisplayName(raw)
  if (!raw || probe === 'anexo' || /^[.\s]*$/.test(probe) || /^\.pdf$/i.test(probe)) return 'documento.pdf'
  return attachmentDisplayName(/\.pdf$/i.test(raw) ? raw : `${raw}.pdf`)
}

const failed = (error: PdfLinkError): PdfLinkResult => ({ ok: false, error })
const cancel = (body: ReadableStream<Uint8Array> | null): void => {
  body?.cancel().catch(() => undefined)
}

/** O destino de um redirecionamento, conferido do zero; ou o motivo da recusa. */
function redirectTarget(location: string | null, from: URL): URL | PdfLinkError {
  if (!location) return 'recusado'
  let next: URL
  try {
    next = new URL(location, from)
  } catch {
    return 'endereco'
  }
  if ((next.protocol === 'https:' || next.protocol === 'http:') && privateHost(next.hostname)) return 'rede-local'
  return fetchableUrl(next.href) ?? 'endereco'
}

/** Os endereços do nome, todos públicos; ou o motivo da recusa. Um IP no endereço não passa pelo DNS. */
async function publicAddress(url: URL, lookup: HostLookup): Promise<PinnedAddress | PdfLinkError> {
  const host = normalizeHost(url.hostname)
  const literal = isIP(host)
  const found = literal ? [{ address: host, family: literal }] : await lookup(host)
  if (!found.length) return 'sem-resposta'
  if (found.some((item) => isPrivateAddress(item.address))) return 'rede-local'
  const first = found[0]
  return first ? { address: first.address, family: first.family } : 'sem-resposta'
}

/** Baixa o PDF de um endereço pelas regras do D12. Nunca lança. */
export async function downloadPdf(raw: unknown, deps: PdfLinkDeps): Promise<PdfLinkResult> {
  const start = fetchableUrl(raw)
  if (!start) return failed('endereco')
  const now = deps.now ?? Date.now
  const timeoutMs = deps.timeoutMs ?? PDF_LINK_TIMEOUT_MS
  const deadline = now() + timeoutMs
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const expired = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort()
      reject(new Error('tempo'))
    }, timeoutMs)
  })
  expired.catch(() => undefined)
  // Nada espera mais que o prazo, mesmo uma etapa que não ouve o sinal.
  const within = <T>(step: Promise<T>): Promise<T> => Promise.race([step, expired])
  try {
    let url = start
    for (let hop = 0; ; hop++) {
      if (now() > deadline) return failed('sem-resposta')
      const address = await within(publicAddress(url, deps.lookup))
      if (typeof address === 'string') return failed(address)
      const response = await within(deps.get(url, address, controller.signal))
      // Sem status (a resposta não chegou a vir): o site não respondeu.
      if (!response.status) {
        cancel(response.body)
        return failed('sem-resposta')
      }
      if (REDIRECT_STATUSES.has(response.status)) {
        cancel(response.body)
        if (hop >= PDF_LINK_REDIRECTS_MAX) return failed('recusado')
        const next = redirectTarget(response.location, url)
        if (typeof next === 'string') return failed(next)
        url = next
        continue
      }
      if (response.status < 200 || response.status > 299) {
        cancel(response.body)
        return failed('recusado')
      }
      const length = Number(response.headers['content-length'])
      if (Number.isFinite(length) && length > CHAT_ATTACHMENT_BYTES_MAX) {
        cancel(response.body)
        return failed('grande')
      }
      if (!response.body) return failed('nao-pdf')
      const bytes = await within(readLimited(response.body, CHAT_ATTACHMENT_BYTES_MAX))
      if (!bytes) return failed('grande')
      if (sniffMedia(bytes) !== 'pdf') return failed('nao-pdf')
      return { ok: true, name: pdfNameOf(url, response.headers['content-disposition'] ?? null), site: siteOf(start), bytes }
    }
  } catch {
    return failed('sem-resposta')
  } finally {
    clearTimeout(timer)
    controller.abort()
  }
}

/** Os cabeçalhos da resposta numa linha cada, em minúsculas. */
function flatHeaders(message: IncomingMessage): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [name, value] of Object.entries(message.headers)) {
    if (value === undefined) continue
    out[name.toLowerCase()] = Array.isArray(value) ? value.join(', ') : value
  }
  return out
}

/**
 * O GET de verdade: `http`/`https` do Node, a conexão no endereço conferido (o `lookup` devolve só ele), `servername` = o
 * nome (o certificado continua sendo conferido contra ele), sem `agent` compartilhado (nada de conexão reaproveitada),
 * sem cookie nem credencial, sem compressão.
 */
export const pinnedGet: PinnedGet = (url, address, signal) =>
  new Promise<PinnedResponse>((resolve, reject) => {
    const host = normalizeHost(url.hostname)
    const lookup: LookupFunction = (_name, options, callback) => {
      if (options.all) callback(null, [{ address: address.address, family: address.family }])
      else callback(null, address.address, address.family)
    }
    const send = url.protocol === 'https:' ? httpsRequest : httpRequest
    const request = send(
      {
        protocol: url.protocol,
        hostname: host,
        port: url.port || undefined,
        path: `${url.pathname}${url.search}`,
        method: 'GET',
        headers: { 'User-Agent': PDF_LINK_USER_AGENT, Accept: 'application/pdf, */*;q=0.1', 'Accept-Encoding': 'identity' },
        agent: false,
        lookup,
        ...(url.protocol === 'https:' && !isIP(host) ? { servername: host } : {}),
        signal,
      },
      (message) => {
        const location = message.headers.location
        resolve({
          status: message.statusCode ?? 0,
          headers: flatHeaders(message),
          location: typeof location === 'string' ? location : null,
          body: Readable.toWeb(message) as unknown as ReadableStream<Uint8Array>,
        })
      },
    )
    request.on('error', reject)
    request.end()
  })
