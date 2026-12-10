# Contrato 221: a passagem e os estados da conversa acompanham o vínculo

Feature `passagem-e-volta-de-versao` · Wave 1 · Depende de: — · Spec `../spec.md` (R1 a R5; N1, N2, N3) · Plan `../plan.md` (D1 a D5). **Você não commita.** Caminhos relativos a `apps/desktop/`.

Constituição: `CLAUDE.md` do usuário e o do projeto, e `docs/specs/desktop-shell/design.md`. Prevalecem sobre este contrato.

## Pré-condições
- `git merge --ff-only main` feito no worktree.
- Leia `src/main/whatsapp/atendimento/service.ts` (`handedOff`, `limitHandOff`, `handOff`, `stateChanged`, `runtime`, `onMine`, `repliedToday`, `discard`, `pendingAgent`, `runs`, `drafts`), `src/main/whatsapp/atendimento/store.ts` (`deleteAgent`, `saveBinding`, `deleteBinding`), `src/main/agents/live.ts` (o trecho que monta as passadas e o motivo) e `src/shared/atendimento.ts` (`AtendimentoRuntime`, `AtendimentoBinding`, a linha do histórico com `agentId`).

## Superfície
- `src/main/whatsapp/atendimento/service.ts`
  - `handedOff` guarda `{ at, agentId }` por conversa. `limitHandOff` e `handOff` gravam o agente que passou. `runtime()` continua devolvendo `handedOffAt` como hoje.
  - `stateChanged(state)`: para cada conversa que tenha passagem, pendência, execução ou proposta, o item é descartado quando o vínculo não existe, está com `enabled: false`, aponta para um agente que não existe no estado ou aponta para um agente diferente do guardado no item. Havendo descarte, a tela é avisada (o mesmo aviso que `stateChanged` já emite), uma vez por chamada.
  - `repliedToday`: conta só linhas do histórico com `agentId` igual ao do agente atual da conversa.
- `src/main/whatsapp/atendimento/store.ts`
  - `deleteAgent`: os vínculos que ele desliga ficam com `pausedUntil: null`.
  - `saveBinding`: com `enabled: false`, grava `pausedUntil: null`; com `enabled: true`, mantém a pausa atual, inclusive quando o `agentId` muda.
- `src/main/agents/live.ts`: as conversas passadas de um agente são só as de vínculo ligado àquele agente com `handedOffAt` no runtime; o motivo vem da última linha de passagem do histórico daquela conversa **e** daquele agente.
- Testes: `test/atendimento-service.test.ts`, `test/atendimento-store.test.ts`, `test/agentes-ao-vivo-main.test.ts`.

## Critérios de aceite
- **CA1** Dado o agente A ligado à conversa X e uma passagem marcada por limite, quando A é excluído (`deleteAgent`) e `stateChanged` recebe o estado novo, então `runtime()` de X não tem `handedOffAt` e a tela foi avisada.
- **CA2** Mesmo cenário, quando o vínculo de X é apagado (`deleteBinding`) e `stateChanged` roda, então `handedOffAt` está ausente.
- **CA3** Dado A ligado a X com passagem, uma proposta de A pendente e uma pausa no futuro, quando o vínculo passa a apontar para B com `enabled: true` e `stateChanged` roda, então: `handedOffAt` ausente; a proposta e a pendência de A não existem mais; `pausedUntil` de X é o mesmo de antes.
- **CA4** Dado A ligado a X com passagem, quando o vínculo é salvo de novo com o mesmo agente e outro campo mudado (o modo, por exemplo) e `stateChanged` roda, então `handedOffAt` continua com a mesma hora.
- **CA5** Dado A ligado a X com passagem e pausa no futuro, quando o vínculo é salvo com `enabled: false`, então o `atendimento.json` tem `pausedUntil: null` nesse vínculo e, depois de `stateChanged`, `handedOffAt` está ausente.
- **CA6** Dado A com dois vínculos, um deles pausado, quando `deleteAgent(A)` roda, então os dois vínculos estão com `enabled: false` e `pausedUntil: null`.
- **CA7** Dado que A respondeu hoje em X e o vínculo passou para B, quando B vai responder, então `repliedToday` é falso para B (a resposta sai como primeira do dia, pelo mesmo observável que os testes atuais da identificação usam). Sem troca de agente, continua verdadeiro para A.
- **CA8** Em `live.ts`: dado o agente A com um vínculo desligado em X e `handedOffAt` no runtime de X, as passadas de A não incluem X. Dado B ligado a X com `handedOffAt` e, no histórico, uma linha de passagem de A e outra de B em X, o motivo mostrado é o da linha de B.
- **CA9** O teste atual de `onMine` (resposta minha encerra a passagem) passa sem mudança de asserção.

## Invariantes
- `AtendimentoRuntime` e os demais tipos de `src/shared/atendimento.ts` não mudam de forma. Nenhum canal IPC muda. Nenhum arquivo do renderer é tocado.
- A passagem não vai para o disco (N1). O limite de mensagens do dia e o "N respostas hoje" continuam por conversa (N2).
- "Retomar agora" (`resume`) continua zerando só a pausa.

## Fora de escopo
- `src/main/smoke.ts` (o contorno do check `aoVivo` sai no 226). Esquemas, espelho e recuperação (222 a 224). Qualquer tela.

## Gates
- Da raiz do worktree: `pnpm --filter @meeting-scribe/desktop typecheck`, `lint`, `test` e `build`. **Não rode o smoke.**
- Testes exigidos: casos novos para CA1 a CA8 nos três arquivos de teste da Superfície.

## Relatório final
Arquivos alterados; como `stateChanged` decide o descarte; resultado de cada gate com a contagem de testes; qualquer comportamento atual que contradiga um critério. Não commitar.

## Adendo 1 (10/12/2026)

ADENDO DA COORDENADORA: `test/assistant-atendimento-conversa.test.ts` entra na Superfície só para o caso "CA15: trocar o modo, o agente, desligar e pausar…", que esperava a pausa mantida ao desligar o vínculo. A regra nova (R5, D3, CA5) é o contrário: desligar zera a pausa. Ajuste a expectativa desse caso (o vínculo desligado passa a ter `pausedUntil: null`) e nada mais nesse arquivo. Confirme também que os testes novos do CA3, do CA7 e do CA8 falham sobre o código anterior (guardando as mudanças de `src/` à parte e rodando só esses testes) e diga o resultado no relatório.
