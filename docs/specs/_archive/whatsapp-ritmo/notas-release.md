---
feature: whatsapp-ritmo
versao: 0.31.0
data: 2026-12-09
semana: 2026-W50
---

# Notas da versão: ritmo das respostas automáticas no WhatsApp

O atendimento automático do WhatsApp ganhou um ritmo de gente: um lugar só para escolher quanto o agente espera antes de responder, e um jeito de responder que lê, digita e manda em mensagens curtas.

- **Ritmo padrão.** Em Configurações › Contas › WhatsApp, a seção "Ritmo das respostas automáticas" vale para todas as conversas atendidas: "Rápido" (20 segundos a 1 minuto), "Natural" (2 a 5 minutos, o padrão, igual ao que já acontecia) ou "Calmo" (5 a 15 minutos), ou "Personalizado", de 5 segundos a 120 minutos. No painel de cada conversa, "Usar o ritmo padrão" vem ligado; desligado, a conversa tem o próprio atraso, agora também em segundos. As conversas que já tinham um atraso diferente de 2 a 5 minutos continuam com ele; a que estava com atraso de 0 minuto passa a esperar 5 segundos.
- **Lê, digita e manda em partes.** No "Responder sozinho", o agente marca como lidas as mensagens que vai responder, "lê" por alguns segundos, mostra "digitando…" pelo tempo de escrever cada mensagem e manda a resposta longa em até 3 mensagens curtas. Se a pessoa escreve no meio, o resto não sai e ela ganha uma resposta nova. Com o "digitando…" desligado na conversa, a espera da digitação continua, só sem o sinal.
- **Limites e horário de silêncio.** Você define quantas respostas automáticas o agente pode mandar por hora (de 1 a 60, padrão 30) e por dia (de 1 a 300, padrão 80), somando todas as conversas, e um horário em que ele não responde sozinho (por exemplo, das 22:00 às 07:00). Acima do limite ou no silêncio, a conversa passa para você com uma notificação, e a mensagem fica não lida para você responder (se o limite ou o silêncio começar enquanto o agente já está lendo a mensagem, ela passa para você já marcada como lida).
- **No Assistente e no histórico.** Os cartões de atendimento do Assistente mostram o ritmo que vai valer, com o link "Mudar o ritmo", e o histórico em Automações › Atendimento diz quando a resposta não saiu por um limite ou pelo horário de silêncio.
- **O que não muda.** O que você envia pelo seu clique continua saindo na hora, inteiro. O atraso padrão também vale para a proposta do "Rascunho para eu aprovar".
- **Aviso honesto.** O ritmo não torna o uso automático permitido pelo WhatsApp e não garante que a sua conta não seja restringida; ele só deixa o envio mais parecido com o de uma pessoa. Nas palavras da própria tela: "Isso deixa as respostas com ritmo de gente e reduz o risco de bloqueio, mas não elimina: o WhatsApp pode bloquear contas que respondem de forma automática."
- **Só com o Mac ligado.** Tudo isso funciona só com o Mac ligado e acordado e o app aberto.
- **Voltar de versão.** Quem voltar da 0.31.0 para a 0.30.0 vê o atendimento (agentes e conversas marcadas) sumir da tela: a versão antiga não lê o arquivo novo. Nada é apagado: o arquivo fica guardado ao lado, com `.corrupt` no nome.
