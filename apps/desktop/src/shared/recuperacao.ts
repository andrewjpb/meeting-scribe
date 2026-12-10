// Texto da faixa da recuperação na volta de versão (contrato 225, R9, D12): o que voltou desde a última vez que a pessoa
// fechou o aviso, no singular ou no plural. As conversas voltam desligadas, e a frase diz isso. Sem zod e sem Node.

export interface ContagemRecuperacao {
  agentes: number
  conversas: number
}

/** `scribe:recuperacao-estado` e `scribe:recuperacao-faixa-fechar`: o aviso aberto e o que ele mostra. */
export interface EstadoRecuperacao extends ContagemRecuperacao {
  aberta: boolean
}

const DEIXADO_DE_FORA = 'que uma versão anterior do app tinha deixado de fora.'

const quantos = (n: number, um: string, varios: string): string => (n === 1 ? `1 ${um}` : `${n} ${varios}`)

/** Os dois zero: `''` (a faixa não aparece). */
export function textoRecuperacao({ agentes, conversas }: ContagemRecuperacao): string {
  const a = quantos(agentes, 'agente', 'agentes')
  const c = quantos(conversas, 'conversa', 'conversas')
  if (agentes > 0 && conversas > 0) {
    const desligadas = conversas === 1 ? 'A conversa voltou desligada: ligue se quiser.' : 'As conversas voltaram desligadas: ligue as que quiser.'
    return `Recuperamos ${a} e ${c} do atendimento ${DEIXADO_DE_FORA} ${desligadas}`
  }
  if (agentes > 0) return `Recuperamos ${a} ${DEIXADO_DE_FORA}`
  if (conversas > 0) {
    const desligadas = conversas === 1 ? 'Ela voltou desligada: ligue se quiser.' : 'Elas voltaram desligadas: ligue as que quiser.'
    return `Recuperamos ${c} do atendimento ${DEIXADO_DE_FORA} ${desligadas}`
  }
  return ''
}
