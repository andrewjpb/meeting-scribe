# Contrato 222: espelho do agents.json, reconciliação ao abrir e marcador da recuperação

Feature `passagem-e-volta-de-versao` · Wave 1 · Depende de: — · Spec `../spec.md` (R7, R8; N4, N5, N7) · Plan `../plan.md` (D6, D7, D8, D10). **Você não commita.** Caminhos relativos a `apps/desktop/`.

Constituição: `CLAUDE.md` do usuário e o do projeto. Prevalecem sobre este contrato.

## Pré-condições
- `git merge --ff-only main` feito no worktree.
- Leia `src/main/agents/store.ts` (`load`, `write`, o cache, como recebe `dir`), `src/shared/automations-schema.ts` (`agentSchema`), `src/main/index.ts` (`createAppServices`, a ordem do boot até `iniciarAgentesProntos`, de onde vem a pasta de dados) e, como referência de escrita atômica e de marcador em disco, `src/main/agents/semear.ts`.

## Superfície

### `src/main/agents/store.ts`
- `write` grava também `agents.espelho.json` na mesma pasta, depois do `agents.json`: escrita atômica, modo `0600`, conteúdo `{ version: 1, sha256, gravadoEm, agents }`, com `sha256` igual ao resumo (hex) dos bytes do `agents.json` recém-gravado e `agents` igual à lista gravada. Falha ao gravar o espelho vira log e não faz o salvamento falhar.

### `src/main/recuperacao/agentes.ts` (novo; sem Electron)
- `reconciliarAgentes(dir: string): Promise<{ recuperados: number }>`, que trabalha direto nos arquivos:
  1. `agents.json` ausente: não faz nada.
  2. `agents.json` que não é `{ version: 1, agents: [...] }`: não toca em nenhum arquivo.
  3. Espelho ausente ou inválido: cria o espelho a partir do `agents.json` atual; `recuperados: 0`.
  4. Resumo do arquivo igual ao do espelho: não escreve nada.
  5. Resumo diferente e o arquivo tem ao menos um agente com chave própria `character`, `fromTemplate` ou `tone`: nada volta; o espelho passa a refletir o arquivo.
  6. Resumo diferente e nenhum agente do arquivo tem essas chaves: voltam os agentes do espelho que faltam no arquivo (por `id`), têm ao menos uma dessas chaves e passam em `agentSchema`. Entram no fim da lista; os itens do arquivo ficam como estavam. Grava o `agents.json` de forma atômica (`0600`) e atualiza o espelho. Sem nenhum candidato, só atualiza o espelho.

### `src/main/recuperacao/marcador.ts` (novo; sem Electron)
- Arquivo `recuperacao.json` na pasta de dados, `0600`, escrita atômica: `{ version: 1, avisoAberto: boolean, agentes: number, conversas: number, em: string | null, corruptVistoAte: number }`. Padrão: tudo zerado, `avisoAberto: false`, `em: null`.
- `lerMarcador(dir)`, `registrarRecuperacao(dir, { agentes, conversas })` (com a faixa aberta soma; com a faixa fechada substitui; abre a faixa e grava `em`), `fecharAviso(dir)` (fecha e zera as contagens, mantém `corruptVistoAte`), `marcarCorruptVisto(dir, ms)` (nunca diminui). Arquivo ausente ou inválido vale o padrão, sem lançar.

### `src/main/recuperacao/index.ts` (novo; sem Electron)
- `recuperarAoAbrir({ userData, agentsDir }): Promise<{ agentes: number; conversas: number }>`: chama `reconciliarAgentes`, registra no marcador quando o total é maior que zero e devolve as contagens (`conversas: 0` neste contrato; o 223 liga o atendimento). Nunca lança: qualquer erro vira log e `{ agentes: 0, conversas: 0 }`. Os nomes dos parâmetros podem seguir o que `createAppServices` já usa.

### `src/main/index.ts`
- Chamar `recuperarAoAbrir` depois de `createAppServices` e antes de `iniciarAgentesProntos`, aguardando o fim. Se algum store já tiver lido agentes antes desse ponto, mover a chamada para antes da primeira leitura e dizer no relatório.

### Testes
- `test/recuperacao-agentes.test.ts` e `test/recuperacao-marcador.test.ts` (novos, pasta temporária por `mkdtempSync`); caso novo no teste que já cobre o store de agentes (`test/agentes-personagem-campos.test.ts` ou `test/automations-service.test.ts`).

## Critérios de aceite
- **CA1** Depois de salvar um agente pelo store, `agents.espelho.json` existe com modo `0600`, `sha256` igual ao resumo dos bytes do `agents.json` e `agents` igual à lista do arquivo.
- **CA2** Sem espelho e com `agents.json` válido, `reconciliarAgentes` cria o espelho, devolve `recuperados: 0` e o `agents.json` fica igual byte a byte.
- **CA3** Espelho com A (com `character`) e B (sem campo novo); `agents.json` reescrito só com B. Resultado: `recuperados: 1`, o arquivo tem B e depois A, B igual ao que estava, e o `sha256` do espelho bate com o arquivo novo.
- **CA4** Espelho com A e C (os dois com `character`); `agents.json` só com C. Resultado: `recuperados: 0`, A não volta, o espelho passa a ter só C.
- **CA5** Espelho com B (sem campo novo); `agents.json` sem B e sem agente com campo novo. Resultado: `recuperados: 0`, B não volta.
- **CA6** `agents.json` com JSON quebrado, ou sem `version: 1`: arquivo e espelho ficam iguais byte a byte, `recuperados: 0`.
- **CA7** Resumo igual: nenhum dos dois arquivos é reescrito (mesmo `mtimeMs`).
- **CA8** Agente do espelho que não passa em `agentSchema` é ignorado; agente cujo `id` já existe no arquivo não é alterado.
- **CA9** Marcador: `registrarRecuperacao({ agentes: 2, conversas: 0 })` com a faixa fechada grava `avisoAberto: true, agentes: 2, conversas: 0`; outra chamada com `{ agentes: 1, conversas: 3 }` e a faixa aberta grava `agentes: 3, conversas: 3`; `fecharAviso` grava `avisoAberto: false, agentes: 0, conversas: 0`; `marcarCorruptVisto(5)` depois de `marcarCorruptVisto(9)` mantém 9; arquivo com lixo vale o padrão sem lançar; modo `0600`.
- **CA10** `recuperarAoAbrir` com o cenário do CA3 devolve `{ agentes: 1, conversas: 0 }` e o marcador fica com a faixa aberta; com uma pasta em que a leitura falha, devolve zeros sem lançar.
- **CA11** Com a gravação do espelho falhando (pasta do espelho bloqueada ou dependência simulada), salvar um agente termina com sucesso e o `agents.json` está gravado.
- **CA12** Uma instalação nova (sem `agents.json`) abre como hoje: a semeadura grava o arquivo e o espelho nasce junto; `reconciliarAgentes` antes disso não cria nada.

## Invariantes
- O formato do `agents.json` não muda. Nenhum canal IPC novo, nenhum arquivo do renderer tocado.
- A recuperação nunca apaga nem sobrescreve um agente que está no arquivo (N4). O espelho não guarda nada que o `agents.json` não guarde (N5).
- `iniciarAgentesProntos` e a semeadura se comportam como hoje.

## Fora de escopo
- Atendimento e `.corrupt` (223). Esquemas tolerantes (224). Faixa e canais (225). `src/main/smoke.ts`.

## Gates
- Da raiz do worktree: `pnpm --filter @meeting-scribe/desktop typecheck`, `lint`, `test` e `build`. **Não rode o smoke.**
- Testes exigidos: CA1 a CA12 cobertos pelos arquivos de teste da Superfície (CA12 pode ser coberto no teste de semeadura existente).

## Relatório final
Arquivos alterados; o trecho do `index.ts` com a ordem das chamadas; como a pasta do `agents.json` e a pasta de dados chegam a `recuperarAoAbrir`; resultado de cada gate com a contagem de testes. Não commitar.
