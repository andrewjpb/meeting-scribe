# Contrato 237 — Fontes do Assistente: regras do agente, ritmo, horário, pausa e histórico recente

Feature: assistente-edita-atendimento · Wave: 1 · Depende de: —
Requisitos da spec: R6 e a base do R13. Caminhos relativos a `apps/desktop/`.

## Pré-condições
- main com o histórico de atendimentos da 0.34.0 (`main/whatsapp/atendimento/registro.ts`, `listar` com filtro `chatId`).

## Superfície
- `src/main/chat/sources.ts`: `AtendimentoOverview` e `atendimentoOverview` (~226-249), `atendimentoLines` (~252-276), e
  os comentários "nunca as regras" (~23-27) — reescrever para dizer o que passa a ir.
- `src/main/index.ts`: SÓ a montagem do overview (~1824-1830) e o comentário de ~1824. Nada mais em `index.ts`.
- `test/assistant-atendimento.test.ts`: SÓ o CA13 (~398), que hoje afirma que regras, tom e "nunca" não vão; passa a
  afirmar que vão (cortados pelo teto).
- Teste novo: `test/assistant-fontes-atendimento.test.ts`.

## Critérios de aceite
- CA1. Dado um agente com instruções, tom e "nunca" preenchidos, quando a seção "## Atendimento no WhatsApp" é escrita,
  então a linha do agente traz, além de nome e modelo: `regras: <instruções>`, `tom: <tom>`, `nunca: <nunca>`, cada um
  normalizado para uma linha (quebras de linha viram " / ", espaços repetidos viram um).
- CA2. Tetos por campo: regras 2000 caracteres, "nunca" 1000, tom 300. Passou do teto: corta e termina com "… (cortado)".
  Campo vazio não aparece (nada de `tom: `).
- CA3. Cada conversa atendida passa a trazer também: o ritmo como faixa curta (reaproveitar `ritmoEfetivo` e
  `ritmoFaixaCurta` de `src/shared/whatsapp-ritmo`, ex. "responde em 2 a 5 min"), o horário de atendimento quando houver
  (ex. "atende das 08:00 às 18:00"), e a pausa por resposta: `pausa N min quando você responde` ou
  `não pausa quando você responde` (com 0).
- CA4. Cada conversa atendida traz os últimos 5 atendimentos dos últimos 7 dias, do mais novo para o mais velho, uma linha
  cada: `- <dd/mm HH:MM> · <desfecho> · <motivo ou detalhe> · <espera>`, usando as frases prontas de
  `src/shared/atendimento-texto.ts` (`textoMotivo`, `textoDetalhe` e as de desfecho/espera). Sem tema e sem texto de
  mensagem. Sem atendimento no período: a linha `- nenhum atendimento nos últimos 7 dias`.
- CA5. O registro é lido pelo `listar` do registro já criado em `index.ts` (~1653); se a leitura falhar, a seção sai sem
  o histórico daquela conversa e sem erro (o Assistente responde normalmente).
- CA6. Com o app bloqueado, o comportamento das fontes não muda em relação a hoje (o que hoje não vai, continua não indo).
- CA7. O CA13 de `test/assistant-atendimento.test.ts` passa a afirmar a presença de regras/tom/nunca e o corte; o resto
  do arquivo não muda.
- CA8. Testes novos em `test/assistant-fontes-atendimento.test.ts` cobrindo CA1–CA5 (normalização, cada teto, campo vazio,
  ritmo, horário, pausa 0 e 60, histórico com 0, 3 e 8 itens — só 5 aparecem —, item de 8 dias atrás fora, falha do
  registro).

## Invariantes
- O formato das linhas que já existem (nome, modelo, conversa, id, agente, modo, ligado, apresenta-se, pausado até) não
  muda de ordem nem de texto.
- Nenhum outro arquivo de fontes, nem `claude-cli/chat.ts`, muda.

## Fora de escopo
- O prompt (contrato 241). Cartões (238, 239). Envio (240). Smoke (242).

## Gates
`pnpm --filter @meeting-scribe/desktop typecheck`, `lint`, `test`, `build`, todos verdes. Não rodar smoke. Não commitar.

## Adendo 1 (16/12/2026, durante a implementação)

- A superfície inclui também o CA22 de `test/assistant-atendimento.test.ts` (~656, do contrato 192), que afirmava que
  regras, tom e "nunca" não iam para o `AUTOMACOES.md`. Ele contradiz o CA1 deste contrato (R6 da spec aprovada) e passa
  a afirmar a presença. Nada mais nesse arquivo além do CA13 e do CA22.
- Decisões do implementador aceitas: histórico recuado dentro da conversa (`  - …`), com uma frase acima da lista só
  quando algum histórico foi lido; dias da semana entre parênteses no horário quando não são todos; "últimos 7 dias" =
  o período `'7d'` do próprio `listar` (igual ao filtro da tela); o 4º parâmetro de `atendimentoOverview` é opcional.
