# Contrato 245 — Empacotamento e os dois instaladores

Feature: nome-lap-workspace · Versão: 0.36.0 · Wave: 1 · Depende de: —
Requisitos da spec: R6, R7 (como invariante verificado), R11, R12 e o título da release de R14. Caminhos relativos a
`apps/desktop/`, salvo indicação.

## Pré-condições
- Spec aprovada em 31/12/2026; não há tela neste contrato. A 0.35.0 está publicada.
- As versões já instaladas procuram na release o arquivo exato `LAP-Reunioes-<versão>-arm64.dmg` e o `.sha256`
  (`src/shared/updates.ts:6`, `src/main/updates/release.ts:103-106`). Sem os dois, elas respondem "nenhuma versão nova".
- O empacotador é `../../prova/node_modules/.bin/electron-packager` (`scripts/pack.sh:19`): o worktree precisa ter as
  dependências de `prova/` instaladas para o ensaio.

## Superfície

### `scripts/pack.sh`
| Linha | Hoje | Depois |
|---|---|---|
| 2 | `# Monta o "LAP Reuniões.app" e o .dmg…` | nome novo |
| 8 | `NOME="LAP Reuniões"` | `NOME="LAP Workspace"` |
| 121-123 | `DMG_NOME="LAP-Reunioes-$VERSAO-$ARCH.dmg"` | `DMG_NOME="LAP-Workspace-$VERSAO-$ARCH.dmg"` e `DMG_NOME_ANTIGO="LAP-Reunioes-$VERSAO-$ARCH.dmg"`, com comentário dizendo por que os dois saem (R12) e que só saem de cena por decisão do Andrew |
| 143 | `(cd dist && shasum -a 256 "$DMG_NOME" > "$DMG_NOME.sha256")` | o mesmo, mais `cp "dist/$DMG_NOME" "dist/$DMG_NOME_ANTIGO"` e um `.sha256` próprio, gerado por `shasum` sobre a cópia |
| depois de 143 | — | conferência: hash dos dois diferente → `pack.sh: os dois instaladores não são iguais` em stderr e `exit 1` |
| 148-149 | imprime o `.dmg` e o hash | imprime também o caminho da cópia de compatibilidade |

O `.app`, o executável, os auxiliares (`LAP Workspace Helper*.app`) e o volume (`-volname "$NOME"`, `:128`) seguem `NOME`; não
crie outra variável para eles. `latest.json` (`:145-147`) aponta para o nome novo. O `"name": "lap-reunioes"` do
`package.json` montado (`:53`) fica: é nome de pacote (N3).

### `scripts/pack-linux.sh`
`:2`, `:4`, `:10` (`NOME`) e `:65` (`TGZ="LAP-Workspace-$VERSAO-linux-$ARCH.tar.gz"`). `:43` (`"name": "lap-reunioes"`) e `:52`
(`--executable-name=lap-reunioes`) ficam. Sem cópia de compatibilidade no Linux: o app só procura o `.dmg` arm64.

### `scripts/release.sh`
- `:94` → `echo "## LAP Workspace $VERSAO"`.
- `:98` → `Para instalar: baixe o LAP-Workspace-<versão>-arm64.dmg, abra e arraste o LAP Workspace para Aplicativos.`
- `:107` → `--title \"LAP Workspace $VERSAO\"`. O comando continua com `dist/*.dmg dist/*.sha256`, que depois do `pack.sh`
  (ele começa com `rm -rf dist`, `:56`) são exatamente os quatro arquivos.

### `build/extendInfo.plist`
- `:6` → `O LAP Workspace grava o seu microfone para transcrever a reunião.`
- `:8` → `O LAP Workspace captura o áudio do sistema para transcrever o que os participantes falam.`

### Textos que vão dentro do pacote (só comentário, documentação e a descrição do `--help`)
`native/calendar/main.swift:1,10`, `native/mic-watch/main.swift:1`, `../../services/whatsapp-bridge/server.py:2,764` e
`../../services/whatsapp-bridge/README.md:7`. O caminho em `README.md:9` desse serviço fica (pasta de dados).

### Teste novo
`test/pack-nome.test.ts`: lê os três scripts e o `extendInfo.plist` como texto (molde de `test/mac-calendar.test.ts:1276-1300`).

## Critérios de aceite

### Provados por teste (`test/pack-nome.test.ts`)
- **CA1.** Dado o `pack.sh`, então `NOME="LAP Workspace"` aparece uma vez, `DMG_NOME` começa por `LAP-Workspace-`,
  `DMG_NOME_ANTIGO` por `LAP-Reunioes-`, e `--app-bundle-id=com.lap.reunioes` continua lá.
- **CA2.** Dado o `release.sh`, então o título é `LAP Workspace $VERSAO`, a linha de instalação cita o arquivo e o app novos, e
  o texto não casa com `/LAP[ -]Reuni/` (use essa expressão no teste, e não o nome antigo por extenso, por causa do gate do 250).
- **CA3.** Dado o `extendInfo.plist`, então as frases do microfone e do áudio do sistema são as da superfície, letra por letra,
  e as duas `NSCalendars*UsageDescription` são as de hoje.
- **CA4.** Dado o `pack-linux.sh`, então `NOME` é o novo, o `.tar.gz` começa por `LAP-Workspace-` e o executável continua
  `lap-reunioes`.

### Provados na geração de ensaio
**Este contrato só fica provado depois de uma geração de verdade.** O ensaio roda no worktree e **não** usa o `release.sh`
(ele exige a `main` limpa, faz commit e cria tag). O `pack.sh` sozinho não commita, não cria tag, não publica e não instala:

```bash
cd apps/desktop && bash scripts/pack.sh      # sai 0; a versão é a do package.json (0.35.0 no ensaio)
V=$(node -p "require('./package.json').version")
APP="dist/LAP Workspace-darwin-arm64/LAP Workspace.app"
```

- **CA5. Info.plist.** Quando roda
  `plutil -p "$APP/Contents/Info.plist" | grep -E 'CFBundle(Name|DisplayName|Executable|Identifier)"'`, então `CFBundleName`,
  `CFBundleDisplayName` e `CFBundleExecutable` são `"LAP Workspace"` e `CFBundleIdentifier` é `"com.lap.reunioes"`.
- **CA6. Auxiliares.** Quando roda `ls "$APP/Contents/Frameworks" | grep Helper`, então todos começam por
  `LAP Workspace Helper`; o `CFBundleIdentifier` de cada um, lido com `plutil -p`, começa por `com.lap.reunioes.helper`.
- **CA7. Quatro arquivos.** Quando roda `cd dist && ls *.dmg *.sha256`, então saem exatamente
  `LAP-Reunioes-$V-arm64.dmg`, `LAP-Reunioes-$V-arm64.dmg.sha256`, `LAP-Workspace-$V-arm64.dmg` e
  `LAP-Workspace-$V-arm64.dmg.sha256`.
- **CA8. Mesmo instalador.** Quando roda `shasum -a 256 dist/*.dmg`, então as duas linhas têm o mesmo hash; e
  `(cd dist && shasum -a 256 -c *.sha256)` diz `OK` para os dois, cada `.sha256` com o próprio nome dentro.
- **CA9. Volume.** Quando roda `hdiutil attach -nobrowse -readonly dist/LAP-Workspace-$V-arm64.dmg`, então o ponto de montagem
  é `/Volumes/LAP Workspace` (com sufixo numérico se já houver um) e contém `LAP Workspace.app` e o atalho `Applications`.
  Desmonte com `hdiutil detach`.
- **CA10. Assinatura.** Quando roda `codesign --verify --deep --strict "$APP"`, então sai 0.
- **CA11. Erro.** Dado um `.dmg` de compatibilidade diferente do novo, então o `pack.sh` sai 1 com a mensagem da superfície.
  Prova: `test/pack-nome.test.ts` confere que o texto da mensagem e o `exit 1` vêm depois do `cp` e antes do `pronto:`.

## Invariantes
- `src/main/index.ts:196` continua `const APP_NAME = 'Meeting Scribe'`, e `app.setName(APP_NAME)` (`:208`) continua antes de
  qualquer `getPath('userData')`. `test/branding.test.ts:219-228` passa sem edição desse caso.
- O identificador `com.lap.reunioes` (`scripts/pack.sh:60`) e o do auxiliar `com.lap.reunioes.calendar`, a pasta de dados
  (`~/Library/Application Support/Meeting Scribe`), o item do Chaveiro e os canais `scribe:` existentes não mudam.
- O item "Reuniões" da barra lateral, o ícone e a assinatura "LAP Software" não mudam (N4, N5).
- Regras do repositório: quem implementa não commita; textos em pt-BR com só a primeira letra maiúscula; nenhuma cor fora de
  `src/renderer/src/design/tokens.css`; nenhum segredo em arquivo, log ou teste; só dados fictícios em testes e no smoke.
- R7 é conferido, não implementado: CA5 e CA6 provam o identificador; `git diff --stat` não mostra `src/`.
- Todas as conferências de hoje do `pack.sh` (`:81-119`, `:130-142`) continuam, na mesma ordem.
  `test/mac-calendar.test.ts:1276` e `test/mic-watch.test.ts:445` passam sem edição.
- `package.json` não muda (nem `productName`, nem versão).

## Fora de escopo desta tarefa
- Publicar, dar push, criar tag, rodar `release.sh` ou instalar o app em Aplicativos.
- Textos do app (244), extensões e guia (246), a busca do asset pelo app (247), a cópia antiga em Aplicativos (248), README da
  raiz (249), gate do nome (250) e `notas-release.md` com o aviso da troca (251).
- Assinatura de desenvolvedor e notarização.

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

E o passo 8, porque este contrato toca `services/whatsapp-bridge/` (o `.venv-test` é criado como em `gates.sh:50-58`):

```bash
(cd services/whatsapp-bridge && .venv-test/bin/python -m pytest -q -p no:cacheprovider tests)
```

O smoke **não** roda neste contrato: roda uma vez por wave, na integração, com `pnpm gates` inteiro.

## Relatório esperado
1. Arquivos criados e alterados (caminhos), com uma linha do que mudou em cada um.
2. Saída resumida de cada gate (comando, código de saída, totais dos testes).
3. Uma linha por critério de aceite: atendido ou não, e onde está a prova (teste ou comando).
4. Dúvidas, linhas que não batiam com este contrato e qualquer ponto em que a instrução não pôde ser seguida ao pé da letra.
5. A saída dos comandos de CA5 a CA10. Se o ensaio não puder rodar no ambiente, diga por quê e marque CA5 a CA10 como **não
   provados**; não os dê como atendidos.
