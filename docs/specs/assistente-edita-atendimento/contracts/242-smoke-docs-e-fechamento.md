# Contrato 242 — Smoke, prints, documentação e notas da versão

Feature: assistente-edita-atendimento · Wave: 4 · Depende de: 237–241 e 243 (na integração da wave 3)
Requisitos da spec: verificação end-to-end (passos 1–8). Caminhos relativos a `apps/desktop/` salvo indicação.

## Superfície
- `src/main/smoke.ts`: grupo `assistenteAtendimentoChecks` (~18805, etapas em `ASSISTENTE_ATENDIMENTO_CHECKS`
  ~18725-18739) ou um grupo novo ao lado dele, e `expectedShots` (~24422).
- `test/fixtures/fake-acp-agent.mjs` (~597-670): o agente falso passa a propor os blocos novos quando o smoke pedir.
- `src/main/chat/sources.ts`: SÓ a frase (~368) que ainda lista as ações do cartão da conversa como "ligar, trocar o
  agente ou o modo, pausar ou desligar" — acrescentar retomar e "pausar quando eu responder".
- `test/assistant-prompt-atendimento.test.ts`: passar também os exemplos de `retomar` e `pausa-resposta` pelo schema real
  (pendência do 241).
- Documentação: `README.md` da raiz (seção do Assistente/atendimento), `apps/desktop/resources/assistente/guia-do-app.md`,
  artboards novos em `docs/telas/artboards/` a partir do mockup aprovado e `docs/telas/artboards/canvas.json`.
- Notas: `docs/specs/assistente-edita-atendimento/notas-release.md` (novo) e `auditoria-prints.md` (novo).
- NÃO tocar: `src/main/claude-cli/chat.ts` (o prompt está a 66 caracteres do teto do CA9 do 241), o código dos cartões e
  do serviço, salvo para consertar um defeito que o smoke revele (nesse caso pare e relate antes).

## Critérios de aceite (smoke, com o app real e dados fictícios)
- CA1. Editar: o Assistente (agente falso) propõe `atendimento-agente-editar` mudando as regras de um agente de teste
  ligado em 2 conversas; o cartão mostra antes e depois e "Vale em 2 conversas…"; clicar em "Salvar alterações" grava as
  regras novas no `atendimento.json` com o personagem preservado. Prints: `assistente-atendimento-editar-light`,
  `-editar-dark`, `-editar-salvo-light`.
- CA2. Editar sem mudança: "Nada muda" e o botão desabilitado (verificação, sem print).
- CA3. Ligar com pausa: com a conversa pausada pela resposta do dono, o cartão `ligar` mostra a nota de pausa e "Retomar
  agora" marcado; no clique, `pausedUntil` some e o registro ganha `resumed`; resultado "…sem pausa.". Print:
  `assistente-atendimento-conversa-ligar-pausado-light`.
- CA4. Retomar: cartão `retomar` com a frase fixa; no clique, a pausa some. Print:
  `assistente-atendimento-conversa-retomar-light`.
- CA5. Pausa por resposta: cartão `pausa-resposta` 0; no clique, o vínculo grava `pauseOnMyReplyMinutes: 0`; uma mensagem
  minha depois disso não pausa. Print: `assistente-atendimento-conversa-pausa-resposta-light`.
- CA6. Envio pelo cartão `whatsapp-resposta` numa conversa atendida com pausa de 60 min: o agente não fica pausado; uma
  mensagem minha pelo campo de resposta do WhatsApp do app, em seguida, pausa (verificação, sem print).
- CA7. Fontes: o `AUTOMACOES.md` gerado para o Assistente traz as regras do agente de teste e a linha dos últimos
  atendimentos da conversa (verificação, sem print).
- CA8. `expectedShots` sobe exatamente pelos 6 prints novos (378 → 384); o smoke inteiro passa com zero `"ok": false`.
- CA9. README, guia do app (o Assistente agora edita agente, retoma, ajusta a pausa; envio pelo Assistente não pausa),
  artboards e `canvas.json` atualizados; `notas-release.md` com frontmatter `versao: 0.35.0`, `semana: 2026-W51`, em
  português direto para quem usa, com "O que muda" e "Limites conhecidos" (no mínimo: botões e listas do WhatsApp
  continuam como anexo indisponível; o que chegou durante a pausa continua sem resposta depois de retomar; regras longas
  que chegam cortadas ao Assistente se editam em Automações; horário, limite por hora e "digitando" só no painel; o
  Assistente sugere "Não pausar" com robô mas o app não detecta robô sozinho).
- CA11 (contrato 243). Depois de abrir a conversa pelo Histórico com Tab+Enter e depois pelo clique (as verificações
  `abrirPeloTeclado` e `abrir` que já existem), `document.scrollingElement.scrollTop === 0` e o topo da barra lateral na
  mesma posição de antes; a verificação falha se a janela se deslocar.
- CA10. `auditoria-prints.md`: cada print novo conferido contra o quadro do mockup, com o que bate e o que diverge.

## Invariantes
- Nenhum print ou verificação que já existe muda de resultado; os 378 prints atuais continuam sendo gerados.
- Só dados fictícios (Ana Souza, Bruno Lima, Recepção Aurora; agentes Recados, Cadastro Aurora).

## Gates
`pnpm --filter @meeting-scribe/desktop typecheck`, `lint`, `test`, `build`, todos verdes. Este contrato PODE rodar o
smoke (`SMOKE_NO_SANDBOX=1 pnpm --filter @meeting-scribe/desktop smoke`) até 4 vezes, com a tela destravada. Não commitar.
