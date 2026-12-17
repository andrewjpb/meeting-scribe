# Contrato 239 — Cartão da conversa: Retomar, "Retomar agora" no Ligar e "Pausar quando eu responder"

Feature: assistente-edita-atendimento · Wave: 2 · Depende de: 238 (mesmos arquivos do cartão; parte da main já com 238)
Requisitos da spec: R7, R8, R9 (R10 é do prompt, contrato 241). Desenho aprovado:
`docs/specs/assistente-edita-atendimento/mockups/AssistenteEditaAtendimento.html`, quadros 04, 04e, 05 e 06 (textos,
ordem, estados, o cartão depois do clique). Caminhos relativos a `apps/desktop/`.

## Superfície
- `src/shared/assistant.ts`: `ATENDIMENTO_CONVERSA_ACOES` (~712) ganha `retomar` e `pausa-resposta`;
  `ChatActionAtendimentoConversa` (~732-756) ganha `retomar: boolean` (só no `ligar`) e `pausaResposta: number | null`
  (só em `pausa-resposta`, minutos 0–1440); `AtendimentoConversaHoje` ganha `pauseOnMyReplyMinutes`; pedido do clique e
  textos de resultado (~1049-1075, `atendimentoLigadoText` ~1060).
- `src/main/chat/actions.ts`: schema do bloco de conversa (~478-492, `.refine` por ação), `resolveAtendimentoConversa`
  (~1327-1378), `hojeDeConversa`/`mesmoHoje`/`nadaMuda` (~1297-1319), execução `atendimentoConversa` (~2314-2388), tipo das
  dependências (~1973-1983).
- `src/main/chat/store.ts`: schema persistido do cartão de conversa (~641-705), lendo cartões antigos sem os campos novos.
- `src/main/index.ts`: SÓ a montagem das dependências do chat (~2469-2480), para passar o `resume` do serviço de
  atendimento (`service.ts:1046-1055`).
- Renderer (`src/renderer/src/features/chat/`): `AtendimentoCards.tsx` (`AtendimentoConversaCard` ~187-266),
  `atendimentoCard.ts` (`hojeDepoisTexto` ~127, `podeConfirmar` ~156, pedido ~101-123), `chatStore.ts` (~633-653).
- Testes: `test/assistant-atendimento-conversa.test.ts`, `test/renderer/chat-atendimento-conversa.test.tsx`,
  `test/renderer/atendimento-card.test.ts` (acrescentar casos; os que existem continuam passando).
- NÃO tocar: `src/main/claude-cli/chat.ts`, `src/main/chat/sources.ts`, `src/main/whatsapp/**`, `ActionCards.tsx`.

## O bloco
O mesmo bloco `atendimento-conversa` de hoje, com `acao` podendo ser também `retomar` ou `pausa-resposta`. Em
`pausa-resposta`, a chave `pausaResposta` (inteiro 0–1440; 0 = "Não pausar") é obrigatória. Em `ligar`, `retomar`
(booleano) é opcional.

## Critérios de aceite
- CA1. `ligar` numa conversa já ligada com pausa que ainda vale: a proposta tem `retomar: true` por padrão (ou o valor do
  bloco), o "Hoje" mostra "pausado até HH:MM" e o "Depois" mostra "sem pausa" quando `retomar` é verdadeiro. Sem pausa
  vigente, `retomar` é `false` e a nota de pausa não aparece.
- CA2. No clique do `ligar` com `retomar: true`: grava como hoje e chama `resume` (que limpa a pausa e grava `resumed`).
  Resultado: "Ligado em <modo>, sem pausa." Com `retomar: false` e pausa vigente: "Ligado em <modo>; continua pausado até
  HH:MM." O resultado NUNCA diz só "ligado" quando a pausa continua.
- CA3. `retomar`: sem atendimento na conversa → `error` como as outras ações sem atendimento; sem pausa vigente →
  "Nada muda: a conversa não está pausada."; com pausa → cartão com a frase fixa "Retomar não envia nada e não responde o
  que chegou durante a pausa." e, no clique, `resume`; resultado "Atendimento retomado.".
- CA4. `pausa-resposta`: mostra "Pausar quando eu responder" com "60 min → Não pausar" (ou "→ N min"); com o mesmo valor de
  hoje → "Nada muda"; no clique grava por `saveBinding` o vínculo de hoje com só `pauseOnMyReplyMinutes` diferente.
  Resultado: com 0 "Não pausa mais quando você responde."; com N "Pausa N min quando você responde.".
- CA5. Valor fora de 0–1440 no bloco: bloco inválido. No cartão, o controle "Pausar | Não pausar" (segmentado que já
  existe) e, em "Pausar", o campo de minutos com os mesmos limites do painel (`status.ts:193`).
- CA6. `mesmoHoje`/`nadaMuda` passam a considerar a pausa e o `pauseOnMyReplyMinutes`, sem mudar o resultado das ações
  que já existiam nos casos de hoje.
- CA7. Cartões gravados antes desta versão abrem sem erro (campos novos ausentes = padrão).
- CA8. Bloqueado: recusado como os outros cartões de atendimento.
- CA9. Tela conforme os quadros 04, 05, 06: no `ligar` pausado, a nota "Pausado até HH:MM porque você respondeu." com a
  caixa "Retomar agora" (marcada por padrão) e a frase de que retomar não envia nada; título "Ajustar a pausa · <conversa>"
  na ação `pausa-resposta`; resultados como em CA2–CA4. Atributos para o smoke:
  `data-atendimento-conversa-retomar` (caixa), `data-atendimento-conversa-pausa` (nota),
  `data-atendimento-conversa-pausa-resposta` (controle).
- CA10. Testes cobrindo CA1–CA9.

## Invariantes
- `trocar-agente`, `trocar-modo`, `pausar`, `desligar` e o aceite de risco do "Responder sozinho" sem mudança.
- O botão "Retomar agora" do painel continua igual.

## Fora de escopo
- Prompt (241), envio (240), fontes (237), smoke (242).

## Gates
`pnpm --filter @meeting-scribe/desktop typecheck`, `lint`, `test`, `build`, todos verdes. Não rodar smoke. Não commitar.
