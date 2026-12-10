// Contrato 222 (passagem-e-volta-de-versao, CA9): o marcador `recuperacao.json`. Com o aviso aberto as contagens somam,
// fechado substituem; fechar zera e mantém até onde os `.corrupt` foram vistos, que nunca volta para trás. Arquivo
// ausente ou com lixo vale o padrão, sem lançar.
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { fecharAviso, lerMarcador, marcarCorruptVisto, RECUPERACAO_FILE, registrarRecuperacao } from '../src/main/recuperacao/marcador'

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})
const tempDir = (): string => {
  const dir = mkdtempSync(join(tmpdir(), 'recuperacao-marcador-'))
  dirs.push(dir)
  return dir
}

const PADRAO = { version: 1, avisoAberto: false, agentes: 0, conversas: 0, em: null, corruptVistoAte: 0 }
const noDisco = (dir: string): unknown => JSON.parse(readFileSync(join(dir, RECUPERACAO_FILE), 'utf8')) as unknown

describe('marcador da recuperação (contrato 222, CA9)', () => {
  it('sem o arquivo, o padrão', () => {
    expect(lerMarcador(tempDir())).toEqual(PADRAO)
  })

  it.each([['lixo', '{ lixo'], ['versão desconhecida', JSON.stringify({ ...PADRAO, version: 2 })], ['contagem negativa', JSON.stringify({ ...PADRAO, agentes: -1 })], ['chave a mais', JSON.stringify({ ...PADRAO, extra: 1 })]])(
    'arquivo com %s vale o padrão, sem lançar',
    (_caso, conteudo) => {
      const dir = tempDir()
      writeFileSync(join(dir, RECUPERACAO_FILE), conteudo)
      expect(lerMarcador(dir)).toEqual(PADRAO)
    },
  )

  it('registrar com o aviso fechado substitui e abre; aberto, soma; fechar zera; tudo em 0600', async () => {
    const dir = tempDir()
    await registrarRecuperacao(dir, { agentes: 2, conversas: 0 }, () => Date.parse('2026-12-10T12:00:00.000Z'))
    expect(noDisco(dir)).toEqual({ ...PADRAO, avisoAberto: true, agentes: 2, conversas: 0, em: '2026-12-10T12:00:00.000Z' })
    expect(statSync(join(dir, RECUPERACAO_FILE)).mode & 0o777).toBe(0o600)
    await registrarRecuperacao(dir, { agentes: 1, conversas: 3 }, () => Date.parse('2026-12-10T13:00:00.000Z'))
    expect(noDisco(dir)).toEqual({ ...PADRAO, avisoAberto: true, agentes: 3, conversas: 3, em: '2026-12-10T13:00:00.000Z' })
    await fecharAviso(dir)
    expect(noDisco(dir)).toMatchObject({ avisoAberto: false, agentes: 0, conversas: 0 })
    // Fechado, a próxima substitui (não soma ao que já foi mostrado).
    await registrarRecuperacao(dir, { agentes: 0, conversas: 1 }, () => Date.parse('2026-12-11T09:00:00.000Z'))
    expect(noDisco(dir)).toEqual({ ...PADRAO, avisoAberto: true, agentes: 0, conversas: 1, em: '2026-12-11T09:00:00.000Z' })
    expect(statSync(join(dir, RECUPERACAO_FILE)).mode & 0o777).toBe(0o600)
  })

  it('`corruptVistoAte` nunca diminui e sobrevive a fechar o aviso', async () => {
    const dir = tempDir()
    await marcarCorruptVisto(dir, 9)
    await marcarCorruptVisto(dir, 5)
    expect(lerMarcador(dir).corruptVistoAte).toBe(9)
    await registrarRecuperacao(dir, { agentes: 1, conversas: 0 })
    await fecharAviso(dir)
    expect(lerMarcador(dir)).toMatchObject({ avisoAberto: false, agentes: 0, conversas: 0, corruptVistoAte: 9 })
    await marcarCorruptVisto(dir, 12)
    expect(noDisco(dir)).toMatchObject({ corruptVistoAte: 12 })
  })

  it('fechar sem o arquivo grava o padrão', async () => {
    const dir = tempDir()
    await fecharAviso(dir)
    expect(noDisco(dir)).toEqual(PADRAO)
  })
})
