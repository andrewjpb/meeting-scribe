# Contrato 257 — Smoke, prints, artboards, documentação e notas da versão

Feature: whatsapp-cliente-desatualizado · Versão: 0.35.1 · Wave: 4 · Depende de: 256
Fechamento: os passos 1, 2, 4, 5 e 6 da verificação da spec, com o serviço falso. Caminhos relativos a `apps/desktop/`, salvo
indicação. As linhas são as da tag `v0.35.0`.

## Pré-condições
- Spec e desenho aprovados; os quadros estão em `docs/specs/whatsapp-cliente-desatualizado/mockups/png/`.
- Os contratos 252 a 256 estão na base. Do 253, as rotas do serviço falso, chamadas por `ctx.whatsapp.fake(ação, corpo)`:
  `outdated`, `no-qr` e `pair-fail`, cada uma com `{ on: true }` e `{ on: false }`. Do 255, `installed.json` com `requirements` e o
  refazer pelo índice local. Do 256, `data-whatsapp-qr-state`, `data-whatsapp-code-error` e as ações `whatsapp-update-retry`,
  `whatsapp-qr-retry` e `whatsapp-open-updates`.
- O smoke de hoje espera 384 prints (`src/main/smoke.ts:24834`:
  `SCREENS.length * THEMES.length + 272 + 8 + 8 + 13 + 3 + 6 + 6`, com 34 telas em `SCREENS` e 2 temas).
- O WhatsApp entra em `whatsappChecks` (`src/main/smoke.ts:6409`, chamado em `:24416`): `detect`, `install`, `risk`, `paired` e os
  seguintes. O índice de pacotes falso é uma pasta com um wheel (`src/main/smoke-fixtures.ts:452`).

## Superfície
- `src/main/smoke.ts`: cinco checks novos dentro de `whatsappChecks`, o passo do pareado recusado, o comentário do topo e
  `expectedShots`. `src/main/smoke-fixtures.ts`: só se um substituto novo for preciso.
- `docs/telas/artboards/WhatsAppParearEstados.dc.html` (novo: os estados, um abaixo do outro, claro e escuro), `canvas.json`
  (em `boards` e em `order`) e `docs/telas/README.md` (a linha da mudança, no padrão das outras, e a contagem de `:67`, de 119 para
  120). Se o desenho aprovado mudar o bloco em repouso, atualize também `ConfigContas.dc.html`.
- `resources/assistente/guia-do-app.md:158`: Python 3.12 ou mais novo, e um parágrafo com os estados novos e o que fazer em cada um.
- `README.md` da raiz (`:276`): Python 3.12 ou mais novo, só Apple Silicon, e uma frase dizendo que o app atualiza os componentes
  sozinho ao ligar.
- `services/whatsapp-bridge/README.md`: "Ligar" (refaz o ambiente quando a lista muda; encerra um serviço esquecido), "Log" (gravado
  durante a execução; `início` e `saída`), as rotas `/health` e `/pair` com `reason`, e a saída em até 3 s.
- `docs/specs/whatsapp-cliente-desatualizado/auditoria-prints.md` e `notas-release.md` (novos).

## Critérios de aceite

### Smoke (relatório em `out/smoke/report.json`, grupo do WhatsApp)
Os cinco vêm antes da leitura do QR (`paired`, `:6505`), nesta ordem, para os checks seguintes acharem o WhatsApp como hoje.

- **CA1. `updateFailed` (R6).** Dado o WhatsApp instalado e parado, `requirements` tirado do `installed.json` do `userData` do smoke
  e o wheel do índice falso renomeado, quando clica em "Ligar", então aparecem
  `Não foi possível atualizar os componentes do WhatsApp. Verifique a internet e tente de novo.` e `Tentar de novo`, o `venv` de
  antes continua lá e `venv.novo` não existe. Prints `whatsapp-atualizar-falhou-light` e `-dark`.
- **CA2. `updating` (R5).** Dado o wheel de volta, quando clica em "Tentar de novo", então a linha mostra
  `Atualizando os componentes do WhatsApp…`; ao fim, o estado é `pairing`, `installed.json` tem `requirements` com 64
  hexadecimais, e uma pasta com um arquivo plantado em `session/` antes do passo está com os mesmos bytes. Print
  `whatsapp-atualizando-light`.
- **CA3. `noQr` (R8).** Dado `no-qr` ligado e o painel aberto depois da tela de risco, então `data-whatsapp-qr-state` é
  `esperando`, com texto, e entre 15 e 20 s depois é `sem-qr`, com `O QR não chegou. Verifique a internet e tente de novo.` e
  `Tentar de novo`. Dado `no-qr` desligado e o clique em "Tentar de novo", então o QR aparece. Prints `whatsapp-sem-qr-light` e
  `-dark`.
- **CA4. `outdated` (R7).** Dado `outdated` ligado com o painel aberto, então aparece
  `O WhatsApp recusou esta versão do app. Atualize o LAP Reuniões para parear de novo.`, não há `[data-whatsapp-qr]`, e o atalho
  leva a `/configuracoes/geral` com a âncora `atualizacoes`. Dado `outdated` desligado, o QR volta. Prints
  `whatsapp-versao-recusada-light` e `-dark`.
- **CA5. `codeError` (R9).** Dado `pair-fail` ligado e um número fictício no campo, quando clica em "Pedir código", então
  `[data-whatsapp-code-error]` tem o texto do desenho, ao lado do campo; com `outdated` também ligado, o texto é o da versão
  recusada. Desligados os dois, o código `SMKE-1234` aparece e o erro some. Print `whatsapp-codigo-falhou-light`.
- **CA6. `refusedPaired` (R10).** Dado o WhatsApp conectado (depois do check `paired`), quando `outdated` liga, então a linha de
  Configurações e o aviso da tela WhatsApp mostram a frase de CA4. Quando desliga, o estado volta a `connected` e as 3 conversas
  estão na lista. Print `whatsapp-recusado-tela-light`.
- **CA7. Contagem.** Dado `expectedShots`, então ganha `+ 9`, com uma linha de comentário no padrão das outras
  (`// Contrato 257: +9 (…)`): 384 → 393. `scripts/check-smoke.mjs` confirma 393 PNGs e zero `"ok": false`. Se o desenho aprovado
  tirar ou juntar um estado, ajuste a conta e relate o número.
- **CA8. Log e processos.** Dado o serviço falso ainda rodando, então `bridge.log` do `userData` do smoke já tem uma linha com
  `início`. Dado o fim do smoke, então o PID do serviço que ele criou não existe mais.
- **CA9. Sem dado sensível.** Dado o `report.json`, então os checks novos trazem só textos da tela, números e booleanos, sem
  caminho de arquivo, número de telefone nem conteúdo de QR.

### Prints e artboards
- **CA10. Auditoria.** Dado `auditoria-prints.md`, com frontmatter no padrão de
  `docs/specs/_archive/assistente-edita-atendimento/auditoria-prints.md`, então há uma linha por print novo (9) contra o quadro
  aprovado, com o que bate e o que diverge, e a comparação de `whatsapp-pareamento-light` e `configuracoes-whatsapp-light` com a
  versão anterior, que não podem ter mudado.
- **CA11. Artboard.** Dado `WhatsAppParearEstados.dc.html`, então os textos são os da spec, letra por letra; as cores são as de
  `tokens.css`; e `canvas.json` é JSON válido, com o quadro em `boards` e em `order`, sem sobrepor outro.

### Documentação
- **CA12.** Quando roda `git grep -nE '3\.10 ou mais novo|0\.10\.0' -- README.md services apps/desktop/resources apps/desktop/src`,
  então sai vazio.
- **CA13. Guia do app.** Dado o guia, então ele cita as quatro frases da spec como estão na tela e diz, para cada uma, o que a
  pessoa faz. `test/assistant.test.ts` continua verde.

### Notas da versão
- **CA14. Frontmatter.** Dado `notas-release.md`, então tem `feature: whatsapp-cliente-desatualizado`, `versao: 0.35.1`, `data` e
  `semana` ISO do dia em que for escrito (use `date`).
- **CA15. O que a pessoa precisa saber.** Dado as notas, então, em linguagem de quem usa e sem nome de arquivo ou de biblioteca,
  dizem estas quatro coisas: por que o QR sumiu (o WhatsApp passou a recusar a versão antiga); que, ao ligar o WhatsApp, o app
  atualiza os componentes sozinho, uma vez, precisa de internet e leva alguns minutos; que as conversas guardadas ficam; e que é
  preciso ler o QR de novo em Configurações › Contas › WhatsApp.
- **CA16. Limites.** Dado as notas, então dizem que o Python mínimo agora é o 3.12 (`brew install python`), que o recurso é só para
  Mac com Apple Silicon, que o WhatsApp pode voltar a recusar no futuro e que, nesse caso, a tela avisa e o caminho é atualizar o
  app. **Não** prometem que o pareamento foi testado com uma conta real.
- **CA17. Cabe na tela do app.** Dado que o app mostra até 2 000 caracteres (`UPDATE_NOTES_MAX`, `src/shared/updates.ts:13`), então
  o texto depois do frontmatter tem até 2 000 caracteres, sem tabela, link ou imagem.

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
- O smoke só mexe no `userData` temporário dele, usa o índice de pacotes falso e o serviço falso, sem rede, e só encerra o serviço
  que ele mesmo subiu.
- Os 384 prints de hoje continuam saindo com os mesmos nomes. `docs/images/` não muda.
- Nenhum código fora de `src/main/smoke.ts` e `src/main/smoke-fixtures.ts` muda. Se o smoke revelar um defeito, pare e relate
  antes de consertar. Não ponha espera artificial no app para o print sair.

## Fora de escopo desta tarefa
- Consertar o serviço (253), o processo principal (255) ou a tela (256); biblioteca (252); `release.sh` e o passo a passo (254).
- Os passos 3, 7, 8 e 9 da verificação com o app instalado e o QR de verdade: são do aceite com o Andrew e do teste navegado.
- Gerar a versão, publicar, publicar o canvas, mover a spec para `_archive` e a apresentação do cliente.

## Gates
Este é o único contrato da feature que **pode** rodar o smoke antes da integração, porque é ele que o muda: no máximo 4 vezes, com
a tela destravada e nenhum outro smoke no ar (`ps -axo pid,comm,args | awk '$0 ~ /--smoke/ && $2 !~ /awk|zsh/'` tem de sair
vazio):

```bash
SMOKE_INICIO=$(node -e 'process.stdout.write(String(Date.now()))')
SMOKE_NO_SANDBOX=1 pnpm --filter @meeting-scribe/desktop smoke
node apps/desktop/scripts/check-smoke.mjs apps/desktop/out/smoke "$SMOKE_INICIO"
```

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

O `pnpm gates` inteiro da wave roda na integração.

## Relatório esperado
1. Arquivos criados e alterados (caminhos), com uma linha do que mudou em cada um.
2. Saída resumida de cada gate (comando, código de saída, totais dos testes).
3. Uma linha por critério de aceite: atendido ou não, e onde está a prova (arquivo e nome do teste, ou comando).
4. Dúvidas, linhas que não batiam com este contrato e qualquer ponto em que a instrução não pôde ser seguida ao pé da letra.
5. Quantas vezes o smoke rodou, a última linha dele e o total de PNGs.
