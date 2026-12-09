# Contrato 216: Agentes prontos: os 18 modelos, a semeadura única da instalação nova, a faixa e a galeria

Feature `agentes-personagem` · Wave 4 · Depende de: 210, 212 · Spec `../spec.md` (R13, R14, R15, R16; N7, N8) · Plan `../plan.md` (D12 a D16, D18) · Anexo `../agentes-prontos.md` (conteúdo e a troca dos exemplos **sujeitos à confirmação do dono antes da wave 4**; sem ela, este contrato não começa) · Mockups `../mockups/png/10-agentes-prontos`, `11-atendimento-prontos`, `12-instalacao-nova` (`.png`). **Mockups aprovados.** **Você não commita.** Worktree `~/Documents/GitHub/meeting-scribe-personagem-216` (branch `personagem-216`). Roda em paralelo com o 215: você **não** edita `src/shared/assistant.ts`, `src/main/chat/**`, `src/main/claude-cli/**`, `src/main/schedules/**` nem `features/chat/**`.

Constituição: `CLAUDE.md` do usuário e o do projeto, e `docs/specs/desktop-shell/design.md`. Prevalecem sobre este contrato.

## Pré-condições
- 209 a 214 mesclados: `personagens.ts`, os campos `character`/`fromTemplate`/`tone`, `CartaoAgente` e o estado ao vivo nas abas.
- Leia: `../agentes-prontos.md` inteiro (o texto vai palavra por palavra), `src/main/agents/store.ts` (a semeadura de `EXAMPLE_AGENTS` quando falta `agents.json`), `src/main/whatsapp/atendimento/store.ts` (`saveAgent`), `src/main/index.ts` (`whenReady`: `createAppServices(userData)`, `migrarTarefas`, `registerIpc`; onde `createFileAgentsStore` e `createAtendimentoStore` nascem; `runSmoke(…)` e o objeto `SmokeContext`), `src/main/smoke.ts` (`SmokeContext`, `prepareSmokeEnvironment`), `src/shared/ipc.ts`, `test/lock-ipc.test.ts`, `features/agents/AgentsTab.tsx` e `features/atendimento/AtendimentoTab.tsx` (como o formulário abre no lugar da lista: o mesmo jeito serve para a galeria), `features/agents/AgentForm.tsx` (`copyName`), `features/atendimento/format.ts` (`duplicateName`), `design/Note.tsx`, `design/Button.tsx`.

## Superfície

### `src/shared/agentes-prontos.ts` (novo)
O D12 do plan: `ModeloAutomacao`, `ModeloAtendimento`, `AGENTES_PRONTOS` (os 18, na ordem do catálogo, com descrição, nota, `precisa`, nome, jeito, modelo, período e as instruções de `agentes-prontos.md`, palavra por palavra; `\n\n` entre parágrafos), `SEMEADOS_NA_INSTALACAO`, `nomeLivre`, `modeloComoPedido`, e `modelosDoTipo(tipo)`. `precisa`: `['internet']` só na Tuca (nota "Precisa da fonte Internet ligada."). Notas: Tito "Organiza e resume. Não recomenda investimento.", Joca "Organiza e resume. Não dá parecer jurídico.", Graça "Organiza e resume. Não dá diagnóstico.".

### `src/main/agents/semear.ts` (novo; sem Electron)
- `SINAIS_DE_USO` (a lista do D13) e `decidirInstalacao(userData: string): 'nova' | 'existente'` (síncrona).
- `AGENTES_PRONTOS_FILE = 'agentes-prontos.json'`; `lerMarcador(userData)`, `gravarMarcador(userData, marcador)` (atômico, `0600`), com o formato do D13.
- `semearAgentesProntos({ agents, atendimento, marcador }): Promise<{ automacoes: number; atendimento: number }>`: cria os três de Automações (se o store ainda não os tem) e os três de atendimento, em ordem, por `modeloComoPedido`; recusa de um não impede os outros (log com o id, sem texto); devolve as contagens.
- `iniciarAgentesProntos(userData, decisao, deps)`: marcador existe → nada; `decisao === 'existente'` → grava `{ instalacao: 'existente', faixaAberta: false }`; `'nova'` → semeia e grava `{ instalacao: 'nova', faixaAberta: true }` (grava mesmo se a semeadura falhar em parte).
- `fecharFaixa(userData)`: grava `faixaAberta: false` (uma decisão só, decisão 11).

### `src/main/agents/store.ts`
Só a opção `seed?: () => readonly Omit<AgentInput, 'id'>[]` em `AgentsStoreOptions` (padrão `EXAMPLE_AGENTS`), usada no lugar de `EXAMPLE_AGENTS` quando falta o arquivo.

### `src/main/index.ts`
- No `whenReady`, **antes** de `createAppServices(userData)`: `const instalacao = decidirInstalacao(userData)`; passar para `createAppServices` e, com `'nova'` e sem marcador, criar o store de agentes com `seed: () => AGENTES_PRONTOS modelos de SEMEADOS_NA_INSTALACAO.automacoes` (em pedidos com `character` e `fromTemplate`).
- Depois de `migrarTarefas` e antes de `registerIpc`: `await iniciarAgentesProntos(userData, instalacao, …)` (o atendimento semeia aqui, pelo `saveAgent` do store).
- Canais `scribe:agentes-prontos-estado` e `scribe:agentes-prontos-faixa-fechar` (D15).
- `runSmoke` recebe `prontos: { simularInstalacaoNova: () => Promise<{ automacoes: number; atendimento: number }>; marcador: () => unknown }`: roda `semearAgentesProntos` nos stores vivos e grava o marcador como `nova` com `faixaAberta: true`, depois avisa as janelas (`scribe:automations-changed` pelo serviço, `scribe:atendimento-state-changed`) e o estado ao vivo (`avisar()` do 211).

### `src/main/smoke.ts`
Só o campo `prontos` em `SmokeContext` (tipo), com o comentário "Contrato 216: o gancho da instalação nova (o smoke abre como instalação que já existia)". Nenhum check.

### `src/shared/ipc.ts` e `test/lock-ipc.test.ts`
`'scribe:agentes-prontos-estado': { request: undefined; response: { faixaAberta: boolean } }` e `'scribe:agentes-prontos-faixa-fechar': { request: undefined; response: { ok: boolean } }`, os dois `'refused'` bloqueado.

### `src/renderer/src/features/agents/GaleriaProntos.tsx` (novo)
`GaleriaProntos({ tipo, existentes, onVoltar })`, os quadros 10 e 11 (D16): o topo com o botão-link "← Agentes" ou "← Atendimento" (`data-action="agentes-prontos-voltar"`) e o título "Agentes prontos" (15/600 `--title`); a frase do tipo; a grade de 3 colunas (`grid-cols-[repeat(auto-fill,minmax(300px,1fr))]`, 12 entre os cartões) de `li data-agente-pronto={id}`: `AgentAvatar` de 64 (pose padrão; 64 também na de atendimento, desvio autorizado do quadro 11, decisão 13), nome 15/600 `--title`, papel 13 `--text-muted`, descrição 13 `--text`, no atendimento "Tom" (12 `--text-muted`) e o jeito (13), a nota (`Shield` 14 para os sensíveis, `Globe` 14 para `precisa: ['internet']`, texto 12 `--text-muted`, `data-agente-pronto-nota`), fio `--line` e o pé: "Adicionar" (`Button` secundário com `Plus`, `data-action="agente-pronto-adicionar"`), e "Já adicionado" com `Check` 14 em 12 `--text-muted` (`data-agente-pronto-adicionado`) quando existe agente do tipo com `fromTemplate === id`. "Adicionar" chama o `saveAgent` do store do tipo com `modeloComoPedido(modelo, nomes de hoje)`; enquanto salva, o botão fica desabilitado; recusa → a frase do store numa linha 12 `--rec` (`role="alert"`) no cartão. A galeria continua aberta depois de adicionar.

### `features/agents/AgentsTab.tsx` e `features/atendimento/AtendimentoTab.tsx`
- Botão secundário "Agentes prontos" (`LayoutGrid`, `data-action="agentes-prontos-abrir"`) antes de "Novo agente" (quadro 12); abre a `GaleriaProntos` no lugar da lista, como o formulário.
- Faixa (D15, uma decisão só): com `faixaAberta` verdadeira, nas duas abas, uma `Note` com `Info` acima da lista, `data-agentes-prontos-faixa`, o texto "Estes três já vieram prontos. Veja os outros em " + o botão-link "Agentes prontos" (abre a galeria) + "."; e o `X` (`aria-label="Fechar o aviso"`, `data-action="agentes-prontos-faixa-fechar"`) que chama o canal e some na hora nas duas abas (o estado fica num store pequeno do renderer, `useFaixaProntos`, exportado de `GaleriaProntos.tsx`). O estado vem de `scribe:agentes-prontos-estado` ao montar a aba.

## Critérios de aceite
- **CA1** (R13, R16, N7) `test/agentes-prontos.test.ts`: `AGENTES_PRONTOS.length === 18`, um por id, na ordem de `CHARACTER_IDS`; tipo atendimento só em `atendente`, `vendas`, `suporte`; nome e jeito iguais ao catálogo; as instruções de cada modelo iguais ao bloco correspondente de `docs/specs/agentes-personagem/agentes-prontos.md` (o teste lê o anexo e compara); cada modelo de Automações passa por `agentInputSchema` e cada um de atendimento por `atendimentoAgentInputSchema`; as instruções de `financeiro`, `juridico` e `saude` contêm, nessa ordem, "não recomenda investimento", "não dá parecer jurídico" e "não dá diagnóstico", e as três contêm "procurar" ou "levar … a um"; nenhuma instrução contém "envie", "enviar", "publique", "agende" nem "reserve".
- **CA2** (R13, R15) `test/agentes-prontos.test.ts`: `modeloComoPedido(modelo('analise'), [])` → `{ id: null, name: 'Cora', character: 'analise', fromTemplate: 'analise', tone: 'Atenta e ponderada, mostra os números antes da opinião.', model: 'sonnet', scope: { kind: '30d' }, web: false, funil: false, tarefas: false, output: { kind: 'chat' } }`; com `['Cora']` → `name: 'Cora 2'`; com `['Cora', 'cora 2']` → `'Cora 3'`; `nomeLivre` nunca passa do limite do tipo (40 e 60); Beto → `sonnet`, `7d`; Bia → `haiku`, `all`; Tuca → `sonnet`, `30d`, `web: false`.
- **CA3** (R14) `test/agentes-semear.test.ts`: pasta vazia → `decidirInstalacao` → `'nova'`; com qualquer um dos `SINAIS_DE_USO` (um caso por sinal) → `'existente'`; só arquivos do Electron (`Preferences`, `Local Storage/`) → `'nova'`.
- **CA4** (R14, R15, N8) `test/agentes-semear.test.ts`, `iniciarAgentesProntos` com stores reais numa pasta temporária e `'nova'`: o store de agentes tem exatamente Beto, Bia e Tuca (nenhum dos `EXAMPLE_AGENTS`), o de atendimento Capi, Jaci e Gui, todos com `character` e `fromTemplate`; `bindings` vazio, `riskAcceptedAt` `null`; o store de agendamentos falso não recebeu nenhuma chamada; o marcador tem `instalacao: 'nova'` e `faixaAberta: true`.
- **CA5** (R14) `test/agentes-semear.test.ts`: depois do CA4, apagar Beto e chamar `iniciarAgentesProntos` de novo (`'existente'` ou `'nova'`) → Beto não volta, nada novo é criado; pasta `'existente'` sem agentes → nenhum agente criado, marcador `instalacao: 'existente'` com `faixaAberta: false`; `fecharFaixa` numa nova → `faixaAberta: false` e chamar `iniciarAgentesProntos` de novo não a reabre; pasta `'existente'` sem `agents.json` → o store semeia os `EXAMPLE_AGENTS` como hoje (a opção `seed` padrão).
- **CA6** (R13, N7) `test/renderer/agentes-galeria.test.tsx` (`renderToStaticMarkup`): `GaleriaProntos tipo="automacoes"` → 15 `data-agente-pronto` na ordem do quadro 10 (Tadeu, Tuca, Bia, Lara, Cora, Tito, Beto, Guto, Lia, Joca, Quim, Graça, Mica, Nina, Bento), a frase "Cada agente pronto chega parado: sem agendamento, até você pedir ou agendar.", as quatro notas com os textos do anexo; `tipo="atendimento"` → Capi, Jaci e Gui, "Tom" e o jeito em cada um e "Agente de atendimento só responde nas conversas em que você o colocar.".
- **CA7** (R13) `test/renderer/agentes-galeria.test.tsx` com `window.__scribeApi` falso: com um agente `fromTemplate: 'pesquisa'` existente, o cartão da Tuca tem `data-agente-pronto-adicionado` e "Já adicionado" e o botão "Adicionar" continua habilitado; clicar "Adicionar" na Cora manda `scribe:agents-save` com o pedido do CA2; com uma Cora existente manda `name: 'Cora 2'`; o de atendimento manda `scribe:atendimento-agent-save` com `character: 'vendas'`; resposta `{ ok: false, error: 'full' }` → a linha `role="alert"` no cartão.
- **CA8** (R13) `test/renderer/agentes-galeria.test.tsx`: as abas Agentes e Atendimento têm `data-action="agentes-prontos-abrir"` antes de `data-action="agent-new"` (e de `atendimento-agent-new`) na ordem do HTML; clicar abre a galeria no lugar da lista; "← Agentes" volta.
- **CA9** (R14, decisão 11) `test/renderer/agentes-galeria.test.tsx` e `test/lock-ipc.test.ts`: com `faixaAberta: true` as abas Agentes e Atendimento mostram `data-agentes-prontos-faixa` com "Estes três já vieram prontos. Veja os outros em Agentes prontos."; clicar o `X` na aba Agentes chama `scribe:agentes-prontos-faixa-fechar` (sem corpo) e a faixa some nas duas abas; com `false` não aparece em nenhuma; os dois canais estão entre os `'refused'`.

## Invariantes
- Agente pronto é um agente comum: editar e apagar como qualquer outro; atualizar o app não toca agente já criado (N7).
- Nenhum agendamento, vínculo de conversa ou aceite de risco é criado, na instalação nem na galeria (N8); nenhuma fonte é ligada (R15).
- Instalação que já existia nunca ganha agente sozinho (R14, fora de escopo 8); o smoke de hoje (que abre como existente) não muda.
- O personagem não muda permissão, modelo nem envio (N2).

## Fora de escopo
- Baixar, compartilhar, importar ou exportar modelos (fora de escopo 7). Smoke dos prontos (217).

## Gates
- `cd ~/Documents/GitHub/meeting-scribe-personagem-216 && SMOKE_NO_SANDBOX=1 caffeinate -dimsu pnpm gates`
- Testes exigidos: `test/agentes-prontos.test.ts` (novo: CA1, CA2), `test/agentes-semear.test.ts` (novo: CA3 a CA5), `test/renderer/agentes-galeria.test.tsx` (novo: CA6 a CA9), `test/lock-ipc.test.ts` (casos novos).
- Conferência do smoke por arquivo (plan, "Gates"): `report.json` novo, PNGs = a vigente na main + 0, zero `"ok": false`; o `agentes-prontos.json` do `userData` do smoke tem `instalacao: 'existente'` (diga no relatório como conferiu).

## Relatório final
Arquivos alterados; o ponto do `whenReady` em que a decisão é tomada; resultado dos gates com as contagens do smoke. Não commitar.
