# Contrato 176 — Cartão `whatsapp-arquivo` do Assistente
Feature: whatsapp-arquivos · Wave: 2 · Depende de: 174 · Spec: `docs/specs/whatsapp-arquivos/spec.md` (C1, C2, C4, R1–R5) · Plan: D6 · Mockup: `mockups/png/05-cartao-assistente.png`.

Caminhos relativos a `apps/desktop/src`. Constituição: `~/CLAUDE.md`, `docs/specs/desktop-shell/design.md`. Modelos: cartão `abrir` (`OpenCard`, `ActionCards.tsx` ~394) e `email-resposta` (~515); parse em `main/chat/actions.ts` (`proposedSchema` ~205, `extractActions` ~1067); instrução ao modelo em `main/claude-cli/chat.ts` ~176-183/264; como `email-resposta` marca `opened`/`done` (canal de status usado pelos cartões).

## Pré-condições
- Contrato 174 commitado (canais `scribe:whatsapp-file-*`). Pode correr em paralelo ao 175: **não editar** `features/whatsapp/*` nem `media.ts`.

## Superfície
- `shared/assistant.ts`: `CHAT_ACTION_KINDS` + `'whatsapp-arquivo'`; tipo `WhatsAppFileAction {kind:'whatsapp-arquivo', chatId, messageId, name, mediaKind, size, chatName, note?, status}` na união `ChatAction`.
- `main/chat/actions.ts`: schema `{tipo:'whatsapp-arquivo', conversa, midia, nota?}`; resolução no main: a mensagem existe na conversa, tem `media` e `downloadable` (reusar o `lookup` do 174 ou o do `ver_midia_whatsapp`); preenche `name`, `mediaKind`, `size`, `chatName`; inválido → descartado como os demais; as deps do WhatsApp chegam por injeção como já chegam para `triagem-*`/`whatsapp-resposta`.
- `main/claude-cli/chat.ts`: instrução + exemplo JSON do cartão (quando a conversa do WhatsApp tem `[anexo: … · mídia <id>]` e o Andrew pede o arquivo: "me manda", "baixa", "abre o PDF"; nunca inventar id; permitido mesmo em turno com mídia aberta porque não altera nada).
- `renderer/src/features/chat/ActionCards.tsx`: `WhatsAppFileCard`: título "Arquivo do WhatsApp" com `Smartphone`; linha com o ícone do tipo (os mesmos de `MessageMedia`: `FileText`, `Image`, etc. — importar de lucide, não do módulo do WhatsApp), nome 13/500 `--title`, "· tamanho" e "· conversa" em `--text-muted`; nota em 13; ações `ActionButton` 28 "Abrir" (`ExternalLink`) e "Salvar…" (`Download`); depois de salvar, "Salvo em ~/Downloads" (12 `--text-muted`, `role="status"`) + "Mostrar no Finder" (`Folder`), mantendo "Abrir"; erro em 12 `--rec`. `data-chat-action="whatsapp-arquivo"`.
- Testes: `test/main/chat-actions*.test.ts` (parse válido/inválido/descartado), teste do prompt se houver, `test/assistant.test.ts` (kinds).

## Critérios de aceite
- **CA1 — parse e resolução.** Cerca `lap-acao` com `{"tipo":"whatsapp-arquivo","conversa":"c1","midia":"m9","nota":"…"}` e uma mensagem `m9` com documento `downloadable` → ação `whatsapp-arquivo` com `name`, `mediaKind:'document'`, `size`, `chatName`, `status:'proposed'`. `midia` inexistente, sem mídia ou `downloadable:false` → ação descartada (não renderiza), sem erro no chat. Testes para os quatro casos.
- **CA2 — render e ações.** O cartão chama `invoke('scribe:whatsapp-file-open'|'save'|'reveal', {chatId, messageId})` (nunca `chat-action` novo). Depois de `open` ok → status `done` com o cartão ainda mostrando "Abrir" e "Salvar…". Depois de `save` ok → `done`, "Salvo em <folderLabel>" + "Mostrar no Finder". `cancelled` → nada muda. Erro → `failed`, texto do erro (mesmas frases do 175: copiar as strings para um helper compartilhado em `shared/` se fizer sentido, ou duplicar as 3 frases com comentário) em 12 `--rec`. Status persistido pelo mesmo mecanismo que os outros cartões usam (`opened`/`done`).
- **CA3 — instrução ao modelo.** `chat.ts` inclui o cartão na lista com o exemplo; teste do system prompt (se existir) atualizado.
- **CA4 — recusa.** Com o app bloqueado, os `invoke` recebem `LOCKED_ERROR` e o cartão mostra o mesmo aviso dos outros cartões.
- **CA5 — gates unitários verdes.**

## Invariantes
- Nenhum envio de mensagem ou e-mail; nenhuma ferramenta nova do Assistente; nenhum caminho de arquivo no renderer.
- `ASSISTANT_MEDIA_TOOLS` e `ver_midia_whatsapp` não mudam.

## Fora de escopo
- Anexo no `email-resposta` (177). Smoke/docs (178).

## Gates
`pnpm -C apps/desktop typecheck && pnpm -C apps/desktop lint && pnpm -C apps/desktop test`. Relatório curto com CA1–CA5 e evidência. Não commitar.
