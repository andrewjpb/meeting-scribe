// Contrato 180 (boards, CA6 e CA7): a proposta da IA vira rascunho com ids, tamanhos e posições (D3, R9), e o board
// que o renderer manda gravar passa pelas regras do D7 (catálogo, sobreposição e a exceção do widget com `erro`).
import { describe, expect, it } from 'vitest'
import type { Board, Widget, WidgetInput } from '../src/shared/boards'
import { TAMANHO_PADRAO } from '../src/shared/boards-catalogo'
import { sobrepoe } from '../src/shared/boards-grade'
import { boardsArquivoSchema, validarBoardInput, validarBoardProposto, validarWidget } from '../src/shared/boards-schema'

const NOW = Date.UTC(2026, 11, 1, 12)

function geradorDeIds() {
  let n = 0
  return () => `${String(++n).padStart(8, '0')}-0000-4000-8000-000000000000`
}

const base = (extra: { fixos?: Widget[] } = {}) => ({ now: NOW, newId: geradorDeIds(), ...extra })

const numero = { tipo: 'numero', titulo: 'Não lidas', consulta: { dominio: 'whatsapp', filtros: [], metrica: 'soma', campo: 'naoLidas' } }
const lista = { tipo: 'lista', titulo: 'Urgentes', consulta: { dominio: 'whatsapp', filtros: [], limite: 10 }, opcoes: { titulo: 'nome' } }
const texto = { tipo: 'texto', titulo: 'Nota', consulta: null, opcoes: { texto: 'Olhar as urgentes primeiro.' } }

describe('validarBoardProposto (CA6)', () => {
  it('três widgets sem tamanho: ids de 8 distintos, tamanho padrão, sem sobreposição e escritoEm no texto', () => {
    const r = validarBoardProposto({ nome: '  WhatsApp  ', widgets: [numero, lista, texto], aviso: null }, base())
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const { widgets } = r.rascunho
    expect(r.rascunho.nome).toBe('WhatsApp')
    expect(widgets.map((w) => w.id.length)).toEqual([8, 8, 8])
    expect(new Set(widgets.map((w) => w.id)).size).toBe(3)
    expect(widgets.map((w) => ({ w: w.pos.w, h: w.pos.h }))).toEqual([TAMANHO_PADRAO.numero, TAMANHO_PADRAO.lista, TAMANHO_PADRAO.texto])
    widgets.forEach((w, i) => widgets.slice(0, i).forEach((outro) => expect(sobrepoe(w.pos, outro.pos)).toBe(false)))
    expect(widgets[2]?.opcoes).toEqual({ texto: 'Olhar as urgentes primeiro.', escritoEm: NOW })
  })

  it('respeita o tamanho pedido, os fixos e os ids dos fixos', () => {
    const fixo: Widget = { id: '00000001', tipo: 'numero', titulo: 'Fixo', pos: { col: 0, row: 0, w: 12, h: 2 }, consulta: numero.consulta as Widget['consulta'] }
    const r = validarBoardProposto({ nome: 'B', widgets: [{ ...numero, tamanho: { w: 4, h: 1 } }], aviso: 'só o que existe' }, base({ fixos: [fixo] }))
    expect(r.ok && r.rascunho.widgets[0]?.pos).toEqual({ col: 0, row: 2, w: 4, h: 1 })
    expect(r.ok && r.rascunho.widgets[0]?.id).toBe('00000002')
    expect(r.ok && r.rascunho.aviso).toBe('só o que existe')
  })

  it('recusa nome longo, mais de 8 widgets e campo fora do catálogo, com o caminho', () => {
    const longo = validarBoardProposto({ nome: 'x'.repeat(41), widgets: [], aviso: null }, base())
    expect(longo.ok).toBe(false)
    expect(!longo.ok && longo.problemas.map((p) => p.caminho)).toContain('nome')

    const nove = validarBoardProposto({ nome: 'B', widgets: Array.from({ length: 9 }, () => numero), aviso: null }, base())
    expect(!nove.ok && nove.problemas.map((p) => p.caminho)).toContain('widgets')

    const cor = validarBoardProposto(
      { nome: 'B', widgets: [{ ...numero, consulta: { dominio: 'whatsapp', filtros: [{ campo: 'cor', op: 'igual', valor: 'azul' }] } }], aviso: null },
      base(),
    )
    expect(cor).toEqual({ ok: false, problemas: [{ caminho: 'widgets[0].consulta.filtros[0].campo', motivo: "o campo 'cor' não existe em WhatsApp" }] })
  })

  it('HTML no título é só texto; chave desconhecida em opcoes e no widget é recusada', () => {
    const html = validarBoardProposto({ nome: 'B', widgets: [{ ...numero, titulo: '<b>x</b>' }], aviso: null }, base())
    expect(html.ok && html.rascunho.widgets[0]?.titulo).toBe('<b>x</b>')

    const opcoes = validarBoardProposto({ nome: 'B', widgets: [{ ...lista, opcoes: { titulo: 'nome', html: '<script>' } }], aviso: null }, base())
    expect(opcoes.ok).toBe(false)
    expect(!opcoes.ok && opcoes.problemas[0]).toEqual({ caminho: 'widgets[0].opcoes', motivo: 'chave desconhecida: html' })

    const posicao = validarBoardProposto({ nome: 'B', widgets: [{ ...numero, pos: { col: 0, row: 0, w: 3, h: 1 } }], aviso: null }, base())
    expect(posicao.ok).toBe(false)

    const semTexto = validarBoardProposto({ nome: 'B', widgets: [{ ...texto, opcoes: {} }], aviso: null }, base())
    expect(!semTexto.ok && semTexto.problemas[0]?.caminho).toBe('widgets[0].opcoes.texto')
  })

  it('aviso ausente vira null; aviso acima de 200 é recusado', () => {
    const sem = validarBoardProposto({ nome: 'B', widgets: [] }, base())
    expect(sem.ok && sem.rascunho).toEqual({ nome: 'B', widgets: [], aviso: null })
    expect(validarBoardProposto({ nome: 'B', widgets: [], aviso: 'x'.repeat(201) }, base()).ok).toBe(false)
  })
})

const widget = (patch: Partial<WidgetInput> = {}): WidgetInput => ({
  tipo: 'numero',
  titulo: 'Vencidas',
  pos: { col: 0, row: 0, w: 3, h: 1 },
  consulta: { dominio: 'tarefas', filtros: [{ campo: 'vencida', op: 'igual', valor: true }] },
  ...patch,
})

describe('validarBoardInput (CA7)', () => {
  it('aceita um board válido e devolve o input aparado', () => {
    const r = validarBoardInput({ nome: ' Semana ', origem: 'manual', widgets: [widget(), widget({ id: 'abcd1234', pos: { col: 3, row: 0, w: 3, h: 1 } })] }, null)
    expect(r.ok).toBe(true)
    expect(r.ok && r.input.nome).toBe('Semana')
    expect(r.ok && r.input.widgets[1]?.id).toBe('abcd1234')
  })

  it('recusa dois widgets no mesmo lugar, 17 widgets, id repetido e posição fora da grade', () => {
    const mesmo = validarBoardInput({ nome: 'B', origem: 'manual', widgets: [widget(), widget({ pos: { col: 1, row: 0, w: 3, h: 1 } })] }, null)
    expect(mesmo).toEqual({ ok: false, problemas: [{ caminho: 'widgets[1].pos', motivo: 'ocupa o mesmo lugar que widgets[0]' }] })

    const muitos = Array.from({ length: 17 }, (_, i) => widget({ pos: { col: 0, row: i, w: 3, h: 1 } }))
    const r17 = validarBoardInput({ nome: 'B', origem: 'manual', widgets: muitos }, null)
    expect(!r17.ok && r17.problemas.map((p) => p.caminho)).toEqual(['widgets'])

    const repetido = validarBoardInput(
      { nome: 'B', origem: 'manual', widgets: [widget({ id: 'aaaaaaaa' }), widget({ id: 'aaaaaaaa', pos: { col: 3, row: 0, w: 3, h: 1 } })] },
      null,
    )
    expect(!repetido.ok && repetido.problemas).toEqual([{ caminho: 'widgets[1].id', motivo: 'repete o id de widgets[0]' }])

    const fora = validarBoardInput({ nome: 'B', origem: 'manual', widgets: [widget({ pos: { col: 10, row: 0, w: 3, h: 1 } })] }, null)
    expect(!fora.ok && fora.problemas).toEqual([{ caminho: 'widgets[0].pos', motivo: 'o widget passa da 12ª coluna' }])
  })

  it('o widget gravado com erro passa se vier idêntico; com o título mudado volta a ser validado', () => {
    const quebrado = {
      id: 'quebrad1',
      tipo: 'numero',
      titulo: 'Por cor',
      pos: { col: 0, row: 0, w: 3, h: 1 },
      consulta: { dominio: 'whatsapp', filtros: [{ campo: 'cor', op: 'igual', valor: 'azul' }] },
      erro: "consulta.filtros[0].campo: o campo 'cor' não existe em WhatsApp",
    } as Widget
    const gravado: Board = { id: 'b-1', nome: 'Antigo', criadoEm: 1, atualizadoEm: 1, origem: 'manual', widgets: [quebrado] }
    const { erro: _erro, ...semErro } = quebrado

    const comErro = validarBoardInput({ id: 'b-1', nome: 'Novo nome', origem: 'manual', widgets: [quebrado] }, gravado)
    expect(comErro.ok).toBe(true)
    expect(comErro.ok && comErro.input.widgets[0]).toEqual(semErro)
    expect(validarBoardInput({ id: 'b-1', nome: 'Novo nome', origem: 'manual', widgets: [semErro] }, gravado).ok).toBe(true)

    const mudado = validarBoardInput({ id: 'b-1', nome: 'Novo nome', origem: 'manual', widgets: [{ ...semErro, titulo: 'Outro' }] }, gravado)
    expect(mudado.ok).toBe(false)
    expect(!mudado.ok && mudado.problemas.map((p) => p.caminho)).toContain('widgets[0].consulta.filtros[0].campo')

    // Sem o board gravado, não há exceção.
    expect(validarBoardInput({ nome: 'B', origem: 'manual', widgets: [semErro] }, null).ok).toBe(false)
  })

  it('recusa chave desconhecida e origem fora da lista', () => {
    expect(validarBoardInput({ nome: 'B', origem: 'manual', widgets: [], html: '<b>' }, null).ok).toBe(false)
    expect(validarBoardInput({ nome: 'B', origem: 'ia', widgets: [] }, null).ok).toBe(false)
  })
})

describe('validarWidget e envelope do arquivo', () => {
  it('o widget gravado válido passa; o inválido devolve os problemas', () => {
    const ok = validarWidget({ id: 'w1', ...widget() })
    expect(ok.ok).toBe(true)
    const ruim = validarWidget({ id: 'w1', ...widget({ consulta: { dominio: 'tarefas', filtros: [], agrupar: 'status' } }) })
    expect(!ruim.ok && ruim.problemas[0]?.caminho).toBe('consulta.agrupar')
  })

  it('o envelope aceita widgets em qualquer forma (leitura tolerante) e até 20 boards', () => {
    const board = { id: 'b', nome: 'B', criadoEm: 1, atualizadoEm: 1, origem: 'manual', widgets: [{ qualquer: true }] }
    expect(boardsArquivoSchema.safeParse({ version: 1, boards: [board] }).success).toBe(true)
    expect(boardsArquivoSchema.safeParse({ version: 1, boards: Array.from({ length: 21 }, () => board) }).success).toBe(false)
    expect(boardsArquivoSchema.safeParse({ version: 2, boards: [] }).success).toBe(false)
  })
})
