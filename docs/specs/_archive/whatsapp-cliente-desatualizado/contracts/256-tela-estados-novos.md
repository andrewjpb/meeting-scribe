# Contrato 256 — Tela: os estados novos do WhatsApp

Feature: whatsapp-cliente-desatualizado · Versão: 0.35.1 · Wave: 3 · Depende de: 255
Requisitos da spec: R5 a R10 na tela (DT8). Caminhos relativos a `apps/desktop/`. As linhas são as da tag `v0.35.0`.

## Pré-condições
- Spec e desenho aprovados em 31/12/2026. Os quadros estão em `docs/specs/whatsapp-cliente-desatualizado/mockups/png/`:
  `01-atualizando-componentes-claro.png`, `02-nao-foi-possivel-atualizar-claro.png`, `03-recusou-esta-versao-claro.png`,
  `04-recusou-esta-versao-escuro.png`, `05-qr-nao-chegou-claro.png`, `06-carregando-qr-claro.png`,
  `07-erro-do-codigo-claro.png` e `08-estado-do-whatsapp-recusado.png`. Se um quadro divergir de um texto daqui, vale o texto
  daqui. Sem os PNGs na pasta, pare e relate.
- O 255 está na base e entrega ao renderer:
  - `WhatsAppStatus.busy === 'updating'`, sempre com `state: 'stopped'` e com `progress`;
  - `WhatsAppStatus.error === 'update-failed'`, com `state: 'stopped'`;
  - `WhatsAppStatus.reason` e `WhatsAppPairing.reason`: `'outdated'`, ou ausente;
  - `scribe:whatsapp-pair` com falha: `{ error, reason? }`;
  - em `src/shared/whatsapp.ts`: `WHATSAPP_UPDATING_TEXT`, `WHATSAPP_UPDATE_FAILED_TEXT` e `WHATSAPP_NO_QR_TEXT`;
    `whatsappRefusalText({ state, reason })`, a única fonte das duas frases da recusa (`null` sem recusa); e `whatsappStateLabel`,
    que diz só o estado, com ou sem `reason`, e `WHATSAPP_UPDATING_TEXT` com `busy: 'updating'`.
- Com recusa, o estado diz se há conta: `pairing` é sem conta (R7); `disconnected` é conta já pareada (R10). `status.me` não serve
  para isso: só vem com `connected`.
- Hoje, o QR nulo vira um quadro vazio sem prazo (`src/renderer/src/features/settings/WhatsAppSection.tsx:69`), e a falha do código
  por número some em silêncio (`:60-63`).
- Os testes do renderer rodam com `react-dom/server`, sem DOM: nenhum `useEffect` roda neles. Por isso o prazo e as decisões
  ficam fora do componente.

## Superfície

### `src/renderer/src/features/whatsapp/pareamento.ts` (novo, sem React)
- `QR_PRAZO_MS = 15_000` e os dois textos que são só da tela:

  | Constante | Texto |
  |---|---|
  | `QR_ESPERA_TEXT` | `Gerando o QR…` |
  | `CODIGO_FALHOU_TEXT` | `Não foi possível pedir o código. Confira o número e tente de novo.` |

- `quadroDoQr({ qr, reason, semQrDesde, agora })` devolve `'recusado' | 'qr' | 'sem-qr' | 'esperando'`, nesta ordem de
  precedência; `'sem-qr'` quando `agora - semQrDesde >= QR_PRAZO_MS`.
- `iniciarPareamento({ pedir, mudou })`: pede já e a cada 3 s (`PAIR_POLL_MS`, que sai do componente), avisa cada mudança, tem
  `tentarDeNovo()` (pede na hora e recomeça os 15 s), `pedirCodigo(numero)` e `parar()`. **O prazo conta da abertura do painel**, ou
  do momento em que o QR que havia sumiu; nunca de antes de a pessoa abrir o painel.

### `src/renderer/src/features/settings/WhatsAppSection.tsx`
- `PairingPanel` (`:24`) usa o módulo acima e desenha por uma parte sem estado, exportada: `PareamentoView`. O
  `[data-whatsapp-pairing]` (`:67`) ganha `data-whatsapp-qr-state`, com o valor de `quadroDoQr`.
- `Section` (`:117`): a linha de estado (`:172-175`), os botões (`:178-209`) e as notas.
- Na recusa, a linha segue "Aguardando pareamento" ou "Desconectado" (`whatsappStateLabel`), e a frase fica na nota.
- As frases da recusa vêm de `whatsappRefusalText`, e os outros textos, das constantes: nenhum é repetido no renderer. O painel, que
  é sempre sem conta, a chama com `state: 'pairing'`.

| Estado | Onde | O que aparece | O que não aparece |
|---|---|---|---|
| Atualizando (quadro 01) | linha | `WHATSAPP_UPDATING_TEXT`, ` · ` e `progress` | todo botão do bloco |
| Não foi possível atualizar (02) | `Note` `whatsapp-update-failed`, ícone `TriangleAlert`; linha `Parado` | `WHATSAPP_UPDATE_FAILED_TEXT` e, na ação da nota, `Tentar de novo` (`data-action="whatsapp-update-retry"`), que chama `scribe:whatsapp-start` | "Ligar", "Remover" e a nota `whatsapp-error` |
| Recusa sem conta (03 e 04) | painel | `Note` `whatsapp-outdated` com a frase de `pairing` ("… para parear de novo."); abaixo, `Abrir Atualizações` (primário, `data-action="whatsapp-open-updates"`) e `Cancelar` | quadro do QR, instruções, campo do número, código, nota `whatsapp-pair-failed` |
| Esperando o QR (06) | quadro de 232 px | esqueleto parado e `QR_ESPERA_TEXT` | — |
| QR não chegou (05) | quadro de 232 px | ícone `TriangleAlert`, `WHATSAPP_NO_QR_TEXT` e `Tentar de novo` (secundário, `data-action="whatsapp-qr-retry"`) | — |
| Erro do código (07) | abaixo do campo | `CODIGO_FALHOU_TEXT`, em `text-12 text-rec` | — |
| Recusa com conta (08) | `Note` `whatsapp-outdated`, abaixo do aviso fixo; linha `Desconectado` | a frase de `disconnected` ("… para conectar de novo.") e, na ação da nota, `Abrir Atualizações` | "Parear" e o painel de pareamento |

Ação de nota é link ou botão com `NOTE_ACTION_CLASS` (`src/renderer/src/design/Note.tsx`). "Abrir Atualizações" leva sempre a
`settingsPath('geral', UPDATES_ANCHOR)`, que é `/configuracoes/geral#atualizacoes` (`src/shared/routes.ts:242`,
`src/renderer/src/features/settings/updatesStore.ts:11`), como em `AboutSection.tsx:54`.

**Quadro do QR.** 232 × 232 px, fundo `bg-bg-raised`, raio `--radius-control`, 20 px de margem interna. O esqueleto é um SVG de
192 × 164, `aria-hidden`, com `data-whatsapp-qr-loading`, 12 retângulos em `var(--bg-sunken)` e sem animação (`x y largura altura`):
`0 0 52 52`, `140 0 52 52`, `0 112 52 52`, `64 0 64 12`, `64 20 40 12`, `64 40 64 12`, `0 64 192 12`, `0 88 128 12`, `140 88 52 12`,
`64 112 128 12`, `64 132 88 12`, `64 152 128 12`. A legenda fica embaixo, em `text-12 text-text-muted`.

### `src/renderer/src/features/whatsapp/WhatsAppScreen.tsx`
Só o aviso `whatsapp-not-connected` (`:1249-1261`): quando `whatsappRefusalText(status)` não é `null`, o texto é o dela e a ação "Abrir Contas" vira
"Abrir Atualizações" (`data-action="whatsapp-open-updates"`, o mesmo destino). Sem recusa, fica como está.

### Testes
`test/renderer/whatsapp-pareamento.test.ts` (novo: o módulo, com `vi.useFakeTimers`) e
`test/renderer/whatsapp-section-estados.test.tsx` (novo: as telas, com `renderToStaticMarkup`, no molde de
`test/renderer/whatsapp-ritmo-section.test.tsx`).

## Critérios de aceite

### Prazo e decisão (`whatsapp-pareamento.test.ts`)
- **CA1.** Dado `pedir` que sempre responde `qr: null`, então aos 14 999 ms o quadro é `'esperando'` e aos 15 000 ms, `'sem-qr'`.
- **CA2.** Dado `'sem-qr'`, quando `tentarDeNovo()`, então `pedir` é chamado na hora, o quadro volta a `'esperando'` e só vira
  `'sem-qr'` de novo 15 s depois.
- **CA3.** Dado `'sem-qr'`, quando um pedido traz QR, então o quadro é `'qr'`, sem clique.
- **CA4.** Dado um QR na tela que some (`qr: null`), então o quadro é `'esperando'` e os 15 s contam desse momento.
- **CA5.** Dado `reason: 'outdated'`, então o quadro é `'recusado'` na hora, mesmo antes dos 15 s e mesmo que o estado do app já
  trouxesse o motivo antes de o painel abrir.
- **CA6.** Dado um pedido de QR que rejeita ou responde `{ error: 'service' }`, então o aviso de hoje (`whatsapp-pair-failed`)
  aparece, e o quadro segue a regra dos 15 s.
- **CA7.** Dado `parar()`, então nenhum pedido novo sai, e a resposta de um pedido em curso não muda nada.
- **CA8. Código.** Dado `pedirCodigo` que rejeita ou responde `{ error: 'service' }`, então o erro do código é marcado e o quadro e
  os 15 s não mudam. Com `{ error: 'service', reason: 'outdated' }`, o quadro vira `'recusado'` e o erro do código não é marcado.
  Um pedido novo, editar o número ou a passagem para `'recusado'` limpa o erro.
- **CA9. Uma fonte só.** Dado `src/renderer/src` lido como texto, então nenhum arquivo contém `recusou esta versão`, e
  `WhatsAppSection.tsx` e `WhatsAppScreen.tsx` usam `whatsappRefusalText`.

### Configurações, fora do painel (`whatsapp-section-estados.test.tsx`)
- **CA10. Atualizando.** Dado `{ state: 'stopped', busy: 'updating', progress: 'Baixando e instalando do PyPI…' }`, então
  `[data-whatsapp-line]` tem exatamente `Atualizando os componentes do WhatsApp… · Baixando e instalando do PyPI…`, e
  `[data-whatsapp-controls]` não tem nenhum `<button>`.
- **CA11. Barra lateral.** Dado o estado de CA10, então `whatsappInstalled(status.state)` é `true`: o item WhatsApp da barra
  (`src/renderer/src/app/Sidebar.tsx:40`) continua lá.
- **CA12. Falhou.** Dado `{ state: 'stopped', error: 'update-failed' }`, então a linha é `Parado`;
  `[data-notice="whatsapp-update-failed"]` tem `role="alert"`, o texto
  `Não foi possível atualizar os componentes do WhatsApp. Verifique a internet e tente de novo.` e a ação `Tentar de novo`; e não
  existem `[data-action="whatsapp-start"]`, `[data-action="whatsapp-remove"]` nem `[data-notice="whatsapp-error"]`.
- **CA13. Tentar de novo.** Dado CA12, quando a ação é clicada, então `scribe:whatsapp-start` é chamado uma vez. Dado o estado
  seguinte, sem `error`, a nota não aparece. O clique é uma ação exportada, como `ritmoAcoes` no molde.
- **CA14. Outros erros.** Dado cada outro valor de `WHATSAPP_ERRORS`, com `state: 'stopped'`, então a nota `whatsapp-error`, "Ligar" e
  "Remover" aparecem como hoje.
- **CA15. Recusa com conta.** Dado `{ state: 'disconnected', reason: 'outdated' }`, então a linha é `Desconectado`;
  `[data-notice="whatsapp-outdated"]` tem
  `O WhatsApp recusou esta versão do app. Atualize o LAP Reuniões para conectar de novo.` e a ação `Abrir Atualizações`; não existe
  `[data-action="whatsapp-pair"]`; "Desligar" continua. Com o painel ou a tela de risco abertos nesse momento, eles fecham como em
  "Cancelar".

### Painel de pareamento (`whatsapp-section-estados.test.tsx`, por `PareamentoView`)
- **CA16. Recusa sem conta.** Dado `'recusado'`, então `[data-whatsapp-qr-state="recusado"]` tem
  `O WhatsApp recusou esta versão do app. Atualize o LAP Reuniões para parear de novo.`, o botão primário `Abrir Atualizações` e
  `Cancelar`, nessa ordem; e **não** tem `[data-whatsapp-qr]`, `[data-whatsapp-qr-loading]`, `[data-whatsapp-pair-hint]`, "Aponte a
  câmera", `#whatsapp-phone`, "Pedir código", `[data-whatsapp-pair-code]` nem `[data-notice="whatsapp-pair-failed"]`. Dado o app com
  `pairing` e o motivo, a linha do bloco segue `Aguardando pareamento`.
- **CA17. Destino.** Dado cada "Abrir Atualizações" (painel, nota do bloco e tela do WhatsApp), então ele leva a
  `/configuracoes/geral#atualizacoes`.
- **CA18. Esperando.** Dado `'esperando'`, então o quadro tem `[data-whatsapp-qr-loading]` com `aria-hidden="true"` e 12 `<rect>`, a
  legenda `Gerando o QR…` com `role="status"`, e nenhuma classe de animação.
- **CA19. Não chegou.** Dado `'sem-qr'`, então o quadro tem, com `role="alert"`,
  `O QR não chegou. Verifique a internet e tente de novo.`, e o botão secundário `Tentar de novo`; não há
  `[data-whatsapp-qr-loading]`.
- **CA20. O resto fica.** Dado `'esperando'`, `'sem-qr'` ou `'qr'`, então a dica, a frase "Aponte a câmera…", o campo do número, "Pedir
  código" e "Cancelar" continuam.
- **CA21. Erro do código.** Dado a falha sem motivo e o número `+55 11 90000-0000` no campo, então
  `[data-whatsapp-code-error]` vem depois do campo, com `role="alert"`, as classes `text-12` e `text-rec` e o texto
  `Não foi possível pedir o código. Confira o número e tente de novo.`; o campo tem `aria-describedby` com o id dele e mantém o
  número; não há `[data-whatsapp-pair-code]`. Sem erro, nem o elemento nem o `aria-describedby` existem.

### Tela do WhatsApp (`whatsapp-section-estados.test.tsx`)
- **CA22. Com conta.** Dado `{ state: 'disconnected', reason: 'outdated' }`, então `[data-notice="whatsapp-not-connected"]` tem
  `… para conectar de novo.` (a frase inteira de CA15) e a ação `Abrir Atualizações`; "Abrir Contas" não aparece.
- **CA23. Sem conta.** Dado `{ state: 'pairing', reason: 'outdated' }`, então o aviso tem a frase de CA16 e a mesma ação.
- **CA24. Sem motivo.** Dado `disconnected`, `pairing` ou `stopped` sem `reason`, então o aviso é
  `O WhatsApp não está conectado. Ligue o serviço e pareie o celular em Configurações › Contas.`, com `Abrir Contas`.

### Geral
- **CA25. Igual a hoje.** Dado cada estado de `WHATSAPP_STATES` sem `reason`, sem `busy` e sem `error`, então a linha e os botões
  são os da base.
- **CA26. Design.** Dado o código novo, então ele usa `Note`, `Button`, `TextField` e `Icon` do design, e os gates de cor e de formas
  passam. A fidelidade aos quadros é conferida nos prints do 257.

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
- O QR só aparece depois da tela de risco deste pareamento; "Cancelar" continua mandando `scribe:whatsapp-pair-cancel`.
- O painel fecha sozinho ao conectar (`:136`). A recusa sem conta (`pairing`) não o fecha.
- `data-whatsapp-state`, `data-whatsapp-line`, `data-whatsapp-qr`, `data-whatsapp-pairing` e os `data-action` de hoje continuam:
  o smoke usa todos.
- A constituição visual é `docs/specs/desktop-shell/design.md`: plano, sem sombra, sem pílula, raio de 4 ou 6 px, `Note` nunca
  modal.

## Fora de escopo desta tarefa
- Qualquer arquivo de `src/main`, `src/shared` ou do serviço. Faltou um dado: pare e relate (é do 253 ou do 255).
- A barra lateral não mostra estado do WhatsApp e não muda.
- Os outros textos de "não está conectado" não mudam: `chat/WhatsAppScopeSection.tsx`, `chat/ActionCards.tsx`,
  `atendimento/AtendimentoProposal.tsx` e os erros de envio da tela do WhatsApp (`WhatsAppScreen.tsx:46`).
- Fora do painel, a recusa **sem** conta não ganha nota em Configurações: "Parear" continua e leva, depois do aviso de risco, ao
  estado de CA16.
- Smoke, prints, artboards, guia do app e notas (257). Biblioteca (252) e `release.sh` (254).
- Mudar textos do aviso de risco, "Remover" e "Sair da conta".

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
5. Qualquer diferença entre um quadro e o que ficou na tela, com o nome do PNG.
