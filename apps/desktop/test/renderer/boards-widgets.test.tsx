// Contrato 183, CA4 a CA7: os sete widgets dos Boards renderizados com `react-dom/server` (sem DOM) a partir de um
// `Resultado` de exemplo: o cartão do Início, os estados, o escape do texto das células e as classes da grade (o texto
// literal de `grade.ts` é conferido em `test/boards-grade-classes.test.ts`, que tem os tipos do Node).
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { ResultadoWidget, TipoWidget, Widget } from '../../src/shared/boards'
import { WidgetCartao } from '../../src/renderer/src/features/boards/widgets/WidgetCartao'
import { alturaDoCorpo, classesDaPosicao, linhasQueCabem } from '../../src/renderer/src/features/boards/grade'

const TZ = 'America/Sao_Paulo'
const AGORA = Date.parse('2026-12-01T13:50:00-03:00')
const AS_1342 = Date.parse('2026-12-01T13:42:00-03:00')
const XSS = '<img src=x onerror=alert(1)>'

const pos = { col: 0, row: 0, w: 4, h: 2 }

const WIDGETS: Record<TipoWidget, Widget> = {
  numero: {
    id: 'w0000001',
    tipo: 'numero',
    titulo: 'Vencidas',
    pos,
    consulta: { dominio: 'tarefas', filtros: [{ campo: 'vencida', op: 'igual', valor: true }] },
    opcoes: { apoio: { campo: 'prazo', como: 'mais-antigo', rotulo: 'a mais antiga' }, tom: 'alerta' },
  },
  lista: {
    id: 'w0000002',
    tipo: 'lista',
    titulo: 'Urgentes',
    pos,
    consulta: { dominio: 'whatsapp', filtros: [] },
    opcoes: { titulo: 'nome', apoio: ['ultimaMensagem'], direita: 'ultimaEm' },
  },
  tabela: {
    id: 'w0000003',
    tipo: 'tabela',
    titulo: 'Últimas mensagens',
    pos,
    consulta: { dominio: 'whatsapp-mensagens', filtros: [], janela: { dias: 7 } },
    opcoes: { colunas: ['conversa', 'texto', 'em'] },
  },
  barra: {
    id: 'w0000004',
    tipo: 'barra',
    titulo: 'Funil por etapa',
    pos,
    consulta: { dominio: 'funil', filtros: [], agrupar: 'etapa' },
    opcoes: { rotuloTotal: 'oportunidades' },
  },
  linha: {
    id: 'w0000005',
    tipo: 'linha',
    titulo: 'Mensagens por dia',
    pos,
    consulta: { dominio: 'whatsapp-mensagens', filtros: [], agrupar: 'em', janela: { dias: 7 } },
    opcoes: {},
  },
  rosca: {
    id: 'w0000006',
    tipo: 'rosca',
    titulo: 'Por etiqueta',
    pos,
    consulta: { dominio: 'whatsapp', filtros: [], agrupar: 'etiqueta', metrica: 'soma', campo: 'naoLidas' },
    opcoes: { rotuloCentro: 'não lidas' },
  },
  texto: {
    id: 'w0000007',
    tipo: 'texto',
    titulo: 'Nota',
    pos,
    consulta: null,
    opcoes: { texto: 'Primeira linha\nSegunda linha', escritoEm: Date.parse('2026-11-30T10:00:00-03:00') },
  },
}

const RESULTADOS: Record<TipoWidget, ResultadoWidget> = {
  numero: { tipo: 'valor', valor: 5, formato: 'numero', apoio: { como: 'mais-antigo', valor: '2026-11-25', tipo: 'dia', rotulo: 'a mais antiga' } },
  lista: {
    tipo: 'linhas',
    colunas: [
      { campo: 'nome', rotulo: 'Nome', tipo: 'texto' },
      { campo: 'ultimaMensagem', rotulo: 'Última mensagem', tipo: 'texto' },
      { campo: 'ultimaEm', rotulo: 'Hora', tipo: 'data' },
    ],
    linhas: [
      { id: 'a', celulas: ['Ana Souza', 'Consegue revisar o orçamento?', AS_1342] },
      { id: 'b', celulas: ['Bruno Lima', XSS, AS_1342] },
    ],
    total: 6,
  },
  tabela: {
    tipo: 'linhas',
    colunas: [
      { campo: 'conversa', rotulo: 'Conversa', tipo: 'texto' },
      { campo: 'texto', rotulo: 'Mensagem', tipo: 'texto' },
      { campo: 'em', rotulo: 'Hora', tipo: 'data' },
    ],
    linhas: [
      { id: 'a', celulas: ['Ana Souza', 'Consegue revisar o orçamento?', AS_1342] },
      { id: 'b', celulas: ['Equipe Obra', XSS, AS_1342] },
    ],
    total: 2,
  },
  barra: {
    tipo: 'series',
    categorias: [
      { id: 'p', rotulo: 'Prospecção', cor: null },
      { id: 'q', rotulo: 'Qualificação', cor: null },
    ],
    series: [{ nome: 'contagem', valores: [8, 5] }],
    total: 20,
    formato: 'numero',
  },
  linha: {
    tipo: 'series',
    categorias: Array.from({ length: 7 }, (_, i) => ({ id: `d${i}`, rotulo: `${24 + i}/11`, cor: null })),
    series: [{ nome: 'contagem', valores: [3, 5, 2, 9, 4, 0, 6] }],
    total: 29,
    formato: 'numero',
  },
  rosca: {
    tipo: 'series',
    categorias: [
      { id: 'urgente', rotulo: 'Urgente', cor: 2 },
      { id: 'profissional', rotulo: 'Profissional', cor: 1 },
      { id: 'pessoal', rotulo: 'Pessoal', cor: 3 },
      { id: 'pendente', rotulo: 'Pendente', cor: 4 },
    ],
    series: [{ nome: 'soma', valores: [6, 12, 5, 4] }],
    total: 27,
    formato: 'numero',
  },
  texto: { tipo: 'valor', valor: null, formato: 'texto' },
}

const html = (widget: Widget, resultado: ResultadoWidget, onConfigurarWhatsApp?: () => void): string =>
  renderToStaticMarkup(<WidgetCartao widget={widget} resultado={resultado} agora={AGORA} timeZone={TZ} onConfigurarWhatsApp={onConfigurarWhatsApp} />)

const TIPOS = Object.keys(WIDGETS) as TipoWidget[]

describe('os sete widgets (CA4)', () => {
  it.each(TIPOS)('%s: cartão do Início, tipo, título, sem style nem HTML cru', (tipo) => {
    const widget = WIDGETS[tipo]
    const saida = html(widget, RESULTADOS[tipo])
    expect(saida).toContain(`data-board-widget="${widget.id}"`)
    expect(saida).toContain(`data-widget-tipo="${tipo}"`)
    expect(saida).toContain('data-widget-estado="ok"')
    expect(saida).toContain(`>${widget.titulo}<`)
    for (const classe of ['bg-bg-raised', 'border-line-strong', 'rounded-[var(--radius-panel)]']) expect(saida).toContain(classe)
    expect(saida).not.toMatch(/\sstyle=/)
    expect(saida).not.toContain('dangerouslySetInnerHTML')
  })

  it('o número em 20/26 peso 700 tabular, em --rec com tom alerta, e o apoio', () => {
    const saida = html(WIDGETS.numero, RESULTADOS.numero)
    const valor = /<p data-widget-valor="" class="([^"]+)">5<\/p>/.exec(saida)?.[1] ?? ''
    expect(valor.split(' ')).toEqual(expect.arrayContaining(['text-20', 'font-bold', 'tabular', 'text-rec']))
    expect(saida).toContain('a mais antiga há 6 dias')
  })

  it('a rosca pinta a fatia "Urgente" com a cor 2, mostra o total e a legenda', () => {
    const saida = html(WIDGETS.rosca, RESULTADOS.rosca)
    expect(saida).toMatch(/data-board-fatia="urgente" d="[^"]+" class="fill-chart-2"/)
    expect(saida).toContain('bg-chart-2')
    expect(saida).toContain('>27<')
    expect(saida).toContain('não lidas')
    expect(saida).toContain('44%')
    expect(saida).toContain('aria-label="Urgente 6, Profissional 12, Pessoal 5, Pendente 4"')
  })

  it('a barra mostra o total com o rótulo e larguras de 5 em 5; a lista e a linha', () => {
    const barra = html(WIDGETS.barra, RESULTADOS.barra)
    expect(barra).toContain('20 oportunidades')
    expect(barra).toContain('width="65"')
    expect(html(WIDGETS.lista, RESULTADOS.lista)).toContain('>6<')
    const linha = html(WIDGETS.linha, RESULTADOS.linha)
    expect(linha).toContain('<polyline')
    expect(linha).toContain('stroke-accent')
    expect(linha.match(/fill-text-faint text-11/g)).toHaveLength(6)
  })

  it('o texto preserva as quebras e diz quando foi escrito', () => {
    const saida = html(WIDGETS.texto, RESULTADOS.texto)
    expect(saida).toContain('whitespace-pre-wrap')
    expect(saida).toContain('Primeira linha\nSegunda linha')
    expect(saida).toContain('Escrito em 30/11')
  })
})

describe('ajustes visuais da revisão', () => {
  it('a tabela não corta moeda nem duração e alinha o cabeçalho com a célula', () => {
    const widget: Widget = { ...WIDGETS.tabela, consulta: { dominio: 'funil', filtros: [] }, opcoes: { colunas: ['oportunidade', 'valor', 'diasNaEtapa'] } }
    const saida = html(widget, {
      tipo: 'linhas',
      colunas: [
        { campo: 'oportunidade', rotulo: 'Oportunidade', tipo: 'texto' },
        { campo: 'valor', rotulo: 'Valor', tipo: 'moeda' },
        { campo: 'duracao', rotulo: 'Duração', tipo: 'duracao' },
      ],
      linhas: [{ id: 'a', celulas: ['Portal do cliente', 45000, 68] }],
      total: 1,
    })
    for (const valor of ['R$ 45.000', '1 h 08 min']) {
      const classe = new RegExp(`<td class="([^"]+)">${valor.replace('$', '\\$')}</td>`).exec(saida)?.[1] ?? ''
      expect(classe.split(' '), valor).toEqual(expect.arrayContaining(['whitespace-nowrap', 'text-right', 'tabular', 'pl-3']))
      expect(classe, valor).not.toMatch(/text-ellipsis|truncate|overflow-hidden/)
    }
    const cabecalhos = [...saida.matchAll(/<th scope="col" class="([^"]+)">/g)].map((m) => m[1] ?? '')
    expect(cabecalhos.map((c) => c.split(' ').includes('pl-3'))).toEqual([false, true, true])
    expect(cabecalhos[1]).toContain('w-24')
  })

  it('a rosca desenha no tamanho do viewBox, para o total sair em 20/26', () => {
    expect(html(WIDGETS.rosca, RESULTADOS.rosca)).toContain('viewBox="0 0 136 136" class="block size-[136px] shrink-0"')
  })
})

describe('estados (CA5)', () => {
  it('inválido mostra o texto fixo e a mensagem', () => {
    const saida = html(WIDGETS.lista, { tipo: 'indisponivel', motivo: 'invalido', mensagem: 'O campo "xyz" não existe.' })
    expect(saida).toContain('data-widget-estado="invalido"')
    expect(saida).toContain('Este widget não pôde ser montado')
    expect(saida).toContain('O campo &quot;xyz&quot; não existe.')
  })

  it('desligado mostra "WhatsApp desligado" e o botão das Configurações', () => {
    const saida = html(WIDGETS.rosca, { tipo: 'indisponivel', motivo: 'desligado', mensagem: 'WhatsApp desligado' }, () => {})
    expect(saida).toContain('data-widget-estado="desligado"')
    expect(saida).toContain('WhatsApp desligado')
    expect(saida).toContain('Abrir Configurações')
  })

  it('carregando e vazio', () => {
    expect(html(WIDGETS.tabela, { tipo: 'indisponivel', motivo: 'carregando', mensagem: '' })).toContain('data-widget-estado="carregando"')
    const vazio = html(WIDGETS.lista, { tipo: 'linhas', colunas: [], linhas: [], total: 0 })
    expect(vazio).toContain('data-widget-estado="vazio"')
    expect(vazio).toContain('Nada por aqui.')
  })
})

describe('texto das células é só texto (CA6)', () => {
  it.each(['tabela', 'lista'] as const)('%s escapa HTML', (tipo) => {
    const saida = html(WIDGETS[tipo], RESULTADOS[tipo])
    expect(saida).toContain('&lt;img src=x onerror=alert(1)&gt;')
    expect(saida).not.toContain('<img')
  })
})

describe('grade (CA7)', () => {
  it('classes literais da posição', () => {
    expect(classesDaPosicao({ col: 7, row: 2, w: 5, h: 2 })).toBe('col-start-8 col-span-5 row-start-3 row-span-2')
    expect(classesDaPosicao({ col: 10, row: 1, w: 5, h: 1 })).toBe('col-start-1 col-span-12 row-start-2 row-span-1')
  })
})

// --- Contrato 190: os defeitos da auditoria dos prints ------------------------------------------------------------

const cabecalhosDe = (saida: string): { classe: string; texto: string }[] =>
  [...saida.matchAll(/<th scope="col" class="([^"]+)">([^<]*)<\/th>/g)].map((m) => ({ classe: m[1] ?? '', texto: m[2] ?? '' }))
const linhasDe = (saida: string): number => (saida.match(/data-board-linha=""/g) ?? []).length
const maisDe = (saida: string): string | null => /data-board-mais="(\d+)"[^>]*>\+(\d+)</.exec(saida)?.[2] ?? null

describe('tabela: cabeçalhos curtos e a coluna longa (CA1, CA2)', () => {
  const widget: Widget = { ...WIDGETS.tabela, pos: { col: 0, row: 1, w: 7, h: 3 }, opcoes: { colunas: ['conversa', 'de', 'texto', 'em'] } }
  // As colunas como o motor manda: o rótulo do catálogo, em minúscula.
  const resultado: ResultadoWidget = {
    tipo: 'linhas',
    colunas: [
      { campo: 'conversa', rotulo: 'conversa', tipo: 'texto' },
      { campo: 'de', rotulo: 'autor', tipo: 'texto' },
      { campo: 'texto', rotulo: 'texto', tipo: 'texto' },
      { campo: 'em', rotulo: 'hora', tipo: 'data' },
    ],
    linhas: [{ id: 'a', celulas: ['Ana Souza', 'Ana Souza', 'Consegue revisar o orçamento?', AS_1342] }],
    total: 1,
  }

  it('os quatro cabeçalhos do mockup 02', () => {
    expect(cabecalhosDe(html(widget, resultado)).map((c) => c.texto)).toEqual(['Conversa', 'De', 'Mensagem', 'Hora'])
  })

  it('sem rótulo curto no catálogo, o rótulo com a primeira letra maiúscula', () => {
    const funil: Widget = { ...WIDGETS.tabela, consulta: { dominio: 'funil', filtros: [] }, opcoes: { colunas: ['oportunidade', 'proximoPasso'] } }
    const saida = html(funil, {
      tipo: 'linhas',
      colunas: [
        { campo: 'oportunidade', rotulo: 'oportunidade', tipo: 'texto' },
        { campo: 'proximoPasso', rotulo: 'próximo passo', tipo: 'texto' },
      ],
      linhas: [{ id: 'a', celulas: ['Portal', 'Enviar proposta'] }],
      total: 1,
    })
    expect(cabecalhosDe(saida).map((c) => c.texto)).toEqual(['Oportunidade', 'Próximo passo'])
  })

  it('só "Mensagem" fica com o espaço que sobra; "Conversa" e "De" têm largura limitada', () => {
    const [conversa, de, mensagem, hora] = cabecalhosDe(html(widget, resultado)).map((c) => c.classe.split(' '))
    expect(conversa).toContain('w-[28%]')
    expect(de).toContain('w-[18%]')
    expect(mensagem?.some((c) => /^(max-)?w-/.test(c))).toBe(false)
    expect(hora).toContain('w-16')
    for (const classes of [conversa, de, mensagem]) expect(classes).toEqual(expect.arrayContaining(['overflow-hidden', 'text-ellipsis', 'whitespace-nowrap']))
  })

  it('sem coluna longa, as colunas de texto continuam sem largura fixa', () => {
    const funil: Widget = { ...WIDGETS.tabela, consulta: { dominio: 'funil', filtros: [] }, opcoes: { colunas: ['oportunidade', 'etapa'] } }
    const saida = html(funil, {
      tipo: 'linhas',
      colunas: [
        { campo: 'oportunidade', rotulo: 'oportunidade', tipo: 'texto' },
        { campo: 'etapa', rotulo: 'etapa', tipo: 'texto' },
      ],
      linhas: [{ id: 'a', celulas: ['Portal', 'Proposta'] }],
      total: 1,
    })
    for (const c of cabecalhosDe(saida)) expect(c.classe.split(' ').some((x) => /^w-/.test(x))).toBe(false)
  })
})

describe('nenhuma linha cortada no meio: o que não cabe vira "+N" (CA3)', () => {
  it('a conta: corpo de 68 numa linha da grade e de 204 em duas; o rodapé só quando sobra', () => {
    expect(alturaDoCorpo(1)).toBe(68)
    expect(alturaDoCorpo(2)).toBe(204)
    expect(alturaDoCorpo(3)).toBe(340)
    expect(linhasQueCabem(1, 28, 2)).toBe(2)
    expect(linhasQueCabem(1, 28, 3)).toBe(1)
    expect(linhasQueCabem(2, 44, 4)).toBe(4)
    expect(linhasQueCabem(2, 44, 5)).toBe(4)
    expect(linhasQueCabem(3, 28, 10, 21)).toBe(10)
  })

  const dez = Array.from({ length: 10 }, (_, i) => ({ id: `l${i}`, celulas: [`Conversa ${i}`, 'Texto', AS_1342] }))
  const lista = (h: number): Widget => ({ ...WIDGETS.lista, pos: { col: 0, row: 0, w: 6, h } })

  it('lista de uma linha (32) com 10 linhas: 1 e "+9" em h 1, 5 e "+5" em h 2', () => {
    const r: ResultadoWidget = { ...(RESULTADOS.lista as Extract<ResultadoWidget, { tipo: 'linhas' }>), linhas: dez, total: 10 }
    const h1 = html(lista(1), r)
    expect([linhasDe(h1), maisDe(h1)]).toEqual([1, '9'])
    const h2 = html(lista(2), r)
    expect([linhasDe(h2), maisDe(h2)]).toEqual([5, '5'])
    expect(h2).toContain('text-11 leading-4 text-text-muted')
  })

  it('lista de duas linhas (44, reuniões) com 5 em h 2: 4 e "+1"', () => {
    const widget: Widget = { ...lista(2), consulta: { dominio: 'reunioes', filtros: [] }, opcoes: { titulo: 'titulo', apoio: ['data', 'temResumo'], direita: 'duracao' } }
    const saida = html(widget, {
      tipo: 'linhas',
      colunas: [
        { campo: 'titulo', rotulo: 'título', tipo: 'texto' },
        { campo: 'data', rotulo: 'data', tipo: 'data' },
        { campo: 'temResumo', rotulo: 'tem resumo', tipo: 'booleano' },
        { campo: 'duracao', rotulo: 'duração', tipo: 'duracao' },
      ],
      linhas: Array.from({ length: 5 }, (_, i) => ({ id: `r${i}`, celulas: [`Reunião ${i}`, AS_1342, true, 52] })),
      total: 5,
    })
    expect([linhasDe(saida), maisDe(saida)]).toEqual([4, '1'])
  })

  it('tudo cabe: nenhum rodapé', () => {
    const saida = html(lista(2), RESULTADOS.lista)
    expect(linhasDe(saida)).toBe(2)
    expect(saida).not.toContain('data-board-mais')
  })

  it('barra com 8 categorias: 1 e "+7" em h 1, 6 e "+2" em h 2', () => {
    const oito: ResultadoWidget = {
      tipo: 'series',
      categorias: Array.from({ length: 8 }, (_, i) => ({ id: `c${i}`, rotulo: `Pessoa ${i}`, cor: null })),
      series: [{ nome: 'contagem', valores: [9, 8, 7, 6, 5, 4, 3, 2] }],
      total: 44,
      formato: 'numero',
    }
    const barras = (saida: string): number => (saida.match(/<li class="flex h-7/g) ?? []).length
    const h1 = html({ ...WIDGETS.barra, pos: { col: 0, row: 0, w: 6, h: 1 } }, oito)
    expect([barras(h1), maisDe(h1)]).toEqual([1, '7'])
    const h2 = html({ ...WIDGETS.barra, pos: { col: 0, row: 0, w: 6, h: 2 } }, oito)
    expect([barras(h2), maisDe(h2)]).toEqual([6, '2'])
  })

  it('tabela com 10 linhas em h 1: 1 e "+9"; em h 3, as 10', () => {
    const r: ResultadoWidget = { ...(RESULTADOS.tabela as Extract<ResultadoWidget, { tipo: 'linhas' }>), linhas: dez, total: 10 }
    const h1 = html({ ...WIDGETS.tabela, pos: { col: 0, row: 0, w: 7, h: 1 } }, r)
    expect([linhasDe(h1), maisDe(h1)]).toEqual([1, '9'])
    const h3 = html({ ...WIDGETS.tabela, pos: { col: 0, row: 0, w: 7, h: 3 } }, r)
    expect([linhasDe(h3), maisDe(h3)]).toEqual([10, null])
  })
})

describe('número: a contagem zerada não aparece (CA4)', () => {
  const paraHoje: Widget = {
    ...WIDGETS.numero,
    titulo: 'Para hoje',
    consulta: { dominio: 'tarefas', filtros: [] },
    opcoes: { apoio: { campo: 'importante', como: 'contagem-verdadeiro', rotulo: 'importante' } },
  }
  const com = (n: number): ResultadoWidget => ({ tipo: 'valor', valor: 3, formato: 'numero', apoio: { como: 'contagem-verdadeiro', valor: n, tipo: 'booleano', rotulo: 'importante' } })

  it('0 não diz "0 importante"; 1 diz "1 importante"', () => {
    const zero = html(paraHoje, com(0))
    expect(zero).not.toContain('importante')
    expect(zero).toContain('>3</p>')
    expect(html(paraHoje, com(1))).toContain('1 importante')
  })
})
