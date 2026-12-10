// Cartão de agente das listas ao vivo (contrato 212, quadros 01, 02 e 09 de `agentes-personagem`): o personagem em 64 px
// com a pose do estado, o nome, o papel numa linha, o estado em texto (quadrado de 8 e o rótulo nas cores do D5), a
// última atividade, a linha "Hoje", a linha de meta e as ações. Sem a visão (os fatos ainda não chegaram), o estado e o
// "Hoje" não aparecem. O tema escuro só troca os tokens. Só mostra o que a visão devolve: nenhum texto de mensagem.
import type { ReactNode } from 'react'
import type { EstadoAoVivo, VisaoAoVivo } from '@shared/agentes-ao-vivo'
import type { CharacterId } from '@shared/personagens'
import { AgentAvatar, type AvatarFallback } from './AgentAvatar'

/** O fim da falha das Automações, que vira o link para a aba Execuções. */
const VER_EM_EXECUCOES = ' · Ver em Execuções'

/** Quadrado e rótulo de cada estado (D5). "Chamando" é --rec nas Automações e --accent no atendimento. */
function cores(estado: EstadoAoVivo, tipo: AvatarFallback['kind']): { quadrado: string; rotulo: string } {
  if (estado === 'trabalhando' || (estado === 'chamando' && tipo === 'atendimento')) return { quadrado: 'bg-accent', rotulo: 'text-accent' }
  if (estado === 'chamando') return { quadrado: 'bg-rec', rotulo: 'text-rec' }
  if (estado === 'ligado') return { quadrado: 'bg-live', rotulo: 'text-title' }
  return { quadrado: 'bg-text-faint', rotulo: 'text-text-muted' }
}

export function CartaoAgente({
  avatar,
  nome,
  linha,
  visao,
  meta,
  acoes,
  aviso,
  onVerExecucoes,
  dataAttrs,
}: {
  avatar: { character?: CharacterId | null | undefined; fallback: AvatarFallback }
  nome: string
  /** O papel: a descrição (Automações) ou a primeira linha das regras (atendimento). */
  linha: string
  visao: VisaoAoVivo | null
  /** Os itens da linha de meta, já como elementos; o cartão põe o "·" entre eles. */
  meta: readonly ReactNode[]
  acoes: ReactNode
  /** Aviso do cartão (exclusão recusada, falha ao duplicar), acima das ações. */
  aviso?: ReactNode
  onVerExecucoes?: (() => void) | undefined
  dataAttrs: Readonly<Record<`data-${string}`, string>>
}) {
  const cor = visao ? cores(visao.estado, avatar.fallback.kind) : null
  const falhou = visao?.ultima.endsWith(VER_EM_EXECUCOES) ?? false
  return (
    <li {...dataAttrs} className="flex flex-col gap-2 rounded-[var(--radius-panel)] border border-line-strong bg-bg-raised p-3">
      <div className="flex items-start gap-3">
        {/* A1: a imagem antiga não fica um instante depois da troca de personagem. */}
        <AgentAvatar key={avatar.character ?? 'sem'} size={64} character={avatar.character} pose={visao?.pose ?? 'padrao'} fallback={avatar.fallback} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h3 className="truncate text-15 font-semibold text-title">{nome}</h3>
          {linha && <p className="truncate text-13 text-text-muted">{linha}</p>}
          {visao && cor && (
            <div data-agente-estado={visao.estado} className="flex min-w-0 items-center gap-1.5 text-13">
              <span aria-hidden="true" className={`size-2 shrink-0 ${cor.quadrado}`} />
              <span className={`shrink-0 font-semibold ${cor.rotulo}`}>{visao.rotulo}</span>
              {visao.detalhe && <span className="truncate text-text-muted">{`· ${visao.detalhe}`}</span>}
            </div>
          )}
          {visao && (
            // Sem `overflow-hidden` aqui: ele cortaria o contorno do foco do link (`:focus-visible` do base.css). Só o texto
            // corta com reticências.
            <div data-agente-ultima className="flex min-w-0 items-baseline text-12 text-text-faint">
              {falhou ? (
                <>
                  <span className="truncate">{`${visao.ultima.slice(0, -VER_EM_EXECUCOES.length)} ·`}</span>
                  <button type="button" data-action="agente-ver-execucoes" onClick={onVerExecucoes} className="no-drag ml-1 shrink-0 rounded-[var(--radius-control)] whitespace-nowrap hover:text-title hover:underline">
                    Ver em Execuções
                  </button>
                </>
              ) : (
                <span className="truncate">{visao.ultima}</span>
              )}
            </div>
          )}
        </div>
      </div>
      {visao && (
        <div data-agente-hoje className="flex flex-wrap items-baseline gap-x-3 border-t border-line pt-2">
          <span className="text-12 font-semibold text-title">Hoje</span>
          {visao.hoje.length === 0 ? (
            <span className="text-13 text-text-faint">nada ainda</span>
          ) : (
            visao.hoje.map((item) => (
              <span key={item.texto} className="flex items-baseline gap-1">
                <span className="text-13 font-semibold text-title tabular-nums">{item.n}</span>
                <span className="text-13 text-text-muted">{item.texto}</span>
              </span>
            ))
          )}
        </div>
      )}
      <p className="flex flex-wrap gap-x-2 text-12 text-text-faint">
        {meta.flatMap((item, index) => (index === 0 ? [item] : [<span key={`sep-${index}`} aria-hidden="true">·</span>, item]))}
      </p>
      {aviso}
      <div className="-ml-2 mt-auto flex flex-wrap items-center gap-1">{acoes}</div>
    </li>
  )
}
