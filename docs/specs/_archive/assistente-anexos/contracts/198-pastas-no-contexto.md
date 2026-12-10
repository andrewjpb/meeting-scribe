# Contrato 198: Pastas no Contexto do Assistente: a lista de Configurações reutilizada, "Adicionar pasta…" e "Remover", e a fonte ligada ao adicionar

Feature `assistente-anexos` · Wave 1 · Depende de: 0.29.0 na main · Spec `../spec.md` (R13, R14, R15; N6) · Plan `../plan.md` (D11) · Mockup `../mockups/png/06-contexto-pastas.png`. **Mockup aprovado pelo Andrew antes deste contrato** (sem o ok, este contrato passa para a wave 2, plan "Decisões… 7"). **Você não commita.** Worktree `~/Documents/GitHub/meeting-scribe-anexos-198` (branch `anexos-198`). Roda em paralelo com o 195: você **não** edita `src/main/**`, `src/shared/**`, `src/preload/**`, `features/chat/{ChatConversation,ChatMessages,ActionCards}.tsx`, `features/chat/chatStore.ts`, `src/main/smoke*.ts` nem os modelos falsos. Sem canal novo.

Constituição: `CLAUDE.md` do usuário e o do projeto, e `docs/specs/desktop-shell/design.md`. Prevalecem sobre este contrato.

## Pré-condições
- A 0.29.0 mesclada; `pnpm gates` verde na ponta.
- Antes de começar: `grep -n "PASTAS_ROW\|chat-source-pastas\|data-assistant-folder" src/main/smoke.ts` (risco do plan, "Waves"): o `pastasChecks` confere `data-chat-source-unavailable` e o interruptor desabilitado na linha Pastas sem pasta, e usa `[data-assistant-folder-add]`/`[data-assistant-folder-id]` em Configurações; diga no relatório o que achou. Se algum check ficar vermelho pelo que muda aqui, pare e relate.
- Leia: `features/settings/AssistantFoldersSection.tsx`, `features/settings/assistantFoldersFormat.ts` (`folderAddNotices`, `folderDisplayPath`, `FOLDER_ADD_FAILED_TEXT`, `FOLDER_REMOVE_FAILED_TEXT`), `features/chat/SourcesSection.tsx` (`SourceRow`, `toggle`, `hasFolders`), `features/chat/ContextPanel.tsx` (`ContextTarget`, `CONTEXT_TARGETS`, `ContextSections`), `features/chat/ChatScreen.tsx` (como `CONTEXT_TARGETS` é usado), `shared/assistant-folders.ts` (`FolderAddResult`, `folderLabel`), `design/{Button,Icon,Note,Section,Switch}.tsx`.

## Superfície

### `features/settings/AssistantFoldersList.tsx` (novo)
`AssistantFoldersList({ variant, active = true, onAdded })` com `variant: 'configuracoes' | 'contexto'` e `onAdded?: (result: FolderAddResult) => void`. Contém o que hoje é o miolo de `AssistantFoldersSection`: a lista de `useSettings(state.settings.assistant.folders)`, "Remover" (`scribe:assistant-folder-remove`), "Adicionar pasta…" (`scribe:assistant-folder-add`, desabilitado enquanto o seletor está aberto: o segundo clique não abre outra janela) e os avisos por `folderAddNotices` (somem ao adicionar com sucesso ou quando `active` vira `false`). `onAdded` é chamado com o resultado sempre que o canal responde.
- `variant="configuracoes"`: exatamente o desenho e os atributos de hoje (`data-assistant-folder-id`, `data-assistant-folder-add`, `data-assistant-folder-refused`, "Nenhuma pasta escolhida", "Abre a janela do Mac para escolher.", o `Note` dos avisos).
- `variant="contexto"` (mockup 06): `ul data-chat-folders` com uma linha de 28 px por pasta (`data-assistant-folder-id`): ícone `Folder` 14 `--text-muted`, o nome (`folderLabel`) em 13 `--text` e o caminho curto (`folderDisplayPath`) em 12 `--text-muted` na mesma linha, truncados, `title` com o caminho inteiro; "Remover" como botão de texto 12 (`data-action="chat-folder-remove"`, `aria-label="Remover a pasta <nome>"`). Abaixo, "Adicionar pasta…" (`Button` secundário compacto com `FolderOpen`, `data-assistant-folder-add`). Avisos e falhas numa linha 12 `--rec` com `role="status"` cada (`data-chat-folder-notice`); nunca `Note` nem modal (N6).

### `features/settings/AssistantFoldersSection.tsx`
Passa a montar `<Section title={ASSISTANT_FOLDERS_NAME} description={HELP}>` com `<AssistantFoldersList variant="configuracoes" active={active} />`. A tela de Configurações não muda (mesmo HTML e mesmos atributos).

### `features/chat/SourcesSection.tsx`
A linha Pastas: o `SourceRow kind="pastas"` continua (com `data-chat-source="pastas"`); sem pasta, continua com `data-chat-source-unavailable` e o interruptor desabilitado, e o texto passa a ser só "Nenhuma pasta escolhida" (sai o link "Configurações", `data-action="chat-source-pastas-settings"`). Logo abaixo da linha, sempre (com ou sem pasta), `AssistantFoldersList variant="contexto"` com `onAdded`: `result.added.length > 0` e `sources.pastas === false` → `toggle('pastas', true)` (R14: a conversa salva grava pelo `onScope` de sempre; a nova, pelo rascunho). Nenhuma outra linha muda.

### `features/chat/ContextPanel.tsx`
`ContextTarget` ganha `'pastas'`; `CONTEXT_TARGETS.pastas = { section: '[data-chat-source="pastas"]', focus: '[data-chat-folders-block] [data-assistant-folder-add]' }`. Para isso a lista do Contexto fica num invólucro `data-chat-folders-block` (único na tela do Assistente). Nada mais muda no painel.

## Critérios de aceite
- **CA1** (R13) `test/renderer/chat-pastas-contexto.test.tsx` (`renderToStaticMarkup` com `MemoryRouter`, `useSettings` semeado com duas pastas `/Users/a/Documents/Clientes` e `/Users/a/Contratos`): `SourcesSection` mostra `data-chat-source="pastas"` e, abaixo, `data-chat-folders` com 2 `data-assistant-folder-id`, "Clientes" e "Contratos", os caminhos curtos de `folderDisplayPath`, 2 `data-action="chat-folder-remove"` e um `data-assistant-folder-add` com "Adicionar pasta…".
- **CA2** (R13, smoke) `test/renderer/chat-pastas-contexto.test.tsx`: sem pasta, a linha tem `data-chat-source-unavailable`, o interruptor `disabled`, o texto "Nenhuma pasta escolhida", **não** tem `chat-source-pastas-settings`, e o "Adicionar pasta…" do Contexto existe.
- **CA3** (R14) `test/renderer/chat-pastas-contexto.test.tsx`: a regra fica numa função pura exportada de `SourcesSection.tsx`, `scopeAfterFolderAdd(scope, result): ChatScope | null` (o escopo novo, ou `null` quando nada muda), usada pelo `onAdded`: `{ added: [p], refused: [], replaced: [] }` com a fonte desligada → escopo com `chatSourcesOf(next).pastas === true` e o resto do escopo igual (`whatsappChats`, `mcpOff`, as outras fontes); `{ added: [], refused: [{ path: '/Users/a', reason: 'sensivel' }], replaced: [] }` → `null`; com a fonte já ligada e uma pasta nova → `null`.
- **CA4** (clique duplo) `test/renderer/chat-pastas-contexto.test.tsx`: o "Adicionar pasta…" chama uma função exportada de `AssistantFoldersList.tsx`, `createFolderAdder(invoke)`, que ignora a chamada enquanto a anterior não voltou: com o `invoke` falso pendente, duas chamadas seguidas → `invoke('scribe:assistant-folder-add')` uma vez; depois de voltar, a terceira chama de novo; o resultado de recusa vira `folderAddNotices` e a rejeição do canal vira `[FOLDER_ADD_FAILED_TEXT]`.
- **CA5** (R13, N6) `test/renderer/chat-pastas-contexto.test.tsx`: `AssistantFoldersList variant="contexto"` renderizado com avisos iniciais (prop de teste `initialNotices`, só para o render estático) → cada aviso num `data-chat-folder-notice` com `role="status"`, nenhum `Note` (nada com o `id` `assistant-folder-refused`, o do aviso de Configurações) e nenhum `role="dialog"`; o "Remover" de cada linha tem `aria-label="Remover a pasta <nome>"`.
- **CA6** (R15) `test/renderer/chat-pastas-contexto.test.tsx`: `CONTEXT_TARGETS.pastas.section === '[data-chat-source="pastas"]'`; o seletor `focus` é montado só com `data-chat-folders-block` e `data-assistant-folder-add`, e o HTML do CA1 tem `data-chat-folders-block` contendo `data-assistant-folder-add` (conferido por expressão no texto do HTML; os testes do renderer rodam em `node`, sem DOM).
- **CA7** (invariante de Configurações) `test/renderer/chat-pastas-contexto.test.tsx`: o HTML de `AssistantFoldersSection` com as duas pastas tem os mesmos `data-*` e textos de antes ("Pastas que o Assistente pode ler", "Abre a janela do Mac para escolher.", `data-assistant-folder-add`, `data-settings-assistant-folders`); `test/renderer/assistant-folders-format.test.ts` verde sem mudar.

## Invariantes
- Configurações › Claude não muda na tela nem no comportamento; a lista continua global e só muda pelos canais do main.
- As outras linhas de Fontes, o Escopo, as Conexões, os Totais e o Modelo não mudam.
- A faixa lateral recolhida não muda (R15).
- Nenhum `style`, sombra, pílula ou literal de cor.

## Fora de escopo desta tarefa
- O aviso da pasta arrastada no campo (197, que usa o `ContextTarget` `'pastas'` daqui); qualquer mudança no main; arrastar uma pasta para adicioná-la (fora de escopo 3 da spec); smoke e prints (200).

## Gates
- `cd ~/Documents/GitHub/meeting-scribe-anexos-198 && SMOKE_NO_SANDBOX=1 caffeinate -dimsu pnpm gates`
- Testes exigidos: `test/renderer/chat-pastas-contexto.test.tsx` (novo: CA1 a CA7); `test/renderer/assistant-folders-format.test.ts` verde.
