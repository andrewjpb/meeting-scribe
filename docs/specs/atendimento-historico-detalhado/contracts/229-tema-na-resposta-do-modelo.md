# Contrato 229 — Tema na resposta do modelo

Feature: atendimento-historico-detalhado · Wave: 2 · Depende de: 227
Constituição: `~/CLAUDE.md`, `README.md`. Caminhos relativos a `apps/desktop/`.

## Contexto mínimo

O agente de atendimento do WhatsApp responde com um JSON: `{"acao":"responder","texto":"…"}` ou
`{"acao":"passar","motivo":"…"}`. O produto quer, na **mesma chamada**, um tema curto do
atendimento (até `ATENDIMENTO_TEMA_MAX` = 60 caracteres, constante do contrato 227), para mostrar
no histórico. Este contrato só faz o modelo devolver o tema e o motor entregá-lo; ninguém o grava
ainda.

## Superfície

- `src/main/whatsapp/atendimento/reply.ts`: `buildReplyPrompt` (as linhas de formato do
  `systemPrompt`), `parseReplyDecision`, tipos `ReplyDecision` / `ReplyOutcome`.
- `test/fixtures/fake-claude.mjs` e `test/fixtures/fake-acp-agent.mjs`: as respostas falsas do
  atendimento passam a trazer `tema`.
- `test/atendimento-reply.test.ts`.

## Critérios de aceite

- CA1: O `systemPrompt` de `buildReplyPrompt` pede os dois formatos com o campo a mais:
  `{"acao":"responder","texto":"…","tema":"…"}` e `{"acao":"passar","motivo":"…","tema":"…"}`, e
  uma instrução, em português, de que o tema é o assunto da conversa em até 60 caracteres, sem nome
  de pessoa, sem telefone e sem copiar a mensagem.
- CA2: Dado `{"acao":"responder","texto":"Oi","tema":"Orçamento de site"}`, então
  `parseReplyDecision` devolve `{ acao: 'responder', texto: 'Oi', tema: 'Orçamento de site' }`.
- CA3: Dado `{"acao":"passar","motivo":"pediu desconto","tema":"Negociação de preço"}`, então o
  resultado tem `acao: 'passar'`, o `motivo` como hoje e `tema: 'Negociação de preço'`.
- CA4: Sem `tema`, com `tema` vazio, só espaços, número, objeto ou `null`: a decisão é a mesma de
  hoje e **não tem** a chave `tema`. Nunca vira `falhou` por causa do tema.
- CA5: `tema` com quebras de linha e espaços repetidos vira uma linha só (mesmo tratamento do
  `motivo`); com 200 caracteres é cortado em 60, sem espaço no fim.
- CA6: O JSON dentro de cerca de código continua aceito, com `tema`.
- CA7: `generateReply` devolve o `tema` no `ReplyOutcome` quando o modelo o manda; nos caminhos que
  não chamam o modelo (mídia sem a opção da conversa, imagem não suportada) e em `falhou`, não há
  `tema`.
- CA8: `fake-claude.mjs`, no ramo do atendimento ("Você responde mensagens de WhatsApp"), devolve
  `tema` fixo `"Assunto de teste"` em todas as variantes que hoje devolvem `acao: 'responder'`; o
  `fake-acp-agent.mjs` idem no ramo do atendimento. Nenhum outro ramo dos dois arquivos muda.
- CA9: O teste de agente (`testAgent`, que devolve `decision`) continua passando e passa a carregar
  o `tema` quando há.

## Invariantes

- `texto` (até `REPLY_TEXT_MAX`), `motivo` (corte em 200 e o padrão "o agente passou a conversa") e
  a regra de `null` → `falhou` não mudam.
- `REPLY_TIMEOUT_MS`, o `purpose` e o modelo da chamada não mudam. Nenhuma chamada extra ao modelo.
- `service.ts` não é tocado: ele continua ignorando o `tema` até o contrato 231.

## Fora de escopo

- Gravar o tema; mostrar o tema; tema para atendimentos antigos.

## Gates

`pnpm --filter @meeting-scribe/desktop typecheck`, `lint`, `test`, `build`, todos verdes. Não rodar
smoke. Não commitar.
