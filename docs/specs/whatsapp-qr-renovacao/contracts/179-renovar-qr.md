# Contrato 179 — Renovar o QR do WhatsApp ao pedir Conectar
Feature: whatsapp-qr-renovacao · Wave: 1 · Depende de: —

## Pré-condições
- Spec e plan aprovados pelo Andrew (28/11/2026). Nenhuma tela muda: sem mockup.
- Base `22c488a`. Trabalho em worktree próprio; não tocar na cópia principal.

## Superfície
- `services/whatsapp-bridge/server.py`: `Bridge.on_qr` (~l.145), `Bridge.__init__`, rota `/pair` (~l.388–399), `log()`.
- `services/whatsapp-bridge/backend_neonize.py`: `NeonizeBackend.start/stop` (~l.298, ~l.399), novo `restart()`.
- `services/whatsapp-bridge/backend_fake.py`: novo `restart()` que emite um QR novo (texto diferente do anterior).
- `services/whatsapp-bridge/tests/`: casos novos (pytest).
- `apps/desktop/src/main/whatsapp/process.ts`: gravação do `bridge.log`; `apps/desktop/src/main/whatsapp/install.ts` só se precisar do caminho em `WHATSAPP_PATHS`.
- Teste vitest para o log (pode ser um teste da função pura de truncar/anexar).
- `README.md` (seção WhatsApp: uma frase sobre o QR renovar e sobre o `bridge.log`) e `services/whatsapp-bridge/README.md`.

## Critérios de aceite
- CA1: Dado a ponte com backend falso, estado `pairing` e o primeiro QR da sessão emitido há 70 s (relógio injetável ou `monkeypatch` de `time.monotonic`), quando `GET /pair` sem telefone, então o backend recebe `restart()` uma vez, a resposta tem `state` não `connected`, e em seguida `Bridge.qr` é o QR novo emitido pelo falso. Dado o primeiro QR com 55 s, NÃO reinicia. Dado um segundo QR (a sessão já emitiu dois) com 30 s, reinicia; com 15 s, não.
- CA2: Dado o mesmo cenário com QR emitido há 10 s, quando `GET /pair`, então `restart()` NÃO é chamado e a resposta traz o QR atual.
- CA3: Dado `Bridge.qr is None` e estado `disconnected` (ponte subiu sem conta e o whatsmeow desistiu), quando `GET /pair`, então `restart()` é chamado uma vez.
- CA4: Dado que houve um `restart()` há menos de 30 s, quando `GET /pair` de novo com QR ainda ausente, então `restart()` NÃO é chamado de novo; passados 30 s, é.
- CA5: Dado estado `connected`, quando `GET /pair`, então `restart()` nunca é chamado (N2).
- CA1b (R7): Dado estado `pairing` e o evento de QR lido sem erro recebido há 10 s, quando `GET /pair` com o QR vencido, então `restart()` NÃO é chamado; recebido o evento de erro de pareamento, ou passados 90 s, volta a reiniciar. O backend falso expõe um jeito de simular o evento de QR lido.
- CA6: Dado `GET /pair?phone=5511999999999` com QR ausente há mais de 50 s, então o reinício de CA3 acontece antes de `pair_phone` (R4); com a ponte `connected`, `pair_phone` é chamado direto como hoje.
- CA7: `NeonizeBackend.restart()` chama `stop()` e depois `start(bridge)` no mesmo objeto, sem apagar nada em `--data-dir` (N1). O implementador registra no relatório o teste manual: com a ponte real sem conta ligada há mais de 3 min, `/pair` faz aparecer um QR novo em até 10 s. Se `client.disconnect()` não liberar a thread do `connect`, aplicar a alternativa do plan (reinício do processo em `service.ts.pair()` com o mesmo limite de 30 s) e dizer isso no relatório; os CA1–CA6 continuam valendo pelo backend falso.
- CA8: Dado o processo da ponte saindo com código 1 e 5 KB de stderr acumulado, quando o `exit` dispara, então `userData/whatsapp/bridge.log` recebe uma entrada `[AAAA-MM-DDTHH:MM:SS] saída <código>` seguida dos últimos 4000 caracteres do stderr; com o arquivo já em 200 KB, o início é cortado para o total ficar em até 200 KB (teste unitário da função de anexar/truncar).
- CA9: os cabeçalhos que o main escreve em `bridge.log` não têm qr, token nem telefone; e (R8) todo trecho de stderr gravado passa por máscara de sequências de 8 ou mais dígitos (teste vitest: `"paired 5511999998888@s.whatsapp.net"` vira `"paired …@s.whatsapp.net"`); a ponte configura o logger do neonize em WARNING (teste pytest ou asserção no `start`).
- CA10: `pnpm gates` na raiz do repo termina `gates ok` (smoke com os mesmos checks do WhatsApp verdes; `expectedShots` inalterado).

- CA11: `on_state('connected')` acorda quem espera em `/pair` (a espera de até 8 s termina na hora quando o reinício conecta direto). O `join` do `stop()` do backend real é de no máximo 1,5 s, para o desligamento pela app (SIGTERM com 3 s até SIGKILL) ainda fechar o store.

## Invariantes
- `/pair` continua respondendo `{state, qr, code}` com os mesmos campos; a tela (`WhatsAppSection.tsx`) não muda.
- `logout` (`server.py` ~l.300–317) continua apagando a pasta inteira; o `restart()` não passa por ali.
- A porta, o token e as conexões SSE de `/events` sobrevivem ao reinício dentro do processo.
- Nenhum arquivo novo dentro de `apps/desktop/out/` ou `dist/`; nenhuma dependência nova no `requirements.txt`.

## Fora de escopo desta tarefa
- Mudança de tela, texto novo no quadro cinza, exibição do log no app.
- Qualquer item da frente `whatsapp-arquivos` (174–178).

## Gates
- `pnpm gates` na raiz (rodar com `caffeinate -d -i -u -t 1800 &` em paralelo; antes, confirmar que não há outro smoke: `ps -axo pid,comm,args | awk '$2 ~ /Electron|bash/ && $0 ~ /--smoke|gates\.sh|release\.sh/'`).
- Testes novos exigidos: pytest para CA1–CA6 (backend falso) e vitest para CA8.
