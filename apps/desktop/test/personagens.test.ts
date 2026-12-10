// Contrato 209 (CA1 a CA4): o catálogo dos 18 personagens contra a tabela da spec, as 90 imagens do pacote (WebP pelos
// bytes, 192 px nas poses e 72 no rosto, a soma dentro dos 4 MB da N5), o caminho relativo da imagem e o texto
// alternativo da R11.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CHARACTER_IDS, CHARACTER_POSES, CHARACTERS, characterAlt, characterById, characterImagePath, isCharacterId } from '../src/shared/personagens'

const ROOT = resolve(__dirname, '..')
const IMAGES = join(ROOT, 'src/renderer/public/personagens')
const SPEC = resolve(ROOT, '../../docs/specs/_archive/agentes-personagem/spec.md')

/** Largura e altura de um WebP pelo cabeçalho: VP8 (com perda), VP8L (sem perda) ou VP8X (estendido). */
function webpSize(bytes: Buffer): { width: number; height: number } {
  const chunk = bytes.toString('ascii', 12, 16)
  if (chunk === 'VP8 ') return { width: bytes.readUInt16LE(26) & 0x3fff, height: bytes.readUInt16LE(28) & 0x3fff }
  if (chunk === 'VP8L') {
    const bits = bytes.readUInt32LE(21)
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 }
  }
  if (chunk === 'VP8X') return { width: bytes.readUIntLE(24, 3) + 1, height: bytes.readUIntLE(27, 3) + 1 }
  throw new Error(`cabeçalho WebP desconhecido: ${chunk}`)
}

describe('catálogo dos personagens (CA1)', () => {
  it('tem os 18 ids do D1, na ordem', () => {
    expect([...CHARACTER_IDS]).toEqual(['atendente', 'triagem', 'pesquisa', 'agenda', 'redacao', 'analise', 'vendas', 'financeiro', 'suporte', 'reunioes', 'social', 'ensino', 'juridico', 'compras', 'saude', 'pessoas', 'viagens', 'geral'])
    expect(CHARACTERS).toHaveLength(18)
    expect(CHARACTERS.map((character) => character.id)).toEqual([...CHARACTER_IDS])
  })

  it('devolve a onça de vendas', () => {
    expect(characterById('vendas')).toMatchObject({ bicho: 'Onça', papel: 'Vendas', nome: 'Jaci', jeito: 'Confiante e cordial, conduz a conversa até o próximo passo.', tipo: 'atendimento' })
  })

  it('bate com a tabela "Nomes e jeitos sugeridos" da spec, linha por linha', () => {
    const spec = readFileSync(SPEC, 'utf8')
    const start = spec.indexOf('## Nomes e jeitos sugeridos')
    expect(start).toBeGreaterThan(-1)
    const rows = spec
      .slice(start)
      .split('\n')
      .filter((line) => line.startsWith('| ') && !line.startsWith('| Id ') && !line.startsWith('|---'))
      .slice(0, 18)
      .map((line) => line.split('|').slice(1, -1).map((cell) => cell.trim()))
    expect(rows).toEqual(CHARACTERS.map(({ id, bicho, papel, nome, jeito }) => [id, bicho, papel, nome, jeito]))
  })

  it('marca como atendimento só atendente, vendas e suporte', () => {
    expect(CHARACTERS.filter((character) => character.tipo === 'atendimento').map((character) => character.id)).toEqual(['atendente', 'vendas', 'suporte'])
  })

  it('recusa o que não está na lista', () => {
    expect(isCharacterId('dragao')).toBe(false)
    expect(isCharacterId(7)).toBe(false)
    expect(isCharacterId('geral')).toBe(true)
  })
})

describe('imagens no pacote (CA2)', () => {
  it('tem as 5 imagens WebP de cada personagem, nos tamanhos e dentro do peso', () => {
    let total = 0
    for (const id of CHARACTER_IDS) {
      for (const kind of [...CHARACTER_POSES, 'rosto'] as const) {
        const bytes = readFileSync(join(IMAGES, id, `${kind}.webp`))
        expect(bytes.toString('ascii', 0, 4), `${id}/${kind}`).toBe('RIFF')
        expect(bytes.toString('ascii', 8, 12), `${id}/${kind}`).toBe('WEBP')
        const side = kind === 'rosto' ? 72 : 192
        expect(webpSize(bytes), `${id}/${kind}`).toEqual({ width: side, height: side })
        expect(bytes.length, `${id}/${kind}`).toBeLessThanOrEqual(40 * 1024)
      }
    }
    for (const id of readdirSync(IMAGES)) {
      for (const file of readdirSync(join(IMAGES, id))) total += statSync(join(IMAGES, id, file)).size
    }
    console.log(`personagens: ${total} bytes (${Math.round(total / 1024)} KB)`)
    expect(total).toBeLessThanOrEqual(4 * 1024 * 1024)
  })
})

describe('caminho da imagem (CA3)', () => {
  it('é relativo à raiz do renderer', () => {
    expect(characterImagePath('saude', 'chamando')).toBe('personagens/saude/chamando.webp')
    expect(characterImagePath('saude', 'rosto')).toBe('personagens/saude/rosto.webp')
  })

  it('nunca aponta para fora do pacote', () => {
    for (const file of ['src/shared/personagens.ts', 'src/renderer/src/features/agents/AgentAvatar.tsx']) {
      const text = readFileSync(join(ROOT, file), 'utf8')
      expect(text, file).not.toMatch(/https?:|data:/)
    }
  })
})

describe('texto alternativo (CA4)', () => {
  it('diz o bicho, a função e a pose', () => {
    expect(characterAlt('atendente', 'trabalhando')).toBe('Capivara, atendente, trabalhando')
    expect(characterAlt('atendente', 'padrao')).toBe('Capivara, atendente')
    expect(characterAlt('juridico', 'chamando')).toBe('Jabuti, jurídico, chamando')
  })
})
