---
feature: assistente-edita-atendimento
versao_alvo: 0.35.0
data: 2026-12-16
base: main 01face9 (spec f1d6e35, mockups 01face9)
---

# Plan — O Assistente edita agente de atendimento, retoma, ajusta a pausa e não promete o que o cartão não faz

Spec: `spec.md` (aprovada em 16/12/2026). Mockups aprovados: `mockups/AssistenteEditaAtendimento.html` (quadros 01–06).
Constituição: `CLAUDE.md` do repo e `docs/telas/README.md` (nenhuma tela muda sem o desenho aprovado; só tokens).
Caminhos abaixo relativos a `apps/desktop/`.

## Decisões técnicas

- **D1. Cartão novo `atendimento-agente-editar`**, executado pelo canal que já existe `scribe:chat-action-atendimento`
  (entra em `ATENDIMENTO_ACTION_KINDS`). Porque o canal já faz a checagem de pedido, o bloqueio e a gravação dos dois
  cartões de atendimento; um canal novo só duplicaria isso.
- **D2. O bloco do modelo cita o agente pelo nome atual (`agente`) e traz só os campos que mudam**, com as mesmas chaves do
  bloco `atendimento-agente-criar`. O app resolve o agente, monta o "antes" a partir do gravado e o "depois" = antes +
  mudanças. Porque o modelo não conhece ids e não deve reescrever o que não mudou.
- **D3. A edição grava com `store.saveAgent` com `id`, preservando `character` e `fromTemplate`** (a edição troca o objeto
  inteiro, `store.ts:164`; o painel já preserva, `AtendimentoAgentForm.tsx:39-41`). O serviço relê o agente a cada
  resposta (`service.ts:534`), então vale "a partir da próxima mensagem" sem aviso extra.
- **D4. As fontes do Assistente passam a levar as regras do agente e o histórico recente de cada conversa atendida**
  (`sources.ts`, `atendimentoOverview`), em uma linha por campo, com teto por campo. Porque sem isso o Assistente cita
  regra que não existe e diagnostica pausa sem olhar.
- **D5. Retomar pelo cartão chama o `resume` do serviço** (contrato 219), não `setPausedUntil`, para gravar `resumed` no
  registro como o botão do painel. Entra nas dependências do chat (`actions.ts:1973`, `index.ts:2469`).
- **D6. "Pausar quando eu responder" vira a ação `pausa-resposta` do cartão da conversa**, gravada por `saveBinding` com o
  vínculo de hoje e só esse campo diferente (limite 0–1440 do schema).
- **D7. O envio do cartão `whatsapp-resposta` ganha canal próprio** (`scribe:whatsapp-send-assistente`), que faz o mesmo
  que `scribe:whatsapp-send` e marca o envio como do app no serviço do atendimento (molde `draftSend`, `service.ts:1010`:
  `beginSend` antes, `remember(id)` depois). Porque o campo de resposta do WhatsApp usa o mesmo canal e ali a pausa tem
  de continuar (R12); só a origem distingue.
- **D8. Todo texto de prompt fica num contrato só** (`claude-cli/chat.ts`), depois que os formatos dos blocos existirem.
  Porque o prompt é um arquivo que todo requisito tocaria.

## Grafo de tarefas

| # | Microtarefa | Arquivos principais | Depende de | Wave |
|---|---|---|---|---|
| 237 | Fontes: regras do agente, ritmo, horário, pausa por resposta e histórico recente da conversa | `main/chat/sources.ts`, `main/index.ts` (só a montagem do overview, ~1826), `test/assistant-atendimento.test.ts` (CA13), teste novo | — | 1 |
| 238 | Cartão "Editar agente de atendimento" (main + tela) | `shared/assistant.ts`, `main/chat/actions.ts`, `main/chat/store.ts`, `renderer/.../chat/ActionCards.tsx` (só o despacho), `AtendimentoCards.tsx`, `atendimentoCard.ts`, `chatStore.ts`, testes novos | — | 1 |
| 239 | Cartão da conversa: Retomar, "Retomar agora" no Ligar, `pausa-resposta`, resultado que diz a pausa | `shared/assistant.ts`, `main/chat/actions.ts`, `main/chat/store.ts`, `main/index.ts` (deps ~2469), `AtendimentoCards.tsx`, `atendimentoCard.ts`, `chatStore.ts`, testes | 238 | 2 |
| 241 | Prompt: blocos novos e regras de conduta R10, R13–R17 | `main/claude-cli/chat.ts`, teste do prompt | 238 (formato) | 2 |
| 240 | Envio pelo cartão do Assistente não pausa o agente | `main/whatsapp/atendimento/service.ts`, `preload/index.ts`, `shared/ipc.ts`, `main/index.ts` (canal), `ActionCards.tsx` (`WhatsAppCard`), testes | 239 (index.ts) | 3 |
| 243 | A janela não se desloca ao abrir a conversa pelo Histórico (achado alto do teste navegado da 0.34.0) | `renderer/.../whatsapp/whatsappStore.ts` e componente da conversa, e/ou `renderer/.../atendimento/AtendimentoLog.tsx` | — | 3 |
| 242 | Smoke, prints, agente falso, README, guia do app, artboards, notas da versão | `main/smoke.ts`, `test/fixtures/fake-acp-agent.mjs`, docs | 237–241 | 4 |

Regras de wave respeitadas: na wave 1, 237 e 238 não dividem arquivo; na wave 2, 239 e 241 também não (241 só mexe no
prompt). 243 entrou na wave 3 em 16/12 a pedido do Andrew e não divide arquivo com o 240 (só renderer do WhatsApp/Automações). 240 não vai para a wave 2 porque divide `main/index.ts` com 239 e `ActionCards.tsx` com 238.

## Gates desta feature

Por contrato: `pnpm --filter @meeting-scribe/desktop typecheck`, `lint`, `test`, `build`, todos verdes; sem smoke; sem
commit. Por wave, o coordenador roda `pnpm gates` completo (com smoke) na integração. Contrato 242 sobe `expectedShots`.
