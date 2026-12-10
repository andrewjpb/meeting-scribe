// Faixa da recuperação na volta de versão (contrato 225, R9, D12, quadros 01 a 04 de `passagem-e-volta-de-versao`): a
// mesma `Note` da faixa dos agentes prontos, com o que voltou e só o X. Uma decisão só para as duas abas
// (`useFaixaRecuperacao`): fechar numa some na outra e zera as contagens no marcador.
import { ArchiveRestore, X } from 'lucide-react'
import { create } from 'zustand'
import { textoRecuperacao, type EstadoRecuperacao } from '@shared/recuperacao'
import { Icon } from '../../design/Icon'
import { Note } from '../../design/Note'
import { QUIET_BUTTON } from '../chat/ChatMessages'

interface FaixaRecuperacaoState {
  estado: EstadoRecuperacao
  carregar: () => Promise<void>
  fechar: () => Promise<void>
}

const FECHADA: EstadoRecuperacao = { aberta: false, agentes: 0, conversas: 0 }

/** Lida ao montar a aba; fechar some na hora nas duas abas e grava no marcador. */
export const useFaixaRecuperacao = create<FaixaRecuperacaoState>()((set) => ({
  estado: FECHADA,
  carregar: async () => {
    const result = await window.__scribeApi.invoke('scribe:recuperacao-estado').catch(() => null)
    set({ estado: result ?? FECHADA })
  },
  fechar: async () => {
    set({ estado: FECHADA })
    await window.__scribeApi.invoke('scribe:recuperacao-faixa-fechar').catch(() => null)
  },
}))

/** O texto da faixa, ou `''` quando ela não aparece (aviso fechado ou nada recuperado). */
export const useTextoRecuperacao = (): string => useFaixaRecuperacao((state) => (state.estado.aberta ? textoRecuperacao(state.estado) : ''))

/** Quadros 01 a 04: acima da faixa dos prontos, nas duas abas, enquanto o marcador diz `avisoAberto`. */
export function FaixaRecuperacao({ texto }: { texto: string }) {
  return (
    <div data-recuperacao-faixa>
      <Note
        id="recuperacao-faixa"
        icon={ArchiveRestore}
        role="status"
        action={
          <button type="button" data-action="recuperacao-faixa-fechar" aria-label="Fechar o aviso" title="Fechar o aviso" onClick={() => void useFaixaRecuperacao.getState().fechar()} className={`${QUIET_BUTTON} w-7 justify-center px-0`}>
            <Icon icon={X} size={14} />
          </button>
        }
      >
        {texto}
      </Note>
    </div>
  )
}
