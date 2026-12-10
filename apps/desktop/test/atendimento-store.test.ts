// Contrato 138 (whatsapp-agentes, CA1 a CA15): o store de `whatsapp/atendimento.json` e o histórico em
// `whatsapp/atendimento-log.jsonl`. Estado vazio sem exemplos, nome único, grupo recusado, aceite do risco antes do
// automático, um atendimento por conversa, exclusão do agente desliga os atendimentos, pausa geral, `pausedUntil`,
// teto do histórico, quarentena do arquivo ruim e os oito canais recusados com o app bloqueado.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { CHATS_DIR, createFileChatStore } from '../src/main/chat/store'
import { createAtendimentoLog } from '../src/main/whatsapp/atendimento/log'
import { createAtendimentoStore } from '../src/main/whatsapp/atendimento/store'
import { ATENDIMENTO_LOG_MAX, atendimentoBindingInputDe, type AtendimentoAgentSaveResult, type AtendimentoBindingSaveResult, type AtendimentoLogEntry, type AtendimentoResult } from '../src/shared/atendimento'
import { atendimentoAgentInputSchema, atendimentoBindingInputSchema, atendimentoLogEntrySchema } from '../src/shared/atendimento-schema'
import { INVOKE_CHANNELS, WHEN_LOCKED } from '../src/shared/ipc'

const NOW = Date.parse('2026-11-23T15:00:00.000Z')
const CHAT = '5511999990000@s.whatsapp.net'
const OUTRO = '5511888880000@s.whatsapp.net'

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function setup(dir = mkdtempSync(join(tmpdir(), 'atendimento-store-'))) {
  if (!dirs.includes(dir)) dirs.push(dir)
  let seq = 0
  const logs: string[] = []
  const store = createAtendimentoStore({ dir, now: () => NOW, newId: () => `id-${++seq}`, log: (message) => void logs.push(message) })
  return { dir, file: join(dir, 'atendimento.json'), store, logs }
}

const agente = (name = 'Recados', extra: Record<string, unknown> = {}) => ({ id: null, name, instructions: 'Anote o recado e diga que retorno depois.', tone: 'cordial', never: 'preço', model: 'haiku', ...extra })

function agentOk(result: AtendimentoAgentSaveResult) {
  if (!result.ok) throw new Error(`esperava ok, veio ${result.error}`)
  return result
}
function bindingOk(result: AtendimentoBindingSaveResult) {
  if (!result.ok) throw new Error(`esperava ok, veio ${result.error}`)
  return result
}
function ok(result: AtendimentoResult) {
  if (!result.ok) throw new Error(`esperava ok, veio ${result.error}`)
  return result
}

describe('store do atendimento', () => {
  it('CA1: diretório vazio vale o estado vazio, sem agente de exemplo e sem gravar', async () => {
    const { store, file } = setup()
    expect(await store.state()).toEqual({ agents: [], bindings: [], pausedAll: false, riskAcceptedAt: null })
    expect(existsSync(file)).toBe(false)
  })

  it('CA2: o agente salvo volta igual num store novo e o arquivo é 0600', async () => {
    const { store, dir, file } = setup()
    const { agent } = agentOk(await store.saveAgent(agente()))
    expect(agent).toEqual({ id: 'id-1', name: 'Recados', instructions: 'Anote o recado e diga que retorno depois.', tone: 'cordial', never: 'preço', model: 'haiku', createdAt: new Date(NOW).toISOString(), updatedAt: new Date(NOW).toISOString() })
    const again = setup(dir)
    expect((await again.store.state()).agents).toEqual([agent])
    expect(statSync(file).mode & 0o777).toBe(0o600)
    expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject({ version: 2, pausedAll: false, riskAcceptedAt: null })
  })

  it('CA3: nome igual com outra caixa é recusado e nada é gravado', async () => {
    const { store, file } = setup()
    agentOk(await store.saveAgent(agente('Recados')))
    const before = readFileSync(file, 'utf8')
    expect(await store.saveAgent(agente('recados'))).toEqual({ ok: false, error: 'name-taken' })
    expect(readFileSync(file, 'utf8')).toBe(before)
    expect((await store.state()).agents).toHaveLength(1)
  })

  it('CA4: conversa de grupo é recusada', async () => {
    const { store } = setup()
    const { agent } = agentOk(await store.saveAgent(agente()))
    expect(await store.saveBinding({ chatId: '120363000000000000@g.us', agentId: agent.id })).toEqual({ ok: false, error: 'group-not-allowed' })
    expect((await store.state()).bindings).toEqual([])
  })

  it('CA5: agente inexistente é recusado', async () => {
    const { store } = setup()
    expect(await store.saveBinding({ chatId: CHAT, agentId: 'nao-existe' })).toEqual({ ok: false, error: 'agent-not-found' })
  })

  it('CA6: automático ligado sem aceite do risco é recusado sem gravar; depois do aceite grava', async () => {
    const { store, file } = setup()
    const { agent } = agentOk(await store.saveAgent(agente()))
    const before = readFileSync(file, 'utf8')
    const pedido = { chatId: CHAT, agentId: agent.id, mode: 'auto', enabled: true }
    expect(await store.saveBinding(pedido)).toEqual({ ok: false, error: 'risk-required' })
    expect(readFileSync(file, 'utf8')).toBe(before)
    expect(ok(await store.acceptRisk()).state.riskAcceptedAt).toBe(new Date(NOW).toISOString())
    const { binding } = bindingOk(await store.saveBinding(pedido))
    expect(binding).toMatchObject({ chatId: CHAT, mode: 'auto', enabled: true })
  })

  it('CA7: rascunho grava sem aceite do risco, com os padrões de um atendimento novo', async () => {
    const { store } = setup()
    const { agent } = agentOk(await store.saveAgent(agente()))
    const { binding, state } = bindingOk(await store.saveBinding({ chatId: CHAT, agentId: agent.id, mode: 'draft' }))
    expect(state.riskAcceptedAt).toBeNull()
    expect(binding).toEqual({
      chatId: CHAT,
      agentId: agent.id,
      enabled: true,
      mode: 'draft',
      ritmo: 'padrao',
      delayMinSeconds: 120,
      delayMaxSeconds: 300,
      typing: true,
      identify: false,
      about: '',
      hours: null,
      maxPerHour: 6,
      pauseOnMyReplyMinutes: 60,
      media: false,
      pausedUntil: null,
      updatedAt: new Date(NOW).toISOString(),
      ligadoEm: new Date(NOW).toISOString(),
    })
  })

  it('CA8: atraso máximo menor que o mínimo, ou campo fora dos limites, é inválido', async () => {
    const { store } = setup()
    const { agent } = agentOk(await store.saveAgent(agente()))
    const base = { chatId: CHAT, agentId: agent.id }
    const invalidos: Record<string, unknown>[] = [
      { delayMinSeconds: 600, delayMaxSeconds: 300 },
      { delayMinSeconds: -60 },
      { delayMaxSeconds: 7260 },
      { maxPerHour: 0 },
      { maxPerHour: 31 },
      { pauseOnMyReplyMinutes: 1441 },
      { about: 'x'.repeat(1001) },
      { hours: { days: [7], start: '08:00', end: '18:00' } },
      { hours: { days: [1], start: '8:00', end: '18:00' } },
      { mode: 'sozinho' },
      { extra: true },
    ]
    for (const campo of invalidos) expect(await store.saveBinding({ ...base, ...campo })).toEqual({ ok: false, error: 'invalid' })
    for (const campo of [{ name: '' }, { name: 'x'.repeat(61) }, { instructions: 'x'.repeat(8001) }, { tone: 'x'.repeat(501) }, { never: 'x'.repeat(2001) }, { model: 'opus' }]) {
      expect(await store.saveAgent(agente('Outro', campo))).toEqual({ ok: false, error: 'invalid' })
    }
    expect((await store.state()).bindings).toEqual([])
  })

  it('CA9: um atendimento por conversa: salvar de novo substitui', async () => {
    const { store } = setup()
    const { agent } = agentOk(await store.saveAgent(agente()))
    bindingOk(await store.saveBinding({ chatId: CHAT, agentId: agent.id, maxPerHour: 3 }))
    const { state } = bindingOk(await store.saveBinding({ chatId: CHAT, agentId: agent.id, maxPerHour: 10, hours: { days: [1, 2, 3, 4, 5], start: '08:00', end: '18:00' } }))
    expect(state.bindings).toHaveLength(1)
    expect(state.bindings[0]).toMatchObject({ maxPerHour: 10, hours: { days: [1, 2, 3, 4, 5], start: '08:00', end: '18:00' } })
  })

  it('CA10: excluir o agente desliga os atendimentos dele sem apagá-los', async () => {
    const { store } = setup()
    const { agent } = agentOk(await store.saveAgent(agente()))
    const { agent: outro } = agentOk(await store.saveAgent(agente('Vendas')))
    bindingOk(await store.saveBinding({ chatId: CHAT, agentId: agent.id }))
    bindingOk(await store.saveBinding({ chatId: OUTRO, agentId: agent.id }))
    bindingOk(await store.saveBinding({ chatId: '5511777770000@s.whatsapp.net', agentId: outro.id }))
    const { state } = ok(await store.deleteAgent({ id: agent.id }))
    expect(state.agents.map((item) => item.id)).toEqual([outro.id])
    expect(state.bindings.filter((item) => item.agentId === agent.id).map((item) => item.enabled)).toEqual([false, false])
    expect(state.bindings.find((item) => item.agentId === outro.id)?.enabled).toBe(true)
    expect(await store.deleteAgent({ id: agent.id })).toEqual({ ok: false, error: 'not-found' })
  })

  it('CA11: pausar todos grava e retomar volta', async () => {
    const { store, dir } = setup()
    expect(ok(await store.pauseAll({ paused: true })).state.pausedAll).toBe(true)
    expect((await setup(dir).store.state()).pausedAll).toBe(true)
    expect(ok(await store.pauseAll({ paused: false })).state.pausedAll).toBe(false)
  })

  it('CA12: setPausedUntil grava só esse campo', async () => {
    const { store } = setup()
    const { agent } = agentOk(await store.saveAgent(agente()))
    const { binding } = bindingOk(await store.saveBinding({ chatId: CHAT, agentId: agent.id }))
    const ate = '2026-11-23T16:00:00.000Z'
    expect(await store.setPausedUntil(CHAT, ate)).toBe(true)
    expect((await store.state()).bindings[0]).toEqual({ ...binding, pausedUntil: ate })
    // Salvar o painel de novo não desfaz a pausa.
    expect(bindingOk(await store.saveBinding({ chatId: CHAT, agentId: agent.id, typing: false })).binding.pausedUntil).toBe(ate)
    expect(await store.setPausedUntil(CHAT, null)).toBe(true)
    expect((await store.state()).bindings[0]?.pausedUntil).toBeNull()
    expect(await store.setPausedUntil(OUTRO, ate)).toBe(false)
  })

  it('CA14: arquivo corrompido: estado vazio e o arquivo ruim guardado com outro nome', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'atendimento-store-'))
    writeFileSync(join(dir, 'atendimento.json'), '{quebrado')
    const { store, logs } = setup(dir)
    expect(await store.state()).toEqual({ agents: [], bindings: [], pausedAll: false, riskAcceptedAt: null })
    const corrupt = readdirSync(dir).filter((name) => name.startsWith('atendimento.json.corrupt-'))
    expect(corrupt).toHaveLength(1)
    expect(readFileSync(join(dir, corrupt[0] ?? ''), 'utf8')).toBe('{quebrado')
    expect(logs.some((line) => line.includes('inválido'))).toBe(true)
  })

  it('nenhum log leva instruções, "nunca diga" ou "quem é"', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'atendimento-store-'))
    writeFileSync(join(dir, 'atendimento.json'), JSON.stringify({ version: 1, agents: [{ id: 'a', name: 'X', instructions: 'SEGREDO-INSTRUCOES', tone: '', never: 'SEGREDO-NUNCA', model: 'haiku' }], bindings: [], pausedAll: false, riskAcceptedAt: null }))
    const { store, logs } = setup(dir)
    await store.state()
    expect(logs.join('\n')).not.toMatch(/SEGREDO/)
  })
})

describe('histórico do atendimento', () => {
  const evento = (index: number, chatId = CHAT): AtendimentoLogEntry => ({ at: new Date(NOW + index * 1000).toISOString(), chatId, agentId: 'id-1', action: 'sent', messageId: `m-${index}` })

  it('CA13: uma linha por evento; com 5.001 a leitura devolve os 5.000 mais recentes e compacta; a lista vem do mais recente', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'atendimento-log-'))
    dirs.push(dir)
    const log = createAtendimentoLog({ dir })
    const file = join(dir, 'atendimento-log.jsonl')
    expect(await log.append(evento(0))).toBe(true)
    expect(readFileSync(file, 'utf8')).toBe(`${JSON.stringify(evento(0))}\n`)
    expect(statSync(file).mode & 0o777).toBe(0o600)
    for (let index = 1; index <= ATENDIMENTO_LOG_MAX; index += 1) await log.append(evento(index, index % 2 === 0 ? CHAT : OUTRO))
    expect(readFileSync(file, 'utf8').trim().split('\n')).toHaveLength(ATENDIMENTO_LOG_MAX + 1)

    const lidos = await log.read()
    expect(lidos).toHaveLength(ATENDIMENTO_LOG_MAX)
    expect(lidos[0]?.messageId).toBe('m-1')
    expect(readFileSync(file, 'utf8').trim().split('\n')).toHaveLength(ATENDIMENTO_LOG_MAX)
    expect((await readdir(dir)).filter((name) => name.includes('.tmp-'))).toEqual([])

    const padrao = await log.list(undefined)
    if (!padrao.ok) throw new Error(padrao.error)
    expect(padrao.entries).toHaveLength(200)
    expect(padrao.entries[0]?.messageId).toBe(`m-${ATENDIMENTO_LOG_MAX}`)
    expect(padrao.entries[1]?.messageId).toBe(`m-${ATENDIMENTO_LOG_MAX - 1}`)

    const maximo = await log.list({ limit: 1000 })
    expect(maximo.ok && maximo.entries.length).toBe(1000)
    expect(await log.list({ limit: 1001 })).toEqual({ ok: false, error: 'invalid' })

    const filtrado = await log.list({ chatId: OUTRO, limit: 3 })
    if (!filtrado.ok) throw new Error(filtrado.error)
    expect(filtrado.entries.map((entry) => entry.messageId)).toEqual([`m-${ATENDIMENTO_LOG_MAX - 1}`, `m-${ATENDIMENTO_LOG_MAX - 3}`, `m-${ATENDIMENTO_LOG_MAX - 5}`])
    expect(filtrado.entries.every((entry) => entry.chatId === OUTRO)).toBe(true)
  })

  it('entrada fora do esquema não é gravada e linha ruim no arquivo é ignorada', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'atendimento-log-'))
    dirs.push(dir)
    const log = createAtendimentoLog({ dir })
    expect(await log.append({ ...evento(1), reason: 'x'.repeat(201) })).toBe(false)
    expect(await log.append({ ...evento(1), action: 'replied' } as unknown as AtendimentoLogEntry)).toBe(false)
    writeFileSync(join(dir, 'atendimento-log.jsonl'), `não é json\n${JSON.stringify(evento(2))}\n`)
    expect(await createAtendimentoLog({ dir }).read()).toEqual([evento(2)])
  })

  it('contrato 204, CA13: a linha aceita o motivo do limite ou do silêncio; a antiga, sem motivo, abre igual', async () => {
    const base = { at: new Date(NOW).toISOString(), chatId: CHAT, agentId: 'id-1' }
    const limite = { ...base, action: 'rate-limited', motivo: 'geral-hora' }
    const antiga = { ...base, action: 'rate-limited' }
    expect(atendimentoLogEntrySchema.safeParse(limite).success).toBe(true)
    expect(atendimentoLogEntrySchema.safeParse(antiga).success).toBe(true)
    expect(atendimentoLogEntrySchema.safeParse({ ...base, action: 'rate-limited', motivo: 'outro' }).success).toBe(false)
    const dir = mkdtempSync(join(tmpdir(), 'atendimento-log-'))
    dirs.push(dir)
    writeFileSync(join(dir, 'atendimento-log.jsonl'), `${JSON.stringify(antiga)}\n${JSON.stringify({ ...base, action: 'out-of-hours', motivo: 'silencio' })}\n`)
    const lidos = await createAtendimentoLog({ dir }).read()
    expect(lidos).toEqual([antiga, { ...base, action: 'out-of-hours', motivo: 'silencio' }])
    expect(Object.keys(lidos[0] ?? {})).not.toContain('motivo')
  })
})

describe('canais do atendimento', () => {
  const CANAIS = [
    'scribe:atendimento-state',
    'scribe:atendimento-agent-save',
    'scribe:atendimento-agent-delete',
    'scribe:atendimento-binding-save',
    'scribe:atendimento-binding-delete',
    'scribe:atendimento-pause-all',
    'scribe:atendimento-risk-accept',
    'scribe:atendimento-log-list',
  ] as const

  it('CA15: os oito canais existem e são recusados com o app bloqueado', () => {
    for (const channel of CANAIS) {
      expect(INVOKE_CHANNELS).toContain(channel)
      expect(WHEN_LOCKED[channel]).toBe('refused')
    }
    // Contrato 141: mais os quatro do serviço (runtime, testar agente, enviar e descartar a proposta); contrato 219: mais
    // o "Retomar agora".
    expect(INVOKE_CHANNELS.filter((channel) => channel.startsWith('scribe:atendimento-'))).toHaveLength(CANAIS.length + 5)
  })

  it('CA15: pedido fora do formato devolve invalid sem lançar', async () => {
    const { store } = setup()
    const logDir = mkdtempSync(join(tmpdir(), 'atendimento-log-'))
    dirs.push(logDir)
    const log = createAtendimentoLog({ dir: logDir })
    for (const lixo of [undefined, null, 42, 'texto', [], {}]) {
      await expect(store.saveAgent(lixo)).resolves.toEqual({ ok: false, error: 'invalid' })
      await expect(store.deleteAgent(lixo)).resolves.toEqual({ ok: false, error: 'invalid' })
      await expect(store.saveBinding(lixo)).resolves.toEqual({ ok: false, error: 'invalid' })
      await expect(store.deleteBinding(lixo)).resolves.toEqual({ ok: false, error: 'invalid' })
      await expect(store.pauseAll(lixo)).resolves.toEqual({ ok: false, error: 'invalid' })
    }
    for (const lixo of [null, 42, 'texto', { limit: 0 }, { limit: 1.5 }, { chatId: 'sem-arroba' }, { outro: 1 }]) {
      await expect(log.list(lixo)).resolves.toEqual({ ok: false, error: 'invalid' })
    }
    expect(await store.state()).toEqual({ agents: [], bindings: [], pausedAll: false, riskAcceptedAt: null })
  })

  it('Automações e bandeja não importam o atendimento', () => {
    const root = join(__dirname, '../src/main')
    for (const pasta of ['agents', 'schedules', 'tray']) {
      const base = join(root, pasta)
      if (!existsSync(base)) continue
      for (const nome of readdirSync(base, { recursive: true }) as string[]) {
        if (!nome.endsWith('.ts')) continue
        expect(readFileSync(join(base, nome), 'utf8'), `${pasta}/${nome}`).not.toMatch(/whatsapp\/atendimento/)
      }
    }
  })
})

describe('store do atendimento: ler imagens e áudios (contrato 150)', () => {
  it('CA11: o pedido aceita `media`; ligado no rascunho e no automático já aceito, sem pedir outro aceite; volta igual', async () => {
    const { store, dir } = setup()
    const { agent } = agentOk(await store.saveAgent(agente()))
    const { binding } = bindingOk(await store.saveBinding({ chatId: CHAT, agentId: agent.id, mode: 'draft', media: true }))
    expect(binding.media).toBe(true)
    ok(await store.acceptRisk())
    const riskAt = (await store.state()).riskAcceptedAt
    const auto = bindingOk(await store.saveBinding({ chatId: OUTRO, agentId: agent.id, mode: 'auto', media: true }))
    expect(auto.binding.media).toBe(true)
    // Ligar a mídia não refaz nem exige outro aceite.
    expect(auto.state.riskAcceptedAt).toBe(riskAt)
    expect((await setup(dir).store.state()).bindings.map((item) => item.media)).toEqual([true, true])
    // Sem o campo, o padrão (desligado); fora do tipo, inválido.
    expect(bindingOk(await store.saveBinding({ chatId: CHAT, agentId: agent.id })).binding.media).toBe(false)
    expect(await store.saveBinding({ chatId: CHAT, agentId: agent.id, media: 'sim' })).toEqual({ ok: false, error: 'invalid' })
  })

  it('arquivo gravado antes do campo `media` é lido com `media: false`, sem virar arquivo corrompido', async () => {
    const { dir, file } = setup()
    const at = new Date(NOW).toISOString()
    const antigo = {
      version: 1,
      agents: [{ id: 'ag-1', name: 'Recados', instructions: 'Anote o recado.', tone: '', never: '', model: 'haiku', createdAt: at, updatedAt: at }],
      bindings: [{ chatId: CHAT, agentId: 'ag-1', enabled: true, mode: 'draft', delayMinMinutes: 2, delayMaxMinutes: 5, typing: true, identify: false, about: '', hours: null, maxPerHour: 6, pauseOnMyReplyMinutes: 60, pausedUntil: null, updatedAt: at }],
      pausedAll: false,
      riskAcceptedAt: null,
    }
    writeFileSync(file, JSON.stringify(antigo))
    const { store } = setup(dir)
    const state = await store.state()
    expect(state.bindings).toHaveLength(1)
    expect(state.bindings[0]?.media).toBe(false)
    expect(readdirSync(dir).some((name) => name.includes('.corrupt-'))).toBe(false)
  })
})

describe('store do atendimento: atraso em segundos e migração da versão 1 (contrato 202)', () => {
  const at = new Date(NOW).toISOString()
  const TERCEIRO = '5511777770000@s.whatsapp.net'
  const vinculoV1 = (chatId: string, delayMinMinutes: number, delayMaxMinutes: number) => ({
    chatId,
    agentId: 'ag-1',
    enabled: true,
    mode: 'auto',
    delayMinMinutes,
    delayMaxMinutes,
    typing: true,
    identify: false,
    about: 'Cliente antigo',
    hours: { days: [1, 2, 3, 4, 5], start: '08:00', end: '18:00' },
    maxPerHour: 6,
    pauseOnMyReplyMinutes: 60,
    media: true,
    pausedUntil: at,
    updatedAt: at,
  })
  const semAtraso = (binding: Record<string, unknown>) => {
    const { delayMinMinutes: _min, delayMaxMinutes: _max, ...rest } = binding
    return rest
  }

  it('CA5: a versão 1 é lida convertida, sem regravar; a primeira mutação grava a 2 com os três convertidos', async () => {
    const { dir, file } = setup()
    const [padrao, umATres, zero] = [vinculoV1(CHAT, 2, 5), vinculoV1(OUTRO, 1, 3), vinculoV1(TERCEIRO, 0, 0)]
    writeFileSync(
      file,
      JSON.stringify({
        version: 1,
        agents: [{ id: 'ag-1', name: 'Recados', instructions: 'Anote o recado.', tone: '', never: '', model: 'haiku', createdAt: at, updatedAt: at }],
        bindings: [padrao, umATres, zero],
        pausedAll: false,
        riskAcceptedAt: at,
      }),
    )
    const { store } = setup(dir)
    const convertidos = [
      { ...semAtraso(padrao), ritmo: 'padrao', delayMinSeconds: 120, delayMaxSeconds: 300 },
      { ...semAtraso(umATres), ritmo: 'proprio', delayMinSeconds: 60, delayMaxSeconds: 180 },
      { ...semAtraso(zero), ritmo: 'proprio', delayMinSeconds: 5, delayMaxSeconds: 5 },
    ]
    expect((await store.state()).bindings).toEqual(convertidos)
    expect(JSON.parse(readFileSync(file, 'utf8')).version).toBe(1)
    expect(readdirSync(dir).some((name) => name.includes('.corrupt-'))).toBe(false)

    bindingOk(await store.saveBinding({ chatId: '5511666660000@s.whatsapp.net', agentId: 'ag-1' }))
    const gravado = JSON.parse(readFileSync(file, 'utf8'))
    expect(gravado.version).toBe(2)
    expect(gravado.bindings.slice(0, 3)).toEqual(convertidos)
    expect((await setup(dir).store.state()).bindings.slice(0, 3)).toEqual(convertidos)
  })

  it('CA6: o pedido em segundos; os minutos de antes e o atraso fora dos limites são inválidos', async () => {
    const { store } = setup()
    const { agent } = agentOk(await store.saveAgent(agente()))
    const padrao = bindingOk(await store.saveBinding({ chatId: CHAT, agentId: agent.id })).binding
    expect(padrao).toMatchObject({ ritmo: 'padrao', delayMinSeconds: 120, delayMaxSeconds: 300 })
    expect(await store.saveBinding({ chatId: CHAT, agentId: agent.id, delayMinSeconds: 4 })).toEqual({ ok: false, error: 'invalid' })
    expect(await store.saveBinding({ chatId: CHAT, agentId: agent.id, delayMinSeconds: 60, delayMaxSeconds: 30 })).toEqual({ ok: false, error: 'invalid' })
    expect(await store.saveBinding({ chatId: CHAT, agentId: agent.id, delayMinMinutes: 2 })).toEqual({ ok: false, error: 'invalid' })
    const proprio = bindingOk(await store.saveBinding({ chatId: CHAT, agentId: agent.id, ritmo: 'proprio', delayMinSeconds: 45, delayMaxSeconds: 180 })).binding
    expect(proprio).toMatchObject({ ritmo: 'proprio', delayMinSeconds: 45, delayMaxSeconds: 180 })
    expect((await store.state()).bindings).toEqual([proprio])
  })

  it('CA10: o cartão "Atendimento da conversa" gravado com os minutos abre com o ritmo e os segundos', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'atendimento-cartao-'))
    dirs.push(dir)
    const cartao = {
      id: 'a1',
      status: 'proposed',
      result: null,
      kind: 'atendimento-conversa',
      acao: 'ligar',
      chat: { id: CHAT, name: 'Bruno Lima', phone: null },
      hoje: null,
      agente: { id: 'ag-1', name: 'Recados' },
      modo: 'draft',
      identificar: false,
      pausarAte: null,
      opcoes: { delayMinMinutes: 1, delayMaxMinutes: 3, typing: true, maxPerHour: 6, pauseOnMyReplyMinutes: 60 },
      aceiteRiscoEm: null,
      error: null,
    }
    const conversa = {
      id: 'c1',
      meetingId: null,
      title: 'Teste',
      createdAt: at,
      messages: [
        { role: 'user', text: 'pedido', at },
        { role: 'assistant', text: 'Proposta', at, actions: [cartao] },
      ],
      scope: { kind: 'all' },
      model: null,
      thinkMore: false,
    }
    mkdirSync(join(dir, CHATS_DIR), { recursive: true })
    writeFileSync(join(dir, CHATS_DIR, 'c1.json'), JSON.stringify(conversa))
    const lida = await createFileChatStore({ dir }).get('c1')
    expect(lida).not.toBeNull()
    expect(lida?.messages[1]?.actions?.[0]).toMatchObject({ kind: 'atendimento-conversa' })
    expect((lida?.messages[1]?.actions?.[0] as { opcoes?: unknown } | undefined)?.opcoes).toEqual({ ritmo: 'proprio', delayMinSeconds: 60, delayMaxSeconds: 180, typing: true, maxPerHour: 6, pauseOnMyReplyMinutes: 60 })
  })
})

describe('store do atendimento: a pausa acompanha o vínculo (contrato 221)', () => {
  const ATE = '2026-11-23T16:00:00.000Z'
  const gravado = (file: string, chatId: string): Record<string, unknown> | undefined => (JSON.parse(readFileSync(file, 'utf8')) as { bindings: Record<string, unknown>[] }).bindings.find((item) => item.chatId === chatId)

  it('CA3: trocar o agente com o vínculo ligado mantém a pausa', async () => {
    const { store, file } = setup()
    const { agent } = agentOk(await store.saveAgent(agente()))
    const { agent: outro } = agentOk(await store.saveAgent(agente('Vendas')))
    bindingOk(await store.saveBinding({ chatId: CHAT, agentId: agent.id }))
    expect(await store.setPausedUntil(CHAT, ATE)).toBe(true)
    const { binding } = bindingOk(await store.saveBinding({ chatId: CHAT, agentId: outro.id }))
    expect(binding).toMatchObject({ agentId: outro.id, enabled: true, pausedUntil: ATE })
    expect(gravado(file, CHAT)).toMatchObject({ agentId: outro.id, pausedUntil: ATE })
  })

  it('CA5: salvar o vínculo desligado grava a pausa em null; ligado de novo, começa sem ela', async () => {
    const { store, file } = setup()
    const { agent } = agentOk(await store.saveAgent(agente()))
    bindingOk(await store.saveBinding({ chatId: CHAT, agentId: agent.id }))
    expect(await store.setPausedUntil(CHAT, ATE)).toBe(true)
    expect(bindingOk(await store.saveBinding({ chatId: CHAT, agentId: agent.id, enabled: false })).binding.pausedUntil).toBeNull()
    expect(gravado(file, CHAT)).toMatchObject({ enabled: false, pausedUntil: null })
    expect(bindingOk(await store.saveBinding({ chatId: CHAT, agentId: agent.id, enabled: true })).binding.pausedUntil).toBeNull()
  })

  it('CA6: excluir o agente desliga os dois vínculos dele e tira a pausa de ambos', async () => {
    const { store, file } = setup()
    const { agent } = agentOk(await store.saveAgent(agente()))
    bindingOk(await store.saveBinding({ chatId: CHAT, agentId: agent.id }))
    bindingOk(await store.saveBinding({ chatId: OUTRO, agentId: agent.id }))
    expect(await store.setPausedUntil(OUTRO, ATE)).toBe(true)
    const { state } = ok(await store.deleteAgent({ id: agent.id }))
    expect(state.bindings.map((item) => ({ enabled: item.enabled, pausedUntil: item.pausedUntil }))).toEqual([
      { enabled: false, pausedUntil: null },
      { enabled: false, pausedUntil: null },
    ])
    expect([gravado(file, CHAT), gravado(file, OUTRO)].map((item) => item?.pausedUntil)).toEqual([null, null])
  })
})

describe('store do atendimento: chave desconhecida no arquivo (contrato 224, CA3 e CA6)', () => {
  const at = new Date(NOW).toISOString()
  const FUTURO = { a: 1 }
  const doFuturo = () => ({
    version: 2,
    futuro: FUTURO,
    agents: [{ id: 'ag-1', name: 'Recados', instructions: 'Anote o recado.', tone: '', never: '', model: 'haiku', createdAt: at, updatedAt: at, futuro: FUTURO }],
    bindings: [
      {
        chatId: CHAT,
        agentId: 'ag-1',
        enabled: true,
        mode: 'draft',
        ritmo: 'padrao',
        delayMinSeconds: 120,
        delayMaxSeconds: 300,
        typing: true,
        identify: false,
        about: '',
        hours: { days: [1, 2, 3], start: '08:00', end: '18:00', futuro: FUTURO },
        maxPerHour: 6,
        pauseOnMyReplyMinutes: 60,
        media: false,
        pausedUntil: null,
        updatedAt: at,
        futuro: FUTURO,
      },
    ],
    pausedAll: false,
    riskAcceptedAt: null,
  })

  it('CA3: com a chave no agente, no vínculo, nos horários e no topo, lê sem `.corrupt`; salvar outro vínculo mantém as quatro', async () => {
    const { dir, file } = setup()
    const antes = doFuturo()
    writeFileSync(file, JSON.stringify(antes))
    const { store } = setup(dir)
    const state = await store.state()
    expect(state.agents.map((agent) => agent.id)).toEqual(['ag-1'])
    expect(state.bindings.map((binding) => binding.chatId)).toEqual([CHAT])
    expect(readdirSync(dir).some((name) => name.includes('.corrupt-'))).toBe(false)

    bindingOk(await store.saveBinding({ chatId: OUTRO, agentId: 'ag-1' }))
    const gravado = JSON.parse(readFileSync(file, 'utf8')) as ReturnType<typeof doFuturo>
    expect(gravado.futuro).toEqual(FUTURO)
    expect(gravado.agents).toEqual(antes.agents)
    expect(gravado.bindings[0]).toEqual(antes.bindings[0])
    expect(gravado.bindings.map((binding) => binding.chatId)).toEqual([CHAT, OUTRO])
    // A chave do topo fica no arquivo, não no estado.
    expect('futuro' in (await store.state())).toBe(false)
  })

  it('CA10 (adendo 1): o estado sai sem as chaves; o pedido feito do vínculo passa; salvar outro mantém as chaves no arquivo', async () => {
    const { dir, file } = setup()
    const antes = doFuturo()
    writeFileSync(file, JSON.stringify(antes))
    const { store } = setup(dir)
    const state = await store.state()
    const vinculo = state.bindings[0]
    if (!vinculo) throw new Error('o vínculo não foi lido')
    const { futuro: _vinculo, ...vinculoConhecido } = antes.bindings[0] ?? {}
    const { futuro: _horarios, ...horariosConhecidos } = antes.bindings[0]?.hours ?? {}
    expect(vinculo).toEqual({ ...vinculoConhecido, hours: horariosConhecidos })
    const { futuro: _agente, ...agenteConhecido } = antes.agents[0] ?? {}
    expect(state.agents).toEqual([agenteConhecido])
    // O que o cartão da conversa faz para desligar, trocar o modo e trocar o agente.
    expect(atendimentoBindingInputSchema.safeParse({ ...atendimentoBindingInputDe(vinculo), enabled: false }).success).toBe(true)
    expect(atendimentoBindingInputSchema.safeParse({ ...atendimentoBindingInputDe(vinculo), mode: 'auto' }).success).toBe(true)
    // O formulário do agente, feito do agente do estado.
    const { createdAt: _c, updatedAt: _u, ...pedidoAgente } = state.agents[0] ?? {}
    expect(atendimentoAgentInputSchema.safeParse(pedidoAgente).success).toBe(true)
    // Os resultados das mutações também saem sem as chaves.
    const salvo = bindingOk(await store.saveBinding({ chatId: OUTRO, agentId: 'ag-1' }))
    expect(salvo.state.bindings[0]).toEqual(vinculo)
    const gravado = JSON.parse(readFileSync(file, 'utf8')) as ReturnType<typeof doFuturo>
    expect(gravado.bindings[0]).toEqual(antes.bindings[0])
    expect(gravado.agents).toEqual(antes.agents)
    // Desligar pelo pedido feito do estado grava; o vínculo editado pode perder a chave.
    bindingOk(await store.saveBinding({ ...atendimentoBindingInputDe(vinculo), enabled: false }))
    expect((await store.state()).bindings.find((item) => item.chatId === CHAT)?.enabled).toBe(false)
  })

  it('CA6: valor inválido num campo conhecido continua mandando o arquivo para `.corrupt-<ms>`', async () => {
    const { dir, file } = setup()
    const ruim = doFuturo()
    writeFileSync(file, JSON.stringify({ ...ruim, agents: [{ ...ruim.agents[0], model: 'gpt-9' }] }))
    const { store, logs } = setup(dir)
    expect(await store.state()).toEqual({ agents: [], bindings: [], pausedAll: false, riskAcceptedAt: null })
    expect(readdirSync(dir)).toEqual([`atendimento.json.corrupt-${NOW}`])
    expect(logs.some((message) => message.includes('inválido'))).toBe(true)
  })
})

describe('store do atendimento: a data em que o vínculo foi ligado (contrato 227)', () => {
  const T1 = '2026-11-23T15:00:00.000Z'
  const T2 = '2026-11-23T16:00:00.000Z'
  const T3 = '2026-11-23T17:00:00.000Z'
  const gravado = (file: string, chatId: string): Record<string, unknown> | undefined => (JSON.parse(readFileSync(file, 'utf8')) as { bindings: Record<string, unknown>[] }).bindings.find((item) => item.chatId === chatId)

  /** Um store com o relógio que o teste avança. */
  function comRelogio(dir = mkdtempSync(join(tmpdir(), 'atendimento-store-'))) {
    if (!dirs.includes(dir)) dirs.push(dir)
    const relogio = { agora: T1 }
    let seq = 0
    const store = createAtendimentoStore({ dir, now: () => Date.parse(relogio.agora), newId: () => `id-${++seq}` })
    return { dir, file: join(dir, 'atendimento.json'), store, relogio }
  }

  it('CA1: o vínculo novo ligado grava `ligadoEm` igual ao `updatedAt`', async () => {
    const { store, file } = comRelogio()
    const { agent } = agentOk(await store.saveAgent(agente()))
    const { binding } = bindingOk(await store.saveBinding({ chatId: CHAT, agentId: agent.id, enabled: true }))
    expect(binding).toMatchObject({ ligadoEm: T1, updatedAt: T1 })
    expect(gravado(file, CHAT)).toMatchObject({ ligadoEm: T1, updatedAt: T1 })
  })

  it('CA2: salvar de novo ligado, com outro campo mudado, mantém `ligadoEm` e avança `updatedAt`', async () => {
    const { store, relogio, file } = comRelogio()
    const { agent } = agentOk(await store.saveAgent(agente()))
    bindingOk(await store.saveBinding({ chatId: CHAT, agentId: agent.id, enabled: true }))
    relogio.agora = T2
    const { binding } = bindingOk(await store.saveBinding({ chatId: CHAT, agentId: agent.id, enabled: true, about: 'Cliente antigo' }))
    expect(binding).toMatchObject({ about: 'Cliente antigo', ligadoEm: T1, updatedAt: T2 })
    expect(gravado(file, CHAT)).toMatchObject({ ligadoEm: T1, updatedAt: T2 })
  })

  it('CA3: desligar mantém `ligadoEm`; ligar de novo grava a hora da religação', async () => {
    const { store, relogio, file } = comRelogio()
    const { agent } = agentOk(await store.saveAgent(agente()))
    bindingOk(await store.saveBinding({ chatId: CHAT, agentId: agent.id, enabled: true }))
    relogio.agora = T2
    expect(bindingOk(await store.saveBinding({ chatId: CHAT, agentId: agent.id, enabled: false })).binding).toMatchObject({ enabled: false, ligadoEm: T1, updatedAt: T2 })
    expect(gravado(file, CHAT)).toMatchObject({ enabled: false, ligadoEm: T1 })
    relogio.agora = T3
    expect(bindingOk(await store.saveBinding({ chatId: CHAT, agentId: agent.id, enabled: true })).binding).toMatchObject({ enabled: true, ligadoEm: T3, updatedAt: T3 })
    expect(gravado(file, CHAT)).toMatchObject({ enabled: true, ligadoEm: T3 })
  })

  it('CA4: `deleteAgent` desligando e `setPausedUntil` pausando não mudam `ligadoEm`', async () => {
    const { store, relogio, file } = comRelogio()
    const { agent } = agentOk(await store.saveAgent(agente()))
    const { agent: outro } = agentOk(await store.saveAgent(agente('Vendas')))
    bindingOk(await store.saveBinding({ chatId: CHAT, agentId: agent.id, enabled: true }))
    bindingOk(await store.saveBinding({ chatId: OUTRO, agentId: outro.id, enabled: true }))
    relogio.agora = T2
    expect(await store.setPausedUntil(OUTRO, T3)).toBe(true)
    ok(await store.deleteAgent({ id: agent.id }))
    const { bindings } = await store.state()
    expect(bindings.find((item) => item.chatId === CHAT)).toMatchObject({ enabled: false, ligadoEm: T1, updatedAt: T2 })
    expect(bindings.find((item) => item.chatId === OUTRO)).toMatchObject({ enabled: true, pausedUntil: T3, ligadoEm: T1 })
    expect([gravado(file, CHAT)?.ligadoEm, gravado(file, OUTRO)?.ligadoEm]).toEqual([T1, T1])
  })

  it('CA5: o pedido com a chave `ligadoEm` é recusado como inválido e nada é gravado', async () => {
    const { store, file } = comRelogio()
    const { agent } = agentOk(await store.saveAgent(agente()))
    const before = readFileSync(file, 'utf8')
    expect(await store.saveBinding({ chatId: CHAT, agentId: agent.id, enabled: true, ligadoEm: T2 })).toEqual({ ok: false, error: 'invalid' })
    expect(readFileSync(file, 'utf8')).toBe(before)
    expect((await store.state()).bindings).toEqual([])
  })

  it('CA6: o vínculo ligado gravado sem `ligadoEm` é lido sem o campo, sem regravar; salvo ligado de novo, continua sem', async () => {
    const { dir, file } = comRelogio()
    const vinculo = {
      chatId: CHAT,
      agentId: 'ag-1',
      enabled: true,
      mode: 'draft',
      ritmo: 'padrao',
      delayMinSeconds: 120,
      delayMaxSeconds: 300,
      typing: true,
      identify: false,
      about: '',
      hours: null,
      maxPerHour: 6,
      pauseOnMyReplyMinutes: 60,
      media: false,
      pausedUntil: null,
      updatedAt: T1,
    }
    const conteudo = `${JSON.stringify({ version: 2, agents: [{ id: 'ag-1', name: 'Recados', instructions: 'Anote o recado.', tone: '', never: '', model: 'haiku', createdAt: T1, updatedAt: T1 }], bindings: [vinculo], pausedAll: false, riskAcceptedAt: null }, null, 2)}\n`
    writeFileSync(file, conteudo)
    const { store, relogio } = comRelogio(dir)
    const lido = (await store.state()).bindings[0]
    expect(lido).toEqual(vinculo)
    expect(lido && 'ligadoEm' in lido).toBe(false)
    expect(readFileSync(file, 'utf8')).toBe(conteudo)
    relogio.agora = T2
    const { binding } = bindingOk(await store.saveBinding({ chatId: CHAT, agentId: 'ag-1', enabled: true, about: 'Cliente antigo' }))
    expect('ligadoEm' in binding).toBe(false)
    expect(binding.updatedAt).toBe(T2)
    expect(gravado(file, CHAT)).toMatchObject({ updatedAt: T2 })
    expect(Object.keys(gravado(file, CHAT) ?? {})).not.toContain('ligadoEm')
  })
})
