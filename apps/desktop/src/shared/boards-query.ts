// Motor de consulta dos boards (contrato 181, R7, R9, R19, D2, D10, D12): de um widget e dos dados das views, o
// resultado que o widget desenha. A ordem é sempre a mesma: checagem pelo catálogo, linhas do domínio, janela,
// filtros, ordenação e o resultado do tipo. Só compara valores: nunca interpreta texto de mensagem ou e-mail (N3).
// Puro: o tempo sai de `dados.now`, sem relógio próprio. Roda no renderer e nos testes.
import {
  BARRAS_MAX,
  BOARD_INVALIDO_TEXTO,
  ROSCA_FATIAS_MAX,
  WHATSAPP_DESLIGADO_TEXTO,
  type Celula,
  type Consulta,
  type CorSerie,
  type DadosBoards,
  type Filtro,
  type Metrica,
  type OpcoesLista,
  type OpcoesNumero,
  type OpcoesTabela,
  type Resultado,
  type ResultadoWidget,
  type TipoCampo,
  type Widget,
} from './boards'
import { CATALOGO, WIDGET_REGRAS, problemasDaConsulta, textoDosProblemas, type CampoCatalogo, type DominioCatalogo } from './boards-catalogo'
import { linhasDoDominio, type Linha, type OrdemGrupos } from './boards-linhas'
import { semAcento } from './funil-logic'
import { diaNoFuso, lembretePadrao } from './tarefas-logic'

const DIA_MS = 86_400_000
const HORA_MS = 3_600_000
const CARREGANDO_TEXTO = 'Carregando…'
const OUTROS = { id: '__outros', rotulo: 'Outros' } as const
const SEM_VALOR_ID = '__vazio'

type WidgetConsultado = Pick<Widget, 'tipo' | 'consulta' | 'opcoes' | 'erro'>

const invalido = (mensagem: string): ResultadoWidget => ({ tipo: 'indisponivel', motivo: 'invalido', mensagem })

// --- Comparação (D12) -----------------------------------------------------------------------------------------------

const normal = (texto: string): string => semAcento(texto).toLowerCase()
const vazio = (v: Celula | undefined): boolean => v === null || v === undefined || (typeof v === 'string' && v.trim() === '')

/** `'hoje'` vira `dados.hoje`; o resto fica. */
const diaDoValor = (valor: unknown, dados: DadosBoards): unknown => (valor === 'hoje' ? dados.hoje : valor)

/** Início do dia `AAAA-MM-DD` no fuso, em epoch ms. */
const inicioDoDia = (dia: string, timeZone: string): number => lembretePadrao(dia, '00:00', timeZone)

function igual(c: CampoCatalogo, v: Celula, alvo: unknown, dados: DadosBoards): boolean {
  if (v === null || v === undefined) return false
  if (c.tipo === 'texto') return typeof v === 'string' && typeof alvo === 'string' && normal(v) === normal(alvo)
  if (c.tipo === 'dia') return v === diaDoValor(alvo, dados)
  return v === alvo
}

/** `maior` (`sinal = 1`) ou `menor` (`-1`), estritos; no `data`, "a partir do início de X" e "antes do início de X". */
function compara(c: CampoCatalogo, v: Celula, alvo: unknown, sinal: 1 | -1, dados: DadosBoards): boolean {
  if (v === null || v === undefined) return false
  if (c.tipo === 'data') {
    if (typeof v !== 'number' || typeof alvo !== 'string') return false
    const inicio = inicioDoDia(String(diaDoValor(alvo, dados)), dados.timeZone)
    return sinal === 1 ? v >= inicio : v < inicio
  }
  if (c.tipo === 'dia') {
    const dia = diaDoValor(alvo, dados)
    if (typeof v !== 'string' || typeof dia !== 'string') return false
    return sinal === 1 ? v > dia : v < dia
  }
  if (typeof v !== 'number' || typeof alvo !== 'number') return false
  return sinal === 1 ? v > alvo : v < alvo
}

function passa(filtro: Filtro, c: CampoCatalogo, linha: Linha, dados: DadosBoards): boolean {
  const v = linha[c.id] ?? null
  switch (filtro.op) {
    case 'igual':
      return igual(c, v, filtro.valor, dados)
    case 'diferente':
      return v === null || !igual(c, v, filtro.valor, dados)
    case 'contem':
      return typeof v === 'string' && typeof filtro.valor === 'string' && normal(v).includes(normal(filtro.valor))
    case 'em':
      return Array.isArray(filtro.valor) && v !== null && filtro.valor.some((alvo) => igual(c, v, alvo, dados))
    case 'maior':
      return compara(c, v, filtro.valor, 1, dados)
    case 'menor':
      return compara(c, v, filtro.valor, -1, dados)
    case 'vazio':
      return vazio(v)
    case 'nao-vazio':
      return !vazio(v)
    default:
      return false
  }
}

// --- Ordenação ------------------------------------------------------------------------------------------------------

function comparaCelulas(a: Celula, b: Celula): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b
  if (typeof a === 'boolean' && typeof b === 'boolean') return Number(a) - Number(b)
  return String(a).localeCompare(String(b), 'pt-BR')
}

/** Pelo campo, `null` sempre por último; empate fica na ordem de entrada. */
function ordenar(linhas: Linha[], campo: string, direcao: 'asc' | 'desc'): Linha[] {
  const sinal = direcao === 'asc' ? 1 : -1
  return linhas
    .map((linha, i) => ({ linha, i }))
    .sort((x, y) => {
      const a = x.linha[campo] ?? null
      const b = y.linha[campo] ?? null
      if (a === null || b === null) return a === b ? x.i - y.i : a === null ? 1 : -1
      return comparaCelulas(a, b) * sinal || x.i - y.i
    })
    .map((x) => x.linha)
}

// --- Métricas -------------------------------------------------------------------------------------------------------

const umaCasa = (n: number): number => Math.round(n * 10) / 10
const numeros = (linhas: readonly Linha[], campo: string): number[] =>
  linhas.map((l) => l[campo]).filter((v): v is number => typeof v === 'number' && Number.isFinite(v))

function metrica(m: Metrica, linhas: readonly Linha[], campo: string | undefined): number | null {
  if (m === 'contagem' || campo === undefined) return linhas.length
  const lista = numeros(linhas, campo)
  const soma = lista.reduce((t, n) => t + n, 0)
  if (m === 'soma') return soma
  return lista.length === 0 ? null : umaCasa(soma / lista.length)
}

const formatoDaMetrica = (m: Metrica, c: CampoCatalogo | null): TipoCampo => (m === 'contagem' || !c ? 'numero' : c.tipo)

/** O valor como o widget mostra: enum pelo rótulo, booleano pelo rótulo do catálogo ou "Sim"/"Não". */
function rotuloDoValor(c: CampoCatalogo, v: Celula): string | number | null {
  if (v === null) return null
  if (c.tipo === 'enum') return c.valores?.find((x) => x.id === v)?.rotulo ?? String(v)
  if (typeof v === 'boolean') return v ? (c.verdadeiro ?? 'Sim') : (c.falso ?? 'Não')
  return v
}

// --- Resultado por tipo ---------------------------------------------------------------------------------------------

function resultadoNumero(consulta: Consulta, opcoes: OpcoesNumero, linhas: Linha[], dom: DominioCatalogo, dados: DadosBoards): Resultado {
  const campoDe = (id: string): CampoCatalogo | null => dom.campos.find((c) => c.id === id) ?? null
  const campo = consulta.campo === undefined ? null : campoDe(consulta.campo)
  let resultado: Extract<Resultado, { tipo: 'valor' }>
  if (consulta.metrica === undefined && campo) {
    // Campo sem métrica: o valor do primeiro registro (o estado da triagem).
    resultado = { tipo: 'valor', valor: rotuloDoValor(campo, linhas[0]?.[campo.id] ?? null), formato: campo.tipo }
  } else {
    const m = consulta.metrica ?? 'contagem'
    resultado = { tipo: 'valor', valor: metrica(m, linhas, consulta.campo), formato: formatoDaMetrica(m, campo) }
    if (opcoes.variacaoHoras !== undefined && dom.campoTempo !== null) {
      const tempo = dom.campoTempo
      const desde = dados.now - opcoes.variacaoHoras * HORA_MS
      const recentes = linhas.filter((l) => typeof l[tempo] === 'number' && (l[tempo] as number) >= desde)
      const variacao = metrica(m, recentes, consulta.campo)
      if (variacao !== null) resultado.variacao = variacao
    }
  }
  const apoio = opcoes.apoio
  const c = apoio ? campoDe(apoio.campo) : null
  if (apoio && c) {
    const valores = linhas.map((l) => l[c.id] ?? null).filter((v): v is Exclude<Celula, null> => v !== null)
    let valor: Celula = null
    let tipo: TipoCampo = c.tipo
    if (apoio.como === 'mais-antigo' || apoio.como === 'mais-recente') {
      const sinal = apoio.como === 'mais-antigo' ? 1 : -1
      for (const v of valores) if (valor === null || comparaCelulas(v, valor) * sinal < 0) valor = v
    } else if (apoio.como === 'soma') {
      valor = numeros(linhas, c.id).reduce((t, n) => t + n, 0)
    } else if (apoio.como === 'contagem-verdadeiro') {
      valor = valores.filter((v) => v === true).length
      tipo = 'numero'
    } else {
      valor = linhas[0]?.[c.id] ?? null
    }
    resultado.apoio = { como: apoio.como, valor, tipo, rotulo: apoio.rotulo }
  }
  return resultado
}

function resultadoLinhas(consulta: Consulta, campos: readonly string[], linhas: Linha[], dom: DominioCatalogo, limitePadrao: number): Resultado {
  const colunas = campos
    .map((id) => dom.campos.find((c) => c.id === id))
    .filter((c): c is CampoCatalogo => c !== undefined)
    .map((c) => ({ campo: c.id, rotulo: c.rotulo, tipo: c.tipo }))
  const limite = consulta.limite ?? limitePadrao
  return {
    tipo: 'linhas',
    colunas,
    linhas: linhas.slice(0, limite).map((l) => ({ id: String(l.__id ?? ''), celulas: colunas.map((col) => l[col.campo] ?? null) })),
    total: linhas.length,
  }
}

interface Grupo {
  id: string
  rotulo: string
  cor: CorSerie | null
  linhas: Linha[]
}

/** `AAAA-MM-DD` → `DD/MM`. */
const rotuloDoDia = (dia: string): string => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`

/** O dia `n` dias depois de `dia` (`n` pode ser negativo). */
function somarDias(dia: string, n: number): string {
  const [ano, mes, d] = dia.split('-').map(Number)
  return new Date(Date.UTC(ano ?? 1970, (mes ?? 1) - 1, (d ?? 1) + n)).toISOString().slice(0, 10)
}

/** A chave e o rótulo do grupo de uma linha. */
function chaveDoGrupo(c: CampoCatalogo, v: Celula, dados: DadosBoards): { id: string; rotulo: string; cor: CorSerie | null } {
  if (vazio(v)) return { id: SEM_VALOR_ID, rotulo: `Sem ${c.rotulo}`, cor: null }
  if (c.tipo === 'booleano') return v ? { id: 'true', rotulo: c.verdadeiro ?? 'Sim', cor: null } : { id: 'false', rotulo: c.falso ?? 'Não', cor: null }
  if (c.tipo === 'enum') {
    const valor = c.valores?.find((x) => x.id === v)
    return { id: String(v), rotulo: valor?.rotulo ?? String(v), cor: valor?.cor ?? null }
  }
  if (c.tipo === 'data' && typeof v === 'number') {
    const dia = diaNoFuso(v, dados.timeZone)
    return { id: dia, rotulo: rotuloDoDia(dia), cor: null }
  }
  if (c.tipo === 'dia') return { id: String(v), rotulo: rotuloDoDia(String(v)), cor: null }
  return { id: String(v), rotulo: String(v), cor: null }
}

/** O rótulo e a cor de um grupo que não tem linha (a ordem própria do campo pede que ele apareça). */
function grupoVazio(c: CampoCatalogo, id: string, dados: DadosBoards): Grupo {
  return { ...chaveDoGrupo(c, id, dados), linhas: [] }
}

function resultadoSeries(widget: WidgetConsultado, consulta: Consulta, linhas: Linha[], dom: DominioCatalogo, ordemGrupos: OrdemGrupos | undefined, dados: DadosBoards): Resultado {
  const c = dom.campos.find((x) => x.id === consulta.agrupar)
  if (!c) return { tipo: 'series', categorias: [], series: [{ nome: 'contagem', valores: [] }], total: 0, formato: 'numero' }
  const m = consulta.metrica ?? 'contagem'
  const campoDaMetrica = consulta.campo === undefined ? null : (dom.campos.find((x) => x.id === consulta.campo) ?? null)
  const formato = formatoDaMetrica(m, campoDaMetrica)
  const nome = m === 'contagem' || !campoDaMetrica ? 'contagem' : m === 'soma' ? campoDaMetrica.rotulo : `média de ${campoDaMetrica.rotulo}`
  const valorDe = (g: Grupo): number => metrica(m, g.linhas, consulta.campo) ?? 0

  const grupos = new Map<string, Grupo>()
  for (const linha of linhas) {
    const chave = chaveDoGrupo(c, linha[c.id] ?? null, dados)
    const grupo = grupos.get(chave.id) ?? { ...chave, linhas: [] }
    grupo.linhas.push(linha)
    grupos.set(chave.id, grupo)
  }
  const totalGeral = m === 'media' ? (metrica(m, linhas, consulta.campo) ?? 0) : [...grupos.values()].reduce((t, g) => t + valorDe(g), 0)

  let lista: Grupo[]
  if (widget.tipo === 'linha') {
    // Um ponto por dia da janela, do mais antigo a hoje; zero onde não há linha.
    const dias = consulta.janela?.dias ?? 1
    lista = Array.from({ length: dias }, (_, i) => {
      const dia = somarDias(dados.hoje, i - (dias - 1))
      return grupos.get(dia) ?? { id: dia, rotulo: rotuloDoDia(dia), cor: null, linhas: [] }
    })
  } else {
    const ordem = consulta.ordenar === undefined ? ordemGrupos?.[c.id] : undefined
    const porValor = (a: Grupo, b: Grupo): number => valorDe(b) - valorDe(a) || a.rotulo.localeCompare(b.rotulo, 'pt-BR')
    if (ordem) {
      // O grupo sem linha só entra com zero quando os filtros sobre os atributos que se sabem dele o deixam passar.
      const cabe = (atributos: Linha): boolean =>
        consulta.filtros.every((f) => {
          const campo = dom.campos.find((x) => x.id === f.campo)
          return !campo || !Object.hasOwn(atributos, f.campo) || passa(f, campo, atributos, dados)
        })
      const ids = ordem.map((g) => g.id)
      const proprios = ordem.flatMap((g) => {
        const grupo = grupos.get(g.id)
        if (grupo) return [grupo]
        return cabe(g.atributos) ? [grupoVazio(c, g.id, dados)] : []
      })
      const resto = [...grupos.values()].filter((g) => !ids.includes(g.id)).sort(porValor)
      lista = [...proprios, ...resto]
    } else if (consulta.ordenar) {
      // Pelo próprio campo agrupado, a ordem das chaves; por outro campo, o valor do grupo. Sempre na direção pedida.
      const sinal = consulta.ordenar.direcao === 'asc' ? 1 : -1
      const porChave = consulta.ordenar.campo === c.id
      lista = [...grupos.values()].sort((a, b) => {
        if (a.id === SEM_VALOR_ID || b.id === SEM_VALOR_ID) return a.id === b.id ? 0 : a.id === SEM_VALOR_ID ? 1 : -1
        const dif = porChave ? a.id.localeCompare(b.id, 'pt-BR') : valorDe(a) - valorDe(b)
        return dif * sinal || a.rotulo.localeCompare(b.rotulo, 'pt-BR')
      })
    } else {
      lista = [...grupos.values()].sort(porValor)
    }
    if (widget.tipo === 'barra') {
      lista = lista.slice(0, BARRAS_MAX)
    } else {
      lista = lista.filter((g) => valorDe(g) !== 0)
      if (lista.length > ROSCA_FATIAS_MAX) {
        const maiores = new Set([...lista].sort(porValor).slice(0, ROSCA_FATIAS_MAX - 1))
        const outros = lista.filter((g) => !maiores.has(g)).reduce((t, g) => t + valorDe(g), 0)
        const fatias = lista.filter((g) => maiores.has(g))
        return {
          tipo: 'series',
          categorias: [...fatias.map((g) => ({ id: g.id, rotulo: g.rotulo, cor: g.cor })), { ...OUTROS, cor: null }],
          series: [{ nome, valores: [...fatias.map(valorDe), outros] }],
          total: totalGeral,
          formato,
        }
      }
    }
  }
  // Na linha, o total é a soma dos pontos mostrados: um grupo de dia fora da janela de pontos (a janela de
  // horas começa antes do primeiro dia inteiro) não pode entrar no total que a tela mostra.
  const total = widget.tipo === 'linha' && m !== 'media' ? lista.reduce((t, g) => t + valorDe(g), 0) : totalGeral
  return {
    tipo: 'series',
    categorias: lista.map((g) => ({ id: g.id, rotulo: g.rotulo, cor: g.cor })),
    series: [{ nome, valores: lista.map(valorDe) }],
    total,
    formato,
  }
}

// --- Entrada --------------------------------------------------------------------------------------------------------

function executar(widget: WidgetConsultado, consulta: Consulta, dados: DadosBoards): ResultadoWidget {
  const dom = CATALOGO[consulta.dominio]
  const doDominio = linhasDoDominio(consulta.dominio, dados)
  if (doDominio.estado === 'carregando') return { tipo: 'indisponivel', motivo: 'carregando', mensagem: CARREGANDO_TEXTO }
  if (doDominio.estado === 'desligado') return { tipo: 'indisponivel', motivo: 'desligado', mensagem: WHATSAPP_DESLIGADO_TEXTO }
  let linhas = doDominio.linhas

  // Janela: só as linhas com o campo de tempo dentro dela; tempo nulo sai.
  const tempo = dom.campoTempo
  if (consulta.janela && tempo !== null) {
    const desde = dados.now - consulta.janela.dias * DIA_MS
    linhas = linhas.filter((l) => typeof l[tempo] === 'number' && (l[tempo] as number) >= desde)
  }

  // Filtros, todos com E.
  for (const filtro of consulta.filtros) {
    const c = dom.campos.find((x) => x.id === filtro.campo)
    if (!c) return invalido(BOARD_INVALIDO_TEXTO)
    linhas = linhas.filter((l) => passa(filtro, c, l, dados))
  }

  if (consulta.ordenar) linhas = ordenar(linhas, consulta.ordenar.campo, consulta.ordenar.direcao)
  else if (tempo !== null) linhas = ordenar(linhas, tempo, 'desc')

  switch (widget.tipo) {
    case 'numero':
      return resultadoNumero(consulta, (widget.opcoes ?? {}) as OpcoesNumero, linhas, dom, dados)
    case 'lista': {
      const o = widget.opcoes as OpcoesLista
      const campos = [o.titulo, ...(o.apoio ?? []), ...(o.direita === undefined ? [] : [o.direita])]
      return resultadoLinhas(consulta, campos, linhas, dom, WIDGET_REGRAS.lista.limitePadrao ?? 10)
    }
    case 'tabela':
      return resultadoLinhas(consulta, (widget.opcoes as OpcoesTabela).colunas, linhas, dom, WIDGET_REGRAS.tabela.limitePadrao ?? 10)
    default:
      return resultadoSeries(widget, consulta, linhas, dom, doDominio.ordemGrupos, dados)
  }
}

/**
 * O resultado do widget. Widget gravado com `erro` (o main não conseguiu montá-lo, R9) ou consulta reprovada pelo
 * catálogo (D2) vira `invalido` com a mensagem; o widget de texto não usa dados. Nunca lança: a consulta de um widget
 * com `erro` chega como veio do arquivo e pode estar em qualquer forma.
 */
export function executarConsulta(widget: WidgetConsultado, dados: DadosBoards): ResultadoWidget {
  if (typeof widget.erro === 'string') return invalido(widget.erro)
  try {
    const problemas = problemasDaConsulta(widget.consulta, widget.tipo, widget.opcoes)
    if (problemas.length > 0) return invalido(textoDosProblemas(problemas, 1))
    if (widget.tipo === 'texto' || widget.consulta === null) return { tipo: 'linhas', colunas: [], linhas: [], total: 0 }
    return executar(widget, widget.consulta, dados)
  } catch {
    return invalido(BOARD_INVALIDO_TEXTO)
  }
}
