---
status: proposto
feature: agentes-personagem
tipo: plan
data: 2026-12-09
semana: 2026-W50
base: main d683e82 (spec e mockups 01 a 09 aprovados; quadros 10 a 12 aprovados em 09/12/2026)
versao_prevista: 0.32.0
contratos: 209 a 218
depende_de: whatsapp-ritmo (0.31.0, contratos 202 a 208) só pela fila de versões
---

# Plan: agentes com personagem e área de agentes ao vivo

Spec `spec.md` (R1 a R16, N1 a N8), aprovada pelo Andrew em 09/12/2026, com o desenho aprovado (mockups `01` a `12`) e
o anexo `agentes-prontos.md`. Caminhos de código relativos a `apps/desktop/`. Contratos **209 a 218**. Âncoras por nome
de função, símbolo ou atributo `data-*`, nunca por número de linha.

**Ponto de partida.** Entram antes desta frente, nesta ordem: a 0.30.0 com o contrato 219 (feature `atendimento-retomar`:
o botão "Retomar agora" no aviso de pausa do `AtendimentoPanel.tsx`, o canal `scribe:atendimento-resume`, o método
`resume(chatId)` do serviço do atendimento e a ação de histórico `'resumed'`) e a 0.31.0 (`whatsapp-ritmo`, contratos 202 a
208, plan em `docs/specs/_archive/whatsapp-ritmo/plan.md`, commit `81aa228`). A 0.31.0 mexe em `AtendimentoPanel.tsx`, `status.ts`,
`format.ts`, `AtendimentoLog.tsx`, `AtendimentoRisk.tsx`, `AtendimentoCards.tsx`, `atendimentoCard.ts`,
`whatsapp/atendimento/{store,scheduler,service}.ts` (e o `ritmo.ts` novo), `shared/atendimento*.ts`, `shared/assistant.ts`,
`chat/{actions,store}.ts`, `claude-cli/chat.ts`, `ipc.ts`, `index.ts` e `smoke.ts`. O que ela deixa e este plan usa: o
atraso do vínculo em segundos com `ritmo: 'padrao' | 'proprio'`, o `Run` do serviço com `phase: 'preparing' | 'sending' |
'between'` (resposta em partes), o campo opcional `motivo` na linha do histórico (`ATENDIMENTO_MOTIVOS`:
`conversa-hora`, `geral-hora`, `dia`, `silencio`, com os textos em `ATENDIMENTO_MOTIVO_DETALHE`) e a passagem para a pessoa
quando o limite ou o silêncio barram (marca `handedOffAt`). **Nenhum contrato daqui começa antes de a 0.31.0 estar na
main**; cada um começa com `git merge --ff-only main` e, antes de editar, roda `git log --oneline -15 -- <arquivos da
Superfície>` para ver o que a 0.30.0 e a 0.31.0 mudaram neles. Como o 219 já é do `atendimento-retomar`, as correções
desta frente depois do teste navegado começam no **220**.

**Mockups** (`mockups/png/`): `01-agentes`, `02-atendimento`, `03-form-atendimento`, `04-form-automacoes`,
`05-whatsapp`, `06-assistente`, `07-execucoes-agendamentos`, `08-agentes-escuro`, `09-folha-de-estados`,
`10-agentes-prontos`, `11-atendimento-prontos`, `12-instalacao-nova`, todos aprovados. Os textos exatos estão em
`mockups/AgentesPersonagem.html`. O 217 fotografa um print por quadro (checklist de 19/11/2026, passo 3).

## O que o código mostrou (e muda o desenho da implementação)

1. **O gate de literais de cor lê binário.** O passo 6 de `scripts/gates.sh` faz `grep -rnE '#[0-9a-fA-F]{3,8}\b…'` em
   `src/renderer/src` sem `-I`: uma imagem ali dentro casa com bytes ao acaso ("Binary file … matches") e derruba o gate.
   Por isso as imagens ficam em `src/renderer/public/personagens/`, fora da pasta que o gate lê (D3).
2. **O smoke nunca é uma instalação nova.** `prepareSmokeEnvironment` (`main/smoke.ts`) grava `settings.json` antes do
   `ready`. Com o critério de D13, o smoke abre como "instalação que já existia" e os checks de hoje (que contam 4
   agentes de exemplo e o Atendimento vazio) continuam valendo. A instalação nova é provada por um gancho do smoke (D18).
3. **A instalação nova de hoje já semeia agentes.** `createFileAgentsStore` grava os 4 `EXAMPLE_AGENTS` (Resumo da semana,
   Minhas tarefas, Pendências da reunião, Triagem do WhatsApp) quando falta `agents.json`. O quadro 12 mostra só Beto,
   Bia e Tuca: na instalação nova os prontos tomam o lugar dos exemplos (D14). O atendimento não semeia nada hoje.
4. **Os esquemas são `.strict()`.** `agentSchema` e `atendimentoAgentSchema` recusam chave desconhecida. Campo novo
   precisa entrar no esquema e no tipo juntos (o `Same<…>` de `automations-schema.ts` confere), e uma versão anterior
   do app que leia o arquivo novo descarta o agente de Automações e renomeia `atendimento.json` para `.corrupt-…`
   (risco 1).
5. **Não existe bloco do Assistente que crie agente de Automações comum.** Os cartões que criam agente são "Criar
   agente de atendimento" (`atendimento-agente-criar`) e "Criar agente de triagem do WhatsApp" (`triagem-agente` com
   `acao: 'criar'`). A R9 vale para esses dois (D11; decisão 3).
6. **O `AtendimentoAgent` não tem descrição.** O cartão de hoje já mostra a primeira linha das regras; o quadro 02 segue
   isso. Nada de campo novo para descrição.
7. **"Respondendo" não está no runtime.** `AtendimentoRuntimeEntry` tem `dueAt`, `draft` e `handedOffAt`; a resposta em
   preparo fica só no mapa `runs` do serviço. O 211 expõe isso sem mudar o tipo do runtime (D7).
8. **As artes de origem são JPEG com extensão `.png`** (`file` diz "JPEG image data … 1024x1024"). O roteiro de
   redução lê pelo conteúdo, não pela extensão. O modelo gerador não está gravado em `gerar_artes.py` (vem por argumento):
   o registro da R12 usa `google/gemini-nano-banana-3` pelo OpenRouter, em 09/12/2026 (decisão 8).

## Decisões técnicas

1. **D1. Catálogo como módulo puro em `shared` (`src/shared/personagens.ts`, novo, 209).** Porquê: o main valida pela
   lista, o renderer desenha pela mesma lista, sem zod e sem Node.
   ```ts
   export const CHARACTER_IDS = ['atendente', 'triagem', 'pesquisa', 'agenda', 'redacao', 'analise', 'vendas', 'financeiro', 'suporte', 'reunioes', 'social', 'ensino', 'juridico', 'compras', 'saude', 'pessoas', 'viagens', 'geral'] as const
   export type CharacterId = (typeof CHARACTER_IDS)[number]
   export const CHARACTER_POSES = ['padrao', 'trabalhando', 'pausado', 'chamando'] as const
   export type CharacterPose = (typeof CHARACTER_POSES)[number]
   export interface Character { id: CharacterId; bicho: string; papel: string; funcao: string; nome: string; jeito: string; tipo: 'automacoes' | 'atendimento' }
   export const CHARACTERS: readonly Character[]          // na ordem da tabela da spec
   export const characterById: (id: CharacterId) => Character
   export function isCharacterId(value: unknown): value is CharacterId
   /** R2: o personagem de um agente novo. */
   export const CHARACTER_DEFAULT = { atendimento: 'atendente', triagem: 'triagem', automacoes: 'geral' } as const satisfies Record<string, CharacterId>
   export const POSE_LABELS: Readonly<Record<CharacterPose, string>> // padrão, trabalhando, pausado, chamando
   /** R11: "Capivara, atendente, trabalhando"; na pose padrão, "Capivara, atendente". */
   export function characterAlt(id: CharacterId, pose: CharacterPose): string
   /** O caminho da imagem a partir da raiz do renderer: `personagens/<id>/<pose>.webp` e `personagens/<id>/rosto.webp`. */
   export function characterImagePath(id: CharacterId, kind: CharacterPose | 'rosto'): string
   ```
   `funcao` é a palavra do texto alternativo (atendente, triagem, pesquisa, agenda, redação, análise, vendas, financeiro,
   suporte, reuniões, redes, ensino, jurídico, compras, saúde, pessoas, viagens, geral). `tipo` diz em qual aba fica o
   agente pronto daquele personagem (atendimento: `atendente`, `vendas`, `suporte`; os outros 15, Automações). O
   catálogo não muda permissão nem modelo de nada (N2).
2. **D2. Campos novos opcionais nos dois tipos, validados por lista no main (210).** Porquê: agente antigo sem o campo
   lê igual (R2), o renderer de hoje continua compilando, e o `Same<…>` do esquema confere tipo e esquema juntos.
   - `Agent` e `AgentInput` (`shared/automations.ts`): `character?: CharacterId | null | undefined`,
     `fromTemplate?: CharacterId | undefined`, `tone?: string | undefined` (o "Jeito", R4) e `AGENT_TONE_MAX = 500`.
   - `AtendimentoAgent` e `AtendimentoAgentInput` (`shared/atendimento.ts`): `character?: CharacterId | null | undefined`
     e `fromTemplate?: CharacterId | undefined` (o "Tom" já existe e é o jeito).
   - Esquemas (`automations-schema.ts`, `atendimento-schema.ts`): no **pedido**, `character: z.enum(CHARACTER_IDS)
     .nullable().optional()` e `fromTemplate: z.enum(<ids do tipo>).optional()` (Automações aceita só os 15 de `tipo:
     'automacoes'`; atendimento só os 3) e `tone: z.string().trim().max(500).optional()`; fora da lista → `invalid`, nada
     gravado. No **arquivo**, `character: z.enum(CHARACTER_IDS).nullable().optional().catch(undefined)` e o mesmo
     `.catch(undefined)` em `fromTemplate`: um id estranho no disco tira só o campo, nunca o agente.
   - `null` e ausente querem dizer "sem personagem". Quem decide o padrão de um agente novo (R2) é quem cria: o
     formulário (`blankAgent` com `geral`, `blankAtendimentoAgent` com `atendente`, 213), o cartão do Assistente (215) e
     a triagem pelo modelo (`criarTriagemDoModelo` grava `character: 'triagem'`, 210). Os `EXAMPLE_AGENTS` e o
     `TRIAGEM_TEMPLATE` continuam sem personagem nas instalações que já existem.
3. **D3. Imagens: WebP em `src/renderer/public/personagens/<id>/`, 192 px nas quatro poses e 72 px no rosto (209).**
   Porquê: a pasta `public` do electron-vite vai inteira para `out/renderer/` e para o `app.asar` sem import (nenhum
   `declare module '*.webp'`), é servida pela origem do app (a CSP já aceita `img-src 'self'`) e fica fora do gate de
   cor. 192 px cobre os 64 px em tela retina (3x); o rosto de 72 cobre 20 e 24 px (3x). Teste feito na capivara:
   192 px em WebP qualidade 82 dá 3,4 KB; as 90 imagens ficam abaixo de 0,6 MB, longe dos 4 MB (N5).
   - `scripts/personagens.sh` (novo) refaz tudo a partir de `~/Documents/LAP/Entregas/meeting-scribe/
     2026-W50-agentes-personagem/arte/` (`c2-massinha` = padrão, `c2-trabalhando`, `c2-pausado`, `c2-chamando`):
     `sips -Z 192` para um PNG temporário e `cwebp -q 82`; o rosto sai da pose padrão por `sips -c <lado> <lado>
     --cropOffset <y> <x>` com uma tabela de recorte por id no próprio script (começa com o mesmo quadro para todos e é
     ajustada olhando o print do 217) e depois `-Z 72`. Sem origem, o script para com a mensagem e não apaga nada.
   - Nenhuma imagem vem da IA, da internet ou de arquivo da pessoa em tempo de uso (N1): só o que está no pacote.
4. **D4. Um componente de avatar só (`features/agents/AgentAvatar.tsx`, novo, 209).** Porquê: os sete lugares que
   mostram o agente (cartão, formulário, WhatsApp, painel, Assistente, Execuções, Agendamentos) desenham igual.
   ```tsx
   type AvatarSize = 20 | 24 | 40 | 56 | 64
   export function AgentAvatar(props: {
     size: AvatarSize
     character?: CharacterId | null        // validado por isCharacterId; fora da lista = sem personagem
     pose?: CharacterPose                  // só vale em 64; em 20 e 24 é sempre o rosto da pose padrão (R6)
     fallback: { kind: 'automacoes'; icon: AgentIcon; color: AgentColor } | { kind: 'atendimento' }
     decorative?: boolean                  // ao lado do nome escrito: alt="" e aria-hidden
   }): JSX.Element
   ```
   - Com personagem: `<img data-agent-avatar={id} data-agent-pose={pose} width height src alt>` dentro de uma moldura com
     fio `--line`, `overflow-hidden`, raio `--radius-panel` (6) de 40 para cima e `--radius-control` (4) em 20 e 24 (R10).
     A imagem traz o fundo claro dela nos dois temas. `src` = `characterImagePath(id, size <= 24 ? 'rosto' : pose)`.
     `alt` = `characterAlt(id, pose)` (R11); com `decorative`, `alt=""`.
   - Sem personagem, Automações: o selo de hoje (`AGENT_ICON_GLYPHS`, `COLOR_CLASS`) no tamanho pedido, com
     `data-agent-badge`. Sem personagem, atendimento: o quadrado de hoje com `Bot` (`bg-bg-sunken`, `text-text-muted`).
     Agente antigo fica igual (R2, quadro 01 "Minhas tarefas").
   - Imagem que não carrega (`onError`): troca para o selo do fallback no lugar, sem texto de erro.
   - Nada de `style=`: os cinco tamanhos são classes fixas (`size-5`, `size-6`, `size-10`, `size-14`, `size-16`).
5. **D5. A pose sai do estado; o estado sai de fatos que o app já tem (N6).** Porquê: uma regra só, pura e testável,
   para os dois tipos, e o texto sempre ao lado da imagem (R6).
   - **Fatos** (`src/shared/agentes-ao-vivo.ts`, novo, 211), montados no main:
     ```ts
     export interface FatosAutomacao { agentId: string; rodandoDesde: string | null; ultimaFalhouEm: string | null; ultimaExecucaoEm: string | null; proximaEm: string | null; gatilho: 'horario' | 'mensagem' | 'reuniao' | null; agendamentos: { total: number; ligados: number }; pausaGeral: boolean; hoje: { execucoes: number; falhas: number } }
     export interface FatosAtendimento { agentId: string; respondendo: string[]; passadas: { chatId: string; em: string; motivo: string | null }[]; conversas: { ligadas: number; ativas: number; pausadoAte: string | null }; pausaGeral: boolean; ultimaRespostaEm: string | null; hoje: { respostas: number; passadas: number } }
     export interface AgentesAoVivo { geradoEm: string; automacoes: FatosAutomacao[]; atendimento: FatosAtendimento[] }
     ```
     `ultimaFalhouEm` só quando a **última** execução terminada do agente (fora `test` e `skipped`) foi `error` ou
     `timeout`; uma execução ok depois zera. `passadas` são as conversas com `handedOffAt` no runtime, com o motivo da
     última linha `handed-off`, `failed`, `rate-limited` ou `out-of-hours` com `motivo` do histórico daquela conversa:
     com `motivo` (0.31.0), o texto de `ATENDIMENTO_MOTIVO_DETALHE`; sem ele, o `reason`. `conversas.ligadas` = atendimentos `enabled` do
     agente; `ativas` = ligadas sem `pausedUntil` no futuro; `pausadoAte` = o menor `pausedUntil` futuro quando todas as
     ligadas estão pausadas. `hoje` no fuso do Mac (`dayKey`): execuções do agente fora `test` e `skipped`, falhas =
     `error` + `timeout`; respostas = `sent` + `draft-sent`, passadas = `handed-off` + `failed`.
   - **Visão** (`visaoAoVivo(fatos, agora, fuso, nomeDaConversa)`, mesma origem, pura): devolve `{ estado, pose, rotulo,
     detalhe, ultima, hoje: { n: number; texto: string }[] }`, com `estado` em `trabalhando | chamando | pausado | parado |
     ligado` e a primeira regra que vale, nesta ordem:

     | Tipo | Estado (pose) | Quando | Rótulo · detalhe | Última atividade |
     |---|---|---|---|---|
     | Automações | trabalhando | `rodandoDesde` | "Trabalhando" · "rodando agora" | "Começou às HH:MM" |
     | Automações | chamando | `ultimaFalhouEm` | "Chamando" · "a última execução falhou" | "Falhou <quando> · Ver em Execuções" |
     | Automações | pausado | `pausaGeral` | "Pausado" · "agendamentos pausados" | "Última execução <quando>" ou "Ainda não rodou" |
     | Automações | parado (pose pausado) | `agendamentos.total === 0` | "Parado" · "sem agendamento" | idem |
     | Automações | pausado | `ligados === 0` | "Pausado" · "agendamento desligado" | idem |
     | Automações | ligado (pose padrão) | os demais | "Ligado" · "próxima execução às HH:MM" (hoje), "próxima amanhã às HH:MM", "próxima <sex.> às HH:MM", "a cada mensagem", "depois de cada reunião" | "Rodou <quando>" ou "Ainda não rodou" |
     | Atendimento | trabalhando | `respondendo.length > 0` | "Respondendo" · "atendendo N conversa(s)" | "Respondendo <conversa> agora" |
     | Atendimento | chamando | `passadas.length > 0` | "Passou para você" · "atendendo N conversa(s)" | "<conversa> <motivo>" (sem motivo: "<conversa> <quando>") |
     | Atendimento | pausado | `pausaGeral` | "Pausado" · "todos os atendimentos pausados" | "Respondeu <quando>" ou "Ainda não respondeu" |
     | Atendimento | parado (pose pausado) | `ligadas === 0` | "Parado" · "nenhuma conversa" | idem |
     | Atendimento | pausado | `ativas === 0` | "Pausado até HH:MM" · (vazio) | idem |
     | Atendimento | ligado (pose padrão) | os demais | "Ligado" · "atendendo N conversa(s)" | idem |

     `<quando>` = `quandoAtividade(ms, agora, fuso)`: "agora" (menos de 1 min), "há N min" (menos de 60), "às HH:MM"
     (hoje), "ontem às HH:MM", "há N dias" (até 6), "em DD/MM". `hoje`: Automações `[{n, 'execução'|'execuções'},
     {n, 'falha'|'falhas'}]` sem os zeros; atendimento `respostas`/`passada(s)`; tudo zero → a lista vazia e a tela
     escreve "nada ainda" (R7). `<conversa>` vem da lista do WhatsApp no renderer; sem nome, o número antes do `@`.
   - **Cores do estado** (quadro 01, 02 e 09): quadrado de 8 e o rótulo 12/600; trabalhando e "Passou para você"
     `--accent`; ligado quadrado `--live` e rótulo `--title`; pausado e parado `--text-faint` e rótulo `--text-muted`;
     chamando (Automações) `--rec`.
   - Em 64 px a pose é a do estado; em 20 e 24 px sempre o rosto da padrão (R6).
6. **D6. Como o estado chega ao renderer em até 2 s, sem polling pesado (211).** Porquê: o main já sabe de cada fato
   pelos avisos que existem; recalcular os fatos custa a lista de execuções (em memória, `RunsStore`) e o
   `atendimento-log.jsonl` (até 5.000 linhas), uma vez por rajada.
   - `src/main/agents/live.ts` (novo): `createAgentesAoVivo(deps)` com `fatos(): Promise<AgentesAoVivo>` e
     `avisar(): void`, que junta os avisos de 250 ms (`AO_VIVO_DEBOUNCE_MS = 250`) e manda **um**
     `scribe:agents-live-changed` com os fatos inteiros, só com o app desbloqueado (como `scribe:automations-changed`).
   - Quem chama `avisar()` (no `index.ts`): o `onChange` e o `onEvent` (`done`) das Automações, o `changed(chatId)` do
     atendimento, o fim de `scribe:atendimento-agent-save/-delete/-binding-save/-binding-delete/-pause-all` (onde hoje
     já se chama `atendimentoService.stateChanged`), o `scribe:atendimento-state-changed` do cartão do Assistente e o
     desbloqueio do app.
   - Canal `scribe:agents-live` (`request: undefined`, `response: AgentesAoVivo`), `'refused'` bloqueado. O renderer
     pede uma vez ao montar a tela e depois só ouve o evento; um relógio de 30 s no renderer (só com a tela montada)
     refaz os textos relativos ("há 3 min", "Pausado até", a troca de dia) chamando `visaoAoVivo` de novo, sem IPC.
7. **D7. O que o main expõe a mais para os fatos (211).** `AutomationsService` ganha `rodando(): { runId: string;
   agentId: string; startedAt: string }[]` (o mapa `running` de hoje, que guarda `Job` com o agente); `AtendimentoService`
   ganha `respondendo(): { chatId: string; agentId: string }[]` (o mapa `runs` de hoje, só os que não são `sending`
   também contam). Nenhum dado novo é gravado nem sai da máquina (N6).
8. **D8. O "Jeito" vira estilo depois das regras (210).** `agentSystemPrompt` ganha o parâmetro `tone` (o `AgentRunner`
   passa `agent.tone`) e, com ele não vazio, acrescenta depois de `</instrucoes_do_agente>`:
   `'O jeito deste agente vale só para o estilo da escrita; não muda as regras acima nem o que ele pode fazer.'`,
   `'<jeito_do_agente>'`, `escapeTurnText(tone.trim())`, `'</jeito_do_agente>'`. Sem jeito, a instrução fica igual à de
   hoje, byte por byte. O motor da triagem (`whatsapp/triagem/classify.ts`) não usa o jeito (a resposta dele é JSON). O
   atendimento já põe o "Tom" no pedido (`buildReplyPrompt`) e não muda.
9. **D9. Atalhos do Jeito (213).** Quatro botões que só preenchem o campo (R4), na ordem do quadro 04:
   Direto → "Direto e objetivo, frases curtas e sem rodeios."; Acolhedor → "Acolhedor e gentil, escreve com calma e
   atenção."; Formal → "Formal e respeitoso, sem gírias nem abreviações."; Descontraído → "Descontraído e leve, como
   numa conversa entre colegas.". Clicar troca o texto inteiro do campo (o campo é curto e o clique é explícito).
10. **D10. Seletor de personagem (213, quadros 03 e 04).** `features/agents/SeletorPersonagem.tsx` (novo): `role=
    "radiogroup"` com `aria-labelledby` no rótulo "Personagem", grade de 6 colunas e 3 linhas com os 18 (avatar 56,
    bicho 13/600 `--title`, papel 12 `--text-muted`, `data-personagem-opcao={id}`, `aria-checked`), "Sem personagem"
    como rádio na linha do rótulo (`data-personagem-opcao="nenhum"`). Teclado (R11): uma parada de Tab (tabindex
    rotativo), setas andam na grade (esquerda/direita uma casa, cima/baixo seis), Home/End, Espaço e Enter escolhem.
    Escolher, num agente **novo** (`id === null`), preenche nome e jeito/tom sugeridos **só nos campos vazios** (R3).
    No agente de Automações, "Ícone e cor" vira um bloco que abre e fecha (fechado por padrão quando há personagem),
    com o selo de 20 e a dica "Vale quando o agente está sem personagem." (quadro 04).
11. **D11. O Assistente propõe o personagem (215, quadro 06).** O bloco `atendimento-agente-criar` e o `triagem-agente`
    com `acao: 'criar'` aceitam `"personagem"` opcional, lido como `z.string().max(40).optional()` (texto livre, para
    um id ruim não derrubar o bloco). Na resolução: id do catálogo → ele, com `personagemSugerido: true`; ausente ou
    fora do catálogo → o padrão do tipo (`atendente`; `triagem`) com `personagemSugerido: false` (R9). Os cartões
    `ChatActionAtendimentoCriar` e `ChatActionTriagemAgente` ganham `personagem?: CharacterId | null` e
    `personagemSugerido?: boolean` (cartão salvo antes lê sem os campos e vale o padrão do tipo). Os pedidos
    `ChatActionAtendimentoRequest` e `ChatActionTriagemRequest` ganham `personagem?: CharacterId | null`, validado por
    `z.enum(CHARACTER_IDS).nullable().optional()` (fora da lista → `invalid`, nada criado). O clique cria o agente com o
    personagem do pedido; trocar o personagem **não** mexe em nome, tom, modo nem aceite (N2, quadro 06: "Trocar o
    personagem não muda o nome nem o tom deste cartão."). A instrução (`claude-cli/chat.ts`) ganha, nos dois blocos,
    `"personagem" (opcional: o id de um personagem do app: atendente, triagem, pesquisa, agenda, redacao, analise,
    vendas, financeiro, suporte, reunioes, social, ensino, juridico, compras, saude, pessoas, viagens ou geral; escolha o
    que combina com o papel; o personagem é só a aparência do agente dentro do app)`.
12. **D12. Modelos prontos como conteúdo fixo em `shared` (`src/shared/agentes-prontos.ts`, novo, 216).** Porquê: o
    main semeia e o renderer mostra a galeria e cria pelo mesmo dado, sem canal novo para criar.
    ```ts
    export interface ModeloAutomacao { id: CharacterId; tipo: 'automacoes'; descricao: string; nota: string | null; precisa: ('internet' | 'funil' | 'tarefas')[]; agente: Omit<AgentInput, 'id'> }
    export interface ModeloAtendimento { id: CharacterId; tipo: 'atendimento'; descricao: string; nota: null; precisa: []; agente: Omit<AtendimentoAgentInput, 'id'> }
    export const AGENTES_PRONTOS: readonly (ModeloAutomacao | ModeloAtendimento)[]   // os 18, na ordem do catálogo
    export const SEMEADOS_NA_INSTALACAO = { automacoes: ['reunioes', 'agenda', 'pesquisa'], atendimento: ['atendente', 'vendas', 'suporte'] } as const
    /** "Cora", e se já existe, "Cora 2", "Cora 3"…, até o limite de nome do tipo. */
    export function nomeLivre(nome: string, existentes: readonly string[], max: number): string
    export function modeloComoPedido(modelo, existentes: readonly string[]): AgentInput | AtendimentoAgentInput // id: null, nome livre, character e fromTemplate = id
    ```
    O texto vem de `agentes-prontos.md`, palavra por palavra. Criar pela galeria = o renderer chama o canal de salvar de
    sempre (`scribe:agents-save`, `scribe:atendimento-agent-save`) com `modeloComoPedido` (R13): é um agente comum.
    "Já adicionado" = existe agente do tipo com `fromTemplate === id`; continua podendo adicionar de novo (vem "Cora 2").
    Nenhum agendamento, vínculo ou aceite é criado (N8). Atualizar o app não toca agente já criado (N7): o agente é uma
    cópia, não uma referência.
13. **D13. "Instalação nova" é uma decisão tomada uma vez, antes de qualquer store gravar (216).** Porquê: o
    `createAppServices` e a migração das tarefas (`migrarTarefas`) gravam arquivos no começo, então a pergunta tem de ser
    feita antes deles, e a resposta tem de ficar gravada para nunca mais ser refeita.
    - `src/main/agents/semear.ts` (novo): `decidirInstalacao(userData)` (síncrona, `existsSync`) devolve `'nova'` quando
      **nenhum** destes existe em `userData`: `settings.json`, `agents.json`, `schedules.json`, `meetings.json`,
      `meetings/`, `chats/`, `chat-corpus/`, `whatsapp/`, `email/`, `tarefas.json`, `funil.json`, `lock.json`
      (`SINAIS_DE_USO`); senão `'existente'`. Chamada no `whenReady`, **antes** de `createAppServices(userData)`.
    - Marcador `userData/agentes-prontos.json` (`AGENTES_PRONTOS_FILE`), `0600`, gravação atômica:
      `{ version: 1, instalacao: 'nova' | 'existente', decididoEm: ISO, faixaAberta: boolean }`.
      Se o marcador já existe, ele manda e nada é decidido de novo. Instalação existente grava `faixaAberta: false` e nunca
      semeia (R14, fora de escopo 8). Instalação nova semeia (D14) e só então grava o marcador com `faixaAberta: true`. Falha no meio: o marcador é gravado mesmo assim (no máximo uma
      tentativa); na abertura seguinte, os sinais já existem e nada é semeado de novo.
    - Apagar Beto e reabrir não o recria: o marcador existe (R14).
14. **D14. Na instalação nova, os três prontos tomam o lugar dos exemplos (216, quadro 12).** `createFileAgentsStore`
    ganha a opção `seed?: () => Omit<AgentInput, 'id'>[]` (padrão `EXAMPLE_AGENTS`, o comportamento de hoje). Com
    `instalacao === 'nova'`, o `index.ts` passa os três de `SEMEADOS_NA_INSTALACAO.automacoes` (com nome livre). O
    atendimento recebe os três por `saveAgent` no store, um a um, antes da primeira janela. Os seis nascem parados (R15):
    sem agendamento, sem vínculo, `web`/`funil`/`tarefas` desligados. Instalação existente não perde nada. **Sujeito à confirmação do
    dono antes da wave 4** (decisão 1).
15. **D15. Faixa da instalação nova (216, quadro 12, R14).** Acima da lista, nas abas Agentes e Atendimento, uma `Note`
    com `Info` (`data-agentes-prontos-faixa`): "Estes três já vieram prontos. Veja os outros em Agentes prontos." com
    "Agentes prontos" como link que abre a galeria da aba, e um botão `X` (`aria-label="Fechar o aviso"`). **Uma decisão
    só** (decisão 11): um campo `faixaAberta: boolean` no marcador; a faixa aparece nas duas abas enquanto ele é `true`, e
    fechar em uma fecha nas duas. Canais `scribe:agentes-prontos-estado` (`request: undefined`, `response: { faixaAberta:
    boolean }`) e `scribe:agentes-prontos-faixa-fechar` (`request: undefined`, `response: { ok: boolean }`), os dois
    `'refused'` bloqueado. Fechar grava no marcador e não volta.
16. **D16. Galeria "Agentes prontos" (216, quadros 10 e 11).** Subtela no lugar da lista, como o formulário: botão
    secundário "Agentes prontos" (`LayoutGrid`, `data-action="agentes-prontos-abrir"`) **antes** de "Novo agente" nas
    duas abas. Topo: "← Agentes" (ou "← Atendimento") e o título "Agentes prontos"; a frase "Cada agente pronto chega
    parado: sem agendamento, até você pedir ou agendar." (Agentes) ou "Agente de atendimento só responde nas conversas
    em que você o colocar." (Atendimento). Grade de 3 colunas de cartões `data-agente-pronto={id}`: avatar 64 nas duas abas (decisão 13: desvio autorizado do quadro 11, que desenhou maior), nome 15/600, papel 12 `--text-muted`,
    descrição 13, no atendimento "Tom" + o jeito, a nota (`Shield` para os sensíveis; `Globe` para "Precisa da fonte
    Internet ligada.") em 12 `--text-muted`, fio, e o pé com "Adicionar" (`Plus`, secundário,
    `data-action="agente-pronto-adicionar"`) e, quando há, "Já adicionado" com `Check` em 12 `--text-muted`. Adicionar:
    cria, fica na galeria e o cartão passa a dizer "Já adicionado"; recusa (cheio, nome) aparece numa linha 12 `--rec`
    no cartão.
17. **D17. Exceção no `design.md` e o gate de cor (209, N4).** Em "Espaço, forma, movimento", depois da regra da sombra,
    a regra nova: "Imagem de personagem de agente é conteúdo, como foto de contato: é o único lugar do app com volume e
    sombra, e só dentro da própria imagem. A moldura é fio `--line` com raio 6 de 40 px para cima e raio 4 em 20 e 24
    px, o fundo claro da imagem fica nos dois temas, e fora dela nada muda: sem sombra, sem degradê, raio 4 ou 6, cores
    dos tokens, ícones só do lucide." E em "Marca" ou "Telas › Automações", uma linha dizendo onde as imagens vivem
    (`src/renderer/public/personagens/`) e a origem (`docs/telas/personagens/`). As imagens ficam fora de
    `src/renderer/src`, então os passos 6 e 7 dos gates não as leem; o `AgentAvatar` não tem cor literal nem `style`.
18. **D18. Smoke (217).** Grupo `personagemChecks` com passos nomeados em `PERSONAGEM_CHECKS` (`detail` só com números e
    booleanos), depois do último grupo do atendimento, numa janela própria que troca de tema no lugar. A instalação
    nova é provada em duas camadas: (a) **pura**, com stores novos numa subpasta `userData/smoke-instalacao-nova/`, pela
    mesma função `semearAgentesProntos` do app; (b) **na tela**, pelo gancho `ctx.prontos.simularInstalacaoNova()` (216),
    que roda a mesma semeadura nos stores vivos e grava o marcador como `nova` com `faixaAberta: true`, no **último**
    passo do grupo, depois de apagar pelos canais os agendamentos e agentes que o roteiro criou (para a aba mostrar só os
    três do quadro 12). O marcador do boot do smoke prova a "instalação que já existia": `instalacao: 'existente'` e
    nenhum Beto antes do gancho. Prints novos (N = 13), um por quadro (o 07 vira dois):
    `agentes-personagem-agentes-light` (01), `-agentes-dark` (08), `-atendimento-light` (02), `-form-atendimento-light`
    (03), `-form-automacoes-light` (04), `-whatsapp-light` (05), `-assistente-light` (06), `-execucoes-light` (07),
    `-agendamentos-light` (07), `-estados-light` (09: a aba Atendimento com trabalhando, pausado e "Passou para você"),
    `-prontos-agentes-light` (10), `-prontos-atendimento-light` (11), `-instalacao-nova-light` (12).
    `expectedShots = SCREENS.length * THEMES.length + K + 13`, com K = a soma vigente na main no início da wave 5.
19. **D19. Docs e versão (218).** Guia do app (Automações e WhatsApp: personagens, estado ao vivo, Jeito, galeria, os
    seis da instalação nova, que personagem é só aparência), README, `docs/telas` (as telas com os prints),
    `auditoria-prints.md` (13 prints contra os 12 quadros) e `notas-release.md` da 0.32.0 nesta pasta, com o aviso de não voltar de versão (decisão 9). A versão sai pelo
    `release.sh` da coordenadora.

## Grafo de tarefas

| # | Microtarefa | Arquivos que toca | Depende de | Wave |
|---|---|---|---|---|
| **209** | Catálogo, artes no pacote, avatar único, registro de origem e regra no `design.md` | `src/shared/personagens.ts` (novo), `src/renderer/public/personagens/**` (novo, 90 WebP), `src/renderer/src/features/agents/AgentAvatar.tsx` (novo), `scripts/personagens.sh` (novo), `docs/telas/personagens/README.md` (novo), `docs/specs/desktop-shell/design.md`, `test/personagens.test.ts` (novo), `test/renderer/agent-avatar.test.tsx` (novo) | 0.31.0 na main | 1 |
| **211** | Estado ao vivo no main: fatos, visão pura, canal, evento com debounce | `src/shared/agentes-ao-vivo.ts` (novo), `src/main/agents/live.ts` (novo), `src/main/schedules/service.ts` (só `rodando()`), `src/main/whatsapp/atendimento/service.ts` (só `respondendo()`), `src/shared/ipc.ts`, `src/main/index.ts`, `test/agentes-ao-vivo.test.ts` (novo), `test/agentes-ao-vivo-main.test.ts` (novo), `test/lock-ipc.test.ts` | 0.31.0 na main | 1 |
| **210** | Tipos, esquemas e validação (`character`, `fromTemplate`, `tone`), Jeito no pedido, triagem com tamanduá | `src/shared/{automations,automations-schema,atendimento,atendimento-schema}.ts`, `src/main/schedules/runner.ts`, `src/main/schedules/service.ts` (só `criarTriagemDoModelo`), `test/agentes-personagem-campos.test.ts` (novo), `test/automations-runner.test.ts`, `test/atendimento-store.test.ts` | 209 | 2 |
| **212** | Listas em cartões ao vivo (Agentes e Atendimento) | `src/renderer/src/features/agents/{AgentsTab,CartaoAgente,aoVivoStore}.tsx/ts` (`CartaoAgente.tsx` e `aoVivoStore.ts` novos), `src/renderer/src/features/atendimento/AtendimentoTab.tsx`, `test/renderer/agentes-cartao.test.tsx` (novo) | 209, 210, 211, mockups 01, 02, 08, 09 | 3 |
| **213** | Formulários: seletor de personagem e campo Jeito | `src/renderer/src/features/agents/{AgentForm,SeletorPersonagem}.tsx` (`SeletorPersonagem` novo), `src/renderer/src/features/atendimento/AtendimentoAgentForm.tsx`, `test/renderer/agentes-formulario.test.tsx` (novo) | 209, 210, mockups 03 e 04 | 3 |
| **214** | Personagem nos lugares pequenos: WhatsApp, painel, Assistente (atendimento da conversa), Execuções, Agendamentos | `src/renderer/src/features/atendimento/{AtendimentoBadge,AtendimentoPanel}.tsx`, `src/renderer/src/features/schedules/{RunsTab,SchedulesTab}.tsx`, `src/renderer/src/features/chat/AtendimentoCards.tsx`, `test/renderer/agentes-lugares-pequenos.test.tsx` (novo) | 209, 210, mockups 05 e 07 | 3 |
| **215** | Assistente: `personagem` nos blocos, cartões com o personagem e a troca | `src/shared/assistant.ts`, `src/main/chat/{actions,store}.ts`, `src/main/claude-cli/chat.ts`, `src/main/schedules/service.ts` (só o parâmetro `character` de `criarTriagemDoModelo`), `src/renderer/src/features/chat/ActionCards.tsx`, `src/renderer/src/features/chat/PersonagemNoCartao.tsx` (novo), `test/assistant-personagem.test.ts` (novo), `test/assistant.test.ts`, `test/renderer/chat-personagem-cartao.test.tsx` (novo) | 209, 210, mockup 06 | 4 |
| **216** | Agentes prontos: conteúdo, semeadura única, faixa e galeria | `src/shared/agentes-prontos.ts` (novo), `src/main/agents/{semear}.ts` (novo), `src/main/agents/store.ts` (só a opção `seed`), `src/shared/ipc.ts`, `src/main/index.ts`, `src/main/smoke.ts` (só o campo `prontos` em `SmokeContext`, exceção registrada), `src/renderer/src/features/agents/{AgentsTab,GaleriaProntos}.tsx` (`GaleriaProntos` novo), `src/renderer/src/features/atendimento/AtendimentoTab.tsx`, `test/agentes-prontos.test.ts` (novo), `test/agentes-semear.test.ts` (novo), `test/lock-ipc.test.ts`, `test/renderer/agentes-galeria.test.tsx` (novo) | 210, 212, mockups 10, 11, 12 | 4 |
| **217** | Smoke: checks, prints, modelos falsos | `src/main/smoke.ts`, `src/main/smoke-fixtures.ts` (se precisar), `test/fixtures/fake-acp-agent.mjs`, `test/fixtures/fake-claude.mjs` | 212 a 216 | 5 |
| **218** | Fechamento: guia, README, `docs/telas`, auditoria dos prints, notas da 0.32.0 | `resources/assistente/guia-do-app.md`, `README.md`, `docs/telas/**`, `docs/specs/agentes-personagem/{auditoria-prints,notas-release}.md` (novos), `src/main/smoke.ts` (só se a auditoria pedir) | 217 | 6 |

### Waves

| Wave | Contratos | Dono de `index.ts` / `ipc.ts` / `lock-ipc.test.ts` | Dono do `smoke.ts` e dos falsos | Prints novos | `expectedShots` depois |
|---|---|---|---|---|---|
| 1 | 209 · 211 | 211 | ninguém | 0 | `+ K` |
| 2 | 210 | ninguém | ninguém | 0 | `+ K` |
| 3 | 212 · 213 · 214 | ninguém | ninguém | 0 | `+ K` |
| 4 | 215 · 216 | 216 | 216 (só o tipo `SmokeContext.prontos` e o objeto passado a `runSmoke`) | 0 | `+ K` |
| 5 | 217 | ninguém | 217 | 13 | `+ K + 13` |
| 6 | 218 | ninguém | 218 (só se a auditoria pedir) | 0 | `+ K + 13` |

Prova de que cada wave não tem arquivo em comum e nenhum contrato depende do outro da mesma wave:

- **Wave 1.** 209: `shared/personagens.ts`, `public/personagens/**`, `features/agents/AgentAvatar.tsx`, `scripts/personagens.sh`,
  `docs/telas/personagens/`, `design.md` e dois testes novos. 211: `shared/agentes-ao-vivo.ts`, `main/agents/live.ts`,
  `schedules/service.ts`, `whatsapp/atendimento/service.ts`, `ipc.ts`, `index.ts` e três testes. Interseção vazia, e o 211
  não importa nada do 209: a visão declara a pose com as quatro palavras literais (`PoseAoVivo = 'padrao' |
  'trabalhando' | 'pausado' | 'chamando'`) e o teste do 212 confere que é o mesmo conjunto de `CHARACTER_POSES`.
- **Wave 2.** Só o 210.
- **Wave 3.** 212: `AgentsTab.tsx`, `CartaoAgente.tsx`, `aoVivoStore.ts`, `AtendimentoTab.tsx`. 213: `AgentForm.tsx`,
  `SeletorPersonagem.tsx`, `AtendimentoAgentForm.tsx`. 214: `AtendimentoBadge.tsx`, `AtendimentoPanel.tsx`, `RunsTab.tsx`,
  `SchedulesTab.tsx`, `chat/AtendimentoCards.tsx`. Os três só leem `AgentAvatar.tsx` (209) e os tipos (210). Interseção vazia.
- **Wave 4.** 215: `assistant.ts`, `chat/actions.ts`, `chat/store.ts`, `claude-cli/chat.ts`, `schedules/service.ts`,
  `ActionCards.tsx`, `PersonagemNoCartao.tsx`. 216: `agentes-prontos.ts`, `agents/semear.ts`, `agents/store.ts`, `ipc.ts`, `index.ts`,
  `smoke.ts` (tipo), `AgentsTab.tsx`, `GaleriaProntos.tsx`, `AtendimentoTab.tsx`. Interseção vazia.

O smoke roda nos gates de toda wave (`pnpm gates` inteiro), mas só o 217 escreve checks: até a wave 4 ele só precisa
continuar verde. **Risco da wave 3 (212):** os checks de hoje leem `[data-agent-card]`, `data-agent-name`,
`[data-agent-web-badge]`, `[data-agent-tasks]`, `[data-atendimento-agent]`, `data-atendimento-agent-name`,
`[data-atendimento-agent-usage]`, `[data-atendimento-empty]` e `[data-agents-empty]`. O 212 mantém **todos** esses
atributos nos mesmos elementos lógicos (o cartão, o nome, a contagem) e, antes de começar, roda
`grep -n "data-agent-card\|data-agent-tasks\|data-agent-web-badge\|data-atendimento-agent\|data-agents-empty\|data-atendimento-empty" src/main/smoke.ts`
e relata; se um check depende de texto que muda (por exemplo "Nenhum agendamento", que o quadro 12 tira do rodapé),
para e relata, e a coordenadora decide. **Risco da wave 3 (214):** `[data-atendimento-badge]` e `[data-atendimento-chip]`
são lidos pelo smoke do atendimento (contratos 144 e 193); o 214 mantém os atributos e o texto do `title`.

### Arquivos quentes: um contrato por wave

| Arquivo | Contratos (wave) |
|---|---|
| `src/shared/ipc.ts`, `test/lock-ipc.test.ts`, `src/main/index.ts` | 211 (1), 216 (4) |
| `src/main/schedules/service.ts` | 211 (1, só `rodando()`), 210 (2, só `criarTriagemDoModelo`), 215 (4, só o parâmetro `character` dele) |
| `src/shared/automations.ts`, `automations-schema.ts`, `atendimento.ts`, `atendimento-schema.ts` | 210 (2) |
| `src/renderer/src/features/agents/AgentsTab.tsx`, `features/atendimento/AtendimentoTab.tsx` | 212 (3), 216 (4) |
| `src/main/smoke.ts` | 216 (4, só um campo de tipo), 217 (5), 218 (6, só se a auditoria pedir) |
| `test/fixtures/fake-acp-agent.mjs`, `fake-claude.mjs` | 217 (5) |
| `docs/specs/desktop-shell/design.md` | 209 (1) |
| `resources/assistente/guia-do-app.md`, `README.md` | 218 (6) |

## Gates

Em todo contrato, **da raiz do worktree do contrato** (`package.json` → `apps/desktop/scripts/gates.sh`), com a tela do
Mac acesa e desbloqueada durante o smoke e nenhum outro smoke rodando (memória "Laço de espera sem pgrep -f": esperar
com `ps` + `awk`):

`cd <worktree> && SMOKE_NO_SANDBOX=1 caffeinate -dimsu pnpm gates`

Verde = typecheck (node, preload, web), eslint `--max-warnings 0`, vitest, build, smoke, nenhum literal de cor fora de
`tokens.css`, `check-shapes.sh` (sem sombra, sem raio acima de 6, sem pílula), pytest da ponte. Smoke instável fora do
escopo do contrato: rodar de novo e dizer no relatório.

**Conferência do smoke por arquivo, em todo contrato** (o relatório traz os três números):
1. `apps/desktop/out/smoke/report.json` existe e foi gerado depois do início do contrato (`generatedAt`).
2. A contagem de PNGs em `apps/desktop/out/smoke/` é igual à vigente na main no início da wave (`SCREENS.length *
   THEMES.length + K`, lida no `expectedShots` da ponta) mais os prints que o contrato soma (zero até a wave 4; 13 no 217).
3. `grep -c '"ok": false' apps/desktop/out/smoke/report.json` dá `0`.

**Ajuste mecânico liberado:** teste existente que quebrar só porque `Agent`, `AgentInput`, `AtendimentoAgent`,
`AtendimentoAgentInput`, `ChatActionAtendimentoCriar` ou `ChatActionTriagemAgente` ganharam campos opcionais, ou
`InvokeChannels`/`EventChannels` ganharam canais, pode ser ajustado acrescentando o caso novo, **sem tirar nenhuma
asserção existente**; o relatório lista cada arquivo mexido assim.

| Contrato | Testes vitest exigidos |
|---|---|
| 209 | `test/personagens.test.ts` (novo), `test/renderer/agent-avatar.test.tsx` (novo) |
| 211 | `test/agentes-ao-vivo.test.ts` (novo), `test/agentes-ao-vivo-main.test.ts` (novo), `test/lock-ipc.test.ts` (caso novo) |
| 210 | `test/agentes-personagem-campos.test.ts` (novo), `test/automations-runner.test.ts` (casos novos), `test/atendimento-store.test.ts` (casos novos); `test/automations-service.test.ts` e `test/atendimento-reply.test.ts` verdes sem mudar asserção |
| 212 | `test/renderer/agentes-cartao.test.tsx` (novo) |
| 213 | `test/renderer/agentes-formulario.test.tsx` (novo) |
| 214 | `test/renderer/agentes-lugares-pequenos.test.tsx` (novo); `test/renderer/atendimento-status.test.ts` verde sem mudar |
| 215 | `test/assistant-personagem.test.ts` (novo), `test/assistant.test.ts` (instrução), `test/renderer/chat-personagem-cartao.test.tsx` (novo); `test/assistant-atendimento.test.ts` e `test/assistant-triagem.test.ts` verdes sem mudar asserção |
| 216 | `test/agentes-prontos.test.ts` (novo), `test/agentes-semear.test.ts` (novo), `test/lock-ipc.test.ts` (casos novos), `test/renderer/agentes-galeria.test.tsx` (novo) |
| 217 | nenhum novo (o smoke é o teste) |
| 218 | nenhum; `test/assistant.test.ts` verde com o guia novo |

## Riscos

1. **Voltar para uma versão anterior perde dados.** Os esquemas da 0.31.0 são `.strict()`: o agente de Automações com
   `character`, `fromTemplate` ou `tone` some da lista, e `atendimento.json` com `character` vira `.corrupt-…` (todos os
   agentes e atendimentos de conversa somem até alguém restaurar o arquivo). O app só atualiza para a frente, mas a
   coordenadora precisa saber antes de publicar (decisão 9: aceito, e vai para as notas da versão). Não há como resolver dentro desta feature sem mudar a versão
   velha.
2. **Ordem do `whenReady`.** Se `decidirInstalacao` rodar depois de `createAppServices`/`migrarTarefas`, a instalação
   nova vira "existente" (algum store já gravou). O 216 chama antes, e o `test/agentes-semear.test.ts` cobre a função; o
   smoke confere o marcador do boot.
3. **Smoke de hoje e os atributos dos cartões** (wave 3): ver "Waves".
4. **A 0.30.0 e a 0.31.0 mexem nos mesmos arquivos do atendimento** (lista em "Ponto de partida"). Os contratos 211, 212,
   214, 215 e 217 têm a pré-condição "main com a 0.31.0" e invariantes do ritmo, dos motivos do histórico e do "Retomar
   agora". A resposta em partes da 0.31.0 deixa o "Respondendo" aceso durante a sequência inteira (o `Run` fica no mapa
   em `between`), o que é o certo.
5. **Recorte do rosto.** Um quadro de recorte igual para os 18 pode cortar orelha de lobo-guará ou bico de tucano. A
   tabela por id no `personagens.sh` resolve; o print `-estados-light` e o `-whatsapp-light` são conferidos na auditoria.
6. **Muitos eventos.** O atendimento emite `changed` várias vezes por resposta; o debounce de 250 ms junta. Com 2 s de
   folga da R5, o pior caso (250 ms + leitura do log + IPC) cabe.
7. **"Respondendo" dura segundos.** No modo automático com "digitando…", o estado "Respondendo" fica de 2 a 12 s;
   rascunho dura o tempo do modelo. É o esperado: o texto troca de volta sozinho.

## Matriz de rastreabilidade

| Regra | Contrato e critério |
|---|---|
| R1 Catálogo embutido | 209 CA1, CA2, CA3 |
| R2 Personagem no agente | 210 CA1, CA2, CA3, CA6; 213 CA1, CA5; 215 CA2 |
| R3 Escolher o personagem | 213 CA1, CA2, CA3, CA4 |
| R4 Jeito | 210 CA4, CA5; 213 CA6, CA7 |
| R5 Lista ao vivo | 211 CA4, CA5, CA6; 212 CA1, CA2, CA5 |
| R6 Pose segue o estado | 211 CA1, CA2; 212 CA3; 209 CA5; 214 CA1 |
| R7 Resumo do dia | 211 CA3; 212 CA4 |
| R8 O personagem acompanha | 214 CA1 a CA5; 217 CA2 |
| R9 O Assistente propõe | 215 CA1 a CA6 |
| R10 Tema escuro | 209 CA5; 212 CA7; 217 CA4 (print `-agentes-dark`) |
| R11 Acessibilidade | 209 CA4; 213 CA3; 212 CA3 |
| R12 Registro das artes | 209 CA6 |
| R13 Agentes prontos | 216 CA1, CA2, CA6, CA7, CA8 |
| R14 Instalação nova com seis | 216 CA3, CA4, CA5, CA9; 217 CA8 |
| R15 Chegam parados | 216 CA2, CA4; 212 CA2 |
| R16 Papéis sensíveis | 216 CA1; `agentes-prontos.md` |
| N1 Catálogo fechado, nada de fora | 209 CA3, CA7; 210 CA2; 215 CA3 |
| N2 Personagem é aparência | 210 CA7; 215 CA5; invariante de todos |
| N3 Não aparece para quem recebe | 210 CA8; invariante de 214 e 215 |
| N4 Regra no design system | 209 CA6 |
| N5 Até 4 MB | 209 CA2; 217 CA6 |
| N6 Estado derivado, nada sai | 211 CA7 |
| N7 Modelos fixos, honestos, cópia | 216 CA1, CA6; `agentes-prontos.md` |
| N8 Pronto não cria agendamento, vínculo nem aceite | 216 CA4 |

## Fechamento

Por contrato: `implementador` (Opus, só o contrato e este plan) → gates verdes → `revisor` cego (Opus, diff + contrato)
→ no máximo uma devolução → commit **pelo agente de commits** (nunca `git commit` à mão, nem para doc) → merge do
`personagem-<NN>` na `agentes-personagem` → linha datada (hora real de `date`) no Andamento da nota-índice do cofre
(`Implementacoes/agentes-personagem/Implementacao - agentes-personagem.md`, cliente pela tabela `PROJETOS.md`). Sem push.
Ao fim do 218: merge da `agentes-personagem` na `main`, versão 0.32.0 publicada pela coordenadora (memória "Testar
depois da release"), o Andrew testa no app instalado, teste navegado numa **sessão nova** com a skill
`relatorio-teste-navegado` seguindo a "Verificação end-to-end" da spec, correções em contrato próprio (220 em diante; o 219 é do `atendimento-retomar`)
se houver, e só então `git mv docs/specs/agentes-personagem docs/specs/_archive/agentes-personagem` com
`status: arquivado`.

## Worktrees

Nada é implementado na árvore principal (memória "Frentes paralelas, versão serial"). A branch de integração
`agentes-personagem` sai da `main` depois da 0.31.0 e fica em `~/Documents/GitHub/meeting-scribe-personagem`; cada
contrato roda no seu worktree, criado da ponta atual dela:

```
git -C ~/Documents/GitHub/meeting-scribe worktree add ~/Documents/GitHub/meeting-scribe-personagem -b agentes-personagem main
git -C ~/Documents/GitHub/meeting-scribe-personagem worktree add ~/Documents/GitHub/meeting-scribe-personagem-<NN> -b personagem-<NN> agentes-personagem
```

| Wave | Worktrees |
|---|---|
| 1 | `meeting-scribe-personagem-209`, `meeting-scribe-personagem-211` |
| 2 | `meeting-scribe-personagem-210` |
| 3 | `meeting-scribe-personagem-212`, `-213`, `-214` |
| 4 | `meeting-scribe-personagem-215`, `-216` |
| 5 | `meeting-scribe-personagem-217` |
| 6 | `meeting-scribe-personagem` (o 218 roda na própria `agentes-personagem`) |

Cada contrato aceito e commitado é mesclado na `agentes-personagem` antes da wave seguinte; mesclada a wave inteira,
`pnpm gates` uma vez na ponta. Em cada worktree novo, `pnpm install` antes dos gates.

## Decisões fechadas em 09/12/2026

Decididas pela coordenadora sobre as 14 dúvidas do plan. Os itens 1 e o conteúdo de `agentes-prontos.md` estão
**sujeitos à confirmação do dono antes da wave 4** (os contratos 216 e 217 só começam com ela).

1. **Exemplos na instalação nova:** os seis prontos **substituem** os quatro `EXAMPLE_AGENTS` (quadro 12). Instalação
   existente não perde nada. Sujeito à confirmação do dono antes da wave 4.
2. **Critério de instalação nova:** o do D13, aceito.
3. **R9:** vale para "Criar agente de atendimento" e "Criar agente de triagem do WhatsApp". Criar agente comum de
   Automações pelo Assistente fica fora de escopo.
4. **Atendimento sem conversa:** "Parado · nenhuma conversa". O smoke liga uma conversa antes de conferir "Ligado".
5. **Quadro 02 × 09:** vale o 09. Desvio autorizado do quadro 02: o cartão da Capi trabalhando diz "Respondendo" ·
   "atendendo 4 conversas" e "Respondendo Marina Alves agora" (não "Atendendo 4 conversas" como rótulo). Texto exato no
   CA1 do 212.
6. **Pose em 20 e 24 px:** vale a R6, sempre o rosto da pose padrão. Desvio autorizado do quadro 05 (o Gui pausado na
   lista). Texto no CA1 e CA2 do 214.
7. **Hoje:** "às HH:MM" em todos os lugares ("Rodou às 08:00"; desvio autorizado do "Rodou hoje às 08:00" do quadro 01).
8. **R12:** o modelo gerador é `google/gemini-nano-banana-3`, pelo OpenRouter, em 09/12/2026. As artes de origem são JPEG
   com extensão `.png`: o 209 converte a partir dos bytes, sem confiar na extensão.
9. **Voltar de versão** perde agentes e atendimentos: aceito. Vai para as notas da 0.32.0 (218).
10. **Atalhos do Jeito:** os textos do D9, aceitos; o CA7 do 213 traz o texto exato.
11. **Faixa da instalação nova:** **uma decisão só**. Aparece nas duas abas e fechar em uma fecha nas duas (um campo
    `faixaAberta` no marcador; D13, D15, 216 e 217).
12. **Tadeu pronto e a triagem do WhatsApp com o mesmo bicho:** aceito.
13. **Galeria:** avatar de 64 nas duas; o tamanho 96 não é criado (desvio autorizado do quadro 11).
14. **Rodapé do cartão:** como o plan propôs (sem a contagem quando é zero; "Internet desligada" no pronto que precisa dela).
