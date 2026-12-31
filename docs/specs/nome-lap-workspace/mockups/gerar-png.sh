#!/bin/zsh
# Gera um PNG por quadro de NomeLapWorkspace.html (escala 2) com o Chrome headless. A altura e a largura de cada quadro saem da própria página
# (data-conferencia do <html>), que também lista textos cortados e blocos que estouram.
set -e
cd "$(dirname "$0")"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
mkdir -p png
for q in \
  01:01-faixa-copia-antiga-claro \
  02:02-faixa-copia-antiga-escuro \
  03:03-faixa-depois-do-clique-claro \
  04:04-aviso-antigo-aberto \
  05:05-nome-novo-nos-lugares; do
  k=${q%%:*}; n=${q#*:}; url="file://$PWD/NomeLapWorkspace.html?only=$k"
  perfil="$(mktemp -d)"
  conf=$("$CHROME" --headless=new --disable-gpu --user-data-dir="$perfil" --window-size=1400,1000 --virtual-time-budget=2000 --dump-dom "$url" 2>/dev/null | grep -o 'data-conferencia="[^"]*"' | head -1)
  echo "$k $conf"
  t=$(echo "$conf" | grep -o 'quadro=[0-9x]*' | cut -d= -f2)
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --user-data-dir="$perfil" --screenshot="$PWD/png/$n.png" --window-size=${t%x*},${t#*x} \
    --force-device-scale-factor=2 --virtual-time-budget=2000 "$url" 2>/dev/null
  rm -rf "$perfil"
done
ls -l png
