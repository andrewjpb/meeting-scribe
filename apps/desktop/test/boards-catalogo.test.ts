// Contrato 180 (boards, CA1 a CA4): o catálogo com os domínios e os campos do plan, a checagem de uma consulta
// (D2, R3, R9), o texto do catálogo para a IA (R16) e a consulta em palavras (mockup 05).
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { OPERADORES, TIPOS_WIDGET, type Consulta, type Filtro, type OpcoesWidget, type TipoWidget } from '../src/shared/boards'
import {
  CATALOGO,
  DOMINIOS,
  catalogoParaPrompt,
  campoDe,
  descreverConsulta,
  problemasDaConsulta,
  textoDosProblemas,
} from '../src/shared/boards-catalogo'
import { BOARDS_EXEMPLOS } from '../src/shared/boards-exemplos'

const ROOT = join(import.meta.dirname, '..')

const CAMPOS_DO_PLAN: Record<string, string[]> = {
  whatsapp: ['nome', 'tipo', 'naoLidas', 'etiqueta', 'urgente', 'ambito', 'pendente', 'ultimaMensagem', 'ultimaEm', 'ultimaDe', 'telefone'],
  'whatsapp-mensagens': ['conversa', 'tipoConversa', 'em', 'deMim', 'de', 'texto', 'tipo'],
  triagem: ['estado', 'agente', 'execucoesHoje', 'teto', 'execucoes'],
  email: ['conta', 'remetente', 'assunto', 'data', 'importancia', 'motivo', 'lida', 'atencao', 'sugestao', 'pastaSugerida'],
  'email-contas': ['conta', 'endereco', 'naoLidas', 'pendentes'],
  tarefas: ['titulo', 'status', 'importante', 'prazo', 'vencida', 'responsavel', 'origem', 'oportunidade', 'contatos', 'reuniao', 'criadaEm', 'feitaEm'],
  funil: ['oportunidade', 'etapa', 'tipoEtapa', 'valor', 'empresa', 'contatos', 'proximoPasso', 'proximoPassoData', 'diasNaEtapa', 'previsao', 'atualizadoEm'],
  reunioes: ['titulo', 'data', 'duracao', 'temResumo', 'tarefasDoResumo', 'tarefasAbertas'],
  automacoes: ['agendamento', 'estado', 'ultimaEm', 'ultimoResultado', 'proximaEm', 'falhasSeguidas'],
  notificacoes: ['tipo', 'nome', 'previa', 'em', 'naoLidas', 'urgente', 'conta'],
}

const wa = (filtros: Filtro[], extra: Partial<Consulta> = {}): Consulta => ({ dominio: 'whatsapp', filtros, ...extra })
const checar = (consulta: Consulta | null, tipo: TipoWidget = 'numero', opcoes?: OpcoesWidget) =>
  opcoes === undefined ? problemasDaConsulta(consulta, tipo) : problemasDaConsulta(consulta, tipo, opcoes)

describe('catálogo dos boards (CA1)', () => {
  it('tem os 10 domínios do plan, na ordem, com os campos da tabela', () => {
    expect(DOMINIOS).toEqual(Object.keys(CAMPOS_DO_PLAN))
    for (const id of DOMINIOS) {
      const dominio = CATALOGO[id]
      expect(dominio.id).toBe(id)
      expect(dominio.campos.map((c) => c.id)).toEqual(CAMPOS_DO_PLAN[id])
      for (const c of dominio.campos) if (c.tipo === 'enum') expect(c.valores?.length ?? 0).toBeGreaterThan(0)
      if (dominio.campoTempo !== null) expect(dominio.campos.some((c) => c.id === dominio.campoTempo)).toBe(true)
    }
  })

  it('marca a janela das mensagens, a linha única da triagem, o resumo das reuniões e as cores das etiquetas', () => {
    expect(CATALOGO['whatsapp-mensagens'].janelaMaxDias).toBe(30)
    expect(DOMINIOS.filter((id) => CATALOGO[id].janelaMaxDias !== undefined)).toEqual(['whatsapp-mensagens'])
    expect(DOMINIOS.filter((id) => CATALOGO[id].linhaUnica)).toEqual(['triagem'])
    expect(campoDe('reunioes', 'temResumo')).toMatchObject({ verdadeiro: 'resumo pronto', falso: 'sem resumo' })
    expect(campoDe('whatsapp', 'etiqueta')?.valores?.map((v) => [v.id, v.cor])).toEqual([
      ['urgente', 2],
      ['profissional', 1],
      ['pessoal', 3],
      ['pendente', 4],
      ['sem-etiqueta', 6],
    ])
    expect(campoDe('tarefas', 'vencida')?.derivado).toBe(true)
    expect(campoDe('whatsapp', 'cor')).toBeNull()
  })

  it('os arquivos dos boards, menos o schema, não importam zod nem node, e nenhum tem literal de cor', () => {
    const arquivos = readdirSync(join(ROOT, 'src/shared')).filter((f) => /^boards.*\.ts$/.test(f))
    expect(arquivos.sort()).toEqual(['boards-catalogo.ts', 'boards-exemplos.ts', 'boards-grade.ts', 'boards-linhas.ts', 'boards-query.ts', 'boards-schema.ts', 'boards.ts'])
    for (const arquivo of arquivos) {
      const fonte = readFileSync(join(ROOT, 'src/shared', arquivo), 'utf8')
      expect(fonte, arquivo).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/)
      if (arquivo === 'boards-schema.ts') continue
      expect(fonte, arquivo).not.toMatch(/from ['"](zod|node:[^'"]*|electron)['"]/)
    }
  })
})

describe('problemasDaConsulta (CA2)', () => {
  it('campo inexistente diz o campo e o domínio', () => {
    const problemas = checar(wa([{ campo: 'cor', op: 'igual', valor: 'azul' }]))
    expect(problemas).toHaveLength(1)
    expect(problemas[0]?.caminho).toBe('filtros[0].campo')
    expect(problemas[0]?.motivo).toContain('cor')
    expect(problemas[0]?.motivo).toContain('WhatsApp')
  })

  it('operador fora do tipo, valor fora da lista e valor onde não cabe', () => {
    expect(checar(wa([{ campo: 'naoLidas', op: 'contem', valor: 'x' }]))).toEqual([
      expect.objectContaining({ caminho: 'filtros[0].op', motivo: expect.stringContaining('contem') as string }),
    ])
    expect(checar(wa([{ campo: 'etiqueta', op: 'igual', valor: 'azul' }]))).toEqual([
      expect.objectContaining({ caminho: 'filtros[0].valor', motivo: expect.stringContaining('azul') as string }),
    ])
    expect(checar(wa([{ campo: 'urgente', op: 'vazio', valor: true }]))).toContainEqual({
      caminho: 'filtros[0].valor',
      motivo: "o operador 'vazio' não leva valor",
    })
    expect(checar(wa([{ campo: 'naoLidas', op: 'maior', valor: '3' }]))[0]?.caminho).toBe('filtros[0].valor')
    expect(checar(wa([{ campo: 'naoLidas', op: 'maior' }]))[0]?.motivo).toContain('falta o valor')
    expect(checar(wa([{ campo: 'ultimaEm', op: 'maior', valor: '2026-02-30' }]))[0]?.caminho).toBe('filtros[0].valor')
    expect(checar(wa([{ campo: 'ultimaEm', op: 'maior', valor: 'hoje' }]))).toEqual([])
  })

  it('limites: em com 21 valores, 9 filtros, limite 51', () => {
    const vinteEUm = Array.from({ length: 21 }, (_, i) => `n${i}`)
    expect(checar(wa([{ campo: 'nome', op: 'em', valor: vinteEUm }]))).toEqual([
      { caminho: 'filtros[0].valor', motivo: "o operador 'em' pede de 1 a 20 valores" },
    ])
    expect(checar(wa([{ campo: 'nome', op: 'em', valor: [] }]))[0]?.caminho).toBe('filtros[0].valor')
    const nove = Array.from({ length: 9 }, (): Filtro => ({ campo: 'urgente', op: 'igual', valor: true }))
    expect(checar(wa(nove))).toEqual([{ caminho: 'filtros', motivo: 'até 8 filtros por consulta' }])
    expect(checar(wa([], { limite: 51 }), 'lista', { titulo: 'nome' })).toEqual([{ caminho: 'limite', motivo: 'o limite vai de 1 a 50' }])
    expect(checar(wa([], { janela: { dias: 91 } }))[0]?.caminho).toBe('janela.dias')
  })

  it('mensagens do WhatsApp pedem janela de até 30 dias', () => {
    const msgs = (janela?: { dias: number }): Consulta => ({ dominio: 'whatsapp-mensagens', filtros: [], ...(janela ? { janela } : {}) })
    const opcoes = { colunas: ['texto'] }
    expect(checar(msgs(), 'tabela', opcoes)).toEqual([{ caminho: 'janela', motivo: expect.stringContaining('Mensagens do WhatsApp') as string }])
    expect(checar(msgs({ dias: 31 }), 'tabela', opcoes)[0]?.caminho).toBe('janela.dias')
    expect(checar(msgs({ dias: 30 }), 'tabela', opcoes)).toEqual([])
  })

  it('agrupar conforme o widget, a métrica e o texto', () => {
    expect(checar(wa([]), 'barra')).toEqual([{ caminho: 'agrupar', motivo: 'o widget barra pede um campo em agrupar' }])
    expect(checar(wa([], { agrupar: 'etiqueta' }), 'numero')[0]?.caminho).toBe('agrupar')
    expect(checar(wa([], { agrupar: 'nome', janela: { dias: 7 } }), 'linha')).toEqual([
      expect.objectContaining({ caminho: 'agrupar', motivo: expect.stringContaining("'nome'") as string }),
    ])
    expect(checar(wa([], { agrupar: 'ultimaEm' }), 'linha')).toEqual([{ caminho: 'janela', motivo: 'o widget linha pede uma janela de dias' }])
    expect(checar(wa([], { agrupar: 'naoLidas' }), 'barra')[0]?.caminho).toBe('agrupar')
    expect(checar(wa([], { metrica: 'soma', campo: 'nome' }))[0]?.caminho).toBe('campo')
    expect(checar(wa([], { metrica: 'media' }))[0]?.motivo).toContain('campo numérico')
    expect(checar(wa([], { metrica: 'contagem' }), 'lista', { titulo: 'nome' })[0]?.caminho).toBe('metrica')
    expect(checar(wa([], { ordenar: { campo: 'cor', direcao: 'asc' } }))[0]?.caminho).toBe('ordenar.campo')
    expect(checar(wa([]), 'texto')).toEqual([{ caminho: 'consulta', motivo: 'o widget texto não leva consulta' }])
    expect(checar(null, 'numero')[0]?.caminho).toBe('consulta')
    expect(checar(null, 'texto')).toEqual([])
    expect(checar({ dominio: 'agenda', filtros: [] } as unknown as Consulta)).toEqual([{ caminho: 'dominio', motivo: "o domínio 'agenda' não existe" }])
  })

  it('opções que citam campo fora do domínio ou apoio incompatível', () => {
    expect(checar(wa([]), 'lista', { titulo: 'cor' })).toEqual([{ caminho: 'opcoes.titulo', motivo: "o campo 'cor' não existe em WhatsApp" }])
    expect(checar(wa([]), 'lista', { titulo: 'nome', apoio: ['a', 'b', 'c', 'd'] })[0]?.caminho).toBe('opcoes.apoio')
    expect(checar(wa([]), 'lista', { titulo: 'nome', direita: 'cor' })[0]?.caminho).toBe('opcoes.direita')
    expect(checar(wa([]), 'lista')[0]?.caminho).toBe('opcoes.titulo')
    expect(checar(wa([]), 'tabela', { colunas: [] })[0]?.caminho).toBe('opcoes.colunas')
    expect(checar(wa([]), 'tabela', { colunas: ['nome', 'cor'] })[0]?.caminho).toBe('opcoes.colunas[1]')
    expect(checar(wa([]), 'numero', { apoio: { campo: 'cor', como: 'valor', rotulo: '' } })[0]?.caminho).toBe('opcoes.apoio.campo')
    expect(checar(wa([]), 'numero', { apoio: { campo: 'nome', como: 'mais-antigo', rotulo: '' } })[0]?.caminho).toBe('opcoes.apoio.como')
    expect(checar(wa([]), 'numero', { apoio: { campo: 'nome', como: 'soma', rotulo: '' } })[0]?.caminho).toBe('opcoes.apoio.como')
    expect(checar(wa([]), 'numero', { apoio: { campo: 'nome', como: 'contagem-verdadeiro', rotulo: '' } })[0]?.caminho).toBe('opcoes.apoio.como')
    expect(checar(wa([]), 'numero', { apoio: { campo: 'urgente', como: 'contagem-verdadeiro', rotulo: '' } })).toEqual([])
  })

  it('a consulta de cada widget dos dois exemplos é válida', () => {
    for (const exemplo of BOARDS_EXEMPLOS) {
      for (const w of exemplo.input.widgets) expect(checar(w.consulta, w.tipo, w.opcoes), `${exemplo.nome} · ${w.titulo}`).toEqual([])
    }
  })

  it('textoDosProblemas: uma linha por problema, até 3', () => {
    const problemas = Array.from({ length: 5 }, (_, i) => ({ caminho: `filtros[${i}].campo`, motivo: `m${i}` }))
    expect(textoDosProblemas(problemas)).toBe('filtros[0].campo: m0\nfiltros[1].campo: m1\nfiltros[2].campo: m2')
    expect(textoDosProblemas(problemas, 1)).toBe('filtros[0].campo: m0')
    expect(textoDosProblemas([])).toBe('')
  })
})

describe('catalogoParaPrompt (CA3)', () => {
  it('traz domínios, campos, operadores, widgets e limites, sempre igual', () => {
    const texto = catalogoParaPrompt()
    for (const id of DOMINIOS) {
      expect(texto).toContain(id)
      for (const c of CATALOGO[id].campos) expect(texto).toContain(`${c.id} (${c.tipo})`)
    }
    for (const op of OPERADORES) expect(texto).toContain(op)
    for (const tipo of TIPOS_WIDGET) expect(texto).toContain(`- ${tipo}:`)
    for (const n of ['20', '16', '12', '50', '90', '30']) expect(texto).toMatch(new RegExp(`\\b${n}\\b`))
    expect(catalogoParaPrompt()).toBe(texto)
  })
})

describe('descreverConsulta (CA4)', () => {
  it('as frases do mockup 05 e o texto fixo', () => {
    const vencidas: Consulta = { dominio: 'tarefas', filtros: [{ campo: 'vencida', op: 'igual', valor: true }] }
    expect(descreverConsulta(vencidas)).toBe('Tarefas · vencida = sim · contagem')
    expect(descreverConsulta({ ...vencidas, agrupar: 'responsavel' })).toBe('Tarefas · vencida = sim · por responsável · contagem')
    expect(descreverConsulta(null)).toBe('Texto fixo')
  })

  it('filtros em palavras, rótulos do enum e as métricas', () => {
    expect(descreverConsulta(wa([{ campo: 'naoLidas', op: 'maior', valor: 0 }], { agrupar: 'etiqueta', metrica: 'soma', campo: 'naoLidas' }))).toBe(
      'WhatsApp · não lidas maior que 0 · por etiqueta · soma de não lidas',
    )
    expect(descreverConsulta({ dominio: 'funil', filtros: [{ campo: 'tipoEtapa', op: 'igual', valor: 'aberta' }], metrica: 'media', campo: 'valor' })).toBe(
      'Funil · tipo da etapa é Aberta · média de valor',
    )
    expect(descreverConsulta({ dominio: 'triagem', filtros: [], campo: 'estado' })).toBe('Triagem do WhatsApp · valor de estado')
  })

  it('contrato 190 (CA7): lista e tabela sem a métrica; número, barra, linha e rosca com ela; a janela em palavras', () => {
    const reunioes: Consulta = { dominio: 'reunioes', filtros: [], ordenar: { campo: 'data', direcao: 'desc' }, limite: 10, janela: { dias: 7 } }
    expect(descreverConsulta(reunioes, 'lista')).toBe('Reuniões · últimos 7 dias')
    expect(descreverConsulta({ dominio: 'whatsapp-mensagens', filtros: [], janela: { dias: 1 } }, 'tabela')).toBe('Mensagens do WhatsApp · último dia')
    expect(descreverConsulta({ dominio: 'email', filtros: [{ campo: 'atencao', op: 'igual', valor: true }] }, 'lista')).toBe('Painel de e-mail · precisa de atenção = sim')
    const porResponsavel: Consulta = { dominio: 'tarefas', filtros: [], agrupar: 'responsavel' }
    for (const tipo of ['numero', 'barra', 'linha', 'rosca'] as const) expect(descreverConsulta(porResponsavel, tipo), tipo).toBe('Tarefas · por responsável · contagem')
    expect(descreverConsulta({ ...porResponsavel, agrupar: 'etiqueta', dominio: 'whatsapp', metrica: 'soma', campo: 'naoLidas' }, 'rosca')).toBe('WhatsApp · por etiqueta · soma de não lidas')
    // Sem o tipo (o `BOARDS.md`), a frase de sempre, com a métrica.
    expect(descreverConsulta(reunioes)).toBe('Reuniões · últimos 7 dias · contagem')
  })
})

describe('rótulos da tabela no catálogo (contrato 190, CA1, CA2)', () => {
  it('os cabeçalhos curtos do mockup 02 e os campos de texto longo', () => {
    expect(['conversa', 'de', 'texto', 'em'].map((id) => campoDe('whatsapp-mensagens', id)?.rotuloColuna ?? null)).toEqual([null, 'De', 'Mensagem', 'Hora'])
    const longos = Object.values(CATALOGO).flatMap((dom) => dom.campos.filter((c) => c.longo).map((c) => `${dom.id}.${c.id}`))
    expect(longos.sort()).toEqual(['email.assunto', 'tarefas.titulo', 'whatsapp-mensagens.texto', 'whatsapp.ultimaMensagem'])
    for (const dom of Object.values(CATALOGO)) for (const c of dom.campos) if (c.longo) expect(c.tipo, `${dom.id}.${c.id}`).toBe('texto')
  })
})
