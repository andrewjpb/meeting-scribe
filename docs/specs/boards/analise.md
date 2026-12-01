# Análise — Boards dinâmicos gerados pela IA

Data: 2026-12-01 · Base: main 0.27.0 · Pedido do Andrew: "quero chegar e meu board ver só as coisas do WhatsApp em tempo real, pedir ao Assistente um board personalizado, criar páginas de board e salvar para acessar as que eu quiser". Não é conversa: é um painel de verdade, dinâmico, integrado à IA que já existe.

## Resposta curta
É possível, e a maior parte da base já existe. O caminho que cabe no app (CSP sem HTML/JS gerado, design system, "nada sem clique") é: **a IA gera uma especificação JSON do board** a partir de uma lista fechada de widgets e fontes; **um motor próprio no renderer desenha** essa especificação com os componentes do design system; **os dados vêm das views tipadas que já existem** (WhatsApp, Email, Tarefas, Funil, Reuniões, Automações) e **atualizam ao vivo pelos eventos** que o main já emite. Nada de embutir uma ferramenta de BI inteira.

## O que já existe e será reaproveitado
| Peça | Onde | Como entra |
|---|---|---|
| IA devolvendo estrutura validada | cartões `lap-acao` + zod `discriminatedUnion` (`chat/actions.ts`); `runClaudeOneShot` com `parse` zod (`meetings/claude-one-shot.ts`, já usado pelo Painel de e-mail e pela triagem) | cartões `board-criar` e `board-editar` no Assistente; geração avulsa a partir da tela Boards |
| Dados tipados com evento de mudança | `WhatsAppChat`/mensagens + `scribe:whatsapp-*`; triagem (`scribe:triagem-*`); `EmailDashboardView` + `scribe:email-dashboard-changed`; `TarefasView`, `FunilView`, `InicioView`, `AutomationsStatus` com `*-changed` | cada widget é um seletor sobre uma view, assinando o evento: tempo real sem canal novo |
| Tempo real do WhatsApp no renderer | `useWhatsApp`, `useTriagem`, `useNotificacoes` (`montarNotificacoes`) | widgets de não lidas, urgentes, pendentes, por etiqueta, últimas mensagens |
| Tela com cartões e botão Atualizar | Início (`features/inicio/`), Painel de e-mail, Métricas do Redes (grade KPI `auto-fill` 160 px) | padrão visual dos widgets; Início pode ganhar um bloco "Board fixado" na fase 2 |
| Navegação em dois níveis | `SIDEBAR_SECTIONS` (Funil, Redes, Email), rotas `/x/:id?` | item Boards na barra com os boards salvos como subnível |
| Persistência | padrão `tarefas/store.ts` (`userData/*.json` com `version`, tmp+rename, 0600) | `userData/boards.json` |
| Cartão "Abrir" | `OPEN_SCREENS` | abrir um board pelo Assistente |

O que falta: biblioteca de gráfico (não há nenhuma), componentes genéricos de KPI, lista e tabela, e um motor de consulta (filtro, agrupamento, ordenação) sobre as views.

## Restrições que decidem a arquitetura
1. **CSP**: `script-src 'self'`, `style-src 'self'` sem `unsafe-inline`, sem iframe. HTML ou JS gerado pela IA não roda, e biblioteca que injeta `style="…"` inline quebra. Logo: **só especificação de dados, e gráficos em SVG com atributos ou classes**.
2. **Design system**: tokens, sem sombra/pílula/modal, controles 32, linhas 44/32, cartões do Início como referência. Um motor próprio obedece isso de graça; uma lib de BI, nunca.
3. **IA só propõe**: criar ou mudar um board é um cartão confirmado. Ler dados para desenhar não precisa de clique.
4. **Smoke**: cada tela nova entra em `SCREENS` com fixtures; boards de exemplo nas fixtures.

## Open-source avaliado
| Opção | O que é | Veredito |
|---|---|---|
| **json-render** (Vercel Labs, Apache-2) | "IA → JSON → UI": catálogo fechado de componentes, a IA só pode emitir spec dentro dele, renderer React mapeia para os seus componentes, com streaming | **É exatamente o padrão certo.** Adotar o padrão; a lib em si é pequena e pode ser usada ou copiada (avaliar na spec se o renderer dela aceita nossos componentes sem estilo inline) |
| **Vega-Lite** | gráficos por spec JSON, o mais usado para gráfico gerado por LLM (VegaChat) | Bom para a IA, mas o runtime Vega é pesado e desenha com estilo inline/canvas: conflito com a CSP e com o design. **Não na fase 1**; se um dia precisar de gráfico livre, entra isolado |
| Observable Plot / Recharts | Plot é API JS (a IA emitiria código, proibido); Recharts é componente React (serviria só como renderizador nosso) | Recharts é opção para os gráficos do motor, se não usar estilo inline; alternativa: SVG próprio para 4 tipos (barra, linha, rosca, faixa), que é pequeno e obedece os tokens |
| Perspective (FINOS) | grid e gráficos em tempo real (WASM) | Pesado, visual próprio, estilo inline; não |
| react-grid-layout (MIT) | arrastar e redimensionar widgets numa grade | **Fase 2**, para edição manual do layout |
| Grafana, Metabase, Superset, Wren AI | BI com servidor, embutido por iframe/SDK | Servidor, iframe (CSP) e visual próprio: não cabem num app local |
| VRYO, AI-Generative-Dashboard-Platform, AI-Native-Dashboard | projetos recentes de "dashboard por conversa" (o segundo usa json-render + ECharts; o terceiro é protótipo) | Referência de produto, não dependência |

## Arquitetura proposta
```
Assistente ──cartão board-criar/editar──▶ boards.json ◀── tela Boards (lista, abrir, duplicar, apagar, renomear)
     ▲                                        │
 one-shot "board-spec" (zod)                  ▼
     │                               Motor de boards (renderer)
 "crie um board com…"                  ├─ layout: grade 12 colunas, widgets com col/row/w/h
 (tela Boards ou chat)                 ├─ widgets: kpi · lista · tabela · barra · linha · rosca · texto
                                       └─ fonte: {dominio, consulta} → seletor sobre a view tipada + evento ao vivo
```
- **Especificação do board** (`shared/boards.ts`): `{id, nome, icone?, criadoEm, origem: assistente|manual, widgets: Widget[]}`; `Widget = {id, tipo, titulo, pos{col,row,w,h}, fonte: Consulta, opcoes}`; `Consulta = {dominio: whatsapp|email|tarefas|funil|reunioes|automacoes|notificacoes, filtros[], agrupar?, ordenar?, limite?, metrica?}`. Tudo zod, lista fechada de campos por domínio (a IA recebe o catálogo no prompt).
- **Motor de consulta** (`shared/boards-query.ts`, puro, testável): aplica a consulta sobre a view do domínio e devolve `{valor}` (kpi), `{linhas}` (lista/tabela) ou `{series}` (gráficos). Mesmo código no smoke com fixtures.
- **Tempo real**: o widget assina o store do domínio no renderer (já existentes) e recalcula; WhatsApp chega por `scribe:whatsapp-message`/`chats-changed`/`triagem-changed` em segundos, sem polling. Email e Painel pelo evento deles; Tarefas, Funil e Automações idem.
- **Geração pela IA**: (a) no Assistente, "monte um board só com o WhatsApp: não lidas por etiqueta, urgentes, últimas 10 mensagens e o status da triagem" → cartão `board-criar` com prévia do layout → Confirmar salva e abre; (b) na tela Boards, campo "Pedir um board…" chama `runClaudeOneShot` (purpose `board-spec`, parse zod, uma tentativa de reparo se inválido) e mostra a prévia antes de salvar; (c) "adicione um gráfico de tarefas vencidas por responsável" → `board-editar` com diff dos widgets.
- **Widget de texto da IA** (fase 2): bloco "Leitura do dia" gerado por uma tarefa das Automações (como o Painel de e-mail), com hora da última análise e botão Atualizar; nunca ao vivo, para não gastar modelo.
- **Gráficos**: SVG próprio para barra, linha, rosca e faixa de progresso, com cores por token e `tabular-nums`; sem biblioteca na fase 1.
- **Tela Boards**: item na barra lateral com subnível dos boards salvos (⌘⇧B abre o último); página `px-8 pt-5` com cabeçalho 44 (nome editável no lugar, "Atualizar", "Pedir ao Assistente", "Mais…": duplicar, apagar); grade 12 colunas com cartões no padrão do Início; estado vazio com os dois boards de exemplo ("WhatsApp ao vivo" e "Minha semana") para criar com um clique.

## Fases
| Fase | Entrega | Tamanho |
|---|---|---|
| 1 (0.28.0) | tipos + store + consulta; motor com 7 widgets; fontes WhatsApp, Email, Tarefas, Funil, Reuniões, Automações, Notificações; tela Boards com subnível; cartões `board-criar`/`board-editar`; one-shot da tela; 2 boards de exemplo; smoke e docs | ~8 contratos, 3 waves |
| 2 | editar layout à mão (react-grid-layout), editar consulta de um widget sem IA, widget "Leitura da IA" por automação, board fixado no Início, atalho por board | ~5 contratos |
| 3 | fontes externas (pasta permitida: CSV/planilha; e-mails buscados), exportar PDF/PNG do board, compartilhar como página | a definir |

## Riscos e respostas
- IA gera spec inválida: zod + mensagem de erro de volta ao modelo numa segunda tentativa; se persistir, cartão mostra o que ficou de fora.
- Consulta cara (muitas mensagens): consultas por conversa limitadas (`limite` máximo, janela de dias); o motor roda em memória sobre as views já carregadas.
- CSP: nenhuma dependência nova de gráfico na fase 1; se adotar json-render, validar que o renderer não injeta estilo inline (teste no smoke).
- Prints do smoke: 1 tela × 2 temas + estados (vazio, board WhatsApp, board semana, cartão no chat) ≈ +8 prints.

## Decisões que precisam do Andrew
1. Aprovar a arquitetura "spec JSON + motor próprio" (em vez de embutir BI ou Vega).
2. Escopo da fase 1 como acima (7 widgets, 7 domínios, sem arrastar à mão).
3. Nome na interface: "Boards" ou "Painéis" (o app já usa "Painel de e-mail").
