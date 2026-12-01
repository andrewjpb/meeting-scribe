// Contrato 181 (boards, CA1 e CA2): as views de cada domínio viradas em linhas do catálogo, com a etiqueta da conversa
// e os derivados (vencida, dias na etapa, tarefas abertas da reunião), o e-mail sem repetir e os lembretes fora.
import { describe, expect, it } from 'vitest'
import type { ScheduledTask } from '../src/shared/automations'
import type { DadosBoards } from '../src/shared/boards'
import { linhasDoDominio, type Linha } from '../src/shared/boards-linhas'
import type { EmailDashboardAttentionRow, EmailDashboardView } from '../src/shared/email-dashboard'
import type { FunilView, Oportunidade } from '../src/shared/funil'
import type { MeetingOverview } from '../src/shared/meetings-overview'
import type { Tarefa } from '../src/shared/tarefas'
import type { Etiqueta } from '../src/shared/triagem'
import type { WhatsAppChat, WhatsAppMessage } from '../src/shared/whatsapp'

const NOW = Date.parse('2026-12-01T14:00:00-03:00')
const HOJE = '2026-12-01'
const SP = 'America/Sao_Paulo'
const MIN = 60_000
const DIA = 86_400_000

const base = (extra: Partial<DadosBoards> = {}): DadosBoards => ({ now: NOW, hoje: HOJE, timeZone: SP, ...extra })

const mensagem = (patch: Partial<WhatsAppMessage> = {}): WhatsAppMessage => ({
  id: 'm-1',
  chatId: 'c-1',
  author: 'Ana',
  fromMe: false,
  at: NOW - 5 * MIN,
  type: 'text',
  text: 'Oi',
  media: null,
  ...patch,
})

const conversa = (id: string, patch: Partial<WhatsAppChat> = {}): WhatsAppChat => ({
  id,
  name: id,
  kind: 'person',
  unread: 0,
  lastMessage: mensagem({ chatId: id }),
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

const oportunidade = (id: string, patch: Partial<Oportunidade> = {}): Oportunidade => ({
  id,
  titulo: `Oportunidade ${id}`,
  empresaId: null,
  contatoIds: [],
  etapaId: 'e-1',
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
      contatos: [{ id: 'ct-1', nome: 'Carla' }],
      empresas: [{ id: 'em-1', nome: 'Acme' }],
      oportunidades,
      etapas: [
        { id: 'e-2', nome: 'Proposta', tipo: 'aberta', ordem: 1 },
        { id: 'e-1', nome: 'Lead', tipo: 'aberta', ordem: 0 },
      ],
      eventos: [],
      ignorados: [],
      ultimoAvisoEm: null,
    },
    ultimas: {},
    proximosPassos: { 'o-1': { texto: 'Ligar', data: '2026-12-03', tarefaId: 't-x' } },
  }) as unknown as FunilView

const reuniao = (id: string, patch: Partial<MeetingOverview> = {}): MeetingOverview =>
  ({
    meeting: { id, title: `Reunião ${id}`, startedAt: '2026-11-30T10:00:00-03:00', durationMs: 45.4 * MIN, sources: { mic: true, system: true }, audioPath: null, transcriptPath: null },
    summary: null,
    summaryState: 'none',
    notes: 0,
    ...patch,
  }) as MeetingOverview

const agendamento = (id: string, patch: Partial<ScheduledTask> = {}): ScheduledTask =>
  ({
    id,
    name: `Agendamento ${id}`,
    enabled: true,
    autoPaused: false,
    reminder: null,
    lastRunAt: '2026-12-01T13:00:00-03:00',
    nextRunAt: null,
    lastStatus: 'ok',
    consecutiveFailures: 0,
    ...patch,
  }) as ScheduledTask

const linhaEmail = (accountId: string, messageKey: string, patch: Partial<EmailDashboardAttentionRow> = {}): EmailDashboardAttentionRow => ({
  accountId,
  messageKey,
  from: 'Diego',
  subject: 'Proposta',
  date: NOW - 2 * 3_600_000,
  importance: 4,
  reason: 'Pede retorno',
  seen: false,
  ...patch,
})

function linhas(r: ReturnType<typeof linhasDoDominio>): Linha[] {
  if (r.estado !== 'ok') throw new Error(`esperava linhas, veio ${r.estado}`)
  return r.linhas
}
const porId = (lista: Linha[], id: string): Linha => {
  const linha = lista.find((l) => l.__id === id)
  if (!linha) throw new Error(`sem a linha ${id}`)
  return linha
}

describe('linhas do WhatsApp (CA1)', () => {
  const chats = [
    conversa('urgente', { unread: 6 }),
    conversa('profissional', { unread: 1 }),
    conversa('pendente', { lastMessage: mensagem({ fromMe: false }) }),
    conversa('minha', { lastMessage: mensagem({ fromMe: true, author: 'Andrew', text: '' , type: 'image' }) }),
    conversa('grupo@g.us', { kind: 'group', name: 'Equipe' }),
  ]
  const etiquetas = {
    urgente: etiqueta({ urgente: true, ambito: 'pessoal' }),
    profissional: etiqueta({ ambito: 'profissional' }),
  }

  it('dá a etiqueta pela precedência, o tipo e o autor da última', () => {
    const lista = linhas(linhasDoDominio('whatsapp', base({ whatsapp: { estado: 'ligado', chats, etiquetas } })))
    expect(porId(lista, 'urgente')).toMatchObject({ etiqueta: 'urgente', urgente: true, naoLidas: 6, ambito: 'pessoal' })
    expect(porId(lista, 'profissional')).toMatchObject({ etiqueta: 'profissional', urgente: false })
    expect(porId(lista, 'pendente')).toMatchObject({ etiqueta: 'pendente', pendente: true, ambito: 'nenhum' })
    expect(porId(lista, 'minha')).toMatchObject({ etiqueta: 'sem-etiqueta', pendente: false, ultimaDe: 'Você', ultimaMensagem: '[imagem]' })
    expect(porId(lista, 'grupo@g.us')).toMatchObject({ tipo: 'grupo', nome: 'Equipe', telefone: null })
    expect(porId(lista, 'pendente')).toMatchObject({ tipo: 'contato', ultimaDe: 'Ana', ultimaEm: NOW - 5 * MIN })
  })

  it('traz a ordem das etiquetas para os grupos', () => {
    const r = linhasDoDominio('whatsapp', base({ whatsapp: { estado: 'ligado', chats, etiquetas } }))
    expect(r.estado === 'ok' && r.ordemGrupos).toEqual({ etiqueta: ['urgente', 'profissional', 'pessoal', 'pendente', 'sem-etiqueta'].map((id) => ({ id, atributos: { etiqueta: id } })) })
  })

  it('a ponte desligada é desligado e o domínio ausente é carregando', () => {
    expect(linhasDoDominio('whatsapp', base({ whatsapp: { estado: 'desligado', chats: [], etiquetas: {} } }))).toEqual({ estado: 'desligado' })
    expect(linhasDoDominio('whatsapp', base())).toEqual({ estado: 'carregando' })
    expect(linhasDoDominio('whatsapp-mensagens', base({ whatsappMensagens: { estado: 'desligado', mensagens: [] } }))).toEqual({ estado: 'desligado' })
  })

  it('mensagens: tipo, autor e o rótulo da mídia sem texto', () => {
    const lista = linhas(
      linhasDoDominio(
        'whatsapp-mensagens',
        base({
          whatsappMensagens: {
            estado: 'ligado',
            mensagens: [
              { id: 'a', chatId: 'c', chatName: 'Ana', chatKind: 'person', author: 'Ana', fromMe: false, at: NOW, type: 'text', text: 'Olá' },
              { id: 'b', chatId: 'c', chatName: 'Ana', chatKind: 'person', author: 'Andrew', fromMe: true, at: NOW, type: 'audio', text: '' },
              { id: 'd', chatId: 'g', chatName: 'Equipe', chatKind: 'group', author: 'Bia', fromMe: false, at: NOW, type: 'document', text: 'contrato.pdf' },
            ],
          },
        }),
      ),
    )
    expect(porId(lista, 'a')).toMatchObject({ tipo: 'texto', de: 'Ana', deMim: false, texto: 'Olá', conversa: 'Ana', tipoConversa: 'contato' })
    expect(porId(lista, 'b')).toMatchObject({ tipo: 'midia', de: 'Você', deMim: true, texto: '[áudio]' })
    expect(porId(lista, 'd')).toMatchObject({ tipo: 'documento', tipoConversa: 'grupo', texto: 'contrato.pdf' })
  })

  it('triagem: o estado pelo motivo, as execuções em texto e o status nulo carregando', () => {
    const status = { ativo: true, motivo: null, agenteNome: 'Triador', tarefaId: 't', hoje: 38, teto: 300 } as const
    expect(linhas(linhasDoDominio('triagem', base({ triagem: { status } })))).toEqual([
      { __id: 'triagem', estado: 'ligada', agente: 'Triador', execucoesHoje: 38, teto: 300, execucoes: '38 de 300 hoje' },
    ])
    const estado = (motivo: 'pausado' | 'desligado' | 'sem-agente') => linhas(linhasDoDominio('triagem', base({ triagem: { status: { ...status, ativo: false, motivo } } })))[0]?.estado
    expect([estado('pausado'), estado('desligado'), estado('sem-agente')]).toEqual(['pausada', 'desligada', 'sem-agente'])
    expect(linhasDoDominio('triagem', base({ triagem: { status: null } }))).toEqual({ estado: 'carregando' })
  })
})

describe('derivados e regras dos domínios (CA2)', () => {
  it('tarefa vencida só aberta com prazo antes de hoje; responsável e vínculos pelos nomes', () => {
    const view = {
      tarefas: [
        tarefa('aberta', { prazo: '2026-11-30', responsavel: { tipo: 'contato', contatoId: 'ct-1' }, vinculos: { oportunidadeId: 'o-1', contatoIds: ['ct-1', 'ct-2'], empresaId: null, meetingId: 'r-1', email: null, whatsappChatId: null } }),
        tarefa('feita', { prazo: '2026-11-30', status: 'feita', feitaEm: NOW, responsavel: { tipo: 'nome', nome: 'Bruno' } }),
        tarefa('hoje', { prazo: HOJE, responsavel: { tipo: 'contato', contatoId: 'sumiu' } }),
      ],
      hoje: HOJE,
      nomes: { oportunidades: { 'o-1': 'Acme' }, contatos: { 'ct-1': 'Carla', 'ct-2': 'Davi' }, reunioes: { 'r-1': 'Kickoff' }, whatsapp: {} },
    }
    const lista = linhas(linhasDoDominio('tarefas', base({ tarefas: view })))
    expect(porId(lista, 'aberta')).toMatchObject({ vencida: true, responsavel: 'Carla', oportunidade: 'Acme', contatos: 'Carla, Davi', reuniao: 'Kickoff', origem: 'manual' })
    expect(porId(lista, 'feita')).toMatchObject({ vencida: false, responsavel: 'Bruno', contatos: null, oportunidade: null, feitaEm: NOW })
    expect(porId(lista, 'hoje')).toMatchObject({ vencida: false, responsavel: 'Contato' })
    expect(porId(lista, 'aberta').responsavel).not.toBe('Você')
    expect(linhasDoDominio('tarefas', base({ tarefas: null }))).toEqual({ estado: 'carregando' })
  })

  it('oportunidade: dias na etapa, nomes, valor em reais, arquivada fora e as etapas na ordem', () => {
    const r = linhasDoDominio(
      'funil',
      base({
        funil: funilView([
          oportunidade('o-1', { movidoEm: NOW - 6 * DIA - 3_600_000, valor: 1_250_000, empresaId: 'em-1', contatoIds: ['ct-1'], etapaId: 'e-2' }),
          oportunidade('o-2', { arquivado: true }),
        ]),
      }),
    )
    const lista = linhas(r)
    expect(lista.map((l) => l.__id)).toEqual(['o-1'])
    expect(lista[0]).toMatchObject({ diasNaEtapa: 6, etapa: 'Proposta', tipoEtapa: 'aberta', valor: 12_500, empresa: 'Acme', contatos: 'Carla', proximoPasso: 'Ligar', proximoPassoData: '2026-12-03' })
    expect(r.estado === 'ok' && r.ordemGrupos).toEqual({
      etapa: [
        { id: 'Lead', atributos: { etapa: 'Lead', tipoEtapa: 'aberta' } },
        { id: 'Proposta', atributos: { etapa: 'Proposta', tipoEtapa: 'aberta' } },
      ],
    })
  })

  it('reunião: tarefas abertas pela origem e pelo vínculo, sem as feitas', () => {
    const tarefas = [
      tarefa('t-1', { origem: { tipo: 'reuniao', meetingId: 'r-1', texto: 'Mandar ata' } }),
      tarefa('t-2', { vinculos: { oportunidadeId: null, contatoIds: [], empresaId: null, meetingId: 'r-1', email: null, whatsappChatId: null } }),
      tarefa('t-3', { status: 'feita', origem: { tipo: 'analise', meetingId: 'r-1', texto: 'x' } }),
      tarefa('t-4', { origem: { tipo: 'reuniao', meetingId: 'r-2', texto: 'outra' } }),
    ]
    const lista = linhas(
      linhasDoDominio('reunioes', base({ reunioes: { lista: [reuniao('r-1', { summary: { overview: 'ok', tasks: 3, decisions: 1 }, summaryState: 'ready' }), reuniao('r-3')], tarefas } })),
    )
    expect(porId(lista, 'r-1')).toMatchObject({ tarefasAbertas: 2, tarefasDoResumo: 3, temResumo: true, duracao: 45, data: Date.parse('2026-11-30T10:00:00-03:00') })
    expect(porId(lista, 'r-3')).toMatchObject({ tarefasAbertas: 0, tarefasDoResumo: 0, temResumo: false })
  })

  it('e-mail em atenção e em respostas aparece uma vez, com atenção e sugestão de responder', () => {
    const view: EmailDashboardView = {
      enabled: true,
      lastRun: null,
      analyzed: 3,
      running: false,
      accounts: [{ accountId: 'a-1', name: 'LAP', address: 'oi@lap.com', unread: 7, pending: 2, pop3: false }],
      attention: [linhaEmail('a-1', 'k-1')],
      replies: [{ ...linhaEmail('a-1', 'k-1', { subject: 'outro assunto' }), reply: 'Olá', opened: false }],
      moves: [{ accountId: 'a-1', folder: 'Arq', folderName: 'Arquivar', rows: [{ ...linhaEmail('a-1', 'k-2', { seen: true }), moveReason: 'antigo' }] }],
    }
    const lista = linhas(linhasDoDominio('email', base({ email: view })))
    expect(lista.map((l) => l.__id)).toEqual(['a-1:k-1', 'a-1:k-2'])
    expect(porId(lista, 'a-1:k-1')).toMatchObject({ atencao: true, sugestao: 'responder', assunto: 'Proposta', conta: 'LAP', pastaSugerida: null, importancia: 4 })
    expect(porId(lista, 'a-1:k-2')).toMatchObject({ atencao: false, sugestao: 'mover', pastaSugerida: 'Arquivar', lida: true })
    expect(linhas(linhasDoDominio('email-contas', base({ email: view })))).toEqual([{ __id: 'a-1', conta: 'LAP', endereco: 'oi@lap.com', naoLidas: 7, pendentes: 2 }])
    expect(linhasDoDominio('email', base({ email: null }))).toEqual({ estado: 'carregando' })
  })

  it('agendamento com lembrete não aparece; estado, resultado e datas ISO', () => {
    const lista = linhas(
      linhasDoDominio(
        'automacoes',
        base({
          automacoes: {
            tasks: [
              agendamento('a'),
              agendamento('b', { reminder: { text: 'Ligar', whatsappChatId: null } as ScheduledTask['reminder'] }),
              agendamento('c', { autoPaused: true, enabled: false, lastStatus: 'timeout', consecutiveFailures: 3, lastRunAt: 'não é data' }),
              agendamento('d', { enabled: false, lastStatus: 'skipped', nextRunAt: '2026-12-02T09:00:00-03:00' }),
            ],
            status: { paused: false, pauseReason: null, runsToday: 0, dailyLimit: 50, running: [], next: [] },
          },
        }),
      ),
    )
    expect(lista.map((l) => l.__id)).toEqual(['a', 'c', 'd'])
    expect(porId(lista, 'a')).toMatchObject({ estado: 'ligado', ultimoResultado: 'ok', ultimaEm: Date.parse('2026-12-01T13:00:00-03:00'), proximaEm: null })
    expect(porId(lista, 'c')).toMatchObject({ estado: 'pausado', ultimoResultado: 'erro', ultimaEm: null, falhasSeguidas: 3 })
    expect(porId(lista, 'd')).toMatchObject({ estado: 'desligado', ultimoResultado: 'nenhum', proximaEm: Date.parse('2026-12-02T09:00:00-03:00') })
  })

  it('notificações de WhatsApp e de e-mail', () => {
    const lista = linhas(
      linhasDoDominio(
        'notificacoes',
        base({
          notificacoes: [
            { kind: 'whatsapp', chatId: 'c-1', nome: 'Ana', previa: 'Oi', at: NOW, naoLidas: 3, urgente: true },
            { kind: 'email', accountId: 'a-1', id: '9', de: 'Diego', assunto: 'Proposta', at: NOW - MIN, conta: 'LAP' },
          ],
        }),
      ),
    )
    expect(lista.map(({ __id: _, ...resto }) => resto)).toEqual([
      { tipo: 'whatsapp', nome: 'Ana', previa: 'Oi', em: NOW, naoLidas: 3, urgente: true, conta: null },
      { tipo: 'email', nome: 'Diego', previa: 'Proposta', em: NOW - MIN, naoLidas: 1, urgente: false, conta: 'LAP' },
    ])
  })
})
