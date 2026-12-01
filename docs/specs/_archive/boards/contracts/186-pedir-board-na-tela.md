# Contrato 186: "Pedir um board…" na tela, com a prévia, Salvar e Descartar

Feature `boards` · Wave 4 · Depende de: 184, 185 · Spec `../spec.md` (R13 o campo, R14 na tela, e2e 3; N1) · Plan `../plan.md` (D13, D15, D21, D26) · Mockups 01 (o campo no vazio) e 04 (a prévia). **Mockups aprovados pelo Andrew antes deste contrato.** **Você não commita.** Worktree `~/Documents/GitHub/meeting-scribe-boards-186` (branch `boards-186`). Roda em paralelo com 187: você **não** edita `src/shared/**`, `src/main/**`, `features/chat/**`, `app/**`, `src/main/smoke*.ts`.

## Pré-condições
- 184 e 185 mesclados: `BoardsScreen.tsx`, `BoardsVazio.tsx` (com `data-boards-pedir-slot`), `BoardGradeComDados`, `useDadosBoards`, `boardsStore.ts`, o canal `scribe:boards-pedir` e `BoardsPedidoResult`.
- Leia `design/Field.tsx` (campo de 32), `design/Button.tsx`, `design/Note.tsx` (faixa com barra de 3 px à esquerda), `features/inicio/InicioScreen.tsx` (o "Atualizando…" desabilitado).

## Superfície

### `features/boards/boardsStore.ts`
`pedido: { texto: string; estado: 'parado' | 'pedindo' | 'previa' | 'erro'; rascunho: BoardRascunho | null; reparado: boolean; erro: string | null }` e as ações `setTextoPedido`, `pedir()` (chama `scribe:boards-pedir`; exceção de transporte → `erro` "Não foi possível falar com a IA agora."), `salvarRascunho()` (`salvar({ nome, origem: 'assistente', widgets })` com os widgets do rascunho; ok → limpa o pedido e devolve o id; erro → `erro` com a mensagem do store), `descartar()` (limpa tudo, nada vai ao main).

### `features/boards/PedirBoard.tsx` (novo; mockups 01 e 04)
Campo de 32 com `Sparkles` à esquerda e o marcador "Pedir um board…" (`data-boards-pedir`, `maxLength` 500), e o `Button` primário "Pedir" (`data-board-action="pedir"`), lado a lado, com a largura do mockup. Enter no campo = Pedir. Pedindo: o botão vira "Pedindo…" desabilitado e o campo fica só leitura. Erro: a frase em 13 `--rec` `role="status"` logo abaixo, com o texto do pedido mantido.

### `features/boards/PreviaBoard.tsx` (novo; mockup 04)
- Faixa `data-board-previa` (fundo `--bg-sunken`, barra de 3 px `--accent` à esquerda, altura 44, `px-3`): `LayoutDashboard`, "Prévia do board pedido" 13/600 `--title`, "· N widgets" 13 `--text-muted`, "Nada é salvo antes de Salvar." 13 `--text-muted`, e à direita "Salvar" (primário, `Check`, `data-board-action="salvar-previa"`) e "Descartar" (secundário, `data-board-action="descartar-previa"`). Com `reparado`, nada a mais na faixa (o reparo é invisível); com `aviso`, uma linha 13 `--text-muted` abaixo da faixa com o aviso.
- Abaixo, a grade do rascunho com dados reais: `BoardGradeComDados({ widgets: rascunho.widgets, dados })` usando `useDadosBoards` do rascunho (mesmo motor, R14).
- Salvar → `salvarRascunho()` e `navigate(boardsPath(id))`; Descartar → `descartar()` (a página volta ao campo vazio e aos exemplos).

### `features/boards/BoardsVazio.tsx` e `BoardsScreen.tsx`
- `BoardsVazio` põe `<PedirBoard />` no `data-boards-pedir-slot`; com um rascunho em `previa`, a página troca o título e o texto do vazio e os exemplos pela `PreviaBoard` (mockup 04: o título "Boards", o campo com o texto pedido e a prévia).
- `/boards/novo` (184) passa a mostrar o mesmo bloco (campo + exemplos, ou campo + prévia).
- Sair da página com uma prévia aberta descarta o rascunho (nada gravado).

## Critérios de aceite
- **CA1** (R13) `test/renderer/boards-pedir.test.tsx` (`renderToStaticMarkup`, store semeado): sem boards, `/boards` tem `data-boards-pedir` com o marcador "Pedir um board…" e o botão "Pedir" dentro de `data-boards-pedir-slot`; `/boards/novo` com boards também tem o campo e os dois exemplos.
- **CA2** (R14) `test/renderer/boards-pedir.test.tsx`: com `pedido.estado = 'previa'` e um rascunho de 3 widgets, a página tem `data-board-previa` com "Prévia do board pedido", "3 widgets", "Nada é salvo antes de Salvar.", os botões `salvar-previa` e `descartar-previa`, 3 `data-board-widget` e nenhum exemplo; com `aviso`, a frase aparece; o HTML não tem `style=`.
- **CA3** (R14, N1) teste do store (no mesmo arquivo, com `window.__scribeApi` falso): `pedir()` com o canal devolvendo `{ ok: true, rascunho }` → `estado: 'previa'` e **nenhuma** chamada a `scribe:boards-save`; `descartar()` → estado `parado`, rascunho nulo, nenhuma chamada ao main; `salvarRascunho()` → exatamente uma chamada a `scribe:boards-save` com `origem: 'assistente'`, o nome e os widgets do rascunho (com os ids e posições dele).
- **CA4** (D15) mesmo arquivo: canal devolvendo `{ ok: false, erro: 'invalido', mensagem: 'A IA não montou um board válido: …' }` → `estado: 'erro'`, a mensagem em `role="status"` e o texto do pedido mantido; `sem-dado` mostra a frase da IA; exceção de transporte → "Não foi possível falar com a IA agora."; `pedir()` com o texto vazio não chama o canal.
- **CA5** mesmo arquivo: pedindo, o botão diz "Pedindo…" e tem `disabled`.

## Invariantes
- Nenhum outro caminho grava o rascunho; o canal `scribe:boards-pedir` nunca é chamado sem o clique em "Pedir" (ou Enter).
- A tela de um board salvo (cabeçalho, grade, ações do 184) não muda.

## Fora de escopo desta tarefa
- O "Pedir ao Assistente…" do cabeçalho (é do 184 e leva ao chat); os cartões do chat (187); o fake do one-shot e o smoke (188).

## Gates
- `cd ~/Documents/GitHub/meeting-scribe-boards-186 && SMOKE_NO_SANDBOX=1 caffeinate -dimsu pnpm gates`
- Teste novo exigido: `test/renderer/boards-pedir.test.tsx` (CA1 a CA5).
