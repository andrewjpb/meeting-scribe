# Contrato 205: Tela de Configurações › Contas › WhatsApp: seção "Ritmo das respostas automáticas"

Feature `whatsapp-ritmo` · Wave 2 · Depende de: 202 · Spec `../spec.md` (R1, R2, R4, R6, R7, R9 e R11 na tela; N1, N2) · Plan `../plan.md` (D1, D3, D12, D15) · Mockups `../mockups/png/01-config-ritmo-natural.png`, `02-config-personalizado-silencio.png`, `03-config-ritmo-escuro.png` e os textos de `../mockups/RitmoWhatsApp.html` (`secRitmo`). **Mockups aprovados pelo Andrew antes deste contrato.** **Você não commita.** Worktree `~/Documents/GitHub/meeting-scribe-ritmo-205` (branch `ritmo-205`). Roda em paralelo com o 204: você **não** edita `src/main/**`, `src/shared/**` (salvo `src/shared/settings-index.ts`), `src/preload/**` nem `features/atendimento/**`.

Constituição: `CLAUDE.md` do usuário e o do projeto, e `docs/specs/desktop-shell/design.md` (tokens de `design/tokens.css`, Segmented de 28, Switch, campo de 32, raio 4 no controle e 6 no painel, sem sombra). Prevalecem sobre este contrato.

## Pré-condições
- 202 mesclado: `AppSettings.whatsappRitmo`, `WHATSAPP_RITMO_*`, `ritmoFrase`, o canal `scribe:whatsapp-ritmo-save`, `WHATSAPP_RITMO_ANCHOR`.
- Mockups 01 a 03 aprovados; divergência escolhida aqui (se houver) vai no relatório.
- Antes de começar: `grep -n "contas\|data-settings-anchor\|WhatsAppSection\|settings-index" src/main/smoke.ts` para ver se algum check conta as linhas ou blocos da aba Contas; diga no relatório o que achou e, se algum ficar vermelho por causa da seção nova, pare e relate (você não edita `smoke.ts`).
- Leia: `features/settings/WhatsAppSection.tsx` (o bloco que vem antes; `Section`, `SettingRow`, `Note` com `triangle-alert`), `features/settings/SettingsScreen.tsx` (a aba `contas`, `data-settings-anchor`, a rolagem por âncora), `features/settings/InstagramSection.tsx` (a âncora), `app/settingsStore.ts` (`useSettings`, `scribe:settings-changed`), `design/{Section,SettingRow,Segmented,Switch,Note,Select}.tsx` (os que existirem; confira os nomes), `src/shared/settings-index.ts` (o padrão `row(…)` e as descrições compartilhadas entre tela e busca).

## Superfície

### `features/settings/ritmoForm.ts` (novo; puro)
- `unidadeDe(seconds): { value: string; unit: 'segundos' | 'minutos' }` (múltiplo de 60 → minutos; senão segundos).
- `segundosDe(value: string, unit): number | null` (inteiro; segundos 5..7200, minutos 1..120; senão `null`).
- `ritmoProblems(draft)`: as frases do plan (Decisão 11): "Use de 5 segundos a 120 minutos.", "O máximo não pode ser menor que o mínimo.", "Use um número de 1 a 60.", "Use um número de 1 a 300.", "Use horas no formato HH:MM, de 00:00 a 23:59.", "Início e fim não podem ser iguais.".
- `ritmoPedido(current, mudança): WhatsAppRitmoSettings` (o objeto inteiro que vai ao canal).

### `features/settings/WhatsAppRitmoSection.tsx` (novo)
Uma `Section` com título "Ritmo das respostas automáticas", descrição "Vale para toda conversa em Responder sozinho que usa o ritmo padrão." e `data-settings-anchor={WHATSAPP_RITMO_ANCHOR}`, `data-whatsapp-ritmo`. Na ordem do mockup 01:
1. `Note` de aviso (ícone `TriangleAlert`, barra `--title`, fundo `--bg-sunken`) com `WHATSAPP_RITMO_AVISO`, sempre visível (`data-whatsapp-ritmo-aviso`).
2. Linha "Ritmo", descrição "Quanto o agente espera depois da mensagem antes de responder. O tempo é sorteado a cada resposta.", `Segmented` com "Rápido", "Natural", "Calmo", "Personalizado" (`data-whatsapp-ritmo-preset={preset}`, `aria-pressed`), e embaixo a frase `ritmoFrase(min, max)` com os números em peso 500 (`data-whatsapp-ritmo-frase`).
3. Só com "Personalizado" (mockup 02): "Mínimo" ("De 5 segundos a 120 minutos.") e "Máximo" ("Igual ou maior que o mínimo."), cada um com campo numérico (`data-whatsapp-ritmo-min`/`-max`) e seleção de unidade "segundos"/"minutos" (`data-whatsapp-ritmo-min-unit`/`-max-unit`). Ao escolher "Personalizado", os campos começam com o min/max do ritmo que estava.
4. "Marcar como lida antes de responder", descrição "A mensagem aparece como lida, o agente “lê” por alguns segundos e só então mostra “digitando…”.", interruptor (`data-whatsapp-ritmo-lida`).
5. "Dividir respostas longas em mensagens curtas", descrição "Resposta com mais de um parágrafo ou de 280 caracteres sai em até 3 mensagens, cada uma com o seu “digitando…”.", interruptor (`data-whatsapp-ritmo-dividir`).
6. "Respostas por hora, somando todas as conversas", descrição "De 1 a 60. Passou disso, a conversa fica para você, com uma notificação.", campo (`data-whatsapp-ritmo-hora`) e "por hora".
7. "Respostas por dia", descrição "De 1 a 300. Uma resposta dividida conta como uma.", campo (`data-whatsapp-ritmo-dia`) e "por dia".
8. "Não responder sozinho entre", descrição "Nesse horário as mensagens ficam para você, com uma notificação. Não são respondidas depois.", interruptor (`data-whatsapp-ritmo-silencio`) e, ligado, dois campos "HH:MM" (`data-whatsapp-ritmo-silencio-inicio`/`-fim`) separados por "e" (mockup 02).
Gravação: botão do Segmented e interruptor gravam no clique; número e hora gravam ao sair do campo ou no Enter, só sem problema (`ritmoProblems` vazio). Com problema, a frase aparece em 12 `--rec` junto do campo (`data-whatsapp-ritmo-problema`, `role="status"`) e nada é gravado. Resposta `{ ok: false }` do canal: a linha `role="status"` "Não foi possível salvar. Tente de novo." e o valor da tela volta ao gravado. Os valores mostrados vêm sempre de `useSettings().settings.whatsappRitmo` (o que o main devolveu), nunca de um estado local depois de gravar.

### `SettingsScreen.tsx`
`<WhatsAppRitmoSection />` logo depois de `<WhatsAppSection />` na aba `contas`, antes de `<InstagramSection />`.

### `src/shared/settings-index.ts`
As descrições das linhas acima viram constantes exportadas (usadas pela tela e pela busca) e as linhas entram no índice da aba `contas` na seção "Ritmo das respostas automáticas", com palavras-chave "whatsapp ritmo atraso lida digitando mensagens curtas limite hora dia silêncio bloqueio".

## Critérios de aceite
Os testes renderizam com `renderToStaticMarkup` e `useSettings` semeado por `setState`, salvo onde diz clique.
- **CA1** (R1, R11) Dado `whatsappRitmo` padrão, quando a aba Contas renderiza, então o HTML tem `data-settings-anchor="ritmo-whatsapp"` depois do bloco do WhatsApp e antes do Instagram, o título "Ritmo das respostas automáticas", a descrição "Vale para toda conversa em Responder sozinho que usa o ritmo padrão." e o aviso com o texto inteiro de `WHATSAPP_RITMO_AVISO` [repositório: `WhatsAppRitmoSection`, `SettingsScreen.tsx`] [asserção: as posições das três âncoras no HTML e as strings exatas em `test/renderer/whatsapp-ritmo-section.test.tsx`].
- **CA2** (R2) Dado `preset: 'natural'`, quando renderiza, então há quatro `data-whatsapp-ritmo-preset` na ordem "Rápido", "Natural", "Calmo", "Personalizado", só "Natural" com `aria-pressed="true"`, e nenhum `data-whatsapp-ritmo-min`; quando o teste (com `window.__scribeApi.invoke` falso) clica em "Calmo", então o canal recebe `scribe:whatsapp-ritmo-save` com `preset: 'calmo'` e os outros campos iguais [repositório: o `onChange` do Segmented] [asserção: os atributos e o pedido registrado].
- **CA3** (R2, D12) Dado `natural` 120/300, quando renderiza, então `data-whatsapp-ritmo-frase` tem o texto "Responde entre 2 e 5 minutos depois da mensagem."; com personalizado 45/180, "Responde entre 45 segundos e 3 minutos depois da mensagem." [repositório: `ritmoFrase` na seção] [asserção: `textContent` exato].
- **CA4** (R2, N2) Dado personalizado 45/180, quando renderiza, então `data-whatsapp-ritmo-min` vale "45" com unidade "segundos" e `-max` vale "3" com "minutos" (mockup 02); `segundosDe('4', 'segundos')` = `null`, `('121', 'minutos')` = `null`, `('2', 'minutos')` = 120; com mínimo 10 minutos e máximo 5 minutos, `ritmoProblems` traz "O máximo não pode ser menor que o mínimo." e o canal não é chamado ao sair do campo [repositório: `ritmoForm.ts`] [asserção: valores, `null` e a ausência de chamada].
- **CA5** (R4, R6) Dado o padrão, quando renderiza, então os interruptores `data-whatsapp-ritmo-lida` e `-dividir` estão ligados, com os nomes e descrições exatos da Superfície (itens 4 e 5); o clique em "Marcar como lida antes de responder" manda `markRead: false` [repositório: os dois `Switch`] [asserção: `aria-checked` e o pedido].
- **CA6** (R7, N2) Dado o padrão, quando renderiza, então `data-whatsapp-ritmo-hora` vale "30" seguido de "por hora" e `-dia` vale "80" seguido de "por dia", com as descrições exatas; digitar "61" em por hora e sair do campo mostra "Use um número de 1 a 60." e não chama o canal; "301" em por dia mostra "Use um número de 1 a 300."; "45" em por hora manda `maxPerHour: 45` [repositório: `ritmoProblems`, os campos] [asserção: o texto do `data-whatsapp-ritmo-problema` e os pedidos].
- **CA7** (R9) Dado o silêncio desligado, quando renderiza, então não há `data-whatsapp-ritmo-silencio-inicio`; ligado com 22:00 e 07:00, há os dois campos com "22:00" e "07:00" separados por "e" (mockup 02); início "07:00" igual ao fim mostra "Início e fim não podem ser iguais." sem chamar o canal; "25:00" mostra "Use horas no formato HH:MM, de 00:00 a 23:59." [repositório: o item 8] [asserção: presença, valores, frases e ausência de chamada].
- **CA8** (N1) Dado o canal respondendo `{ ok: false, error: 'invalid' }`, quando a pessoa clica em "Rápido", então aparece "Não foi possível salvar. Tente de novo." e o botão marcado continua o gravado ("Natural"); e o teste lê `WhatsAppRitmoSection.tsx` e `ritmoForm.ts` com `readFileSync` e confere que não há `setTimeout`, `setInterval` nem `Date.now` (nenhuma conta de tempo no renderer) [repositório: a seção e `ritmoForm.ts`] [asserção: o texto, o `aria-pressed` e a ausência das três palavras].
- **CA9** (R1, D15) Dado o índice das Configurações, quando a busca procura "silêncio" e "lida", então acha as linhas "Não responder sozinho entre" e "Marcar como lida antes de responder" na aba `contas`, e a descrição na busca é a mesma constante usada na tela [repositório: `src/shared/settings-index.ts`] [asserção: o resultado da busca e a igualdade das constantes].
- **CA10** (design, mockup 03) Dado o HTML do CA1, quando o teste confere, então não há `style=` nem cor literal, e os controles usam os componentes do design (o `check-shapes.sh` e a etapa 6 dos gates conferem sombra, raio e cor) [repositório: `WhatsAppRitmoSection.tsx`] [asserção: `not.toContain('style=')` e os gates 6 e 7 verdes].

## Invariantes
- Envio com clique continua sem atraso, sem "lida" e sem divisão (nada do envio é tocado aqui).
- Continua existindo um único caminho que envia sem clique; a tela só grava configuração pelo canal do 202.
- Nada de log com conteúdo de mensagem.
- `WhatsAppSection` (o bloco de conexão, notificações, "Mostrar quando estou digitando") e `InstagramSection` não mudam.

## Fora de escopo desta tarefa
- Painel da conversa e histórico (206); cartões (207); smoke e prints (208); qualquer validação no main (é do 202).

## Gates
- `cd ~/Documents/GitHub/meeting-scribe-ritmo-205 && SMOKE_NO_SANDBOX=1 caffeinate -dimsu pnpm gates`, e a conferência do smoke por arquivo do plan.
- Teste exigido: `test/renderer/whatsapp-ritmo-section.test.tsx` (novo: CA1 a CA10). `test/renderer/settings-tabs.test.ts` e os testes da busca verdes (ajuste mecânico, se a contagem de linhas da aba mudar, listado no relatório).
