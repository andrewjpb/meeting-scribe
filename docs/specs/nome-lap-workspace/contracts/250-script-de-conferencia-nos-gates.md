# Contrato 250 — Script de conferência do nome nos gates

Feature: nome-lap-workspace · Versão: 0.36.0 · Wave: 4 · Depende de: 249
Requisitos da spec: R21, com N2 e N3. Caminhos relativos a `apps/desktop/`, salvo indicação.

## Pré-condições
- Spec aprovada em 31/12/2026; não há tela. Os contratos 244 a 249 estão na base: o que sobrou do nome antigo sobrou de
  propósito.
- O `scripts/gates.sh` tem oito passos: typecheck, lint, test, build, smoke (`:23`), cor (`:36`), formas (`:46`) e WhatsApp
  (`:50`).

## Superfície
- `scripts/check-nome.sh` (novo), `scripts/nome-permitidos.txt` (novo) e `test/check-nome.test.ts` (novo, no molde de
  `test/check-shapes.test.ts`).
- `scripts/gates.sh`: passo novo **antes do smoke**, para falhar em segundos e não depois de minutos:

  | Hoje | Depois |
  |---|---|
  | 1/8 a 4/8 | 1/9 a 4/9 |
  | — | `step '5/9 nome antigo do app fora da lista de permitidas'` → `bash apps/desktop/scripts/check-nome.sh` |
  | 5/8 smoke, 6/8 cor, 7/8 formas, 8/8 WhatsApp | 6/9, 7/9, 8/9, 9/9 |

- Só o número citado em comentário: `scripts/check-smoke.mjs:1` e `test/gates-smoke-check.test.ts:1` (etapa 5 → 6),
  `scripts/check-shapes.sh:2` e `test/check-shapes.test.ts:1` (passo 7 → 8).

### As quatro grafias
Texto fixo, com maiúsculas e minúsculas como aqui: `LAP Reuniões`, `LAP Reunioes`, `LAP-Reunioes`, `Meeting Scribe`. A
primeira é procurada nas duas formas Unicode, "õ" composto (`c3 b5`) e decomposto (`6f cc 83`), e as duas contam como a mesma.
`lap-reunioes`, `com.lap.reunioes`, `meeting-scribe` e `LAP_REUNIOES_…` não são procurados: são identificadores (N3).

### `check-nome.sh [raiz] [lista]`
- Sem argumentos: a raiz do repositório e `scripts/nome-permitidos.txt`. Os argumentos existem para o teste.
- Procura com `git grep` em texto fixo, incluindo arquivos novos ainda não versionados (`--untracked`, que respeita o
  `.gitignore`) e pulando binários (`-I`). Roda com `LC_ALL=C` e `core.quotepath=off`, no bash 3.2 do macOS, sem dependência
  nova e sem rede.
- Achou ocorrência fora da lista: imprime em stderr uma linha por ocorrência, `caminho:linha: grafia`, ordenada por caminho e
  linha, e no fim
  `Nome antigo do app fora da lista de permitidas. Troque por "LAP Workspace" ou registre em apps/desktop/scripts/nome-permitidos.txt.`
  Sai 1. **Nunca imprime o conteúdo da linha**, só a grafia achada.
- Não achou: imprime `nenhum nome antigo fora da lista de permitidas` e sai 0.
- Lista que não existe, linha da lista fora do formato ou raiz que não é repositório git: mensagem em stderr e sai 2.

### Formato de `nome-permitidos.txt`
- UTF-8, uma permissão por linha; linha vazia e linha que começa por `#` são ignoradas. Cada grupo tem um comentário com o motivo.
- `caminho/` (termina em barra): a pasta inteira. `caminho/arquivo`: o arquivo inteiro.
- `caminho/arquivo | trecho`: só as linhas do arquivo que contêm o trecho, comparado como texto fixo depois de tirar os espaços
  das pontas. Sem curinga e sem expressão regular.

### O que entra na lista
| Motivo | Permissões |
|---|---|
| Registro do passado (N2 e contrato 249) | `docs/specs/_archive/`, `docs/specs/nome-lap-workspace/`, `docs/specs/desktop-shell/contracts/`, `docs/specs/desktop-shell/mockups/`, `docs/specs/desktop-shell/design-v1-caderno.md`, `docs/specs/agentes-topologia/mockups/`, `docs/specs/agentes-topologia/plan.md` com o trecho `mockups aprovados`, `prova/` |
| Nome interno | `src/main/index.ts` com `const APP_NAME = 'Meeting Scribe'`; `package.json` com `"productName"` e com `"description"`; `src/main/smoke.ts` com `packageName === 'Meeting Scribe'` e com `name === 'Meeting Scribe'`; `test/branding.test.ts` com `const APP_NAME` |
| Pasta de dados | `Application Support/Meeting Scribe` em `src/main/index.ts`, `src/shared/lock.ts` e `services/whatsapp-bridge/README.md` |
| Pasta de áudio | `src/main/audio-files/service.ts` (`DEFAULT_FOLDER_NAME` e `<documents>/Meeting Scribe`); `Documents/Meeting Scribe` em `src/shared/settings-defaults.ts`, `test/meeting-files.test.ts` e `docs/telas/artboards/ConfigArquivos.dc.html` |
| Pasta das extensões | `LAP Reunioes - ` em `src/shared/plugins.ts`, `src/main/plugins/save.ts`, `src/main/smoke.ts`, `test/plugins.test.ts`, `resources/assistente/guia-do-app.md` e `docs/telas/artboards/ConfigPlugins.dc.html` |
| Instalador de compatibilidade (R12, R13) | `LAP-Reunioes-` em `src/shared/updates.ts`, `scripts/pack.sh`, `test/updates.test.ts` e `test/pack-nome.test.ts` |
| Constantes do passado (R8, R9, R5) | `src/shared/branding.ts` com `OLD_BRAND_NAME` e com `OLD_APP_BUNDLE`; `test/google-drive.test.ts` com `LAP Reuniões` |
| Artboards das telas novas (contrato 251, mesma wave) | `docs/telas/artboards/AppAntigoFaixa.dc.html`, `docs/telas/artboards/AppAntigoAlerta.dc.html` |
| A própria conferência | `scripts/check-nome.sh`, `scripts/nome-permitidos.txt`, `test/check-nome.test.ts` |

Na lista, os caminhos são a partir da raiz (`apps/desktop/…`). A tabela foi montada antes dos contratos 244 a 249: rode o script
e ajuste. Ocorrência que **não** cabe em nenhum motivo da tabela não entra na lista: registre no relatório.

## Critérios de aceite
Prova: `test/check-nome.test.ts`, que monta um repositório git temporário (`git init`) para cada caso, salvo indicação.

- **CA1. Pega as quatro grafias.** Dado um arquivo com uma grafia por linha e lista vazia, quando roda, então sai 1 e o stderr
  tem quatro linhas `arquivo:N: <grafia>`.
- **CA2. Pega o "õ" decomposto.** Dado `'LAP Reuniões'.normalize('NFD')` num arquivo, então sai 1.
- **CA3. Não mostra o conteúdo.** Dado a linha `chave-ficticia-123 LAP Reuniões`, então nem stdout nem stderr contêm
  `chave-ficticia-123`.
- **CA4. Arquivo novo.** Dado um arquivo criado e não adicionado ao git, então é conferido; um arquivo do `.gitignore`, não.
- **CA5. Pasta e arquivo permitidos.** Dado `docs/velho/` na lista, então `docs/velho/a.md` passa e `docs/velho-2/a.md` reprova.
- **CA6. Trecho permitido.** Dado `a.ts | const APP_NAME = 'Meeting Scribe'`, então essa linha passa e outra linha do mesmo
  arquivo com `Meeting Scribe` reprova, com o número certo.
- **CA7. Identificadores passam.** Dado `com.lap.reunioes`, `lap-reunioes` e `meeting-scribe`, então sai 0.
- **CA8. Erros de uso.** Dado uma lista inexistente, ou uma linha `| trecho` sem caminho, então sai 2 e o stderr cita a lista.
- **CA9. Repetível.** Dado dois arquivos com ocorrências, quando roda duas vezes, então as saídas são idênticas.
- **CA10. Árvore final.** Dado este repositório, quando roda `bash apps/desktop/scripts/check-nome.sh`, então sai 0 em menos de
  5 s. Prova: comando com `time`, no relatório, e um caso do teste que roda o script sem argumentos.
- **CA11. Pega um vazamento de verdade.** Dado `LAP Reuniões` escrito num comentário de `src/renderer/src/app/Shell.tsx`, então o
  script sai 1 e aponta `apps/desktop/src/renderer/src/app/Shell.tsx:<linha>`. Prova: saída no relatório, com o arquivo desfeito
  em seguida (`git status` limpo nele).
- **CA12. Entra nos gates.** Dado `gates.sh`, então os passos vão de `1/9` a `9/9`, o do nome é o `5/9` e vem antes do smoke; com
  `set -e`, a saída 1 dele para o gate. Prova: caso que lê o `gates.sh`.

## Invariantes
- `src/main/index.ts:196` continua `const APP_NAME = 'Meeting Scribe'`, e `app.setName(APP_NAME)` (`:208`) continua antes de
  qualquer `getPath('userData')`. `test/branding.test.ts:219-228` passa sem edição desse caso.
- O identificador `com.lap.reunioes` (`scripts/pack.sh:60`) e o do auxiliar `com.lap.reunioes.calendar`, a pasta de dados
  (`~/Library/Application Support/Meeting Scribe`), o item do Chaveiro e os canais `scribe:` existentes não mudam.
- O item "Reuniões" da barra lateral, o ícone e a assinatura "LAP Software" não mudam (N4, N5).
- Regras do repositório: quem implementa não commita; textos em pt-BR com só a primeira letra maiúscula; nenhuma cor fora de
  `src/renderer/src/design/tokens.css`; nenhum segredo em arquivo, log ou teste; só dados fictícios em testes e no smoke.
- Os outros passos do `gates.sh` mantêm comando, ordem entre si e mensagens; `check-shapes.sh` e `check-smoke.mjs` só mudam no
  comentário do número.
- O script só lê: não corrige, não grava e não apaga nada.

## Fora de escopo desta tarefa
- Trocar ocorrências esquecidas nos contratos 244 a 249: relate com arquivo e linha.
- `src/main/smoke.ts`, artboards, `docs/images`, `auditoria-prints.md` e `notas-release.md` (251, na mesma wave).
- Pegar o nome partido em duas linhas ou com outra caixa: limite conhecido, dito num comentário do script.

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

E o passo novo: `bash apps/desktop/scripts/check-nome.sh`, com saída 0.

## Relatório esperado
1. Arquivos criados e alterados (caminhos), com uma linha do que mudou em cada um.
2. Saída resumida de cada gate (comando, código de saída, totais dos testes).
3. Uma linha por critério de aceite: atendido ou não, e onde está a prova (teste ou comando).
4. Dúvidas, linhas que não batiam com este contrato e qualquer ponto em que a instrução não pôde ser seguida ao pé da letra.
5. A lista final de permitidas, com o que foi acrescentado além da tabela e o motivo de cada linha.
