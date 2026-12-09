# Contrato 207: Cartões do Assistente com o ritmo que vai valer, o link "Mudar o ritmo" e a caixa do risco do ritmo

Feature `whatsapp-ritmo` · Wave 4 · Depende de: 202, 206 · Spec `../spec.md` (R10; N7) · Plan `../plan.md` (D2, D12, D14, D15; Decisões 1 e 7) · Mockup `../mockups/png/06-cartao-criar-ritmo.png` e os textos de `../mockups/RitmoWhatsApp.html` (`cardCriar`). **Mockup aprovado pelo Andrew antes deste contrato.** **Você não commita.** Worktree `~/Documents/GitHub/meeting-scribe-ritmo-207` (branch `ritmo-207`). Único contrato da wave: dono de `src/main/smoke.ts` nela, só para o ajuste do D14. Você **não** edita `src/main/**` (fora do `smoke.ts` e de uma frase em `src/main/claude-cli/chat.ts`), `src/shared/**`, `features/settings/**` nem `features/atendimento/**` (fora de tirar `riskLines` de `status.ts`).

Constituição: `CLAUDE.md` do usuário e o do projeto, e `docs/specs/desktop-shell/design.md`. Prevalecem sobre este contrato.

## Pré-condições
- 202 a 206 mesclados: `opcoes` com `ritmo`/`delayMinSeconds`/`delayMaxSeconds`, `whatsappRitmo` nas configurações, `ritmoFaixaCurta`, `WHATSAPP_RITMO_ANCHOR`, `riscoLinhas` (206) e as Decisões 1 e 7 do plan (09/12/2026; o texto do ritmo próprio também está na R10 da spec).
- Antes de começar: `grep -n "ATENDIMENTO_OPCOES_PADRAO\|linhasDoRisco\|data-atendimento-card-opcoes\|Ajustar no painel" src/main/smoke.ts` e liste no relatório.
- Leia: `features/chat/AtendimentoCards.tsx` (`AtendimentoModoCampos`, o `data-atendimento-card-opcoes` com "Ajustar no painel da conversa", o aviso `data-atendimento-card-risco-aviso` e `data-atendimento-card-risco-lista`, `AtendimentoConversaCard`), `features/chat/atendimentoCard.ts` (`opcoesTexto`, `ATENDIMENTO_OPCOES_PADRAO`), `features/atendimento/riscoTextos.ts` (`riscoLinhas`), `status.ts` (`riskLines`), `src/main/claude-cli/chat.ts` (a frase "Atraso, horário, limites e "quem é esta pessoa" ficam no painel da conversa: não proponha mudar."), `assistenteAtendimentoChecks` em `src/main/smoke.ts`.

## Superfície

### `atendimentoCard.ts`
- `ritmoLinha(opcoes, ritmo: WhatsAppRitmoSettings): { texto: string; link: boolean }`: `opcoes.ritmo === 'padrao'` → `Ritmo padrão: responde em ${ritmoFaixaCurta(ritmoEfetivo(ritmo).minSeconds, …maxSeconds)}${ritmo.split ? ', em mensagens curtas' : ''}` com `link: true`; `'proprio'` → `Ritmo desta conversa: responde em ${ritmoFaixaCurta(opcoes.delayMinSeconds, opcoes.delayMaxSeconds)}${ritmo.split ? ', em mensagens curtas' : ''}` com `link: false` (R10, Decisão 7).
- `opcoesTexto(opcoes)` passa a `Até ${n} ${resposta|respostas} por hora · ${pausa}` com a pausa `pausa ${m} min quando você responde` (0 → `sem pausa quando você responde`): o atraso sai desta linha (mockup 06).
- `ATENDIMENTO_OPCOES_PADRAO` continua derivado de `ATENDIMENTO_BINDING_DEFAULTS` (com `ritmo: 'padrao'`).

### `AtendimentoCards.tsx` (os dois cartões)
- Em `AtendimentoModoCampos`, antes de `data-atendimento-card-opcoes`, a linha `p data-atendimento-card-ritmo` (12, `--text-muted`) com `ritmoLinha(...).texto` e, quando `link`, ` · ` e o botão-link "Mudar o ritmo" (`data-action="chat-action-atendimento-ritmo"`), que navega para `settingsPath('contas', WHATSAPP_RITMO_ANCHOR)`. O ritmo das configurações vem de `useSettings().settings.whatsappRitmo`.
- A linha de opções vira `${opcoesTexto(opcoes)} · Ajustar no painel da conversa` (o link de hoje, mesmo `data-action`).
- A caixa do risco usa `riscoLinhas` (206) com o atraso que vale (padrão das configurações ou próprio das `opcoes`), `markRead`/`split` das configurações, `opcoes.typing` e `opcoes.maxPerHour`; `riskLines` sai de `status.ts` (e dos testes dela).

### `src/main/claude-cli/chat.ts`
Na instrução do atendimento, a frase de hoje vira: "Atraso, horário, limites e "quem é esta pessoa" ficam no painel da conversa, e o ritmo padrão (atraso, marcar como lida, mensagens curtas, limites gerais e silêncio) fica em Configurações › Contas › WhatsApp: não proponha mudar." Nada mais muda na instrução.

### `src/main/smoke.ts` (D14, só o necessário)
`ATENDIMENTO_OPCOES_PADRAO` (o texto esperado do smoke) passa a "Até 6 respostas por hora · pausa 60 min quando você responde"; a conferência `opcoesPadrao` lê a linha nova e o `data-atendimento-card-ritmo`; `linhasDoRisco` passa às linhas de `riscoLinhas` com o ritmo do momento. Nenhum check removido; `expectedShots` igual.

## Critérios de aceite
- **CA1** (R10, mockup 06) Dado o cartão "Criar agente de atendimento" com a conversa marcada, o modo "Responder sozinho" e `whatsappRitmo` Natural com `split` ligado, quando renderiza, então `data-atendimento-card-ritmo` tem o texto "Ritmo padrão: responde em 2 a 5 min, em mensagens curtas · Mudar o ritmo" e vem antes de `data-atendimento-card-opcoes`, que tem "Até 6 respostas por hora · pausa 60 min quando você responde · Ajustar no painel da conversa" [repositório: `AtendimentoModoCampos`, `ritmoLinha`, `opcoesTexto`] [asserção: `textContent` exato e a ordem no HTML em `test/renderer/chat-atendimento-conversa.test.tsx`].
- **CA2** (R10) Dado o cartão "Atendimento da conversa" com `opcoes.ritmo: 'padrao'` e as configurações em Rápido, `split` desligado, quando renderiza, então a linha é "Ritmo padrão: responde em 20 s a 1 min · Mudar o ritmo"; com `opcoes: { ritmo: 'proprio', delayMinSeconds: 60, delayMaxSeconds: 180 }` e `split` ligado, "Ritmo desta conversa: responde em 1 a 3 min, em mensagens curtas", sem o botão "Mudar o ritmo" [repositório: `ritmoLinha`] [asserção: `textContent` e a ausência de `data-action="chat-action-atendimento-ritmo"` em `test/renderer/atendimento-card.test.ts`].
- **CA3** (R10) Dado o cartão do CA1, quando o teste clica em "Mudar o ritmo", então a rota do `MemoryRouter` passa a `/configuracoes/contas#ritmo-whatsapp` e nada é gravado (nenhum `invoke`) [repositório: o botão-link] [asserção: a rota e a lista vazia de chamadas].
- **CA4** (R10, N7) Dado o cartão, quando o teste procura controles de ritmo, então não há campo, seleção nem interruptor de atraso, lida, divisão, limite ou silêncio no cartão (só a linha de leitura e o link); e o pedido do clique em "Criar agente" leva `opcoes` iguais a `ATENDIMENTO_OPCOES_PADRAO` (ritmo padrão) [repositório: `AtendimentoCards.tsx`, o pedido de `chat-action-atendimento-create`] [asserção: contagem zero de `input`/`select` com `data-atendimento-card-*` de ritmo e o `toEqual` do pedido].
- **CA5** (R10, Decisão 1) Dado o cartão em "Responder sozinho", Natural com `markRead`, `split` e `typing` ligados e 6 por hora, quando o aviso do risco aparece, então os `li` de `data-atendimento-card-risco-lista` são exatamente "espera de 2 a 5 minutos antes de responder;", "marca como lida e “lê” por alguns segundos;", "mostra “digitando…” antes de enviar;", "manda respostas longas em até 3 mensagens curtas;", "responde no máximo 6 vezes por hora." (desvio autorizado do mockup 06), e para `opcoes` próprias 45/180 a primeira é "espera de 45 segundos a 3 minutos antes de responder;" [repositório: `riscoLinhas` usada no cartão] [asserção: o array de `li` em `test/renderer/chat-atendimento-conversa.test.tsx`].
- **CA6** (R10, instrução) Dado `src/main/claude-cli/chat.ts`, quando o teste lê a instrução do Assistente, então ela contém "o ritmo padrão (atraso, marcar como lida, mensagens curtas, limites gerais e silêncio) fica em Configurações › Contas › WhatsApp: não proponha mudar." e não contém mais a frase antiga terminada em "ficam no painel da conversa: não proponha mudar." [repositório: a instrução do atendimento] [asserção: `toContain`/`not.toContain` no teste da instrução que já existe para o atendimento (`test/assistant-atendimento.test.ts`; ajuste o que procura a frase antiga e diga no relatório)].
- **CA7** (D14) Dado o `pnpm gates`, quando o smoke termina, então zero `"ok": false`, a contagem de PNGs é a do início da wave e os checks do `assistenteAtendimentoChecks` com `opcoesPadrao` e `linhasDoRisco` estão verdes com os textos novos [repositório: `src/main/smoke.ts`] [asserção: conferência por arquivo do plan].

## Invariantes
- Envio com clique continua sem atraso, sem "lida" e sem divisão; o cartão de resposta no WhatsApp não muda.
- Continua existindo um único caminho que envia sem clique; o cartão não ganha canal nem ação nova (o link só navega); o Assistente continua sem mudar ritmo por cartão.
- Nada de log com conteúdo de mensagem.
- A caixa "Entendo o risco e quero que ele envie sozinho" continua desmarcada a cada vez e obrigatória no "Responder sozinho".
- O painel da conversa (206) e o "Retomar agora" (219) não mudam.

## Fora de escopo desta tarefa
- Mudar o ritmo pelo Assistente (fora de escopo 2 da spec); painel e histórico (206); smoke novo, prints e docs (208).

## Gates
- `cd ~/Documents/GitHub/meeting-scribe-ritmo-207 && SMOKE_NO_SANDBOX=1 caffeinate -dimsu pnpm gates`, e a conferência do smoke por arquivo do plan.
- Testes exigidos: casos novos em `test/renderer/atendimento-card.test.ts` (CA2, `opcoesTexto`), `test/renderer/chat-atendimento-conversa.test.tsx` (CA1, CA3, CA4, CA5), `test/renderer/atendimento-status.test.ts` (sem os casos de `riskLines`, que sai), e o caso do CA6. Ajuste mecânico listado no relatório.
