# Contrato 154 — Assistente cria agente de atendimento: cartão no chat, releitura das telas, smoke e guia

Feature: assistente-cria-atendimento  ·  Wave: 2  ·  Depende de: 153

Constituição: `CLAUDE.md` do usuário e `docs/specs/desktop-shell/design.md`. Prevalecem sobre este contrato.

## Pré-condições
- Contrato 153 aceito e commitado: tipo `atendimento-agente-criar` (`ChatActionAtendimentoCriar` em `shared/assistant.ts`), canal `scribe:chat-action-atendimento` (pedido `{ chatId, index, actionId, campos?, bind? }`, estrito), evento `scribe:atendimento-state-changed`, frases de resultado e de falha.
- Desenho aprovado pelo Andrew: `docs/specs/assistente-cria-atendimento/mockups/png/01-cartao-proposto-claro.png`, `-escuro.png`, `02-cartao-editando-claro.png`, `03-cartao-avisos-claro.png`, `04-cartao-criado-claro.png`, `05-cartao-falha-claro.png` (fonte `mockups/CartaoAtendimento.html`), com três ajustes: o aviso "Esta conversa já é atendida por…" fica em tom neutro (`--text-muted` com ícone), não em `--rec`; conversa de grupo: sem a linha da conversa e com a frase "Atendimento não funciona em grupos."; durante o clique o botão mostra "Criando…".

## Contexto mínimo
Cartões do chat em `apps/desktop/src/renderer/src/features/chat/ActionCards.tsx` (classes `CARD`/`FIELD`,
`Outcome`, `CardError`, `DismissButton`; modelos com edição: `InstagramDraftCard`, `TarefaCriarCard`); hoje o
tipo novo devolve `null` em `ActionCard`. Ações do chat em `chatStore.ts` (padrão de `createInstagramDraft`).
Store do atendimento no renderer: `features/atendimento/atendimentoStore.ts` (`useAtendimento.load()`; hoje só
ouve `scribe:atendimento-changed` para o runtime). Para ir à aba: `useAutomations.getState().setTab('atendimento')`
+ navegação para Automações, como em `AtendimentoPanel.tsx`; para abrir a conversa, veja como o cartão de
WhatsApp ou o link "Abrir a conversa com …" do Assistente faz. Smoke: `atendimentoChecks` e os checks de
cartões do Assistente (`redesAssistantChecks`, `tarefasAssistenteChecks`) em `src/main/smoke.ts`; o Assistente
do smoke roda pelo ACP com `apps/desktop/test/fixtures/fake-acp-agent.mjs`.

## Superfície
- Renderer: `features/chat/ActionCards.tsx`, `features/chat/chatStore.ts`, `features/atendimento/atendimentoStore.ts`.
- `apps/desktop/src/main/smoke.ts`, `test/fixtures/fake-acp-agent.mjs`.
- `apps/desktop/resources/assistente/guia-do-app.md`.
- Testes do renderer (store do chat e do atendimento; funções puras do cartão, se extraídas).

## Critérios de aceite
### Cartão
- CA1. Proposto (`data-chat-action="atendimento-agente-criar"`, `data-chat-action-status="proposed"`): título "Criar agente de atendimento" com ícone `Bot`; campos um embaixo do outro, rótulo em 12 muted e valor em 13: "Nome", "Regras", "Tom" (só se houver), "Nunca diga ou prometa" (só se houver), "Modelo" (Haiku ou Sonnet). Regras e "Nunca diga ou prometa" aparecem **inteiros**, com as quebras de linha, sem "ver mais".
- CA2. Com conversa: depois de um fio, caixa marcada por padrão "Atender a conversa com <nome> (<telefone>)" (`data-atendimento-card-bind`) e, abaixo, "Em modo Rascunho: o agente propõe e você envia. Responder sozinho se liga no painel da conversa." Sem conversa, essa parte não existe.
- CA3. Botões: "Criar agente" (primário, `data-action="chat-action-atendimento-create"`), "Editar" (`chat-action-edit`) e "Descartar". Durante o clique: "Criando…", desabilitado.
- CA4. Edição no próprio cartão: Nome (campo de 32, máximo 60), Regras (textarea, contador "N/8.000"), Tom (campo, máximo 500), "Nunca diga ou prometa" (textarea, contador "N/2.000"), Modelo (`Segmented` Haiku/Sonnet); "Criar agente" e "Cancelar" (volta aos valores propostos). Limites das constantes de `shared/atendimento.ts`. No clique, só os campos alterados vão em `campos`; `bind` vai conforme a caixa.
- CA5. Avisos antes do clique: `nome-existe` → "Já existe um agente com esse nome." em `--rec` junto do Nome, e "Criar agente" desabilitado até o nome ser editado; `grupo` → "Atendimento não funciona em grupos." em muted, sem a linha da conversa; `ja-atendida` → "Esta conversa já é atendida por <agente>; criar vai trocar o agente e voltar as opções ao padrão." em muted com ícone, sem bloquear.
- CA6. Feito: valores em muted; "Agente criado." ou "Agente criado e conversa marcada em modo Rascunho." (texto do main) com os links "Abrir em Automações › Atendimento" e, havendo conversa marcada, "Abrir a conversa".
- CA7. Falha: a frase do main em `--rec` com `role="alert"`; se o agente já existe (`agentId` preenchido), o botão é "Tentar de novo" e os campos não são mais editáveis; senão, "Criar agente" e "Editar" continuam.
- CA8. Resposta que usou a internet ou abriu mídia: o cartão mostra o aviso para conferir antes, no mesmo mecanismo do aviso de internet que os cartões já têm (se o dado "abriu mídia" não chegar ao renderer, só o de internet; relate).
- CA9. `chatStore` ganha a ação do clique no padrão das outras (chama `scribe:chat-action-atendimento`, guarda o chat devolvido); erro de canal vira frase no cartão.
### Telas refletem
- CA10. `useAtendimento` passa a ouvir `scribe:atendimento-state-changed` e chama `load()`; assinatura única, como a do evento de runtime. Teste do store.
### Smoke (grupo `assistenteAtendimento`)
- CA11. `cartao`: pergunta ao Assistente → o agente ACP falso propõe o bloco para a conversa do Bruno → o cartão aparece com os campos e a linha da conversa (nome e telefone do app); nada no store antes do clique.
- CA12. `criar`: clique → o agente existe, a conversa do Bruno tem atendimento ligado em modo `draft` com os padrões; a aba Automações › Atendimento mostra o cartão do agente e o cabeçalho da conversa mostra o selo, sem recarregar o app; o cartão do chat fica "Agente criado e conversa marcada em modo Rascunho.".
- CA13. `nomeRepetido`: a mesma pergunta de novo → o cartão novo traz "Já existe um agente com esse nome." e "Criar agente" desabilitado.
- CA14. `limpo`: no fim, o check apaga o atendimento e o agente pelos canais do app; o estado final esperado por `atendimentoChecks` (0 agentes, 0 atendimentos) continua valendo. Rode estes checks depois de `atendimentoChecks`, ou garanta a ordem que não o quebre.
- CA15. Dois prints novos: `assistente-atendimento-cartao-light` e `assistente-atendimento-criado-light`; `expectedShots` +2 com o comentário do contrato 154. Abra os dois e confira.
### Guia
- CA16. Seção do Assistente: o cartão "Criar agente de atendimento" entra na lista de cartões, com o que ele faz (cria o agente e, se você deixar marcado, passa a atender a conversa em modo Rascunho), que nada é criado sem o clique, que "Responder sozinho" se liga só no painel da conversa, e que o Assistente sabe quais agentes e conversas atendidas existem (não as regras). As seções Automações e WhatsApp passam a dizer que o agente também pode ser criado pelo Assistente. Marcadores `<!-- tela: … -->` intactos.
- CA17. Design: só componentes de `design/` e as classes dos cartões existentes; cores por variável; sem modal; pt-BR.

## Invariantes
- Nenhum outro cartão muda. Nenhum arquivo de `src/main` muda, fora `smoke.ts`. Nenhum canal novo.
- O renderer não importa `src/main` nem `shared/atendimento-schema.ts`.

## Fora de escopo
- Editar ou excluir agente pelo Assistente; testar o agente no cartão.

## Gates
`SMOKE_NO_SANDBOX=1 caffeinate -dimsu pnpm gates`, da raiz (tela do Mac desbloqueada; bloqueada, relate sem contornar).

## Relatório final
Arquivos alterados; resultado de cada passo dos gates com contagens; checks novos com resultado; o que se vê nos dois prints; defeitos encontrados na lógica do cartão (contrato 153) ao rodá-la de verdade (não corrija: relate); diferenças do mockup; critérios adaptados. Não commitar.
