#!/bin/zsh
# Gera um PNG por quadro de AssistenteEditaAtendimento.html (escala 2) com o Chrome headless, no tamanho de cada quadro.
# A altura de cada quadro é a do .app no HTML; se mudar o conteúdo, confira o data-sobra de cada quadro (não pode ser negativo).
set -e
cd "$(dirname "$0")"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
mkdir -p png
for q in \
  01:01-editar-agente-claro:1120:880 \
  01e:01-editar-agente-escuro:1120:880 \
  02:02-editar-agente-editando-claro:1120:1050 \
  03:03-editar-agente-estados-claro:1120:2100 \
  04:04-ligar-pausado-claro:1120:1400 \
  04e:04-ligar-pausado-escuro:1120:1400 \
  05:05-retomar-claro:1120:880 \
  06:06-pausa-nao-pausar-claro:1120:960; do
  k=${q%%:*}; rest=${q#*:}; n=${rest%%:*}; rest=${rest#*:}; w=${rest%%:*}; h=${rest#*:}
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --user-data-dir="$(mktemp -d)" --screenshot="$PWD/png/$n.png" --window-size=$w,$h \
    --force-device-scale-factor=2 --virtual-time-budget=3000 "file://$PWD/AssistenteEditaAtendimento.html?only=$k" 2>/dev/null
done
ls -l png
