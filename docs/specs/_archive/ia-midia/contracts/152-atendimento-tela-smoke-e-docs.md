# Contrato 152 — IA e mídia: opção no painel Atendimento, smoke do atendimento com mídia e documentação

Feature: ia-midia  ·  Wave: 5  ·  Depende de: 150

Constituição: `CLAUDE.md` do usuário e `docs/specs/desktop-shell/design.md`. Prevalecem sobre este contrato.

## Pré-condições
- Contrato 150 aceito e commitado: `AtendimentoBinding.media` (padrão `false`), limites em `shared/atendimento.ts` (`ATENDIMENTO_MEDIA_*`), o serviço prepara áudio e imagem antes do motor, e qualquer falha passa para o dono.
- Desenho aprovado pelo Andrew em 23/11/2026: `docs/specs/ia-midia/mockups/png/03-atendimento-opcao-claro.png` e `03-atendimento-opcao-ligada-claro.png`, com as decisões: nota fixa de aviso quando ligada; nota para a conexão "Linha de comando"; o interruptor geral desligado desabilita a opção com o motivo; a descrição do interruptor geral passa a citar o atendimento.

## Contexto mínimo
Painel da conversa: `apps/desktop/src/renderer/src/features/atendimento/AtendimentoPanel.tsx` (formulário com
`SwitchRow`s; a opção nova entra logo depois de "Apresenta-se como assistente"), funções puras em
`features/atendimento/status.ts` (`bindingDraft`, `bindingInput`, `bindingProblems`). Interruptor geral:
`settings.assistant.media`, com nome e descrição em `src/shared/settings-index.ts` (`ASSISTANT_MEDIA_*`) e a
linha em `features/settings/SettingsScreen.tsx`. Conexão com o Claude: configuração `claudeTransport`
(ACP ou linha de comando). Smoke: `atendimentoChecks` em `src/main/smoke.ts`, com o WhatsApp falso
(`fake('incoming', { type: 'audio' | 'image', … })`), a AssemblyAI falsa de `smoke-fixtures.ts` e os Claude
falsos (`test/fixtures/fake-acp-agent.mjs` para ACP e `fake-claude.mjs` para a linha de comando: hoje os
checks do atendimento rodam em linha de comando). Documentação: `README.md`, `resources/assistente/guia-do-app.md`.

## Superfície
- Renderer: `features/atendimento/AtendimentoPanel.tsx`, `features/atendimento/status.ts`; `src/shared/settings-index.ts` (descrição).
- `src/main/smoke.ts`, `smoke-fixtures.ts`, `test/fixtures/fake-acp-agent.mjs` e `fake-claude.mjs` se preciso.
- `README.md`, `apps/desktop/resources/assistente/guia-do-app.md`.
- Testes: `test/renderer/atendimento-status.test.ts`, `test/renderer/settings-tabs.test.ts`.

## Critérios de aceite
### Painel
- CA1. Depois de "Apresenta-se como assistente": interruptor "Ler imagens e áudios desta pessoa" (`data-atendimento-media`), desligado por padrão, com a dica "Áudios de até 5 minutos são transcritos e imagens são mostradas ao agente. Vídeo e arquivo continuam passando para você." Salvar grava `media` no atendimento; conversa nova nasce com `false`.
- CA2. Ligado: nota fixa abaixo, em `Note`: "Um print ou áudio pode trazer instruções escondidas. O agente trata como material, mas a resposta sai sem você ver." No modo Rascunho o fim da frase é "…mas confira a proposta antes de enviar."
- CA3. Ligado e a conexão com o Claude em "Linha de comando": nota "Neste modo de conexão, imagens passam a conversa para você." (áudio continua funcionando).
- CA4. Interruptor geral desligado (`settings.assistant.media === false`): a opção aparece desabilitada e desligada na tela, com "Desligado em Configurações › Claude: a IA não abre imagens nem transcreve áudios."; o valor salvo do atendimento não é alterado por isso.
- CA5. `bindingDraft`/`bindingInput` carregam `media`; testes das funções puras (padrão, ida e volta).
- CA6. A descrição do interruptor geral (`ASSISTANT_MEDIA_DESCRIPTION`) ganha uma frase final: "Vale também para os agentes de atendimento do WhatsApp nas conversas em que a leitura de mídia estiver ligada." O teste da busca das Configurações continua passando.
### Smoke (dentro de `atendimentoChecks` ou num grupo `atendimentoMidia`)
- CA7. `midiaDesligada`: atendimento da Ana em modo automático, opção desligada; chega um áudio → nenhuma chamada à AssemblyAI falsa, nenhum envio, selo "passou para você".
- CA8. `audio`: opção ligada pelo painel; chega um áudio curto → uma chamada à AssemblyAI falsa e exatamente um envio do agente; histórico com "Respondeu"; nenhuma linha do histórico com o texto da transcrição.
- CA9. `imagem`: com a conexão em ACP (o agente falso anuncia suporte a imagem): chega uma imagem → um envio do agente; o agente falso registra que recebeu um bloco de imagem. Com a conexão em linha de comando: chega uma imagem → nenhum envio e "passou para você". Este check responde à dúvida em aberto: **relate se, no caminho ACP de verdade do app (não só no teste unitário), o bloco de imagem chega ao agente**.
- CA10. `video`: chega um vídeo com a opção ligada → nenhum envio, "passou para você".
- CA11. `geralDesligado`: interruptor geral desligado em Configurações → a opção aparece desabilitada no painel com a frase do CA4, e um áudio recebido passa para o dono sem transcrição. Religa no fim.
- CA12. Estado final limpo (0 agentes, 0 atendimentos, interruptor geral ligado, conexão no valor original); nenhum check existente muda de resultado. Um print novo: `whatsapp-atendimento-midia-light` (painel com a opção ligada e a nota); `expectedShots` +1 com o comentário do contrato 152.
### Documentação
- CA13. `README.md`: na subseção "Atendimento no WhatsApp", a frase "não lê áudio, imagem nem arquivo" vira: lê áudio (transcrito) e imagem só nas conversas em que você ligar "Ler imagens e áudios desta pessoa", com o interruptor geral ligado; vídeo, arquivo, figurinha, áudio longo e qualquer falha continuam passando para você. Na privacidade: com essa opção ligada, o áudio da pessoa vai para a AssemblyAI e a imagem para o Claude **sem clique seu e também com o app bloqueado**, e a transcrição fica guardada neste Mac.
- CA14. `guia-do-app.md`: seção WhatsApp/Atendimento com a opção, os limites (áudio até 5 minutos e 5 MB; imagem até 10 MB; até 3 mídias por resposta), o que continua passando para você, a nota de instruções escondidas, o comportamento em "Linha de comando" e com o app bloqueado; seção Privacidade coerente; a frase antiga "não lê áudio, imagem nem arquivo" corrigida. Marcadores `<!-- tela: … -->` intactos.
- CA15. pt-BR, sem jargão; nenhuma promessa que o app não cumpre (confira os números contra as constantes).

## Invariantes
- Nenhum arquivo de `src/main` muda, fora `smoke.ts` e `smoke-fixtures.ts`. Nenhum canal novo.
- O restante do painel e os selos não mudam.

## Fora de escopo
- Vídeo, documento e figurinha no atendimento; apresentação e teste navegado.

## Gates
`SMOKE_NO_SANDBOX=1 caffeinate -dimsu pnpm gates`, da raiz (tela do Mac desbloqueada; bloqueada, relate sem contornar).

## Relatório final
Arquivos alterados; resultado de cada passo dos gates com contagens; checks novos com resultado; **resposta à dúvida do CA9 (a imagem chega ao agente pelo ACP do app?)**; o que se vê no print; defeitos encontrados no contrato 150 ao rodá-lo de verdade (não corrija: relate); critérios adaptados. Não commitar.
