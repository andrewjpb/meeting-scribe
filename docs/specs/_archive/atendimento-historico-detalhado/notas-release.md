---
feature: atendimento-historico-detalhado
versao: 0.34.0
data: 2026-12-10
semana: 2026-W50
---

# Notas da versão: o histórico de cada atendimento do WhatsApp, por pessoa

Até aqui, quando uma pessoa escrevia numa conversa com agente e ninguém respondia, o app não tinha como dizer por quê. A
partir desta versão, toda mensagem de uma pessoa numa conversa com agente vira um atendimento registrado, com o que
aconteceu, quanto tempo ela esperou e o assunto.

## O que muda

- **Um atendimento por vez que a pessoa escreve.** As mensagens seguidas que o agente responde de uma vez contam como um
  atendimento só, com a quantidade de mensagens ("2 mensagens").
- **O desfecho de cada atendimento.** Respondeu, Propôs, Passou para você, Não respondeu, Cancelou ou Falhou.
- **O motivo de cada "Não respondeu"**, em português direto: "você tinha respondido há pouco (pausa até HH:MM)",
  "conversa pausada até HH:MM", "atendimento desligado nesta conversa", "todos os atendimentos pausados", "fora do
  horário", "limite de respostas atingido", "mensagem chegou antes de o agente ser ligado" e "mensagem antiga (o app
  estava fechado)".
- **A espera.** Quanto a pessoa esperou até a resposta ("esperou 42 s"). Sem resposta, há quanto tempo ela espera
  ("esperando há 4 min", em vermelho), até sair alguma mensagem na conversa.
- **O tema.** O próprio agente escreve o assunto em poucas palavras, na mesma vez em que prepara a resposta, sem
  chamada a mais. O tema fica só neste Mac, junto com o resto do registro, e nenhum texto de mensagem é guardado nele.
- **No painel Atendimento da conversa**: debaixo de "Atender esta conversa", desde quando o agente atende ("Atendendo
  desde 10/12 às 08:37. Mensagens anteriores não são respondidas."). Logo abaixo, a seção "Atendimentos desta conversa",
  com o período (Hoje, 7 dias, 30 dias), os totais (quantos chegaram, quantos foram respondidos, quantos ficaram sem
  resposta e a espera média) e os atendimentos daquela pessoa, do mais novo para o mais velho. Ela substitui o antigo
  "N respostas hoje".
- **No Histórico de Automações › Atendimento**: uma linha por atendimento, com Quando, Pessoa, Agente, Desfecho, Espera,
  Tema e Detalhe. Dá para filtrar por pessoa, agente, desfecho e período, com os mesmos totais, e "Limpar filtros" volta
  ao começo.
- **Clicar num atendimento abre a conversa naquela mensagem**, realçada por alguns segundos, tanto no painel quanto no
  Histórico. No Histórico, Enter na linha faz o mesmo.

## Limites conhecidos

- Uma conversa que já estava ligada antes desta versão não mostra "Atendendo desde" até você desligar e ligar de novo o
  atendimento dela.
- O tema só existe a partir desta versão. Os registros de antes da atualização aparecem como "registro de antes da
  atualização", sem espera e sem tema.
- "Pausou" e "Retomado por você" deixam de ser linhas do Histórico. Pausar, retomar e ligar continuam funcionando como
  antes; só não viram linha.
- A resposta que ainda está agendada, esperando a hora de sair, não aparece na lista. Ela aparece depois que sai.
- Um atendimento que passou para você, que falhou ou cuja proposta está esperando a sua aprovação continua "esperando
  há…" até sair alguma mensagem sua na conversa, porque a pessoa de fato ainda está esperando.
- Uma proposta descartada porque o atendimento da conversa foi desligado (ou o agente foi trocado) continua aparecendo
  como proposta esperando a sua aprovação.
- No painel, fechar o painel Atendimento enquanto a conversa ainda está rolando até a mensagem clicada interrompe a
  rolagem.
- Depois de fechar e abrir o app, a pausa que começou com uma resposta sua aparece como "conversa pausada até HH:MM", e
  não como "você tinha respondido há pouco".
- Se você voltar para a 0.33.0, o histórico detalhado some daquela versão. Ele reaparece ao atualizar de novo, mas o que
  aconteceu enquanto você estava na 0.33.0 não é registrado, e esse período fica sem atendimentos.
- Não verificado no teste completo do app, só nos testes de cada parte: a mensagem antiga que chega com o app fechado
  ("mensagem antiga (o app estava fechado)") e a resposta em várias partes interrompida por uma mensagem sua no meio
  ("você escreveu no meio da resposta").
