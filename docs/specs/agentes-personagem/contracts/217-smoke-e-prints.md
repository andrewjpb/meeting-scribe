# Contrato 217: Smoke dos agentes com personagem (cartões ao vivo, poses, formulários, WhatsApp, Assistente, Execuções, galeria e instalação nova) e os 13 prints

Feature `agentes-personagem` · Wave 5 · Depende de: 212, 213, 214, 215, 216 · Spec `../spec.md` (verificação end-to-end; R1 a R16; N1 a N3, N5, N8) · Plan `../plan.md` (D18, D5, D13, D14) · Mockups `01` a `12` (cada print corresponde a um). **Você não commita.** Worktree `~/Documents/GitHub/meeting-scribe-personagem-217` (branch `personagem-217`). Único dono de `src/main/smoke.ts`, `src/main/smoke-fixtures.ts` e dos modelos falsos nesta wave; você **não** edita código do app (`src/main/**` fora do smoke, `src/renderer/**`, `src/shared/**`). Achado de defeito no app: pare, descreva com o passo que falha e devolva à coordenadora.

Constituição: `CLAUDE.md` do usuário e o do projeto, e `docs/specs/desktop-shell/design.md`. Prevalecem sobre este contrato.

## Pré-condições
- 209 a 216 mesclados na `agentes-personagem`; `pnpm gates` verde na ponta.
- **Main com a 0.31.0** (`whatsapp-ritmo`, contratos 202 a 208) e a 0.30.0 (contrato 219, "Retomar agora"). Leia a seção de waves de `docs/specs/_archive/whatsapp-ritmo/plan.md` e confira com `git log --oneline -15 -- <arquivos da Superfície>` o que elas mudaram; diga no relatório.
- O atendimento do smoke anda na escala de tempo que a 0.31.0 pôs no agendador (contrato 202); use a mesma escala nos passos do `aoVivo` e meça os 2 s no relógio de parede.
- Agentes prontos e a troca dos exemplos confirmados pelo dono (decisão 1 do plan).
- **K**: leia o `expectedShots` da ponta (`SCREENS.length * THEMES.length + K`). Na `d683e82` era `+ 272`; a 0.31.0 somou os prints do ritmo do WhatsApp. Use o da ponta e diga no relatório.
- Leia: `src/main/smoke.ts` (`SCREENS`, `THEMES`, `SmokeContext` com `atendimento`, `automations` e o `prontos` do 216, um grupo com passos nomeados como molde, os grupos do atendimento dos contratos 144 e 193 e o do ritmo da 0.31.0, `lockChecks` e a lista dos recusados, o fecho com `expectedShots` e a lista dos grupos não executados), `src/main/smoke-fixtures.ts`, `test/fixtures/fake-acp-agent.mjs` (`assistantAnswer`, as regras do `atendimento-agente-criar`), `test/fixtures/fake-claude.mjs`.

## Superfície

### Modelos falsos
- `fake-acp-agent.mjs`, no `assistantAnswer`, duas regras novas antes das outras e só para estes textos: (a) "crie um agente para responder as dúvidas de vendas da loja no WhatsApp" → a frase do quadro 06 ("Montei o agente de vendas. Sugeri a onça como personagem; dá para trocar no cartão antes de criar.") e o bloco `atendimento-agente-criar` com nome "Jaci Smoke", as regras, o tom e o nunca do quadro 06, `"modelo": "sonnet"` e `"personagem": "vendas"`; (b) "crie um agente de atendimento com um bicho que não existe" → o mesmo bloco com nome "Atendente Smoke" e `"personagem": "dragao"`. As regras de hoje continuam respondendo igual.
- `fake-claude.mjs`: só se o atendimento do smoke passar por ele; nenhuma regra existente muda.

### Checks (`personagemChecks`, grupo `personagem`, depois do último grupo do atendimento, numa janela própria que troca de tema no lugar)
Passos nomeados em `PERSONAGEM_CHECKS`, cada um com `detail` só de números e booleanos:
1. `boot` (R14, "pasta que já existia"): o `agentes-prontos.json` do `userData` existe com `instalacao: 'existente'` e `faixaAberta: false`; nenhum agente chamado Beto, Bia, Tuca, Capi, Jaci ou Gui nos stores; as abas Agentes e Atendimento sem `data-agentes-prontos-faixa`.
2. `formAtendimento` (R2, R3, quadro 03): Automações › Atendimento › Novo agente → `data-personagem-opcao="atendente"` marcado; escolher a onça pelo teclado (foco na grade, setas até `vendas`, Espaço) → Nome "Jaci" e Tom "Confiante e cordial, conduz a conversa até o próximo passo."; print `agentes-personagem-form-atendimento-light`; trocar o nome para "Jaci Loja", salvar → o cartão com `data-agent-avatar="vendas"` em 64 e "Parado" · "nenhuma conversa".
3. `aoVivo` (R5, R6, R7, verificação): ligar a "Jaci Loja" na conversa falsa da Ana pelo painel (rascunho) → em até 2 s o cartão diz "Ligado" · "atendendo 1 conversa", pose `padrao`; mandar uma mensagem recebida falsa (`ctx.whatsapp.fake('incoming', …)`) → em até 2 s `data-agent-pose="trabalhando"` e "Respondendo"; ao terminar volta a "Ligado"; pausar a conversa até daqui a 30 min (o mesmo caminho do check do contrato 144) → "Pausado até HH:MM" e pose `pausado`; tirar a pausa (`ctx.atendimento.clearPause`) e forçar uma passagem (mensagem com mídia, que passa sem chamar o modelo) → "Passou para você", pose `chamando` e "1 passada"; prints `agentes-personagem-estados-light` (com os estados na tela) e `agentes-personagem-atendimento-light` (quadro 02). O `detail` traz os milissegundos entre cada fato e a troca (todos ≤ 2000).
4. `whatsapp` (R8, R6, quadro 05): na tela do WhatsApp, a conversa da Ana → `[data-atendimento-chip] [data-agent-avatar="vendas"]` e `[data-atendimento-badge] [data-agent-avatar="vendas"]` com `data-agent-pose="rosto"` mesmo no estado "passou para você"; painel aberto → o avatar de 24 ao lado do `select` do agente; o rodapé das bolhas sem `<img>`; print `agentes-personagem-whatsapp-light`.
5. `formAutomacoes` (R2, R3, R4, quadro 04): Automações › Agentes › Novo agente → `geral` marcado; escolher a coruja → Nome "Cora" e Jeito "Atenta e ponderada, mostra os números antes da opinião." com "55/500"; clicar "Formal" → o texto do atalho; voltar ao jeito da Cora; "Ícone e cor" fechado; print `agentes-personagem-form-automacoes-light`; salvar como "Cora Smoke" e "Pedir agora" a ela com o ACP falso → o sistema recebido pelo falso contém `<jeito_do_agente>` (`detail`: `jeito=true`).
6. `antigo` (R2): o agente de exemplo "Minhas tarefas" (sem personagem) aparece com `data-agent-badge="green"` e nenhum `<img>` no cartão.
7. `agentes` (R5, R6, R7, R10, quadros 01 e 08): a aba Agentes com um trabalhando (um agendamento longo do falso), um chamando (uma execução com erro do falso) e um pausado → print `agentes-personagem-agentes-light`; tema escuro no lugar → print `agentes-personagem-agentes-dark`, cada `[data-agent-avatar] img` com `naturalWidth > 0` e a moldura com `border-radius` de 6 px (`getComputedStyle`); volta ao claro.
8. `execucoes` (R8, quadro 07): aba Execuções com o `data-agent-avatar` de 20 na coluna Agente e o selo de 20 do agente antigo → print `agentes-personagem-execucoes-light`; aba Agendamentos idem → print `agentes-personagem-agendamentos-light`.
9. `assistente` (R9, quadro 06): no Assistente, "crie um agente para responder as dúvidas de vendas da loja no WhatsApp" → o cartão com "Onça · Vendas" e "Sugerido pelo Assistente"; "Trocar" abre a grade de 18 → print `agentes-personagem-assistente-light`; escolher o sagui, "Criar agente" → o agente "Jaci Smoke" tem `character: 'suporte'` e o tom do cartão; "crie um agente de atendimento com um bicho que não existe" → o cartão com a capivara e sem "Sugerido pelo Assistente"; criar → `character: 'atendente'`.
10. `imagens` (N1, N5): em todas as telas deste grupo, todo `[data-agent-avatar] img` tem `src` na origem do app (começa com `ctx.appOrigin`) e `naturalWidth` 192 (64, 56, 40) ou 72 (20, 24); `performance.getEntriesByType('resource')` sem nenhum pedido de imagem fora da origem; nenhuma violação de CSP nova.
11. `galeria` (R13, R15, R16, quadros 10 e 11): "Agentes prontos" na aba Agentes → 15 cartões, a nota da Tuca "Precisa da fonte Internet ligada." e as três notas dos sensíveis → print `agentes-personagem-prontos-agentes-light`; "Adicionar" na Cora → agente novo com `fromTemplate: 'analise'`, `character: 'analise'`, o jeito, nenhum agendamento novo, e o cartão com "Já adicionado"; "Adicionar" de novo → "Cora 2"; a Graça criada pela galeria tem "não dá diagnóstico" nas instruções; aba Atendimento › "Agentes prontos" → 3 cartões com "Tom" → print `agentes-personagem-prontos-atendimento-light`; "Adicionar" no Gui → agente de atendimento com `fromTemplate: 'suporte'`, `bindings` e `riskAcceptedAt` iguais aos de antes.
12. `instalacaoNova` (R14, R15, N8, quadro 12), por último: (a) pura: `semearAgentesProntos` com stores novos em `userData/smoke-instalacao-nova/` → 3 + 3, os nomes e nenhum agendamento; apagar o Beto e chamar de novo → não volta; (b) na tela: apagar pelos canais os agendamentos e agentes criados até aqui (o agente usado por um agendamento sai depois do agendamento), chamar `ctx.prontos.simularInstalacaoNova()` → a aba Agentes mostra exatamente Beto, Bia e Tuca com "Parado" · "sem agendamento" e "Ainda não rodou", a Tuca com "Internet desligada", e a faixa "Estes três já vieram prontos. Veja os outros em Agentes prontos." → print `agentes-personagem-instalacao-nova-light`; a aba Atendimento mostra Capi, Jaci e Gui com "Parado" · "nenhuma conversa"; a aba Atendimento também mostra a faixa; o `X` na aba Agentes → some nas duas abas, e `scribe:agentes-prontos-estado` diz `faixaAberta: false`; reabrir as duas abas → não volta (decisão 11).
13. `semEstilo`: em cada tela fotografada, `document.querySelectorAll('[data-agent-card] [style], [data-seletor-personagem] [style], [data-agente-pronto] [style], [data-agentes-prontos-faixa] [style]').length === 0`.

O bloqueio prova-se pelo `lockChecks`, que chama todo canal `'refused'`: confira no relatório que a contagem subiu 3 (`scribe:agents-live`, `scribe:agentes-prontos-estado`, `scribe:agentes-prontos-faixa-fechar`).

### Prints e contagem
Os 13 do D18. `expectedShots = SCREENS.length * THEMES.length + K + 13`, com a linha "Contrato 217: +13 (agentes com personagem: Agentes claro e escuro, Atendimento e os estados, os dois formulários, WhatsApp, Assistente, Execuções, Agendamentos, as duas galerias e a instalação nova)" no comentário acima dele; `PERSONAGEM_CHECKS` entra na lista dos grupos conferidos no fecho ("personagem <passo>: não executado").

## Critérios de aceite
- **CA1** (verificação, R2, R3, R5 a R7): `boot`, `formAtendimento` e `aoVivo` verdes; nenhuma troca de estado acima de 2000 ms.
- **CA2** (R8, N3): `whatsapp` e `execucoes` verdes.
- **CA3** (R4): `formAutomacoes` verde.
- **CA4** (R2, R10): `antigo` e `agentes` verdes, com a moldura de raio 6 no escuro.
- **CA5** (R9): `assistente` verde, com o id inexistente virando a capivara.
- **CA6** (N1, N5): `imagens` verde.
- **CA7** (R13, R15, R16): `galeria` verde.
- **CA8** (R14, N8): `instalacaoNova` e `boot` verdes (as duas pontas: nova e existente).
- **CA9** (D18): `semEstilo` verde; os 13 PNGs novos existem com ≥ 1120×740 e mais de 50 cores distintas; `expectedShots` confere com `+ K + 13`; nenhum `detail` novo traz nome de conversa, texto de mensagem ou instrução de agente.

## Invariantes
- Os checks e prints existentes continuam iguais (só a soma do `expectedShots` muda); nenhum check existente é enfraquecido para passar.
- Os modelos falsos respondem igual às perguntas de hoje.
- O ritmo da 0.31.0 continua igual: atraso em segundos, `ritmo` padrão ou próprio, resposta em partes, limites, silêncio e a passagem com `motivo`; os motivos do histórico (`motivo` e `ATENDIMENTO_MOTIVO_DETALHE`) e a ação `'resumed'` aparecem como hoje; o botão "Retomar agora", o canal `scribe:atendimento-resume` e `resume(chatId)` não mudam. Os testes da 0.31.0 e do 219 continuam verdes sem mudar asserção.
- Os checks do ritmo (contrato 208) e do "Retomar agora" (219) não mudam e rodam antes deste grupo.

## Fora de escopo
- Corrigir o app (devolver à coordenadora); guia, README, `docs/telas` e a auditoria dos prints (218).

## Gates
- `cd ~/Documents/GitHub/meeting-scribe-personagem-217 && SMOKE_NO_SANDBOX=1 caffeinate -dimsu pnpm gates` (tela acesa e desbloqueada; smoke instável fora deste grupo: rode de novo e diga no relatório).
- Conferência por arquivo: `apps/desktop/out/smoke/report.json` existe e é novo; `ls apps/desktop/out/smoke/*.png | wc -l` = a vigente na main no início da wave + 13; `grep -c '"ok": false' apps/desktop/out/smoke/report.json` = 0.
- Nenhum teste vitest novo; o smoke é o teste deste contrato.

## Relatório final
Arquivos alterados; K lido e a contagem final; os milissegundos medidos no `aoVivo`; o que o passo 12 precisou apagar; resultado dos gates. Não commitar.
