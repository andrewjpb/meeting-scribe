// Contrato 215 (CA4, CA7, quadro 06): o personagem nos cartões do Assistente que criam agente, renderizado com
// `react-dom/server` (sem DOM nos testes). O "Criar agente de atendimento" com a onça sugerida (o avatar, "Onça · Vendas",
// "Sugerido pelo Assistente" e "Trocar"), a grade aberta com os 18 e "Sem personagem", o cartão feito sem "Trocar", o
// cartão salvo antes do 215 com o padrão, e o "Criar agente de triagem" com o bloco antes do Nome. Nada de estilo inline
// (CA7; o `check-shapes.sh` nos arquivos do cartão fica em `test/assistant-personagem.test.ts`, que roda com o Node).
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import type { ChatAction, ChatActionAtendimentoCriar, ChatActionTriagemAgente } from '../../src/shared/assistant'
import { CHARACTERS, characterAlt } from '../../src/shared/personagens'
import { ActionCards } from '../../src/renderer/src/features/chat/ActionCards'
import { PersonagemNoCartao } from '../../src/renderer/src/features/chat/PersonagemNoCartao'

vi.mock('zustand', async (original) => (await import('./zustand-ssr')).withCurrentState(await original()))

const TROCAR_NOTA = 'Trocar o personagem não muda o nome nem o tom deste cartão.'

const criar = (patch: Partial<ChatActionAtendimentoCriar> = {}): ChatActionAtendimentoCriar => ({
  id: 'a1',
  kind: 'atendimento-agente-criar',
  status: 'proposed',
  result: null,
  nome: 'Jaci',
  regras: 'Responder dúvidas de preço, prazo e frete da loja.',
  tom: 'Confiante e cordial, conduz a conversa até o próximo passo.',
  nunca: 'Desconto.',
  modelo: 'sonnet',
  chat: null,
  bind: false,
  avisos: [],
  atendidaPor: null,
  agentId: null,
  bound: false,
  modo: 'draft',
  identificar: false,
  aceiteRiscoEm: null,
  personagem: 'vendas',
  personagemSugerido: true,
  error: null,
  ...patch,
})

const triagem = (patch: Partial<ChatActionTriagemAgente> = {}): ChatActionTriagemAgente => ({
  id: 't1',
  kind: 'triagem-agente',
  status: 'proposed',
  result: null,
  acao: 'criar',
  agente: null,
  tarefa: null,
  pedido: { instrucoes: null, esperaSeg: null, grupos: null },
  permissoes: ['lê só a conversa que recebeu a mensagem'],
  instrucoesPreview: '',
  avisos: [],
  personagem: 'triagem',
  personagemSugerido: false,
  error: null,
  ...patch,
})

const html = (action: ChatAction): string =>
  renderToStaticMarkup(
    <MemoryRouter>
      <ActionCards chatId="c1" index={1} actions={[action]} />
    </MemoryRouter>,
  )
/** O texto do cartão, sem as marcas (o que a pessoa lê). */
const texto = (out: string): string => out.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, '')
const conta = (out: string, pedaco: string): number => out.split(pedaco).length - 1

describe('renderer: o personagem no cartão "Criar agente de atendimento" (contrato 215, CA4)', () => {
  it('proposto com a onça sugerida: o avatar, "Onça · Vendas", "Sugerido pelo Assistente" e "Trocar" fechado, antes do Nome', () => {
    const out = html(criar())
    const lido = texto(out)
    expect(out).toContain('data-agent-avatar="vendas"')
    expect(out).toContain('src="personagens/vendas/padrao.webp"')
    expect(lido).toContain('Personagem')
    expect(lido).toContain('Onça · Vendas')
    expect(lido).toContain('Sugerido pelo Assistente')
    expect(out).toContain('data-action="chat-personagem-trocar"')
    expect(out).toMatch(/data-action="chat-personagem-trocar"[^>]*aria-expanded="false"/)
    // Fechado: só a linha.
    expect(out).not.toContain('data-personagem-opcao')
    expect(lido).not.toContain(TROCAR_NOTA)
    // Entre o título e "Nome"; o título continua só com o texto dele.
    expect(out).toContain('<span data-chat-action-title="true">Criar agente de atendimento</span>')
    expect(out.indexOf('data-personagem-cartao')).toBeGreaterThan(out.indexOf('data-chat-action-title'))
    expect(out.indexOf('data-personagem-cartao')).toBeLessThan(out.indexOf('data-chat-atendimento-valor="nome"'))
    expect(out).not.toContain('style=')
  })

  it('aberto: a grade com os 18 (rádios com o nome do bicho), a marcada, "Sem personagem" e a nota', () => {
    const out = renderToStaticMarkup(<PersonagemNoCartao valor="vendas" sugerido tipo="atendimento" onChange={() => undefined} abertoInicial />)
    const lido = texto(out)
    expect(out).toContain('role="radiogroup"')
    expect(out).toMatch(/data-action="chat-personagem-trocar"[^>]*aria-expanded="true"/)
    const opcoes = [...out.matchAll(/data-personagem-opcao="([^"]+)"/g)].map((match) => match[1])
    expect(opcoes.filter((id) => id !== 'nenhum')).toEqual(CHARACTERS.map((character) => character.id))
    expect(opcoes).toContain('nenhum')
    expect(conta(out, 'role="radio"')).toBe(18)
    for (const character of CHARACTERS) expect(out).toContain(`aria-label="${characterAlt(character.id, 'padrao')}"`)
    expect(out).toMatch(/aria-checked="true"[^>]*aria-label="Onça, vendas"/)
    expect(conta(out, 'aria-checked="true"')).toBe(1)
    // Uma parada de Tab: a casa marcada.
    expect(out).toMatch(/aria-label="Onça, vendas"[^>]*tabindex="0"/)
    expect(conta(out, 'tabindex="0"')).toBe(1)
    expect(lido).toContain(TROCAR_NOTA)
    expect(lido).toContain('Sem personagem')
    expect(out).not.toContain('style=')
  })

  it('sem personagem: o quadrado com Bot e "Sem personagem"; o padrão do tipo diz de onde veio', () => {
    const sem = renderToStaticMarkup(<PersonagemNoCartao valor={null} sugerido={false} tipo="atendimento" onChange={() => undefined} abertoInicial />)
    // A linha (antes da grade) com o quadrado do Bot, sem imagem.
    const linha = sem.slice(0, sem.indexOf('role="radiogroup"'))
    expect(linha).not.toContain('data-agent-avatar=')
    expect(linha).toContain('lucide-bot')
    expect(texto(sem)).toContain('Sem personagem')
    expect(sem).toMatch(/data-personagem-opcao="nenhum"[^>]*aria-pressed="true"/)
    expect(conta(sem, 'aria-checked="true"')).toBe(0)
    expect(texto(renderToStaticMarkup(<PersonagemNoCartao valor="atendente" sugerido={false} tipo="atendimento" onChange={() => undefined} />))).toContain('Padrão do agente de atendimento')
    expect(texto(renderToStaticMarkup(<PersonagemNoCartao valor="triagem" sugerido={false} tipo="triagem" onChange={() => undefined} />))).toContain('Padrão da triagem')
  })

  it('o cartão feito mostra o avatar e "Onça · Vendas", sem "Trocar"', () => {
    const out = html(criar({ status: 'done', agentId: 'ag-1', result: 'Agente criado' }))
    expect(out).toContain('data-agent-avatar="vendas"')
    expect(texto(out)).toContain('Onça · Vendas')
    expect(out).not.toContain('chat-personagem-trocar')
    expect(texto(out)).not.toContain('Trocar')
    expect(texto(out)).not.toContain('Sugerido pelo Assistente')
    expect(out).not.toContain('style=')
  })

  it('o cartão salvo antes do 215 abre com a capivara do padrão; o feito antes do 215 não mostra personagem', () => {
    const { personagem: _p, personagemSugerido: _s, ...antigo } = criar()
    const out = html(antigo)
    expect(out).toContain('data-agent-avatar="atendente"')
    expect(texto(out)).toContain('Capivara · Atendimento')
    expect(texto(out)).toContain('Padrão do agente de atendimento')
    const feito = html({ ...antigo, status: 'done', agentId: 'ag-1', result: 'Agente criado' })
    expect(feito).not.toContain('data-personagem-cartao')
  })
})

describe('renderer: o personagem no cartão "Criar agente de triagem" (contrato 215, CA4)', () => {
  it('criar: o bloco antes do Nome, com o tamanduá do padrão; nas outras ações, nada', () => {
    const out = html(triagem())
    expect(out).toContain('data-agent-avatar="triagem"')
    expect(texto(out)).toContain('Tamanduá · Triagem')
    expect(texto(out)).toContain('Padrão da triagem')
    expect(out).toContain('data-action="chat-personagem-trocar"')
    expect(out.indexOf('data-personagem-cartao')).toBeLessThan(out.indexOf('data-chat-triagem-valor="nome"'))
    expect(html(triagem({ acao: 'pausar', personagem: undefined, personagemSugerido: undefined }))).not.toContain('data-personagem-cartao')
    expect(html(triagem({ acao: 'editar', personagem: undefined, personagemSugerido: undefined, pedido: { instrucoes: null, esperaSeg: 45, grupos: null } }))).not.toContain('data-personagem-cartao')
    const feito = html(triagem({ status: 'done', result: 'Agente de triagem criado', personagem: 'juridico' }))
    expect(texto(feito)).toContain('Jabuti · Jurídico')
    expect(feito).not.toContain('chat-personagem-trocar')
    expect(out).not.toContain('style=')
  })
})
