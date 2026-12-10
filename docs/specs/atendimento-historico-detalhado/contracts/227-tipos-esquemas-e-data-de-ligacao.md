# Contrato 227 — Tipos, esquemas e data de ligação do vínculo

Feature: atendimento-historico-detalhado · Wave: 1 · Depende de: —
Constituição: `~/CLAUDE.md`, `README.md`. Caminhos relativos a `apps/desktop/`.

## Contexto mínimo

O app vai passar a registrar cada "atendimento" (uma sequência de mensagens de um contato do
WhatsApp numa conversa com agente) num arquivo próprio. Este contrato cria só a base: os tipos, os
esquemas e a data em que o vínculo foi ligado. Nenhuma tela, nenhum canal, nenhuma gravação de
atendimento ainda.

## Pré-condições

- Base: `main` em `9788c0f`. `pnpm install` feito no worktree.

## Superfície

- `src/shared/atendimento.ts`: tipos e constantes novos; `ligadoEm?` em `AtendimentoBinding`;
  `tema?` em `AtendimentoDecision` (nas variantes `responder` e `passar`); `aguardando?` em
  `AtendimentoRuntimeEntry`.
- `src/shared/atendimento-schema.ts`: esquemas novos; `ligadoEm` no `atendimentoBindingSchema`;
  `atendimentoVinculoConhecido` passa a entregar `ligadoEm`.
- `src/main/whatsapp/atendimento/store.ts`: `saveBinding` grava `ligadoEm`.
- Testes: `test/atendimento-store.test.ts`, `test/leitura-tolerante-entrada.test.ts`,
  `test/recuperacao-atendimento.test.ts`, e um arquivo novo `test/atendimento-registro-schema.test.ts`.

### Tipos e constantes (nomes exatos)

```ts
export const ATENDIMENTOS_FILE = 'atendimentos.jsonl'
export const ATENDIMENTOS_MAX = 5000
export const ATENDIMENTOS_LIST_DEFAULT = 200
export const ATENDIMENTOS_LIST_MAX = 1000
export const ATENDIMENTO_TEMA_MAX = 60
export const ATENDIMENTO_DESFECHOS =
  ['respondeu', 'propos', 'passou', 'nao-respondeu', 'cancelou', 'falhou'] as const
export const ATENDIMENTO_SEM_RESPOSTA =
  ['dono-respondeu', 'pausada', 'desligado', 'pausa-geral', 'fora-do-horario', 'limite',
   'antes-de-ligar', 'antiga'] as const
export const ATENDIMENTOS_PERIODOS = ['hoje', '7d', '30d', 'tudo'] as const

export interface Atendimento {
  id: string                 // id da primeira mensagem do contato na sequência
  chatId: string
  agentId: string
  desfecho: AtendimentoDesfecho
  chegouEm: string           // ISO: hora da primeira mensagem do contato
  mensagens: number          // inteiro >= 1
  registradoEm: string       // ISO: hora em que esta linha foi gravada
  respondidoEm?: string      // ISO: saída da primeira parte da resposta
  encerradoEm?: string       // ISO: primeira mensagem que saiu na conversa depois de um "não respondeu"
  semResposta?: AtendimentoSemResposta   // só com desfecho 'nao-respondeu'
  ate?: string               // ISO: fim da pausa, para 'dono-respondeu' e 'pausada'
  limite?: AtendimentoMotivo // o enum que já existe, para 'limite' e 'fora-do-horario'
  tema?: string              // até ATENDIMENTO_TEMA_MAX
  detalhe?: string           // até ATENDIMENTO_REASON_MAX, uma linha
  proposta?: 'enviada' | 'descartada'    // só com desfecho 'propos'
  cortado?: 'dono' | 'contato'           // só com desfecho 'respondeu'
}
export type AtendimentoListado = Atendimento & { antigo?: true; abrirEm?: string }
export interface AtendimentosListRequest {
  chatId?: string; agentId?: string; desfecho?: AtendimentoDesfecho
  periodo?: AtendimentosPeriodo; limit?: number
}
export interface AtendimentosTotais {
  chegaram: number; respondidos: number; naoRespondidos: number; esperaMediaMs: number | null
}
export type AtendimentosListResult =
  | { ok: true; atendimentos: AtendimentoListado[]; total: number; totais: AtendimentosTotais }
  | AtendimentoFailure
```

`AtendimentoRuntimeEntry` ganha `aguardando?: { desde: string; mensagens: number }`.

### Esquemas (nomes exatos)

- `atendimentoRegistroSchema`: forma de disco do `Atendimento`. Aceita e preserva chave
  desconhecida (`.passthrough()`), como o `atendimentoBindingSchema`.
- `atendimentoConhecido(registro): Atendimento`: devolve só as chaves conhecidas.
- `atendimentosListRequestSchema`: estrito, opcional, `limit` de 1 a `ATENDIMENTOS_LIST_MAX`.

## Critérios de aceite

- CA1: Dado um estado sem vínculo para a conversa `c1`, quando `saveBinding({ chatId: 'c1', agentId,
  enabled: true })` roda com o relógio em T1, então o vínculo gravado tem `ligadoEm` igual ao
  `updatedAt` (T1).
- CA2: Dado o vínculo do CA1, quando `saveBinding` roda de novo em T2 com `enabled: true` e outro
  campo mudado, então `ligadoEm` continua T1 e `updatedAt` é T2.
- CA3: Dado o vínculo do CA1, quando é salvo com `enabled: false` em T2 e de novo com
  `enabled: true` em T3, então depois do primeiro `ligadoEm` é T1 e depois do segundo é T3.
- CA4: Dado um vínculo ligado, quando `deleteAgent` o desliga ou `setPausedUntil` o pausa, então
  `ligadoEm` não muda.
- CA5: Dado um pedido `saveBinding` com a chave `ligadoEm`, então o resultado é a recusa de pedido
  inválido que já existe para chave extra, e nada é gravado.
- CA6: Dado um `atendimento.json` em disco com um vínculo ligado **sem** `ligadoEm`, quando o store
  lê, então o vínculo é entregue sem o campo (não é inventada data) e o arquivo não é regravado só
  por isso. Salvar esse vínculo de novo com `enabled: true` mantém `ligadoEm` ausente.
- CA7: `atendimentoVinculoConhecido` devolve `ligadoEm` quando presente e continua tirando chave
  desconhecida.
- CA8: Dado um `atendimento.json` descartado por versão anterior com vínculo que tem `ligadoEm`,
  quando `recuperarAtendimento` o devolve, então o vínculo volta desligado e com o mesmo `ligadoEm`.
- CA9: `atendimentoRegistroSchema` aceita um registro mínimo (`id`, `chatId`, `agentId`,
  `desfecho`, `chegouEm`, `mensagens`, `registradoEm`) e um completo; preserva uma chave
  desconhecida no resultado do parse; `atendimentoConhecido` a remove.
- CA10: `atendimentoRegistroSchema` recusa: `mensagens` 0 ou fracionário; `tema` com 61 caracteres;
  `desfecho` fora da lista; `semResposta` fora da lista; `chegouEm` que não é data ISO; `id` vazio.
- CA11: `atendimentosListRequestSchema` aceita `undefined` e `{}`; recusa chave extra, `limit` 0 e
  `limit` 1001, `periodo` fora da lista.

## Invariantes

- `atendimentoBindingInputSchema` continua estrito e sem `ligadoEm`; `atendimentoBindingInputDe`
  não copia `ligadoEm`.
- `atendimentoLogEntrySchema`, `AtendimentoLogEntry` e `ATENDIMENTO_LOG_*` não mudam.
- `ATENDIMENTO_VERSION` não muda.
- Nenhum teste existente muda de asserção, a não ser para acrescentar `ligadoEm` onde o teste
  compara o vínculo inteiro.

## Fora de escopo

- Gravar ou ler `atendimentos.jsonl`; canal IPC; `reply.ts`; `service.ts`; qualquer tela.

## Gates

`pnpm --filter @meeting-scribe/desktop typecheck`, `lint`, `test`, `build`, todos verdes. Não rodar
smoke. Não commitar.

## Adendo 1 (10/12/2026, depois do gate da wave 1)

Erro do contrato: a superfície não listava `src/main/smoke.ts`. O grupo `assistenteAtendimento` do
smoke compara o vínculo antes e depois de ligar pelo Assistente com a função `semHora`, que tirava
só `updatedAt`. Com `ligadoEm` nascendo ao ligar, a verificação `conversaLigar` acusou
`opcoesMantidas: false`. Correção aceita, feita pela coordenação depois da revisão cega (duas
linhas): `semHora` passa a tirar também `ligadoEm`. Nenhum comportamento do app muda.
