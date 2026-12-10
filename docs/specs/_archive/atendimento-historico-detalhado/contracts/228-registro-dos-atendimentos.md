# Contrato 228 — Registro dos atendimentos: arquivo, lista, totais e canal

Feature: atendimento-historico-detalhado · Wave: 2 · Depende de: 227
Constituição: `~/CLAUDE.md`, `README.md`. Caminhos relativos a `apps/desktop/`.

## Contexto mínimo

Cada atendimento do WhatsApp (tipo `Atendimento`, contrato 227) é guardado em
`userData/whatsapp/atendimentos.jsonl`. O arquivo só cresce por acréscimo: uma linha nova com o
mesmo `id` substitui a anterior na leitura. Este contrato cria o módulo que grava, lê, lista e soma,
e o canal que entrega a lista à tela. Ninguém grava atendimento ainda (isso é o contrato 231): com o
arquivo vazio, a lista mostra só as linhas antigas do `atendimento-log.jsonl` convertidas.

O molde é `src/main/whatsapp/atendimento/log.ts` (fila serial, `0o600`, compactação por temporário
+ `rename`). O log antigo não muda.

## Superfície

- Novo: `src/main/whatsapp/atendimento/registro.ts`, com
  `createAtendimentosRegistro({ dir, antigas, now? })`, onde `antigas: () => Promise<readonly
  AtendimentoLogEntry[]>` lê o log antigo e `now` é o relógio (`Date.now` por padrão). Devolve:
  - `gravar(atendimento: Atendimento): Promise<boolean>`
  - `obter(id: string): Promise<Atendimento | null>`
  - `abertos(chatId: string): Promise<Atendimento[]>` (desfecho `nao-respondeu` sem `encerradoEm`)
  - `listar(request?: AtendimentosListRequest): Promise<{ atendimentos: AtendimentoListado[]; total: number; totais: AtendimentosTotais }>`
- `src/shared/ipc.ts`: canal `'scribe:atendimentos-list'` (`request: AtendimentosListRequest |
  undefined`, `response: AtendimentosListResult`), na lista de canais permitidos e em `WHEN_LOCKED`
  como `'refused'`.
- `src/main/index.ts`: criar o registro ao lado do `atendimentoLog`, com `antigas` ligado a
  `atendimentoLog.read()`, e o handler do canal (valida com `atendimentosListRequestSchema`; pedido
  inválido devolve a `AtendimentoFailure` de pedido inválido que os outros canais usam).
- `src/preload/*` se o canal precisar ser exposto lá.
- Testes: novo `test/atendimento-registro.test.ts`; `test/lock-ipc.test.ts` (contagem).

## Critérios de aceite

- CA1: Dado o diretório vazio, quando `gravar(a)` roda com um atendimento válido, então devolve
  `true`, o arquivo `atendimentos.jsonl` existe com modo `0600` e uma linha JSON.
- CA2: Dado um atendimento inválido pelo `atendimentoRegistroSchema` (ex.: `mensagens: 0`), então
  `gravar` devolve `false` e o arquivo não muda.
- CA3: Dado `gravar(a)` e depois `gravar({ ...a, mensagens: 3, encerradoEm })` com o mesmo `id`,
  então `obter(a.id)` devolve a segunda versão e `listar()` traz um só atendimento com esse `id`.
- CA4: Dado o arquivo com uma linha que não é JSON e uma linha que falha no esquema, então a
  leitura ignora as duas e devolve as demais.
- CA5: Dado o arquivo com uma linha cujo registro tem uma chave desconhecida `futuro: 1`, então
  `obter` e `listar` devolvem o atendimento **sem** `futuro`, e depois de uma compactação a linha no
  disco ainda tem `futuro: 1`.
- CA6: Dado 5.101 linhas de 5.101 `id` diferentes, quando a 5.102ª é gravada, então o arquivo é
  compactado para os 5.000 atendimentos de `chegouEm` mais recente, uma linha por `id`, e continua
  `0600`. Dado 5.200 linhas de 100 `id` (atualizações), a compactação deixa 100 linhas, as últimas.
- CA7: `listar()` devolve do mais novo para o mais velho por `chegouEm`, no máximo
  `ATENDIMENTOS_LIST_DEFAULT`; com `limit: 5`, cinco; `total` é a quantidade que casa com o filtro,
  antes do corte.
- CA8: Filtros: `chatId`, `agentId` e `desfecho` combinam por "e". `periodo: 'hoje'` traz só
  `chegouEm` a partir da meia-noite local de hoje; `'7d'` a partir da meia-noite local de 6 dias
  atrás; `'30d'` de 29 dias atrás; `'tudo'` ou ausente, sem corte. Teste com `now` injetado e um
  atendimento de 23:59 de ontem, que fica fora de `'hoje'` e dentro de `'7d'`.
- CA9: Totais calculados sobre **todos** os atendimentos do filtro, não sobre a página (teste com
  300 atendimentos e `limit: 10`: `totais.chegaram === 300`). `respondidos` = desfecho `respondeu`
  mais `propos` com `proposta: 'enviada'`; `naoRespondidos` = desfecho `nao-respondeu`;
  `esperaMediaMs` = média de `respondidoEm − chegouEm` dos que têm `respondidoEm`, arredondada, ou
  `null` se nenhum tem.
- CA10: `abertos('c1')` devolve só os `nao-respondeu` de `c1` sem `encerradoEm`, na versão mais
  recente de cada `id`.
- CA11 (linhas antigas): Dado o arquivo de atendimentos vazio e o log antigo com `sent`, `sent-part`,
  `drafted`, `draft-sent`, `handed-off` (com `reason`), `failed`, `cancelled`, `paused`, `resumed`,
  `rate-limited` (motivo `dia`) e `out-of-hours` (motivo `silencio`), então `listar()` devolve seis
  atendimentos com `antigo: true`: `respondeu`, `propos`, `passou` (com `detalhe` = `reason`),
  `falhou`, `cancelou` e dois `nao-respondeu` (`semResposta: 'limite'` com `limite: 'dia'`;
  `semResposta: 'fora-do-horario'` com `limite: 'silencio'`); `out-of-hours` sem motivo vira
  `fora-do-horario` sem `limite`. Cada um tem `chegouEm` = `at` da linha, `mensagens: 1`, sem
  `respondidoEm`, sem `tema`, `id` estável e único derivado da linha, e `abrirEm` = `messageId`
  quando a linha tem. `paused`, `resumed`, `draft-sent`, `draft-discarded` e `sent-part` não viram
  atendimento.
- CA12: Dado o arquivo de atendimentos com registros a partir de T e o log antigo com linhas antes
  e depois de T, então só as linhas antigas com `at` anterior ao menor `registradoEm` do arquivo
  entram na lista. As antigas entram nos filtros e nos totais como as demais (sem contar em
  `esperaMediaMs`).
- CA13: Atendimento novo listado tem `abrirEm` igual ao próprio `id` e não tem `antigo`.
- CA14: Dado o app bloqueado, quando o renderer chama `'scribe:atendimentos-list'`, então a chamada
  é recusada como os outros canais do atendimento; `test/lock-ipc.test.ts` passa a esperar 289
  canais recusados.
- CA15: Dado um pedido com chave extra pelo canal, então a resposta é `{ ok: false, ... }` de pedido
  inválido e nada é lido do disco.
- CA16: Duas chamadas `gravar` disparadas sem `await` entre elas resultam em duas linhas íntegras
  (fila serial), na ordem das chamadas.

## Invariantes

- `log.ts`, o arquivo `atendimento-log.jsonl` e o canal `'scribe:atendimento-log-list'` não mudam.
- Nenhum texto de mensagem é gravado ou devolvido: o módulo só lida com os campos do tipo.
- O módulo não importa nada de `service.ts`.

## Fora de escopo

- Chamar `gravar` a partir do serviço (contrato 231); textos para a tela (232); telas (233, 234).

## Gates

`pnpm --filter @meeting-scribe/desktop typecheck`, `lint`, `test`, `build`, todos verdes. Não rodar
smoke. Não commitar.

## Adendo 1 (10/12/2026, antes da implementação)

Substitui o que conflitar acima.

- **`abertos(chatId)`** devolve todo atendimento da conversa **sem `respondidoEm` e sem
  `encerradoEm`**, de qualquer desfecho (não respondeu, passou, falhou, cancelou, proposta sem
  decisão), na versão mais recente de cada `id`. O CA10 passa a ser: dado em `c1` um
  `nao-respondeu` aberto, um `passou` aberto, um `propos` sem `proposta`, um `nao-respondeu` com
  `encerradoEm` e um `respondeu`, então `abertos('c1')` devolve os três primeiros e só eles.
- **Totais (CA9):** `respondidos` = desfecho `respondeu` mais `propos` com `proposta: 'enviada'`
  (a resposta chegou ao contato). `naoRespondidos` = `chegaram − respondidos`, de modo que a soma
  sempre fecha. `esperaMediaMs` continua sendo só dos que têm `respondidoEm`.
- **`cortado`** pode aparecer também em atendimento `cancelou` (quem interrompeu antes de a
  resposta sair); o módulo não valida combinações de campos, só o esquema do contrato 227.
- **CA11, linhas antigas:** a linha `sent` antiga vira `respondeu` **com** `respondidoEm` = `at` da
  linha e sem contar em `esperaMediaMs` (não há hora de chegada confiável: `chegouEm` = `at`, espera
  zero não entra na média). Para isso a média ignora atendimentos `antigo`.

## Adendo 2 (10/12/2026, errata achada na implementação)

- **CA11:** onde se lê "devolve seis atendimentos", leia-se **sete**. A lista do próprio critério
  tem sete (respondeu, propos, passou, falhou, cancelou e dois `nao-respondeu`) e é ela que vale.
- **CA11, o que o contrato não fixava e fica assim:** `registradoEm` da linha antiga = `at` da
  linha; `drafted` antigo vira `propos` sem `proposta`; `detalhe` só no `handed-off`.

## Adendo 3 (10/12/2026, depois da revisão cega; devolução única)

A revisão aceitou os 16 critérios e apontou um defeito que a letra do CA12 permitia. O log antigo
continua sendo gravado pelo serviço nesta versão, então o defeito é real.

- **CA12, corte persistente (substitui "menor `registradoEm` do arquivo"):** o corte que esconde as
  linhas do log antigo não pode andar para frente quando a compactação apaga versões superadas ou
  descarta atendimentos velhos; se andar, o `sent` antigo de uma resposta reaparece ao lado do
  `respondeu` novo da mesma resposta. Regra:
  - Toda compactação grava, como **primeira linha** do arquivo novo, a marca
    `{"inicio":"<ISO>"}` com o corte que valia antes de compactar (a marca que já existia, ou, sem
    marca, o menor `registradoEm` entre todas as linhas válidas lidas antes de descartar qualquer
    uma).
  - Na leitura, linha cujo JSON é um objeto com `inicio` (texto de data ISO válida) e sem `id` é a
    marca: não é atendimento, não conta para os `ATENDIMENTOS_MAX` e é preservada pela compactação
    seguinte. Havendo mais de uma, vale a menor.
  - Corte = a marca, se existir; senão o menor `registradoEm` das linhas válidas; arquivo sem
    nenhum dos dois, sem corte (todas as linhas antigas aparecem), como hoje.
- **CA17 (novo):** Dado o log antigo com um `sent` em T1 e outro em T−1, e o registro com o
  atendimento A gravado em T0 (T−1 < T0 < T1) e regravado em T2 (> T1), quando gravações bastantes
  forçam a compactação, então: a primeira linha do arquivo é a marca com T0; `listar()` continua
  sem a linha antiga de T1 e continua com a de T−1 (`antigo: true`); uma segunda compactação mantém
  a marca em T0.
- **CA18 (novo):** se `antigas()` rejeitar, `listar` devolve só os atendimentos do registro, com os
  totais deles, sem rejeitar. Um log antigo ilegível não pode apagar o histórico novo.
- **CA16, teste mais forte:** 50 `gravar` disparados juntos (`Promise.all`) com ids distintos
  resultam em 50 atendimentos legíveis; e, com o arquivo a uma linha do limite da compactação, 20
  `gravar` juntos não perdem nenhum dos 20 nem deixam linha inválida.
