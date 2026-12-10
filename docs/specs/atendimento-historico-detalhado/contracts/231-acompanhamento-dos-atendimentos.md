# Contrato 231 — Acompanhamento: de eventos da conversa a atendimentos gravados

Feature: atendimento-historico-detalhado · Wave: 3 · Depende de: 227, 228
Constituição: `~/CLAUDE.md`, `README.md`. Caminhos relativos a `apps/desktop/`.

## Contexto mínimo

O serviço do atendimento do WhatsApp (`src/main/whatsapp/atendimento/service.ts`) sabe quando chega
mensagem de contato, quando a resposta sai, quando propõe, passa, falha, cancela ou pula. Este
contrato cria um módulo **à parte**, sem tocar no serviço, que recebe esses eventos por chamadas
simples e os transforma em registros `Atendimento` (contrato 227), gravados pelo registro do
contrato 228 (`gravar`, `obter`, `abertos`). O contrato 233 liga o serviço a este módulo.

Regras do modelo:
- Um atendimento é uma sequência de mensagens do contato numa conversa. O `id` é o id da primeira
  mensagem; `chegouEm` é a hora dela; `mensagens` é o tamanho da sequência.
- Atualizar um atendimento é chamar `gravar` de novo com o mesmo `id`.
- "Esperando" não é gravado: fica na memória e sai por `aguardando(chatId)`.
- "Aberto" é o atendimento sem `respondidoEm` e sem `encerradoEm`. Quando sai uma mensagem na
  conversa (do dono ou do agente), os abertos daquela conversa ganham `encerradoEm`.
- Nenhum texto de mensagem entra no módulo: só id, hora e quem mandou.
- Nenhum método lança nem rejeita: erro do registro é engolido e vai para o `log` injetado.

## Superfície

- Novo: `src/main/whatsapp/atendimento/acompanhamento.ts`, com
  `createAcompanhamento({ registro, now?, log? })`, onde `registro` é
  `Pick<ReturnType<typeof createAtendimentosRegistro>, 'gravar' | 'obter' | 'abertos'>`. Devolve:

```ts
interface Mensagem { id: string; at: number }           // at em ms
chegou(chatId, agentId, m: Mensagem): void               // mensagem do contato aceita para resposta
aguardando(chatId): { desde: string; mensagens: number } | undefined
respondeu(chatId, o?: { tema?: string }): Promise<void>  // saiu a primeira parte
cortou(chatId, por: 'dono' | 'contato'): Promise<void>   // resposta interrompida depois da 1ª parte
propos(chatId, o?: { tema?: string }): Promise<void>
propostaEnviada(chatId): Promise<void>
propostaDescartada(chatId): Promise<void>
passou(chatId, o: { detalhe: string; tema?: string }): Promise<void>
falhou(chatId, o: { detalhe: string }): Promise<void>
cancelou(chatId, por?: 'dono' | 'contato'): Promise<void> // nenhuma parte saiu
barrou(chatId, o: { motivo: 'limite' | 'fora-do-horario'; limite?: AtendimentoMotivo }): Promise<void>
pulou(chatId, agentId, m: Mensagem, o: { motivo: AtendimentoSemResposta; ate?: string; limite?: AtendimentoMotivo }): Promise<void>
saiu(chatId, at: number): Promise<void>                  // mensagem do dono saiu na conversa
ligou(chatId, agentId, ultimas: readonly { id: string; at: number; fromMe: boolean }[]): Promise<void>
```

- Novo: `test/atendimento-acompanhamento.test.ts`, com um registro falso em memória e relógio
  injetado.

## Critérios de aceite

- CA1: Dado `chegou('c1','a1',{id:'m1',at:T})` e `chegou('c1','a1',{id:'m2',at:T+5s})`, então
  `aguardando('c1')` é `{ desde: iso(T), mensagens: 2 }` e nada foi gravado.
- CA2: Dado o CA1, quando `respondeu('c1',{tema:'Orçamento'})` roda com o relógio em T+42s, então
  é gravado um atendimento `{ id:'m1', chatId:'c1', agentId:'a1', desfecho:'respondeu',
  chegouEm: iso(T), mensagens: 2, respondidoEm: iso(T+42s), registradoEm: iso(T+42s),
  tema:'Orçamento' }` e `aguardando('c1')` passa a `undefined`.
- CA3: Dado o CA2, quando `cortou('c1','contato')` roda, então o mesmo `id` é regravado com
  `cortado: 'contato'`, mantendo `respondidoEm` e `tema`. Sem resposta anterior na conversa, não
  grava nada.
- CA4: `propos` grava `desfecho:'propos'` sem `respondidoEm`; `propostaEnviada` regrava o mesmo
  `id` com `proposta:'enviada'` e `respondidoEm` = agora; `propostaDescartada` regrava com
  `proposta:'descartada'`, sem `respondidoEm`.
- CA5: `passou` grava `desfecho:'passou'` com `detalhe` e `tema` (quando veio); `falhou` grava
  `desfecho:'falhou'` com `detalhe`; `cancelou('c1','dono')` grava `desfecho:'cancelou'` com
  `cortado:'dono'`; `cancelou('c1')` grava sem `cortado`. Os três fecham a sequência
  (`aguardando` vira `undefined`). `detalhe` é cortado em `ATENDIMENTO_REASON_MAX` e numa linha.
- CA6: `barrou('c1',{motivo:'limite',limite:'dia'})` transforma a sequência aberta em
  `desfecho:'nao-respondeu'`, `semResposta:'limite'`, `limite:'dia'`, com as `mensagens` da
  sequência.
- CA7: Qualquer método de desfecho (`respondeu`, `propos`, `passou`, `falhou`, `cancelou`,
  `barrou`) chamado sem sequência aberta na conversa não grava nada e não lança.
- CA8 (pulo): `pulou('c1','a1',{id:'m1',at:T},{motivo:'dono-respondeu',ate:iso(T+50min)})` grava
  `{ id:'m1', desfecho:'nao-respondeu', semResposta:'dono-respondeu', ate, chegouEm: iso(T),
  mensagens: 1 }`.
- CA9 (pulo agrupa): Dado o CA8, quando `pulou` roda de novo na mesma conversa com `m2` e o mesmo
  motivo, então o `id:'m1'` é regravado com `mensagens: 2` (e o `ate` mais recente). Com motivo
  diferente, ou depois de o atendimento ter `encerradoEm`, nasce outro atendimento com `id:'m2'`.
- CA10 (pulo depois de reiniciar): Dado um acompanhamento novo e um registro que já tem um
  `nao-respondeu` aberto de `c1` com `semResposta:'desligado'`, quando `pulou` roda com o mesmo
  motivo, então soma nesse atendimento (lido por `registro.abertos`), sem criar outro.
- CA11 (mensagem repetida): `pulou` ou `chegou` com um id de mensagem já visto neste processo, ou
  `pulou` cujo id já é `id` de um atendimento no registro (`obter`), não grava nem soma.
- CA12 (encerramento pelo dono): Dado atendimentos abertos em `c1` (um `nao-respondeu`, um `passou`
  e um `propos` sem decisão) e um `respondeu` em `c1`, quando `saiu('c1', T2)` roda, então os três
  abertos são regravados com `encerradoEm: iso(T2)` e o `respondeu` não é tocado. Abertos de outra
  conversa não são tocados.
- CA13 (encerramento pelo agente): `respondeu` e `propostaEnviada` encerram os **outros** abertos
  da conversa com `encerradoEm` igual ao `respondidoEm` gravado.
- CA14 (`saiu` com sequência esperando): `saiu` não fecha a sequência que está aguardando (quem
  decide é o serviço, chamando `cancelou`).
- CA15 (antes de ligar): `ligou('c1','a1', ultimas)` com as últimas mensagens em ordem de tempo:
  se o fim da lista é uma sequência de mensagens do contato (`fromMe:false`) depois da última
  `fromMe:true`, todas com no máximo 7 dias, então grava um `nao-respondeu` com
  `semResposta:'antes-de-ligar'`, `id` e `chegouEm` da primeira dessa sequência e `mensagens` =
  tamanho dela. Se a última mensagem é `fromMe:true`, se a lista é vazia, ou se o `id` já tem
  atendimento no registro, não grava. Mensagens do contato com mais de 7 dias ficam fora da conta.
- CA16 (falha do registro): Com `gravar` rejeitando ou devolvendo `false`, nenhum método lança ou
  rejeita, o `log` recebe uma linha e o estado em memória fica coerente (a sequência é fechada do
  mesmo jeito).
- CA17 (ordem): Duas chamadas seguidas sem `await` na mesma conversa (`respondeu` e logo `cortou`)
  resultam em duas gravações na ordem das chamadas.
- CA18: `tema` vazio ou só espaços não entra no registro; `tema` maior que `ATENDIMENTO_TEMA_MAX`
  é cortado nesse tamanho.

## Invariantes

- `service.ts`, `scheduler.ts`, `log.ts`, `store.ts` e `registro.ts` não mudam.
- O módulo não importa nada de `service.ts` nem do Electron.
- Todo registro gravado passa no `atendimentoRegistroSchema`.

## Fora de escopo

- Chamar este módulo a partir do serviço e publicar `aguardando` no runtime (contrato 233).
- Decidir o motivo do pulo (quem decide é o serviço; aqui ele chega pronto).

## Gates

`pnpm --filter @meeting-scribe/desktop typecheck`, `lint`, `test`, `build`, todos verdes. Não rodar
smoke. Não commitar.

## Adendo 1 (10/12/2026, antes da implementação; vem da revisão do contrato 229)

- **CA18, acréscimo:** o `tema` que chega do modelo pode trazer caractere de controle que não é
  espaço (o `parseReplyDecision` só junta espaços e corta em 60). Antes de gravar, o acompanhamento
  troca todo caractere de controle (código menor que 0x20, e 0x7f) por espaço, junta espaços
  repetidos, apara as pontas e só então aplica o corte em `ATENDIMENTO_TEMA_MAX`; se sobrar vazio,
  o registro fica sem `tema`. Teste com `"Or\u0007çamento\u0000  novo"` → `"Or çamento novo"`.

## Adendo 2 (10/12/2026, depois da revisão cega; devolução única)

A revisão aceitou os 18 critérios. Estes pontos fecham a invariante que protege o agente (o serviço
vai chamar o acompanhamento de dentro do caminho de resposta) e cobrem regras que estavam sem teste.

- **CA19 (novo), nenhum método lança, nem de forma síncrona:** todo método público é total. Com
  argumento malformado (`m`, `o`, `ultimas` ausentes ou de tipo errado; `detalhe` ou `tema` que não
  são texto), com `now` devolvendo `NaN` ou lançando, e com `log` lançando, o método não lança, não
  rejeita, não grava nada inválido e avisa pelo `log` quando há `log`. `aguardando` devolve
  `undefined` no pior caso. Teste que chama cada método com `undefined as never` nos argumentos e
  com `now: () => NaN`.
- **CA20 (novo), `ligou` não conta duas vezes:** uma mensagem que já pertence a um atendimento não
  entra no `antes-de-ligar`. Ao percorrer as mensagens do contato candidatas, da mais velha para a
  mais nova, a primeira cujo `id` já é o `id` de um atendimento no registro (`obter`), ou que este
  processo já viu em `chegou`/`pulou`, encerra a lista: ela e as seguintes ficam de fora. Exemplo:
  m1 (antes de existir vínculo), m2 e m3 (puladas como `desligado`, atendimento de id m2); `ligou`
  grava um `antes-de-ligar` só com m1 (`mensagens: 1`). Se não sobrar nenhuma, não grava.
- **Testes que faltavam (o comportamento já existe):** pulo do mesmo motivo com outro `agentId`
  abre outro atendimento; um `chegou` aceito no meio quebra a soma dos pulos; um `chegou` logo
  depois de `respondeu`, sem esperar a gravação, abre sequência nova e não soma na que fechou.
