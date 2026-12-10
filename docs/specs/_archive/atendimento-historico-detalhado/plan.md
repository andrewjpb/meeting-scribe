---
feature: atendimento-historico-detalhado
versao_alvo: 0.34.0
data: 2026-12-10
base: main 9788c0f (0.33.0 publicada em 175b8be)
---

# Plan — Histórico detalhado de cada atendimento, por pessoa

Constituição: `~/CLAUDE.md`, `README.md`, `docs/specs/desktop-shell/design.md` (sem sombra, raio até
6 px, sem pílula, só tokens) e `docs/telas/README.md` (nenhuma tela muda sem passar pelo canvas).
Caminhos abaixo são relativos a `apps/desktop/`.

## Decisões técnicas

- **D1 — Arquivo próprio, o log atual não muda.** Os atendimentos vão para
  `userData/whatsapp/atendimentos.jsonl` (`0600`), num módulo novo. O `atendimento-log.jsonl`
  continua sendo gravado exatamente como hoje. Porquê: o esquema do log é `.strict()` e a 0.33.0 e
  as anteriores descartam, e na compactação **apagam**, linha com campo ou ação nova; e as linhas
  por ação alimentam o limite de respostas (`scheduler.seed`), "N respostas hoje", os agentes ao
  vivo e a marca do agente no balão. Mexer nelas mudaria comportamento de resposta (N1) e quebraria
  a volta de versão. Num arquivo à parte, a versão anterior simplesmente não o lê.
- **D2 — N5 lido por arquivo.** Cada arquivo tem o seu teto: o log atual segue com 5.000 linhas; o
  dos atendimentos guarda os 5.000 atendimentos mais recentes (`ATENDIMENTOS_MAX`).
- **D3 — Um atendimento, um `id`; atualizar é acrescentar.** O `id` é o id da primeira mensagem do
  contato na sequência. O arquivo só cresce por acréscimo: uma linha nova com o mesmo `id`
  substitui a anterior na leitura (vale a última). A compactação guarda a última de cada `id`.
  Porquê: regravar o arquivo a cada desfecho é caro e arriscado; acrescentar é o que `log.ts` já faz.
- **D4 — "Esperando" não vai para o disco.** Enquanto a resposta está agendada ou em preparo, o
  atendimento existe só na memória do serviço e chega à tela por um campo novo no
  `AtendimentoRuntimeEntry` (`aguardando: { desde, mensagens }`). A linha é gravada quando há
  desfecho. Porquê: pendência não sobrevive a fechar o app (fora de escopo 3) e uma linha
  "esperando" ficaria órfã para sempre.
- **D5 — Hora de chegada vem de `message.at`**, guardada no serviço no `onMessage` (mapa por
  conversa da sequência aberta: primeira hora, ids). `Pending.firstAt` do agendador é relógio do
  agendador e não sai de lá; `scheduler.ts` não muda.
- **D6 — "Não respondeu" agrupa.** Mensagens seguidas do contato que caem no mesmo motivo, na mesma
  conversa, enquanto o atendimento anterior não foi encerrado, somam no mesmo atendimento
  (`mensagens` cresce, mesma linha por `id`). O caminho é próprio: não passa por `handOff`,
  `limitHandOff` nem `skipLog`, que notificam e têm o corte de 10 minutos (N1).
- **D7 — Encerramento de quem ficou sem resposta.** Todo atendimento sem `respondidoEm` (não
  respondeu, passou, falhou, cancelou, proposta sem decisão) fica "aberto". Quando sai a primeira
  mensagem na conversa depois dele (do dono ou do agente), ganha `encerradoEm`. A tela mostra "esperando há X" sem
  `encerradoEm` e "esperou X" com ele (R4).
- **D8 — Desfechos que evoluem.** "Propôs" ganha `proposta: 'enviada' | 'descartada'` quando o dono
  decide; enviada preenche `respondidoEm`. "Respondeu" cortado no meio continua "Respondeu", com
  `cortado: 'dono' | 'contato'` no detalhe. "Cancelou" é só quando nenhuma parte saiu.
- **D9 — Linhas de pausa e retomada deixam de ser linhas da tabela.** A tabela é por atendimento
  (R8). "Pausou" vira o motivo do "Não respondeu" seguinte; "Você enviou a proposta" e "Você
  descartou a proposta" viram detalhe do "Propôs". "Retomado por você" não aparece mais como linha
  (continua no log antigo). Levar ao Andrew junto com o desenho.
- **D10 — "Mensagem chegou antes de o agente ser ligado" é registrada ao ligar.** Quando o vínculo
  passa a ligado (`ligadoEm` novo), o serviço lê as últimas mensagens da conversa; se o fim dela é
  uma sequência de mensagens do contato sem resposta, grava um "Não respondeu" com esse motivo. Não
  responde nada (fora de escopo 2).
- **D11 — "Mensagem antiga (o app estava fechado)".** O teste de idade em `onMessage` continua
  barrando a resposta; a mensagem de contato com vínculo passa a deixar um "Não respondeu" se chegou
  depois de `ligadoEm`, se o `id` ainda não tem atendimento e se tem no máximo 7 dias. Mensagem
  minha antiga só encerra atendimento aberto (D7), sem pausar nada, como hoje.
- **D12 — Data de ligação no `saveBinding`.** Campo `ligadoEm` (ISO, opcional no disco) gravado
  dentro do `mutate` quando `enabled` passa de falso para verdadeiro. Não entra no esquema de pedido
  (estrito), como `pausedUntil` e `updatedAt`. Vínculo antigo sem o campo: a tela não mostra
  "Atendendo desde". `ATENDIMENTO_VERSION` não muda.
- **D13 — Tema na mesma chamada.** `"tema"` opcional nos dois formatos de saída do modelo
  (`responder` e `passar`); `parseReplyDecision` corta em 60, uma linha, e nunca falha por falta
  dele. Sem chamada ao modelo, sem tema (R5).
- **D14 — Lista e totais no main.** Canal novo `scribe:atendimentos-list` com filtros (conversa,
  agente, desfecho, período) e os totais do período calculados sobre **todos** os atendimentos do
  filtro, não sobre a página. Recusado com o app bloqueado (contagem de canais travados 288 → 289).
- **D15 — Linhas antigas (N4).** A lista junta os atendimentos novos com as linhas do log antigo
  anteriores ao primeiro atendimento gravado, convertidas: `sent` → Respondeu, `drafted` → Propôs,
  `handed-off` → Passou para você, `failed` → Falhou, `cancelled` → Cancelou, `rate-limited` e
  `out-of-hours` → Não respondeu com o motivo. Sem espera, sem tema, `antigo: true`. `paused`,
  `resumed`, `draft-sent`, `draft-discarded` e `sent-part` não viram linha.
- **D16 — Abrir na mensagem (R9).** `messageId?` no `WhatsAppNavigationState`; a tela carrega páginas
  antigas até achar a mensagem (com teto) e rola até ela com o destaque que a citação já usa. Não
  achando, abre a conversa no fim.
- **D17 — Leitura tolerante desde o primeiro dia.** O esquema do atendimento no disco aceita chave
  desconhecida e a preserva na compactação; o que sai do módulo para o app só tem chave conhecida
  (regra do contrato 224).
- **D18 — Privacidade.** O tema é o único conteúdo novo (N2). Nenhum texto de mensagem é gravado; o
  motivo é escolhido de uma lista fechada, com horas, nunca texto livre novo.

## Grafo de tarefas

| # | Microtarefa | Arquivos que toca | Depende de | Wave |
|---|---|---|---|---|
| 227 | Tipos, esquemas e data de ligação do vínculo | `src/shared/atendimento.ts`, `src/shared/atendimento-schema.ts`, `src/main/whatsapp/atendimento/store.ts`, testes | — | 1 |
| 228 | Registro dos atendimentos: arquivo, lista, totais, canal | `src/main/whatsapp/atendimento/registro.ts` (novo), `src/shared/ipc.ts`, `src/main/index.ts`, `src/preload/*`, testes | 227 | 2 |
| 229 | Tema na resposta do modelo | `src/main/whatsapp/atendimento/reply.ts`, `test/fixtures/fake-claude.mjs`, `test/fixtures/fake-acp-agent.mjs`, testes | 227 | 2 |
| 230 | Abrir a conversa numa mensagem | `src/shared/routes.ts`, `src/renderer/src/features/whatsapp/WhatsAppScreen.tsx`, `whatsappStore.ts`, testes | — | 2 |
| 231 | Acompanhamento: de eventos da conversa a atendimentos gravados | `src/main/whatsapp/atendimento/acompanhamento.ts` (novo), teste | 227, 228 | 3 |
| 232 | Textos do atendimento e store da tela | `src/shared/atendimento-texto.ts` (novo), `src/renderer/src/features/atendimento/AtendimentoPartes.tsx` (novo), `atendimentoStore.ts`, testes | 228 | 3 |
| 233 | Serviço chama o acompanhamento | `src/main/whatsapp/atendimento/service.ts`, `src/main/index.ts` (só a injeção), testes | 229, 231 | 4 |
| 234 | Painel da conversa | `AtendimentoPanel.tsx`, `WhatsAppScreen.tsx` (só o gancho de dados), testes | 230, 232, **ok do desenho** | 4 |
| 235 | Histórico nas Automações | `AtendimentoLog.tsx`, `AtendimentoTab.tsx`, `format.ts`, `src/main/smoke.ts` (só adaptar as verificações que leem a tabela), testes | 230, 232, **ok do desenho** | 4 |
| 236 | Smoke, documentação e fechamento | `src/main/smoke.ts`, `README.md`, `resources/assistente/guia-do-app.md`, `docs/telas/*`, notas da versão | 233, 234, 235 | 5 |

Sem sobreposição de arquivo dentro de cada wave. `src/main/index.ts` aparece em 228 (wave 2) e 233
(wave 4); `WhatsAppScreen.tsx` em 230 (wave 2) e 234 (wave 4).

## Gates desta feature

- Por contrato, pelo implementador: `pnpm --filter @meeting-scribe/desktop typecheck`, `lint`,
  `test`, `build`.
- Por wave, pela coordenação, no worktree de integração (`integracao-0340-waveN`):
  `SMOKE_NO_SANDBOX=1 caffeinate -dimsu pnpm gates`, um smoke por vez, conferido pelo
  `out/smoke/report.json`.
- Antes de publicar: varredura de chaves no diff, na árvore, nas notas e no app empacotado.

## Riscos aceitos

- Voltar para a 0.33.0 ou anterior: o arquivo de atendimentos fica intocado e invisível; ao
  atualizar de novo, o histórico detalhado reaparece com um buraco no período da versão antiga.
- "Mensagem antiga" não é exercitável no smoke (o WhatsApp falso carimba a hora de agora): fica
  coberta por teste de serviço com relógio injetado.
- O `respond` substituído em `preparing` não gera atendimento próprio: as mensagens dele entram no
  seguinte (é o comportamento de hoje, as pendências são carregadas).

## Revisão do plano em 10/12/2026 (depois do contrato 227)

- A lógica de transformar eventos em atendimentos saiu do serviço e virou um módulo à parte
  (contrato 231, `acompanhamento.ts`), testável sozinho. O serviço só chama (contrato 233). Porquê:
  o serviço é o arquivo de maior risco para a regra N1; assim a mudança nele fica fina e a revisão
  cega de cada parte cabe num contrato.
- Numeração: 231 acompanhamento, 232 textos e store, 233 serviço, 234 painel, 235 histórico,
  236 smoke e fechamento.
- `cortado` vale também para "Cancelou" (quem interrompeu antes de a resposta sair).
- Trocar o agente de uma conversa já ligada não renova `ligadoEm` (decisão a partir de um opcional
  da revisão do 227).
- As peças visuais comuns às duas telas (`Desfecho`, `Espera`, `Totais`) nascem no contrato 232, para
  os contratos 234 e 235 não criarem o mesmo arquivo na mesma wave.
- O contrato 235 adapta as verificações do smoke que já leem a tabela do histórico, porque a tabela
  muda de forma e o gate da wave 4 precisa fechar verde; verificações e prints novos ficam no 236.
- O campo `aguardando` do runtime fica exposto pelo serviço (233), mas nenhuma tela o mostra nesta
  versão: o desenho aprovado não tem a resposta ainda agendada.
