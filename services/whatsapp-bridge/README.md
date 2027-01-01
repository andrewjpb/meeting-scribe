# Serviço local do WhatsApp (experimental)

> **Antes de conectar o seu WhatsApp.** Este recurso usa um cliente não oficial do WhatsApp (neonize/whatsmeow).
> O WhatsApp pode suspender ou bloquear o seu número, de forma temporária ou definitiva, sem aviso. A LAP não tem
> como desfazer um bloqueio. Use por sua conta e risco.

Serviço pequeno em Python que o LAP Reuniões instala e liga no próprio Mac para ler as suas conversas do
WhatsApp e enviar mensagens **só quando você clica em "Enviar"**. Nada vai para servidor da LAP: a sessão do
WhatsApp e as mensagens ficam em `~/Library/Application Support/Meeting Scribe/whatsapp/`.

## Como o app usa

- **Instalar** (Configurações › Contas › WhatsApp, depois de aceitar o aviso): o app cria um ambiente Python
  isolado em `userData/whatsapp/venv` com o `python3` do sistema (3.12 ou mais novo) e instala
  `requirements.txt` com `pip install --require-hashes`, só do PyPI. A rede do PyPI só é usada aqui e ao refazer o ambiente (abaixo).
- **Ligar**: o app sobe `server.py` como processo filho (morre junto com o app), em `127.0.0.1` e numa porta
  livre. Toda rota exige `Authorization: Bearer <token>`; o token fica num arquivo 0600 que o app cria.
  Contrato 255: antes de subir, o app encerra um serviço desta instalação que tenha sobrado de outra execução e, se a lista
  `requirements.txt` do app é outra que a instalada (o SHA-256 dela fica em `installed.json`), refaz o ambiente: monta o novo em
  `venv.novo`, confere as versões e só então troca as pastas. Precisa de internet; se falhar, o ambiente de antes continua no
  lugar, o serviço não sobe e a tela oferece "Tentar de novo". A pasta `session/` (a sessão e as mensagens) nunca é tocada.
- **Desligar** (ou fechar o app): SIGTERM, e o serviço sai em até 3 s, mesmo com o neonize travado; passou disso, SIGKILL.
- **Parear**: o app mostra o aviso de risco de novo e só depois desenha o QR code que vem de `GET /pair`.
  Contrato 179: o WhatsApp desiste do QR depois de uns minutos; quando o QR sumiu ou venceu (o primeiro código com mais de
  65 s, os seguintes com mais de 25 s) e a conta não está conectada, `GET /pair` recria o cliente do WhatsApp dentro do
  processo (porta, token e `/events` continuam; a sessão e as mensagens ficam) e um QR novo sai em poucos segundos. No
  máximo uma vez a cada 30 s, e nunca nos 90 s depois de o celular ler o QR.
- **Log**: o app grava o stderr do serviço em `userData/whatsapp/bridge.log`, linha a linha, enquanto ele roda, entre
  `[data] início` e `[data] saída <código>`; o arquivo fica em até 200 KB, e toda sequência de 8 ou mais dígitos sai mascarada
  (`…`). O log do neonize e do whatsmeow fica em WARNING (em INFO ele imprime os números).
- **Sair da conta** (`POST /logout`) apaga a sessão e as mensagens guardadas. **Remover** apaga também o ambiente.

## Rotas

| Rota | O que faz |
|---|---|
| `GET /health` | versão e estado: `pairing`, `connected`, `disconnected` ou `banned`; contrato 253: com `reason: "outdated"` quando o WhatsApp recusou a versão deste cliente (sem `reason`, não houve recusa) |
| `GET /pair` | QR code em texto (renova o QR vencido, contrato 179); com `?phone=5511…`, o código de pareamento por número. Contrato 253: com a versão recusada, vem `reason: "outdated"` e nenhum QR, e o pedido por número responde 502 `{"error": "pair", "reason": "outdated"}`; outra falha do pedido por número, 502 `{"error": "pair"}` |
| `POST /logout` | sai da conta e apaga a sessão |
| `GET /chats` | conversas: id, nome, pessoa ou grupo, última mensagem, não lidas |
| `GET /chats/:id/messages?before&limit` | mensagens (texto, autor, hora, tipo; mídia como metadado, com `downloadable` e, no áudio, `seconds`; contrato 34: `replyToId` e `replyPreview` na resposta, `reactions: [{emoji, count, mine}]` na reagida) |
| `GET /chats/:id/messages/:msg/media` | os bytes da imagem, do vídeo, do áudio, do documento (com o mime que a mensagem declara) ou da figurinha (`image/webp`), contrato 148 para os dois últimos (até 64 MB, guardados 7 dias em `media/`); 404 sem as chaves do download, 410 quando o WhatsApp não tem mais o arquivo, 413 acima do limite. Sem a conta conectada, 409 `{"error": "state"}` (a mídia já guardada em `media/` continua saindo); por isso uma mídia que já expirou no WhatsApp aparece como indisponível, e não como expirada, até a conta conectar |
| `GET /chats/:id/photo` | foto de perfil como data URL (até 512 KB, guardada 7 dias em `photos/`), ou `null` |
| `GET /search?q` | busca no texto das mensagens guardadas |
| `POST /chats/:id/send` | envia um texto; responde com o id da mensagem. Contrato 34: com `replyToId`, sai como resposta citando a mensagem guardada (id que não está guardado, ou de grupo sem quem mandou, sai sem citação) |
| `POST /chats/:id/messages/:msg/react` | contrato 34: `{emoji}` com um dos 6 fixos (👍 ❤️ 😂 😮 😢 🙏); vazio tira a sua. Responde com as reações juntas da mensagem; 404 se ela não estiver guardada |
| `POST /chats/:id/presence` | contrato 34: `{state: "composing" \| "paused"}`, o "digitando…" da sua conta. Não é mensagem; o app só chama com "Mostrar quando estou digitando" ligado |
| `POST /chats/:id/read` | contrato 203: `{messageIds: ["…"]}`, de 1 a 20 ids, marca como lidas (o recibo de leitura) as mensagens recebidas e guardadas da conversa; responde `{ok: true, count}`. Não é mensagem e não envia texto; o app só chama pelo atendimento do Assistente em "Responder sozinho". Grupo (`@g.us`): 400 `{error: "group"}`; conversa ou lista fora do padrão: 400 `{error: "read"}`; desconectado: 409 `{error: "state"}`; nenhuma mensagem recebida guardada entre os ids: 404 `{error: "message"}`; falha do WhatsApp: 502 `{error: "read"}` |
| `POST /chats/:id/send-media` | contrato 39: envia uma imagem (JPEG/PNG/WebP/GIF, até 16 MB) ou um vídeo (MP4/MOV, até 64 MB); os bytes no corpo, o tipo em `X-Media-Mime`, o nome em `X-Media-Name` e a legenda em `X-Caption` (os dois com `encodeURIComponent`). O tipo declarado tem de bater com os primeiros bytes (400); acima do limite, 413; falha do WhatsApp, 502. O eco entra na conversa como mídia baixável |
| `GET /events` | SSE com as mensagens novas e as mudanças de estado; contrato 34: `reactions` (as reações juntas de uma mensagem) e `presence` (`{chatId, state, author}`, alguém digitando; o app apaga o aviso depois de 10 s sem novo evento) |

O serviço nunca envia nada sozinho, não baixa mídia sozinho (só quando o app pede: no clique da pessoa em "Baixar" ou "Transcrever", ou quando o Assistente precisa de uma imagem, um PDF, um áudio ou um vídeo para responder, com "A IA pode abrir imagens e transcrever áudios" ligado em Configurações › Claude, ou quando chega áudio ou imagem numa conversa atendida com "Ler imagens e áudios desta pessoa" ligado) e não
manda recibo de leitura sozinho (só pela rota `read`, contrato 203). Mensagens gravadas antes do contrato 37 (documento e figurinha: antes do contrato 148) não têm as chaves do download e não baixam. Logs não levam texto de
mensagem.

O "digitando…" dos outros (contrato 34) pode não chegar enquanto o WhatsApp não tratar a conta como disponível; o
serviço não marca a conta como disponível sozinho, porque isso muda o "online" que os contatos veem e as notificações do
celular.

## Desenvolvimento

`backend_fake.py` é o cliente falso (sem neonize, sem rede) usado pelos testes e pelo smoke do app. Os testes
rodam no `apps/desktop/scripts/gates.sh`, num ambiente próprio em `.venv-test/` com `requirements-dev.txt`:

```bash
python3 -m venv .venv-test && .venv-test/bin/pip install --require-hashes -r requirements-dev.txt
.venv-test/bin/python -m pytest -q tests
```

Licenças: o neonize 0.15.0 é Apache-2.0 e embute o whatsmeow, MPL-2.0. O app é MIT e não copia código de
nenhum dos dois; o serviço só os instala no Mac de quem pediu.

Pré-requisito do neonize no Mac: a `libmagic` (`brew install libmagic`), usada pelo `python-magic`.

Só para enviar vídeo (contrato 39): o `ffmpeg` e o `ffprobe` (`brew install ffmpeg`), procurados no PATH, em `/opt/homebrew/bin` e em `/usr/local/bin`; a duração e a miniatura saem deles, localmente. Sem eles, `send-media` de vídeo responde 503 `{"error": "ffmpeg"}` e o app explica como instalar; imagem e texto não precisam do ffmpeg.

## Atualizar a biblioteca do WhatsApp

O WhatsApp recusa versões antigas do cliente com o erro 405 ("Client outdated"): o QR code para de chegar até o neonize
ser atualizado. Ao gerar uma versão, o `release.sh` avisa quando a biblioteca fixada passa de 60 dias.

1. Ver a versão nova e a data dela em `https://pypi.org/project/neonize/`.
2. Dentro de `services/whatsapp-bridge/`, gerar a lista com os hashes num arquivo temporário e só trocar se der certo (o
   redirecionamento direto para a lista a zera se o script falhar):

   ```bash
   python3 tools/gerar_requirements.py <versão> > requirements.novo.txt && mv requirements.novo.txt requirements.txt
   ```

   Antes de gerar, conferir que o `pip` da máquina não tem repositório extra: `python3 -m pip config list` não mostra
   `index-url`, `extra-index-url` nem `find-links`, e a variável `PIP_CONFIG_FILE` não está definida.

   Uma dependência exclusiva de Python antigo pode ficar de fora da lista: o `pip` avalia os marcadores pelo Python que roda o
   script, e não pelo `--python-version`. Rodar o script com o Python mais antigo aceito (3.12) e conferir a lista instalando nos
   dois extremos (o 3.12 e o mais novo da lista), em ambientes descartáveis.

3. Conferir os hashes sem instalar, num ambiente descartável:

   ```bash
   pip install --dry-run --require-hashes --only-binary=:all: -r requirements.txt
   ```

4. Atualizar `neonize-fixado.json` com a versão e a data.
5. Atualizar as versões citadas em `apps/desktop/src/main/whatsapp/install-test.ts` (o teste acusa se esquecer).
6. Rodar o pytest e, com um aparelho de teste e sem parear, ver se o QR chega.
7. Publicar: quem já instalou tem o ambiente refeito sozinho ao ligar o WhatsApp, sem perder as mensagens.
