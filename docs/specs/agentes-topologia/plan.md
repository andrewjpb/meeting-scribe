---
feature: agentes-topologia
versao_alvo: 0.39.0
data: 2026-12-31
semana: 2026-W53
spec: ./spec.md
desenho: ./mockups/AgentesTopologia.html e ./mockups/png/ (18 quadros aprovados)
---

# Plan — Topologia dos agentes

Prefixos: **S** = `apps/desktop/src/shared`, **M** = `apps/desktop/src/main`, **R** = `apps/desktop/src/renderer/src`,
**T** = `apps/desktop/test`. Constituição: `docs/specs/desktop-shell/design.md`, `docs/telas/README.md` e as regras do
repositório (commits pelo agente de commits, ninguém implementa na árvore principal, um smoke por vez).

## Decisões técnicas

- **DT1. Canvas 2D sem biblioteca.** O app não tem biblioteca de grafo nem de animação e a spec proíbe trazer uma (N5). As
  forças, o desenho e os pulsos são código próprio, com o protótipo (`mockups/prototipo-aprovado.html`) como referência de
  comportamento e os mockups como referência de desenho.
- **DT2. Lógica pura separada do desenho.** Tudo que decide o que aparece — nós, ligações, estado de cada nó, pulsos a
  emitir, rótulos que ficam — são funções puras, testadas no vitest sem canvas. O canvas só desenha o que recebe. É o que
  torna os critérios de aceite verificáveis sem olhar pixel.
- **DT3. Cores por variável.** Helper compartilhado que lê variáveis de `tokens.css` por `getComputedStyle`, extraído do que
  `LevelTape.tsx` já faz, com `MutationObserver` em `data-theme`. Nenhum literal de cor: o gate 6/8 vale para código de canvas.
- **DT4. Armadilhas do gate 7/8.** Ele é busca de texto: reprova `{ radius: 20 }` em objeto e as palavras soltas "shadow" e
  "ring" até em comentário. O código da topologia usa `raio`, `halo` e `anel` e nunca literal de raio acima de 6 em objeto.
- **DT5. Movimento reduzido.** Hook compartilhado sobre `matchMedia('(prefers-reduced-motion: reduce)')`; o CSS global não
  alcança `requestAnimationFrame`. O laço de animação também para com a aba fora da tela, a janela oculta e o app bloqueado.
- **DT6. Estilo sem atributo inline no markup.** A CSP de produção é `style-src 'self'`. Posição da dica e do menu vai por
  CSSOM (a prop `style` do React), como já se faz no app; nada de `<div style="…">` em HTML montado à mão.
- **DT7. Domínio no padrão do contrato 210.** Campo opcional com lista fechada, `.catch(undefined)` na leitura do arquivo,
  preservado nos pontos que montam o agente à mão (`M/chat/actions.ts`, o `toInput` do atendimento), incluído em
  `CAMPOS_NOVOS` da recuperação. A dedução (R24) é função pura em S, usada pelo main e pelo renderer.
- **DT8. Agregado ao vivo cresce, não muda de forma.** `AgentesAoVivo` ganha `assistente`, e `FatosAutomacao` ganha `naFila`;
  os campos de hoje ficam iguais, então os cartões das outras telas (WhatsApp, Início) não mudam.
- **DT9. Aviso com teto.** O debounce de 250 ms do agregado reinicia a cada aviso; com as trocas de fase do Assistente ele
  poderia adiar o envio sem fim. Passa a ser "no máximo um envio a cada 250 ms", sem reinício.
- **DT10. Fatos sem conteúdo.** Os serviços expõem só o necessário: a fila diz agente e hora; a triagem diz agente e hora,
  sem a conversa; o Assistente diz fase, nome da ferramenta e servidor/ferramenta da aprovação, sem rótulo nem argumento (N2).
- **DT11. Ids das abas não mudam.** `agentes` e `atendimento` continuam, só o rótulo da segunda vira "Atendimentos". A store
  ganha a seleção (`selecionado`) e a criação (`criando`), no mesmo molde de `openRunId`, e os pontos de entrada passam a usá-las.
- **DT12. Seletores preservados.** Os botões do painel mantêm os `data-action` de hoje (`agent-edit`, `agent-duplicate`,
  `agent-delete`, `atendimento-agent-*`, `agente-ver-execucoes`, `agentes-prontos-abrir`), e a lista da visão geral expõe
  cada nó com id e estado em atributos. É o que o smoke e os grupos do Assistente usam para navegar e conferir.
- **DT13. Formulários não mudam de lugar.** `AgentForm`, `AtendimentoAgentForm` e `GaleriaProntos` continuam abrindo no lugar
  do conteúdo da aba, na largura de hoje; ganham só o campo Domínio.
- **DT14. Rótulos por prioridade fora do laço quente.** A escolha de rótulos (R14d) é refeita quando o grafo se move além de
  um limiar ou o estado muda, não a cada quadro.

## Grafo de tarefas

| # | Microtarefa | Arquivos que toca | Depende de | Wave |
|---|---|---|---|---|
| 01 | Fila das execuções exposta pelo serviço (`enqueuedAt` no `Job`, leitura da fila só de itens gravados) | `M/schedules/service.ts`, `T/automations-service.test.ts` | — | 1 |
| 02 | Triagem em curso exposta pelo serviço (agente e hora, aviso no início) | `M/whatsapp/triagem/service.ts`, `T/triagem-service.test.ts` | — | 1 |
| 03 | Assistente ao vivo no serviço do chat (início, fase, ferramenta, aprovação; leitura e aviso por troca de fase) | `M/chat/service.ts`, `M/acp/chat.ts`, teste novo | — | 1 |
| 04 | Domínio do agente nos dados (tipos, esquemas, dedução, modelos prontos, recuperação, preservação nos cartões do Assistente, leitura pelo Assistente) | `S/automations.ts`, `S/automations-schema.ts`, `S/atendimento.ts`, `S/atendimento-schema.ts`, `S/dominio.ts` (novo), `S/agentes-prontos.ts`, `M/recuperacao/agentes.ts`, `M/chat/actions.ts`, `M/chat/sources.ts`, testes | — | 2 |
| 05 | Agregado ao vivo: `naFila`, triagem em `rodandoDesde`, `assistente`, aviso com teto, ligações no `index` | `S/agentes-ao-vivo.ts`, `M/agents/live.ts`, `M/index.ts`, `T/agentes-ao-vivo*.test.ts` | 01, 02, 03 | 2 |
| 06 | Base de canvas no renderer: helper de variáveis de cor, hook de movimento reduzido, `LevelTape` passando a usar o helper | `R/design/` (2 arquivos novos), `R/…/LevelTape.tsx`, testes | — | 2 |
| 07 | Modelo puro da topologia: nós, ligações, estado por nó (R9–R14c), pulsos por fato (R15), rótulos por prioridade (R14d), limite de 12 conversas (R4) | `R/features/topologia/modelo/*.ts` (novos), testes | 04, 05 | 3 |
| 08 | Campo Domínio nos dois formulários e na galeria | `R/features/agents/AgentForm.tsx`, `AtendimentoAgentForm.tsx`, `GaleriaProntos.tsx`, testes | 04 | 3 |
| 09 | "Pedir agora" como componente próprio, com o modo recolhido (R7) | `R/features/agents/AskNow.tsx` (novo), `AutomationsScreen.tsx` (só a troca pelo componente), teste | — | 3 |
| 10 | Canvas do grafo: forças, formas, anéis, pulsos, halo e névoa, rótulos, seleção, dica, arrastar e aproximar, movimento reduzido | `R/features/topologia/Grafo*.tsx`, `forcas.ts`, `desenho.ts` (novos), testes da parte pura | 06, 07 | 4 |
| 11 | Painel de inspeção, visão geral e fita de eventos (R18–R22, P3), com as ações do cartão | `R/features/topologia/Painel*.tsx`, `VisaoGeral.tsx`, `Fita.tsx` (novos), testes | 07 | 4 |
| 12 | Tela: aba Agentes com a topologia, aba "Atendimentos" só com o Histórico, menu do tipo em "Novo agente", seleção e criação na store, janela estreita (P4), saída dos cartões das duas abas | `R/features/agents/AutomationsScreen.tsx`, `AgentsTab.tsx`, `AtendimentoTab.tsx`, `automationsStore.ts`, `R/features/topologia/TopologiaTab.tsx` (novo), `CartaoAgente.tsx`, testes | 08, 09, 10, 11 | 5 |
| 13 | Pontos de entrada e contrato da IA com as abas (N7) | `R/features/chat/ActionCards.tsx`, `AtendimentoCards.tsx`, `R/features/whatsapp/AtendimentoPanel.tsx`, `WhatsAppScreen.tsx`, `S/assistant.ts`, `M/chat/actions.ts`, `M/claude-cli/chat.ts`, `resources/assistente/guia-do-app.md`, testes | 12 | 6 |
| 14 | Design e documentação: exceções E1–E5 e o `--live` no `design.md`, `docs/telas/README.md`, `README.md` | os três arquivos | 12 | 6 |
| 15 | Smoke, prints, artboards, auditoria dos prints e notas da versão | `M/smoke.ts`, `docs/telas/artboards/*`, `canvas.json`, `auditoria-prints.md`, `notas-release.md` | 13, 14 | 7 |

Regras de wave conferidas: nenhuma dupla da mesma wave toca o mesmo arquivo; no máximo três por wave. `M/chat/actions.ts`
aparece na 04 (wave 2) e na 13 (wave 6); `AutomationsScreen.tsx` na 09 (wave 3) e na 12 (wave 5).

## Critérios que os contratos vão carregar

- **Dados (01–05).** Cada fato novo tem teste que o liga e o desliga; nenhum fato carrega texto de mensagem, título ou
  argumento; com o app bloqueado, o agregado não sai; `agents.json` e `atendimento.json` de versões anteriores continuam
  abrindo, e valor estranho em `dominio` tira só o campo.
- **Modelo (07).** Uma tabela de casos por estado (entrada de fatos → estado, cor por token, desenho do anel, texto); uma por
  pulso (fato → de, para); e casos de colisão de rótulos pela ordem de prioridade da spec.
- **Desenho (10, 11).** Prints no claro e no escuro batendo com os quadros 01 a 06 e 10 a 18; estado legível com movimento
  reduzido; nenhuma cor fora das variáveis; ações do painel com os mesmos textos, confirmações e canais dos cartões.
- **Tela (12, 13).** Todo ponto de entrada da tabela A5 do levantamento cai no destino de N7; a lista da visão geral é
  alcançável por Tab; o canvas fica fora da árvore de acessibilidade, dentro de um `role="img"` com rótulo.

## Gates desta feature

- **Por contrato:** os passos 1 a 4 e 6 a 8 de `apps/desktop/scripts/gates.sh` (typecheck, lint, testes, build, literais de
  cor, formas, pytest), rodados pelo implementador no worktree dele. Sem smoke.
- **Por wave:** `pnpm gates` inteiro, com smoke, num branch de integração, antes de juntar na main. Um smoke por vez na
  máquina; tela destravada.
- **Antes de publicar:** varredura de chaves no que mudou, nas notas e no app empacotado.

## Riscos

- **Layout ao vivo pior que o mockup.** As posições dos quadros saíram de um otimizador lento. O grafo de forças entrega menos;
  por isso a R14d é requisito e tem teste próprio. Com 18 agentes, metade dos rótulos some (quadro 18): é o comportamento
  aceito, não defeito.
- **Altura.** Com o "Pedir agora" aberto e a resposta crescendo até 240 px, o grafo pode ficar com uns 180 px. O contrato 09
  define a altura mínima do grafo e o que cede primeiro.
- **Smoke.** Sete grupos navegam por seletores das abas e dos cartões de hoje. A DT12 existe para não reescrevê-los; mesmo
  assim a wave 7 é a mais sujeita a retrabalho.
- **Fila de versões.** A 0.36.0, a 0.37.0 e a 0.38.0 mexem em `smoke.ts`, `guia-do-app.md` e `README.md`. Esta implementação só começa
  depois delas, e os contratos só são escritos quando a numeração das três estiver fechada.
- **Nome do app.** A troca para "LAP Workspace" é a 0.36.0 (`nome-lap-workspace`), antes desta. Os textos, os prints e os
  artboards desta feature já nascem com o nome novo, e os mockups aprovados (que mostram "LAP Reuniões" na barra) valem pelo
  desenho, não pela marca.
