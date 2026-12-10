---
feature: atendimento-historico-detalhado
titulo: Histórico detalhado de cada atendimento, por pessoa
status: aprovada
aprovada_em: 2026-12-10
versao_alvo: 0.34.0
data: 2026-12-10
semana: 2026-W50
depende_de: passagem-e-volta-de-versao (0.33.0, publicada em 10/12/2026) pela fila de versões e pelo `service.ts`
---

# Spec — Histórico detalhado de cada atendimento, por pessoa

## Problema e objetivo

O Andrew olhou uma conversa em que o contato escreveu e o agente não respondeu, e o app não tinha
como dizer por quê. O pedido dele (10/12/2026): ver, por pessoa, cada atendimento feito pela IA,
se respondeu ou não, quanto tempo o contato esperou, o tema, tudo.

Hoje o app só registra o que o agente **fez**. Mensagem que chega e não é respondida não deixa
rastro, o tempo de espera não é guardado e não existe tema por atendimento. O objetivo é que toda
mensagem de contato numa conversa com agente tenha um desfecho registrado e visível, com motivo,
espera e tema.

## Como é hoje (levantamento de 10/12/2026, main `57bc1d1`, dados reais de 09 e 10/12)

- `whatsapp/atendimento/service.ts` → `onMessage` não grava nada quando ignora a mensagem: conversa
  pausada porque o dono respondeu, vínculo desligado, "Pausar todos", mensagem com mais de 5 minutos
  (`INCOMING_MAX_AGE_MS`). Só `out-of-hours` vira linha. Também não grava quando agenda a resposta.
- Em 09/12, de cerca de 20 mensagens de contato em conversas com agente, umas 7 caíram na pausa de
  60 minutos que começa quando o dono responde (`pauseOnMyReplyMinutes`), sem nenhum registro.
- Cada linha do histórico (`AtendimentoLogEntry`) tem `at`, `chatId`, `agentId`, `action`,
  `messageId?`, `reason?`, `motivo?`. Não tem a hora nem o id da mensagem respondida: o tempo de
  espera não sai do histórico.
- Não há tema por atendimento. Existem só o resumo da conversa inteira e a etiqueta da triagem.
- O vínculo (`AtendimentoBinding`) não guarda quando foi criado. Um agente ligado hoje numa conversa
  mostra "atendendo" ao lado de mensagens de ontem que ele nunca viu.
- A tela do histórico (`AtendimentoLog.tsx`, nas Automações) é uma tabela Quando / Conversa / Agente
  / O que fez / Detalhe, com filtro por conversa e 200 linhas. O painel da conversa
  (`AtendimentoPanel.tsx`) só mostra "N respostas hoje".
- O histórico guarda os 5.000 eventos mais recentes (`ATENDIMENTO_LOG_MAX`).

## Requisitos

- **R1** QUANDO chega mensagem de contato numa conversa com vínculo, O SISTEMA DEVE registrar um
  atendimento com desfecho. Uma sequência de mensagens do contato respondida de uma vez é **um**
  atendimento, com a contagem de mensagens.
- **R2** Os desfechos são: **Respondeu**, **Propôs** (rascunho esperando o dono), **Passou para
  você**, **Não respondeu**, **Cancelou** (o dono ou o contato escreveu antes de a resposta sair) e
  **Falhou**.
- **R3** Todo "Não respondeu" DEVE ter um motivo em texto de gente: "você tinha respondido há
  pouco (pausa até 20:35)", "conversa pausada até HH:MM", "atendimento desligado nesta conversa",
  "todos os atendimentos pausados", "fora do horário", "limite de respostas atingido", "mensagem
  chegou antes de o agente ser ligado" e "mensagem antiga (o app estava fechado)".
- **R4** Todo atendimento DEVE guardar a hora em que a primeira mensagem do contato chegou e, se
  houve resposta, a hora em que a primeira parte saiu. A tela mostra a espera ("esperou 42 s",
  "esperou 3 min"). Sem resposta, mostra há quanto tempo o contato espera, até o dono responder.
- **R5** Todo atendimento em que o modelo foi chamado (Respondeu, Propôs, Passou para você) DEVE ter
  um **tema** de até 60 caracteres, escrito pelo próprio agente na mesma chamada que gera a
  resposta, sem chamada extra. Atendimento sem chamada ao modelo fica sem tema.
- **R6** O vínculo DEVE guardar quando foi ligado pela última vez. O painel da conversa mostra
  "Atendendo desde 10/12 às 08:37. Mensagens anteriores não são respondidas."
- **R7** No painel **Atendimento** da conversa do WhatsApp, O SISTEMA DEVE mostrar os atendimentos
  daquela pessoa, do mais novo para o mais velho: quando, desfecho, espera, tema e motivo. No topo,
  o resumo do período: quantos chegaram, quantos foram respondidos, quantos não, e a espera média.
- **R8** Na aba de histórico do atendimento (Automações), a tabela DEVE passar a ter uma linha por
  atendimento, com as colunas Quando, Pessoa, Agente, Desfecho, Espera, Tema e Detalhe, filtros por
  pessoa, agente, desfecho e período (hoje, 7 dias, 30 dias) e os mesmos totais do R7.
- **R9** Clicar num atendimento, em qualquer das duas telas, DEVE abrir a conversa naquela mensagem.

## Regras de negócio

- **N1** Nada disso muda quando o agente responde. A spec só registra e mostra; pausa, limite,
  horário e ritmo continuam como estão.
- **N2** O tema é o único conteúdo novo guardado. Fica na pasta de dados, com `0600`, como o resto
  do histórico, e nunca sai da máquina.
- **N3** Conversa sem vínculo não gera atendimento.
- **N4** As linhas antigas do histórico continuam legíveis: aparecem como atendimentos sem espera e
  sem tema.
- **N5** O limite de 5.000 eventos continua valendo, com o atendimento contando como um evento.
- **N6** Os totais contam atendimentos, não mensagens nem partes de resposta.

## Telas de impacto no usuário

1. **Painel Atendimento da conversa (WhatsApp):** seção nova "Atendimentos desta conversa", com o
   resumo e a lista (R7), e a linha "Atendendo desde…" (R6).
2. **Histórico do atendimento (Automações):** tabela redesenhada, filtros e totais (R8).

As duas telas mudam: o desenho passa pelo ok do Andrew antes dos contratos de UI. Depois da
implementação dá para gerar a apresentação do cliente com prints reais; pergunto antes de gerar.

## Fora de escopo

1. Mudar o padrão da pausa de 60 minutos quando o dono responde (decisão de produto à parte; hoje
   dá para reduzir na configuração do atendimento ou usar "Retomar agora").
2. Responder mensagens que chegaram antes de o agente ser ligado.
3. Guardar em disco as respostas pendentes para sobreviverem a fechar ou atualizar o app.
4. Log em arquivo do app instalado (frente `arquitetura-seguranca`).
5. Tema para atendimentos antigos ou para os que não chamaram o modelo.
6. Exportar o histórico (planilha, PDF) e gráficos.
7. Tirar o texto livre do motivo de "Passou para você", que hoje pode citar o assunto.

## Verificação end-to-end

1. Ligar um agente a uma conversa: o painel mostra "Atendendo desde" com a hora de agora.
2. O contato manda duas mensagens seguidas e o agente responde: aparece um atendimento "Respondeu",
   com 2 mensagens, a espera e um tema.
3. O dono responde na conversa e o contato escreve de novo em menos de 60 minutos: aparece "Não
   respondeu: você tinha respondido há pouco (pausa até HH:MM)", com a espera correndo.
4. Desligar o vínculo e receber mensagem: "Não respondeu: atendimento desligado nesta conversa".
5. Pôr o agente em modo de proposta e receber mensagem: "Propôs", com tema.
6. No histórico das Automações: filtrar pela pessoa e por "Não respondeu" mostra só as linhas dos
   passos 3 e 4; os totais batem com a lista; clicar numa linha abre a conversa na mensagem.
7. `pnpm gates` verde, com checagens novas no smoke para os passos 2, 3 e 6 e prints das duas telas.
