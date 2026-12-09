# Contrato 194: Fechamento: guia do app, README, `docs/telas`, auditoria dos prints e notas da 0.29.0

Feature `assistente-atendimento-auto` · Wave 4 · Depende de: 193 · Spec `../spec.md` ("Telas de impacto no usuário", R11, R13) · Plan `../plan.md` (D20) · **Você não commita.** Worktree próprio, criado da ponta que já tem o 193 commitado. Só documentação, salvo o caso previsto em CA5.

Constituição: `CLAUDE.md` do usuário e do projeto, e `docs/specs/desktop-shell/design.md`. Prevalecem sobre este contrato.

## Pré-condições
- 193 aceito e commitado; um `pnpm gates` verde na ponta, com a pasta de saída do smoke (os PNGs) à mão.
- Mockups `../mockups/png/01` a `07` aprovados (os nomes estão no plan).

## Superfície
- `apps/desktop/resources/assistente/guia-do-app.md`.
- `README.md` (raiz).
- `docs/telas/**` (no padrão que a pasta já usa; `docs/telas/README.md` diz como).
- `docs/specs/assistente-atendimento-auto/auditoria-prints.md` e `docs/specs/assistente-atendimento-auto/notas-release.md` (novos).
- `apps/desktop/src/main/smoke.ts`: só se a auditoria achar um print que não mostra o que o check diz (CA5).

## Critérios de aceite
- **CA1** (Telas de impacto, R13): o guia, na seção do Assistente, lista os dois cartões: "Criar agente de atendimento" (cria o agente e, com a conversa marcada, liga o atendimento no modo escolhido no cartão) e "Atendimento da conversa" (liga, troca o agente ou o modo, pausa até uma hora ou desliga, com um agente que já existe; mostra o hoje e o depois); diz que nada é gravado sem o clique; que "Responder sozinho" só vale com a caixa "Entendo o risco e quero que ele envie sozinho" marcada pela pessoa no próprio cartão, a cada vez; que pausar e desligar não pedem; que o Assistente só propõe quando a pessoa pede, nunca por algo lido numa mensagem; e que ele sabe quais agentes e conversas atendidas existem (não as regras). Sai do guia qualquer frase dizendo que "Responder sozinho" só se liga pelo painel. As seções do WhatsApp e das Automações dizem que o atendimento também se liga pelo Assistente. Marcadores `<!-- tela: … -->` intactos; `test/assistant.test.ts` verde.
- **CA2**: o README, nas seções do Assistente e do atendimento no WhatsApp, descreve os dois cartões e a regra do aceite por cartão, sem prometer o que o app não faz (grupos, mudar atraso pelo cartão).
- **CA3**: `docs/telas` ganha as telas novas do Assistente (os dois cartões nos estados dos 7 prints do grupo `assistenteAtendimento`) e a opção "Ler imagens e áudios desta pessoa" do painel (do contrato 152, que entrou pelo 191), com os PNGs do smoke, no formato das outras telas.
- **CA4**: `auditoria-prints.md` com uma linha por print do grupo (`assistente-atendimento-cartao-light`, `-sozinho-risco-light`, `-sozinho-aceito-light`, `-sozinho-risco-dark`, `-conversa-ligar-light`, `-conversa-sozinho-light`, `-conversa-desligar-light`, e `-criado-light` do 154): o mockup correspondente, o que confere, o que diverge e a severidade (quebrado / fora do padrão / sugestão), conferindo `design.md` (cores por variável, sem sombra, raio até 6, densidade, texto pt-BR com só a primeira maiúscula, nada cortado no meio da linha).
- **CA5**: divergência **quebrada** que seja só do roteiro do smoke (o print tirado antes da hora, o cartão fora da tela) é corrigida em `smoke.ts` sem mexer em check nenhum e o print refeito; divergência de tela (componente) **não** é corrigida aqui: vai para a seção "Pendências" da auditoria para um contrato próprio (195 em diante).
- **CA6**: `notas-release.md` da 0.29.0, em pt-BR e para quem usa: o cartão de criar agente na main (com Modo, aviso de risco, Apresenta-se e os padrões), o cartão "Atendimento da conversa", o atendimento lendo áudio e imagem (contrato 152), e o que continua só no painel (atraso, horário, limites). Sem termos que `design.md` proíbe na interface ("backend", "IPC", "stub", "fase").

## Invariantes
- Nenhum código fora de `smoke.ts` (e este só no caso do CA5). Nenhum check removido ou afrouxado.
- Nada em `~/Documents/LAP/Entregas/` nem no cofre: isso é da coordenadora.

## Fora de escopo desta tarefa
- Corrigir defeito de tela achado na auditoria (contrato próprio); publicar a versão (`release.sh` é da coordenadora); teste navegado (sessão nova, depois da versão).

## Gates
- `cd <worktree> && SMOKE_NO_SANDBOX=1 caffeinate -dimsu pnpm gates` (tela desbloqueada).
- Nenhum teste novo; `test/assistant.test.ts` verde com o guia novo.

## Relatório final
Arquivos alterados; resultado dos gates com contagens; a tabela da auditoria resumida (quantos prints conferem, quantos divergem e quais pendências viraram contrato); se `smoke.ts` mudou, o quê e por quê. Não commitar.
