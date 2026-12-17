---
feature: assistente-edita-atendimento
titulo: O Assistente edita agente de atendimento, retoma, ajusta a pausa e não promete o que o cartão não faz
status: aprovada
aprovada_em: 2026-12-16
versao_alvo: 0.35.0
data: 2026-12-16
semana: 2026-W51
depende_de: atendimento-historico-detalhado (0.34.0, publicada em 13/12/2026)
passa_a_frente_de: reuniao-compartilhar-arquivo (passa a 0.36.0)
---

# Spec — O Assistente edita agente de atendimento, retoma, ajusta a pausa e não promete o que o cartão não faz

## Problema e objetivo

Em 16/12/2026, das 10:42 às 11:20, o Andrew usou o Assistente para montar um agente de atendimento que respondesse
sozinho a um robô de cadastro de uma empresa no WhatsApp (conversa do Assistente em `chats/08da8e7b…json`). O agente
"Pesquisa Pluggy - MEZ" foi criado e ligado, e **não mandou nenhuma mensagem**: todas as mensagens do robô ficaram sem
resposta, umas porque chegaram antes de o agente existir e as outras porque caíram em pausas de 60 minutos abertas por
cada toque do Andrew nos botões e pela mensagem que o próprio Assistente enviou.

No meio disso, o Assistente:
- prometeu duas vezes que o cartão "ligar" tirava a pausa, e não tira;
- disse que o agente "ainda não foi criado" sem consultar, quando ele já existia;
- citou regras que o agente não tem (de um cartão nunca aplicado), porque só enxerga o nome e o modelo do agente;
- mudou "Apresenta-se como assistente" sem pedido;
- propôs duas vezes o plano "você responde e depois clica em Retomar agora", que perde a corrida para um robô que responde
  em 7 segundos (pausa às 11:19:15, pergunta às 11:19:22, retomada às 11:19:31), sem nunca sugerir zerar "Pausar quando
  eu responder";
- disse que só consegue criar agente, não editar. O Andrew pediu: "editar agentes também ele precisa fazer isso".

Objetivo: o Assistente passa a **editar** um agente de atendimento existente, **retomar** uma conversa pausada, **ajustar a
pausa por resposta** da conversa, **ler as regras completas** dos agentes, e deixa de prometer o que o cartão não faz. A
mensagem que o próprio app envia pelo cartão do Assistente deixa de pausar o agente.

## Como é hoje (levantamento de 16/12/2026, main `99debb2`, versão 0.34.0)

- Cartões do Assistente sobre atendimento (`apps/desktop/src/shared/assistant.ts`): só `atendimento-agente-criar`
  (contratos 153/192) e `atendimento-conversa` com as ações `ligar`, `trocar-agente`, `trocar-modo`, `pausar` e `desligar`
  (`ATENDIMENTO_CONVERSA_ACOES`). Não há editar agente nem retomar. A triagem de email já tem cartão de editar agente
  (`triagem-agente`, rótulo "Agente de triagem atualizado"), que serve de molde.
- O que o Assistente sabe dos agentes (`main/chat/sources.ts`, `atendimentoLines`): de cada agente, só o nome e o modelo;
  de cada conversa atendida, agente, modo, ligado/desligado, "apresenta-se" e a pausa. Não vê instruções, tom, o que o
  agente nunca faz, horário, ritmo nem a pausa por resposta.
- O agente de atendimento (`shared/atendimento-schema.ts`) tem nome, instruções, tom, "nunca", modelo, personagem; o
  vínculo da conversa tem ligado, modo, ritmo, digitando, apresenta-se, mídia, horário e `pauseOnMyReplyMinutes` (padrão
  60; com 0 não há pausa, `main/whatsapp/atendimento/service.ts`).
- A pausa por resposta é `pausedUntil` no vínculo. "Retomar agora" do painel (contrato 219, `resume`) só limpa
  `pausedUntil`: não envia nada e não responde o que chegou durante a pausa.
- O cartão `ligar` numa conversa já ligada e pausada mantém `pausedUntil` e o resultado diz "Atendimento ligado em
  Responder sozinho".
- `isEcho` (`service.ts`) só reconhece como do próprio app os envios do agente. A mensagem enviada pelo cartão
  `whatsapp-resposta` do Assistente conta como resposta do dono e pausa o agente.
- A regra do prompt do Assistente para atendimento fica em `main/claude-cli/chat.ts`.

## Requisitos

### Editar agente de atendimento

- R1. QUANDO o dono pede ao Assistente para mudar um agente de atendimento que já existe, O SISTEMA DEVE propor um cartão
  "Editar agente de atendimento" com o agente citado pelo nome e, para cada campo que muda (instruções, tom, o que nunca
  faz, modelo, nome), o **antes** e o **depois**. Campo que não muda não aparece como mudança.
- R2. O cartão DEVE ser editável antes do clique, como o de criar, e só grava com o clique em "Salvar alterações". Sem
  clique, nada muda.
- R3. A edição DEVE valer para todas as conversas ligadas àquele agente a partir da próxima mensagem; o cartão diz em
  quantas conversas o agente está ligado.
- R4. SE o agente citado não existir, ou o nome novo já for de outro agente, O SISTEMA DEVE mostrar o aviso no cartão e
  manter "Salvar alterações" desabilitado.
- R5. SE nada mudar em relação ao agente de hoje, O SISTEMA DEVE mostrar "Nada muda" e não gravar.

### O Assistente enxerga os agentes por inteiro

- R6. O SISTEMA DEVE dar ao Assistente, de cada agente de atendimento: nome, modelo, instruções, tom e o que nunca faz
  (com o mesmo teto de tamanho das outras fontes). De cada conversa atendida, além do que já vai: ritmo, horário e
  "pausar quando eu responder" (em minutos, ou "não pausa").

### Retomar e pausa por resposta

- R7. O cartão "Atendimento da conversa" DEVE ganhar a ação **Retomar**, que faz o mesmo que "Retomar agora" do painel
  (limpa a pausa; não envia nada; não responde o que chegou durante a pausa) e diz isso no cartão.
- R8. QUANDO o cartão `ligar` é proposto para uma conversa já ligada e pausada, O SISTEMA DEVE mostrar no cartão "Pausado
  até HH:MM porque você respondeu" e oferecer retomar no mesmo clique (opção marcada por padrão). O resultado depois do
  clique NUNCA diz "ligado" sem dizer também se continua pausado.
- R9. O cartão "Atendimento da conversa" DEVE permitir mudar "Pausar quando eu responder" da conversa (incluindo "Não
  pausar", que grava 0), com o antes e o depois.
- R10. QUANDO a conversa atendida for com um robô ou atendimento automático (o Assistente percebe pelas mensagens ou pelo
  que o dono disse), O Assistente DEVE sugerir "Não pausar" e explicar em uma frase por quê: o robô responde antes de dar
  tempo de retomar.

### Envio pelo próprio app

- R11. A mensagem enviada pelo cartão `whatsapp-resposta` do Assistente NÃO DEVE pausar o agente da conversa: o serviço do
  atendimento a reconhece como envio do app, do mesmo jeito que reconhece os envios do agente.
- R12. A mensagem que o dono escreve no WhatsApp (no celular, no WhatsApp do Mac ou no campo de resposta do app)
  continua pausando como hoje.

### Regras de conduta do Assistente (prompt)

- R13. Antes de afirmar se um agente existe, o que ele faz ou por que não respondeu, o Assistente DEVE consultar as fontes
  do atendimento (R6) e o histórico de atendimentos da conversa (0.34.0). Sem consultar, não afirma.
- R14. O Assistente NÃO DEVE dizer que um cartão faz algo que o cartão não faz. Em particular: "ligar" não tira a pausa
  (a não ser com a opção do R8), e "retomar" não responde o que chegou durante a pausa.
- R15. O Assistente NÃO DEVE mudar no cartão uma opção que o dono não pediu (por exemplo, "Apresenta-se como assistente").
  Se precisar de uma mudança para o cartão fazer sentido, pergunta antes.
- R16. Ao criar ou ligar um agente, o Assistente DEVE avisar que mensagens que já chegaram não serão respondidas.
- R17. O Assistente NÃO DEVE atribuir ao dono um vínculo com empresa que ele não declarou ("sou da MEZ" quando a MEZ é
  cliente). Na dúvida, usa o nome do dono sem empresa ou pergunta.

## Regras de negócio

- N1. Toda gravação continua exigindo o clique do dono no cartão. O Assistente propõe; o app grava.
- N2. Editar o agente não liga, desliga nem pausa conversa nenhuma. Retomar e mudar a pausa são do cartão da conversa.
- N3. "Responder sozinho" continua exigindo o aceite de risco que já existe (contrato 192); editar o agente não dispensa
  esse aceite numa conversa nova.
- N4. O que chegou durante a pausa continua sem resposta depois de retomar (decisão do contrato 219, mantida).
- N5. Nada sai da máquina além do que já sai hoje: o Assistente já manda ao Claude as fontes do atendimento; R6 acrescenta
  as regras do agente, que o próprio dono escreveu.

## Telas de impacto no usuário

1. **Assistente — cartão novo "Editar agente de atendimento"**: agente citado, campos com antes e depois, aviso de em
   quantas conversas vale, "Salvar alterações"; estados: nada muda, agente não existe, nome já usado, salvo.
2. **Assistente — cartão "Atendimento da conversa"**: ação "Retomar"; no "ligar" de conversa pausada, a linha da pausa e a
   opção de retomar; a linha "Pausar quando eu responder" com antes e depois; resultado que diz se ficou pausado.
3. Nenhuma mudança no painel Atendimento da conversa nem nas Automações.

Há telas mudadas, então o desenho dos dois cartões vem antes dos contratos de interface e precisa do ok do Andrew.

## Fora de escopo

1. O agente entender e tocar nos botões e listas do WhatsApp (hoje chegam como anexo indisponível). Spec própria.
2. Responder depois de retomar o que chegou durante a pausa.
3. Apagar agente de atendimento pelo Assistente.
4. Editar pelo Assistente o horário de atendimento, o limite por hora e "digitando…" (continuam no painel).
5. Mudar o padrão de 60 minutos da pausa por resposta para conversas novas.
6. Reconhecer automaticamente, no serviço, que o outro lado é um robô (R10 é só uma sugestão do Assistente).

## Verificação end-to-end

1. Com um agente de atendimento de teste ligado numa conversa de teste, pedir ao Assistente "mude as regras do agente X
   para incluir: se pedirem e-mail, informe Y". Sai o cartão com o antes e o depois só das instruções e "vale em 1
   conversa". Salvar. Em Automações › Atendimento, o agente mostra o texto novo.
2. Pedir "o que o agente X faz?": a resposta cita as regras reais (as gravadas no passo 1), sem inventar.
3. Pedir um cartão de edição sem mudança: "Nada muda", botão desabilitado. Pedir para renomear para o nome de outro agente:
   aviso e botão desabilitado.
4. Responder na conversa de teste pelo WhatsApp: o painel mostra "Pausado até…". Pedir ao Assistente "liga o agente nessa
   conversa": o cartão mostra a pausa e a opção de retomar marcada; depois do clique, o painel não mostra mais pausa e o
   resultado do cartão diz "ligado, sem pausa".
5. Pedir "retoma o atendimento dessa conversa": cartão "Retomar" com a frase de que não responde o que chegou na pausa;
   depois do clique, a pausa some.
6. Pedir "não pause mais quando eu responder nessa conversa": cartão com "60 min → Não pausar". Depois do clique, responder
   pelo WhatsApp não cria pausa.
7. Com a pausa de volta a 60 min, enviar uma mensagem pelo cartão "Responder no WhatsApp" do Assistente: o agente NÃO
   fica pausado. Responder pelo WhatsApp do celular: fica pausado.
8. Perguntar ao Assistente por que o agente não respondeu uma mensagem: ele consulta o histórico e cita o motivo
   registrado, sem afirmar nada que o histórico não diga.
