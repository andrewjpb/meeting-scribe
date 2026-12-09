// Contrato 154: as contas do cartão "Criar agente de atendimento" (`ActionCards.tsx`), puras para o teste: o que o
// "Editar" mudou (só isso vai em `campos`), o "Criar agente" travado pelo nome repetido e o pedido do clique. O main
// confere tudo de novo no canal `scribe:chat-action-atendimento`. Contrato 192 (compatibilidade): o pedido que marca a
// conversa leva `modo: 'draft'` e o "identificar" do cartão (o main exige os dois); a escolha do modo na tela é do 193.
import type { ChatActionAtendimentoCampos, ChatActionAtendimentoCriar } from '@shared/assistant'
import type { AtendimentoMode, AtendimentoModel } from '@shared/atendimento'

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

/**
 * O resto do pedido do clique: `campos` só com o que mudou; `bind` só quando o cartão tem conversa (conforme a caixa).
 * Contrato 192: com `bind` verdadeiro, também `modo: 'draft'` e o "identificar" do cartão.
 */
export function atendimentoPedido(
  action: Pick<ChatActionAtendimentoCriar, 'nome' | 'regras' | 'tom' | 'nunca' | 'modelo' | 'chat' | 'agentId' | 'identificar'>,
  form: AtendimentoCardForm | null,
  bind: boolean,
): { campos?: ChatActionAtendimentoCampos; bind?: boolean; modo?: AtendimentoMode; identificar?: boolean } {
  // Com o agente já criado, o clique só marca a conversa: os campos não vão (o main os ignoraria).
  const campos = form && !action.agentId ? atendimentoCamposAlterados(action, form) : undefined
  const marca = action.chat !== null && bind
  return { ...(campos ? { campos } : {}), ...(action.chat ? { bind } : {}), ...(marca ? { modo: 'draft' as const, identificar: action.identificar } : {}) }
}
