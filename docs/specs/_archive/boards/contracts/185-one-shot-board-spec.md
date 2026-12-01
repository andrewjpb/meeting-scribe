# Contrato 185: One-shot `board-spec` no main (prompt, leitura, reparo e o canal `scribe:boards-pedir`)

Feature `boards` · Wave 3 · Depende de: 180, 182 · Spec `../spec.md` (R14 no main, R16 no texto do catálogo, e2e 4; N1, N2, N3) · Plan `../plan.md` (D13, D14, D15, D3) · Mockup 04 (o que a prévia recebe). **Você não commita.** Worktree `~/Documents/GitHub/meeting-scribe-boards-185` (branch `boards-185`). Roda em paralelo com 184: você **não** edita `src/renderer/**`, `src/shared/routes.ts`, `src/main/smoke*.ts`, `test/fixtures/**`, `src/main/chat/**`, `src/main/claude-cli/chat.ts`.

## Pré-condições
- 180 e 182 mesclados (`validarBoardProposto`, `textoDosProblemas`, `catalogoParaPrompt`, `BoardRascunho`, `PEDIDO_MAX`, `registerBoardsIpc`, `services.boards`).
- Molde: `src/main/claude-cli/email-dashboard.ts` (instrução com a primeira linha reconhecível, `taggedBlock`, escape de `& < >`, `extractJsonObject`) e a ligação em `src/main/index.ts:2477-2495` (`runClaudeOneShot` com `parse` que devolve o texto cru); `src/main/meetings/claude-one-shot.ts:36` (`OneShotRequest.purpose`) e `src/main/acp/profiles/types.ts:18` (`AcpPurpose`); `src/main/acp/summary.ts:31,72` (o one-shot do ACP abre a sessão com `tools: 'none'`).
- `claude.locate()` em `index.ts` (sem `claude`, `sem-claude`).

## Superfície

### Prompt e leitura (`src/main/claude-cli/boards.ts`, novo)
- `BOARD_SPEC_PROMPT_START = 'Você monta boards do LAP Reuniões a partir de um pedido.'` e `boardSpecSystemPrompt(): string` com as partes (a) a (g) do D14, nessa ordem, com `catalogoParaPrompt()` no lugar de (c).
- `buildBoardSpecPrompt({ pedido, hoje, diaSemana }): string`: `<pedido>` (aparado, até `PEDIDO_MAX`, `&`/`<`/`>` escapados) e `<hoje>AAAA-MM-DD (dia da semana)</hoje>`.
- `buildBoardSpecRepair({ pedido, hoje, diaSemana, problemas, anterior }): string`: o pedido acima + `<erro>` (`textoDosProblemas(problemas, 3)`) + `<resposta_anterior>` (os primeiros 4 000 caracteres, escapados) + a linha de correção do D15.
- `lerBoardSpec(texto, base: { now; newId }): { ok: true; rascunho: BoardRascunho } | { ok: false; problemas: { caminho; motivo }[] } | { ok: false; semDado: string }`: `extractJsonObject` (sem objeto → `problemas: [{ caminho: '', motivo: 'a resposta não tem um objeto JSON' }]`); `widgets: []` com `aviso` não vazio → `semDado`; senão `validarBoardProposto(json, { fixos: [], now, newId })`.

### Orquestração (`src/main/boards/pedir.ts`, novo; dependências injetadas)
`pedirBoard(deps: { runOneShot(req: { systemPrompt; input; timeoutMs; signal }): Promise<OneShotResult<string>>; now(); newId(); timeZone(); log? }, pedido: string): Promise<BoardsPedidoResult>` (D13, D15):
1. Pedido aparado vazio ou acima de `PEDIDO_MAX` → `{ ok: false, erro: 'invalido', mensagem: 'Escreva o pedido em até 500 caracteres.' }` sem chamar o modelo.
2. Primeira chamada (60 s). `timeout` → `{ erro: 'timeout', mensagem: 'A IA demorou demais para responder. Tente de novo.' }`; `failed`/`agent`/`format` → `{ erro: 'falhou', mensagem: 'Não foi possível falar com a IA agora.' }` — nenhum dos dois repara.
3. `semDado` → `{ ok: false, erro: 'sem-dado', mensagem: <aviso> }`.
4. `problemas` → uma segunda chamada com `buildBoardSpecRepair`; válida → `{ ok: true, rascunho, reparado: true }`; inválida (ou `semDado`) → `{ erro: 'invalido', mensagem: 'A IA não montou um board válido: <primeiro problema>.' }` (ou `sem-dado`); falha de transporte na segunda → como no passo 2.
5. Válida na primeira → `{ ok: true, rascunho, reparado: false }`.
- O log leva só o passo, a duração e as contagens (nunca o pedido nem o texto da resposta).

### Canal e ligação
- `src/shared/boards.ts`: `BoardsPedidoResult` do D13 (o único acréscimo neste arquivo).
- `src/shared/ipc.ts`: `scribe:boards-pedir` (`{ pedido: string }` → `BoardsPedidoResult`), no `INVOKE` e `'refused'` em `WHEN_LOCKED`.
- `src/main/boards/ipc.ts`: o handler com zod `.strict()` (`pedido` string até 2 000; o corte em 500 é do `pedirBoard`), recebendo `pedir` pelas dependências de `registerBoardsIpc` (opcional; sem ele, `falhou`).
- `src/main/meetings/claude-one-shot.ts` e `src/main/acp/profiles/types.ts`: `'board-spec'` nas duas uniões de `purpose`.
- `src/main/index.ts`: `pedir` ligado como o `runOneShot` do Painel (`:2477`): `claude.locate()` (sem `claude` → `{ ok: false, erro: 'sem-claude', mensagem: 'O Claude não foi encontrado neste Mac. Veja em Configurações › Claude.' }`), `runClaudeOneShot` com `purpose: 'board-spec'`, `acpDir: 'board-spec'`, modelo das Configurações, `label: 'board'`, `parse` que devolve o texto cru. Nada é gravado: o canal só devolve o rascunho (N1).

## Critérios de aceite
- **CA1** (R16, D14) `test/boards-pedir.test.ts`: `boardSpecSystemPrompt()` começa por `BOARD_SPEC_PROMPT_START`, contém `catalogoParaPrompt()` inteiro, "nunca escreve HTML", "não invente" e "widgets: []"; `buildBoardSpecPrompt` com `pedido: 'só <b>e-mails</b> & atenção'` contém `&lt;b&gt;` e `&amp;` e o bloco `<hoje>2026-12-01 (terça-feira)</hoje>`.
- **CA2** (R14) `test/boards-pedir.test.ts`, `runOneShot` falso: resposta válida com 3 widgets sem `tamanho` → `{ ok: true, reparado: false }`, rascunho com 3 widgets com ids e posições sem sobreposição, `runOneShot` chamado 1 vez; resposta com texto antes e depois do JSON também vale.
- **CA3** (R14, D15) `test/boards-pedir.test.ts`: primeira com o campo `cor`, segunda válida → `{ ok: true, reparado: true }`, 2 chamadas, e o `input` da segunda contém `<erro>` com "cor" e `<resposta_anterior>`; as duas inválidas → `{ ok: false, erro: 'invalido' }` com "cor" na mensagem e exatamente 2 chamadas (nunca 3); resposta sem JSON → repara uma vez.
- **CA4** (e2e 4) `test/boards-pedir.test.ts`: `{ "nome": "x", "widgets": [], "aviso": "Não existe cor de conversa; posso agrupar por etiqueta." }` → `{ ok: false, erro: 'sem-dado', mensagem: 'Não existe cor…' }` com 1 chamada; válida com `aviso` → `ok` com o aviso no rascunho.
- **CA5** (D15) `test/boards-pedir.test.ts`: `timeout` na primeira → `erro: 'timeout'` e 1 chamada; `failed` → `erro: 'falhou'`; pedido de 501 caracteres ou só espaços → `invalido` e 0 chamadas; um espião de `log` nunca recebe o texto do pedido.
- **CA6** (N2) `test/boards-pedir.test.ts`: resposta com `"opcoes": { "html": "<script>" }` ou `"consulta": { "dominio": "x", "sql": "…" }` → reprovada pelo zod (`.strict()`) e reparada; nenhum campo fora do esquema chega ao rascunho.
- **CA7** (e2e 5) `test/lock-ipc.test.ts` (caso novo): `scribe:boards-pedir` é `'refused'` e recusado bloqueado antes do handler.

## Invariantes
- Os outros `purpose` e o one-shot do Painel, do resumo e da triagem não mudam (os testes deles verdes sem mudar asserção).
- O canal não grava nada nem emite `scribe:boards-changed`.
- Nenhuma tela muda; o smoke continua com `+ 255` (o fake do `board-spec` é do 188).

## Fora de escopo desta tarefa
- O campo na tela e a prévia (186); o fake do `claude`/ACP para o smoke (188); os cartões do Assistente (187), que usam o mesmo `widgetPropostoSchema` mas não este canal.

## Gates
- `cd ~/Documents/GitHub/meeting-scribe-boards-185 && SMOKE_NO_SANDBOX=1 caffeinate -dimsu pnpm gates`
- Testes exigidos: `test/boards-pedir.test.ts` (CA1 a CA6), caso novo em `test/lock-ipc.test.ts` (CA7).
