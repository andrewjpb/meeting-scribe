# Contrato 249 — Documentação e desenho com o nome novo

Feature: nome-lap-workspace · Versão: 0.36.0 · Wave: 3 · Depende de: 244 a 248
Requisitos da spec: R18, R19 e R20. Caminhos relativos à **raiz do repositório**.

## Pré-condições
- Spec e desenho aprovados em 31/12/2026. Os contratos 244 a 248 estão na base. Nenhum código muda aqui.
- Contagens feitas em 31/12/2026 sobre os arquivos versionados, com as quatro grafias (`LAP Reuniões`, `LAP Reunioes`,
  `LAP-Reunioes`, `Meeting Scribe`). Não há nenhuma ocorrência com o "õ" decomposto.

## Superfície

### Muda
| Grupo | Arquivos | Ocorrências | O que fazer |
|---|---|---|---|
| `README.md` | 1 | 10 | linhas 1, 5, 22, 92, 257, 258, 334, 349: nome novo; 183 e 245: "a pasta do app no seu Drive" |
| `docs/telas/README.md` | 1 | 4 | linhas 3, 7, 8, 76; o caminho `ds/lap-reunioes/` fica |
| `docs/telas/artboards/Sidebar*.dc.html` | 6 | 6 | a marca de cada barra (Raiz, Email, Config, Assistente, Funil, Redes); os artboards que as importam mudam junto |
| Artboards que repetem a marca | 42 | 65 | cada `>LAP Reuniões<`, mais o conteúdo de `Bloqueio` (`:55`) e de `WhatsAppRitmoConversa` |
| Artboards que citam o nome só no conteúdo | 7 | 10 | `ConfigContas` (texto do Drive), `ConfigGeral`, `ConfigGravacao`, `ConfigPlugins`, `ConfigSobre`, `RedesEditor`, `RedesPublicacoes` |
| `docs/telas/artboards/canvas.json` | 1 | 2 | `:4` → `Telas do LAP Workspace`; `:288` → `LAP Workspace Design System`; `namespace`, links e posições ficam |
| `docs/telas/ds/lap-reunioes/` | 22 | 25 | `README.md` (2) e 21 `preview.html` (`LapSymbol` tem 3: título e as duas marcas) |
| `docs/specs/desktop-shell/design.md` | 1 | 5 | `:1`, `:84`, `:85` (seção Marca) e `:134` |
| `docs/specs/desktop-shell/spec.md` | 1 | 1 | `:7` |
| `docs/specs/arquitetura-seguranca/` | 5 | 9 | `prd.md:1,8`; contratos `91` (`:37`, `:43`), `92` (`:43`, `:49`), `106` (`:59`) e `87` (`:44-45`, em que o nome quebra de linha e por isso não sai na busca) |
| `docs/specs/reuniao-compartilhar-arquivo/spec.md` | 1 | 1 | `:129` |
| `docs/specs/assistente-agenda/` | 2 | 7 | `spec.md:28` e `mockups/AssistenteAgenda.dc.html` (6) |

Regras da troca:
- `LAP Reuniões` → `LAP Workspace`; `LAP-Reunioes-` → `LAP-Workspace-`. No contrato 92, a cadeia assinada
  `LAP-Reunioes-update-v1` também passa a `LAP-Workspace-update-v1`: ainda não foi implementada.
- `ConfigPlugins.dc.html` mostra o nome da **pasta** da extensão. A pasta de verdade é `LAP Reunioes - Quem fala no Meet`, sem
  acento (`apps/desktop/src/shared/plugins.ts:38`): corrija para essa grafia, não para o nome novo.
- `ConfigArquivos.dc.html:45` (`~/Documents/Meeting Scribe`) fica: é a pasta de áudio.

### Seção Marca do `design.md` (R19)
- `:1` → `# Linguagem visual — LAP Workspace desktop (identidade LAP)`.
- `:84` → a marca ao lado do logo é "LAP Workspace"; medidas, cores e "LAP SOFTWARE" iguais.
- `:85` → este texto, com `APP_NAME` e o caminho em crase:

  > - **Nome:** o app se chama "LAP Workspace" em tudo que aparece: título da janela, menu do app, barra de menus,
  > notificações, Finder e Dock. Quem grava um nome próprio em Configurações › Marca vê o dele. O nome interno, que define a pasta
  > de dados e o item do Chaveiro, é outro e não muda (`APP_NAME` em `apps/desktop/src/main/index.ts`). Painel Sobre com
  > "© 2026 LAP Software & Consultoria".

  Não escreva o nome interno por extenso.

### README, seção "Publicar uma versão"
Além do nome, diga que o `pack` gera dois instaladores iguais, o de nome novo e uma cópia com o nome de compatibilidade, cada um
com o `.sha256`, e que os quatro arquivos vão para a release. Sem escrever o nome antigo.

### Não muda (registro do que foi feito com o nome antigo)
| Caminho | Motivo |
|---|---|
| `docs/specs/_archive/` (49 arquivos, 212 ocorrências) | N2 |
| `docs/specs/nome-lap-workspace/` | esta feature fala dos dois nomes |
| `docs/specs/desktop-shell/contracts/` (14, 37), `mockups/` (9, 89) e `design-v1-caderno.md` (1, 2) | contratos já entregues e desenhos da primeira versão: não são "abertos" (R20) |
| `docs/specs/agentes-topologia/` (3, 4) | o `plan.md:106` diz que os mockups aprovados, com a marca antiga, valem pelo desenho |
| `docs/telas/ds/lap-reunioes/` (nome da pasta) e `prova/` | N3 e app de prova da fase 0 |

## Critérios de aceite
- **CA1. README.** Dado `README.md`, quando roda `grep -cE 'LAP Reuni(õ|o)es|LAP-Reunioes|Meeting Scribe' README.md`, então sai
  `0`; o endereço `github.com/andrewjpb/meeting-scribe` e os nomes de pacote continuam.
- **CA2. Telas.** Dado `docs/telas/`, quando roda
  `git grep -nE 'LAP Reuniões|LAP Reunioes|LAP-Reunioes|Meeting Scribe' -- docs/telas`, então saem só `ConfigArquivos.dc.html`
  (a pasta de áudio) e as duas linhas de `ConfigPlugins.dc.html` com `LAP Reunioes - Quem fala no Meet`.
- **CA3. Marca nas barras.** Dado os seis `Sidebar*.dc.html` e os 42 artboards com marca própria, quando roda
  `grep -lE '>LAP Workspace<' docs/telas/artboards/*.dc.html | wc -l`, então sai `48`, e `LAP Software` continua ao lado, com a
  mesma caixa de antes.
- **CA4. Canvas válido.** Dado `canvas.json`, então `node -e "JSON.parse(require('fs').readFileSync('docs/telas/artboards/canvas.json','utf8'))"`
  sai 0 e `git diff --numstat` dele é `2 2`.
- **CA5. Só texto.** Dado os artboards, o design system e o mockup da agenda, então `git diff --stat` mostra o mesmo número de
  linhas acrescentadas e removidas em cada arquivo, e `git diff --word-diff` não mostra mudança de estilo, medida ou cor.
- **CA6. Artboards e app com a mesma frase.** Dado `ConfigContas`, `ConfigGravacao` e `RedesEditor`, então os textos são os do
  app: `…vão para a pasta do app no seu Drive.`, `Com a extensão do LAP Workspace no Chrome, …` e
  `Publica quando o LAP Workspace estiver aberto.`
- **CA7. `design.md`.** Dado o arquivo, então nenhuma das quatro grafias aparece, a seção Marca diz as três frases acima e as
  outras seções têm só a troca de `:134`.
- **CA8. Specs abertas.** Dado `docs/specs/arquitetura-seguranca`, `reuniao-compartilhar-arquivo` e `assistente-agenda`, então o
  `git grep` de CA2 nessas pastas sai vazio, e o contrato 87 diz `LAP Workspace;` no valor da quarentena.
- **CA9. Registro intacto.** Dado a tabela "Não muda", então `git diff --stat` não traz nenhum arquivo dela (em
  `docs/telas/ds/lap-reunioes/` muda o conteúdo, não o caminho).
- **CA10. Tokens.** Dado `docs/telas/ds/lap-reunioes/tokens.json`, então não muda e `test/export-tokens.test.ts` passa.
- **CA11. Aparência.** Dado `SidebarRaiz`, `Bloqueio`, `ConfigSobre` e um artboard no escuro, abertos no navegador, então "LAP
  Workspace" cabe em uma linha, sem cortar (o quadro 05 mede 110,7 px de 146 livres). Prova: a lista do que foi aberto, no
  relatório.

Este contrato não cria teste: quem o protege é o gate do contrato 250.

## Invariantes
- `src/main/index.ts:196` continua `const APP_NAME = 'Meeting Scribe'`, e `app.setName(APP_NAME)` (`:208`) continua antes de
  qualquer `getPath('userData')`. `test/branding.test.ts:219-228` passa sem edição desse caso.
- O identificador `com.lap.reunioes` (`scripts/pack.sh:60`) e o do auxiliar `com.lap.reunioes.calendar`, a pasta de dados
  (`~/Library/Application Support/Meeting Scribe`), o item do Chaveiro e os canais `scribe:` existentes não mudam.
- O item "Reuniões" da barra lateral, o ícone e a assinatura "LAP Software" não mudam (N4, N5).
- Regras do repositório: quem implementa não commita; textos em pt-BR com só a primeira letra maiúscula; nenhuma cor fora de
  `src/renderer/src/design/tokens.css`; nenhum segredo em arquivo, log ou teste; só dados fictícios em testes e no smoke.
- Nenhum arquivo de `apps/`, `extensions/` ou `services/` muda. Nenhum arquivo é renomeado ou movido.
- Links, ids, âncoras, nomes de componente e nomes de artboard ficam.

## Fora de escopo desta tarefa
- Publicar o canvas ou o design system no claude.ai: só o Andrew decide; aqui muda a fonte no repositório.
- Artboards novos da faixa e do alerta, `docs/images`, prints e notas (251). Script e lista de permitidas (250).
- Mockups das frentes 0.37.0 e 0.38.0, que vivem em outros worktrees (DT12). Não leia nem altere `.claude/worktrees/`.
- Textos do app e dos READMEs de `extensions/` e `services/` (244 a 246).

## Gates
Da raiz do repositório, os passos sem smoke de `apps/desktop/scripts/gates.sh`, todos verdes:

```bash
pnpm --filter @meeting-scribe/desktop typecheck
pnpm --filter @meeting-scribe/desktop lint
pnpm --filter @meeting-scribe/desktop test
pnpm --filter @meeting-scribe/desktop build
# literais de cor: tem de sair vazio
grep -rnE '#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(' apps/desktop/src/renderer/src --exclude=tokens.css
bash apps/desktop/scripts/check-shapes.sh apps/desktop/src/renderer/src
```

O smoke **não** roda neste contrato: roda uma vez por wave, na integração, com `pnpm gates` inteiro.

## Relatório esperado
1. Arquivos criados e alterados (caminhos), com uma linha do que mudou em cada um.
2. Saída resumida de cada gate (comando, código de saída, totais dos testes).
3. Uma linha por critério de aceite: atendido ou não, e onde está a prova (teste ou comando).
4. Dúvidas, linhas que não batiam com este contrato e qualquer ponto em que a instrução não pôde ser seguida ao pé da letra.
5. A tabela "Muda" com a contagem de depois, e qualquer arquivo com o nome antigo que não esteja em nenhuma das duas tabelas.
