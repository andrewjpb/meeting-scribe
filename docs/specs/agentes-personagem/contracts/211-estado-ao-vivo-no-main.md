# Contrato 211: Estado ao vivo dos agentes no processo principal: fatos, visão pura, canal e aviso em até 2 s

Feature `agentes-personagem` · Wave 1 · Depende de: 0.31.0 na main · Spec `../spec.md` (R5, R6, R7; N6) · Plan `../plan.md` (D5, D6, D7) · Mockups `../mockups/png/01-agentes`, `02-atendimento`, `09-folha-de-estados`, `12-instalacao-nova` (`.png`, textos em `../mockups/AgentesPersonagem.html`). **Você não commita.** Worktree `~/Documents/GitHub/meeting-scribe-personagem-211` (branch `personagem-211`). Roda em paralelo com o 209: você **não** edita `src/shared/personagens.ts`, `src/renderer/**`, `scripts/**` nem `docs/**`, e não importa nada de `personagens.ts`.

Constituição: `CLAUDE.md` do usuário e o do projeto, e `docs/specs/desktop-shell/design.md`. Prevalecem sobre este contrato.

## Pré-condições
- `git merge --ff-only main` feito.
- **Main com a 0.31.0** (`whatsapp-ritmo`, contratos 202 a 208) e a 0.30.0 (contrato 219, "Retomar agora"). Leia a seção de waves de `docs/specs/_archive/whatsapp-ritmo/plan.md` e confira com `git log --oneline -15 -- <arquivos da Superfície>` o que elas mudaram; diga no relatório.
- Leia: `src/shared/automations.ts` (`Agent`, `ScheduledTask`, `AutomationRun`, `RunStatus`, `AutomationsStatus`, `dayKey`, `wallTime`, `agoLabel`), `src/main/schedules/service.ts` (`running`, `Job`, `changed`, `onChange`, `onEvent`, `listRuns`, `listTasks`, `status`), `src/main/schedules/store.ts` (`RunsStore.list`), `src/shared/atendimento.ts` (`AtendimentoState`, `AtendimentoBinding.pausedUntil`, `AtendimentoRuntime`, `AtendimentoLogEntry`), `src/main/whatsapp/atendimento/service.ts` (`runs`, `Run.sending`, `handedOff`, `runtime`, `emit`), `src/main/whatsapp/atendimento/log.ts` (`read`), `src/main/index.ts` (onde nascem `automations`, `atendimento`, `atendimentoLog`, `atendimentoService`; os `broadcast` de `scribe:automations-changed`, `scribe:automation-event`, `scribe:atendimento-changed`, `scribe:atendimento-state-changed`; os `handle('scribe:atendimento-…')` que chamam `atendimentoService.stateChanged`; o desbloqueio), `src/shared/ipc.ts` (`InvokeChannels`, `EventChannels`, as listas de canais e o mapa de bloqueio), `test/lock-ipc.test.ts`.

## Superfície

### `src/shared/agentes-ao-vivo.ts` (novo; puro, sem Node e sem zod)
- `PoseAoVivo = 'padrao' | 'trabalhando' | 'pausado' | 'chamando'`; `EstadoAoVivo = 'trabalhando' | 'chamando' | 'pausado' | 'parado' | 'ligado'`.
- `FatosAutomacao`, `FatosAtendimento`, `AgentesAoVivo` exatamente como no D5 do plan; `AGENTES_AO_VIVO_VAZIO`.
- `quandoAtividade(ms: number, agora: number, fuso: string): string` com as seis faixas do D5 ("agora", "há N min", "às HH:MM", "ontem às HH:MM", "há N dias", "em DD/MM"), pelo `wallTime`/`dayKey` de `automations.ts`.
- `visaoAutomacao(f: FatosAutomacao, agora: number, fuso: string): VisaoAoVivo` e `visaoAtendimento(f: FatosAtendimento, agora: number, fuso: string, nomeDaConversa: (chatId: string) => string): VisaoAoVivo`, com `VisaoAoVivo = { estado: EstadoAoVivo; pose: PoseAoVivo; rotulo: string; detalhe: string; ultima: string; hoje: { n: number; texto: string }[] }`, aplicando a tabela do D5 na ordem (a primeira regra que vale). "próxima <dia>" usa a abreviação com ponto: "dom.", "seg.", "ter.", "qua.", "qui.", "sex.", "sáb.". Plural: "1 execução", "2 execuções", "1 falha", "2 falhas", "1 resposta", "2 respostas", "1 passada", "2 passadas", "atendendo 1 conversa", "atendendo 2 conversas".

### `src/main/agents/live.ts` (novo; sem Electron)
- `createAgentesAoVivo(deps)` com `deps = { agents: () => Promise<Agent[]>; tasks: () => Promise<ScheduledTask[]>; runs: () => Promise<AutomationRunListItem[]>; status: () => AutomationsStatus; rodando: () => { runId: string; agentId: string; startedAt: string }[]; atendimento: () => Promise<AtendimentoState>; runtime: () => Promise<AtendimentoRuntime>; respondendo: () => { chatId: string; agentId: string }[]; log: () => Promise<AtendimentoLogEntry[]>; timeZone: () => string; now?: () => number; timers?: { setTimeout; clearTimeout }; enviar: (fatos: AgentesAoVivo) => void }`.
- `fatos()`: monta um `FatosAutomacao` por agente de Automações e um `FatosAtendimento` por agente de atendimento, pelas regras do D5 (as de "hoje" com `dayKey(…, timeZone())`; execuções `trigger !== 'test'` e `status !== 'skipped'`; a execução que está em `rodando()` e ainda não foi gravada conta uma vez só; `gatilho` pelo `schedule.kind` da próxima tarefa ligada: `whatsapp-message` → `mensagem`, `after-meeting` → `reuniao`, os outros → `horario`).
- `avisar()`: debounce `AO_VIVO_DEBOUNCE_MS = 250`; ao vencer, `enviar(await fatos())`; erro ao montar os fatos → nada é enviado e o próximo `avisar()` tenta de novo.
- `dispose()`.

### `src/main/schedules/service.ts`
Só `rodando(): { runId: string; agentId: string; startedAt: string }[]` em `AutomationsService`, lido do mapa `running` (o `Job` já tem o agente e o início). Nada mais muda.

### `src/main/whatsapp/atendimento/service.ts`
Só `respondendo(): { chatId: string; agentId: string }[]` em `AtendimentoService`, lido do mapa `runs` em qualquer `phase` da 0.31.0 (`preparing`, `sending`, `between`: a resposta em partes conta como uma só). Nada mais muda; `runtime()` fica igual.

### `src/shared/ipc.ts`
- `InvokeChannels['scribe:agents-live']: { request: undefined; response: AgentesAoVivo }`, na lista dos canais e `'refused'` no mapa de bloqueio.
- `EventChannels['scribe:agents-live-changed']: AgentesAoVivo`, na lista dos eventos, com o comentário "Não chega bloqueado."

### `src/main/index.ts`
- Criar o `createAgentesAoVivo` depois das Automações e do atendimento; `enviar` faz `broadcast(appWindows(), 'scribe:agents-live-changed', fatos)` só com `!lockService?.isLocked()`.
- `avisar()` chamado: no `onChange` e no `onEvent` das Automações (no `done`), no `changed(chatId)` do atendimento, no fim dos `handle` de `scribe:atendimento-agent-save`, `-agent-delete`, `-binding-save`, `-binding-delete`, `-pause-all` (os mesmos lugares onde já se chama `atendimentoService.stateChanged`), junto do `broadcast` de `scribe:atendimento-state-changed` e no desbloqueio do app.
- `handle('scribe:agents-live', …)` devolve `fatos()`. `dispose()` no `will-quit`.

## Critérios de aceite
- **CA1** (R6) `test/agentes-ao-vivo.test.ts`, `visaoAutomacao` com agora = 09/12/2026 11:00 em `America/Sao_Paulo`: com `rodandoDesde` 10:42 → `{ estado: 'trabalhando', pose: 'trabalhando', rotulo: 'Trabalhando', detalhe: 'rodando agora', ultima: 'Começou às 10:42' }`; com `ultimaFalhouEm` 10:15 → `'chamando'`, `'Chamando'`, `'a última execução falhou'`, `'Falhou às 10:15 · Ver em Execuções'`; com `rodandoDesde` e `ultimaFalhouEm` juntos vale `trabalhando`; `agendamentos.total === 0`, nunca rodou → `{ estado: 'parado', pose: 'pausado', rotulo: 'Parado', detalhe: 'sem agendamento', ultima: 'Ainda não rodou' }` (quadro 12); `total: 1, ligados: 0`, última ontem 08:00 → `'Pausado'`, `'agendamento desligado'`, `'Última execução ontem às 08:00'`; `pausaGeral` → `'agendamentos pausados'`; ligado com `proximaEm` hoje 14:00 e última hoje 09:00 → `'Ligado'`, `'próxima execução às 14:00'`, `'Rodou às 09:00'`; próxima amanhã 08:00 → `'próxima amanhã às 08:00'`; próxima sexta 11/12 17:00 → `'próxima sex. às 17:00'`; `gatilho: 'mensagem'` → `'a cada mensagem'`; última há 2 dias → `'Rodou há 2 dias'`.
- **CA2** (R6) `test/agentes-ao-vivo.test.ts`, `visaoAtendimento` com `nomeDaConversa` = `{ 'a@s.whatsapp.net': 'Marina Alves' }` e o número para o resto: `respondendo: ['a@…']`, 4 ativas → `{ estado: 'trabalhando', rotulo: 'Respondendo', detalhe: 'atendendo 4 conversas', ultima: 'Respondendo Marina Alves agora' }`; `passadas: [{ chatId: 'a@…', motivo: 'pediu pagamento' }]` → `'chamando'`, pose `'chamando'`, `'Passou para você'`, `ultima: 'Marina Alves pediu pagamento'`; `ligadas: 0` → `{ estado: 'parado', rotulo: 'Parado', detalhe: 'nenhuma conversa', ultima: 'Ainda não respondeu' }`; `ligadas: 1, ativas: 0, pausadoAte: 15:30` → `{ estado: 'pausado', rotulo: 'Pausado até 15:30', detalhe: '' }`; `pausaGeral` → `'todos os atendimentos pausados'`; ligado, 2 ativas, última resposta há 3 min → `'Ligado'`, `'atendendo 2 conversas'`, `'Respondeu há 3 min'`; 1 ativa → `'atendendo 1 conversa'`.
- **CA3** (R7) `test/agentes-ao-vivo.test.ts`: `hoje: { execucoes: 14, falhas: 1 }` → `[{ n: 14, texto: 'execuções' }, { n: 1, texto: 'falha' }]`; `{ execucoes: 1, falhas: 0 }` → `[{ n: 1, texto: 'execução' }]`; zeros → `[]`; atendimento `{ respostas: 12, passadas: 1 }` → `[{ n: 12, texto: 'respostas' }, { n: 1, texto: 'passada' }]`.
- **CA4** (R5) `test/agentes-ao-vivo-main.test.ts`, `fatos()` com dependências falsas: uma execução `ok` às 08:00 de hoje, uma `error` às 10:15 de hoje e uma `test` às 10:30 do mesmo agente → `hoje: { execucoes: 2, falhas: 1 }` e `ultimaFalhouEm` 10:15; depois uma `ok` às 10:40 → `ultimaFalhouEm: null`; uma `ok` de ontem não entra no `hoje`; uma execução em `rodando()` que também está gravada como `running` conta uma vez; tarefa ligada `whatsapp-message` → `gatilho: 'mensagem'`; agente sem tarefa → `agendamentos: { total: 0, ligados: 0 }`. Atendimento: dois atendimentos ligados do agente, um com `pausedUntil` daqui a 30 min → `{ ligadas: 2, ativas: 1, pausadoAte: null }`; os dois pausados → `ativas: 0` e `pausadoAte` = o menor; `runtime` com `handedOffAt` e o histórico com `handed-off` motivo "pediu pagamento" → `passadas[0].motivo === 'pediu pagamento'`; uma passagem por limite (`rate-limited` com `motivo: 'dia'`) → o texto de `ATENDIMENTO_MOTIVO_DETALHE.dia`; uma linha `resumed` não conta como resposta nem passada; `sent` e `draft-sent` de hoje somam `respostas`; `handed-off` e `failed` somam `passadas`; linhas de ontem não contam.
- **CA5** (R5, limite de 2 s) `test/agentes-ao-vivo-main.test.ts` com relógio falso: cinco `avisar()` em 100 ms → um `enviar` só, 250 ms depois do último; `fatos()` lançando → nenhum `enviar` e o `avisar()` seguinte envia; `dispose()` com aviso pendente → nenhum `enviar`.
- **CA6** (N6, bloqueio) `test/lock-ipc.test.ts`: `scribe:agents-live` está entre os `'refused'`; o evento `scribe:agents-live-changed` está declarado em `EventChannels`.
- **CA7** (N6) `test/agentes-ao-vivo-main.test.ts`: `live.ts` não importa `node:fs`, `node:net`, `node:https` nem `electron` (o teste lê o arquivo); `fatos()` não chama nenhuma função de gravação dos stores falsos (eles lançam se chamadas).

## Invariantes
- Nenhum dado novo é gravado nem sai da máquina; nenhum arquivo novo em `userData` (N6).
- `scribe:automations-changed`, `scribe:automation-event`, `scribe:atendimento-changed` e `scribe:atendimento-runtime` continuam iguais; `test/automations-service.test.ts` e `test/atendimento-service.test.ts` verdes sem mudar asserção.
- Bloqueado, nenhum `scribe:agents-live-changed` sai.
- O ritmo da 0.31.0 continua igual: atraso em segundos, `ritmo` padrão ou próprio, resposta em partes, limites, silêncio e a passagem com `motivo`; os motivos do histórico (`motivo` e `ATENDIMENTO_MOTIVO_DETALHE`) e a ação `'resumed'` aparecem como hoje; o botão "Retomar agora", o canal `scribe:atendimento-resume` e `resume(chatId)` não mudam. Os testes da 0.31.0 e do 219 continuam verdes sem mudar asserção.

## Fora de escopo
- A tela que usa os fatos (212); o personagem (209, 210).

## Gates
- `cd ~/Documents/GitHub/meeting-scribe-personagem-211 && SMOKE_NO_SANDBOX=1 caffeinate -dimsu pnpm gates`
- Testes exigidos: `test/agentes-ao-vivo.test.ts` (novo: CA1 a CA3), `test/agentes-ao-vivo-main.test.ts` (novo: CA4, CA5, CA7), `test/lock-ipc.test.ts` (caso novo: CA6).
- Conferência do smoke por arquivo (plan, "Gates"): `report.json` novo, PNGs = a vigente na main + 0, zero `"ok": false`.

## Relatório final
Arquivos alterados; o que a 0.31.0 tinha mudado nos arquivos quentes; resultado dos gates com as contagens do smoke; os lugares do `index.ts` que chamam `avisar()`. Não commitar.

## Adendo 1

ADENDO DA COORDENADORA (10/12/2026): o contrato foi escrito antes da versão 0.31.0, que mudou o motor do atendimento do WhatsApp. O que vale hoje, e você confirma no código antes de usar:
- A1. Uma resposta automática tem fases dentro da execução (`src/main/whatsapp/atendimento/service.ts`: a execução `Run` com `phase`, que passa por espera, leitura, digitação, envio e intervalo entre partes, e `cut: null | 'contato' | 'dono' | 'nova'`). O "trabalhando agora" de um agente de atendimento cobre a execução inteira, da decisão de responder até a última parte sair ou ser cortada, não só o instante do envio.
- A2. O log do atendimento ganhou a ação `sent-part` (uma por mensagem curta depois da primeira). Ela NUNCA conta como resposta nem como "última coisa que o agente fez" num total; para "respondeu há X" use `sent` e `draft-sent`. Motivos novos de passar a conversa: `rate-limited` com `conversa-hora`, `geral-hora` ou `dia`, e `out-of-hours` com `silencio`.
- A3. `SETTINGS_MAIN_ONLY_KEYS` (`src/shared/settings-defaults.ts`) lista campos que só o main grava; não mande esses campos por `scribe:settings-update`.
- A4. O número de canais recusados com o app bloqueado é conferido por teste (`test/lock-ipc.test.ts`) e pelo smoke (hoje 283): canal novo entra na lista do bloqueio como o contrato mandar, e o teste é atualizado no mesmo diff.
Se algum critério do contrato contradisser A1 ou A2 (por exemplo, contar linhas `sent` de um jeito que `sent-part` quebraria, ou supor que a resposta é um envio só), siga o adendo, cumpra a intenção do critério e relate a diferença.

## Adendo 2 (10/12/2026)

B1. Pausa vencida. Hoje `visaoAtendimento` (em `src/shared/agentes-ao-vivo.ts`, regra perto de `ativas === 0`) não compara `pausadoAte` com `agora`, e nenhum evento dispara quando um `pausedUntil` vence: às 15:31 o cartão ainda diz "Pausado até 15:30". Correção na visão pura: uma pausa com `pausadoAte <= agora` não é pausa; a conversa conta como ligada/atendendo, com o mesmo texto que teria sem pausa. Com isso o relógio de 30 s do renderer (D6) refaz o texto sozinho, sem evento novo do main. Não crie temporizador no main. Testes com valores literais em `test/agentes-ao-vivo.test.ts`: (a) pausa até 15:30 com agora 15:29 dá "Pausado até 15:30"; (b) a mesma com agora 15:30 e com agora 15:31 dá o texto de ligado ("atendendo 1 conversa" ou o que a regra existente der sem pausa), nunca "Pausado até"; (c) duas conversas, uma com pausa vencida e outra com pausa válida: diga no relatório o que a regra existente dá e prove com o teste. Se a pausa geral ("Pausar todos") tiver prazo e passar pelo mesmo caminho, aplique a mesma regra; se não tiver prazo, não mexa.

B2. Passadas por limite ou silêncio. Hoje `PASSADAS` em `src/main/agents/live.ts` conta só `handed-off` e `failed`, mas o cartão já mostra "passou para você" também para `rate-limited` e `out-of-hours` com `motivo` (via `passagem()`), então o resumo do dia não conta uma conversa que o cartão diz que foi passada. Decisão da coordenadora (vale acima da letra do CA4): entram em `passadas` e no total do dia também as linhas `rate-limited` e `out-of-hours` QUE TÊM `motivo` (`conversa-hora`, `geral-hora`, `dia`, `silencio`). Linha antiga sem `motivo` continua fora, como está. Uma conversa conta uma vez no resumo, mesmo com várias linhas no dia (mantenha a regra de unicidade que já existe para `handed-off`). Testes em `test/agentes-ao-vivo-main.test.ts`: uma conversa com `rate-limited` + `motivo: 'dia'` hoje entra em `passadas` com o motivo de `ATENDIMENTO_MOTIVO_DETALHE` e soma 1 no resumo; uma com `out-of-hours` sem motivo não entra; a mesma conversa com `handed-off` e `rate-limited` no dia conta 1.
