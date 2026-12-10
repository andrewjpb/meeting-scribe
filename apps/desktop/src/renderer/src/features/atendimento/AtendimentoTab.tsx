// Aba "Atendimento" das Automações (contrato 142): os agentes que respondem as conversas do WhatsApp, em cartões com
// "Editar", "Duplicar" (salva a cópia na hora) e "Excluir" (confirma na própria linha), e o histórico abaixo. O
// formulário abre no lugar da lista. A conversa em que cada agente atua é marcada na tela do WhatsApp (contrato 143).
// Contrato 212: cada agente num cartão ao vivo (`CartaoAgente`), com o personagem, o estado e o resumo de hoje.
// Contrato 216: "Agentes prontos" antes de "Novo agente" abre a galeria no lugar da lista; a faixa da instalação nova.
// Contrato 225: a faixa da recuperação na volta de versão, acima da faixa dos prontos.
// Contrato 235: o histórico lê os atendimentos sozinho (ao montar e a cada mudança); a aba não lê mais o log antigo.
import { Copy, LayoutGrid, Pencil, Plus, Trash2, TriangleAlert } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { AtendimentoAgent, AtendimentoAgentInput, AtendimentoBinding } from '@shared/atendimento'
import { Button } from '../../design/Button'
import { Icon } from '../../design/Icon'
import { Note } from '../../design/Note'
import { useAoVivo, useAoVivoTicker, useVisaoAtendimento } from '../agents/aoVivoStore'
import { CartaoAgente } from '../agents/CartaoAgente'
import { FaixaRecuperacao, useFaixaRecuperacao, useTextoRecuperacao } from '../agents/FaixaRecuperacao'
import { devolverFocoNaAba, FaixaProntos, GaleriaProntos, useFaixaProntos, useGaleriaProntos } from '../agents/GaleriaProntos'
import { QUIET_BUTTON } from '../chat/ChatMessages'
import { useWhatsApp } from '../whatsapp/whatsappStore'
import { AtendimentoAgentForm, blankAtendimentoAgent } from './AtendimentoAgentForm'
import { AtendimentoLog } from './AtendimentoLog'
import { useAtendimento } from './atendimentoStore'
import { agentUsage, ATENDIMENTO_MODEL_LABELS, duplicateName } from './format'

/** Agente em edição: `null` é a lista. */
type Editing = { input: AtendimentoAgentInput } | null

/** O pedido de salvar a partir do agente; leva o personagem e o modelo de origem quando existem (contrato 212). */
export const toInput = ({ id, name, instructions, tone, never, model, character, fromTemplate }: AtendimentoAgent): AtendimentoAgentInput => ({
  id,
  name,
  instructions,
  tone,
  never,
  model,
  ...(character ? { character } : {}),
  ...(fromTemplate ? { fromTemplate } : {}),
})

/** A cópia de um agente: o mesmo personagem, sem o modelo de origem (a cópia não é o agente pronto). */
export const duplicateInput = (agent: AtendimentoAgent, name: string): AtendimentoAgentInput => {
  const { fromTemplate: _origem, ...fields } = toInput(agent)
  return { ...fields, id: null, name }
}

export function AtendimentoTab() {
  const loaded = useAtendimento((state) => state.loaded)
  const failure = useAtendimento((state) => state.failure)
  const state = useAtendimento((state) => state.state)
  const chatsLoaded = useWhatsApp((state) => state.chats !== null)
  const [editing, setEditing] = useState<Editing>(null)
  const galeria = useGaleriaProntos((state) => state.aberta.atendimento)
  const devolverFoco = useGaleriaProntos((state) => (state.devolverFoco === 'atendimento' ? state.origem.atendimento : null))
  const raiz = useRef<HTMLDivElement>(null)
  const faixaAberta = useFaixaProntos((state) => state.faixaAberta)
  const textoRecuperacao = useTextoRecuperacao()
  useAoVivoTicker()

  useEffect(() => {
    void useAoVivo.getState().carregar()
    void useAtendimento.getState().load()
    void useFaixaProntos.getState().carregar()
    void useFaixaRecuperacao.getState().carregar()
    // Como o formulário, a galeria não fica aberta ao sair da aba.
    return () => useGaleriaProntos.getState().fechar('atendimento')
  }, [])

  // Adendo 2 (B3): de volta à lista pelo "voltar" ou pelo Esc, o foco volta a quem abriu a galeria.
  useEffect(() => {
    if (!devolverFoco || galeria) return
    devolverFocoNaAba(raiz.current, devolverFoco)
    useGaleriaProntos.getState().focoDevolvido()
  }, [devolverFoco, galeria])

  // Os nomes das pessoas do histórico vêm da lista do WhatsApp; sem ela, aparece o número.
  useEffect(() => {
    if (!chatsLoaded) void useWhatsApp.getState().loadChats()
  }, [chatsLoaded])

  if (!loaded) {
    return failure ? <p className="text-13 text-text-muted">{failure}</p> : <div aria-busy="true" />
  }
  if (editing) return <AtendimentoAgentForm key={editing.input.id ?? 'novo'} initial={editing.input} onClose={() => setEditing(null)} />

  const agents = state?.agents ?? []
  const bindings = state?.bindings ?? []
  if (galeria) return <GaleriaProntos tipo="atendimento" existentes={agents} onVoltar={() => useGaleriaProntos.getState().fechar('atendimento', true)} />
  const abrirGaleria = (): void => useGaleriaProntos.getState().abrir('atendimento')

  return (
    <div ref={raiz} className="flex flex-col gap-6" data-atendimento-tab>
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <p className="text-13 text-text-muted">Respondem as conversas do WhatsApp que você marcar. Cada um só lê a conversa em que atua.</p>
          <div className="flex shrink-0 items-center gap-2">
            <Button variant="secondary" action="agentes-prontos-abrir" icon={LayoutGrid} onClick={abrirGaleria}>
              Agentes prontos
            </Button>
            <Button action="atendimento-agent-new" icon={Plus} onClick={() => setEditing({ input: blankAtendimentoAgent() })}>
              Novo agente
            </Button>
          </div>
        </div>
        {textoRecuperacao && <FaixaRecuperacao texto={textoRecuperacao} />}
        {faixaAberta && <FaixaProntos onAbrir={() => useGaleriaProntos.getState().abrir('atendimento', 'agentes-prontos-faixa-abrir')} />}
        {agents.length === 0 ? (
          <p data-atendimento-empty className="text-13 text-text-muted">
            Nenhum agente de atendimento ainda. Crie um e depois marque a conversa na tela do WhatsApp.
          </p>
        ) : (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-3">
            {agents.map((agent) => (
              <AgentCard key={agent.id} agent={agent} agents={agents} bindings={bindings} onEdit={() => setEditing({ input: toInput(agent) })} />
            ))}
          </ul>
        )}
      </div>
      <AtendimentoLog />
    </div>
  )
}

function AgentCard({ agent, agents, bindings, onEdit }: { agent: AtendimentoAgent; agents: readonly AtendimentoAgent[]; bindings: readonly AtendimentoBinding[]; onEdit: () => void }) {
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)

  const duplicate = async (): Promise<void> => {
    setBusy(true)
    setFailure(null)
    const name = duplicateName(
      agent.name,
      agents.map((item) => item.name),
    )
    const result = await useAtendimento.getState().saveAgent(duplicateInput(agent, name))
    setBusy(false)
    if (!result.ok) setFailure(result.reason)
  }
  const remove = async (): Promise<void> => {
    setBusy(true)
    setFailure(null)
    const result = await useAtendimento.getState().deleteAgent(agent.id)
    setBusy(false)
    setConfirming(false)
    if (!result.ok) setFailure(result.reason)
  }
  const firstLine = agent.instructions.split('\n').find((line) => line.trim() !== '') ?? ''
  const chats = useWhatsApp((state) => state.chats)
  const visao = useVisaoAtendimento(agent.id, chats)

  return (
    <CartaoAgente
      dataAttrs={{ 'data-atendimento-agent': agent.id, 'data-atendimento-agent-name': agent.name }}
      avatar={{ character: agent.character, fallback: { kind: 'atendimento' } }}
      nome={agent.name}
      linha={firstLine.trim()}
      visao={visao}
      // O `agentUsage` já traz o modo quando todas as conversas têm o mesmo ("1 conversa · Rascunho"); o smoke lê o texto.
      meta={[
        <span key="modelo">{ATENDIMENTO_MODEL_LABELS[agent.model]}</span>,
        <span key="uso" data-atendimento-agent-usage>
          {agentUsage(agent.id, bindings)}
        </span>,
      ]}
      aviso={
        failure && (
          <Note id="atendimento-agent-error" icon={TriangleAlert} role="alert">
            {failure}
          </Note>
        )
      }
      acoes={
        confirming ? (
          <>
            <span className="px-2 text-12 text-text-muted">Excluir este agente? As conversas que ele atende ficam desligadas.</span>
            <button type="button" data-action="atendimento-agent-delete-confirm" onClick={() => void remove()} disabled={busy} className={`${QUIET_BUTTON} text-rec`}>
              Excluir
            </button>
            <button type="button" data-action="atendimento-agent-delete-cancel" onClick={() => setConfirming(false)} className={QUIET_BUTTON}>
              Cancelar
            </button>
          </>
        ) : (
          <>
            <button type="button" data-action="atendimento-agent-edit" onClick={onEdit} className={QUIET_BUTTON}>
              <Icon icon={Pencil} />
              Editar
            </button>
            <button type="button" data-action="atendimento-agent-duplicate" onClick={() => void duplicate()} disabled={busy} className={QUIET_BUTTON}>
              <Icon icon={Copy} />
              Duplicar
            </button>
            <button type="button" data-action="atendimento-agent-delete" onClick={() => setConfirming(true)} className={QUIET_BUTTON}>
              <Icon icon={Trash2} />
              Excluir
            </button>
          </>
        )
      }
    />
  )
}
