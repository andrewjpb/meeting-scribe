// Avatar do agente (contrato 209, D4): o personagem dentro de uma moldura com fio, nos cinco tamanhos do app. Em 64 px
// vale a pose pedida; em 40 e 56, a padrão; em 20 e 24, o rosto da padrão (R6). Sem personagem (ou com a imagem que não
// carrega), o selo de hoje: o ícone na cor do agente nas Automações, o quadrado com `Bot` no atendimento.
import { Bot } from 'lucide-react'
import { useState } from 'react'
import type { AgentColor, AgentIcon } from '@shared/automations'
import { characterAlt, characterImagePath, isCharacterId, type CharacterId, type CharacterPose } from '@shared/personagens'
import { Icon } from '../../design/Icon'
import { COLOR_CLASS } from '../../design/StickyNote'
import { AGENT_ICON_GLYPHS } from './parts'

export type AvatarSize = 20 | 24 | 40 | 56 | 64

export type AvatarFallback = { kind: 'automacoes'; icon: AgentIcon; color: AgentColor } | { kind: 'atendimento' }

const SIZE_CLASS: Readonly<Record<AvatarSize, string>> = {
  20: 'size-5',
  24: 'size-6',
  40: 'size-10',
  56: 'size-14',
  64: 'size-16',
}

const radiusClass = (size: AvatarSize): string => (size <= 24 ? 'rounded-[var(--radius-control)]' : 'rounded-[var(--radius-panel)]')

export function AgentAvatar({
  size,
  character,
  pose = 'padrao',
  fallback,
  decorative = false,
}: {
  size: AvatarSize
  /** Validado por `isCharacterId`; fora da lista = sem personagem. */
  character?: CharacterId | null | undefined
  /** Só vale em 64; em 20 e 24 é sempre o rosto da pose padrão (R6). */
  pose?: CharacterPose | undefined
  fallback: AvatarFallback
  /** Ao lado do nome escrito: `alt=""` e `aria-hidden`. */
  decorative?: boolean | undefined
}) {
  const [failed, setFailed] = useState(false)
  const box = `flex ${SIZE_CLASS[size]} shrink-0 items-center justify-center overflow-hidden ${radiusClass(size)} border`
  if (isCharacterId(character) && !failed) {
    const face = size <= 24
    const shown: CharacterPose = size === 64 ? pose : 'padrao'
    return (
      <span className={`${box} border-line bg-bg-sunken`}>
        <img
          src={characterImagePath(character, face ? 'rosto' : shown)}
          alt={decorative ? '' : characterAlt(character, shown)}
          aria-hidden={decorative ? true : undefined}
          width={size}
          height={size}
          draggable={false}
          loading={size === 64 ? undefined : 'lazy'}
          data-agent-avatar={character}
          data-agent-pose={face ? 'rosto' : shown}
          className="size-full object-cover"
          onError={() => setFailed(true)}
        />
      </span>
    )
  }
  const iconSize = size <= 24 ? 14 : 16
  if (fallback.kind === 'automacoes') {
    return (
      <span aria-hidden="true" data-agent-badge={fallback.color} className={`${box} ${COLOR_CLASS[fallback.color].card}`}>
        <Icon icon={AGENT_ICON_GLYPHS[fallback.icon]} size={iconSize} />
      </span>
    )
  }
  return (
    <span aria-hidden="true" className={`${box} border-line bg-bg-sunken text-text-muted`}>
      <Icon icon={Bot} size={iconSize} />
    </span>
  )
}
