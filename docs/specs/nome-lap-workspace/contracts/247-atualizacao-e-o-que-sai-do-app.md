# Contrato 247 — Atualização pelos dois nomes e o que sai do app

Feature: nome-lap-workspace · Versão: 0.36.0 · Wave: 2 · Depende de: 244
Requisitos da spec: R13, R15 e a instrução de instalação de R3. Caminhos relativos a `apps/desktop/`.

## Pré-condições
- Spec aprovada em 31/12/2026. O 244 está na base: `DEFAULT_BRAND_NAME` é `'LAP Workspace'` e `src/main/smoke.ts` confere o
  `User-Agent` por `userAgent(version)`, sem literal.
- Hoje a consulta lê `releases/latest` e `evaluateRelease` (`src/main/updates/release.ts:92-119`) escolhe o asset pelo nome
  exato: `updateAssetName(version)` (`:103`) e o mesmo nome com `.sha256` (`:105`). Faltando um dos dois, responde
  `kind: 'none'` (`:106`). O download grava em Downloads com `release.dmg.name` (`src/main/updates/download.ts`).

## Superfície
| Arquivo:linha | Hoje | Depois |
|---|---|---|
| `src/shared/updates.ts:5-7` | `updateAssetName` devolve `LAP-Reunioes-${version}-arm64.dmg` | devolve `LAP-Workspace-${version}-arm64.dmg` |
| `src/shared/updates.ts` (ao lado) | — | `legacyUpdateAssetName(version)` devolve `LAP-Reunioes-${version}-arm64.dmg`; o comentário diz que é o nome de compatibilidade (R12, R13) |
| `src/shared/updates.ts:17` | `Arraste o LAP Reuniões para Aplicativos e substitua. Depois abra de novo.` | `Arraste o LAP Workspace para Aplicativos e substitua. Depois abra de novo.` |
| `src/main/updates/release.ts:19` | `LAP-Reunioes/${version}` | `LAP-Workspace/${version}` |
| `src/main/updates/release.ts:103-106` | um nome | percorre `[updateAssetName(version), legacyUpdateAssetName(version)]` e fica com o primeiro que tiver o `.dmg` **e** o `.sha256`; `dmg.name` é o nome encontrado |
| `src/shared/invite.ts:1120` | `PRODID:-//LAP//LAP Reunioes//PT-BR` | `PRODID:-//LAP//LAP Workspace//PT-BR` |
| `src/main/chat/pdf-link.ts:49` | `PDF_LINK_USER_AGENT = 'LAP Reunioes'` | `'LAP Workspace'` |
| `src/main/whatsapp/files.ts:275` | `…;LAP Reunioes;` | `…;LAP Workspace;` |
| `src/main/smoke-fixtures.ts:357-400` | a release falsa tem um `.dmg` e um `.sha256` | tem os quatro assets de R11 e R12, com o mesmo conteúdo; `request` responde aos quatro endereços, e o `.sha256` de cada um traz o próprio nome |
| `src/main/smoke-fixtures.ts:358` | conteúdo `'LAP Reuniões smoke dmg '` | `'LAP Workspace smoke dmg '` |

`src/renderer/src/features/settings/UpdatesSection.tsx` importa a constante (`:2`, `:70`) e não precisa mudar.

Testes: `test/updates.test.ts` (`:28`, `:138-147`, `:171`, `:177`, `:226`, `:244-257`, `:324`, `:437`, `:484`),
`test/invite.test.ts:845`, `test/pdf-link.test.ts:306`, `test/main/whatsapp-files.test.ts:342`.

## Critérios de aceite

### Qual asset o app escolhe (`test/updates.test.ts`)
Versão atual `0.36.0`, release `v0.37.0`. "Par" é o `.dmg` com o `.sha256` dele.

| Critério | Dado (assets da release) | Então |
|---|---|---|
| **CA1** | só o par antigo | `kind: 'available'`, `dmg.name === 'LAP-Reunioes-0.37.0-arm64.dmg'`, `sha256Url` do antigo |
| **CA2** | só o par novo | `kind: 'available'`, `dmg.name === 'LAP-Workspace-0.37.0-arm64.dmg'`, `sha256Url` do novo |
| **CA3** | os dois pares, o antigo primeiro na lista | usa o novo, nos três campos |
| **CA4** | nenhum dos dois | `kind: 'none'`; no serviço, `available` é `null` e nenhum erro aparece, como hoje |
| **CA5** | `.dmg` novo sem `.sha256`, e o par antigo completo | usa o par antigo |
| **CA6** | `.dmg` novo com o `.sha256` antigo (pares cruzados) | `kind: 'none'` |
| **CA7** | só `LAP-Workspace-0.37.0-x64.dmg` e o `.sha256` dele | `kind: 'none'` |
| **CA8** | par novo com endereço fora de `RELEASE_DOWNLOAD_PREFIX` | `kind: 'none'`, `reason: 'asset fora do repositório'`, mesmo havendo o par antigo |

### Download e textos
- **CA9.** Dado o par antigo escolhido (CA1), quando baixa, então o arquivo em Downloads se chama
  `LAP-Reunioes-0.37.0-arm64.dmg`; com o par novo, `LAP-Workspace-0.37.0-arm64.dmg`. Nenhum `.part` sobra. Prova:
  `test/updates.test.ts`, com `readdirSync`.
- **CA10. Hash errado.** Dado um `.sha256` que não confere, com qualquer um dos nomes, então o resultado é
  `{ ok: false, reason: 'hash' }` e Downloads fica vazio. Prova: caso existente mais um com o par antigo.
- **CA11.** Dado `UPDATE_INSTALL_INSTRUCTION`, então vale, letra por letra,
  `Arraste o LAP Workspace para Aplicativos e substitua. Depois abra de novo.` Prova: caso novo em `test/updates.test.ts`.
- **CA12.** Dado o app na versão `0.1.0`, quando consulta e quando baixa, então o cabeçalho é
  `user-agent: LAP-Workspace/0.1.0` nos dois pedidos. Prova: `test/updates.test.ts:147` e o pedido falso do download.
- **CA13.** Dado uma resposta a convite, então a segunda linha do `.ics` é `PRODID:-//LAP//LAP Workspace//PT-BR` e as outras
  linhas são as de hoje. Prova: `test/invite.test.ts:845`.
- **CA14.** Dado o download de um PDF por link, então o `User-Agent` é `LAP Workspace`. Prova: `test/pdf-link.test.ts:306`.
- **CA15.** Dado `quarantineValue(NOW)`, então vale `0083;<segundos em hex>;LAP Workspace;`. Prova:
  `test/main/whatsapp-files.test.ts:342`.
- **CA16.** Dado o código, quando roda `grep -rnE 'LAP Reunioes|LAP-Reunioes' src/main src/shared`, então só saem
  `src/shared/updates.ts` (a função de compatibilidade), `src/shared/plugins.ts:36,38`, `src/main/plugins/save.ts:2` e
  `src/main/smoke.ts:2555`. Prova: o comando no relatório.

## Invariantes
- `src/main/index.ts:196` continua `const APP_NAME = 'Meeting Scribe'`, e `app.setName(APP_NAME)` (`:208`) continua antes de
  qualquer `getPath('userData')`. `test/branding.test.ts:219-228` passa sem edição desse caso.
- O identificador `com.lap.reunioes` (`scripts/pack.sh:60`) e o do auxiliar `com.lap.reunioes.calendar`, a pasta de dados
  (`~/Library/Application Support/Meeting Scribe`), o item do Chaveiro e os canais `scribe:` existentes não mudam.
- O item "Reuniões" da barra lateral, o ícone e a assinatura "LAP Software" não mudam (N4, N5).
- Regras do repositório: quem implementa não commita; textos em pt-BR com só a primeira letra maiúscula; nenhuma cor fora de
  `src/renderer/src/design/tokens.css`; nenhum segredo em arquivo, log ou teste; só dados fictícios em testes e no smoke.
- Uma consulta só à API por verificação: a queda para o nome antigo olha a mesma resposta, sem segundo pedido.
- O endereço da API, `UPDATE_REPO`, os hosts de redirecionamento, os prazos e o limite de tamanho não mudam. Nenhum cabeçalho
  ganha outro dado além do nome e da versão.
- O código `0083` da quarentena e o formato com quatro campos não mudam. Arquivos já salvos não são remarcados.
- `src/main/smoke.ts` não é tocado.

## Fora de escopo desta tarefa
- Gerar os dois instaladores (245). Textos do resto do app (244). Extensões e prompts (246).
- `src/main/index.ts`, `src/shared/ipc.ts`, configurações, faixa e alerta (248, na mesma wave).
- README e artboards (249). Gate do nome (250). Check do smoke com os dois assets, prints e notas (251).
- Parar de aceitar o nome antigo.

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
