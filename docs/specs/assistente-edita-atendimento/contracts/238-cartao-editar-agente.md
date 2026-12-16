# Contrato 238 — Cartão "Editar agente de atendimento" (main e tela)

Feature: assistente-edita-atendimento · Wave: 1 · Depende de: —
Requisitos da spec: R1–R5. Desenho aprovado: `docs/specs/assistente-edita-atendimento/mockups/AssistenteEditaAtendimento.html`,
quadros 01, 01e, 02 e 03 (textos, ordem dos campos, estados). Caminhos relativos a `apps/desktop/`.

## Pré-condições
- Desenho aprovado pelo Andrew em 16/12/2026 (commit 01face9).

## Superfície
- `src/shared/assistant.ts`: tipo novo `ChatActionAtendimentoEditar` (`kind: 'atendimento-agente-editar'`), inclusão em
  `CHAT_ACTION_KINDS` (~144-176) e em `ATENDIMENTO_ACTION_KINDS` (~812), forma do pedido do clique (~899-921) e textos de
  resultado/aviso (~1049-1075).
- `src/main/chat/actions.ts`: schema do bloco (junto dos de atendimento, ~460-492), proposta (switch ~1715-1723; molde
  `resolveAtendimento` ~1385-1412 e `nadaMuda` ~1312), execução no clique (`chatActions.atendimento` ~3054-3140;
  `atendimentoErrorText` ~2242-2262), linha do histórico (~1887-1896). A regra "no máximo um cartão de atendimento por
  resposta" (~1771) passa a contar o novo tipo.
- `src/main/chat/store.ts`: schema persistido do tipo novo (~641-705).
- Renderer (`src/renderer/src/features/chat/`): o cartão novo em `AtendimentoCards.tsx`; formulário/pedido em
  `atendimentoCard.ts`; o repasse dos campos em `chatStore.ts` (~633-653); em `ActionCards.tsx` SÓ a linha de despacho
  (~2827-2829).
- Testes novos: `test/assistant-atendimento-editar.test.ts` (main) e `test/renderer/chat-atendimento-editar.test.tsx`.
- NÃO tocar: `src/main/index.ts`, `src/main/chat/sources.ts`, `src/main/claude-cli/chat.ts`,
  `test/assistant-atendimento.test.ts`.

## O bloco (o que o modelo escreve)
`{"tipo":"atendimento-agente-editar","agente":"<nome atual>", ...campos que mudam}`, com as MESMAS chaves dos campos do
bloco `atendimento-agente-criar` para nome, regras/instruções, tom, "nunca" e modelo, todas opcionais. Chave desconhecida
ou campo fora do limite do schema do agente (`shared/atendimento-schema.ts:48-67`, `shared/atendimento.ts:13-16`): bloco
inválido, como os outros cartões.

## Critérios de aceite
- CA1. Dado o agente "Recados" gravado e um bloco que muda só as regras, a proposta traz `agente {id, name}`, `antes`
  (os cinco campos gravados), `depois` (antes com as regras novas), `vale` = número de vínculos com aquele `agentId` e
  `enabled: true`, `error: null`.
- CA2. O agente é achado pelo nome com a mesma chave de comparação de `atendimentoNameKey` (~1220). Nome que não existe:
  `error` = "O agente citado não existe. Confira o nome em Automações › Atendimento." e `depois` = `antes`.
- CA3. Nome novo igual (pela mesma chave) ao de OUTRO agente: `error` = "Já existe um agente com esse nome.".
- CA4. `depois` igual a `antes` em todos os campos: `error` = "Nada muda: o agente já está assim.".
- CA5. Clique em "Salvar alterações": o main relê o agente pelo id, valida o pedido (os cinco campos do "depois",
  possivelmente editados no cartão) com o schema, e grava com `saveAgent` com `id`, preservando `character` e
  `fromTemplate` gravados. Resultado: "Agente de atendimento atualizado". O vínculo das conversas não muda.
- CA6. No clique: agente apagado nesse meio-tempo → texto de `not-found` de `atendimentoErrorText`; nome tomado →
  `name-taken`; pedido igual ao gravado → "Nada muda: o agente já está assim." sem gravar.
- CA7. Com o app bloqueado, o clique é recusado como os outros cartões de atendimento (mesmo caminho de
  `checarPedidoAtendimento`).
- CA8. Tela, conforme o mockup: título "Editar agente de atendimento · <nome>"; para regras e "Nunca diga ou prometa" que
  mudam, "Antes:" esmaecido e "Depois:" um sobre o outro; nome que muda em uma linha "antes → depois" (ícone `ArrowRight`,
  como `lembrete-editar`, `ActionCards.tsx:1279-1297`); campo que não muda mostra só o valor; linha "Vale em N conversas,
  a partir da próxima mensagem." (N=1: "Vale em 1 conversa, a partir da próxima mensagem."; N=0: "Não está ligado em
  nenhuma conversa.") ; botões "Salvar alterações", "Editar", "Descartar".
- CA9. "Editar" abre os campos do "depois" para edição (quadro 02); salvar envia o que está nos campos. Com `error`,
  "Salvar alterações" desabilitado e o aviso no lugar da linha "Vale em…" (quadro 03).
- CA10. Depois do clique, o cartão mostra o estado salvo do quadro 03 e o cartão gravado continua legível depois de
  reabrir a conversa (schema persistido).
- CA11. Rótulos dos campos iguais aos do cartão de criar ("Regras", "Tom", "Nunca diga ou prometa", "Modelo", "Nome").
- CA12. Testes novos cobrindo CA1–CA7 no main e CA8–CA10 na tela, com atributos `data-*` próprios no cartão (ex.
  `data-atendimento-editar`, `data-atendimento-editar-campo="regras|tom|nunca|modelo|nome"`,
  `data-atendimento-editar-vale`) para o smoke do contrato 242.

## Invariantes
- `atendimento-agente-criar` e `atendimento-conversa` se comportam exatamente como hoje (os testes que já existem passam
  sem mudança).
- Nenhuma cor literal; só tokens. Nenhum componente visual novo além do cartão.

## Fora de escopo
- O prompt que ensina o modelo a escrever o bloco (241). Fontes (237). Retomar/pausa (239). Envio (240). Smoke (242).
- Apagar agente; editar horário, ritmo, limite ou personagem pelo cartão.

## Gates
`pnpm --filter @meeting-scribe/desktop typecheck`, `lint`, `test`, `build`, todos verdes. Não rodar smoke. Não commitar.
