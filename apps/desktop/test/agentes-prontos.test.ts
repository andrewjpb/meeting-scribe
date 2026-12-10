// Contrato 216 (CA1, CA2 e o adendo A2): os 18 agentes prontos como conteúdo fixo. O texto é comparado com o anexo
// `docs/specs/_archive/agentes-personagem/agentes-prontos.md` (o teste lê o arquivo); cada pedido passa pelo mesmo esquema de
// entrada de um agente feito à mão e nasce com as fontes desligadas, sem agendamento e sem conversa.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { AGENTES_PRONTOS, modeloComoPedido, modelosDoTipo, nomeLivre, SEMEADOS_NA_INSTALACAO, type ModeloAtendimento, type ModeloAutomacao, type ModeloPronto } from '../src/shared/agentes-prontos'
import { ATENDIMENTO_NAME_MAX } from '../src/shared/atendimento'
import { atendimentoAgentInputSchema } from '../src/shared/atendimento-schema'
import { AGENT_NAME_MAX, isOfferedModel } from '../src/shared/automations'
import { agentInputSchema } from '../src/shared/automations-schema'
import { CHARACTER_IDS, characterById, type CharacterId } from '../src/shared/personagens'

const ANEXO = readFileSync(resolve(import.meta.dirname, '../../../docs/specs/_archive/agentes-personagem/agentes-prontos.md'), 'utf8')

/** Do anexo, por id: o jeito, a descrição, as instruções (primeiro bloco `text`) e o "Nunca diga ou prometa". */
const secoes = new Map(
  ANEXO.split(/\n## \d+\. /)
    .slice(1)
    .map((secao) => {
      const id = /\(`(\w+)`\)/.exec(secao)?.[1] ?? ''
      const blocos = [...secao.matchAll(/```text\n([\s\S]*?)\n```/g)].map((match) => match[1] ?? '')
      return [
        id,
        {
          nome: /^(\S+) \(/.exec(secao)?.[1] ?? '',
          jeito: /\*\*Jeito(?: \(Tom\))?:\*\* (.*)/.exec(secao)?.[1] ?? '',
          descricao: /\*\*Descrição:\*\* (.*)/.exec(secao)?.[1] ?? '',
          nota: /\*\*Nota da galeria:\*\* (.*)/.exec(secao)?.[1] ?? null,
          instrucoes: blocos[0] ?? '',
          never: blocos[1] ?? null,
        },
      ] as const
    }),
)

const modelo = (id: CharacterId): ModeloPronto => AGENTES_PRONTOS.find((item) => item.id === id) as ModeloPronto
const automacao = (id: CharacterId): ModeloAutomacao => modelo(id) as ModeloAutomacao
const instrucoes = (item: ModeloPronto): string => item.agente.instructions

describe('CA1: os 18 modelos, iguais ao catálogo e ao anexo', () => {
  it('são 18, um por id, na ordem de CHARACTER_IDS; atendimento só em atendente, vendas e suporte', () => {
    expect(AGENTES_PRONTOS).toHaveLength(18)
    expect(AGENTES_PRONTOS.map((item) => item.id)).toEqual([...CHARACTER_IDS])
    expect(AGENTES_PRONTOS.filter((item) => item.tipo === 'atendimento').map((item) => item.id)).toEqual(['atendente', 'vendas', 'suporte'])
    expect(modelosDoTipo('automacoes')).toHaveLength(15)
    expect(modelosDoTipo('atendimento')).toHaveLength(3)
  })

  it('nome e jeito iguais ao catálogo; descrição, nota, instruções e "Nunca" palavra por palavra do anexo', () => {
    expect(secoes.size).toBe(18)
    for (const item of AGENTES_PRONTOS) {
      const anexo = secoes.get(item.id)
      expect(anexo, item.id).toBeDefined()
      const { nome, jeito } = characterById(item.id)
      expect(item.agente.name, item.id).toBe(nome)
      expect(item.agente.name, item.id).toBe(anexo?.nome)
      expect(item.agente.tone, item.id).toBe(jeito)
      expect(item.agente.tone, item.id).toBe(anexo?.jeito)
      expect(item.descricao, item.id).toBe(anexo?.descricao)
      expect(item.nota, item.id).toBe(anexo?.nota)
      expect(instrucoes(item), item.id).toBe(anexo?.instrucoes)
      if (item.tipo === 'atendimento') expect(item.agente.never, item.id).toBe(anexo?.never)
      else expect(item.agente.description, item.id).toBe(anexo?.descricao)
    }
  })

  it('a nota: "Precisa da fonte Internet ligada." só na Tuca, e as três dos papéis sensíveis', () => {
    expect(AGENTES_PRONTOS.filter((item) => item.precisa.length > 0).map((item) => [item.id, item.precisa])).toEqual([['pesquisa', ['internet']]])
    expect(Object.fromEntries(AGENTES_PRONTOS.filter((item) => item.nota).map((item) => [item.id, item.nota]))).toEqual({
      pesquisa: 'Precisa da fonte Internet ligada.',
      financeiro: 'Organiza e resume. Não recomenda investimento.',
      juridico: 'Organiza e resume. Não dá parecer jurídico.',
      saude: 'Organiza e resume. Não dá diagnóstico.',
    })
  })

  it('cada modelo passa pelo esquema de entrada do tipo dele', () => {
    for (const item of AGENTES_PRONTOS) {
      const pedido = modeloComoPedido(item, [])
      const schema = item.tipo === 'automacoes' ? agentInputSchema : atendimentoAgentInputSchema
      expect(schema.safeParse(pedido).success, item.id).toBe(true)
    }
  })

  it('R16: financeiro, jurídico e saúde trazem a trava e mandam procurar o profissional', () => {
    const travas: [CharacterId, string][] = [
      ['financeiro', 'não recomenda investimento'],
      ['juridico', 'não dá parecer jurídico'],
      ['saude', 'não dá diagnóstico'],
    ]
    for (const [id, trava] of travas) {
      const texto = instrucoes(modelo(id))
      expect(texto, id).toContain(trava)
      expect(/procurar|levar .* a um/.test(texto), id).toBe(true)
    }
  })

  it('nenhuma instrução manda enviar, publicar, agendar nem reservar', () => {
    for (const item of AGENTES_PRONTOS) {
      for (const palavra of ['envie', 'enviar', 'publique', 'agende', 'reserve']) expect(instrucoes(item).toLocaleLowerCase('pt-BR'), `${item.id}: ${palavra}`).not.toContain(palavra)
    }
  })
})

describe('CA2: o pedido de criar a partir do modelo', () => {
  it('a Cora vira um agente comum, parado e com as fontes desligadas', () => {
    expect(modeloComoPedido(automacao('analise'), [])).toMatchObject({
      id: null,
      name: 'Cora',
      character: 'analise',
      fromTemplate: 'analise',
      tone: 'Atenta e ponderada, mostra os números antes da opinião.',
      model: 'sonnet',
      scope: { kind: '30d' },
      web: false,
      funil: false,
      tarefas: false,
      output: { kind: 'chat' },
    })
  })

  it('nome livre: "Cora 2", "Cora 3" sem diferenciar maiúsculas', () => {
    expect(modeloComoPedido(automacao('analise'), ['Cora']).name).toBe('Cora 2')
    expect(modeloComoPedido(automacao('analise'), ['Cora', 'cora 2']).name).toBe('Cora 3')
    expect(modeloComoPedido(modelo('vendas') as ModeloAtendimento, ['jaci']).name).toBe('Jaci 2')
  })

  it('nomeLivre nunca passa do limite do tipo (40 e 60)', () => {
    for (const max of [AGENT_NAME_MAX, ATENDIMENTO_NAME_MAX]) {
      const longo = 'x'.repeat(max)
      const existentes = [longo, ...Array.from({ length: 12 }, (_, index) => `${'x'.repeat(max - String(index + 2).length - 1)} ${index + 2}`)]
      const nome = nomeLivre(longo, existentes, max)
      expect(nome.length).toBeLessThanOrEqual(max)
      expect(existentes.map((item) => item.toLowerCase())).not.toContain(nome.toLowerCase())
      expect(nome.endsWith(' 14')).toBe(true)
    }
  })

  it('Beto: Sonnet, 7 dias; Bia: Haiku, todas; Tuca: Sonnet, 30 dias, internet desligada', () => {
    expect(modeloComoPedido(automacao('reunioes'), [])).toMatchObject({ name: 'Beto', model: 'sonnet', scope: { kind: '7d' } })
    expect(modeloComoPedido(automacao('agenda'), [])).toMatchObject({ name: 'Bia', model: 'haiku', scope: { kind: 'all' } })
    expect(modeloComoPedido(automacao('pesquisa'), [])).toMatchObject({ name: 'Tuca', model: 'sonnet', scope: { kind: '30d' }, web: false })
  })

  it('a cópia não é uma referência ao modelo (N7): mudar o pedido não muda o modelo', () => {
    const pedido = modeloComoPedido(automacao('analise'), [])
    pedido.scope.kind = 'all'
    pedido.output.kind = 'note'
    expect(automacao('analise').agente.scope.kind).toBe('30d')
    expect(automacao('analise').agente.output.kind).toBe('chat')
  })
})

describe('adendo A2: agente pronto nasce seguro', () => {
  it('Automações: perfil e modelo oferecidos, sem fonte, sem MCP, resposta no Assistente', () => {
    for (const item of modelosDoTipo('automacoes')) {
      const pedido = modeloComoPedido(item, [])
      expect(isOfferedModel(pedido.profile, pedido.model), item.id).toBe(true)
      expect({ web: pedido.web, funil: pedido.funil, tarefas: pedido.tarefas, mcpServers: pedido.mcpServers, output: pedido.output, thinkMore: pedido.thinkMore }, item.id).toEqual({
        web: false,
        funil: false,
        tarefas: false,
        mcpServers: [],
        output: { kind: 'chat' },
        thinkMore: false,
      })
      expect({ character: pedido.character, fromTemplate: pedido.fromTemplate }).toEqual({ character: item.id, fromTemplate: item.id })
    }
  })

  it('atendimento: o pedido é só o agente (nenhuma conversa, modo ou aceite de risco viaja junto)', () => {
    for (const item of modelosDoTipo('atendimento')) {
      const pedido = modeloComoPedido(item, [])
      expect(Object.keys(pedido).sort(), item.id).toEqual(['character', 'fromTemplate', 'id', 'instructions', 'model', 'name', 'never', 'tone'])
      expect(pedido.character).toBe(item.id)
    }
  })

  it('os seis da instalação nova, na ordem da R14', () => {
    expect(SEMEADOS_NA_INSTALACAO).toEqual({ automacoes: ['reunioes', 'agenda', 'pesquisa'], atendimento: ['atendente', 'vendas', 'suporte'] })
  })
})
