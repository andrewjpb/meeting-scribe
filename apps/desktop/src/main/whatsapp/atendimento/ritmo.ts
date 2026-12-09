// Ritmo humano da resposta automática no WhatsApp (contrato 204, D5 a D7 do plan `whatsapp-ritmo`): quanto tempo a
// resposta "lê" as mensagens, quanto tempo fica "digitando…", a pausa entre as partes e a divisão da resposta em até 3
// mensagens curtas. Puro: o sorteio chega injetado; quem espera e envia é o serviço (`service.ts`).
import { RITMO_PARTS_MAX, RITMO_SPLIT_CHARS } from '../../../shared/whatsapp-ritmo'

/** Leitura: 1 s mais 25 ms por caractere das mensagens que entraram na resposta, entre 1 e 8 s. */
export const READ_MIN_MS = 1000
export const READ_MAX_MS = 8000
export const READ_MS_PER_CHAR = 25
/** "Digitando…": 200 ms por caractere da parte, com até 25% para mais ou para menos, entre 2 e 45 s. */
export const TYPING_MS_PER_CHAR = 200
export const TYPING_JITTER = 0.25
export const TYPING_MIN_MS = 2000
export const TYPING_MAX_MS = 45_000
/** D5: o `composing` do WhatsApp apaga sozinho; o app reenvia a cada 10 s enquanto digita. */
export const TYPING_REFRESH_MS = 10_000
/** Pausa entre uma parte e a seguinte. */
export const GAP_MIN_MS = 1000
export const GAP_MAX_MS = 4000
/** D10: a notificação de limite ou silêncio sai no máximo uma vez por conversa e motivo neste intervalo. */
export const LIMIT_NOTICE_INTERVAL_MS = 60 * 60_000

const chars = (text: string): number => Array.from(text).length
const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value))

/** Quanto a resposta "lê" antes de digitar, pelo tamanho das mensagens que entraram nela. */
export const readDelayMs = (count: number): number => clamp(READ_MIN_MS + READ_MS_PER_CHAR * Math.max(0, count), READ_MIN_MS, READ_MAX_MS)

/** Quanto dura o "digitando…" de uma parte; `random` em [0, 1). */
export const typingMs = (text: string, random: () => number): number =>
  clamp(Math.round(TYPING_MS_PER_CHAR * chars(text) * (1 + (random() * 2 - 1) * TYPING_JITTER)), TYPING_MIN_MS, TYPING_MAX_MS)

/** A pausa entre duas partes, de 1 a 4 s. */
export const gapMs = (random: () => number): number => GAP_MIN_MS + Math.floor(random() * (GAP_MAX_MS - GAP_MIN_MS + 1))

/** Depois destas palavras o ponto não fecha a frase (comparadas sem caixa). */
const ABREVIACOES = new Set(['sr.', 'sra.', 'dr.', 'dra.', 'prof.', 'profa.', 'av.', 'ex.', 'etc.', 'p.ex.', 'nº.'])
/** Fim de frase: pontuação, aspas ou parêntese de fecho opcionais, e espaço em branco logo depois. */
const FIM_DE_FRASE = /[.!?…]+["'”’»)\]]*(?=\s)/g
/** O que pode abrir a palavra antes da abreviação ("(Sr." conta como "Sr."). */
const ABERTURA = /^[("'“‘«[]+/

/** As frases de um parágrafo, cortadas só onde há pontuação seguida de espaço (número, link e palavra ficam inteiros). */
function frases(text: string): string[] {
  const out: string[] = []
  let start = 0
  for (const match of text.matchAll(FIM_DE_FRASE)) {
    const end = match.index + match[0].length
    const before = text.slice(0, match.index + (match[0].match(/^[.!?…]+/)?.[0].length ?? 0))
    const word = (before.split(/\s/).at(-1) ?? '').replace(ABERTURA, '').toLowerCase()
    if (ABREVIACOES.has(word)) continue
    const piece = text.slice(start, end).trim()
    if (piece) out.push(piece)
    start = end
  }
  const rest = text.slice(start).trim()
  if (rest) out.push(rest)
  return out
}

/**
 * Junta `items`, na ordem, em `count` grupos contíguos com o maior grupo o menor possível (tamanho parecido). Com
 * `count` até 3 e algumas dezenas de itens, testar todos os cortes é barato.
 */
function agrupar(items: readonly string[], count: number, sep: string): string[] {
  const size = (from: number, to: number): number => items.slice(from, to).join(sep).length
  const join = (from: number, to: number): string => items.slice(from, to).join(sep)
  const n = items.length
  if (count <= 1 || n <= 1) return [items.join(sep)]
  if (count >= n) return [...items]
  if (count === 2) {
    let best = 1
    for (let cut = 2; cut < n; cut++) if (Math.max(size(0, cut), size(cut, n)) < Math.max(size(0, best), size(best, n))) best = cut
    return [join(0, best), join(best, n)]
  }
  let best: [number, number] = [1, 2]
  let bestMax = Infinity
  for (let a = 1; a < n - 1; a++) {
    for (let b = a + 1; b < n; b++) {
      const max = Math.max(size(0, a), size(a, b), size(b, n))
      if (max < bestMax) {
        bestMax = max
        best = [a, b]
      }
    }
  }
  return [join(0, best[0]), join(best[0], best[1]), join(best[1], n)]
}

/**
 * D7: a resposta em até 3 mensagens. Desligado, ou um parágrafo só com até 280 caracteres: inteira. Dois ou mais
 * parágrafos: até 3 viram uma parte cada; mais de 3 são agrupados em 3, sem partir parágrafo. Um parágrafo longo: por
 * frases, em até 3 partes de tamanho parecido. Nunca mais de `RITMO_PARTS_MAX`, nunca parte vazia.
 */
export function splitReply(text: string, { split }: { split: boolean }): string[] {
  const whole = text.trim()
  if (!split || !whole) return [whole]
  const paragraphs = whole
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph !== '')
  if (paragraphs.length >= 2) return agrupar(paragraphs, RITMO_PARTS_MAX, '\n\n')
  if (chars(whole) <= RITMO_SPLIT_CHARS) return [whole]
  const sentences = frases(whole)
  if (sentences.length <= 1) return [whole]
  return agrupar(sentences, Math.min(RITMO_PARTS_MAX, Math.ceil(chars(whole) / RITMO_SPLIT_CHARS)), ' ')
}
