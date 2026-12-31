# Contrato 244 — Marca padrão e textos de dentro do app

Feature: nome-lap-workspace · Versão: 0.36.0 · Wave: 1 · Depende de: —
Requisitos da spec: R1 a R5. Caminhos relativos a `apps/desktop/`, salvo indicação.

## Pré-condições
- A spec e o desenho (`docs/specs/nome-lap-workspace/mockups/png/05-nome-novo-nos-lugares.png`) estão aprovados pelo Andrew
  em 31/12/2026. A 0.35.0 está publicada.
- `src/shared/branding.ts:6` é `export const DEFAULT_BRAND_NAME = 'LAP Reuniões'`. Título da janela (`src/main/window.ts:53`),
  menu do app (`src/main/index.ts:197` e `:3629`), Sobre (`:209`), barra de menus (`:875`), notificações (`brandName`, `:222`),
  barra lateral e bloqueio (`src/renderer/src/app/brandingStore.ts:14`) já saem dessa constante.
- A marca gravada é `null` quando a pessoa não personalizou (`src/shared/settings-defaults.ts:343`, `brandName: null`), e quem
  resolve o `null` é `brandTexts` (`src/shared/branding.ts:30-32`: `settings.brandName ?? DEFAULT_BRAND_NAME`).

## Superfície

### Código
| Arquivo:linha | Hoje | Depois |
|---|---|---|
| `src/shared/branding.ts:6` | `'LAP Reuniões'` | `'LAP Workspace'` |
| `src/shared/branding.ts` (logo abaixo) | não existe | `export const OLD_BRAND_NAME = 'LAP Reuniões'` e `export const OLD_APP_BUNDLE = 'LAP Reuniões.app'`, com comentário de uma linha: só para a cópia antiga, o antigo aberto e a pasta do Drive que já existe |
| `src/shared/accounts.ts:43` | `DRIVE_ROOT_FOLDER_NAME = 'LAP Reuniões'` | `'LAP Workspace'` |
| `src/main/google/drive-sync.ts:199` | procura `DRIVE_ROOT_FOLDER_NAME`, senão cria | procura `DRIVE_ROOT_FOLDER_NAME`; senão procura `OLD_BRAND_NAME`; senão cria `DRIVE_ROOT_FOLDER_NAME` |
| `src/shared/settings-index.ts:8` | `Com a extensão do LAP Reuniões no Chrome, cada fala…` | `Com a extensão do LAP Workspace no Chrome, cada fala…` (o resto igual) |
| `src/shared/settings-index.ts:82` | `…só enquanto o Meeting Scribe está aberto…` | `…só enquanto o LAP Workspace está aberto…` |
| `src/shared/settings-index.ts:259` | `…vão para a pasta "LAP Reuniões" do seu Drive.` | `Depois de cada reunião, o áudio, a transcrição e o resumo vão para a pasta do app no seu Drive.` |
| `src/renderer/src/features/settings/googleFormat.ts:5` (`DRIVE_HELP`) | o mesmo texto da linha acima | o mesmo texto novo da linha acima |
| `src/renderer/index.html:6` | `<title>LAP Reuniões</title>` | `<title>LAP Workspace</title>` |
| `src/renderer/src/features/live/LiveScreen.tsx:190` | `…Abra o Meet no Chrome com a extensão do LAP Reuniões.` | `…com a extensão do LAP Workspace.` |
| `src/renderer/src/features/redes/PublicationEditor.tsx:446` | `Publica quando o LAP Reuniões estiver aberto.` | `Publica quando o LAP Workspace estiver aberto.` |
| `src/renderer/src/features/settings/EmailRulesSection.tsx:215` | `…só enquanto o Meeting Scribe está aberto.` | `…só enquanto o LAP Workspace está aberto.` |

### Só comentário ou texto interno de fixture (nome novo, sem mudar comportamento)
`src/main/google/drive-sync.ts:2`, `src/shared/meeting-prompt.ts:109`, `src/main/whatsapp/fake-index.ts:70` e
`src/renderer/src/design/tokens.css:2` (nenhum valor de token muda).

### `src/main/smoke.ts` (só literais; nenhum check novo)
- `:3675` e `:3679`: `'LAP Reuniões'` → `DEFAULT_BRAND_NAME` (já importado em `:228`).
- `:5355`: o trecho esperado passa ao texto novo do Drive.
- `:5420`: o rótulo `"LAP Reuniões"=` do `detail` passa a usar `DRIVE_ROOT_FOLDER_NAME` (já importado em `:182`).
- `:3051`: `` `LAP-Reunioes/${version}` `` → `userAgent(version)`, importado de `./updates/release`. O valor continua o antigo
  até o contrato 247, que assim não precisa tocar em `smoke.ts`.
- `:6101`: só o comentário.

### Testes
- `test/branding.test.ts:207`, `test/renderer/brand-fields.test.ts:18,20,27`, `test/google-drive.test.ts:122,226`.
- Testes que só passam um nome de app qualquer, trocados para o nome novo: `test/atendimento-reply.test.ts:467`,
  `test/calendar.test.ts:200,221,251,263,319,320`, `test/email-notify.test.ts:45,76,107`,
  `test/tray-automations.test.ts:24,52,61`, `test/tray-menu-bar.test.ts:39,72,92`,
  `test/whatsapp-notify.test.ts:32,76,148`, `test/menu.test.ts:20,41,58,59`,
  `test/atendimento-service.test.ts:231,1055,1640` e a legenda de `test/fixtures/fake-acp-agent.mjs:1033`.

## Critérios de aceite
- **CA1. Padrão novo.** Dado `brandName: null` e `brandSubtitle: null`, quando `brandTexts` resolve, então devolve
  `{ name: 'LAP Workspace', subtitle: 'LAP Software' }`. Prova: `test/branding.test.ts`.
- **CA2. Nome próprio permanece.** Dado `brandName: 'Atas'`, quando `brandTexts` resolve, então `name` é `'Atas'`; e um
  `settings.json` com `brandName: 'Atas'`, lido por `createFileSettingsStore({ dir }).get()`, devolve `'Atas'` sem regravar o
  arquivo. Prova: caso existente mais caso novo em `test/branding.test.ts`.
- **CA3. Voltar ao padrão.** Dado um nome próprio gravado, quando o campo recebe `'LAP Workspace'` ou fica vazio, então
  `brandNameChange` devolve `null`. Prova: `test/renderer/brand-fields.test.ts`.
- **CA4. Menu do app.** Dado `buildMenuTemplate({ appName: DEFAULT_BRAND_NAME, … })`, então os rótulos são
  `Sobre o LAP Workspace`, `Bloquear LAP Workspace`, `Ocultar LAP Workspace` e `Encerrar LAP Workspace`. Prova: caso novo em
  `test/menu.test.ts`.
- **CA5. Barra de menus e notificações.** Dado o nome padrão, então o primeiro item do ícone é `Abrir LAP Workspace`
  (`test/tray-menu-bar.test.ts`) e a notificação com o app bloqueado tem o título `LAP Workspace`
  (`test/whatsapp-notify.test.ts`, `test/email-notify.test.ts`).
- **CA6. Textos fixos.** Dado o código depois da troca, quando roda
  `grep -rnE 'LAP Reuni(õ|o)es|LAP-Reunioes' apps/desktop/src/renderer`, então não sai nenhuma linha; e
  `grep -rn 'Meeting Scribe' apps/desktop/src/renderer` também não. Prova: saída dos dois comandos no relatório.
- **CA7. Tela e busca com a mesma frase.** Dado a linha "Guardar no Google Drive", então `DRIVE_HELP` e a descrição dela em
  `settings-index.ts` são iguais, dizem `a pasta do app no seu Drive` e não contêm `LAP`. Prova: caso novo em
  `test/google-drive.test.ts`, lendo as duas fontes.
- **CA8. Conta nova no Drive.** Dado um Drive sem nenhuma das duas pastas, quando a primeira reunião é enviada, então a raiz
  ganha exatamente uma pasta, `LAP Workspace`. Prova: `test/google-drive.test.ts` (caso de `:122`).
- **CA9. Quem já tem a pasta, com o id gravado.** Dado `rootFolderId` apontando para uma pasta `LAP Reuniões` que existe,
  quando outra reunião é enviada, então ela vai para essa pasta, o nome dela não muda e nenhuma pasta `LAP Workspace` é
  criada. Prova: caso novo em `test/google-drive.test.ts`.
- **CA10. Quem já tem a pasta, sem o id gravado** (conta reconectada: `signedIn` zera `rootFolderId`, `drive-sync.ts:414`).
  Dado um Drive com `LAP Reuniões` e sem `LAP Workspace`, quando uma reunião é enviada, então ela vai para `LAP Reuniões` e
  nenhuma pasta é criada na raiz. Com as duas pastas, vai para `LAP Workspace`. Prova: dois casos novos em
  `test/google-drive.test.ts`.
- **CA11. O smoke segue conferindo o nome interno.** Dado `smoke.ts`, então `packageName === 'Meeting Scribe'` (`:2934`) e
  `name === 'Meeting Scribe'` (`:3674`) continuam no arquivo, e `grep -nE "LAP Reuniões|LAP-Reunioes" src/main/smoke.ts` não
  acha nada. Prova: o comando no relatório.

## Invariantes
- `src/main/index.ts:196` continua `const APP_NAME = 'Meeting Scribe'`, e `app.setName(APP_NAME)` (`:208`) continua antes de
  qualquer `getPath('userData')`. `test/branding.test.ts:219-228` passa sem edição desse caso.
- O identificador `com.lap.reunioes` (`scripts/pack.sh:60`) e o do auxiliar `com.lap.reunioes.calendar`, a pasta de dados
  (`~/Library/Application Support/Meeting Scribe`), o item do Chaveiro e os canais `scribe:` existentes não mudam.
- O item "Reuniões" da barra lateral, o ícone e a assinatura "LAP Software" não mudam (N4, N5).
- Regras do repositório: quem implementa não commita; textos em pt-BR com só a primeira letra maiúscula; nenhuma cor fora de
  `src/renderer/src/design/tokens.css`; nenhum segredo em arquivo, log ou teste; só dados fictícios em testes e no smoke.
- O caminho `~/Library/Application Support/Meeting Scribe` da tela de bloqueio (`src/shared/lock.ts:95`) e a pasta de áudio
  `~/Documents/Meeting Scribe` (`src/main/audio-files/service.ts:33`) ficam iguais: são caminhos de verdade.
- `pluginFolderName` (`src/shared/plugins.ts:37-39`) e o comentário de `smoke.ts:2555` ficam com `LAP Reunioes - …`.
- Nenhuma pasta do Drive é renomeada, movida ou apagada.

## Fora de escopo desta tarefa
- `.app`, instalador, textos de permissão, serviço do WhatsApp (245). Extensões, instruções da IA e guia do app (246).
- Nome do arquivo da atualização, "Arraste o…", `User-Agent`, `PRODID`, quarentena (247): `src/shared/updates.ts` e
  `src/main/updates/` não são tocados aqui.
- Faixa, alerta e item de login (248), inclusive os comentários de `src/main/index.ts` e `settings-defaults.ts`.
- Documentação e artboards (249), script de conferência (250), checks e prints novos do smoke (251).
- O menu do app usar a marca personalizada: hoje usa o nome padrão, e continua.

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
