# Contrato 236 — Smoke, documentação e fechamento do histórico detalhado

Feature: atendimento-historico-detalhado · Wave: 5 · Depende de: 233, 234, 235
Constituição: `~/CLAUDE.md`, `README.md`, `docs/telas/README.md`. Caminhos relativos a
`apps/desktop/` quando não começam por `docs/`.

## Contexto mínimo

A versão 0.34.0 passa a registrar cada atendimento do WhatsApp (desfecho, motivo, espera, tema) e a
mostrá-lo no painel Atendimento da conversa e no Histórico das Automações. O código está pronto
(contratos 227 a 235). Falta provar de ponta a ponta no smoke, tirar os prints das duas telas e
alinhar a documentação. Você **não roda o smoke**: a coordenação roda no gate da wave. Escreva as
verificações lendo com cuidado como os grupos vizinhos (`atendimentoChecks`, `ritmoChecks`,
`recuperacaoChecks`) injetam mensagem (`ctx.whatsapp.fake('incoming', …)`), esperam (`waitFor`),
leem canal (`invoke`) e tiram print.

Desenho aprovado: `docs/specs/atendimento-historico-detalhado/mockups/png/` (01 a 09).

## Superfície

- `src/main/smoke.ts`: grupo novo `atendimentosChecks`, depois do `recuperacaoChecks`, e
  `expectedShots`.
- `README.md` (raiz), `resources/assistente/guia-do-app.md`.
- `docs/telas/README.md`, `docs/telas/artboards/` (dois quadros novos e os existentes que mostram a
  tabela antiga), `docs/telas/canvas.json`.
- Na pasta da spec: `notas-release.md` e `auditoria-prints.md` (novos).

## Critérios de aceite

### Smoke

O grupo cria o seu próprio agente de atendimento e liga a conversa de uma pessoa fictícia que os
outros grupos já usam (Ana Souza), em modo automático, e no fim desfaz tudo.

- CA1 `desde`: depois de ligar, o painel mostra `data-atendimento-desde` com um texto que casa com
  `^Atendendo desde \d{2}/\d{2} às \d{2}:\d{2}\. Mensagens anteriores não são respondidas\.$`.
- CA2 `respondeu` (passo 2 da spec): o contato manda duas mensagens seguidas e o agente responde.
  Pelo canal `'scribe:atendimentos-list'` com a conversa: existe um atendimento `respondeu` com
  `mensagens: 2`, `tema` não vazio e `respondidoEm` maior ou igual a `chegouEm`. No painel: um item
  `data-atendimento-item="respondeu"` com o tema e "2 mensagens", e `data-atendimento-espera=
  "encerrada"`.
- CA3 `pausaDoDono` (passo 3): sai uma mensagem minha na conversa (`fromMe: true`) e o contato
  escreve de novo. Pelo canal: um atendimento `nao-respondeu` com `semResposta: 'dono-respondeu'` e
  `ate` preenchido, sem `encerradoEm`. No painel: o item mostra uma frase que casa com
  `^você tinha respondido há pouco \(pausa até \d{2}:\d{2}\)$` e `data-atendimento-espera=
  "correndo"`. Nenhuma resposta do agente saiu para essa mensagem.
- CA4 `historico` (passo 6): nas Automações, aba Atendimento, com o filtro da pessoa e o desfecho
  "Não respondeu": a tabela tem só linhas `data-atendimento-log-row="nao-respondeu"` dessa conversa;
  o número de "chegaram" da peça `data-atendimento-totais` é igual ao número de linhas; "Limpar
  filtros" está visível.
- CA5 `abrir` (R9): clicar na linha do CA4 leva à rota do WhatsApp, com a conversa da pessoa aberta
  e um elemento com `data-whatsapp-message-foco`.
- CA6 `privado`: o arquivo `whatsapp/atendimentos.jsonl` do `userData` do smoke existe, tem modo
  `0600` e não contém nenhum dos textos das mensagens que o grupo injetou nem das respostas.
- CA7 `travado`: com o app bloqueado, `'scribe:atendimentos-list'` é recusado (use o mesmo jeito
  que os outros grupos usam para conferir canal travado; se o smoke já calcula a contagem a partir
  de `WHEN_LOCKED`, não escreva número literal).
- CA8 `limpo`: no fim, o agente e o vínculo criados pelo grupo não existem mais e o estado do
  atendimento volta ao de antes do grupo (compare como o `recuperacaoChecks.limpo` compara).
- CA9 prints, seis: `whatsapp-atendimentos-painel-light`, `whatsapp-atendimentos-painel-dark`,
  `whatsapp-atendimentos-mensagem-light` (depois do CA5), `automacoes-atendimentos-historico-light`,
  `automacoes-atendimentos-historico-dark`, `automacoes-atendimentos-filtrado-light`.
  `expectedShots` sobe 6 (de 372 para 378), com o comentário da soma atualizado.
- CA10: nenhuma verificação existente de outro grupo muda; o grupo novo não depende do relógio de
  parede além do que os vizinhos já dependem (use a escala de tempo do smoke, nunca `wait` longo
  fixo quando há condição para esperar).

### Documentação

- CA11 `README.md`, seção "Atendimento no WhatsApp (por sua conta e risco)": o trecho do histórico
  passa a dizer que há uma linha por atendimento, com desfecho, espera, tema e motivo, filtros por
  pessoa, agente, desfecho e período, e que clicar abre a conversa na mensagem; o painel da conversa
  mostra desde quando o agente atende e os atendimentos daquela pessoa. Uma frase diz que o tema é
  escrito pelo agente e fica só neste Mac. Em "Privacidade e segurança", a tabela ganha (ou a linha
  do atendimento passa a citar) o arquivo dos atendimentos com o tema.
- CA12 `guia-do-app.md`: em "Automações" (item Atendimento) e em "WhatsApp" (parágrafo do
  Atendimento), o texto descreve as telas novas com os nomes exatos dos rótulos ("Atendimentos desta
  conversa", "Histórico", "Todas as pessoas", "Todos os agentes", "Todos os desfechos", "Hoje", "7
  dias", "30 dias", os seis desfechos e as frases dos motivos); some "N respostas hoje"; sai a
  descrição das linhas "Pausou" e "Retomado por você" como linhas do histórico. Em "Privacidade",
  a frase do atendimento cita o tema.
- CA13: os dois documentos dizem, com estas ideias: conversa ligada antes da 0.34.0 só mostra
  "Atendendo desde" depois de desligar e ligar de novo; registros de antes da atualização aparecem
  sem espera e sem tema.
- CA14 `docs/telas`: dois quadros novos (`WhatsAppAtendimentosConversa.dc.html` e
  `AutomacoesAtendimentosHistorico.dc.html`) no molde dos artboards existentes, apontando para os
  prints do CA9 e para a spec **no caminho arquivado**
  (`docs/specs/_archive/atendimento-historico-detalhado/`); `docs/telas/README.md` e `canvas.json`
  atualizados (117 quadros); os quadros que hoje mostram a tabela antiga
  (`AutomacoesRitmoHistorico` e os que citarem o histórico) têm a legenda corrigida.

### Fechamento

- CA15 `notas-release.md`: frontmatter `versao: 0.34.0`, `data`, `semana`; texto para quem usa, em
  português direto, sem jargão interno, com "O que muda" e "Limites conhecidos". Limites que têm de
  constar: conversa já ligada sem "Atendendo desde" até religar; linhas "Pausou" e "Retomado por
  você" deixam de ser linhas; a resposta que ainda está agendada não aparece; voltar para a 0.33.0
  esconde o histórico detalhado, que reaparece ao atualizar, com um buraco no período; tema só a
  partir desta versão. Nenhuma afirmação que o smoke ou um teste não cubra (diga "não verificado"
  onde for o caso, por exemplo "mensagem antiga com o app fechado", que só tem teste de serviço).
- CA16 `auditoria-prints.md`: tabela dos seis prints do CA9 contra os quadros do desenho aprovado,
  com o que conferir em cada um (a coordenação revê com os PNGs reais depois do gate).

## Invariantes

- Nenhum arquivo de `src/` fora de `src/main/smoke.ts` muda. Nenhum teste muda.
- Os prints e as verificações que já existem continuam com os mesmos nomes.

## Fora de escopo

- Mover a spec para `_archive` e gerar a versão (a coordenação faz depois do gate).
- Teste navegado e apresentação do cliente.

## Gates

`pnpm --filter @meeting-scribe/desktop typecheck`, `lint`, `test`, `build`, todos verdes. Não rodar
smoke. Não commitar.
