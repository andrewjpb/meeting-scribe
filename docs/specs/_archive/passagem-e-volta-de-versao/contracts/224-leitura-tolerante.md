# Contrato 224: campo desconhecido não derruba agente, atendimento nem conversa

Feature `passagem-e-volta-de-versao` · Wave 2 · Depende de: 221 e 222 na main · Spec `../spec.md` (R10; N6) · Plan `../plan.md` (D11). **Você não commita.** Caminhos relativos a `apps/desktop/`.

Constituição: `CLAUDE.md` do usuário e o do projeto. Prevalecem sobre este contrato.

## Pré-condições
- `git merge --ff-only main` feito, com o 221 e o 222 na main.
- Leia `src/shared/automations-schema.ts` (`agentFields`, `agentSchema`, `agentInputSchema`, `agentScopeSchema`, `agentOutputSchema`, a checagem `Same<…, Agent>`), `src/shared/atendimento-schema.ts` (`atendimentoAgentSchema`, `atendimentoBindingSchema` com o `.refine`, `atendimentoHoursSchema`, `atendimentoFileSchema`, os `*InputSchema`), `src/main/chat/store.ts` (`chatActionSchema` e suas variantes, `messageSchema`, `chatSchema`, `chatScopeSchema`, onde a conversa é lida e regravada), `src/main/chat/service.ts` (uso de `chatScopeSchema` na entrada), `src/main/agents/store.ts` e `src/main/whatsapp/atendimento/store.ts` (`load` e `write`).

## Superfície
- `src/shared/automations-schema.ts`: o esquema de disco do agente (`agentSchema`, mesmo nome) aceita e preserva chave desconhecida no agente e nos aninhados (escopo e saída), por variantes de disco próprias. `agentInputSchema` e os aninhados que ele usa continuam estritos. A checagem de tipo contra `Agent` passa a comparar com a variante estrita.
- `src/shared/atendimento-schema.ts`: os esquemas de disco (`atendimentoAgentSchema`, `atendimentoBindingSchema`, `atendimentoFileSchema`, mesmos nomes) aceitam e preservam chave desconhecida no agente, no vínculo (antes do `.refine`), nos horários e no topo do arquivo. Os `*InputSchema` continuam estritos.
- `src/main/chat/store.ts`: os esquemas de disco da conversa (`chatSchema`, `messageSchema`, cada variante de `chatActionSchema` e o escopo gravado) aceitam e preservam chave desconhecida. O escopo usado para validar a entrada em `src/main/chat/service.ts` continua estrito (variante separada, se hoje é o mesmo objeto).
- `src/main/agents/store.ts`, `src/main/whatsapp/atendimento/store.ts`: só o necessário para que os itens não editados sejam regravados com as chaves desconhecidas.
- Testes: `test/agentes-personagem-campos.test.ts` (ou o teste que cobre o store de agentes), `test/atendimento-store.test.ts`, `test/chat.test.ts`, e um teste dos esquemas de entrada.

## Critérios de aceite
- **CA1** Dado um `agents.json` com um agente que tem `futuro: { a: 1 }` no topo, dentro do escopo e dentro da saída, quando o store lê, então o agente aparece na lista; quando **outro** agente é salvo, então o arquivo regravado ainda tem as três chaves naquele agente, e o espelho (`agents.espelho.json`) também.
- **CA2** Editar o próprio agente que tinha a chave desconhecida não o faz sumir (a chave pode se perder nesse agente).
- **CA3** Dado um `atendimento.json` com chave desconhecida num agente, num vínculo, nos horários de um vínculo e no topo, quando o store lê, então nenhum `.corrupt-*` é criado e agentes e vínculos aparecem; quando outro vínculo é salvo, então as quatro chaves continuam no arquivo.
- **CA4** Dado um `chats/<id>.json` com chave desconhecida num cartão de criar atendimento, num cartão de criar triagem, numa mensagem e no topo, quando a lista de conversas é lida, então a conversa aparece; quando uma mensagem nova é acrescentada, então as quatro chaves continuam nos itens antigos.
- **CA5** `agentInputSchema`, os esquemas de entrada do agente e do vínculo do atendimento e o escopo de entrada do chat recusam um objeto com uma chave desconhecida (um caso por esquema).
- **CA6** Valor inválido num campo conhecido continua como hoje: o agente das Automações é descartado da lista, e o `atendimento.json` vai para `.corrupt-<ms>`.
- **CA7** Os tipos exportados `Agent`, `AtendimentoAgent` e `AtendimentoBinding` não ganham assinatura de índice (o `typecheck` passa sem `as` novo nos consumidores).
- **CA8** Os testes de `test/recuperacao-agentes.test.ts` e `test/recuperacao-marcador.test.ts` passam sem mudança de asserção.

## Invariantes
- Os nomes exportados `agentSchema`, `atendimentoAgentSchema`, `atendimentoBindingSchema`, `atendimentoFileSchema` e `chatActionSchema` continuam existindo e continuam sendo os de disco.
- A validação da entrada dos canais IPC não afrouxa (N6). `version` diferente da conhecida continua tratada como hoje.
- Nenhum arquivo do renderer é tocado. Nenhum arquivo de `src/main/recuperacao/` é tocado (o 223 trabalha lá em paralelo).

## Fora de escopo
- Tratar `version` mais nova (frente `arquitetura-seguranca`). Outros arquivos de dados além dos três. `src/main/smoke.ts`.

## Gates
- Da raiz do worktree: `pnpm --filter @meeting-scribe/desktop typecheck`, `lint`, `test` e `build`. **Não rode o smoke.**
- Testes exigidos: CA1 a CA6 e CA8.

## Relatório final
Arquivos alterados; a lista dos esquemas que ganharam variante de disco e dos que ficaram estritos; como a checagem de tipo de `Agent` ficou; resultado de cada gate com a contagem de testes. Não commitar.

## Adendo 1 (10/12/2026) — devolução única da revisão cega

Regra que faltou no contrato e passa a valer: **chave desconhecida vive só dentro do store, para a regravação. Tudo o que o store entrega ao resto do app (listas, itens, estado) tem só as chaves conhecidas.** Sem isso, o objeto lido do disco carrega a chave a mais até um esquema de entrada estrito, que recusa.

- **B1 (CA2).** `src/main/agents/store.ts`: `list` e `get` devolvem o agente sem as chaves desconhecidas (no topo, no escopo e na saída); o objeto completo fica só no que o `write` regrava. Novo **CA9**: dado um `agents.json` com um agente com `futuro` no topo, no escopo e na saída, `agentInputSchema.safeParse({ ...agenteListado })` (o que a tela faz ao editar, duplicar e testar) passa; depois de salvar essa edição o agente continua na lista; e um agente **não** editado continua com as três chaves no arquivo e no espelho. O teste do CA2 deixa de retirar a chave à mão.
- **B2.** `src/main/whatsapp/atendimento/store.ts`: `state()` (e o que mais sair do store) devolve agentes e vínculos sem as chaves desconhecidas, inclusive dentro dos horários; as chaves continuam voltando ao arquivo nos itens não editados. Novo **CA10**: dado um `atendimento.json` com chave desconhecida num vínculo e nos horários dele, `atendimentoBindingInputSchema.safeParse({ ...atendimentoBindingInputDe(vinculoDoEstado), enabled: false })` passa; salvar **outro** vínculo mantém as chaves desse no arquivo.
- **B3.** `src/main/chat/store.ts`: `get` e `list` entregam a conversa com o escopo só com as chaves conhecidas; a regravação continua preservando a chave desconhecida do escopo. Novo **CA11**: dada uma conversa com chave desconhecida no escopo, o escopo devolvido pelo store passa em `chatScopeSchema` (o estrito de `chat/service.ts`), e depois de uma mutação a chave continua no arquivo.
- **Varredura.** Confira se há outro objeto lido do disco por estes três stores que o renderer ou `src/main/chat/actions.ts` devolvem a um esquema de entrada estrito (cartões, mensagens, o agente do atendimento ao editar). Onde houver, aplique a mesma regra e diga no relatório; onde não houver, diga que conferiu.
- **Opcional barato.** Em `chatScopeFileSchema`, trocar `key in chatScopeFields` por `Object.hasOwn`.
- Continuam valendo: renderer e `src/main/recuperacao/` intocados; `src/shared/atendimento.ts` só entra se for o único jeito de cumprir o B2, e nesse caso diga por quê. As duas asserções de teste de cartão que você mudou (`assistant-atendimento.test.ts` e `assistant-atendimento-conversa.test.ts`) foram conferidas pela revisão como seguras e ficam.
