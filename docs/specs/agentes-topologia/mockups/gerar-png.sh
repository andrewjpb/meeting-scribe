#!/bin/zsh
# Gera um PNG por quadro de AgentesTopologia.html (escala 2) com o Chrome headless, no tamanho de cada quadro.
# O atributo data-conferencia do <html> lista rótulos sobrepostos ou fora do palco e blocos que estouram.
set -e
cd "$(dirname "$0")"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
mkdir -p png
for q in \
  01:01-agentes-visao-geral-claro:1120:740 \
  02:02-agentes-visao-geral-escuro:1120:740 \
  03:03-agente-automacoes-selecionado-claro:1120:740 \
  04:04-agente-atendimento-selecionado-escuro:1120:740 \
  05:05-janela-900-recolhido-claro:900:600 \
  06:06-janela-900-painel-aberto-claro:900:600 \
  07:07-atendimentos-historico-claro:1120:740 \
  08:08-formulario-dominio-claro:1120:1290 \
  09:09-agentes-vazio-claro:1120:740 \
  10:10-fita-de-eventos-aberta-escuro:1120:740 \
  11:11-estados-dos-nos:1280:1060 \
  12:12-pedir-agora-aberto-claro:1120:740 \
  13:13-novo-agente-tipo-claro:1120:740 \
  14:14-dica-ao-passar-o-mouse-escuro:1240:480 \
  15:15-mais-conversas-claro:1120:740 \
  16:16-painel-conversa-claro:1120:740 \
  17:17-paineis-nucleo-escuro:1120:480 \
  18:18-agentes-muitos-claro:1120:800; do
  k=${q%%:*}; rest=${q#*:}; n=${rest%%:*}; rest=${rest#*:}; w=${rest%%:*}; h=${rest#*:}
  perfil="$(mktemp -d)"
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --user-data-dir="$perfil" --screenshot="$PWD/png/$n.png" --window-size=$w,$h \
    --force-device-scale-factor=2 --virtual-time-budget=3000 "file://$PWD/AgentesTopologia.html?only=$k" 2>/dev/null
  rm -rf "$perfil"
done
ls -l png
