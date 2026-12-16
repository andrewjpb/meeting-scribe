// Contrato 238 (CA8 a CA11, quadros 01, 02 e 03 de `docs/specs/assistente-edita-atendimento/mockups/`): o cartão "Editar
// agente de atendimento" renderizado com `react-dom/server` (sem DOM nos testes). Proposto, com o antes e o depois dos campos
// que mudam e só o valor dos outros; a linha de em quantas conversas vale; o "Editar" aberto (`editandoInicial`, como o
// `abertoInicial` do personagem) com os campos do depois; os estados "nada muda", nome já usado, agente que não existe,
// salvo e com falha; o "Salvar alterações" travado e o pedido do clique. Os atributos `data-atendimento-editar*` são os
// que o smoke do contrato 242 usa. Nada de estilo inline. Devolução: no "Editar", o nome de outro agente da lista do
// atendimento trava o botão e mostra o aviso sob o Nome; o nome do próprio agente não.
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ATENDIMENTO_AGENTE_ATUALIZADO_TEXT,
  ATENDIMENTO_AGENTE_CITADO_TEXT,
  ATENDIMENTO_AGENTE_NADA_MUDA_TEXT,
  ATENDIMENTO_NOME_EXISTE_TEXT,
  type ChatAction,
  type ChatActionAtendimentoEditar,
} from '../../src/shared/assistant'
import type { AtendimentoState } from '../../src/shared/atendimento'
import { useAtendimento } from '../../src/renderer/src/features/atendimento/atendimentoStore'
import { ActionCards } from '../../src/renderer/src/features/chat/ActionCards'
import { AtendimentoEditarCard } from '../../src/renderer/src/features/chat/AtendimentoCards'
import { atendimentoCardForm, atendimentoEditarMudancas, atendimentoEditarNomeDeOutro, atendimentoEditarPedido, podeSalvarEdicao } from '../../src/renderer/src/features/chat/atendimentoCard'

vi.mock('zustand', async (original) => (await import('./zustand-ssr')).withCurrentState(await original()))

const R_ANTES = 'Anotar o recado, o nome e o melhor horário para retorno. Dizer que a Ana Souza responde no mesmo dia útil.'
const R_DEPOIS = `${R_ANTES} Se pedirem e-mail, informar ana@exemplo.com.br.`
const N_ANTES = 'Prometer prazo, valor ou desconto.'
const N_DEPOIS = 'Prometer prazo, valor ou desconto, nem marcar horário de reunião.'
const TOM = 'Cordial e curto, sem formalidades.'
const ANTES = { nome: 'Recados', regras: R_ANTES, tom: TOM, nunca: N_ANTES, modelo: 'haiku' as const }

/** O quadro 01: muda só as regras e o "nunca" do Recados, ligado em duas conversas. */
const editar = (patch: Partial<ChatActionAtendimentoEditar> = {}): ChatActionAtendimentoEditar => ({
  id: 'a1',
  kind: 'atendimento-agente-editar',
  status: 'proposed',
  result: null,
  citado: 'Recados',
  agente: { id: 'ag-1', name: 'Recados' },
  antes: ANTES,
  depois: { ...ANTES, regras: R_DEPOIS, nunca: N_DEPOIS },
  vale: 2,
  error: null,
  ...patch,
})

const ref = { chatId: 'c1', index: 1, actionId: 'a1' }
const html = (action: ChatAction): string =>
  renderToStaticMarkup(
    <MemoryRouter>
      <ActionCards chatId="c1" index={1} actions={[action]} />
    </MemoryRouter>,
  )
const editando = (action: ChatActionAtendimentoEditar): string =>
  renderToStaticMarkup(
    <MemoryRouter>
      <AtendimentoEditarCard action={action} actionRef={ref} editandoInicial />
    </MemoryRouter>,
  )
/** O texto do cartão, sem as marcas (o que a pessoa lê). */
const texto = (out: string): string => out.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, '')
/** A tag de abertura do elemento com o atributo. */
const tag = (out: string, attr: string): string => new RegExp(`<[^>]*${attr}[^>]*>`).exec(out)?.[0] ?? ''
/** O trecho de um campo, da abertura até a do campo seguinte (ou o fim). */
const campo = (out: string, nome: string): string => {
  const at = out.indexOf(`data-atendimento-editar-campo="${nome}"`)
  if (at === -1) return ''
  const next = out.indexOf('data-atendimento-editar-campo=', at + 1)
  return out.slice(at, next === -1 ? undefined : next)
}

describe('renderer: o cartão "Editar agente de atendimento" (contrato 238)', () => {
  it('CA8 e CA11 (quadro 01): título, antes e depois das regras e do "nunca", os outros só com o valor, a linha das conversas e os botões', () => {
    const out = html(editar())
    const lido = texto(out)
    expect(out).toContain('data-chat-action="atendimento-agente-editar"')
    expect(out).toContain('data-chat-action-status="proposed"')
    expect(out).toContain('data-atendimento-editar=""')
    expect(lido).toContain('Editar agente de atendimento · Recados')
    // Os rótulos do cartão de criar, na ordem do quadro: Nome e Modelo lado a lado, Regras, Tom e "Nunca diga ou prometa".
    const ordem = ['nome', 'modelo', 'regras', 'tom', 'nunca'].map((nome) => out.indexOf(`data-atendimento-editar-campo="${nome}"`))
    expect(ordem.every((at) => at > -1)).toBe(true)
    expect([...ordem].sort((a, b) => a - b)).toEqual(ordem)
    for (const [nome, rotulo] of [
      ['nome', 'Nome'],
      ['modelo', 'Modelo'],
      ['regras', 'Regras'],
      ['tom', 'Tom'],
      ['nunca', 'Nunca diga ou prometa'],
    ] as const)
      expect(texto(campo(out, nome).replace(/^[^>]*>/, '')).startsWith(rotulo), nome).toBe(true)
    // Regras e "nunca" mudam: "Antes:" esmaecido e "Depois:", um sobre o outro.
    for (const [nome, antes, depois] of [
      ['regras', R_ANTES, R_DEPOIS],
      ['nunca', N_ANTES, N_DEPOIS],
    ] as const) {
      const trecho = campo(out, nome)
      expect(trecho).toContain('data-atendimento-editar-muda=""')
      expect(texto(trecho)).toContain(`Antes:${antes}Depois:${depois}`)
      expect(tag(trecho, 'data-atendimento-editar-antes')).toContain('text-text-muted')
      expect(tag(trecho, 'data-atendimento-editar-depois')).toContain('text-text')
      expect(tag(trecho, 'data-atendimento-editar-depois')).not.toContain('text-text-muted')
    }
    // Nome, tom e modelo não mudam: só o valor, sem antes nem depois.
    for (const [nome, valor] of [
      ['nome', 'Recados'],
      ['tom', TOM],
      ['modelo', 'Haiku'],
    ] as const) {
      const trecho = campo(out, nome)
      expect(trecho, nome).not.toContain('data-atendimento-editar-muda')
      expect(trecho, nome).not.toContain('Antes:')
      expect(texto(trecho), nome).toContain(valor)
    }
    expect(tag(out, 'data-atendimento-editar-vale')).toContain('data-atendimento-editar-vale="2"')
    expect(lido).toContain('Vale em 2 conversas, a partir da próxima mensagem.')
    expect(lido).toContain('Salvar alterações')
    expect(tag(out, 'data-action="chat-action-atendimento-editar-salvar"')).not.toContain('disabled=""')
    expect(lido).toContain('Editar')
    expect(lido).toContain('Descartar')
    expect(out).not.toContain('data-atendimento-editar-aviso')
    expect(out).not.toContain('style=')
  })

  it('CA8: o nome e o modelo que mudam numa linha "antes → depois", com a seta, como em "Alterar lembrete"', () => {
    const out = html(editar({ depois: { ...ANTES, nome: 'Recados da Ana', modelo: 'sonnet' } }))
    for (const [nome, antes, depois] of [
      ['nome', 'Recados', 'Recados da Ana'],
      ['modelo', 'Haiku', 'Sonnet'],
    ] as const) {
      const trecho = campo(out, nome)
      expect(trecho).toContain('data-atendimento-editar-muda=""')
      expect(trecho).toContain('lucide-arrow-right')
      expect(texto(trecho)).toContain(`${antes}${depois}`)
      expect(trecho).not.toContain('Antes:')
      expect(tag(trecho, 'data-atendimento-editar-depois')).toContain('text-title')
    }
    // Regras, tom e "nunca" não mudam.
    expect(campo(out, 'regras')).not.toContain('data-atendimento-editar-muda')
    expect(out).not.toContain('style=')
  })

  it('CA8: "Vale em 1 conversa…" no singular e "Não está ligado em nenhuma conversa." sem conversas', () => {
    expect(texto(html(editar({ vale: 1 })))).toContain('Vale em 1 conversa, a partir da próxima mensagem.')
    const zero = html(editar({ vale: 0 }))
    expect(texto(zero)).toContain('Não está ligado em nenhuma conversa.')
    expect(zero).toContain('data-atendimento-editar-vale="0"')
  })

  it('CA9 (quadro 02): o "Editar" abre os campos do depois, com o antes acima dos que mudam, os contadores e "Cancelar"', () => {
    const out = editando(editar())
    const lido = texto(out)
    expect(out).toContain('data-editing=""')
    expect(tag(out, 'data-atendimento-editar-input="nome"')).toContain('value="Recados"')
    expect(tag(out, 'data-atendimento-editar-input="tom"')).toContain(`value="${TOM}"`)
    expect(out).toMatch(new RegExp(`data-atendimento-editar-input="regras"[^>]*>${R_DEPOIS}</textarea>`))
    expect(out).toMatch(new RegExp(`data-atendimento-editar-input="nunca"[^>]*>${N_DEPOIS}</textarea>`))
    expect(tag(out, 'data-atendimento-editar-modelo="haiku"')).toContain('aria-pressed="true"')
    expect(tag(out, 'data-atendimento-editar-modelo="sonnet"')).toContain('aria-pressed="false"')
    // O antes fica acima, só para leitura, nos campos que mudam; nos outros, não.
    expect(texto(campo(out, 'regras'))).toContain(`Antes:${R_ANTES}`)
    expect(texto(campo(out, 'nunca'))).toContain(`Antes:${N_ANTES}`)
    expect(campo(out, 'nome')).not.toContain('Antes:')
    expect(campo(out, 'tom')).not.toContain('Antes:')
    expect(lido).toContain(`${R_DEPOIS.length}/8.000`)
    expect(lido).toContain(`${N_DEPOIS.length}/2.000`)
    for (const rotulo of ['Nome', 'Regras', 'Tom', 'Nunca diga ou prometa', 'Modelo']) expect(lido).toContain(rotulo)
    expect(lido).toContain('Cancelar')
    expect(out).not.toContain('data-action="chat-action-edit"')
    expect(tag(out, 'data-action="chat-action-atendimento-editar-salvar"')).not.toContain('disabled=""')
    expect(lido).toContain('Vale em 2 conversas, a partir da próxima mensagem.')
    expect(out).not.toContain('style=')
  })

  it('CA9: "Salvar alterações" manda os cinco campos da tela (os do "Editar", se aberto); travado com aviso, sem mudança ou sem regras', () => {
    const card = editar()
    const form = { ...atendimentoCardForm(card.depois ?? ANTES), regras: `${R_DEPOIS} Se pedirem o endereço, informar só a cidade.` }
    expect(atendimentoEditarPedido(ANTES, form)).toEqual({ campos: { nome: 'Recados', regras: form.regras, tom: TOM, nunca: N_DEPOIS, modelo: 'haiku' } })
    expect(atendimentoEditarPedido(card.depois ?? ANTES, null)).toEqual({ campos: card.depois })
    expect(podeSalvarEdicao(card, null)).toBe(true)
    expect(podeSalvarEdicao(card, form)).toBe(true)
    expect(podeSalvarEdicao(card, { ...form, regras: '  ' })).toBe(false)
    expect(podeSalvarEdicao(card, { ...form, nome: '' })).toBe(false)
    // De volta ao agente de hoje (com espaços nas pontas): nada muda.
    expect(podeSalvarEdicao(card, { ...atendimentoCardForm(ANTES), regras: ` ${R_ANTES} ` })).toBe(false)
    expect(podeSalvarEdicao(editar({ status: 'done' }), null)).toBe(false)
    expect(podeSalvarEdicao(editar({ error: ATENDIMENTO_AGENTE_NADA_MUDA_TEXT, depois: ANTES }), null)).toBe(false)
    // O nome já usado trava até o nome mudar (outra caixa não conta); "nada muda" destrava quando um campo muda.
    const nome = editar({ depois: { ...ANTES, nome: 'Cadastro Aurora' }, error: ATENDIMENTO_NOME_EXISTE_TEXT })
    expect(podeSalvarEdicao(nome, null)).toBe(false)
    expect(podeSalvarEdicao(nome, atendimentoCardForm({ ...ANTES, nome: 'cadastro aurora' }))).toBe(false)
    expect(podeSalvarEdicao(nome, atendimentoCardForm({ ...ANTES, nome: 'Recados da Ana' }))).toBe(true)
    const nada = editar({ depois: ANTES, error: ATENDIMENTO_AGENTE_NADA_MUDA_TEXT })
    expect(podeSalvarEdicao(nada, atendimentoCardForm(ANTES))).toBe(false)
    expect(podeSalvarEdicao(nada, atendimentoCardForm({ ...ANTES, modelo: 'sonnet' }))).toBe(true)
    expect([...atendimentoEditarMudancas(ANTES, { ...ANTES, tom: '' })]).toEqual(['tom'])
  })

  it('CA9 (quadro 03): "Nada muda" no lugar da linha das conversas, com "Salvar alterações" desabilitado e "Editar"', () => {
    const out = html(editar({ depois: ANTES, error: ATENDIMENTO_AGENTE_NADA_MUDA_TEXT }))
    expect(tag(out, 'data-atendimento-editar-aviso="nada"')).toBeTruthy()
    expect(texto(out)).toContain('Nada muda: o agente já está assim.')
    expect(out).not.toContain('data-atendimento-editar-vale')
    expect(out).not.toContain('data-atendimento-editar-muda')
    expect(tag(out, 'data-action="chat-action-atendimento-editar-salvar"')).toContain('disabled=""')
    expect(out).toContain('data-action="chat-action-edit"')
    // Aberto o "Editar" com os campos iguais ao de hoje, o aviso continua.
    expect(editando(editar({ depois: ANTES, error: ATENDIMENTO_AGENTE_NADA_MUDA_TEXT }))).toContain('data-atendimento-editar-aviso="nada"')
    expect(out).not.toContain('style=')
  })

  it('CA9 (quadro 03): o nome já usado em "antes → depois" com o aviso em --rec sob o Nome, a linha das conversas e o botão desabilitado', () => {
    const out = html(editar({ depois: { ...ANTES, nome: 'Cadastro Aurora' }, error: ATENDIMENTO_NOME_EXISTE_TEXT }))
    const nome = campo(out, 'nome')
    expect(texto(nome)).toContain('RecadosCadastro Aurora')
    expect(nome).toContain('data-atendimento-editar-aviso="nome"')
    expect(tag(nome, 'data-atendimento-editar-aviso="nome"')).toContain('text-rec')
    expect(texto(nome)).toContain('Já existe um agente com esse nome.')
    expect(out).toContain('data-atendimento-editar-vale="2"')
    expect(tag(out, 'data-action="chat-action-atendimento-editar-salvar"')).toContain('disabled=""')
    expect(out).toContain('data-action="chat-action-edit"')
    expect(out).not.toContain('style=')
  })

  it('CA9 (quadro 03): o agente que não existe só com o aviso em --rec, sem campos, sem "Editar" e com o botão desabilitado', () => {
    const out = html(editar({ citado: 'Recepção', agente: null, antes: null, depois: null, vale: 0, error: ATENDIMENTO_AGENTE_CITADO_TEXT }))
    const lido = texto(out)
    expect(lido).toContain('Editar agente de atendimento · Recepção')
    expect(tag(out, 'data-atendimento-editar-aviso="agente"')).toContain('text-rec')
    expect(lido).toContain('O agente citado não existe. Confira o nome em Automações › Atendimento.')
    expect(out).not.toContain('data-atendimento-editar-campo')
    expect(out).not.toContain('data-atendimento-editar-vale')
    expect(out).not.toContain('data-action="chat-action-edit"')
    expect(tag(out, 'data-action="chat-action-atendimento-editar-salvar"')).toContain('disabled=""')
    expect(lido).toContain('Descartar')
    expect(podeSalvarEdicao(editar({ agente: null, antes: null, depois: null, error: ATENDIMENTO_AGENTE_CITADO_TEXT }), null)).toBe(false)
    expect(out).not.toContain('style=')
  })

  it('CA10 (quadro 03): salvo, os valores em cinza, o resultado e o atalho para Automações › Atendimento, sem botões', () => {
    const out = html(editar({ status: 'done', result: ATENDIMENTO_AGENTE_ATUALIZADO_TEXT }))
    const lido = texto(out)
    expect(out).toContain('data-chat-action-status="done"')
    expect(lido).toContain('Editar agente de atendimento · Recados')
    expect(lido).toContain(`Antes:${R_ANTES}Depois:${R_DEPOIS}`)
    expect(tag(campo(out, 'regras'), 'data-atendimento-editar-depois')).toContain('text-text-muted')
    expect(tag(campo(out, 'tom'), 'data-atendimento-editar-valor')).toContain('text-text-muted')
    expect(lido).toContain('Agente de atendimento atualizado')
    expect(out).toContain('data-action="chat-action-atendimento-open-automacoes"')
    expect(lido).toContain('Abrir em Automações › Atendimento')
    expect(out).not.toContain('data-action="chat-action-atendimento-editar-salvar"')
    expect(out).not.toContain('data-action="chat-action-edit"')
    expect(out).not.toContain('data-action="chat-action-dismiss"')
    expect(out).not.toContain('data-atendimento-editar-vale')
    expect(out).not.toContain('style=')
  })

  it('com falha no clique, os campos em cinza e a frase do main; descartado, "Descartado"', () => {
    const falhou = html(editar({ status: 'failed', error: 'Não encontrado. Atualize a tela.' }))
    expect(falhou).toContain('data-chat-action-error')
    expect(texto(falhou)).toContain('Não encontrado. Atualize a tela.')
    expect(falhou).not.toContain('data-action="chat-action-atendimento-editar-salvar"')
    const descartado = html(editar({ status: 'dismissed', result: 'Descartado' }))
    expect(texto(descartado)).toContain('Descartado')
    expect(descartado).not.toContain('data-action="chat-action-atendimento-open-automacoes"')
  })
})

describe('renderer: o nome de outro agente digitado no "Editar" (contrato 238, devolução)', () => {
  const agente = (id: string, name: string) => ({ id, name, instructions: 'x', tone: '', never: '', model: 'haiku' as const, createdAt: '2026-12-16T14:00:00.000Z', updatedAt: '2026-12-16T14:00:00.000Z' })
  const AGENTES = [agente('ag-1', 'Recados'), agente('ag-2', 'Cadastro Aurora')]
  const comLista = (): void => useAtendimento.setState({ loaded: true, state: { agents: AGENTES, bindings: [], pausedAll: false, riskAcceptedAt: null } as unknown as AtendimentoState })
  afterEach(() => useAtendimento.setState({ loaded: false, state: null }))

  it('o nome de outro agente (sem caixa, com espaços) no "Editar": aviso sob o Nome e "Salvar alterações" desabilitado', () => {
    comLista()
    // A proposta não avisava (o nome foi digitado no "Editar"): o form começa no depois, que aqui já traz o nome tomado.
    const out = editando(editar({ depois: { ...ANTES, regras: R_DEPOIS, nome: '  cadastro AURORA ' } }))
    const nome = campo(out, 'nome')
    expect(nome).toContain('data-atendimento-editar-aviso="nome"')
    expect(tag(nome, 'data-atendimento-editar-aviso="nome"')).toContain('text-rec')
    expect(texto(nome)).toContain('Já existe um agente com esse nome.')
    expect(tag(out, 'data-action="chat-action-atendimento-editar-salvar"')).toContain('disabled=""')
    expect(out).not.toContain('style=')
  })

  it('o nome do próprio agente (com outra caixa) e um nome livre não travam', () => {
    comLista()
    for (const nomeAtual of ['Recados', 'RECADOS', 'Recados da Ana']) {
      const out = editando(editar({ depois: { ...ANTES, regras: R_DEPOIS, nome: nomeAtual } }))
      expect(out, nomeAtual).not.toContain('data-atendimento-editar-aviso="nome"')
      expect(tag(out, 'data-action="chat-action-atendimento-editar-salvar"'), nomeAtual).not.toContain('disabled=""')
    }
  })

  it('as contas: a mesma chave do main, ignorando o próprio agente; sem a lista, não trava por aqui', () => {
    expect(atendimentoEditarNomeDeOutro(AGENTES, 'ag-1', ' cadastro aurora ')).toBe(true)
    expect(atendimentoEditarNomeDeOutro(AGENTES, 'ag-1', 'recados')).toBe(false)
    expect(atendimentoEditarNomeDeOutro(AGENTES, 'ag-1', 'Recepção')).toBe(false)
    const form = atendimentoCardForm({ ...ANTES, regras: R_DEPOIS, nome: 'Cadastro Aurora' })
    expect(podeSalvarEdicao(editar(), form, AGENTES)).toBe(false)
    expect(podeSalvarEdicao(editar(), { ...form, nome: 'Recados' }, AGENTES)).toBe(true)
    expect(podeSalvarEdicao(editar(), form)).toBe(true)
  })
})
