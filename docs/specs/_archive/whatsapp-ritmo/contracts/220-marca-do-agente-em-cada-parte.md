# Contrato 220: a marca do agente em cada mensagem curta, e o passo `meio` do smoke sem corrida

Feature `whatsapp-ritmo` (arquivada) · Correção pós-auditoria, antes da versão 0.31.0 · Depende de: 202 a 208 · Origem: defeito D-1 da `../auditoria-prints.md` (print 07) e o parecer da revisão cega do 208 sobre o passo `meio`. **Você não commita.**

## Problema

1. **D-1 (produto).** Numa resposta dividida em mensagens curtas, só a primeira leva a marca "<agente> · HH:MM" no balão. As seguintes saem sem marca, como se o dono da conta tivesse escrito. Causa: o motor grava uma única linha `sent`, com o id da primeira parte (`src/main/whatsapp/atendimento/service.ts`, laço de envio, `if (index === 0)`), e a marca do balão vem de `agentMessageIds` (`src/renderer/src/features/atendimento/status.ts`), que só conhece os ids das linhas `sent` e `draft-sent`.
2. **Corrida no smoke.** O passo `meio` de `ritmoChecks` entrega a mensagem do contato "entre a 1ª e a 2ª parte" consultando a linha do tempo do WhatsApp falso a cada 20 ms, numa janela de 230 a 420 ms. Sob carga, a 2ª parte entra em envio antes e o check falha sem defeito de produto.

## Pré-condições

- `main` local com os contratos 202 a 208 (a spec já está em `docs/specs/_archive/whatsapp-ritmo/`).
- Nenhuma tela nova: o balão já existe; só passa a mostrar a marca que faltava.

## Superfície

- `apps/desktop/src/shared/atendimento.ts`: a ação nova `sent-part` em `ATENDIMENTO_LOG_ACTIONS` (e no esquema, se ele enumerar as ações à parte).
- `apps/desktop/src/main/whatsapp/atendimento/service.ts`: no laço de envio, depois de cada parte de índice maior que zero enviada com sucesso, gravar uma linha `sent-part` com o `messageId` daquela parte e o mesmo agente. Nada mais muda no laço.
- `apps/desktop/src/renderer/src/features/atendimento/status.ts`: `agentMessageIds` passa a aceitar `sent-part`. `REPLY_ACTIONS` e `repliesToday` não mudam.
- Onde o histórico é montado (`features/atendimento/AtendimentoLog.tsx`, `format.ts` e qualquer outro consumidor das linhas do log que você achar por grep de `AtendimentoLogEntry`, `ATENDIMENTO_LOG_ACTIONS` e `'sent'`: histórico das Automações, dados dos Boards, ferramentas do Assistente, contadores): a linha `sent-part` não vira linha na tela, não conta como resposta e não entra em total nenhum. Liste no relatório cada consumidor encontrado e o que fez em cada um.
- `services/whatsapp-bridge/backend_fake.py` (só o falso; `backend_neonize.py` e `server.py` não mudam, a não ser que o roteamento de `/_fake/` exija, o que hoje não exige): um controle novo `POST /_fake/arm-incoming` com `{chatId, text}`. Armado, o falso entrega essa mensagem como recebida daquela conversa logo depois de registrar o **próximo** `send_text` para a mesma conversa, uma única vez, e a linha do tempo (`/_fake/timeline`) mostra `sent` antes do `incoming`. Envio para outra conversa não dispara. Depois de disparar, desarma.
- `services/whatsapp-bridge/tests/`: testes do controle novo.
- `apps/desktop/src/main/smoke.ts`, só dentro de `ritmoChecks`: (a) o passo `meio` arma o controle antes de provocar a resposta longa e deixa de consultar a linha do tempo para acertar o momento; as três asserções (`segundaNaoSaiu`, `cancelada`, `novaRespondida`) ficam iguais; (b) o passo `sequencia` ganha duas asserções: os dois balões da resposta dividida mostram a marca do agente, e o log tem uma linha `sent` e uma `sent-part` para aquela resposta.
- Testes em `apps/desktop/test/` (os arquivos de teste do motor, do `status` e do histórico que já existem).
- Docs: `docs/specs/_archive/whatsapp-ritmo/auditoria-prints.md` (o veredito do print 07 e o D-1 passam a "corrigido no contrato 220", com o print novo conferido; a pendência 12 e a nota sobre a corrida do `meio`, se houver, são atualizadas) e `docs/telas/README.md` (a legenda do quadro 07 deixa de dizer que só a primeira mensagem leva a marca). Se o guia do app ou o README disserem algo sobre a marca, conferir e ajustar.

## Critérios de aceite

- **CA1.** Dado "Responder sozinho" e uma resposta que o motor divide em 2 partes, quando as duas saem, então o log da conversa tem exatamente uma linha `sent` com o `messageId` da 1ª parte e uma linha `sent-part` com o `messageId` da 2ª, as duas com o mesmo `agentId` e `chatId`. Teste no arquivo de testes do motor.
- **CA2.** Dado uma resposta em 3 partes, então há uma `sent` e duas `sent-part`, `scheduler.recordSent` foi chamado uma vez, o limite por hora da conversa conta 1 e `repliesToday` devolve 1.
- **CA3.** Dado que o envio da 2ª parte falha, então não existe `sent-part` para ela e o resto acontece como hoje (a conversa passa para a pessoa com `failed`).
- **CA4.** Dado um corte entre a 1ª e a 2ª parte (o contato escreve, ou o dono responde), então nenhuma `sent-part` é gravada para as partes que não saíram.
- **CA5.** Dado uma resposta de uma mensagem só, então o log é o de hoje: uma `sent`, nenhuma `sent-part`. O envio pelo clique ("Enviar" da proposta) continua gravando só `draft-sent`.
- **CA6.** `agentMessageIds` devolve o agente para os ids de `sent`, `draft-sent` e `sent-part`; uma linha `sent-part` sem `messageId` é ignorada. Teste em `test/renderer/atendimento-status.test.ts`.
- **CA7.** Dado um log com `sent` e `sent-part` da mesma resposta, o histórico da conversa e o das Automações mostram uma linha só para aquela resposta, com o mesmo texto de hoje. Teste de renderização.
- **CA8.** Dado um log com linhas `sent-part`, a contagem que o agendador semeia ao abrir o app (por hora e por dia) conta só as `sent`. Teste.
- **CA9.** WhatsApp falso: armado para a conversa A, um `send_text` para B não dispara; o primeiro `send_text` para A entrega a mensagem uma vez, com `sent` antes de `incoming` na linha do tempo; um segundo `send_text` para A não entrega de novo. Testes em `services/whatsapp-bridge/tests/`.
- **CA10.** `pnpm gates` na raiz termina com "gates ok", 356 PNGs (o número não muda) e nenhum `"ok": false`; no `report.json`, `ritmo.sequencia` traz as duas asserções novas verdadeiras e `ritmo.meio` continua com as três de antes. O passo `meio` não tem mais consulta periódica à linha do tempo para acertar o momento.
- **CA11.** No print novo `whatsapp-ritmo-conversa-curtas-light.png`, os dois balões da resposta dividida mostram "<agente> · HH:MM"; a auditoria e a legenda de `docs/telas` dizem isso.

## Invariantes

- Nenhum canal IPC novo; a contagem de canais recusados com o app bloqueado fica a mesma.
- Uma resposta dividida continua contando como **uma** resposta em todo limite e em todo total mostrado.
- Log antigo, sem `sent-part`, abre e aparece como hoje.
- Nenhuma asserção existente do smoke é removida ou afrouxada; `settingsChecks`, `atendimentoChecks` e `assistenteAtendimentoChecks` não mudam.
- O backend real (`backend_neonize.py`) não muda.

## Fora de escopo desta tarefa

- As pendências 1 a 12 da auditoria, fora o D-1 e a corrida do passo `meio`.
- Qualquer mudança de texto de tela, de mockup ou de versão do app.
- Marcar retroativamente respostas divididas enviadas antes desta correção (o log delas não tem os ids).

## Gates

- De `apps/desktop`: os dois typechecks, o lint, `npx vitest run` inteiro, os passos 6 e 7 de `scripts/gates.sh`. Do serviço: o pytest de `services/whatsapp-bridge`.
- Gate completo: `pnpm gates` na raiz do worktree, com a tela livre e um smoke por vez.
