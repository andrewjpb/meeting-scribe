// Contrato 224 (passagem-e-volta-de-versao, CA5, N6): os arquivos aceitam a chave de uma versão mais nova, mas o que
// chega pelos canais não. O pedido do agente das Automações (e o escopo e a saída dele), o do agente e o do vínculo do
// atendimento e o escopo da conversa recusam um objeto com uma chave desconhecida; o de disco correspondente aceita.
import { describe, expect, it } from 'vitest'
import { chatScopeSchema } from '../src/main/chat/store'
import { atendimentoBindingInputDe } from '../src/shared/atendimento'
import { atendimentoAgentInputSchema, atendimentoAgentSchema, atendimentoBindingInputSchema, atendimentoBindingSchema, atendimentoVinculoConhecido } from '../src/shared/atendimento-schema'
import { agentInputSchema, agentSchema } from '../src/shared/automations-schema'

const AT = '2026-12-10T12:00:00.000Z'
const CHAT = '5511999990000@s.whatsapp.net'

const agenteAutomacoes = {
  id: null,
  name: 'Pesquisa da semana',
  description: '',
  icon: 'search',
  color: 'blue',
  instructions: 'Liste as novidades.',
  profile: 'claude',
  model: 'sonnet',
  thinkMore: false,
  scope: { kind: 'none' },
  web: false,
  funil: false,
  tarefas: false,
  mcpServers: [],
  output: { kind: 'chat' },
}
const agenteAtendimento = { id: null, name: 'Recados', instructions: 'Anote o recado.', model: 'haiku' }

describe('os esquemas de entrada continuam estritos (contrato 224, CA5)', () => {
  it('o pedido do agente das Automações recusa chave desconhecida no topo, no escopo e na saída', () => {
    expect(agentInputSchema.safeParse(agenteAutomacoes).success).toBe(true)
    expect(agentInputSchema.safeParse({ ...agenteAutomacoes, futuro: 1 }).success).toBe(false)
    expect(agentInputSchema.safeParse({ ...agenteAutomacoes, scope: { kind: 'none', futuro: 1 } }).success).toBe(false)
    expect(agentInputSchema.safeParse({ ...agenteAutomacoes, output: { kind: 'chat', futuro: 1 } }).success).toBe(false)
    // O de disco, com a mesma chave, aceita e guarda.
    const disco = agentSchema.safeParse({ ...agenteAutomacoes, id: 'ag-1', futuro: 1, scope: { kind: 'none', futuro: 2 }, createdAt: AT, updatedAt: AT })
    expect(disco.data).toMatchObject({ futuro: 1, scope: { kind: 'none', futuro: 2 } })
  })

  it('o pedido do agente do atendimento recusa chave desconhecida', () => {
    expect(atendimentoAgentInputSchema.safeParse(agenteAtendimento).success).toBe(true)
    expect(atendimentoAgentInputSchema.safeParse({ ...agenteAtendimento, futuro: 1 }).success).toBe(false)
    const disco = atendimentoAgentSchema.safeParse({ ...agenteAtendimento, id: 'at-1', tone: '', never: '', futuro: 1, createdAt: AT, updatedAt: AT })
    expect(disco.data).toMatchObject({ futuro: 1 })
  })

  it('o pedido do vínculo do atendimento recusa chave desconhecida, também nos horários', () => {
    const vinculo = { chatId: CHAT, agentId: 'at-1' }
    expect(atendimentoBindingInputSchema.safeParse(vinculo).success).toBe(true)
    expect(atendimentoBindingInputSchema.safeParse({ ...vinculo, futuro: 1 }).success).toBe(false)
    expect(atendimentoBindingInputSchema.safeParse({ ...vinculo, hours: { days: [1], start: '08:00', end: '18:00', futuro: 1 } }).success).toBe(false)
  })

  it('o escopo pedido para a conversa recusa chave desconhecida', () => {
    expect(chatScopeSchema.safeParse({ kind: 'all' }).success).toBe(true)
    expect(chatScopeSchema.safeParse({ kind: 'all', futuro: 1 }).success).toBe(false)
  })
})

describe('a data de ligação do vínculo (contrato 227)', () => {
  const vinculo = {
    chatId: CHAT,
    agentId: 'at-1',
    enabled: true,
    mode: 'draft',
    ritmo: 'padrao',
    delayMinSeconds: 120,
    delayMaxSeconds: 300,
    typing: true,
    identify: false,
    about: '',
    hours: { days: [1], start: '08:00', end: '18:00' },
    maxPerHour: 6,
    pauseOnMyReplyMinutes: 60,
    media: false,
    pausedUntil: null,
    updatedAt: AT,
  } as const

  it('CA7: atendimentoVinculoConhecido entrega `ligadoEm` e continua tirando a chave desconhecida', () => {
    const lido = atendimentoBindingSchema.parse({ ...vinculo, ligadoEm: AT, futuro: 1, hours: { ...vinculo.hours, futuro: 2 } })
    expect(lido).toMatchObject({ ligadoEm: AT, futuro: 1 })
    expect(atendimentoVinculoConhecido(lido)).toEqual({ ...vinculo, ligadoEm: AT })
    // Sem o campo, nada é inventado.
    expect(atendimentoVinculoConhecido(atendimentoBindingSchema.parse(vinculo))).toEqual(vinculo)
    expect('ligadoEm' in atendimentoVinculoConhecido(atendimentoBindingSchema.parse(vinculo))).toBe(false)
  })

  it('CA7: o pedido do vínculo continua recusando `ligadoEm`, e atendimentoBindingInputDe não o copia', () => {
    expect(atendimentoBindingInputSchema.safeParse({ chatId: CHAT, agentId: 'at-1', ligadoEm: AT }).success).toBe(false)
    const lido = atendimentoVinculoConhecido(atendimentoBindingSchema.parse({ ...vinculo, ligadoEm: AT }))
    expect('ligadoEm' in atendimentoBindingInputDe(lido)).toBe(false)
    expect(atendimentoBindingInputSchema.safeParse(atendimentoBindingInputDe(lido)).success).toBe(true)
  })
})
