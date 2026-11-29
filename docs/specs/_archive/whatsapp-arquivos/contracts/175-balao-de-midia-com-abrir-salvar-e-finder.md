# Contrato 175 — Balão de mídia com Abrir, Salvar… e Mostrar no Finder (renderer)
Feature: whatsapp-arquivos · Wave: 2 · Depende de: 174 · Spec: `docs/specs/whatsapp-arquivos/spec.md` (B1–B7, R1, R6) · Plan: D5, D9 · Mockups: `mockups/png/01-balao-documento.png`, `02-balao-baixando.png`, `03-balao-salvo.png`, `04-balao-nao-abre.png`, `07-balao-documento-dark.png` (abrir os PNGs e seguir o desenho).

Caminhos relativos a `apps/desktop/src`. Constituição: `~/CLAUDE.md`, `docs/specs/desktop-shell/design.md`.

## Pré-condições
- Contrato 174 commitado na branch (canais `scribe:whatsapp-file-open|save|reveal`, `scribe:whatsapp-files`, tipos `WhatsAppFileState`, `WHATSAPP_OPENABLE_EXTENSIONS`, `WHATSAPP_DOWNLOADABLE_KINDS` com documento e figurinha).
- Só gates unitários; o smoke fica para o 178.

## Superfície
- `renderer/src/features/whatsapp/MessageMedia.tsx` (`MediaChip` ~255, `MessageMedia` ~269-345, botão Baixar ~303-318, imagem/vídeo/áudio ~320-330).
- `renderer/src/features/whatsapp/media.ts` (`canDownload` ~41, `mediaErrorText` ~47-56; novo mapa de estado "salvo" por `chatId/messageId` e helpers puros `isOpenable(media)`, `savedLabel(state)`).
- `renderer/src/features/whatsapp/WhatsAppScreen.tsx`: ao abrir uma conversa, `invoke('scribe:whatsapp-files', {chatId})` uma vez e alimentar o mapa; passar `chatId` ao `MessageMedia` se ainda não passa.
- `renderer/src/design/ActionButton.tsx` (usar; não alterar salvo se precisar de uma variante "no balão enviado" — ver abaixo).
- Testes: `test/renderer/whatsapp-media*.test.ts` (ou o arquivo que já cobre `media.ts`/`MessageMedia`); helpers puros testados sem DOM.

## Critérios de aceite
- **CA1 — documento (B1).** Mensagem `document` com `downloadable:true` renderiza o bloco (fundo `--bg-sunken` no recebido, `--bg-raised` no enviado) com `FileText`, o **nome** (sem a palavra "documento"), "· tamanho" em `--text-faint` e, abaixo, `ActionButton` de 28 **"Abrir"** (`ExternalLink`, `data-wa-open`) e **"Salvar…"** (`Download`, `data-wa-save`). Extensão fora de `WHATSAPP_OPENABLE_EXTENSIONS` (ou sem extensão) → só "Salvar…". Documento com `downloadable:false` → chip de hoje com `OLD_MEDIA_TITLE`, sem ação.
- **CA2 — figurinha (B2).** `sticker` com chave → "Baixar" (`data-wa-download`) e depois `<img data-wa-image>` até 160 px com a sobreposição no clique, igual à imagem.
- **CA3 — imagem, vídeo e áudio (B3).** O "Baixar" não muda. Depois de mostrado, abaixo da mídia, a linha com "Abrir" e "Salvar…" (no áudio: "Transcrever" primeiro, na mesma linha). No balão enviado (`mine`), os botões usam a variante na cor do texto do balão com borda a 35% (como o "Transcrever" de hoje); no recebido, o `ActionButton` padrão.
- **CA4 — baixando.** Clique em Abrir ou Salvar… → o botão clicado mostra `LoaderCircle` + "Baixando…" desabilitado; os outros ficam desabilitados (opacidade 50) até a resposta. Dois cliques seguidos não disparam dois `invoke`.
- **CA5 — salvo (B4).** `scribe:whatsapp-file-save` com `{ok:true, name, folderLabel}` → no lugar de "Salvar…", `<span role="status" data-wa-saved>Salvo em ~/Downloads</span>` (12, `--text-muted`) e o `ActionButton` **"Mostrar no Finder"** (`Folder`, `data-wa-reveal`); "Abrir" continua. `{ok:false,error:'cancelled'}` → nada muda, sem aviso. Ao abrir a conversa, o estado vem de `scribe:whatsapp-files` (mensagem listada lá já nasce "salva"). `reveal` com `missing` → volta a "Salvar…" e mostra "Arquivo não encontrado" em 12 `--rec` (`role="alert"`) por 3 s.
- **CA6 — erros (B5).** `not-openable` → "Esse tipo de arquivo não abre pelo app; salve e abra você mesmo."; `open-failed` → "O Mac não conseguiu abrir o arquivo."; `write-failed` → "Não foi possível gravar o arquivo."; `too-big`/`gone`/`unavailable` → textos de `mediaErrorText` já existentes. Em 12 `--rec`, `role="alert"`, `data-wa-media-error`. `LOCKED_ERROR` (app bloqueado) → o mesmo tratamento que o "Baixar" dá hoje.
- **CA7 — prévia e lista.** `format.ts` (prévia da conversa) não muda. Nenhum texto novo fora dos aprovados no mockup.
- **CA8 — gates unitários verdes**: `pnpm -C apps/desktop typecheck`, `lint`, `test`; testes novos para `isOpenable`, `savedLabel`, mapa de estado (hidrata de `whatsapp-files`, atualiza após save, limpa após `missing`) e, se o projeto tiver teste de componente para `MessageMedia`, os estados CA1/CA5.

## Invariantes
- Nenhum caminho de arquivo no renderer além de `folderLabel` com `~`.
- Nenhum canal IPC novo, nenhum token/raio/tamanho novo (`ActionButton` 28, raio 4/6, sem sombra, sem cor fora das variáveis).
- `data-wa-download`, `data-wa-image`, `data-wa-media-error` e o fluxo do "Transcrever" continuam funcionando (o smoke `whatsappMediaCheck` depende deles).

## Fora de escopo
- Assistente (176/177), smoke, prints, docs (178). Painel Detalhes.

## Gates
`pnpm -C apps/desktop typecheck && pnpm -C apps/desktop lint && pnpm -C apps/desktop test`. Relatório: arquivos tocados, CA1–CA8 com evidência, decisões, o que não foi feito, bugs fora do escopo. Não commitar.
