#!/usr/bin/env bash
# Reduz as artes dos 18 personagens (contrato 209, D3) para src/renderer/public/personagens/<id>/: as quatro poses em
# 192 px e o rosto em 72 px (recorte da pose padrão), tudo em WebP qualidade 82. As origens ficam fora do repositório
# (registro em docs/telas/personagens/README.md). O tipo da origem vem dos bytes, nunca da extensão: as artes são JPEG
# com nome `.png`. Confere todas as origens antes de converter; faltando uma, para sem apagar nada.
# Uso (de qualquer pasta): bash apps/desktop/scripts/personagens.sh   (ARTE=<pasta> troca a origem)
set -euo pipefail
cd "$(dirname "$0")/.."

ARTE="${ARTE:-$HOME/Documents/LAP/Entregas/meeting-scribe/2026-W50-agentes-personagem/arte}"
DESTINO="src/renderer/public/personagens"
IDS=(atendente triagem pesquisa agenda redacao analise vendas financeiro suporte reunioes social ensino juridico compras saude pessoas viagens geral)
# pose do app = pasta da origem
POSES=(padrao trabalhando pausado chamando)
pasta() { if [[ "$1" == padrao ]]; then echo c2-massinha; else echo "c2-$1"; fi; }

# RECORTE: o rosto na pose padrão de 1024 px, "lado y x" (quadrado de <lado> px a partir de <y>, <x>). O quadro comum
# serve a quem tem a cabeça no centro; os ids abaixo dele têm bico ou focinho que passava da borda.
RECORTE_PADRAO="560 90 232"
recorte() {
  case "$1" in
    pesquisa) echo "640 40 150" ;;
    agenda) echo "640 60 250" ;;
    triagem | viagens) echo "600 100 200" ;;
    reunioes | saude) echo "600 80 170" ;;
    juridico) echo "620 110 200" ;;
    geral) echo "600 110 200" ;;
    *) echo "$RECORTE_PADRAO" ;;
  esac
}

for pose in "${POSES[@]}"; do
  for id in "${IDS[@]}"; do
    origem="$ARTE/$(pasta "$pose")/$id.png"
    if [[ ! -f "$origem" ]]; then
      echo "falta: $pose/$id" >&2
      exit 1
    fi
    case "$(head -c 4 "$origem" | xxd -p)" in
      ffd8ff*|89504e47) ;;
      *)
        echo "não é imagem: $pose/$id" >&2
        exit 1
        ;;
    esac
  done
done

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

webp() { # origem-png destino
  cwebp -quiet -q 82 "$1" -o "$2"
}

for id in "${IDS[@]}"; do
  mkdir -p "$DESTINO/$id"
  for pose in "${POSES[@]}"; do
    sips -s format png -Z 192 "$ARTE/$(pasta "$pose")/$id.png" --out "$TMP/$id-$pose.png" >/dev/null
    webp "$TMP/$id-$pose.png" "$DESTINO/$id/$pose.webp"
  done
  read -r lado y x <<<"$(recorte "$id")"
  sips -s format png -c "$lado" "$lado" --cropOffset "$y" "$x" "$ARTE/c2-massinha/$id.png" --out "$TMP/$id-rosto-1024.png" >/dev/null
  sips -Z 72 "$TMP/$id-rosto-1024.png" --out "$TMP/$id-rosto.png" >/dev/null
  webp "$TMP/$id-rosto.png" "$DESTINO/$id/rosto.webp"
done

total=$(find "$DESTINO" -name '*.webp' -exec stat -f %z {} + | awk '{ s += $1 } END { print s }')
echo "personagens: $(find "$DESTINO" -name '*.webp' | wc -l | tr -d ' ') imagens, $((total / 1024)) KB"
