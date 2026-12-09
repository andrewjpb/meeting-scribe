# Contrato 191: Trazer para a main o atendimento lendo mídia e o cartão "Criar agente de atendimento"

Feature `assistente-atendimento-auto` · Wave 1 · Depende de: — · Spec `../spec.md` (R1)

## Pré-condições
- Main em `5e4f8cf` (0.28.0), árvore limpa. Branch `claude/system-git-verification-1203c7` em `8df735d`, base comum `6afc661` (0.23.1), 8 commits: `9a55254`, `27a07c1` (atendimento lendo áudio e imagem), `02dbb13` (contrato 153: cartão no main), `75db282`, `86fa283` (contrato 152: opção no painel), `8d4355e` (arquiva ia-midia), `848ca46` (contrato 154: cartão na tela, smoke, guia), `8df735d` (arquiva assistente-cria-atendimento).
- A spec `assistente-cria-atendimento` foi aprovada pelo Andrew em 23/11/2026; o código da branch passou por revisor cego e gate completo naquela data (3.263 testes, 277 PNGs). Este contrato NÃO reescreve esse código: só o junta à main de hoje.

## Superfície
- Um worktree novo criado da main; `git merge claude/system-git-verification-1203c7` nele.
- Conflitos previstos (14): `apps/desktop/resources/assistente/guia-do-app.md`, `src/main/chat/{actions,sources,store}.ts`, `src/main/claude-cli/chat.ts`, `src/main/index.ts`, `src/main/meetings/claude-one-shot.ts`, `src/main/smoke.ts`, `src/renderer/src/features/chat/{ActionCards.tsx,chatStore.ts}`, `src/shared/{assistant,ipc}.ts`, `test/assistant.test.ts`, `test/fixtures/fake-acp-agent.mjs`. Qualquer outro arquivo que precise de ajuste para compilar entra na superfície e é relatado.

## Critérios de aceite
- CA1: Dado o merge, quando resolvido, então **os dois lados ficam inteiros**: todos os tipos de cartão da main (`triagem-agente`, `triagem-etiqueta`, `whatsapp-arquivo`, `board-criar`, `board-editar` e os anteriores) e o `atendimento-agente-criar` da branch estão em `CHAT_ACTION_KINDS`, no `proposedSchema`, no esquema de persistência do chat, no histórico de cartões e no `ActionCard`; todos os canais dos dois lados estão em `InvokeChannels`/`INVOKE`/`WHEN_LOCKED` (o `scribe:chat-action-atendimento` como `refused`).
- CA2: As fontes do Assistente têm as duas novidades: Boards (main) e a seção de atendimento (branch); `OPEN_SCREENS`/`AUTOMATIONS_TABS` têm `boards` e `atendimento`.
- CA3: `runClaudeOneShot` e os perfis ACP aceitam todos os `purpose` dos dois lados (`board-spec`, `email-dashboard`, `whatsapp-triagem` e os da branch).
- CA4: A instrução do Assistente (`claude-cli/chat.ts`) descreve o cartão `atendimento-agente-criar` com as regras N2 e N3 **da spec anterior** (modo Rascunho fixo) sem perder as instruções dos Boards, da triagem e dos arquivos; `test/assistant.test.ts` verde com os casos dos dois lados.
- CA5: O smoke tem os grupos dos dois lados: `boardsChecks` (16 checks), os de triagem, arquivos e os `assistenteAtendimento` e de mídia do atendimento da branch; `expectedShots` é recalculado para a soma real (os +263 da main mais os prints que a branch acrescentou: os 4 do cartão de atendimento e os do painel com mídia, conferidos no diff da branch) e o smoke termina `ok` com zero falhas.
- CA6: Os modelos falsos (`fake-claude.mjs`, `fake-acp-agent.mjs`) respondem aos pedidos dos dois lados sem uma regra engolir a outra (a ordem das regras é conferida pelos checks).
- CA7: `docs/specs/assistente-cria-atendimento/` e `docs/specs/ia-midia/` ficam só em `docs/specs/_archive/` (como a branch deixou); nada duplicado em `docs/specs/`. O guia do app tem as seções dos dois lados.
- CA8: Nenhuma mudança de comportamento além da junção: o cartão continua criando só em modo Rascunho (o modo automático é do contrato 192).
- CA9: `pnpm gates` completo verde na raiz do worktree.

## Invariantes
- Nenhum check do smoke, teste ou asserção de qualquer dos lados é removido ou afrouxado para o merge passar; se um teste de um lado contradiz o outro, o caso é relatado, não apagado.
- Sem push. Sem `release.sh`. A cópia principal não é tocada.

## Fora de escopo
- Modo "Responder sozinho", cartão "Atendimento da conversa" e qualquer item das seções B, C e D da spec (contratos 192 em diante, só depois do ok do Andrew).

## Gates
- `pnpm gates` na raiz do worktree, tela desbloqueada (`caffeinate -d -i -u -t 2400 &`), nenhum outro smoke rodando.
