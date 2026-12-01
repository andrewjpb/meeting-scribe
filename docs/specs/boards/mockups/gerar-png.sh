#!/bin/zsh
# Gera um PNG por quadro de Boards.html (1120x740, escala 2) com o Chrome headless.
set -e
cd "$(dirname "$0")"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
mkdir -p png
for pair in A:01-boards-vazio B:02-board-whatsapp C:03-board-semana D:04-previa-pedido E:05-cartao-criar F:06-cartao-editar G:07-board-whatsapp-dark; do
  k=${pair%%:*}; n=${pair#*:}
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --screenshot="$PWD/png/$n.png" --window-size=1120,740 \
    --force-device-scale-factor=2 "file://$PWD/Boards.html?only=$k" 2>/dev/null
done
ls -l png
