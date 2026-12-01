# Contrato 180: Tipos, catálogo, regras de widget, grade, zod e exemplos

Feature `boards` · Wave 1 · Depende de: — (spec aprovada pelo Andrew) · Spec `../spec.md` (R1, R2, R3, R4 na parte de nomes, R6, R9 na mensagem, R16 no texto do catálogo; N2) · Plan `../plan.md` (D1, D2, D3, D10, D11, D12, D20; tabelas "Catálogo da fase 1" e "Regras de cada widget") · Mockups 02 e 03 (posições dos exemplos). **Você não commita.** Worktree `~/Documents/GitHub/meeting-scribe-boards-180` (branch `boards-180`). Nada deste contrato é ligado ao app: só tipos, funções puras e testes.

## Pré-condições
- Leia no plan D1, D2, D3, D10, D11, D12, D20 e as duas tabelas (catálogo e regras de widget) e a lista de limites logo abaixo delas: os nomes são finais.
- No código, como molde: `src/shared/tarefas.ts` (constantes e textos de erro), `src/shared/tarefas-schema.ts` (zod no shared, importado só pelo main e pelos testes), `src/shared/funil-logic.ts` (`semAcento`, `diasNaEtapa` `:135`).
- Tipos que o catálogo descreve (só leitura): `WhatsAppChat`/`WhatsAppMessage` (`src/shared/whatsapp.ts:77-103`), `Etiqueta`/`TriagemStatus` (`src/shared/triagem.ts:36,69`), `EmailDashboardView` (`src/shared/email-dashboard.ts:116`), `TarefasView`/`Tarefa` (`src/shared/tarefas.ts`), `FunilView` (`src/shared/funil.ts:229`), `MeetingOverview` (`src/shared/meetings-overview.ts:26`), `ScheduledTask`/`AutomationsStatus` (`src/shared/automations.ts:145,253`), `NotificacaoItem` (`src/shared/notificacoes.ts:8`).

## Superfície

### `src/shared/boards.ts` (novo; sem zod, sem Node)
- Todas as constantes de limite da lista do plan, com estes nomes.
- `Dominio` = união literal dos 10 ids do catálogo; `TipoWidget = 'numero' | 'lista' | 'tabela' | 'barra' | 'linha' | 'rosca' | 'texto'` (`TIPOS_WIDGET` na ordem); `Operador` (os 8 da R3); `Metrica = 'contagem' | 'soma' | 'media'`; `TipoCampo` (os 8 do D11); `CorSerie = 1 | 2 | 3 | 4 | 5 | 6`; `ApoioComo`.
- `Filtro = { campo: string; op: Operador; valor?: string | number | boolean | (string | number)[] | null }`; `Consulta = { dominio: Dominio; filtros: Filtro[]; agrupar?: string; metrica?: Metrica; campo?: string; ordenar?: { campo: string; direcao: 'asc' | 'desc' }; limite?: number; janela?: { dias: number } }`.
- `OpcoesWidget` como união por tipo (as colunas `opcoes` da tabela de regras) e `Widget = { id: string; tipo: TipoWidget; titulo: string; pos: { col: number; row: number; w: number; h: number }; consulta: Consulta | null; opcoes?: OpcoesWidget; erro?: string }` (`consulta: null` só no `texto`; `erro` só é posto pelo main na leitura, D5).
- `BoardOrigem`, `Board` (R1: `id, nome, criadoEm, atualizadoEm, origem, widgets`), `BoardInput`, `WidgetInput` (D7), `WidgetProposto = { tipo; titulo; consulta: Consulta | null; opcoes?; tamanho?: { w; h } }`, `BoardProposto = { nome; widgets: WidgetProposto[]; aviso: string | null }`, `BoardRascunho = { nome; widgets: Widget[]; aviso: string | null }`.
- `BoardsView = { boards: Board[] }`, `BoardsFalha = { ok: false; erro: 'falhou'; mensagem }`, `BoardsErro = 'limite' | 'nao-encontrado' | 'invalido' | 'falhou'`, `BoardsActionResult = { ok: true; id: string | null } | { ok: false; erro: BoardsErro; mensagem: string }`, `BOARDS_ERRO_TEXTO` em pt-BR sem termo técnico (`limite` → "Você já tem 20 boards. Apague um para criar outro.", `nao-encontrado` → "Este board não existe mais.", `falhou` → "Não foi possível gravar o board.").
- `BoardMensagem`, `DadosBoards`, `Celula`, `Resultado`, `ResultadoWidget` exatamente como no D10.
- `BOARD_INVALIDO_TEXTO = 'Este widget não pôde ser montado'`, `WHATSAPP_DESLIGADO_TEXTO = 'WhatsApp desligado'`.

### `src/shared/boards-catalogo.ts` (novo; sem zod)
- `CATALOGO: Readonly<Record<Dominio, DominioCatalogo>>` com `DominioCatalogo = { id; rotulo; descricao (uma frase); linha ("uma linha por conversa"); campoTempo: string | null; janelaMaxDias?: number (só `whatsapp-mensagens`: 30, e obrigatória); linhaUnica?: true (só `triagem`); campos: CampoCatalogo[] }` e `CampoCatalogo = { id; rotulo; tipo: TipoCampo; descricao; valores?: readonly { id; rotulo; cor?: CorSerie }[]; verdadeiro?: string; falso?: string; derivado?: true }`. Exatamente os campos da tabela do plan (nem um a mais), com `temResumo.verdadeiro = 'resumo pronto'`, `falso = 'sem resumo'`, e `etiqueta` com as cores da tabela.
- `OPERADORES_POR_TIPO` (D12), `AGRUPAVEIS: readonly TipoCampo[] = ['texto', 'enum', 'booleano', 'dia', 'data']`, `NUMERICOS = ['numero', 'moeda', 'duracao']`, `WIDGET_REGRAS` (a tabela de regras, como dados), `TAMANHO_PADRAO` (D3).
- `campoDe(dominio, id): CampoCatalogo | null`.
- `problemasDaConsulta(consulta: Consulta | null, tipo: TipoWidget, opcoes?: OpcoesWidget): { caminho: string; motivo: string }[]` (D2): domínio desconhecido; campo inexistente no domínio ("o campo 'cor' não existe em WhatsApp"); operador fora do tipo; `valor` do tipo errado, fora da lista do enum, ausente onde é pedido ou presente em `vazio`/`nao-vazio`; `em` com 0 ou mais de 20; mais de 8 filtros; `agrupar` em campo não agrupável ou proibido/obrigatório pelo tipo de widget; `soma`/`media` sem `campo` numérico; `limite` fora de 1..50; `janela.dias` fora de 1..90 (1..30 e obrigatória em `whatsapp-mensagens`); `linha` sem janela ou com `agrupar` que não é `data`/`dia`; `texto` com consulta não nula, ou outro tipo com consulta nula; `opcoes` que citam campo fora do domínio (lista `titulo`/`apoio`/`direita`, tabela `colunas` 1..6, numero `apoio.campo`), `apoio.como` incompatível com o tipo do campo (`mais-antigo`/`mais-recente` só `data`/`dia`; `soma` só numérico; `contagem-verdadeiro` só `booleano`). Lista vazia = válida. Motivos sempre em pt-BR, com o rótulo do domínio.
- `textoDosProblemas(problemas, max = 3): string` (uma linha por problema, `caminho: motivo`).
- `catalogoParaPrompt(): string`: domínios (id, rótulo, o que é uma linha, campo de tempo), cada campo `id (tipo): descrição` com os valores do enum, operadores por tipo, a tabela de regras de widget em texto, os limites, e o formato de `Consulta`/`Filtro` em JSON de exemplo. Determinístico (mesma saída sempre).
- `descreverConsulta(consulta: Consulta | null): string`: `<rótulo do domínio> · <filtros em palavras> · por <rótulo do agrupar> · <métrica>`; `booleano` igual `true` vira "<rótulo> = sim"; os outros filtros "<rótulo> <operador em palavras> <valor ou rótulo do enum>" ("não lidas maior que 0", "etapa é Aberta"); a métrica é "contagem", "soma de <rótulo do campo>", "média de <rótulo do campo>" ou, com `campo` sem métrica, "valor de <rótulo do campo>"; sem filtro, o trecho dos filtros some; `null` (texto) vira "Texto fixo". Exemplos exigidos: `{ dominio: 'tarefas', filtros: [{ campo: 'vencida', op: 'igual', valor: true }] }` → `"Tarefas · vencida = sim · contagem"`; o mesmo com `agrupar: 'responsavel'` → `"Tarefas · vencida = sim · por responsável · contagem"` (mockup 05).

### `src/shared/boards-grade.ts` (novo; sem zod)
- `sobrepoe(a, b)`, `dentroDaGrade(pos)` (col 0..11, `col + w ≤ 12`, w 3..12, h 1..4, row ≥ 0).
- `posicionar(fixos: readonly Pick<Widget, 'pos'>[], novos: readonly { w: number; h: number }[]): { col; row; w; h }[]` (D3): cada novo no primeiro `(row, col)` livre, linha a linha, da esquerda para a direita, contando os já colocados; nunca move um fixo.

### `src/shared/boards-schema.ts` (novo; o único com zod)
- `filtroSchema`, `consultaSchema`, `widgetSchema` (gravado), `widgetPropostoSchema`, `boardPropostoSchema` (`nome` 1..40 aparado, `widgets` 0..8, `aviso` ≤ 200 ou nulo), `boardInputSchema`, `boardsArquivoSchema` (`{ version: 1, boards: Board[] ≤ 20 }`, envelope; widgets como `unknown[]` para a leitura tolerante do D5), todos `.strict()` no que vem de fora, com `superRefine` chamando `problemasDaConsulta`.
- `validarWidget(raw): { ok: true; widget: Widget } | { ok: false; problemas }`.
- `validarBoardProposto(raw: unknown, base: { fixos?: readonly Widget[]; now: number; newId: () => string }): { ok: true; rascunho: BoardRascunho } | { ok: false; problemas }`: valida, dá ids (8 caracteres, únicos entre fixos e novos), aplica `TAMANHO_PADRAO` quando falta `tamanho`, chama `posicionar(fixos, …)` e põe `escritoEm = now` nos `texto`. Título 1..60 aparado; nome aparado.
- `validarBoardInput(raw, gravado: Board | null)`: as regras de gravação do D7 (inclusive a exceção do widget com `erro` idêntico) e a recusa de sobreposição entre widgets ("widgets[3].pos: ocupa o mesmo lugar que widgets[1]").

### `src/shared/boards-exemplos.ts` (novo; sem zod)
`BOARDS_EXEMPLOS: readonly { chave: 'whatsapp' | 'semana'; nome; descricao; fontes: string; input: BoardInput }[]`, `origem: 'exemplo'`, sem ids (o store dá):
- **"WhatsApp ao vivo"** (mockup 02; descrição "Não lidas por etiqueta, urgentes, últimas mensagens e a triagem."; fontes "WhatsApp e triagem"):
  1. "Não lidas" `numero` `{0,0,3,1}`: `{ dominio: 'whatsapp', filtros: [], metrica: 'soma', campo: 'naoLidas' }`, `opcoes { variacaoHoras: 1 }`.
  2. "Triagem" `numero` `{3,0,4,1}`: `{ dominio: 'triagem', filtros: [], campo: 'estado' }`, `opcoes { apoio: { campo: 'execucoes', como: 'valor', rotulo: '' } }`.
  3. "Por etiqueta" `rosca` `{7,0,5,2}`: `{ dominio: 'whatsapp', filtros: [{ campo: 'naoLidas', op: 'maior', valor: 0 }], agrupar: 'etiqueta', metrica: 'soma', campo: 'naoLidas' }`, `opcoes { rotuloCentro: 'não lidas' }`.
  4. "Últimas mensagens" `tabela` `{0,1,7,3}`: `{ dominio: 'whatsapp-mensagens', filtros: [], ordenar: { campo: 'em', direcao: 'desc' }, limite: 10, janela: { dias: 7 } }`, `opcoes { colunas: ['conversa', 'de', 'texto', 'em'] }`.
  5. "Urgentes" `lista` `{7,2,5,2}`: `{ dominio: 'whatsapp', filtros: [{ campo: 'urgente', op: 'igual', valor: true }], ordenar: { campo: 'ultimaEm', direcao: 'desc' }, limite: 10 }`, `opcoes { titulo: 'nome', apoio: ['ultimaMensagem'], direita: 'ultimaEm' }`.
- **"Minha semana"** (mockup 03; "Tarefas vencidas e de hoje, funil por etapa, reuniões e e-mails."; "Tarefas, Funil, Reuniões e Email"):
  1. "Vencidas" `numero` `{0,0,3,1}`: tarefas `[vencida igual true]`, contagem; `opcoes { apoio: { campo: 'prazo', como: 'mais-antigo', rotulo: 'a mais antiga' }, tom: 'alerta' }`.
  2. "Para hoje" `numero` `{3,0,3,1}`: tarefas `[status igual 'aberta', prazo igual 'hoje']`, contagem; `opcoes { apoio: { campo: 'importante', como: 'contagem-verdadeiro', rotulo: 'importante' } }`.
  3. "Funil por etapa" `barra` `{6,0,6,2}`: funil `[tipoEtapa igual 'aberta']`, `agrupar: 'etapa'`, contagem; `opcoes { rotuloTotal: 'oportunidades' }`.
  4. "Tarefas por responsável" `barra` `{0,1,6,1}`: tarefas `[status igual 'aberta']`, `agrupar: 'responsavel'`, contagem.
  5. "E-mails que precisam de atenção" `lista` `{0,2,6,2}`: email `[atencao igual true]`, `ordenar data desc`, `limite 10`; `opcoes { titulo: 'remetente', apoio: ['assunto'], direita: 'conta' }`.
  6. "Reuniões dos últimos 7 dias" `lista` `{6,2,6,2}`: reunioes `[]`, `janela { dias: 7 }`, `ordenar data desc`, `limite 10`; `opcoes { titulo: 'titulo', apoio: ['data', 'temResumo'], direita: 'duracao' }`.

## Critérios de aceite
- **CA1** (R3, R4) `test/boards-catalogo.test.ts`: os ids de domínio são exatamente os 10 da tabela, na ordem; para cada domínio, os ids dos campos são exatamente os da tabela do plan (lista literal no teste); todo `enum` tem `valores` não vazios; `campoTempo` existe entre os campos do domínio ou é `null`.
- **CA2** (R3, R9) `test/boards-catalogo.test.ts`: `problemasDaConsulta({ dominio: 'whatsapp', filtros: [{ campo: 'cor', op: 'igual', valor: 'azul' }] }, 'numero')` devolve 1 problema com `caminho === 'filtros[0].campo'` e `motivo` contendo `'cor'` e `'WhatsApp'`; `{ campo: 'naoLidas', op: 'contem', valor: 'x' }` → operador incompatível; `{ campo: 'etiqueta', op: 'igual', valor: 'azul' }` → valor fora da lista; `{ campo: 'urgente', op: 'vazio', valor: true }` → valor proibido; `op: 'em'` com 21 valores → limite; 9 filtros → limite; `limite: 51` → limite; `whatsapp-mensagens` sem `janela` ou com `dias: 31` → problema; `barra` sem `agrupar` e `numero` com `agrupar` → problema; `linha` com `agrupar: 'nome'` → problema; `texto` com consulta não nula → problema; `lista` com `opcoes.titulo: 'cor'` → problema. Consulta de cada widget dos dois exemplos → `[]`.
- **CA3** (R16) `test/boards-catalogo.test.ts`: `catalogoParaPrompt()` contém todo id de domínio e todo id de campo do catálogo, os 8 operadores, os 7 tipos de widget e os números 20, 16, 12, 50, 90 e 30; duas chamadas devolvem o mesmo texto.
- **CA4** (mockup 05) `test/boards-catalogo.test.ts`: as duas frases de `descreverConsulta` da Superfície, exatas; `descreverConsulta(null) === 'Texto fixo'`.
- **CA5** (D3) `test/boards-grade.test.ts`: `posicionar([], [{w:3,h:1},{w:3,h:1},{w:6,h:2}])` → `[{0,0,3,1},{3,0,3,1},{6,0,6,2}]`; com um fixo em `{0,0,12,2}`, o novo `{w:4,h:1}` vai a `{0,2,4,1}`; nenhum resultado sobrepõe outro nem um fixo (propriedade conferida em 50 entradas aleatórias com semente fixa); `dentroDaGrade({col: 10, row: 0, w: 3, h: 1}) === false`.
- **CA6** (R1, R9) `test/boards-schema.test.ts`: `validarBoardProposto` com 3 widgets sem `tamanho` → ids de 8 caracteres distintos, posições de `TAMANHO_PADRAO` sem sobreposição, `escritoEm === now` no texto; nome com 41 caracteres → problema em `nome`; 9 widgets → problema; campo `'cor'` → `{ ok: false }` com o problema de CA2 no caminho `widgets[0].consulta.filtros[0].campo`; HTML no título (`<b>x</b>`) passa como texto (é só string; o render escapa) e `opcoes` com chave desconhecida é recusada (`.strict()`).
- **CA7** (D7) `test/boards-schema.test.ts`: `validarBoardInput` com dois widgets na mesma posição → problema "ocupa o mesmo lugar"; com 17 widgets → problema; widget com `erro` idêntico ao gravado passa; o mesmo widget com o título mudado volta a ser validado (e reprova, por estar inválido).
- **CA8** (R6, D20) `test/boards-exemplos.test.ts`: dois exemplos, nomes "WhatsApp ao vivo" e "Minha semana", com 5 e 6 widgets; todo `input` passa em `validarBoardInput(input, null)`; as posições do primeiro são exatamente `{0,0,3,1}`, `{3,0,4,1}`, `{7,0,5,2}`, `{0,1,7,3}`, `{7,2,5,2}`; tipos na ordem `numero, numero, rosca, tabela, lista` e `numero, numero, barra, barra, lista, lista`.

## Invariantes
- Nenhum arquivo existente muda. `src/shared/boards*.ts`, menos `boards-schema.ts`, não importam `zod` nem nada de `node:*` (o teste CA1 lê o texto dos arquivos e confere).
- Nenhum literal de cor nos arquivos novos (as cores são índices `CorSerie`; os tokens vêm no 183).

## Fora de escopo desta tarefa
- O motor e os adaptadores das views (181), store e canais (182), UI (183/184), prompt do one-shot (185), cartões (187).

## Gates
- `cd ~/Documents/GitHub/meeting-scribe-boards-180 && SMOKE_NO_SANDBOX=1 caffeinate -dimsu pnpm gates`
- Testes novos exigidos: `test/boards-catalogo.test.ts` (CA1 a CA4), `test/boards-grade.test.ts` (CA5), `test/boards-schema.test.ts` (CA6, CA7), `test/boards-exemplos.test.ts` (CA8).
