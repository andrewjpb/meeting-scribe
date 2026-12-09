#!/bin/zsh
# Gera um PNG por quadro de AnexosAssistente.html (1120x740, escala 2; o quadro G em 1120x1000) com o Chrome headless.
set -e
cd "$(dirname "$0")"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
mkdir -p png
for pair in A:01-campo-com-clipe:740 B:02-arrastando:740 C:03-faixa-de-anexos:740 D:04-limites:740 E:05-mensagem-enviada:740 F:06-contexto-pastas:740 G:07-cartao-baixar-pdf:1000 H:08-faixa-de-anexos-escuro:740; do
  k=${pair%%:*}; rest=${pair#*:}; n=${rest%%:*}; h=${rest#*:}
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --screenshot="$PWD/png/$n.png" --window-size=1120,$h \
    --force-device-scale-factor=2 "file://$PWD/AnexosAssistente.html?only=$k" 2>/dev/null
done
ls -l png
