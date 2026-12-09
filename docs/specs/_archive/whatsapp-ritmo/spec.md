---
feature: whatsapp-ritmo
titulo: Ritmo humano das respostas automáticas no WhatsApp
status: arquivado
aprovada_em: 2026-12-09
desenho_aprovado_em: 2026-12-09
versao_alvo: 0.31.0
data: 2026-12-09
semana: 2026-W50
depende_de: assistente-atendimento-auto (0.29.0)
---

# Spec — Ritmo humano das respostas automáticas no WhatsApp

## Problema e objetivo

O atendimento em "Responder sozinho" já espera um tempo sorteado e mostra "digitando…", mas o
ritmo só se ajusta conversa por conversa, dentro do painel, e a resposta ainda tem cara de máquina:
sai num bloco único de até 1000 caracteres, com no máximo 12 segundos de "digitando", sem marcar a
mensagem como lida, sem limite por dia e sem horário de silêncio geral. O dono pediu, em 09/12/2026,
poder configurar o atraso "para o WhatsApp não bloquear e não parecer uma IA escrevendo".

Objetivo: um lugar único para definir o ritmo padrão de todas as conversas atendidas, e uma
sequência de envio que se pareça com a de uma pessoa (lê, pensa, digita, manda em mensagens curtas),
com tetos de volume que não dependem de lembrar de configurar.

Limite honesto, que a tela também diz: isso reduz o risco de bloqueio, não elimina. O app usa um
cliente não oficial do WhatsApp e o que mais derruba conta é denúncia de quem recebe.

## Como é hoje (levantamento de 09/12/2026, main `d748e4c`)

- Por conversa (`AtendimentoBinding`, `src/shared/atendimento.ts`): atraso mínimo e máximo em minutos
  inteiros (0 a 120, padrão 2 a 5), "digitando…" ligado, horário opcional, até 6 respostas por hora,
  pausa de 60 min quando a pessoa responde. Edita-se só no painel de atendimento da conversa.
- Teto geral fixo de 30 respostas por hora somando todas as conversas, sem tela.
- "Digitando…": 1 s a cada 15 caracteres, entre 2 e 12 s. A ponte aceita só `composing` e `paused`.
- Uma mensagem por resposta, até 1000 caracteres. Não marca como lida. Sem limite diário.
- Fora do horário ou acima do limite, a mensagem é descartada com uma linha no histórico.
- A resposta pendente vive em memória e some ao fechar o app.
- O cartão do Assistente cria o atendimento sempre com os padrões e não deixa mudar o ritmo.
- Envio manual e proposta em Rascunho vão direto, sem atraso.

## Requisitos

- **R1 Ritmo padrão.** QUANDO a pessoa abre Configurações › Contas › WhatsApp, O SISTEMA DEVE mostrar
  a seção "Ritmo das respostas automáticas" com o ritmo que vale para toda conversa atendida que não
  tenha ritmo próprio.
- **R2 Três ritmos prontos e um personalizado.** A seção oferece "Rápido" (20 s a 1 min), "Natural"
  (2 a 5 min, o padrão, igual ao comportamento de hoje), "Calmo" (5 a 15 min) e "Personalizado"
  (mínimo e máximo livres, com unidade em segundos ou minutos, de 5 s a 120 min, máximo ≥ mínimo).
- **R3 Ritmo próprio por conversa.** No painel de atendimento da conversa, "Usar o ritmo padrão" vem
  ligado e governa só o atraso; desligado, aparecem o atraso mínimo e o máximo da conversa, agora
  aceitando segundos. O limite por hora da conversa e a pausa quando a pessoa responde continuam
  campos de cada conversa, sempre visíveis no painel. Conversas que já existem e têm atraso diferente
  do padrão antigo (2 a 5 min) ficam com ritmo próprio;
  as demais passam a seguir o padrão. Nenhuma muda de comportamento na atualização, salvo
  o atraso zero, que passa a 5 s (o piso da N2). O atraso vale também para a proposta em Rascunho, como hoje.
- **R4 Ler antes de responder.** QUANDO o atraso vence, O SISTEMA DEVE marcar a mensagem como lida,
  esperar um tempo de leitura proporcional ao tamanho do que chegou (1 a 8 s) e só então mostrar
  "digitando…". "Marcar como lida antes de responder" é um interruptor, ligado por padrão.
- **R5 Digitação proporcional.** O tempo de "digitando…" passa a seguir o tamanho de cada mensagem
  enviada (cerca de 5 caracteres por segundo, com variação de até 25% para mais ou para menos, entre
  2 e 45 s), e o "digitando…" se mantém aceso durante todo esse tempo.
  Com o "digitando…" desligado na conversa, a espera acontece do mesmo jeito, só sem o sinal.
- **R6 Mensagens curtas.** QUANDO a resposta tem mais de um parágrafo ou passa de 280 caracteres,
  O SISTEMA DEVE enviá-la em até 3 mensagens, cortando só em fim de parágrafo ou de frase, cada uma
  com o seu "digitando…" e uma pausa de 1 a 4 s entre elas. "Dividir respostas longas" é um
  interruptor, ligado por padrão. A resposta dividida conta como uma no limite por hora e por dia.
- **R7 Limites gerais na tela.** A seção mostra e deixa ajustar o teto de respostas por hora somando
  todas as conversas (1 a 60, padrão 30) e um teto novo por dia (1 a 300, padrão 80).
- **R8 Limite atingido não some em silêncio.** QUANDO um teto (por hora da conversa, geral por hora
  ou por dia) impede a resposta, O SISTEMA DEVE passar a conversa para a pessoa com uma notificação
  por conversa e por motivo, no máximo uma a cada 60 min, além da linha no histórico. A notificação
  diz o motivo resumido ("Limite do dia atingido") e nunca traz trecho de mensagem.
- **R9 Horário de silêncio geral.** Interruptor "Não responder sozinho entre" com início e fim
  (padrão desligado; sugestão 22:00 a 07:00). No silêncio vale o mesmo que hoje vale fora do horário
  da conversa: a mensagem não é respondida depois; fica para a pessoa, com a notificação de R8.
  Vale só para o "Responder sozinho": proposta em Rascunho continua saindo. O horário da própria
  conversa continua como hoje, sem notificação.
- **R10 O cartão do Assistente diz o ritmo.** Os cartões "Criar agente de atendimento" e "Atendimento
  da conversa" mostram, na linha de opções, o ritmo que vai valer ("Ritmo padrão: responde em 2 a
  5 min, em mensagens curtas") e o link "Mudar o ritmo", que abre a seção de R1. O Assistente
  continua sem mudar ritmo por cartão. A caixa do risco do "Responder sozinho" passa a descrever o
  ritmo que vale: leitura, espera e mensagens curtas. Conversa com ritmo próprio mostra "Ritmo desta
  conversa: responde em 1 a 3 min, em mensagens curtas", sem o link.
- **R11 Aviso na seção.** A seção traz, sempre visível, o texto: "Isso deixa as respostas com ritmo
  de gente e reduz o risco de bloqueio, mas não elimina: o WhatsApp pode bloquear contas que
  respondem de forma automática."
- **R12 Histórico explica.** Cada linha do histórico do atendimento que não virou resposta diz o
  motivo novo quando for o caso: limite do dia, limite geral da hora, horário de silêncio. O horário
  de silêncio é um motivo próprio, separado do "Fora do horário" da conversa.

## Regras de negócio

- **N1** O ritmo é aplicado no processo principal. A tela só grava configuração; nenhum atraso é
  contado no renderer.
- **N2** Pisos e tetos valem no código, não só na tela: atraso mínimo nunca abaixo de 5 s; teto geral
  nunca acima de 60 por hora nem de 300 por dia; no máximo 3 mensagens por resposta.
- **N3** Envio com clique (mensagem manual, cartão de resposta, proposta em Rascunho) continua sem
  atraso, sem "lida" automática e sem divisão.
- **N4** "Marcar como lida" só é enviado para a conversa atendida, só no modo "Responder sozinho" e só
  para as mensagens que entraram na resposta. O comando novo da ponte recusa grupo. A mensagem que o agente
  passa para a pessoa fica não lida.
- **N5** Se chega mensagem nova no meio da sequência (entre uma mensagem curta e a outra), o resto não
  sai. Se quem escreveu foi o contato, a mensagem nova segue o atraso normal e gera resposta nova. Se
  quem escreveu foi o dono, vale a pausa de "Pausar quando eu responder".
- **N6** Com o app bloqueado, o atendimento segue como hoje; os canais novos de configuração são
  recusados.
- **N7** Nada disto cria envio novo: continua existindo um único caminho que envia sem clique, o
  atendimento em "Responder sozinho", com a mesma prova de autoridade.

## Telas de impacto no usuário

1. **Configurações › Contas › WhatsApp**: seção nova "Ritmo das respostas automáticas" (ritmos
   prontos, personalizado, ler antes, dividir, tetos por hora e por dia, silêncio, aviso).
2. **Painel de atendimento da conversa**: interruptor "Usar o ritmo padrão" e campos em segundos.
3. **Cartões de atendimento do Assistente**: linha do ritmo e link "Mudar o ritmo".
4. **Histórico do atendimento**: motivos novos.
5. **Notificação** de limite ou silêncio.

Há telas: depois da implementação dá para gerar a apresentação do cliente com prints reais.

## Fora de escopo

1. Responder depois que o horário de silêncio acaba, e guardar resposta pendente entre reinícios.
2. Mudar o ritmo pelo cartão do Assistente ou por conversa com o Assistente.
3. Atraso em envio com clique.
4. Aparecer "online", esconder "visto por último" ou qualquer outra presença.
5. Atendimento em grupo, áudio de resposta, figurinha, reação automática.
6. Funcionar com o app fechado ou o Mac dormindo (decisão de produto: só com a máquina ligada).

## Verificação end-to-end

No serviço falso do WhatsApp (smoke): com o ritmo "Rápido" e os tempos encurtados pelo roteiro, uma
mensagem recebida gera, nesta ordem, `read`, `composing`, envio da 1ª mensagem, `composing`, envio da
2ª; o histórico mostra uma resposta; a 2ª mensagem não sai se a pessoa responde no meio; com o teto
do dia em 1, a segunda conversa recebe a notificação e nenhuma mensagem; em horário de silêncio nada
sai; o cartão do Assistente mostra o ritmo; a conversa antiga com 1 a 3 min continua com 1 a 3 min.
