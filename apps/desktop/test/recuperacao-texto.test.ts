// Contrato 225 (passagem-e-volta-de-versao, CA1 a CA3): o texto da faixa da recuperação, no singular e no plural, letra
// por letra; nada recuperado, nenhum texto (a faixa não aparece).
import { describe, expect, it } from 'vitest'
import { textoRecuperacao } from '../src/shared/recuperacao'

describe('texto da faixa da recuperação (contrato 225)', () => {
  it('CA1: agentes e conversas, no plural', () => {
    expect(textoRecuperacao({ agentes: 3, conversas: 2 })).toBe(
      'Recuperamos 3 agentes e 2 conversas do atendimento que uma versão anterior do app tinha deixado de fora. As conversas voltaram desligadas: ligue as que quiser.',
    )
  })

  it('CA2: só agentes, no singular; só conversas, no plural', () => {
    expect(textoRecuperacao({ agentes: 1, conversas: 0 })).toBe('Recuperamos 1 agente que uma versão anterior do app tinha deixado de fora.')
    expect(textoRecuperacao({ agentes: 0, conversas: 2 })).toBe(
      'Recuperamos 2 conversas do atendimento que uma versão anterior do app tinha deixado de fora. Elas voltaram desligadas: ligue as que quiser.',
    )
  })

  it('CA3: uma conversa, no singular; nada recuperado, texto vazio', () => {
    expect(textoRecuperacao({ agentes: 1, conversas: 1 })).toBe(
      'Recuperamos 1 agente e 1 conversa do atendimento que uma versão anterior do app tinha deixado de fora. A conversa voltou desligada: ligue se quiser.',
    )
    expect(textoRecuperacao({ agentes: 0, conversas: 1 })).toBe('Recuperamos 1 conversa do atendimento que uma versão anterior do app tinha deixado de fora. Ela voltou desligada: ligue se quiser.')
    expect(textoRecuperacao({ agentes: 0, conversas: 0 })).toBe('')
  })

  it('só agentes, no plural; agentes e uma conversa', () => {
    expect(textoRecuperacao({ agentes: 2, conversas: 0 })).toBe('Recuperamos 2 agentes que uma versão anterior do app tinha deixado de fora.')
    expect(textoRecuperacao({ agentes: 2, conversas: 1 })).toBe(
      'Recuperamos 2 agentes e 1 conversa do atendimento que uma versão anterior do app tinha deixado de fora. A conversa voltou desligada: ligue se quiser.',
    )
  })
})
