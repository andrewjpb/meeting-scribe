// Contrato 154: as contas do cartão "Criar agente de atendimento" (`ActionCards.tsx`), puras para o teste: o que o
// "Editar" mudou (só isso vai em `campos`), o "Criar agente" travado pelo nome repetido e o pedido do clique. O main
// confere tudo de novo no canal `scribe:chat-action-atendimento`. Contrato 193: o pedido leva o modo, o "Apresenta-se" e
// o aceite da tela; as contas do cartão "Atendimento da conversa" (`AtendimentoCards.tsx`): o pedido, as linhas "Hoje" e
// "Depois", o "Confirmar" travado e a linha das opções. Contrato 238: as contas do cartão "Editar agente de atendimento"
// (`AtendimentoCards.tsx`): os campos que mudam, o formulário do "Editar", o "Salvar alterações" travado e o pedido.
// Contrato 239: no cartão da conversa, a caixa "Retomar agora" do `ligar` pausado, o `retomar` e a `pausa-resposta` (o
// "Pausar | Não pausar" com os minutos), nas linhas "Hoje"/"Depois", no "Confirmar" travado e no pedido.
import {
  ATENDIMENTO_AGENTE_NADA_MUDA_TEXT,
  ATENDIMENTO_MODO_LABELS,
  ATENDIMENTO_NOME_EXISTE_TEXT,
  pausaRespostaDeHoje,
  type AtendimentoAgenteCampos,
  type AtendimentoConversaAcao,
  type ChatActionAtendimentoCampos,
  type ChatActionAtendimentoConversa,
  type ChatActionAtendimentoCriar,
  type ChatActionAtendimentoEditar,
  type ChatActionAtendimentoRequest,
  type ChatActionRef,
} from '@shared/assistant'
import { ATENDIMENTO_BINDING_DEFAULTS, ATENDIMENTO_PAUSE_ON_MY_REPLY_MAX, type AtendimentoMode, type AtendimentoModel } from '@shared/atendimento'
import { ritmoEfetivo, ritmoFaixaCurta, type WhatsAppRitmoSettings } from '@shared/whatsapp-ritmo'
import { untilLabel } from '../atendimento/status'

/** O formulário do "Editar" (os valores começam iguais aos da proposta). */
export interface AtendimentoCardForm {
  nome: string
  regras: string
  tom: string
  nunca: string
  modelo: AtendimentoModel
}

export const atendimentoCardForm = (action: Pick<ChatActionAtendimentoCriar, 'nome' | 'regras' | 'tom' | 'nunca' | 'modelo'>): AtendimentoCardForm => ({
  nome: action.nome,
  regras: action.regras,
  tom: action.tom,
  nunca: action.nunca,
  modelo: action.modelo,
})

/** O nome comparável, como o main e o store do atendimento: sem espaços nas pontas e sem diferenciar maiúsculas. */
const nameKey = (name: string): string => name.trim().toLocaleLowerCase('pt-BR')

/** Só os campos que o "Editar" mudou; `undefined` quando nada mudou (o clique vai sem `campos`). */
export function atendimentoCamposAlterados(action: Pick<ChatActionAtendimentoCriar, 'nome' | 'regras' | 'tom' | 'nunca' | 'modelo'>, form: AtendimentoCardForm): ChatActionAtendimentoCampos | undefined {
  const campos: ChatActionAtendimentoCampos = {}
  if (form.nome !== action.nome) campos.nome = form.nome
  if (form.regras !== action.regras) campos.regras = form.regras
  if (form.tom !== action.tom) campos.tom = form.tom
  if (form.nunca !== action.nunca) campos.nunca = form.nunca
  if (form.modelo !== action.modelo) campos.modelo = form.modelo
  return Object.keys(campos).length > 0 ? campos : undefined
}

/**
 * CA5: com o aviso `nome-existe`, "Criar agente" fica travado até o nome ser editado (outro nome, não só outra caixa ou
 * outros espaços). Sem o aviso, nada trava por aqui.
 */
export function atendimentoNomeBloqueado(action: Pick<ChatActionAtendimentoCriar, 'nome' | 'avisos'>, nomeAtual: string): boolean {
  return action.avisos.includes('nome-existe') && nameKey(nomeAtual) === nameKey(action.nome)
}

/** O que o "Editar" deixa criar: nome e regras com texto. */
export const atendimentoFormValido = (form: AtendimentoCardForm): boolean => form.nome.trim().length > 0 && form.regras.trim().length > 0

/** Contrato 193: o pedido do clique sem o `ChatActionRef` (o mesmo canal para os dois cartões). */
export type AtendimentoPedido = Omit<ChatActionAtendimentoRequest, keyof ChatActionRef>

/** Contrato 193: o que está na tela no bloco do Modo (D15): o modo, o "Apresenta-se como assistente" e a caixa do risco. */
export interface AtendimentoEscolha {
  modo: AtendimentoMode
  identificar: boolean
  /** A caixa "Entendo o risco e quero que ele envie sozinho" marcada neste cartão (nunca vem do main). */
  aceite: boolean
}

/** Contrato 193 (devolução): o que, no cartão, faz a caixa do risco voltar a desmarcada. */
export interface AtendimentoAceiteMarco {
  status: string
  /** A caixa "Atender a conversa com …" (no cartão da conversa, sempre `true`). */
  bind: boolean
}

/**
 * Contrato 193 (devolução): o aceite não sobrevive a nada. Mudou o estado do cartão (`proposed` → `failed`, por exemplo)
 * ou a caixa da conversa foi desmarcada: a caixa do risco volta a desmarcada, e "Tentar de novo" em "Responder sozinho"
 * só habilita depois de marcar de novo.
 */
export function aceiteAposMudanca(anterior: AtendimentoAceiteMarco, atual: AtendimentoAceiteMarco, aceite: boolean): boolean {
  if (anterior.status !== atual.status) return false
  if (!atual.bind) return false
  return aceite
}

/** O modo e o "identificar" do clique; com "Responder sozinho", só com a caixa (`null` sem ela). Nunca `aceiteRisco: false`. */
function modoDoPedido(escolha: AtendimentoEscolha): Pick<AtendimentoPedido, 'modo' | 'identificar' | 'aceiteRisco'> | null {
  if (escolha.modo === 'auto' && !escolha.aceite) return null
  return { modo: escolha.modo, identificar: escolha.identificar, ...(escolha.modo === 'auto' ? { aceiteRisco: true as const } : {}) }
}

/**
 * O resto do pedido do clique: `campos` só com o que mudou; `bind` só quando o cartão tem conversa (conforme a caixa).
 * Contrato 193 (D4): marcando a conversa, também o modo e o "Apresenta-se" da tela e, em "Responder sozinho", o
 * `aceiteRisco: true` da caixa marcada; sem a caixa, `null` (não há pedido para mandar). Sem marcar, nada de modo.
 */
export function atendimentoPedido(
  action: Pick<ChatActionAtendimentoCriar, 'nome' | 'regras' | 'tom' | 'nunca' | 'modelo' | 'chat' | 'agentId'>,
  form: AtendimentoCardForm | null,
  bind: boolean,
  escolha: AtendimentoEscolha,
): AtendimentoPedido | null {
  // Com o agente já criado, o clique só marca a conversa: os campos não vão (o main os ignoraria).
  const campos = form && !action.agentId ? atendimentoCamposAlterados(action, form) : undefined
  const base = { ...(campos ? { campos } : {}), ...(action.chat ? { bind } : {}) }
  if (action.chat === null || !bind) return base
  const modo = modoDoPedido(escolha)
  return modo ? { ...base, ...modo } : null
}

/** Contrato 193 (D16): as ações do cartão da conversa que mostram o Modo, o aviso, a caixa e o "Apresenta-se". */
export const ATENDIMENTO_CONVERSA_COM_MODO: ReadonlySet<AtendimentoConversaAcao> = new Set(['ligar', 'trocar-agente', 'trocar-modo'])

/**
 * Contrato 239: o "Pausar quando eu responder" na tela do cartão (quadro 06): "Pausar" com os minutos digitados (texto, como
 * no painel) ou "Não pausar" (0).
 */
export interface PausaRespostaEscolha {
  pausar: boolean
  minutos: string
}

/** Contrato 239: o que o cartão da conversa tem na tela além do Modo: a caixa "Retomar agora" e a pausa por resposta. */
export interface AtendimentoConversaExtra {
  retomar: boolean
  pausa: PausaRespostaEscolha
}

type ConversaExtraBase = Pick<ChatActionAtendimentoConversa, 'hoje' | 'opcoes' | 'retomar' | 'pausaResposta'>

/**
 * Contrato 239: o estado inicial da tela: "Retomar agora" como o cartão propôs (marcado por padrão numa conversa pausada) e
 * a pausa com os minutos propostos; proposto "Não pausar", o "Pausar" mostra os minutos de hoje (ou os 60 do padrão).
 */
export function atendimentoConversaExtra(action: ConversaExtraBase): AtendimentoConversaExtra {
  const proposto = action.pausaResposta ?? null
  const hoje = pausaRespostaDeHoje(action)
  const minutos = proposto !== null && proposto > 0 ? proposto : hoje !== null && hoje > 0 ? hoje : ATENDIMENTO_BINDING_DEFAULTS.pauseOnMyReplyMinutes
  return { retomar: action.retomar ?? false, pausa: { pausar: proposto === null ? (hoje ?? 0) > 0 : proposto > 0, minutos: String(minutos) } }
}

/** Contrato 239 (CA5): os minutos da tela, com os limites do painel (inteiro de 0 a 1440); `null` fora disso. "Não pausar": 0. */
export function pausaRespostaMinutos(pausa: PausaRespostaEscolha): number | null {
  if (!pausa.pausar) return 0
  const texto = pausa.minutos.trim()
  if (!/^\d{1,5}$/.test(texto)) return null
  const numero = Number(texto)
  return numero >= 0 && numero <= ATENDIMENTO_PAUSE_ON_MY_REPLY_MAX ? numero : null
}

/** Contrato 239 (R8): a caixa "Retomar agora" aparece (o `ligar` de uma conversa com pausa que ainda vale). */
export const comRetomarAgora = (action: Pick<ChatActionAtendimentoConversa, 'acao' | 'hoje'>): boolean => action.acao === 'ligar' && Boolean(action.hoje?.pausedUntil)

/**
 * Contrato 193 (CA9): `ligar` e `trocar-*` levam o modo da tela; `pausar` e `desligar`, só o `ChatActionRef`. Contrato 239:
 * o `ligar` de uma conversa pausada leva também a caixa "Retomar agora"; `retomar`, só a referência; `pausa-resposta`, os
 * minutos da tela (`null` com os minutos inválidos). Sem `extra`, o do cartão.
 */
export function atendimentoConversaPedido(
  action: Pick<ChatActionAtendimentoConversa, 'acao'> & Partial<ConversaExtraBase>,
  escolha: AtendimentoEscolha,
  extra?: AtendimentoConversaExtra,
): AtendimentoPedido | null {
  if (action.acao === 'pausa-resposta') {
    const minutos = extra ? pausaRespostaMinutos(extra.pausa) : (action.pausaResposta ?? null)
    return minutos === null ? null : { pausaResposta: minutos }
  }
  if (!ATENDIMENTO_CONVERSA_COM_MODO.has(action.acao)) return {}
  const modo = modoDoPedido(escolha)
  if (!modo || !comRetomarAgora({ acao: action.acao, hoje: action.hoje ?? null })) return modo
  return { ...modo, retomar: extra ? extra.retomar : (action.retomar ?? false) }
}

type ConversaEstado = Pick<ChatActionAtendimentoConversa, 'acao' | 'hoje' | 'agente' | 'pausarAte'> & Partial<Pick<ChatActionAtendimentoConversa, 'opcoes' | 'retomar' | 'pausaResposta'>>

/**
 * Contrato 193 (CA6): as linhas "Hoje" e "Depois" do cartão da conversa (os valores; o rótulo é da tela). Contrato 239 (R8,
 * quadros 04 e 05): no `ligar` de uma conversa pausada, o "Depois" diz "sem pausa" com "Retomar agora" marcado e
 * "pausado até" sem; no `retomar`, "sem pausa". Em `pausa-resposta` o cartão não mostra as linhas (só o "Hoje", como dica).
 */
export function hojeDepoisTexto(action: ConversaEstado, modo: AtendimentoMode, now: Date, retomar = false): { hoje: string; depois: string } {
  const { hoje } = action
  const ligado = (enabled: boolean): string => (enabled ? 'ligado' : 'desligado')
  const pausadoAte = hoje?.pausedUntil ? ` · pausado até ${untilLabel(hoje.pausedUntil, now)}` : ''
  const hojeTexto = hoje ? `${hoje.agentName} · ${ATENDIMENTO_MODO_LABELS[hoje.mode]} · ${ligado(hoje.enabled)}${pausadoAte}` : 'sem atendimento'
  const agente = action.agente?.name ?? hoje?.agentName ?? '—'
  const depois = ((): string => {
    if (action.acao === 'ligar') return `${agente} · ${ATENDIMENTO_MODO_LABELS[modo]} · ligado${pausadoAte && (retomar ? ' · sem pausa' : pausadoAte)}`
    if (!hoje) return 'sem atendimento'
    if (action.acao === 'trocar-agente' || action.acao === 'trocar-modo') return `${agente} · ${ATENDIMENTO_MODO_LABELS[modo]} · ${ligado(hoje.enabled)}`
    if (action.acao === 'pausar') return `${agente} · ${ATENDIMENTO_MODO_LABELS[hoje.mode]} · pausado até ${action.pausarAte ? untilLabel(action.pausarAte, now) : '—'}`
    if (action.acao === 'retomar') return `${agente} · ${ATENDIMENTO_MODO_LABELS[hoje.mode]} · ${ligado(hoje.enabled)} · sem pausa`
    if (action.acao === 'pausa-resposta') return hojeTexto
    return `${agente} · desligado`
  })()
  return { hoje: hojeTexto, depois }
}

/**
 * Contrato 193 (CA8): o "Depois" fica igual ao "Hoje" (o mesmo agente, ligado como hoje, o mesmo modo e o mesmo
 * "Apresenta-se"). Contrato 239: o `ligar` pausado com "Retomar agora" muda; `retomar` sem pausa e `pausa-resposta` com os
 * minutos de hoje, não.
 */
function depoisIgualHoje(action: ConversaEstado, escolha: AtendimentoEscolha, extra: AtendimentoConversaExtra | undefined): boolean {
  const { hoje } = action
  if (!hoje) return false
  if (action.acao === 'desligar') return !hoje.enabled
  if (action.acao === 'pausar') return false
  if (action.acao === 'retomar') return hoje.pausedUntil === null
  if (action.acao === 'pausa-resposta') {
    const minutos = extra ? pausaRespostaMinutos(extra.pausa) : (action.pausaResposta ?? null)
    return action.opcoes !== undefined && minutos === pausaRespostaDeHoje({ hoje, opcoes: action.opcoes })
  }
  if (action.acao === 'ligar' && hoje.pausedUntil && (extra ? extra.retomar : action.retomar === true)) return false
  const agentId = action.agente?.id ?? hoje.agentId
  const enabled = action.acao === 'ligar' ? true : hoje.enabled
  return agentId === hoje.agentId && enabled === hoje.enabled && escolha.modo === hoje.mode && escolha.identificar === hoje.identify
}

/**
 * Contrato 193 (CA8): "Confirmar" só sem `error`, com a caixa em "Responder sozinho" e com alguma mudança. Contrato 239: em
 * `pausa-resposta`, só com os minutos dentro dos limites e diferentes dos de hoje.
 */
export function podeConfirmar(action: ConversaEstado & Pick<ChatActionAtendimentoConversa, 'error'>, escolha: AtendimentoEscolha, extra?: AtendimentoConversaExtra): boolean {
  if (action.error !== null) return false
  if (atendimentoConversaPedido(action, escolha, extra) === null) return false
  return !depoisIgualHoje(action, escolha, extra)
}

/**
 * Contrato 207 (R10, Decisão 7 do plan `whatsapp-ritmo`): a linha só leitura do ritmo que vai valer. Com o ritmo padrão,
 * o das configurações (com os pisos de `ritmoEfetivo`) e o link "Mudar o ritmo"; com o próprio, o atraso da conversa,
 * sem link. "Em mensagens curtas" vem das configurações nos dois casos.
 */
export function ritmoLinha(opcoes: Pick<ChatActionAtendimentoConversa['opcoes'], 'ritmo' | 'delayMinSeconds' | 'delayMaxSeconds'>, ritmo: WhatsAppRitmoSettings): { texto: string; link: boolean } {
  const curtas = ritmo.split ? ', em mensagens curtas' : ''
  if (opcoes.ritmo === 'proprio') return { texto: `Ritmo desta conversa: responde em ${ritmoFaixaCurta(opcoes.delayMinSeconds, opcoes.delayMaxSeconds)}${curtas}`, link: false }
  const padrao = ritmoEfetivo(ritmo)
  return { texto: `Ritmo padrão: responde em ${ritmoFaixaCurta(padrao.minSeconds, padrao.maxSeconds)}${curtas}`, link: true }
}

/**
 * Contrato 193 (CA1, D11), contrato 207 (mockup 06): a linha só leitura das opções da conversa que vão valer: "Até 6
 * respostas por hora · pausa 60 min quando você responde". O atraso saiu daqui para a linha do ritmo (`ritmoLinha`).
 */
export function opcoesTexto(opcoes: Pick<ChatActionAtendimentoConversa['opcoes'], 'maxPerHour' | 'pauseOnMyReplyMinutes'>): string {
  const pausa = opcoes.pauseOnMyReplyMinutes === 0 ? 'sem pausa quando você responde' : `pausa ${opcoes.pauseOnMyReplyMinutes} min quando você responde`
  return `Até ${opcoes.maxPerHour} ${opcoes.maxPerHour === 1 ? 'resposta' : 'respostas'} por hora · ${pausa}`
}

/**
 * Contrato 207 (Decisão 1): o que o aviso de risco do cartão descreve (`riscoLinhas`): o atraso que vale (o padrão das
 * configurações, com os pisos de `ritmoEfetivo`, ou o próprio das `opcoes`), lida e divisão das configurações,
 * "digitando…" e o limite por hora das `opcoes`.
 */
export function riscoDoCartao(
  opcoes: Pick<ChatActionAtendimentoConversa['opcoes'], 'ritmo' | 'delayMinSeconds' | 'delayMaxSeconds' | 'typing' | 'maxPerHour'>,
  ritmo: WhatsAppRitmoSettings,
): { minSeconds: number; maxSeconds: number; markRead: boolean; typing: boolean; split: boolean; maxPerHour: number } {
  const padrao = ritmoEfetivo(ritmo)
  const proprio = opcoes.ritmo === 'proprio'
  return {
    minSeconds: proprio ? opcoes.delayMinSeconds : padrao.minSeconds,
    maxSeconds: proprio ? opcoes.delayMaxSeconds : padrao.maxSeconds,
    markRead: padrao.markRead,
    typing: opcoes.typing,
    split: padrao.split,
    maxPerHour: opcoes.maxPerHour,
  }
}

/** Contrato 193 (D11): as opções de um atendimento novo, de `ATENDIMENTO_BINDING_DEFAULTS` (nunca escritas à mão). */
export const ATENDIMENTO_OPCOES_PADRAO: ChatActionAtendimentoConversa['opcoes'] = {
  ritmo: ATENDIMENTO_BINDING_DEFAULTS.ritmo,
  delayMinSeconds: ATENDIMENTO_BINDING_DEFAULTS.delayMinSeconds,
  delayMaxSeconds: ATENDIMENTO_BINDING_DEFAULTS.delayMaxSeconds,
  typing: ATENDIMENTO_BINDING_DEFAULTS.typing,
  maxPerHour: ATENDIMENTO_BINDING_DEFAULTS.maxPerHour,
  pauseOnMyReplyMinutes: ATENDIMENTO_BINDING_DEFAULTS.pauseOnMyReplyMinutes,
}

/** Contrato 238: os campos do cartão de editar, na ordem do cartão de criar. */
export const ATENDIMENTO_EDITAR_CAMPOS = ['nome', 'regras', 'tom', 'nunca', 'modelo'] as const
export type AtendimentoEditarCampo = (typeof ATENDIMENTO_EDITAR_CAMPOS)[number]

/** Contrato 238 (R1): os campos em que o depois é diferente do antes (o que o cartão mostra como mudança). */
export function atendimentoEditarMudancas(antes: AtendimentoAgenteCampos, depois: AtendimentoAgenteCampos): ReadonlySet<AtendimentoEditarCampo> {
  return new Set(ATENDIMENTO_EDITAR_CAMPOS.filter((campo) => antes[campo] !== depois[campo]))
}

/** Os campos como o main os grava: o nome numa linha, os textos sem espaços nas pontas. */
const limpo = (form: AtendimentoCardForm): AtendimentoAgenteCampos => ({
  nome: form.nome.replace(/\s+/g, ' ').trim(),
  regras: form.regras.trim(),
  tom: form.tom.trim(),
  nunca: form.nunca.trim(),
  modelo: form.modelo,
})

/** Contrato 238 (R5): o que está nos campos do "Editar" é o agente de hoje (nada muda). */
export function atendimentoEditarIgualAntes(antes: AtendimentoAgenteCampos, form: AtendimentoCardForm): boolean {
  const agora = limpo(form)
  return ATENDIMENTO_EDITAR_CAMPOS.every((campo) => agora[campo] === antes[campo])
}

/**
 * Contrato 238 (R4): o nome do "Editar" continua o que outro agente já tem (o aviso da proposta vale até o nome mudar; outra
 * caixa ou outros espaços não contam).
 */
export function atendimentoEditarNomeTomado(action: Pick<ChatActionAtendimentoEditar, 'depois' | 'error'>, nome: string): boolean {
  return action.error === ATENDIMENTO_NOME_EXISTE_TEXT && action.depois !== null && nameKey(nome) === nameKey(action.depois.nome)
}

/**
 * Contrato 238 (devolução): o nome digitado no "Editar" é o de outro agente da lista do atendimento (a mesma chave do main e
 * do store; o próprio agente não conta).
 */
export function atendimentoEditarNomeDeOutro(agentes: readonly { id: string; name: string }[], agentId: string, nome: string): boolean {
  return agentes.some((agent) => agent.id !== agentId && nameKey(agent.name) === nameKey(nome))
}

/**
 * Contrato 238 (CA9): "Salvar alterações" habilitado. Sem o agente, nunca. Fora do "Editar", só sem aviso. No "Editar", com
 * nome e regras preenchidos, com alguma mudança em relação ao agente de hoje e sem o nome que outro agente já tem (o da
 * proposta ou, devolução, o de qualquer agente em `agentes`); o aviso de "nada muda" ou do nome da proposta deixa de valer
 * quando os campos mudam (o main confere tudo de novo no clique).
 */
export function podeSalvarEdicao(
  action: Pick<ChatActionAtendimentoEditar, 'status' | 'agente' | 'antes' | 'depois' | 'error'>,
  form: AtendimentoCardForm | null,
  agentes: readonly { id: string; name: string }[] = [],
): boolean {
  if (action.status !== 'proposed' || !action.agente || !action.antes || !action.depois) return false
  if (form === null) return action.error === null
  if (action.error !== null && action.error !== ATENDIMENTO_NOME_EXISTE_TEXT && action.error !== ATENDIMENTO_AGENTE_NADA_MUDA_TEXT) return false
  if (!atendimentoFormValido(form) || atendimentoEditarIgualAntes(action.antes, form)) return false
  return !atendimentoEditarNomeTomado(action, form.nome) && !atendimentoEditarNomeDeOutro(agentes, action.agente.id, form.nome)
}

/** Contrato 238 (CA5, CA9): o pedido de "Salvar alterações": os cinco campos do depois que está na tela (o do "Editar", se aberto). */
export function atendimentoEditarPedido(depois: AtendimentoAgenteCampos, form: AtendimentoCardForm | null): AtendimentoPedido {
  const campos = form ?? depois
  return { campos: { nome: campos.nome, regras: campos.regras, tom: campos.tom, nunca: campos.nunca, modelo: campos.modelo } }
}
