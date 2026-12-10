# Contrato 225: faixa de aviso da recuperação nas abas Agentes e Atendimento

Feature `passagem-e-volta-de-versao` · Wave 3 · Depende de: 222 e 223 na main · Spec `../spec.md` (R9) · Plan `../plan.md` (D10, D12) · Mockups `../mockups/png/01-agentes-faixa`, `02-atendimento-faixa`, `03-agentes-duas-faixas`, `04-agentes-faixa-escuro` (`.png`; estrutura e textos em `../mockups/FaixaRecuperacao.html`), aprovados pelo Andrew em 10/12/2026. **Você não commita.** Caminhos relativos a `apps/desktop/`.

Constituição: `CLAUDE.md` do usuário e o do projeto, e `docs/specs/desktop-shell/design.md`. Prevalecem sobre este contrato.

## Pré-condições
- `git merge --ff-only main` feito, com o 222 e o 223 na main.
- Leia como a faixa dos agentes prontos foi feita, do main à tela: `src/main/agents/semear.ts` (marcador), os canais `scribe:agentes-prontos-estado` e `scribe:agentes-prontos-faixa-fechar` em `src/shared/ipc.ts` (os dois mapas que classificam todo canal), o preload, os handlers em `src/main/index.ts`, o componente `FaixaProntos` e o uso em `features/agents/AgentsTab.tsx` e `features/atendimento/AtendimentoTab.tsx`, `src/renderer/src/design/Note.tsx` e `test/lock-ipc.test.ts`. Leia `src/main/recuperacao/marcador.ts`.

## Superfície

### `src/shared/recuperacao.ts` (novo; puro)
- `textoRecuperacao({ agentes, conversas }: { agentes: number; conversas: number }): string`:
  - os dois maiores que zero: `Recuperamos {A} e {C} do atendimento que uma versão anterior do app tinha deixado de fora. {D}`
  - só agentes: `Recuperamos {A} que uma versão anterior do app tinha deixado de fora.`
  - só conversas: `Recuperamos {C} do atendimento que uma versão anterior do app tinha deixado de fora. {E}`
  - os dois zero: `''`.
  - `{A}` = `1 agente` ou `N agentes`; `{C}` = `1 conversa` ou `N conversas`.
  - `{D}` = `As conversas voltaram desligadas: ligue as que quiser.` (mais de uma) ou `A conversa voltou desligada: ligue se quiser.` (uma).
  - `{E}` = `Elas voltaram desligadas: ligue as que quiser.` (mais de uma) ou `Ela voltou desligada: ligue se quiser.` (uma).

### Canais
- `scribe:recuperacao-estado`: devolve `{ aberta: boolean; agentes: number; conversas: number }`, lido de `lerMarcador`.
- `scribe:recuperacao-faixa-fechar`: chama `fecharAviso` e devolve o estado novo. Recusado com o app bloqueado, na mesma classe do `scribe:agentes-prontos-faixa-fechar`.
- Declarados em `src/shared/ipc.ts` (inclusive nos dois mapas), expostos no preload e tratados em `src/main/index.ts`, no mesmo molde dos canais da faixa dos prontos.

### Tela
- Componente novo `FaixaRecuperacao` (ao lado do `FaixaProntos`), feito com a `Note` sem variante de cor: ícone `ArchiveRestore` do `lucide-react` (se esse nome não existir na versão instalada, use o equivalente mais próximo e diga no relatório), o texto de `textoRecuperacao`, e o mesmo botão X da `FaixaProntos`, com nome acessível "Fechar aviso". Atributo `data-recuperacao-faixa` e `role="status"`. Nenhum outro botão.
- Aparece em `AgentsTab.tsx` e `AtendimentoTab.tsx`, no mesmo ponto da faixa dos prontos e **acima** dela, quando `aberta` é verdadeiro e o texto não é vazio. O espaçamento é o que a coluna já usa.
- Fechar numa aba faz a faixa sumir também na outra, sem recarregar o app.

### `src/main/smoke.ts`
- Só o número de canais recusados com o app bloqueado que o smoke confere (hoje 286; passa a 287). Nenhuma outra mudança aqui.

### Testes
- `test/recuperacao-texto.test.ts` (novo) e `test/lock-ipc.test.ts` (caso novo e contagem).

## Critérios de aceite
- **CA1** `textoRecuperacao({ agentes: 3, conversas: 2 })` devolve exatamente "Recuperamos 3 agentes e 2 conversas do atendimento que uma versão anterior do app tinha deixado de fora. As conversas voltaram desligadas: ligue as que quiser."
- **CA2** `({ agentes: 1, conversas: 0 })` devolve "Recuperamos 1 agente que uma versão anterior do app tinha deixado de fora."; `({ agentes: 0, conversas: 2 })` devolve "Recuperamos 2 conversas do atendimento que uma versão anterior do app tinha deixado de fora. Elas voltaram desligadas: ligue as que quiser."
- **CA3** `({ agentes: 1, conversas: 1 })` devolve "Recuperamos 1 agente e 1 conversa do atendimento que uma versão anterior do app tinha deixado de fora. A conversa voltou desligada: ligue se quiser."; `({ agentes: 0, conversas: 1 })` termina em "Ela voltou desligada: ligue se quiser."; `({ agentes: 0, conversas: 0 })` devolve `''`.
- **CA4** Dado o marcador com `avisoAberto: true, agentes: 3, conversas: 2`, quando a aba Agentes abre, então existe um elemento `[data-recuperacao-faixa]` com o texto do CA1, antes da faixa dos prontos no DOM quando as duas existem; o mesmo vale para a aba Atendimento.
- **CA5** Dado o CA4, quando o X é clicado numa aba, então `[data-recuperacao-faixa]` não existe mais em nenhuma das duas abas e o `recuperacao.json` tem `avisoAberto: false, agentes: 0, conversas: 0`.
- **CA6** Com o marcador ausente ou com `avisoAberto: false`, nenhuma das duas abas tem `[data-recuperacao-faixa]`.
- **CA7** Com o app bloqueado, `scribe:recuperacao-faixa-fechar` é recusado e o marcador não muda; `test/lock-ipc.test.ts` confere o canal e a contagem nova.
- **CA8** A faixa não usa cor literal, sombra, raio acima de 6 px nem pílula (etapas 6 e 7 do gate), e bate com os quadros 01 a 04 em posição, ícone, X e texto.

## Invariantes
- A faixa dos agentes prontos, seus canais e seu marcador não mudam.
- `src/main/recuperacao/` não muda de comportamento: só é lido.
- Com o marcador fechado (o caso de todas as telas do smoke de hoje), nenhuma tela existente muda um pixel.

## Fora de escopo
- Checagens e prints novos no smoke, docs e notas (226). Marca de "recuperado" nos cartões.

## Gates
- Da raiz do worktree: `pnpm --filter @meeting-scribe/desktop typecheck`, `lint`, `test` e `build`. **Não rode o smoke.**
- Testes exigidos: CA1 a CA3 em `test/recuperacao-texto.test.ts`; CA7 em `test/lock-ipc.test.ts`. CA4 a CA6 são conferidos pelo smoke no 226; diga no relatório como conferiu à mão ou por teste de componente, se o projeto tiver.

## Relatório final
Arquivos alterados; o nome do ícone usado; a contagem nova de canais bloqueados; resultado de cada gate com a contagem de testes. Não commitar.

## Adendo 1 (10/12/2026) — correção do contrato, antes da revisão

O contrato errou a conta: disse "286 passa a 287", o que só fecha se o canal de leitura ficar liberado com o app bloqueado. Não é essa a intenção. Vale o molde da faixa dos prontos, em que **os dois** canais são recusados com o app bloqueado.

- `scribe:recuperacao-estado` e `scribe:recuperacao-faixa-fechar` ficam os dois como `'refused'` em `WHEN_LOCKED`. Nenhum canal de dado de funcionalidade entra na lista do que passa com o app bloqueado. A contagem de canais recusados passa a **288**. Onde este contrato diz 287 (Superfície e CA7), leia 288.
- `test/lock-ipc.test.ts`: `scribe:recuperacao-estado` sai de `ALLOWED`; a contagem conferida é 288; o caso do 225 confere também que `scribe:recuperacao-estado` é recusado com o app bloqueado.
- Nome acessível do botão X: "Fechar o aviso", igual ao da `FaixaProntos` e ao desenho aprovado (o corpo do contrato dizia "Fechar aviso").
- `src/main/smoke.ts` continua sem mudança, já que a conferência do smoke calcula a contagem a partir de `WHEN_LOCKED`.
