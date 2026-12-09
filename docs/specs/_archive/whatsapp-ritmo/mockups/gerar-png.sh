#!/bin/zsh
# Gera um PNG por quadro de RitmoWhatsApp.html (1280x800, escala 2; o quadro 06 em 1280x1000 para caber o cartão
# inteiro) com o Chrome headless.
set -e
cd "$(dirname "$0")"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
mkdir -p png
for trio in 01:01-config-ritmo-natural:800 02:02-config-personalizado-silencio:800 03:03-config-ritmo-escuro:800 04:04-painel-ritmo-padrao:800 05:05-painel-ritmo-proprio:800 06:06-cartao-criar-ritmo:1000 07:07-resultado-mensagens-curtas:800 08:08-historico-motivos-notificacao:800; do
  k=${trio%%:*}; rest=${trio#*:}; n=${rest%%:*}; h=${rest#*:}
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --screenshot="$PWD/png/$n.png" --window-size=1280,$h \
    --force-device-scale-factor=2 "file://$PWD/RitmoWhatsApp.html?quadro=$k" 2>/dev/null
done
ls -l png
