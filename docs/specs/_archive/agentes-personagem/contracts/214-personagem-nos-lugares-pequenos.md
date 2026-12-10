# Contrato 214: Personagem nos lugares pequenos: selo e etiqueta do WhatsApp, painel de atendimento, cartão "Atendimento da conversa" do Assistente, Execuções e Agendamentos

Feature `agentes-personagem` · Wave 3 · Depende de: 209, 210 · Spec `../spec.md` (R6 em 20 e 24 px, R8, R10, R11; N3) · Plan `../plan.md` (D4) · Mockups `../mockups/png/05-whatsapp`, `07-execucoes-agendamentos`, `09-folha-de-estados` (`.png`). **Mockups aprovados.** **Você não commita.** Worktree `~/Documents/GitHub/meeting-scribe-personagem-214` (branch `personagem-214`). Roda em paralelo com o 212 e o 213: você **não** edita `AgentsTab.tsx`, `AtendimentoTab.tsx`, `AgentForm.tsx`, `AtendimentoAgentForm.tsx`, `ActionCards.tsx`, `src/main/**` nem `src/shared/**`.

Constituição: `CLAUDE.md` do usuário e o do projeto, e `docs/specs/desktop-shell/design.md`. Prevalecem sobre este contrato.

## Pré-condições
- 209 e 210 mesclados (`AgentAvatar`, `character` nos dois tipos).
- **Main com a 0.31.0** (`whatsapp-ritmo`, contratos 202 a 208) e a 0.30.0 (contrato 219, "Retomar agora"). Leia a seção de waves de `docs/specs/_archive/whatsapp-ritmo/plan.md` e confira com `git log --oneline -15 -- <arquivos da Superfície>` o que elas mudaram; diga no relatório.
- A 0.31.0 refez o painel ("Usar o ritmo padrão", segundos, a caixa do risco) e a 0.30.0 pôs o "Retomar agora" no aviso de pausa: o avatar entra só no campo "Agente", sem mexer nesses blocos.
- Antes de começar: `grep -n "data-atendimento-badge\|data-atendimento-chip\|data-run-\|data-task-\|atendimento-panel" src/main/smoke.ts` e relate; os atributos e os `title` de hoje ficam.
- Leia: `features/atendimento/AtendimentoBadge.tsx` (`useAtendimentoBadge`, `AtendimentoBadge`, `AtendimentoChip`, `toneClass`, `KIND_ICONS`), `features/atendimento/AtendimentoPanel.tsx` (o campo "Agente" com o `Select`), `features/schedules/RunsTab.tsx` (a coluna "Agente", `run.agentName`), `features/schedules/SchedulesTab.tsx` (`TaskRow`, `agentName`), `features/chat/AtendimentoCards.tsx` (onde aparece o nome do agente no cartão "Atendimento da conversa": o hoje e o depois), `features/agents/automationsStore.ts` (`agents`), `features/atendimento/atendimentoStore.ts` (`state.agents`).

## Superfície

### `features/atendimento/AtendimentoBadge.tsx`
- `useAtendimentoBadge` passa a devolver também `character: CharacterId | null` (o do agente; agente excluído → `null`).
- `AtendimentoBadge` (cabeçalho da conversa): com personagem, `AgentAvatar` de 20 (`decorative`) no lugar do ícone do estado, seguido de "<agente> · <estado>" como hoje (quadro 05). Sem personagem: como hoje.
- `AtendimentoChip` (lista de conversas): com personagem, `AgentAvatar` de 20 à esquerda da etiqueta e, dentro dela, "<agente> · <estado>" visíveis (quadro 05); sem personagem, como hoje (ícone e nome, o estado só para leitor de tela).
- Em 20 px é sempre o rosto da pose padrão (R6), qualquer que seja o estado; o estado está no texto.

### `features/atendimento/AtendimentoPanel.tsx`
No campo "Agente", `AgentAvatar` de 24 do agente escolhido à esquerda do `Select` (quadro 05), trocando junto com a escolha; sem personagem, o quadrado de hoje com `Bot`. O `Select` e o resto do painel não mudam.

### `features/chat/AtendimentoCards.tsx`
No `AtendimentoConversaCard`, as linhas `HojeDepoisLinha` "Hoje" e "Depois" (o texto vem de `hojeDepoisTexto`, com o nome do agente dentro) ganham `AgentAvatar` de 20 (`decorative`) antes do valor: o agente de `action.hoje` na linha "Hoje" e o agente que fica depois do clique na linha "Depois". O personagem vem de `useAtendimento` pelo id do agente; sem atendimento hoje, agente não encontrado ou sem personagem, nada antes do texto. `hojeDepoisTexto` não muda.

### `features/schedules/RunsTab.tsx` e `features/schedules/SchedulesTab.tsx`
Na coluna "Agente", `AgentAvatar` de 20 (`decorative`) antes do nome (quadro 07), pelo `agentId` (execução) ou `task.agentId` (agendamento), achado em `useAutomations` `agents`; sem personagem, o selo de hoje em 20 (ícone e cor); agente excluído ou sem `agentId` (lembrete): nada antes do nome, como hoje.

## Critérios de aceite
- **CA1** (R6, R8) `test/renderer/agentes-lugares-pequenos.test.tsx` (`renderToStaticMarkup`, stores semeados): conversa com atendimento ligado do agente `character: 'atendente'`, estado "atendendo" → `AtendimentoBadge` tem `data-atendimento-badge`, `data-agent-avatar="atendente"`, `data-agent-pose="rosto"`, `src` terminando em `rosto.webp`, "Capi" e "· atendendo"; com o runtime em `handedOffAt` (estado "passou para você") a imagem continua `rosto.webp`. Desvio autorizado do quadro 05 (decisão 6): com o atendimento pausado, a etiqueta da lista também usa `rosto.webp` (`data-agent-pose="rosto"`), nunca `pausado.webp`.
- **CA2** (R8) `test/renderer/agentes-lugares-pequenos.test.tsx`: `AtendimentoChip` do mesmo agente → `data-atendimento-chip`, o avatar de 20 e o texto visível "Capi · atendendo" (quadro 05); um agente sem `character` → o HTML do chip é idêntico ao de antes deste contrato (o teste guarda o HTML de hoje para esse caso).
- **CA3** (R8) `test/renderer/agentes-lugares-pequenos.test.tsx`: `AtendimentoPanel` com o agente "Capi" (`atendente`) escolhido → um `data-agent-avatar="atendente"` de 24 (classe `size-6`) antes do `select`; trocar para um agente sem personagem → o quadrado com `Bot`.
- **CA4** (R8) `test/renderer/agentes-lugares-pequenos.test.tsx`: `RunsTab` com três execuções (agente com `reunioes`, agente com `triagem`, agente antigo `list-checks`/`green`) → dois `data-agent-avatar` de 20 e um `data-agent-badge="green"` de 20, cada um antes do nome, na coluna "Agente" (quadro 07); execução de agente excluído → só o nome. `SchedulesTab` idem na coluna "Agente".
- **CA5** (R8) `test/renderer/agentes-lugares-pequenos.test.tsx`: o cartão "Atendimento da conversa" (`atendimento-conversa`, ação `trocar-agente`) mostra o avatar de 20 do agente de hoje na linha "Hoje" e o do agente novo na linha "Depois"; com `acao: 'pausar'` os dois são o mesmo agente; sem atendimento hoje (`ligar`), a linha "Hoje" não tem avatar; `test/renderer/chat-atendimento-conversa.test.tsx` verde sem mudar asserção.
- **CA6** (R10, R11, design): todo `<img>` dos CA tem `alt=""` com `aria-hidden="true"` (o nome está escrito ao lado) e moldura com `--radius-control`; nenhum HTML tem `style=`; `test/renderer/atendimento-status.test.ts` verde sem mudar.

## Invariantes
- O histórico do atendimento e o rodapé da bolha da mensagem ("Capi · 11:44") ficam como hoje (R8).
- Nada muda no que vai para o WhatsApp: nenhum texto enviado, nome de contato ou presença depende do personagem (N3).
- Os atributos e `title` lidos pelo smoke (`data-atendimento-badge`, `data-atendimento-chip`, os da tabela de execuções e de agendamentos) ficam.
- Notificação do macOS não muda (fora de escopo 5 da spec).
- O ritmo da 0.31.0 continua igual: atraso em segundos, `ritmo` padrão ou próprio, resposta em partes, limites, silêncio e a passagem com `motivo`; os motivos do histórico (`motivo` e `ATENDIMENTO_MOTIVO_DETALHE`) e a ação `'resumed'` aparecem como hoje; o botão "Retomar agora", o canal `scribe:atendimento-resume` e `resume(chatId)` não mudam. Os testes da 0.31.0 e do 219 continuam verdes sem mudar asserção.
- O cartão "Atendimento da conversa" mantém a linha do ritmo e o "Mudar o ritmo" da 0.31.0 (contrato 207); o avatar só entra antes do texto das linhas Hoje e Depois.

## Fora de escopo
- Os cartões das listas (212); o cartão "Criar agente de atendimento" e o da triagem (215, em `ActionCards.tsx`).

## Gates
- `cd ~/Documents/GitHub/meeting-scribe-personagem-214 && SMOKE_NO_SANDBOX=1 caffeinate -dimsu pnpm gates`
- Testes exigidos: `test/renderer/agentes-lugares-pequenos.test.tsx` (novo: CA1 a CA6).
- Conferência do smoke por arquivo (plan, "Gates"): `report.json` novo, PNGs = a vigente na main + 0, zero `"ok": false`.

## Relatório final
Arquivos alterados; o que a 0.31.0 mudou no painel e como você encaixou o avatar; o que o `grep` do smoke achou; resultado dos gates com as contagens do smoke. Não commitar.

## Adendo 1

Da coordenadora (10/12/2026). O contrato foi escrito antes da versão 0.31.0, que mexeu em três arquivos da sua superfície. O que vale hoje, e você confirma no código antes de usar:
- A1. `features/atendimento/AtendimentoPanel.tsx` ganhou na 0.31.0 a escolha entre ritmo padrão e ritmo próprio, a caixa de risco com as linhas do que o agente faz e o link "Mudar o ritmo padrão". `features/chat/AtendimentoCards.tsx` ganhou a linha do ritmo (`data-atendimento-card-ritmo`), o link "Mudar o ritmo" e as cinco linhas do risco. Nada disso muda: você só acrescenta o personagem onde o contrato manda, sem reordenar nem remover elementos nem `data-*` desses dois arquivos.
- A2. Marca do agente nos balões do WhatsApp: desde a 0.31.0 uma resposta dividida em mensagens curtas tem a marca "<agente> · HH:MM" em TODAS as partes (o mapa `agentMessageIds` em `features/atendimento/status.ts` aceita as ações `sent`, `draft-sent` e `sent-part`). Se o contrato põe o personagem junto dessa marca ou da etiqueta da conversa, ele tem de aparecer em todas as partes, e o texto "<agente> · HH:MM" não muda (o smoke confere esse texto com a expressão `^Vendas da loja · H:MM$`: um elemento novo DENTRO do mesmo nó de texto quebraria o check; ponha a imagem como irmã, com `alt` vazio se o nome já está escrito ao lado, e confira que `textContent` do nó que o smoke lê continua igual).
- A3. Agente sem `character` (todos os de hoje): a tela fica exatamente como na 0.31.0 ou com o substituto que o contrato definir; diga no relatório qual dos dois e prove com teste. Agente excluído cujo id ainda aparece em Execuções ou em balões antigos: nada quebra, sem imagem quebrada.
- A4. Imagens de 20 e 24 px: use o `AgentAvatar` do 209 nos tamanhos que ele já tem; não crie outro componente de imagem nem outro caminho para as artes. `key={character}` onde o personagem pode mudar com o elemento montado.
- A5. Smoke: neste contrato você NÃO edita `src/main/smoke.ts`. Os lugares que você toca são lidos por vários checks (lista de conversas do WhatsApp com a etiqueta do agente, painel do atendimento, cartões do Assistente `data-atendimento-card-*`, abas Execuções e Agendamentos das Automações). Antes de mudar cada arquivo, procure no smoke o que ele lê ali e leia os trechos: preserve cada `data-*`, cada texto exato e cada contagem de filhos que o smoke usa. Liste no relatório o que o smoke lê em cada um dos cinco lugares e confirme, item por item, que continua lá. Se for impossível cumprir o mockup sem quebrar um check, PARE e relate em vez de escolher sozinho.
- A6. Privacidade: nenhuma informação nova aparece nesses lugares além da imagem e do nome do personagem/agente que o contrato manda.
