// Personagens dos agentes (contrato 209, D1): o catálogo fechado dos 18 bichos da fauna brasileira, com papel, nome e
// jeito da tabela "Nomes e jeitos sugeridos" da spec `agentes-personagem`. Módulo puro, sem zod e sem Node: o main
// valida pela lista e o renderer desenha pela mesma lista. O personagem é só aparência; não muda permissão nem modelo.
// As imagens ficam em `src/renderer/public/personagens/<id>/` (geradas por `scripts/personagens.sh`).

export const CHARACTER_IDS = ['atendente', 'triagem', 'pesquisa', 'agenda', 'redacao', 'analise', 'vendas', 'financeiro', 'suporte', 'reunioes', 'social', 'ensino', 'juridico', 'compras', 'saude', 'pessoas', 'viagens', 'geral'] as const
export type CharacterId = (typeof CHARACTER_IDS)[number]

export const CHARACTER_POSES = ['padrao', 'trabalhando', 'pausado', 'chamando'] as const
export type CharacterPose = (typeof CHARACTER_POSES)[number]

export interface Character {
  id: CharacterId
  bicho: string
  papel: string
  /** A palavra do texto alternativo ("Capivara, atendente"). */
  funcao: string
  nome: string
  jeito: string
  /** Em qual aba fica o agente pronto deste personagem. */
  tipo: 'automacoes' | 'atendimento'
}

export const CHARACTERS: readonly Character[] = [
  { id: 'atendente', bicho: 'Capivara', papel: 'Atendimento', funcao: 'atendente', nome: 'Capi', jeito: 'Acolhedora e paciente, responde com calma.', tipo: 'atendimento' },
  { id: 'triagem', bicho: 'Tamanduá', papel: 'Triagem', funcao: 'triagem', nome: 'Tadeu', jeito: 'Organizado, separa o que é urgente sem alarde.', tipo: 'automacoes' },
  { id: 'pesquisa', bicho: 'Tucano', papel: 'Pesquisa', funcao: 'pesquisa', nome: 'Tuca', jeito: 'Curioso e minucioso, sempre diz de onde tirou.', tipo: 'automacoes' },
  { id: 'agenda', bicho: 'Beija-flor', papel: 'Agenda', funcao: 'agenda', nome: 'Bia', jeito: 'Pontual e leve, cuida dos horários sem atropelar.', tipo: 'automacoes' },
  { id: 'redacao', bicho: 'Arara', papel: 'Redação', funcao: 'redação', nome: 'Lara', jeito: 'Clara e caprichosa, escreve sem rodeios.', tipo: 'automacoes' },
  { id: 'analise', bicho: 'Coruja', papel: 'Análise', funcao: 'análise', nome: 'Cora', jeito: 'Atenta e ponderada, mostra os números antes da opinião.', tipo: 'automacoes' },
  { id: 'vendas', bicho: 'Onça', papel: 'Vendas', funcao: 'vendas', nome: 'Jaci', jeito: 'Confiante e cordial, conduz a conversa até o próximo passo.', tipo: 'atendimento' },
  { id: 'financeiro', bicho: 'Tatu', papel: 'Financeiro', funcao: 'financeiro', nome: 'Tito', jeito: 'Cuidadoso com cada centavo, confere duas vezes.', tipo: 'automacoes' },
  { id: 'suporte', bicho: 'Sagui', papel: 'Suporte', funcao: 'suporte', nome: 'Gui', jeito: 'Prestativo e rápido, explica passo a passo.', tipo: 'atendimento' },
  { id: 'reunioes', bicho: 'Boto', papel: 'Reuniões', funcao: 'reuniões', nome: 'Beto', jeito: 'Bom ouvinte, resume o que foi dito sem perder o fio.', tipo: 'automacoes' },
  { id: 'social', bicho: 'Lobo-guará', papel: 'Redes', funcao: 'redes', nome: 'Guto', jeito: 'Antenado e simpático, escreve curto para as redes.', tipo: 'automacoes' },
  { id: 'ensino', bicho: 'Preguiça', papel: 'Ensino', funcao: 'ensino', nome: 'Lia', jeito: 'Paciente e didática, explica sem pressa.', tipo: 'automacoes' },
  { id: 'juridico', bicho: 'Jabuti', papel: 'Jurídico', funcao: 'jurídico', nome: 'Joca', jeito: 'Prudente e preciso, lê as letras miúdas.', tipo: 'automacoes' },
  { id: 'compras', bicho: 'Quati', papel: 'Compras', funcao: 'compras', nome: 'Quim', jeito: 'Esperto nas compras, compara antes de decidir.', tipo: 'automacoes' },
  { id: 'saude', bicho: 'Garça', papel: 'Saúde', funcao: 'saúde', nome: 'Graça', jeito: 'Serena e cuidadosa com o que importa para a saúde.', tipo: 'automacoes' },
  { id: 'pessoas', bicho: 'Mico-leão-dourado', papel: 'Pessoas', funcao: 'pessoas', nome: 'Mica', jeito: 'Atenta às pessoas, trata cada um pelo nome.', tipo: 'automacoes' },
  { id: 'viagens', bicho: 'Anta', papel: 'Viagens', funcao: 'viagens', nome: 'Nina', jeito: 'Prática e tranquila, monta o roteiro sem esquecer nada.', tipo: 'automacoes' },
  { id: 'geral', bicho: 'Bem-te-vi', papel: 'Geral', funcao: 'geral', nome: 'Bento', jeito: 'Atento e versátil, ajuda no que precisar.', tipo: 'automacoes' },
]

const BY_ID = new Map<CharacterId, Character>(CHARACTERS.map((character) => [character.id, character]))

export const characterById = (id: CharacterId): Character => BY_ID.get(id) as Character

export function isCharacterId(value: unknown): value is CharacterId {
  return typeof value === 'string' && BY_ID.has(value as CharacterId)
}

/** R2: o personagem de um agente novo. */
export const CHARACTER_DEFAULT = { atendimento: 'atendente', triagem: 'triagem', automacoes: 'geral' } as const satisfies Record<string, CharacterId>

export const POSE_LABELS: Readonly<Record<CharacterPose, string>> = {
  padrao: 'padrão',
  trabalhando: 'trabalhando',
  pausado: 'pausado',
  chamando: 'chamando',
}

/** R11: "Capivara, atendente, trabalhando"; na pose padrão, "Capivara, atendente". */
export function characterAlt(id: CharacterId, pose: CharacterPose): string {
  const { bicho, funcao } = characterById(id)
  return pose === 'padrao' ? `${bicho}, ${funcao}` : `${bicho}, ${funcao}, ${POSE_LABELS[pose]}`
}

/** O caminho da imagem a partir da raiz do renderer: `personagens/<id>/<pose>.webp` e `personagens/<id>/rosto.webp`. */
export function characterImagePath(id: CharacterId, kind: CharacterPose | 'rosto'): string {
  return `personagens/${id}/${kind}.webp`
}
