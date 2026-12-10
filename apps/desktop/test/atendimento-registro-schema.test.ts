// Contrato 227 (atendimento-historico-detalhado, CA9 a CA11): o esquema de uma linha de `atendimentos.jsonl` e o do
// pedido da lista. O de disco aceita e guarda a chave de uma versão mais nova; o que sai para o app só tem as chaves
// conhecidas. O pedido é estrito.
import { describe, expect, it } from 'vitest'
import { ATENDIMENTO_TEMA_MAX } from '../src/shared/atendimento'
import { atendimentoConhecido, atendimentoRegistroSchema, atendimentosListRequestSchema } from '../src/shared/atendimento-schema'

const AT = '2026-12-10T12:00:00.000Z'
const CHAT = '5511999990000@s.whatsapp.net'

const minimo = { id: '3EB0A1B2C3D4E5F6', chatId: CHAT, agentId: 'ag-1', desfecho: 'nao-respondeu', chegouEm: AT, mensagens: 1, registradoEm: AT } as const
const completo = {
  ...minimo,
  mensagens: 3,
  respondidoEm: AT,
  encerradoEm: AT,
  semResposta: 'limite',
  ate: AT,
  limite: 'conversa-hora',
  tema: 'Segunda via do boleto',
  detalhe: 'Limite da conversa na hora',
  proposta: 'enviada',
  cortado: 'contato',
} as const

describe('atendimentoRegistroSchema (contrato 227)', () => {
  it('CA9: aceita o registro mínimo e o completo', () => {
    expect(atendimentoRegistroSchema.parse(minimo)).toEqual(minimo)
    expect(atendimentoRegistroSchema.parse(completo)).toEqual(completo)
  })

  it('CA9: guarda a chave desconhecida no parse; atendimentoConhecido a remove', () => {
    const lido = atendimentoRegistroSchema.parse({ ...completo, futuro: { a: 1 } })
    expect(lido).toMatchObject({ futuro: { a: 1 } })
    expect(atendimentoConhecido(lido)).toEqual(completo)
    expect(Object.keys(atendimentoConhecido(lido))).not.toContain('futuro')
  })

  it('CA10: recusa mensagens 0 ou fracionário, tema longo, desfecho e semResposta fora da lista, chegouEm sem data e id vazio', () => {
    const invalidos: Record<string, unknown>[] = [
      { mensagens: 0 },
      { mensagens: 1.5 },
      { tema: 'x'.repeat(ATENDIMENTO_TEMA_MAX + 1) },
      { desfecho: 'ignorou' },
      { semResposta: 'cansou' },
      { chegouEm: 'ontem' },
      { id: '' },
    ]
    for (const campo of invalidos) expect(atendimentoRegistroSchema.safeParse({ ...minimo, ...campo }).success, JSON.stringify(campo)).toBe(false)
    // O limite do tema vale até o último caractere.
    expect(atendimentoRegistroSchema.safeParse({ ...minimo, tema: 'x'.repeat(ATENDIMENTO_TEMA_MAX) }).success).toBe(true)
  })
})

describe('atendimentosListRequestSchema (contrato 227)', () => {
  it('CA11: aceita undefined, {} e um pedido com todos os filtros', () => {
    expect(atendimentosListRequestSchema.safeParse(undefined).success).toBe(true)
    expect(atendimentosListRequestSchema.safeParse({}).success).toBe(true)
    expect(atendimentosListRequestSchema.safeParse({ chatId: CHAT, agentId: 'ag-1', desfecho: 'passou', periodo: '7d', limit: 1000 }).success).toBe(true)
  })

  it('CA11: recusa chave extra, limit 0 e 1001 e periodo fora da lista', () => {
    expect(atendimentosListRequestSchema.safeParse({ futuro: 1 }).success).toBe(false)
    expect(atendimentosListRequestSchema.safeParse({ limit: 0 }).success).toBe(false)
    expect(atendimentosListRequestSchema.safeParse({ limit: 1001 }).success).toBe(false)
    expect(atendimentosListRequestSchema.safeParse({ periodo: 'ano' }).success).toBe(false)
  })
})
