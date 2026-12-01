// Boards (contrato 180): páginas de widgets que o app desenha com os dados das views que já existem, a partir de uma
// especificação declarativa que a IA propõe e a pessoa confirma. Os tipos, os limites e os textos ficam aqui; o
// catálogo dos domínios e a checagem de uma consulta em `boards-catalogo.ts`, a grade em `boards-grade.ts`, os dois
// exemplos em `boards-exemplos.ts` e o esquema zod em `boards-schema.ts` (só o main e os testes o carregam).
import type { AutomationsStatus, ScheduledTask } from './automations'
import type { EmailDashboardView } from './email-dashboard'
import type { FunilView } from './funil'
import type { MeetingOverview } from './meetings-overview'
import type { NotificacaoItem } from './notificacoes'
import type { Tarefa, TarefasView } from './tarefas'
import type { Etiqueta, TriagemStatus } from './triagem'
import type { WhatsAppChat, WhatsAppChatKind, WhatsAppMessageType } from './whatsapp'

export const BOARDS_FILE = 'boards.json'
export const BOARDS_VERSION = 1
export const BOARDS_MAX = 20
export const BOARD_WIDGETS_MAX = 16
export const BOARD_NOME_MAX = 40
export const WIDGET_TITULO_MAX = 60
export const GRADE_COLUNAS = 12
export const WIDGET_W = { min: 3, max: 12 } as const
export const WIDGET_H = { min: 1, max: 4 } as const
/** Altura de uma linha da grade. */
export const GRADE_LINHA_PX = 120
export const CONSULTA_LIMITE_MAX = 50
/** Dias da janela de uma consulta (R3). */
export const CONSULTA_JANELA_MAX = 90
/** Dias da janela de `whatsapp-mensagens`, obrigatória (R4). */
export const MENSAGENS_JANELA_MAX = 30
export const FILTROS_MAX = 8
/** Valores de um filtro `em`. */
export const FILTRO_EM_MAX = 20
export const TABELA_COLUNAS_MAX = 6
export const BARRAS_MAX = 12
/** As 5 maiores mais "Outros". */
export const ROSCA_FATIAS_MAX = 6
export const LINHA_PONTOS_MAX = 90
/** Marcas do eixo de tempo do widget `linha` (R12). */
export const LINHA_MARCAS_MAX = 6
export const TEXTO_MAX = 1000
/** Caracteres do "Pedir um board…" depois de aparar (D13). */
export const PEDIDO_MAX = 500
/** Widgets de uma proposta da IA (one-shot e cartão `board-criar`). */
export const PROPOSTA_WIDGETS_MAX = 8
export const AVISO_MAX = 200
/** Id de widget: os 8 primeiros caracteres de um uuid (D7). */
export const WIDGET_ID_TAMANHO = 8

export type Dominio =
  | 'whatsapp'
  | 'whatsapp-mensagens'
  | 'triagem'
  | 'email'
  | 'email-contas'
  | 'tarefas'
  | 'funil'
  | 'reunioes'
  | 'automacoes'
  | 'notificacoes'

export type TipoWidget = 'numero' | 'lista' | 'tabela' | 'barra' | 'linha' | 'rosca' | 'texto'
export const TIPOS_WIDGET: readonly TipoWidget[] = ['numero', 'lista', 'tabela', 'barra', 'linha', 'rosca', 'texto']

export type Operador = 'igual' | 'diferente' | 'contem' | 'maior' | 'menor' | 'em' | 'vazio' | 'nao-vazio'
export const OPERADORES: readonly Operador[] = ['igual', 'diferente', 'contem', 'maior', 'menor', 'em', 'vazio', 'nao-vazio']

export type Metrica = 'contagem' | 'soma' | 'media'
export const METRICAS: readonly Metrica[] = ['contagem', 'soma', 'media']

/** `moeda` em reais, `duracao` em minutos, `data` em epoch ms, `dia` em `AAAA-MM-DD` (D11). */
export type TipoCampo = 'texto' | 'numero' | 'moeda' | 'duracao' | 'booleano' | 'data' | 'dia' | 'enum'
export const TIPOS_CAMPO: readonly TipoCampo[] = ['texto', 'numero', 'moeda', 'duracao', 'booleano', 'data', 'dia', 'enum']

/** Índice da paleta `--chart-1..6` (D23); a cor de verdade vem dos tokens. */
export type CorSerie = 1 | 2 | 3 | 4 | 5 | 6

/** Como o widget `numero` mostra o valor de apoio. */
export type ApoioComo = 'mais-antigo' | 'mais-recente' | 'soma' | 'contagem-verdadeiro' | 'valor'
export const APOIO_COMO: readonly ApoioComo[] = ['mais-antigo', 'mais-recente', 'soma', 'contagem-verdadeiro', 'valor']

export interface Filtro {
  campo: string
  op: Operador
  /** Ausente em `vazio`/`nao-vazio`; lista em `em`; `AAAA-MM-DD` ou `'hoje'` em `dia` e `data` (D12). */
  valor?: string | number | boolean | (string | number)[] | null
}

export interface Consulta {
  dominio: Dominio
  filtros: Filtro[]
  agrupar?: string
  metrica?: Metrica
  campo?: string
  ordenar?: { campo: string; direcao: 'asc' | 'desc' }
  limite?: number
  janela?: { dias: number }
}

export interface OpcoesNumero {
  apoio?: { campo: string; como: ApoioComo; rotulo: string }
  /** 1..168. */
  variacaoHoras?: number
  /** `alerta` = o número em `--rec` quando passa de zero. */
  tom?: 'normal' | 'alerta'
}

export interface OpcoesLista {
  titulo: string
  /** Até 3 campos. */
  apoio?: string[]
  direita?: string
}

export interface OpcoesTabela {
  /** 1..6 campos. */
  colunas: string[]
}

export interface OpcoesBarra {
  /** Até 30 ("oportunidades"). */
  rotuloTotal?: string
}

export interface OpcoesRosca {
  /** Até 20 ("não lidas"). */
  rotuloCentro?: string
}

export type OpcoesLinha = Record<string, never>

export interface OpcoesTexto {
  /** 1..1000. */
  texto: string
  /** Epoch ms, posto pelo app na hora de gravar. */
  escritoEm: number
}

export interface OpcoesPorTipo {
  numero: OpcoesNumero
  lista: OpcoesLista
  tabela: OpcoesTabela
  barra: OpcoesBarra
  linha: OpcoesLinha
  rosca: OpcoesRosca
  texto: OpcoesTexto
}

export type OpcoesWidget = OpcoesPorTipo[TipoWidget]

export interface PosicaoWidget {
  col: number
  row: number
  w: number
  h: number
}

export interface Widget {
  /** 8 caracteres, único no board. */
  id: string
  tipo: TipoWidget
  /** 1..60, aparado. */
  titulo: string
  pos: PosicaoWidget
  /** `null` só no `texto`. */
  consulta: Consulta | null
  opcoes?: OpcoesWidget
  /** Posto só pelo main na leitura, quando o widget gravado deixou de passar no esquema (D5, R9). */
  erro?: string
}

export type BoardOrigem = 'assistente' | 'exemplo' | 'manual'
export const BOARD_ORIGENS: readonly BoardOrigem[] = ['assistente', 'exemplo', 'manual']

export interface Board {
  /** uuid. */
  id: string
  /** 1..40, aparado. */
  nome: string
  criadoEm: number
  atualizadoEm: number
  origem: BoardOrigem
  widgets: Widget[]
}

/** O que o renderer manda gravar (D7): sem `id` do widget, o store dá um. */
export type WidgetInput = Omit<Widget, 'id' | 'erro'> & { id?: string }

/** Sem `id` ou com id desconhecido, cria; com id existente, troca `nome` e `widgets` (D7). */
export interface BoardInput {
  id?: string
  nome: string
  origem: BoardOrigem
  widgets: WidgetInput[]
}

/** O widget como a IA propõe: sem id e sem posição (D3). */
export interface WidgetProposto {
  tipo: TipoWidget
  titulo: string
  consulta: Consulta | null
  opcoes?: OpcoesWidget
  tamanho?: { w: number; h: number }
}

export interface BoardProposto {
  nome: string
  widgets: WidgetProposto[]
  aviso: string | null
}

/** A proposta já validada, com ids e posições, pronta para a prévia (D13). */
export interface BoardRascunho {
  nome: string
  widgets: Widget[]
  aviso: string | null
}

export interface BoardsArquivo {
  version: typeof BOARDS_VERSION
  boards: Board[]
}

export interface BoardsView {
  boards: Board[]
}

export interface BoardsFalha {
  ok: false
  erro: 'falhou'
  mensagem: string
}

export type BoardsErro = 'limite' | 'nao-encontrado' | 'invalido' | 'falhou'

export type BoardsActionResult = { ok: true; id: string | null } | { ok: false; erro: BoardsErro; mensagem: string }

/** O "Pedir um board…" (D13): o rascunho para a prévia, nunca gravado pelo canal; `reparado` = valeu na segunda chamada. */
export type BoardsPedidoResult =
  | { ok: true; rascunho: BoardRascunho; reparado: boolean }
  | { ok: false; erro: 'invalido' | 'sem-dado' | 'timeout' | 'falhou' | 'sem-claude'; mensagem: string }

/** `invalido` leva a primeira mensagem dos problemas; o texto daqui é o reserva. */
export const BOARDS_ERRO_TEXTO: Readonly<Record<BoardsErro, string>> = {
  limite: `Você já tem ${BOARDS_MAX} boards. Apague um para criar outro.`,
  'nao-encontrado': 'Este board não existe mais.',
  invalido: 'O board não está num formato que o app consiga montar.',
  falhou: 'Não foi possível gravar o board.',
}

/** O cartão do widget gravado que deixou de valer (R9). */
export const BOARD_INVALIDO_TEXTO = 'Este widget não pôde ser montado'
/** Widgets do WhatsApp com a ponte fora do ar (R19). */
export const WHATSAPP_DESLIGADO_TEXTO = 'WhatsApp desligado'

// --- Dados e resultado do motor (D10) ------------------------------------------------------------------------------

/** Mensagem de `whatsapp-mensagens`, como o canal `scribe:boards-whatsapp-mensagens` entrega (D9). */
export interface BoardMensagem {
  id: string
  chatId: string
  chatName: string
  chatKind: WhatsAppChatKind
  author: string
  fromMe: boolean
  at: number
  type: WhatsAppMessageType
  text: string
}

/** O que o renderer junta para o motor; domínio ausente (`undefined`) = ainda carregando. */
export interface DadosBoards {
  now: number
  /** `AAAA-MM-DD` no fuso. */
  hoje: string
  timeZone: string
  whatsapp?: { estado: 'ligado' | 'desligado'; chats: readonly WhatsAppChat[]; etiquetas: Readonly<Record<string, Etiqueta>> }
  whatsappMensagens?: { estado: 'ligado' | 'desligado'; mensagens: readonly BoardMensagem[] }
  triagem?: { status: TriagemStatus | null }
  email?: EmailDashboardView | null
  tarefas?: TarefasView | null
  funil?: FunilView | null
  reunioes?: { lista: readonly MeetingOverview[]; tarefas: readonly Tarefa[] }
  automacoes?: { tasks: readonly ScheduledTask[]; status: AutomationsStatus }
  notificacoes?: readonly NotificacaoItem[]
}

export type Celula = string | number | boolean | null

export type Resultado =
  | {
      tipo: 'valor'
      valor: number | string | null
      formato: TipoCampo
      variacao?: number
      apoio?: { como: ApoioComo; valor: Celula; tipo: TipoCampo; rotulo: string }
    }
  | {
      tipo: 'linhas'
      colunas: { campo: string; rotulo: string; tipo: TipoCampo }[]
      linhas: { id: string; celulas: Celula[] }[]
      total: number
    }
  | {
      tipo: 'series'
      categorias: { id: string; rotulo: string; cor: CorSerie | null }[]
      series: { nome: string; valores: number[] }[]
      total: number
      formato: TipoCampo
    }

export type ResultadoWidget = Resultado | { tipo: 'indisponivel'; motivo: 'carregando' | 'desligado' | 'invalido'; mensagem: string }
