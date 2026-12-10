#!/bin/zsh
# Gera um PNG por quadro de AtendimentosHistorico.html (escala 2) com o Chrome headless, no tamanho de cada quadro.
# As artes em arte/ são cópias das de docs/specs/_archive/passagem-e-volta-de-versao/mockups/arte/padrao/.
set -e
cd "$(dirname "$0")"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
mkdir -p png
for q in \
  01:01-painel-atendimentos:1280:900 \
  02:02-painel-clique-e-antigos:1280:800 \
  03:03-painel-vazio:1280:800 \
  04:04-painel-escuro:1280:900 \
  05:05-historico-7-dias:1280:1360 \
  06:06-historico-filtrado:1280:800 \
  07:07-historico-vazio:1280:800 \
  08:08-historico-1120:1120:740 \
  09:09-historico-escuro:1280:900; do
  k=${q%%:*}; rest=${q#*:}; n=${rest%%:*}; rest=${rest#*:}; w=${rest%%:*}; h=${rest#*:}
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --screenshot="$PWD/png/$n.png" --window-size=$w,$h \
    --force-device-scale-factor=2 --virtual-time-budget=3000 "file://$PWD/AtendimentosHistorico.html?only=$k" 2>/dev/null
done
ls -l png
