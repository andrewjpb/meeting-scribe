---
feature: nome-lap-workspace
versao_alvo: 0.36.0
data: 2026-12-31
semana: 2026-W53
spec: ./spec.md
desenho: ./mockups/NomeLapWorkspace.html e ./mockups/png/ (5 quadros aprovados)
contratos: 244 a 251
---

# Plan — O app passa a se chamar LAP Workspace

Prefixos: **D** = `apps/desktop`, **S** = `D/src/shared`, **M** = `D/src/main`, **R** = `D/src/renderer/src`, **T** = `D/test`.
Constituição: `docs/specs/desktop-shell/design.md`, `docs/telas/README.md` e as regras do repositório (commits pelo agente de
commits, ninguém implementa na árvore principal, um smoke por vez). Levantamento de base: main `fd92210`.

## Decisões técnicas

- **DT1. O nome interno é intocável.** `APP_NAME = 'Meeting Scribe'` e o `app.setName` antes de qualquer `getPath('userData')`
  (`M/index.ts:193-208`) ficam como estão. Deles saem a pasta de dados e o item "Safe Storage" do Chaveiro. Todo contrato
  desta feature leva isso como invariante, e `T/branding.test.ts:221` continua passando sem edição.
- **DT2. Duas constantes para o passado.** Em S, ao lado de `DEFAULT_BRAND_NAME`: o nome antigo da marca e o nome do `.app`
  antigo. Só R8, R9, a busca de atualização e a lista de permitidas do script podem usá-las. Nenhum outro arquivo escreve
  "LAP Reuniões" à mão.
- **DT3. Atualização: nome novo, queda para o antigo.** O nome do asset vira função com duas saídas (novo e de
  compatibilidade). A consulta à release tenta o novo e cai no antigo; o arquivo baixado guarda o nome que foi encontrado.
- **DT4. Um instalador, dois nomes.** O `pack.sh` gera o `.dmg` novo e uma cópia byte a byte com o nome antigo; cada um tem o
  seu `.sha256`, com o próprio nome dentro. O `release.sh` imprime o comando que sobe os quatro arquivos.
- **DT5. Cópia antiga: só o main olha o disco.** Um módulo próprio procura "LAP Reuniões.app" em `/Applications` e em
  `~/Applications`, comparando o nome normalizado (no disco o "õ" vem decomposto). Mover é `shell.trashItem`. O estado da
  faixa (fechada pela pessoa) fica nas configurações. Três canais novos (estado, mover, fechar), recusados com o app bloqueado.
- **DT6. Antigo aberto: confirmar antes de acusar.** Perder a trava de instância única não prova que quem a segura é o app
  antigo: pode ser o próprio LAP Workspace aberto duas vezes. O alerta de R9 só aparece se houver um processo rodando de
  dentro de "LAP Reuniões.app". Sem isso, o comportamento é o de hoje (sair e trazer a janela existente para a frente).
- **DT7. Item de login refeito uma vez.** Na primeira abertura com o nome novo, se "Abrir ao entrar no Mac" estiver ligado, o
  registro é refeito e uma marca nas configurações impede repetir a cada abertura.
- **DT8. A conferência é um gate.** Script novo que procura as quatro grafias (com e sem acento, com hífen, e "Meeting Scribe")
  fora de uma lista de caminhos e linhas permitidas, e entra como passo do `gates.sh`. A lista de permitidas é um arquivo
  versionado, revisado junto com o contrato; `_archive` entra inteiro.
- **DT9. Extensões: muda o nome, não a pasta.** Só `name` e `description` dos dois `manifest.json`. A constante da pasta
  (`S/plugins.ts:38`) fica.
- **DT10. Prompt e agente falso mudam juntos.** A frase do montador de boards está repetida em
  `T/fixtures/fake-claude.mjs:371`; a dos agentes está fixada em `T/automations-runner.test.ts:468`. Cada frase tem uma fonte
  só depois desta feature, ou o teste a importa.
- **DT11. Artboards por componente e por arquivo.** Seis componentes de barra lateral resolvem 63 artboards; os 42 que repetem
  a marca são editados um a um. Os prints de `docs/images` saem dos prints do smoke, no fim.
- **DT12. Frentes seguintes.** As specs e os contratos abertos que citam o nome são atualizados aqui. Os mockups ainda não
  aprovados das frentes 0.37.0 e 0.38.0 vivem em worktrees sem commit e trocam a marca quando essas frentes forem retomadas.

## Grafo de tarefas

| Contrato | Microtarefa | Arquivos que toca | Depende de | Wave |
|---|---|---|---|---|
| 244 | Marca padrão e textos de dentro do app (R1–R5): constante, as duas constantes do passado, os sete textos fixos, os dois "Meeting Scribe", a pasta do Drive e os literais do smoke que fixam o nome | `S/branding.ts`, `S/accounts.ts`, `S/settings-index.ts`, `R/…/googleFormat.ts`, `D/src/renderer/index.html`, `R/features/live/LiveScreen.tsx`, `R/features/redes/PublicationEditor.tsx`, `R/features/settings/EmailRulesSection.tsx`, `M/smoke.ts` (só os literais), `T/branding.test.ts`, `T/renderer/brand-fields.test.ts`, `T/google-drive.test.ts` | — | 1 |
| 245 | Empacotamento (R6, R11, R12, R14): nome do `.app`, do executável, dos auxiliares e do volume; textos de permissão; os dois instaladores e os dois `.sha256`; título da release e linha de instalação | `D/scripts/pack.sh`, `D/scripts/pack-linux.sh`, `D/scripts/release.sh`, `D/build/extendInfo.plist` | — | 1 |
| 246 | Extensões do Chrome e instruções da IA (R16, R17): nome e descrição das duas extensões; frases do Assistente, dos agentes e do montador de boards; guia do app | `D/extensions/meet/manifest.json`, `D/extensions/navegador/manifest.json`, `M/claude-cli/boards.ts`, `M/claude-cli/chat.ts`, `M/schedules/runner.ts`, `D/resources/assistente/guia-do-app.md`, `T/fixtures/fake-claude.mjs`, `T/automations-runner.test.ts`, `T/boards-pedir.test.ts` | — | 1 |
| 247 | Atualização e o que sai do app (R13, R15): busca pelo nome novo com queda para o antigo, texto de instalação, `User-Agent`, `PRODID`, marca de quarentena | `S/updates.ts`, `M/updates/*.ts`, `R/features/settings/UpdatesSection.tsx`, `S/invite.ts`, `M/chat/pdf-link.ts`, `M/whatsapp/files.ts`, `M/smoke-fixtures.ts`, `T/updates.test.ts`, `T/invite.test.ts`, `T/pdf-link.test.ts`, `T/main/whatsapp-files.test.ts` | 244 | 2 |
| 248 | Cópia antiga, antigo aberto e item de login (R8, R9, R10) | `M/app-antigo/*.ts` (novos), `M/index.ts`, `S/ipc.ts`, `S/settings-defaults.ts`, `D/src/preload/index.ts` se preciso, `R/app/Shell.tsx`, `R/app/FaixaAppAntigo.tsx` (novo), testes novos | 244 | 2 |
| 249 | Documentação e desenho (R18–R20): README, `docs/telas/README.md`, seção Marca do `design.md`, artboards e `canvas.json`, títulos do design system, specs e contratos abertos | `README.md`, `docs/telas/**`, `docs/specs/desktop-shell/design.md`, `docs/specs/{arquitetura-seguranca,reuniao-compartilhar-arquivo,agentes-topologia,assistente-agenda,desktop-shell}/**` | 244–248 | 3 |
| 250 | Script de conferência nos gates (R21) | `D/scripts/check-nome.sh` (novo), `D/scripts/nome-permitidos.txt` (novo), `D/scripts/gates.sh`, teste do script | 249 | 4 |
| 251 | Smoke, prints, artboards das telas novas, `docs/images`, auditoria dos prints e notas da versão | `M/smoke.ts`, `docs/telas/artboards/*` (novos), `docs/images/*`, `auditoria-prints.md`, `notas-release.md` | 249 | 4 |

Regras de wave conferidas: nenhuma dupla da mesma wave toca o mesmo arquivo; no máximo três por wave. `M/smoke.ts` aparece
no 244 (wave 1, só literais) e no 251 (wave 4). `M/index.ts` só no 248. `docs/telas` no 249 (wave 3) e no 251 (wave 4).

## Critérios que os contratos vão carregar

- **Invariante em todos:** `APP_NAME`, `com.lap.reunioes`, a pasta de dados e os canais `scribe:` não mudam; nenhum segredo
  entra em arquivo, log ou teste; nada é apagado sem clique.
- **244:** com marca `null` nas configurações, o nome é "LAP Workspace"; com nome próprio gravado, ele permanece; o smoke
  continua conferindo `app.getName() === 'Meeting Scribe'`.
- **245:** `Info.plist` com `CFBundleName`, `CFBundleDisplayName` e `CFBundleExecutable` novos e `CFBundleIdentifier` igual;
  quatro arquivos em `dist`; os dois `.dmg` com o mesmo SHA-256.
- **247:** release só com o asset antigo → acha; só com o novo → acha; com os dois → usa o novo; sem nenhum → "nenhuma versão
  nova", como hoje.
- **248:** sem cópia antiga, nenhuma faixa; com cópia, a faixa; "Mover" manda para o Lixo e troca o texto; falha mostra o texto
  de falha e a faixa volta na próxima abertura; "Agora não" grava e não volta; app bloqueado não mostra nem responde; o alerta
  de R9 só com processo do app antigo rodando; item de login refeito uma única vez.
- **250:** o script falha se alguém acrescentar "LAP Reuniões" fora da lista, e passa na árvore final.

## Gates desta feature

- **Por contrato:** os passos sem smoke de `D/scripts/gates.sh` (typecheck, lint, testes, build, literais de cor, formas,
  pytest), rodados pelo implementador no worktree dele. A partir do 250, também o passo novo do nome.
- **Por wave:** `pnpm gates` inteiro, com smoke, num branch de integração, antes de juntar na main. Um smoke por vez; tela
  destravada.
- **Na geração da versão:** conferir o `.app` e os quatro arquivos; varredura de chaves; instalação local com cópia dos dados
  e a cópia antiga em Aplicativos, que é justamente o caso de R8.

## Riscos

- **Primeira atualização.** Ela é contada pela 0.35.0, que não muda. O que protege é o asset com o nome antigo (R12) e as
  notas da versão (R14). O teste navegado precisa partir de uma 0.35.0 instalada.
- **Permissões do macOS.** Podem ser pedidas de novo. Não há contrato que evite; fica nas notas.
- **`release.sh` roda o gate inteiro.** A primeira geração com o nome novo é a primeira vez que o `pack.sh` novo roda de
  verdade. O 245 só é provado ali: prever uma geração de ensaio, sem publicar, antes da definitiva.
- **Nome com acento em caminho.** O `.app` antigo tem "õ" decomposto no disco. A comparação de R8 e a busca de processo de R9
  normalizam antes de comparar; há teste com as duas formas.
- **Artboards.** São 55 arquivos e 81 ocorrências; a edição é mecânica, mas o `canvas.json` e os componentes de barra têm de
  bater. O gate do nome (250) é quem prova que não sobrou nada.
- **Dependência.** Nada disto começa antes de a 0.35.0 estar publicada.

## Ajustes depois da redação dos contratos (31/12/2026)

Os contratos foram escritos conferindo arquivo e linha no código, e corrigem este plan nos pontos abaixo. Onde houver
diferença entre a tabela acima e um contrato, vale o contrato.

- **Extensões.** Ficam em `extensions/` na raiz do repositório, não em `apps/desktop/extensions/` (246).
- **Pasta do Drive.** Conta reconectada perde o id gravado da pasta e o app procura só pelo nome; para não criar uma segunda
  pasta, o 244 procura o nome novo e depois o antigo. Entra `M/google/drive-sync.ts` no 244, e a constante do nome antigo
  (DT2) ganha esse terceiro uso.
- **Smoke fora do 247.** O `User-Agent` escrito à mão em `M/smoke.ts:3051` é trocado pela função no 244, para o 247 não tocar
  no smoke. `UpdatesSection.tsx` não muda: já importa a constante.
- **248 toca também** `M/settings/schema.ts`, `M/settings/store.ts` e `T/settings-store.test.ts`. Os substitutos de teste
  dele ficam em `M/app-antigo/smoke.ts`, porque `M/smoke-fixtures.ts` é do 247, na mesma wave.
- **O smoke nunca olha a pasta Aplicativos de verdade nem chama o Lixo.** Esta máquina tem "LAP Reuniões.app" instalado; o 248
  obriga pasta e lixo falsos nos testes e no smoke (invariante).
- **`ps` com acento.** Chamado só com `PATH`, o `/bin/ps` estraga o "õ" e o alerta de R9 nunca apareceria. O 248 fixa
  `LC_ALL=en_US.UTF-8` e testa o nome em NFC e em NFD.
- **Arquivos órfãos distribuídos.** Testes que só passam um nome de app e comentários: 244. Os dois `.swift`, o `server.py` e
  o README do serviço do WhatsApp: 245. READMEs e comentários das extensões: 246. `prova/` entra na lista de permitidas.
- **Gate do nome** é o passo 5 de 9 do `gates.sh`, antes do smoke (250). Ele não pega nome partido em duas linhas; o único
  caso achado (`arquitetura-seguranca/contracts/87…:44-45`) é corrigido à mão no 249.
- **250 e 251 combinam nomes.** O 250 já lista os dois artboards que o 251 cria: `AppAntigoFaixa.dc.html` e
  `AppAntigoAlerta.dc.html`.
- **Prints.** Quatro novos: de 384 para 388. O alerta de R9 é do macOS e não é fotografado.
- **Só se prova rodando.** O 245 (Info.plist, auxiliares, volume, hashes) precisa do ensaio `bash scripts/pack.sh` no
  worktree; o alerta de R9 e o item de login depois de reiniciar a sessão ficam para o teste navegado.
