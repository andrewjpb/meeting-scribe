// Contrato 234: a seção "Atendimentos desta conversa" do painel Atendimento (quadros 01 a 04 do desenho aprovado em
// `docs/specs/atendimento-historico-detalhado/mockups/`). Faz o próprio pedido a `scribe:atendimentos-list` com o
// `chatId` da conversa (não usa os filtros da aba das Automações), relido a cada aviso do serviço sobre ela e a cada
// mensagem minha nela. Clicar num atendimento leva a conversa, já aberta, até a mensagem (`irParaMensagem`, contrato
// 230). As decisões que um teste sem DOM não alcança (o pedido, a escuta, o clique) ficam em funções puras exportadas.
import { ChevronRight, TriangleAlert } from 'lucide-react'
import { Fragment, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { ATENDIMENTOS_LIST_MAX, type AtendimentoBinding, type AtendimentoListado, type AtendimentosListRequest, type AtendimentosPeriodo, type AtendimentosTotais } from '@shared/atendimento'
import { esperaDe, textoMensagens, textoMotivo } from '@shared/atendimento-texto'
import type { ScribeApi } from '@shared/ipc'
import { Icon } from '../../design/Icon'
import { Note, NOTE_ACTION_CLASS } from '../../design/Note'
import { Segmented } from '../../design/Segmented'
import { irParaMensagem } from '../whatsapp/whatsappStore'
import { useAtendimentoNow } from './AtendimentoBadge'
import { Desfecho, Espera, Totais } from './AtendimentoPartes'
import { logWhen } from './format'
import { untilLabel } from './status'

export const ATENDIMENTOS_PERIODO_OPCOES: readonly { value: AtendimentosPeriodo; label: string }[] = [
  { value: 'hoje', label: 'Hoje' },
  { value: '7d', label: '7 dias' },
  { value: '30d', label: '30 dias' },
]
export const ATENDIMENTOS_PERIODO_INICIAL: AtendimentosPeriodo = '7d'
/** Quantos atendimentos aparecem antes do "Mostrar mais". */
export const ATENDIMENTOS_VISIVEIS = 4
export const ATENDIMENTOS_FALHA = 'Não foi possível ler os atendimentos.'
export const ATENDIMENTO_ANTIGO_TEXTO = 'Registro de antes da atualização, sem espera e sem tema.'

const pad = (value: number): string => String(value).padStart(2, '0')

/** A dica do interruptor "Atender esta conversa": só com o vínculo salvo ligado e com a data de ligação válida. */
export function textoAtendendoDesde(binding: Pick<AtendimentoBinding, 'enabled' | 'ligadoEm'> | undefined): string | null {
  if (!binding?.enabled || !binding.ligadoEm) return null
  const data = new Date(binding.ligadoEm)
  if (Number.isNaN(data.getTime())) return null
  return `Atendendo desde ${pad(data.getDate())}/${pad(data.getMonth() + 1)} às ${pad(data.getHours())}:${pad(data.getMinutes())}. Mensagens anteriores não são respondidas.`
}

/** O nome que a frase de vazio usa: o primeiro nome da conversa; sem nome (só o número), "esta pessoa". */
export function nomeDoVazio(nome: string): string {
  const primeiro = nome.trim().split(/\s+/)[0] ?? ''
  return primeiro === '' || /^\+?\d+$/.test(primeiro) ? 'esta pessoa' : primeiro
}

/** Adendo 2, CA8a: a conversa nunca teve atendimento (quadro 03 do desenho, com o nome da conversa no lugar de "Elisa"). */
export const textoVazio = (nome: string): string => `Nenhum atendimento ainda. Cada mensagem que ${nomeDoVazio(nome)} mandar aparece aqui, com o que o agente fez e quanto esperou.`

/** Adendo 2, CA8b: houve atendimento, mas nenhum no período escolhido. */
export const ATENDIMENTOS_VAZIO_PERIODO = 'Nenhum atendimento neste período.'

export const pedidoDaConversa = (chatId: string, periodo: AtendimentosPeriodo): AtendimentosListRequest => ({ chatId, periodo, limit: ATENDIMENTOS_LIST_MAX })
/** Adendo 2: o segundo pedido, feito só quando o período veio vazio, para saber se a conversa já teve algum atendimento. */
export const pedidoDeAlgumAtendimento = (chatId: string): AtendimentosListRequest => ({ chatId, periodo: 'tudo', limit: 1 })

/**
 * O que a seção sabe da última resposta, com a conversa e o período a que ela pertence. Lista vazia vem sempre com
 * `vazio`: `nunca` (a conversa não tem atendimento nenhum) ou `periodo` (tem, mas fora do período).
 */
export type LeituraDaConversa =
  | { chatId: string; periodo: AtendimentosPeriodo; ok: true; atendimentos: AtendimentoListado[]; totais: AtendimentosTotais; vazio?: 'nunca' | 'periodo' }
  | { chatId: string; periodo: AtendimentosPeriodo; ok: false }

/**
 * Pede a lista da conversa no período agora, de novo a cada `scribe:atendimento-changed` dela e a cada mensagem minha
 * nela. Só a resposta do pedido mais novo vale; depois de desligar (o retorno), nenhuma resposta é aplicada. Pedido
 * recusado pelo canal (app bloqueado): a seção fica como estava, como a lista das Automações. Adendo 2: período vazio
 * faz um segundo pedido (`pedidoDeAlgumAtendimento`) e só ele, com a mesma proteção e o mesmo erro, decide o vazio;
 * até ele voltar, nada é aplicado (a seção não pisca de um vazio para o outro).
 */
export function acompanharAtendimentosDaConversa(
  api: Pick<ScribeApi, 'invoke' | 'on'>,
  chatId: string,
  periodo: AtendimentosPeriodo,
  aplicar: (leitura: LeituraDaConversa) => void,
): () => void {
  let vivo = true
  let ultimo = 0
  const ler = (): void => {
    const pedido = ++ultimo
    void api.invoke('scribe:atendimentos-list', pedidoDaConversa(chatId, periodo)).then(
      (result) => {
        if (!vivo || pedido !== ultimo) return
        if (!result.ok) return aplicar({ chatId, periodo, ok: false })
        const atendimentos = Array.isArray(result.atendimentos) ? result.atendimentos : []
        if (atendimentos.length > 0) return aplicar({ chatId, periodo, ok: true, atendimentos, totais: result.totais })
        void api.invoke('scribe:atendimentos-list', pedidoDeAlgumAtendimento(chatId)).then(
          (algum) => {
            if (!vivo || pedido !== ultimo) return
            if (!algum.ok) return aplicar({ chatId, periodo, ok: false })
            const nunca = !Array.isArray(algum.atendimentos) || algum.atendimentos.length === 0
            aplicar({ chatId, periodo, ok: true, atendimentos: [], totais: result.totais, vazio: nunca ? 'nunca' : 'periodo' })
          },
          () => undefined,
        )
      },
      () => undefined,
    )
  }
  ler()
  const offChanged = api.on('scribe:atendimento-changed', (event) => {
    if (event.chatId === chatId) ler()
  })
  const offMessage = api.on('scribe:whatsapp-message', ({ message }) => {
    if (message.chatId === chatId && message.fromMe) ler()
  })
  return () => {
    vivo = false
    offChanged()
    offMessage()
  }
}

/** Os itens que aparecem e quantos ficam escondidos atrás do "Mostrar mais". */
export function itensVisiveis<T>(lista: readonly T[], aberta: boolean): { itens: readonly T[]; resto: number } {
  if (aberta || lista.length <= ATENDIMENTOS_VISIVEIS) return { itens: lista, resto: 0 }
  return { itens: lista.slice(0, ATENDIMENTOS_VISIVEIS), resto: lista.length - ATENDIMENTOS_VISIVEIS }
}

/** As linhas de um item: a segunda (tema, senão o motivo) e as partes de texto da terceira (a espera entra à parte). */
export function linhasDoItem(a: AtendimentoListado, agora: number, hora: (iso: string) => string): { segunda: string | null; tema: boolean; espera: boolean; partes: string[] } {
  if (a.antigo) return { segunda: null, tema: false, espera: false, partes: [] }
  const motivo = textoMotivo(a, hora)
  const tema = a.tema?.trim() ? a.tema : null
  const partes = [textoMensagens(a.mensagens), tema ? motivo : null].filter((parte): parte is string => Boolean(parte))
  return { segunda: tema ?? motivo, tema: tema !== null, espera: esperaDe(a, agora) !== null, partes }
}

/**
 * O clique num atendimento: marca o item como o atual e leva a conversa até a mensagem. Cada clique invalida o
 * anterior (a busca dele para e não realça), então nunca há dois realces.
 */
export function criarAbridor(chatId: string, aberta: () => boolean, marcar: (id: string) => void, ir: typeof irParaMensagem = irParaMensagem): (a: AtendimentoListado) => Promise<boolean> {
  let vez = 0
  return (a) => {
    if (!a.abrirEm) return Promise.resolve(false)
    const minha = ++vez
    marcar(a.id)
    return ir(chatId, a.abrirEm, () => aberta() && minha === vez)
  }
}

function Item({ atendimento, agora, atual, onAbrir }: { atendimento: AtendimentoListado; agora: number; atual: boolean; onAbrir: (a: AtendimentoListado) => void }) {
  const now = new Date(agora)
  const linhas = linhasDoItem(atendimento, agora, (iso) => untilLabel(iso, now))
  const terceira: ReactNode[] = [...(linhas.espera ? [<Espera key="espera" atendimento={atendimento} agora={agora} />] : []), ...linhas.partes]
  const botao = Boolean(atendimento.abrirEm)
  const corpo = (
    <>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-center justify-between gap-2">
          <Desfecho desfecho={atendimento.desfecho} />
          <span data-atendimento-quando className="text-12 whitespace-nowrap text-text-faint tabular">
            {logWhen(atendimento.chegouEm, now)}
          </span>
        </span>
        {atendimento.antigo ? (
          <span data-atendimento-antigo className="text-12 text-pretty text-text-faint">
            {ATENDIMENTO_ANTIGO_TEXTO}
          </span>
        ) : (
          linhas.segunda && (
            <span data-atendimento-segunda className="line-clamp-2 text-13 text-pretty text-text" {...(linhas.tema ? { title: linhas.segunda } : {})}>
              {linhas.segunda}
            </span>
          )
        )}
        {terceira.length > 0 && (
          <span data-atendimento-terceira className="text-12 text-pretty text-text-muted">
            {terceira.map((parte, indice) => (
              <Fragment key={indice}>
                {indice > 0 && ' · '}
                {parte}
              </Fragment>
            ))}
          </span>
        )}
      </span>
      {botao && <Icon icon={ChevronRight} size={14} className={`shrink-0 group-hover:text-accent ${atual ? 'text-accent' : 'text-text-faint'}`} />}
    </>
  )
  return (
    <li
      data-atendimento-item={atendimento.desfecho}
      {...(atual ? { 'data-atendimento-item-atual': '' } : {})}
      className={`-mx-2 border-b last:border-b-transparent ${atual ? 'border-b-transparent' : 'border-line has-[button:hover]:border-b-transparent'}`}
    >
      {botao ? (
        <button
          type="button"
          data-action="atendimentos-abrir"
          title="Abrir na conversa"
          onClick={() => onAbrir(atendimento)}
          className={`group no-drag flex w-full items-center gap-2 rounded-[var(--radius-control)] p-2 text-left transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out)] hover:bg-bg-sunken ${atual ? 'bg-bg-sunken' : ''}`}
        >
          {corpo}
        </button>
      ) : (
        <div className="flex items-center gap-2 p-2">{corpo}</div>
      )}
    </li>
  )
}

export interface AtendimentosDaConversaVistaProps {
  /** O nome da conversa, para a frase de vazio. */
  nome: string
  periodo: AtendimentosPeriodo
  onPeriodo: (periodo: AtendimentosPeriodo) => void
  /** `null`: a primeira resposta deste período ainda não chegou. */
  leitura: LeituraDaConversa | null
  agora: number
  aberta: boolean
  onAlternar: () => void
  /** O id do último atendimento clicado. */
  atual: string | null
  onAbrir: (a: AtendimentoListado) => void
}

/** A seção desenhada a partir do que já foi lido (sem efeito nenhum). */
export function AtendimentosDaConversaVista({ nome, periodo, onPeriodo, leitura, agora, aberta, onAlternar, atual, onAbrir }: AtendimentosDaConversaVistaProps) {
  const tituloId = useId()
  const lista = leitura?.ok ? leitura.atendimentos : []
  const { itens, resto } = itensVisiveis(lista, aberta)
  const nunca = leitura?.ok === true && lista.length === 0 && leitura.vazio === 'nunca'
  return (
    <section data-atendimentos-conversa aria-labelledby={tituloId} aria-busy={leitura === null || undefined} className="flex flex-col gap-2 border-t border-line pt-3 text-13">
      <h3 id={tituloId} className="text-14 leading-5 font-bold text-title">
        Atendimentos desta conversa
      </h3>
      {/* Adendo 2, CA8a: a conversa que nunca teve atendimento fica como o quadro 03, só o título e a frase. */}
      {!nunca && (
        <div className="flex">
          <Segmented value={periodo} options={ATENDIMENTOS_PERIODO_OPCOES} labelledBy={tituloId} dataName="atendimentos-periodo" onChange={onPeriodo} />
        </div>
      )}
      {leitura === null ? null : !leitura.ok ? (
        <Note id="atendimentos-conversa-erro" icon={TriangleAlert} role="alert" layout="stacked">
          {ATENDIMENTOS_FALHA}
        </Note>
      ) : lista.length === 0 ? (
        <p data-atendimentos-vazio={nunca ? 'nunca' : 'periodo'} className="text-13 text-pretty text-text-muted">
          {nunca ? textoVazio(nome) : ATENDIMENTOS_VAZIO_PERIODO}
        </p>
      ) : (
        <>
          <Totais totais={leitura.totais} />
          <ul data-atendimentos-lista className="flex flex-col">
            {itens.map((atendimento) => (
              <Item key={atendimento.id} atendimento={atendimento} agora={agora} atual={atual === atendimento.id} onAbrir={onAbrir} />
            ))}
          </ul>
          {(resto > 0 || (aberta && lista.length > ATENDIMENTOS_VISIVEIS)) && (
            <button type="button" data-action="atendimentos-mais" aria-expanded={aberta} onClick={onAlternar} className={`${NOTE_ACTION_CLASS} mt-1 self-start text-12`}>
              {aberta ? 'Mostrar menos' : `Mostrar mais ${resto}`}
            </button>
          )}
        </>
      )}
    </section>
  )
}

/** A seção com o pedido, a escuta e o clique. Montada por conversa (o formulário do painel tem `key` da conversa). */
export function AtendimentosDaConversa({ chatId, nome }: { chatId: string; nome: string }) {
  const agora = useAtendimentoNow()
  const [periodo, setPeriodo] = useState<AtendimentosPeriodo>(ATENDIMENTOS_PERIODO_INICIAL)
  const [leitura, setLeitura] = useState<LeituraDaConversa | null>(null)
  const [aberta, setAberta] = useState(false)
  const [atual, setAtual] = useState<string | null>(null)
  // O mesmo critério do `Conversation`: a busca da mensagem vale enquanto esta seção (desta conversa) está montada.
  const montada = useRef(true)
  useEffect(() => {
    montada.current = true
    return () => {
      montada.current = false
    }
  }, [])
  // Criado no primeiro clique (no evento, não na renderização): um só por montagem, para cada clique invalidar o anterior.
  const abridor = useRef<ReturnType<typeof criarAbridor> | null>(null)
  const abrir = (a: AtendimentoListado): void => {
    abridor.current ??= criarAbridor(chatId, () => montada.current, setAtual)
    void abridor.current(a)
  }

  useEffect(() => acompanharAtendimentosDaConversa(window.__scribeApi, chatId, periodo, setLeitura), [chatId, periodo])

  // A resposta de outro período (o pedido novo ainda não voltou) não aparece: a seção espera a deste.
  const vigente = leitura && leitura.chatId === chatId && leitura.periodo === periodo ? leitura : null
  return (
    <AtendimentosDaConversaVista
      nome={nome}
      periodo={periodo}
      onPeriodo={setPeriodo}
      leitura={vigente}
      agora={agora}
      aberta={aberta}
      onAlternar={() => setAberta((valor) => !valor)}
      atual={atual}
      onAbrir={abrir}
    />
  )
}
