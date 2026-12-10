// O personagem nos cartões do Assistente que criam agente (contrato 215, D11, R9, mockup 06): o rótulo "Personagem", a linha
// com o avatar de 40, "<Bicho> · <Papel>" e de onde ele veio, e "Trocar", que abre a grade compacta dos 18 (9 × 2) e "Sem
// personagem". A escolha fica no cartão e só vai ao main no clique de criar, onde passa pela lista de novo (N1). Trocar o
// personagem não mexe em nome, tom, modo nem aceite (N2). Sem `onChange`, só a linha (o cartão feito).
import { ChevronDown } from 'lucide-react'
import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { CHARACTER_DEFAULT, CHARACTERS, characterAlt, characterById, type CharacterId } from '@shared/personagens'
import { Icon } from '../../design/Icon'
import { AgentAvatar } from '../agents/AgentAvatar'
import { QUIET_BUTTON } from './ChatMessages'

export type PersonagemTipo = 'atendimento' | 'triagem'

/** Colunas da grade compacta (quadro 06): 9 × 2. */
const COLUNAS = 9
const SEM_PERSONAGEM_AVATAR = { kind: 'atendimento' } as const
const PADRAO_TEXTO: Readonly<Record<PersonagemTipo, string>> = {
  atendimento: 'Padrão do agente de atendimento',
  triagem: 'Padrão da triagem',
}

/** "Onça · Vendas"; sem personagem, "Sem personagem". */
export function personagemRotulo(valor: CharacterId | null): string {
  if (valor === null) return 'Sem personagem'
  const { bicho, papel } = characterById(valor)
  return `${bicho} · ${papel}`
}

/** A segunda linha: sugerido pelo Assistente, o padrão do tipo, ou nada (a pessoa escolheu outro, ou nenhum). */
function origemDoPersonagem(valor: CharacterId | null, sugerido: boolean, tipo: PersonagemTipo): string | null {
  if (valor === null) return null
  if (sugerido) return 'Sugerido pelo Assistente'
  return valor === CHARACTER_DEFAULT[tipo] ? PADRAO_TEXTO[tipo] : null
}

export function PersonagemNoCartao({
  valor,
  sugerido,
  tipo,
  disabled = false,
  onChange,
  abertoInicial = false,
}: {
  valor: CharacterId | null
  /** O personagem na tela é o que o Assistente sugeriu. */
  sugerido: boolean
  tipo: PersonagemTipo
  disabled?: boolean
  /** Sem ele, só a linha, sem "Trocar" (o cartão feito). */
  onChange?: ((valor: CharacterId | null) => void) | undefined
  /** A grade já aberta (os testes renderizam sem DOM). */
  abertoInicial?: boolean
}) {
  const ids = useId()
  const [aberto, setAberto] = useState(abertoInicial)
  const casas = useRef<(HTMLButtonElement | null)[]>([])
  const marcada = valor === null ? -1 : CHARACTERS.findIndex((character) => character.id === valor)
  // Uma parada de Tab na grade: a casa marcada, ou a primeira.
  const [foco, setFoco] = useState(Math.max(marcada, 0))
  const origem = origemDoPersonagem(valor, sugerido, tipo)
  const editavel = onChange !== undefined

  const mover = (index: number): void => {
    setFoco(index)
    casas.current[index]?.focus()
  }
  const teclado = (event: KeyboardEvent<HTMLButtonElement>, index: number): void => {
    const ultimo = CHARACTERS.length - 1
    const destino: Record<string, number> = {
      ArrowLeft: Math.max(index - 1, 0),
      ArrowRight: Math.min(index + 1, ultimo),
      ArrowUp: index - COLUNAS >= 0 ? index - COLUNAS : index,
      ArrowDown: index + COLUNAS <= ultimo ? index + COLUNAS : index,
      Home: 0,
      End: ultimo,
    }
    const alvo = destino[event.key]
    if (alvo !== undefined) {
      event.preventDefault()
      mover(alvo)
      return
    }
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault()
      const escolhido = CHARACTERS[index]
      if (escolhido) onChange?.(escolhido.id)
    }
  }

  return (
    <div data-personagem-cartao={valor ?? 'nenhum'} className="flex flex-col gap-1">
      <span id={`${ids}-rotulo`} className="text-12 text-text-muted">
        Personagem
      </span>
      <div className="flex items-center gap-2.5">
        <AgentAvatar key={valor ?? 'nenhum'} size={40} character={valor} fallback={SEM_PERSONAGEM_AVATAR} decorative />
        <div className="flex min-w-0 flex-1 flex-col">
          <span data-personagem-nome className="text-13 leading-5 text-text">
            {personagemRotulo(valor)}
          </span>
          {editavel && origem && <span className="text-12 text-text-muted">{origem}</span>}
        </div>
        {editavel && (
          <button
            type="button"
            data-action="chat-personagem-trocar"
            aria-expanded={aberto}
            aria-controls={`${ids}-grade`}
            disabled={disabled}
            onClick={() => setAberto(!aberto)}
            className="no-drag inline-flex h-7 shrink-0 items-center gap-1.5 rounded-[var(--radius-control)] border border-line-strong px-2.5 text-12 font-medium whitespace-nowrap text-title transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out)] hover:bg-bg-sunken disabled:pointer-events-none disabled:opacity-50"
          >
            Trocar
            <Icon icon={ChevronDown} size={14} />
          </button>
        )}
      </div>
      {editavel && aberto && (
        <div className="mt-1.5 flex flex-col gap-1.5">
          <div
            id={`${ids}-grade`}
            role="radiogroup"
            aria-labelledby={`${ids}-rotulo`}
            className="grid w-max grid-cols-[repeat(9,40px)] gap-1.5 rounded-[var(--radius-panel)] border border-line-strong bg-bg-sunken p-2"
          >
            {CHARACTERS.map((character, index) => {
              const checked = index === marcada
              return (
                <button
                  key={character.id}
                  ref={(element) => {
                    casas.current[index] = element
                  }}
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  aria-label={characterAlt(character.id, 'padrao')}
                  data-personagem-opcao={character.id}
                  tabIndex={index === foco ? 0 : -1}
                  disabled={disabled}
                  onClick={() => {
                    setFoco(index)
                    onChange?.(character.id)
                  }}
                  onKeyDown={(event) => teclado(event, index)}
                  className={`no-drag flex size-10 rounded-[var(--radius-panel)] disabled:pointer-events-none disabled:opacity-50 ${checked ? 'outline-2 outline-offset-1 outline-title' : ''}`}
                >
                  <AgentAvatar size={40} character={character.id} fallback={SEM_PERSONAGEM_AVATAR} decorative />
                </button>
              )
            })}
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-12 text-text-muted">Trocar o personagem não muda o nome nem o tom deste cartão.</span>
            <button type="button" data-personagem-opcao="nenhum" aria-pressed={valor === null} disabled={disabled} onClick={() => onChange?.(null)} className={QUIET_BUTTON}>
              Sem personagem
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
