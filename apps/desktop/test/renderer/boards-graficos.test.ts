// Contrato 183, CA2 (R12): a geometria dos gráficos dos Boards, pura.
import { describe, expect, it } from 'vitest'
import { arcosDaRosca, corDaSerie, larguraDaBarra, marcasDoEixo, pontosDaLinha } from '../../src/renderer/src/features/boards/widgets/graficos'

describe('arcosDaRosca', () => {
  it('quatro valores somam 360° e o primeiro começa em −90°', () => {
    const arcos = arcosDaRosca([6, 12, 5, 4], 60, 16)
    expect(arcos).toHaveLength(4)
    expect(arcos[0]?.inicio).toBe(-90)
    const soma = arcos.reduce((a, arco) => a + (arco.fim - arco.inicio), 0)
    expect(Math.abs(soma - 360)).toBeLessThan(0.01)
    for (let i = 1; i < arcos.length; i++) expect(arcos[i]?.inicio).toBeCloseTo(arcos[i - 1]?.fim ?? 0, 6)
    expect(arcos.every((arco) => arco.d.startsWith('M'))).toBe(true)
  })

  it('um valor só vira o anel inteiro', () => {
    const [arco] = arcosDaRosca([7], 60, 16)
    expect(arco && arco.fim - arco.inicio).toBe(360)
    expect(arco?.d.match(/M/g)).toHaveLength(2)
  })

  it('valor zero não desenha nada', () => {
    const arcos = arcosDaRosca([3, 0, 3], 60, 16)
    expect(arcos[1]?.d).toBe('')
  })
})

describe('marcasDoEixo', () => {
  it('90 pontos dão 6 marcas com a primeira e a última', () => {
    const marcas = marcasDoEixo(90)
    expect(marcas).toHaveLength(6)
    expect(marcas[0]).toBe(0)
    expect(marcas.at(-1)).toBe(89)
  })

  it('4 pontos dão 4 marcas; nenhum, nenhuma', () => {
    expect(marcasDoEixo(4)).toEqual([0, 1, 2, 3])
    expect(marcasDoEixo(0)).toEqual([])
  })
})

describe('larguraDaBarra', () => {
  it('arredonda para cima em passos de 5', () => {
    expect(larguraDaBarra(1, 8)).toBe(15)
    expect(larguraDaBarra(0, 8)).toBe(0)
    expect(larguraDaBarra(8, 8)).toBe(100)
    expect(larguraDaBarra(1, 1000)).toBe(5)
  })
})

describe('pontosDaLinha e cores', () => {
  it('o maior encosta no topo e o zero na base', () => {
    const pontos = pontosDaLinha([0, 5, 10], 100, 50)
    expect(pontos).toEqual([
      { x: 0, y: 50 },
      { x: 50, y: 25 },
      { x: 100, y: 0 },
    ])
  })

  it('a cor da categoria vale; sem ela, a da ordem', () => {
    expect(corDaSerie(2, 0)).toBe(2)
    expect(corDaSerie(null, 0)).toBe(1)
    expect(corDaSerie(null, 6)).toBe(1)
  })
})
