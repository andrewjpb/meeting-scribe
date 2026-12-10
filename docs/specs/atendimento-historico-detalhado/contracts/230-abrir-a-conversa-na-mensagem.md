# Contrato 230 — Abrir a conversa do WhatsApp numa mensagem

Feature: atendimento-historico-detalhado · Wave: 2 · Depende de: —
Constituição: `~/CLAUDE.md`, `README.md`, `docs/specs/desktop-shell/design.md`. Caminhos relativos a
`apps/desktop/`.

## Contexto mínimo

Outras telas vão precisar abrir uma conversa do WhatsApp já posicionada numa mensagem (o histórico
de atendimentos, contratos 233 e 234). Hoje a navegação (`WhatsAppNavigationState`, consumido em
`WhatsAppScreen()`) só leva à conversa; a rolagem até uma mensagem existe apenas dentro do
componente `Conversation`, como `scrollToMessage(messageId)`, usada pelas citações, e só entre as
mensagens já carregadas. A conversa abre com as últimas 50 e `loadOlder(chatId)` traz páginas de 50.

Este contrato cria só o mecanismo. Nenhuma tela o chama ainda, a não ser por teste.

## Superfície

- `src/shared/routes.ts`: `messageId?: string` em `WhatsAppNavigationState`.
- `src/renderer/src/features/whatsapp/whatsappStore.ts`: função nova
  `carregarAteMensagem(chatId, messageId): Promise<boolean>`.
- `src/renderer/src/features/whatsapp/WhatsAppScreen.tsx`: consumir `messageId` do estado de
  navegação e levar a conversa até a mensagem.
- Testes em `test/renderer/`.

## Critérios de aceite

- CA1: Dado a conversa `c1` aberta com 50 mensagens e a mensagem `m` entre elas, quando
  `carregarAteMensagem('c1', 'm')` roda, então devolve `true` sem chamar `loadOlder`.
- CA2: Dado `m` na terceira página antiga, então a função chama `loadOlder('c1')` até `m` estar na
  lista e devolve `true`; as páginas carregadas ficam na conversa.
- CA3: Dado `m` inexistente, então a função para quando `loadOlder` não traz mais nada, ou depois de
  20 páginas (constante nomeada), e devolve `false`. Não entra em laço.
- CA4: Dado um erro em `loadOlder`, então devolve `false` e a conversa continua utilizável.
- CA5: Dado `navigate(ROUTE_PATHS.whatsapp, { state: { chatId: 'c1', messageId: 'm' } })`, quando a
  tela abre, então a conversa `c1` fica selecionada e a mensagem `m` fica visível, com o mesmo
  destaque temporário que a citação aplica hoje (mesma função `scrollToMessage`, sem estilo novo).
- CA6: Dado o mesmo estado com `m` não encontrada, então a conversa abre no fim, como hoje, sem
  erro na tela e sem aviso novo.
- CA7: Dado estado de navegação sem `messageId`, então o comportamento é exatamente o de hoje
  (`chatId`, `text`, `aba`, `atendimento`).
- CA8: O mesmo pedido de navegação não é reaplicado quando a tela renderiza de novo nem quando
  chega mensagem nova (a regra de `seenKey` que já existe cobre também o `messageId`): depois de
  posicionada, a conversa não volta sozinha para a mensagem.
- CA9: Dois pedidos seguidos para a mesma conversa com `messageId` diferentes posicionam cada um na
  sua mensagem.

## Invariantes

- O clique numa citação continua funcionando como hoje.
- A busca (`hits`) continua abrindo só a conversa.
- Nenhum canal IPC novo; nenhuma mudança no main.
- Nenhuma cor, sombra, raio ou estilo novo.

## Fora de escopo

- Qualquer botão ou linha que dispare essa navegação (contratos 233 e 234).
- Buscar a mensagem no banco por id.

## Gates

`pnpm --filter @meeting-scribe/desktop typecheck`, `lint`, `test`, `build`, todos verdes. Não rodar
smoke. Não commitar.

## Adendo 1 (10/12/2026, antes da implementação; desenho aprovado pelo Andrew)

Erro do contrato: o CA5 falava em "o mesmo destaque temporário que a citação aplica hoje". Não
existe destaque hoje: `scrollToMessage` só rola. O desenho aprovado
(`docs/specs/atendimento-historico-detalhado/mockups/png/02-painel-clique-e-antigos.png`) mostra a
mensagem com uma faixa de realce. Passa a valer:

- CA5 (substitui): Dado `navigate(ROUTE_PATHS.whatsapp, { state: { chatId: 'c1', messageId: 'm' } })`,
  quando a tela abre, então a conversa `c1` fica selecionada, a mensagem `m` fica visível e o
  elemento da mensagem recebe o atributo `data-whatsapp-message-foco` por 3 segundos (constante
  nomeada), depois o perde sozinho.
- CA10 (novo): O realce é uma faixa na largura inteira da conversa, atrás do balão, com o fundo do
  token `--hl` de `tokens.css`, sem cor literal, sem sombra, sem raio e sem animação de entrada. O
  balão não muda de cor. Com `prefers-reduced-motion`, nada muda (não há animação).
- CA11 (novo): O clique numa citação continua só rolando, sem realce (invariante mantida). O realce
  é exclusivo da navegação com `messageId`.
- CA12 (novo): Trocar de conversa ou navegar de novo antes dos 3 segundos tira o realce da mensagem
  anterior; nunca há duas mensagens realçadas.
- Invariante "Nenhuma cor, sombra, raio ou estilo novo" passa a ser: nenhum estilo novo além da
  faixa de realce com `--hl`.
- Superfície: pode tocar o CSS do renderer onde os estilos da conversa do WhatsApp já vivem.
