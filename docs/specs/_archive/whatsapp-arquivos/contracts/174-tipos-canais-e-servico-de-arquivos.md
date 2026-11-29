# Contrato 174 — Tipos, canais e serviço de arquivos do WhatsApp (main)
Feature: whatsapp-arquivos · Wave: 1 · Depende de: — · Spec: `docs/specs/whatsapp-arquivos/spec.md` (A1–A4, R1–R4) · Plan: D1–D5

Caminhos relativos a `apps/desktop/src`. Constituição: `~/CLAUDE.md`, `docs/specs/desktop-shell/design.md`. Modelos: `main/audio-files/service.ts` (`FileOpener`), `main/index.ts:2664-2672` (`chooseAttachmentSavePath`), `main/index.ts:1951-1958` (`fileOpener` com substituto do smoke), `main/whatsapp/service.ts:520-533` (`download`).

## Pré-condições
- Worktree `~/Documents/GitHub/meeting-scribe-whatsapp-arquivos`, branch `whatsapp-arquivos` a partir de `22c488a`.
- Só gates unitários neste contrato (`typecheck`, `lint`, `test`); o smoke fica para o 178.

## Superfície
- `shared/whatsapp.ts`: `WHATSAPP_DOWNLOADABLE_KINDS` (linha ~201) passa a `['image','video','audio','document','sticker']`; novo `WHATSAPP_OPENABLE_EXTENSIONS` (lista fechada da spec A3); novos tipos `WhatsAppFileRequest {chatId, messageId}`, `WhatsAppFileError = 'too-big'|'gone'|'unavailable'|'not-openable'|'open-failed'|'write-failed'|'cancelled'|'missing'`, `WhatsAppFileOpenResult`, `WhatsAppFileSaveResult {ok:true,name,folderLabel}|{ok:false,error}`, `WhatsAppFileRevealResult`, `WhatsAppFileState {messageId, saved:{name,folderLabel,at}}`; função pura `safeFileName(name, mime, kind)` exportada (ou em `shared/whatsapp-files.ts`, se preferir separar).
- `shared/ipc.ts`: canais `scribe:whatsapp-file-open`, `scribe:whatsapp-file-save`, `scribe:whatsapp-file-reveal`, `scribe:whatsapp-files` nos três lugares (`InvokeChannels`, mapa `INVOKE` ~1100-1123, `WHEN_LOCKED` `'refused'` ~1558-1585).
- `main/whatsapp/files.ts` (novo): `createWhatsAppFiles(deps)` com `deps = { download(req): Promise<WhatsAppMediaResult>, lookup(req): Promise<{media: WhatsAppMedia} | null> (para nome/mime/kind), fileOpener: FileOpener, chooseSavePath(defaultPath): Promise<string|null>, dir: string (userData/whatsapp/arquivos), registryPath: string (userData/whatsapp/arquivos.json), downloadsDir: string, homeDir: string, quarantine(path): Promise<void>, now(): number, log }`. Métodos: `open(req)`, `save(req)`, `reveal(req)`, `list(chatId)`, `clear()`.
- `main/index.ts`: instanciar com `nativeOpener`/`fileOpener` (substituto do smoke já registra `openedFiles`), `chooseSavePath` reaproveitando o mecanismo de `chooseAttachmentSavePath` (título "Salvar arquivo", botão "Salvar"; no smoke, registra em `smokeFixtures.saveDialogs` e responde `savePath` como hoje), `quarantine` por `execFile('/usr/bin/xattr', ['-w','com.apple.quarantine','0083;<hex epoch>;LAP Reunioes;', path])` (melhor esforço: erro vira log sem caminho); handlers dos 4 canais junto dos demais do WhatsApp (~3021-3060); `clear()` chamado onde logout/remove já apagam `corpus.dropMedia('WhatsApp')` (~3028-3029).
- `main/whatsapp/install.ts` `WHATSAPP_PATHS` (linha ~14): acrescentar `arquivos/` e `arquivos.json` se a lista for usada para o "Remover".
- Testes: `test/main/whatsapp-files.test.ts` (novo, com `deps` falsos e pasta temporária); `test/assistant.test.ts:260` (lista fixa de canais: + os 4 novos); teste de `safeFileName`.

## Critérios de aceite
- **CA1 — nome seguro.** `safeFileName('../../x/Proposta.pdf')` → `Proposta.pdf`; `'.env'` → `env`; nome com `\0`/controle limpo; 200 caracteres → ≤120 mantendo `.pdf`; `''` com mime `image/jpeg` kind `image` → `imagem.jpg` (ou `arquivo.jpg`; o implementador escolhe e documenta); `''` com `application/octet-stream` → `arquivo` sem extensão; figurinha → `.webp`. Testes para cada caso.
- **CA2 — abrir.** Dado `download` devolvendo bytes de PDF para `m9`, `open({chatId,messageId})` grava em `<dir>/<hash16>/<nome>` (pasta 0700, arquivo 0600, atômico), chama `quarantine(path)` e depois `fileOpener.openPath(path)`, devolve `{ok:true}`; segunda chamada não chama `download` de novo (arquivo existe) e abre o mesmo caminho. `openPath` rejeitando → `{ok:false,error:'open-failed'}`. Nome com extensão fora de `WHATSAPP_OPENABLE_EXTENSIONS` (ex. `instalador.command`, `sem-extensao`) → `{ok:false,error:'not-openable'}` **sem baixar nem gravar nada**. Erros do download (`too-big`,`gone`,`unavailable`) repassados.
- **CA3 — salvar.** `save(req)` chama `chooseSavePath(join(downloadsDir, nomeSeguro))`; `null` → `{ok:false,error:'cancelled'}` sem gravar; caminho devolvido → grava (0600, atômico), `quarantine`, registra em `registryPath` (`{[chave]: {path,name,at}}`, 0600) e devolve `{ok:true, name, folderLabel}` com `folderLabel` = pasta do arquivo com `homeDir` trocado por `~` (ex. `~/Downloads`). Falha de escrita → `write-failed`. O caminho completo nunca aparece no resultado.
- **CA4 — revelar e listar.** `reveal(req)` chama `showItemInFolder(path do registro)` → `{ok:true}`; sem entrada ou arquivo apagado → `{ok:false,error:'missing'}` e a entrada some do registro. `list(chatId)` devolve só as entradas da conversa cujo arquivo existe, com `{messageId, saved:{name, folderLabel, at}}`.
- **CA5 — limpeza e bloqueio.** `clear()` apaga `dir` e `registryPath`; logout e remove chamam `clear()` (teste existente de logout/remove estendido ou novo). Os 4 canais estão em `WHEN_LOCKED` como `refused` e o teste da lista de canais passa.
- **CA6 — paralelo e dedupe.** Duas chamadas simultâneas de `open` para a mesma mensagem fazem um único `download` (pode reaproveitar `mediaRequests` do serviço ou um `Map` próprio de promessas).
- **CA7 — gates unitários verdes**: `pnpm -C apps/desktop typecheck`, `lint`, `test`.

## Invariantes
- Nenhuma mudança na ponte Python nem em `client.ts`/`service.ts` além de, se necessário, expor o `lookup` da mensagem.
- Nenhum caminho vindo do renderer é usado; nenhum `shell.openExternal`, `spawn` de shell, nem execução de arquivo.
- Log e `detail` sem nome de arquivo nem de conversa (R36).
- Nada de UI neste contrato.

## Fora de escopo
- Renderer (175), Assistente (176/177), smoke e docs (178).

## Gates
`pnpm -C apps/desktop typecheck && pnpm -C apps/desktop lint && pnpm -C apps/desktop test`. Relatório: arquivos tocados, CA1–CA7 com evidência (nomes dos testes), decisões tomadas, o que não foi feito, bugs vistos fora do escopo. Não commitar.
