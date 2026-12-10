# Contrato 219 — Retomar agora o atendimento pausado

Feature: atendimento-retomar  ·  Wave: única  ·  Depende de: contrato 199 já na main (toca `src/shared/ipc.ts`, `src/main/index.ts` e `test/lock-ipc.test.ts`)

Constituição: `docs/specs/desktop-shell/design.md` e `apps/desktop/src/renderer/src/design/tokens.css`. Spec: `docs/specs/atendimento-retomar/spec.md`.

## Pré-condições
- A main tem o contrato 199 (canal `scribe:chat-action-pdf`). Trabalhe em cima dela (`git merge --ff-only main`).
- O store já tem `setPausedUntil(chatId, iso | null)` (`apps/desktop/src/main/whatsapp/atendimento/store.ts`), usado hoje pelo serviço (`service.ts`, `onMine`) e pelo smoke (`clearPause`).
- Texto de tela aprovado pelo dono: botão "Retomar agora"; linha do histórico "Retomado por você".

## Superfície (tudo em `apps/desktop`)
- `src/shared/atendimento.ts`: ação nova `'resumed'` em `ATENDIMENTO_LOG_ACTIONS`, com o rótulo "Retomado por você" onde os rótulos das ações são definidos (ache o mapa de rótulos e siga o padrão; se algum `Record` exaustivo por ação existir em outro arquivo, complete-o).
- `src/shared/atendimento-schema.ts`: se a ação do histórico for validada por lista, incluir `'resumed'`.
- `src/shared/ipc.ts`: canal novo `'scribe:atendimento-resume': { request: { chatId: string }; response: AtendimentoResult }`, nas três tabelas em que os canais `scribe:atendimento-*` aparecem (tipos, lista de canais e tabela de bloqueio com `'refused'`).
- `src/preload/**`: expor o canal no mesmo padrão de `scribe:atendimento-pause-all`.
- `src/main/whatsapp/atendimento/service.ts`: método novo `resume(chatId)` no serviço: valida o id; se a conversa tem atendimento e `pausedUntil` está no futuro, chama `store.setPausedUntil(chatId, null)`, grava a linha `'resumed'` no histórico e emite a mudança de estado que o serviço já emite quando a pausa muda; nos demais casos não faz nada e responde ok.
- `src/main/index.ts`: `handle('scribe:atendimento-resume', appOrigin, …)` chamando o serviço, no mesmo bloco dos outros canais do atendimento.
- `src/renderer/src/features/atendimento/AtendimentoPanel.tsx`: dentro do aviso "Pausado até {paused} porque você respondeu." (hoje perto da linha 295), o botão "Retomar agora" com `data-action="atendimento-resume"`; desabilitado enquanto o pedido está em curso; não aparece com a pausa geral ligada.
- `src/renderer/src/features/atendimento/` (store ou hook que o painel já usa para falar com o main): a ação `resume(chatId)`.
- `src/renderer/src/features/atendimento/AtendimentoLog.tsx` (ou o módulo de formatação que ele usa): a linha `'resumed'` aparece como "Retomado por você".
- Testes: `test/atendimento-service.test.ts`, `test/lock-ipc.test.ts`, `test/renderer/atendimento-status.test.ts` ou um arquivo novo `test/renderer/atendimento-resume.test.tsx`, e `test/renderer/atendimento-format.test.ts` se o rótulo for formatado lá.

## Critérios de aceite
- **CA1** Dado uma conversa com atendimento e `pausedUntil` 30 min no futuro, quando `resume(chatId)` é chamado no serviço, então `store.setPausedUntil` é chamado com `(chatId, null)`, o histórico ganha uma linha com ação `'resumed'` para essa conversa e esse agente, e o resultado é `{ ok: true }`. Teste em `test/atendimento-service.test.ts`.
- **CA2** Dado uma conversa com atendimento e `pausedUntil` nulo ou no passado, quando `resume(chatId)` é chamado, então `setPausedUntil` não é chamado, nenhuma linha entra no histórico e o resultado é `{ ok: true }`. O mesmo para uma conversa sem atendimento e para um `chatId` inválido (aqui o resultado é a falha de validação que os outros canais do atendimento devolvem).
- **CA3** Dado o CA1, então nenhuma mensagem é enviada: o envio falso do teste registra zero chamadas, e nenhuma resposta fica agendada por causa da retomada. Uma mensagem recebida DEPOIS da retomada é tratada normalmente (agenda resposta, no modo "Responder sozinho").
- **CA4** Dado o app bloqueado, quando o renderer invoca `scribe:atendimento-resume`, então o pedido é recusado com `locked` antes do handler e o serviço não é chamado. Teste em `test/lock-ipc.test.ts`, no padrão dos outros canais.
- **CA5** Dado o painel de uma conversa pausada (binding com `pausedUntil` no futuro) e sem pausa geral, então o aviso mostra o texto "Pausado até HH:MM porque você respondeu." e um botão com o texto exato "Retomar agora" e `data-action="atendimento-resume"`. Com `pausedUntil` nulo, o botão não existe. Com a pausa geral ligada, o botão não existe.
- **CA6** Dado o CA5, quando o botão é clicado, então o canal `scribe:atendimento-resume` é invocado uma vez com `{ chatId }` da conversa aberta; durante o pedido o botão fica `disabled`; clique duplo não gera dois pedidos.
- **CA7** Dado uma linha do histórico com ação `'resumed'`, então ela aparece com o texto "Retomado por você".
- **CA8** O botão segue o design: usa o componente de botão secundário pequeno que o painel já usa, sem `style=` inline, sem cor fora dos tokens; `scripts/check-shapes.sh` e o gate de literais de cor passam.

## Invariantes
- Salvar o painel continua sem desfazer a pausa (`store.ts`, comentário "salvar o painel não a desfaz").
- A pausa por resposta do dono continua igual (`service.ts`, `onMine`): mesmo tempo, mesma linha `'paused'`.
- A pausa geral (`scribe:atendimento-pause-all`) não muda.
- Retomar não altera modo, agente, limites, horário nem aceite de risco, e não cria caminho novo de envio.
- `src/main/smoke.ts` NÃO é tocado neste contrato (o passo do smoke continua usando `clearPause`; a troca pelo clique fica para o contrato 200).
- Nenhum log com conteúdo de mensagem.

## Fora de escopo
- Pausar à mão, responder mensagens recebidas durante a pausa, retomar pelo selo, pelo cartão do Assistente ou pela notificação.
- Qualquer mudança em `src/main/smoke.ts`, `scripts/gates.sh`, features de anexos ou de chat.

## Gates
- `pnpm gates` na raiz, uma vez, com a tela desbloqueada e nenhum outro smoke rodando (laço de espera com `ps -axo pid,comm,args | awk`, nunca `pgrep -f`).
- Conferência do smoke por arquivo: `apps/desktop/out/smoke/report.json` existe, 340 PNGs, zero `"ok": false`.
- Testes novos exigidos: os de CA1 a CA7 nos arquivos citados.
