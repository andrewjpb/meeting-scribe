---
feature: whatsapp-ritmo
versao: 0.31.0
tipo: prompt-teste-navegado
data: 2026-12-09
semana: 2026-W50
---

# Teste navegado da 0.31.0: ritmo das respostas automáticas no WhatsApp

Para uma sessão NOVA (quem implementou não testa). Use a skill `relatorio-teste-navegado`. Documento interno. Cobre a "Verificação end-to-end" da spec (`spec.md`) no app instalado, com o WhatsApp de verdade.

## Antes de começar
- Confira que o app instalado é a 0.31.0: `/Applications/LAP Reuniões.app` (Configurações › Sobre mostra a versão) e que o processo aberto é esse, não um `pnpm dev`.
- Prints por `screencapture` da janela do app, um por passo marcado com **[print]**, nomeados `NN-<passo>.png` na pasta da entrega (`entregas.py pasta --slug whatsapp-ritmo --criar`). Os prints do celular, pela captura do próprio celular, copiados para a mesma pasta.
- Dois números do próprio dono: o **número do app** (o WhatsApp pareado no LAP Reuniões) e o **celular de teste** (outro número dele, que faz o papel do cliente). Nenhum contato de verdade, nenhum número, nome ou texto de cliente no relatório: no relatório, chame os dois de "app" e "celular de teste".
- Um agente de atendimento só para o teste (Automações › Atendimento › Novo agente), com a regra "Responda em dois parágrafos curtos: no primeiro, confirme que recebeu; no segundo, diga que um atendente vai continuar." (para forçar a divisão), modelo Haiku. Apague o agente no fim.
- Anote o estado inicial de Configurações › Contas › Ritmo das respostas automáticas e volte a ele no fim.
- Sem o WhatsApp conectado ou sem o celular de teste, registre os blocos 2, 3, 4 e 6 como "não executado" e o motivo.

## Bloco 1: Configurações › Contas › Ritmo das respostas automáticas
1. Configurações › Contas, rolar até "Ritmo das respostas automáticas". Esperado: logo depois do WhatsApp; o aviso "Isso deixa as respostas com ritmo de gente e reduz o risco de bloqueio, mas não elimina: o WhatsApp pode bloquear contas que respondem de forma automática."; "Natural" marcado; "Responde entre 2 e 5 minutos depois da mensagem."; "Marcar como lida antes de responder" e "Dividir respostas longas em mensagens curtas" ligados; 30 por hora, 80 por dia; "Não responder sozinho entre" desligado. **[print]** (tema claro) e o mesmo no tema escuro (Configurações › Geral › Tema). **[print]**
2. Clicar em "Rápido" e em "Calmo". Esperado: a frase muda na hora para "Responde entre 20 segundos e 1 minuto depois da mensagem." e "Responde entre 5 e 15 minutos depois da mensagem.", sem botão de salvar.
3. "Personalizado": Mínimo "45" "segundos", Máximo "3" "minutos". Esperado: "Responde entre 45 segundos e 3 minutos depois da mensagem.". Depois, Mínimo "4" "segundos": a frase "Use de 5 segundos a 120 minutos." junto do campo e nada gravado; Máximo menor que o Mínimo: "O máximo não pode ser menor que o mínimo.". **[print]** com o Personalizado válido.
4. "Respostas por hora" = 61: "Use um número de 1 a 60."; "Respostas por dia" = 301: "Use um número de 1 a 300.". Volte a 30 e 80.
5. Ligar "Não responder sozinho entre": aparecem 22:00 e 07:00. Início igual ao fim: "Início e fim não podem ser iguais.". **[print]** com 22:00 e 07:00. Desligue e volte a "Natural".
6. Buscar "ritmo" na busca das Configurações. Esperado: as linhas da seção aparecem e o clique leva até elas.
7. Bloquear o app (⌘⇧L) e desbloquear. Esperado: com o app bloqueado nada da seção fica à vista; ao voltar, o ritmo é o mesmo.

## Bloco 2: painel do atendimento da conversa
1. WhatsApp › a conversa com o celular de teste › "Atendimento". Escolher o agente do teste e "Responder sozinho". Esperado: "Usar o ritmo padrão" ligado, com "Natural: responde em 2 a 5 min, em mensagens curtas" e "Mudar o ritmo padrão". **[print]**
2. "Mudar o ritmo padrão". Esperado: abre Configurações › Contas na seção do ritmo. Volte à conversa.
3. Desligar "Usar o ritmo padrão". Esperado: "Mínimo" e "Máximo" com a unidade (segundos ou minutos), a dica "Sorteado a cada resposta. De 5 segundos a 120 minutos; iguais, o atraso é fixo.", "Limite de respostas por hora" e "Pausar quando eu responder" logo abaixo e a nota "Marcar como lida, mensagens curtas, limites gerais e horário de silêncio vêm de Configurações › Contas › WhatsApp.". Pôr 1 e 3 "minutos". **[print]**
4. "Salvar". Esperado: antes do primeiro "Responder sozinho", a caixa "Antes de deixar um agente responder sozinho" com as linhas "espera de 1 a 3 minutos antes de responder;", "marca como lida e “lê” por alguns segundos;", "mostra “digitando…” antes de enviar;", "manda respostas longas em até 3 mensagens curtas;" e "responde no máximo 6 vezes por hora." **[print]**. Aceitar. Esperado: "Salvo." e o selo "<agente> · atendendo".
5. Religar "Usar o ritmo padrão" e salvar. Antes do bloco 4, escolha "Rápido" (20 segundos a 1 minuto) em Configurações, para o teste ficar curto.

## Bloco 3: cartões do Assistente
1. Desligar o atendimento da conversa de teste no painel. No Assistente, "crie um agente para atender a conversa com <nome da conversa de teste> e responda sozinho". Esperado: o cartão "Criar agente de atendimento" em "Responder sozinho" com a linha "Ritmo padrão: responde em … · Mudar o ritmo" (a faixa do ritmo escolhido nas Configurações), a linha "Até 6 respostas por hora · pausa 60 min quando você responde · Ajustar no painel da conversa" e a caixa do risco com as cinco linhas. **[print]**
2. "Mudar o ritmo". Esperado: abre Configurações › Contas na seção "Ritmo das respostas automáticas". Descarte o cartão.
3. Com a conversa de teste em ritmo próprio (1 a 3 min), pedir "passe o atendimento da <conversa de teste> para responder sozinho". Esperado: o cartão "Atendimento da conversa" com "Ritmo desta conversa: responde em 1 a 3 min, em mensagens curtas", sem o link. Descarte.

## Bloco 4: WhatsApp de verdade entre o app e o celular de teste
Configurações em "Rápido", lida e divisão ligadas; a conversa de teste em "Responder sozinho" com o ritmo padrão.
1. Do celular de teste, mandar "Oi, tudo bem? Queria saber do pedido." Esperado, no celular: entre 20 segundos e 1 minuto depois, os dois tiques azuis na mensagem (lida), alguns segundos sem nada, "digitando…" no topo da conversa, a 1ª mensagem, de novo "digitando…" e a 2ª mensagem. **[print]** do celular com os tiques azuis e as duas mensagens; **[print]** do app com os dois balões do agente, cada um com "<agente> · HH:MM". No histórico (Automações › Atendimento), uma linha "Respondeu" só.
2. Corte pelo contato: mandar outra pergunta e, assim que a 1ª parte chegar, responder do celular "espera, outra coisa". Esperado: a 2ª parte não chega; no histórico, "Cancelou a resposta" com "a pessoa escreveu no meio; o resto da resposta não saiu"; depois do atraso de sempre, uma resposta nova à mensagem "espera, outra coisa". **[print]** do histórico.
3. Corte pelo dono: mandar outra pergunta e, assim que a 1ª parte chegar ao celular de teste, responder a conversa pelo WhatsApp do **número do app** no celular do dono (não pelo LAP Reuniões). Esperado: a 2ª parte não sai, o selo mostra "pausado até HH:MM" e o painel "Pausado até HH:MM porque você respondeu." com "Retomar agora". Clique em "Retomar agora".
4. Mensagem com o "digitando…" desligado no painel: esperado, no celular, nenhum "digitando…", mas a resposta chega com a mesma demora. Religue.
5. Limite por hora da conversa: no painel, "Limite de respostas por hora" = 1 (com ritmo próprio desligado o campo fica no fim do formulário) e mandar duas mensagens, a 2ª só depois que a resposta da 1ª chegar ao celular (se a 2ª chega antes, o agente junta as duas numa resposta só e o limite não aparece). Esperado: a 1ª é respondida; a 2ª não, a mensagem fica **não lida** no celular (um tique cinza duplo, sem azul), chega a notificação do macOS "Limite da conversa na hora atingido. <agente> passou a conversa com <nome> para você." **[print]** da notificação, e o histórico mostra "Limite atingido" com "Limite da conversa na hora: passei a conversa para você". Volte o limite a 6.
6. Limite do dia: Configurações › "Respostas por dia" = 1 (já houve resposta hoje) e mandar uma mensagem. Esperado: nada sai, a mensagem fica não lida, a notificação "Limite do dia atingido. …" sem o texto da mensagem; uma segunda mensagem logo depois não traz nova notificação. Volte a 80.
7. Silêncio: "Não responder sozinho entre" com o início 1 hora antes e o fim 1 hora depois da hora atual; mandar uma mensagem. Esperado: nada sai, a mensagem fica não lida, a notificação "Horário de silêncio. …"; no histórico, "Horário de silêncio" em "O que fez" (não "Fora do horário") com "Horário de silêncio: passei a conversa para você". **[print]** do histórico com as linhas de limite e de silêncio. Desligue o silêncio: a mensagem não é respondida depois.
8. Rascunho: conversa em "Rascunho para eu aprovar" com o ritmo padrão; mandar uma mensagem. Esperado: a proposta aparece depois do atraso do ritmo, nada é marcado como lido; "Enviar" manda a proposta inteira numa mensagem só, mesmo com dois parágrafos, sem "digitando…".

## Bloco 5: histórico
1. Automações › Atendimento › Histórico, filtrado na conversa de teste. Esperado: as linhas dos blocos 2 e 4 ("Respondeu", "Cancelou a resposta", "Pausou", "Retomado por você", "Limite atingido", "Horário de silêncio", "Propôs", "Você enviou a proposta"), nenhuma com texto de mensagem. **[print]**

## Bloco 6: volta ao estado inicial
1. Desligar o atendimento da conversa de teste, excluir o agente do teste, voltar o ritmo ao estado anotado no início. Registrar no relatório o que ficou diferente.

## Relatório
Uma linha por passo: esperado, obtido, ok ou falhou, e o print. Defeito vira item para contrato próprio (209 em diante); não corrigir nesta sessão. Atenção especial ao passo 4.1 (a primeira vez que "marcar como lida" roda contra o WhatsApp de verdade) e ao 4.5 (a mensagem passada para o dono tem de continuar não lida).
