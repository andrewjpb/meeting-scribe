# Contrato 215: O Assistente propõe o personagem: campo `personagem` nos blocos, cartões com o personagem e a troca antes do clique

Feature `agentes-personagem` · Wave 4 · Depende de: 209, 210 · Spec `../spec.md` (R2, R9; N1, N2, N3) · Plan `../plan.md` (D11) · Mockup `../mockups/png/06-assistente.png` (aprovado; textos em `../mockups/AgentesPersonagem.html`). **Você não commita.** Worktree `~/Documents/GitHub/meeting-scribe-personagem-215` (branch `personagem-215`). Roda em paralelo com o 216: você **não** edita `src/shared/ipc.ts`, `src/main/index.ts`, `src/main/smoke.ts`, `src/main/agents/**`, `src/shared/agentes-prontos.ts`, `features/agents/**` nem `features/atendimento/**`.

Constituição: `CLAUDE.md` do usuário e o do projeto, e `docs/specs/desktop-shell/design.md`. Prevalecem sobre este contrato.

## Pré-condições
- 209, 210, 212, 213 e 214 mesclados (`AgentAvatar`, `CHARACTERS`, `CHARACTER_DEFAULT`, `character` nos tipos).
- **Main com a 0.31.0** (`whatsapp-ritmo`, contratos 202 a 208) e a 0.30.0 (contrato 219, "Retomar agora"). Leia a seção de waves de `docs/specs/_archive/whatsapp-ritmo/plan.md` e confira com `git log --oneline -15 -- <arquivos da Superfície>` o que elas mudaram; diga no relatório.
- Leia: `src/shared/assistant.ts` (`ChatActionAtendimentoCriar`, `ChatActionTriagemAgente`, `ChatActionAtendimentoRequest`, `ChatActionAtendimentoCampos`, `ChatActionTriagemRequest`, que hoje é `ChatActionRef`), `src/main/chat/actions.ts` (o esquema dos blocos `atendimento-agente-criar` (`.loose()`) e `triagem-agente`, `AtendimentoProposed`, a montagem do cartão de criar, o clique `scribe:chat-action-atendimento` e o de `scribe:chat-action-triagem` com `acao: 'criar'`, `semCampoDeAceite`), `src/main/chat/store.ts` (`chatActionSchema`, os objetos `triagem-agente` e `atendimento-agente-criar`), `src/main/claude-cli/chat.ts` (a frase "Tipos de bloco" e o exemplo do `atendimento-agente-criar`), `src/main/schedules/service.ts` (`criarTriagemDoModelo`, que o 210 fez nascer com `triagem`), `src/renderer/src/features/chat/ActionCards.tsx` (o cartão "Criar agente de atendimento" e o `TriagemAgenteCard`), `features/chat/atendimentoCard.ts`, `test/assistant-atendimento.test.ts`, `test/assistant-triagem.test.ts`.

## Superfície

### `src/shared/assistant.ts`
- `ChatActionAtendimentoCriar` e `ChatActionTriagemAgente` ganham `personagem?: CharacterId | null | undefined` e `personagemSugerido?: boolean | undefined` (comentário: cartão salvo antes lê sem os dois e vale o padrão do tipo).
- `ChatActionAtendimentoRequest` ganha `personagem?: CharacterId | null | undefined`.
- `ChatActionTriagemRequest` passa de `ChatActionRef` a `interface ChatActionTriagemRequest extends ChatActionRef { personagem?: CharacterId | null | undefined }`.

### `src/main/chat/actions.ts`
- Bloco `atendimento-agente-criar` e bloco `triagem-agente`: `personagem: z.string().max(40).optional()` (texto livre; no `triagem-agente`, só lido com `acao: 'criar'`).
- `personagemDoBloco(valor: string | undefined, padrao: CharacterId): { personagem: CharacterId; personagemSugerido: boolean }` (exportada): id do catálogo → ele com `true`; ausente, vazio ou fora do catálogo → `padrao` com `false` (R9). Padrões: `CHARACTER_DEFAULT.atendimento` e `CHARACTER_DEFAULT.triagem`.
- O cartão proposto guarda `personagem` e `personagemSugerido`.
- Clique de criar (`scribe:chat-action-atendimento`): o pedido passa por `z.enum(CHARACTER_IDS).nullable().optional()`; fora da lista → `{ ok: false, error: 'invalid' }`, nada criado. Cria o agente com `character` = o do pedido quando veio, senão o do cartão, senão o padrão; `null` = sem personagem. Grava `personagem` no cartão `done`. Nome, regras, tom, nunca, modelo, conversa, modo, "identificar" e aceite seguem exatamente o caminho de hoje.
- Clique de criar da triagem (`scribe:chat-action-triagem`, só `acao: 'criar'`): o mesmo, com o personagem passado ao agente criado pelo modelo (o `criarTriagemDoModelo` ganha o parâmetro opcional `character`, padrão `'triagem'`; essa linha em `schedules/service.ts` é a única mudança fora dos arquivos acima: diga no relatório). Nas outras ações (`editar`, `pausar`, `retomar`) o personagem do pedido é ignorado.

### `src/main/chat/store.ts`
`chatActionSchema`: nos dois objetos, `personagem: z.enum(CHARACTER_IDS).nullable().optional().catch(undefined)` e `personagemSugerido: z.boolean().optional()`. Conversa antiga abre igual.

### `src/main/claude-cli/chat.ts`
Na frase "Tipos de bloco": em `atendimento-agente-criar` e em `triagem-agente`, o texto do D11 do plan para `"personagem"`, palavra por palavra. O exemplo do `atendimento-agente-criar` ganha `"personagem": "vendas"`.

### `src/renderer/src/features/chat/PersonagemNoCartao.tsx` (novo)
`PersonagemNoCartao({ valor, sugerido, disabled, onChange })`, o bloco do quadro 06:
- Rótulo "Personagem" (12 `--text-muted`); a linha com `AgentAvatar` de 40, "<Bicho> · <Papel>" (13 `--text`) e, abaixo, "Sugerido pelo Assistente" (12 `--text-muted`) quando `sugerido`, ou "Padrão do agente de atendimento" / "Padrão da triagem" quando não; à direita o botão secundário "Trocar" com `ChevronDown` (`data-action="chat-personagem-trocar"`, `aria-expanded`).
- Aberto: a grade de 9 × 2 com os 18 avatares de 40 (`role="radiogroup"`, casas `role="radio"` com `aria-label` = `characterAlt(id, 'padrao')`, `data-personagem-opcao`), a marcada com fio `--title`; abaixo, "Trocar o personagem não muda o nome nem o tom deste cartão." (12 `--text-muted`) e, à direita, o botão-link "Sem personagem" (`data-personagem-opcao="nenhum"`). Mesmo teclado do seletor do 213 (setas, Home, End, Espaço, Enter).
- Sem personagem escolhido: a linha mostra o quadrado com `Bot` e "Sem personagem".

### `src/renderer/src/features/chat/ActionCards.tsx`
- Cartão "Criar agente de atendimento" (estado `proposed` e `failed`): `PersonagemNoCartao` entre o título e "Nome" (quadro 06); a escolha fica no estado do cartão e vai no pedido do clique (`personagem`). No `done`, o avatar de 40 com "<Bicho> · <Papel>" sem "Trocar".
- `TriagemAgenteCard` com `acao: 'criar'`: o mesmo bloco, antes de "Nome"; nas outras ações, nada.

## Critérios de aceite
- **CA1** (R9) `test/assistant-personagem.test.ts`: `personagemDoBloco('vendas', 'atendente')` → `{ personagem: 'vendas', personagemSugerido: true }`; `personagemDoBloco('dragao', 'atendente')` → `{ personagem: 'atendente', personagemSugerido: false }`; `undefined` → o padrão com `false`; `''` → o padrão.
- **CA2** (R2, R9) `test/assistant-personagem.test.ts`: uma resposta com o bloco `atendimento-agente-criar` com `"personagem": "vendas"` vira o cartão com `personagem: 'vendas'`; com `"personagem": "dragao"` vira o cartão (o bloco **não** fica no texto) com `personagem: 'atendente'` e `personagemSugerido: false`; sem o campo, `'atendente'`; `triagem-agente` `criar` com `"personagem": "juridico"` → `'juridico'`; sem o campo → `'triagem'`.
- **CA3** (N1) `test/assistant-personagem.test.ts`: o clique de criar com `personagem: 'onca'` (fora do catálogo) → `{ ok: false, error: 'invalid' }`, nenhum agente no store falso; com `personagem: 'suporte'` → o agente criado tem `character: 'suporte'`; com `personagem: null` → `character: null`; sem o campo → o do cartão.
- **CA4** (R9) `test/renderer/chat-personagem-cartao.test.tsx` (`renderToStaticMarkup`): o cartão proposto com `personagem: 'vendas'`, `personagemSugerido: true` → `data-agent-avatar="vendas"`, "Onça · Vendas", "Sugerido pelo Assistente", `data-action="chat-personagem-trocar"`; aberto (estado inicial forçado) → 18 `data-personagem-opcao` de bicho, mais o `"nenhum"`, e "Trocar o personagem não muda o nome nem o tom deste cartão."; o cartão `done` não tem "Trocar".
- **CA5** (N2) `test/assistant-personagem.test.ts`: dois cliques iguais, um com `personagem: 'saude'` e outro com `null`, criam agentes com `instructions`, `tone`, `never`, `model` iguais e o mesmo vínculo (modo e "identificar"); com o modo "sozinho" e sem `aceiteRisco`, os dois são recusados igual a hoje (o personagem não muda o aceite).
- **CA6** (R9) `test/assistant.test.ts`: a instrução do Assistente contém `"personagem" (opcional: o id de um personagem do app:` e `o personagem é só a aparência do agente dentro do app`; `test/assistant-atendimento.test.ts` e `test/assistant-triagem.test.ts` verdes sem mudar asserção.
- **CA7** (design) os HTMLs do CA4 não têm `style=`; `check-shapes.sh` passa.

## Invariantes
- O personagem é só aparência: não muda permissão, modelo, modo, "identificar", aceite de risco nem o que o agente envia (N2); não vai para o WhatsApp (N3).
- O Assistente continua só propondo; nada é criado sem o clique.
- Cartões antigos (sem os campos) abrem e funcionam igual.
- O ritmo da 0.31.0 continua igual: atraso em segundos, `ritmo` padrão ou próprio, resposta em partes, limites, silêncio e a passagem com `motivo`; os motivos do histórico (`motivo` e `ATENDIMENTO_MOTIVO_DETALHE`) e a ação `'resumed'` aparecem como hoje; o botão "Retomar agora", o canal `scribe:atendimento-resume` e `resume(chatId)` não mudam. Os testes da 0.31.0 e do 219 continuam verdes sem mudar asserção.
- O cartão "Criar agente de atendimento" mantém a linha "Ritmo padrão: responde em …", as opções do ritmo e a caixa do risco da 0.31.0 (contrato 207) e as frases que ela acrescentou à instrução do Assistente; o bloco do personagem entra entre o título e "Nome" sem mudar a ordem do resto.

## Fora de escopo
- Bloco para criar agente de Automações comum (não existe; fora de escopo pela decisão 3 do plan). Galeria e semeadura (216). Smoke (217).

## Gates
- `cd ~/Documents/GitHub/meeting-scribe-personagem-215 && SMOKE_NO_SANDBOX=1 caffeinate -dimsu pnpm gates`
- Testes exigidos: `test/assistant-personagem.test.ts` (novo: CA1, CA2, CA3, CA5), `test/renderer/chat-personagem-cartao.test.tsx` (novo: CA4, CA7), `test/assistant.test.ts` (CA6).
- Conferência do smoke por arquivo (plan, "Gates"): `report.json` novo, PNGs = a vigente na main + 0, zero `"ok": false`.

## Relatório final
Arquivos alterados (inclusive a linha de `schedules/service.ts`); testes existentes ajustados mecanicamente; resultado dos gates com as contagens do smoke. Não commitar.
