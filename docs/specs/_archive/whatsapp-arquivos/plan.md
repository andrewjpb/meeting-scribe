# Plan — whatsapp-arquivos
Spec: `docs/specs/whatsapp-arquivos/spec.md`. Base: main `22c488a` (0.26.2). Branch `whatsapp-arquivos` em worktree próprio (`~/Documents/GitHub/meeting-scribe-whatsapp-arquivos`). Versão alvo 0.27.0. Contratos **174–178** (173 foi o último antes desta frente; o **179** é o hotfix `whatsapp-qr-renovacao` da coordenadora, que sai como **0.26.3 antes** desta e mexe em `services/whatsapp-bridge/{server,backend_neonize,backend_fake}.py`, testes da ponte, `main/whatsapp/process.ts` e README — nenhum contrato desta frente toca esses arquivos; o worktree parte da main já com a 0.26.3).

## Decisões técnicas

- **D1. Reaproveitar o download existente.** Os bytes vêm sempre de `service.download()` → `client.media` → rota `/media` da ponte (já serve documento e figurinha desde o contrato 148). Nada novo na ponte Python; o smoke continua sem rede com `--backend fake` (m9 é um PDF real).
- **D2. Serviço próprio `main/whatsapp/files.ts`** com injeção de dependências (`download`, `fileOpener`, `chooseSavePath`, `dir`, `registryPath`, `now`), testável sem Electron, no padrão de `main/audio-files/service.ts` e `chooseAttachmentSavePath` do e-mail. Os handlers ficam em `main/index.ts` junto dos demais do WhatsApp (não há `ipc.ts` do WhatsApp fora da triagem).
- **D3. Caminho só no main.** O renderer manda `chatId`/`messageId`; o main resolve o caminho pelo cache (`userData/whatsapp/arquivos/<hash16>/<nome>`) ou pelo registro `arquivos.json`. `folderLabel` (com `~`) é o único pedaço de caminho que volta ao renderer.
- **D4. Lista fechada de extensões para Abrir** (`WHATSAPP_OPENABLE_EXTENSIONS` em `shared/whatsapp.ts`) + quarentena por `xattr -w com.apple.quarantine` (melhor esforço; `execFile` com argumentos, nunca shell). Fora da lista: `not-openable`, só Salvar.
- **D5. Estado "salvo" persistido no registro**, lido por `scribe:whatsapp-files {chatId}` ao abrir a conversa (um pedido por conversa, no `WhatsAppScreen`), e atualizado localmente no `MessageMedia` depois de salvar. Sem store novo; um `Map` no módulo `media.ts` do renderer basta (como os blobs).
- **D6. Cartão `whatsapp-arquivo` sem canal `chat-action` novo**: o cartão usa os mesmos `scribe:whatsapp-file-*`; o status do cartão (`done`/`failed`) é gravado pelo canal `scribe:chat-action-status` já existente (o implementador confirma o nome; se não houver canal genérico de status, usa o que `abrir`/`OpenCard` usa).
- **D7. Anexo WhatsApp no `email-resposta`**: `EmailReplyAttachment` ganha `source: 'pasta' | 'whatsapp'` (padrão `'pasta'` para compatibilidade com cartões antigos gravados), `chatId?`, `messageId?`; `emailReplyAttachments` resolve `anexos[].whatsapp` pela ponte (`service.messages` ou o mesmo lookup do `ver_midia_whatsapp`); `composeAttachments` ramifica por `source`.
- **D8. Smoke**: prints `whatsapp-arquivo-light|dark` (balão de documento com ações) + `whatsapp-arquivo-salvo-light` + `assistente-whatsapp-arquivo-light` = **+4** em `expectedShots` (317 → 321). Fixtures: `saveDialogs`/`savePath`/`openedFiles` já existem; mensagem `script.command` por `ctx.whatsapp.fake('incoming', {type:'document', …})`; script novo no `fake-acp-agent` para os cartões.
- **D9. Rótulos**: "Abrir", "Salvar…", "Mostrar no Finder", "Salvo em ~/Downloads", "Baixando…". O "Baixar" de imagem/vídeo/áudio não muda (README e guia já o descrevem); a figurinha entra nele.

## Grafo de tarefas

| Contrato | Nome | Depende de | Superfície principal |
|---|---|---|---|
| 174 | Tipos, canais e serviço de arquivos (main) | — | `shared/whatsapp.ts`, `shared/ipc.ts` (InvokeChannels, INVOKE, WHEN_LOCKED), `main/whatsapp/files.ts` (novo), `main/index.ts` (handlers, logout/remove), `test/main/whatsapp-files.test.ts` (novo), `test/assistant.test.ts` (lista de canais) |
| 175 | Balão de mídia com Abrir, Salvar… e Finder (renderer) | 174 | `renderer/src/features/whatsapp/MessageMedia.tsx`, `media.ts`, `WhatsAppScreen.tsx` (carregar `whatsapp-files`), testes de renderer |
| 176 | Cartão `whatsapp-arquivo` do Assistente | 174 | `shared/assistant.ts`, `main/chat/actions.ts`, `main/claude-cli/chat.ts` (instrução), `renderer/src/features/chat/ActionCards.tsx`, testes |
| 177 | Anexo do WhatsApp no `email-resposta` | 174, 176 | `shared/assistant.ts` (`EmailReplyAttachment.source`), `main/chat/actions.ts` (`emailReplyAttachments`, `composeAttachments`), `ActionCards.tsx` (`EmailReplyFiles`), `main/claude-cli/chat.ts`, testes |
| 178 | Smoke, prints, artboards, docs e notas | 175, 176, 177 | `main/smoke.ts` (`whatsappArquivoChecks`, `expectedShots`), `fake-acp-agent`, `README.md`, `guia-do-app.md`, `docs/telas/`, `design.md`, `notas-release.md`, `ia-midia/spec.md` N7 |

## Waves

- **Wave 1**: 174 (sozinho; tudo depende dele).
- **Wave 2**: 175 e 176 em paralelo (arquivos disjuntos: WhatsApp renderer × chat/assistant). Um implementador por contrato, mesmo worktree, commits separados; o segundo a terminar rebaseia nada (mesma branch, arquivos disjuntos) — se tocarem o mesmo arquivo, serializar.
- **Wave 3**: 177 (depois do 176, mexe nos mesmos arquivos de `actions.ts`/`ActionCards.tsx`).
- **Wave 4**: 178 (smoke + docs), gate completo com `caffeinate -d -i -u`.
- Fechamento: merge ff na main, `release.sh 0.27.0` na cópia principal, instalar, arquivar spec, cofre, prompt do teste navegado; push e release só com o ok do Andrew.

## Gates

Por contrato: `pnpm -C apps/desktop typecheck`, `lint`, `test` (unitário) → revisor cego → no máximo uma devolução → commit pelo agente `git-commit`. Gate completo (`pnpm gates` da raiz, smoke com tela desbloqueada) no 178 e no `release.sh`. Antes de cada smoke: `ps -axo pid,comm,args | awk '$2 ~ /Electron|bash|node/ && $0 ~ /--smoke|gates\.sh|release\.sh|smoke\.mjs/ && $0 !~ /awk/'` vazio.
