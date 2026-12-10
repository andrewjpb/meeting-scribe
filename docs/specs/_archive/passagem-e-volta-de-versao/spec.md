---
feature: passagem-e-volta-de-versao
titulo: Passagem que acompanha o vínculo e proteção na volta de versão
status: aprovada
aprovada_em: 2026-12-10
ajustada_em: 2026-12-10 (R6, R8 e R9, depois do levantamento para o plan)
desenho_aprovado_em: 2026-12-10 (faixa da recuperação, mockups 01 a 04)
versao_alvo: 0.33.0
data: 2026-12-10
semana: 2026-W50
depende_de: agentes-personagem (0.32.0), já publicada
---

# Spec — Passagem que acompanha o vínculo e proteção na volta de versão

## Problema e objetivo

Duas pendências da 0.32.0 podem confundir quem usa ou custar dados.

1. **A passagem fica presa à conversa.** Quando o agente passa o atendimento para a pessoa, a
   conversa fica em "Passou para você". Esse estado é guardado só pelo número da conversa. Se o
   agente é excluído ou desligado e outro agente é ligado à mesma conversa, o novo já aparece em
   "Passou para você" no selo e no cartão, sem nunca ter passado nada.
2. **Voltar de versão perde dados.** Quem instala a 0.31.0 por cima da 0.32.0 perde os agentes
   criados ou editados na versão nova e pode perder o atendimento inteiro. Voltar para a 0.32.0
   depois não traz nada de volta.

Objetivo: o estado de uma conversa passa a acompanhar o vínculo com o agente, e a volta de versão
deixa de custar dados em tudo o que ainda dá para proteger.

## Como é hoje (levantamento de 10/12/2026, main `2e8eb09`)

**Passagem.**
- Vive num `Map` em memória, por `chatId`, sem agente nem vínculo
  (`src/main/whatsapp/atendimento/service.ts:234`). Termina só quando a pessoa responde
  (`service.ts:692-707`) ou quando o app fecha.
- Apagar o vínculo (`store.ts:188-198`), excluir o agente (`store.ts:158-169`, que deixa o vínculo
  desligado com o `agentId` antigo e a pausa) e trocar o agente de uma conversa
  (`AtendimentoPanel.tsx:298-301`, `chat/actions.ts:2364-2386`) chamam `stateChanged`
  (`service.ts:761-770`), que descarta pendência, execução e proposta, mas não toca na passagem.
- Com o vínculo ligado, trocar o agente mantém a proposta e a pendência do agente anterior
  (`service.ts:766`).
- O cartão do agente conta os vínculos desligados e pega o motivo da passagem pelo número da
  conversa, então pode mostrar o motivo de outro agente (`src/main/agents/live.ts:102-107`).
- A regra de o agente se identificar na primeira resposta do dia olha só a conversa
  (`service.ts:415-419`): um agente novo não se apresenta se o anterior já respondeu hoje.
- O smoke contorna o defeito mandando "uma resposta minha" antes de conferir o agente novo
  (`src/main/smoke.ts:20309-20312`).

**Volta de versão.** A 0.31.0 lê com esquema estrito, que recusa campo desconhecido.

| Arquivo | Campo novo da 0.32.0 | O que a 0.31.0 faz |
|---|---|---|
| `agents.json` | `character`, `fromTemplate`, `tone` | Esconde cada agente que tem campo novo. Na primeira gravação, reescreve o arquivo sem eles: perda definitiva. |
| `whatsapp/atendimento.json` | `character`, `fromTemplate` no agente | Recusa o arquivo inteiro e o renomeia para `atendimento.json.corrupt-<ms>`. Agentes e vínculos somem. |
| `chats/<id>.json` | `personagem`, `personagemSugerido` nos cartões | Ignora a conversa, sem tocar no arquivo. Volta sozinha na 0.32.0. |

- Nenhum store lê arquivos `.corrupt-*`, então nada volta sozinho.
- O app não tem atualização automática com bloqueio: a busca só oferece versão maior, mas nada
  impede abrir um `.dmg` antigo e arrastar por cima.
- A 0.31.0 já está publicada e não muda. A proteção só pode morar na versão nova.

## Requisitos

### Parte A — O estado da conversa acompanha o vínculo

- **R1** QUANDO o vínculo de uma conversa é apagado, é desligado (inclui excluir o agente e o
  "desligar" do Assistente) ou passa a apontar para outro agente, O SISTEMA DEVE encerrar a
  passagem daquela conversa antes de avisar a tela: `handedOffAt` ausente no estado da conversa.
- **R2** QUANDO o agente de uma conversa muda com o vínculo ligado, O SISTEMA DEVE descartar a
  proposta e a pendência do agente anterior, como já faz ao desligar.
- **R3** QUANDO o agente de uma conversa muda, O SISTEMA DEVE contar, na regra de se identificar na
  primeira resposta do dia, só as respostas do agente atual.
- **R4** O cartão do agente DEVE contar como "passou para você" só as conversas com vínculo ligado
  àquele agente, e o motivo mostrado DEVE ser de uma passagem daquele agente.
- **R5** QUANDO o vínculo é desligado ou o agente é excluído, O SISTEMA DEVE zerar a pausa
  ("Pausado até") daquela conversa. Trocar o agente com o vínculo ligado mantém a pausa.

### Parte B — Recuperar o que a volta de versão tirou

- **R6** QUANDO o app abre e existe `whatsapp/atendimento.json.corrupt-<ms>` ainda não examinado, com
  conteúdo válido no esquema atual, O SISTEMA DEVE recuperar do mais recente os agentes e os
  vínculos que faltam no `atendimento.json` atual. O que já existe no arquivo atual vence (agente
  por `id`, vínculo por `chatId`). Os vínculos recuperados voltam **desligados** e sem pausa:
  nenhum agente volta a responder sozinho. O arquivo usado é renomeado para
  `atendimento.json.recuperado-<ms>`; os outros `.corrupt-*` ficam como estão e não são examinados
  de novo.
- **R7** Toda vez que o app grava `agents.json`, O SISTEMA DEVE gravar também, de forma atômica e
  com permissão `0600`, um espelho com o mesmo conteúdo e o resumo (sha256) do arquivo gravado. Na
  primeira abertura da versão nova, o espelho nasce do arquivo atual.
- **R8** QUANDO o app abre, o resumo do `agents.json` não bate com o do espelho e o arquivo não tem
  nenhum agente com os campos que a versão anterior recusa (`character`, `fromTemplate`, `tone`),
  O SISTEMA DEVE devolver ao arquivo os agentes que estão no espelho, faltam no arquivo e têm algum
  desses campos. Agente que a versão anterior enxergava e que foi apagado lá não volta.
- **R9** QUANDO R6 ou R8 recuperam alguma coisa, O SISTEMA DEVE mostrar uma faixa de aviso nas abas
  Agentes e Atendimento, dizendo quantos agentes e quantas conversas voltaram e que as conversas
  voltaram desligadas. A faixa fica até a pessoa fechar e só reaparece com uma recuperação nova.
  Sem recuperação, nenhuma faixa.

### Parte C — Daqui em diante, campo desconhecido não derruba nada

- **R10** Ao ler `agents.json`, `whatsapp/atendimento.json` e `chats/<id>.json`, um campo
  desconhecido num item NÃO DEVE descartar o item nem o arquivo. O campo é ignorado no uso e
  mantido no disco nos itens que não foram editados.
- **R11** A documentação (guia do app, README e notas da versão) DEVE trocar o aviso atual sobre
  voltar de versão por um que diga o que passa a ser recuperado e o que não é.

## Regras de negócio

- **N1** A passagem continua só em memória: termina quando a pessoa responde, quando o app fecha e,
  agora, nos casos do R1.
- **N2** O limite de mensagens do dia e o "N respostas hoje" do painel continuam por conversa: o
  contato recebeu aquelas mensagens, não importa de qual agente.
- **N3** A pausa é da conversa: sobrevive à troca de agente e só é zerada nos casos do R5 e pelo
  "Retomar agora".
- **N4** Na recuperação, o arquivo atual sempre vence. Nada é apagado nem sobrescrito por ela.
- **N5** O espelho e os arquivos `.recuperado-*` ficam na pasta de dados, com `0600`, e nunca
  guardam segredo: têm o mesmo conteúdo dos arquivos que já existem ali.
- **N6** A validação do que chega pelos canais da tela (IPC) continua estrita. A tolerância do R10
  vale só para a leitura dos arquivos em disco.
- **N7** Agendamentos de um agente recuperado voltam a rodar sem ação da pessoa, porque apontam
  para o mesmo `id`.

## Telas de impacto no usuário

Nenhuma tela nova. Uma faixa de aviso nova em duas abas que já existem.

- **Atendimento e WhatsApp:** o selo do cabeçalho e o cartão do agente deixam de mostrar "Passou
  para você" para um agente que acabou de ser ligado à conversa. O agente novo responde e se
  apresenta.
- **Faixa depois de uma recuperação**, nas abas Agentes e Atendimento, acima da lista, com o mesmo
  componente da faixa dos agentes prontos e um X para fechar: "Recuperamos 3 agentes e 2 conversas
  do atendimento que uma versão anterior do app tinha deixado de fora. As conversas voltaram
  desligadas: ligue as que quiser." Com um só tipo recuperado, a frase cita só ele.

O app não tem aviso genérico disparado pelo processo principal (levantamento de 10/12/2026), então
a faixa é um elemento novo nessas duas telas. O desenho (`mockups/png/01` a `04`) foi aprovado pelo
Andrew em 10/12/2026.

## Fora de escopo

1. Mudar a 0.31.0 ou impedir a instalação de um `.dmg` antigo.
2. Recuperar agentes das Automações de quem já voltou de versão antes da 0.33.0: a 0.31.0 reescreveu
   o arquivo e não sobrou cópia.
3. Proteger a própria ida da 0.32.0 para a 0.31.0 enquanto a pessoa estiver na 0.31.0: lá os
   agentes novos continuam escondidos. O que muda é que voltam ao atualizar.
4. Backup e restauração gerais, tela Sistema, versão de formato e quarentena uniformes: seguem na
   frente `arquitetura-seguranca` (R15 e R20), ainda não implementada.
5. Guardar a passagem em disco, ou um botão para devolver a conversa ao agente sem responder.
6. Botão na tela para apagar um vínculo (hoje só existe o canal).
7. As outras pendências da auditoria da 0.32.0 (lista do Atendimento em outra janela, selo cortado,
   texto sob a barra de abas, acabamentos P10 a P13).
8. Pacote do Linux.

## Verificação end-to-end

1. Ligar o agente A a uma conversa, fazer A passar para a pessoa (limite ou silêncio): selo e cartão
   mostram "Passou para você".
2. Excluir A e ligar o agente B à mesma conversa, sem responder: o selo de B não mostra "Passou para
   você", o cartão de B não conta a conversa como passada, e a próxima mensagem do contato recebe
   resposta de B, que se identifica.
3. Repetir trocando A por B pelo painel, com o vínculo ligado e uma proposta de A pendente: a
   proposta some e a pausa, se houver, continua.
4. Desligar um vínculo pausado e ligar de novo: não está mais pausado.
5. Com a 0.33.0, criar um agente com personagem nas Automações e um no Atendimento, com um vínculo.
   Fechar. Abrir a 0.31.0, deixar chegar uma mensagem e salvar qualquer agente. Fechar.
6. Abrir a 0.33.0: os dois agentes estão de volta e o vínculo também, desligado. O agendamento do
   agente recuperado roda. A faixa aparece nas abas Agentes e Atendimento com as contagens certas,
   some ao fechar e não reaparece na abertura seguinte.
7. Apagar na 0.31.0 um agente antigo (sem campo novo) e voltar: ele não reaparece.
8. Pôr à mão um campo desconhecido num agente de `agents.json` e num de `atendimento.json`: os dois
   continuam na lista, e depois de salvar outro agente o campo continua no arquivo.
9. `pnpm gates` verde, com o smoke sem o contorno de `smoke.ts:20309-20312` e com checagens novas
   para os passos 2, 6 e 8.
