// Linhas dos boards (contrato 181, R4, D9, D11): a view de cada domínio virada em linhas com os campos do catálogo
// (`boards-catalogo.ts`) e os derivados (vencida, dias na etapa, tarefas abertas). Um adaptador por domínio, que só lê
// o que a tabela do plan cita (N4). Sem zod, sem Node e sem React: roda no renderer e nos testes.
import { phoneOfChatId } from './assistant'
import type { ScheduledTask } from './automations'
import type { BoardMensagem, Celula, DadosBoards, Dominio } from './boards'
import { CATALOGO } from './boards-catalogo'
import type { EmailDashboardAttentionRow, EmailDashboardView } from './email-dashboard'
import type { FunilView } from './funil'
import { diasNaEtapa } from './funil-logic'
import type { MeetingOverview } from './meetings-overview'
import { previaDaMensagem, type NotificacaoItem } from './notificacoes'
import type { Tarefa, TarefasView } from './tarefas'
import { vencida } from './tarefas-logic'
import type { Etiqueta, TriagemStatus } from './triagem'
import type { WhatsAppChat } from './whatsapp'

/** Chaves = ids de campo do catálogo, mais `__id` (o id da linha no resultado). */
export type Linha = Record<string, Celula>

/**
 * A ordem própria dos grupos de um campo (`etiqueta`, `etapa`): cada grupo com o id e os atributos que se sabem dele
 * sem linha nenhuma (a etapa sabe o `tipoEtapa`). O motor usa os atributos para não mostrar com zero o grupo que os
 * filtros da consulta tiram.
 */
export type OrdemGrupos = Record<string, { id: string; atributos: Linha }[]>

export type LinhasDoDominio =
  | { estado: 'ok'; linhas: Linha[]; ordemGrupos?: OrdemGrupos }
  | { estado: 'carregando' }
  | { estado: 'desligado' }

const VOCE = 'Você'
const CARREGANDO = { estado: 'carregando' } as const
const DESLIGADO = { estado: 'desligado' } as const

const ok = (linhas: Linha[], ordemGrupos?: OrdemGrupos): LinhasDoDominio =>
  ordemGrupos === undefined ? { estado: 'ok', linhas } : { estado: 'ok', linhas, ordemGrupos }

/** ISO → epoch ms; ausente ou inválida, `null`. */
function epoch(iso: string | null | undefined): number | null {
  if (!iso) return null
  const ms = Date.parse(iso)
  return Number.isFinite(ms) ? ms : null
}

/** Nomes juntados por ", "; nenhum, `null`. */
function juntar(nomes: readonly (string | null | undefined)[]): string | null {
  const lista = nomes.filter((n): n is string => typeof n === 'string' && n !== '')
  return lista.length > 0 ? lista.join(', ') : null
}

// --- WhatsApp -------------------------------------------------------------------------------------------------------

/** Precedência: urgente > âmbito > pendente (sem etiqueta e a última do outro lado) > sem etiqueta. */
function etiquetaDaConversa(chat: WhatsAppChat, etiqueta: Etiqueta | undefined): string {
  if (etiqueta?.urgente) return 'urgente'
  if (etiqueta?.ambito) return etiqueta.ambito
  if (chat.lastMessage?.fromMe === false) return 'pendente'
  return 'sem-etiqueta'
}

function linhaDaConversa(chat: WhatsAppChat, etiqueta: Etiqueta | undefined): Linha {
  const ultima = chat.lastMessage
  return {
    __id: chat.id,
    nome: chat.name,
    tipo: chat.kind === 'group' ? 'grupo' : 'contato',
    naoLidas: chat.unread,
    etiqueta: etiquetaDaConversa(chat, etiqueta),
    urgente: etiqueta?.urgente ?? false,
    ambito: etiqueta?.ambito ?? 'nenhum',
    pendente: ultima?.fromMe === false,
    ultimaMensagem: previaDaMensagem(ultima),
    ultimaEm: ultima?.at ?? null,
    ultimaDe: ultima ? (ultima.fromMe ? VOCE : ultima.author) : null,
    telefone: chat.phone ?? phoneOfChatId(chat.id),
  }
}

function tipoDaMensagem(m: BoardMensagem): string {
  if (m.type === 'text') return 'texto'
  if (m.type === 'document') return 'documento'
  return 'midia'
}

function linhaDaMensagem(m: BoardMensagem): Linha {
  // Sem texto, o rótulo da mídia como a prévia das notificações mostra ("[imagem]").
  const texto = m.text.trim() !== '' ? m.text : previaDaMensagem({ id: m.id, chatId: m.chatId, author: m.author, fromMe: m.fromMe, at: m.at, type: m.type, text: '', media: null })
  return {
    __id: m.id,
    conversa: m.chatName,
    tipoConversa: m.chatKind === 'group' ? 'grupo' : 'contato',
    em: m.at,
    deMim: m.fromMe,
    de: m.fromMe ? VOCE : m.author,
    texto,
    tipo: tipoDaMensagem(m),
  }
}

// --- Triagem --------------------------------------------------------------------------------------------------------

function estadoDaTriagem(status: TriagemStatus): string {
  if (status.ativo) return 'ligada'
  if (status.motivo === 'pausado') return 'pausada'
  if (status.motivo === 'sem-agente') return 'sem-agente'
  return 'desligada'
}

function linhaDaTriagem(status: TriagemStatus): Linha {
  return {
    __id: 'triagem',
    estado: estadoDaTriagem(status),
    agente: status.agenteNome,
    execucoesHoje: status.hoje,
    teto: status.teto,
    execucoes: `${status.hoje} de ${status.teto} hoje`,
  }
}

// --- E-mail ---------------------------------------------------------------------------------------------------------

function linhasDoEmail(view: EmailDashboardView): Linha[] {
  const contas = new Map(view.accounts.map((a) => [a.accountId, a.name]))
  const linhas = new Map<string, Linha>()
  const pegar = (row: EmailDashboardAttentionRow): Linha => {
    const chave = `${row.accountId}:${row.messageKey}`
    let linha = linhas.get(chave)
    if (!linha) {
      // A primeira vista vale para os campos comuns.
      linha = {
        __id: chave,
        conta: contas.get(row.accountId) ?? null,
        remetente: row.from,
        assunto: row.subject,
        data: row.date,
        importancia: row.importance,
        motivo: row.reason,
        lida: row.seen,
        atencao: false,
        sugestao: 'nenhuma',
        pastaSugerida: null,
      }
      linhas.set(chave, linha)
    }
    return linha
  }
  for (const row of view.attention) pegar(row).atencao = true
  for (const row of view.replies) pegar(row).sugestao = 'responder'
  for (const grupo of view.moves) {
    for (const row of grupo.rows) {
      const linha = pegar(row)
      if (linha.sugestao === 'nenhuma') linha.sugestao = 'mover'
      if (linha.pastaSugerida === null) linha.pastaSugerida = grupo.folderName
    }
  }
  return [...linhas.values()]
}

function linhasDasContas(view: EmailDashboardView): Linha[] {
  return view.accounts.map((a) => ({ __id: a.accountId, conta: a.name, endereco: a.address, naoLidas: a.unread, pendentes: a.pending }))
}

// --- Tarefas --------------------------------------------------------------------------------------------------------

function responsavelDaTarefa(t: Tarefa, nomes: TarefasView['nomes']): string {
  const r = t.responsavel
  if (r.tipo === 'eu') return VOCE
  if (r.tipo === 'contato') return nomes.contatos[r.contatoId] ?? 'Contato'
  return r.nome
}

function linhaDaTarefa(t: Tarefa, nomes: TarefasView['nomes'], hoje: string): Linha {
  const origem = t.origem
  const oportunidadeId = t.vinculos.oportunidadeId ?? (origem.tipo === 'funil' ? origem.oportunidadeId : null)
  const meetingId = t.vinculos.meetingId ?? (origem.tipo === 'reuniao' || origem.tipo === 'analise' ? origem.meetingId : null)
  return {
    __id: t.id,
    titulo: t.titulo,
    status: t.status,
    importante: t.importante,
    prazo: t.prazo,
    vencida: vencida(t, hoje),
    responsavel: responsavelDaTarefa(t, nomes),
    origem: origem.tipo,
    oportunidade: oportunidadeId === null ? null : (nomes.oportunidades[oportunidadeId] ?? null),
    contatos: juntar(t.vinculos.contatoIds.map((id) => nomes.contatos[id])),
    reuniao: meetingId === null ? null : (nomes.reunioes[meetingId] ?? null),
    criadaEm: t.criadaEm,
    feitaEm: t.feitaEm,
  }
}

// --- Funil ----------------------------------------------------------------------------------------------------------

function linhasDoFunil(view: FunilView, now: number): LinhasDoDominio {
  const { state } = view
  const etapas = new Map(state.etapas.map((e) => [e.id, e]))
  const contatos = new Map(state.contatos.map((c) => [c.id, c.nome]))
  const empresas = new Map(state.empresas.map((e) => [e.id, e.nome]))
  const linhas = state.oportunidades
    .filter((o) => o.arquivado === false)
    .map((o): Linha => {
      const etapa = etapas.get(o.etapaId)
      const passo = view.proximosPassos[o.id] ?? null
      return {
        __id: o.id,
        oportunidade: o.titulo,
        etapa: etapa?.nome ?? null,
        tipoEtapa: etapa?.tipo ?? null,
        // `moeda` é em reais (D11); o funil guarda centavos.
        valor: o.valor === null ? null : o.valor / 100,
        empresa: o.empresaId === null ? null : (empresas.get(o.empresaId) ?? null),
        contatos: juntar(o.contatoIds.map((id) => contatos.get(id))),
        proximoPasso: passo?.texto ?? null,
        proximoPassoData: passo?.data ?? null,
        diasNaEtapa: diasNaEtapa(o.movidoEm, now),
        previsao: o.previsao,
        atualizadoEm: o.atualizadoEm,
      }
    })
  const ordem = [...state.etapas].sort((a, b) => a.ordem - b.ordem).map((e) => ({ id: e.nome, atributos: { etapa: e.nome, tipoEtapa: e.tipo } }))
  return ok(linhas, { etapa: ordem })
}

// --- Reuniões -------------------------------------------------------------------------------------------------------

function ligadaAReuniao(t: Tarefa, meetingId: string): boolean {
  const o = t.origem
  if ((o.tipo === 'reuniao' || o.tipo === 'analise') && o.meetingId === meetingId) return true
  return t.vinculos.meetingId === meetingId
}

function linhaDaReuniao(r: MeetingOverview, tarefas: readonly Tarefa[]): Linha {
  const { meeting } = r
  const data = Date.parse(meeting.startedAt)
  return {
    __id: meeting.id,
    titulo: meeting.title,
    data: Number.isFinite(data) ? data : null,
    duracao: Math.round(meeting.durationMs / 60_000),
    temResumo: r.summaryState === 'ready' || r.summary !== null,
    tarefasDoResumo: r.summary?.tasks ?? 0,
    tarefasAbertas: tarefas.filter((t) => t.status === 'aberta' && ligadaAReuniao(t, meeting.id)).length,
  }
}

// --- Automações -----------------------------------------------------------------------------------------------------

function ultimoResultado(task: ScheduledTask): string {
  if (task.lastStatus === 'ok') return 'ok'
  if (task.lastStatus === 'error' || task.lastStatus === 'timeout') return 'erro'
  return 'nenhum'
}

function linhaDaAutomacao(task: ScheduledTask): Linha {
  return {
    __id: task.id,
    agendamento: task.name,
    estado: task.autoPaused ? 'pausado' : task.enabled ? 'ligado' : 'desligado',
    ultimaEm: epoch(task.lastRunAt),
    ultimoResultado: ultimoResultado(task),
    proximaEm: epoch(task.nextRunAt),
    falhasSeguidas: task.consecutiveFailures,
  }
}

// --- Notificações ---------------------------------------------------------------------------------------------------

function linhaDaNotificacao(item: NotificacaoItem): Linha {
  if (item.kind === 'whatsapp') {
    return { __id: `whatsapp:${item.chatId}`, tipo: 'whatsapp', nome: item.nome, previa: item.previa, em: item.at, naoLidas: item.naoLidas, urgente: item.urgente, conta: null }
  }
  return { __id: `email:${item.accountId}:${item.id}`, tipo: 'email', nome: item.de, previa: item.assunto, em: item.at, naoLidas: 1, urgente: false, conta: item.conta }
}

// --- Entrada --------------------------------------------------------------------------------------------------------

/** As linhas do domínio; domínio ausente em `dados` (ou view `null`) = ainda carregando. */
export function linhasDoDominio(dominio: Dominio, dados: DadosBoards): LinhasDoDominio {
  switch (dominio) {
    case 'whatsapp': {
      const wa = dados.whatsapp
      if (!wa) return CARREGANDO
      if (wa.estado === 'desligado') return DESLIGADO
      const ordem = (CATALOGO.whatsapp.campos.find((c) => c.id === 'etiqueta')?.valores ?? []).map((v) => ({ id: v.id, atributos: { etiqueta: v.id } }))
      return ok(
        wa.chats.map((chat) => linhaDaConversa(chat, wa.etiquetas[chat.id])),
        { etiqueta: ordem },
      )
    }
    case 'whatsapp-mensagens': {
      const m = dados.whatsappMensagens
      if (!m) return CARREGANDO
      if (m.estado === 'desligado') return DESLIGADO
      return ok(m.mensagens.map(linhaDaMensagem))
    }
    case 'triagem': {
      const status = dados.triagem?.status
      if (!status) return CARREGANDO
      return ok([linhaDaTriagem(status)])
    }
    case 'email':
      return dados.email ? ok(linhasDoEmail(dados.email)) : CARREGANDO
    case 'email-contas':
      return dados.email ? ok(linhasDasContas(dados.email)) : CARREGANDO
    case 'tarefas': {
      const view = dados.tarefas
      if (!view) return CARREGANDO
      return ok(view.tarefas.map((t) => linhaDaTarefa(t, view.nomes, dados.hoje)))
    }
    case 'funil':
      return dados.funil ? linhasDoFunil(dados.funil, dados.now) : CARREGANDO
    case 'reunioes': {
      const r = dados.reunioes
      if (!r) return CARREGANDO
      return ok(r.lista.map((m) => linhaDaReuniao(m, r.tarefas)))
    }
    case 'automacoes': {
      const a = dados.automacoes
      if (!a) return CARREGANDO
      return ok(a.tasks.filter((t) => t.reminder === null).map(linhaDaAutomacao))
    }
    case 'notificacoes':
      return dados.notificacoes ? ok(dados.notificacoes.map(linhaDaNotificacao)) : CARREGANDO
    default:
      return CARREGANDO
  }
}
