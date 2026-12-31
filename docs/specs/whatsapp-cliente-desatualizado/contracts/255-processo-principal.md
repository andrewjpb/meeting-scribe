# Contrato 255 — Processo principal: ambiente refeito, motivo, saída, duplicado e log

Feature: whatsapp-cliente-desatualizado · Versão: 0.35.1 · Wave: 2 · Depende de: 252, 253, 254
Requisitos da spec: R3 a R6, R7, R9 e R10 (o repasse), R12 a R14 (DT3, DT4, DT7, DT9, DT10, DT11). Caminhos relativos a
`apps/desktop/`, salvo indicação. As linhas são as da tag `v0.35.0`.

## Pré-condições
- Spec aprovada em 31/12/2026. A wave 1 (252, 253 e 254) está na base: `requirements.txt` com a neonize 0.15.0, Python mínimo
  3.12, e o serviço com estes corpos, que você consome:
  - `/health`, `/pair` e o evento `state` trazem `"reason": "outdated"` só quando há recusa por versão; sem ela, o campo não vem.
  - `/pair?phone=…` com falha: 502 `{"error": "pair"}`, com `"reason": "outdated"` quando for o caso.
  - Depois do SIGTERM ou do stdin fechado, o serviço sai em até 3 s.
- `installed.json` guarda hoje só `installedAt` e `python` (`src/main/whatsapp/install.ts:161`), e `isInstalled` (`:107`) só olha
  se os arquivos existem. `installBridge` (`:130`) apaga o `venv` e a marca **antes** de instalar (`:137-138`): serve à primeira
  instalação, não a refazer.
- `init` (`src/main/whatsapp/service.ts:598`) reencontra um serviço que já esteja rodando pela porta salva (`:604`); `freshToken`
  (`:452`) zera a porta salva a cada subida.
- `will-quit` (`src/main/index.ts:3737`) chama `services.whatsapp.dispose()` sem esperar (`:3754`).
- `bridge.log` só é gravado no `close` do processo, com os últimos 4000 caracteres (`src/main/whatsapp/process.ts:97-100`).
- O app só usa `venv/bin/python` (com `-I`), nunca os outros executáveis do ambiente. Por isso renomear a pasta do ambiente é
  seguro (CA9 prova).

## Superfície

### `src/shared/whatsapp.ts`
- `WHATSAPP_REASONS = ['outdated'] as const` e `type WhatsAppReason`.
- `WHATSAPP_ERRORS` (`:31`) ganha `'update-failed'`; o comentário de cima explica.
- `WhatsAppStatus` (`:42`): `busy` ganha `'updating'`; campo novo `reason?: WhatsAppReason | undefined`, ausente sem recusa.
  `WhatsAppPairing` (`:110`): o mesmo campo.
- Textos, letra por letra, para a tela do contrato 256 usar:

  | Constante | Texto |
  |---|---|
  | `WHATSAPP_UPDATING_TEXT` | `Atualizando os componentes do WhatsApp…` |
  | `WHATSAPP_UPDATE_FAILED_TEXT` | `Não foi possível atualizar os componentes do WhatsApp. Verifique a internet e tente de novo.` |
  | `WHATSAPP_NO_QR_TEXT` | `O QR não chegou. Verifique a internet e tente de novo.` |

- `whatsappRefusalText(status: Pick<WhatsAppStatus, 'state' | 'reason'>): string | null`, nova e pura: a **única** fonte das frases
  da recusa, para o main e o renderer.

  | `state` | `reason` | Devolve |
  |---|---|---|
  | `pairing` (sem conta) | `'outdated'` | `O WhatsApp recusou esta versão do app. Atualize o LAP Reuniões para parear de novo.` |
  | `disconnected` (conta já pareada) | `'outdated'` | `O WhatsApp recusou esta versão do app. Atualize o LAP Reuniões para conectar de novo.` |
  | qualquer outro, ou sem `reason` | — | `null` |

- `whatsappStateLabel` (`:293`) continua dizendo só o **estado**, como hoje, com ou sem `reason`: "Aguardando pareamento",
  "Desconectado"… Ganha apenas `busy` (opcional): `'updating'` → `WHATSAPP_UPDATING_TEXT`.
- `whatsappStateSummary(status)`, nova e pura, para o contexto do Assistente: o rótulo e, quando `whatsappRefusalText` não é `null`,
  `. ` e a frase. Sem recusa, é igual ao rótulo.

### `src/shared/ipc.ts`
`:476`, a resposta de `scribe:whatsapp-pair`: `WhatsAppPairing | { error: WhatsAppError; reason?: WhatsAppReason | undefined }`.
Nenhum canal novo.

### `src/renderer/src/features/whatsapp/format.ts`
Só o caso novo de `whatsappErrorText`: `'update-failed'` → `WHATSAPP_UPDATE_FAILED_TEXT` (sem ele, o `switch` não passa no
typecheck). Nada mais do renderer.

### `src/main/whatsapp/install.ts`
- `WHATSAPP_PATHS` ganha `venvNew: 'venv.novo'` e `venvOld: 'venv.antigo'`.
- Identidade: o SHA-256, em hexadecimal, dos bytes do `requirements.txt` **em uso** (`deps.requirements` quando há, no smoke; senão o
  de `bridgeSource`). `installed.json` passa a ter `{ installedAt, python, requirements: <hash> }`. Gravada também por
  `installBridge`.
- `needsRefresh`: verdadeiro quando a identidade gravada falta ou é diferente. Se o `requirements.txt` do app não puder ser
  lido, é falso (não há com o que refazer) e o log diz.
- `refreshVenv(deps)`, na ordem:
  1. `findPython`; sem Python que sirva, devolve `python-missing` ou `python-old`, como a instalação;
  2. apaga sobra de `venv.novo`;
  3. cria `venv.novo` e instala nele com **os mesmos argumentos e prazos** de `installBridge` (`:140`, `:150-154`), com os mesmos
     textos de andamento;
  4. confere, com o Python de `venv.novo` e `importlib.metadata`, que cada `nome==versão` do `requirements.txt` está instalado
     nessa versão. Não importa o neonize: sem a `libmagic`, o erro seria outro, e já existe;
  5. renomeia `venv` → `venv.antigo` e `venv.novo` → `venv`; se o segundo falha, devolve o antigo ao lugar;
  6. grava a marca nova (arquivo temporário e `rename`, 0600) e apaga `venv.antigo`.

  Falha nos passos 3 a 5 devolve `update-failed`, com o `venv` de antes no lugar e sem `venv.novo`.
- `recoverVenv(root)`: sem `venv` e com `venv.antigo`, renomeia de volta; com `venv`, apaga sobras de `venv.novo` e
  `venv.antigo`.
- `removeBridge` (`:187`) apaga também `venv.novo` e `venv.antigo`.
- Comentários de `:3` e `:89`: 3.12 no lugar de 3.10.

### `src/main/whatsapp/process.ts`
- **Log por acréscimo.** O `bridge.log` recebe as linhas do stderr enquanto o serviço roda: `[data] início` ao subir, cada linha
  completa mascarada com `maskDigits` e `[data] saída <código>` no fim. Pedaço sem quebra de linha espera completar, para nenhum
  número escapar partido, e é gravado na saída; acima de 64 KB, sai mascarado, sem cortar uma sequência de dígitos ao meio.
  Passando de `BRIDGE_LOG_MAX_BYTES` (200 KB, `:16`), corta o início numa linha inteira. Modo 0600. Falha ao gravar só avisa no
  log do app, uma vez. O `stderrTail` em memória continua, para reconhecer a `libmagic` (`:152`).
- **Duplicado.** `listBridgePids(exec, serverPath, dataDir)`: `/bin/ps` com `['-axww', '-o', 'pid=,command=']`, prazo de 5 s,
  ambiente `{ PATH: '/bin:/usr/bin', LC_ALL: 'en_US.UTF-8' }` (sem o `LC_ALL`, o `ps` estraga acentos do caminho). Devolve os PIDs
  cujo comando contém o `server.py` **e** `--data-dir <pasta session>` desta instalação, sem o do app. `ps` que falha: lista
  vazia. `killBridgePid` (`:170`) passa o mesmo ambiente ao `ps` dele; o resto não muda.

### `src/main/whatsapp/client.ts`
`healthSchema` (`:57`) e `pairSchema` (`:105`) ganham `reason: z.enum(WHATSAPP_REASONS).optional().catch(undefined)`.
`WhatsAppServiceError` (`:124`) ganha `reason` opcional, lido do corpo do erro (`:256-259`).

### `src/main/whatsapp/service.ts`
- `startNow` (`:486`), na ordem: encerra duplicados; se `needsRefresh`, `refreshVenv` com `busy: 'updating'`, voltando depois ao
  `busy` anterior; e só então o caminho de hoje. Refazer que falha: `error` com o código, o serviço **não** sobe, e a lembrança de
  "ligado" (`on`) fica como estava, para tentar na próxima abertura.
- `init` (`:598`): `recoverVenv` antes de olhar `isInstalled`. Com `needsRefresh`, não reencontra o serviço antigo (ele roda a
  biblioteca velha): segue para `startNow`, que o encerra.
- `status` (`:359`): em `updating`, `state` é sempre `'stopped'` (mesmo no instante da troca de pastas) e `progress` vai junto.
  `reason` sai de `health` e entra na comparação de `onHealth` (`:392`), para a mudança chegar às janelas.
- `pair` (`:674`): devolve `reason` na resposta normal e, do erro, `{ error: 'service', reason }`; sem motivo, sem o campo.
- `dispose` (`:1070`): depois dele, nenhum serviço sobe; se um estiver subindo, é parado assim que aparecer.
- `WhatsAppServiceDeps` ganha `listProcesses?: () => Promise<number[]>`; sem ela, vale `listBridgePids` com `deps.exec`.

### `src/main/sair-esperando.ts` (novo) e `src/main/index.ts`
- `criarSaidaComEspera({ encerrar, esperar, sair, prazoMs })`: devolve o tratador de `will-quit`. Na primeira vez, chama
  `event.preventDefault()`, roda `encerrar()` (tudo o que o `will-quit` já faz) e espera `esperar()` ou o prazo; depois chama
  `sair()` (`app.quit()`). Na segunda, deixa passar sem fazer nada.
- `index.ts:3737`: usa o tratador, com `prazoMs` 4 000 e `esperar` = `services.whatsapp.dispose()`. As outras linhas do bloco ficam,
  na mesma ordem (o atendimento antes do WhatsApp).
- `index.ts:1370`: com `smokeFixtures`, `listProcesses: () => Promise.resolve([])`.
- `index.ts:1765` (`assistantState`): `whatsappStateSummary(whatsapp.status())` no lugar de `whatsappStateLabel(…)`. O texto vai para a
  linha `- WhatsApp: …` do `ESTADO.md` (`src/main/chat/sources.ts:168`), que não muda.

## Critérios de aceite

### Refazer o ambiente (`test/whatsapp-ambiente.test.ts`, novo; `exec` substituto que cria as pastas, em pasta temporária)
- **CA1. Identidade gravada.** Dado uma instalação nova que termina bem, então `installed.json` tem `requirements` igual ao SHA-256
  do `requirements.txt` usado, e `installedAt` e `python` como hoje.
- **CA2. Igual, não refaz.** Dado a identidade igual, quando liga, então o `exec` não recebe `-m venv` nem `pip`, e
  `busy` nunca é `'updating'`.
- **CA3. Diferente ou ausente, refaz.** Dado `installed.json` sem `requirements` (instalação da 0.35.0), ou com outro hash,
  quando liga, então os estados emitidos incluem `{ state: 'stopped', busy: 'updating' }` com `progress`
  `Criando o ambiente Python…` e depois o de instalação; ao fim, `venv` é o novo, a marca tem o hash atual, `venv.novo` e
  `venv.antigo` não existem, e o serviço sobe.
- **CA4. Mesmos argumentos.** Dado o refazer, então a chamada do `pip` tem `--isolated`, `--no-cache-dir`, `--require-hashes`,
  `--only-binary=:all:` e `--index-url https://pypi.org/simple/`, e roda pelo Python de `venv.novo`.
- **CA5. Falha.** Dado falha em cada um destes pontos (criar o ambiente, `pip`, conferência, segundo `rename`), quando liga, então:
  `error` é `'update-failed'`, `state` é `'stopped'`, o arquivo-marca plantado no `venv` antigo continua lá, `installed.json`
  está byte a byte igual, `venv.novo` não existe e nenhum serviço foi iniciado.
- **CA6. Tentar de novo.** Dado CA5, quando `start()` é chamado com o `exec` bom, então o ambiente é refeito, o serviço sobe e
  `error` é `null`. Dado CA5 numa abertura com `on: true`, então `on` continua `true` no cofre.
- **CA7. `session/` intocada.** Dado `session/` com `messages.db`, `session.sqlite3` e uma subpasta, quando o ambiente é refeito,
  quando não é, e quando falha, então os nomes, os bytes e o inode da pasta são os mesmos antes e depois, nos três casos.
- **CA8. Interrompido.** Dado `venv.antigo` sem `venv`, quando `init()`, então `venv` volta e o estado não é `'not-installed'`. Dado
  sobra de `venv.novo` ao lado do `venv`, então ela é apagada antes de refazer.
- **CA9. Ambiente renomeado funciona.** Dado um `python3` de verdade no Mac (sem ele, o caso é pulado, como em
  `test/whatsapp.test.ts:828`), quando cria `venv.novo` com `-m venv --without-pip` e renomeia para `venv`, então
  `venv/bin/python -I -c "import sys; print(sys.prefix)"` sai 0 e termina em `/venv`.
- **CA10. Python antigo.** Dado só Python 3.11, quando liga com identidade diferente, então `error` é `'python-old'`, o `venv`
  antigo fica e nada é criado.
- **CA11. Sem `requirements.txt` legível.** Dado `bridgeSource` sem o arquivo, então não refaz. Os testes de hoje que montam
  `installed.json` com `{}` (por exemplo `test/whatsapp.test.ts:207`) passam sem edição.
- **CA12. Serviço antigo rodando.** Dado um serviço que responde na porta salva e a identidade diferente, quando `init()`, então o
  token não é mandado a ele e o ambiente é refeito. Com a identidade igual, ele é reencontrado, como hoje.
- **CA13. Remover.** Dado `venv.novo` e `venv.antigo` presentes, quando "Remover", então os dois saem.
- **CA14. Data e versão da biblioteca.** Dado `services/whatsapp-bridge/neonize-fixado.json`, então `versao` é a do `neonize==` do
  `requirements.txt`.

### Motivo (`test/whatsapp-servico.test.ts`, novo, com o serviço HTTP substituto de `test/whatsapp.test.ts`)
- **CA15.** Dado `/health` ou um evento `state` com `reason: "outdated"`, então `status().reason` é `'outdated'` e `onStatus` é
  chamado, mesmo que só o motivo tenha mudado. Quando o campo some, `reason` some e `onStatus` é chamado de novo.
- **CA16.** Dado `/pair` com `reason`, então `pair({})` devolve `{ state, qr: null, code: null, reason: 'outdated' }`. Dado 502 com
  `reason`, então `pair({ phone })` devolve `{ error: 'service', reason: 'outdated' }`; sem, exatamente `{ error: 'service' }`.
- **CA17. Compatível.** Dado respostas sem o campo, ou com `reason: "outra-coisa"`, então são aceitas e `reason` fica ausente.
- **CA18. Rótulo e frase** (`test/whatsapp.test.ts`). Dado cada estado, com e sem `reason: 'outdated'`, então `whatsappStateLabel` é o
  mesmo texto nos dois casos: `Aguardando pareamento` com `pairing`, `Desconectado` com `disconnected`. Com `busy: 'updating'`, é
  `Atualizando os componentes do WhatsApp…`. `whatsappRefusalText` devolve, letra por letra, o que diz a tabela dela, inclusive
  `null` em `connected`, `stopped` e `banned`. As três constantes têm o texto da tabela. Os casos de hoje do rótulo passam sem
  edição.

### Contexto do Assistente (`test/assistant.test.ts`)
- **CA29.** Dado `stateMarkdown` com `whatsapp: whatsappStateSummary(status)`, então o `ESTADO.md` tem, como linha inteira:
  - `{ state: 'disconnected', me: null, reason: 'outdated' }`:
    `- WhatsApp: Desconectado. O WhatsApp recusou esta versão do app. Atualize o LAP Reuniões para conectar de novo.`
  - `{ state: 'pairing', me: null, reason: 'outdated' }`:
    `- WhatsApp: Aguardando pareamento. O WhatsApp recusou esta versão do app. Atualize o LAP Reuniões para parear de novo.`
  - `{ state: 'disconnected', me: null }`: `- WhatsApp: Desconectado`

  E, lido como texto, `src/main/index.ts` usa `whatsappStateSummary(whatsapp.status())` em `assistantState` e não usa mais
  `whatsappStateLabel`. Os testes de hoje de `stateMarkdown` (`test/assistant.test.ts:396`) passam sem edição: eles dão a linha já
  pronta.

### Sair e duplicado
- **CA19** (`test/sair-esperando.test.ts`, novo, relógio falso). Dado `esperar` que resolve em 1 s, então `preventDefault` é
  chamado, `encerrar` roda uma vez e `sair` é chamado depois de 1 s. Com `esperar` que nunca resolve, `sair` é chamado aos 4 000
  ms. Com `esperar` ou `encerrar` que lança, `sair` é chamado. No segundo `will-quit`, `preventDefault` não é chamado.
- **CA20** (`test/whatsapp-servico.test.ts`). Dado `dispose()` com o serviço ainda subindo, então, quando ele diz a porta, é
  encerrado e `status().state` não vira `pairing`. Dado `dispose()` durante o refazer, nenhum serviço sobe depois.
- **CA21** (`test/whatsapp-servico.test.ts`). Dado uma saída de `ps` com o serviço desta instalação (pasta com espaço e acento),
  o de outra pasta de dados, um `server.py` qualquer e o próprio app, então `listBridgePids` devolve só o primeiro. `ps` que
  falha: `[]`.
- **CA22** (`test/whatsapp-servico.test.ts`). Dado um processo criado pelo próprio teste e devolvido por `listProcesses`, quando
  liga, então ele é encerrado **antes** de o serviço novo ser criado. Dado um PID cujo comando não é o `server.py` desta
  instalação, então ele continua vivo (`killBridgePid` confere).
- **CA23.** Dado `index.ts` lido como texto, então, com `smokeFixtures`, `listProcesses` devolve lista vazia. Prova:
  `test/whatsapp-servico.test.ts`.

### Log (`test/whatsapp-bridge-log.test.ts`, atualizado)
- **CA24. Durante a execução.** Dado um processo do teste que escreve uma linha no stderr e continua vivo, então a linha está no
  `bridge.log` em até 1 s, com o processo ainda rodando.
- **CA25. Máscara entre pedaços.** Dado `paired 55119` num pedaço e `99998888@s.whatsapp.net` e a quebra de linha no seguinte,
  então o arquivo tem `paired …@s.whatsapp.net` e nenhuma sequência de 8 ou mais dígitos.
- **CA26. Início e saída.** Dado o processo que sai com código 1, então o arquivo tem uma linha `[data] início` e, no fim, uma
  `[data] saída 1`, no formato de data de hoje, e o texto sem quebra de linha final aparece antes dela.
- **CA27. Tamanho.** Dado 300 KB de linhas, então o arquivo nunca passa de 200 KB, começa numa linha inteira, tem a última linha
  escrita e está em 0600.
- **CA28. Não repete.** Dado o processo que sai, então nenhuma linha do stderr aparece duas vezes no arquivo.

## Invariantes
- **`session/` é intocável**: `userData/whatsapp/session/` (as mensagens e a sessão) nunca é apagada, recriada nem movida por
  nada desta tarefa. O que "Sair da conta" e "Remover" apagam hoje não muda.
- Nada é baixado fora do PyPI, nem sem hash (`--require-hashes`, `--only-binary=:all:`). Ninguém troca a versão anunciada ao
  WhatsApp, em memória ou em arquivo.
- Nenhum número de telefone, conteúdo de QR, texto de mensagem, token ou chave em arquivo, log, teste, print ou relatório. Os
  testes usam só dados fictícios.
- Nenhum teste nem o smoke encerra um processo que ele mesmo não criou, nem olha a pasta de dados instalada
  (`~/Library/Application Support/Meeting Scribe`). O ambiente Python instalado na máquina não é tocado.
- Esta versão ainda se chama "LAP Reuniões": nenhum texto diz "LAP Workspace".
- Quem implementa trabalha só no worktree dele e não commita. Textos em pt-BR, com só a primeira letra maiúscula. Nenhuma cor
  fora de `apps/desktop/src/renderer/src/design/tokens.css`.
- `installBridge` continua sendo o caminho da primeira instalação, só depois do aviso de risco. Refazer não pede o aviso nem
  clique, e não registra aceite novo.
- O token só vai a uma porta depois de o id da instalação bater (`service.ts:463`). O guarda de envio (`send-guard.ts`) não muda.
- Nenhum canal `scribe:` novo; os de WhatsApp continuam recusados com o app bloqueado.
- O pacote e a pasta de dados não mudam de lugar, e `app.setName` continua como está.

## Fora de escopo desta tarefa
- Python do serviço (253), lista de dependências (252), `release.sh` e README do serviço (254).
- Desenhar qualquer estado (256): aqui só os dados, as constantes e o caso do `format.ts`.
- `src/main/smoke.ts`, `src/main/smoke-fixtures.ts` e documentação (257).
- Interromper o `pip` quando o app fecha no meio do refazer: a sobra é limpa na próxima vez (CA8).

## Gates
Da raiz do worktree, os passos sem smoke de `apps/desktop/scripts/gates.sh`, todos verdes:

```bash
pnpm --filter @meeting-scribe/desktop typecheck
pnpm --filter @meeting-scribe/desktop lint
pnpm --filter @meeting-scribe/desktop test
pnpm --filter @meeting-scribe/desktop build
# literais de cor: tem de sair vazio
grep -rnE '#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(' apps/desktop/src/renderer/src --exclude=tokens.css
bash apps/desktop/scripts/check-shapes.sh apps/desktop/src/renderer/src
```

E o pytest do serviço (passo 8 do `gates.sh`; o ambiente de teste fica dentro do worktree e não tem o neonize):

```bash
B=services/whatsapp-bridge
[ -x "$B/.venv-test/bin/pytest" ] || { python3 -m venv "$B/.venv-test" && "$B/.venv-test/bin/python" -m pip install -q --isolated --disable-pip-version-check --require-hashes --only-binary=:all: -r "$B/requirements-dev.txt"; }
(cd "$B" && .venv-test/bin/python -m pytest -q -p no:cacheprovider tests)
```

O smoke **não** roda neste contrato: roda uma vez por wave, na integração, com `pnpm gates` inteiro.

## Relatório esperado
1. Arquivos criados e alterados (caminhos), com uma linha do que mudou em cada um.
2. Saída resumida de cada gate (comando, código de saída, totais dos testes).
3. Uma linha por critério de aceite: atendido ou não, e onde está a prova (arquivo e nome do teste, ou comando).
4. Dúvidas, linhas que não batiam com este contrato e qualquer ponto em que a instrução não pôde ser seguida ao pé da letra.
5. Quais testes existentes mudaram e por quê (só `test/whatsapp-bridge-log.test.ts` é esperado).
6. Qualquer caso em que `will-quit` esperando mudou outra coisa na saída do app.
