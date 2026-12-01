# Contrato 181: Motor de consulta puro

Feature `boards` · Wave 2 · Depende de: 180 · Spec `../spec.md` (R4 derivados, R7, R9, R19 na parte de dados; N3, N4) · Plan `../plan.md` (D1, D2, D9, D10, D11, D12; tabelas "Catálogo da fase 1" e "Regras de cada widget"). **Você não commita.** Worktree `~/Documents/GitHub/meeting-scribe-boards-181` (branch `boards-181`). Roda em paralelo com 182 e 183: você **não** edita nada fora de `src/shared/boards-linhas.ts`, `src/shared/boards-query.ts` e os dois testes novos (nem `src/shared/boards*.ts` do 180).

## Pré-condições
- Contrato 180 mesclado: `src/shared/boards.ts` (`DadosBoards`, `Resultado`, `ResultadoWidget`, limites), `boards-catalogo.ts` (`CATALOGO`, `problemasDaConsulta`, `WIDGET_REGRAS`).
- Leia `src/shared/notificacoes.ts` (`previaDaMensagem` `:99`), `src/shared/funil-logic.ts` (`diasNaEtapa` `:135`, `semAcento`), `src/shared/tarefas-logic.ts` (`vencida`, `diaNoFuso`), `src/shared/email-dashboard.ts:83-126` (linhas e contas do Painel), `src/shared/meetings-overview.ts:19-35`, `src/shared/automations.ts:137-181,253-264`, `src/shared/triagem.ts:36-77`.

## Superfície

### `src/shared/boards-linhas.ts` (novo; sem zod, sem Node, sem React)
`type Linha = Record<string, Celula>` (as chaves são os ids de campo do catálogo, mais `__id`).
`linhasDoDominio(dominio, dados: DadosBoards): { estado: 'ok'; linhas: Linha[]; ordemGrupos?: Record<string, string[]> } | { estado: 'carregando' } | { estado: 'desligado' }`, um adaptador por domínio, exatamente com os campos e derivados da tabela do plan:
- `whatsapp`: de `dados.whatsapp.chats` + `etiquetas`. `etiqueta` com precedência `urgente` > âmbito (`profissional`/`pessoal`) > `pendente` (sem etiqueta e `lastMessage.fromMe === false`) > `sem-etiqueta`; `pendente` = última mensagem do outro lado; `ultimaMensagem` = `previaDaMensagem(lastMessage)`; `ultimaDe` = "Você" quando `fromMe`, senão `author`; `ultimaEm` = `lastMessage?.at ?? null`; `tipo` `person`→`contato`, `group`→`grupo`. `estado: 'desligado'` repassado. `ordemGrupos.etiqueta` = a ordem do enum.
- `whatsapp-mensagens`: de `dados.whatsappMensagens`; `tipo`: `text`→`texto`, `document`→`documento`, o resto → `midia`; `texto` = o texto ou, vazio, o rótulo da mídia (`mediaLabel`/os rótulos de `notificacoes.ts:89`); `de` = "Você" quando `fromMe`.
- `triagem`: uma linha de `dados.triagem.status` (`ativo` → `ligada`; `motivo` `pausado` → `pausada`, `desligado` → `desligada`, `sem-agente` → `sem-agente`); `execucoes` = `"<hoje> de <teto> hoje"`; `status === null` → `carregando`.
- `email`: as linhas de `attention`, `replies` e `moves[].rows` sem repetir `accountId + messageKey` (a primeira vista vale para os campos comuns); `atencao` = está em `attention`; `sugestao` = `responder` se está em `replies`, senão `mover` se está num grupo de `moves`, senão `nenhuma`; `pastaSugerida` = `folderName` do grupo; `conta` = `accounts[].name` da conta. `email-contas` = `accounts` (`conta` = `name`, `endereco` = `address`, `naoLidas` = `unread`, `pendentes` = `pending`). `dados.email === null` → `carregando`.
- `tarefas`: `responsavel` "Você" / `nomes.contatos[contatoId]` (ou "Contato") / `nome`; `vencida` = aberta e `prazo < dados.hoje`; `oportunidade`/`reuniao` pelos `nomes`; `contatos` = nomes juntados por ", " (vazio → `null`).
- `funil`: só `arquivado === false`; `etapa` = nome da etapa, `tipoEtapa` = tipo dela; `contatos`/`empresa` pelos ids do `state`; `proximoPasso`/`proximoPassoData` de `proximosPassos[id]`; `diasNaEtapa` = `diasNaEtapa(movidoEm, dados.now)`; `ordemGrupos.etapa` = nomes das etapas por `ordem`.
- `reunioes`: `data` = `Date.parse(meeting.startedAt)`; `duracao` = `Math.round(durationMs / 60000)`; `temResumo` = `summaryState === 'ready' || summary !== null`; `tarefasDoResumo` = `summary?.tasks ?? 0`; `tarefasAbertas` = tarefas abertas de `dados.reunioes.tarefas` com `origem.meetingId` (reunião ou análise) ou `vinculos.meetingId` igual ao id.
- `automacoes`: `tasks` com `reminder === null`; `estado` = `autoPaused` → `pausado`, `enabled` → `ligado`, senão `desligado`; `ultimoResultado` pelo mapa do plan; datas ISO → epoch (inválida → `null`); `falhasSeguidas` = `consecutiveFailures`.
- `notificacoes`: `whatsapp` → `{ tipo: 'whatsapp', nome, previa, em: at, naoLidas, urgente, conta: null }`; `email` → `{ tipo: 'email', nome: de, previa: assunto, em: at, naoLidas: 1, urgente: false, conta }`.
- Domínio ausente em `dados` (`undefined`) → `carregando`. Nenhum adaptador lê campo que não está na tabela (N4).

### `src/shared/boards-query.ts` (novo)
`executarConsulta(widget: Pick<Widget, 'tipo' | 'consulta' | 'opcoes' | 'erro'>, dados: DadosBoards): ResultadoWidget`, nesta ordem:
1. `widget.erro` → `{ tipo: 'indisponivel', motivo: 'invalido', mensagem: widget.erro }`; `problemasDaConsulta(...)` não vazio → `invalido` com `textoDosProblemas(p, 1)`; `texto` → `{ tipo: 'linhas', colunas: [], linhas: [], total: 0 }` (o widget de texto não usa dados).
2. `linhasDoDominio`: `carregando`/`desligado` → `indisponivel` (`desligado` com `WHATSAPP_DESLIGADO_TEXTO`).
3. **Janela**: com `janela.dias`, só linhas com o campo de tempo do domínio `≥ now − dias × 86 400 000`; campo de tempo nulo sai.
4. **Filtros** (E entre eles; D12): `texto` sem acento e sem caixa (`contem` por substring; `em` pela igualdade normalizada); `numero`/`moeda`/`duracao` com `maior`/`menor` estritos; `null` nunca passa em `igual`/`maior`/`menor`/`em` e passa em `vazio` (texto vazio também é vazio); `dia`/`data` com `'hoje'` = `dados.hoje` (no `data`, o início desse dia em `dados.timeZone`); `data maior X` = `≥ início de X`; `data menor X` = `< início de X`; `diferente` de `null` é verdadeiro.
5. **Ordenar** (lista/tabela/numero com `campo`): pelo campo, `null` sempre por último, empate pela ordem de entrada; sem `ordenar`, pelo campo de tempo desc quando existe.
6. **Resultado por tipo** (tabela de regras):
   - `numero` com `metrica`: `contagem` = linhas; `soma`/`media` sobre `campo` ignorando `null` (`media` de nada → `null`; arredonda a 1 casa); `formato` = tipo do campo (`numero` na contagem). Com `campo` sem `metrica`: o valor do primeiro registro, com o rótulo do enum quando é enum (`'Ligada'`), `formato` do campo. `variacaoHoras`: a mesma métrica só sobre as linhas com tempo `≥ now − h × 3 600 000`. `apoio`: `mais-antigo`/`mais-recente` = menor/maior valor não nulo do campo; `soma`; `contagem-verdadeiro` = quantas com `true`; `valor` = o campo do primeiro registro.
   - `lista`/`tabela`: colunas (lista: título, apoios, direita; tabela: `colunas`), `celulas` na ordem, `id` = `__id` da linha, `total` = linhas antes do `limite` (padrão 10).
   - `barra`/`rosca`/`linha`: grupos pelo valor de `agrupar` (`booleano` → rótulos `verdadeiro`/`falso` do catálogo ou "Sim"/"Não"; enum → rótulo e `cor`; `data` → o dia em `dados.timeZone`; `null` → "Sem <rótulo do campo>"), valor = métrica do grupo. Ordem: `ordemGrupos` do adaptador quando existe e não há `ordenar` (na barra, os grupos com zero ficam; na rosca, saem), senão valor desc e depois rótulo. `barra` corta em `BARRAS_MAX`; `rosca` em 5 maiores + "Outros" (soma do resto) quando passa de 6, e sem zeros. `linha`: um ponto por dia da janela, do mais antigo a hoje, zero onde não há linha. `total` = soma dos valores (na `media`, a média geral).
- O motor nunca interpreta texto de mensagem ou e-mail: só compara strings (N3). Sem `Date.now()` dentro: tudo sai de `dados.now`.

## Critérios de aceite
Fixtures num arquivo só dentro do teste (sem rede, sem arquivo do disco), com `now = Date.parse('2026-12-01T14:00:00-03:00')`, `hoje = '2026-12-01'`, `timeZone = 'America/Sao_Paulo'`.
- **CA1** (R4) `test/boards-linhas.test.ts`: 4 conversas (urgente com 6 não lidas; profissional; sem etiqueta com a última do outro lado; sem etiqueta com a última minha) → `etiqueta` `urgente`, `profissional`, `pendente`, `sem-etiqueta`; grupo vira `tipo: 'grupo'`; `ultimaDe === 'Você'` na minha. Ponte `desligado` → `{ estado: 'desligado' }`; `dados.whatsapp` ausente → `carregando`.
- **CA2** (R4 derivados) `test/boards-linhas.test.ts`: tarefa aberta com prazo `2026-11-30` → `vencida: true`; feita com o mesmo prazo → `false`; oportunidade com `movidoEm` 6 dias antes de `now` → `diasNaEtapa: 6`; arquivada não aparece; reunião com 2 tarefas abertas ligadas (uma pela origem, outra por `vinculos.meetingId`) e 1 feita → `tarefasAbertas: 2`; e-mail em `attention` e em `replies` aparece uma vez, com `atencao: true` e `sugestao: 'responder'`; agendamento com `reminder` não aparece.
- **CA3** (R7, D12) `test/boards-query.test.ts`, um caso por operador e tipo: `igual`, `diferente`, `contem` ("orcamento" acha "Orçamento"), `em`, `vazio` (null e ""), `nao-vazio`, `maior`/`menor` em numero, em `dia` com `'hoje'` e em `data` com `'2026-11-30'` (borda: a linha às 00:00 do dia 30 passa em `maior` e não em `menor`); `null` não passa em `igual`.
- **CA4** (R7) `test/boards-query.test.ts`: `numero` contagem, soma de `naoLidas` (ignora null), media (1 casa; vazio → `null`), valor de campo enum (`'Ligada'`), `variacaoHoras: 1` só com as conversas da última hora, `apoio mais-antigo` do prazo, `contagem-verdadeiro` de `importante`.
- **CA5** (R7) `test/boards-query.test.ts`: `barra` por `etapa` com uma etapa sem oportunidade mostra o zero na ordem das etapas; `rosca` com 8 grupos → 6 categorias, a última "Outros" com a soma do resto, sem zeros; `rosca` por `etiqueta` traz `cor` 2 em `urgente`; `linha` com `janela: { dias: 7 }` e `agrupar: 'data'` → 7 categorias, do dia 25/11 ao 01/12, zeros onde não há; `agrupar` booleano usa "resumo pronto"/"sem resumo".
- **CA6** (R7, R3) `test/boards-query.test.ts`: `lista` com 15 linhas e `limite` ausente → 10 linhas e `total: 15`; `limite: 3` → 3; ordenação por `ultimaEm desc` com um `null` → o `null` por último; `janela: { dias: 1 }` em `whatsapp-mensagens` tira a mensagem de 2 dias atrás.
- **CA7** (R9, R19) `test/boards-query.test.ts`: widget com `erro: 'x'` → `indisponivel/invalido` "x"; consulta com campo `cor` → `indisponivel/invalido` com "cor" na mensagem e sem lançar; WhatsApp desligado → `indisponivel/desligado` com "WhatsApp desligado"; domínio ausente → `carregando`.
- **CA8** (R6) `test/boards-query.test.ts`: com uma fixture que cobre todos os domínios, cada widget dos dois `BOARDS_EXEMPLOS` devolve um resultado que não é `indisponivel`, e "Por etiqueta" soma o mesmo total que "Não lidas" quando todas as conversas com não lidas estão na fixture.

## Invariantes
- Nenhum arquivo existente muda. Os dois arquivos novos não importam `zod`, `node:*`, `electron` nem nada de `src/main` ou `src/renderer` (o teste lê o texto e confere).
- Sem `Date.now()`, `Math.random()` ou `new Date()` sem argumento nos arquivos novos.

## Fora de escopo desta tarefa
- Ler as views no renderer e assinar eventos (184), o canal das mensagens (182), desenhar (183).
- Formatar valor para a tela ("há 6 dias", "13:42", R$): é do 183.

## Gates
- `cd ~/Documents/GitHub/meeting-scribe-boards-181 && SMOKE_NO_SANDBOX=1 caffeinate -dimsu pnpm gates`
- Testes novos exigidos: `test/boards-linhas.test.ts` (CA1, CA2), `test/boards-query.test.ts` (CA3 a CA8).
