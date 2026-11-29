---
feature: whatsapp-arquivos
status: arquivada em 29/11/2026 (versão 0.27.0, commit 567ac0a); aprovada pelo Andrew em 29/11/2026 ("Aprovo, segue")
criado: 2026-11-24
semana: 2026-W48
base: main 22c488a (0.26.2)
versao-alvo: 0.27.0
---

# Spec — Arquivos e documentos do WhatsApp: baixar, abrir e mostrar no Finder

## Problema e objetivo

Na conversa do WhatsApp dentro do app, uma mensagem com documento aparece só como um chip de texto ("documento Proposta_Migracao_Tribecca_LAP.pdf · 319 KB") sem nenhuma ação. Figurinha idem. Imagem, vídeo e áudio têm "Baixar", mas só mostram dentro do balão: não há como guardar o arquivo no Mac nem abrir no app padrão. Pedido do Andrew, com print: **"preciso poder baixar arquivos e documentos"**.

Objetivo: todo documento ou mídia de uma conversa do WhatsApp (recebido ou enviado) pode ser **aberto no app padrão do Mac**, **salvo na pasta que o Andrew escolher** (Downloads por padrão) e, depois de salvo, **mostrado no Finder**; o mesmo pelo Assistente, por um cartão próprio e como anexo no cartão "Responder por email".

## Vocabulário

- **Mídia**: qualquer anexo de mensagem do WhatsApp: `image`, `video`, `audio`, `document`, `sticker` (`WhatsAppMedia` em `shared/whatsapp.ts`).
- **Documento**: mídia `document` (PDF, Word, planilha, zip, qualquer arquivo).
- **Baixar**: trazer os bytes da ponte para o app (`scribe:whatsapp-media`, rota `/chats/:id/messages/:msg/media`). Já existe para imagem, vídeo e áudio.
- **Abrir**: gravar o arquivo numa pasta gerida pelo app e abrir no app padrão do Mac (`shell.openPath`).
- **Salvar**: gravar o arquivo onde o Andrew escolher, com diálogo nativo, sugerindo `~/Downloads/<nome>`.
- **Mostrar no Finder**: `shell.showItemInFolder` no arquivo salvo.

## O que existe hoje (âncoras)

- Ponte (`services/whatsapp-bridge/`, neonize): `GET /chats/:id/messages/:msg/media` devolve os bytes de imagem, vídeo, áudio, **documento e figurinha** (contrato 148), limite 64 MB, cache 7 dias em `userData/whatsapp/session/media/`, erros `missing`/`too-big`/`gone`/`failed`. Mensagens anteriores ao contrato 148 não têm a chave (`downloadable: false`).
- Main: `service.download()` (`main/whatsapp/service.ts:520-533`) → `client.media`; canal `scribe:whatsapp-media {chatId, messageId}` → `{ok, mime, bytes} | {ok:false, error}`; a IA usa o mesmo caminho (`main/whatsapp/assistant-tools.ts`, `ver_midia_whatsapp`).
- Renderer: `MessageMedia.tsx` mostra o chip (`MediaChip`) quando `!canDownload(media)`; **`WHATSAPP_DOWNLOADABLE_KINDS = ['image','video','audio']`** (`shared/whatsapp.ts:201`) é o único bloqueio de documento e figurinha. Depois de "Baixar": imagem inline, vídeo `<video>`, áudio `AudioPlayer` + Transcrever.
- Padrão de arquivo no app: `FileOpener {openPath, showItemInFolder}` (`main/audio-files/service.ts:41`), `fileOpener` com substituto do smoke que registra `smokeFixtures.openedFiles` (`main/index.ts:1951-1958`); `chooseAttachmentSavePath` + `dialog.showSaveDialog` 'Salvar anexo' registrando `smokeFixtures.saveDialogs` (`index.ts:2664-2672`); `MeetingFiles.tsx:100-160` com `ActionButton` "Abrir", "Mostrar no Finder", "Baixar…" e "Salvo"/"Não salvou" por 2,5 s; anexo de e-mail (`ReadingPane.tsx:425-454`) com "Baixar"/"Baixando…" e "Salvo como X.". Regra do app: **o caminho sai do registro no main, nunca do renderer**.
- Bloqueio: todo canal `scribe:whatsapp-*` é `refused` em `WHEN_LOCKED` (`shared/ipc.ts:1558-1585`); o teste `test/assistant.test.ts:260` e o `whatsappLockCheck` do smoke cobrem canal novo com o prefixo.
- Assistente: cartões `lap-acao` (`CHAT_ACTION_KINDS`, `shared/assistant.ts:120-145`; parse em `main/chat/actions.ts`; render em `ActionCards.tsx`); `email-resposta` com `anexos: [{id, pedido}]` resolvidos pelo índice `PASTAS.md` (`emailReplyAttachments`, `actions.ts:827-861`) e levados ao Composer por `scribe:chat-action-email-compose` (`composeAttachments`, `actions.ts:1446-1462`). A fonte WhatsApp já entrega à IA a linha `[anexo: documento X · 319 KB · mídia <id>]` (`main/whatsapp/export.ts:96-103`).
- Smoke: ponte `--backend fake`; mensagens do Bruno `m8` imagem, `m9` documento `contrato-revisado.pdf` (PDF real gerado por `tiny_pdf`), `m10` figurinha; `whatsappMediaCheck` (`smoke.ts:6757`) como modelo; `expectedShots = SCREENS.length * THEMES.length + 251` (317).

## Requisitos

### A. Tipos e canais (shared + main)

- **A1.** `WHATSAPP_DOWNLOADABLE_KINDS` passa a incluir `document` e `sticker`. A regra N7 da spec `ia-midia` ("os botões Baixar e Transcrever não mudam") fica revogada por esta spec.
- **A2.** Quatro canais novos, todos `refused` com o app bloqueado:
  - `scribe:whatsapp-file-open {chatId, messageId}` → `{ok:true} | {ok:false, error}`.
  - `scribe:whatsapp-file-save {chatId, messageId}` → `{ok:true, name, folderLabel} | {ok:false, error}` (`folderLabel` é a pasta escolhida com `~`, ex. `~/Downloads`; `error:'cancelled'` quando o Andrew fecha o diálogo).
  - `scribe:whatsapp-file-reveal {chatId, messageId}` → `{ok:true} | {ok:false, error:'missing'}`.
  - `scribe:whatsapp-files {chatId}` → `WhatsAppFileState[]` = `{messageId, saved: {name, folderLabel, at}}` só das mensagens que têm arquivo salvo e que ainda existe no disco.
  - Erros possíveis: `too-big`, `gone`, `unavailable` (os da mídia), `not-openable` (tipo fora da lista do Abrir), `open-failed`, `write-failed`, `cancelled`, `missing`.
- **A3. Serviço de arquivos** (`main/whatsapp/files.ts`, novo): recebe `deps = {download, fileOpener, chooseSavePath, dir, registryPath, clock}`.
  - Os bytes vêm sempre de `service.download()` (o mesmo caminho da tela e da IA); nunca de caminho vindo do renderer.
  - **Nome seguro**: o nome do arquivo da mensagem é dado externo. Sanitizar: só o último segmento (sem `/`, `\`, `..`), sem caracteres de controle, sem ponto inicial, no máximo 120 caracteres mantendo a extensão; vazio → `arquivo`. Extensão: a do nome; sem extensão, a derivada do mime para imagem/áudio/vídeo/figurinha (`webp`) e `pdf` para `application/pdf`; senão sem extensão.
  - **Abrir** grava em `userData/whatsapp/arquivos/<hash16(chatId, messageId)>/<nome-seguro>` (pasta 0700, arquivo 0600, gravação atômica), reaproveita se já existir e chama `fileOpener.openPath`. **Só abre extensões da lista `WHATSAPP_OPENABLE_EXTENSIONS`** (`shared/whatsapp.ts`): `pdf png jpg jpeg gif webp heic heif bmp tif tiff mp4 mov m4v webm mp3 m4a aac ogg opus wav flac docx doc xlsx xls pptx ppt odt ods odp rtf txt csv md json zip`. Fora da lista (sem extensão, `app`, `pkg`, `dmg`, `sh`, `command`, `py`, `js`, `html`, `svg`, `xml`, `jar`, `apk`, `exe`, etc.; `svg`/`xml` saíram na revisão do 174 porque abrem no navegador e podem rodar script): `not-openable`; o arquivo pode ser salvo, nunca aberto pelo app.
  - **Salvar** chama `chooseSavePath(join(downloads, nome-seguro))` (título "Salvar arquivo", botão "Salvar"), grava no caminho devolvido pelo diálogo (0600, atômico) e registra em `userData/whatsapp/arquivos.json` (`{[chave]: {path, name, at}}`, 0600). O registro é a única fonte de "já salvo"; `files()` descarta entradas cujo arquivo sumiu.
  - **Quarentena**: todo arquivo gravado (aberto ou salvo) recebe o atributo `com.apple.quarantine` (via `xattr -w`, melhor esforço, sem bloquear se falhar), para o Gatekeeper tratar como download quando o Andrew abrir depois.
  - **Mostrar no Finder** revela só o caminho do registro (`showItemInFolder`); nada do renderer.
  - Pedidos iguais em paralelo não baixam duas vezes (reaproveitar o `mediaRequests` do serviço).
  - "Sair da conta" e "Remover" apagam `arquivos/` e `arquivos.json` (junto com o que já apagam hoje). O cache de `arquivos/` não tem TTL nesta versão.
- **A4.** Nenhum arquivo é executado; o app nunca chama `shell.openExternal` nem `spawn` com o arquivo; só `openPath`/`showItemInFolder`. Log sem nome de arquivo nem conversa (R36: `detail` só `chave=valor` numérico/booleano; extensão fixa pode).

### B. Tela do WhatsApp (`MessageMedia.tsx`)

- **B1. Documento**: o chip vira um bloco (fundo `--bg-sunken` no recebido, `--bg-raised` no enviado) com o ícone `FileText`, o **nome** e "· tamanho" em `--text-faint` (a palavra "documento" sai do balão; a prévia da lista continua com ela) e, na linha de baixo, as ações de 28 (`ActionButton`): **"Abrir"** (`ExternalLink`) e **"Salvar…"** (`Download`). Enquanto baixa: o botão clicado mostra "Baixando…" desabilitado e o outro fica desabilitado. Documento fora da lista do Abrir mostra só "Salvar…".
- **B2. Figurinha**: igual a imagem: "Baixar" e depois a figurinha inline (webp, até 160 px) com a sobreposição no clique como a imagem.
- **B3. Imagem, vídeo e áudio**: o "Baixar" continua igual (busca e mostra inline). Depois de mostrado, abaixo da mídia, a linha de ações de 28: **"Abrir"** e **"Salvar…"** (áudio mantém "Transcrever" na mesma linha, antes). No balão enviado (fundo `--accent`) os botões usam a variante na cor do texto do balão com borda a 35%, como o "Transcrever" de hoje. Enquanto baixa, o botão clicado mostra `LoaderCircle` + "Baixando…" e os demais ficam desabilitados (opacidade 50).
- **B4. Depois de Salvar** (qualquer tipo): no lugar de "Salvar…", o texto "Salvo em ~/Downloads" (12, `--text-muted`, `role="status"`, `data-wa-saved`) e o botão **"Mostrar no Finder"** (`Folder`). O estado vem de `scribe:whatsapp-files {chatId}` ao abrir a conversa e é atualizado localmente depois de salvar; se o Finder responder `missing`, volta a "Salvar…" com o aviso "Arquivo não encontrado" em 12 `--rec` por 3 s.
- **B5. Erros** em 12 `--rec`, `role="alert"`, `data-wa-media-error` (texto de `mediaErrorText` + novos: `not-openable` → "Esse tipo de arquivo não abre pelo app; salve e abra você mesmo.", `open-failed` → "O Mac não conseguiu abrir o arquivo.", `write-failed` → "Não foi possível gravar o arquivo."). `cancelled` não mostra nada.
- **B6.** Mensagem antiga sem chave (`downloadable:false`) continua chip sem ação com o `title` `OLD_MEDIA_TITLE`. Mensagem enviada por mim (`fromMe`) tem as mesmas ações.
- **B7.** A prévia da lista de conversas (`format.ts`) não muda.

### C. Assistente

- **C1. Cartão `whatsapp-arquivo`**: a IA propõe `{"tipo":"whatsapp-arquivo","conversa":"<chatId>","midia":"<id da mídia>","nota":"…opcional…"}`. O main valida: a mensagem existe na conversa, tem mídia e `downloadable`; preenche `name`, `kind`, `size`, `chatName`; cartão inválido é descartado (não renderiza), como nos demais. Render: título "Arquivo do WhatsApp", linha com o ícone do tipo, o nome, "· tamanho" e "· conversa", a nota em 13; ações **"Abrir"** e **"Salvar…"** (os mesmos canais de A2), e depois de salvar "Salvo em ~/Downloads" + "Mostrar no Finder". Status: `proposed` → `done` ao abrir ou salvar; o cartão continua com "Abrir" (e "Salvar…" enquanto não salvo; depois "Salvo em ~/Downloads" + "Mostrar no Finder"); `failed` só quando a ação falha, com o erro em 12 `--rec`. Título do cartão com o ícone do WhatsApp da barra (`Smartphone`). O cartão chama diretamente `scribe:whatsapp-file-*`; sem canal `chat-action` novo.
- **C2. Instrução ao modelo** (`main/claude-cli/chat.ts`): quando a conversa do WhatsApp (fonte `whatsapp`) tem `[anexo: … · mídia <id>]` e o Andrew pede o arquivo ("me manda", "baixa", "abre o PDF"), propor o cartão `whatsapp-arquivo`; nunca inventar id. Em turno em que uma mídia foi aberta pela ferramenta, este cartão continua permitido (não altera nada).
- **C3. Anexo do WhatsApp no `email-resposta`**: `anexos` aceita também `{"whatsapp":{"conversa":"<chatId>","midia":"<id>"},"pedido":"…"}`. O main resolve pela ponte (nome, tamanho, `downloadable`) e grava `EmailReplyAttachment` com `source:'whatsapp'`, `chatId`, `messageId`, `folderLabel:'WhatsApp · <conversa>'`; não resolvido → `missing`. No Composer (`composeAttachments`), os bytes vêm de `whatsapp.media()` no clique em "Abrir no Composer"; falha → `skipped`. Limites do e-mail valem (20 MB, 10 arquivos). O cartão mostra a linha "pedido → WhatsApp · Bruno Lima / nome · tamanho" com o ícone do tipo no lugar do `Paperclip`; quando não cabe, a **origem** é truncada primeiro (o nome do arquivo tem prioridade; `title` com tudo).
- **C4.** Nada disso envia e-mail nem mensagem; o envio continua só pelo clique do Andrew no Composer.

### D. Smoke, docs e fechamento

- **D1.** Checks novos no grupo WhatsApp (`whatsappArquivoChecks`), com a ponte fake e fixtures: `docChip` (m9 mostra Abrir e Salvar…), `docOpen` (Abrir → `openedFiles` com `action:'open'`, caminho dentro de `userData/whatsapp/arquivos/`, arquivo com os bytes do PDF fake), `docSave` (Salvar… → `saveDialogs` com `defaultPath` terminado em `contrato-revisado.pdf`, arquivo gravado no `savePath` da fixture, chip "Salvo em" + Mostrar no Finder), `docReveal` (→ `openedFiles` `action:'reveal'` no caminho salvo), `docNotOpenable` (mensagem fake `type:document` com nome `script.command`: só Salvar…), `sticker` (m10 Baixar → `<img>`), `saved-reload` (reabrir a conversa mantém "Salvo em"), `cartao` (script do `fake-acp-agent` emite `whatsapp-arquivo` do m9 → cartão com o nome; Abrir → `openedFiles`), `emailAnexoWhatsApp` (email-resposta com anexo whatsapp → Composer com o chip e `emailSendCalls 0`), `locked` (já coberto pelo prefixo). Nenhum download real: tudo da ponte fake. `expectedShots` ajustado para os prints novos (`whatsapp-arquivo-light`, `whatsapp-arquivo-salvo-light`, `assistente-whatsapp-arquivo-light`; + o dark do primeiro).
- **D2.** Docs: README (seção WhatsApp, linha ~240), `apps/desktop/resources/assistente/guia-do-app.md` (seção WhatsApp e cartões), `services/whatsapp-bridge/README.md` se mudar algo, `docs/telas/README.md` + artboards `WhatsApp.dc.html` (balão de documento com ações) e `PrintAssistenteWhatsApp.dc.html` (cartão), `design.md` (parágrafo do balão de mídia), `notas-release.md`, `docs/specs/ia-midia/spec.md` N7 anotada como revogada.

## Regras

- R1. O caminho de arquivo nunca atravessa o IPC do renderer para o main; o renderer só conhece `chatId`/`messageId` e um rótulo de pasta com `~`.
- R2. Só `shell.openPath` e `shell.showItemInFolder`; lista fechada de extensões para abrir; quarentena em tudo que o app grava.
- R3. Com o app bloqueado, todos os canais `scribe:whatsapp-file-*`/`whatsapp-files` são recusados (prefixo).
- R4. Nome de arquivo e de conversa não entram em log nem no `detail` do smoke (só contagens, booleanos e extensões fixas).
- R5. Nenhum envio automático: o cartão e o anexo só preparam; o envio continua pelo clique.
- R6. Tokens do design: `ActionButton` de 28, raio 4/6, sem sombra, sem cor nova.

## Telas de impacto no usuário

1. **WhatsApp › conversa**: balão de documento com "Abrir" e "Salvar…"; figurinha com "Baixar" e depois inline; imagem/vídeo/áudio ganham "Abrir" e "Salvar…" abaixo da mídia; estado "Salvo em ~/Downloads" + "Mostrar no Finder".
2. **Assistente**: cartão novo "Arquivo do WhatsApp" (Abrir / Salvar… / Mostrar no Finder); cartão "Responder por email" aceita anexo vindo do WhatsApp (linha com a origem "WhatsApp · conversa").
3. **Email › Composer**: chip de anexo vindo do WhatsApp (mesmo chip de hoje; sem mudança visual).
4. Configurações: nenhuma mudança. Mensagens antigas sem chave: nenhuma mudança (chip como hoje).

## Critérios de aceite (fio da meada)

- CA-A: PDF recebido ontem → "Abrir" abre no Preview em menos de 3 s (ponte local); "Salvar…" sugere `~/Downloads/Proposta_Migracao_Tribecca_LAP.pdf`, grava, chip vira "Salvo em ~/Downloads" com "Mostrar no Finder" que seleciona o arquivo no Finder; fechar e reabrir a conversa mantém o estado.
- CA-B: arquivo `instalador.command` recebido → só "Salvar…"; o app nunca o abre.
- CA-C: com o app bloqueado, clicar em qualquer ação é recusado (`LOCKED_ERROR`).
- CA-D: no Assistente, "abre o PDF que o Bruno mandou" → cartão `whatsapp-arquivo` com o nome certo; "responde o e-mail do Michel anexando a proposta que o Bruno mandou no WhatsApp" → cartão email-resposta com a linha do anexo WhatsApp e o Composer com o chip; nada enviado.
- CA-E: `pnpm gates` da raiz verde; checks D1 ok; nenhum download fora da ponte fake.

## Fora de escopo

- Seção "Arquivos da conversa" no painel Detalhes (candidata à próxima versão).
- Envio de documento pela ponte (só imagem/vídeo hoje).
- Miniatura antes do clique; pré-visualização dentro do app (Quick Look).
- TTL ou teto do cache `userData/whatsapp/arquivos/`.
- Baixar mensagens antigas sem chave (`downloadable:false`).

## Riscos

- `shell.openPath` abre pelo app padrão da extensão: a lista fechada e a quarentena mitigam; ainda assim, zip e Office podem conter conteúdo malicioso, como em qualquer download do navegador. Avisado nas notas.
- Documento com mime `application/octet-stream` e nome sem extensão: só Salvar.
- O `xattr` pode não existir ou falhar em FS estranho: melhor esforço, registrado em log sem caminho.

## Verificação end-to-end

Teste navegado em sessão nova (prompt no fechamento): conversa real com PDF (o da Tribecca), imagem, áudio e figurinha; Abrir/Salvar…/Mostrar no Finder; app bloqueado; cartão pelo Assistente; anexo WhatsApp no email-resposta até o Composer (sem enviar).
