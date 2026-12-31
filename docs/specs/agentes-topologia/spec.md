---
feature: agentes-topologia
titulo: Topologia dos agentes no lugar dos cartões de Automações, com o estado ao vivo de cada agente, das conversas e do Assistente
status: aprovada
aprovada_em: 2026-12-31
desenho_aprovado_em: 2026-12-31
versao_alvo: 0.39.0
data: 2026-12-31
semana: 2026-W53
depende_de: nome-lap-workspace (0.36.0), whatsapp-enviar-documentos (0.37.0) e reuniao-compartilhar-arquivo (0.38.0) pela fila de versões
substitui: os cartões de agentes-personagem (0.32.0) nas abas Agentes e Atendimento
prototipo: https://claude.ai/artifact/BPnyuEayBEy8mWsAzR7CXw (fonte em ~/Documents/LAP/Entregas/meeting-scribe/2026-W53-topologia-dos-agentes/index.html)
---

# Spec — Topologia dos agentes

## Problema e objetivo

Hoje os agentes aparecem em duas grades de cartões com personagem ilustrado, uma na aba Agentes e outra na aba Atendimento, e o
Assistente fica em outra tela. Não existe lugar que mostre todos juntos, quem aciona quem, nem o que cada um está fazendo neste
instante. O visual dos cartões é lúdico, e o pedido é o oposto: uma tela de observação, limpa e técnica.

O objetivo é trocar as duas grades por um grafo vivo. Cada agente, conversa atendida e ferramenta em uso vira um nó; cada
acionamento real vira um pulso na ligação, na direção em que aconteceu; os agentes se agrupam por domínio; e o clique num nó
abre um painel com o que ele faz agora, os passos recentes, as métricas e as mesmas ações que o cartão tinha.

## Decisões já tomadas (Andrew, 31/12/2026)

- **D1. Paleta do app.** A tela usa só as cores que já existem em `tokens.css`, no claro e no escuro. Nenhuma cor nova.
- **D2. Substitui os cartões.** A topologia toma o lugar das grades das abas Agentes e Atendimento. Tudo que o cartão fazia
  passa a sair do painel de inspeção.
- **D3. Quatro lacunas entram nesta versão:** Assistente ao vivo, fila das execuções, triagem trabalhando e domínio do agente.
- A estética do protótipo (grafo de forças, nós geométricos, pulsos, névoa por domínio, painel lateral, fita de eventos) foi
  aprovada na paleta neutra. Como a escolha foi a paleta do app, o desenho final passou por mockup.
- **D4. Desenho aprovado** na paleta do app (`mockups/AgentesTopologia.html` e `mockups/png/`), com o "Pedir agora" recolhido
  numa linha só na aba Agentes.
- **D5. Quadros complementares aprovados** (12 a 18), com três ajustes: rótulos por prioridade (R14d), botão "Abrir o
  Assistente" (R22) e uma cor e um anel só para tudo que espera uma ação sua (R14, R14a).

## Como é hoje (levantamento de 31/12/2026, main `6c52870`)

- **Tela.** `AutomationsScreen.tsx` tem quatro abas: `agentes`, `tarefas` (Agendamentos), `execucoes`, `atendimento`. A aba e a
  execução aberta vivem na store (`automationsStore.ts`), sem rota por aba. "Pedir agora" e "Pausar todos os agendamentos" ficam
  no topo, nas quatro abas.
- **Cartões.** `CartaoAgente.tsx` nas duas grades, com avatar de 64 px, estado, última atividade e "Hoje". Ações: Editar,
  Duplicar, Excluir e, só quando a última execução falhou, "Ver em Execuções". Os formulários (`AgentForm`,
  `AtendimentoAgentForm`, até 760 px) e a galeria "Agentes prontos" abrem no lugar da grade.
- **Histórico de atendimentos.** `AtendimentoLog` fica abaixo dos cartões da aba Atendimento. A tabela tem 550 px de colunas
  fixas e não cabe num painel lateral.
- **Ao vivo.** `AgentesAoVivo` (`shared/agentes-ao-vivo.ts`, `main/agents/live.ts`, evento `scribe:agents-live-changed`, 250 ms)
  cobre Automações e Atendimento. Não cobre o Assistente, a fila das execuções nem a triagem em curso.
- **Hierarquia.** Não existe subagente nem orquestrador: a ferramenta `Task` é negada em toda sessão. As ligações reais são:
  agendamento → agente → execução → passo de ferramenta (`ChatStep`); agente de atendimento ↔ conversa (`AtendimentoBinding`);
  atendimento → dono (passagem, proposta); saída do agente (`AgentOutput`: conversa do Assistente, notificação, anotação,
  arquivo); Assistente → dono (aprovação de ferramenta de conector).
- **Domínio.** `Agent` e `AtendimentoAgent` não têm campo de domínio. O personagem tem `papel`, mas é opcional e só aparência.
- **Desenho.** `design.md` proíbe gradiente, sombra, raio acima de 6, pílula e cor fora das variáveis, e reserva a fonte
  monoespaçada para ids de modelo. O único canvas do renderer é `LevelTape.tsx`, que lê as cores das variáveis por
  `getComputedStyle`. Os gates 6/8 e 7/8 são buscas de texto e valem também para código de canvas.

## Requisitos

### A tela

- **R1.** A aba `agentes` (rótulo "Agentes") mostra a topologia no lugar da grade de cartões. A aba `atendimento` passa a se
  chamar "Atendimentos" e guarda só o Histórico de atendimentos, com um texto que aponta para a aba Agentes. Os ids das abas
  não mudam.
- **R2.** A topologia mostra, juntos: os agentes de Automações, os agentes de atendimento, as conversas ligadas a cada agente
  de atendimento, e três nós de núcleo — Assistente, Agendador e Você.
- **R3.** Cada tipo de nó tem forma própria: hexágono (núcleo), círculo (agente de Automações), losango (agente de
  atendimento), ponto (conversa), quadrado pequeno (ferramenta em uso). A forma diz o tipo; a cor e o movimento dizem o estado.
- **R4.** QUANDO um agente de atendimento tem mais de 12 conversas ligadas, O SISTEMA DEVE mostrar as 12 de atividade mais
  recente e um nó "+N" que, clicado, lista as demais no painel, da mais recente para a mais antiga, com a nota "O grafo
  mostra as 12 conversas de atividade mais recente. Quando uma destas recebe mensagem, ela volta para o grafo."
- **R5.** Os agentes se agrupam por domínio (R23 a R26) num campo de névoa sem borda, com o nome do domínio e a contagem de
  agentes. O núcleo fica fora dos domínios.
- **R6.** O grafo aceita arrastar um nó, arrastar o fundo para deslocar e rolar para aproximar. A posição não é gravada: ao
  reabrir a aba, o grafo se arruma de novo.
- **R7.** As faixas de recuperação e de agentes prontos e o botão "Pausar todos os agendamentos" continuam onde estão, acima
  do grafo. Só na aba Agentes, o "Pedir agora" fica recolhido numa linha (o agente escolhido e um campo curto) e abre ao
  clicar ou ao receber foco, com o mesmo comportamento, textos e canal de hoje; a resposta abre abaixo dele como hoje. Ele
  recolhe de novo ao perder o foco sem texto nem resposta, ou pelo "Fechar" da resposta. Nas outras três abas ele não muda.
- **R8.** Os botões "Agentes prontos" e "Novo agente" flutuam no alto do grafo, à esquerda, para não gastar altura; o botão
  "Lista" (P4) flutua à direita. O grafo vai de borda a borda da área, sem a margem lateral da página. "Novo agente" pergunta o tipo (de Automações ou
  de atendimento). Os dois formulários e a galeria continuam abrindo no lugar do grafo, com a largura de hoje, e voltam para o
  grafo ao salvar ou cancelar, com o agente salvo selecionado.

### Estados

- **R9.** O estado de cada nó usa os rótulos que o app já tem (`visaoAutomacao`, `visaoAtendimento`, `status.ts`): Trabalhando,
  Chamando, Pausado, Parado, Ligado; Respondendo, Passou para você; e, por conversa, atendendo, responde em instantes, propôs
  uma resposta, passou para você, pausado até HH:MM, fora do horário, desligado.
- **R10.** QUANDO um agente de Automações está rodando, O SISTEMA DEVE mostrar a fase a partir dos eventos da execução
  (`scribe:automation-event`): "pensando", "usando <ferramenta>" e "escrevendo".
- **R11.** QUANDO um passo de ferramenta começa, O SISTEMA DEVE criar um nó de ferramenta ligado ao agente, com o nome da
  ferramenta; QUANDO a execução termina, os nós de ferramenta dela somem.
- **R12.** QUANDO uma conversa tem resposta marcada (`dueAt`), O SISTEMA DEVE desenhar em volta do nó um arco que se completa
  na hora da resposta.
- **R13.** Estado é sempre legível sem cor e sem movimento: todo nó com rótulo visível traz o estado em texto, e o painel
  repete o estado em texto.
- **R14.** Cores por estado, só de `tokens.css`: `--live` (ligado); `--accent` (trabalhando, respondendo e tudo que espera
  uma ação sua: passou para você, resposta proposta, aprovação pendente); `--rec` (falhou); `--text-muted` (esperando o
  tempo: na fila, resposta marcada); `--text-faint` (pausado, parado). Como vários estados dividem o `--accent`, o que os
  separa é o desenho do anel (R14a).
- **R14a.** Desenho de cada estado, como na folha `mockups/png/11-estados-dos-nos.png`: um anel (pensando); dois arcos
  (usando ferramenta); três ondas juntas (escrevendo, respondendo); duas ondas largas (espera uma ação sua: passou para você,
  resposta proposta, aprovação pendente); anel tracejado (na fila); arco que se completa (resposta marcada); X no miolo
  (falhou); contorno tracejado (pausado); contorno pontilhado (parado). O texto de pausado e de parado usa `--text-muted`; o
  `--text-faint` fica só no desenho do nó.
- **R14b.** O nó selecionado ganha quatro cantoneiras em `--title`, que não se confundem com anel de estado. O rótulo do nó
  traz só a fase ("usando Read"); o painel traz o estado inteiro ("Trabalhando · usando Read"). Conversa quieta fica sem
  rótulo. Em janela estreita (P4), conversas quietas e agentes ligados, pausados ou parados ficam sem rótulo no grafo; a lista tem todos.
- **R14c.** O Agendador com execução em curso fica em `--live` com o texto "N rodando · N na fila"; quem acende é o agente.
  Núcleo parado: "pronto" (Assistente), "nada rodando" (Agendador), "nada esperando" (Você).
- **R14d. Rótulos por prioridade.** O SISTEMA DEVE impedir que um rótulo cubra outro rótulo, outro nó ou um botão do palco. QUANDO dois
  rótulos colidem, some o do nó de menor prioridade, nesta ordem de quem fica: nó selecionado ou sob o mouse; quem espera uma
  ação sua ou falhou; quem está trabalhando ou respondendo; núcleo; na fila ou com resposta marcada; ligado; pausado; parado;
  conversa quieta. A regra vale em qualquer tamanho de janela e com qualquer quantidade de agentes, e é refeita quando o
  grafo se move. Nó sem rótulo continua com a dica (R18) e com o item na lista (R19).

### Pulsos

- **R15.** O SISTEMA DEVE desenhar um pulso na ligação, na direção real, nestes fatos:

  | Fato | De → para |
  |---|---|
  | execução começa | Agendador → agente |
  | passo de ferramenta começa / termina | agente → ferramenta / ferramenta → agente |
  | execução termina bem, saída "conversa" | agente → Assistente |
  | execução termina bem, saída "notificação" | agente → Você |
  | execução falha | agente → Agendador |
  | mensagem chega numa conversa atendida | conversa → agente |
  | o agente responde | agente → conversa |
  | o agente passa a conversa ou propõe rascunho | agente → Você |
  | você envia o rascunho proposto | Você → conversa |
  | triagem termina numa conversa que é nó | conversa → agente de triagem |
  | o Assistente pede aprovação / você decide | Assistente → Você / Você → Assistente |

- **R16.** Ligação sem linha fixa (como conversa → triagem) aparece tracejada durante o pulso e some depois.
- **R17.** Com `prefers-reduced-motion: reduce`, não há pulso, onda nem giro: a ligação acende e apaga sem deslocamento, e os
  anéis ficam parados. O estado continua certo.

### Inspeção

- **R18.** Passar o mouse num nó mostra nome, estado e uma linha do que ele faz. Clicar seleciona o nó e abre o painel.
- **R19.** Sem nó selecionado, o painel mostra a visão geral (o marcador de cada item é a forma do nó em miniatura): a lista de todos os nós, por domínio, cada um com o estado em
  texto. A lista é alcançável por Tab e escolher um item seleciona o nó. É o caminho de teclado e de leitor de tela: o canvas
  fica `aria-hidden` dentro de um `role="img"` com rótulo, como a fita de níveis.
- **R20.** O painel de um agente mostra: estado e o que faz agora; "Hoje" e as métricas (R21); passos recentes ou registro; e
  as ações do cartão de hoje, com os mesmos textos, confirmações e canais. As ações ficam presas no rodapé do painel, um X
  volta à visão geral, e "Ver em Execuções" é um link na linha do estado:
  - agente de Automações: Editar, Duplicar (abre o formulário com "(cópia)"), Excluir (com "Excluir este agente?" e com a
    recusa "Não dá para excluir: usado por «…»"), e "Ver em Execuções" quando a última execução falhou;
  - agente de atendimento: Editar, Duplicar (salva a cópia na hora), Excluir (com "As conversas que ele atende ficam
    desligadas.").
- **R21.** Métricas, todas lidas do que o app já grava:
  - Automações: execuções e falhas de hoje; custo e duração média somados das execuções; última execução; próxima ou gatilho;
    e, da última resposta, tokens de entrada, de saída e lidos do cache.
  - Atendimento: respostas e passagens de hoje; conversas ativas de ligadas; espera média; última resposta. Custo aparece como
    "—", com a nota de que o app não registra custo por resposta.
- **R22.** O painel de uma conversa mostra o agente, o modo, os últimos atendimentos e o botão "Abrir no WhatsApp". O de
  Agendador mostra rodando, fila, execuções de hoje e as próximas. O de Você lista o que espera uma ação sua, e cada item leva
  ao nó correspondente. O de Assistente mostra um bloco por conversa em curso, identificada pela hora ("Conversa das 14:58"),
  com a fase e o nome da ferramenta; QUANDO há aprovação pendente, mostra o servidor e a ferramenta e o botão "Abrir o
  Assistente", que leva à conversa para aprovar ou recusar. "Esperando você" tem prioridade no estado do nó Assistente. O
  painel do Agendador lista também quem está rodando e quem está na fila.

### Lacunas no processo principal

- **R23. Domínio do agente.** `Agent` e `AtendimentoAgent` ganham o campo opcional `dominio`, com a lista fechada: Reuniões,
  WhatsApp, Email, Vendas, Tarefas, Redes, Agenda, Geral.
- **R24.** Sem `dominio` gravado, O SISTEMA DEVE deduzir: agente de atendimento e agente de triagem → WhatsApp; senão, pelo
  `papel` do personagem (Reuniões, Vendas, Redes, Agenda diretos; Atendimento, Suporte e Triagem → WhatsApp); senão, Geral.
- **R25.** Os dois formulários ganham o campo "Domínio", com a opção "Automático (<deduzido>)" e os oito valores. Os 18 modelos
  de "Agentes prontos" já vêm com domínio.
- **R26.** O campo segue o padrão de `character`: valor estranho no arquivo tira só o campo, nunca o agente nem o arquivo; a
  edição pelo cartão do Assistente e a duplicação preservam o valor; ele sobrevive à recuperação de versão.
- **R27. Fila das execuções.** `FatosAutomacao` ganha `naFila: { desde: string; itens: number } | null`. QUANDO um agente
  espera vaga, o nó mostra "Na fila" e o painel do Agendador conta a fila. "Testar agora" não entra.
- **R28. Triagem trabalhando.** ENQUANTO a triagem classifica uma conversa, `rodandoDesde` do agente de triagem fica
  preenchido, com aviso no início e no fim. Os fatos não dizem qual conversa.
- **R29. Assistente ao vivo.** `AgentesAoVivo` ganha `assistente: FatosAssistente[]`, um item por conversa da tela Assistente
  com resposta em curso:

  ```ts
  export interface FatosAssistente {
    chatId: string
    respondendoDesde: string
    fase: 'pensando' | 'ferramenta' | 'escrevendo' | 'aprovacao'
    ferramenta: ChatStepTool | null                       // só o nome
    aprovacao: { server: string; tool: string } | null    // sem os argumentos
  }
  ```

  O serviço do chat avisa no início, a cada troca de fase e no fim, nunca a cada pedaço de texto. Chat de reunião não entra.

## Regras de negócio

- **N1.** A topologia só observa e dá acesso às ações que já existiam. Ela não cria modo novo de rodar agente: "rodar agora",
  ligar e desligar continuam na aba Agendamentos e no painel da conversa no WhatsApp.
- **N2.** Os fatos ao vivo continuam sem texto de mensagem, sem título de reunião e sem argumento de ferramenta. O rótulo do
  passo ("Abrindo «…»") só aparece vindo do evento da execução, que já obedece ao bloqueio.
- **N3.** Com o app bloqueado (⌘⇧L), nada da topologia aparece nem se atualiza; ao desbloquear, o estado é relido.
- **N4.** O nome da conversa é o mesmo que o Histórico de atendimentos mostra na coluna Pessoa.
- **N5.** Nenhuma biblioteca nova de grafo, canvas ou animação. Nenhuma fonte da rede.
- **N6.** As cores chegam ao canvas pelas variáveis de `tokens.css` (padrão de `LevelTape.tsx`) e acompanham a troca de tema.
- **N7.** Cartões do Assistente já gravados com destino `atendimento` continuam abrindo a aba de mesmo id, que agora é o
  Histórico. Os cartões de criar e editar agente de atendimento, o "Criar agente" do painel do WhatsApp e o "Abrir agente" da
  triagem passam a abrir a aba Agentes com o agente selecionado (ou com o formulário aberto, no caso de criar).

## Exceções ao design, a registrar em `design.md`

Valem só na aba Agentes de Automações. E2, E3 e E5 valem só dentro do grafo; E4 vale também no painel e na fita.

- **E1.** Segundo instrumento vivo do app, ao lado da fita de níveis.
- **E2.** Formas geométricas de nó (círculo, hexágono, losango): não são controles nem cartões, então a regra de raio e de
  pílula não se aplica a elas.
- **E3.** Movimento contínuo (pulsos, anéis), fora da faixa de 120–180 ms, desligado por `prefers-reduced-motion`.
- **E4.** Fonte monoespaçada (a `Menlo` do app) no estado dos nós, no estado dos itens da lista, nas métricas, nos passos e
  no registro do painel, e na fita de eventos.
- **E5.** Halo nos nós ativos e névoa em gradiente radial nos campos de domínio, sempre com cor de `tokens.css` (P2). A névoa
  usa `--accent` em todos os domínios.

Correção a fazer no mesmo documento: o `design.md` diz que não há verde, mas o token `--live` existe e já marca "Ligado" nos
cartões de hoje. A topologia mantém esse uso, e o texto do `design.md` passa a listar o token.

## Decisões confirmadas na aprovação (Andrew, 31/12/2026)

- **P1. Personagens.** Os nós são geométricos, sem personagem. O painel de inspeção mostra o avatar pequeno (40 px) ao lado do
  nome, porque o personagem continua identificando o agente no WhatsApp, em Execuções, nos cartões do Assistente, no
  formulário e na galeria.
- **P2. Halo e névoa.** Ficam como no protótipo: halo nos nós ativos e névoa em gradiente nos domínios, registrados como
  exceção E5.
- **P3. Fita de eventos.** Fica, recolhida por padrão e com texto de produto ("Triagem do WhatsApp · terminou", nunca o nome
  do canal interno).
- **P4. Janela estreita.** Com menos de 760 px úteis (janela abaixo de uns 1050 px), o painel fica recolhido e abre por cima
  do grafo ao selecionar um nó ou pelo botão "Lista".

## Telas de impacto no usuário

- **Automações › Agentes:** a grade de cartões sai e entra a topologia com o painel de inspeção. O "Pedir agora" fica
  recolhido numa linha nesta aba. Muda no claro e no escuro.
- **Automações › Atendimentos** (antes "Atendimento"): fica só o Histórico.
- **Formulários de agente** (Automações e atendimento): campo "Domínio".
- **Agentes prontos:** cada modelo mostra o domínio.
- **Assistente, WhatsApp e Início:** os atalhos que levavam às grades passam a abrir a topologia com o agente selecionado.
- **Guia do app, README e `docs/telas`:** texto e artboards das duas abas.

Dá para montar a apresentação do cliente depois da implementação, com prints reais; pergunto antes de gerar.

## Fora de escopo

1. Paleta neutra do protótipo e qualquer cor nova.
2. Rodar, agendar, ligar ou desligar agente a partir da topologia; "pedir a este agente" no painel.
3. Executores sem cadastro de agente (painel de email, resumo de reunião, tradução ao vivo) como nós.
4. Pulso Assistente → agente quando um cartão do Assistente é aplicado.
5. Registrar custo e tokens das respostas do atendimento.
6. Gravar a posição dos nós ou o zoom.
7. Tirar os personagens do resto do app (WhatsApp, Execuções, Agendamentos, cartões do Assistente, galeria).
8. Unificar o "Duplicar" das duas abas, que hoje se comporta diferente.
9. O Assistente escolher ou mudar o domínio de um agente.
10. Conversas sem agente de atendimento como nós.
11. Corrigir o `scribe:chat-event` que sai com o app bloqueado e o personagem que se perde no cartão "Criar agente de triagem":
    são defeitos de antes, anotados como pendência.

## Verificação end-to-end

1. Abrir Automações › Agentes com agentes dos dois tipos e conversas ligadas: o grafo mostra núcleo, agentes por domínio e
   conversas; a lista da visão geral traz os mesmos nós com o estado em texto.
2. "Rodar agora" num agendamento (aba Agendamentos) e voltar: pulso Agendador → agente; o nó passa por pensando, usando
   ferramenta (com o nó da ferramenta) e escrevendo; ao terminar, pulso para a saída e as métricas de hoje sobem.
3. Disparar três execuções seguidas: a terceira mostra "Na fila" e o Agendador conta 2 rodando e 1 na fila.
4. Mensagem numa conversa com agente em "Responder sozinho": pulso conversa → agente, arco da resposta marcada, "respondendo",
   pulso agente → conversa. Numa conversa em rascunho: "propôs uma resposta" e o nó Você conta 1.
5. Mensagem com a triagem ligada: o agente de triagem mostra "Trabalhando" enquanto classifica.
6. Perguntar ao Assistente algo que use ferramenta de conector: o nó Assistente passa por pensando, usando ferramenta e
   "Esperando você", com as duas ondas largas; "Abrir o Assistente" no painel leva à conversa; aprovar devolve o pulso.
7. Selecionar um agente e usar Editar, Duplicar e Excluir pelo painel: mesmos textos, confirmações e resultado dos cartões.
   Abrir o "Pedir agora" recolhido da aba Agentes, pedir algo e ver a resposta; nas outras abas ele está aberto como antes.
8. Criar agente com domínio Vendas: ele entra no campo Vendas. Editar para "Automático": volta ao domínio deduzido.
9. Bloquear (⌘⇧L) e desbloquear: nada aparece bloqueado; ao voltar, o estado está certo.
10. Trocar o tema e ligar "reduzir movimento" no macOS: as cores acompanham e o grafo fica parado, com o estado legível.
11. Pelos atalhos de fora ("Criar agente" no painel do WhatsApp, "Abrir em Automações" nos cartões do Assistente, "Ver
    histórico"): cada um cai no destino descrito em N7.
12. Gate inteiro verde, com os prints das abas novas no claro e no escuro.
