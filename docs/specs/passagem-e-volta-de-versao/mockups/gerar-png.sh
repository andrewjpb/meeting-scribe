#!/bin/zsh
# Gera um PNG por quadro de FaixaRecuperacao.html (1280x800, escala 2) com o Chrome headless.
# As artes em arte/ são cópias das de docs/specs/_archive/agentes-personagem/mockups/arte/.
set -e
cd "$(dirname "$0")"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
mkdir -p png
for pair in 01:01-agentes-faixa:800 02:02-atendimento-faixa:800 03:03-agentes-duas-faixas:800 04:04-agentes-faixa-escuro:800; do
  k=${pair%%:*}; rest=${pair#*:}; n=${rest%%:*}; h=${rest#*:}
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --screenshot="$PWD/png/$n.png" --window-size=1280,$h \
    --force-device-scale-factor=2 --virtual-time-budget=3000 "file://$PWD/FaixaRecuperacao.html?only=$k" 2>/dev/null
done
ls -l png
