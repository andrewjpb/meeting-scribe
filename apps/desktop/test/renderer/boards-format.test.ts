// Contrato 183, CA3: a formatação dos valores dos widgets dos Boards, no fuso de São Paulo.
import { describe, expect, it } from 'vitest'
import { campoDe } from '../../src/shared/boards-catalogo'
import {
  atualizadoHa,
  formatarApoio,
  formatarCelula,
  formatarDataLonga,
  formatarVariacao,
} from '../../src/renderer/src/features/boards/boardsFormat'

const TZ = 'America/Sao_Paulo'
// Terça, 01/12/2026, 13:50 em São Paulo.
const AGORA = Date.parse('2026-12-01T13:50:00-03:00')

describe('formatarCelula', () => {
  it('números, moeda e duração', () => {
    expect(formatarCelula(45000, 'moeda')).toBe('R$ 45.000')
    expect(formatarCelula(12345, 'numero')).toBe('12.345')
    expect(formatarCelula(68, 'duracao')).toBe('1 h 08 min')
    expect(formatarCelula(52, 'duracao')).toBe('52 min')
    expect(formatarCelula(null, 'numero')).toBe('—')
  })

  it('data de hoje, de ontem, da semana e mais antiga', () => {
    expect(formatarCelula(Date.parse('2026-12-01T13:42:00-03:00'), 'data', null, AGORA, TZ)).toBe('13:42')
    expect(formatarCelula(Date.parse('2026-11-30T09:00:00-03:00'), 'data', null, AGORA, TZ)).toBe('Ontem')
    expect(formatarCelula(Date.parse('2026-11-28T09:00:00-03:00'), 'data', null, AGORA, TZ)).toBe('sáb')
    expect(formatarCelula(Date.parse('2026-11-20T09:00:00-03:00'), 'data', null, AGORA, TZ)).toBe('20/11')
    expect(formatarCelula('2026-11-30', 'dia')).toBe('30/11')
  })

  it('booleano com os rótulos do catálogo ou sim/não, e enum pelo rótulo', () => {
    const temResumo = campoDe('reunioes', 'temResumo')
    expect(formatarCelula(true, 'booleano', temResumo)).toBe('resumo pronto')
    expect(formatarCelula(false, 'booleano', temResumo)).toBe('sem resumo')
    expect(formatarCelula(true, 'booleano')).toBe('sim')
    expect(formatarCelula('ligada', 'enum', campoDe('triagem', 'estado'))).toBe('Ligada')
  })

  it('a data longa da lista de reuniões', () => {
    expect(formatarDataLonga(Date.parse('2026-11-30T09:30:00-03:00'), TZ)).toBe('seg, 30/11 · 09:30')
  })
})

describe('formatarApoio, formatarVariacao e atualizadoHa', () => {
  it('mais antigo em dias, contagem e valor', () => {
    expect(formatarApoio({ como: 'mais-antigo', valor: '2026-11-25', tipo: 'dia', rotulo: 'a mais antiga' }, AGORA, TZ)).toBe('a mais antiga há 6 dias')
    expect(formatarApoio({ como: 'mais-antigo', valor: '2026-12-01', tipo: 'dia', rotulo: 'a mais antiga' }, AGORA, TZ)).toBe('a mais antiga hoje')
    expect(formatarApoio({ como: 'contagem-verdadeiro', valor: 1, tipo: 'booleano', rotulo: 'importante' }, AGORA, TZ)).toBe('1 importante')
    expect(formatarApoio({ como: 'valor', valor: '38 de 300 hoje', tipo: 'texto', rotulo: '' }, AGORA, TZ)).toBe('38 de 300 hoje')
    expect(formatarApoio({ como: 'mais-recente', valor: Date.parse('2026-12-01T13:42:00-03:00'), tipo: 'data', rotulo: 'última' }, AGORA, TZ)).toBe(
      'última 13:42',
    )
    expect(formatarApoio({ como: 'valor', valor: null, tipo: 'texto', rotulo: '' }, AGORA, TZ)).toBeNull()
  })

  it('variação por hora', () => {
    expect(formatarVariacao(4, 1)).toBe('+4 na última hora')
    expect(formatarVariacao(4, 3)).toBe('+4 nas últimas 3 h')
    expect(formatarVariacao(-2, 1)).toBe('−2 na última hora')
    expect(formatarVariacao(0, 1)).toBeNull()
  })

  it('há quanto tempo atualizou', () => {
    expect(atualizadoHa(3_000)).toBe('Atualizado há 3 s')
    expect(atualizadoHa(120_000)).toBe('Atualizado há 2 min')
    expect(atualizadoHa(3_600_000)).toBe('Atualizado há 1 h')
  })
})
