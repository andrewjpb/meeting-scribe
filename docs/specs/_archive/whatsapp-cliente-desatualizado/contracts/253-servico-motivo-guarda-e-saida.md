# Contrato 253 — Serviço: motivo da recusa, guarda de conta e saída

Feature: whatsapp-cliente-desatualizado · Versão: 0.35.1 · Wave: 1 · Depende de: —
Requisitos da spec: R7, R9 e R10 (a parte do serviço), R11, R12 (a parte do serviço) (DT5, DT6, DT7, DT9). Só Python. Caminhos
relativos a `services/whatsapp-bridge/`.

## Pré-condições
- Spec aprovada em 31/12/2026. Base: a tag `v0.35.0`. O pytest da base passa com 87 e pula 1; ele usa clientes falsos.
- Medido no ensaio, não refaça:
  - Sem conta pareada, `ClientOutdatedEv`, `ConnectFailureEv` e `DisconnectedEv` **não** chegam ao Python. Chega o logger Python
    `whatsmeow.Client`, em ERROR, com `Client outdated (405) connect failure (client version: …)`.
  - Conectado e sem conta, `get_pn_from_lid`, `get_lid_from_pn`, `contact.get_contact` e `contact.get_all_contacts` derrubam o
    processo com um pânico do Go (SIGABRT): **`try/except` não segura**. `get_group_info` e `get_profile_picture` travam por mais
    de 45 s.
  - O caminho real da queda é `GET /chats` (`server.py:475-485`) → `phone_for` (`backend_neonize.py:605`) → `get_pn_from_lid`,
    para cada conversa `@lid`. Também `lookup_name` (`:573`) e `refresh_names` (`:688`).
- `renew_qr` (`server.py:189`) recria o cliente quando o QR sumiu ou venceu, no máximo uma vez a cada 30 s, e espera até 8 s.
- O app manda SIGTERM e, 3 s depois, SIGKILL (`apps/desktop/src/main/whatsapp/process.ts:14,103-108`).

## Superfície

### `backend_neonize.py`
- **Motivo.** Um `logging.Handler` no logger `whatsmeow.Client`, posto no `start` e tirado no `stop`: registro em ERROR ou acima
  cujo `getMessage()` contém `Client outdated` chama `bridge.on_refused('outdated')`. Ele não guarda nem imprime a mensagem.
- **Conta já pareada.** `start` (`:313-325`) registra também `ClientOutdatedEv`: estado `disconnected` e o mesmo motivo.
  `on_failure` (`:365`) com `Reason` 405 faz o mesmo; 402 e os demais seguem como hoje.
- **Guarda.** Marca `self.ready`, falsa ao nascer. Liga só no `ConnectedEv` do cliente **atual** (`self.client is client`), antes
  de qualquer consulta. Desliga em `start`, no começo de `stop` (e portanto em `restart`), em `logout` e nos eventos de sessão
  encerrada, desconectado, banido e falha de conexão.
- **Quem respeita a marca:** `phone_for`, `lookup_name`, `refresh_names`, `photo` (`:653`) e a consulta de contato de
  `presence_from_event` (`:736`). Sem ela, nenhum chama a biblioteca: devolvem `''`, `''`, `None` (sem efeito), `None` e autor
  `None`. O que já está na memória ou no disco (`phones`, `contacts`, a foto guardada) continua respondendo.
- **Trava.** A troca de cliente no `restart` (`:441`) fica sob uma trava própria. As leituras acima pegam o cliente e a marca de
  uma vez, sob a mesma trava, e a soltam **antes** de chamar a biblioteca, para uma chamada presa não segurar o `restart`.
- Comentários que citam a 0.10.0 (`:4`, `:429` e `tests/test_neonize_backend.py:765`) passam à 0.15.0.

### `server.py`
- `Bridge.on_refused(reason)`: aceita só `'outdated'`; guarda em `self.reason`, zera o QR, passa `connected` a `disconnected`
  (os outros estados ficam), acorda quem espera em `qr_ready` e publica `state`.
- `self.reason` volta a `None` em `on_qr`, em `on_state('connected')` e no `logout`. Outros estados não o apagam.
- `health()` (`:265`), e com ele `/health` e o evento `state` de `/events`, ganha `"reason": "outdated"` **só quando há motivo**.
  `/pair` (`:474`) idem. Sem motivo, o corpo é igual ao de hoje, sem o campo.
- `renew_qr`: com motivo, devolve `False` sem recriar; se o motivo chega durante a espera, ela termina na hora.
- `/pair?phone=…` (`:461-471`): com motivo (antes ou depois do `renew_qr`), responde 502 `{"error": "pair", "reason": "outdated"}`
  **sem** chamar `pair_phone`. Falha sem motivo: 502 `{"error": "pair"}`, como hoje.
- **Saída.** O `finally` de `main` (`:804-809`) passa a: ligar um relógio de segurança de 2,5 s que encerra o processo; chamar
  `backend.stop()` numa linha à parte, esperando no máximo 2 s; fechar o banco; descarregar stdout e stderr; `os._exit(0)`. O
  fechamento fica numa função com o `exit` injetável, para o teste não derrubar o pytest.
- Não mexa nas linhas 2 e 764 (outro trabalho em andamento muda essas duas).

### `backend_fake.py` (rotas `POST /_fake/…`, usadas pelo smoke do contrato 257)
| Rota | Corpo | Efeito |
|---|---|---|
| `outdated` | `{"on": true}` | `bridge.on_refused('outdated')`; enquanto ligada, `restart` não entrega QR |
| `outdated` | `{"on": false}` | sem conta, entrega um QR; com conta (`_paired()`), volta a `connected` |
| `no-qr` | `{"on": true}` | o QR some, o estado continua `pairing`, e `restart` não entrega QR |
| `no-qr` | `{"on": false}` | entrega um QR |
| `pair-fail` | `{"on": true}` ou `{"on": false}` | `pair_phone` lança (ou volta a devolver o código fixo) |

Todas respondem `{"ok": true}`. O cabeçalho do arquivo ganha as três linhas de explicação.

### Testes
`tests/test_server.py` e `tests/test_neonize_backend.py`. O `EVENTS` de `test_neonize_backend.py:72` ganha `ClientOutdatedEv`. Os
testes que consultam nome, número ou foto sem conectar (`:141`, `:240`, `:250`, `:263`, `:287`) passam a disparar o
`ConnectedEv` antes; o que eles conferem não muda.

## Critérios de aceite

### Motivo (`tests/test_neonize_backend.py` salvo indicação)
- **CA1.** Dado o backend iniciado com o cliente falso, quando o logger `whatsmeow.Client` recebe em ERROR
  `Client outdated (405) connect failure (client version: 2.3000.1)`, então `on_refused` é chamado uma vez com `'outdated'`.
- **CA2.** Dado o mesmo, quando o logger recebe outro ERROR, ou a mesma frase em WARNING, então `on_refused` não é chamado.
- **CA3.** Dado três `restart()` seguidos, quando chega um registro de recusa, então `on_refused` é chamado uma vez só (o tratador
  não acumula).
- **CA4.** Dado `ClientOutdatedEv`, ou `ConnectFailureEv` com `Reason` 405, então o estado é `disconnected` e o motivo,
  `'outdated'`. Com 402, o estado é `banned` e não há motivo; com 401, `disconnected` e não há motivo.
- **CA5** (`test_server.py`). Dado `on_refused('outdated')`, quando `GET /pair`, então 200 com
  `{"state": "pairing", "qr": null, "code": null, "reason": "outdated"}`; `GET /health` traz `reason: "outdated"`; e um evento
  `state` com o campo sai em `/events`.
- **CA6** (`test_server.py`). Dado nenhum motivo, então `/pair` é exatamente `{"state": …, "qr": …, "code": null}` e `/health` não
  tem a chave `reason`. Os testes de igualdade de hoje (`:74`, `:1065`, `:1072`, `:1125`, `:1159`, `:1172`) passam sem edição.
- **CA7** (`test_server.py`). Dado o motivo marcado e o relógio avançado 10 minutos, quando `/pair` é pedido 5 vezes, então
  `backend.restarts` continua o mesmo.
- **CA8** (`test_server.py`). Dado um `restart` que marca o motivo 0,2 s depois, em vez de entregar QR, quando `/pair`, então a
  resposta sai em menos de 2 s, com o motivo.
- **CA9** (`test_server.py`). Dado o motivo marcado, quando chega um QR novo, ou o estado vira `connected`, então `reason` some de
  `/pair` e de `/health`. Com `on_state('disconnected')`, ele fica.

### Código por número (`tests/test_server.py`)
- **CA10.** Dado o motivo marcado, quando `/pair?phone=5511900000000`, então 502 `{"error": "pair", "reason": "outdated"}` e
  `pair_phone` não é chamado.
- **CA11.** Dado `pair_phone` que lança sem motivo, então 502 `{"error": "pair"}`, sem a chave `reason`, e o log não tem o número.

### Guarda
- **CA12** (`test_server.py`, com o `NeonizeBackend` e um cliente falso cujas consultas registram a chamada). Dado sem conta e duas
  conversas `@lid` guardadas, quando `GET /chats`, então 200 com as duas, sem `phone`, e **nenhuma** consulta à biblioteca.
- **CA13.** Dado sem `ConnectedEv`, quando `phone_for`, `lookup_name` (pessoa, `@lid` e grupo), `refresh_names` e `photo` são
  chamados, então nenhum método do cliente falso é chamado, os retornos são os da superfície e nenhum arquivo aparece em
  `photos/` (o "sem foto" não fica guardado).
- **CA14.** Dado o `ConnectedEv`, então as mesmas chamadas consultam a biblioteca como hoje. Depois de cada um destes, param de
  consultar: `DisconnectedEv`, `LoggedOutEv`, `TemporaryBanEv`, `logout()`, `stop()` e `restart()`.
- **CA15.** Dado um `restart()`, quando o `ConnectedEv` do cliente **antigo** chega atrasado, então a marca continua desligada.
- **CA16.** Dado um número já em `phones` e a marca desligada, então `phone_for` devolve o número guardado.
- **CA17.** Dado dois `restart()` ao mesmo tempo, então o segundo só começa depois do primeiro e, no fim, há um cliente só ligado.
- **CA18.** Dado uma consulta presa na biblioteca noutra linha, quando `restart()`, então ele termina em menos de 3 s.

### Saída (`tests/test_server.py`)
- **CA19.** Dado o serviço num processo à parte, com um módulo `neonize` substituído cujo `disconnect` dorme 60 s e que mantém uma
  linha **não** daemon viva, quando recebe SIGTERM, então o processo termina em até 3 s, com código 0. O mesmo ao fechar o stdin.
- **CA20.** Dado CA19 com uma mensagem gravada antes, então, reaberto, o `messages.db` tem essa mensagem e
  `PRAGMA integrity_check` devolve `ok`.
- **CA21.** Dado o cliente falso, então `test_process_prints_ready_logs_no_message_text_and_dies_with_stdin` (`:171`) passa sem
  edição, com código 0.

### Cliente falso (`tests/test_server.py`)
- **CA22.** Dado cada rota nova da tabela, então ela tem o efeito descrito, ligada e desligada, e `/pair`, `/health` e o pareamento
  por `scan` voltam ao normal depois de desligada.

## Invariantes
- **`session/` é intocável**: `userData/whatsapp/session/` (as mensagens e a sessão) nunca é apagada, recriada nem movida por
  nada desta tarefa. O que "Sair da conta" e "Remover" apagam hoje não muda.
- Nada é baixado fora do PyPI, nem sem hash (`--require-hashes`, `--only-binary=:all:`). Ninguém troca a versão anunciada ao
  WhatsApp, em memória ou em arquivo.
- Nenhum número de telefone, conteúdo de QR, texto de mensagem, token ou chave em arquivo, log, teste, print ou relatório. Os
  testes usam só dados fictícios.
- Nenhum teste nem o smoke encerra um processo que ele mesmo não criou, nem olha a pasta de dados instalada
  (`~/Library/Application Support/Meeting Scribe`). O ambiente Python instalado na máquina não é tocado.
- Esta versão ainda se chama "LAP Reuniões": nenhum texto diz "LAP Workspace".
- Quem implementa trabalha só no worktree dele e não commita. Textos em pt-BR, com só a primeira letra maiúscula. Nenhuma cor
  fora de `apps/desktop/src/renderer/src/design/tokens.css`.
- `VERSION`, porta, token, rotas e códigos HTTP existentes não mudam. Só o cliente é recriado: `restart` não toca nas pastas.
- `bridge_store.py` não muda. O `STOP_JOIN_S` continua até 1,5 s (`tests/test_neonize_backend.py:810`).
- O nível dos logs continua WARNING (`LOG_LOGGERS`, `backend_neonize.py:64`).

## Fora de escopo desta tarefa
- `requirements.txt` e `tools/` (252); `README.md` e `neonize-fixado.json` (254).
- Tudo em `apps/desktop`: repassar o motivo, esperar ao sair, encerrar duplicado e gravar o log durante a execução (255); a tela
  (256); o smoke (257).
- `download_media`, `pair_phone` e os envios: a guarda deste contrato cobre só nome, número, contato, grupo e foto.
- Instalar o neonize ou falar com o WhatsApp de verdade.

## Gates
Só o pytest do serviço cobre este contrato, mas rode todos:

Da raiz do worktree, os passos sem smoke de `apps/desktop/scripts/gates.sh`, todos verdes:

```bash
pnpm --filter @meeting-scribe/desktop typecheck
pnpm --filter @meeting-scribe/desktop lint
pnpm --filter @meeting-scribe/desktop test
pnpm --filter @meeting-scribe/desktop build
# literais de cor: tem de sair vazio
grep -rnE '#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(' apps/desktop/src/renderer/src --exclude=tokens.css
bash apps/desktop/scripts/check-shapes.sh apps/desktop/src/renderer/src
```

E o pytest do serviço (passo 8 do `gates.sh`; o ambiente de teste fica dentro do worktree e não tem o neonize):

```bash
B=services/whatsapp-bridge
[ -x "$B/.venv-test/bin/pytest" ] || { python3 -m venv "$B/.venv-test" && "$B/.venv-test/bin/python" -m pip install -q --isolated --disable-pip-version-check --require-hashes --only-binary=:all: -r "$B/requirements-dev.txt"; }
(cd "$B" && .venv-test/bin/python -m pytest -q -p no:cacheprovider tests)
```

O smoke **não** roda neste contrato: roda uma vez por wave, na integração, com `pnpm gates` inteiro.

## Relatório esperado
1. Arquivos criados e alterados (caminhos), com uma linha do que mudou em cada um.
2. Saída resumida de cada gate (comando, código de saída, totais dos testes).
3. Uma linha por critério de aceite: atendido ou não, e onde está a prova (arquivo e nome do teste, ou comando).
4. Dúvidas, linhas que não batiam com este contrato e qualquer ponto em que a instrução não pôde ser seguida ao pé da letra.
5. O tempo medido em CA19, nos dois casos, e quais testes existentes mudaram (nome e motivo).

## Adendo — devolução 1 (31/12/2026)

A revisão cega aceitou os 22 critérios e apontou três pontos na mesma classe de defeito que este contrato fecha. Entram como
critérios, com a mesma superfície (`backend_neonize.py`, `server.py`, `tests/`), os mesmos invariantes e os mesmos gates.

- **CA23. Conexão atrasada do cliente antigo é ignorada por inteiro.** Dado um `restart` em que o cliente antigo ainda entrega
  um `ConnectedEv` depois da troca, quando o evento chega, então o serviço não chama `me()` nem nenhuma consulta no cliente
  novo, não publica o estado `connected`, não limpa o `reason` e a marca de conta continua desligada. `GET /health` continua
  com o estado e o `reason` de antes do evento. Teste novo em `tests/test_neonize_backend.py`, com o motivo `outdated` ligado
  antes do evento.
- **CA24. Encerramento atrasado do cliente antigo não mexe no novo.** Dado o cliente novo já conectado (marca ligada), quando
  chega do cliente antigo um evento de encerramento (desconexão, logout, falha de conexão, banimento), então a marca do novo
  continua ligada e nenhum estado é publicado. Teste novo, um caso por evento.
- **CA25. Baixar mídia sem conta não chama a biblioteca.** Dado o serviço sem conta pareada e conectada, quando chega o
  pedido de download de mídia de uma mensagem, então a biblioteca não é chamada e a rota responde como as outras rotas que
  exigem conexão respondem hoje (mesmo status e mesmo corpo). Com a conta conectada, o comportamento é o de hoje. Teste novo
  em `tests/test_server.py`, com o cliente falso contando as chamadas.

Fora de escopo deste adendo: reconferir a marca entre as consultas de `lookup_name` (janela residual já registrada).
