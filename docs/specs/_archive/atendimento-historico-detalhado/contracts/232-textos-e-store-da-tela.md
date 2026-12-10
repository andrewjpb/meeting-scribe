# Contrato 232 — Textos do atendimento e store da tela

Feature: atendimento-historico-detalhado · Wave: 3 · Depende de: 227, 228
Constituição: `~/CLAUDE.md`, `README.md`. Caminhos relativos a `apps/desktop/`.

## Contexto mínimo

Duas telas vão mostrar atendimentos (`AtendimentoListado`, contrato 227), lidos pelo canal
`'scribe:atendimentos-list'` (contrato 228). Este contrato cria o que as duas compartilham: as
frases, em funções puras, e o carregamento com filtros no store do renderer. Nenhuma tela muda aqui.
Desenho aprovado, para conferir as frases: `docs/specs/atendimento-historico-detalhado/mockups/png/`
(`01`, `02`, `05`).

## Superfície

- Novo: `src/shared/atendimento-texto.ts` (funções puras, sem `Date.now()` nem fuso implícito: a
  hora de agora e o formatador de hora entram por parâmetro).
- `src/renderer/src/features/atendimento/atendimentoStore.ts`: estado e ações novos.
- Testes: novo `test/atendimento-texto.test.ts`; `test/renderer/atendimento-store.test.ts`.

### Funções (nomes exatos)

```ts
rotuloDesfecho(d: AtendimentoDesfecho): string
textoDuracao(ms: number): string
esperaDe(a: AtendimentoListado, agora: number): { ms: number; correndo: boolean } | null
textoEspera(a: AtendimentoListado, agora: number): string | null      // frase do painel
textoMotivo(a: AtendimentoListado, hora: (iso: string) => string): string | null
textoMensagens(n: number): string | null
textoDetalhe(a: AtendimentoListado, hora: (iso: string) => string): string  // coluna Detalhe
partesDosTotais(t: AtendimentosTotais): { valor: string; rotulo: string; alerta?: true }[]
```

## Critérios de aceite

- CA1 `rotuloDesfecho`: `respondeu` → "Respondeu"; `propos` → "Propôs"; `passou` → "Passou para
  você"; `nao-respondeu` → "Não respondeu"; `cancelou` → "Cancelou"; `falhou` → "Falhou".
- CA2 `textoDuracao`: 0 e 400 ms → "1 s"; 42 000 → "42 s"; 59 999 → "59 s"; 60 000 → "1 min";
  3 min 59 s → "3 min"; 60 min → "1 h"; 9 h 12 min → "9 h 12 min"; 24 h → "1 d"; 2 d 3 h 40 min →
  "2 d 3 h". Negativo é tratado como 0.
- CA3 `esperaDe`: com `antigo` → `null`. Com `respondidoEm` → `{ ms: respondidoEm − chegouEm,
  correndo: false }`. Sem `respondidoEm` e com `encerradoEm` → `{ ms: encerradoEm − chegouEm,
  correndo: false }`. Sem os dois → `{ ms: agora − chegouEm, correndo: true }`.
- CA4 `textoEspera`: `null` quando `esperaDe` é `null`; "esperou 42 s" quando não está correndo;
  "esperando há 4 min" quando está.
- CA5 `textoMotivo`, desfecho `nao-respondeu`, por `semResposta` (com `hora` devolvendo "20:35"):
  `dono-respondeu` com `ate` → "você tinha respondido há pouco (pausa até 20:35)", sem `ate` →
  "você tinha respondido há pouco"; `pausada` com `ate` → "conversa pausada até 20:35", sem →
  "conversa pausada"; `desligado` → "atendimento desligado nesta conversa"; `pausa-geral` → "todos
  os atendimentos pausados"; `fora-do-horario` → "fora do horário"; `limite` → "limite de respostas
  atingido"; `antes-de-ligar` → "mensagem chegou antes de o agente ser ligado"; `antiga` →
  "mensagem antiga (o app estava fechado)"; sem `semResposta` → `null`.
- CA6 `textoMotivo`, demais desfechos: `cancelou` com `cortado: 'dono'` → "você escreveu antes de a
  resposta sair"; `'contato'` → "o contato escreveu de novo antes de a resposta sair"; sem →
  "o atendimento foi desligado ou pausado antes de a resposta sair". `propos` com `proposta:
  'enviada'` → "você enviou a proposta"; `'descartada'` → "você descartou a proposta"; sem →
  "esperando você aprovar". `respondeu` com `cortado: 'dono'` → "você escreveu no meio da
  resposta"; `'contato'` → "o contato escreveu no meio da resposta"; sem → `null`. `passou` e
  `falhou` → o `detalhe`, ou `null` se não houver.
- CA7 `textoMensagens`: 1 → `null`; 3 → "3 mensagens".
- CA8 `textoDetalhe`: com `antigo` → "registro de antes da atualização". Senão, o motivo e a
  contagem de mensagens que existirem, nessa ordem, unidos por " · "; sem nenhum → "" (cadeia
  vazia). Exemplos: `respondeu` com 3 mensagens → "3 mensagens"; `nao-respondeu` `desligado` com 2
  mensagens → "atendimento desligado nesta conversa · 2 mensagens".
- CA9 `partesDosTotais`: `{chegaram:10, respondidos:5, naoRespondidos:5, esperaMediaMs:360000}` →
  `[{valor:'10',rotulo:'chegaram'},{valor:'5',rotulo:'respondidos'},{valor:'5',rotulo:'sem
  resposta',alerta:true},{valor:'6 min',rotulo:'de espera média'}]`. Singular: 1 → "chegou",
  "respondido". `naoRespondidos: 0` vem sem `alerta`. `esperaMediaMs: null` omite a última parte.
- CA10 (store): o estado ganha `atendimentos: AtendimentoListado[]`, `atendimentosTotal: number`,
  `totais: AtendimentosTotais | null`, `filtros: { chatId?, agentId?, desfecho?, periodo }` com
  `periodo: '7d'` de início, e as ações `loadAtendimentos()`, `setFiltros(parcial)` e
  `limparFiltros()`. `loadAtendimentos` chama `'scribe:atendimentos-list'` com os filtros atuais e
  grava o resultado; com `{ ok: false }` mantém a lista anterior e guarda o erro do jeito que o
  store já faz para `loadLog`.
- CA11 (store): `setFiltros({ desfecho: 'nao-respondeu' })` junta com os filtros atuais e recarrega;
  passar `undefined` num campo tira esse filtro; `limparFiltros()` volta a `{ periodo: '7d' }` e
  recarrega.
- CA12 (store, corrida): duas chamadas seguidas em que a primeira resposta chega depois da segunda
  deixam no estado o resultado da **segunda**.
- CA13 (store): `setLogChatId(chatId)` (usado pelo "Ver histórico" do painel) continua existindo e
  passa a também definir `filtros.chatId` e recarregar os atendimentos.

## Invariantes

- `format.ts`, `status.ts`, `AtendimentoLog.tsx` e `AtendimentoPanel.tsx` não mudam.
- `loadLog`, `log` e `logChatId` do store continuam funcionando como hoje (as telas atuais ainda os
  usam até os contratos 234 e 235).
- Nenhuma frase traz nome de pessoa, telefone ou texto de mensagem.

## Fora de escopo

- Ícones, cores e componentes (contratos 234 e 235). Recarregar ao vivo por evento (idem).

## Gates

`pnpm --filter @meeting-scribe/desktop typecheck`, `lint`, `test`, `build`, todos verdes. Não rodar
smoke. Não commitar.

## Adendo 1 (10/12/2026, antes da implementação)

As duas telas (contratos 234 e 235, na mesma wave) usam as mesmas três peças visuais. Para não
haver dois contratos criando o mesmo arquivo, elas nascem aqui. Substitui o item "Ícones, cores e
componentes" do fora de escopo.

- Superfície a mais: novo `src/renderer/src/features/atendimento/AtendimentoPartes.tsx` e teste de
  renderização em `test/renderer/`. Fonte do desenho: `mockups/AtendimentosHistorico.html` e os PNGs.
- CA14 `Desfecho({ desfecho })`: ícone lucide em `--text-muted` seguido do `rotuloDesfecho` em peso
  500, com `data-atendimento-desfecho={desfecho}`. Ícone e cor do nome: `respondeu` Send e
  `--title`; `propos` Sparkles e `--title`; `passou` UserRound e `--accent`; `nao-respondeu`
  MessageCircleOff e `--rec`; `falhou` TriangleAlert e `--rec`; `cancelou` Ban e `--text-muted`.
  Sem fundo, sem borda, sem pílula.
- CA15 `Espera({ atendimento, agora, curto? })`: sem espera (`esperaDe` nulo) mostra "—" com
  `data-atendimento-espera="sem"`; encerrada mostra `textoEspera` ("esperou 42 s"), ou só a duração
  ("42 s") com `curto`, e `data-atendimento-espera="encerrada"`; correndo mostra o ícone Hourglass
  e o texto em `--rec` peso 500 ("esperando há 4 min", ou "há 4 min" com `curto` e o texto inteiro
  em `title`), com `data-atendimento-espera="correndo"`.
- CA16 `Totais({ totais })`: uma linha com as `partesDosTotais`, valor em peso 600 com algarismos
  tabulares e rótulo em `--text-muted`; a parte com `alerta` tem o valor em `--rec`;
  `data-atendimento-totais`. Com `totais` nulo não renderiza nada.
- CA17: as três peças só usam tokens de `tokens.css` (o gate de cores e formas passa) e ficam
  legíveis no tema escuro (mesmos tokens).

## Adendo 2 (10/12/2026, na implementação; três pontos em que o contrato divergia do desenho aprovado)

O desenho é o que o Andrew aprovou; onde o contrato dizia outra coisa, o erro era do contrato.

- **CA9, média ausente:** com `esperaMediaMs: null` a última parte **não some**: é
  `{ valor: 'sem dados', rotulo: 'de espera média' }`, como no desenho (função `totals` do HTML).
- **CA15, dica da espera correndo no modo `curto`:** o `title` é o texto inteiro com a inicial
  maiúscula, "Esperando há 4 min", como no desenho. O texto visível continua "há 4 min", e fora do
  modo `curto` continua "esperando há 4 min".
- **CA16, peso do valor:** 700 (`font-bold`), como `.nums b` do desenho, e não 600. O peso 700 é
  permitido pela constituição (`docs/specs/desktop-shell/design.md`).
- **Mantido o contrato:** em `textoDetalhe` o motivo vem antes de "N mensagens" (CA8). Nenhum
  quadro do desenho mostra os dois juntos; na tabela, o motivo na frente deixa a coluna legível.
- **Fixado o que o contrato não dizia:** `loadAtendimentos` não guarda erro (como `loadLog`);
  `setFiltros({ periodo: undefined })` mantém o período; o pedido da lista vai sem `limit`.
