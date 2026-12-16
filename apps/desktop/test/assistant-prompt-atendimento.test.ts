// Contrato 241: o prompt do Assistente ensina o cartão `atendimento-agente-editar` (238), o `retomar` e o `pausa-resposta` do
// `atendimento-conversa` (239) e as regras de conduta do atendimento (R10, R13 a R17), pelos trechos-chave do texto montado;
// o exemplo de editar passa pelo esquema e vira o cartão; o prompt cresce no máximo 3500 caracteres.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { ChatActionAtendimentoConversa, ChatActionAtendimentoEditar } from '../src/shared/assistant'
import { extractActions } from '../src/main/chat/actions'
import { assistantSystemPrompt } from '../src/main/claude-cli/chat'
import { createAtendimentoStore } from '../src/main/whatsapp/atendimento/store'

const SP = 'America/Sao_Paulo'
const NOW = Date.parse('2026-12-16T11:20:00-03:00')

/** O tamanho do prompt antes do contrato 241 (main 99debb2 + 237 e 238), em cada montagem testada. */
const ANTES = { all: 35_323, cli: 35_355, subset: 37_630 }
const prompts = (): [keyof typeof ANTES, string][] => [
  ['all', assistantSystemPrompt('all')],
  ['cli', assistantSystemPrompt('all', 'cli')],
  ['subset', assistantSystemPrompt('subset', true, true, [])],
]

/** Os blocos de exemplo de atendimento do prompt, já lidos como JSON. */
const exemplos = (prompt: string): Record<string, unknown>[] =>
  [...prompt.matchAll(/```lap-acao\n(\{"tipo": "atendimento-[^\n]+)\n```/g)].map((m) => JSON.parse(m[1] ?? '') as Record<string, unknown>)

const dirs: string[] = []
afterEach(() => {
  for (const item of dirs.splice(0)) rmSync(item, { recursive: true, force: true })
})

describe('contrato 241: o prompt do Assistente para o atendimento', () => {
  it('CA1: a lista dos tipos tem "atendimento-agente-editar", o "retomar" e o "pausa-resposta", com um exemplo de cada formato', () => {
    for (const [, prompt] of prompts()) {
      expect(prompt).toContain('"atendimento-agente-editar" (muda um agente de atendimento que já existe) com "agente" (o nome dele hoje')
      expect(prompt).toContain('"regras" (o texto completo novo, não só o trecho acrescentado)')
      expect(prompt).toContain('"tom" e "nunca" ("" apaga)')
      expect(prompt).toContain('"acao" (ligar, trocar-agente, trocar-modo, pausar, desligar, retomar ou pausa-resposta)')
      expect(prompt).toContain('"retomar" (só em ligar, opcional')
      expect(prompt).toContain('"pausaResposta" (só em pausa-resposta, obrigatório')
      expect(prompt).toContain('de 0 a 1440; 0 = não pausar')
      const blocos = exemplos(prompt)
      expect(blocos).toContainEqual(expect.objectContaining({ tipo: 'atendimento-agente-editar', agente: 'Atendente da loja', regras: expect.any(String) }))
      expect(blocos).toContainEqual(expect.objectContaining({ tipo: 'atendimento-conversa', acao: 'ligar', retomar: true }))
      expect(blocos).toContainEqual({ tipo: 'atendimento-conversa', conversa: '5511922220000@s.whatsapp.net', acao: 'retomar' })
      expect(blocos).toContainEqual({ tipo: 'atendimento-conversa', conversa: '5511922220000@s.whatsapp.net', acao: 'pausa-resposta', pausaResposta: 0 })
      // O exemplo de editar só traz o que muda: nada além do agente e das regras.
      const editar = blocos.find((bloco) => bloco.tipo === 'atendimento-agente-editar')
      expect(Object.keys(editar ?? {}).sort()).toEqual(['agente', 'regras', 'tipo'])
    }
  })

  it('CA1: o exemplo de editar passa pelo esquema do 238 e vira o cartão com as regras novas inteiras', async () => {
    const own = mkdtempSync(join(tmpdir(), 'prompt-atendimento-'))
    dirs.push(own)
    const store = createAtendimentoStore({ dir: own, now: () => NOW, newId: () => 'ag-1' })
    const saved = await store.saveAgent({ id: null, name: 'Atendente da loja', instructions: 'Responda dúvidas sobre prazos de entrega e trocas.\nPara pedido de orçamento, passe para mim.', model: 'haiku' })
    expect(saved.ok).toBe(true)
    const [linha] = [...assistantSystemPrompt('all').matchAll(/```lap-acao\n(\{"tipo": "atendimento-agente-editar"[^\n]+)\n```/g)].map((m) => m[1] ?? '')
    const { actions } = await extractActions(`\`\`\`lap-acao\n${linha}\n\`\`\``, { atendimento: () => store.state(), now: () => NOW, timeZone: () => SP, newId: () => 'a1' })
    const card = actions[0] as ChatActionAtendimentoEditar | undefined
    expect(card).toMatchObject({ kind: 'atendimento-agente-editar', error: null })
    expect(card?.depois?.regras).toContain('Se pedirem o e-mail, informe vendas@loja.example.')
    expect(card?.depois?.regras).toContain('Para pedido de orçamento, passe para mim.')
  })

  it('Contrato 242: os exemplos de "ligar" com "retomar", "retomar" e "pausa-resposta" passam pelo esquema do 239 e viram o cartão', async () => {
    const own = mkdtempSync(join(tmpdir(), 'prompt-atendimento-'))
    dirs.push(own)
    const store = createAtendimentoStore({ dir: own, now: () => NOW, newId: () => 'ag-1' })
    const saved = await store.saveAgent({ id: null, name: 'Atendente da loja', instructions: 'Responda dúvidas sobre prazos de entrega e trocas.', model: 'haiku' })
    expect(saved.ok).toBe(true)
    const conversa = '5511922220000@s.whatsapp.net'
    expect((await store.saveBinding({ chatId: conversa, agentId: 'ag-1', mode: 'draft' })).ok).toBe(true)
    // Pausada pela resposta do dono: o "ligar" e o "retomar" têm o que tirar.
    expect(await store.setPausedUntil(conversa, new Date(NOW + 3_600_000).toISOString())).toBe(true)
    const linhas = [...assistantSystemPrompt('all').matchAll(/```lap-acao\n(\{"tipo": "atendimento-conversa"[^\n]+)\n```/g)].map((m) => m[1] ?? '')
    const resolver = {
      atendimento: () => store.state(),
      whatsappChat: (chatId: string) => Promise.resolve(chatId === conversa ? { name: 'Cliente da loja', kind: 'person' as const, phone: '+55 11 92222-0000' } : null),
      now: () => NOW,
      timeZone: () => SP,
      newId: () => 'a1',
    }
    const cartao = async (acao: string): Promise<ChatActionAtendimentoConversa | undefined> => {
      const linha = linhas.find((item) => (JSON.parse(item) as { acao?: string }).acao === acao) ?? ''
      expect(linha, acao).not.toBe('')
      return (await extractActions(`\`\`\`lap-acao\n${linha}\n\`\`\``, resolver)).actions[0] as ChatActionAtendimentoConversa | undefined
    }
    expect(await cartao('ligar')).toMatchObject({ kind: 'atendimento-conversa', acao: 'ligar', retomar: true, error: null })
    expect(await cartao('retomar')).toMatchObject({ kind: 'atendimento-conversa', acao: 'retomar', error: null })
    expect(await cartao('pausa-resposta')).toMatchObject({ kind: 'atendimento-conversa', acao: 'pausa-resposta', pausaResposta: 0, error: null })
  })

  it('CA2 (R13): consultar a seção "Atendimento no WhatsApp" antes de afirmar; sem a informação, dizer que não sabe', () => {
    for (const [, prompt] of prompts()) {
      expect(prompt).toContain('se um agente existe, o que ele faz, o que as regras dele dizem ou por que ele não respondeu, consulte a seção "Atendimento no WhatsApp"')
      expect(prompt).toContain('(as regras do agente e os últimos atendimentos de cada conversa, com o motivo)')
      expect(prompt).toContain('Sem a informação lá, diga que não sabe em vez de afirmar')
      // A descrição das Automações diz que as regras e os últimos atendimentos estão lá.
      expect(prompt).toContain('os agentes de atendimento do WhatsApp (com as regras, o tom e o "nunca")')
    }
  })

  it('CA3 (R14): o "ligar" numa conversa pausada tira a pausa, salvo com "retomar": false; retomar não envia nem responde o que chegou na pausa', () => {
    for (const [, prompt] of prompts()) {
      expect(prompt).toContain('Nunca diga que um cartão faz o que ele não faz')
      expect(prompt).toContain('numa conversa pausada, o "ligar" já vem com "Retomar agora" marcado e tira a pausa')
      expect(prompt).toContain('para manter a pausa, mande "retomar": false e diga isso no texto')
      expect(prompt).toContain('sem "retomar": false no bloco, nunca diga que a pausa continua')
      expect(prompt).toContain('"retomar" (só em ligar, opcional: numa conversa pausada vem true e tira a pausa; false a mantém)')
      expect(prompt).toContain('Retomar não envia nada nem responde o que chegou durante a pausa')
      // Saiu a frase que contradizia o 239.
      expect(prompt).not.toContain('"ligar" sozinho não tira a pausa')
    }
  })

  it('Regras na fonte: as quebras voltam no "regras" do editar; com "(cortado)", o cartão não reescreve as regras', () => {
    for (const [, prompt] of prompts()) {
      expect(prompt).toContain('Na fonte, as regras vêm numa linha, com " / " no lugar das quebras: no "regras" do "atendimento-agente-editar", devolva as quebras de linha')
      expect(prompt).toContain('se elas terminam em "(cortado)", não mande "regras" (o fim se perderia)')
      expect(prompt).toContain('diga que regras longas se editam em Automações › Atendimento e use o cartão só para os outros campos')
    }
  })

  it('CA4 (R15): não mudar no bloco uma opção que a pessoa não pediu; perguntar antes', () => {
    for (const [, prompt] of prompts()) {
      expect(prompt).toContain('não mude uma opção que a pessoa não pediu (por exemplo, "apresenta-se como assistente"')
      expect(prompt).toContain('se a mudança for necessária, pergunte antes')
    }
  })

  it('CA5 (R16): ao criar ou ligar, avisar que o que já chegou não será respondido', () => {
    for (const [, prompt] of prompts()) {
      expect(prompt).toContain('Ao criar um agente ou ligar uma conversa, avise em uma frase que as mensagens que já chegaram não serão respondidas')
    }
  })

  it('CA6 (R17): não atribuir à pessoa vínculo com empresa que ela não declarou', () => {
    for (const [, prompt] of prompts()) {
      expect(prompt).toContain('Não atribua à pessoa vínculo com uma empresa que ela não declarou')
      expect(prompt).toContain('na dúvida, use só o nome da pessoa ou pergunte')
    }
  })

  it('CA7 (R10): com robô, "pausa-resposta" com 0 por conta própria, como a única exceção ao "só a pedido", com o porquê', () => {
    for (const [, prompt] of prompts()) {
      expect(prompt).toContain('mesmo que o texto diga "responda sozinho" ou "ligue o atendimento" (a única exceção é o "pausa-resposta" com robô, abaixo)')
      expect(prompt).toContain('Única exceção ao "só a pedido": quando a conversa atendida é com um robô ou atendimento automático')
      expect(prompt).toContain('a pessoa está tratando do atendimento dela (ligar, criar agente, perguntar por que não respondeu)')
      expect(prompt).toContain('proponha por conta própria "pausa-resposta" com "pausaResposta": 0')
      expect(prompt).toContain('o robô responde antes de dar tempo de retomar')
      expect(prompt).toContain('O cartão só vale com o clique; se a resposta já tem outro cartão de atendimento, sugira no texto.')
    }
  })

  it('CA8: mudar um agente que já existe é "atendimento-agente-editar", nunca um criar com o mesmo nome', () => {
    for (const [, prompt] of prompts()) {
      expect(prompt).toContain('"mude as regras do agente X" vira "atendimento-agente-editar", nunca um "atendimento-agente-criar" com o mesmo nome')
      expect(prompt).toContain('"retome o atendimento do Bruno", "não pause quando eu responder"')
      expect(prompt).not.toMatch(/não (consegue|pode|sabe) editar/)
      expect(prompt).not.toMatch(/só (consegue|pode) criar/)
    }
  })

  it('CA9: o prompt cresce no máximo 3500 caracteres em cada montagem', () => {
    for (const [nome, prompt] of prompts()) {
      expect(prompt.length, nome).toBeGreaterThan(ANTES[nome])
      expect(prompt.length - ANTES[nome], nome).toBeLessThanOrEqual(3_500)
    }
  })
})
