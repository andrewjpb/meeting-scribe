# Contrato 223: recuperação do atendimento a partir do .corrupt

Feature `passagem-e-volta-de-versao` · Wave 2 · Depende de: 222 na main · Spec `../spec.md` (R6; N4, N5) · Plan `../plan.md` (D7, D9, D10). **Você não commita.** Caminhos relativos a `apps/desktop/`.

Constituição: `CLAUDE.md` do usuário e o do projeto. Prevalecem sobre este contrato.

## Pré-condições
- `git merge --ff-only main` feito, com o 222 na main (`src/main/recuperacao/` existe).
- Leia `src/main/recuperacao/index.ts` e `marcador.ts`, `src/main/whatsapp/atendimento/store.ts` (`load`, o rename para `.corrupt-<ms>`, `write`, de onde vem a pasta `whatsapp/`) e `src/shared/atendimento-schema.ts` (`atendimentoFileSchema`: só importe, não altere este arquivo).

## Superfície

### `src/main/recuperacao/atendimento.ts` (novo; sem Electron)
- `recuperarAtendimento({ dir, userData }): Promise<{ agentes: number; conversas: number }>`, com `dir` igual à pasta `whatsapp/` e `userData` à pasta do marcador:
  1. Lista em `dir` os arquivos `atendimento.json.corrupt-<dígitos>` com carimbo maior que `corruptVistoAte`. Sem nenhum: zeros.
  2. Se `atendimento.json` existe e não passa em `atendimentoFileSchema` (ou não é JSON): não toca em nada e **não** marca carimbo; zeros.
  3. Do carimbo mais novo para o mais velho, usa o primeiro arquivo que é JSON e passa em `atendimentoFileSchema`. Sem nenhum válido: marca o maior carimbo visto e devolve zeros.
  4. Base: o `atendimento.json` atual; se ele não existe, a base é o conteúdo recuperado sem agentes e sem vínculos (os demais campos de topo vêm do recuperado).
  5. Acrescenta à base os agentes do recuperado cujo `id` falta. Acrescenta os vínculos do recuperado cujo `chatId` falta e cujo `agentId` existe no resultado, com `enabled: false` e `pausedUntil: null`. Agentes e vínculos que já estão na base não mudam.
  6. Se acrescentou algo: grava `atendimento.json` de forma atômica (`0600`) e renomeia o arquivo usado para `atendimento.json.recuperado-<ms de agora>`. Se não acrescentou nada, não grava nem renomeia.
  7. Marca `corruptVistoAte` com o maior carimbo visto e devolve `{ agentes, conversas }` (conversas = vínculos acrescentados).

### `src/main/recuperacao/index.ts`
- `recuperarAoAbrir` passa a chamar também `recuperarAtendimento`, soma as contagens e registra no marcador uma vez. Erro num dos dois não impede o outro. A pasta `whatsapp/` chega do mesmo jeito que o store do atendimento a recebe; ajuste a chamada em `src/main/index.ts` só se faltar esse parâmetro.

### Testes
- `test/recuperacao-atendimento.test.ts` (novo, pasta temporária).

## Critérios de aceite
- **CA1** Dado `atendimento.json` com o agente N e um `.corrupt-200` válido com os agentes A e N' (mesmo `id` de N, outro nome) e vínculos de X→A (ligado, com pausa) e Y→N, quando roda, então: o arquivo tem N como estava e A acrescentado; X→A entrou com `enabled: false` e `pausedUntil: null`; Y→N entrou desligado; retorno `{ agentes: 1, conversas: 2 }`; existe `atendimento.json.recuperado-<ms>` e não existe mais `.corrupt-200`; `corruptVistoAte` é 200.
- **CA2** Dado um vínculo de X já presente no arquivo atual (ligado a N) e outro de X no recuperado, o do arquivo atual fica igual e não é contado.
- **CA3** Vínculo do recuperado que aponta para um agente ausente do recuperado e do atual não entra.
- **CA4** Dois arquivos, `.corrupt-100` (válido) e `.corrupt-300` (lixo): usa o 100, que é renomeado; o 300 fica; `corruptVistoAte` é 300.
- **CA5** Dois válidos, `.corrupt-100` e `.corrupt-300`: usa só o 300; o 100 fica no lugar e não é usado numa segunda chamada (carimbo já visto): a segunda chamada devolve zeros e não escreve nada.
- **CA6** `atendimento.json` ausente e `.corrupt-200` válido: o arquivo é criado com os agentes do recuperado e os vínculos desligados e sem pausa.
- **CA7** `atendimento.json` presente e inválido: nenhum arquivo muda e `corruptVistoAte` não muda.
- **CA8** `.corrupt-200` válido que não traz nada que falte: nada é gravado nem renomeado; `corruptVistoAte` vira 200; retorno zeros.
- **CA9** O arquivo gravado tem modo `0600` e passa em `atendimentoFileSchema`; o store do atendimento o lê sem criar `.corrupt-*`.
- **CA10** `recuperarAoAbrir` com agentes recuperados pelo 222 (1) e o cenário do CA1 devolve `{ agentes: 2, conversas: 2 }` e o marcador abre com essas contagens. Com `recuperarAtendimento` lançando, o retorno ainda traz os agentes do 222.

## Invariantes
- `src/main/whatsapp/atendimento/store.ts` e `src/shared/atendimento-schema.ts` não são alterados. O que o 222 entregou em `agentes.ts` e `marcador.ts` não muda de comportamento.
- Nenhum vínculo recuperado volta ligado. Nada do arquivo atual é apagado ou sobrescrito (N4).
- Arquivos `.corrupt-*` que não foram usados continuam na pasta com o mesmo nome.

## Fora de escopo
- Faixa e canais (225). Smoke (226). Leitura tolerante (224, em paralelo: não toque nos esquemas).

## Gates
- Da raiz do worktree: `pnpm --filter @meeting-scribe/desktop typecheck`, `lint`, `test` e `build`. **Não rode o smoke.**
- Testes exigidos: CA1 a CA10 em `test/recuperacao-atendimento.test.ts` (CA10 pode ficar junto dos testes de `recuperarAoAbrir`).

## Relatório final
Arquivos alterados; como a pasta `whatsapp/` chega à função; resultado de cada gate com a contagem de testes. Não commitar.
