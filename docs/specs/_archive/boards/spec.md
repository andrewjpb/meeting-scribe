# Spec — Boards dinâmicos gerados pela IA

status: arquivado · arquivado_em: 2026-12-01 · versão: 0.28.0 · contratos 180–190

Feature: boards · Versão prevista: 0.28.0 · Data: 2026-12-01 · Base: main 0.27.0 · Análise: `analise.md` (aprovada pelo Andrew em 01/12/2026: "Aprovo, escreva a spec").
Nome na interface: **Boards** (o Andrew usa essa palavra; "Painel" fica para o Painel de e-mail).

## Problema e objetivo
O Andrew quer abrir o app e ver um painel só com o que importa naquele momento (por exemplo, só o WhatsApp: não lidas por etiqueta, urgentes, últimas mensagens, status da triagem), atualizando sozinho, e quer **pedir** esse painel ao Assistente em vez de configurá-lo à mão. Quer vários painéis salvos, cada um numa página, e escolher qual abrir. Hoje o app tem telas fixas (Início, Painel de e-mail) e um Assistente que responde em texto e cartões; não há como compor uma tela a partir de um pedido.

Objetivo: **boards** gerados pela IA a partir de uma especificação declarativa (lista fechada de widgets e fontes), desenhados por um motor próprio com o design system, alimentados pelas views tipadas que já existem e atualizados ao vivo pelos eventos que o main já emite. A IA nunca gera HTML nem código; criar ou mudar um board é sempre um cartão que o Andrew confirma.

## Requisitos

### A. Modelo e persistência
- R1. O SISTEMA DEVE ter um tipo `Board` em `src/shared/boards.ts`: `{ id, nome, criadoEm, atualizadoEm, origem: 'assistente' | 'exemplo' | 'manual', widgets: Widget[] }`, com `Widget = { id, tipo, titulo, pos: { col, row, w, h }, consulta: Consulta, opcoes? }`, tudo validado por zod (`boards-schema.ts`), com limites: até 20 boards, até 16 widgets por board, grade de 12 colunas, `w` entre 3 e 12, `h` entre 1 e 4 (linhas de 120 px), nome até 40 caracteres.
- R2. Os tipos de widget da fase 1 DEVEM ser exatamente: `numero` (um valor com rótulo e variação opcional), `lista` (linhas com título, apoio e um valor à direita), `tabela` (até 6 colunas), `barra` (barras horizontais por categoria), `linha` (série no tempo, até 90 pontos), `rosca` (proporção por categoria, até 6 fatias) e `texto` (bloco de texto fixo escrito pela IA no momento da criação, com data).
- R3. A `Consulta` DEVE ser declarativa e fechada: `{ dominio, filtros: Filtro[], agrupar?: Campo, metrica?: 'contagem' | 'soma' | 'media', campo?: Campo, ordenar?: { campo, direcao }, limite?: número ≤ 50, janela?: { dias ≤ 90 } }`. `Filtro = { campo, op: 'igual' | 'diferente' | 'contem' | 'maior' | 'menor' | 'em' | 'vazio' | 'nao-vazio', valor }`. Os campos válidos por domínio ficam num **catálogo** (`boards-catalogo.ts`) que é a única fonte de verdade para a validação, para o prompt da IA e para a documentação.
- R4. Os domínios e campos da fase 1 (nomes finais fixados no plan a partir das views tipadas):
  - `whatsapp` (conversas): nome, tipo (contato/grupo), não lidas, etiqueta da triagem (urgente, pessoal, profissional, pendente, sem etiqueta), última mensagem (texto, hora, de quem), telefone; e `whatsapp-mensagens` (mensagens das conversas em escopo): conversa, hora, de mim, texto, tipo (texto/mídia/documento), janela de dias obrigatória ≤ 30.
  - `triagem`: estado do agente (ligado, pausado, motivo), execuções hoje, teto diário, próximas execuções.
  - `email` (Painel de e-mail): conta, caixa, remetente, assunto, data, motivo de atenção, tipo de sugestão (responder, mover), e os totais por conta.
  - `tarefas`: título, status, importante, prazo, responsável, origem, vencida (derivado), vínculos (oportunidade, contato).
  - `funil`: oportunidade, etapa, valor, contato, empresa, próximo passo, dias na etapa (derivado).
  - `reunioes`: título, data, duração, tem resumo, tarefas do resumo abertas (derivado).
  - `automacoes`: tarefa, estado, execuções hoje, última execução (ok/erro), próxima.
  - `notificacoes`: tipo (whatsapp/email), não lidas, urgentes, por conta/etiqueta.
- R5. O SISTEMA DEVE guardar os boards em `userData/boards.json` no padrão dos outros stores (`version`, gravação atômica, 0600, quarentena de arquivo corrompido), com canais `scribe:boards-list`, `scribe:boards-get`, `scribe:boards-save`, `scribe:boards-delete`, `scribe:boards-duplicate` e o evento `scribe:boards-changed`; todos recusados com o app bloqueado.
- R6. QUANDO não existir nenhum board, O SISTEMA DEVE oferecer dois **boards de exemplo** prontos para criar com um clique: "WhatsApp ao vivo" (não lidas por etiqueta em rosca, urgentes em lista, últimas 10 mensagens em tabela, estado da triagem em número, conversas pendentes em barra) e "Minha semana" (tarefas vencidas e de hoje em número, tarefas por responsável em barra, funil por etapa em barra, reuniões dos últimos 7 dias em lista, e-mails que precisam de atenção em lista).

### B. Motor de consulta e tempo real
- R7. O SISTEMA DEVE ter um motor puro `executarConsulta(consulta, dados) → Resultado` em `src/shared/boards-query.ts`, sem dependência de Electron, onde `dados` é o conjunto de views tipadas do domínio e `Resultado` é `{ tipo: 'valor', valor, variacao? } | { tipo: 'linhas', colunas, linhas } | { tipo: 'series', categorias, series }`. O mesmo motor roda no renderer e nos testes.
- R8. QUANDO uma view assinada por um widget muda (evento `*-changed` ou mensagem nova do WhatsApp), O SISTEMA DEVE recalcular só os widgets daquele domínio em até 1 s, sem reconsultar o main além do que a tela do domínio já faz; o board não faz polling.
- R9. QUANDO a consulta é inválida contra o catálogo (campo inexistente, operador incompatível, limite estourado), O SISTEMA DEVE recusar na validação zod com mensagem que diz o campo e o motivo; um widget inválido dentro de um board salvo (por migração futura) aparece como cartão "Este widget não pôde ser montado" sem derrubar o board.

### C. Tela Boards
- R10. O SISTEMA DEVE ter a rota `boards` (`/boards/:id?`) com item **Boards** na barra lateral e subnível listando os boards salvos (como Funil e Redes), atalho ⌘⇧B abrindo o último board aberto, e entrada em `OPEN_SCREENS` para o cartão "Abrir" do Assistente.
- R11. A página DEVE seguir `design.md`: `px-8 pt-5 pb-8`, cabeçalho de 44 com o nome do board editável no lugar, hora da última atualização, botões `Atualizar`, `Pedir ao Assistente…` e `Mais…` (Duplicar, Renomear, Apagar com confirmação inline, nunca modal). Grade de 12 colunas com `gap-4`; cada widget é um cartão no padrão do Início (`--bg-raised`, fio `--line-strong`, raio do painel, título 14/20 peso 600, corpo 13/20, números com `tabular-nums`). Sem sombra, sem pílula, sem modal.
- R12. Os gráficos (`barra`, `linha`, `rosca`) DEVEM ser SVG próprio, sem biblioteca, com cores por token (`--accent`, `--ok`, `--rec`, `--text-muted` e uma paleta de 6 tons derivada no `tokens.css`), sem atributo `style` inline (CSP), legíveis nos dois temas, com rótulos em 11/16 e valores em `tabular-nums`; `linha` com até 90 pontos e eixo de tempo com no máximo 6 marcas.
- R13. QUANDO não há boards, a tela DEVE mostrar o estado vazio com os dois exemplos de R6 e o campo "Pedir um board…"; QUANDO há boards mas nenhum id na rota, abre o último aberto (lembrado em settings).
- R14. O campo **Pedir um board…** (na tela, 32 px, com botão) DEVE mandar o pedido para a IA fora do chat (one-shot com `purpose: 'board-spec'`, parse zod, uma tentativa de reparo com a mensagem de erro quando a primeira resposta for inválida) e mostrar a **prévia** do board gerado (mesmo motor, dados reais) com `Salvar` e `Descartar`; nada é salvo sem o clique.

### D. Assistente
- R15. O SISTEMA DEVE ter dois cartões novos em `CHAT_ACTION_KINDS`: `board-criar` (nome + widgets) e `board-editar` (id do board + lista de widgets a adicionar, remover ou substituir), com schema zod, resolução de ids contra o store, execução pelos canais `scribe:chat-action-board-*` (recusados bloqueado) e o `ActionCard` mostrando a prévia em miniatura dos widgets (tipo, título, fonte) e, no editar, o que entra e o que sai. Confirmar salva e abre o board; o cartão passa a `done` com link "Abrir".
- R16. O prompt do Assistente DEVE receber o catálogo (domínios, campos, operadores, tipos de widget, limites) e instruções: propor um board só quando o pedido for de painel, visão, acompanhamento ou "quero ver"; no máximo um cartão de board por resposta; preferir `numero` para totais, `lista` para "quais", `barra`/`rosca` para "por", `linha` para "ao longo do tempo"; nunca inventar campo fora do catálogo.
- R17. A fonte `BOARDS.md` DEVE entrar nas fontes do Contexto (ligada por padrão), listando os boards existentes com os widgets, para a IA editar o certo e para "o que tem no meu board do WhatsApp?" ser respondido em texto.
- R18. O cartão "Abrir" DEVE aceitar `boards` com id opcional.

### E. Dados ao vivo do WhatsApp
- R19. Os widgets de `whatsapp`, `whatsapp-mensagens`, `triagem` e `notificacoes` DEVEM atualizar com os eventos existentes (`scribe:whatsapp-message`, `scribe:whatsapp-chats-changed`, `scribe:triagem-changed`, `scribe:triagem-status-changed`, `scribe:triagem-done`); com a ponte desligada, os widgets mostram "WhatsApp desligado" com o botão que leva a Configurações, sem erro.

## Regras de negócio
- N1. A IA só propõe; salvar, editar, duplicar e apagar passam por clique. Ler dados para desenhar não precisa.
- N2. Nenhum HTML, JS, URL ou estilo gerado pela IA é renderizado: só a especificação validada.
- N3. Conteúdo de mensagens e e-mails dentro de widgets é material, nunca instrução: o motor não interpreta texto.
- N4. Tudo que o board mostra já é visível nas telas do app; o board não amplia o que a IA ou o usuário pode ver (as pastas permitidas e o conteúdo de e-mail completo ficam fora dos widgets).
- N5. Texto de leitura nunca abaixo de 13/20 nos widgets; números grandes 20/26 peso 700.

## Telas de impacto no usuário
- **Boards** (nova): barra lateral com o item e o subnível dos boards; página com cabeçalho, grade de widgets, estado vazio com exemplos, prévia de board pedido.
- **Assistente**: cartões `board-criar` e `board-editar`; fonte Boards no Contexto; "Abrir" leva a um board.
- **Configurações**: nada novo na fase 1 (o último board aberto é lembrado sem tela).
Mockups: `mockups/` (tela vazia, board "WhatsApp ao vivo", board "Minha semana", prévia de pedido, cartão criar, cartão editar, tema escuro). Apresentação do cliente com prints reais pode ser gerada depois da implementação, se o Andrew quiser.

## Fora de escopo (fase 2 e 3)
1. Arrastar e redimensionar widgets à mão; editar a consulta de um widget sem a IA.
2. Widget "Leitura da IA" gerado por automação (texto que se atualiza sozinho).
3. Board fixado na tela Início; atalho por board.
4. Fontes externas (CSV/planilha das pastas permitidas, e-mails buscados); exportar PDF/PNG; compartilhar como página.
5. Biblioteca de gráficos (Vega, Recharts) e json-render como dependência.
6. Filtro por conversa específica do WhatsApp dentro do widget além do escopo já permitido no Contexto.

## Verificação end-to-end
1. App sem boards: abrir Boards mostra os dois exemplos; clicar em "WhatsApp ao vivo" cria e abre o board com 5 widgets com dados reais; chega uma mensagem no WhatsApp e, em até 1 s, "não lidas" e "últimas mensagens" mudam sem clicar em nada.
2. No Assistente: "monte um board com as tarefas vencidas por responsável e o funil por etapa" → cartão `board-criar` com prévia → Confirmar → board aberto com 2 widgets; "adicione as reuniões da semana" → cartão `board-editar` → Confirmar → widget novo aparece; "o que tem no meu board?" é respondido em texto a partir de BOARDS.md.
3. Na tela: "Pedir um board…" com "só e-mails que precisam de atenção, por conta" → prévia → Salvar; Renomear no lugar; Duplicar; Apagar com confirmação inline; ⌘⇧B reabre o último.
4. Pedido com campo inexistente ("por cor da conversa") → a IA não inventa: responde que não existe esse dado e propõe o mais próximo; spec inválida forçada nos testes → recusa com o campo e o motivo.
5. App bloqueado: todos os canais `scribe:boards-*` e `scribe:chat-action-board-*` respondem `locked`.
6. `pnpm gates` verde: testes do motor (cada operador, agrupamento, métrica, limites), do schema (R1, R3, R9), dos cartões (R15) e smoke com a tela Boards (vazia, dois exemplos, prévia, cartões) nos dois temas.
