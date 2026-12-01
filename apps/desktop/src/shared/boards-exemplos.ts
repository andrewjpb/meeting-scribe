// Os dois boards de exemplo do estado vazio (contrato 180, R6, D20), com as posições dos mockups 02 e 03. Sem ids:
// o store dá um ao board e um a cada widget na hora de gravar. Contrato 190: em "Minha semana", "Tarefas por responsável"
// fica em 1 linha, como no mockup 03: mostra as barras que cabem inteiras e o resto em "+N" (em 2 linhas a grade passaria
// de 5 linhas e não caberia na janela).
import type { BoardInput } from './boards'

export interface BoardExemplo {
  chave: 'whatsapp' | 'semana'
  nome: string
  descricao: string
  /** As fontes em palavras, para o cartão do estado vazio. */
  fontes: string
  input: BoardInput
}

export const BOARDS_EXEMPLOS: readonly BoardExemplo[] = [
  {
    chave: 'whatsapp',
    nome: 'WhatsApp ao vivo',
    descricao: 'Não lidas por etiqueta, urgentes, últimas mensagens e a triagem.',
    fontes: 'WhatsApp e triagem',
    input: {
      nome: 'WhatsApp ao vivo',
      origem: 'exemplo',
      widgets: [
        {
          tipo: 'numero',
          titulo: 'Não lidas',
          pos: { col: 0, row: 0, w: 3, h: 1 },
          consulta: { dominio: 'whatsapp', filtros: [], metrica: 'soma', campo: 'naoLidas' },
          opcoes: { variacaoHoras: 1 },
        },
        {
          tipo: 'numero',
          titulo: 'Triagem',
          pos: { col: 3, row: 0, w: 4, h: 1 },
          consulta: { dominio: 'triagem', filtros: [], campo: 'estado' },
          opcoes: { apoio: { campo: 'execucoes', como: 'valor', rotulo: '' } },
        },
        {
          tipo: 'rosca',
          titulo: 'Por etiqueta',
          pos: { col: 7, row: 0, w: 5, h: 2 },
          consulta: {
            dominio: 'whatsapp',
            filtros: [{ campo: 'naoLidas', op: 'maior', valor: 0 }],
            agrupar: 'etiqueta',
            metrica: 'soma',
            campo: 'naoLidas',
          },
          opcoes: { rotuloCentro: 'não lidas' },
        },
        {
          tipo: 'tabela',
          titulo: 'Últimas mensagens',
          pos: { col: 0, row: 1, w: 7, h: 3 },
          consulta: { dominio: 'whatsapp-mensagens', filtros: [], ordenar: { campo: 'em', direcao: 'desc' }, limite: 10, janela: { dias: 7 } },
          opcoes: { colunas: ['conversa', 'de', 'texto', 'em'] },
        },
        {
          tipo: 'lista',
          titulo: 'Urgentes',
          pos: { col: 7, row: 2, w: 5, h: 2 },
          consulta: {
            dominio: 'whatsapp',
            filtros: [{ campo: 'urgente', op: 'igual', valor: true }],
            ordenar: { campo: 'ultimaEm', direcao: 'desc' },
            limite: 10,
          },
          opcoes: { titulo: 'nome', apoio: ['ultimaMensagem'], direita: 'ultimaEm' },
        },
      ],
    },
  },
  {
    chave: 'semana',
    nome: 'Minha semana',
    descricao: 'Tarefas vencidas e de hoje, funil por etapa, reuniões e e-mails.',
    fontes: 'Tarefas, Funil, Reuniões e Email',
    input: {
      nome: 'Minha semana',
      origem: 'exemplo',
      widgets: [
        {
          tipo: 'numero',
          titulo: 'Vencidas',
          pos: { col: 0, row: 0, w: 3, h: 1 },
          consulta: { dominio: 'tarefas', filtros: [{ campo: 'vencida', op: 'igual', valor: true }], metrica: 'contagem' },
          opcoes: { apoio: { campo: 'prazo', como: 'mais-antigo', rotulo: 'a mais antiga' }, tom: 'alerta' },
        },
        {
          tipo: 'numero',
          titulo: 'Para hoje',
          pos: { col: 3, row: 0, w: 3, h: 1 },
          consulta: {
            dominio: 'tarefas',
            filtros: [
              { campo: 'status', op: 'igual', valor: 'aberta' },
              { campo: 'prazo', op: 'igual', valor: 'hoje' },
            ],
            metrica: 'contagem',
          },
          opcoes: { apoio: { campo: 'importante', como: 'contagem-verdadeiro', rotulo: 'importante' } },
        },
        {
          tipo: 'barra',
          titulo: 'Funil por etapa',
          pos: { col: 6, row: 0, w: 6, h: 2 },
          consulta: { dominio: 'funil', filtros: [{ campo: 'tipoEtapa', op: 'igual', valor: 'aberta' }], agrupar: 'etapa', metrica: 'contagem' },
          opcoes: { rotuloTotal: 'oportunidades' },
        },
        {
          tipo: 'barra',
          titulo: 'Tarefas por responsável',
          pos: { col: 0, row: 1, w: 6, h: 1 },
          consulta: { dominio: 'tarefas', filtros: [{ campo: 'status', op: 'igual', valor: 'aberta' }], agrupar: 'responsavel', metrica: 'contagem' },
        },
        {
          tipo: 'lista',
          titulo: 'E-mails que precisam de atenção',
          pos: { col: 0, row: 2, w: 6, h: 2 },
          consulta: {
            dominio: 'email',
            filtros: [{ campo: 'atencao', op: 'igual', valor: true }],
            ordenar: { campo: 'data', direcao: 'desc' },
            limite: 10,
          },
          opcoes: { titulo: 'remetente', apoio: ['assunto'], direita: 'conta' },
        },
        {
          tipo: 'lista',
          titulo: 'Reuniões dos últimos 7 dias',
          pos: { col: 6, row: 2, w: 6, h: 2 },
          consulta: { dominio: 'reunioes', filtros: [], ordenar: { campo: 'data', direcao: 'desc' }, limite: 10, janela: { dias: 7 } },
          opcoes: { titulo: 'titulo', apoio: ['data', 'temResumo'], direita: 'duracao' },
        },
      ],
    },
  },
]
