# Contrato 234 — Painel Atendimento da conversa: "Atendendo desde" e os atendimentos da pessoa

Feature: atendimento-historico-detalhado · Wave: 4 · Depende de: 230, 232 · Desenho aprovado
Constituição: `~/CLAUDE.md`, `README.md`, `docs/specs/desktop-shell/design.md`,
`docs/telas/README.md`. Caminhos relativos a `apps/desktop/`.

## Contexto mínimo

O painel Atendimento de uma conversa do WhatsApp (`AtendimentoPanel.tsx`, aberto em
`WhatsAppScreen.tsx`) passa a mostrar desde quando o agente atende e a lista de atendimentos
daquela pessoa. Desenho aprovado pelo Andrew em 10/12/2026: quadros 01 a 04 de
`docs/specs/atendimento-historico-detalhado/mockups/` (`AtendimentosHistorico.html` e
`png/01-painel-atendimentos.png`, `02-painel-clique-e-antigos.png`, `03-painel-vazio.png`,
`04-painel-escuro.png`). **Os textos fixos, a ordem e o espaçamento são os do desenho**; onde este
contrato e o desenho divergirem, pare e relate.

Já existem: o canal `'scribe:atendimentos-list'` (contrato 228), as frases de
`src/shared/atendimento-texto.ts` e as peças `Desfecho`, `Espera`, `Totais` de
`AtendimentoPartes.tsx` (contrato 232), e a navegação até a mensagem com
`WhatsAppNavigationState.messageId` (contrato 230).

## Superfície

- `src/renderer/src/features/atendimento/AtendimentoPanel.tsx` (pode extrair a seção para um
  arquivo novo na mesma pasta, ex.: `AtendimentosDaConversa.tsx`).
- `src/renderer/src/features/whatsapp/WhatsAppScreen.tsx`: só o que for preciso para o painel
  receber os dados e pedir "ir para a mensagem".
- Testes em `test/renderer/`.

## Critérios de aceite

- CA1 (R6): Dado vínculo ligado com `ligadoEm` de 10/12 às 08:37, então a dica do interruptor
  "Atender esta conversa" é "Atendendo desde 10/12 às 08:37. Mensagens anteriores não são
  respondidas.", em `data-atendimento-desde`. A frase "N respostas hoje" deixa de existir no painel.
- CA2: Vínculo ligado sem `ligadoEm` (ligado antes desta versão): nenhuma dica de data. Vínculo
  desligado: a dica é a de hoje para esse estado.
- CA3 (R7): Dado uma conversa com vínculo (ligado ou não), o painel mostra, depois dos avisos e
  antes das opções do agente, a seção "Atendimentos desta conversa" (`data-atendimentos-conversa`)
  com: o período em `Segmented` (Hoje, 7 dias, 30 dias; começa em 7 dias), a peça `Totais` e a
  lista. Conversa sem vínculo salvo: a seção não aparece.
- CA4: A seção pede `'scribe:atendimentos-list'` com `{ chatId, periodo, limit:
  ATENDIMENTOS_LIST_MAX }`; trocar o período refaz o pedido; os totais mostrados são os da resposta.
- CA5: A lista vem do mais novo para o mais velho. Cada item (`data-atendimento-item={desfecho}`)
  tem: na primeira linha a peça `Desfecho` e, à direita, quando chegou (mesmo formato de data que o
  histórico já usa, `logWhen`); na segunda, o `tema`, ou o `textoMotivo` quando não há tema (até 2
  linhas); na terceira, em texto pequeno e apagado, a peça `Espera`, o `textoMensagens` e, se a
  segunda linha foi o tema, o `textoMotivo`, unidos por " · " e sem partes vazias.
- CA6 (N4): Item `antigo` mostra o desfecho, quando, e a frase "Registro de antes da atualização,
  sem espera e sem tema.", sem a terceira linha.
- CA7: Com mais de 4 atendimentos, aparecem os 4 primeiros e o link "Mostrar mais N"
  (`data-action="atendimentos-mais"`), que abre a lista inteira e vira "Mostrar menos".
- CA8 (vazio): sem atendimento no período, a seção mostra o texto de vazio do quadro 03 do desenho
  e nenhum total.
- CA9 (R9): Item com `abrirEm` é um botão (foco por teclado, Enter e espaço), com a seta à direita;
  no hover o fundo é `--bg-sunken` e a seta vai a `--accent`. Clicar leva a conversa até a mensagem
  `abrirEm` pelo mecanismo do contrato 230 e marca o item como o atual
  (`data-atendimento-item-atual`). Item sem `abrirEm` não é botão e não tem seta.
- CA10 (ao vivo): a lista é pedida de novo quando chega `'scribe:atendimento-changed'` desta
  conversa e quando sai mensagem minha nela, como `useAtendimentoChatLog` já faz. A espera que está
  correndo se atualiza com o relógio de 30 s que o painel já usa (`useAtendimentoNow`).
- CA11: Pedido com `{ ok: false }` mostra a seção com a mensagem de erro do padrão do painel e não
  quebra o resto do formulário.
- CA12: "Ver histórico" continua levando às Automações com a pessoa filtrada.
- CA13: Nada cortado nem sobreposto com o painel na largura atual, no claro e no escuro; só tokens
  de `tokens.css`; sem sombra, raio até 6 px, sem pílula.

## Invariantes

- O formulário do vínculo, a nota da pausa com "Retomar agora", a nota "Só responde com o app
  aberto…", Salvar e Cancelar não mudam.
- `useAtendimentoChatLog` e a marca do agente nos balões (`agentMessageIds`) continuam como estão.
- `AtendimentoLog.tsx`, `AtendimentoTab.tsx`, `format.ts`, `atendimentoStore.ts`,
  `AtendimentoPartes.tsx`, `src/main/**` e `src/main/smoke.ts` não são tocados.

## Fora de escopo

- Mostrar a resposta que ainda está agendada; paginação além de `ATENDIMENTOS_LIST_MAX`; smoke,
  prints e documentação (contrato 236).

## Gates

`pnpm --filter @meeting-scribe/desktop typecheck`, `lint`, `test`, `build`, todos verdes. Não rodar
smoke. Não commitar.

## Adendo 1 (10/12/2026, antes da implementação; nomes reais do contrato 230)

- **CA9, o mecanismo:** o painel fica dentro da tela do WhatsApp com a conversa já aberta, então
  não navega: chama `irParaMensagem(chatId, abrirEm, vigente)` de `whatsappStore.ts`, que carrega
  as páginas antigas até a mensagem (teto de 20), a realça por 3 s (`data-whatsapp-message-foco`) e
  não faz nada visível se não achar. `vigente` é a função que diz se a conversa continua aberta
  (o componente `Conversation` já passa uma; o painel usa o mesmo critério). Clicar em outro item
  troca o realce; nunca há dois.
- **CA9, o item atual:** `data-atendimento-item-atual` fica no último item clicado enquanto a
  conversa estiver aberta; sai ao trocar de conversa. Não depende do relógio de 3 s do realce.

## Adendo 2 (10/12/2026, na implementação; o estado vazio)

O quadro 03 do desenho mostra a conversa que **nunca teve** atendimento: só a frase, sem período e
sem totais. O contrato (CA3 e CA8) não separava esse caso de "nenhum atendimento neste período",
que o desenho não cobre. Fica assim:

- **CA8a (nunca houve):** quando o período pedido vem vazio, a seção faz um segundo pedido com
  `{ chatId, periodo: 'tudo', limit: 1 }`. Se também vier vazio, vale o quadro 03 à risca: só o
  título e a frase "Nenhum atendimento ainda. Cada mensagem que <primeiro nome> mandar aparece aqui,
  com o que o agente fez e quanto esperou.", **sem** o período e sem totais
  (`data-atendimentos-vazio="nunca"`). A frase não usa "ele" nem "ela" (o app não sabe o gênero do
  contato); sem nome, "esta pessoa".
- **CA8b (nada neste período):** se o segundo pedido trouxer algum atendimento, o período continua
  visível, não há totais, e a frase é "Nenhum atendimento neste período."
  (`data-atendimentos-vazio="periodo"`), para a pessoa poder trocar para um período maior.
- O segundo pedido só acontece quando o primeiro vem vazio; segue a mesma proteção contra resposta
  fora de ordem e o mesmo tratamento de erro do primeiro.
- **Fixado o que o contrato não dizia:** vínculo desligado fica sem dica; "Atendendo desde" vem do
  vínculo salvo, não do rascunho; sem tema e sem motivo a segunda linha não aparece; a espera só
  entra na terceira linha quando existe; o botão do item é `data-action="atendimentos-abrir"`.
