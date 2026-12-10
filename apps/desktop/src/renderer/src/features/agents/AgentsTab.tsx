// Aba "Agentes" (contrato 23, CA2): os agentes em cartões, com "Novo agente", "Duplicar", "Editar" e "Excluir"
// (confirma; recusado se um agendamento usa o agente, com a lista dos agendamentos). O formulário abre no lugar da lista.
// Contrato 212: cada agente num cartão ao vivo (`CartaoAgente`), com o personagem, o estado e o resumo de hoje.
// Contrato 216: "Agentes prontos" antes de "Novo agente" abre a galeria no lugar da lista; a faixa da instalação nova.
// Contrato 225: a faixa da recuperação na volta de versão, acima da faixa dos prontos.
import { Copy, LayoutGrid, Pencil, Plus, Trash2, TriangleAlert } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { AGENT_MODEL_LABELS, SCOPE_LABELS, type Agent, type AgentInput } from '@shared/automations'
import { Button } from '../../design/Button'
import { Icon } from '../../design/Icon'
import { Note } from '../../design/Note'
import { QUIET_BUTTON } from '../chat/ChatMessages'
import type { ChatMeetings } from '../chat/useChatMeetings'
import { AgentForm, blankAgent, copyName } from './AgentForm'
import { useAoVivo, useAoVivoTicker, useVisaoAutomacao } from './aoVivoStore'
import { useAutomations } from './automationsStore'
import { CartaoAgente } from './CartaoAgente'
import { FaixaRecuperacao, useFaixaRecuperacao, useTextoRecuperacao } from './FaixaRecuperacao'
import { devolverFocoNaAba, FaixaProntos, GaleriaProntos, useFaixaProntos, useGaleriaProntos } from './GaleriaProntos'

/** Agente em edição: `null` é a lista. */
type Editing = { input: AgentInput } | null

/** O pedido de salvar a partir do agente: tudo, com o personagem, o modelo de origem e o Jeito. */
export const toInput = (agent: Agent): AgentInput => {
  const { createdAt: _created, updatedAt: _updated, ...fields } = agent
  return fields
}

/** A cópia de um agente (contrato 212, adendo 2): o mesmo personagem e Jeito, sem o modelo de origem (a cópia não é o pronto). */
export const duplicateAgentInput = (agent: Agent, name: string): AgentInput => {
  const { fromTemplate: _origem, ...fields } = toInput(agent)
  return { ...fields, id: null, name }
}

export function AgentsTab({ meetings }: { meetings: ChatMeetings }) {
  const agents = useAutomations((state) => state.agents)
  const usage = useAutomations((state) => state.usage)
  const [editing, setEditing] = useState<Editing>(null)
  const galeria = useGaleriaProntos((state) => state.aberta.automacoes)
  const devolverFoco = useGaleriaProntos((state) => (state.devolverFoco === 'automacoes' ? state.origem.automacoes : null))
  const raiz = useRef<HTMLDivElement>(null)
  const faixaAberta = useFaixaProntos((state) => state.faixaAberta)
  const textoRecuperacao = useTextoRecuperacao()
  useAoVivoTicker()

  useEffect(() => {
    void useAoVivo.getState().carregar()
    void useFaixaProntos.getState().carregar()
    void useFaixaRecuperacao.getState().carregar()
    // Como o formulário, a galeria não fica aberta ao sair da aba.
    return () => useGaleriaProntos.getState().fechar('automacoes')
  }, [])

  // Adendo 2 (B3): de volta à lista pelo "voltar" ou pelo Esc, o foco volta a quem abriu a galeria.
  useEffect(() => {
    if (!devolverFoco || galeria) return
    devolverFocoNaAba(raiz.current, devolverFoco)
    useGaleriaProntos.getState().focoDevolvido()
  }, [devolverFoco, galeria])

  if (editing) return <AgentForm key={editing.input.id ?? 'novo'} initial={editing.input} meetings={meetings} onClose={() => setEditing(null)} />
  if (galeria) return <GaleriaProntos tipo="automacoes" existentes={agents} onVoltar={() => useGaleriaProntos.getState().fechar('automacoes', true)} />
  const abrirGaleria = (): void => useGaleriaProntos.getState().abrir('automacoes')

  return (
    <div ref={raiz} className="flex flex-col gap-4" data-agents-tab>
      <div className="flex items-center justify-between gap-4">
        <p className="text-13 text-text-muted">Cada agente tem instruções, um modelo e as reuniões que ele lê. Ele só lê e responde: nunca envia nada a ninguém.</p>
        <div className="flex shrink-0 items-center gap-2">
          <Button variant="secondary" action="agentes-prontos-abrir" icon={LayoutGrid} onClick={abrirGaleria}>
            Agentes prontos
          </Button>
          <Button action="agent-new" icon={Plus} onClick={() => setEditing({ input: blankAgent() })}>
            Novo agente
          </Button>
        </div>
      </div>
      {textoRecuperacao && <FaixaRecuperacao texto={textoRecuperacao} />}
      {faixaAberta && <FaixaProntos onAbrir={() => useGaleriaProntos.getState().abrir('automacoes', 'agentes-prontos-faixa-abrir')} />}
      {agents.length === 0 ? (
        <p data-agents-empty className="text-13 text-text-muted">
          Nenhum agente ainda. Crie um com "Novo agente".
        </p>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-3">
          {agents.map((agent) => (
            <AgentCard
              key={agent.id}
              agent={agent}
              tasks={usage[agent.id] ?? []}
              onEdit={() => setEditing({ input: toInput(agent) })}
              onDuplicate={() => setEditing({ input: duplicateAgentInput(agent, copyName(agent.name, agents)) })}
            />
          ))}
        </ul>
      )}
    </div>
  )
}

function AgentCard({ agent, tasks, onEdit, onDuplicate }: { agent: Agent; tasks: readonly string[]; onEdit: () => void; onDuplicate: () => void }) {
  const [confirming, setConfirming] = useState(false)
  const [blocked, setBlocked] = useState<string[] | null>(null)
  const visao = useVisaoAutomacao(agent.id)
  // Quadro 01: o agente que a triagem chama diz no rodapé que roda a cada mensagem (o gatilho vem dos fatos do 211).
  const aCadaMensagem = useAoVivo((state) => state.fatos?.automacoes.find((item) => item.agentId === agent.id)?.gatilho === 'mensagem')
  const remove = async (): Promise<void> => {
    const result = await useAutomations.getState().deleteAgent(agent.id)
    if (!result.ok) setBlocked(result.tasks)
    setConfirming(false)
  }
  // Quadro 12: sem agendamento, a contagem não aparece (o estado já diz "sem agendamento").
  const meta = [
    <span key="modelo">{AGENT_MODEL_LABELS[agent.model]}</span>,
    <span key="periodo">{SCOPE_LABELS[agent.scope.kind]}</span>,
    ...(aCadaMensagem
      ? [
          <span key="gatilho" data-agent-trigger="mensagem">
            A cada mensagem
          </span>,
        ]
      : []),
    ...(tasks.length > 0
      ? [
          <span key="agendamentos" data-agent-tasks={tasks.length}>
            {tasks.length === 1 ? '1 agendamento' : `${tasks.length} agendamentos`}
          </span>,
        ]
      : []),
    ...(agent.web
      ? [
          <span key="internet" data-agent-web-badge>
            Internet
          </span>,
        ]
      : agent.fromTemplate === 'pesquisa'
        ? [
            <span key="internet" data-agent-web-off>
              Internet desligada
            </span>,
          ]
        : []),
  ]
  return (
    <CartaoAgente
      dataAttrs={{ 'data-agent-card': agent.id, 'data-agent-name': agent.name }}
      avatar={{ character: agent.character, fallback: { kind: 'automacoes', icon: agent.icon, color: agent.color } }}
      nome={agent.name}
      linha={agent.description}
      visao={visao}
      meta={meta}
      onVerExecucoes={() => useAutomations.getState().setTab('execucoes')}
      aviso={
        blocked && (
          <Note id="agent-in-use" icon={TriangleAlert} role="alert">
            {`Não dá para excluir: usado por ${blocked.map((name) => `«${name}»`).join(', ')}. Troque o agente desses agendamentos antes.`}
          </Note>
        )
      }
      acoes={
        <>
          <button type="button" data-action="agent-edit" onClick={onEdit} className={QUIET_BUTTON}>
            <Icon icon={Pencil} size={14} />
            Editar
          </button>
          <button type="button" data-action="agent-duplicate" onClick={onDuplicate} className={QUIET_BUTTON}>
            <Icon icon={Copy} size={14} />
            Duplicar
          </button>
          {confirming ? (
            <>
              <span className="px-2 text-12 text-text-muted">Excluir este agente?</span>
              <button type="button" data-action="agent-delete-confirm" onClick={() => void remove()} className={`${QUIET_BUTTON} text-rec`}>
                Excluir
              </button>
              <button type="button" data-action="agent-delete-cancel" onClick={() => setConfirming(false)} className={QUIET_BUTTON}>
                Cancelar
              </button>
            </>
          ) : (
            <button type="button" data-action="agent-delete" onClick={() => (tasks.length ? setBlocked([...tasks]) : setConfirming(true))} className={QUIET_BUTTON}>
              <Icon icon={Trash2} size={14} />
              Excluir
            </button>
          )}
        </>
      }
    />
  )
}
