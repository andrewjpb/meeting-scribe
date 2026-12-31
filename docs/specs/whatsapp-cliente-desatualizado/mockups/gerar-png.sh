#!/bin/zsh
# Gera um PNG por quadro de WhatsAppClienteDesatualizado.html (escala 2) com o Chrome headless. A altura e a largura de cada quadro saem da própria página
# (data-conferencia do <html>), que também lista textos cortados e blocos que estouram.
set -e
cd "$(dirname "$0")"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
mkdir -p png
for q in \
  01:01-atualizando-componentes-claro \
  02:02-nao-foi-possivel-atualizar-claro \
  03:03-recusou-esta-versao-claro \
  04:04-recusou-esta-versao-escuro \
  05:05-qr-nao-chegou-claro \
  06:06-carregando-qr-claro \
  07:07-erro-do-codigo-claro \
  08:08-estado-do-whatsapp-recusado; do
  k=${q%%:*}; n=${q#*:}; url="file://$PWD/WhatsAppClienteDesatualizado.html?only=$k"
  perfil="$(mktemp -d)"
  conf=$("$CHROME" --headless=new --disable-gpu --user-data-dir="$perfil" --window-size=1400,1000 --virtual-time-budget=2000 --dump-dom "$url" 2>/dev/null | grep -o 'data-conferencia="[^"]*"' | head -1)
  echo "$k $conf"
  t=$(echo "$conf" | grep -o 'quadro=[0-9x]*' | cut -d= -f2)
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --user-data-dir="$perfil" --screenshot="$PWD/png/$n.png" --window-size=${t%x*},${t#*x} \
    --force-device-scale-factor=2 --virtual-time-budget=2000 "$url" 2>/dev/null
  rm -rf "$perfil"
done
ls -l png
