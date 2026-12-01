// Formatação dos valores dos widgets dos Boards (contrato 183): pura, sem React, no fuso dado. Cada `Celula` vira o texto
// que o widget mostra pelo tipo do campo (D11); o `—` é o vazio de qualquer tipo.
import type { ApoioComo, Celula, TipoCampo } from '@shared/boards'
import type { CampoCatalogo } from '@shared/boards-catalogo'

const VAZIO = '—'
const DIA_MS = 86_400_000
const NUMERO = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })
const INTEIRO = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 })

function fusoPadrao(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}

/** `AAAA-MM-DD` do instante no fuso. */
function diaNoFuso(ms: number, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms)
}

/** Dias de calendário entre dois `AAAA-MM-DD` (b − a). */
function diasEntre(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DIA_MS)
}

function hora(ms: number, timeZone: string): string {
  return new Intl.DateTimeFormat('pt-BR', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ms)
}

function diaMes(ms: number, timeZone: string): string {
  return new Intl.DateTimeFormat('pt-BR', { timeZone, day: '2-digit', month: '2-digit' }).format(ms)
}

/** "seg", sem o ponto que o `Intl` põe. */
function diaDaSemana(ms: number, timeZone: string): string {
  return new Intl.DateTimeFormat('pt-BR', { timeZone, weekday: 'short' }).format(ms).replace('.', '')
}

/** "30/11" de um `AAAA-MM-DD`; fora do formato, o texto como veio. */
function formatarDia(dia: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dia)
  return m ? `${m[3]}/${m[2]}` : dia
}

/** Minutos em "52 min" ou "1 h 08 min" ("2 h" na hora cheia). */
function formatarDuracao(minutos: number): string {
  const total = Math.max(0, Math.round(minutos))
  if (total < 60) return `${total} min`
  const h = Math.floor(total / 60)
  const m = total % 60
  return m ? `${h} h ${String(m).padStart(2, '0')} min` : `${h} h`
}

/** "13:42" hoje, "Ontem", "seg" nos últimos 7 dias e "30/11" no resto (inclusive no futuro que não é hoje). */
function formatarData(ms: number, agora: number, timeZone: string): string {
  const dias = diasEntre(diaNoFuso(ms, timeZone), diaNoFuso(agora, timeZone))
  if (dias === 0) return hora(ms, timeZone)
  if (dias === 1) return 'Ontem'
  if (dias > 1 && dias < 7) return diaDaSemana(ms, timeZone)
  return diaMes(ms, timeZone)
}

/** A data de uma linha de duas linhas (mockup 03, reuniões): "seg, 30/11 · 09:30". */
export function formatarDataLonga(ms: number, timeZone: string = fusoPadrao()): string {
  return `${diaDaSemana(ms, timeZone)}, ${diaMes(ms, timeZone)} · ${hora(ms, timeZone)}`
}

export function formatarCelula(
  valor: Celula,
  tipo: TipoCampo,
  campo?: CampoCatalogo | null,
  agora: number = Date.now(),
  timeZone: string = fusoPadrao(),
): string {
  if (valor === null || valor === '') return VAZIO
  switch (tipo) {
    case 'numero':
      return typeof valor === 'number' ? NUMERO.format(valor) : String(valor)
    case 'moeda':
      return typeof valor === 'number' ? `R$ ${INTEIRO.format(valor)}` : String(valor)
    case 'duracao':
      return typeof valor === 'number' ? formatarDuracao(valor) : String(valor)
    case 'booleano':
      if (typeof valor !== 'boolean') return String(valor)
      return valor ? (campo?.verdadeiro ?? 'sim') : (campo?.falso ?? 'não')
    case 'dia':
      return typeof valor === 'string' ? formatarDia(valor) : String(valor)
    case 'data':
      return typeof valor === 'number' ? formatarData(valor, agora, timeZone) : String(valor)
    case 'enum':
      return campo?.valores?.find((v) => v.id === valor)?.rotulo ?? String(valor)
    default:
      return String(valor)
  }
}

export interface ApoioResultado {
  como: ApoioComo
  valor: Celula
  tipo: TipoCampo
  rotulo: string
}

function juntar(...partes: string[]): string {
  return partes.filter(Boolean).join(' ')
}

/** A linha de apoio do widget `numero` ("a mais antiga há 6 dias", "1 importante", "38 de 300 hoje"); sem valor, nada. */
export function formatarApoio(apoio: ApoioResultado, agora: number = Date.now(), timeZone: string = fusoPadrao()): string | null {
  const { como, valor, tipo, rotulo } = apoio
  if (valor === null || valor === '') return null
  if (como === 'mais-antigo' && (tipo === 'dia' || tipo === 'data')) {
    const dia = tipo === 'dia' ? String(valor) : typeof valor === 'number' ? diaNoFuso(valor, timeZone) : ''
    if (/^\d{4}-\d{2}-\d{2}$/.test(dia)) {
      const dias = Math.max(0, diasEntre(dia, diaNoFuso(agora, timeZone)))
      return juntar(rotulo, dias === 0 ? 'hoje' : `há ${dias} ${dias === 1 ? 'dia' : 'dias'}`)
    }
  }
  // "0 importante" não diz nada: a contagem zerada some (contrato 190).
  if (como === 'contagem-verdadeiro' && valor === 0) return null
  if (como === 'soma' || como === 'contagem-verdadeiro') {
    const tipoDoTotal = tipo === 'booleano' ? 'numero' : tipo
    return juntar(formatarCelula(valor, tipoDoTotal, null, agora, timeZone), rotulo)
  }
  // `mais-recente` ("<rótulo> 13:42") põe o rótulo antes; `valor` (e o resto) põe depois.
  const texto = formatarCelula(valor, tipo, null, agora, timeZone)
  return como === 'mais-recente' ? juntar(rotulo, texto) : juntar(texto, rotulo)
}

/** "+4 na última hora", "+4 nas últimas 3 h", "−2 na última hora"; zero não diz nada. */
export function formatarVariacao(n: number, horas: number): string | null {
  if (!n) return null
  const sinal = n > 0 ? '+' : '−'
  const quando = horas === 1 ? 'na última hora' : `nas últimas ${horas} h`
  return `${sinal}${NUMERO.format(Math.abs(n))} ${quando}`
}

/** "Atualizado há 3 s", "há 2 min", "há 1 h". */
export function atualizadoHa(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  if (s < 60) return `Atualizado há ${s} s`
  const min = Math.floor(s / 60)
  if (min < 60) return `Atualizado há ${min} min`
  return `Atualizado há ${Math.floor(min / 60)} h`
}

/** "Escrito em 30/11" do widget `texto`. */
export function escritoEm(ms: number, timeZone: string = fusoPadrao()): string {
  return `Escrito em ${diaMes(ms, timeZone)}`
}
