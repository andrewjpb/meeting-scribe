---
feature: atendimento-retomar
titulo: Retomar agora o atendimento pausado de uma conversa
status: arquivado
aprovada_em: 2026-12-09
versao_alvo: 0.30.0
data: 2026-12-09
semana: 2026-W50
---

# Spec — Retomar agora o atendimento pausado de uma conversa

## Problema e objetivo

Quando o dono responde numa conversa atendida, o atendimento dela pausa pelo tempo configurado (60 min
por padrão) e o painel mostra "Pausado até 14:26 porque você respondeu.". Não existe jeito de desfazer:
só esperar. O dono pediu em 09/12/2026: "preciso despausar o agente também". O store já sabe limpar a
pausa (`setPausedUntil(chatId, null)`, `src/main/whatsapp/atendimento/store.ts`), mas isso só é usado
pelo smoke. Objetivo: um botão "Retomar agora" no aviso da pausa.

## Requisitos

- **R1** QUANDO a conversa está pausada porque o dono respondeu, O SISTEMA DEVE mostrar, dentro do aviso
  "Pausado até HH:MM porque você respondeu." do painel de atendimento, o botão "Retomar agora".
- **R2** QUANDO o dono clica em "Retomar agora", O SISTEMA DEVE limpar a pausa daquela conversa na hora:
  o aviso some, o selo da conversa volta a "<agente> · atendendo" e o histórico ganha a linha "Retomado
  por você".
- **R3** A retomada vale para a próxima mensagem que chegar. Mensagens recebidas durante a pausa não são
  respondidas depois, como já acontece hoje.
- **R4** Com a pausa geral ligada ("Todos os atendimentos pausados"), o botão não aparece: a pausa geral
  sai por "Retomar atendimentos", como hoje.

## Regras de negócio

- **N1** Canal novo `scribe:atendimento-resume` (`{ chatId }`), recusado com o app bloqueado, que só
  limpa `pausedUntil`. Não muda modo, agente, limites nem aceite de risco.
- **N2** Conversa sem atendimento, ou que não está pausada: o canal responde sem erro e nada muda; nenhuma
  linha entra no histórico.
- **N3** Retomar não envia nada: nenhuma mensagem sai por causa do clique.

## Telas de impacto no usuário

1. **Painel de atendimento da conversa**: o aviso da pausa ganha o botão "Retomar agora" (botão
   secundário pequeno, à direita do texto ou na linha de baixo se não couber).
2. **Histórico do atendimento**: linha nova "Retomado por você".

É um botão num aviso que já existe; não há tela nova.

## Fora de escopo

1. Pausar uma conversa à mão por um tempo escolhido.
2. Responder, ao retomar, as mensagens que chegaram durante a pausa.
3. Retomar pelo selo da conversa, pelo cartão do Assistente ou pela notificação.

## Verificação end-to-end

Com uma conversa em "Responder sozinho": responder pelo celular → o painel mostra "Pausado até HH:MM
porque você respondeu." e o botão; clicar em "Retomar agora" → o aviso some, o selo volta a "atendendo",
o histórico mostra "Retomado por você" e nenhuma mensagem saiu; a próxima mensagem recebida é respondida.
