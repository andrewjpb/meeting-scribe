---
status: arquivado
feature: whatsapp-ritmo
tipo: plan
data: 2026-12-09
semana: 2026-W50
base: main d683e82 (0.29.0 publicada; frente assistente-anexos 195 a 201 em andamento)
versao_prevista: 0.31.0
contratos: 202 a 208
---

# Plan: ritmo humano das respostas automáticas no WhatsApp

Spec `spec.md` (R1 a R12, N1 a N7), aprovada pelo Andrew em 09/12/2026, com o desenho aprovado no mesmo dia. Caminhos de código relativos a `apps/desktop/`, salvo os da ponte (`services/whatsapp-bridge/`). Contratos **202 a 208**. Âncoras por nome de função, símbolo, canal ou atributo `data-*`, nunca por número de linha.

**Ponto de partida.** Na main `d683e82`: o atendimento (`src/main/whatsapp/atendimento/{scheduler,service,store,log,reply}.ts`) sorteia o atraso em minutos (`AtendimentoBinding.delayMinMinutes`/`delayMaxMinutes`, 0 a 120), conta respostas numa janela de 60 min só em memória (`GLOBAL_MAX_PER_HOUR = 30` em `scheduler.ts`), mostra "digitando…" por `typingDelayMs` (1 s a cada 15 caracteres, 2 a 12 s, `service.ts`) e envia um bloco só com a prova de uso único `AgentSendProof` (`send-guard.ts`, validade 30 s). Fora do horário e acima do limite, o `onMessage` grava `out-of-hours`/`rate-limited` (no máximo uma linha por conversa a cada `SKIP_LOG_INTERVAL_MS`, 10 min) e não notifica. A ponte aceita `POST /chats/:id/presence` com `composing`/`paused` e não tem comando de leitura. O smoke de hoje zera o atraso (`[data-atendimento-delay-min]` e `-max` em `'0'`, e `delayMinMinutes: 0` pelo `scribe:atendimento-binding-save`) para o agente responder na hora: é o que mais pesa no corte das waves (D14).

**O que entra antes, na 0.30.0 (contrato 219, feature `atendimento-retomar`).** Um botão "Retomar agora" dentro do aviso "Pausado até HH:MM porque você respondeu." do `AtendimentoPanel.tsx`, o canal novo `scribe:atendimento-resume`, o método `resume(chatId)` no serviço do atendimento (`src/main/whatsapp/atendimento/service.ts`) e a ação de histórico `'resumed'` ("Retomado por você") em `ATENDIMENTO_LOG_ACTIONS`. Quando esta frente começar, isso já está na main: os contratos 204, 206 e 208 o tratam como invariante (o botão, o canal, o método e a linha continuam iguais), e toda lista das ações do histórico neste plan inclui `'resumed'`. Se no início da wave 1 o 219 ainda não estiver na main, a coordenadora decide entre esperar ou mesclar depois; nenhum contrato daqui o implementa.

**Mockups** (aprovados, em `mockups/png/`): `01-config-ritmo-natural`, `02-config-personalizado-silencio`, `03-config-ritmo-escuro`, `04-painel-ritmo-padrao`, `05-painel-ritmo-proprio`, `06-cartao-criar-ritmo`, `07-resultado-mensagens-curtas`, `08-historico-motivos-notificacao`. Os textos exatos estão em `mockups/RitmoWhatsApp.html`. O ok neles é pré-condição dos contratos de tela (205, 206, 207) e o 208 fotografa um print por mockup.

## Decisões técnicas

1. **D1. O ritmo padrão mora nas configurações globais, num objeto novo `whatsappRitmo` (202).** Porquê: é configuração do app, vale para todas as conversas e já tem arquivo, migração por campo (`.catch`) e aviso às janelas (`scribe:settings-changed`). Tipos e funções puras num módulo novo sem zod, que o main, o renderer e os testes importam:
   ```ts
   // src/shared/whatsapp-ritmo.ts (novo)
   export const WHATSAPP_RITMO_PRESETS = ['rapido', 'natural', 'calmo', 'personalizado'] as const
   export type WhatsAppRitmoPreset = (typeof WHATSAPP_RITMO_PRESETS)[number]
   export const WHATSAPP_RITMO_PRESET_LABELS: Readonly<Record<WhatsAppRitmoPreset, string>> // 'Rápido','Natural','Calmo','Personalizado'
   export const WHATSAPP_RITMO_PRESET_SECONDS = { rapido: { min: 20, max: 60 }, natural: { min: 120, max: 300 }, calmo: { min: 300, max: 900 } } as const
   export const RITMO_DELAY_MIN_SECONDS = 5          // N2
   export const RITMO_DELAY_MAX_SECONDS = 7200       // 120 min
   export const RITMO_PER_HOUR_MIN = 1, RITMO_PER_HOUR_MAX = 60, RITMO_PER_HOUR_DEFAULT = 30   // R7, N2
   export const RITMO_PER_DAY_MIN = 1, RITMO_PER_DAY_MAX = 300, RITMO_PER_DAY_DEFAULT = 80     // R7, N2
   export const RITMO_PARTS_MAX = 3                  // R6, N2
   export const RITMO_SPLIT_CHARS = 280              // R6
   export interface WhatsAppRitmoQuiet { enabled: boolean; start: string; end: string }   // "HH:MM"
   export interface WhatsAppRitmoSettings {
     preset: WhatsAppRitmoPreset; minSeconds: number; maxSeconds: number
     markRead: boolean; split: boolean; maxPerHour: number; maxPerDay: number; quiet: WhatsAppRitmoQuiet
   }
   export const WHATSAPP_RITMO_DEFAULTS: Readonly<WhatsAppRitmoSettings> // natural 120/300, markRead true, split true, 30, 80, quiet { false, '22:00', '07:00' }
   export const WHATSAPP_RITMO_AVISO = 'Isso deixa as respostas com ritmo de gente e reduz o risco de bloqueio, mas não elimina: o WhatsApp pode bloquear contas que respondem de forma automática.' // R11
   export function ritmoEfetivo(settings: WhatsAppRitmoSettings): WhatsAppRitmoSettings   // pisos e tetos (D11)
   export function ritmoDeMinutosLegados(min: number, max: number): { ritmo: AtendimentoRitmo; delayMinSeconds: number; delayMaxSeconds: number } // D2
   export function ritmoFrase(minS: number, maxS: number): string      // 'Responde entre 2 e 5 minutos depois da mensagem.' (D12)
   export function ritmoFaixaCurta(minS: number, maxS: number): string // '2 a 5 min', '20 s a 1 min' (D12)
   export function ritmoDeAte(minS: number, maxS: number): string      // '2 a 5 minutos', '45 segundos a 3 minutos' (D12)
   export function isQuietAt(quiet: WhatsAppRitmoQuiet, at: Date): boolean // D9
   ```
   `AppSettings.whatsappRitmo: WhatsAppRitmoSettings` (`settings-defaults.ts`), com `DEFAULT_SETTINGS.whatsappRitmo = WHATSAPP_RITMO_DEFAULTS`. O arquivo de hoje não tem o campo: lido, ele vale o padrão, que é exatamente o comportamento de hoje (Natural 2 a 5 min, 30 por hora; o dia em 80 e o silêncio desligado são novos). `SettingsPatch` passa a omitir `whatsappRitmo` (como `audioFolder`): o `scribe:settings-update` recusa o campo. Só muda pelo canal novo (D3).
2. **D2. O vínculo da conversa ganha `ritmo: 'padrao' | 'proprio'` e o atraso passa a segundos (202).** Porquê: um campo explícito diz "usa o padrão" sem depender de comparar números, e segundos cobrem R2 e R3 sem frações. Em `AtendimentoBinding` (`src/shared/atendimento.ts`): saem `delayMinMinutes`/`delayMaxMinutes`; entram `ritmo: AtendimentoRitmo` (`ATENDIMENTO_RITMOS = ['padrao', 'proprio'] as const`), `delayMinSeconds` e `delayMaxSeconds` (inteiros de 5 a 7200, máximo ≥ mínimo). Com `ritmo: 'padrao'`, os segundos ficam guardados (o último atraso próprio, para o painel mostrar ao desligar o interruptor) e não valem. `ATENDIMENTO_BINDING_DEFAULTS` passa a `ritmo: 'padrao', delayMinSeconds: 120, delayMaxSeconds: 300`. `ATENDIMENTO_VERSION` passa a 2.
   - **Migração (R3).** `atendimentoFileSchema` aceita `version: 1 | 2`. Num arquivo da versão 1, cada vínculo com `delayMinMinutes`/`delayMaxMinutes` vira `ritmoDeMinutosLegados(min, max)`: `ritmo: 'padrao'` só quando `min === 2 && max === 5`; senão `'proprio'` com `delayMinSeconds = max(5, min × 60)` e `delayMaxSeconds = max(5, max × 60)`. Lido, o estado é regravado na versão 2 só na próxima mutação (a leitura não escreve). Conversa com 1 a 3 min continua com 60 a 180 s; conversa com 2 a 5 min passa a seguir o padrão, que nasce Natural (2 a 5 min): ninguém muda de atraso. Única exceção, aceita na R3: atraso de 0 min passa a 5 s pelo piso de N2 (Decisão 6).
   - **Pedidos.** `atendimentoBindingInputSchema` aceita `ritmo`, `delayMinSeconds`, `delayMaxSeconds` (com os padrões acima) e recusa `delayMinMinutes`/`delayMaxMinutes` (`.strict()`). `atendimentoBindingInputDe` copia os três campos novos.
   - **Cartão do Assistente.** `ChatActionAtendimentoConversa.opcoes` (`src/shared/assistant.ts`) troca os minutos por `ritmo`, `delayMinSeconds`, `delayMaxSeconds`; o esquema gravado na conversa (`src/main/chat/store.ts`, o objeto `opcoes` do `atendimento-conversa`) aceita o formato antigo e converte por `ritmoDeMinutosLegados` (`z.preprocess`), para as conversas do Assistente já gravadas abrirem igual.
3. **D3. Um canal novo para gravar o ritmo, recusado com o app bloqueado (202; N1, N2, N6).** `scribe:whatsapp-ritmo-save` (`WhatsAppRitmoSettings` → `{ ok: true; settings: AppSettings } | { ok: false; error: 'invalid' }`), `'refused'` em `WHEN_LOCKED`. O esquema zod estrito (`whatsappRitmoSaveSchema`, em `src/shared/whatsapp-ritmo-schema.ts`, novo) recusa: inteiro fora de 5 a 7200 no personalizado, máximo menor que o mínimo, `maxPerHour` fora de 1 a 60, `maxPerDay` fora de 1 a 300, hora fora de `ATENDIMENTO_TIME_PATTERN`, `quiet.start === quiet.end`, qualquer campo a mais. Num ritmo pronto, `minSeconds`/`maxSeconds` vêm da tabela `WHATSAPP_RITMO_PRESET_SECONDS`, nunca do pedido. Gravação por `SettingsStore.setWhatsAppRitmo(value)` (novo, no molde de `updateAssistantFolders`), que dispara o `scribe:settings-changed` de sempre. A leitura continua pelo `scribe:settings-get`. Porquê: a tela só grava configuração e o main é o único que valida (N1); o bloqueio recusa só o canal novo, e o atendimento segue rodando bloqueado (N6).
4. **D4. Comando novo da ponte: `POST /chats/:id/read {messageIds}` (203; N4).** Recusa grupo (`@g.us`) com 400 `{"error": "group"}`, chat ou id fora do padrão com 400 `{"error": "read"}`, 1 a 20 ids; só marca ids guardados nesta conversa e recebidos (`bridge.store.quoted(chat_id, id)` existe e `fromMe` falso); nenhum válido → 404 `{"error": "message"}`; desconectado → 409. No neonize, `client.mark_read(...)` com o tipo de recibo de leitura (a assinatura exata é conferida na versão fixada em `requirements.txt` e coberta por teste com o cliente falso); no serviço falso, a leitura entra numa linha do tempo (D13). No app: `WhatsAppClient.markRead(chatId, ids)` (`src/main/whatsapp/client.ts`) e `WhatsAppService.agentMarkRead(chatId, ids): Promise<boolean>` (`src/main/whatsapp/service.ts`, no molde de `agentPresence`: recusa grupo e id inválido sem chamar a ponte, `false` em qualquer falha). Não é envio de mensagem e não leva prova; quem decide quando chamar é só o serviço do atendimento (D6). Porquê: N4 pede a recusa de grupo na própria ponte, e manter o comando fora do caminho de envio preserva N7.
5. **D5. "Digitando…" aceso por até 45 s: o app reenvia `composing` a cada 10 s (204).** `TYPING_REFRESH_MS = 10_000` em `src/main/whatsapp/atendimento/ritmo.ts` (novo). A ponte não muda para isso: o `composing` do WhatsApp apaga sozinho depois de alguns segundos sem reforço, e reenviar pelo comando que já existe é o menor risco. No fim da digitação, `paused` (como hoje) e só então o envio.
6. **D6. A sequência, no processo principal (204; R4, R5, R6, N1, N3, N4, N5).** No `respond` de `service.ts`, depois de o motor decidir `responder` e de o modo ainda ser `auto` (as conferências de hoje continuam):
   1. **Silêncio e limites** (D9, D10) conferidos de novo; barrado → passa para a pessoa com o motivo (D10) e nada sai.
   2. **Lida** (R4, N4): com `markRead` ligado, `agentMarkRead(chatId, run.pendingIds)`, só as mensagens que entraram na resposta. No modo rascunho, na passagem para a pessoa e na falha do motor, nada é marcado como lido.
   3. **Leitura**: espera `readDelayMs(chars)` (`chars` = soma dos textos e transcrições das pendentes): `1000 + 25 × chars`, entre 1 e 8 s (`READ_MIN_MS`, `READ_MAX_MS`). Sem `markRead`, a leitura também não existe (vai direto à digitação).
   4. **Partes** = `splitReply(texto, { split })` (D7).
   5. Para cada parte: com `binding.typing` ligado, `composing`, espera `typingMs(parte, random)` = `200 ms × caracteres × (1 + u)`, `u` sorteado em [−0,25; 0,25], entre 2 e 45 s (`TYPING_MIN_MS`, `TYPING_MAX_MS`), com o reforço do D5, e `paused`; com `typing` desligado, a mesma espera `typingMs` acontece, só sem `composing`/`paused` (R5, Decisão 10). Relê `current(chatId)` (desligado, pausado, rascunho ou "Pausar todos" no meio: o resto não sai, linha `cancelled`). Prova nova (`deps.authority.issue(chatId)`) imediatamente antes de **cada** `agentSend` (a prova vale 30 s e é de uso único). A primeira parte enviada conta a resposta: `recordSent` uma vez e uma linha `sent` com o id da primeira parte.
   6. Entre partes, pausa `gapMs(random)` de 1 a 4 s (`GAP_MIN_MS`, `GAP_MAX_MS`).
   - **N5, a pessoa escreve no meio.** O `Run` ganha `phase: 'preparing' | 'sending' | 'between'`. Mensagem recebida da pessoa da conversa com o `Run` em `between` (ou digitando a 2ª ou 3ª parte) aborta o resto: nenhuma parte nova sai, linha `cancelled` com o motivo `a pessoa escreveu no meio; o resto da resposta não saiu`, e a mensagem nova segue o agendamento normal (atraso sorteado de novo). Mensagem minha (não eco) faz o mesmo e aplica a pausa de "Pausar quando eu responder" (`onMine`, como hoje). Parte já entregue ao serviço (`phase: 'sending'`) não se cancela. Cada parte entra em `beginSend`/`remember` para o eco não virar "resposta minha".
   - **N3.** `draftSend`, `scribe:whatsapp-send`, o cartão de resposta e a proposta em Rascunho não passam por nada disso: sem espera, sem `agentMarkRead`, sem divisão.
7. **D7. Divisão em até 3 mensagens (204; R6, N2).** `splitReply(text, { split }): string[]`, pura, em `ritmo.ts`:
   - `split` desligado, ou texto com um parágrafo só e até 280 caracteres → `[texto]`.
   - Parágrafos = blocos separados por linha em branco (`/\n\s*\n/`), aparados, sem vazios. Dois ou mais: até 3 viram uma parte cada; mais de 3 são agrupados, na ordem, em 3 partes de tamanho parecido (alvo = total ÷ 3), juntando com `\n\n`, nunca partindo um parágrafo.
   - Um parágrafo só com mais de 280: frases. Fim de frase = `.`, `!`, `?` ou `…` (com aspas ou parêntese de fecho opcionais) **seguido de espaço em branco**; não é fim de frase depois das abreviações `Sr.`, `Sra.`, `Dr.`, `Dra.`, `Prof.`, `Profa.`, `Av.`, `ex.`, `etc.`, `p.ex.`, `nº.`. Como o corte exige espaço depois da pontuação, número (`R$ 1.500,00`, `3.5`), link (`https://loja.com.br/mesa.html?id=2`) e palavra nunca são partidos. Frases agrupadas em até 3 partes de tamanho parecido; uma frase só (sem corte possível) → `[texto]`.
   - Garantias testadas: 1 a 3 partes; nenhuma vazia; juntar as partes com espaço e normalizar os brancos devolve o texto original normalizado; o resultado nunca passa de `RITMO_PARTS_MAX` mesmo que a configuração diga outra coisa.
   - O motor continua pedindo uma resposta de até 1000 caracteres (`REPLY_TEXT_MAX`, `reply.ts`); a divisão é só no envio.
8. **D8. Contadores por hora e por dia (204; R7, R8, N2).** O agendador (`scheduler.ts`) guarda, por conversa e no total, os instantes das respostas enviadas. `limitReason(chatId, maxPerHourConversa, limites): null | 'conversa-hora' | 'geral-hora' | 'dia'`, nesta ordem: conversa na janela deslizante de 60 min; geral na janela de 60 min contra `min(maxPerHour, 60)`; geral no dia local (desde a meia-noite, `toDateString()`) contra `min(maxPerDay, 300)`. Substitui `canSend` e o `GLOBAL_MAX_PER_HOUR` fixo. **Persistência**: nenhum arquivo novo. Ao começar, o serviço lê o histórico (`deps.history.read()`) e semeia os contadores com as linhas `sent` da última hora e do dia (`scheduler.seed(entries)`), antes de tratar a primeira mensagem. Porquê: o histórico já grava uma linha `sent` por resposta (dividida ou não), guarda 5.000 eventos e sobrevive ao fechar o app; reiniciar o app não zera o teto do dia. Contagem do rascunho não muda (só a resposta automática conta).
9. **D9. Horário de silêncio (204; R9).** `isQuietAt(quiet, at)` (D1): ligado e a hora local dentro de `[start, end)`, todo dia, cruzando a meia-noite quando `end < start` (mesma regra de `isWithinHours`). Vale só para conversas em "Responder sozinho" (R9, Decisão 8). Conferido quando a mensagem chega e de novo antes da primeira parte (o atraso pode terminar dentro do silêncio). No silêncio: nada é agendado nem enviado, a conversa passa para a pessoa com o motivo `silencio` (D10) e a mensagem não é respondida depois (fora de escopo 1). O "Fora do horário" da conversa (`binding.hours`) continua como hoje: linha `out-of-hours` sem motivo e sem notificação.
10. **D10. Motivos novos no histórico e a notificação por conversa e por motivo (204; R8, R12).** As ações do histórico não mudam (`sent`, `drafted`, `draft-sent`, `draft-discarded`, `handed-off`, `paused`, `cancelled`, `rate-limited`, `out-of-hours`, `failed` e `resumed` do 219; o desenho mostra "Limite atingido" e "Fora do horário"); a linha ganha um campo opcional `motivo?: AtendimentoMotivo` (`ATENDIMENTO_MOTIVOS = ['conversa-hora', 'geral-hora', 'dia', 'silencio'] as const`, em `src/shared/atendimento.ts`; aceito em `atendimentoLogEntrySchema`). `rate-limited` leva `conversa-hora`, `geral-hora` ou `dia`; `out-of-hours` leva `silencio`. Linha antiga sem `motivo` abre igual. Na tela, a linha `out-of-hours` com `silencio` mostra o rótulo "Horário de silêncio" em "O que fez" (Decisão 4). Textos (constantes `ATENDIMENTO_MOTIVO_DETALHE` e `ATENDIMENTO_MOTIVO_AVISO`, palavra por palavra dos mockups onde há):

   | motivo | Detalhe no histórico | Início da notificação |
   |---|---|---|
   | `conversa-hora` | Limite da conversa na hora: passei a conversa para você | Limite da conversa na hora atingido |
   | `geral-hora` | Limite geral da hora: passei a conversa para você | Limite geral da hora atingido |
   | `dia` | Limite do dia atingido: passei a conversa para você | Limite do dia atingido |
   | `silencio` | Horário de silêncio: passei a conversa para você | Horário de silêncio |

   Barrada uma resposta por motivo, o serviço: grava a linha (no máximo uma por conversa e motivo a cada `SKIP_LOG_INTERVAL_MS`, 10 min, como hoje), marca `handedOffAt` (o selo diz "passou para você") e notifica pelo `deps.notify` de sempre, **no máximo uma vez por conversa e motivo a cada 60 min** (`LIMIT_NOTICE_INTERVAL_MS = 60 × 60_000`, em memória). Corpo: `${aviso}. ${agente} passou a conversa com ${nome} para você.` (mockup 08: "Limite do dia atingido. Vendas da loja passou a conversa com Marina Alves para você."). Título: o nome da conversa; bloqueado, o nome do app (regra de `handOff`). Nunca trecho de mensagem, nunca o `reason` do motor.
11. **D11. Pisos e tetos valem no processo principal, em três camadas (202 e 204; N2).** (a) O canal recusa fora dos limites (D3) e o vínculo recusa atraso fora de 5 a 7200 s (D2). (b) O arquivo lido com valor fora dos limites cai no padrão daquele campo (`.catch`, como `funil`). (c) Na hora de usar, o serviço passa tudo por `ritmoEfetivo` (atraso ≥ 5 s, ≤ 7200 s, máximo ≥ mínimo; por hora ≤ 60; por dia ≤ 300) e `splitReply` nunca devolve mais de 3 partes. Nenhuma conta de tempo roda no renderer (N1).
12. **D12. Frases do ritmo, puras e num lugar só (202; R2, R3, R10).** Unidade: segundos múltiplos de 60 viram minutos ("1 minuto", "3 minutos"); os outros ficam em segundos ("45 segundos"). `ritmoFrase`: "Responde entre 2 e 5 minutos depois da mensagem." (mesma unidade aparece uma vez só), "Responde entre 45 segundos e 3 minutos depois da mensagem.", "Responde entre 20 segundos e 1 minuto depois da mensagem.", iguais "Responde 3 minutos depois da mensagem.". `ritmoFaixaCurta`: "2 a 5 min", "20 s a 1 min", "45 s a 3 min", "5 a 15 min", iguais "3 min". `ritmoDeAte`: "2 a 5 minutos", "45 segundos a 3 minutos", iguais "3 minutos". As linhas das telas montam com elas: painel (mockup 04) `${rótulo do ritmo}: responde em ${faixaCurta}${split ? ', em mensagens curtas' : ''}`; cartão (mockup 06) `Ritmo padrão: responde em ${faixaCurta}${split ? ', em mensagens curtas' : ''}`.
13. **D13. Smoke com tempos encurtados sem nada configurável pela tela (202, 204, 208).** `ATENDIMENTO_SMOKE_TIME_SCALE = 1 / 60` (exportado de `scheduler.ts`, 202). `SchedulerDeps.timeScale?` e `AtendimentoServiceDeps.timeScale?` (padrão 1) multiplicam **só** as esperas da sequência: o atraso (202), a leitura, a digitação, o reforço do "digitando…" e a pausa entre partes (204). Nunca as janelas de hora e de dia, o intervalo de 60 min da notificação, a pausa quando eu respondo nem `INCOMING_MAX_AGE_MS`. `index.ts` passa `timeScale: smoke ? ATENDIMENTO_SMOKE_TIME_SCALE : 1`; o valor não entra em configuração, canal nem tela. Com ele, Natural vira 2 a 5 s e "digitando…" de 45 s vira 0,75 s. No serviço falso da ponte (203), `send_text`, `send_presence` e `mark_read` acrescentam `{kind: 'sent' | 'composing' | 'paused' | 'read', chatId}` numa lista única `timeline`, lida por `POST /_fake/timeline`: é ela que prova a ordem da verificação end-to-end.
14. **D14. O smoke de hoje é ajustado por quem quebra, uma wave de cada vez.** O 202 muda o formato do atraso: troca, no `smoke.ts`, o `'0'` dos campos `[data-atendimento-delay-min]`/`-max` por `'1'` (1 min, que a escala vira 1 s), as chamadas com `delayMinMinutes: 0` por `ritmo: 'proprio', delayMinSeconds: 5, delayMaxSeconds: 5` e as asserções que leem os minutos; nenhum check perde asserção, só muda o valor. O 206 troca os passos do painel pelo interruptor "Usar o ritmo padrão". O 207 troca o texto esperado das opções e do risco do cartão. O 208 acrescenta os checks novos. Por isso `src/main/smoke.ts` é arquivo quente em quatro waves diferentes (tabela abaixo).
15. **D15. Telas (205, 206, 207).**
    - **Configurações** (205, mockups 01 a 03): seção nova `WhatsAppRitmoSection` (`features/settings/WhatsAppRitmoSection.tsx`, novo) logo depois de `WhatsAppSection` na aba Contas de `SettingsScreen.tsx`, com `data-settings-anchor="ritmo-whatsapp"` (`WHATSAPP_RITMO_ANCHOR`, em `src/shared/routes.ts`, 202). Cada mudança grava na hora pelo `scribe:whatsapp-ritmo-save` (sem botão "Salvar", como o resto das Configurações); número inválido mostra a frase junto do campo e não grava. As linhas entram na busca das Configurações (`settings-index.ts`).
    - **Painel da conversa** (206, mockups 04 e 05): no lugar de "Responder depois de", o interruptor "Usar o ritmo padrão" (ligado para conversa nova); ligado, a caixa só de leitura com a linha do D12 e o botão-link "Mudar o ritmo padrão"; desligado, "Mínimo" e "Máximo" com número e unidade (segundos ou minutos), a dica, e logo abaixo "Limite de respostas por hora" e "Pausar quando eu responder" e a nota das Configurações.
    - **Histórico** (206, mockup 08): o Detalhe mostra o texto do `motivo` quando há; sem `motivo`, o `reason` de sempre. "O que fez" mostra "Horário de silêncio" para `out-of-hours` com `motivo: 'silencio'` (Decisão 4, desvio autorizado do mockup 08).
    - **Cartões do Assistente** (207, mockup 06): a linha do ritmo com "Mudar o ritmo" acima da linha de opções, que vira "Até 6 respostas por hora · pausa 60 min quando você responde · Ajustar no painel da conversa".
    - **Caixa do risco** (206 no painel, 207 no cartão): `riscoLinhas` (`features/atendimento/riscoTextos.ts`) descreve o ritmo que vale, com as cinco linhas da Decisão 1.
16. **D16. Docs e versão (208).** Guia do app (`resources/assistente/guia-do-app.md`: a seção do WhatsApp e do atendimento, e a frase "Atraso, horário, limites e 'Quem é esta pessoa' continuam só no painel" corrigida), README (atendimento e privacidade), `services/whatsapp-bridge/README.md` (a rota `read`, 203), `docs/telas` (as telas novas com os prints), `auditoria-prints.md`, `notas-release.md` da 0.31.0 e `prompt-teste-navegado.md` nesta pasta. A versão sai pelo `release.sh` da coordenadora.

## Grafo de tarefas

| # | Microtarefa | Arquivos que toca | Depende de | Wave |
|---|---|---|---|---|
| **202** | Tipos e frases do ritmo, configuração global e canal de gravar, vínculo em segundos com `ritmo`, migração v1→v2, cartão gravado compatível, escala do smoke no agendador, ajuste mecânico do smoke | `src/shared/{whatsapp-ritmo,whatsapp-ritmo-schema}.ts` (novos), `src/shared/{atendimento,atendimento-schema,settings-defaults,routes,ipc,assistant}.ts`, `src/main/settings/{schema,store}.ts`, `src/main/whatsapp/atendimento/{store,scheduler}.ts`, `src/main/chat/{actions,store}.ts`, `src/main/index.ts`, `src/renderer/src/features/atendimento/status.ts`, `src/renderer/src/features/chat/{atendimentoCard.ts,AtendimentoCards.tsx}`, `src/main/smoke.ts`, `test/whatsapp-ritmo.test.ts` (novo), `test/{atendimento-store,atendimento-scheduler,settings-store,lock-ipc}.test.ts` | main `d683e82` | 1 |
| **203** | Ponte: `POST /chats/:id/read` (recusa grupo), `mark_read` no neonize e no falso, linha do tempo do falso; `markRead` no cliente e `agentMarkRead` no serviço do WhatsApp | `services/whatsapp-bridge/{server.py,backend_neonize.py,backend_fake.py,README.md}`, `services/whatsapp-bridge/tests/{test_server.py,test_neonize_backend.py}`, `src/main/whatsapp/{client.ts,service.ts}`, `test/whatsapp-read.test.ts` (novo) | main `d683e82` | 1 |
| **204** | Motor do ritmo: lida, leitura, digitação proporcional com reforço, divisão, pausa entre partes, cancelamento no meio, limites por hora e dia semeados do histórico, silêncio, motivos e notificação | `src/main/whatsapp/atendimento/ritmo.ts` (novo), `src/main/whatsapp/atendimento/{scheduler,service}.ts`, `src/shared/{atendimento,atendimento-schema}.ts`, `src/main/index.ts`, `test/atendimento-ritmo.test.ts` (novo), `test/{atendimento-service,atendimento-scheduler,atendimento-store}.test.ts` | 202, 203 | 2 |
| **205** | Tela: seção "Ritmo das respostas automáticas" em Configurações › Contas, com a busca | `src/renderer/src/features/settings/{WhatsAppRitmoSection.tsx,ritmoForm.ts}` (novos), `src/renderer/src/features/settings/SettingsScreen.tsx`, `src/shared/settings-index.ts`, `test/renderer/whatsapp-ritmo-section.test.tsx` (novo) | 202; mockups 01 a 03 | 2 |
| **206** | Tela: painel da conversa ("Usar o ritmo padrão", segundos, ordem dos campos), caixa do risco do painel, motivos no histórico; ajuste do smoke do painel | `src/renderer/src/features/atendimento/{AtendimentoPanel.tsx,status.ts,format.ts,AtendimentoLog.tsx,AtendimentoRisk.tsx,riscoTextos.ts}`, `src/main/smoke.ts`, `test/renderer/{atendimento-status,atendimento-format}.test.ts`, `test/renderer/atendimento-panel-ritmo.test.tsx` (novo) | 202, 204; mockups 04, 05, 08 | 3 |
| **207** | Tela: cartões do Assistente (linha do ritmo, "Mudar o ritmo", opções, caixa do risco), instrução do Assistente; ajuste do smoke do cartão | `src/renderer/src/features/chat/{AtendimentoCards.tsx,atendimentoCard.ts}`, `src/renderer/src/features/atendimento/status.ts` (só tirar `riskLines`), `src/main/claude-cli/chat.ts` (uma frase), `src/main/smoke.ts`, `test/renderer/{atendimento-card,atendimento-status}.test.ts`, `test/renderer/chat-atendimento-conversa.test.tsx`, `test/assistant-atendimento.test.ts` | 202, 206; mockup 06 | 4 |
| **208** | Smoke e os 8 prints; fechamento: guia, README, `docs/telas`, auditoria, notas da 0.31.0, prompt do teste navegado | `src/main/smoke.ts`, `src/main/smoke-fixtures.ts` (se precisar), `test/fixtures/{fake-claude,fake-acp-agent}.mjs`, `resources/assistente/guia-do-app.md`, `README.md` (raiz), `docs/telas/**`, `docs/specs/whatsapp-ritmo/{auditoria-prints,notas-release,prompt-teste-navegado}.md` (novos) | 203 a 207 | 5 |

### Waves e arquivos por contrato

| Wave | Contrato | Arquivos (completos) |
|---|---|---|
| 1 | 202 | `src/shared/whatsapp-ritmo.ts`, `src/shared/whatsapp-ritmo-schema.ts`, `src/shared/atendimento.ts`, `src/shared/atendimento-schema.ts`, `src/shared/settings-defaults.ts`, `src/shared/routes.ts`, `src/shared/ipc.ts`, `src/shared/assistant.ts`, `src/main/settings/schema.ts`, `src/main/settings/store.ts`, `src/main/whatsapp/atendimento/store.ts`, `src/main/whatsapp/atendimento/scheduler.ts`, `src/main/chat/actions.ts`, `src/main/chat/store.ts`, `src/main/index.ts`, `src/renderer/src/features/atendimento/status.ts`, `src/renderer/src/features/chat/atendimentoCard.ts`, `src/renderer/src/features/chat/AtendimentoCards.tsx`, `src/main/smoke.ts`, `test/whatsapp-ritmo.test.ts`, `test/atendimento-store.test.ts`, `test/atendimento-scheduler.test.ts`, `test/settings-store.test.ts`, `test/lock-ipc.test.ts` (+ ajuste mecânico listado no contrato) |
| 1 | 203 | `services/whatsapp-bridge/server.py`, `services/whatsapp-bridge/backend_neonize.py`, `services/whatsapp-bridge/backend_fake.py`, `services/whatsapp-bridge/README.md`, `services/whatsapp-bridge/tests/test_server.py`, `services/whatsapp-bridge/tests/test_neonize_backend.py`, `src/main/whatsapp/client.ts`, `src/main/whatsapp/service.ts`, `test/whatsapp-read.test.ts` |
| 2 | 204 | `src/main/whatsapp/atendimento/ritmo.ts`, `src/main/whatsapp/atendimento/scheduler.ts`, `src/main/whatsapp/atendimento/service.ts`, `src/shared/atendimento.ts`, `src/shared/atendimento-schema.ts`, `src/main/index.ts`, `test/atendimento-ritmo.test.ts`, `test/atendimento-service.test.ts`, `test/atendimento-scheduler.test.ts`, `test/atendimento-store.test.ts` |
| 2 | 205 | `src/renderer/src/features/settings/WhatsAppRitmoSection.tsx`, `src/renderer/src/features/settings/ritmoForm.ts`, `src/renderer/src/features/settings/SettingsScreen.tsx`, `src/shared/settings-index.ts`, `test/renderer/whatsapp-ritmo-section.test.tsx` |
| 3 | 206 | `src/renderer/src/features/atendimento/AtendimentoPanel.tsx`, `…/status.ts`, `…/format.ts`, `…/AtendimentoLog.tsx`, `…/AtendimentoRisk.tsx`, `…/riscoTextos.ts`, `src/main/smoke.ts`, `test/renderer/atendimento-status.test.ts`, `test/renderer/atendimento-format.test.ts`, `test/renderer/atendimento-panel-ritmo.test.tsx` |
| 4 | 207 | `src/renderer/src/features/chat/AtendimentoCards.tsx`, `src/renderer/src/features/chat/atendimentoCard.ts`, `src/renderer/src/features/atendimento/status.ts`, `src/main/claude-cli/chat.ts`, `src/main/smoke.ts`, `test/renderer/atendimento-card.test.ts`, `test/renderer/atendimento-status.test.ts`, `test/renderer/chat-atendimento-conversa.test.tsx`, `test/assistant-atendimento.test.ts` |
| 5 | 208 | `src/main/smoke.ts`, `src/main/smoke-fixtures.ts`, `test/fixtures/fake-claude.mjs`, `test/fixtures/fake-acp-agent.mjs`, `resources/assistente/guia-do-app.md`, `README.md`, `docs/telas/**`, `docs/specs/whatsapp-ritmo/auditoria-prints.md`, `notas-release.md`, `prompt-teste-navegado.md` |

Prova de não sobreposição: na wave 1, o 202 não toca `src/main/whatsapp/{client,service}.ts` nem `services/**`, e o 203 não toca `src/shared/**`, `src/main/whatsapp/atendimento/**`, `index.ts` nem `smoke.ts`. Na wave 2, o 204 só toca main, `shared/atendimento*.ts` e `index.ts`; o 205 só toca `features/settings/**` e `shared/settings-index.ts`. As waves 3, 4 e 5 têm um contrato cada (todos editam `smoke.ts`). Nenhuma wave passa de 2 contratos.

### Arquivos quentes: um contrato por wave

| Arquivo | Contratos (wave) |
|---|---|
| `src/main/smoke.ts` | 202 (1, mecânico), 206 (3, passos do painel), 207 (4, textos do cartão), 208 (5, checks novos) |
| `src/main/index.ts` | 202 (1: canal, escala), 204 (2: `agentMarkRead`, `ritmo`, `timeScale` no serviço) |
| `src/shared/atendimento.ts`, `src/shared/atendimento-schema.ts` | 202 (1: vínculo), 204 (2: `motivo`) |
| `src/main/whatsapp/atendimento/scheduler.ts` | 202 (1: segundos, escala), 204 (2: limites, semente) |
| `src/renderer/src/features/atendimento/status.ts` | 202 (1, mecânico), 206 (3), 207 (4, só tirar `riskLines`) |
| `src/renderer/src/features/chat/{atendimentoCard.ts,AtendimentoCards.tsx}` | 202 (1, mecânico), 207 (4) |
| `test/atendimento-scheduler.test.ts`, `test/atendimento-store.test.ts` | 202 (1), 204 (2) |
| `test/renderer/atendimento-status.test.ts` | 206 (3), 207 (4) |
| `src/main/whatsapp/service.ts` (o do WhatsApp) | 203 (1) |
| `src/main/whatsapp/atendimento/service.ts` | 204 (2) |

## Gates

Em todo contrato, **da raiz do worktree do contrato** (`package.json` → `apps/desktop/scripts/gates.sh`, 8 etapas), com a tela do Mac acesa e desbloqueada durante o smoke e nenhum outro smoke rodando (memória "Laço de espera sem pgrep -f": esperar com `ps` + `awk`):

`cd <worktree> && SMOKE_NO_SANDBOX=1 caffeinate -dimsu pnpm gates`

Verde = typecheck (node, preload, web), eslint `--max-warnings 0`, vitest, build, smoke, nenhum literal de cor fora de `tokens.css`, `check-shapes.sh` (sem sombra, sem raio acima de 6, sem pílula), pytest da ponte. Smoke instável fora do escopo do contrato: rodar de novo e dizer no relatório.

**Conferência do smoke por arquivo, nunca pelo terminal** (em todo contrato): depois do `pnpm gates`, (1) `apps/desktop/out/smoke/report.json` existe e é desta rodada (data de modificação depois do início dos gates); (2) `ls apps/desktop/out/smoke/*.png | wc -l` é igual à contagem esperada; (3) `grep -c '"ok": false' apps/desktop/out/smoke/report.json` dá 0. A contagem esperada é **a contagem vigente na main no início da wave** (`SCREENS.length * THEMES.length + K`, com o `K` lido do `expectedShots` da ponta; em `d683e82` o `K` é 272 e a contagem de PNGs é 340; o contrato 200 dos anexos soma 8 quando entrar) nas waves 1 a 4, e **a contagem vigente no início da wave 5 + 8** depois do 208. Nunca um número fixo escrito no contrato.

**Ajuste mecânico liberado:** teste existente que quebrar só porque `AtendimentoBinding` trocou os minutos pelos segundos e `ritmo`, `ChatActionAtendimentoConversa.opcoes` mudou de formato, `AppSettings` ganhou `whatsappRitmo`, `AtendimentoLogEntry` ganhou `motivo` ou `InvokeChannels` ganhou um canal pode ser ajustado trocando o valor pelo equivalente (2 min → 120 s), **sem tirar nenhuma asserção**; o relatório lista cada arquivo mexido assim. Asserção que muda de sentido (por exemplo `typingDelayMs` de 12 s para 45 s) só muda onde o contrato manda.

| Contrato | Testes exigidos |
|---|---|
| 202 | `test/whatsapp-ritmo.test.ts` (novo); casos novos em `test/atendimento-store.test.ts`, `test/atendimento-scheduler.test.ts`, `test/settings-store.test.ts`, `test/lock-ipc.test.ts` |
| 203 | `services/whatsapp-bridge/tests/test_server.py` e `test_neonize_backend.py` (casos novos); `test/whatsapp-read.test.ts` (novo) |
| 204 | `test/atendimento-ritmo.test.ts` (novo); casos novos em `test/atendimento-service.test.ts`, `test/atendimento-scheduler.test.ts`, `test/atendimento-store.test.ts` |
| 205 | `test/renderer/whatsapp-ritmo-section.test.tsx` (novo) |
| 206 | `test/renderer/atendimento-panel-ritmo.test.tsx` (novo); casos novos em `test/renderer/atendimento-status.test.ts`, `test/renderer/atendimento-format.test.ts` |
| 207 | casos novos em `test/renderer/atendimento-card.test.ts`, `test/renderer/chat-atendimento-conversa.test.tsx`, `test/renderer/atendimento-status.test.ts`, `test/assistant-atendimento.test.ts` |
| 208 | nenhum vitest novo (o smoke é o teste); `test/assistant.test.ts` verde com o guia novo |

## Fechamento

Por contrato: `implementador` (Opus, só o contrato e este plan) → gates verdes e a conferência do smoke por arquivo → `revisor` cego (Opus, diff + contrato) → no máximo uma devolução → commit **pelo agente de commits** (nunca `git commit` à mão, nem para doc) → merge do `ritmo-<NN>` na `whatsapp-ritmo` → linha datada (hora real de `date`) no Andamento da nota-índice do cofre (`Implementacoes/whatsapp-ritmo/Implementacao - whatsapp-ritmo.md`, cliente pela tabela `PROJETOS.md`). Sem push. Ao fim do 208: merge da `whatsapp-ritmo` na `main` na vez dela na fila de versões (memória "Frentes paralelas, versão serial": a 0.30.0 dos anexos vem antes), versão 0.31.0 publicada pela coordenadora (memória "Testar depois da release"), o Andrew testa no app instalado, teste navegado numa **sessão nova** com a skill `relatorio-teste-navegado` pelo `prompt-teste-navegado.md`, correções em contrato próprio (209 em diante) se houver, e só então `git mv docs/specs/whatsapp-ritmo docs/specs/_archive/whatsapp-ritmo` com `status: arquivado`.

## Worktrees

Nada é implementado na árvore principal. A branch de integração `whatsapp-ritmo` sai da `main` e fica em `~/Documents/GitHub/meeting-scribe-ritmo`; cada contrato roda no seu worktree, criado da ponta atual dela:

```
git -C ~/Documents/GitHub/meeting-scribe worktree add ~/Documents/GitHub/meeting-scribe-ritmo -b whatsapp-ritmo main
git -C ~/Documents/GitHub/meeting-scribe-ritmo worktree add ~/Documents/GitHub/meeting-scribe-ritmo-<NN> -b ritmo-<NN> whatsapp-ritmo
```

| Wave | Worktrees |
|---|---|
| 1 | `meeting-scribe-ritmo-202`, `meeting-scribe-ritmo-203` |
| 2 | `meeting-scribe-ritmo-204`, `meeting-scribe-ritmo-205` |
| 3 | `meeting-scribe-ritmo-206` |
| 4 | `meeting-scribe-ritmo-207` |
| 5 | `meeting-scribe-ritmo-208` |

Cada contrato aceito e commitado é mesclado na `whatsapp-ritmo` antes da wave seguinte; mesclada a wave inteira, `pnpm gates` uma vez na ponta, com a conferência do smoke por arquivo. Em cada worktree novo, `pnpm install` antes dos gates. Se a frente dos anexos fechar na main no meio, a `whatsapp-ritmo` recebe a main por merge entre waves (nunca no meio de uma), e o `K` da wave seguinte é relido.

## Riscos

1. **O smoke depende do atraso zero.** Resolvido pela escala do D13 (nasce no 202) e pelos ajustes do D14; se um check de tempo ficar instável com a escala, o contrato para e relata, sem aumentar prazo de check existente por conta própria.
2. **Versão 2 do `atendimento.json`.** Uma versão anterior do app que abrir o arquivo novo não reconhece a versão e o guarda como `.corrupt-…` (regra de `load`): voltar de versão perde o atendimento. Fica nas notas da 0.31.0.
3. **Assinatura do `mark_read` no neonize.** O 203 confere na versão fixada e cobre com o cliente falso; se a versão instalada não tiver o método, para e relata (não troca a versão do neonize).
4. **O "Retomar agora" (219) e o ritmo no mesmo painel e no mesmo serviço.** O 206 reorganiza o painel e o 204 mexe no `respond` e no `onMine`; os dois têm o 219 como invariante (CA próprio). `resume(chatId)` zera a pausa da conversa; o ritmo não muda nada nisso e a mensagem que chega depois do retomar segue o agendamento normal.
5. **Frente dos anexos em paralelo.** Os anexos tocam `ipc.ts`, `index.ts`, `smoke.ts` e `lock-ipc.test.ts`; os conflitos de merge nesses arquivos são esperados e resolvidos pela coordenadora no merge da main, nunca dentro de um contrato.
6. **Notificação em memória.** O intervalo de 60 min por conversa e motivo zera ao reiniciar o app: no pior caso, uma notificação a mais depois de reabrir.

## O que fica para depois

Responder depois do silêncio e guardar resposta pendente entre reinícios; mudar o ritmo pelo Assistente; presença "online"; atendimento em grupo, áudio, figurinha e reação; funcionar com o app fechado ou o Mac dormindo (fora de escopo 1 a 6 da spec). Unificar a contagem de respostas num arquivo próprio, se o histórico passar a ser apagável pela pessoa.

## Decisões fechadas em 09/12/2026 (coordenadora, com o ok do dono; a spec foi ajustada em R3, R5, R9, R10, N4 e N5)

1. **Caixa do risco:** valem as cinco linhas, nesta ordem e com este texto: "espera de 2 a 5 minutos antes de responder;", "marca como lida e “lê” por alguns segundos;" (com `markRead`), "mostra “digitando…” antes de enviar;" (com `typing`), "manda respostas longas em até 3 mensagens curtas;" (com `split`), "responde no máximo 6 vezes por hora.". Critério com o texto exato no 206 (CA5) e no 207 (CA5). Desvio autorizado do mockup 06 (R10).
2. **N5:** contato escreve no meio → o resto não sai e a mensagem nova segue o atraso normal e gera resposta nova; dono escreve → vale "Pausar quando eu responder" (204 CA7).
3. **Notificação:** só silêncio e limites; o horário da própria conversa continua sem notificação (R9; 204 CA12).
4. **Histórico:** a coluna "O que fez" mostra o rótulo próprio "Horário de silêncio" quando `motivo` é `silencio` (a ação gravada continua `out-of-hours`; muda só o rótulo de exibição), separado de "Fora do horário". Desvio autorizado do mockup 08 pela R12; os detalhes dos limites ficam como no mockup (206 CA6).
5. **Rascunho:** o atraso padrão vale também para a proposta em Rascunho (R3); lida, divisão, silêncio e limites gerais só no Responder sozinho. O texto da seção fica como no mockup.
6. **Atraso zero** vira 5 s pelo piso da N2 (R3); as notas da versão dizem isso (208).
7. **Cartão com ritmo próprio:** "Ritmo desta conversa: responde em 1 a 3 min, em mensagens curtas", sem o link (R10; 207 CA2).
8. **Silêncio** só no Responder sozinho (R9; 204 CA12).
9. **Mensagem passada para o dono** fica não lida (N4; 204 CA4).
10. **"Digitando…" desligado na conversa:** a espera proporcional de digitação acontece do mesmo jeito, só sem enviar `composing`/`paused` (R5; 204 CA5). As notas da versão e o guia dizem isso (208).
11. **Frases de erro da seção** aceitas como estão no 205.

## Cobertura (matriz de rastreabilidade)

| Regra | Contrato e critério |
|---|---|
| R1 | 205 CA1, CA9; 202 CA9 (âncora); 208 CA1 |
| R2 | 202 CA1, CA2, CA4; 205 CA2, CA3, CA4; 208 CA1 |
| R3 | 202 CA5, CA6; 206 CA1, CA2, CA3, CA4; 208 CA2 |
| R4 | 203 CA1 a CA6; 204 CA3, CA4; 205 CA5; 208 CA3 |
| R5 | 204 CA2, CA5 (com e sem `typing`) |
| R6 | 204 CA1, CA6; 205 CA5; 208 CA3 |
| R7 | 202 CA3; 204 CA8, CA9; 205 CA6; 208 CA4 |
| R8 | 204 CA10, CA11; 206 CA6; 208 CA4 |
| R9 | 202 CA3; 204 CA12; 205 CA7; 208 CA5 |
| R10 | 207 CA1 a CA6 (CA2: ritmo próprio sem link; CA5: as cinco linhas); 206 CA5; 208 CA6 |
| R11 | 205 CA1; 202 CA1 (texto) |
| R12 | 204 CA10, CA13; 206 CA6 ("Horário de silêncio" em "O que fez"), CA7; 208 CA4, CA5 |
| N1 | 202 CA7; 205 CA8; 204 (invariante) |
| N2 | 202 CA3, CA7, CA8; 204 CA1, CA9 |
| N3 | 204 CA14; 208 CA7; invariante em todos |
| N4 | 203 CA2, CA3; 204 CA3, CA4 (passada para o dono fica não lida) |
| N5 | 204 CA7; 208 CA3 |
| N6 | 202 CA7; 204 CA15; 208 CA7 |
| N7 | 204 CA14; 203 CA7; 207 CA4; invariante em todos |
| 219 ("Retomar agora", `'resumed'`) como invariante | 204 CA17; 206 CA9; 208 CA7 |
