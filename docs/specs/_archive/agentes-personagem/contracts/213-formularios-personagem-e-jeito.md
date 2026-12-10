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

## Adendo 1

Da coordenadora, em 10/12/2026.

- A1. O formulário nunca manda um `character` fora do catálogo: o seletor só oferece as chaves de `personagens.ts`. "Sem personagem" (se o mockup tiver essa opção) manda o campo como o esquema de entrada do 210 espera para limpar (confira se é `null` ou ausência) e isso é provado por teste.
- A2. Editar um agente que já tem `character`, `fromTemplate` e `tone` e salvar sem mexer neles preserva os três no pedido de salvar. Teste nos dois formulários. (A função que monta o pedido a partir do agente em `AtendimentoTab.tsx` é do contrato 212, que já recebeu a ordem de passar `character` e `fromTemplate` ao formulário; do seu lado, o `AtendimentoAgentForm` tem de aceitar esses valores iniciais e devolvê-los. Se o formulário hoje não tiver por onde receber os dois, acrescente as props e diga no relatório a assinatura exata, para a coordenadora conferir o encaixe com o 212.)
- A3. O campo "Jeito" é texto livre com contador e limite na tela iguais aos do esquema; acima do limite o botão de salvar não manda o pedido e a mensagem de erro é a do contrato. Os atalhos de Jeito (se o contrato tiver) só preenchem o campo; não gravam nada sozinhos.
- A4. Acessibilidade do seletor de personagem: é um grupo de opções navegável por teclado (setas e Tab como o contrato mandar), cada opção com nome acessível (o nome do personagem), a escolhida marcada com `aria-checked` ou `aria-pressed` conforme o padrão já usado no app para grupos assim; foco visível pelos tokens.
- A5. Smoke: neste contrato você NÃO edita `src/main/smoke.ts`. O smoke existente abre e preenche os formulários de agente das Automações e do atendimento (procure com `grep -n "agent-form\|data-agent-form\|atendimento-agent-form\|AgentForm\|agent-save\|Salvar agente" src/main/smoke.ts | head -60` e leia os trechos). Preserve cada `data-*`, cada rótulo de campo, cada texto de botão e a ordem dos campos que o smoke usa para preencher. Liste no relatório o que o smoke lê ou preenche nos dois formulários e confirme, item por item, que continua lá. Se o campo novo ficar no meio de campos que o smoke preenche por posição, PARE e relate.

## Adendo 2 (10/12/2026)

Devolução única da coordenadora, depois da revisão cega.

- B1. A sugestão acompanha a troca de personagem num agente NOVO. Hoje, num agente novo, escolher a Coruja preenche o nome "Cora" e o jeito dela; escolher depois o Tucano deixa "Cora" e o jeito da Coruja, porque os campos já não estão vazios. Quem está só olhando os personagens fica com o nome e o jeito do primeiro em que clicou. Decisão (vale acima da letra do CA2): em `escolherPersonagem`, para agente novo (`id === null`), o Nome é trocado pela sugestão do personagem novo quando está vazio OU quando ainda é exatamente a sugestão do personagem anterior (o texto que o próprio seletor pôs); o mesmo, de forma independente, para o Jeito (nas Automações) e para o Tom (no atendimento). Campo que a pessoa editou (diferente da sugestão do personagem anterior, mesmo que por um caractere) nunca é sobrescrito. Trocar para "Sem personagem" não apaga nada. Agente existente (`id` preenchido): nada muda, nunca sobrescreve. A comparação usa os textos do catálogo/D9 do personagem anterior, sem guardar estado extra se der; se precisar de estado, que seja local ao formulário.
  Testes: (a) novo, Coruja → Tucano sem mexer: nome e jeito viram os do Tucano; (b) novo, Coruja, a pessoa muda o nome para "Minha Cora", → Tucano: o nome fica "Minha Cora" e o jeito (não editado) vira o do Tucano; (c) novo, Coruja, a pessoa edita o jeito, → Tucano: o jeito fica, o nome troca; (d) novo, Coruja → "Sem personagem": nome e jeito ficam; (e) existente com nome igual à sugestão do personagem atual, → outro personagem: nada muda; (f) o mesmo que (a) no formulário de atendimento com o tom. Os testes do CA2 que já existem continuam passando (ajuste só o que esta decisão muda, e diga qual).
- B2. Escolher "Sem personagem" abre o bloco "Ícone e cor". A dica diz que o ícone e a cor valem quando o agente está sem personagem; quando a pessoa marca "Sem personagem" o bloco tem de abrir sozinho (ela acabou de dizer que vai usar ícone e cor). Escolher um personagem depois NÃO fecha o bloco sozinho (não mexer no que a pessoa abriu). O botão de abrir e fechar continua funcionando nos dois sentidos, com `aria-expanded` coerente. O bloco fechado continua com `hidden` e no documento (o smoke clica nele). Teste: estado inicial com personagem = fechado; depois de escolher "Sem personagem" = `aria-expanded="true"` e sem `hidden`.
