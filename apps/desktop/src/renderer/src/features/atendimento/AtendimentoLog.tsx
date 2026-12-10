// Histórico do atendimento (contrato 142): o que os agentes fizeram em cada conversa, do mais recente para o mais
// antigo. Nenhum texto de mensagem: só quando, onde, quem, o desfecho e o motivo.
// Contrato 235 (quadros 05 a 09): uma linha por atendimento, com os filtros por pessoa, agente, desfecho e período, os
// totais do período e o clique que abre a conversa na mensagem. Larguras fixas (`table-fixed`): Tema e Detalhe dividem
// o resto e quebram em até 2 e 3 linhas; a tabela nunca passa da largura do conteúdo.
import { ChevronRight } from 'lucide-react'
import { useEffect, type KeyboardEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import type { AtendimentoDesfecho, AtendimentoListado, AtendimentosPeriodo } from '@shared/atendimento'
import { textoDetalhe } from '@shared/atendimento-texto'
import { Select } from '../../design/Field'
import { Icon } from '../../design/Icon'
import { Segmented } from '../../design/Segmented'
import { useWhatsApp } from '../whatsapp/whatsappStore'
import { useAtendimentoNow, useAtendimentoTicker } from './AtendimentoBadge'
import { Desfecho, Espera, Totais } from './AtendimentoPartes'
import { useAtendimento } from './atendimentoStore'
import { chatLabel, destinoDaLinha, logWhen, opcoesAgentes, opcoesDesfechos, opcoesPessoas, PERIODOS_DO_HISTORICO, teclaAbreALinha, temFiltro, textoCorte, vazioDoHistorico } from './format'
import { untilLabel } from './status'

/** O "Limpar filtros" da barra e do vazio: link em --accent. */
const LIMPAR_CLASS =
  'no-drag rounded-[var(--radius-control)] text-13 font-medium whitespace-nowrap text-accent underline decoration-1 underline-offset-3 transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out)] hover:text-title'

const limpar = (): void => void useAtendimento.getState().limparFiltros()

/** Com a aba montada: lê os atendimentos ao montar e a cada mudança no serviço; devolve o desligar. */
export function acompanharAtendimentos(): () => void {
  void useAtendimento.getState().loadAtendimentos()
  return window.__scribeApi.on('scribe:atendimento-changed', () => {
    void useAtendimento.getState().loadAtendimentos()
  })
}

export function AtendimentoLog() {
  const atendimentos = useAtendimento((state) => state.atendimentos)
  const total = useAtendimento((state) => state.atendimentosTotal)
  const totais = useAtendimento((state) => state.totais)
  const filtros = useAtendimento((state) => state.filtros)
  const agents = useAtendimento((state) => state.state?.agents)
  const bindings = useAtendimento((state) => state.state?.bindings)
  const chats = useWhatsApp((state) => state.chats) ?? []
  const now = useAtendimentoNow()
  useAtendimentoTicker()

  useEffect(acompanharAtendimentos, [])

  const agentName = new Map((agents ?? []).map((agent) => [agent.id, agent.name]))
  const pessoas = opcoesPessoas(
    { vinculos: (bindings ?? []).map((binding) => binding.chatId), atendimentos: atendimentos.map((a) => a.chatId), filtrada: filtros.chatId },
    chats,
  )
  const vazio = vazioDoHistorico(atendimentos.length, filtros)
  const corte = textoCorte(atendimentos.length, total)
  const agora = new Date(now)
  const hora = (iso: string): string => untilLabel(iso, agora)

  return (
    <section aria-label="Histórico" data-atendimento-log className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-14 leading-5 font-semibold text-title">Histórico</h3>
        <p className="text-12 text-text-muted">Uma linha por atendimento. Clique para abrir na conversa.</p>
      </div>
      <div data-atendimento-log-filtros className="flex flex-wrap items-center gap-2">
        <Filtro nome="pessoa" rotulo="Pessoa" ativo={filtros.chatId !== undefined}>
          <Select id="atendimento-log-pessoa" value={filtros.chatId ?? ''} options={pessoas} onChange={(value) => void useAtendimento.getState().setFiltros({ chatId: value || undefined })} />
        </Filtro>
        <Filtro nome="agente" rotulo="Agente" ativo={filtros.agentId !== undefined}>
          <Select id="atendimento-log-agente" value={filtros.agentId ?? ''} options={opcoesAgentes(agents ?? [])} onChange={(value) => void useAtendimento.getState().setFiltros({ agentId: value || undefined })} />
        </Filtro>
        <Filtro nome="desfecho" rotulo="Desfecho" ativo={filtros.desfecho !== undefined}>
          <Select
            id="atendimento-log-desfecho"
            value={filtros.desfecho ?? ''}
            options={opcoesDesfechos()}
            onChange={(value) => void useAtendimento.getState().setFiltros({ desfecho: (value || undefined) as AtendimentoDesfecho | undefined })}
          />
        </Filtro>
        <span id="atendimento-log-periodo" className="sr-only">
          Período
        </span>
        <Segmented<AtendimentosPeriodo>
          value={filtros.periodo}
          options={PERIODOS_DO_HISTORICO}
          onChange={(periodo) => void useAtendimento.getState().setFiltros({ periodo })}
          labelledBy="atendimento-log-periodo"
          dataName="atendimento-log-periodo"
        />
        {temFiltro(filtros) && (
          <button type="button" data-action="atendimento-log-limpar" onClick={limpar} className={`${LIMPAR_CLASS} ml-1`}>
            Limpar filtros
          </button>
        )}
      </div>
      {vazio === 'nenhum' ? (
        <p data-atendimento-log-empty="nenhum" className="text-13 text-text-muted">
          Nada aconteceu ainda.
        </p>
      ) : vazio === 'filtros' ? (
        <p data-atendimento-log-empty="filtros" className="text-13 leading-5 text-text-muted">
          Nenhum atendimento com estes filtros.{' '}
          <button type="button" data-action="atendimento-log-limpar" onClick={limpar} className={LIMPAR_CLASS}>
            Limpar filtros
          </button>
        </p>
      ) : (
        <>
          <Totais totais={totais} />
          <table data-atendimento-log-table className="w-full table-fixed border-collapse text-left">
            <colgroup>
              <col className="w-[104px]" />
              <col className="w-[120px]" />
              <col className="w-[72px]" />
              <col className="w-[148px]" />
              <col className="w-[84px]" />
              <col />
              <col />
              <col className="w-[22px]" />
            </colgroup>
            <thead>
              <tr className="label border-b border-line-strong">
                {['Quando', 'Pessoa', 'Agente', 'Desfecho', 'Espera', 'Tema', 'Detalhe'].map((titulo, index) => (
                  <th key={titulo} className={`truncate py-1.5 pr-3 font-medium ${index === 0 ? 'pl-2' : ''}`}>
                    {titulo}
                  </th>
                ))}
                <th className="py-1.5">
                  <span className="sr-only">Abrir</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {atendimentos.map((atendimento) => (
                <Linha
                  key={`${atendimento.id}-${atendimento.chatId}`}
                  atendimento={atendimento}
                  pessoa={chatLabel(atendimento.chatId, chats)}
                  agente={agentName.get(atendimento.agentId) ?? 'Excluído'}
                  quando={logWhen(atendimento.chegouEm, agora)}
                  detalhe={textoDetalhe(atendimento, hora)}
                  agora={now}
                />
              ))}
            </tbody>
          </table>
          {corte && (
            <p data-atendimento-log-corte className="text-12 text-text-muted">
              {corte}
            </p>
          )}
        </>
      )}
    </section>
  )
}

/** Um seletor dos filtros: 200 px, com a borda em --accent quando filtra. */
function Filtro({ nome, rotulo, ativo, children }: { nome: string; rotulo: string; ativo: boolean; children: ReactNode }) {
  return (
    <div
      data-atendimento-log-filtro={nome}
      {...(ativo ? { 'data-atendimento-log-filtro-ativo': '' } : {})}
      className={`flex [&>select]:w-[200px] [&>select]:min-w-0 ${ativo ? '[&>select]:border-accent' : ''}`}
    >
      <label htmlFor={`atendimento-log-${nome}`} className="sr-only">
        {rotulo}
      </label>
      {children}
    </div>
  )
}

function Linha({
  atendimento,
  pessoa,
  agente,
  quando,
  detalhe,
  agora,
}: {
  atendimento: AtendimentoListado
  pessoa: string
  agente: string
  quando: string
  detalhe: string
  agora: number
}) {
  // Na linha, e não na tabela: a aba sem atendimentos também renderiza fora de um roteador (testes dos cartões).
  const navigate = useNavigate()
  const destino = destinoDaLinha(atendimento)
  const onAbrir = (para: NonNullable<typeof destino>): void => void navigate(para.to, { state: para.state })
  const celula = 'py-1.5 pr-3 align-top'
  return (
    <tr
      data-atendimento-log-row={atendimento.desfecho}
      data-atendimento-log-chat={atendimento.chatId}
      {...(atendimento.semResposta ? { 'data-atendimento-log-motivo': atendimento.semResposta } : {})}
      {...(atendimento.antigo ? { 'data-atendimento-log-antigo': '' } : {})}
      {...(destino
        ? {
            'data-atendimento-log-abrir': atendimento.abrirEm,
            tabIndex: 0,
            title: 'Abrir na conversa',
            onClick: () => onAbrir(destino),
            onKeyDown: (event: KeyboardEvent) => {
              if (!teclaAbreALinha(event.key)) return
              event.preventDefault()
              onAbrir(destino)
            },
          }
        : {})}
      className={`group border-b border-line text-13 leading-5 ${destino ? 'cursor-pointer hover:bg-bg-sunken focus-visible:bg-bg-sunken focus-visible:outline-offset-[-2px]' : ''}`}
    >
      <td data-atendimento-log-cell="quando" className={`${celula} truncate pl-2 text-text-muted tabular`}>
        {quando}
      </td>
      <td data-atendimento-log-cell="pessoa" title={pessoa} className={`${celula} truncate text-text`}>
        {pessoa}
      </td>
      <td data-atendimento-log-cell="agente" title={agente} className={`${celula} truncate text-text-muted`}>
        {agente}
      </td>
      <td data-atendimento-log-cell="desfecho" className={`${celula} truncate`}>
        <Desfecho desfecho={atendimento.desfecho} />
      </td>
      <td data-atendimento-log-cell="espera" className={`${celula} truncate text-text-muted`}>
        <Espera atendimento={atendimento} agora={agora} curto />
      </td>
      <td data-atendimento-log-cell="tema" className={celula}>
        {atendimento.tema ? (
          <div title={atendimento.tema} className="line-clamp-2 text-text">
            {atendimento.tema}
          </div>
        ) : (
          <div className="text-text-faint">—</div>
        )}
      </td>
      <td data-atendimento-log-cell="detalhe" className={celula}>
        <div className={`line-clamp-3 ${atendimento.antigo ? 'text-text-faint' : 'text-text'}`}>{detalhe}</div>
      </td>
      <td className="py-1.5 align-top">
        {destino && <Icon icon={ChevronRight} size={14} className="mt-[3px] text-text-faint group-hover:text-accent group-focus-visible:text-accent" />}
      </td>
    </tr>
  )
}
