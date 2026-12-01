// Esquema zod dos boards (contrato 180, D2, D3, D7). O único arquivo dos boards que importa o zod: o renderer usa só
// os tipos de `boards.ts` e o catálogo. A forma vem daqui; o que uma consulta pode pedir vem de `problemasDaConsulta`
// (o catálogo), chamada num `superRefine` para a validação do main, do one-shot e dos cartões ser uma só.
import { z } from 'zod'
import {
  APOIO_COMO,
  AVISO_MAX,
  BOARD_NOME_MAX,
  BOARD_ORIGENS,
  BOARD_WIDGETS_MAX,
  BOARDS_MAX,
  BOARDS_VERSION,
  METRICAS,
  OPERADORES,
  PROPOSTA_WIDGETS_MAX,
  TEXTO_MAX,
  TIPOS_WIDGET,
  WIDGET_H,
  WIDGET_ID_TAMANHO,
  WIDGET_TITULO_MAX,
  WIDGET_W,
  type Board,
  type BoardInput,
  type BoardRascunho,
  type Consulta,
  type Filtro,
  type OpcoesWidget,
  type PosicaoWidget,
  type TipoWidget,
  type Widget,
  type WidgetInput,
} from './boards'
import { DOMINIOS, problemasDaConsulta, TAMANHO_PADRAO, type Problema } from './boards-catalogo'
import { dentroDaGrade, posicionar, sobrepoe } from './boards-grade'

const id = z.string().min(1).max(64)
const at = z.number().finite()
const campoId = z.string().min(1).max(64)
const valorSimples = z.union([z.string().max(200), z.number().finite()])
// Contagens (filtros, valores do `em`) só com um teto contra abuso: o limite de verdade e a mensagem são do catálogo.
const TETO_LISTA = 100

export const filtroSchema = z
  .object({
    campo: campoId,
    op: z.enum(OPERADORES, { error: (issue) => `o operador '${String(issue.input)}' não existe` }),
    valor: z.union([valorSimples, z.boolean(), z.array(valorSimples).max(TETO_LISTA), z.null()]).exactOptional(),
  })
  .strict()

export const consultaSchema = z
  .object({
    dominio: z.enum(DOMINIOS, { error: (issue) => `o domínio '${String(issue.input)}' não existe` }),
    filtros: z.array(filtroSchema).max(TETO_LISTA),
    agrupar: campoId.exactOptional(),
    metrica: z.enum(METRICAS).exactOptional(),
    campo: campoId.exactOptional(),
    ordenar: z.object({ campo: campoId, direcao: z.enum(['asc', 'desc']) }).strict().exactOptional(),
    limite: z.number().int().exactOptional(),
    janela: z.object({ dias: z.number().int() }).strict().exactOptional(),
  })
  .strict()

const camposOpcoes = z.array(campoId).max(TETO_LISTA)

/** A forma de `opcoes` por tipo; no `texto` proposto, o `escritoEm` é do app. */
function opcoesSchema(tipo: TipoWidget, proposto: boolean): z.ZodType {
  switch (tipo) {
    case 'numero':
      return z
        .object({
          apoio: z.object({ campo: campoId, como: z.enum(APOIO_COMO), rotulo: z.string().max(40) }).strict().exactOptional(),
          variacaoHoras: z.number().int().min(1).max(168).exactOptional(),
          tom: z.enum(['normal', 'alerta']).exactOptional(),
        })
        .strict()
    case 'lista':
      return z.object({ titulo: campoId, apoio: camposOpcoes.exactOptional(), direita: campoId.exactOptional() }).strict()
    case 'tabela':
      return z.object({ colunas: camposOpcoes }).strict()
    case 'barra':
      return z.object({ rotuloTotal: z.string().max(30).exactOptional() }).strict()
    case 'rosca':
      return z.object({ rotuloCentro: z.string().max(20).exactOptional() }).strict()
    case 'linha':
      return z.object({}).strict()
    case 'texto':
      return z.object({ texto: z.string().trim().min(1).max(TEXTO_MAX), escritoEm: proposto ? at.exactOptional() : at }).strict()
  }
}

const opcoesQualquer = z.custom<OpcoesWidget>((v) => typeof v === 'object' && v !== null && !Array.isArray(v), 'as opções precisam ser um objeto')

const posSchema = z
  .object({
    col: z.number().int().min(0),
    row: z.number().int().min(0),
    w: z.number().int().min(WIDGET_W.min).max(WIDGET_W.max),
    h: z.number().int().min(WIDGET_H.min).max(WIDGET_H.max),
  })
  .strict()
  .refine(dentroDaGrade, 'o widget passa da 12ª coluna')

const tituloSchema = z.string().trim().min(1).max(WIDGET_TITULO_MAX)

interface WidgetBase {
  tipo: TipoWidget
  consulta: Consulta | null
  opcoes?: OpcoesWidget | undefined
}

/** A forma das `opcoes` pelo tipo e a consulta contra o catálogo, com os caminhos a partir do widget. */
function refinarWidget(proposto: boolean) {
  return (w: WidgetBase, ctx: z.RefinementCtx): void => {
    let opcoes = w.opcoes
    if (w.opcoes !== undefined) {
      const forma = opcoesSchema(w.tipo, proposto).safeParse(w.opcoes)
      if (forma.success) opcoes = forma.data as OpcoesWidget
      else for (const issue of forma.error.issues) ctx.addIssue({ code: 'custom', message: motivoDoIssue(issue), path: ['opcoes', ...issue.path] })
    } else if (w.tipo === 'texto') {
      ctx.addIssue({ code: 'custom', message: 'o widget texto pede opcoes.texto', path: ['opcoes'] })
    }
    for (const p of problemasDaConsulta(w.consulta, w.tipo, opcoes)) {
      ctx.addIssue({ code: 'custom', message: p.motivo, path: caminhoDoProblema(p.caminho) })
    }
  }
}

/** `filtros[0].campo` → `['consulta', 'filtros', 0, 'campo']`; `opcoes.*` e `consulta` ficam no widget. */
function caminhoDoProblema(caminho: string): (string | number)[] {
  const partes = partesDoCaminho(caminho)
  return partes[0] === 'opcoes' || partes[0] === 'consulta' || partes[0] === 'tipo' ? partes : ['consulta', ...partes]
}

function partesDoCaminho(caminho: string): (string | number)[] {
  return caminho
    .split(/[.[\]]/)
    .filter(Boolean)
    .map((p) => (/^\d+$/.test(p) ? Number(p) : p))
}

const widgetForma = {
  tipo: z.enum(TIPOS_WIDGET),
  titulo: tituloSchema,
  consulta: consultaSchema.nullable(),
  opcoes: opcoesQualquer.exactOptional(),
}

/** O widget como está gravado (sem o `erro`, que o main põe na leitura). */
export const widgetSchema = z
  .object({ id, ...widgetForma, pos: posSchema })
  .strict()
  .superRefine(refinarWidget(false))

const widgetInputSchema = z
  .object({ id: id.exactOptional(), ...widgetForma, pos: posSchema })
  .strict()
  .superRefine(refinarWidget(false))

export const widgetPropostoSchema = z
  .object({
    ...widgetForma,
    tamanho: z
      .object({ w: z.number().int().min(WIDGET_W.min).max(WIDGET_W.max), h: z.number().int().min(WIDGET_H.min).max(WIDGET_H.max) })
      .strict()
      .exactOptional(),
  })
  .strict()
  .superRefine(refinarWidget(true))

const nomeSchema = z.string().trim().min(1).max(BOARD_NOME_MAX)

export const boardPropostoSchema = z
  .object({
    nome: nomeSchema,
    widgets: z.array(widgetPropostoSchema).max(PROPOSTA_WIDGETS_MAX),
    // Só espaços vale como sem aviso (o one-shot e o cartão do Assistente leem daqui).
    aviso: z
      .string()
      .trim()
      .max(AVISO_MAX)
      .nullable()
      .default(null)
      .transform((aviso) => aviso || null),
  })
  .strict()

const boardInputForma = { id: id.exactOptional(), nome: nomeSchema, origem: z.enum(BOARD_ORIGENS) }

export const boardInputSchema = z
  .object({ ...boardInputForma, widgets: z.array(widgetInputSchema).max(BOARD_WIDGETS_MAX) })
  .strict()
  .superRefine((board, ctx) => {
    for (const p of sobreposicoes(board.widgets)) ctx.addIssue({ code: 'custom', message: p.motivo, path: partesDoCaminho(p.caminho) })
  })

/** O envelope do arquivo; os widgets ficam `unknown` para a leitura tolerante, widget a widget (D5). */
export const boardsArquivoSchema = z.object({
  version: z.literal(BOARDS_VERSION),
  boards: z
    .array(
      z.object({
        id,
        nome: nomeSchema,
        criadoEm: at,
        atualizadoEm: at,
        origem: z.enum(BOARD_ORIGENS),
        widgets: z.array(z.unknown()).max(BOARD_WIDGETS_MAX),
      }),
    )
    .max(BOARDS_MAX),
})

// O tipo escrito à mão e o que o esquema produz têm que ser o mesmo.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false
const filtroMatches: Same<z.infer<typeof filtroSchema>, Filtro> = true
const consultaMatches: Same<z.infer<typeof consultaSchema>, Consulta> = true
const widgetMatches: Same<z.infer<typeof widgetSchema>, Omit<Widget, 'erro'>> = true
const inputMatches: Same<z.infer<typeof boardInputSchema>, BoardInput> = true
void filtroMatches
void consultaMatches
void widgetMatches
void inputMatches

// --- Validação -----------------------------------------------------------------------------------------------------

export type Validado<K extends string, T> = ({ ok: true } & Record<K, T>) | { ok: false; problemas: Problema[] }

/** O caminho de um issue no formato dos problemas do catálogo: `widgets[0].consulta.filtros[0].campo`. */
function caminhoDe(path: readonly PropertyKey[]): string {
  return path.reduce<string>((acc, p) => (typeof p === 'number' ? `${acc}[${p}]` : acc ? `${acc}.${String(p)}` : String(p)), '')
}

function motivoDoIssue(issue: z.core.$ZodIssue): string {
  switch (issue.code) {
    case 'custom':
      return issue.message
    case 'unrecognized_keys':
      return `chave desconhecida: ${issue.keys.join(', ')}`
    case 'too_big':
      if (issue.origin === 'string') return `até ${String(issue.maximum)} caracteres`
      if (issue.origin === 'array') return `até ${String(issue.maximum)} itens`
      return `no máximo ${String(issue.maximum)}`
    case 'too_small':
      if (issue.origin === 'string') return Number(issue.minimum) <= 1 ? 'não pode ficar vazio' : `pelo menos ${String(issue.minimum)} caracteres`
      if (issue.origin === 'array') return `pelo menos ${String(issue.minimum)} itens`
      return `no mínimo ${String(issue.minimum)}`
    case 'invalid_type':
      return `tipo errado (esperava ${issue.expected})`
    case 'invalid_value':
      return `valor fora da lista (${issue.values.map(String).join(', ')})`
    case 'invalid_union':
      return 'valor em formato que o app não aceita'
    default:
      // Mensagens próprias (o `error` dos enums, o `refine` da posição).
      return issue.message
  }
}

function problemasDoZod(error: z.ZodError, prefixo: readonly PropertyKey[] = []): Problema[] {
  return error.issues.map((issue) => ({ caminho: caminhoDe([...prefixo, ...issue.path]), motivo: motivoDoIssue(issue) }))
}

/** O widget gravado, para a leitura tolerante do store. */
export function validarWidget(raw: unknown): Validado<'widget', Widget> {
  const parsed = widgetSchema.safeParse(raw)
  return parsed.success ? { ok: true, widget: parsed.data as Widget } : { ok: false, problemas: problemasDoZod(parsed.error) }
}

/**
 * A proposta da IA → o rascunho da prévia: ids de 8 caracteres únicos entre fixos e novos, o tamanho padrão quando
 * falta, a posição pela grade (D3) sem mexer nos fixos e `escritoEm = now` nos `texto`.
 */
export function validarBoardProposto(
  raw: unknown,
  base: { fixos?: readonly Widget[]; now: number; newId: () => string },
): Validado<'rascunho', BoardRascunho> {
  const parsed = boardPropostoSchema.safeParse(raw)
  if (!parsed.success) return { ok: false, problemas: problemasDoZod(parsed.error) }
  const fixos = base.fixos ?? []
  const usados = new Set(fixos.map((w) => w.id))
  const novoId = (): string => {
    for (let tentativa = 0; tentativa < 100; tentativa++) {
      const candidato = base.newId().slice(0, WIDGET_ID_TAMANHO)
      if (candidato.length === WIDGET_ID_TAMANHO && !usados.has(candidato)) {
        usados.add(candidato)
        return candidato
      }
    }
    throw new Error('newId não deu um id livre de 8 caracteres')
  }
  const propostos = parsed.data.widgets
  const posicoes = posicionar(
    fixos,
    propostos.map((w) => w.tamanho ?? TAMANHO_PADRAO[w.tipo]),
  )
  const widgets = propostos.map((w, i): Widget => {
    const widget: Widget = { id: novoId(), tipo: w.tipo, titulo: w.titulo, pos: posicoes[i] as PosicaoWidget, consulta: w.consulta }
    if (w.tipo === 'texto') widget.opcoes = { ...(w.opcoes as { texto: string }), escritoEm: base.now }
    else if (w.opcoes !== undefined) widget.opcoes = w.opcoes
    return widget
  })
  return { ok: true, rascunho: { nome: parsed.data.nome, widgets, aviso: parsed.data.aviso } }
}

function sobreposicoes(widgets: readonly { pos?: unknown }[]): Problema[] {
  const problemas: Problema[] = []
  const posicoes = widgets.map((w) => {
    const pos = posSchema.safeParse(w.pos)
    return pos.success ? pos.data : null
  })
  posicoes.forEach((pos, j) => {
    if (!pos) return
    const i = posicoes.findIndex((outra, k) => k < j && outra !== null && sobrepoe(outra, pos))
    if (i >= 0) problemas.push({ caminho: `widgets[${j}].pos`, motivo: `ocupa o mesmo lugar que widgets[${i}]` })
  })
  return problemas
}

const ehObjeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

function semErro(v: Record<string, unknown>): Record<string, unknown> {
  const { erro: _erro, ...resto } = v
  return resto
}

function mesmoValor(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => mesmoValor(x, b[i]))
  }
  if (!ehObjeto(a) || !ehObjeto(b)) return false
  const ka = Object.keys(a).filter((k) => a[k] !== undefined)
  const kb = Object.keys(b).filter((k) => b[k] !== undefined)
  return ka.length === kb.length && ka.every((k) => Object.hasOwn(b, k) && mesmoValor(a[k], b[k]))
}

/**
 * O board que o renderer manda gravar (D7): zod e catálogo em cada widget, até 16, sem dois no mesmo lugar e sem id
 * repetido. A exceção: o widget com o id de um widget gravado com `erro`, idêntico a ele (com ou sem o `erro`), passa
 * sem revalidar e volta como estava gravado, para renomear um board com um widget quebrado não falhar.
 */
export function validarBoardInput(raw: unknown, gravado: Board | null): Validado<'input', BoardInput> {
  const envelope = z
    .object({ ...boardInputForma, widgets: z.array(z.unknown()) })
    .strict()
    .safeParse(raw)
  if (!envelope.success) return { ok: false, problemas: problemasDoZod(envelope.error) }
  const problemas: Problema[] = []
  const brutos = envelope.data.widgets
  if (brutos.length > BOARD_WIDGETS_MAX) problemas.push({ caminho: 'widgets', motivo: `até ${BOARD_WIDGETS_MAX} widgets por board` })

  const quebrados = new Map((gravado?.widgets ?? []).filter((w) => w.erro !== undefined).map((w) => [w.id, w]))
  const widgets: WidgetInput[] = []
  brutos.forEach((bruto, i) => {
    const antigo = ehObjeto(bruto) && typeof bruto.id === 'string' ? quebrados.get(bruto.id) : undefined
    if (antigo && ehObjeto(bruto) && mesmoValor(semErro(bruto), semErro(antigo as unknown as Record<string, unknown>))) {
      widgets.push(semErro(antigo as unknown as Record<string, unknown>) as unknown as WidgetInput)
      return
    }
    const parsed = widgetInputSchema.safeParse(bruto)
    if (parsed.success) widgets.push(parsed.data as WidgetInput)
    else problemas.push(...problemasDoZod(parsed.error, ['widgets', i]))
  })

  const ids = brutos.map((w) => (ehObjeto(w) && typeof w.id === 'string' ? w.id : null))
  ids.forEach((wid, j) => {
    const i = wid === null ? -1 : ids.indexOf(wid)
    if (i >= 0 && i < j) problemas.push({ caminho: `widgets[${j}].id`, motivo: `repete o id de widgets[${i}]` })
  })
  problemas.push(...sobreposicoes(brutos.map((w) => (ehObjeto(w) ? w : {}))))

  if (problemas.length > 0) return { ok: false, problemas }
  const input: BoardInput = { nome: envelope.data.nome, origem: envelope.data.origem, widgets }
  if (envelope.data.id !== undefined) input.id = envelope.data.id
  return { ok: true, input }
}
