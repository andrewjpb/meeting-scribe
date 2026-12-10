// Acompanhamento dos atendimentos do WhatsApp (contrato 231): transforma os eventos da conversa que o serviço conhece
// (chegou, respondeu, propôs, passou, falhou, cancelou, barrou, pulou, saiu, ligou) em registros `Atendimento`, gravados
// pelo registro do contrato 228. Um atendimento é a sequência de mensagens do contato numa conversa: o `id` é o da
// primeira, e atualizar é gravar de novo com o mesmo `id`. A sequência que espera resposta ("esperando") fica só na
// memória e some ao reiniciar. Nenhum texto de mensagem entra aqui: só id, hora e quem mandou; o único texto livre é o
// `tema` e o `detalhe` de uma linha. Nenhum método lança nem rejeita: erro do registro é engolido e vai para o `log`,
// para que nada daqui mude o que o agente responde. Fila serial por conversa: as gravações saem na ordem das chamadas.
// Sem Electron e sem `service.ts`.
import {
  ATENDIMENTO_MOTIVOS,
  ATENDIMENTO_REASON_MAX,
  ATENDIMENTO_SEM_RESPOSTA,
  ATENDIMENTO_TEMA_MAX,
  type Atendimento,
  type AtendimentoMotivo,
  type AtendimentoSemResposta,
} from '../../../shared/atendimento'
import { atendimentoRegistroSchema } from '../../../shared/atendimento-schema'
import type { AtendimentosRegistro } from './registro'

/** Mensagem do contato: só o id e a hora (ms). */
export interface AcompanhamentoMensagem {
  id: string
  at: number
}

export interface Acompanhamento {
  /** Mensagem do contato aceita para resposta: abre a sequência da conversa ou soma nela. Não grava. */
  chegou(chatId: string, agentId: string, m: AcompanhamentoMensagem): void
  /** A sequência que espera resposta na conversa (desde a primeira mensagem, ISO). */
  aguardando(chatId: string): { desde: string; mensagens: number } | undefined
  /** Saiu a primeira parte da resposta. */
  respondeu(chatId: string, o?: { tema?: string }): Promise<void>
  /** A resposta foi interrompida depois da primeira parte. */
  cortou(chatId: string, por: 'dono' | 'contato'): Promise<void>
  propos(chatId: string, o?: { tema?: string }): Promise<void>
  propostaEnviada(chatId: string): Promise<void>
  propostaDescartada(chatId: string): Promise<void>
  passou(chatId: string, o: { detalhe: string; tema?: string }): Promise<void>
  falhou(chatId: string, o: { detalhe: string }): Promise<void>
  /** Nenhuma parte da resposta saiu. */
  cancelou(chatId: string, por?: 'dono' | 'contato'): Promise<void>
  barrou(chatId: string, o: { motivo: 'limite' | 'fora-do-horario'; limite?: AtendimentoMotivo }): Promise<void>
  /** Mensagem do contato que não vai ter resposta; agrupa com o "não respondeu" aberto do mesmo motivo. */
  pulou(chatId: string, agentId: string, m: AcompanhamentoMensagem, o: { motivo: AtendimentoSemResposta; ate?: string; limite?: AtendimentoMotivo }): Promise<void>
  /** Mensagem do dono saiu na conversa (ms): encerra os abertos. */
  saiu(chatId: string, at: number): Promise<void>
  /** O atendimento foi ligado: as mensagens do contato sem resposta no fim da conversa viram um "não respondeu". */
  ligou(chatId: string, agentId: string, ultimas: readonly { id: string; at: number; fromMe: boolean }[]): Promise<void>
}

export interface AcompanhamentoOptions {
  registro: Pick<AtendimentosRegistro, 'gravar' | 'obter' | 'abertos'>
  now?: () => number
  log?: (message: string) => void
}

/** Até onde `ligou` olha para trás. */
const ANTES_DE_LIGAR_MAX_MS = 7 * 24 * 60 * 60 * 1000

/** A sequência de mensagens do contato que espera resposta. */
interface Sequencia {
  id: string
  agentId: string
  at: number
  mensagens: number
}

const iso = (ms: number): string => new Date(ms).toISOString()

/** Número que vira uma data válida. */
const instanteValido = (ms: unknown): ms is number => typeof ms === 'number' && !Number.isNaN(new Date(ms).getTime())

const textoValido = (texto: unknown): texto is string => typeof texto === 'string' && texto !== ''

const mensagemValida = (m: unknown): m is AcompanhamentoMensagem =>
  typeof m === 'object' && m !== null && textoValido((m as { id?: unknown }).id) && instanteValido((m as { at?: unknown }).at)

const umDe = <T extends string>(valores: readonly T[], valor: unknown): valor is T => typeof valor === 'string' && (valores as readonly string[]).includes(valor)

/** As chaves opcionais do pedido que chegaram válidas; o resto fica de fora. */
const comLimite = (limite: unknown): { limite?: AtendimentoMotivo } => (umDe(ATENDIMENTO_MOTIVOS, limite) ? { limite } : {})
const comAte = (ate: unknown): { ate?: string } => (typeof ate === 'string' && !Number.isNaN(Date.parse(ate)) ? { ate } : {})
const lado = (por: unknown): 'dono' | 'contato' | undefined => (por === 'dono' || por === 'contato' ? por : undefined)

/**
 * Numa linha (caractere de controle vira espaço), espaços juntos, pontas aparadas e corte em `max` (sem partir um par
 * substituto); vazio vira `undefined`.
 */
export function textoCurto(texto: unknown, max: number): string | undefined {
  if (typeof texto !== 'string') return undefined
  const linha = [...texto]
    .map((char) => (char.charCodeAt(0) < 0x20 || char.charCodeAt(0) === 0x7f ? ' ' : char))
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
  let cortado = linha.slice(0, max)
  const ultimo = cortado.charCodeAt(cortado.length - 1)
  if (cortado.length < linha.length && ultimo >= 0xd800 && ultimo <= 0xdbff) cortado = cortado.slice(0, -1)
  cortado = cortado.trimEnd()
  return cortado === '' ? undefined : cortado
}

const comTema = (tema: unknown): { tema?: string } => {
  const limpo = textoCurto(tema, ATENDIMENTO_TEMA_MAX)
  return limpo === undefined ? {} : { tema: limpo }
}

const comDetalhe = (detalhe: unknown): { detalhe?: string } => {
  const limpo = textoCurto(detalhe, ATENDIMENTO_REASON_MAX)
  return limpo === undefined ? {} : { detalhe: limpo }
}

export function createAcompanhamento({ registro, now = Date.now, log = () => undefined }: AcompanhamentoOptions): Acompanhamento {
  /** A sequência esperando resposta, por conversa. */
  const sequencias = new Map<string, Sequencia>()
  /** Ids de mensagem já vistos neste processo (`chegou` e `pulou`). */
  const vistas = new Set<string>()
  /** A última resposta gravada da conversa, para `cortou`. */
  const respostas = new Map<string, Atendimento>()
  /** A proposta da conversa à espera da decisão do dono. */
  const propostas = new Map<string, Atendimento>()
  /**
   * O "não respondeu" que o próximo pulo pode somar, por conversa: o `id`, `null` quando a corrida de pulos foi quebrada
   * (chegou mensagem aceita ou saiu resposta) e ausente quando este processo ainda não sabe (lê `registro.abertos`). Lido e
   * escrito só dentro da fila da conversa.
   */
  const ultimoPulo = new Map<string, string | null>()
  const filas = new Map<string, Promise<void>>()

  const avisar = (message: string): void => {
    try {
      log(message)
    } catch {
      // O log nunca derruba o acompanhamento.
    }
  }

  /** Agora; relógio injetado que lança ou não dá data válida cai no do sistema (avisado uma vez). */
  let relogioAvisado = false
  const agora = (): number => {
    try {
      const ms = now()
      if (instanteValido(ms)) return ms
    } catch {
      // Cai no relógio do sistema abaixo.
    }
    if (!relogioAvisado) {
      relogioAvisado = true
      avisar('[atendimento] relógio do acompanhamento inválido; usando o do sistema')
    }
    return Date.now()
  }

  /** Põe a tarefa na fila da conversa; a promessa devolvida nunca rejeita. */
  const enfileirar = (chatId: string, tarefa: () => Promise<void> | void): Promise<void> => {
    const anterior = filas.get(chatId) ?? Promise.resolve()
    const run = anterior.then(async () => {
      try {
        await tarefa()
      } catch {
        avisar('[atendimento] não deu para atualizar o registro dos atendimentos')
      }
    })
    filas.set(chatId, run)
    void run.then(() => {
      if (filas.get(chatId) === run) filas.delete(chatId)
    })
    return run
  }

  /** Grava só o que passa no esquema do registro; o resto fica no `log`. */
  const gravar = async (atendimento: Atendimento): Promise<void> => {
    if (!atendimentoRegistroSchema.safeParse(atendimento).success) {
      avisar('[atendimento] atendimento fora do esquema; não gravado')
      return
    }
    let ok: boolean
    try {
      ok = await registro.gravar(atendimento)
    } catch {
      avisar('[atendimento] não deu para gravar o atendimento')
      return
    }
    if (!ok) avisar('[atendimento] atendimento recusado pelo esquema do registro')
  }

  /** A versão mais recente no registro, ou a da memória se o registro não a tem (ou falhou). */
  const atual = async (atendimento: Atendimento): Promise<Atendimento> => {
    try {
      return (await registro.obter(atendimento.id)) ?? atendimento
    } catch {
      return atendimento
    }
  }

  /** Encerra os abertos da conversa (menos `exceto`) com `encerradoEm`. */
  const encerrar = async (chatId: string, encerradoEm: string, exceto?: string): Promise<void> => {
    const abertos = await registro.abertos(chatId)
    for (const aberto of abertos) {
      if (aberto.id === exceto || aberto.chatId !== chatId) continue
      await gravar({ ...aberto, encerradoEm, registradoEm: iso(agora()) })
    }
  }

  /** Tira a sequência que espera resposta; quem chama decide o desfecho. */
  const fechar = (chatId: string): Sequencia | undefined => {
    const sequencia = sequencias.get(chatId)
    sequencias.delete(chatId)
    return sequencia
  }

  /** O atendimento da sequência com o desfecho; `registradoEm` = agora. */
  const daSequencia = (chatId: string, sequencia: Sequencia, quando: number, resto: Pick<Atendimento, 'desfecho'> & Partial<Atendimento>): Atendimento => ({
    id: sequencia.id,
    chatId,
    agentId: sequencia.agentId,
    chegouEm: iso(sequencia.at),
    mensagens: sequencia.mensagens,
    registradoEm: iso(quando),
    ...resto,
  })

  /** Desfecho sem resposta que chegou ao contato: grava e nada mais. */
  const desfecho = (chatId: string, resto: Pick<Atendimento, 'desfecho'> & Partial<Atendimento>): Promise<void> => {
    const sequencia = fechar(chatId)
    if (!sequencia) return Promise.resolve()
    const quando = agora()
    return enfileirar(chatId, () => gravar(daSequencia(chatId, sequencia, quando, resto)))
  }

  const pedidoInvalido = (): Promise<void> => {
    avisar('[atendimento] evento do acompanhamento com argumento inválido; ignorado')
    return Promise.resolve()
  }

  const metodos: Acompanhamento = {
    chegou(chatId, agentId, m) {
      if (!textoValido(chatId) || !textoValido(agentId) || !mensagemValida(m)) {
        void pedidoInvalido()
        return
      }
      if (vistas.has(m.id)) return
      vistas.add(m.id)
      const sequencia = sequencias.get(chatId)
      if (sequencia) sequencia.mensagens += 1
      else sequencias.set(chatId, { id: m.id, agentId, at: m.at, mensagens: 1 })
      // Mensagem aceita para resposta quebra a corrida de pulos.
      void enfileirar(chatId, () => {
        ultimoPulo.set(chatId, null)
      })
    },

    aguardando(chatId) {
      const sequencia = sequencias.get(chatId)
      return sequencia ? { desde: iso(sequencia.at), mensagens: sequencia.mensagens } : undefined
    },

    respondeu(chatId, o) {
      const sequencia = fechar(chatId)
      if (!sequencia) return Promise.resolve()
      const quando = agora()
      return enfileirar(chatId, async () => {
        const resposta = daSequencia(chatId, sequencia, quando, { desfecho: 'respondeu', respondidoEm: iso(quando), ...comTema(o?.tema) })
        respostas.set(chatId, resposta)
        ultimoPulo.set(chatId, null)
        await gravar(resposta)
        await encerrar(chatId, iso(quando), resposta.id)
      })
    },

    cortou(chatId, por) {
      const cortado = lado(por)
      if (cortado === undefined) return pedidoInvalido()
      return enfileirar(chatId, async () => {
        const resposta = respostas.get(chatId)
        if (!resposta) return
        const cortada: Atendimento = { ...(await atual(resposta)), cortado, registradoEm: iso(agora()) }
        respostas.set(chatId, cortada)
        await gravar(cortada)
      })
    },

    propos(chatId, o) {
      const sequencia = fechar(chatId)
      if (!sequencia) return Promise.resolve()
      const quando = agora()
      return enfileirar(chatId, async () => {
        const proposta = daSequencia(chatId, sequencia, quando, { desfecho: 'propos', ...comTema(o?.tema) })
        propostas.set(chatId, proposta)
        await gravar(proposta)
      })
    },

    propostaEnviada(chatId) {
      const ms = agora()
      return enfileirar(chatId, async () => {
        const quando = iso(ms)
        const proposta = propostas.get(chatId)
        if (!proposta) return
        propostas.delete(chatId)
        ultimoPulo.set(chatId, null)
        await gravar({ ...(await atual(proposta)), proposta: 'enviada', respondidoEm: quando, registradoEm: quando })
        await encerrar(chatId, quando, proposta.id)
      })
    },

    propostaDescartada(chatId) {
      return enfileirar(chatId, async () => {
        const proposta = propostas.get(chatId)
        if (!proposta) return
        propostas.delete(chatId)
        await gravar({ ...(await atual(proposta)), proposta: 'descartada', registradoEm: iso(agora()) })
      })
    },

    passou: (chatId, o) => desfecho(chatId, { desfecho: 'passou', ...comDetalhe(o?.detalhe), ...comTema(o?.tema) }),

    falhou: (chatId, o) => desfecho(chatId, { desfecho: 'falhou', ...comDetalhe(o?.detalhe) }),

    cancelou(chatId, por) {
      const cortado = lado(por)
      return desfecho(chatId, { desfecho: 'cancelou', ...(cortado === undefined ? {} : { cortado }) })
    },

    barrou(chatId, o) {
      const motivo = o?.motivo
      if (motivo !== 'limite' && motivo !== 'fora-do-horario') return pedidoInvalido()
      const sequencia = fechar(chatId)
      if (!sequencia) return Promise.resolve()
      const quando = agora()
      return enfileirar(chatId, async () => {
        const barrado = daSequencia(chatId, sequencia, quando, {
          desfecho: 'nao-respondeu',
          semResposta: motivo,
          ...comLimite(o.limite),
        })
        ultimoPulo.set(chatId, barrado.id)
        await gravar(barrado)
      })
    },

    pulou(chatId, agentId, m, o) {
      if (!textoValido(chatId) || !textoValido(agentId) || !mensagemValida(m) || !umDe(ATENDIMENTO_SEM_RESPOSTA, o?.motivo)) return pedidoInvalido()
      if (vistas.has(m.id)) return Promise.resolve()
      vistas.add(m.id)
      return enfileirar(chatId, async () => {
        if (await registro.obter(m.id)) return
        const conhecido = ultimoPulo.get(chatId)
        let aberto: Atendimento | undefined
        if (conhecido !== null) {
          const candidatos = (await registro.abertos(chatId)).filter(
            (candidato) =>
              candidato.desfecho === 'nao-respondeu' &&
              candidato.semResposta === o.motivo &&
              candidato.agentId === agentId &&
              (conhecido === undefined || candidato.id === conhecido),
          )
          aberto = candidatos.sort((a, b) => Date.parse(b.chegouEm) - Date.parse(a.chegouEm))[0]
        }
        const extra = { ...comAte(o.ate), ...comLimite(o.limite) }
        const atendimento: Atendimento = aberto
          ? { ...aberto, mensagens: aberto.mensagens + 1, ...extra, registradoEm: iso(agora()) }
          : {
              id: m.id,
              chatId,
              agentId,
              desfecho: 'nao-respondeu',
              semResposta: o.motivo,
              chegouEm: iso(m.at),
              mensagens: 1,
              registradoEm: iso(agora()),
              ...extra,
            }
        ultimoPulo.set(chatId, atendimento.id)
        await gravar(atendimento)
      })
    },

    saiu(chatId, at) {
      if (!instanteValido(at)) return pedidoInvalido()
      return enfileirar(chatId, async () => {
        ultimoPulo.set(chatId, null)
        await encerrar(chatId, iso(at))
      })
    },

    ligou(chatId, agentId, ultimas) {
      if (!textoValido(chatId) || !textoValido(agentId) || !Array.isArray(ultimas)) return pedidoInvalido()
      // Item malformado fica de fora da conta.
      const lista = ultimas.filter((mensagem) => mensagemValida(mensagem as unknown) && typeof (mensagem as { fromMe?: unknown }).fromMe === 'boolean')
      return enfileirar(chatId, async () => {
        const ultimaMinha = lista.findLastIndex((mensagem) => mensagem.fromMe)
        const desde = agora() - ANTES_DE_LIGAR_MAX_MS
        const candidatas = lista.slice(ultimaMinha + 1).filter((mensagem) => !mensagem.fromMe && mensagem.at >= desde)
        // CA20: a primeira que já pertence a um atendimento (vista neste processo ou no registro) encerra a lista; ela e
        // as seguintes ficam de fora, para nada contar duas vezes.
        const semResposta: typeof candidatas = []
        for (const mensagem of candidatas) {
          if (vistas.has(mensagem.id) || (await registro.obter(mensagem.id))) break
          semResposta.push(mensagem)
        }
        const primeira = semResposta[0]
        if (!primeira) return
        ultimoPulo.set(chatId, primeira.id)
        await gravar({
          id: primeira.id,
          chatId,
          agentId,
          desfecho: 'nao-respondeu',
          semResposta: 'antes-de-ligar',
          chegouEm: iso(primeira.at),
          mensagens: semResposta.length,
          registradoEm: iso(agora()),
        })
      })
    },
  }

  // CA19: proteção única em volta de cada método público. Nenhum lança, nem de forma síncrona, e nenhuma promessa
  // rejeita: o serviço chama daqui de dentro do caminho em que o agente responde.
  const falha = (): void => avisar('[atendimento] falha no acompanhamento dos atendimentos; ignorada')
  const protegido =
    <A extends unknown[]>(metodo: (...args: A) => Promise<void>) =>
    (...args: A): Promise<void> => {
      try {
        return metodo(...args).catch(falha)
      } catch {
        falha()
        return Promise.resolve()
      }
    }

  return {
    chegou(...args) {
      try {
        metodos.chegou(...args)
      } catch {
        falha()
      }
    },
    aguardando(...args) {
      try {
        return metodos.aguardando(...args)
      } catch {
        falha()
        return undefined
      }
    },
    respondeu: protegido(metodos.respondeu),
    cortou: protegido(metodos.cortou),
    propos: protegido(metodos.propos),
    propostaEnviada: protegido(metodos.propostaEnviada),
    propostaDescartada: protegido(metodos.propostaDescartada),
    passou: protegido(metodos.passou),
    falhou: protegido(metodos.falhou),
    cancelou: protegido(metodos.cancelou),
    barrou: protegido(metodos.barrou),
    pulou: protegido(metodos.pulou),
    saiu: protegido(metodos.saiu),
    ligou: protegido(metodos.ligou),
  }
}
