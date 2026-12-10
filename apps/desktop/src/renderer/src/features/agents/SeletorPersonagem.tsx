// Seletor "Personagem" dos formulários de agente (contrato 213, D10, quadros 03 e 04): a grade 6 × 3 com os 18 do
// catálogo e "Sem personagem" na linha do rótulo. Teclado (R11): uma parada de Tab (a casa marcada, ou a primeira),
// setas andam na grade (esquerda/direita uma casa, cima/baixo seis), Home e End vão às pontas, Espaço e Enter escolhem.
// Só oferece as chaves de `personagens.ts`; "Sem personagem" manda `null`.
import type { KeyboardEvent } from 'react'
import { CHARACTERS, characterById, isCharacterId, type CharacterId } from '@shared/personagens'
import { AgentAvatar } from './AgentAvatar'

const COLUMNS = 6

export type TeclaDoSeletor = { kind: 'focus'; index: number } | { kind: 'choose'; index: number } | null

/** Para onde vai a tecla a partir da casa `index` (nas pontas, fica na ponta). */
export function teclaDoSeletor(index: number, key: string, total: number = CHARACTERS.length): TeclaDoSeletor {
  const last = total - 1
  const move = (to: number): TeclaDoSeletor => ({ kind: 'focus', index: Math.min(last, Math.max(0, to)) })
  switch (key) {
    case 'ArrowRight':
      return move(index + 1)
    case 'ArrowLeft':
      return move(index - 1)
    case 'ArrowDown':
      return index + COLUMNS <= last ? move(index + COLUMNS) : move(index)
    case 'ArrowUp':
      return index - COLUMNS >= 0 ? move(index - COLUMNS) : move(index)
    case 'Home':
      return move(0)
    case 'End':
      return move(last)
    case ' ':
    case 'Enter':
      return { kind: 'choose', index }
    default:
      return null
  }
}

/**
 * R3: escolher um personagem grava `character`; num agente novo (`id === null`), o nome e o jeito (ou o tom) sugeridos
 * entram no campo vazio ou no que ainda é, letra por letra, a sugestão do personagem anterior (o texto que o próprio
 * seletor pôs; adendo 2, B1). Campo editado pela pessoa nunca muda. `null` ("Sem personagem") só tira o personagem; no
 * agente existente nada é preenchido. Sem estado a mais: a sugestão anterior sai do catálogo pelo `character` atual.
 */
export function escolherPersonagem<T extends { id: string | null; name: string; tone?: string | undefined; character?: CharacterId | null | undefined }>(agent: T, character: CharacterId | null): T {
  if (character === null || agent.id !== null) return { ...agent, character }
  const { nome, jeito } = characterById(character)
  const anterior = isCharacterId(agent.character) ? characterById(agent.character) : null
  const tone = agent.tone ?? ''
  return {
    ...agent,
    character,
    name: agent.name.trim() === '' || agent.name === anterior?.nome ? nome : agent.name,
    tone: tone.trim() === '' || tone === anterior?.jeito ? jeito : agent.tone,
  }
}

/** Adendo 2 (B2): marcar "Sem personagem" abre "Ícone e cor"; escolher um personagem não fecha o que estava aberto. */
export const blocoIconeAberto = (aberto: boolean, character: CharacterId | null): boolean => aberto || character === null

export function SeletorPersonagem({ value, onChange, labelId, hint }: { value: CharacterId | null; onChange: (character: CharacterId | null) => void; labelId: string; hint: string }) {
  const checkedIndex = CHARACTERS.findIndex((character) => character.id === value)
  const tabStop = checkedIndex < 0 ? 0 : checkedIndex
  const onKeyDown = (index: number) => (event: KeyboardEvent<HTMLButtonElement>) => {
    const action = teclaDoSeletor(index, event.key)
    if (!action) return
    event.preventDefault()
    if (action.kind === 'choose') {
      const character = CHARACTERS[action.index]
      if (character) onChange(character.id)
      return
    }
    // As casas são os filhos diretos da grade, na ordem do catálogo.
    const target = event.currentTarget.parentElement?.children[action.index] as HTMLElement | undefined
    target?.focus()
  }
  return (
    <div className="flex flex-col gap-1.5" data-form-field="Personagem">
      <div className="flex items-center justify-between gap-3">
        <p id={labelId} className="text-13 font-medium text-text">
          Personagem
        </p>
        <button
          type="button"
          role="radio"
          aria-checked={value === null}
          data-personagem-opcao="nenhum"
          onClick={() => onChange(null)}
          className="no-drag inline-flex h-7 items-center gap-2 rounded-[var(--radius-control)] px-1 text-13 text-text hover:bg-bg-sunken"
        >
          <span aria-hidden="true" className="flex size-3.5 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-line-strong">
            {value === null && <span className="size-2 rounded-[var(--radius-control)] bg-title" />}
          </span>
          Sem personagem
        </button>
      </div>
      <div role="radiogroup" aria-labelledby={labelId} data-seletor-personagem className="grid grid-cols-6 gap-2">
        {CHARACTERS.map((character, index) => {
          const checked = character.id === value
          return (
            <button
              key={character.id}
              type="button"
              role="radio"
              aria-checked={checked}
              aria-label={`${character.bicho}, ${character.papel}`}
              tabIndex={index === tabStop ? 0 : -1}
              data-personagem-opcao={character.id}
              onClick={() => onChange(character.id)}
              onKeyDown={onKeyDown(index)}
              className={`no-drag flex min-w-0 flex-col items-center gap-1 rounded-[var(--radius-panel)] border px-1 py-2 transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out)] ${checked ? 'border-title bg-bg-sunken' : 'border-line hover:bg-bg-sunken'}`}
            >
              <AgentAvatar size={56} character={character.id} fallback={{ kind: 'atendimento' }} decorative />
              <span className="max-w-full truncate text-13 font-semibold text-title">{character.bicho}</span>
              <span className="max-w-full truncate text-12 text-text-muted">{character.papel}</span>
            </button>
          )
        })}
      </div>
      <p className="text-12 text-text-muted">{hint}</p>
    </div>
  )
}
