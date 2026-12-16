# Contrato 240 — Mensagem enviada pelo cartão do Assistente não pausa o agente

Feature: assistente-edita-atendimento · Wave: 3 · Depende de: 239 (divide `src/main/index.ts`)
Requisitos da spec: R11, R12. Decisão D7 do plan. Caminhos relativos a `apps/desktop/`.

## Superfície
- `src/main/whatsapp/atendimento/service.ts`: função nova do serviço (ex. `assistantSend`) no molde de `draftSend`
  (~1010-1031): `beginSend` antes do envio, `remember(result.id)` depois, `endSend` no fim, para que o eco da mensagem
  seja reconhecido por `isEcho` (~414-421) e `onMine` (~860-884) não pause.
- `src/main/index.ts`: SÓ o canal novo `scribe:whatsapp-send-assistente`, que faz exatamente a mesma validação e o mesmo
  envio de `scribe:whatsapp-send` (~3358 → `whatsapp.send`, `src/main/whatsapp/service.ts:834-866`), com o mesmo token de
  clique/gesto que o canal atual exige, e passa pelo serviço do atendimento para marcar o envio.
- `src/shared/ipc.ts`: o canal novo nas três listas (tipo `InvokeChannels`, registro `INVOKE`, `WHEN_LOCKED` com a mesma
  política de `scribe:whatsapp-send`).
- `src/preload/index.ts`: a função nova do preload, no molde de `whatsappSend` (~45) e `atendimentoDraftSend` (~68).
- `src/renderer/src/features/chat/ActionCards.tsx`: SÓ o `WhatsAppCard` (~317), que passa a usar a função nova.
- Testes: `test/atendimento-service.test.ts` (acrescentar casos perto dos de eco, ~480-558) e o teste de canais
  (`test/assistant.test.ts`, lista ~253-281, se ela enumerar canais).
- NÃO tocar: o campo de resposta do WhatsApp (`WhatsAppScreen.tsx`) e `scribe:whatsapp-send`, que continuam iguais.

## Critérios de aceite
- CA1. Dado um vínculo ligado com `pauseOnMyReplyMinutes: 60`, quando o cartão `whatsapp-resposta` envia uma mensagem para
  a conversa e o WhatsApp devolve o eco dela como mensagem minha, então o agente NÃO fica pausado (`pausedUntil`
  inalterado, nada de `paused` no registro de atendimento por causa desse envio).
- CA2. O eco é reconhecido tanto se chegar antes da resposta do envio (pelo texto, via `beginSend`) quanto depois (pelo
  id, via `remember`), como no `draftSend`.
- CA3. Mensagem minha escrita no campo de resposta do WhatsApp do app (canal `scribe:whatsapp-send`) continua pausando
  como hoje. Mensagem minha que chega do celular continua pausando.
- CA4. Conversa sem atendimento: o canal novo envia normalmente, sem erro.
- CA5. Falha no envio: o canal devolve o mesmo erro que `scribe:whatsapp-send` devolveria, e o serviço limpa o
  `beginSend` (nenhum eco "fantasma" fica marcado; uma mensagem minha posterior com o mesmo texto pausa).
- CA6. App bloqueado: recusado com a mesma política de `scribe:whatsapp-send`. Sem o gesto/token exigido: recusado.
- CA7. O cartão `whatsapp-resposta` se comporta igual na tela (mesmos textos, mesmos estados de enviado/falhou).
- CA8. Testes cobrindo CA1–CA6.

## Invariantes
- `scribe:whatsapp-send` e o campo de resposta do WhatsApp sem nenhuma mudança.
- Os envios do agente continuam sendo reconhecidos como eco como hoje.

## Fora de escopo
- Prompt (241), cartões de atendimento (238, 239), fontes (237), smoke (242).

## Gates
`pnpm --filter @meeting-scribe/desktop typecheck`, `lint`, `test`, `build`, todos verdes. Não rodar smoke. Não commitar.
