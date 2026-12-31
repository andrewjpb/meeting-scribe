# Contrato 251 — Smoke, prints, artboards das telas novas e notas da versão

Feature: nome-lap-workspace · Versão: 0.36.0 · Wave: 4 · Depende de: 249
Requisitos da spec: R14 (notas), R18 (prints de `docs/images`) e os passos 3, 6 e 7 da verificação. Caminhos relativos a
`apps/desktop/`, salvo indicação.

## Pré-condições
- Spec e desenho aprovados em 31/12/2026; os cinco quadros estão em `docs/specs/nome-lap-workspace/mockups/png/`.
- Os contratos 244 a 249 estão na base. Do 247: a release falsa de `src/main/smoke-fixtures.ts` já tem os quatro assets. Do 248:
  `src/main/app-antigo/smoke.ts` dá a pasta falsa de aplicativos, o lixo falso, o sinal de falha e a recriação do serviço; os textos estão em
  `src/shared/app-antigo.ts`.
- O smoke de hoje espera 384 prints (`src/main/smoke.ts:24834`:
  `SCREENS.length * THEMES.length + 272 + 8 + 8 + 13 + 3 + 6 + 6`, com 34 telas em `SCREENS`).

## Superfície
- `src/main/smoke.ts`: grupo novo `appAntigoChecks`, a extensão de `updatesChecks` (`:2955`), a de identidade (`:3672-3682`) e
  `expectedShots`. Os textos vêm das constantes: não escreva o nome antigo no arquivo.
- `docs/telas/artboards/AppAntigoFaixa.dc.html` (novo: os quatro quadros da faixa) e `AppAntigoAlerta.dc.html` (novo: o alerta
  nos dois temas), a partir do mockup aprovado, com os componentes de barra lateral que já existem. Os nomes são fixos: o
  contrato 250, da mesma wave, já os espera na lista.
- `docs/telas/artboards/canvas.json`: os dois em `boards` e em `order`, com título sem o nome antigo ("Faixa da cópia antiga em
  Aplicativos", "Alerta do app antigo aberto").
- `docs/images/*.png` (14 arquivos): substituídos pelos prints de mesmo nome do smoke desta versão.
- `docs/specs/nome-lap-workspace/auditoria-prints.md` e `docs/specs/nome-lap-workspace/notas-release.md` (novos).

## Critérios de aceite

### Smoke (relatório em `out/smoke/report.json`)
- **CA1. Nome.** Dado o app aberto sem marca própria, então `app.getName() === 'Meeting Scribe'`, o título da janela e a barra
  lateral são `LAP Workspace`, `document.title` é `LAP Workspace` e os itens do menu do app são `Sobre o LAP Workspace`,
  `Bloquear LAP Workspace`, `Ocultar LAP Workspace` e `Encerrar LAP Workspace`. Aqui o nome novo é escrito por extenso, para o
  check não repetir a constante.
- **CA2. Sem cópia, sem faixa.** Dado a pasta falsa inexistente, então `document.querySelector('[data-app-antigo]')` é `null`.
- **CA3. Faixa.** Dado a pasta `OLD_APP_BUNDLE` criada na pasta falsa e a janela recarregada, então a faixa tem
  `data-app-antigo="pergunta"`, o texto e as duas ações da tabela do 248, e continua lá ao ir para Reuniões e para
  Configurações. Prints `app-antigo-faixa-light` e `app-antigo-faixa-dark`, na tela Início.
- **CA4. Falha.** Dado o sinal de falha ligado, quando clica em "Mover o antigo para o Lixo", então `data-app-antigo="falhou"`
  com o texto de falha, a pasta continua no lugar, "Fechar" tira a faixa e `appAntigoDispensado` continua `false`. Print
  `app-antigo-falhou-light`.
- **CA5. Mover.** Dado o sinal desligado e a faixa de volta, quando clica no link, então `data-app-antigo="movido"`, a pasta sai
  da pasta falsa e está no lixo falso, e "Fechar" tira a faixa. Print `app-antigo-movido-light`.
- **CA6. Agora não.** Dado outra cópia na pasta falsa, quando clica em "Agora não", então a faixa some, `settings.json` tem
  `appAntigoDispensado: true`, a pasta continua no lugar e, com a janela recarregada, a faixa não volta. Este é o último passo do
  grupo, para nenhum print seguinte ganhar a faixa.
- **CA7. Volta depois da falha.** Dado a faixa fechada depois da falha (CA4), quando o serviço é recriado pelo substituto do 248
  (a "próxima abertura") e a janela é recarregada, então `data-app-antigo="pergunta"` de novo. CA5 parte daqui.
- **CA8. Bloqueio.** Dado o app bloqueado, quando o renderer chama os três canais `scribe:app-antigo-*`, então os três são
  recusados com o erro de bloqueio e nada é movido.
- **CA9. Atualização com os dois assets.** Dado a release falsa com os quatro, quando a pessoa atualiza, então os pedidos de
  download são só o `.dmg` e o `.sha256` com o nome novo, o arquivo em Downloads é o de `updateAssetName(version)`, nenhum
  arquivo com `legacyUpdateAssetName(version)` aparece e a instrução é a de `UPDATE_INSTALL_INSTRUCTION`. Os checks de hoje do
  grupo continuam verdes.
- **CA10. Contagem.** Dado `expectedShots`, então ganha `+ 4`, com uma linha de comentário no padrão das outras
  (`// Contrato 251: +4 (…)`): 384 → 388. O smoke sai com zero `"ok": false` e 388 PNGs, e `scripts/check-smoke.mjs` confirma.
- **CA11. Sem dado sensível no relatório.** Dado o `report.json`, então o grupo novo traz só números e booleanos, sem caminho de
  arquivo.

### Prints e artboards
- **CA12. `docs/images`.** Dado os 14 arquivos, então cada um é byte a byte igual (`cmp`) ao PNG de mesmo nome em `out/smoke/`,
  nenhum nome novo aparece e nenhum mostra a marca antiga. Se algum não tiver print de mesmo nome, não o substitua: relate.
- **CA13. Artboards.** Dado os dois novos, então os textos são os do 248, letra por letra; as cores são as de `tokens.css`; e o
  `canvas.json` é JSON válido, com os dois em `boards` e em `order`, sem sobrepor a área de outro artboard.
- **CA14. Auditoria.** Dado `auditoria-prints.md`, com frontmatter no padrão de
  `docs/specs/_archive/assistente-edita-atendimento/auditoria-prints.md`, então há uma linha por print novo (4) contra o quadro
  01, 02 ou 03, com o que bate e o que diverge; e uma linha para cada lugar do quadro 05 que um print de hoje mostra (barra
  lateral, bloqueio, Configurações › Sobre). O quadro 04 aparece como **não fotografado**: o alerta é do macOS e fica para o
  teste navegado.

### Notas da versão (R14)
- **CA15. Abre com o aviso.** Dado `notas-release.md`, então tem frontmatter `feature: nome-lap-workspace`, `versao: 0.36.0`,
  `data` e `semana` ISO do dia em que for escrito (use `date`), e o primeiro parágrafo depois do título, antes de qualquer
  seção, diz: o app mudou de nome e agora se chama LAP Workspace; é para arrastar o **LAP Workspace** para Aplicativos; o LAP
  Reuniões antigo pode ir para o Lixo; reuniões, contas e configurações continuam. Tem de fazer sentido para quem o lê na tela da
  0.35.0, que ainda diz "Arraste o LAP Reuniões".
- **CA16. Cabe na tela do app antigo.** Dado que o app mostra até 2 000 caracteres das notas como texto simples
  (`UPDATE_NOTES_MAX`, `src/shared/updates.ts:13`), então o aviso inteiro está nos primeiros 600 caracteres depois do
  frontmatter, sem tabela, link ou imagem.
- **CA17. Conteúdo.** Dado as notas, então há "O que muda" (nome em tudo que aparece, faixa da cópia antiga, aviso do antigo
  aberto, abrir ao entrar no Mac, nome das extensões, "a pasta do app no seu Drive") e "Limites conhecidos" (o macOS pode pedir
  as permissões de novo; a extensão já instalada só mostra o nome novo depois de salva e recarregada; quem já tem a pasta "LAP
  Reuniões" no Drive continua com ela). Português direto, para quem usa, sem nome de arquivo do código.

## Invariantes
- `src/main/index.ts:196` continua `const APP_NAME = 'Meeting Scribe'`, e `app.setName(APP_NAME)` (`:208`) continua antes de
  qualquer `getPath('userData')`. `test/branding.test.ts:219-228` passa sem edição desse caso.
- O identificador `com.lap.reunioes` (`scripts/pack.sh:60`) e o do auxiliar `com.lap.reunioes.calendar`, a pasta de dados
  (`~/Library/Application Support/Meeting Scribe`), o item do Chaveiro e os canais `scribe:` existentes não mudam.
- O item "Reuniões" da barra lateral, o ícone e a assinatura "LAP Software" não mudam (N4, N5).
- Regras do repositório: quem implementa não commita; textos em pt-BR com só a primeira letra maiúscula; nenhuma cor fora de
  `src/renderer/src/design/tokens.css`; nenhum segredo em arquivo, log ou teste; só dados fictícios em testes e no smoke.
- **O smoke não olha `/Applications` nem chama `shell.trashItem`**: só os substitutos do 248. Confira antes de rodar: a máquina
  tem o app antigo instalado de verdade.
- Os 384 prints de hoje continuam saindo com os mesmos nomes, e nenhum deles mostra a faixa.
- Nenhum código fora de `src/main/smoke.ts` muda. Se o smoke revelar um defeito, pare e relate antes de consertar.

## Fora de escopo desta tarefa
- `scripts/gates.sh`, `check-nome.sh` e `nome-permitidos.txt` (250, na mesma wave). Os artboards que já existem, o README e o
  `design.md` (249).
- Gerar a versão, publicar a release, publicar o canvas, mover a spec para `_archive` e a apresentação do cliente.
- Provar com o app instalado a instalação por cima, o alerta e o item de login: é o teste navegado, numa sessão nova.

## Gates
Este é o único contrato da feature que **pode** rodar o smoke antes da integração, porque é ele que o muda: no máximo 4 vezes,
com a tela destravada e nenhum outro smoke no ar
(`ps -axo pid,comm,args | awk '$0 ~ /--smoke/ && $2 !~ /awk|zsh/'` tem de sair vazio):

```bash
SMOKE_INICIO=$(node -e 'process.stdout.write(String(Date.now()))')
SMOKE_NO_SANDBOX=1 pnpm --filter @meeting-scribe/desktop smoke
node apps/desktop/scripts/check-smoke.mjs apps/desktop/out/smoke "$SMOKE_INICIO"
```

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

O `pnpm gates` inteiro da wave roda na integração, já com o passo do 250.

## Relatório esperado
1. Arquivos criados e alterados (caminhos), com uma linha do que mudou em cada um.
2. Saída resumida de cada gate (comando, código de saída, totais dos testes).
3. Uma linha por critério de aceite: atendido ou não, e onde está a prova (teste ou comando).
4. Dúvidas, linhas que não batiam com este contrato e qualquer ponto em que a instrução não pôde ser seguida ao pé da letra.
5. Quantas vezes o smoke rodou, a última linha dele e o total de PNGs.
