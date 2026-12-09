# Contrato 197: Tela do campo do Assistente: clipe, arrastar e soltar, colar, faixa de anexos e chips na mensagem enviada

Feature `assistente-anexos` · Wave 3 · Depende de: 195, 196, 198 · Spec `../spec.md` (R1 a R4, R7 na tela, R8, R9 na tela, R15 no aviso da pasta; N1, N4, N6) · Plan `../plan.md` (D1, D3, D10) · Mockups `../mockups/png/01-campo-com-clipe`, `02-arrastando`, `03-faixa-de-anexos`, `04-limites`, `05-mensagem-enviada`, `08-faixa-de-anexos-escuro` (`.png`). **Mockups aprovados pelo Andrew antes deste contrato.** **Você não commita.** Worktree `~/Documents/GitHub/meeting-scribe-anexos-197` (branch `anexos-197`). Roda em paralelo com o 199: você **não** edita `src/main/**`, `src/shared/**`, `src/preload/**`, `features/chat/{ActionCards,PdfCards,ContextPanel,SourcesSection}.tsx` nem os modelos falsos.

Constituição: `CLAUDE.md` do usuário e o do projeto, e `docs/specs/desktop-shell/design.md`. Prevalecem sobre este contrato.

## Pré-condições
- 195, 196 e 198 mesclados: os canais `scribe:chat-attach-add`/`-pick`/`-remove`, `src/shared/chat-attachments.ts`, `ChatSendRequest.attachments`, `ChatSendResult` com `'anexo'`, `ChatMessage.attachments`, e `ContextTarget` com `'pastas'` em `ContextPanel.tsx`.
- Mockups 01 a 05 e 08 aprovados; divergência escolhida aqui (se houver) vai no relatório.
- Antes de começar: `grep -n "data-chat-model-select\|chat-think-more\|data-chat-input\|chat-send" src/main/smoke.ts` para ver se algum check mede ou conta os controles da barra do campo (risco do plan, "Waves"); diga no relatório o que achou e, se algum ficar vermelho por isso, pare e relate.
- Leia: `features/chat/ChatConversation.tsx` (`send`, `giveBack`, `onKeyDown`, a barra com `data-chat-model-select`, `data-chat-scope-select`, `chat-think-more`, `chat-send`, `cards`, `showContext`), `features/chat/ChatMessages.tsx` (`UserMessage`), `features/chat/chatStore.ts` (`send`, `redo`, `remove`, `viewKey`, `listKey`, `failures`), `features/whatsapp/WhatsAppScreen.tsx` e `attach.ts` (`carriesFiles`, `dragDepth`, a sobreposição "Solte para anexar"), `features/email/Composer.tsx` (o chip de anexo `data-email-compose-attachments`), `features/email/format.ts` (`sizeLabel`), `app/lockStore.ts` (`useLock`, `status.locked`), `design/{Button,Icon,Note}.tsx`.

## Superfície

### `features/chat/attachmentsInput.ts` (novo; puro, testável)
- `type PendingAttachment = { localId: string; name: string; size: number; kind: ChatAttachmentKind | null; state: 'conferindo' } | { localId: string; id: string; name: string; size: number; kind: ChatAttachmentKind; state: 'pronto' } | { localId: string; name: string; size: number | null; state: 'recusado'; error: ChatAttachRefusal }`.
- `preCheck(files: readonly { name: string; size: number }[], already: number): ('ok' | 'grande' | 'limite')[]` (o 9º em diante `limite`, contando os `conferindo` e os `pronto`; acima de `CHAT_ATTACHMENT_BYTES_MAX` `grande`).
- `isFolderItem(item: { webkitGetAsEntry?: () => { isDirectory: boolean } | null })`: `true` só quando a entrada diz `isDirectory`.
- `pasteKind(types: readonly string[], plainText: string, fileCount: number): 'arquivos' | 'texto'` (D10: com arquivo e sem `text/html`/`text/rtf` acompanhado de texto não vazio → `'arquivos'`; sem arquivo → `'texto'`).
- `readyIds(list)`, `canSend({ text, list, busy, claude, noneChosen })` (texto aparado ou ao menos um pronto; nenhum `conferindo`).
- `attachmentIcon(kind | null)` (o mapa do D10) e `refusalText(error)` (`CHAT_ATTACH_REFUSAL_TEXT`).

### `features/chat/chatStore.ts`
- `pendingAttachments: Record<string, PendingAttachment[]>` por `viewKey(chatId, meetingId)`; ações `attachFiles(chatId, meetingId, files: File[])` (pré-checa, mostra `conferindo` na hora, lê `file.arrayBuffer()` e chama `scribe:chat-attach-add` um por vez, trocando cada chip pelo resultado; exceção de transporte → `recusado` com `falhou`; bloqueado, a recusa do canal não deixa chip), `pickFiles(chatId, meetingId)` (`scribe:chat-attach-pick`; `null` não muda nada; cada item vira chip `pronto` ou `recusado`), `removeAttachment(chatId, meetingId, localId)` (pronto → `scribe:chat-attach-remove`; recusado só sai da faixa), `clearRefused(key)`.
- `send(chatId, meetingId, text, attachmentIds?)` manda `attachments` só quando há ids; `{ ok: false, error: 'anexo' }` vira a falha "Um anexo não está mais disponível. Anexe de novo." e os chips ficam; enviado, a chave sai de `pendingAttachments`. Na conversa nova, os chips da chave `new:all` somem quando ela vira conversa.
- `remove(id, …)` tira a chave daquela conversa de `pendingAttachments`.
- `redo` não muda (o main reusa os anexos, 196).

### `features/chat/ChatAttachments.tsx` (novo)
- `AttachmentChip({ name, size, kind, state, error?, onRemove? })`: no padrão do chip do `Composer` (borda `--line`, fundo `--bg-sunken`, `rounded-[var(--radius-control)]`, 12 px, ícone 14 `--text-muted`, nome truncado em 220 px, tamanho `tabular` `--text-faint` por `attachmentSizeLabel`); `conferindo` → "conferindo…" no lugar do tamanho e o ícone `File`; `recusado` → borda `--rec` e, numa segunda linha 12 `--rec`, o motivo; `X` só com `onRemove` (`aria-label="Tirar o anexo <nome>"`). Atributos: `data-chat-attachment`, `data-chat-attachment-state`.
- `AttachmentStrip({ list, onRemove })`: `ul data-chat-attachments aria-label="Anexos da pergunta"` com os chips, acima do `textarea`, com quebra de linha (`flex-wrap gap-2`).
- `DropOverlay`: a sobreposição `data-chat-drop` sobre a área da conversa, com borda tracejada `--accent`, fundo `--bg-raised` e `CHAT_DROP_LABEL` (mockup 02); nada de `style` inline.

### `features/chat/ChatConversation.tsx` (só na conversa do Assistente, `meetingId === null`)
- O clipe: `Button` de ícone `Paperclip` (`action="chat-attach"`, `aria-label="Anexar arquivos"`, `title="Anexar arquivos"`) na barra do campo, imediatamente antes de `data-chat-model-select` (R1), desabilitado com `busy`.
- Arrastar: `onDragEnter`/`onDragOver`/`onDragLeave`/`onDrop` em `[data-chat-conversation]`, só com `carriesFiles(types)`; o contador de profundidade; `DropOverlay` enquanto arrasta; no `drop`, os itens com `isFolderItem` ficam de fora e, se houve ao menos um, a linha `data-chat-attach-notice` (`role="status"`, 12 `--text-muted`, acima do campo) com `CHAT_ATTACH_FOLDER_NOTICE`, em que "Adicionar pasta…" é um botão-link (`data-action="chat-attach-open-folders"`) que chama `showContext('pastas')`; os arquivos vão para `attachFiles`. A linha some no próximo anexo, no envio ou ao fechar (`X`).
- Colar: `onPaste` no `textarea`; `pasteKind(…) === 'arquivos'` → `preventDefault` e `attachFiles([...clipboardData.files])`; senão nada muda.
- `AttachmentStrip` acima do `textarea` com os chips da chave (`useChat(state.pendingAttachments[key])`).
- `send`: usa `canSend` (o botão `chat-send` e o Enter), manda `readyIds(list)`; os recusados saem da faixa no envio; `giveBack` devolve o texto e deixa os chips; editando a última pergunta (↑) o clipe fica desabilitado (o "Refazer" reusa os anexos dela).
- Bloqueado (`useLock` `status.locked`): sem clipe, sem faixa, sem sobreposição; `drop` e `paste` com arquivo não fazem nada.

### `features/chat/ChatMessages.tsx`
`UserMessage` ganha `attachments?: readonly ChatAttachmentInfo[]` e mostra, acima do texto, `ul data-chat-message-attachments` com um `AttachmentChip` por anexo (sem `X`), alinhado à direita (mockup 05); mensagem com `text` vazio mostra só os chips (sem o balão vazio). Onde a `UserMessage` é montada, passar `message.attachments`.

## Critérios de aceite
- **CA1** (R4, R7) `test/renderer/chat-attachments.test.tsx`: `preCheck([{ size: 21 MB }, { size: 1 KB }], 0)` → `['grande', 'ok']`; `preCheck(três de 1 KB, 7)` → `['ok', 'limite', 'limite']`; `canSend` com texto `''` e um `pronto` → `true`; com um `conferindo` → `false`; só `recusado` e texto vazio → `false`.
- **CA2** (R3) `test/renderer/chat-attachments.test.tsx`: `pasteKind(['Files'], '', 1)` → `'arquivos'` (print); `pasteKind(['Files', 'text/plain'], 'relatorio.pdf', 1)` → `'arquivos'` (Finder); `pasteKind(['text/plain', 'text/html', 'text/rtf', 'Files'], 'Cláusula 3…', 1)` → `'texto'` (Word); `pasteKind(['Files', 'text/html'], '', 1)` → `'arquivos'` (imagem do navegador); `pasteKind(['text/plain'], 'oi', 0)` → `'texto'`.
- **CA3** (R2) `test/renderer/chat-attachments.test.tsx`: `isFolderItem({ webkitGetAsEntry: () => ({ isDirectory: true }) })` → `true`; com `isDirectory: false`, com `null` e sem o método → `false`.
- **CA4** (R1, R4) `test/renderer/chat-attachments.test.tsx` (`renderToStaticMarkup` com `MemoryRouter` e `useChat` semeado por `setState`): conversa nova do Assistente → o HTML tem `data-action="chat-attach"` antes de `data-chat-model-select` (posição no texto); a aba de uma reunião (`meetingId: 'm1'`) não tem `chat-attach`; com chips `conferindo`, `pronto` (PDF, 1,2 MB) e `recusado` (`tipo`) → três `data-chat-attachment` com os três estados, "conferindo…", "1,2 MB" e "O Assistente ainda não lê este tipo de arquivo."; o botão de enviar desabilitado (há um `conferindo`).
- **CA5** (R9) `test/renderer/chat-attachments.test.tsx`: `UserMessage` com `text: ''` e dois anexos → `data-chat-message-attachments` com dois chips, nenhum `aria-label="Tirar o anexo…"` e nenhum `<p>` de texto vazio; com texto, os chips vêm antes do texto.
- **CA6** (N4) `test/renderer/chat-attachments.test.tsx`: com `useLock` em `status.locked: true`, a conversa do Assistente não tem `chat-attach` nem `data-chat-attachments`.
- **CA7** (R8, R10) `test/renderer/chat.test.ts` (casos novos, com `window.__scribeApi.invoke` falso): `send(null, null, '', ['ab…'])` manda `{ chatId: null, meetingId: null, text: '', attachments: ['ab…'], scope }`; `send(…)` sem ids não manda o campo `attachments`; resposta `{ ok: false, error: 'anexo' }` → `failures[key]` "Um anexo não está mais disponível. Anexe de novo." e `pendingAttachments[key]` intacto; `attachFiles` com o canal rejeitando (bloqueado) → nenhum chip fica; `removeAttachment` de um pronto chama `scribe:chat-attach-remove` com o id do main; `remove(chatId)` tira `pendingAttachments[chatId]`; dois `pickFiles` seguidos → o segundo não abre outro seletor enquanto o primeiro não volta (clique duplo).
- **CA8** (N1) `test/renderer/chat-attachments.test.tsx`: o teste lê os arquivos de `src/renderer/src/features/chat/` com `readFileSync` e confere que nenhum contém `webUtils`, `.path` de um `File` (`file.path`, `item.path`) ou `getPathForFile`.
- **CA9** (design) o HTML do CA4 não contém `style=` e as classes dos chips não usam sombra nem raio acima de `--radius-control` (o `check-shapes.sh` dos gates confere).

## Invariantes
- A aba de uma reunião e o campo sem anexo continuam iguais (`test/renderer/chat.test.ts` e `chat-scope-flush.test.ts` existentes verdes sem mudar asserção); ↵/⇧↵/↑/Esc não mudam.
- Texto colado sem arquivo entra no campo como hoje.
- Nenhuma janela modal: recusa no chip, aviso da pasta numa linha acima do campo (N6).
- O renderer nunca recebe nem manda caminho de arquivo (N1).

## Fora de escopo desta tarefa
- O cartão do PDF (199); a linha Pastas no Contexto (198); smoke e prints (200); texto do guia (201).
- Arrastar uma pasta para adicioná-la (fora de escopo 3 da spec: fica o aviso).

## Gates
- `cd ~/Documents/GitHub/meeting-scribe-anexos-197 && SMOKE_NO_SANDBOX=1 caffeinate -dimsu pnpm gates`
- Testes exigidos: `test/renderer/chat-attachments.test.tsx` (novo: CA1 a CA6, CA8), casos novos em `test/renderer/chat.test.ts` (CA7). Smoke vermelho por causa da barra do campo: pare e relate (pré-condição).
