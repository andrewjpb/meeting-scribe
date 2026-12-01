// Contrato 188 (D13, D15): a resposta falsa da passada `board-spec` ("Pedir um board…"), do `claude` falso do smoke.
// Determinística e sem modelo, pelo texto de `<pedido>`:
// - "atenção" e "por conta": o board do mockup 04 ("E-mails por conta": o total dos que precisam de atenção, a barra por
//   conta e a lista dos e-mails, 8×3);
// - "reparo": na primeira chamada um widget com o campo `cor`, que não existe no catálogo; com `<erro>` no pedido (o
//   reparo), a versão válida, agrupada por etiqueta;
// - "cor da conversa": nenhum widget e o `aviso` (o app mostra a frase, sem prévia);
// - "sempre inválido": o campo `cor` nas duas chamadas;
// - qualquer outro: um board de um widget só, com o total de não lidas do WhatsApp.
const PEDIDO = /<pedido>\n?([\s\S]*?)\n?<\/pedido>/

export const FAKE_BOARD_SPEC_AVISO = 'Não existe cor de conversa; posso agrupar por etiqueta.'

const ATENCAO = { campo: 'atencao', op: 'igual', valor: true }

const emailsPorConta = {
  nome: 'E-mails por conta',
  widgets: [
    {
      tipo: 'numero',
      titulo: 'Total',
      consulta: { dominio: 'email', filtros: [ATENCAO], metrica: 'contagem' },
      opcoes: { apoio: { campo: 'conta', como: 'valor', rotulo: '' } },
      tamanho: { w: 4, h: 1 },
    },
    {
      tipo: 'barra',
      titulo: 'Por conta',
      consulta: { dominio: 'email', filtros: [ATENCAO], agrupar: 'conta', metrica: 'contagem' },
      opcoes: {},
      tamanho: { w: 4, h: 2 },
    },
    {
      tipo: 'lista',
      titulo: 'E-mails que precisam de atenção',
      consulta: { dominio: 'email', filtros: [ATENCAO], ordenar: { campo: 'data', direcao: 'desc' }, limite: 10 },
      opcoes: { titulo: 'remetente', apoio: ['assunto', 'motivo'], direita: 'data' },
      tamanho: { w: 8, h: 3 },
    },
  ],
  aviso: null,
}

/** Um board de uma rosca do WhatsApp agrupada por `campo` (`cor` não existe no catálogo; `etiqueta` existe). */
const porCampo = (campo) => ({
  nome: 'Conversas por etiqueta',
  widgets: [
    {
      tipo: 'rosca',
      titulo: 'Não lidas por etiqueta',
      consulta: { dominio: 'whatsapp', filtros: [], agrupar: campo, metrica: 'soma', campo: 'naoLidas' },
      opcoes: { rotuloCentro: 'não lidas' },
    },
  ],
  aviso: null,
})

export function fakeBoardSpec(input) {
  const pedido = (PEDIDO.exec(input)?.[1] ?? '').toLowerCase()
  const reparo = input.includes('<erro>')
  if (pedido.includes('atenção') && pedido.includes('por conta')) return JSON.stringify(emailsPorConta)
  if (pedido.includes('sempre inválido')) return JSON.stringify(porCampo('cor'))
  if (pedido.includes('reparo')) return JSON.stringify(porCampo(reparo ? 'etiqueta' : 'cor'))
  if (pedido.includes('cor da conversa')) return JSON.stringify({ nome: 'Cor', widgets: [], aviso: FAKE_BOARD_SPEC_AVISO })
  return JSON.stringify({
    nome: 'Não lidas',
    widgets: [{ tipo: 'numero', titulo: 'Não lidas', consulta: { dominio: 'whatsapp', filtros: [], metrica: 'soma', campo: 'naoLidas' } }],
    aviso: null,
  })
}
