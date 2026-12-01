# Contrato 183: Widgets, cartão do widget, formatação, grade e tokens dos gráficos

Feature `boards` · Wave 2 · Depende de: 180 · Spec `../spec.md` (R2, R9 no cartão, R11 no cartão, R12, R19 no estado; N2, N3, N5) · Plan `../plan.md` (D4, D10, D23; tabela "Regras de cada widget") · Mockups 02, 03, 04 e 07 (os cartões, a rosca, as barras, a tabela, as listas, o escuro). **Mockups aprovados pelo Andrew antes deste contrato.** **Você não commita.** Worktree `~/Documents/GitHub/meeting-scribe-boards-183` (branch `boards-183`). Roda em paralelo com 181 e 182: você **não** edita `src/shared/**`, `src/main/**`, `src/renderer/src/app/**`, nem nada de `features/` fora de `features/boards/` (de `features/inicio/` só importa) (que nasce aqui só com `widgets/`, `boardsFormat.ts` e `grade.ts`).

## Pré-condições
- Contrato 180 mesclado (`Widget`, `ResultadoWidget`, `Celula`, `TipoCampo`, `CorSerie`, `OpcoesWidget`, `BOARD_INVALIDO_TEXTO`, `WHATSAPP_DESLIGADO_TEXTO`, limites).
- Molde dos gráficos: `features/whatsapp/Charts.tsx` + `features/whatsapp/chart-data.ts` (SVG com `viewBox`, classes `fill-accent`/`fill-line-strong`, `<title>` como dica, `aria-label` com o resumo em texto, sem animação). Molde do cartão: os cartões do Início (`features/inicio/CartaoTarefas.tsx`; `design.md` "Início › Cartões": `--bg-raised`, fio `--line-strong`, raio do painel, `px-3 pt-2.5 pb-3`, título 14/20 peso 600 `--title`).
- `design/base.css` (mapeia `--color-<token>: var(--<token>)` para as classes do Tailwind), `design/tokens.css` (os dois temas), `test/tokens.test.ts` (lê a tabela de `design.md`), `scripts/check-shapes.sh` (sem sombra, raio ≤ 6, sem pílula), o gate de literal de cor fora de `tokens.css`.
- Renderização nos testes: `renderToStaticMarkup` de `react-dom/server`, como `test/renderer/chat-whatsapp-arquivo.test.tsx`.

## Superfície

### Tokens (D23)
- `tokens.css`: `--chart-1` a `--chart-6` nos dois blocos, com os valores do D23. `base.css`: `--color-chart-1` a `--color-chart-6`.
- `design.md`: seis linhas novas na tabela "Cores" (`| \`--chart-N\` | claro | escuro | série N dos gráficos dos Boards |`) e, logo abaixo da tabela, a frase do contraste: "`--chart-1` a `--chart-6` 3:1 sobre `--bg-raised` (gráfico, não texto)". Nada mais de `design.md` muda aqui (o resto é do 189).
- `test/tokens.test.ts`: a exigência nova de 3:1 dos seis sobre `--bg-raised` nos dois temas.

### Formatação (`features/boards/boardsFormat.ts`, novo; puro)
`formatarCelula(valor: Celula, tipo: TipoCampo, campo?: CampoCatalogo, agora: number, timeZone: string): string`: `null` → "—"; `numero` com separador de milhar pt-BR; `moeda` "R$ 45.000"; `duracao` "52 min" / "1 h 08 min"; `booleano` com `verdadeiro`/`falso` do catálogo ou "sim"/"não"; `dia` "30/11"; `data` "13:42" (hoje), "Ontem", "seg" (últimos 7 dias), senão "30/11"; com `campo` de lista apoio de data em reuniões: "seg, 30/11 · 09:30" (`formatarDataLonga`). `formatarApoio(apoio, agora, timeZone)`: `mais-antigo` de dia/data → "<rótulo> há N dias" ("hoje" quando 0); `mais-recente` → "<rótulo> HH:MM"; `soma`/`contagem-verdadeiro` → "N <rótulo>"; `valor` → o valor formatado e o rótulo, se houver. `formatarVariacao(n, horas)` → "+4 na última hora" / "+4 nas últimas 3 h" / "−2 na última hora"; 0 → nada. `atualizadoHa(ms)` → "Atualizado há 3 s" / "há 2 min" / "há 1 h".

### Grade (`features/boards/grade.ts`, novo; puro)
Tabelas literais (D4): `COL_START` (`col-start-1` … `col-start-12`), `COL_SPAN` (`col-span-3` … `col-span-12`), `ROW_START` (`row-start-1` … `row-start-64`), `ROW_SPAN` (`row-span-1` … `row-span-4`), escritas por extenso; `classesDaPosicao(pos): string`; `GRADE_CLASSES = 'grid grid-cols-12 auto-rows-[120px] gap-4'`. Posição fora da grade → as classes de `{0, row, 12, h}` (nunca quebra).

### Cartão e widgets (`features/boards/widgets/`, novos)
- `WidgetCartao.tsx`: `<section data-board-widget={id} data-widget-tipo={tipo} aria-label={titulo}>` com as classes do cartão do Início (importe `INICIO_CARTAO_CLASS`, `INICIO_CARTAO_CABECALHO_CLASS` e `INICIO_CARTAO_TITULO_CLASS` de `features/inicio/inicioFormat.ts:220-223`, sem editar o arquivo; acrescente `min-h-0 overflow-hidden`) + `classesDaPosicao`, cabeçalho de 20 com o título 14/20 peso 600 `--title` (truncado) e, à direita, o número de itens (`total`) em 12 `--text-muted` tabular nas listas/tabelas/barras com `rotuloTotal` ("20 oportunidades") — e o corpo. Recebe `widget`, `resultado: ResultadoWidget`, `agora`, `timeZone`, `onConfigurarWhatsApp?: () => void`. Estados (`data-widget-estado`): `carregando` (três fios `--bg-sunken` de 12 px, sem animação com `prefers-reduced-motion`), `desligado` ("WhatsApp desligado" 13 `--text-muted` e o `Button` secundário "Abrir Configurações" que chama `onConfigurarWhatsApp`, R19), `invalido` (`BOARD_INVALIDO_TEXTO` em 13 `--text-muted` e a mensagem em 12 `--text-faint`, R9), `vazio` (resultado sem linhas/total 0: "Nada por aqui." em 13 `--text-muted`), `ok`.
- `WidgetNumero.tsx`: número 20/26 peso 700 `tabular-nums` (N5) em `--title`, em `--rec` quando `tom: 'alerta'` e valor > 0; texto (enum/estado) no mesmo tamanho; abaixo, a variação e o apoio em 13/20 `--text-muted`, juntos por " · ".
- `WidgetLista.tsx`: linhas de 32 (uma linha de texto) com fio `--line` entre elas: título 13/500 `--title` truncado, apoios em 13 `--text-muted` truncados (juntos por " · "), direita em 12 `--text-muted` tabular; com dois ou mais apoios, linha de 44 (título em cima, apoios embaixo), como o mockup 03 (reuniões).
- `WidgetTabela.tsx`: `<table>` com cabeçalho `.label` (11/16, peso 500, `--text-muted`), linhas densas `py-1.5` com fio `--line`, a primeira coluna 13/500 `--title`, as outras 13 `--text`/`--text-muted`, texto truncado com reticências, datas e números alinhados à direita e tabulares (mockup 02).
- `WidgetBarra.tsx`: uma linha por categoria (até 12): rótulo 13 `--text-muted` numa coluna de 40%, a barra (trilho `--bg-sunken` de 8 px, preenchimento `--accent`, largura proporcional ao maior) e o valor 13 tabular à direita (mockup 03). A barra é SVG (`<rect>` com `width` em atributo) ou `<div>` com classe de largura da tabela `w-[N%]` de 0 a 100 de 5 em 5; **nunca** `style`.
- `WidgetRosca.tsx`: SVG com `viewBox` fixo, arcos por `<path d>` calculados em `graficos.ts`, espessura 16, cada fatia `fill-chart-N` (a `cor` da categoria ou a ordem); no centro o total 20/26 peso 700 tabular e o `rotuloCentro` em 12 `--text-muted`; à direita a legenda: quadrado de 8 (raio 2) da cor, rótulo 13, valor 13 tabular e o percentual 12 `--text-muted` (mockup 02). Uma categoria só → anel inteiro.
- `WidgetLinha.tsx`: SVG com até 90 pontos, `polyline` em `stroke-accent` de 2 px, linha de base `fill-line-strong`, no máximo 6 marcas no eixo do tempo (`LINHA_MARCAS_MAX`, primeira e última sempre) em 11/16 `--text-faint`, o maior valor marcado em 11 tabular.
- `WidgetTexto.tsx`: o texto em 13/20 `--text` com quebras de linha preservadas por `whitespace-pre-wrap` (classe), e "Escrito em dd/mm" em 11/16 `--text-faint`.
- `graficos.ts` (puro): `arcosDaRosca(valores, raio, espessura)` → `{ d, inicio, fim }[]`; `pontosDaLinha(valores, largura, altura)`; `marcasDoEixo(n, max = 6)` → índices; `larguraDaBarra(valor, maior)` → 0..100 em passos de 5 (mínimo 5 quando valor > 0).
- `Widget.tsx` (ou o switch dentro de `WidgetCartao.tsx`): escolhe o corpo pelo `widget.tipo`; `aria-label` de cada gráfico com o resumo em texto ("Urgente 6, Profissional 12…").
- Todo texto vindo de `Celula` é filho de texto do React; nenhum `dangerouslySetInnerHTML`, nenhum atributo `style`, nenhum `href` montado a partir de dado (N2, N3).

## Critérios de aceite
- **CA1** (R12, D23) `test/tokens.test.ts`: os seis `--chart-N` existem nos dois temas e passam 3:1 sobre `--bg-raised`; a tabela de `design.md` tem as seis linhas.
- **CA2** (R12) `test/renderer/boards-graficos.test.ts`: `arcosDaRosca([6, 12, 5, 4], …)` → 4 arcos cujos ângulos somam 360° (tolerância 0,01) e o primeiro começa em −90°; um valor só → um arco de 360° (anel); `marcasDoEixo(90)` → 6 índices com 0 e 89; `marcasDoEixo(4)` → 4; `larguraDaBarra(1, 8) === 15` (12,5 arredondado para cima em passos de 5) e `larguraDaBarra(0, 8) === 0`.
- **CA3** `test/renderer/boards-format.test.ts`: `formatarCelula(45000, 'moeda') === 'R$ 45.000'`; `(68, 'duracao') === '1 h 08 min'`; `(52, 'duracao') === '52 min'`; data de hoje 13:42 → "13:42"; de ontem → "Ontem"; de 3 dias atrás → o dia da semana curto; booleano `temResumo` → "resumo pronto"; `formatarApoio({ como: 'mais-antigo', valor: '2026-11-25', tipo: 'dia', rotulo: 'a mais antiga' }, agora 01/12)` → "a mais antiga há 6 dias"; `formatarVariacao(4, 1) === '+4 na última hora'`.
- **CA4** (R2, R11, N5) `test/renderer/boards-widgets.test.tsx`: cada um dos 7 tipos renderizado com um `Resultado` de exemplo tem `data-board-widget`, `data-widget-tipo` certo, o título, e as classes `bg-bg-raised`, `border-line-strong` e `rounded-[var(--radius-panel)]`; o número do `numero` tem `text-20`, `font-bold` e `tabular`; nenhum dos sete tem `style=` nem `dangerouslySetInnerHTML` no HTML gerado; a rosca tem `fill-chart-2` na fatia "Urgente" (cor 2).
- **CA5** (R9, R19) `test/renderer/boards-widgets.test.tsx`: `indisponivel/invalido` → "Este widget não pôde ser montado" e a mensagem; `indisponivel/desligado` → "WhatsApp desligado" e o botão "Abrir Configurações"; `carregando` → `data-widget-estado="carregando"`; lista com zero linhas → "Nada por aqui.".
- **CA6** (N3) `test/renderer/boards-widgets.test.tsx`: uma célula com `<img src=x onerror=alert(1)>` aparece escapada (`&lt;img`) no HTML da tabela e da lista.
- **CA7** (D4) `test/renderer/boards-widgets.test.tsx` (ou um teste de `grade.ts`): `classesDaPosicao({ col: 7, row: 2, w: 5, h: 2 }) === 'col-start-8 col-span-5 row-start-3 row-span-2'`; o texto de `grade.ts` contém literalmente `row-start-64` e `col-span-12` (o Tailwind acha as classes).

## Invariantes
- Nenhum literal de cor fora de `tokens.css` (gate 6/8); `check-shapes.sh` verde (nenhum `rounded-full` além do que já existe, nenhuma sombra).
- Nenhuma variável de cor existente muda de valor; nenhum componente de `design/` muda.
- Nada é ligado a rota ou tela (o 184 usa estes componentes); o smoke continua com `+ 255`.

## Fora de escopo desta tarefa
- A grade da página, o cabeçalho, os dados ao vivo e a navegação (184); a prévia (186); a miniatura do cartão do Assistente (`WidgetResumo`, 184).
- Clique numa linha para abrir a conversa, o e-mail ou a tarefa (não pedido na fase 1).

## Gates
- `cd ~/Documents/GitHub/meeting-scribe-boards-183 && SMOKE_NO_SANDBOX=1 caffeinate -dimsu pnpm gates`
- Testes exigidos: `test/tokens.test.ts` (CA1), `test/renderer/boards-graficos.test.ts` (CA2), `test/renderer/boards-format.test.ts` (CA3), `test/renderer/boards-widgets.test.tsx` (CA4 a CA7).
