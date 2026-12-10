---
status: aprovado com a spec
feature: passagem-e-volta-de-versao
tipo: plan
data: 2026-12-10
semana: 2026-W50
base: main 2e8eb09 (0.32.0 publicada)
versao_prevista: 0.33.0
contratos: 221 a 226
---

# Plan: passagem que acompanha o vínculo e proteção na volta de versão

Spec `spec.md` (R1 a R11, N1 a N7), aprovada pelo Andrew em 10/12/2026 e ajustada no mesmo dia em R6, R8 e R9 depois do
levantamento do código. Caminhos relativos a `apps/desktop/`. Contratos **221 a 226**. Âncoras por nome de função ou
símbolo, nunca por número de linha.

## O que o código mostrou (e muda o desenho da implementação)

- A passagem não barra resposta: `handedOff` em `whatsapp/atendimento/service.ts` só alimenta `runtime().handedOffAt`, que
  o selo (`renderer/.../atendimento/status.ts`) e o cartão (`main/agents/live.ts`) leem. O defeito é de tela.
- `stateChanged(state)` recebe o estado inteiro, sem a conversa afetada e sem o estado anterior. Pendência
  (`pendingAgent`), execução (`runs`) e proposta (`drafts`) já guardam o `agentId`; só `handedOff` guarda apenas a hora.
- `agents/store.ts` tem uma função de gravação só (`write`), com cache em memória. `load()` valida o arquivo como
  `{version: 1, agents: unknown[]}` e descarta em silêncio cada agente que não passa em `agentSchema`.
- `whatsapp/atendimento/store.ts` grava só por `mutate` → `write`. `load()` renomeia o arquivo inválido para
  `.corrupt-<ms>`. Nada lista a pasta `whatsapp/` hoje.
- Ordem do boot em `index.ts`: `createAppServices` → `migrarTarefas` → `iniciarAgentesProntos` (primeira leitura e gravação
  de agentes e do atendimento) → `registerIpc` → `automations.start()`.
- Os esquemas de disco e os de entrada do IPC são objetos separados, mas dividem aninhados estritos (`agentScopeSchema`,
  `agentOutputSchema`, `atendimentoHoursSchema`, `chatScopeSchema`).
- O app não tem aviso genérico disparado pelo processo principal. O que existe é a faixa dos agentes prontos
  (`FaixaProntos`, componente `Note`, marcador em disco e dois canais).
- O smoke (`main/smoke.ts`, grupo `personagem`, check `aoVivo`) contorna o defeito da passagem com "uma resposta minha"
  depois de ligar o Gui à conversa do Bruno. Não há caso que prepare `.corrupt` em disco; o padrão para isso é criar
  stores novos numa pasta à parte, como o check `instalacaoNova`.

## Decisões técnicas

- **D1** `handedOff` passa a guardar `{ at, agentId }`. `runtime()` continua expondo só `handedOffAt`: o tipo
  `AtendimentoRuntime` de `shared/atendimento.ts` não muda e a tela não é tocada na Parte A.
- **D2** A limpeza mora em `stateChanged`: para cada conversa com passagem, pendência, execução ou proposta, se o vínculo
  não existe, está desligado, aponta para agente inexistente ou para um agente diferente do guardado, o item é
  descartado e a tela é avisada uma vez. Não se guarda retrato dos vínculos.
- **D3** R5 mora no store: `deleteAgent` e `saveBinding` com `enabled: false` gravam `pausedUntil: null`.
- **D4** R3: `repliedToday` filtra o histórico também por `entry.agentId === agent.id`.
- **D5** R4: `live.ts` percorre só os vínculos ligados do agente e pega o motivo da última passagem daquele agente.
- **D6** Espelho: `agents.espelho.json`, na mesma pasta do `agents.json`, `0600`, escrita atômica, com
  `{ version: 1, sha256, gravadoEm, agents }`, onde `sha256` é o resumo dos bytes do `agents.json` recém-gravado. É
  gravado dentro de `write`. Falha ao gravar o espelho vira log e não derruba o salvamento.
- **D7** A reconciliação trabalha direto nos arquivos, antes de qualquer store ler: módulo novo `main/recuperacao/`, chamado
  em `index.ts` depois de `createAppServices` e antes de `iniciarAgentesProntos`. Nunca lança: erro vira log e zero.
- **D8** Sinal de que uma versão antiga reescreveu o `agents.json`: o resumo não bate **e** o arquivo não tem nenhum agente
  com `character`, `fromTemplate` ou `tone`. Se ainda tem algum, quem gravou entende esses campos (a 0.32.0), e o que
  falta foi apagado de propósito. Limitação aceita: quem voltar para a 0.32.0 e apagar lá **todos** os agentes com
  personagem vê esses agentes de volta.
- **D9** Recuperação do atendimento sai do próprio `.corrupt-<ms>`, sem espelho. Só são examinados os arquivos com carimbo
  maior que `corruptVistoAte` do marcador; do mais novo para o mais velho, vale o primeiro que passa no esquema atual.
  Vínculos recuperados entram com `enabled: false` e `pausedUntil: null`. Se o `atendimento.json` atual existe e é
  inválido, nada é tocado nem marcado.
- **D10** Marcador `recuperacao.json` na pasta de dados: `{ version: 1, avisoAberto, agentes, conversas, em, corruptVistoAte }`.
  Recuperação nova com a faixa aberta soma as contagens; com a faixa fechada, substitui e abre. Fechar zera as contagens.
- **D11** Leitura tolerante: os esquemas de disco passam a `.passthrough()` em todos os níveis (item, aninhados, arquivo),
  com variantes próprias dos aninhados que hoje são divididos com o IPC. Os nomes exportados de disco não mudam
  (`agentSchema`, `atendimentoAgentSchema`, `atendimentoBindingSchema`, `atendimentoFileSchema`, `chatActionSchema`). Os
  `*InputSchema` e o escopo usado em `chat/service.ts` continuam estritos. A checagem `Same<…, Agent>` compara com a
  variante estrita. Chave desconhecida sobrevive ao regravar porque os stores regravam o objeto do cache inteiro; o
  item editado nasce dos campos do formulário e pode perder a chave.
- **D12** Faixa da recuperação: mesmo padrão da faixa dos prontos (`Note`, par de canais estado e fechar, o de fechar
  recusado com o app bloqueado). O texto sai de uma função pura em `shared/`. Desenho em `mockups/`, com ok do Andrew
  antes do contrato 225.
- **D13** O smoke simula a volta de versão sem reiniciar o processo: pasta à parte, arquivos preparados, chamada direta de
  `recuperarAoAbrir` e stores novos, como o `instalacaoNova`. Checagens sem print não mudam a contagem de 369; a faixa
  ganha um print.

## Grafo de tarefas

| # | Microtarefa | Arquivos que toca | Depende de | Wave |
|---|---|---|---|---|
| 221 | Passagem e estados acompanham o vínculo (R1 a R5) | `main/whatsapp/atendimento/service.ts`, `main/whatsapp/atendimento/store.ts`, `main/agents/live.ts`, testes | — | 1 |
| 222 | Espelho do `agents.json`, reconciliação e marcador (R7, R8) | `main/agents/store.ts`, `main/recuperacao/*` (novo), `main/index.ts`, testes | — | 1 |
| 223 | Recuperação do atendimento pelo `.corrupt` (R6) | `main/recuperacao/atendimento.ts` (novo), `main/recuperacao/index.ts`, testes | 222 | 2 |
| 224 | Leitura tolerante a campo desconhecido (R10) | `shared/automations-schema.ts`, `shared/atendimento-schema.ts`, `main/chat/store.ts`, `main/agents/store.ts`, `main/whatsapp/atendimento/store.ts`, testes | 221, 222 | 2 |
| 225 | Faixa de aviso da recuperação (R9) | `shared/recuperacao.ts` (novo), `shared/ipc.ts`, preload, `main/index.ts`, `renderer/.../agents/AgentsTab.tsx`, `renderer/.../atendimento/AtendimentoTab.tsx`, componente novo, `main/smoke.ts` (só o número de canais bloqueados), testes | 223, ok do desenho | 3 |
| 226 | Smoke, docs, notas e fechamento (R11) | `main/smoke.ts`, `resources/assistente/guia-do-app.md`, `README.md`, `docs/telas/*`, `notas-release.md` | 225 | 4 |

Na wave 2, o 223 só importa `atendimentoFileSchema`; o 224 mantém esse nome. Não há arquivo em comum.

## Gates desta feature

- Cada implementador roda, da raiz do worktree, as etapas sem smoke: `pnpm --filter @meeting-scribe/desktop typecheck`,
  `lint`, `test` e `build`. **Não roda o smoke.**
- A coordenadora roda o gate inteiro por wave, na junção: `SMOKE_NO_SANDBOX=1 caffeinate -dimsu pnpm gates`, um smoke
  por vez, tela destravada. Conferência por arquivo: `apps/desktop/out/smoke/report.json` novo, PNGs = 369 até a wave 3
  e 369 + os prints novos do 225 e do 226, zero `"ok": false`.
- Revisão cega por contrato, no máximo uma devolução, commit pelo agente de commits.

## Limitações conhecidas (ficam fora)

- Arquivo com `version` diferente da que o app conhece continua tratado como hoje (lista vazia nos agentes, quarentena no
  atendimento). É da frente `arquitetura-seguranca` (R15).
- D8: a volta para a 0.32.0 com todos os agentes com personagem apagados lá.
- Quem já perdeu agentes das Automações antes da 0.33.0 não recupera.
