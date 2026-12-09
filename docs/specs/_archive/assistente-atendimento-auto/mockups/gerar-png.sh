#!/bin/zsh
# Gera um PNG por quadro de CartoesAtendimento.html (1120x740, escala 2) com o Chrome headless.
set -e
cd "$(dirname "$0")"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
mkdir -p png
for pair in A:01-criar-rascunho B:02-criar-sozinho-risco C:03-criar-sozinho-aceito D:04-conversa-ligar-rascunho E:05-conversa-sozinho-risco F:06-conversa-aplicado-e-desligar G:07-criar-sozinho-risco-escuro; do
  k=${pair%%:*}; n=${pair#*:}
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --screenshot="$PWD/png/$n.png" --window-size=1120,740 \
    --force-device-scale-factor=2 "file://$PWD/CartoesAtendimento.html?only=$k" 2>/dev/null
done
ls -l png
