# Contrato 188: Smoke dos Boards (tela, exemplos, tempo real, ações, prévia, cartões e prints)

Feature `boards` · Wave 5 · Depende de: 184, 185, 186, 187 · Spec `../spec.md` (verificação end-to-end 1 a 6; R6, R8, R10, R11, R13, R14, R15, R17, R18, R19) · Plan `../plan.md` (D24, D9, D13, D15, D16, D25) · Mockups 01 a 07 (cada print corresponde a um). **Você não commita.** Worktree `~/Documents/GitHub/meeting-scribe-boards-188` (branch `boards-188`). Único dono de `src/main/smoke.ts`, `src/main/smoke-fixtures.ts` e dos fakes nesta wave; você **não** edita código do app (`src/main/**` fora do smoke, `src/renderer/**`, `src/shared/**`). Achado de bug no app: pare, descreva com o check que falha e devolva ao coordenador.

## Pré-condições
- 184 a 187 mesclados na `boards`; `pnpm gates` verde na ponta.
- Leia: `src/main/smoke.ts` (`SCREENS` `:282`, o laço dos temas com `shoot('inicio-dia', 'inicio')` `:19476`, `whatsappArquivoChecks` `:6873` e o `whatsappArquivoStep` `:6848` como molde de grupo com passos nomeados, `lockChecks` `:5796` e a lista dos recusados `:5765`, o fecho com `expectedShots` `:19927`), `ctx.whatsapp.fake('incoming', …)` (`:6434`), como o smoke troca de tema no lugar (o `pastasChecks`/`whatsappArquivoChecks`), `test/fixtures/fake-acp-agent.mjs` (`assistantAnswer` `:502`, `fence` `:515`, `purposeOf` `:717`) e `test/fixtures/fake-claude.mjs` (`:324`, o Painel de e-mail por `systemPrompt.startsWith`).
- **Antes de escrever o fake do `board-spec`:** descubra por qual transporte o one-shot do Painel de e-mail é atendido no smoke (ACP ou linha de comando) e siga o mesmo caminho para o `board-spec`; se forem os dois, os dois fakes.

## Superfície

### Fakes
- `test/fixtures/fake-board-spec.mjs` (novo): `fakeBoardSpec(input)` determinístico pelo texto de `<pedido>`: (a) contém "atenção" e "por conta" → o board do mockup 04 ("E-mails por conta": "Total" `numero` contagem de `email` com `atencao = true` e `apoio` valor; "Por conta" `barra` agrupada por `conta`; "E-mails que precisam de atenção" `lista` 8×3); (b) contém "reparo" → na primeira chamada um widget com o campo `cor` e, quando o `input` traz `<erro>`, a versão válida; (c) contém "cor da conversa" → `{ "nome": "Cor", "widgets": [], "aviso": "Não existe cor de conversa; posso agrupar por etiqueta." }`; (d) contém "sempre inválido" → inválido nas duas chamadas.
- `fake-claude.mjs` e/ou `fake-acp-agent.mjs` (pela pré-condição): reconhecem `BOARD_SPEC_PROMPT_START` e devolvem `fakeBoardSpec(input)` como resultado.
- `fake-acp-agent.mjs`, no `assistantAnswer`, antes dos outros: "monte um board com as tarefas vencidas por responsável e o funil por etapa" → texto + bloco `board-criar` "Tarefas e funil" (3 widgets do mockup 05); "adicione as reuniões da semana" (lendo `BOARDS.md` para achar o id de "Minha semana") → `board-editar` com 1 `adicionar` ("Reuniões da semana", `lista` de `reunioes` com `janela: { dias: 7 }`); "o que tem no meu board" → texto montado a partir de `BOARDS.md` ("O board <nome> tem N widgets: …") ou, sem o arquivo, "ligue a fonte Boards no Contexto"; "abra o board" → `abrir` com `tela: 'boards'` e o nome.

### Checks (`boardsChecks`, grupo `boards`, depois do `whatsappArquivoChecks`, numa janela própria que troca de tema no lugar)
Passos nomeados (`BOARDS_CHECKS`), cada um com `detail` só de números e booleanos (D24):
1. `vazio` (mockup 01): Boards pela barra (`[data-nav="boards"]`) sem nenhum board → "Nenhum board ainda", `data-boards-pedir`, 2 `data-board-exemplo`; o item Boards marcado na raiz (sem nível).
2. `criarExemplo` (e2e 1): "+ Criar" em "WhatsApp ao vivo" → rota `/boards/<id>`, 5 `data-board-widget`, nenhum `data-widget-estado="carregando"` depois de 8 s, o nível Boards com 1 linha `data-board-nav`; `boards.json` no `userData` com `0600` e 1 board.
3. `tempoReal` (R8, e2e 1): lê o número do widget "Não lidas" e a quantidade de linhas da tabela; `ctx.whatsapp.fake('incoming', …)` numa conversa existente; em até **1 000 ms** (medido do `fake` até a mudança no DOM) o número sobe 1 e a primeira linha da tabela é a mensagem nova; nenhum clique no meio.
4. `semana` (mockup 03): "Novo board" no nível → `/boards/novo` → "+ Criar" em "Minha semana" → 6 widgets, "Vencidas" e "Funil por etapa" com dados das fixtures (sem `carregando` nem `invalido`).
5. `renomear` (no "Minha semana"): "Mais…" → "Renomear" → "Semana do Andrew" + Enter → cabeçalho, linha do nível e `boards.json` com o nome novo; uma segunda edição com Esc mantém o nome; uma terceira volta a "Minha semana" + Enter (os passos 12 e 13 contam com esse nome).
6. `duplicar`: "Mais…" → "Duplicar" → 3 boards no nível, a cópia aberta com "(cópia)" no nome.
7. `apagar` (R11): "Mais…" → "Apagar" → `data-board-confirmar-apagar` visível e nenhum `[role="dialog"]`; "Cancelar" mantém; "Apagar" de novo + `apagar-sim` → 2 boards.
8. `atalho` (D25): abre Reuniões; ⌘⇧B → volta ao último board aberto (o id em `boardsUltimoAberto` das settings gravadas).
9. `pedir` (mockup 04, e2e 3): `/boards/novo`, "só e-mails que precisam de atenção, por conta" + Pedir → `data-board-previa` com "3 widgets", e o `boards.json` ainda com 2 boards; Salvar → 3 boards e a rota do novo.
10. `pedirReparo` (D15): "reparo" → prévia aparece (o fake recebeu 2 chamadas: conta pelo log do fake); "sempre inválido" → mensagem com "não montou um board válido" em `role="status"` e nenhuma prévia; "cor da conversa" → a frase do aviso; Descartar numa prévia aberta → nada gravado.
11. `cartaoCriar` (mockup 05, e2e 2): Assistente, conversa nova, a pergunta do fake → cartão "Criar board · Tarefas e funil" com 3 linhas; Confirmar → rota `/boards/<id>` com 3 widgets; volta à conversa: o cartão diz "Board criado" com o link Abrir.
12. `cartaoEditar` (mockup 06, e2e 2): "adicione as reuniões da semana" → cartão "Editar board · Minha semana" (o fake acha o id pelo nome em `BOARDS.md`) com "6 → 7 widgets", "Entra" e "Nenhum widget sai."; Confirmar → o board tem um widget a mais na tela.
13. `fonte` (R17, e2e 2): "o que tem no meu board" → a resposta cita o nome e o número de widgets, e a pasta da conversa tem `BOARDS.md`.
14. `abrir` (R18): "abra o board <nome>" → cartão Abrir → clique → a rota do board.
15. `semEstilo` (R12, CSP): em cada tela fotografada, `document.querySelectorAll('[data-boards-screen] [style], [data-board-previa] [style]').length === 0` e nenhuma violação de CSP nova no `scribe:csp-violation`.
O bloqueio (e2e 5) já é provado pelo `lockChecks`, que chama todo canal `'refused'` (inclui os 8 canais novos); confira no relatório que a contagem de canais recusados subiu 8.

### Prints (D24)
- `SCREENS` ganha `'boards-vazio'` logo depois de `'inicio-dia'`, com o `shoot('boards-vazio', 'boards')` no laço dos temas, logo depois do Início (os dois temas, ainda sem nenhum board).
- No `boardsChecks`: `boards-whatsapp` (claro, depois do passo 2; escuro, mockup 07), `boards-semana` (claro, passo 4), `boards-previa` (claro e escuro, passo 9 antes de Salvar), `assistente-cartao-board-criar` (claro e escuro, passo 11 antes de Confirmar), `assistente-cartao-board-editar` (claro, passo 12 antes de Confirmar).
- `expectedShots = SCREENS.length * THEMES.length + 263` (o comentário acima dele ganha a linha "Contrato 188: +8 (…)"); o cabeçalho do arquivo ganha a frase do grupo `boardsChecks`.

### Fixtures
`smoke-fixtures.ts` só se algum passo precisar de dado que ainda não existe (por exemplo, uma reunião nos últimos 7 dias para "Reuniões dos últimos 7 dias" não ficar vazia); `boards.json` **não** é semeado (o passo 1 precisa dele ausente).

## Critérios de aceite
- **CA1** (e2e 1, R6, R8): os passos `vazio`, `criarExemplo` e `tempoReal` verdes; o `detail` do `tempoReal` traz o tempo medido em ms (≤ 1000).
- **CA2** (e2e 3, R11, R13): `semana`, `renomear`, `duplicar`, `apagar`, `atalho` verdes.
- **CA3** (e2e 3 e 4, R14): `pedir` e `pedirReparo` verdes; `boards.json` não muda entre "Pedir" e "Salvar".
- **CA4** (e2e 2, R15, R17, R18): `cartaoCriar`, `cartaoEditar`, `fonte` e `abrir` verdes.
- **CA5** (R12, D24): `semEstilo` verde; os 10 PNGs novos existem com ≥ 1120×740 e mais de 50 cores distintas; `expectedShots` confere com `+ 263` e `SCREENS` com `'boards-vazio'`.
- **CA6** (e2e 5): o `lockChecks` verde com os 8 canais novos recusados (`scribe:boards-list`, `-get`, `-save`, `-delete`, `-duplicate`, `-whatsapp-mensagens`, `-pedir`, `scribe:chat-action-board`).
- **CA7** (D24): `grep` no relatório do smoke não acha nome de conversa, texto de mensagem nem nome de board fora dos prints (os `detail` só têm números e booleanos).

## Invariantes
- Os checks e prints existentes continuam iguais (só a soma do `expectedShots` e a `SCREENS` mudam); nenhum check existente é enfraquecido para passar.
- Os fakes continuam respondendo igual às perguntas e prompts de hoje (as regras novas vêm antes só quando o texto é o do board).

## Fora de escopo desta tarefa
- Corrigir o app (devolver ao coordenador); README, guia, `design.md`, `docs/telas` e auditoria dos prints (189).

## Gates
- `cd ~/Documents/GitHub/meeting-scribe-boards-188 && SMOKE_NO_SANDBOX=1 caffeinate -dimsu pnpm gates` (com a tela acesa e desbloqueada; smoke instável fora deste grupo: rode de novo e diga no relatório).
- Nenhum teste vitest novo; o smoke é o teste deste contrato.
