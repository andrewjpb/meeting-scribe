// Catálogo dos boards (contrato 180, D2, D11, D12): os domínios, os campos de cada um, os operadores por tipo de
// campo e as regras de cada widget. É a única fonte de verdade para a validação (`problemasDaConsulta`, chamada pelo
// zod de `boards-schema.ts` e pelo motor), para o prompt da IA (`catalogoParaPrompt`) e para a frase de uma consulta
// (`descreverConsulta`, no `BOARDS.md` e nos cartões). Sem Node e sem zod (roda no renderer).
import {
  BOARD_NOME_MAX,
  BOARD_WIDGETS_MAX,
  BOARDS_MAX,
  CONSULTA_JANELA_MAX,
  CONSULTA_LIMITE_MAX,
  FILTRO_EM_MAX,
  FILTROS_MAX,
  GRADE_COLUNAS,
  MENSAGENS_JANELA_MAX,
  OPERADORES,
  PROPOSTA_WIDGETS_MAX,
  TABELA_COLUNAS_MAX,
  TEXTO_MAX,
  TIPOS_CAMPO,
  TIPOS_WIDGET,
  WIDGET_H,
  WIDGET_TITULO_MAX,
  WIDGET_W,
  type ApoioComo,
  type Consulta,
  type CorSerie,
  type Dominio,
  type Filtro,
  type Operador,
  type OpcoesWidget,
  type TipoCampo,
  type TipoWidget,
} from './boards'
import { diaValido } from './tarefas-logic'

export interface ValorEnum {
  id: string
  rotulo: string
  /** A cor da fatia ou da barra quando o campo vira série. */
  cor?: CorSerie
}

export interface CampoCatalogo {
  id: string
  /** Em minúscula: aparece no meio da frase ("vencida = sim", "por responsável"). */
  rotulo: string
  tipo: TipoCampo
  descricao: string
  /** Só no `enum`, na ordem em que as séries aparecem. */
  valores?: readonly ValorEnum[]
  /** Rótulos do `booleano` no widget; sem eles, "sim" e "não". */
  verdadeiro?: string
  falso?: string
  /** Calculado pelo motor, não vem pronto da view. */
  derivado?: true
  /** O cabeçalho curto da coluna na tabela ("De", "Mensagem"); sem ele, o rótulo com a primeira letra maiúscula. */
  rotuloColuna?: string
  /** Texto longo (mensagem, assunto, título de tarefa): na tabela, a coluna que fica com o espaço que sobra. */
  longo?: true
}

export interface DominioCatalogo {
  id: Dominio
  rotulo: string
  /** Uma frase. */
  descricao: string
  /** O que é uma linha ("uma linha por conversa"). */
  linha: string
  campoTempo: string | null
  /** Só em `whatsapp-mensagens`: a janela é obrigatória e vai até este número de dias. */
  janelaMaxDias?: number
  /** Só na `triagem`: o domínio tem uma linha só. */
  linhaUnica?: true
  campos: readonly CampoCatalogo[]
}

export interface Problema {
  caminho: string
  motivo: string
}

const campo = (id: string, tipo: TipoCampo, rotulo: string, descricao: string, extra: Partial<CampoCatalogo> = {}): CampoCatalogo => ({
  id,
  rotulo,
  tipo,
  descricao,
  ...extra,
})

const valores = (...lista: [id: string, rotulo: string, cor?: CorSerie][]): readonly ValorEnum[] =>
  lista.map(([id, rotulo, cor]) => (cor === undefined ? { id, rotulo } : { id, rotulo, cor }))

const TIPO_CONVERSA = valores(['contato', 'Contato'], ['grupo', 'Grupo'])

export const CATALOGO: Readonly<Record<Dominio, DominioCatalogo>> = {
  whatsapp: {
    id: 'whatsapp',
    rotulo: 'WhatsApp',
    descricao: 'As conversas do WhatsApp com as não lidas e a etiqueta da triagem.',
    linha: 'uma linha por conversa',
    campoTempo: 'ultimaEm',
    campos: [
      campo('nome', 'texto', 'nome', 'nome da conversa'),
      campo('tipo', 'enum', 'tipo', 'contato ou grupo', { valores: TIPO_CONVERSA }),
      campo('naoLidas', 'numero', 'não lidas', 'mensagens não lidas da conversa'),
      campo('etiqueta', 'enum', 'etiqueta', 'etiqueta da triagem', {
        valores: valores(['urgente', 'Urgente', 2], ['profissional', 'Profissional', 1], ['pessoal', 'Pessoal', 3], ['pendente', 'Pendente', 4], ['sem-etiqueta', 'Sem etiqueta', 6]),
      }),
      campo('urgente', 'booleano', 'urgente', 'a triagem marcou a conversa como urgente'),
      campo('ambito', 'enum', 'âmbito', 'âmbito que a triagem deu à conversa', {
        valores: valores(['pessoal', 'Pessoal'], ['profissional', 'Profissional'], ['nenhum', 'Nenhum']),
      }),
      campo('pendente', 'booleano', 'pendente', 'a conversa espera resposta sua'),
      campo('ultimaMensagem', 'texto', 'última mensagem', 'texto da última mensagem', { longo: true }),
      campo('ultimaEm', 'data', 'hora da última mensagem', 'quando chegou a última mensagem'),
      campo('ultimaDe', 'texto', 'autor da última mensagem', 'quem mandou a última mensagem'),
      campo('telefone', 'texto', 'telefone', 'número da conversa, quando se sabe'),
    ],
  },
  'whatsapp-mensagens': {
    id: 'whatsapp-mensagens',
    rotulo: 'Mensagens do WhatsApp',
    descricao: 'As mensagens das 10 conversas mais recentes dentro da janela de dias.',
    linha: 'uma linha por mensagem',
    campoTempo: 'em',
    janelaMaxDias: MENSAGENS_JANELA_MAX,
    campos: [
      campo('conversa', 'texto', 'conversa', 'nome da conversa'),
      campo('tipoConversa', 'enum', 'tipo da conversa', 'contato ou grupo', { valores: TIPO_CONVERSA }),
      campo('em', 'data', 'hora', 'quando a mensagem chegou ou saiu', { rotuloColuna: 'Hora' }),
      campo('deMim', 'booleano', 'de mim', 'a mensagem foi enviada por você'),
      campo('de', 'texto', 'autor', 'quem mandou a mensagem', { rotuloColuna: 'De' }),
      campo('texto', 'texto', 'texto', 'texto da mensagem', { rotuloColuna: 'Mensagem', longo: true }),
      campo('tipo', 'enum', 'tipo', 'tipo da mensagem', { valores: valores(['texto', 'Texto'], ['midia', 'Mídia'], ['documento', 'Documento']) }),
    ],
  },
  triagem: {
    id: 'triagem',
    rotulo: 'Triagem do WhatsApp',
    descricao: 'O estado do agente que etiqueta as conversas do WhatsApp.',
    linha: 'uma linha só',
    campoTempo: null,
    linhaUnica: true,
    campos: [
      campo('estado', 'enum', 'estado', 'estado do agente de triagem', {
        valores: valores(['ligada', 'Ligada'], ['pausada', 'Pausada'], ['desligada', 'Desligada'], ['sem-agente', 'Sem agente']),
      }),
      campo('agente', 'texto', 'agente', 'nome do agente'),
      campo('execucoesHoje', 'numero', 'execuções hoje', 'quantas vezes a triagem rodou hoje'),
      campo('teto', 'numero', 'teto diário', 'quantas execuções cabem por dia'),
      campo('execucoes', 'texto', 'execuções', 'as execuções em texto ("38 de 300 hoje")'),
    ],
  },
  email: {
    id: 'email',
    rotulo: 'Painel de e-mail',
    descricao: 'Os e-mails das listas do Painel de e-mail: atenção, respostas e mover.',
    linha: 'uma linha por e-mail, sem repetir',
    campoTempo: 'data',
    campos: [
      campo('conta', 'texto', 'conta', 'nome da conta de e-mail'),
      campo('remetente', 'texto', 'remetente', 'quem mandou o e-mail'),
      campo('assunto', 'texto', 'assunto', 'assunto do e-mail', { longo: true }),
      campo('data', 'data', 'data', 'quando o e-mail chegou'),
      campo('importancia', 'numero', 'importância', 'nota de importância que o Painel deu'),
      campo('motivo', 'texto', 'motivo', 'por que o e-mail precisa de atenção'),
      campo('lida', 'booleano', 'lida', 'o e-mail já foi lido'),
      campo('atencao', 'booleano', 'precisa de atenção', 'o e-mail está na lista de atenção'),
      campo('sugestao', 'enum', 'sugestão', 'o que o Painel sugere fazer', {
        valores: valores(['responder', 'Responder'], ['mover', 'Mover'], ['nenhuma', 'Nenhuma']),
      }),
      campo('pastaSugerida', 'texto', 'pasta sugerida', 'pasta para onde o Painel sugere mover'),
    ],
  },
  'email-contas': {
    id: 'email-contas',
    rotulo: 'Contas de e-mail',
    descricao: 'Os totais de cada conta do Painel de e-mail.',
    linha: 'uma linha por conta',
    campoTempo: null,
    campos: [
      campo('conta', 'texto', 'conta', 'nome da conta'),
      campo('endereco', 'texto', 'endereço', 'endereço de e-mail da conta'),
      campo('naoLidas', 'numero', 'não lidas', 'e-mails não lidos da conta'),
      campo('pendentes', 'numero', 'pendentes', 'e-mails da conta que esperam uma ação'),
    ],
  },
  tarefas: {
    id: 'tarefas',
    rotulo: 'Tarefas',
    descricao: 'As tarefas do app, de reuniões, funil, e-mail, WhatsApp e Assistente.',
    linha: 'uma linha por tarefa',
    campoTempo: 'criadaEm',
    campos: [
      campo('titulo', 'texto', 'título', 'título da tarefa', { longo: true }),
      campo('status', 'enum', 'status', 'situação da tarefa', { valores: valores(['aberta', 'Aberta'], ['feita', 'Feita'], ['cancelada', 'Cancelada']) }),
      campo('importante', 'booleano', 'importante', 'a tarefa foi marcada como importante'),
      campo('prazo', 'dia', 'prazo', 'dia do prazo'),
      campo('vencida', 'booleano', 'vencida', 'aberta e com o prazo antes de hoje', { derivado: true }),
      campo('responsavel', 'texto', 'responsável', '"Você", o nome do contato ou o nome livre'),
      campo('origem', 'enum', 'origem', 'de onde a tarefa veio', {
        valores: valores(
          ['reuniao', 'Reunião'],
          ['analise', 'Análise'],
          ['funil', 'Funil'],
          ['email', 'E-mail'],
          ['whatsapp', 'WhatsApp'],
          ['assistente', 'Assistente'],
          ['automacao', 'Automação'],
          ['manual', 'Manual'],
          ['migracao', 'Migração'],
        ),
      }),
      campo('oportunidade', 'texto', 'oportunidade', 'oportunidade do funil ligada à tarefa'),
      campo('contatos', 'texto', 'contatos', 'contatos ligados à tarefa'),
      campo('reuniao', 'texto', 'reunião', 'reunião ligada à tarefa'),
      campo('criadaEm', 'data', 'criada em', 'quando a tarefa foi criada'),
      campo('feitaEm', 'data', 'feita em', 'quando a tarefa foi feita ou cancelada'),
    ],
  },
  funil: {
    id: 'funil',
    rotulo: 'Funil',
    descricao: 'As oportunidades do funil que não estão arquivadas.',
    linha: 'uma linha por oportunidade',
    campoTempo: 'atualizadoEm',
    campos: [
      campo('oportunidade', 'texto', 'oportunidade', 'nome da oportunidade'),
      campo('etapa', 'texto', 'etapa', 'etapa do funil, na ordem das etapas'),
      campo('tipoEtapa', 'enum', 'tipo da etapa', 'se a etapa está aberta, ganha ou perdida', {
        valores: valores(['aberta', 'Aberta'], ['ganho', 'Ganho'], ['perdido', 'Perdido']),
      }),
      campo('valor', 'moeda', 'valor', 'valor da oportunidade em reais'),
      campo('empresa', 'texto', 'empresa', 'empresa da oportunidade'),
      campo('contatos', 'texto', 'contatos', 'contatos da oportunidade'),
      campo('proximoPasso', 'texto', 'próximo passo', 'o próximo passo combinado'),
      campo('proximoPassoData', 'dia', 'data do próximo passo', 'dia do próximo passo'),
      campo('diasNaEtapa', 'numero', 'dias na etapa', 'dias desde a última mudança de etapa', { derivado: true }),
      campo('previsao', 'dia', 'previsão', 'dia previsto para fechar'),
      campo('atualizadoEm', 'data', 'atualizada em', 'quando a oportunidade mudou pela última vez'),
    ],
  },
  reunioes: {
    id: 'reunioes',
    rotulo: 'Reuniões',
    descricao: 'As reuniões gravadas no app.',
    linha: 'uma linha por reunião',
    campoTempo: 'data',
    campos: [
      campo('titulo', 'texto', 'título', 'título da reunião'),
      campo('data', 'data', 'data', 'quando a reunião começou'),
      campo('duracao', 'duracao', 'duração', 'duração da reunião em minutos'),
      campo('temResumo', 'booleano', 'tem resumo', 'o resumo da reunião está pronto', { verdadeiro: 'resumo pronto', falso: 'sem resumo' }),
      campo('tarefasDoResumo', 'numero', 'tarefas do resumo', 'tarefas que o resumo listou'),
      campo('tarefasAbertas', 'numero', 'tarefas abertas', 'tarefas abertas ligadas à reunião', { derivado: true }),
    ],
  },
  automacoes: {
    id: 'automacoes',
    rotulo: 'Automações',
    descricao: 'Os agendamentos das automações, sem os lembretes.',
    linha: 'uma linha por agendamento',
    campoTempo: 'ultimaEm',
    campos: [
      campo('agendamento', 'texto', 'agendamento', 'nome do agendamento'),
      campo('estado', 'enum', 'estado', 'se o agendamento está ligado', {
        valores: valores(['ligado', 'Ligado'], ['desligado', 'Desligado'], ['pausado', 'Pausado']),
      }),
      campo('ultimaEm', 'data', 'última execução', 'quando rodou pela última vez'),
      campo('ultimoResultado', 'enum', 'último resultado', 'como terminou a última execução', {
        valores: valores(['ok', 'Ok'], ['erro', 'Erro'], ['nenhum', 'Nenhum']),
      }),
      campo('proximaEm', 'data', 'próxima execução', 'quando vai rodar de novo'),
      campo('falhasSeguidas', 'numero', 'falhas seguidas', 'execuções seguidas que terminaram em erro'),
    ],
  },
  notificacoes: {
    id: 'notificacoes',
    rotulo: 'Notificações',
    descricao: 'As notificações de WhatsApp e e-mail que o app mostra.',
    linha: 'uma linha por notificação',
    campoTempo: 'em',
    campos: [
      campo('tipo', 'enum', 'tipo', 'de onde veio a notificação', { valores: valores(['whatsapp', 'WhatsApp'], ['email', 'E-mail']) }),
      campo('nome', 'texto', 'nome', 'conversa ou remetente'),
      campo('previa', 'texto', 'prévia', 'começo da mensagem ou do e-mail'),
      campo('em', 'data', 'hora', 'quando chegou'),
      campo('naoLidas', 'numero', 'não lidas', 'não lidas da conversa (e-mail conta 1)'),
      campo('urgente', 'booleano', 'urgente', 'a notificação é urgente'),
      campo('conta', 'texto', 'conta', 'conta de e-mail, quando é e-mail'),
    ],
  },
}

export const DOMINIOS = Object.keys(CATALOGO) as Dominio[]

/** D12. */
export const OPERADORES_POR_TIPO: Readonly<Record<TipoCampo, readonly Operador[]>> = {
  texto: ['igual', 'diferente', 'contem', 'em', 'vazio', 'nao-vazio'],
  numero: ['igual', 'diferente', 'maior', 'menor', 'vazio', 'nao-vazio'],
  moeda: ['igual', 'diferente', 'maior', 'menor', 'vazio', 'nao-vazio'],
  duracao: ['igual', 'diferente', 'maior', 'menor', 'vazio', 'nao-vazio'],
  booleano: ['igual', 'diferente'],
  enum: ['igual', 'diferente', 'em'],
  dia: ['igual', 'diferente', 'maior', 'menor', 'vazio', 'nao-vazio'],
  data: ['maior', 'menor', 'vazio', 'nao-vazio'],
}

export const AGRUPAVEIS: readonly TipoCampo[] = ['texto', 'enum', 'booleano', 'dia', 'data']
export const NUMERICOS: readonly TipoCampo[] = ['numero', 'moeda', 'duracao']

export interface RegraWidget {
  /** `nula` só no `texto`. */
  consulta: 'obrigatoria' | 'nula'
  agrupar: 'proibido' | 'obrigatorio'
  /** Tipos de campo aceitos no `agrupar` quando ele é obrigatório. */
  agruparTipos: readonly TipoCampo[]
  /** O widget aceita `metrica`. */
  metrica: boolean
  janela: 'opcional' | 'obrigatoria'
  /** O motor usa quando a consulta não traz `limite`. */
  limitePadrao: number | null
  /** Barras, fatias ou pontos no máximo. */
  categoriasMax: number | null
  /** Chaves aceitas em `opcoes`. */
  opcoes: readonly string[]
  resultado: 'valor' | 'linhas' | 'series' | null
  /** A regra em uma frase, para o prompt. */
  texto: string
}

/** A tabela "Regras de cada widget" do plan, como dados. */
export const WIDGET_REGRAS: Readonly<Record<TipoWidget, RegraWidget>> = {
  numero: {
    consulta: 'obrigatoria',
    agrupar: 'proibido',
    agruparTipos: [],
    metrica: true,
    janela: 'opcional',
    limitePadrao: null,
    categoriasMax: null,
    opcoes: ['apoio', 'variacaoHoras', 'tom'],
    resultado: 'valor',
    texto:
      'um valor. Sem agrupar. metrica (padrão contagem; soma e media pedem campo numérico) ou campo sem metrica (o valor do primeiro registro depois de ordenar). opcoes: apoio { campo, como: mais-antigo | mais-recente | soma | contagem-verdadeiro | valor, rotulo até 40 }, variacaoHoras 1 a 168, tom normal | alerta.',
  },
  lista: {
    consulta: 'obrigatoria',
    agrupar: 'proibido',
    agruparTipos: [],
    metrica: false,
    janela: 'opcional',
    limitePadrao: 10,
    categoriasMax: null,
    opcoes: ['titulo', 'apoio', 'direita'],
    resultado: 'linhas',
    texto: 'linhas com título, apoio e um valor à direita. Sem agrupar nem metrica; limite padrão 10. opcoes: titulo (campo, obrigatório), apoio (até 3 campos), direita (campo).',
  },
  tabela: {
    consulta: 'obrigatoria',
    agrupar: 'proibido',
    agruparTipos: [],
    metrica: false,
    janela: 'opcional',
    limitePadrao: 10,
    categoriasMax: null,
    opcoes: ['colunas'],
    resultado: 'linhas',
    texto: `linhas em colunas. Sem agrupar nem metrica; limite padrão 10. opcoes: colunas (1 a ${TABELA_COLUNAS_MAX} campos, obrigatório).`,
  },
  barra: {
    consulta: 'obrigatoria',
    agrupar: 'obrigatorio',
    agruparTipos: AGRUPAVEIS,
    metrica: true,
    janela: 'opcional',
    limitePadrao: null,
    categoriasMax: 12,
    opcoes: ['rotuloTotal'],
    resultado: 'series',
    texto: 'barras horizontais por categoria. agrupar obrigatório (texto, enum, booleano, dia, ou data por dia); até 12 barras. opcoes: rotuloTotal até 30.',
  },
  linha: {
    consulta: 'obrigatoria',
    agrupar: 'obrigatorio',
    agruparTipos: ['data', 'dia'],
    metrica: true,
    janela: 'obrigatoria',
    limitePadrao: null,
    categoriasMax: 90,
    opcoes: [],
    resultado: 'series',
    texto: 'série no tempo. agrupar num campo data ou dia e janela obrigatórios; um ponto por dia da janela (até 90). Sem opcoes.',
  },
  rosca: {
    consulta: 'obrigatoria',
    agrupar: 'obrigatorio',
    agruparTipos: AGRUPAVEIS,
    metrica: true,
    janela: 'opcional',
    limitePadrao: null,
    categoriasMax: 6,
    opcoes: ['rotuloCentro'],
    resultado: 'series',
    texto: 'proporção por categoria. agrupar obrigatório; até 6 fatias (as 5 maiores e "Outros"). opcoes: rotuloCentro até 20.',
  },
  texto: {
    consulta: 'nula',
    agrupar: 'proibido',
    agruparTipos: [],
    metrica: false,
    janela: 'opcional',
    limitePadrao: null,
    categoriasMax: null,
    opcoes: ['texto', 'escritoEm'],
    resultado: null,
    texto: `bloco de texto fixo, escrito na criação. consulta null. opcoes: texto (1 a ${TEXTO_MAX} caracteres); a data é posta pelo app.`,
  },
}

/** D3: o tamanho de cada tipo quando a proposta não traz `tamanho`. */
export const TAMANHO_PADRAO: Readonly<Record<TipoWidget, { w: number; h: number }>> = {
  numero: { w: 3, h: 1 },
  lista: { w: 6, h: 2 },
  tabela: { w: 6, h: 3 },
  barra: { w: 6, h: 2 },
  linha: { w: 6, h: 2 },
  rosca: { w: 4, h: 2 },
  texto: { w: 4, h: 1 },
}

export function campoDe(dominio: Dominio, id: string): CampoCatalogo | null {
  return CATALOGO[dominio]?.campos.find((c) => c.id === id) ?? null
}

function dominioDe(id: unknown): DominioCatalogo | null {
  return typeof id === 'string' && Object.hasOwn(CATALOGO, id) ? CATALOGO[id as Dominio] : null
}

// --- Checagem de uma consulta (D2) -------------------------------------------------------------------------------

const SEM_VALOR: readonly Operador[] = ['vazio', 'nao-vazio']
const APOIO_TIPOS: Readonly<Record<ApoioComo, readonly TipoCampo[] | null>> = {
  'mais-antigo': ['data', 'dia'],
  'mais-recente': ['data', 'dia'],
  soma: NUMERICOS,
  'contagem-verdadeiro': ['booleano'],
  valor: null,
}

const ausente = (valor: unknown): boolean => valor === undefined || valor === null
const ehNumero = (valor: unknown): valor is number => typeof valor === 'number' && Number.isFinite(valor)
const ehDia = (valor: unknown): boolean => valor === 'hoje' || diaValido(valor)

/** Por que o valor não serve ao campo (o operador já é compatível), ou `null`. */
function motivoDoValor(c: CampoCatalogo, valor: unknown): string | null {
  switch (c.tipo) {
    case 'texto':
      return typeof valor === 'string' ? null : `o campo '${c.id}' pede um texto`
    case 'numero':
    case 'moeda':
    case 'duracao':
      return ehNumero(valor) ? null : `o campo '${c.id}' pede um número`
    case 'booleano':
      return typeof valor === 'boolean' ? null : `o campo '${c.id}' pede true ou false`
    case 'dia':
    case 'data':
      return ehDia(valor) ? null : `o campo '${c.id}' pede uma data AAAA-MM-DD ou 'hoje'`
    case 'enum': {
      const ids = (c.valores ?? []).map((v) => v.id)
      if (typeof valor === 'string' && ids.includes(valor)) return null
      return `o valor ${JSON.stringify(valor)} não está entre os valores de '${c.id}' (${ids.join(', ')})`
    }
  }
}

function problemasDoFiltro(filtro: Filtro, i: number, dom: DominioCatalogo): Problema[] {
  const base = `filtros[${i}]`
  const c = dom.campos.find((x) => x.id === filtro.campo)
  if (!c) return [{ caminho: `${base}.campo`, motivo: `o campo '${String(filtro.campo)}' não existe em ${dom.rotulo}` }]
  const problemas: Problema[] = []
  const semValor = SEM_VALOR.includes(filtro.op)
  if (semValor && !ausente(filtro.valor)) problemas.push({ caminho: `${base}.valor`, motivo: `o operador '${filtro.op}' não leva valor` })
  if (!OPERADORES_POR_TIPO[c.tipo].includes(filtro.op)) {
    const aceitos = OPERADORES_POR_TIPO[c.tipo].join(', ')
    problemas.push({ caminho: `${base}.op`, motivo: `o operador '${String(filtro.op)}' não serve ao campo '${c.id}' (${c.tipo}); use ${aceitos}` })
    return problemas
  }
  if (semValor) return problemas
  if (filtro.op === 'em') {
    const lista = filtro.valor
    if (!Array.isArray(lista) || lista.length < 1 || lista.length > FILTRO_EM_MAX) {
      problemas.push({ caminho: `${base}.valor`, motivo: `o operador 'em' pede de 1 a ${FILTRO_EM_MAX} valores` })
      return problemas
    }
    lista.forEach((item, j) => {
      const motivo = motivoDoValor(c, item)
      if (motivo) problemas.push({ caminho: `${base}.valor[${j}]`, motivo })
    })
    return problemas
  }
  if (ausente(filtro.valor)) {
    problemas.push({ caminho: `${base}.valor`, motivo: `falta o valor do filtro em '${c.id}'` })
    return problemas
  }
  const motivo = motivoDoValor(c, filtro.valor)
  if (motivo) problemas.push({ caminho: `${base}.valor`, motivo })
  return problemas
}

/** O campo citado por `opcoes` existe no domínio. */
function campoDasOpcoes(dom: DominioCatalogo, id: unknown, caminho: string, problemas: Problema[]): CampoCatalogo | null {
  const c = typeof id === 'string' ? dom.campos.find((x) => x.id === id) : undefined
  if (!c) problemas.push({ caminho, motivo: `o campo '${String(id)}' não existe em ${dom.rotulo}` })
  return c ?? null
}

function problemasDasOpcoes(tipo: TipoWidget, opcoes: OpcoesWidget | undefined, dom: DominioCatalogo): Problema[] {
  const problemas: Problema[] = []
  const o = (opcoes ?? {}) as Record<string, unknown>
  if (tipo === 'lista') {
    if (o.titulo === undefined) problemas.push({ caminho: 'opcoes.titulo', motivo: 'a lista pede o campo do título' })
    else campoDasOpcoes(dom, o.titulo, 'opcoes.titulo', problemas)
    if (o.apoio !== undefined) {
      if (!Array.isArray(o.apoio) || o.apoio.length > 3) problemas.push({ caminho: 'opcoes.apoio', motivo: 'o apoio da lista leva até 3 campos' })
      else o.apoio.forEach((id, j) => campoDasOpcoes(dom, id, `opcoes.apoio[${j}]`, problemas))
    }
    if (o.direita !== undefined) campoDasOpcoes(dom, o.direita, 'opcoes.direita', problemas)
  } else if (tipo === 'tabela') {
    if (!Array.isArray(o.colunas) || o.colunas.length < 1 || o.colunas.length > TABELA_COLUNAS_MAX) {
      problemas.push({ caminho: 'opcoes.colunas', motivo: `a tabela pede de 1 a ${TABELA_COLUNAS_MAX} colunas` })
    } else {
      o.colunas.forEach((id, j) => campoDasOpcoes(dom, id, `opcoes.colunas[${j}]`, problemas))
    }
  } else if (tipo === 'numero' && o.apoio !== undefined) {
    const apoio = (o.apoio ?? {}) as Record<string, unknown>
    const c = campoDasOpcoes(dom, apoio.campo, 'opcoes.apoio.campo', problemas)
    const tipos = typeof apoio.como === 'string' && Object.hasOwn(APOIO_TIPOS, apoio.como) ? APOIO_TIPOS[apoio.como as ApoioComo] : undefined
    if (tipos === undefined) problemas.push({ caminho: 'opcoes.apoio.como', motivo: `o apoio '${String(apoio.como)}' não existe` })
    else if (c && tipos && !tipos.includes(c.tipo)) {
      problemas.push({ caminho: 'opcoes.apoio.como', motivo: `o apoio '${String(apoio.como)}' não serve ao campo '${c.id}' (${c.tipo}); pede ${tipos.join(', ')}` })
    }
  }
  return problemas
}

const inteiroEntre = (n: unknown, min: number, max: number): boolean => Number.isInteger(n) && (n as number) >= min && (n as number) <= max

/**
 * O que impede a consulta de ser montada no widget, em pt-BR e com o rótulo do domínio. Lista vazia = válida.
 * Os caminhos são relativos à consulta (`filtros[0].campo`), menos os de `opcoes` (`opcoes.titulo`) e o `consulta`.
 */
export function problemasDaConsulta(consulta: Consulta | null, tipo: TipoWidget, opcoes?: OpcoesWidget): Problema[] {
  const regra = WIDGET_REGRAS[tipo]
  if (!regra) return [{ caminho: 'tipo', motivo: `o widget '${String(tipo)}' não existe` }]
  if (regra.consulta === 'nula') return consulta === null ? [] : [{ caminho: 'consulta', motivo: 'o widget texto não leva consulta' }]
  if (consulta === null) return [{ caminho: 'consulta', motivo: `o widget ${tipo} pede uma consulta` }]

  const dom = dominioDe(consulta.dominio)
  if (!dom) return [{ caminho: 'dominio', motivo: `o domínio '${String(consulta.dominio)}' não existe` }]
  const problemas: Problema[] = []

  const filtros = Array.isArray(consulta.filtros) ? consulta.filtros : []
  if (filtros.length > FILTROS_MAX) problemas.push({ caminho: 'filtros', motivo: `até ${FILTROS_MAX} filtros por consulta` })
  filtros.forEach((f, i) => problemas.push(...problemasDoFiltro(f, i, dom)))

  if (consulta.agrupar !== undefined) {
    const c = dom.campos.find((x) => x.id === consulta.agrupar)
    if (!c) problemas.push({ caminho: 'agrupar', motivo: `o campo '${consulta.agrupar}' não existe em ${dom.rotulo}` })
    else if (regra.agrupar === 'proibido') problemas.push({ caminho: 'agrupar', motivo: `o widget ${tipo} não agrupa` })
    else if (!regra.agruparTipos.includes(c.tipo)) {
      problemas.push({ caminho: 'agrupar', motivo: `o widget ${tipo} não agrupa pelo campo '${c.id}' (${c.tipo}); pede ${regra.agruparTipos.join(', ')}` })
    }
  } else if (regra.agrupar === 'obrigatorio') {
    problemas.push({ caminho: 'agrupar', motivo: `o widget ${tipo} pede um campo em agrupar` })
  }

  let campoDaMetrica: CampoCatalogo | null = null
  if (consulta.campo !== undefined) {
    campoDaMetrica = dom.campos.find((x) => x.id === consulta.campo) ?? null
    if (!campoDaMetrica) problemas.push({ caminho: 'campo', motivo: `o campo '${consulta.campo}' não existe em ${dom.rotulo}` })
  }
  if (consulta.metrica !== undefined) {
    if (!regra.metrica) problemas.push({ caminho: 'metrica', motivo: `o widget ${tipo} não leva metrica` })
    else if (consulta.metrica === 'soma' || consulta.metrica === 'media') {
      if (consulta.campo === undefined) problemas.push({ caminho: 'campo', motivo: `a metrica ${consulta.metrica} pede um campo numérico` })
      else if (campoDaMetrica && !NUMERICOS.includes(campoDaMetrica.tipo)) {
        problemas.push({ caminho: 'campo', motivo: `a metrica ${consulta.metrica} pede um campo numérico, e '${campoDaMetrica.id}' é ${campoDaMetrica.tipo}` })
      }
    }
  }

  if (consulta.ordenar !== undefined && !dom.campos.some((x) => x.id === consulta.ordenar?.campo)) {
    problemas.push({ caminho: 'ordenar.campo', motivo: `o campo '${String(consulta.ordenar.campo)}' não existe em ${dom.rotulo}` })
  }
  if (consulta.limite !== undefined && !inteiroEntre(consulta.limite, 1, CONSULTA_LIMITE_MAX)) {
    problemas.push({ caminho: 'limite', motivo: `o limite vai de 1 a ${CONSULTA_LIMITE_MAX}` })
  }

  const janelaMax = dom.janelaMaxDias ?? CONSULTA_JANELA_MAX
  if (consulta.janela === undefined) {
    if (dom.janelaMaxDias !== undefined) problemas.push({ caminho: 'janela', motivo: `${dom.rotulo} pede uma janela de 1 a ${janelaMax} dias` })
    else if (regra.janela === 'obrigatoria') problemas.push({ caminho: 'janela', motivo: `o widget ${tipo} pede uma janela de dias` })
  } else if (!inteiroEntre(consulta.janela.dias, 1, janelaMax)) {
    problemas.push({ caminho: 'janela.dias', motivo: `a janela de ${dom.rotulo} vai de 1 a ${janelaMax} dias` })
  }

  problemas.push(...problemasDasOpcoes(tipo, opcoes, dom))
  return problemas
}

/** Uma linha por problema, `caminho: motivo`, até `max`. */
export function textoDosProblemas(problemas: readonly Problema[], max = 3): string {
  return problemas
    .slice(0, max)
    .map((p) => `${p.caminho}: ${p.motivo}`)
    .join('\n')
}

// --- Texto do catálogo para a IA (R16) ---------------------------------------------------------------------------

function linhaDoCampo(c: CampoCatalogo): string {
  let linha = `- ${c.id} (${c.tipo}): ${c.descricao}`
  if (c.valores) linha += `. Valores: ${c.valores.map((v) => `${v.id} (${v.rotulo})`).join(', ')}`
  if (c.verdadeiro) linha += `. Verdadeiro aparece como "${c.verdadeiro}", falso como "${c.falso ?? 'não'}"`
  if (c.derivado) linha += '. Calculado pelo app'
  return `${linha}.`
}

function blocoDoDominio(d: DominioCatalogo): string {
  const cabeca = [`### ${d.id} · ${d.rotulo}`, `${d.descricao} Linhas: ${d.linha}. Campo de tempo: ${d.campoTempo ?? 'nenhum'}.`]
  if (d.janelaMaxDias !== undefined) cabeca.push(`Janela obrigatória, de 1 a ${d.janelaMaxDias} dias.`)
  if (d.linhaUnica) cabeca.push('Tem uma linha só: use o widget numero com campo sem metrica.')
  return [...cabeca, ...d.campos.map(linhaDoCampo)].join('\n')
}

const EXEMPLO_CONSULTA: Consulta = {
  dominio: 'tarefas',
  filtros: [
    { campo: 'status', op: 'igual', valor: 'aberta' },
    { campo: 'prazo', op: 'menor', valor: 'hoje' },
  ],
  agrupar: 'responsavel',
  metrica: 'contagem',
}

/** Domínios, campos, operadores, widgets, limites e o formato da consulta. Sempre o mesmo texto. */
export function catalogoParaPrompt(): string {
  const partes = [
    '## Catálogo dos boards',
    'Domínios e campos. Use o id exato.',
    ...DOMINIOS.map((id) => blocoDoDominio(CATALOGO[id])),
    '## Operadores por tipo de campo',
    TIPOS_CAMPO.map((t) => `- ${t}: ${OPERADORES_POR_TIPO[t].join(', ')}`).join('\n'),
    `Operadores: ${OPERADORES.join(', ')}. Em dia e data, o valor é AAAA-MM-DD ou "hoje"; em data, maior é "a partir de" e menor é "antes de". ` +
      `em pede de 1 a ${FILTRO_EM_MAX} valores; vazio e nao-vazio não levam valor. Até ${FILTROS_MAX} filtros, todos com E. Texto compara sem acento e sem caixa.`,
    `Agrupar aceita campos ${AGRUPAVEIS.join(', ')}. soma e media pedem campo ${NUMERICOS.join(', ')}.`,
    '## Tipos de widget',
    TIPOS_WIDGET.map((t) => `- ${t}: ${WIDGET_REGRAS[t].texto} Tamanho padrão ${TAMANHO_PADRAO[t].w}×${TAMANHO_PADRAO[t].h}.`).join('\n'),
    '## Limites',
    [
      `- Até ${BOARDS_MAX} boards; até ${BOARD_WIDGETS_MAX} widgets por board; até ${PROPOSTA_WIDGETS_MAX} widgets numa proposta.`,
    `- Nome do board até ${BOARD_NOME_MAX} caracteres; título do widget até ${WIDGET_TITULO_MAX}.`,
    `- Grade de ${GRADE_COLUNAS} colunas: tamanho w de ${WIDGET_W.min} a ${WIDGET_W.max}, h de ${WIDGET_H.min} a ${WIDGET_H.max} linhas.`,
    `- limite de 1 a ${CONSULTA_LIMITE_MAX}; janela de 1 a ${CONSULTA_JANELA_MAX} dias (de 1 a ${MENSAGENS_JANELA_MAX} em whatsapp-mensagens, onde é obrigatória).`,
    ].join('\n'),
    '## Formato',
    `Consulta: ${JSON.stringify({ ...EXEMPLO_CONSULTA, ordenar: { campo: 'prazo', direcao: 'asc' }, limite: 10, janela: { dias: 7 } })}`,
    `Filtro: ${JSON.stringify({ campo: 'naoLidas', op: 'maior', valor: 0 })}`,
    'Todos os campos da consulta menos dominio e filtros são opcionais; filtros pode ser [].',
  ]
  return partes.join('\n\n')
}

// --- A consulta em palavras (mockup 05, BOARDS.md) ----------------------------------------------------------------

const OPERADOR_EM_PALAVRAS: Readonly<Record<Operador, string>> = {
  igual: 'é',
  diferente: 'não é',
  contem: 'contém',
  maior: 'maior que',
  menor: 'menor que',
  em: 'é um de',
  vazio: 'vazio',
  'nao-vazio': 'preenchido',
}

function valorEmPalavras(c: CampoCatalogo | undefined, valor: unknown): string {
  const um = (v: unknown): string => c?.valores?.find((x) => x.id === v)?.rotulo ?? String(v)
  return Array.isArray(valor) ? valor.map(um).join(', ') : um(valor)
}

function filtroEmPalavras(dom: DominioCatalogo | null, f: Filtro): string {
  const c = dom?.campos.find((x) => x.id === f.campo)
  const rotulo = c?.rotulo ?? f.campo
  if (c?.tipo === 'booleano' && typeof f.valor === 'boolean') {
    const sim = f.op === 'diferente' ? !f.valor : f.valor
    return `${rotulo} = ${sim ? 'sim' : 'não'}`
  }
  if (SEM_VALOR.includes(f.op)) return `${rotulo} ${OPERADOR_EM_PALAVRAS[f.op]}`
  let op = OPERADOR_EM_PALAVRAS[f.op] ?? f.op
  if (c?.tipo === 'data' || c?.tipo === 'dia') op = f.op === 'maior' ? (c.tipo === 'data' ? 'a partir de' : 'depois de') : f.op === 'menor' ? 'antes de' : op
  return `${rotulo} ${op} ${valorEmPalavras(c, f.valor)}`
}

/** Lista e tabela mostram linhas, não um número: a frase delas não diz métrica (contrato 190). */
const SEM_METRICA: readonly TipoWidget[] = ['lista', 'tabela']

/**
 * `<domínio> · <filtros> · últimos N dias · por <agrupar> · <métrica>`; o `texto` (consulta nula) é "Texto fixo". Com o
 * `tipo` do widget, a lista e a tabela saem sem a métrica ("Reuniões · últimos 7 dias"); sem ele (o `BOARDS.md`), sempre com.
 */
export function descreverConsulta(consulta: Consulta | null, tipo?: TipoWidget): string {
  if (consulta === null) return 'Texto fixo'
  const dom = dominioDe(consulta.dominio)
  const rotuloDe = (id: string): string => dom?.campos.find((x) => x.id === id)?.rotulo ?? id
  const partes = [dom?.rotulo ?? String(consulta.dominio)]
  if (consulta.filtros.length > 0) partes.push(consulta.filtros.map((f) => filtroEmPalavras(dom, f)).join(', '))
  if (consulta.janela !== undefined) partes.push(consulta.janela.dias === 1 ? 'último dia' : `últimos ${consulta.janela.dias} dias`)
  if (consulta.agrupar !== undefined) partes.push(`por ${rotuloDe(consulta.agrupar)}`)
  if (tipo !== undefined && SEM_METRICA.includes(tipo)) return partes.join(' · ')
  if (consulta.metrica === 'soma' && consulta.campo !== undefined) partes.push(`soma de ${rotuloDe(consulta.campo)}`)
  else if (consulta.metrica === 'media' && consulta.campo !== undefined) partes.push(`média de ${rotuloDe(consulta.campo)}`)
  else if (consulta.metrica === undefined && consulta.campo !== undefined) partes.push(`valor de ${rotuloDe(consulta.campo)}`)
  else partes.push('contagem')
  return partes.join(' · ')
}
