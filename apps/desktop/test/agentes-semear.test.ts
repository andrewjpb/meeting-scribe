// Contrato 216 (CA3 a CA5 e o adendo A1): a decisão "instalação nova", o marcador e a semeadura única, com os stores de
// verdade numa pasta temporária, montados como o `whenReady` monta (o `seed` dos prontos só na nova e sem marcador).
// Quem já usa o app nunca tem os dados tocados: nada é acrescentado, trocado nem apagado.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  AGENTES_PRONTOS_FILE,
  decidirInstalacao,
  estadoDaFaixa,
  fecharFaixa,
  iniciarAgentesProntos,
  lerMarcador,
  seedDaInstalacaoNova,
  semearAgentesProntos,
  SINAIS_DE_USO,
  temMarcador,
  type DestinoAutomacoes,
  type IniciarDeps,
  type Instalacao,
} from '../src/main/agents/semear'
import { AGENTS_FILE, createFileAgentsStore, type AgentsStore } from '../src/main/agents/store'
import { createAtendimentoStore, type AtendimentoStore } from '../src/main/whatsapp/atendimento/store'
import { ATENDIMENTO_FILE } from '../src/shared/atendimento'
import { EXAMPLE_AGENTS, type AgentSaveResult } from '../src/shared/automations'

const pastas: string[] = []
const novaPasta = (): string => {
  const dir = mkdtempSync(join(tmpdir(), 'agentes-semear-'))
  pastas.push(dir)
  return dir
}
afterEach(() => {
  for (const dir of pastas.splice(0)) rmSync(dir, { recursive: true, force: true })
})

/** Um "abrir o app": a decisão antes dos stores, os stores como o `createAppServices`, e a semeadura do boot. */
async function abrir(userData: string): Promise<{ instalacao: Instalacao; agents: AgentsStore; atendimento: AtendimentoStore; agendamentos: string[] }> {
  const instalacao = decidirInstalacao(userData)
  const agents = createFileAgentsStore({ dir: userData, ...(instalacao === 'nova' && !temMarcador(userData) ? { seed: seedDaInstalacaoNova } : {}) })
  const atendimento = createAtendimentoStore({ dir: join(userData, 'whatsapp') })
  // O store de agendamentos falso: qualquer acesso fica registrado (a semeadura nunca deve tocar nele, N8).
  const agendamentos: string[] = []
  const schedules = new Proxy({}, { get: (_alvo, nome) => (agendamentos.push(String(nome)), () => agendamentos.push(`${String(nome)}()`)) })
  const deps: IniciarDeps & { schedules: unknown } = { agents, atendimento, schedules, now: () => Date.parse('2026-12-10T12:00:00Z') }
  await iniciarAgentesProntos(userData, instalacao, deps)
  return { instalacao, agents, atendimento, agendamentos }
}

const nomes = async (agents: AgentsStore): Promise<string[]> => (await agents.list()).map((agent) => agent.name)

describe('CA3: decidirInstalacao', () => {
  it('pasta vazia é instalação nova', () => {
    expect(decidirInstalacao(novaPasta())).toBe('nova')
  })

  it.each(SINAIS_DE_USO)('com %s é instalação que já existia', (sinal) => {
    const dir = novaPasta()
    if (sinal.endsWith('.json')) writeFileSync(join(dir, sinal), '{}')
    else mkdirSync(join(dir, sinal))
    expect(decidirInstalacao(dir)).toBe('existente')
  })

  it('só os arquivos do Electron (Preferences, Local Storage/) não contam', () => {
    const dir = novaPasta()
    writeFileSync(join(dir, 'Preferences'), '{}')
    mkdirSync(join(dir, 'Local Storage'))
    expect(decidirInstalacao(dir)).toBe('nova')
  })
})

describe('CA4: instalação nova', () => {
  it('Beto, Bia e Tuca em Agentes; Capi, Jaci e Gui em Atendimento; parados, sem agendamento, conversa nem aceite', async () => {
    const dir = novaPasta()
    const { instalacao, agents, atendimento, agendamentos } = await abrir(dir)
    expect(instalacao).toBe('nova')
    const lista = await agents.list()
    expect(lista.map((agent) => agent.name)).toEqual(['Beto', 'Bia', 'Tuca'])
    expect(lista.some((agent) => EXAMPLE_AGENTS.some((example) => example.name === agent.name))).toBe(false)
    expect(lista.map((agent) => [agent.character, agent.fromTemplate])).toEqual([
      ['reunioes', 'reunioes'],
      ['agenda', 'agenda'],
      ['pesquisa', 'pesquisa'],
    ])
    for (const agent of lista) expect({ web: agent.web, funil: agent.funil, tarefas: agent.tarefas, output: agent.output }).toEqual({ web: false, funil: false, tarefas: false, output: { kind: 'chat' } })
    const estado = await atendimento.state()
    expect(estado.agents.map((agent) => agent.name)).toEqual(['Capi', 'Jaci', 'Gui'])
    expect(estado.agents.map((agent) => [agent.character, agent.fromTemplate])).toEqual([
      ['atendente', 'atendente'],
      ['vendas', 'vendas'],
      ['suporte', 'suporte'],
    ])
    expect(estado.bindings).toEqual([])
    expect(estado.riskAcceptedAt).toBeNull()
    expect(estado.pausedAll).toBe(false)
    expect(agendamentos).toEqual([])
    expect(existsSync(join(dir, 'schedules.json'))).toBe(false)
    expect(lerMarcador(dir)).toEqual({ version: 1, instalacao: 'nova', decididoEm: '2026-12-10T12:00:00.000Z', faixaAberta: true })
    expect(statSync(join(dir, AGENTES_PRONTOS_FILE)).mode & 0o777).toBe(0o600)
    expect(estadoDaFaixa(dir)).toEqual({ faixaAberta: true })
  })
})

describe('CA5 e adendo A1: uma vez só; quem já usa o app não é tocado', () => {
  it('apagar o Beto e abrir de novo não o traz de volta, nem cria nada', async () => {
    const dir = novaPasta()
    const primeira = await abrir(dir)
    const beto = (await primeira.agents.list()).find((agent) => agent.name === 'Beto')
    expect(await primeira.agents.remove(beto?.id)).toBe(true)
    const antes = { agents: readFileSync(join(dir, AGENTS_FILE), 'utf8'), atendimento: readFileSync(join(dir, 'whatsapp', ATENDIMENTO_FILE), 'utf8'), marcador: readFileSync(join(dir, AGENTES_PRONTOS_FILE), 'utf8') }
    for (const decisao of ['existente', 'nova'] as const) {
      const agents = createFileAgentsStore({ dir })
      const atendimento = createAtendimentoStore({ dir: join(dir, 'whatsapp') })
      expect(await iniciarAgentesProntos(dir, decisao, { agents, atendimento })).toBeNull()
      expect(await nomes(agents)).toEqual(['Bia', 'Tuca'])
    }
    const segunda = await abrir(dir)
    expect(segunda.instalacao).toBe('existente')
    expect(await nomes(segunda.agents)).toEqual(['Bia', 'Tuca'])
    expect(readFileSync(join(dir, AGENTS_FILE), 'utf8')).toBe(antes.agents)
    expect(readFileSync(join(dir, 'whatsapp', ATENDIMENTO_FILE), 'utf8')).toBe(antes.atendimento)
    expect(readFileSync(join(dir, AGENTES_PRONTOS_FILE), 'utf8')).toBe(antes.marcador)
  })

  it('agents.json com os quatro exemplos de antes fica intacto byte a byte; o atendimento continua sem agente', async () => {
    const dir = novaPasta()
    await createFileAgentsStore({ dir }).list()
    const antes = readFileSync(join(dir, AGENTS_FILE))
    const { instalacao, agents, atendimento } = await abrir(dir)
    expect(instalacao).toBe('existente')
    expect(await nomes(agents)).toEqual(EXAMPLE_AGENTS.map((example) => example.name))
    expect(readFileSync(join(dir, AGENTS_FILE)).equals(antes)).toBe(true)
    expect((await atendimento.state()).agents).toEqual([])
    expect(existsSync(join(dir, 'whatsapp', ATENDIMENTO_FILE))).toBe(false)
    expect(lerMarcador(dir)).toMatchObject({ instalacao: 'existente', faixaAberta: false })
  })

  it('agents.json vazio (a pessoa apagou os exemplos) continua vazio', async () => {
    const dir = novaPasta()
    writeFileSync(join(dir, AGENTS_FILE), `${JSON.stringify({ version: 1, agents: [] }, null, 2)}\n`)
    const antes = readFileSync(join(dir, AGENTS_FILE))
    const { agents, atendimento } = await abrir(dir)
    expect(await agents.list()).toEqual([])
    expect((await atendimento.state()).agents).toEqual([])
    expect(readFileSync(join(dir, AGENTS_FILE)).equals(antes)).toBe(true)
  })

  it('atendimento.json de quem já usa fica intacto (nenhum agente de atendimento entra)', async () => {
    const dir = novaPasta()
    const store = createAtendimentoStore({ dir: join(dir, 'whatsapp') })
    expect((await store.saveAgent({ id: null, name: 'Recados', instructions: 'Regras', model: 'haiku' })).ok).toBe(true)
    const antes = readFileSync(join(dir, 'whatsapp', ATENDIMENTO_FILE))
    const { atendimento } = await abrir(dir)
    expect((await atendimento.state()).agents.map((agent) => agent.name)).toEqual(['Recados'])
    expect(readFileSync(join(dir, 'whatsapp', ATENDIMENTO_FILE)).equals(antes)).toBe(true)
  })

  it('pasta que já existia sem agentes: nenhum agente criado e marcador "existente" sem faixa', async () => {
    const dir = novaPasta()
    writeFileSync(join(dir, 'settings.json'), '{}')
    writeFileSync(join(dir, AGENTS_FILE), `${JSON.stringify({ version: 1, agents: [] })}\n`)
    const { agents, atendimento } = await abrir(dir)
    expect(await agents.list()).toEqual([])
    expect((await atendimento.state()).agents).toEqual([])
    expect(lerMarcador(dir)).toMatchObject({ version: 1, instalacao: 'existente', faixaAberta: false })
    expect(estadoDaFaixa(dir)).toEqual({ faixaAberta: false })
  })

  it('pasta que já existia sem agents.json: o store semeia os exemplos de hoje (o `seed` padrão)', async () => {
    const dir = novaPasta()
    writeFileSync(join(dir, 'settings.json'), '{}')
    const { instalacao, agents } = await abrir(dir)
    expect(instalacao).toBe('existente')
    expect(await nomes(agents)).toEqual(EXAMPLE_AGENTS.map((example) => example.name))
  })

  it('fechar a faixa numa nova grava `faixaAberta: false`, e abrir de novo não a reabre', async () => {
    const dir = novaPasta()
    await abrir(dir)
    expect(await fecharFaixa(dir)).toEqual({ ok: true })
    expect(lerMarcador(dir)).toMatchObject({ instalacao: 'nova', faixaAberta: false })
    const agents = createFileAgentsStore({ dir })
    const atendimento = createAtendimentoStore({ dir: join(dir, 'whatsapp') })
    await iniciarAgentesProntos(dir, 'nova', { agents, atendimento })
    expect(estadoDaFaixa(dir)).toEqual({ faixaAberta: false })
    expect(await nomes(agents)).toEqual(['Beto', 'Bia', 'Tuca'])
  })
})

describe('semearAgentesProntos', () => {
  it('recusa de um não impede os outros; o log leva só o id; o marcador é gravado mesmo assim', async () => {
    const dir = novaPasta()
    const real = createFileAgentsStore({ dir, seed: () => [] })
    const agents: DestinoAutomacoes = {
      list: () => real.list(),
      save: async (input): Promise<AgentSaveResult> => ((input as { fromTemplate?: string }).fromTemplate === 'reunioes' ? { ok: false, error: 'full' } : real.save(input)),
    }
    const atendimento = createAtendimentoStore({ dir: join(dir, 'whatsapp') })
    const log = vi.fn()
    const marcador = vi.fn(async () => undefined)
    expect(await semearAgentesProntos({ agents, atendimento, marcador, log })).toEqual({ automacoes: 2, atendimento: 3 })
    expect(await nomes(real)).toEqual(['Bia', 'Tuca'])
    expect(log).toHaveBeenCalledTimes(1)
    expect(log.mock.calls[0]?.[0]).toBe('[agentes-prontos] reunioes não foi criado (full)')
    expect(marcador).toHaveBeenCalledTimes(1)
  })

  it('não repete o que já existe (pelo modelo de origem) e escolhe nome livre ao lado de um agente da pessoa', async () => {
    const dir = novaPasta()
    const agents = createFileAgentsStore({ dir, seed: () => [] })
    const atendimento = createAtendimentoStore({ dir: join(dir, 'whatsapp') })
    const beto = { ...seedDaInstalacaoNova()[0], id: null, fromTemplate: undefined, character: null }
    expect((await agents.save(beto)).ok).toBe(true)
    expect(await semearAgentesProntos({ agents, atendimento })).toEqual({ automacoes: 3, atendimento: 3 })
    expect(await nomes(agents)).toEqual(['Beto', 'Beto 2', 'Bia', 'Tuca'])
    expect(await semearAgentesProntos({ agents, atendimento })).toEqual({ automacoes: 0, atendimento: 0 })
  })
})
