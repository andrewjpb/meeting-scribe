# Contrato 213: Formulários de agente: seletor "Personagem" e campo "Jeito" com atalhos

Feature `agentes-personagem` · Wave 3 · Depende de: 209, 210 · Spec `../spec.md` (R2, R3, R4, R11) · Plan `../plan.md` (D9, D10) · Mockups `../mockups/png/03-form-atendimento`, `04-form-automacoes` (`.png`; textos em `../mockups/AgentesPersonagem.html`). **Mockups aprovados.** **Você não commita.** Worktree `~/Documents/GitHub/meeting-scribe-personagem-213` (branch `personagem-213`). Roda em paralelo com o 212 e o 214: você **não** edita `AgentsTab.tsx`, `AtendimentoTab.tsx`, `CartaoAgente.tsx`, `aoVivoStore.ts`, `AtendimentoBadge.tsx`, `AtendimentoPanel.tsx`, `RunsTab.tsx`, `SchedulesTab.tsx`, `features/chat/**`, `src/main/**` nem `src/shared/**`.

Constituição: `CLAUDE.md` do usuário e o do projeto, e `docs/specs/desktop-shell/design.md`. Prevalecem sobre este contrato.

## Pré-condições
- 209 e 210 mesclados: `AgentAvatar`, `CHARACTERS`, `CHARACTER_DEFAULT`, `AGENT_TONE_MAX` e os campos opcionais nos tipos.
- Antes de começar: `grep -n "data-agent-form\|data-agent-icon\|agent-name\|data-atendimento-agent-form\|atendimento-agent-name" src/main/smoke.ts` e diga no relatório o que achou; o smoke de hoje preenche os dois formulários, e o seletor novo (que preenche Nome só quando vazio) não pode mudar o que ele digita. Smoke vermelho por isso: pare e relate.
- Leia: `features/agents/AgentForm.tsx` (`blankAgent`, `patch`, o bloco "Ícone e cor" com `data-agent-icon`, `FormField`, `valid`, `save`), `features/atendimento/AtendimentoAgentForm.tsx` (`blankAtendimentoAgent`, o `FormField` local com contador `data-atendimento-count`, "Tom"), `features/agents/parts.tsx` (`FormField`, `AREA_CLASS`, `AGENT_ICON_GLYPHS`), `design/Field.tsx`, `design/Button.tsx`, `design/Segmented.tsx`.

## Superfície

### `features/agents/SeletorPersonagem.tsx` (novo)
`SeletorPersonagem({ value, onChange, labelId, hint })` com `value: CharacterId | null`:
- Linha do rótulo: "Personagem" (13/500) à esquerda e, à direita, o rádio "Sem personagem" (`data-personagem-opcao="nenhum"`).
- `div role="radiogroup" aria-labelledby={labelId} data-seletor-personagem`: grade de 6 colunas (`grid-cols-6`, 8 entre as casas) com os 18 na ordem de `CHARACTERS`. Cada casa é um `button role="radio" aria-checked data-personagem-opcao={id}` com `AgentAvatar` de 56 (`decorative`), o bicho 13/600 `--title` e o papel 12 `--text-muted`, fio `--line`, raio `--radius-panel`; a marcada com fio `--title` e fundo `--bg-sunken` (quadros 03 e 04).
- Teclado (R11): só a casa marcada (ou a primeira, sem nenhuma) tem `tabIndex=0`; setas esquerda/direita andam uma casa, cima/baixo seis, Home e End vão às pontas, Espaço e Enter escolhem; o foco anda junto.
- `hint` abaixo da grade em 12 `--text-muted`.

### `features/agents/AgentForm.tsx`
- `blankAgent()` ganha `character: CHARACTER_DEFAULT.automacoes` e `tone: ''` (R2).
- No topo do formulário, antes de "Nome", o `SeletorPersonagem` com a dica "Num agente novo, o personagem preenche o nome e o jeito sugeridos. O que você já escreveu não muda." (quadro 04).
- Escolher um personagem: grava `character`; se `agent.id === null`, preenche `name` com o `nome` do personagem **só se** `name.trim() === ''` e `tone` com o `jeito` **só se** `(tone ?? '').trim() === ''` (R3). "Sem personagem" grava `character: null` e não mexe em nada.
- Campo "Jeito" (`id="agent-tone"`, `data-form-field="Jeito"`) depois de "Descrição": `input` de uma linha, `maxLength={AGENT_TONE_MAX}`, contador "N/500" à direita do rótulo (`data-agent-tone-count`, tabular); abaixo, "Atalhos" 12 `--text-muted` e os quatro botões de 28 (`data-agent-tone-atalho="direto" | "acolhedor" | "formal" | "descontraido"`) que trocam o campo pelo texto do D9 do plan, palavra por palavra; a dica "Como ele escreve. Entra nas instruções como estilo, depois das regras. Os atalhos só preenchem o campo."
- "Ícone e cor" vira um bloco que abre e fecha (`button aria-expanded data-agent-look-toggle`, `ChevronRight`/`ChevronDown` 14, o rótulo, o selo de 20 do ícone e cor atuais e, à direita, "Vale quando o agente está sem personagem." em 12 `--text-muted`). Fechado por padrão quando há personagem; aberto quando `character` é `null` ou ausente. Dentro, os botões `data-agent-icon` de hoje, sem mudar.
- `save` manda `character`, `fromTemplate` (o que veio, sem mudar) e `tone`.

### `features/atendimento/AtendimentoAgentForm.tsx`
- `blankAtendimentoAgent()` ganha `character: CHARACTER_DEFAULT.atendimento` (R2).
- `SeletorPersonagem` no topo, antes de "Nome", com a dica "Num agente novo, o personagem preenche o nome e o tom sugeridos. O que você já escreveu não muda." (quadro 03). Escolher preenche `name` e `tone` (o "Tom") só se vazios, só em agente novo.
- O resto do formulário não muda (o "Tom" não ganha atalhos: R4 é só do de Automações). `save` e o "Testar" mandam `character` e `fromTemplate`.

## Critérios de aceite
- **CA1** (R2) `test/renderer/agentes-formulario.test.tsx` (`renderToStaticMarkup`): `AgentForm` com `blankAgent()` → `data-personagem-opcao="geral"` com `aria-checked="true"`; `AtendimentoAgentForm` com `blankAtendimentoAgent()` → `"atendente"` marcado; os 18 `data-personagem-opcao` na ordem do catálogo e mais o `"nenhum"`.
- **CA2** (R3) `test/renderer/agentes-formulario.test.tsx` (com `react-dom/client` e `act`, ou a função pura de preencher exportada e testada à parte): agente novo vazio, escolher `analise` → nome "Cora" e jeito "Atenta e ponderada, mostra os números antes da opinião." (quadro 04); nome já "Meu analista" → o nome fica e o jeito é preenchido; jeito já escrito → fica; agente existente (`id` não nulo) com campos vazios → nada é preenchido, só `character` muda; atendimento novo vazio, escolher `vendas` → nome "Jaci" e tom "Confiante e cordial, conduz a conversa até o próximo passo." (quadro 03).
- **CA3** (R11) `test/renderer/agentes-formulario.test.tsx`: só uma casa com `tabindex="0"`; seta para a direita a partir de `atendente` foca `triagem`; seta para baixo a partir de `atendente` foca `vendas` (sexta casa depois); End foca `geral`; Espaço escolhe; cada casa tem `role="radio"`, e o grupo tem `role="radiogroup"` com `aria-labelledby` apontando para "Personagem".
- **CA4** (R3) `test/renderer/agentes-formulario.test.tsx`: "Sem personagem" → `character: null` no pedido de salvar; com `character: null` o bloco "Ícone e cor" vem aberto (`aria-expanded="true"`) e os `data-agent-icon` aparecem; com personagem vem fechado e o texto "Vale quando o agente está sem personagem." aparece.
- **CA5** (R2) `test/renderer/agentes-formulario.test.tsx`: editar um agente com `character: 'pesquisa'`, `fromTemplate: 'pesquisa'` e `tone: 'Curioso.'` e salvar sem mexer manda os três iguais (`useAutomations.getState().saveAgent` falso recebe); o de atendimento idem com `character` e `fromTemplate`.
- **CA6** (R4, limite) `test/renderer/agentes-formulario.test.tsx`: o campo "Jeito" tem `maxlength="500"`; com 55 caracteres o contador mostra "55/500" (quadro 04); o pedido de salvar leva `tone` aparado.
- **CA7** (R4) `test/renderer/agentes-formulario.test.tsx`: clicar "Formal" com o campo "Atento." → o campo passa a "Formal e respeitoso, sem gírias nem abreviações."; os outros três produzem, palavra por palavra (decisão 10): "Direto" → "Direto e objetivo, frases curtas e sem rodeios.", "Acolhedor" → "Acolhedor e gentil, escreve com calma e atenção.", "Descontraído" → "Descontraído e leve, como numa conversa entre colegas."; o formulário de atendimento não tem `data-agent-tone-atalho`.
- **CA8** (design) os HTMLs dos CA acima não têm `style=`; o `check-shapes.sh` dos gates passa.

## Invariantes
- Os campos de hoje (Nome, Descrição, Instruções, Modelo, Escopo, Saída, as três permissões, Regras, Tom, Nunca) e os `data-*` deles não mudam; `test/renderer/atendimento-store.test.ts` verde.
- Escolher personagem nunca muda modelo, escopo, fontes, saída ou o "Nunca" (N2).
- Nada aqui grava sozinho: só o "Salvar" de sempre.

## Fora de escopo
- Listas (212), lugares pequenos (214), Assistente (215), galeria (216).

## Gates
- `cd ~/Documents/GitHub/meeting-scribe-personagem-213 && SMOKE_NO_SANDBOX=1 caffeinate -dimsu pnpm gates`
- Testes exigidos: `test/renderer/agentes-formulario.test.tsx` (novo: CA1 a CA8).
- Conferência do smoke por arquivo (plan, "Gates"): `report.json` novo, PNGs = a vigente na main + 0, zero `"ok": false`.

## Relatório final
Arquivos alterados; resultado dos gates com as contagens do smoke; divergências escolhidas contra os quadros 03 e 04, se houver. Não commitar.
