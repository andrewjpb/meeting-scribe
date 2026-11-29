# Contrato 178 — Smoke, prints, artboards, docs e notas da versão
Feature: whatsapp-arquivos · Wave: 4 · Depende de: 175, 176, 177 · Spec: `docs/specs/whatsapp-arquivos/spec.md` (D1, D2) · Plan: D8.

Caminhos relativos a `apps/desktop/src` salvo indicação. Modelos: `whatsappMediaCheck` (`main/smoke.ts` ~6757-6851), `pastasChecks`/contrato 169 (`docs/specs/_archive/pastas-assistente/contracts/169-*.md`), `docs/telas/README.md` (entradas datadas por contrato), `docs/specs/_archive/email-painel-correcoes/notas-release.md`.

## Pré-condições
- 175, 176 e 177 commitados na branch. Antes do `pnpm gates`: nenhum outro smoke real (`ps -axo pid,comm,args | awk '$2 ~ /Electron|bash|node/ && $0 ~ /--smoke|gates\.sh|release\.sh|smoke\.mjs/ && $0 !~ /awk/'` vazio) e tela desbloqueada (`ioreg -n Root -d1 -a | grep -A1 CGSSessionScreenIsLocked` sem `true`); rodar com `caffeinate -d -i -u` em paralelo. `pnpm gates` sempre da raiz do worktree.

## Superfície
- `main/smoke.ts`: `whatsappArquivoChecks(ctx, …)` chamado junto dos demais do WhatsApp; checks exigidos: `docChip`, `docOpen`, `docSave`, `docReveal`, `docNotOpenable`, `sticker`, `savedReload`, `cartao`, `emailAnexoWhatsApp`; `expectedShots` **+4** com o comentário do histórico (`whatsapp-arquivo-light|dark`, `whatsapp-arquivo-salvo-light`, `assistente-whatsapp-arquivo-light`).
- Fixtures: `main/smoke-fixtures.ts` (`openedFiles`, `saveDialogs`, `savePath` já existem); mensagem `script.command` por `ctx.whatsapp.fake('incoming', {chatId, type:'document', name:'script.command', …})` (confirmar o que o fake aceita em `services/whatsapp-bridge/backend_fake.py` ~317; se faltar o nome, **não** alterar a ponte: usar o que ela já oferece ou um documento sem extensão se o fake permitir; se nada servir, cobrir `docNotOpenable` só por teste unitário e dizer no relatório); script novo no `fake-acp-agent` para o cartão `whatsapp-arquivo` e o `email-resposta` com anexo whatsapp.
- Docs: `README.md` (seção WhatsApp ~236-246 e cartões do Assistente), `apps/desktop/resources/assistente/guia-do-app.md` (WhatsApp ~111-122 e cartões), `docs/telas/README.md` + artboards `docs/telas/artboards/WhatsApp.dc.html` (balão de documento com ações e estado salvo) e `PrintAssistenteWhatsApp.dc.html` (cartão), `docs/specs/desktop-shell/design.md` (parágrafo "Balão de mídia do WhatsApp" perto da linha 178, com os rótulos e medidas), `docs/specs/ia-midia/spec.md` N7 anotada como revogada pela whatsapp-arquivos, `docs/specs/whatsapp-arquivos/notas-release.md` (frontmatter `feature/versao 0.27.0/data/semana`, título "# Notas da versão: …", bullets em negrito, com o aviso de que arquivo aberto pelo app é como download do navegador: zip e Office podem conter conteúdo malicioso), `docs/specs/whatsapp-arquivos/auditoria-prints.md` (uma linha por print novo: ok / reenquadrar).

## Critérios de aceite
- **CA1** `docChip`: m9 mostra `[data-wa-open]` e `[data-wa-save]`; `detail` com `open=true save=true`.
- **CA2** `docOpen`: clique em Abrir → `openedFiles` ganha `{action:'open', path}` com `path` dentro de `userData/whatsapp/arquivos/`, extensão `.pdf`, bytes iguais aos da rota `/media` do m9; `detail` só `opened=1 ext=pdf bytesOk=true`.
- **CA3** `docSave`: clique em Salvar… → `saveDialogs` com `defaultPath` terminado em `contrato-revisado.pdf` dentro de `Downloads`; arquivo gravado no `savePath` da fixture; `[data-wa-saved]` presente e `[data-wa-reveal]` presente. Print `whatsapp-arquivo-salvo-light` aqui; `whatsapp-arquivo-light|dark` antes do clique (balão com as ações).
- **CA4** `docReveal`: clique → `openedFiles` `{action:'reveal', path === savePath}`.
- **CA5** `docNotOpenable`: mensagem `script.command` (ou equivalente) só com `[data-wa-save]`, sem `[data-wa-open]`.
- **CA6** `sticker`: m10 Baixar → `[data-wa-image]`.
- **CA7** `savedReload`: trocar de conversa e voltar → `[data-wa-saved]` continua no m9 (hidratado por `scribe:whatsapp-files`).
- **CA8** `cartao`: script do fake agent emite `whatsapp-arquivo` do m9 → `[data-chat-action="whatsapp-arquivo"]` com o nome; clique em Abrir → `openedFiles` +1 `open`. Print `assistente-whatsapp-arquivo-light`.
- **CA9** `emailAnexoWhatsApp`: `email-resposta` com `anexos:[{whatsapp:{…m9}}]` → linha do anexo no cartão, "Abrir no Composer" leva ao Composer com 1 chip; `emailSendCalls === 0`.
- **CA10** Bloqueio: `whatsappLockCheck` continua verde com os canais novos (prefixo).
- **CA11** `pnpm gates` da raiz verde; `report.json` sem `failures`; `apps/desktop/out/` só com `main`, `preload`, `renderer`, `smoke`; nenhum download real (tudo da ponte fake); `detail` sem nome de arquivo nem de conversa (extensão fixa pode). Guarda: o smoke reprova se o `report.json` citar `contrato-revisado` ou `Bruno` (como a guarda de `pastasLeaked`).
- **CA12** Docs do item Superfície todos atualizados; nenhum código de produto além do smoke e das fixtures.

- **CA13 (limpeza aprovada na revisão do 176)**: em `renderer/src/features/whatsapp/media.ts`, `fileErrorText` passa a delegar a `whatsappFileErrorText` de `@shared/whatsapp-files` (`error === 'cancelled' ? null : whatsappFileErrorText(error)`), removendo as frases duplicadas; `mediaErrorText` continua (a transcrição usa). Testes existentes continuam verdes.

## Fora de escopo
- Qualquer outra mudança de produto: achou bug, relate; não conserte.

## Gates
`pnpm gates` (da raiz do worktree, tela desbloqueada, `caffeinate -d -i -u` em paralelo). Relatório: checks com `detail`, prints novos e contagem total, arquivos tocados, o que não foi feito, bugs vistos. Não commitar.
