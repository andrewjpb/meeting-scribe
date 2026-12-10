// Contrato 222 (passagem-e-volta-de-versao, CA2 a CA8, CA10 e CA12): a reconciliação do `agents.json` com o espelho na
// abertura. Uma versão antiga que reescreve o arquivo descarta os agentes com personagem; eles voltam do espelho, no fim
// da lista, sem tocar no que está no arquivo. Quem gravou entendendo os campos novos apagou de propósito: nada volta.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { decidirInstalacao, iniciarAgentesProntos, seedDaInstalacaoNova, temMarcador } from '../src/main/agents/semear'
import { AGENTS_ESPELHO_FILE, AGENTS_FILE, createFileAgentsStore, gravarEspelho } from '../src/main/agents/store'
import { reconciliarAgentes } from '../src/main/recuperacao/agentes'
import { recuperarAoAbrir } from '../src/main/recuperacao'
import { lerMarcador, RECUPERACAO_FILE } from '../src/main/recuperacao/marcador'
import { createAtendimentoStore } from '../src/main/whatsapp/atendimento/store'

const NOW = Date.parse('2026-12-10T12:00:00.000Z')
const now = (): number => NOW

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})
const tempDir = (): string => {
  const dir = mkdtempSync(join(tmpdir(), 'recuperacao-agentes-'))
  dirs.push(dir)
  return dir
}

const base = {
  description: 'Resume as reuniões.',
  icon: 'calendar',
  color: 'yellow',
  instructions: 'Resuma as reuniões da semana.',
  profile: 'claude',
  model: 'sonnet',
  thinkMore: false,
  scope: { kind: '7d' },
  web: false,
  funil: false,
  tarefas: false,
  mcpServers: [],
  output: { kind: 'chat' },
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
}
/** Com personagem (só a 0.32.0 em diante grava). */
const A = { ...base, id: 'ag-a', name: 'Tuca', character: 'pesquisa', fromTemplate: 'pesquisa', tone: 'Curioso.' }
const C = { ...base, id: 'ag-c', name: 'Bia', character: 'agenda' }
/** Como a 0.31.0 grava. */
const B = { ...base, id: 'ag-b', name: 'Resumo da semana' }

/** O texto do `agents.json` como o app grava; `compacto` imita outro programa que reescreve o arquivo. */
const texto = (agents: unknown[], compacto = false): string => (compacto ? JSON.stringify({ version: 1, agents }) : `${JSON.stringify({ version: 1, agents }, null, 2)}\n`)
const gravarArquivo = (dir: string, conteudo: string): void => writeFileSync(join(dir, AGENTS_FILE), conteudo, { mode: 0o600 })
/** O estado que a 0.33.0 deixa: o arquivo e o espelho batendo. */
async function gravadoPeloApp(dir: string, agents: unknown[]): Promise<void> {
  const conteudo = texto(agents)
  gravarArquivo(dir, conteudo)
  await gravarEspelho(dir, conteudo, agents, '2026-12-09T10:00:00.000Z')
}

const bytes = (dir: string, name: string): Buffer => readFileSync(join(dir, name))
const resumo = (dir: string): string => createHash('sha256').update(bytes(dir, AGENTS_FILE)).digest('hex')
const arquivo = (dir: string): Record<string, unknown>[] => (JSON.parse(readFileSync(join(dir, AGENTS_FILE), 'utf8')) as { agents: Record<string, unknown>[] }).agents
const espelho = (dir: string): { version: number; sha256: string; gravadoEm: string; agents: Record<string, unknown>[] } =>
  JSON.parse(readFileSync(join(dir, AGENTS_ESPELHO_FILE), 'utf8')) as { version: number; sha256: string; gravadoEm: string; agents: Record<string, unknown>[] }
const modo = (dir: string, name: string): number => statSync(join(dir, name)).mode & 0o777

describe('reconciliarAgentes (contrato 222)', () => {
  it('CA2: sem espelho, cria o espelho do arquivo atual e não mexe no `agents.json`', async () => {
    const dir = tempDir()
    gravarArquivo(dir, texto([A, B], true))
    const antes = bytes(dir, AGENTS_FILE)
    expect(await reconciliarAgentes(dir, { now })).toEqual({ recuperados: 0 })
    expect(bytes(dir, AGENTS_FILE).equals(antes)).toBe(true)
    expect(espelho(dir)).toEqual({ version: 1, sha256: resumo(dir), gravadoEm: '2026-12-10T12:00:00.000Z', agents: [A, B] })
    expect(modo(dir, AGENTS_ESPELHO_FILE)).toBe(0o600)
  })

  it('espelho inválido vale como ausente: é refeito a partir do arquivo', async () => {
    const dir = tempDir()
    gravarArquivo(dir, texto([B]))
    writeFileSync(join(dir, AGENTS_ESPELHO_FILE), '{ lixo')
    expect(await reconciliarAgentes(dir, { now })).toEqual({ recuperados: 0 })
    expect(espelho(dir)).toMatchObject({ sha256: resumo(dir), agents: [B] })
  })

  it('CA3: a versão antiga reescreveu só com B; A volta no fim, B fica como estava e o espelho bate com o arquivo novo', async () => {
    const dir = tempDir()
    await gravadoPeloApp(dir, [A, B])
    gravarArquivo(dir, texto([B], true))
    expect(await reconciliarAgentes(dir, { now })).toEqual({ recuperados: 1 })
    const lista = arquivo(dir)
    expect(lista.map((agent) => agent.id)).toEqual(['ag-b', 'ag-a'])
    expect(lista[0]).toEqual(B)
    expect(lista[1]).toEqual(A)
    expect((JSON.parse(readFileSync(join(dir, AGENTS_FILE), 'utf8')) as { version: number }).version).toBe(1)
    expect(modo(dir, AGENTS_FILE)).toBe(0o600)
    expect(espelho(dir).sha256).toBe(resumo(dir))
    expect(espelho(dir).agents).toEqual(lista)
    expect(readdirSync(dir).filter((name) => name.includes('.tmp-'))).toEqual([])
    // Abrir de novo não faz mais nada.
    expect(await reconciliarAgentes(dir, { now })).toEqual({ recuperados: 0 })
  })

  it('CA4: o arquivo ainda tem agente com personagem; A foi apagado de propósito e não volta', async () => {
    const dir = tempDir()
    await gravadoPeloApp(dir, [A, C])
    gravarArquivo(dir, texto([C]))
    const antes = bytes(dir, AGENTS_FILE)
    expect(await reconciliarAgentes(dir, { now })).toEqual({ recuperados: 0 })
    expect(bytes(dir, AGENTS_FILE).equals(antes)).toBe(true)
    expect(espelho(dir).agents).toEqual([C])
    expect(espelho(dir).sha256).toBe(resumo(dir))
  })

  it('CA5: agente sem campo novo que sumiu do arquivo não volta', async () => {
    const dir = tempDir()
    const D = { ...base, id: 'ag-d', name: 'Outro antigo' }
    await gravadoPeloApp(dir, [B, D])
    gravarArquivo(dir, texto([D], true))
    const antes = bytes(dir, AGENTS_FILE)
    expect(await reconciliarAgentes(dir, { now })).toEqual({ recuperados: 0 })
    expect(bytes(dir, AGENTS_FILE).equals(antes)).toBe(true)
    expect(espelho(dir)).toMatchObject({ sha256: resumo(dir), agents: [D] })
  })

  it.each([
    ['JSON quebrado', '{ "version": 1, "agents": ['],
    ['sem `version: 1`', JSON.stringify({ version: 2, agents: [B] })],
    ['sem a lista', JSON.stringify({ version: 1 })],
  ])('CA6: `agents.json` com %s: arquivo e espelho ficam iguais byte a byte', async (_caso, conteudo) => {
    const dir = tempDir()
    await gravadoPeloApp(dir, [A, B])
    gravarArquivo(dir, conteudo)
    const antes = { arquivo: bytes(dir, AGENTS_FILE), espelho: bytes(dir, AGENTS_ESPELHO_FILE) }
    expect(await reconciliarAgentes(dir, { now })).toEqual({ recuperados: 0 })
    expect(bytes(dir, AGENTS_FILE).equals(antes.arquivo)).toBe(true)
    expect(bytes(dir, AGENTS_ESPELHO_FILE).equals(antes.espelho)).toBe(true)
  })

  it('CA6: `agents.json` inválido e sem espelho: o espelho não é criado', async () => {
    const dir = tempDir()
    gravarArquivo(dir, '{ lixo')
    expect(await reconciliarAgentes(dir, { now })).toEqual({ recuperados: 0 })
    expect(readdirSync(dir)).toEqual([AGENTS_FILE])
  })

  it('CA7: resumo igual, nenhum dos dois arquivos é reescrito', async () => {
    const dir = tempDir()
    await gravadoPeloApp(dir, [A, B])
    const antes = { arquivo: statSync(join(dir, AGENTS_FILE)).mtimeMs, espelho: statSync(join(dir, AGENTS_ESPELHO_FILE)).mtimeMs }
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(await reconciliarAgentes(dir, { now })).toEqual({ recuperados: 0 })
    expect(statSync(join(dir, AGENTS_FILE)).mtimeMs).toBe(antes.arquivo)
    expect(statSync(join(dir, AGENTS_ESPELHO_FILE)).mtimeMs).toBe(antes.espelho)
  })

  it('CA8: agente do espelho que não passa no esquema fica de fora; o de id que já está no arquivo não é alterado', async () => {
    const dir = tempDir()
    const quebrado = { ...base, id: 'ag-quebrado', name: '', character: 'saude' }
    const bNoEspelho = { ...B, name: 'Nome de antes', character: 'analise' }
    await gravadoPeloApp(dir, [bNoEspelho, quebrado, A])
    gravarArquivo(dir, texto([B], true))
    expect(await reconciliarAgentes(dir, { now })).toEqual({ recuperados: 1 })
    expect(arquivo(dir)).toEqual([B, A])
  })

  it('CA8: sem nenhum candidato válido, só o espelho é atualizado', async () => {
    const dir = tempDir()
    const quebrado = { ...base, id: 'ag-quebrado', model: 'modelo-que-nao-existe-no-esquema', profile: 'outro', character: 'saude' }
    await gravadoPeloApp(dir, [B, quebrado])
    gravarArquivo(dir, texto([B], true))
    const antes = bytes(dir, AGENTS_FILE)
    expect(await reconciliarAgentes(dir, { now })).toEqual({ recuperados: 0 })
    expect(bytes(dir, AGENTS_FILE).equals(antes)).toBe(true)
    expect(espelho(dir)).toMatchObject({ sha256: resumo(dir), agents: [B] })
  })
})

describe('recuperarAoAbrir (contrato 222, CA10)', () => {
  it('no cenário do CA3 devolve 1 agente e abre o aviso no marcador', async () => {
    const userData = tempDir()
    await gravadoPeloApp(userData, [A, B])
    gravarArquivo(userData, texto([B], true))
    const logs: string[] = []
    expect(await recuperarAoAbrir({ userData, agentsDir: userData, now, log: (message) => logs.push(message) })).toEqual({ agentes: 1, conversas: 0 })
    expect(lerMarcador(userData)).toEqual({ version: 1, avisoAberto: true, agentes: 1, conversas: 0, em: '2026-12-10T12:00:00.000Z', corruptVistoAte: 0 })
    expect(arquivo(userData).map((agent) => agent.id)).toEqual(['ag-b', 'ag-a'])
    // O log leva só contagens.
    expect(logs.join(' ')).not.toContain('Tuca')
  })

  it('sem nada para voltar, não grava o marcador', async () => {
    const userData = tempDir()
    await gravadoPeloApp(userData, [A, B])
    expect(await recuperarAoAbrir({ userData, agentsDir: userData, now, log: () => undefined })).toEqual({ agentes: 0, conversas: 0 })
    expect(existsSync(join(userData, RECUPERACAO_FILE))).toBe(false)
  })

  it('com a leitura falhando, devolve zeros sem lançar', async () => {
    const userData = tempDir()
    // Uma pasta no lugar do `agents.json`: a leitura falha com EISDIR.
    mkdirSync(join(userData, AGENTS_FILE))
    const logs: string[] = []
    await expect(recuperarAoAbrir({ userData, agentsDir: userData, now, log: (message) => logs.push(message) })).resolves.toEqual({ agentes: 0, conversas: 0 })
    expect(logs).toHaveLength(1)
    expect(existsSync(join(userData, RECUPERACAO_FILE))).toBe(false)
  })
})

describe('instalação nova (contrato 222, CA12)', () => {
  it('sem `agents.json`, a reconciliação não cria nada; a semeadura grava o arquivo e o espelho nasce junto', async () => {
    const userData = tempDir()
    expect(await recuperarAoAbrir({ userData, agentsDir: userData, now, log: () => undefined })).toEqual({ agentes: 0, conversas: 0 })
    expect(readdirSync(userData)).toEqual([])
    const instalacao = decidirInstalacao(userData)
    expect(instalacao).toBe('nova')
    const agents = createFileAgentsStore({ dir: userData, now, ...(!temMarcador(userData) ? { seed: seedDaInstalacaoNova } : {}) })
    const atendimento = createAtendimentoStore({ dir: join(userData, 'whatsapp'), now })
    await iniciarAgentesProntos(userData, instalacao, { agents, atendimento, now })
    expect((await agents.list()).map((agent) => agent.name)).toEqual(['Beto', 'Bia', 'Tuca'])
    expect(espelho(userData).sha256).toBe(resumo(userData))
    expect(espelho(userData).agents).toEqual(arquivo(userData))
    expect(modo(userData, AGENTS_ESPELHO_FILE)).toBe(0o600)
    // Abrir de novo: tudo bate, nada é reescrito nem marcado.
    expect(await reconciliarAgentes(userData, { now })).toEqual({ recuperados: 0 })
    expect(existsSync(join(userData, RECUPERACAO_FILE))).toBe(false)
  })
})
