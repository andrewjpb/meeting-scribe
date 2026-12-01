// Contrato 181 (boards, CA3 a CA8): o motor de consulta com cada operador por tipo de campo (D12), as métricas e o
// apoio do número, os grupos de barra, rosca e linha, a lista com limite, ordem e janela, os resultados indisponíveis
// (R9, R19) e os dois boards de exemplo com uma fixture de todos os domínios. Mais as invariantes dos arquivos novos.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { ScheduledTask } from '../src/shared/automations'
import type { BoardMensagem, Consulta, DadosBoards, Filtro, OpcoesWidget, Resultado, ResultadoWidget, TipoWidget, Widget } from '../src/shared/boards'
import { BOARDS_EXEMPLOS } from '../src/shared/boards-exemplos'
import { executarConsulta } from '../src/shared/boards-query'
import type { EmailDashboardView } from '../src/shared/email-dashboard'
import type { FunilView, Oportunidade } from '../src/shared/funil'
import type { MeetingOverview } from '../src/shared/meetings-overview'
import type { Tarefa, TarefasView } from '../src/shared/tarefas'
import type { Etiqueta, TriagemStatus } from '../src/shared/triagem'
import type { WhatsAppChat, WhatsAppMessage } from '../src/shared/whatsapp'

const ROOT = join(import.meta.dirname, '..')
const NOW = Date.parse('2026-12-01T14:00:00-03:00')
const HOJE = '2026-12-01'
const SP = 'America/Sao_Paulo'
const MIN = 60_000
const HORA = 3_600_000
const DIA = 86_400_000

// --- Fixtures -------------------------------------------------------------------------------------------------------

const mensagem = (chatId: string, patch: Partial<WhatsAppMessage> = {}): WhatsAppMessage => ({
  id: `m-${chatId}`,
  chatId,
  author: 'Ana',
  fromMe: false,
  at: NOW - 5 * MIN,
  type: 'text',
  text: 'Oi',
  media: null,
  ...patch,
})

const conversa = (id: string, patch: Partial<WhatsAppChat> = {}, ultima: Partial<WhatsAppMessage> = {}): WhatsAppChat => ({
  id,
  name: id,
  kind: 'person',
  unread: 0,
  lastMessage: mensagem(id, ultima),
  ...patch,
})

const etiqueta = (patch: Partial<Etiqueta>): Etiqueta => ({
  urgente: false,
  ambito: null,
  ambitoFixo: false,
  urgenteFixo: false,
  origem: 'agente',
  lastMessageId: null,
  motivo: null,
  at: NOW,
  ...patch,
})

const msgBoard = (id: string, at: number, patch: Partial<BoardMensagem> = {}): BoardMensagem => ({
  id,
  chatId: 'c-1',
  chatName: 'Ana Souza',
  chatKind: 'person',
  author: 'Ana',
  fromMe: false,
  at,
  type: 'text',
  text: `mensagem ${id}`,
  ...patch,
})

const tarefa = (id: string, patch: Partial<Tarefa> = {}): Tarefa => ({
  id,
  titulo: `Tarefa ${id}`,
  detalhe: '',
  status: 'aberta',
  importante: false,
  prazo: null,
  lembreteEm: null,
  lembreteDisparadoEm: null,
  responsavel: { tipo: 'eu' },
  origem: { tipo: 'manual' },
  vinculos: { oportunidadeId: null, contatoIds: [], empresaId: null, meetingId: null, email: null, whatsappChatId: null },
  historico: [],
  criadaEm: NOW - DIA,
  atualizadaEm: NOW - DIA,
  feitaEm: null,
  ...patch,
})

const tarefasView = (tarefas: Tarefa[]): TarefasView => ({ tarefas, hoje: HOJE, nomes: { oportunidades: {}, contatos: {}, reunioes: {}, whatsapp: {} } })

const oportunidade = (id: string, etapaId: string, patch: Partial<Oportunidade> = {}): Oportunidade => ({
  id,
  titulo: `Oportunidade ${id}`,
  empresaId: null,
  contatoIds: [],
  etapaId,
  ordem: 0,
  valor: null,
  previsao: null,
  meetingIds: [],
  whatsappChatIds: [],
  emails: [],
  origem: 'manual',
  motivoPerda: null,
  criadoEm: NOW - 10 * DIA,
  atualizadoEm: NOW - DIA,
  movidoEm: NOW - DIA,
  fechadoEm: null,
  arquivado: false,
  ...patch,
})

const funilView = (oportunidades: Oportunidade[]): FunilView =>
  ({
    state: {
      version: 1,
      contatos: [],
      empresas: [],
      oportunidades,
      etapas: [
        { id: 'e-neg', nome: 'Negociação', tipo: 'aberta', ordem: 2 },
        { id: 'e-lead', nome: 'Lead', tipo: 'aberta', ordem: 0 },
        { id: 'e-prop', nome: 'Proposta', tipo: 'aberta', ordem: 1 },
        { id: 'e-perdido', nome: 'Perdido', tipo: 'perdido', ordem: 4 },
        { id: 'e-ganho', nome: 'Ganho', tipo: 'ganho', ordem: 3 },
      ],
      eventos: [],
      ignorados: [],
      ultimoAvisoEm: null,
    },
    ultimas: {},
    proximosPassos: {},
  }) as unknown as FunilView

const reuniao = (id: string, startedAt: string, pronto: boolean): MeetingOverview =>
  ({
    meeting: { id, title: `Reunião ${id}`, startedAt, durationMs: 30 * MIN, sources: { mic: true, system: true }, audioPath: null, transcriptPath: null },
    summary: pronto ? { overview: 'ok', tasks: 2, decisions: 0 } : null,
    summaryState: pronto ? 'ready' : 'none',
    notes: 0,
  }) as MeetingOverview

const triagemStatus: TriagemStatus = { ativo: true, motivo: null, agenteNome: 'Triador', tarefaId: 't', hoje: 38, teto: 300 }

const emailView: EmailDashboardView = {
  enabled: true,
  lastRun: null,
  analyzed: 2,
  running: false,
  accounts: [{ accountId: 'a-1', name: 'LAP', address: 'oi@lap.com', unread: 3, pending: 1, pop3: false }],
  attention: [{ accountId: 'a-1', messageKey: 'k-1', from: 'Diego', subject: 'Proposta', date: NOW - HORA, importance: 5, reason: 'Pede retorno', seen: false }],
  replies: [],
  moves: [],
}

const base = (extra: Partial<DadosBoards> = {}): DadosBoards => ({ now: NOW, hoje: HOJE, timeZone: SP, ...extra })
const comWa = (chats: WhatsAppChat[], etiquetas: Record<string, Etiqueta> = {}): DadosBoards => base({ whatsapp: { estado: 'ligado', chats, etiquetas } })

// --- Ajudas ---------------------------------------------------------------------------------------------------------

const widget = (tipo: TipoWidget, consulta: Consulta | null, opcoes?: OpcoesWidget, erro?: string): Pick<Widget, 'tipo' | 'consulta' | 'opcoes' | 'erro'> => ({
  tipo,
  consulta,
  ...(opcoes === undefined ? {} : { opcoes }),
  ...(erro === undefined ? {} : { erro }),
})

function como<T extends Resultado['tipo']>(r: ResultadoWidget, tipo: T): Extract<Resultado, { tipo: T }> {
  if (r.tipo !== tipo) throw new Error(`esperava ${tipo}, veio ${JSON.stringify(r)}`)
  return r as Extract<Resultado, { tipo: T }>
}

/** Os ids das linhas que passam nos filtros, pela tabela (até 50). */
function ids(dados: DadosBoards, consulta: Omit<Consulta, 'limite'>, coluna: string): string[] {
  const r = como(executarConsulta(widget('tabela', { ...consulta, limite: 50 }, { colunas: [coluna] }), dados), 'linhas')
  return r.linhas.map((l) => l.id).sort()
}

const valor = (dados: DadosBoards, consulta: Consulta, opcoes?: OpcoesWidget) => como(executarConsulta(widget('numero', consulta, opcoes), dados), 'valor')
const series = (tipo: 'barra' | 'rosca' | 'linha', dados: DadosBoards, consulta: Consulta) => como(executarConsulta(widget(tipo, consulta, {}), dados), 'series')

// --- CA3 -------------------------------------------------------------------------------------------------------------

describe('filtros por operador e tipo (CA3, D12)', () => {
  const chats = [
    conversa('ana', { name: 'Ana Souza', unread: 3, phone: '+55 11 90000-0001' }, { text: 'Mandei o Orçamento revisado' }),
    conversa('bruno', { name: 'Bruno', unread: 0, phone: '' }, { text: 'Fechado' }),
    conversa('grupo@g.us', { name: 'Equipe', kind: 'group', unread: 5 }, { text: 'Reunião amanhã' }),
  ]
  const dados = comWa(chats, { ana: etiqueta({ urgente: true }) })
  const wa = (filtros: Filtro[]) => ids(dados, { dominio: 'whatsapp', filtros }, 'nome')

  it('texto: igual e em sem caixa nem acento, contem por pedaço, diferente', () => {
    expect(wa([{ campo: 'nome', op: 'igual', valor: 'ANA SOUZA' }])).toEqual(['ana'])
    expect(wa([{ campo: 'nome', op: 'diferente', valor: 'ana souza' }])).toEqual(['bruno', 'grupo@g.us'])
    expect(wa([{ campo: 'ultimaMensagem', op: 'contem', valor: 'orcamento' }])).toEqual(['ana'])
    expect(wa([{ campo: 'ultimaMensagem', op: 'contem', valor: 'reuniao' }])).toEqual(['grupo@g.us'])
    expect(wa([{ campo: 'nome', op: 'em', valor: ['bruno', 'EQUIPE', 'outro'] }])).toEqual(['bruno', 'grupo@g.us'])
  })

  it('vazio pega null e texto vazio; nao-vazio o resto; null não passa em igual e passa em diferente', () => {
    expect(wa([{ campo: 'telefone', op: 'vazio' }])).toEqual(['bruno', 'grupo@g.us'])
    expect(wa([{ campo: 'telefone', op: 'nao-vazio' }])).toEqual(['ana'])
    expect(wa([{ campo: 'telefone', op: 'igual', valor: '+55 11 90000-0001' }])).toEqual(['ana'])
    expect(wa([{ campo: 'telefone', op: 'diferente', valor: '+55 11 90000-0001' }])).toEqual(['bruno', 'grupo@g.us'])
  })

  it('enum e booleano: igual, diferente e em', () => {
    expect(wa([{ campo: 'tipo', op: 'igual', valor: 'grupo' }])).toEqual(['grupo@g.us'])
    expect(wa([{ campo: 'tipo', op: 'diferente', valor: 'grupo' }])).toEqual(['ana', 'bruno'])
    expect(wa([{ campo: 'etiqueta', op: 'em', valor: ['urgente', 'sem-etiqueta'] }])).toEqual(['ana'])
    expect(wa([{ campo: 'urgente', op: 'igual', valor: true }])).toEqual(['ana'])
    expect(wa([{ campo: 'urgente', op: 'diferente', valor: true }])).toEqual(['bruno', 'grupo@g.us'])
  })

  it('número: maior e menor estritos; filtros combinam com E', () => {
    expect(wa([{ campo: 'naoLidas', op: 'maior', valor: 0 }])).toEqual(['ana', 'grupo@g.us'])
    expect(wa([{ campo: 'naoLidas', op: 'menor', valor: 3 }])).toEqual(['bruno'])
    expect(wa([{ campo: 'naoLidas', op: 'igual', valor: 5 }])).toEqual(['grupo@g.us'])
    expect(
      wa([
        { campo: 'naoLidas', op: 'maior', valor: 0 },
        { campo: 'tipo', op: 'igual', valor: 'contato' },
      ]),
    ).toEqual(['ana'])
  })

  it("dia com 'hoje': igual, maior, menor; prazo nulo fica fora deles e entra no vazio", () => {
    const d = base({
      tarefas: tarefasView([tarefa('ontem', { prazo: '2026-11-30' }), tarefa('hoje', { prazo: HOJE }), tarefa('amanha', { prazo: '2026-12-02' }), tarefa('sem', { prazo: null })]),
    })
    const t = (filtros: Filtro[]) => ids(d, { dominio: 'tarefas', filtros }, 'titulo')
    expect(t([{ campo: 'prazo', op: 'igual', valor: 'hoje' }])).toEqual(['hoje'])
    expect(t([{ campo: 'prazo', op: 'maior', valor: 'hoje' }])).toEqual(['amanha'])
    expect(t([{ campo: 'prazo', op: 'menor', valor: 'hoje' }])).toEqual(['ontem'])
    expect(t([{ campo: 'prazo', op: 'diferente', valor: 'hoje' }])).toEqual(['amanha', 'ontem', 'sem'])
    expect(t([{ campo: 'prazo', op: 'vazio' }])).toEqual(['sem'])
  })

  it("data com '2026-11-30': maior é a partir do início do dia no fuso e menor é antes dele (borda às 00:00)", () => {
    const meiaNoite = Date.parse('2026-11-30T00:00:00-03:00')
    const d = base({
      tarefas: tarefasView([tarefa('borda', { criadaEm: meiaNoite }), tarefa('antes', { criadaEm: meiaNoite - 1 }), tarefa('hoje', { criadaEm: NOW - HORA })]),
    })
    const t = (filtros: Filtro[]) => ids(d, { dominio: 'tarefas', filtros }, 'titulo')
    expect(t([{ campo: 'criadaEm', op: 'maior', valor: '2026-11-30' }])).toEqual(['borda', 'hoje'])
    expect(t([{ campo: 'criadaEm', op: 'menor', valor: '2026-11-30' }])).toEqual(['antes'])
    expect(t([{ campo: 'criadaEm', op: 'maior', valor: 'hoje' }])).toEqual(['hoje'])
    expect(t([{ campo: 'feitaEm', op: 'vazio' }])).toEqual(['antes', 'borda', 'hoje'])
    expect(t([{ campo: 'feitaEm', op: 'nao-vazio' }])).toEqual([])
  })
})

// --- CA4 -------------------------------------------------------------------------------------------------------------

describe('widget número (CA4)', () => {
  const chats = [
    conversa('a', { unread: 6 }, { at: NOW - 10 * MIN }),
    conversa('b', { unread: 2 }, { at: NOW - 50 * MIN }),
    conversa('c', { unread: 4 }, { at: NOW - 3 * HORA }),
    conversa('d', { unread: 0 }, { at: NOW - 2 * DIA }),
  ]
  const dados = comWa(chats)

  it('contagem, soma de não lidas e a variação da última hora', () => {
    expect(valor(dados, { dominio: 'whatsapp', filtros: [], metrica: 'contagem' })).toEqual({ tipo: 'valor', valor: 4, formato: 'numero' })
    expect(valor(dados, { dominio: 'whatsapp', filtros: [] })).toMatchObject({ valor: 4, formato: 'numero' })
    expect(valor(dados, { dominio: 'whatsapp', filtros: [], metrica: 'soma', campo: 'naoLidas' }, { variacaoHoras: 1 })).toEqual({
      tipo: 'valor',
      valor: 12,
      formato: 'numero',
      variacao: 8,
    })
  })

  it('soma e média ignoram null; média com 1 casa e de nada é null', () => {
    const d = base({
      funil: funilView([oportunidade('o-1', 'e-lead', { valor: 100_000 }), oportunidade('o-2', 'e-lead', { valor: 50_000 }), oportunidade('o-3', 'e-lead', { valor: 20_000 }), oportunidade('o-4', 'e-prop')]),
    })
    expect(valor(d, { dominio: 'funil', filtros: [], metrica: 'soma', campo: 'valor' })).toMatchObject({ valor: 1700, formato: 'moeda' })
    expect(valor(d, { dominio: 'funil', filtros: [], metrica: 'media', campo: 'valor' })).toMatchObject({ valor: 566.7, formato: 'moeda' })
    expect(valor(d, { dominio: 'funil', filtros: [{ campo: 'etapa', op: 'igual', valor: 'Proposta' }], metrica: 'media', campo: 'valor' }).valor).toBeNull()
    expect(valor(d, { dominio: 'funil', filtros: [{ campo: 'etapa', op: 'igual', valor: 'Proposta' }], metrica: 'soma', campo: 'valor' }).valor).toBe(0)
  })

  it("campo sem métrica: o valor do primeiro registro, com o rótulo do enum ('Ligada') e o apoio de valor", () => {
    const d = base({ triagem: { status: triagemStatus } })
    expect(valor(d, { dominio: 'triagem', filtros: [], campo: 'estado' }, { apoio: { campo: 'execucoes', como: 'valor', rotulo: '' } })).toEqual({
      tipo: 'valor',
      valor: 'Ligada',
      formato: 'enum',
      apoio: { como: 'valor', valor: '38 de 300 hoje', tipo: 'texto', rotulo: '' },
    })
  })

  it('apoio mais-antigo e mais-recente do prazo, soma e contagem-verdadeiro de importante', () => {
    const d = base({
      tarefas: tarefasView([
        tarefa('1', { prazo: '2026-11-20', importante: true }),
        tarefa('2', { prazo: '2026-11-28' }),
        tarefa('3', { prazo: null, importante: true }),
        tarefa('4', { prazo: '2026-11-25', importante: true }),
      ]),
    })
    const c: Consulta = { dominio: 'tarefas', filtros: [], metrica: 'contagem' }
    expect(valor(d, c, { apoio: { campo: 'prazo', como: 'mais-antigo', rotulo: 'a mais antiga' } }).apoio).toEqual({ como: 'mais-antigo', valor: '2026-11-20', tipo: 'dia', rotulo: 'a mais antiga' })
    expect(valor(d, c, { apoio: { campo: 'prazo', como: 'mais-recente', rotulo: 'r' } }).apoio?.valor).toBe('2026-11-28')
    expect(valor(d, c, { apoio: { campo: 'importante', como: 'contagem-verdadeiro', rotulo: 'importante' } }).apoio).toEqual({
      como: 'contagem-verdadeiro',
      valor: 3,
      tipo: 'numero',
      rotulo: 'importante',
    })
    expect(valor(comWa(chats), { dominio: 'whatsapp', filtros: [] }, { apoio: { campo: 'naoLidas', como: 'soma', rotulo: 's' } }).apoio?.valor).toBe(12)
  })
})

// --- CA5 -------------------------------------------------------------------------------------------------------------

describe('barra, rosca e linha (CA5)', () => {
  it('barra por etapa mostra a etapa sem oportunidade com zero, na ordem das etapas', () => {
    const d = base({ funil: funilView([oportunidade('o-1', 'e-neg'), oportunidade('o-2', 'e-lead'), oportunidade('o-3', 'e-lead')]) })
    const r = series('barra', d, { dominio: 'funil', filtros: [], agrupar: 'etapa', metrica: 'contagem' })
    expect(r.categorias.map((c) => c.rotulo)).toEqual(['Lead', 'Proposta', 'Negociação', 'Ganho', 'Perdido'])
    expect(r.series).toEqual([{ nome: 'contagem', valores: [2, 0, 1, 0, 0] }])
    expect(r.total).toBe(3)
    expect(r.formato).toBe('numero')
  })

  it('os zeros da ordem própria respeitam os filtros sobre os atributos do grupo', () => {
    const d = base({ funil: funilView([oportunidade('o-1', 'e-neg'), oportunidade('o-2', 'e-lead')]) })
    const abertas = series('barra', d, { dominio: 'funil', filtros: [{ campo: 'tipoEtapa', op: 'igual', valor: 'aberta' }], agrupar: 'etapa' })
    expect(abertas.categorias.map((c) => c.rotulo)).toEqual(['Lead', 'Proposta', 'Negociação'])
    expect(abertas.series[0]?.valores).toEqual([1, 0, 1])
    const fechadas = series('barra', d, { dominio: 'funil', filtros: [{ campo: 'tipoEtapa', op: 'diferente', valor: 'aberta' }], agrupar: 'etapa' })
    expect(fechadas.categorias.map((c) => c.rotulo)).toEqual(['Ganho', 'Perdido'])
    const chats = [conversa('u', { unread: 4 })]
    const wa = series('barra', comWa(chats, { u: etiqueta({ urgente: true }) }), { dominio: 'whatsapp', filtros: [{ campo: 'etiqueta', op: 'em', valor: ['urgente', 'pendente'] }], agrupar: 'etiqueta' })
    expect(wa.categorias.map((c) => c.id)).toEqual(['urgente', 'pendente'])
    expect(wa.series[0]?.valores).toEqual([1, 0])
  })

  it('com ordenar, a série segue a direção pedida: pelo valor ou pelo próprio campo agrupado', () => {
    const d = base({ funil: funilView([oportunidade('o-1', 'e-neg'), oportunidade('o-2', 'e-lead'), oportunidade('o-3', 'e-lead'), oportunidade('o-4', 'e-prop'), oportunidade('o-5', 'e-prop'), oportunidade('o-6', 'e-prop')]) })
    const por = (campo: string, direcao: 'asc' | 'desc') =>
      series('barra', d, { dominio: 'funil', filtros: [], agrupar: 'etapa', ordenar: { campo, direcao } }).categorias.map((c) => c.rotulo)
    expect(por('diasNaEtapa', 'desc')).toEqual(['Proposta', 'Lead', 'Negociação'])
    expect(por('diasNaEtapa', 'asc')).toEqual(['Negociação', 'Lead', 'Proposta'])
    expect(por('etapa', 'asc')).toEqual(['Lead', 'Negociação', 'Proposta'])
    expect(por('etapa', 'desc')).toEqual(['Proposta', 'Negociação', 'Lead'])
  })

  it('rosca com 8 grupos: as 5 maiores e "Outros" com a soma do resto', () => {
    const nomes = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']
    const tarefas = nomes.flatMap((nome, i) => Array.from({ length: 8 - i }, (_, j) => tarefa(`${nome}${j}`, { responsavel: { tipo: 'nome', nome } })))
    const r = series('rosca', base({ tarefas: tarefasView(tarefas) }), { dominio: 'tarefas', filtros: [], agrupar: 'responsavel' })
    expect(r.categorias.map((c) => c.rotulo)).toEqual(['A', 'B', 'C', 'D', 'E', 'Outros'])
    expect(r.series[0]?.valores).toEqual([8, 7, 6, 5, 4, 6])
    expect(r.total).toBe(36)
  })

  it('rosca por etiqueta: sem fatias zero e com a cor do enum (urgente = 2)', () => {
    const chats = [conversa('u', { unread: 4 }), conversa('p', { unread: 2 }), conversa('s', { unread: 0 }, { fromMe: true })]
    const d = comWa(chats, { u: etiqueta({ urgente: true }), p: etiqueta({ ambito: 'profissional' }) })
    const r = series('rosca', d, { dominio: 'whatsapp', filtros: [], agrupar: 'etiqueta', metrica: 'soma', campo: 'naoLidas' })
    expect(r.categorias).toEqual([
      { id: 'urgente', rotulo: 'Urgente', cor: 2 },
      { id: 'profissional', rotulo: 'Profissional', cor: 1 },
    ])
    expect(r.series[0]?.valores).toEqual([4, 2])
    expect(r.total).toBe(6)
  })

  it('linha com janela de 7 dias: um ponto por dia, de 25/11 a 01/12, zero onde não há', () => {
    const d = base({
      tarefas: tarefasView([
        tarefa('1', { criadaEm: NOW - HORA }),
        tarefa('2', { criadaEm: NOW - 2 * HORA }),
        tarefa('3', { criadaEm: Date.parse('2026-11-27T09:00:00-03:00') }),
        tarefa('4', { criadaEm: Date.parse('2026-11-20T09:00:00-03:00') }),
      ]),
    })
    const r = series('linha', d, { dominio: 'tarefas', filtros: [], agrupar: 'criadaEm', janela: { dias: 7 } })
    expect(r.categorias.map((c) => c.id)).toEqual(['2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01'])
    expect(r.categorias[0]?.rotulo).toBe('25/11')
    expect(r.series[0]?.valores).toEqual([0, 0, 1, 0, 0, 0, 2])
  })

  it('agrupar booleano usa os rótulos do catálogo ("resumo pronto"/"sem resumo")', () => {
    const d = base({ reunioes: { lista: [reuniao('1', '2026-11-30T10:00:00-03:00', true), reuniao('2', '2026-11-29T10:00:00-03:00', false), reuniao('3', '2026-11-28T10:00:00-03:00', true)], tarefas: [] } })
    const r = series('barra', d, { dominio: 'reunioes', filtros: [], agrupar: 'temResumo' })
    expect(r.categorias.map((c) => c.rotulo)).toEqual(['resumo pronto', 'sem resumo'])
    expect(r.series[0]?.valores).toEqual([2, 1])
  })

  it('valor nulo no agrupar vira "Sem <rótulo>"', () => {
    const d = base({ tarefas: tarefasView([tarefa('1', { prazo: '2026-12-02' }), tarefa('2'), tarefa('3')]) })
    const r = series('barra', d, { dominio: 'tarefas', filtros: [], agrupar: 'prazo' })
    expect(r.categorias.map((c) => c.rotulo)).toEqual(['Sem prazo', '02/12'])
  })
})

// --- CA6 -------------------------------------------------------------------------------------------------------------

describe('lista: limite, ordem e janela (CA6)', () => {
  const chats = Array.from({ length: 15 }, (_, i) => conversa(`c${String(i).padStart(2, '0')}`, {}, { at: NOW - i * MIN }))
  const lista = (consulta: Partial<Consulta>, dados: DadosBoards = comWa(chats)) =>
    como(executarConsulta(widget('lista', { dominio: 'whatsapp', filtros: [], ...consulta }, { titulo: 'nome', apoio: ['ultimaMensagem'], direita: 'ultimaEm' }), dados), 'linhas')

  it('15 linhas sem limite dão 10 e total 15; limite 3 dá 3', () => {
    const r = lista({})
    expect(r.linhas).toHaveLength(10)
    expect(r.total).toBe(15)
    expect(r.colunas.map((c) => [c.campo, c.tipo])).toEqual([
      ['nome', 'texto'],
      ['ultimaMensagem', 'texto'],
      ['ultimaEm', 'data'],
    ])
    expect(r.linhas[0]).toEqual({ id: 'c00', celulas: ['c00', 'Oi', NOW] })
    expect(lista({ limite: 3 }).linhas).toHaveLength(3)
  })

  it('ordenar por ultimaEm desc põe o null por último; asc também', () => {
    const d = comWa([conversa('sem', { lastMessage: null }), conversa('velha', {}, { at: NOW - DIA }), conversa('nova', {}, { at: NOW })])
    expect(lista({ ordenar: { campo: 'ultimaEm', direcao: 'desc' } }, d).linhas.map((l) => l.id)).toEqual(['nova', 'velha', 'sem'])
    expect(lista({ ordenar: { campo: 'ultimaEm', direcao: 'asc' } }, d).linhas.map((l) => l.id)).toEqual(['velha', 'nova', 'sem'])
    // Sem ordenar, pelo campo de tempo desc.
    expect(lista({}, d).linhas.map((l) => l.id)).toEqual(['nova', 'velha', 'sem'])
  })

  it('janela de 1 dia em whatsapp-mensagens tira a mensagem de 2 dias atrás', () => {
    const d = base({ whatsappMensagens: { estado: 'ligado', mensagens: [msgBoard('agora', NOW - MIN), msgBoard('velha', NOW - 2 * DIA), msgBoard('ontem', NOW - 20 * HORA)] } })
    const r = como(
      executarConsulta(widget('tabela', { dominio: 'whatsapp-mensagens', filtros: [], janela: { dias: 1 } }, { colunas: ['conversa', 'texto', 'em'] }), d),
      'linhas',
    )
    expect(r.linhas.map((l) => l.id)).toEqual(['agora', 'ontem'])
    expect(r.total).toBe(2)
  })
})

// --- CA7 -------------------------------------------------------------------------------------------------------------

describe('resultados indisponíveis (CA7, R9, R19)', () => {
  it("widget com erro gravado devolve invalido com a mensagem, mesmo com a consulta crua malformada", () => {
    expect(executarConsulta(widget('numero', { dominio: 'whatsapp', filtros: [] }, undefined, 'x'), comWa([]))).toEqual({ tipo: 'indisponivel', motivo: 'invalido', mensagem: 'x' })
    const crua = { dominio: 'whatsapp', filtros: [null], ordenar: null } as unknown as Consulta
    expect(() => executarConsulta(widget('lista', crua, undefined, 'formato antigo'), comWa([]))).not.toThrow()
    expect(executarConsulta(widget('lista', crua, undefined, 'formato antigo'), comWa([]))).toEqual({ tipo: 'indisponivel', motivo: 'invalido', mensagem: 'formato antigo' })
  })

  it('consulta crua malformada sem erro também não lança', () => {
    const crua = { dominio: 'whatsapp', filtros: [null], ordenar: null } as unknown as Consulta
    const r = executarConsulta(widget('lista', crua, { titulo: 'nome' }), comWa([]))
    expect(r).toMatchObject({ tipo: 'indisponivel', motivo: 'invalido' })
  })

  it("campo inexistente ('cor') devolve invalido com o campo na mensagem, sem lançar", () => {
    const r = executarConsulta(widget('numero', { dominio: 'whatsapp', filtros: [{ campo: 'cor', op: 'igual', valor: 'azul' }] }), comWa([]))
    expect(r).toMatchObject({ tipo: 'indisponivel', motivo: 'invalido' })
    expect(r.tipo === 'indisponivel' && r.mensagem).toContain('cor')
  })

  it('WhatsApp desligado e domínio ausente', () => {
    const desligado = base({ whatsapp: { estado: 'desligado', chats: [], etiquetas: {} } })
    expect(executarConsulta(widget('numero', { dominio: 'whatsapp', filtros: [] }), desligado)).toEqual({ tipo: 'indisponivel', motivo: 'desligado', mensagem: 'WhatsApp desligado' })
    expect(executarConsulta(widget('numero', { dominio: 'tarefas', filtros: [] }), base())).toMatchObject({ tipo: 'indisponivel', motivo: 'carregando' })
    expect(executarConsulta(widget('numero', { dominio: 'triagem', filtros: [], campo: 'estado' }), base({ triagem: { status: null } }))).toMatchObject({ motivo: 'carregando' })
  })

  it('o widget de texto não usa dados', () => {
    expect(executarConsulta(widget('texto', null, { texto: 'Nota', escritoEm: NOW }), base())).toEqual({ tipo: 'linhas', colunas: [], linhas: [], total: 0 })
  })
})

// --- CA8 -------------------------------------------------------------------------------------------------------------

describe('os boards de exemplo com todos os domínios (CA8, R6)', () => {
  const chats = [
    conversa('u', { unread: 4 }, { text: 'Preciso disso hoje' }),
    conversa('p', { unread: 2 }),
    conversa('pend', { unread: 1 }),
    conversa('lida', { unread: 0 }, { fromMe: true }),
    conversa('g@g.us', { kind: 'group', unread: 3 }),
  ]
  const automacao = { id: 'a', name: 'Resumo', enabled: true, autoPaused: false, reminder: null, lastRunAt: null, nextRunAt: null, lastStatus: null, consecutiveFailures: 0 } as unknown as ScheduledTask
  const dados: DadosBoards = base({
    whatsapp: { estado: 'ligado', chats, etiquetas: { u: etiqueta({ urgente: true }), p: etiqueta({ ambito: 'profissional' }), 'g@g.us': etiqueta({ ambito: 'pessoal' }) } },
    whatsappMensagens: { estado: 'ligado', mensagens: [msgBoard('1', NOW - MIN), msgBoard('2', NOW - HORA, { fromMe: true, type: 'image', text: '' })] },
    triagem: { status: triagemStatus },
    email: emailView,
    tarefas: tarefasView([tarefa('v', { prazo: '2026-11-28', importante: true }), tarefa('h', { prazo: HOJE }), tarefa('f', { status: 'feita', prazo: '2026-11-20' })]),
    funil: funilView([oportunidade('o-1', 'e-lead'), oportunidade('o-2', 'e-prop', { valor: 10_000 })]),
    reunioes: { lista: [reuniao('r', '2026-11-30T10:00:00-03:00', true)], tarefas: [] },
    automacoes: { tasks: [automacao], status: { paused: false, pauseReason: null, runsToday: 0, dailyLimit: 50, running: [], next: [] } },
    notificacoes: [{ kind: 'whatsapp', chatId: 'u', nome: 'u', previa: 'Oi', at: NOW, naoLidas: 4, urgente: true }],
  })

  it('cada widget dos dois exemplos tem resultado', () => {
    for (const exemplo of BOARDS_EXEMPLOS) {
      for (const w of exemplo.input.widgets) {
        const r = executarConsulta(w, dados)
        expect(r.tipo, `${exemplo.nome} · ${w.titulo}: ${JSON.stringify(r)}`).not.toBe('indisponivel')
      }
    }
  })

  it('"Por etiqueta" soma o mesmo total de "Não lidas"', () => {
    const widgets = BOARDS_EXEMPLOS.find((e) => e.chave === 'whatsapp')?.input.widgets ?? []
    const naoLidas = widgets.find((w) => w.titulo === 'Não lidas')
    const porEtiqueta = widgets.find((w) => w.titulo === 'Por etiqueta')
    if (!naoLidas || !porEtiqueta) throw new Error('exemplo sem os widgets')
    const total = como(executarConsulta(naoLidas, dados), 'valor').valor
    expect(total).toBe(10)
    expect(como(executarConsulta(porEtiqueta, dados), 'series').total).toBe(total)
  })

  it('"Funil por etapa" mostra só as etapas abertas, como no mockup 03', () => {
    const w = BOARDS_EXEMPLOS.find((e) => e.chave === 'semana')?.input.widgets.find((x) => x.titulo === 'Funil por etapa')
    if (!w) throw new Error('exemplo sem o widget')
    const r = como(executarConsulta(w, dados), 'series')
    expect(r.categorias.map((c) => c.rotulo)).toEqual(['Lead', 'Proposta', 'Negociação'])
    expect(r.series[0]?.valores).toEqual([1, 1, 0])
  })

  it('"Vencidas" e "Para hoje" contam pelo dia de hoje dos dados', () => {
    const widgets = BOARDS_EXEMPLOS.find((e) => e.chave === 'semana')?.input.widgets ?? []
    const r = (titulo: string) => {
      const w = widgets.find((x) => x.titulo === titulo)
      if (!w) throw new Error(titulo)
      return como(executarConsulta(w, dados), 'valor')
    }
    expect(r('Vencidas')).toMatchObject({ valor: 1, apoio: { valor: '2026-11-28' } })
    expect(r('Para hoje')).toMatchObject({ valor: 1, apoio: { valor: 0 } })
  })
})

// --- Invariantes ----------------------------------------------------------------------------------------------------

describe('invariantes dos arquivos novos', () => {
  for (const arquivo of ['src/shared/boards-linhas.ts', 'src/shared/boards-query.ts']) {
    it(`${arquivo} é puro`, () => {
      const texto = readFileSync(join(ROOT, arquivo), 'utf8')
      const imports = [...texto.matchAll(/from '([^']+)'/g)].map((m) => m[1] ?? '')
      expect(imports.filter((i) => i === 'zod' || i.startsWith('node:') || i === 'electron' || i.includes('/main/') || i.includes('/renderer/'))).toEqual([])
      expect(imports.every((i) => i.startsWith('./'))).toBe(true)
      expect(texto).not.toMatch(/Date\.now\(\)|Math\.random\(\)|new Date\(\)/)
    })
  }
})

describe('total do widget linha (correção pontual após a revisão do 181)', () => {
  it('é a soma dos pontos mostrados, sem o dia anterior ao primeiro ponto que a janela de horas alcança', () => {
    // NOW é 01/12 às 14:00; a janela de 7 dias começa em 24/11 às 14:00, mas os pontos vão de 25/11 a 01/12.
    const d = base({
      tarefas: tarefasView([
        tarefa('1', { criadaEm: Date.parse('2026-11-24T20:00:00-03:00') }),
        tarefa('2', { criadaEm: NOW - HORA }),
      ]),
    })
    const r = series('linha', d, { dominio: 'tarefas', filtros: [], agrupar: 'criadaEm', janela: { dias: 7 } })
    expect(r.series[0]?.valores).toEqual([0, 0, 0, 0, 0, 0, 1])
    expect(r.total).toBe(1)
  })
})
