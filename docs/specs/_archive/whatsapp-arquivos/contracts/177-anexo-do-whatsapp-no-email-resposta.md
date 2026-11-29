# Contrato 177 — Anexo do WhatsApp no cartão `email-resposta`
Feature: whatsapp-arquivos · Wave: 3 · Depende de: 174, 176 · Spec: `docs/specs/whatsapp-arquivos/spec.md` (C3, C4, R5) · Plan: D7 · Mockup: `mockups/png/06-email-resposta-anexo-whatsapp.png`.

Caminhos relativos a `apps/desktop/src`. Constituição: `~/CLAUDE.md`, `docs/specs/desktop-shell/design.md`. Contexto: contrato 168 de `docs/specs/_archive/pastas-assistente/` (anexos de pasta), `emailReplyAttachments` (`main/chat/actions.ts` ~827-861), `composeAttachments` (~1446-1462), `EmailReplyFiles` (`ActionCards.tsx` ~683-716), `EmailReplyAttachment` (`shared/assistant.ts` ~242-253), limites `shared/email.ts` ~249-250.

## Superfície
- `shared/assistant.ts`: `EmailReplyAttachment` ganha `source: 'pasta' | 'whatsapp'` (opcional no tipo lido do disco; `'pasta'` quando ausente), `chatId?`, `messageId?`, `mediaKind?`.
- `main/chat/actions.ts`: `anexos[]` aceita `{whatsapp:{conversa, midia}, pedido}`; resolução pela mesma função do 176 (nome, tamanho, `downloadable`); `folderLabel: 'WhatsApp · <chatName>'`, `relPath: <nome>`; não resolvido ou acima de 20 MB → `missing`; `composeAttachments` ramifica por `source`: whatsapp → bytes por `whatsapp.media({chatId,messageId})` (dep injetada), falha → `skipped`.
- `main/claude-cli/chat.ts`: a instrução do `email-resposta` ganha a forma `whatsapp` nos `anexos`, com exemplo.
- `renderer/src/features/chat/ActionCards.tsx` (`EmailReplyFiles`): linha com o ícone do tipo da mídia no lugar do `Paperclip` quando `source==='whatsapp'`; "pedido" em `--text-muted`, "→" em `--text-faint`, "WhatsApp · Bruno Lima / nome" em `--text`, "· tamanho" em `--text-faint`; quando não cabe, a **origem** trunca antes do nome (`title` com tudo). Composer: chip igual ao de hoje.
- Testes: `test/main/chat-actions*.test.ts` (resolução, missing, compose com whatsapp, skipped), teste de renderer dos itens se houver.

## Critérios de aceite
- **CA1.** `anexos:[{"whatsapp":{"conversa":"c1","midia":"m9"},"pedido":"proposta da Tribecca"}]` → `attachments[0] = {source:'whatsapp', chatId:'c1', messageId:'m9', name, bytes:size, folderLabel:'WhatsApp · Bruno Lima', requested:'proposta da Tribecca', mediaKind:'document'}`; sem "Enviar" no cartão (regra do 168 mantida). `midia` inexistente ou `downloadable:false` → em `missing` com o `pedido`. Mistura de `id` (pasta) e `whatsapp` no mesmo cartão funciona; os limites (20 MB, 10 arquivos) contam os dois.
- **CA2.** `emailCompose` → `composeAttachments` chama `whatsapp.media` só para os de `source:'whatsapp'`, devolve `{name, bytes}`; `{ok:false}` da mídia → `skipped` com o nome; cartão marcado `opened`; nenhum `send`.
- **CA3.** Cartões antigos gravados sem `source` continuam lidos como pasta (teste com JSON antigo).
- **CA4.** Render da linha conforme o mockup; truncagem da origem antes do nome.
- **CA5.** Instrução ao modelo atualizada; gates unitários verdes.

## Invariantes
- Nenhum envio; Composer e `scribe:email-send` não mudam; o chip do Composer não muda.
- Nenhum caminho de arquivo no renderer.

## Fora de escopo
- Smoke/docs (178).

## Gates
`pnpm -C apps/desktop typecheck && pnpm -C apps/desktop lint && pnpm -C apps/desktop test`. Relatório curto com CA1–CA5. Não commitar.
