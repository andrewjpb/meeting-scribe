---
feature: assistente-edita-atendimento
versao: 0.35.0
data: 2026-12-16
semana: 2026-W51
---

# Notas da versão: o Assistente edita o agente de atendimento, retoma a conversa e ajusta a pausa

Até aqui, o Assistente só criava agentes de atendimento do WhatsApp e ligava, pausava ou desligava uma conversa. Ele não
editava um agente que já existia, não enxergava as regras dos agentes e prometia coisas que o cartão não fazia, como tirar
a pausa ao ligar de novo. A partir desta versão, ele edita o agente, retoma a conversa pausada, muda o "Pausar quando eu
responder" e só afirma o que consegue ler.

## O que muda

- **Editar agente de atendimento pelo Assistente.** Peça, por exemplo, "mude as regras do agente Recados para incluir: se
  perguntarem o horário, informar que a recepção abre às 8h". O cartão "Editar agente de atendimento" mostra, de cada campo
  que muda (regras, tom, "Nunca diga ou prometa", modelo ou nome), como está hoje e como fica; o que não muda aparece só
  com o valor. A linha "Vale em 2 conversas, a partir da próxima mensagem." diz em quantas conversas o agente está ligado.
  "Editar" deixa ajustar os campos antes, e nada muda sem o clique em "Salvar alterações". O personagem do agente fica como
  estava, e nenhuma conversa é ligada, desligada ou pausada por causa da edição.
- **Avisos no cartão de editar.** Com o agente já do jeito pedido, "Nada muda: o agente já está assim."; com o nome de
  outro agente, "Já existe um agente com esse nome."; com um agente que não existe, o aviso para conferir o nome em
  Automações › Atendimento. Nos três casos, "Salvar alterações" fica desabilitado.
- **Retomar pelo Assistente.** "Retome o atendimento do Bruno" traz o cartão "Retomar atendimento", que faz o mesmo que
  "Retomar agora" do painel e diz isso no cartão: "Retomar não envia nada e não responde o que chegou durante a pausa."
- **Ligar uma conversa que está pausada.** Se a conversa já está ligada e pausada porque você respondeu, o cartão de ligar
  mostra "Pausado até HH:MM porque você respondeu." com "Retomar agora" marcado. Depois do clique, o resultado diz se ficou
  sem pausa ("Ligado em Rascunho, sem pausa.") ou se continua pausado até que horas. Antes, ligar de novo não tirava a
  pausa e o cartão dizia só "ligado".
- **"Pausar quando eu responder" pelo Assistente.** "Não pause quando eu responder nessa conversa" traz o cartão "Ajustar a
  pausa", com "60 min → Não pausar" e a escolha entre "Pausar" (com os minutos) e "Não pausar".
- **Conversa com robô.** Quando a conversa atendida é com um robô ou um atendimento automático, o Assistente sugere "Não
  pausar" e explica por quê: o robô responde em segundos, antes de dar tempo de você retomar. A mudança só vale com o seu
  clique.
- **A resposta enviada pelo Assistente não pausa mais o agente.** A mensagem que sai pelo cartão "Responder no WhatsApp" do
  Assistente deixa de contar como resposta sua. A mensagem que você escreve no WhatsApp (no celular, no WhatsApp do Mac ou
  no campo de resposta do app) continua pausando o agente, como antes.
- **O Assistente lê os agentes por inteiro.** De cada agente de atendimento, ele passa a ver as regras, o tom e o "Nunca
  diga ou prometa"; de cada conversa atendida, o ritmo, o horário, a pausa quando você responde e os últimos atendimentos
  dos últimos 7 dias, com o motivo de cada um. O Assistente é orientado a consultar essas informações antes de dizer se
  um agente existe, o que ele faz ou por que não respondeu, e a dizer que não sabe quando elas não bastam.
- **Mais cuidado nas respostas do Assistente.** Ele passa a ser orientado a não mudar no cartão uma opção que você não pediu
  (como "Apresenta-se como assistente"), a avisar que as mensagens que já chegaram não serão respondidas quando cria um
  agente ou liga uma conversa e a não dizer que você trabalha numa empresa que você não citou. São orientações ao modelo,
  não travas do app: o que vale é o que está no cartão antes do seu clique.
- **A janela não sobe mais ao abrir a conversa pelo Histórico.** Abrir um atendimento pelo Histórico de Automações ›
  Atendimento (com o clique ou com Enter na linha) levava a conversa à mensagem, mas deslocava a janela inteira para cima.
  Agora só a lista de mensagens rola.

## Limites conhecidos

- Botões e listas que chegam no WhatsApp (como os de um robô de cadastro) continuam aparecendo como anexo indisponível: o
  agente não lê nem toca neles e passa a conversa para você.
- Retomar (pelo cartão ou pelo painel) não responde o que chegou durante a pausa. Essas mensagens continuam sem resposta; o
  agente volta a responder a partir da próxima mensagem.
- Regras muito longas chegam cortadas ao Assistente. Ele é orientado a não reescrevê-las pelo cartão e a indicar a edição
  em Automações › Atendimento, mas o app não impede: se o "Depois:" das regras terminar em "(cortado)", não salve.
- O horário de atendimento, o limite de respostas por hora e o "digitando…" de cada conversa continuam só no painel da
  conversa; o Assistente não muda esses campos.
- O Assistente sugere "Não pausar" quando percebe, pelas mensagens ou pelo que você disse, que o outro lado é um robô. O app
  não detecta robô sozinho.
- Editar o agente não dispensa o aceite do risco: ligar uma conversa nova em "Responder sozinho" continua pedindo a caixa
  "Entendo o risco e quero que ele envie sozinho".
- Não verificado no teste completo do app, só nos testes de cada parte: o cartão de editar com "Editar" aberto e salvo com
  os campos mudados à mão, o "Ligar" de uma conversa pausada com "Retomar agora" desmarcado ("continua pausado até HH:MM") e
  as regras que chegam cortadas ao Assistente.
