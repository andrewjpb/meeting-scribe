#!/bin/zsh
# Gera um PNG por quadro de AgentesPersonagem.html (1280x800; 03 e 04 com 1280x1180; 10 com 1280x1480; escala 2) com o Chrome headless.
# Rode antes copiar-arte.sh se as artes mudaram.
set -e
cd "$(dirname "$0")"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
mkdir -p png
for pair in 01:01-agentes:800 02:02-atendimento:800 03:03-form-atendimento:1180 04:04-form-automacoes:1180 05:05-whatsapp:800 06:06-assistente:800 07:07-execucoes-agendamentos:800 08:08-agentes-escuro:800 09:09-folha-de-estados:800 10:10-agentes-prontos:1480 11:11-atendimento-prontos:800 12:12-instalacao-nova:800; do
  k=${pair%%:*}; rest=${pair#*:}; n=${rest%%:*}; h=${rest#*:}
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --screenshot="$PWD/png/$n.png" --window-size=1280,$h \
    --force-device-scale-factor=2 --virtual-time-budget=3000 "file://$PWD/AgentesPersonagem.html?only=$k" 2>/dev/null
done
ls -l png
