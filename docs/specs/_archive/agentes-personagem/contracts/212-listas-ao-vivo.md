# Contrato 212: Listas de agentes em cartões ao vivo, com personagem, estado, última atividade e números do dia (Agentes e Atendimento)

Feature `agentes-personagem` · Wave 3 · Depende de: 209, 210, 211 · Spec `../spec.md` (R5, R6, R7, R10, R11, R15) · Plan `../plan.md` (D4, D5, D6) · Mockups `../mockups/png/01-agentes`, `02-atendimento`, `08-agentes-escuro`, `09-folha-de-estados`, `12-instalacao-nova` (`.png`; textos em `../mockups/AgentesPersonagem.html`). **Mockups aprovados.** **Você não commita.** Worktree `~/Documents/GitHub/meeting-scribe-personagem-212` (branch `personagem-212`). Roda em paralelo com o 213 e o 214: você **não** edita `AgentForm.tsx`, `AtendimentoAgentForm.tsx`, `SeletorPersonagem.tsx`, `AtendimentoBadge.tsx`, `AtendimentoPanel.tsx`, `RunsTab.tsx`, `SchedulesTab.tsx`, `features/chat/**`, `src/main/**` nem `src/shared/**`.

Constituição: `CLAUDE.md` do usuário e o do projeto, e `docs/specs/desktop-shell/design.md`. Prevalecem sobre este contrato.

## Pré-condições
- 209, 210 e 211 mesclados: `AgentAvatar`, `personagens.ts`, os campos `character`/`fromTemplate`/`tone`, `src/shared/agentes-ao-vivo.ts`, o canal `scribe:agents-live` e o evento `scribe:agents-live-changed`.
- **Main com a 0.31.0** (`whatsapp-ritmo`, contratos 202 a 208) e a 0.30.0 (contrato 219, "Retomar agora"). Leia a seção de waves de `docs/specs/_archive/whatsapp-ritmo/plan.md` e confira com `git log --oneline -15 -- <arquivos da Superfície>` o que elas mudaram; diga no relatório.
- Antes de começar: `grep -n "data-agent-card\|data-agent-name\|data-agent-tasks\|data-agent-web-badge\|data-atendimento-agent\|data-agents-empty\|data-atendimento-empty\|Nenhum agendamento" src/main/smoke.ts` e diga no relatório o que achou. Se um check depende de texto ou atributo que este contrato tira, pare e relate (plan, "Waves").
- Leia: `features/agents/AgentsTab.tsx` (`AgentCard`, `toInput`, os `data-*`), `features/atendimento/AtendimentoTab.tsx` (`AgentCard`, `toInput`, `firstLine`), `features/atendimento/format.ts` (`agentUsage`, `ATENDIMENTO_MODEL_LABELS`), `features/agents/automationsStore.ts` (como assina eventos), `features/atendimento/atendimentoStore.ts`, `features/atendimento/AtendimentoBadge.tsx` (`useAtendimentoTicker`, o relógio de 30 s como molde), `features/whatsapp/whatsappStore.ts` (`chats`), `design/Note.tsx`, `features/chat/ChatMessages.tsx` (`QUIET_BUTTON`).

## Superfície

### `features/agents/aoVivoStore.ts` (novo)
- `useAoVivo` (zustand): `{ fatos: AgentesAoVivo | null; agora: number; carregar(): Promise<void> }`. `carregar` chama `scribe:agents-live` (recusado bloqueado: fica `null`). No módulo, `window.__scribeApi.on('scribe:agents-live-changed', (fatos) => set({ fatos }))`.
- `useAoVivoTicker()`: relógio de 30 s (`agora`), só enquanto quem chama está montado (molde do `useAtendimentoTicker`).
- `useVisaoAutomacao(agentId)` e `useVisaoAtendimento(agentId)`: chamam `visaoAutomacao`/`visaoAtendimento` com `agora` e o fuso do Mac (`Intl.DateTimeFormat().resolvedOptions().timeZone`); o nome da conversa vem de `useWhatsApp` (`chats`), sem nome o número antes do `@`. Sem fatos, `null`.

### `features/agents/CartaoAgente.tsx` (novo)
`CartaoAgente({ avatar, nome, linha, visao, meta, acoes, dataAttrs })`, o cartão dos quadros 01 e 02, nos dois temas:
- Topo: `AgentAvatar` de 64 (pose = `visao.pose`) à esquerda; à direita o nome 15/600 `--title` (uma linha), a linha do papel em 13 `--text-muted` (uma linha com reticências), a linha do estado (`data-agente-estado={visao.estado}`: quadrado de 8 e o rótulo 13/600 nas cores do D5, depois `· detalhe` em `--text-muted` quando há) e a última atividade em 12 `--text-faint`. "Ver em Execuções" no fim de "Falhou …" é um link que abre a aba Execuções (o mesmo `onTab` da tela) com `data-action="agente-ver-execucoes"`.
- Fio `--line`, a linha "Hoje" (`data-agente-hoje`): "Hoje" 12/600 e os números 13/600 `--title` tabulares com o texto 13 `--text-muted`; lista vazia → "nada ainda" em `--text-faint`.
- A linha de meta (12 `--text-faint`, itens separados por "·") e as ações de hoje (Editar, Duplicar, Excluir) no mesmo lugar.
- Sem `visao` (fatos ainda não chegaram): a linha do estado e a de "Hoje" não aparecem; nada pisca.

### `features/agents/AgentsTab.tsx`
- `AgentCard` passa a usar `CartaoAgente` com `AgentAvatar` (`character` do agente; fallback `{ kind: 'automacoes', icon, color }`), a descrição como linha do papel e `useVisaoAutomacao(agent.id)`. Monta `useAoVivoTicker()` e chama `carregar()` ao montar.
- Meta: modelo · período (`SCOPE_LABELS`) · agendamentos (`data-agent-tasks`; com zero, o item **não** aparece, quadro 12) · "Internet" quando `web` (`data-agent-web-badge`) · "Internet desligada" quando `fromTemplate === 'pesquisa'` e `web === false` (`data-agent-web-off`).
- Mantém `data-agent-card`, `data-agent-name`, `data-agents-empty` e os `data-action` de hoje.

### `features/atendimento/AtendimentoTab.tsx`
- `AgentCard` passa a usar `CartaoAgente` com `AgentAvatar` (fallback `{ kind: 'atendimento' }`), a primeira linha das regras como linha do papel (como hoje) e `useVisaoAtendimento(agent.id)`. Meta: modelo · "N conversa(s)" (`data-atendimento-agent-usage`, o `agentUsage` de hoje) · o modo quando todas as conversas ligadas têm o mesmo ("Responder sozinho" ou "Rascunho").
- `toInput` passa a levar `character` e `fromTemplate` (hoje ele escolhe os campos um a um e perderia o personagem ao editar e ao duplicar).
- O histórico (`AtendimentoLog`) fica como hoje (R8).

## Critérios de aceite
- **CA1** (R5) `test/renderer/agentes-cartao.test.tsx` (`renderToStaticMarkup`, stores semeados por `setState`): um agente de Automações com `character: 'reunioes'` e fatos `rodandoDesde` 10:42 → o HTML tem `data-agent-card`, `data-agent-name="Resumo da semana"`, `data-agent-avatar="reunioes"`, `data-agent-pose="trabalhando"`, `data-agente-estado="trabalhando"`, os textos "Trabalhando", "· rodando agora" e "Começou às 10:42"; um de atendimento `character: 'vendas'` ligado com 2 conversas e última resposta há 3 min → "Ligado", "· atendendo 2 conversas", "Respondeu há 3 min". Desvio autorizado do quadro 02 (decisão 5): um de atendimento com `character: 'atendente'` respondendo uma de 4 conversas mostra o rótulo "Respondendo", "· atendendo 4 conversas" e "Respondendo Marina Alves agora", e o HTML **não** contém "Atendendo 4 conversas". Desvio autorizado do quadro 01 (decisão 7): última execução hoje às 08:00 → "Rodou às 08:00", nunca "Rodou hoje às".
- **CA2** (R15) `test/renderer/agentes-cartao.test.tsx`: agente sem agendamento → "Parado", "· sem agendamento", "Ainda não rodou", `data-agent-pose="pausado"` e **nenhum** `data-agent-tasks` no HTML; com `fromTemplate: 'pesquisa'` e `web: false` → "Internet desligada"; agente de atendimento sem conversa → "Parado", "· nenhuma conversa".
- **CA3** (R6, R11) `test/renderer/agentes-cartao.test.tsx`: as quatro poses do quadro 09 (padrão, trabalhando, pausado, chamando) aparecem em `data-agent-pose` conforme o estado; cada `<img>` tem `alt` com o bicho e a função ("Capivara, atendente, pausado"); o estado está sempre em texto ao lado. O conjunto `PoseAoVivo` de `agentes-ao-vivo.ts` é igual a `CHARACTER_POSES` (o teste compara as listas).
- **CA4** (R7) `test/renderer/agentes-cartao.test.tsx`: fatos com `hoje: { execucoes: 14, falhas: 1 }` → `data-agente-hoje` com "Hoje", "14", "execuções", "1", "falha"; zeros → "nada ainda"; atendimento `{ respostas: 12, passadas: 1 }` → "12", "respostas", "1", "passada".
- **CA5** (R5) `test/renderer/agentes-cartao.test.tsx` com `window.__scribeApi` falso: disparar `scribe:agents-live-changed` com fatos novos muda o estado do cartão no próximo render, sem chamar `scribe:agents-list` nem `scribe:atendimento-state`; com a última resposta 3 min 50 s antes de `agora`, o cartão diz "Respondeu há 3 min"; avançar o relógio do ticker 30 s faz dizer "Respondeu há 4 min", também sem IPC.
- **CA6** (R2) `test/renderer/agentes-cartao.test.tsx`: agente antigo sem `character` (`icon: 'list-checks'`, `color: 'green'`) → nenhum `<img>`, `data-agent-badge="green"` no lugar do avatar, o resto do cartão igual aos outros (quadro 01, "Minhas tarefas"); Editar e Duplicar de um agente de atendimento com `character: 'suporte'` mandam `character: 'suporte'` no pedido (o `toInput`).
- **CA7** (R10, design) o HTML dos CA1 a CA6 não contém `style=`; o tema escuro só troca tokens (nenhuma classe condicional de tema no cartão); o `check-shapes.sh` dos gates passa.

## Invariantes
- Os atributos lidos pelo smoke continuam nos mesmos elementos: `data-agent-card`, `data-agent-name`, `data-agent-tasks` (quando há agendamento), `data-agent-web-badge`, `data-agents-empty`, `data-atendimento-agent`, `data-atendimento-agent-name`, `data-atendimento-agent-usage`, `data-atendimento-empty`, e os `data-action` de Editar, Duplicar e Excluir.
- O histórico do atendimento e o formulário não mudam aqui.
- O ritmo da 0.31.0 continua igual: atraso em segundos, `ritmo` padrão ou próprio, resposta em partes, limites, silêncio e a passagem com `motivo`; os motivos do histórico (`motivo` e `ATENDIMENTO_MOTIVO_DETALHE`) e a ação `'resumed'` aparecem como hoje; o botão "Retomar agora", o canal `scribe:atendimento-resume` e `resume(chatId)` não mudam. Os testes da 0.31.0 e do 219 continuam verdes sem mudar asserção.
- Nada é gravado pela tela de lista; o estado é só lido (N6).

## Fora de escopo
- Botão "Agentes prontos", galeria e faixa (216); formulários (213); WhatsApp, painel, Execuções e Agendamentos (214).

## Gates
- `cd ~/Documents/GitHub/meeting-scribe-personagem-212 && SMOKE_NO_SANDBOX=1 caffeinate -dimsu pnpm gates`
- Testes exigidos: `test/renderer/agentes-cartao.test.tsx` (novo: CA1 a CA7).
- Conferência do smoke por arquivo (plan, "Gates"): `report.json` novo, PNGs = a vigente na main + 0, zero `"ok": false`. Smoke vermelho por causa dos cartões: pare e relate (pré-condição).

## Relatório final
Arquivos alterados; o que o `grep` do smoke achou; resultado dos gates com as contagens do smoke; divergências escolhidas contra os mockups, se houver. Não commitar.

## Adendo 1

Da coordenadora, 10/12/2026.

- A1. Use `key={character}` no `AgentAvatar` onde o personagem pode mudar com o cartão montado (sem isso a imagem antiga fica um instante depois da troca).
- A2. Relógio do cartão: os textos de estado saem das funções puras de `agentes-ao-vivo.ts` com um `agora`. O `aoVivoStore` tem de refazer os textos a cada 30 s (D6) mesmo sem evento do main, porque é isso que faz "Pausado até 15:30" virar "Ligado" quando a pausa vence e "há 2 min" virar "há 3 min". Um único intervalo para a tela inteira, criado quando a primeira lista monta e limpo quando a última desmonta; nenhum intervalo com a tela fechada. Prove com relógio falso.
- A3. Texto que lê mal: hoje, para uma conversa passada por limite ou silêncio, a visão do 211 junta "<conversa> <motivo>" e dá "Marina Alves Limite do dia atingido: passei a conversa para você". Confira o que o mockup 02 mostra para a linha de conversa passada. Você está autorizado a mexer SÓ na junção desse texto em `visaoAtendimento` (`src/shared/agentes-ao-vivo.ts`) e no teste dela: quando o motivo é de lista (`conversa-hora`, `geral-hora`, `dia`, `silencio`), a linha fica "<conversa> · <motivo curto>", com o motivo curto sem a parte ": passei a conversa para você" (ex.: "Marina Alves · Limite do dia atingido"); quando é o texto livre do modelo, mantenha como o mockup mostra. Se o mockup mostrar outra forma, vale o mockup; relate o que escolheu.
- A4. Preservar o personagem ao editar: em `AtendimentoTab.tsx`, a função que monta o pedido de salvar a partir de um agente existente (`toInput`, perto da linha 20) hoje leva só id, nome, instruções, tom, "nunca" e modelo; editar ou duplicar um agente de atendimento apagaria `character` e `fromTemplate`. Ela passa a levar os dois quando existem (ao duplicar, leve `character` e NÃO leve `fromTemplate`, a não ser que o plan diga outra coisa). Teste.
- A5. Privacidade: o cartão mostra só o que a visão devolve. Nada de texto de mensagem do WhatsApp ou de e-mail; nome de conversa só onde o mockup mostra.
- A6. Smoke: neste contrato você NÃO edita `src/main/smoke.ts`. O smoke existente tem checks que leem as abas Agentes e Atendimento das Automações (textos exatos de botões, `data-*`, contagens de linhas). Antes de mudar a estrutura da lista, faça `grep -n "agents-tab\|data-agent\|data-atendimento-agent\|AgentsTab\|automacoes" src/main/smoke.ts | head -60` e leia os trechos: preserve cada atributo `data-*`, cada texto de botão e cada papel (`role`) que o smoke procura. Liste no relatório o que o smoke lê nessas duas abas e confirme, item por item, que continua lá. Se for impossível cumprir o mockup sem quebrar um check, PARE e relate em vez de escolher sozinho.

## Adendo 2 (10/12/2026)

- B1. Falha na leitura limpa os fatos. O contrato diz que, se `scribe:agents-live` falhar ou for recusado, os fatos ficam `null` (cartão sem estado e sem "Hoje"). Hoje o `catch` mantém os fatos anteriores, e o relógio de 30 s continua refazendo texto em cima de dado velho (um "Trabalhando agora" que nunca sai). Faça como o contrato: na falha, fatos = `null`. Sem nova tentativa em laço; a próxima carga boa (aviso do main, inclusive o do desbloqueio, ou nova montagem) repõe. Teste do caminho de recusa: com fatos carregados, a leitura seguinte rejeita → o cartão renderiza sem estado e sem "Hoje", sem erro; a leitura seguinte boa repõe.
- B2. Duplicar um agente das Automações não leva `fromTemplate`. Em `AgentsTab.tsx`, a cópia hoje leva o agente inteiro; `fromTemplate` diz "este agente veio do modelo X" e é o que a galeria de agentes prontos (contrato 216) vai usar para marcar "Já adicionado": uma cópia não é o modelo. A cópia leva `character` e `tone` e NÃO leva `fromTemplate` (igual ao que já foi feito no atendimento). Editar continua preservando os três. Teste.
- B3. Foco visível em "Ver em Execuções". O botão/link precisa mostrar o foco de teclado pela regra global `:focus-visible` do `base.css` (confira que nenhuma classe zera o contorno, e que o elemento é focável e ativa com Enter e Espaço se for botão). A aparência em repouso continua a do mockup aprovado (texto fraco, sublinhado no hover).
- B4. "A cada mensagem" no rodapé do cartão. O mockup 01, aprovado pelo dono, mostra o gatilho no rodapé do agente que a triagem chama (o Tadeu), e a lista de meta do contrato esqueceu (erro do contrato). Acrescente esse item de meta SOMENTE se a informação já estiver disponível no renderer sem canal novo (nos fatos do 211, ou num store que a tela de Automações já carrega); texto e posição como no mockup 01. Se não estiver disponível sem IPC novo ou sem importar o que o teste de segurança proíbe, não implemente e registre a pendência. `data-agent-web-badge` continua com o texto exato "Internet".
