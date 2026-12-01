# Contrato 182: Store, canais `scribe:boards-*`, mensagens do WhatsApp, `BOARDS.md` e o último board aberto

Feature `boards` · Wave 2 · Depende de: 180 · Spec `../spec.md` (R1 gravação, R5, R13 na parte de settings, R17 no gerador, R19 na parte das mensagens; N1, N4) · Plan `../plan.md` (D5, D6, D7, D8, D9 "Por que um canal só para as mensagens", D18) · Mockup: nenhum (sem tela). **Você não commita.** Worktree `~/Documents/GitHub/meeting-scribe-boards-182` (branch `boards-182`). Roda em paralelo com 181 e 183: você **não** edita `src/shared/boards*.ts`, `src/renderer/**`, `src/main/smoke*.ts`, `src/main/chat/**`, `src/main/claude-cli/**`.

## Pré-condições
- Contrato 180 mesclado (`Board`, `BoardInput`, `BoardsView`, `BoardsActionResult`, `BOARDS_ERRO_TEXTO`, `BoardMensagem`, `boardsArquivoSchema`, `validarWidget`, `validarBoardInput`, `descreverConsulta`).
- Molde do store: `src/main/tarefas/store.ts` (`serialQueue` `:63`, `atomicWrite` `:72`, quarentena `:150-156`, `.bak-<dia>` `:160-175`, `createTarefasStore` `:122`). Molde dos canais: `src/main/tarefas/ipc.ts` (zod `.strict()`, `handle` com `WHEN_LOCKED`). Registro: `src/main/index.ts:2368` (store), `:2381` (broadcast só desbloqueado), `:2805` (`registerTarefasIpc`). Canais e eventos: `src/shared/ipc.ts` (`InvokeChannels`, o mapa `INVOKE` `:984`, `MainEvents`, `WHEN_LOCKED` `:1426`).
- Mensagens: `src/main/whatsapp/service.ts` (`chats()` `:720`, `lastMessages(chatId, max)` `:793`, que não zera as não lidas), `WHATSAPP_SCOPE_CHATS_MAX` (`src/shared/whatsapp.ts:180`), `whatsapp.status()`.
- Settings: `src/shared/settings-defaults.ts` (`AppSettings` `:114`, `DEFAULT_SETTINGS`), `src/main/settings/schema.ts` (lenient `:246`, `patchSchema` `:253-314`, `parseSettingsPatch` `:329`).

## Superfície

### Store (`src/main/boards/store.ts`, novo; sem Electron)
`createBoardsStore({ dir, now?, newId?, log? }): BoardsStore` no padrão do D5: `BOARDS_FILE = 'boards.json'`, fila serial, temporário + `rename`, `0o600`, cache, `boards.json.corrupt-<stamp>` quando o envelope é inválido (lista parte vazia), `boards.json.bak-<AAAA-MM-DD>` antes da primeira gravação do dia (7 mais recentes). Ausente = `{ version: 1, boards: [] }` sem gravar. Leitura tolerante por widget (D5): `validarWidget` em cada um; o inválido é entregue com `erro` = primeiro motivo e o resto como veio. Métodos:
- `list(): Promise<BoardsView>`; `get(id): Promise<Board | null>`.
- `save(input: unknown): Promise<BoardsActionResult>` (D7, por `validarBoardInput(input, gravado)`): cria no fim ou atualiza no lugar; `limite` no 21º; `invalido` com a mensagem do primeiro problema; nada gravado em erro.
- `delete(id)`, `duplicate(id)` (D7: logo depois do original; `limite` também conta aqui).
- Log só com ids e contagens: nunca nome de board, título de widget nem texto de widget.

### Mensagens (`src/main/boards/mensagens.ts`, novo; dependências injetadas)
`boardsMensagens(deps: { status(): Promise<{ state: WhatsAppState }>; chats(): Promise<WhatsAppChat[]>; lastMessages(chatId, max): Promise<WhatsAppMessage[]>; now(): number }, dias: number): Promise<{ estado: 'ligado'; mensagens: BoardMensagem[] } | { estado: 'desligado' }>` (D9): `state !== 'connected'` → `desligado` sem chamar mais nada; senão as conversas com `lastMessage.at ≥ now − dias` (até 10, as mais recentes), `lastMessages(id, 50)` de cada (falha de uma conversa = vazio dela), só as dentro da janela, juntadas com `chatName`/`chatKind`, da mais nova para a mais antiga, no máximo 500. Nunca chama `messages()` (que zera as não lidas).

### `BOARDS.md` (`src/main/boards/markdown.ts`, novo)
`boardsMarkdown(view: BoardsView, timeZone: string): string` (D18): cabeçalho de duas linhas; por board `## <nome> · id: <uuid>`, `<origem> · criado dd/mm · N widgets` e uma linha por widget `- <id> · <tipo> · <título> · <descreverConsulta(consulta)>` (texto: os primeiros 200 caracteres de `opcoes.texto`; widget com `erro`: `- <id> · <tipo> · <título> · não pôde ser montado`). Sem boards: "Nenhum board ainda.". Não é ligado ao Assistente aqui (187).

### Canais (`src/main/boards/ipc.ts`, novo; `src/shared/ipc.ts`; `src/main/index.ts`)
`registerBoardsIpc({ appOrigin, store, mensagens, log })`:
- `scribe:boards-list` (`undefined` → `BoardsView | BoardsFalha`), `scribe:boards-get` (`{ id }` → `Board | null`), `scribe:boards-save` (`{ board }` → `BoardsActionResult`), `scribe:boards-delete` (`{ id }` → `BoardsActionResult`), `scribe:boards-duplicate` (`{ id }` → `BoardsActionResult`, `id` do novo), `scribe:boards-whatsapp-mensagens` (`{ dias: 1..30 }` → o resultado acima). Pedido fora do formato (zod `.strict()`, id de 1 a 64) → `{ ok: false, erro: 'invalido', mensagem }` (ou `null` no get, `desligado` nas mensagens) sem tocar no store; exceção ao gravar → `falhou` com `BOARDS_ERRO_TEXTO.falhou`.
- Evento `scribe:boards-changed: BoardsView`: depois de toda gravação bem-sucedida, a todas as janelas, só desbloqueado (como `index.ts:2381`).
- Os seis canais e o evento no `InvokeChannels`/`INVOKE`/`MainEvents`/mapa de eventos; os seis `'refused'` em `WHEN_LOCKED`.
- Em `index.ts`, só blocos de ligação: o store (`dir: userData`), o `registerBoardsIpc` ao lado do `registerTarefasIpc` (`:2805`), as mensagens com `whatsapp.status`, `whatsapp.chats`, `whatsapp.lastMessages`. Exportar o store pelos serviços que o 185 e o 187 vão usar (`services.boards`, como `services.tarefas`).

### Último board aberto (D8)
`AppSettings.boardsUltimoAberto: string | null` (padrão `null`), lenient `z.string().min(1).max(64).nullable().catch(null)`, no `patchSchema` como `z.string().min(1).max(64).nullable()`. Sem tela.

## Critérios de aceite
- **CA1** (R5, D5) `test/boards-store.test.ts`: diretório vazio, `list()` → `{ boards: [] }` e nenhum arquivo criado; `save(exemplo "WhatsApp ao vivo")` → `{ ok: true, id }` com uuid, `stat(boards.json).mode & 0o777 === 0o600`, 5 widgets com ids de 8 caracteres; segundo `save` com o mesmo `id` e nome novo → `atualizadoEm` maior, `criadoEm` e `origem` iguais, mesma posição na lista.
- **CA2** (R1, D7) `test/boards-store.test.ts`: o 21º `save` → `{ ok: false, erro: 'limite' }` e o arquivo não muda; `save` com campo `cor` → `invalido` com "cor" na mensagem; `duplicate` → "WhatsApp ao vivo (cópia)", ids novos (board e todos os widgets), logo depois do original, `origem: 'manual'`; nome de 40 caracteres duplicado → 40 caracteres; `delete` de id inexistente → `nao-encontrado`.
- **CA3** (R9, D5) `test/boards-store.test.ts`: arquivo com JSON inválido → `boards.json.corrupt-<n>` e lista vazia; arquivo válido com um widget de `tipo: 'mapa'` → o board vem com esse widget e `erro` preenchido, os outros sem `erro`; `save` renomeando esse board (widget quebrado idêntico) → `ok`; primeira gravação do dia cria `boards.json.bak-<dia>`; com 8 cópias sobram 7; um espião de `log` nunca recebe o nome do board.
- **CA4** (R19, D9) `test/boards-mensagens.test.ts` com falsos: estado `stopped` → `{ estado: 'desligado' }` e `chats` nunca chamado; 12 conversas recentes e 1 fora da janela → `lastMessages` chamado para 10, com `max = 50`; uma conversa cuja leitura rejeita fica vazia e as outras vêm; 600 mensagens → 500, a primeira é a mais nova; nenhum método `messages` existe no falso (a chamada quebraria o teste).
- **CA5** (R17, D18) `test/boards-markdown.test.ts`: dois boards → as duas seções `## … · id: …` na ordem, a linha `- <id> · numero · Não lidas · <descreverConsulta da consulta dela>` (o teste monta o esperado chamando `descreverConsulta`); o widget de texto com 300 caracteres aparece cortado em 200; widget com `erro` diz "não pôde ser montado"; vazio → "Nenhum board ainda."; o texto não contém nenhum valor das views (o teste passa uma view de WhatsApp com "Ana Souza" ao lado e confere que o nome não aparece).
- **CA6** (R5) `test/boards-ipc.test.ts`, com `ipcMain` falso como `test/tarefas-ipc.test.ts`: `scribe:boards-save` com `{ board: …, extra: 1 }` → `invalido` sem chamar o store; save ok → um `scribe:boards-changed` com a view nova; bloqueado (o gate do `handle`) não emite; `scribe:boards-whatsapp-mensagens` com `dias: 31` → `{ estado: 'desligado' }` sem chamar a dependência.
- **CA7** (R5, e2e 5) `test/lock-ipc.test.ts` (caso novo): os seis canais `scribe:boards-*` são `'refused'` e o `handle` recusa bloqueado antes do handler.
- **CA8** (D8) `test/settings-store.test.ts` (caso novo): padrão `boardsUltimoAberto === null`; patch com `'abc'` grava; patch com 65 caracteres ou número é recusado (o patch inteiro, como os outros campos); arquivo antigo sem a chave lê `null`.

## Invariantes
- Nenhum canal existente muda de política em `WHEN_LOCKED`; `scribe:whatsapp-messages` e o serviço do WhatsApp não mudam.
- `index.ts` recebe só blocos de ligação (nenhuma regra de board nele).
- Nenhuma tela muda (o renderer não chama os canais ainda); o smoke continua com `+ 255`.

## Fora de escopo desta tarefa
- `scribe:boards-pedir` (185) e `scribe:chat-action-board` (187); a fonte `BOARDS.md` no Contexto (187); qualquer UI (183, 184).

## Gates
- `cd ~/Documents/GitHub/meeting-scribe-boards-182 && SMOKE_NO_SANDBOX=1 caffeinate -dimsu pnpm gates`
- Testes novos exigidos: `test/boards-store.test.ts` (CA1 a CA3), `test/boards-mensagens.test.ts` (CA4), `test/boards-markdown.test.ts` (CA5), `test/boards-ipc.test.ts` (CA6); casos novos em `test/lock-ipc.test.ts` (CA7) e `test/settings-store.test.ts` (CA8). Ajuste mecânico liberado onde `AppSettings` é montado à mão nos testes (listar no relatório).
