# Contrato 233 — O serviço do atendimento chama o acompanhamento

Feature: atendimento-historico-detalhado · Wave: 4 · Depende de: 229, 231
Constituição: `~/CLAUDE.md`, `README.md`. Caminhos relativos a `apps/desktop/`.

## Contexto mínimo

`createAcompanhamento` (contrato 231, `src/main/whatsapp/atendimento/acompanhamento.ts`) transforma
eventos em atendimentos gravados. Este contrato faz o serviço
(`createAtendimentoService` em `src/main/whatsapp/atendimento/service.ts`) avisá-lo nos pontos
certos. **Regra de ouro (N1 da spec): o serviço continua respondendo, pausando, limitando,
notificando e gravando o log antigo exatamente como hoje.** As chamadas ao acompanhamento são
avisos: nunca esperadas (`void`), nunca dentro de uma condição que decide resposta, e uma falha
delas não muda nada.

## Superfície

- `src/main/whatsapp/atendimento/service.ts`: `AtendimentoServiceDeps` ganha
  `acompanhamento?: ReturnType<typeof createAcompanhamento>` (opcional: sem ele o serviço é o de
  hoje). O runtime por conversa passa a trazer `aguardando`.
- `src/main/index.ts`: criar o acompanhamento com o registro do contrato 228 e injetá-lo.
- `test/atendimento-service.test.ts`: bloco novo; o `harness` aceita um acompanhamento espião.

## Onde avisar

| Ponto do serviço (nomes de hoje) | Aviso |
|---|---|
| `onMessage`, contato, `scheduler.onIncoming` devolve `scheduled` | `chegou(chatId, binding.agentId, { id, at })` |
| `onIncoming` recusa com `disabled` | `pulou(…, { motivo: 'desligado' })` |
| recusa com `paused-all` | `pulou(…, { motivo: 'pausa-geral' })` |
| recusa com `paused` | `pulou(…, { motivo, ate: binding.pausedUntil })`, com `motivo: 'dono-respondeu'` se a pausa em vigor foi posta pelo `onMine` neste processo, senão `'pausada'` |
| recusa com `out-of-hours` | `pulou(…, { motivo: 'fora-do-horario' })` |
| recusa com `rate-limited` | `pulou(…, { motivo: 'limite', limite })` |
| silêncio antes de agendar (`limitHandOff(…, 'silencio')` no `onMessage`) | `pulou(…, { motivo: 'fora-do-horario', limite: 'silencio' })` |
| mensagem de contato barrada pela idade (`message.at < startedAt` ou mais velha que `INCOMING_MAX_AGE_MS`) | se há vínculo com `ligadoEm`, `message.at` é posterior a `ligadoEm` e a mensagem tem no máximo 7 dias: `pulou(…, { motivo: 'antiga' })`. Nada mais acontece com ela |
| `respond`: `current` nulo, releitura `latest` nula, releitura `last` nula ou fora de `auto` antes da 1ª parte | `cancelou(chatId)` |
| `respond`: `handOff(…, 'handed-off', motivo)` em qualquer caminho | `passou(chatId, { detalhe: motivo, tema })` (`tema` só quando veio do modelo) |
| `respond`: `handOff(…, 'failed', motivo)` e a falha sem notificação ("conversa sem envio do agente"), antes da 1ª parte | `falhou(chatId, { detalhe })` |
| `respond`: modo `draft` (linha `drafted`) | `propos(chatId, { tema })` |
| `respond`: `barrier()` barra antes da 1ª parte | `barrou(chatId, { motivo, limite })` com o mesmo mapeamento de cima |
| `respond`: 1ª parte enviada (linha `sent`) | `respondeu(chatId, { tema })` |
| laço das partes interrompido com `run.cut` `'dono'` ou `'contato'`, e `cutByContact` entre partes | `cortou(chatId, por)` |
| `onMine` (mensagem minha que não é eco): `cancelChat` cancelou pendência ou execução | `cancelou(chatId, 'dono')` |
| `onMine`, sempre (também para mensagem minha barrada pela idade, fora de grupo) | `saiu(chatId, message.at)`, depois do `cancelou` |
| `stateChanged` cancela pendência (vínculo desligado, agente trocado, "Pausar todos") | `cancelou(chatId)` |
| `draftSend` deu certo (linha `draft-sent`) | `propostaEnviada(chatId)` |
| `draftDiscard` (linha `draft-discarded`) | `propostaDescartada(chatId)` |
| `stateChanged`: vínculo ligado cujo `ligadoEm` mudou desde o último estado visto | ler as últimas mensagens da conversa (a mesma leitura que `respond` usa) e chamar `ligou(chatId, agentId, ultimas)` |

Não avisar: execução abortada sem linha (`stopped()`), execução em `preparing` substituída por
outra (as mensagens seguem na mesma sequência), falha de envio depois da 1ª parte, `sent-part`,
mensagem de grupo, conversa sem vínculo.

## Critérios de aceite

- CA1: Dado o contato mandando 2 mensagens seguidas e o agente respondendo em modo `auto`, então o
  espião recebe `chegou` 2 vezes e `respondeu` 1 vez, com o `tema` que a resposta falsa trouxe; o
  runtime da conversa mostra `aguardando: { desde, mensagens: 2 }` entre a chegada e a resposta e
  deixa de mostrar depois.
- CA2: Cada linha da tabela "Onde avisar" tem um teste que provoca o ponto e confere o aviso com os
  argumentos exatos (um `it` por linha, com o nome do ponto).
- CA3 (pausa do dono): Dado `pauseOnMyReplyMinutes: 60`, eu respondo na conversa e o contato escreve
  5 minutos depois, então o aviso é `pulou` com `motivo: 'dono-respondeu'` e `ate` igual ao
  `pausedUntil` do vínculo. Dado uma pausa posta por outro caminho (`setPausedUntil` direto), o
  motivo é `'pausada'`. Depois de "Retomar agora" (`resume`) e de uma nova pausa por outro caminho,
  o motivo não fica preso em `'dono-respondeu'`.
- CA4 (mensagem antiga): Dado vínculo com `ligadoEm` = T0 e o serviço criado em T0+2h, quando chega
  uma mensagem de contato com `at` = T0+1h, então nada é agendado, nada é enviado, o log antigo não
  ganha linha e o aviso é `pulou` com `motivo: 'antiga'`. Com `at` anterior a T0, com vínculo sem
  `ligadoEm`, com mais de 7 dias ou em grupo: nenhum aviso.
- CA5 (ligou): Dado o serviço já de pé e um vínculo salvo ligado agora (o `ligadoEm` muda), quando
  `stateChanged` roda, então `ligou` é chamado uma vez com as últimas mensagens da conversa como
  `{ id, at, fromMe }`, sem nenhum texto. No primeiro estado que o serviço vê ao iniciar, `ligou`
  não é chamado para vínculo nenhum. Falha ao ler as mensagens: sem aviso e sem erro.
- CA6 (N1, o serviço não muda): um roteiro com chegada, resposta em duas partes, corte pelo contato,
  pausa do dono, pulo, proposta enviada, limite e passagem roda três vezes: sem acompanhamento, com
  um espião, e com um acompanhamento em que todo método rejeita. Nas três, a lista de mensagens
  enviadas, as linhas do log antigo, as notificações e o runtime (fora `aguardando`) são iguais.
- CA7: Nenhuma chamada ao acompanhamento é esperada antes de um envio: com um acompanhamento cujos
  métodos nunca resolvem, o roteiro do CA1 ainda envia a resposta no mesmo instante do relógio falso.
- CA8: Nenhum texto de mensagem chega ao acompanhamento em nenhuma chamada (o espião confere que os
  argumentos só têm id, hora, `fromMe`, motivo, `detalhe` e `tema`).
- CA9: Todos os testes que já existem em `test/atendimento-service.test.ts` passam sem mudar
  nenhuma asserção.

## Invariantes

- `scheduler.ts`, `log.ts`, `reply.ts`, `store.ts`, `acompanhamento.ts` e `registro.ts` não mudam.
- Nenhuma linha nova, a menos ou diferente no `atendimento-log.jsonl`.
- `skipLog`, `limitHandOff`, `handOff` e as notificações ficam como estão.
- O teste de idade continua sendo o primeiro a barrar a resposta; a leitura de estado a mais para a
  mensagem antiga só acontece para mensagem de contato fora de grupo.

## Fora de escopo

- Telas, smoke, documentação. Guardar pendência em disco. Mudar o padrão da pausa.

## Gates

`pnpm --filter @meeting-scribe/desktop typecheck`, `lint`, `test`, `build`, todos verdes. Não rodar
smoke. Não commitar.

## Adendo 1 (10/12/2026, na implementação; o que o contrato não fixava)

- **"Dono respondeu" x "pausada" (precisa o CA3):** o serviço guarda em memória, por conversa, o
  `pausedUntil` que o `onMine` gravou. O motivo é `dono-respondeu` só quando o `pausedUntil` em
  vigor é exatamente esse valor; em qualquer outro caso, `pausada`.
- **Base do `ligadoEm` (precisa o CA5):** com acompanhamento, o serviço lê o estado uma vez ao ser
  criado só para guardar os `ligadoEm` de base; se um `stateChanged` chegar antes dessa leitura,
  ele vira a base. Assim a primeira ligação feita depois de abrir o app chama `ligou`.
- **Leituras extras permitidas, e só com acompanhamento:** essa leitura inicial do estado; uma
  leitura do estado por mensagem de contato barrada pela idade (fora de grupo); uma leitura das
  últimas mensagens por vínculo que acabou de ser ligado. Sem acompanhamento, nenhuma acontece.
- **Mensagem minha barrada pela idade:** o "há vínculo" vem do último estado visto, sem ler o
  estado de novo; o eco é conferido sem consumir nada.
- **Mensagem antiga com vínculo desligado:** avisa `pulou` com `antiga` do mesmo jeito (basta haver
  vínculo com `ligadoEm`; posterior a `ligadoEm` em sentido estrito; até 7 dias, inclusive).
- **Aviso a mais, aceito:** quando o dono responde com a execução entre as partes de uma resposta,
  o serviço avisa `cortou(chatId, 'dono')` antes do `cancelou(chatId, 'dono')`.
- **Ordem:** o aviso vem antes do `handOff`, `limitHandOff` ou `emit` da mesma ação. Como é
  síncrono e nunca esperado, não muda o que o serviço faz.
- **Fora da tabela, não avisado:** proposta descartada pelo `stateChanged` (vínculo desligado ou
  agente trocado) não chama `propostaDescartada`.
