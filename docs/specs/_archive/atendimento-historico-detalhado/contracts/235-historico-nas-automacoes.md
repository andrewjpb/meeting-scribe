# Contrato 235 — Histórico do atendimento nas Automações: uma linha por atendimento

Feature: atendimento-historico-detalhado · Wave: 4 · Depende de: 230, 232 · Desenho aprovado
Constituição: `~/CLAUDE.md`, `README.md`, `docs/specs/desktop-shell/design.md`,
`docs/telas/README.md`. Caminhos relativos a `apps/desktop/`.

## Contexto mínimo

A tabela "Histórico" da aba Atendimento das Automações (`AtendimentoLog.tsx`, montada em
`AtendimentoTab.tsx`) hoje tem uma linha por ação do agente. Passa a ter uma linha por atendimento,
com filtros e totais. Desenho aprovado pelo Andrew em 10/12/2026: quadros 05 a 09 de
`docs/specs/atendimento-historico-detalhado/mockups/` (`AtendimentosHistorico.html` e
`png/05-historico-7-dias.png`, `06-historico-filtrado.png`, `07-historico-vazio.png`,
`08-historico-1120.png`, `09-historico-escuro.png`). **Os textos fixos, a ordem e as larguras são
os do desenho**; onde este contrato e o desenho divergirem, pare e relate.

Já existem: o store com `atendimentos`, `atendimentosTotal`, `totais`, `filtros`,
`loadAtendimentos`, `setFiltros`, `limparFiltros` (contrato 232), as frases de
`src/shared/atendimento-texto.ts`, as peças `Desfecho`, `Espera`, `Totais`
(`AtendimentoPartes.tsx`) e a navegação com `WhatsAppNavigationState.messageId` (contrato 230).

## Superfície

- `src/renderer/src/features/atendimento/AtendimentoLog.tsx`, `AtendimentoTab.tsx` e `format.ts`
  (tirar o que ficar sem uso; o lint decide).
- `src/main/smoke.ts`: **só** adaptar as verificações que já leem esta tabela
  (`data-atendimento-log*`: o passo `historico` de `atendimentoChecks`, o `historico` de
  `ritmoChecks` e qualquer outra) para afirmarem os fatos equivalentes na tabela nova. Nenhuma
  verificação nova, nenhum print novo, `expectedShots` igual. Você não roda o smoke: a coordenação
  roda no gate da wave; escreva com cuidado, lendo o roteiro de cada grupo para saber quais
  atendimentos existem naquele ponto.
- Testes em `test/renderer/` (há `atendimento-format.test.ts`; não há teste de renderização da
  tabela hoje: criar).

## Critérios de aceite

- CA1 (R8): A seção tem o título "Histórico", a frase à direita "Uma linha por atendimento. Clique
  para abrir na conversa.", os filtros, a peça `Totais` e a tabela (`data-atendimento-log`) com as
  colunas Quando, Pessoa, Agente, Desfecho, Espera, Tema, Detalhe e a seta.
- CA2: Cada linha (`data-atendimento-log-row={desfecho}`, `data-atendimento-log-chat={chatId}`)
  mostra: quando (`logWhen` de `chegouEm`); a pessoa (`chatLabel`, como hoje); o agente (nome, ou
  "Agente excluído"); a peça `Desfecho`; a peça `Espera` no modo `curto`; o `tema` ou "—"; o
  `textoDetalhe`. Linha `nao-respondeu` traz `data-atendimento-log-motivo={semResposta}`. Linha
  `antigo` tem o detalhe apagado (`--text-muted`).
- CA3 (filtros): três `Select` (pessoas: "Todas as pessoas" mais as conversas com vínculo ou com
  atendimento carregado; agentes: "Todos os agentes" mais os agentes de atendimento; desfechos:
  "Todos os desfechos" mais os seis) e o período em `Segmented` (Hoje, 7 dias, 30 dias). Cada
  mudança chama `setFiltros`. Filtro ativo fica com a borda em `--accent`. Com algum filtro além do
  período, aparece "Limpar filtros", que chama `limparFiltros`.
- CA4 (totais): a peça `Totais` mostra os `totais` do store, que já seguem os filtros.
- CA5 (R9): Linha com `abrirEm` é clicável e alcançável por teclado (Enter); no hover o fundo é
  `--bg-sunken` e a seta vai a `--accent`. Clicar navega para `ROUTE_PATHS.whatsapp` com
  `{ chatId, messageId: abrirEm }`. Linha sem `abrirEm` não tem seta nem clique.
- CA6 (vazio): sem nenhum atendimento e sem filtro, o texto de vazio de hoje
  (`data-atendimento-log-empty`); com filtro e sem resultado, "Nenhum atendimento com estes
  filtros." e "Limpar filtros" (quadro 07).
- CA7 (corte): com `atendimentosTotal` maior que a lista, o rodapé diz "Mostrando os N mais
  recentes de T."
- CA8 (largura): `table-layout: fixed`; Quando 104 px, Pessoa 120, Agente 72, Desfecho 148, Espera
  84, seta 22; Tema e Detalhe dividem o resto. Pessoa e Agente cortam com reticências numa linha;
  Tema quebra em até 2 linhas e corta; Detalhe em até 3. A tabela nunca passa da largura do
  conteúdo. Em 1120 px os filtros cabem numa linha; entre 900 px (largura mínima da janela) e 1120
  os filtros quebram para a linha de baixo e a tabela continua sem rolagem horizontal.
- CA9 (ao vivo): com a aba montada, `loadAtendimentos` roda ao montar e a cada
  `'scribe:atendimento-changed'`; a espera correndo se atualiza com `useAtendimentoNow`.
- CA10: Vindo do painel por "Ver histórico", a tabela abre já filtrada pela pessoa (o store cuida;
  aqui só se confere que o `Select` de pessoas mostra a pessoa).
- CA11: Nenhuma célula mostra texto de mensagem nem telefone quando a conversa tem nome.
- CA12: Só tokens de `tokens.css`; sem sombra, raio até 6 px, sem pílula; legível no escuro.
- CA13 (smoke adaptado): as verificações adaptadas afirmam, pelo menos: a linha da resposta do
  agente com desfecho `respondeu`, pessoa "Ana Souza" e o agente do roteiro; a proposta com desfecho
  `propos` e detalhe "você enviou a proposta"; a mensagem que chegou durante a pausa do dono, se o
  roteiro tiver uma, como `nao-respondeu`; os motivos de limite e de silêncio do grupo do ritmo
  como `data-atendimento-log-motivo` `limite` e `fora-do-horario`; e nenhuma célula com texto de
  mensagem. Se algum fato de hoje não tiver equivalente na tabela nova (ex.: a linha "Pausou"),
  troque pela afirmação equivalente mais próxima e diga qual no relatório.

## Invariantes

- Os cartões dos agentes acima do histórico, "Pausar todos" e o resto da aba não mudam.
- `AtendimentoPanel.tsx`, `WhatsAppScreen.tsx`, `atendimentoStore.ts`, `AtendimentoPartes.tsx` e
  `src/main/**` fora de `smoke.ts` não são tocados.
- O canal `'scribe:atendimento-log-list'` continua existindo (o painel ainda o usa para a marca do
  agente nos balões).

## Fora de escopo

- Paginação, exportar, gráficos; verificações e prints novos do smoke e documentação (contrato 236).

## Gates

`pnpm --filter @meeting-scribe/desktop typecheck`, `lint`, `test`, `build`, todos verdes. Não rodar
smoke. Não commitar.

## Adendo 1 (10/12/2026, antes da implementação; nomes reais do contrato 230)

- **CA5, o mecanismo:** a linha navega com `navigate(ROUTE_PATHS.whatsapp, { state: { chatId,
  messageId: abrirEm } })` (`WhatsAppNavigationState.messageId`, de `src/shared/routes.ts`). A tela
  do WhatsApp cuida do resto (carregar até a mensagem, rolar, realçar por 3 s); este contrato não
  chama nada da loja do WhatsApp.

## Adendo 2 (10/12/2026, na implementação; o que o contrato não fixava ou dizia errado)

- **Cor do detalhe da linha antiga (corrige o CA2):** `--text-faint`, como no desenho aprovado
  (`.faint`), e não `--text-muted`.
- **Onde fica `data-atendimento-log` (corrige o CA1):** na `<section>` do histórico, como hoje e
  como no desenho (o smoke rola até ele). A tabela leva `data-atendimento-log-table`.
- **Vazio (precisa o CA6):** "Nada aconteceu ainda." só com o período padrão (`7d`) e sem pessoa,
  agente nem desfecho. Com qualquer filtro ou com o período trocado, e nada achado, "Nenhum
  atendimento com estes filtros." com o "Limpar filtros". Nos dois vazios os totais não aparecem.
  O "Limpar filtros" da barra só aparece com filtro além do período.
- **Motivo na linha:** `data-atendimento-log-motivo={semResposta}` fica no `<tr>`. Cada célula leva
  `data-atendimento-log-cell="quando|pessoa|agente|desfecho|espera|tema|detalhe"`.
- **Detalhe:** o texto vem de `textoDetalhe` (motivo antes de "N mensagens"), como no contrato 232.
- **Aceito como está:** o período usa o `Segmented` do app (28 px; o desenho tem 32); só Enter abre
  a linha pelo teclado; a aba deixa de chamar `loadLog` (o histórico lê sozinho).
- **Superfície ampliada:** `test/renderer/atendimento-panel-ritmo.test.tsx` pode perder os blocos
  que renderizavam a tabela antiga (contratos 206 e 220), desde que o que eles provavam continue
  provado por teste da tabela nova ou tenha deixado de existir (linha "pausou"/"retomado").
- **Smoke (CA13):** a verificação que separava "Horário de silêncio" de "Fora do horário" sai,
  porque os dois têm o mesmo motivo e o mesmo texto na tabela nova.
