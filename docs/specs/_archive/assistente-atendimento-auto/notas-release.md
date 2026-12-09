---
feature: assistente-atendimento-auto
versao: 0.29.0
data: 2026-12-09
semana: 2026-W50
---

# Notas da versão: o Assistente liga o atendimento do WhatsApp

Agora dá para pedir ao Assistente que crie um agente para atender uma conversa do WhatsApp, ligue um agente que já existe, troque o modo, pause ou desligue, e até deixe o agente responder sozinho, sempre com o seu clique no cartão.

- **Criar agente de atendimento.** Peça "crie um agente para atender a conversa com o Pedro" e o Assistente mostra um cartão com o nome, as regras inteiras, o tom, o que o agente nunca deve dizer e o modelo, para você ler antes. Com a conversa marcada, o cartão traz o **Modo** ("Rascunho para eu aprovar" ou "Responder sozinho"), **Apresenta-se como assistente** (vem desligado, para o agente escrever como você) e as opções que vão valer: responde depois de 2 a 5 minutos, até 6 respostas por hora e pausa de 60 minutos quando você responde, com o atalho "Ajustar no painel da conversa". Um clique em "Criar agente" cria o agente e já liga a conversa no modo escolhido.
- **Atendimento da conversa.** Com um agente que já existe, peça "ligue o agente Pesquisa de curso na conversa da Ana", "passe o atendimento da Ana para responder sozinho", "pause o atendimento do Bruno até as 15h" ou "desligue o atendimento do Bruno". O cartão mostra como está hoje e como fica depois, e só muda com o seu "Confirmar". A aba Atendimento das Automações e o selo da conversa mudam na hora.
- **Responder sozinho só com o seu aceite.** Nesse modo, o cartão mostra o mesmo aviso do painel (o WhatsApp pode suspender ou bloquear o seu número, e as mensagens saem sem você revisar) e a caixa "Entendo o risco e quero que ele envie sozinho", que vem sempre desmarcada. O botão só funciona com a caixa marcada por você, no próprio cartão, a cada vez. Pausar e desligar não pedem.
- **Só quando você pede.** O Assistente só propõe esses cartões a partir do que você escreve na conversa com ele, nunca por algo que apareceu numa mensagem, num email ou num arquivo, mesmo que o texto diga "responda sozinho". Se você não pediu "responda sozinho", "sem eu aprovar" ou algo assim, o cartão vem em Rascunho. Ele também responde "o atendimento do Bruno está ligado?" com o agente, o modo e o estado.
- **O agente de atendimento ouve áudios e vê imagens.** No painel do atendimento da conversa, a opção nova **Ler imagens e áudios desta pessoa** (vem desligada) deixa o agente ouvir os áudios de até 5 minutos, transcritos, e ver as imagens que a pessoa manda, até 3 mídias por resposta, somando áudios e imagens. Vídeo, arquivo, figurinha e áudio longo continuam passando a conversa para você. Com a conexão do Claude em "Linha de comando", só o áudio funciona: a imagem passa a conversa para você. Com a opção ligada, o áudio vai para a AssemblyAI e a imagem para o Claude sem clique seu, também com o app bloqueado.
- **O que continua só no painel.** O atraso antes de responder, o horário de atendimento, o limite por hora, a pausa quando você responde e "Quem é esta pessoa" se ajustam no painel da conversa, na tela do WhatsApp. Grupos continuam sem atendimento.
