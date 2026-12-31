# Contrato 248 — Cópia antiga, antigo aberto e item de login

Feature: nome-lap-workspace · Versão: 0.36.0 · Wave: 2 · Depende de: 244
Requisitos da spec: R8, R9, R10. Caminhos relativos a `apps/desktop/`.

## Pré-condições
- Spec e desenho aprovados pelo Andrew em 31/12/2026. Quadros em `docs/specs/nome-lap-workspace/mockups/png/`: 01 (faixa,
  claro), 02 (faixa, escuro), 03 (depois do clique, os dois resultados), 04 (alerta).
- O 244 está na base: `src/shared/branding.ts` exporta `DEFAULT_BRAND_NAME` (`'LAP Workspace'`), `OLD_BRAND_NAME`
  (`'LAP Reuniões'`) e `OLD_APP_BUNDLE` (`'LAP Reuniões.app'`). Nenhum arquivo deste contrato, nem os testes, escreve o nome
  antigo à mão: usa essas constantes.
- Hoje, a segunda instância sai calada: `src/main/index.ts:3649` é
  `if (!whatsappInstallTest && !app.requestSingleInstanceLock()) app.quit()`, e a primeira trata `second-instance` (`:3650`).
- Hoje, `applyLoginItem` (`:804-813`) não mexe no item de login na abertura (`if (first) return`), só quando a pessoa troca.
- A faixa que já existe é `CalendarBanner`, montada em `src/renderer/src/app/Shell.tsx:99`, com `Note`
  (`src/renderer/src/design/Note.tsx`) dentro de `relative z-10 px-8 pt-3`.
- Conferido no Mac em 31/12/2026: em `/Applications` o "õ" de `LAP Reuniões.app` vem decomposto (NFD). O `/bin/ps` chamado só
  com `PATH` no ambiente **estraga** o acento (`LAP ReunioM-LM^Ces`); com `LC_ALL=en_US.UTF-8` ele sai certo, em NFD.

## Superfície

### Compartilhado
- `src/shared/app-antigo.ts` (novo): `type AppAntigoEstado = 'nenhuma' | 'pergunta' | 'movido' | 'falhou'` e os textos,
  montados com `OLD_BRAND_NAME` e `DEFAULT_BRAND_NAME`:

  | Uso | Texto exato na tela |
  |---|---|
  | Pergunta | `O app mudou de nome. O LAP Reuniões antigo ainda está em Aplicativos.` |
  | Link | `Mover o antigo para o Lixo` |
  | Botão discreto | `Agora não` |
  | Movido | `O LAP Reuniões antigo foi para o Lixo.` |
  | Falhou | `Não foi possível mover o LAP Reuniões antigo. Apague-o pela pasta Aplicativos do Finder.` |
  | Fechar | `Fechar` |
  | Alerta, título | `O LAP Reuniões antigo está aberto` |
  | Alerta, texto | `Feche-o e abra o LAP Workspace de novo.` |
  | Alerta, botão | `OK` |

- `src/shared/ipc.ts`: três canais em `InvokeChannels`, no mapa de `INVOKE_CHANNELS` (junto de `:1204`) e em `WHEN_LOCKED`
  (junto de `:1712`), todos `'refused'`, com `request: undefined` e `response: AppAntigoEstado`: `scribe:app-antigo-estado`,
  `scribe:app-antigo-mover`, `scribe:app-antigo-fechar`. O preload valida pela lista e não precisa mudar.
- `src/shared/settings-defaults.ts`: dois campos em `AppSettings`, com padrão `false`: `appAntigoDispensado` ("Agora não" na
  faixa) e `itemDeLoginRefeito`. Os dois entram em `SETTINGS_MAIN_ONLY_KEYS` (`:305`): o renderer não os grava. Os comentários
  de `:195` e `:213` passam ao nome novo ("a pasta do app no Drive").

### Main
- `src/main/settings/schema.ts`: os dois campos no esquema de leitura (`z.boolean().catch(D.<campo>)`) e fora do `patchSchema`.
- `src/main/settings/store.ts`: `marcarTrocaDeNome(marca: 'appAntigoDispensado' | 'itemDeLoginRefeito'): Promise<AppSettings>`,
  só para o main, no molde de `setBrandLogo`. Marca já `true`: não regrava o arquivo.
- `src/main/app-antigo/copia.ts` (novo): `procurarCopias({ pastas, bundleProprio, listar })` devolve os caminhos das pastas
  cujo nome, em `normalize('NFC')`, é igual a `OLD_APP_BUNDLE.normalize('NFC')`. Ignora o que não é pasta e o próprio bundle em
  que o app roda. Pasta que não existe ou não abre conta como vazia.
- `src/main/app-antigo/service.ts` (novo): `estado()`, `mover()`, `fechar()`. Recebe por parâmetro as pastas, `moverParaLixo`,
  a leitura e a gravação de `appAntigoDispensado`. No app: `/Applications` e `~/Applications`, e `shell.trashItem`.
- `src/main/app-antigo/processos.ts` (novo): `temAppAntigoRodando(linhas: readonly string[]): boolean`, pura, e
  `listarProcessos()`, que roda `/bin/ps` com `['-axww', '-o', 'comm=']`, sem shell, prazo de 2 s e ambiente
  `{ PATH: '/usr/bin:/bin', LC_ALL: 'en_US.UTF-8' }`. Uma linha conta quando, em NFC, termina em
  `/<OLD_APP_BUNDLE>/Contents/MacOS/<OLD_BRAND_NAME>`: só o executável principal, nunca um auxiliar.
- `src/main/app-antigo/item-de-login.ts` (novo): `refazerItemDeLogin({ openAtLogin, refeito, emAplicativos, definir, marcar })`.
- `src/main/app-antigo/smoke.ts` (novo): os substitutos do smoke. Pasta de aplicativos `<userData do smoke>/app-antigo/Aplicativos`,
  lixo `<userData do smoke>/app-antigo/Lixo` (mover é `rename`), um sinal para simular a falha e uma função que recria o
  serviço, para simular a próxima abertura do app. Os canais respondem sempre pelo serviço em vigor.
- `src/main/index.ts`: registro dos três canais (junto de `:3308`), a trava (`:3649`), a chamada do item de login e o
  comentário de `:195`.

### Renderer
- `src/renderer/src/app/appAntigoStore.ts` (novo): lê o estado ao montar; bloqueado, relê ao desbloquear com
  `rereadWhenUnlocked` (molde de `calendarStore.ts`).
- `src/renderer/src/app/FaixaAppAntigo.tsx` (novo): `FaixaAppAntigoView({ estado, onMover, onFechar })`, sem estado próprio, e
  `FaixaAppAntigo`, que a liga ao store.
- `src/renderer/src/app/Shell.tsx`: `<FaixaAppAntigo />` logo acima de `<CalendarBanner />` (`:99`).

### Desenho da faixa (quadros 01 a 03)
- `Note` no mesmo invólucro do `CalendarBanner` (`relative z-10 px-8 pt-3`), com `id="app-antigo"`; o invólucro leva
  `data-app-antigo={estado}`.
- Ícone: `Info` na pergunta, `Check` no movido, `TriangleAlert` no falhou. `role="status"` nos dois primeiros e `"alert"` no
  falhou.
- Link: `NOTE_ACTION_CLASS`, `data-action="app-antigo-mover"`. "Agora não" e "Fechar": botão sem contorno e sem fundo, 28 px de
  altura, 8 px nas laterais, texto 12 em `text-text-muted`, raio `--radius-control`, `no-drag`,
  `data-action="app-antigo-fechar"`. 8 px entre os dois. Nenhum botão cheio.

## Critérios de aceite

### Achar a cópia (`test/app-antigo.test.ts`, com pastas temporárias)
- **CA1.** Dado uma pasta com `OLD_APP_BUNDLE.normalize('NFC')` e outra com `.normalize('NFD')`, quando procura, então as duas
  são achadas, com o caminho como o disco devolveu.
- **CA2.** Dado só `LAP Workspace.app`, um **arquivo** (não pasta) com o nome antigo, ou a pasta de aplicativos inexistente,
  então a lista sai vazia e nada é lançado.
- **CA3.** Dado que o app roda de dentro de um bundle com o nome antigo (`bundleProprio`), então esse caminho não entra.

### Estado da faixa (`test/app-antigo.test.ts`)
- **CA4.** Dado nenhuma cópia, então `estado()` é `'nenhuma'`. Dado uma cópia e `appAntigoDispensado: false`, então é
  `'pergunta'`.
- **CA5. Mover.** Dado uma cópia, quando `mover()`, então `moverParaLixo` recebe o caminho dela uma vez, o resultado é
  `'movido'` e a pasta não está mais em Aplicativos. Com cópia nas duas pastas, as duas são movidas. Dois `mover()`
  simultâneos movem uma vez só.
- **CA6. Falha.** Dado que `moverParaLixo` rejeita (em qualquer uma das cópias), então o resultado é `'falhou'` e nada é lançado.
  Depois de `fechar()`, `estado()` é `'nenhuma'` nesta execução e `appAntigoDispensado` continua `false`; um serviço novo, com
  a cópia ainda lá, devolve `'pergunta'`.
- **CA7. Agora não.** Dado `'pergunta'`, quando `fechar()`, então `appAntigoDispensado` é gravado `true`, `estado()` é
  `'nenhuma'` e um serviço novo também devolve `'nenhuma'`. `moverParaLixo` não é chamado.
- **CA8. Fechar depois de movido.** Dado `'movido'`, quando `fechar()`, então `estado()` é `'nenhuma'` e nada é gravado.
- **CA9. Sumiu sozinha.** Dado `'pergunta'` e a cópia apagada pelo Finder, quando `mover()`, então o resultado é `'nenhuma'`.
- **CA10. Só com clique (N1).** Dado o código, então `shell.trashItem` aparece só na ligação do serviço em `src/main/index.ts` e
  é chamado só por `scribe:app-antigo-mover`. Nenhum `rm`, `rmdir` ou `unlink` em `src/main/app-antigo/`. Prova: teste que lê os
  arquivos.

### Tela (`test/renderer/faixa-app-antigo.test.tsx`, com `react-dom/server`)
- **CA11.** Dado cada estado, então: `'nenhuma'` não desenha nada; `'pergunta'` mostra o texto, `Mover o antigo para o Lixo` e
  `Agora não`; `'movido'` e `'falhou'` mostram o texto deles e só `Fechar`. Textos iguais aos da tabela, letra por letra.
- **CA12.** Dado `Shell.tsx`, então `<FaixaAppAntigo />` vem antes de `<CalendarBanner />`, os dois dentro de `<main>` e fora do
  bloco com `key={routeKey}` (a faixa fica em qualquer tela e não remonta ao trocar de rota).
- **CA13.** Dado `FaixaAppAntigo.tsx`, então usa `Note` e `NOTE_ACTION_CLASS`, não usa `Button` e não tem cor literal.

### Bloqueio
- **CA14.** Dado os três canais, então estão em `INVOKE_CHANNELS` e `WHEN_LOCKED[canal]` é `'refused'`: com o app bloqueado, o
  main recusa antes do handler. Prova: `test/app-antigo.test.ts`. Aberto já bloqueado, a faixa só aparece depois do primeiro
  desbloqueio, porque o `Shell` só monta aí (`App.tsx`, `BehindLock`).

### Antigo aberto (`test/app-antigo-processos.test.ts`)
- **CA15.** Dado uma lista com `/Applications/<OLD_APP_BUNDLE>/Contents/MacOS/<OLD_BRAND_NAME>`, então `temAppAntigoRodando` é
  `true` com o texto em NFC, em NFD, em `~/Applications` e em `/Volumes/…`.
- **CA16.** Dado só o `LAP Workspace.app`, só auxiliares do antigo (`…/Contents/Resources/bin/lap-mic-watch`, `… Helper`), um
  caminho que apenas cita o nome no meio, a linha estragada `LAP ReunioM-LM^Ces.app/…` ou a lista vazia, então é `false`.
- **CA17.** Dado `listarProcessos()` com o executor falso, então a chamada é `/bin/ps`, `['-axww', '-o', 'comm=']`, com
  `LC_ALL: 'en_US.UTF-8'` e prazo de 2 000 ms; erro ou prazo estourado devolve lista vazia.
- **CA18. Alerta.** Dado que a trava foi negada e há processo do antigo, quando o app novo abre, então espera `app.whenReady()`,
  mostra um `dialog.showMessageBox` com `type: 'info'`, `message` e `detail` da tabela e `buttons: ['OK']`, e sai depois do
  "OK". Prova: a decisão fica numa função com dependências injetadas (`aoPerderATrava({ listar, alertar, sair })`), que chama
  `alertar` uma vez e depois `sair`.
- **CA19. App novo aberto duas vezes.** Dado que a trava foi negada e não há processo do antigo (ou o `ps` falhou), então
  `alertar` não é chamado e `sair` é: é o comportamento de hoje, com a janela existente vindo para a frente pelo
  `second-instance`.
- **CA20. Nada é gravado sem a trava.** Dado a trava negada, então o bloco de `app.whenReady().then` (`:3661`) retorna antes de
  ler `userData`, criar serviços ou registrar IPC. Prova: teste que lê `src/main/index.ts` e confere que o retorno vem antes de
  `app.getPath('userData')` nesse bloco.

### Item de login (`test/app-antigo-login.test.ts`)
- **CA21.** Dado `openAtLogin: true`, `refeito: false` e `emAplicativos: true`, então `definir` é chamado com
  `{ openAtLogin: false }` e depois com `{ openAtLogin: true, openAsHidden: true }`, e em seguida `marcar` uma vez.
- **CA22.** Dado `refeito: true`, então nem `definir` nem `marcar` são chamados.
- **CA23.** Dado `openAtLogin: false`, `refeito: false` e `emAplicativos: true`, então só `marcar` é chamado: ligada depois, a
  opção já registra o app novo.
- **CA24.** Dado `emAplicativos: false` (aberto de dentro do instalador), então nada é chamado, e a próxima abertura tenta de
  novo. Se `definir` lançar erro, `marcar` não é chamado e o app abre normalmente.
- **CA25.** No `index.ts`, a chamada só acontece no macOS, com `app.isPackaged` e fora do smoke, depois de
  `app.getLoginItemSettings()` (`:3894`); `emAplicativos` vem de `app.isInApplicationsFolder()`. Prova: leitura no relatório,
  com arquivo e linha.

### Configurações (`test/settings-store.test.ts`)
- **CA26.** Dado um `settings.json` antigo, sem os dois campos, então os dois são `false` e nada mais muda. O patch do renderer
  com qualquer um deles é recusado. `marcarTrocaDeNome` grava só o campo pedido. As listas de `:30-79` e `:841` ganham os dois.

## Invariantes
- `src/main/index.ts:196` continua `const APP_NAME = 'Meeting Scribe'`, e `app.setName(APP_NAME)` (`:208`) continua antes de
  qualquer `getPath('userData')`. `test/branding.test.ts:219-228` passa sem edição desse caso.
- O identificador `com.lap.reunioes` (`scripts/pack.sh:60`) e o do auxiliar `com.lap.reunioes.calendar`, a pasta de dados
  (`~/Library/Application Support/Meeting Scribe`), o item do Chaveiro e os canais `scribe:` existentes não mudam.
- O item "Reuniões" da barra lateral, o ícone e a assinatura "LAP Software" não mudam (N4, N5).
- Regras do repositório: quem implementa não commita; textos em pt-BR com só a primeira letra maiúscula; nenhuma cor fora de
  `src/renderer/src/design/tokens.css`; nenhum segredo em arquivo, log ou teste; só dados fictícios em testes e no smoke.
- **O smoke e os testes nunca olham `/Applications` nem `~/Applications` de verdade, nem chamam `shell.trashItem`.** A máquina
  do Andrew tem o app antigo instalado: sem isso, o smoke o mandaria para o Lixo. No smoke só valem os substitutos de
  `src/main/app-antigo/smoke.ts`, e a pasta falsa começa inexistente, para nenhum print de hoje ganhar a faixa.
- O tratamento de `second-instance` (`:3650-3659`) e o do autoteste `whatsappInstallTest` não mudam.
- `applyLoginItem` não muda: trocar a opção em Configurações segue como hoje, e o check de `smoke.ts:11657` passa igual.
- `CalendarBanner` e `Note` não mudam.
- Nenhum caminho de arquivo vai ao renderer nem ao log.

## Fora de escopo desta tarefa
- Marca, textos e Drive (244); pacote e instaladores (245); extensões e IA (246); `src/shared/updates.ts`, `src/main/updates/` e
  `src/main/smoke-fixtures.ts` (247, na mesma wave: não toque neles).
- Documentação (249), gate do nome (250), check, prints e artboards da faixa (251). `src/main/smoke.ts` não é tocado.
- Fechar o app antigo pela pessoa, apagar de vez a cópia ou mudar o Dock.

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
5. O que só se prova com o app instalado: o alerta de CA18 e a sessão reiniciada de R10 ficam para o teste navegado. Diga isso;
   não os dê como vistos.
