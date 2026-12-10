# Contrato 203: Ponte do WhatsApp: comando de marcar como lida (recusa grupo), linha do tempo do serviço falso e `agentMarkRead` no app

Feature `whatsapp-ritmo` · Wave 1 · Depende de: main `d683e82` · Spec `../spec.md` (R4 no transporte; N4, N7) · Plan `../plan.md` (D4, D5, D13) · Mockup: nenhum (sem tela). **Você não commita.** Worktree `~/Documents/GitHub/meeting-scribe-ritmo-203` (branch `ritmo-203`). Roda em paralelo com o 202: você **não** edita `src/shared/**`, `src/main/whatsapp/atendimento/**`, `src/main/index.ts` nem `src/main/smoke.ts`.

Constituição: `CLAUDE.md` do usuário e o do projeto. Prevalecem sobre este contrato.

## Pré-condições
- `pnpm gates` verde na ponta da `whatsapp-ritmo`.
- Leia: `services/whatsapp-bridge/server.py` (o cabeçalho com as rotas, `presence`, `react`, `do_POST`, `CHAT_ID`, `MESSAGE_ID`, `bridge.store.quoted`, `bridge.health`), `backend_neonize.py` (`send_presence`, `send_reaction`, `build_jid`), `backend_fake.py` (`send_text`, `send_presence`, `presences`, `control` e a ação `presences`), `services/whatsapp-bridge/README.md` (a lista de rotas), `tests/test_server.py` (`test_presence_goes_to_events_and_the_route_only_sends_composing_or_paused` como molde), `tests/test_neonize_backend.py` (`test_send_reaction_and_presence`, o `fake_proto`/`fake_neonize`), `services/whatsapp-bridge/requirements.txt` (a versão do neonize), `src/main/whatsapp/client.ts` (`presence`, `call`, `chatPath`, `okSchema`), `src/main/whatsapp/service.ts` (`agentPresence`, `agentSend`, `chatIdSchema`).
- Confira na versão do neonize fixada em `requirements.txt` o nome e a assinatura do método que manda o recibo de leitura (`mark_read` e o tipo `ReceiptType.READ`, ou o equivalente). Se não existir, **pare e relate**; não troque a versão.

## Superfície

### Ponte (`services/whatsapp-bridge/`)
- `server.py`: rota `POST /chats/:id/read` com corpo `{"messageIds": ["…"]}`, despachada em `do_POST` ao lado de `presence`, num método `read(chat_id, body)`:
  - `chat_id` que termina em `@g.us` → 400 `{"error": "group"}` (N4), antes de qualquer outra conferência e sem chamar o backend.
  - `chat_id` fora de `CHAT_ID`, `messageIds` que não é lista, lista vazia, mais de 20 itens, ou item fora de `MESSAGE_ID` → 400 `{"error": "read"}`.
  - Desconectado → 409 `{"error": "state"}`.
  - Válidos só os ids com `bridge.store.quoted(chat_id, id)` não nulo e `fromMe` falso; nenhum válido → 404 `{"error": "message"}`.
  - `bridge.backend.mark_read(chat_id, targets)` com as mensagens válidas; exceção → 502 `{"error": "read"}` e o log `leitura falhou: <TipoDoErro>` (sem id, sem texto). Sucesso → 200 `{"ok": true, "count": N}`.
  - O comentário do cabeçalho ganha a rota: não é mensagem, não envia texto, recusa grupo, e o app só chama pelo atendimento em "Responder sozinho".
- `backend_neonize.py`: `mark_read(chat_id, targets)` com o método do neonize conferido, o JID da conversa como chat e como remetente (conversa individual), os ids das mensagens e o recibo de leitura.
- `backend_fake.py`: `self.timeline = []`; `send_text` acrescenta `{'kind': 'sent', 'chatId': …, 'id': …}`, `send_presence` acrescenta `{'kind': state, 'chatId': …}` (`'composing'` ou `'paused'`) e `mark_read` acrescenta `{'kind': 'read', 'chatId': …, 'ids': [...]}`, todos sob `self.lock`, na ordem das chamadas; `control('timeline', body)` devolve `{'timeline': list(self.timeline)}`. As listas `sent` e `presences` de hoje continuam iguais.
- `README.md`: a rota nova na lista, com os códigos de erro.

### App (`src/main/whatsapp/`)
- `client.ts`: `markRead(chatId: string, messageIds: string[]): Promise<number>` em `WhatsAppClient` (`POST /chats/${chatPath(chatId)}/read`, valida a resposta `{ ok: true, count: number }`), como `presence`.
- `service.ts`: `agentMarkRead(chatId: string, messageIds: readonly string[]): Promise<boolean>` em `WhatsAppService`, no molde de `agentPresence`: `false` sem chamar o cliente se `chatIdSchema` recusa, se o id termina em `@g.us`, se a lista está vazia, passa de 20 ou tem id fora de `WHATSAPP_MESSAGE_ID_PATTERN`, se não há cliente ou o estado não é `connected`; senão chama `markRead` e devolve `true`, ou `false` em qualquer exceção. Uma linha de log `[whatsapp] mensagens marcadas como lidas pelo agente de atendimento` (sem id, sem texto). Nenhum outro método muda.

## Critérios de aceite
- **CA1** (R4, D4) Dado o serviço rodando com o backend falso conectado e a mensagem recebida `m1` guardada na conversa `5511…@s.whatsapp.net`, quando o teste faz `POST /chats/<id>/read {"messageIds": ["m1"]}`, então a resposta é 200 `{"ok": true, "count": 1}` e `POST /_fake/timeline` devolve um item `{"kind": "read", "chatId": "<id>", "ids": ["m1"]}` [repositório: `server.py` método `read`, `backend_fake.py` `mark_read`/`timeline`] [asserção: status, corpo e o item em `tests/test_server.py`].
- **CA2** (N4) Dado um id de grupo `1203…@g.us` com mensagem guardada, quando o teste chama a rota, então a resposta é 400 `{"error": "group"}` e `timeline` não ganha item `read` [repositório: o teste de `@g.us` no início de `read`] [asserção: status, corpo e o tamanho de `timeline` igual ao de antes em `tests/test_server.py`].
- **CA3** (N4, limites) Dado a rota, quando recebe: `{}`; `{"messageIds": []}`; 21 ids; um id `"../x"`; um id que não está guardado; um id de mensagem minha (`fromMe`); com o serviço desconectado, então as respostas são, nessa ordem, 400 `read`, 400 `read`, 400 `read`, 400 `read`, 404 `message`, 404 `message`, 409 `state`, e nenhum `read` entra na linha do tempo [repositório: `read` em `server.py`] [asserção: cada par status/erro em `tests/test_server.py`].
- **CA4** (D4, neonize) Dado o cliente neonize falso dos testes, quando `mark_read('5511…@s.whatsapp.net', [msg])` roda, então o método de leitura do cliente é chamado uma vez com o id da mensagem, o JID da conversa e o recibo de leitura; com o cliente lançando, a rota responde 502 `{"error": "read"}` e o log tem `leitura falhou:` sem o id [repositório: `backend_neonize.py` `mark_read`] [asserção: os argumentos gravados pelo falso em `tests/test_neonize_backend.py` e o 502 em `tests/test_server.py`].
- **CA5** (D13, ordem) Dado o backend falso, quando o teste chama, nesta ordem, `send_presence('composing')`, `send_text`, `mark_read`, `send_presence('paused')`, então `timeline` tem `kind` `['composing', 'sent', 'read', 'paused']` nessa ordem, e as listas `sent` e `presences` continuam com o mesmo conteúdo de antes do contrato [repositório: `backend_fake.py`] [asserção: a lista de `kind` em `tests/test_server.py`].
- **CA6** (N4, app) Dado `agentMarkRead` com o cliente falso de `test/whatsapp-read.test.ts`, quando chamado com `('1203@g.us', ['a'])`, `('5511@s.whatsapp.net', [])`, 21 ids, um id `'a b'` ou com o estado `'disconnected'`, então devolve `false` e o cliente não recebe chamada; com `('5511@s.whatsapp.net', ['a', 'b'])` conectado, o cliente recebe `POST /chats/5511%40s.whatsapp.net/read` com `{ messageIds: ['a', 'b'] }` e a função devolve `true`; com o cliente lançando, devolve `false` [repositório: `WhatsAppService.agentMarkRead`, `WhatsAppClient.markRead`] [asserção: o booleano e as chamadas registradas em `test/whatsapp-read.test.ts`].
- **CA7** (N7) Dado o código do app depois do contrato, quando o teste procura quem chama `markRead`, então só `agentMarkRead` em `src/main/whatsapp/service.ts` o chama, e `agentMarkRead` não está em nenhum canal de `src/shared/ipc.ts` [repositório: `rg -n "markRead\(" src` e `rg -n "agentMarkRead" src/shared/ipc.ts`] [asserção: o teste lê os arquivos com `readFileSync` e confere as ocorrências em `test/whatsapp-read.test.ts`].

## Invariantes
- `POST /chats/:id/send`, `send-media`, `react` e `presence` não mudam (os testes deles verdes sem mudar asserção).
- Envio com clique continua sem atraso, sem "lida" e sem divisão: `WhatsAppService.send` e `sendMedia` não chamam `markRead`.
- Continua existindo um único caminho que envia sem clique (`agentSend` com a prova do agente); marcar como lida não é envio, não leva prova e nenhum canal do renderer chega a ele.
- Nenhum log com texto de mensagem nem id de mensagem.

## Fora de escopo desta tarefa
- Chamar `agentMarkRead` do atendimento e ligá-lo em `index.ts` (204); "digitando…" prolongado (é do app, 204; a ponte não muda para isso); qualquer tela.

## Gates
- `cd ~/Documents/GitHub/meeting-scribe-ritmo-203 && SMOKE_NO_SANDBOX=1 caffeinate -dimsu pnpm gates`, e a conferência do smoke por arquivo do plan (o smoke não muda neste contrato).
- Testes exigidos: casos novos em `services/whatsapp-bridge/tests/test_server.py` (CA1, CA2, CA3, CA4 parte da rota, CA5) e `tests/test_neonize_backend.py` (CA4); `test/whatsapp-read.test.ts` (novo: CA6, CA7).
