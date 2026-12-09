# Contrato 195: Tipos, classificação pelos bytes, guarda de anexos por conversa e os canais `scribe:chat-attach-*`

Feature `assistente-anexos` · Wave 1 · Depende de: 0.29.0 na main (contratos 192 a 194 mesclados) · Spec `../spec.md` (R1 e R2 no main, R4 na recusa tipada, R5, R6, R7, R10; N1, N2, N4) · Plan `../plan.md` (D1 a D5) · Mockup: nenhum (sem tela). **Você não commita.** Worktree `~/Documents/GitHub/meeting-scribe-anexos-195` (branch `anexos-195`). Roda em paralelo com o 198: você **não** edita `src/renderer/**`, `src/main/chat/{service,store,actions,sources,media-files}.ts`, `src/main/claude-cli/**`, `src/shared/{chat,assistant}.ts`, `src/main/smoke.ts` nem os modelos falsos.

Constituição: `CLAUDE.md` do usuário e o do projeto. Prevalecem sobre este contrato.

## Pré-condições
- A 0.29.0 (contratos 192 a 194) mesclada na `main` e a `assistente-anexos` criada dela; `pnpm gates` verde na ponta.
- Leia: `src/main/chat/media-files.ts` (`sniffMedia`, `writeMediaFile` como molde de gravação atômica 0600), `src/main/chat/folder-tools.ts` (`readNoFollow`, `withTempCopy` e o uso de `textutilToText`/`xlsxToText`), `src/main/chat/xlsx-text.ts` (`zipEntries`), `src/main/chat/textutil.ts`, `src/shared/whatsapp-attach.ts` (`MP4_BRANDS`), `src/main/email/attach.ts` (`attachmentName` como molde de nome), `src/main/index.ts` (`chooseEmailAttachments`, o `handle('scribe:email-attach-pick', …)`, o `clearScopes()` da abertura e o `fileTranscriber`/`secrets.getApiKey`), `src/shared/ipc.ts` (`InvokeChannels`, o mapa `INVOKE`, `WHEN_LOCKED`), `src/main/smoke-fixtures.ts` (`chosenEmailAttachments` como molde), `src/main/chat/store.ts` (`chatIdSchema`, `ChatStore.get`), `test/lock-ipc.test.ts`.

## Superfície

### `src/shared/chat-attachments.ts` (novo; sem zod, sem Node)
Exatamente o bloco do D1 do plan: `CHAT_ATTACHMENT_KINDS`, `ChatAttachmentKind`, `CHAT_ATTACHMENT_KIND_LABELS`, `CHAT_ATTACHMENT_BYTES_MAX`, `CHAT_ATTACHMENTS_PER_QUESTION_MAX`, `CHAT_ATTACHMENT_NAME_MAX`, `CHAT_ATTACHMENT_ID_PATTERN`, `ChatAttachmentInfo`, `CHAT_ATTACH_REFUSALS`, `ChatAttachRefusal`, `CHAT_ATTACH_REFUSAL_TEXT` (os oito textos palavra por palavra), `ChatAttachAddResult`, `ChatAttachPickItem`, `ChatAttachPickResult`, `CHAT_ATTACH_FOLDER_NOTICE`, `CHAT_DROP_LABEL`, e as funções puras:
- `attachmentDisplayName(name)`: tira caractere de controle (< 0x20 e 0x7f), troca `/`, `:`, crase, `"`, `«` e `»` por `'` ou espaço, junta espaços, apara; acima de 200, corta preservando a extensão de até 12 caracteres (como `attachmentName`); vazio → `'anexo'`.
- `attachmentSizeLabel(bytes)`: `'820 bytes'`, `'240 KB'` (arredondado), `'1,4 MB'` (uma casa, vírgula).
- `attachmentExt(name)`: a extensão minúscula sem ponto, `''` sem extensão.

### `src/main/chat/attachment-kind.ts` (novo; puro, sem disco)
`classifyAttachment(name: string, bytes: Uint8Array): { ok: true; kind: ChatAttachmentKind; ext: string } | { ok: false; error: 'tipo' | 'disfarcado' }` exatamente pelas regras do D2 (ordem das assinaturas, OLE só com `doc`, ZIP pelas entradas, áudio pelas assinaturas listadas, vídeo e EBML recusados, texto só com extensão de texto e UTF-8 válido sem byte nulo, disfarce pela tabela `ATTACHMENT_EXTS: Readonly<Record<ChatAttachmentKind, readonly string[]>>`, exportada). `ext` = a do tipo de imagem/PDF achado pelos bytes, `bin` nos outros.
Em `src/main/chat/xlsx-text.ts`, só: `export function zipEntryNames(bytes: Uint8Array): string[] | null` (os nomes das entradas pelo `zipEntries` que já existe; ZIP inválido → `null`) e `export function zipEntryText(bytes, name, max): string | null` (para a entrada `mimetype` do ODT). Nenhum outro comportamento de `xlsxToText` muda.

### `src/main/chat/attachments.ts` (novo; sem Electron)
`createChatAttachments(deps: { dir: string; chatExists(chatId: string): Promise<boolean>; hasTranscriptionKey(): boolean; textutil?: (path: string, signal?: AbortSignal) => Promise<string>; now?: () => number; newId?: () => string }): ChatAttachments`, exatamente com a API, as regras de `add`, a ordem das recusas e o formato de pasta e índice do D4 (pasta `chat-attachments/<chatId>/` ou `chat-attachments/.nova/`, 0700; `<id>.<ext>`, `<id>.txt` e `index.json` 0600; temporário + `rename`; fila serial). Também:
- `ChatAttachmentsForService` (o subconjunto que o 196 vai receber) e `StoredAttachment` exportados.
- `pick(key, paths)`: no máximo os 8 − (já em preparo) primeiros caminhos são lidos; os outros voltam como item `{ name, size: null, result: { ok: false, error: 'limite' } }` sem serem lidos; cada caminho por `readNoFollow(path, CHAT_ATTACHMENT_BYTES_MAX)`; `[]` → `null` (cancelou).
- `claim`, `sent`, `bytes` (relê com `readNoFollow`), `text`, `saveText(chatId, id, text, estado: 'pronto' | 'falhou')`, `addDownloaded(chatId, name, bytes, site)` (só PDF pelos bytes; senão `{ ok: false, error: 'tipo' }`), `dropChat`, `clearPreparo`, `sweep` como no D4.
- Nenhum log com nome de arquivo nem conteúdo: só contagens e o motivo.

### Canais (`src/shared/ipc.ts`, `src/main/index.ts`)
- `InvokeChannels` e `INVOKE`: `'scribe:chat-attach-add'` (`{ chatId: string | null; name: string; bytes: Uint8Array }` → `ChatAttachAddResult`), `'scribe:chat-attach-pick'` (`{ chatId: string | null }` → `ChatAttachPickResult`), `'scribe:chat-attach-remove'` (`{ chatId: string | null; id: string }` → `{ ok: boolean }`); os três `'refused'` em `WHEN_LOCKED`.
- Os esquemas zod `.strict()` dos três pedidos e as funções que validam e chamam a guarda ficam em `attachments.ts` (`attachAddRequest`, `attachPickRequest`, `attachRemoveRequest`, exportadas e testáveis); pedido fora do formato → `{ ok: false, error: 'falhou' }` no add, `null` no pick, `{ ok: false }` no remove, sem tocar no disco.
- `index.ts`, só blocos de ligação: a guarda (`dir: userData`, `chatExists: (id) => chatStore.get(id).then((chat) => chat !== null && chat.meetingId === null)`, `hasTranscriptionKey: () => secrets.getApiKey() !== null`); `chooseChatAttachments()` no molde de `chooseEmailAttachments` (título "Anexar à pergunta", botão "Anexar", `['openFile', 'multiSelections']`; no smoke, `smokeFixtures.chosenChatAttachments`); os três `handle` ao lado dos do chat; na abertura, depois do `clearScopes()` que já existe, `clearPreparo()` e `sweep()` (falha só vai ao log, sem nome de arquivo). Exportar a guarda pelos serviços (`services.chatAttachments`) para o 196 e o 199.
- `src/main/smoke-fixtures.ts`: `chosenChatAttachments: string[]` (padrão `[]`). Nada mais.

## Critérios de aceite
- **CA1** (R5, R6, D2) `test/chat-attachment-kind.test.ts`: `a.pdf` com `%PDF-1.7…` → `{ ok: true, kind: 'pdf', ext: 'pdf' }`; `foto.jpeg` com PNG → `imagem`, `ext: 'png'`; `doc.docx` (ZIP com `word/document.xml`) → `word`; `plan.xlsx` (ZIP com `xl/workbook.xml`) → `planilha`; `texto.odt` (ZIP com `mimetype` = `application/vnd.oasis.opendocument.text`) → `word`; `velho.doc` com OLE → `word`; `velho.xls` com OLE → `tipo`; `nota.rtf` com `{\rtf1` → `word`; `dados.csv` UTF-8 → `texto`; `dados.csv` com byte nulo → `tipo`; `sem-ext` com texto → `tipo`; `audio.m4a` (`ftyp` `M4A `) → `audio`; `voz.mp3` com `ID3` → `audio`; `clip.mp4` (`ftyp` `isom`) → `tipo`; `apres.pptx` (ZIP com `ppt/presentation.xml`) → `tipo`; `slides.key` e `pacote.zip` (ZIP sem `word/` nem `xl/`) → `tipo`; `planilha.numbers` → `tipo`; `video.webm` (EBML) → `tipo`.
- **CA2** (N2, disfarce) `test/chat-attachment-kind.test.ts`: `relatorio.pdf` com bytes de PNG → `disfarcado`; `nota.txt` com `%PDF-` → `disfarcado`; `imagem.png` com `%PDF-` → `disfarcado`; `scan` (sem extensão) com `%PDF-` → `pdf`; `arquivo.bin` com PNG → `imagem`; um `.svg` com `<svg …>` → `tipo` (nunca imagem).
- **CA3** (R7, R10, D4) `test/chat-attachments.test.ts` em pasta temporária: `add(null, 'Relatório Q4.pdf', pdf)` → `{ ok: true, attachment: { id: /^[0-9a-f]{16}$/, name: 'Relatório Q4.pdf', kind: 'pdf', size } }`; existem `.nova/<id>.pdf` e `.nova/index.json`, ambos com `mode & 0o777 === 0o600`, a pasta com `0o700`; nenhum nome de arquivo na pasta contém "Relatório"; 9º `add` na mesma chave → `limite` e nada gravado; 20 MB + 1 byte → `grande` sem gravar; 0 bytes → `ilegivel`.
- **CA4** (R5) `test/chat-attachments.test.ts`: áudio com `hasTranscriptionKey: () => false` → `audio-sem-chave` e nada gravado; com `true` → ok e `texto: 'pendente'` no índice; docx com `textutil` falso que lança → `ilegivel`; docx com `textutil` que devolve "Olá" → `<id>.txt` com "Olá" e `texto: 'pronto'`; xlsx real pequeno → `<id>.txt` com o conteúdo da célula.
- **CA5** (R10, conversa apagada) `test/chat-attachments.test.ts`: `add('c1', …)` com `chatExists('c1') === false` → `conversa`; `remove(null, id)` de preparo → `{ ok: true }` e os arquivos somem; `remove` do mesmo id de novo → `{ ok: false }`; `claim(null, 'c1', [a, b])` → os dois em `c1/` como `enviado` e `.nova/` sem eles; `claim(null, 'c1', [a, 'ffffffffffffffff'])` → `null` e nada mudou; `remove('c1', a)` de um enviado → `{ ok: false }`; `dropChat('c1')` → a pasta `c1/` não existe mais.
- **CA6** (N2, link simbólico) `test/chat-attachments.test.ts`: `pick(null, [link simbólico para um PDF])` → item `ilegivel` e o alvo não é lido; `chat-attachments/c2` criado antes como link simbólico para outra pasta → `add('c2', …)` → `falhou` e nada é gravado no alvo; `bytes('c1', a)` depois de trocar `<a>.pdf` por um link → `null`.
- **CA7** (D4) `test/chat-attachments.test.ts`: `pick(null, [p1 … p10])` com 0 em preparo → 8 itens lidos e 2 com `limite` sem leitura (um `readFile` espião não é chamado para eles); `pick(null, [])` → `null`; `clearPreparo()` → `.nova/` some e a linha `preparo` de `c1/index.json` sai (o enviado fica); `sweep()` com `chatExists` falso para `c3` → `c3/` some, `c1/` fica; `addDownloaded('c1', 'doc.pdf', pdf, 'exemplo.com')` → enviado com `origem: 'link'` e `site`, sem contar no limite de preparo; com PNG → `tipo`.
- **CA8** (D3) `test/chat-attachments.test.ts`: `attachAddRequest` com `{ chatId: null, name: 'a.pdf', bytes: <Uint8Array>, extra: 1 }` → `falhou` sem chamar a guarda; com `bytes` como array comum → `falhou`; `attachRemoveRequest` com `id: '../x'` → `{ ok: false }` sem chamar a guarda.
- **CA9** (N4) `test/lock-ipc.test.ts` (caso novo): `'scribe:chat-attach-add'`, `'scribe:chat-attach-pick'` e `'scribe:chat-attach-remove'` são `'refused'` e o `handle` recusa bloqueado antes do handler (o seletor não abre).

## Invariantes
- Nenhum canal existente muda de política; `scribe:chat-send` e o serviço do chat não mudam (o 196 faz o envio).
- `xlsxToText`, `sniffMedia`, `readNoFollow` e `textutilToText` não mudam de comportamento (`test/folder-tools.test.ts` e `test/chat-media-files.test.ts` verdes sem mudar asserção).
- `index.ts` recebe só blocos de ligação; nenhuma tela muda; o smoke continua com `+ K`.
- Nenhum caminho de arquivo volta ao renderer em nenhum dos três canais.

## Fora de escopo desta tarefa
- Envio com anexos, cópia na pasta da conversa, transcrição, `ChatMessage.attachments` e a limpeza no `remove` da conversa (196); qualquer tela (197, 198); PDF por link (199); smoke (200).

## Gates
- `cd ~/Documents/GitHub/meeting-scribe-anexos-195 && SMOKE_NO_SANDBOX=1 caffeinate -dimsu pnpm gates`
- Testes novos exigidos: `test/chat-attachment-kind.test.ts` (CA1, CA2), `test/chat-attachments.test.ts` (CA3 a CA8); caso novo em `test/lock-ipc.test.ts` (CA9). Os ZIPs e o OLE dos testes são montados em memória no próprio teste (bytes mínimos com as entradas pedidas), sem arquivo binário novo no repositório além do que `test/fixtures` já tem.
