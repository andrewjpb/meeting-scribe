#!/bin/zsh
# Copia as artes dos personagens (fora do repositório) em versão reduzida para arte/<pose>/<id>.jpg, 256 px, JPEG 80.
# A pose padrão vai para os 18; das outras poses, só as que os quadros de AgentesPersonagem.html usam.
# Pose que ainda não existe na origem fica de fora: o HTML cai na pose padrão do personagem (onerror da imagem).
set -e
cd "$(dirname "$0")"
ORIGEM="$HOME/Documents/LAP/Entregas/meeting-scribe/2026-W50-agentes-personagem/arte"
IDS=(atendente triagem pesquisa agenda redacao analise vendas financeiro suporte reunioes social ensino juridico compras saude pessoas viagens geral)
typeset -A USADAS
USADAS=(
  trabalhando "atendente reunioes"
  pausado "atendente agenda suporte reunioes pesquisa"
  chamando "atendente triagem"
)
copia() { # origem destino
  mkdir -p "${2:h}"
  sips -Z 256 -s format jpeg -s formatOptions 80 "$1" --out "$2" >/dev/null
}
for id in $IDS; do copia "$ORIGEM/c2-massinha/$id.png" "arte/padrao/$id.jpg"; done
for pose in ${(k)USADAS}; do
  for id in ${=USADAS[$pose]}; do
    if [[ -f "$ORIGEM/c2-$pose/$id.png" ]]; then copia "$ORIGEM/c2-$pose/$id.png" "arte/$pose/$id.jpg"
    else echo "falta: $pose/$id (o quadro usa a pose padrão)"; fi
  done
done
du -sh arte
