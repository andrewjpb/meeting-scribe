// Contrato 223 (passagem-e-volta-de-versao, CA1 a CA10): a recuperação do atendimento a partir do `.corrupt-<ms>`. O que
// falta no `atendimento.json` atual volta do `.corrupt` mais novo que o esquema aceita, com os vínculos desligados e sem
// pausa; nada do arquivo atual muda. Só os carimbos acima de `corruptVistoAte` são examinados; arquivo atual inválido
// não é tocado nem marcado.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { ATENDIMENTO_FILE, ATENDIMENTO_VERSION } from '../src/shared/atendimento'
import { atendimentoFileSchema } from '../src/shared/atendimento-schema'
import { AGENTS_FILE, gravarEspelho } from '../src/main/agents/store'
import { recuperarAoAbrir } from '../src/main/recuperacao'
import { recuperarAtendimento } from '../src/main/recuperacao/atendimento'
import { lerMarcador, marcarCorruptVisto, RECUPERACAO_FILE } from '../src/main/recuperacao/marcador'
import { createAtendimentoStore } from '../src/main/whatsapp/atendimento/store'

const NOW = Date.parse('2026-12-10T12:00:00.000Z')
const now = (): number => NOW
const AT = '2026-12-01T10:00:00.000Z'

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})
/** `userData` com a pasta `whatsapp/` dentro, como no app. */
const pastas = (): { userData: string; dir: string } => {
  const userData = mkdtempSync(join(tmpdir(), 'recuperacao-atendimento-'))
  dirs.push(userData)
  const dir = join(userData, 'whatsapp')
  mkdirSync(dir)
  return { userData, dir }
}

const agente = (id: string, name: string) => ({ id, name, instructions: 'Responda com educação.', tone: '', never: '', model: 'sonnet', createdAt: AT, updatedAt: AT })
const vinculo = (chatId: string, agentId: string, extra: Record<string, unknown> = {}) => ({
  chatId,
  agentId,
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
  updatedAt: AT,
  ...extra,
})
const conteudo = (agents: unknown[], bindings: unknown[] = []) => ({ version: ATENDIMENTO_VERSION, agents, bindings, pausedAll: false, riskAcceptedAt: null })

const X = '5511999990000@s.whatsapp.net'
const Y = '5511888880000@s.whatsapp.net'
const N = agente('ag-n', 'Nina')
const N2 = agente('ag-n', 'Nina de antes')
const A = agente('ag-a', 'Aldo')
const PAUSA = '2026-12-11T10:00:00.000Z'

const gravar = (dir: string, nome: string, valor: unknown): void => writeFileSync(join(dir, nome), typeof valor === 'string' ? valor : `${JSON.stringify(valor, null, 2)}\n`)
type NoDisco = { version: number; agents: unknown[]; bindings: { chatId: string }[]; pausedAll: boolean; riskAcceptedAt: string | null }
const ler = (dir: string, nome = ATENDIMENTO_FILE): NoDisco => JSON.parse(readFileSync(join(dir, nome), 'utf8')) as NoDisco
const bytes = (dir: string): Record<string, string> => Object.fromEntries(readdirSync(dir).map((nome) => [nome, readFileSync(join(dir, nome), 'utf8')]))
const recuperados = (dir: string): string[] => readdirSync(dir).filter((nome) => nome.startsWith(`${ATENDIMENTO_FILE}.recuperado-`))

/** O cenário do CA1: N no arquivo atual; A e N' com X→A (ligado, com pausa) e Y→N no `.corrupt-200`. */
const cenarioCa1 = (dir: string): void => {
  gravar(dir, ATENDIMENTO_FILE, conteudo([N]))
  gravar(dir, `${ATENDIMENTO_FILE}.corrupt-200`, conteudo([A, N2], [vinculo(X, 'ag-a', { pausedUntil: PAUSA }), vinculo(Y, 'ag-n')]))
}

describe('recuperarAtendimento (contrato 223)', () => {
  it('CA1: acrescenta o agente que falta e os vínculos desligados, sem trocar o que está no arquivo', async () => {
    const { userData, dir } = pastas()
    cenarioCa1(dir)
    expect(await recuperarAtendimento({ dir, userData, now })).toEqual({ agentes: 1, conversas: 2 })
    const arquivo = ler(dir)
    expect(arquivo.agents).toEqual([N, A])
    expect(arquivo.bindings).toEqual([vinculo(X, 'ag-a', { enabled: false, pausedUntil: null }), vinculo(Y, 'ag-n', { enabled: false, pausedUntil: null })])
    expect(recuperados(dir)).toEqual([`${ATENDIMENTO_FILE}.recuperado-${NOW}`])
    expect(existsSync(join(dir, `${ATENDIMENTO_FILE}.corrupt-200`))).toBe(false)
    expect(lerMarcador(userData).corruptVistoAte).toBe(200)
  })

  it('CA2: o vínculo que já está no arquivo atual fica igual e não é contado', async () => {
    const { userData, dir } = pastas()
    const atualX = vinculo(X, 'ag-n', { pausedUntil: PAUSA })
    gravar(dir, ATENDIMENTO_FILE, conteudo([N], [atualX]))
    gravar(dir, `${ATENDIMENTO_FILE}.corrupt-200`, conteudo([A], [vinculo(X, 'ag-a'), vinculo(Y, 'ag-a')]))
    expect(await recuperarAtendimento({ dir, userData, now })).toEqual({ agentes: 1, conversas: 1 })
    const arquivo = ler(dir)
    expect(arquivo.bindings[0]).toEqual(atualX)
    expect(arquivo.bindings.map((binding) => binding.chatId)).toEqual([X, Y])
  })

  it('CA3: vínculo para um agente que não está no recuperado nem no atual não entra', async () => {
    const { userData, dir } = pastas()
    gravar(dir, ATENDIMENTO_FILE, conteudo([N]))
    gravar(dir, `${ATENDIMENTO_FILE}.corrupt-200`, conteudo([A], [vinculo(X, 'ag-sumido'), vinculo(Y, 'ag-a')]))
    expect(await recuperarAtendimento({ dir, userData, now })).toEqual({ agentes: 1, conversas: 1 })
    expect(ler(dir).bindings.map((binding) => binding.chatId)).toEqual([Y])
  })

  it('CA4: o mais novo é lixo, vale o mais velho válido; o lixo fica e o carimbo marcado é o maior', async () => {
    const { userData, dir } = pastas()
    gravar(dir, ATENDIMENTO_FILE, conteudo([N]))
    gravar(dir, `${ATENDIMENTO_FILE}.corrupt-100`, conteudo([A]))
    gravar(dir, `${ATENDIMENTO_FILE}.corrupt-300`, '{ lixo')
    expect(await recuperarAtendimento({ dir, userData, now })).toEqual({ agentes: 1, conversas: 0 })
    expect(ler(dir).agents).toEqual([N, A])
    expect(existsSync(join(dir, `${ATENDIMENTO_FILE}.corrupt-100`))).toBe(false)
    expect(readFileSync(join(dir, `${ATENDIMENTO_FILE}.corrupt-300`), 'utf8')).toBe('{ lixo')
    expect(recuperados(dir)).toHaveLength(1)
    expect(lerMarcador(userData).corruptVistoAte).toBe(300)
  })

  it('CA5: dois válidos, usa só o mais novo; o mais velho fica e não é usado de novo', async () => {
    const { userData, dir } = pastas()
    const B = agente('ag-b', 'Beto')
    gravar(dir, ATENDIMENTO_FILE, conteudo([N]))
    gravar(dir, `${ATENDIMENTO_FILE}.corrupt-100`, conteudo([B]))
    gravar(dir, `${ATENDIMENTO_FILE}.corrupt-300`, conteudo([A]))
    expect(await recuperarAtendimento({ dir, userData, now })).toEqual({ agentes: 1, conversas: 0 })
    expect(ler(dir).agents).toEqual([N, A])
    expect(existsSync(join(dir, `${ATENDIMENTO_FILE}.corrupt-100`))).toBe(true)
    expect(existsSync(join(dir, `${ATENDIMENTO_FILE}.corrupt-300`))).toBe(false)
    expect(lerMarcador(userData).corruptVistoAte).toBe(300)
    const antes = bytes(dir)
    const marcadorAntes = readFileSync(join(userData, RECUPERACAO_FILE), 'utf8')
    expect(await recuperarAtendimento({ dir, userData, now: () => NOW + 1000 })).toEqual({ agentes: 0, conversas: 0 })
    expect(bytes(dir)).toEqual(antes)
    expect(readFileSync(join(userData, RECUPERACAO_FILE), 'utf8')).toBe(marcadorAntes)
  })

  it('CA6: sem o arquivo atual, ele nasce com os agentes do recuperado e os vínculos desligados e sem pausa', async () => {
    const { userData, dir } = pastas()
    gravar(dir, `${ATENDIMENTO_FILE}.corrupt-200`, { ...conteudo([A, N2], [vinculo(X, 'ag-a', { pausedUntil: PAUSA }), vinculo(Y, 'ag-n')]), pausedAll: true, riskAcceptedAt: AT })
    expect(await recuperarAtendimento({ dir, userData, now })).toEqual({ agentes: 2, conversas: 2 })
    expect(ler(dir)).toEqual({
      ...conteudo([A, N2], [vinculo(X, 'ag-a', { enabled: false, pausedUntil: null }), vinculo(Y, 'ag-n', { enabled: false, pausedUntil: null })]),
      pausedAll: true,
      riskAcceptedAt: AT,
    })
    expect(existsSync(join(dir, `${ATENDIMENTO_FILE}.corrupt-200`))).toBe(false)
  })

  it('CA7: arquivo atual inválido, nenhum arquivo muda e o carimbo não é marcado', async () => {
    const { userData, dir } = pastas()
    gravar(dir, ATENDIMENTO_FILE, { version: ATENDIMENTO_VERSION, agents: 'lixo' })
    gravar(dir, `${ATENDIMENTO_FILE}.corrupt-200`, conteudo([A]))
    await marcarCorruptVisto(userData, 50)
    const antes = bytes(dir)
    expect(await recuperarAtendimento({ dir, userData, now })).toEqual({ agentes: 0, conversas: 0 })
    expect(bytes(dir)).toEqual(antes)
    expect(lerMarcador(userData).corruptVistoAte).toBe(50)
    // Também quando nem é JSON.
    gravar(dir, ATENDIMENTO_FILE, '{ lixo')
    const antes2 = bytes(dir)
    expect(await recuperarAtendimento({ dir, userData, now })).toEqual({ agentes: 0, conversas: 0 })
    expect(bytes(dir)).toEqual(antes2)
    expect(lerMarcador(userData).corruptVistoAte).toBe(50)
  })

  it('CA8: recuperado que não traz nada que falte não grava nem renomeia, mas marca o carimbo', async () => {
    const { userData, dir } = pastas()
    gravar(dir, ATENDIMENTO_FILE, conteudo([N], [vinculo(X, 'ag-n')]))
    gravar(dir, `${ATENDIMENTO_FILE}.corrupt-200`, conteudo([N2], [vinculo(X, 'ag-n', { enabled: false })]))
    const antes = bytes(dir)
    expect(await recuperarAtendimento({ dir, userData, now })).toEqual({ agentes: 0, conversas: 0 })
    expect(bytes(dir)).toEqual(antes)
    expect(lerMarcador(userData).corruptVistoAte).toBe(200)
  })

  it('CA9: o arquivo gravado é 0600, passa no esquema e o store o lê sem criar `.corrupt`', async () => {
    const { userData, dir } = pastas()
    cenarioCa1(dir)
    await recuperarAtendimento({ dir, userData, now })
    expect(statSync(join(dir, ATENDIMENTO_FILE)).mode & 0o777).toBe(0o600)
    expect(atendimentoFileSchema.safeParse(ler(dir)).success).toBe(true)
    const state = await createAtendimentoStore({ dir, now }).state()
    expect(state.agents.map((agent) => agent.id)).toEqual(['ag-n', 'ag-a'])
    expect(state.bindings.every((binding) => !binding.enabled && binding.pausedUntil === null)).toBe(true)
    expect(readdirSync(dir).filter((nome) => nome.includes('.corrupt-'))).toEqual([])
  })

  it('sem nenhum `.corrupt` (ou sem a pasta), zeros sem criar nada', async () => {
    const { userData, dir } = pastas()
    gravar(dir, ATENDIMENTO_FILE, conteudo([N]))
    const antes = bytes(dir)
    expect(await recuperarAtendimento({ dir, userData, now })).toEqual({ agentes: 0, conversas: 0 })
    expect(bytes(dir)).toEqual(antes)
    expect(existsSync(join(userData, RECUPERACAO_FILE))).toBe(false)
    expect(await recuperarAtendimento({ dir: join(userData, 'nao-existe'), userData, now })).toEqual({ agentes: 0, conversas: 0 })
  })

  it('nenhum `.corrupt` válido: marca o maior carimbo e devolve zeros', async () => {
    const { userData, dir } = pastas()
    gravar(dir, ATENDIMENTO_FILE, conteudo([N]))
    gravar(dir, `${ATENDIMENTO_FILE}.corrupt-100`, '{ lixo')
    gravar(dir, `${ATENDIMENTO_FILE}.corrupt-300`, { version: 99 })
    const antes = bytes(dir)
    expect(await recuperarAtendimento({ dir, userData, now })).toEqual({ agentes: 0, conversas: 0 })
    expect(bytes(dir)).toEqual(antes)
    expect(lerMarcador(userData).corruptVistoAte).toBe(300)
  })
})

/** Um agente de Automações; `AUTO_A` com personagem (como a 0.32.0 grava), `AUTO_B` como a 0.31.0 grava. */
const automacao = {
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
  createdAt: AT,
  updatedAt: AT,
}
const AUTO_A = { ...automacao, id: 'auto-a', name: 'Tuca', character: 'pesquisa', fromTemplate: 'pesquisa', tone: 'Curioso.' }
const AUTO_B = { ...automacao, id: 'auto-b', name: 'Resumo da semana' }

/** O cenário do CA3 do 222: o app gravou A e B com o espelho; a versão antiga reescreveu só com B. Volta 1 agente. */
async function cenario222(userData: string): Promise<void> {
  const texto = `${JSON.stringify({ version: 1, agents: [AUTO_A, AUTO_B] }, null, 2)}\n`
  writeFileSync(join(userData, AGENTS_FILE), texto, { mode: 0o600 })
  await gravarEspelho(userData, texto, [AUTO_A, AUTO_B], '2026-12-09T10:00:00.000Z')
  writeFileSync(join(userData, AGENTS_FILE), JSON.stringify({ version: 1, agents: [AUTO_B] }), { mode: 0o600 })
}

describe('recuperarAoAbrir com o atendimento (contrato 223, CA10)', () => {
  it('soma os agentes do 222 aos do atendimento e abre o marcador uma vez com essas contagens', async () => {
    const { userData, dir } = pastas()
    await cenario222(userData)
    cenarioCa1(dir)
    const logs: string[] = []
    expect(await recuperarAoAbrir({ userData, agentsDir: userData, atendimentoDir: dir, now, log: (message) => logs.push(message) })).toEqual({ agentes: 2, conversas: 2 })
    expect(lerMarcador(userData)).toEqual({ version: 1, avisoAberto: true, agentes: 2, conversas: 2, em: '2026-12-10T12:00:00.000Z', corruptVistoAte: 200 })
    expect(logs).toHaveLength(1)
    expect(logs.join(' ')).not.toMatch(/Tuca|Aldo|Nina/)
  })

  it('sem `atendimentoDir`, usa a pasta `whatsapp/` dentro da pasta de dados, como o store', async () => {
    const { userData, dir } = pastas()
    cenarioCa1(dir)
    expect(await recuperarAoAbrir({ userData, agentsDir: userData, now, log: () => undefined })).toEqual({ agentes: 1, conversas: 2 })
  })

  it('com a recuperação do atendimento lançando, o retorno ainda traz os agentes do 222', async () => {
    const { userData } = pastas()
    await cenario222(userData)
    // Um arquivo no lugar da pasta: a listagem falha com ENOTDIR.
    const atendimentoDir = join(userData, 'nao-e-pasta')
    writeFileSync(atendimentoDir, '')
    const logs: string[] = []
    expect(await recuperarAoAbrir({ userData, agentsDir: userData, atendimentoDir, now, log: (message) => logs.push(message) })).toEqual({ agentes: 1, conversas: 0 })
    expect(lerMarcador(userData)).toMatchObject({ avisoAberto: true, agentes: 1, conversas: 0 })
    expect(logs.some((message) => message.includes('atendimento falhou'))).toBe(true)
  })

  it('com a recuperação dos agentes lançando, o atendimento ainda volta', async () => {
    const { userData, dir } = pastas()
    // Uma pasta no lugar do `agents.json`: a leitura falha com EISDIR.
    mkdirSync(join(userData, AGENTS_FILE))
    cenarioCa1(dir)
    expect(await recuperarAoAbrir({ userData, agentsDir: userData, atendimentoDir: dir, now, log: () => undefined })).toEqual({ agentes: 1, conversas: 2 })
  })
})

describe('recuperarAtendimento: a data de ligação do vínculo (contrato 227)', () => {
  it('CA8: o vínculo recuperado volta desligado e com o mesmo `ligadoEm`; o store o entrega com o campo', async () => {
    const { userData, dir } = pastas()
    const LIGADO = '2026-11-30T09:00:00.000Z'
    gravar(dir, ATENDIMENTO_FILE, conteudo([N]))
    gravar(dir, `${ATENDIMENTO_FILE}.corrupt-200`, conteudo([A], [vinculo(X, 'ag-a', { pausedUntil: PAUSA, ligadoEm: LIGADO })]))
    expect(await recuperarAtendimento({ dir, userData, now })).toEqual({ agentes: 1, conversas: 1 })
    const esperado = vinculo(X, 'ag-a', { enabled: false, pausedUntil: null, ligadoEm: LIGADO })
    expect(ler(dir).bindings).toEqual([esperado])
    expect((await createAtendimentoStore({ dir, now }).state()).bindings).toEqual([esperado])
  })
})
