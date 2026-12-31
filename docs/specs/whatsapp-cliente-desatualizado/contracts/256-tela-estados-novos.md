# Contrato 256 — Tela: os estados novos do WhatsApp

Feature: whatsapp-cliente-desatualizado · Versão: 0.35.1 · Wave: 3 · Depende de: 255 e o desenho aprovado
Requisitos da spec: R5 a R10 na tela (DT8). Caminhos relativos a `apps/desktop/`. As linhas são as da tag `v0.35.0`.

## Pré-condições
- Spec aprovada em 31/12/2026 e **desenho aprovado em `docs/specs/whatsapp-cliente-desatualizado/mockups/png/`**. Sem os PNGs
  nessa pasta, pare e relate: os critérios marcados com `[DESENHO]` dependem deles, e o quadro aprovado vale sobre a sugestão
  escrita aqui.
- O 255 está na base e entrega: `WhatsAppStatus.busy === 'updating'` (com `state: 'stopped'` e `progress`),
  `WhatsAppStatus.reason` e `WhatsAppPairing.reason` (`'outdated'` ou ausente), `scribe:whatsapp-pair` respondendo erro como
  `{ error, reason? }`, o erro `'update-failed'` e as constantes `WHATSAPP_UPDATING_TEXT`, `WHATSAPP_UPDATE_FAILED_TEXT`,
  `WHATSAPP_OUTDATED_TEXT` e `WHATSAPP_NO_QR_TEXT` em `src/shared/whatsapp.ts`.
- Hoje, o QR nulo vira um quadro vazio sem prazo (`src/renderer/src/features/settings/WhatsAppSection.tsx:69`), e a falha do código
  por número some em silêncio (`:60-63`).
- Os testes do renderer rodam com `react-dom/server`, sem DOM: nenhum `useEffect` roda neles. Por isso o prazo e as decisões
  ficam fora do componente.

## Superfície

### `src/renderer/src/features/whatsapp/pareamento.ts` (novo, sem React)
- `QR_PRAZO_MS = 15_000`.
- `quadroDoQr({ qr, reason, semQrDesde, agora })` devolve `'recusado' | 'qr' | 'sem-qr' | 'esperando'`, nesta ordem de
  precedência; `'sem-qr'` quando `agora - semQrDesde >= QR_PRAZO_MS`.
- `iniciarPareamento({ pedir, mudou })`: pede já e a cada 3 s (`PAIR_POLL_MS`, que sai do componente), avisa cada mudança, tem
  `tentarDeNovo()` (pede na hora e recomeça os 15 s) e `parar()`. **O prazo conta da abertura do painel**, ou do momento em que o
  QR que havia sumiu; nunca de antes de a pessoa abrir o painel.

### `src/renderer/src/features/settings/WhatsAppSection.tsx`
- `PairingPanel` (`:24`) usa o módulo acima e passa a desenhar por uma parte sem estado, exportada: `PareamentoView`.
- O quadro do QR leva `data-whatsapp-qr-state` com o valor de `quadroDoQr`.
- `Section` (`:117`): a linha de estado (`:172-175`), os botões e as notas dos estados novos.

| Estado | Texto exato | Ação |
|---|---|---|
| Atualizando os componentes | `Atualizando os componentes do WhatsApp…` e o andamento (`progress`) | nenhuma |
| Não foi possível atualizar | `Não foi possível atualizar os componentes do WhatsApp. Verifique a internet e tente de novo.` | `Tentar de novo` (`data-action="whatsapp-update-retry"`), que chama `scribe:whatsapp-start` |
| Versão recusada | `O WhatsApp recusou esta versão do app. Atualize o LAP Reuniões para parear de novo.` | atalho para Configurações › Atualizações (`data-action="whatsapp-open-updates"`), em `settingsPath('geral', UPDATES_ANCHOR)`, como em `AboutSection.tsx:54` |
| QR não chegou | `O QR não chegou. Verifique a internet e tente de novo.` | `Tentar de novo` (`data-action="whatsapp-qr-retry"`) |
| Esperando o QR (antes dos 15 s) | `[DESENHO]` | nenhuma |
| Pedido de código que falhou | `[DESENHO]`; com motivo, a frase da versão recusada | o mesmo botão "Pedir código" |

Os textos vêm das constantes do 255; o componente não os escreve à mão.

### `src/renderer/src/features/whatsapp/WhatsAppScreen.tsx`
O aviso `whatsapp-not-connected` (`:1249-1261`) é o único lugar fora de Configurações que mostra o estado do WhatsApp. A barra
lateral só mostra ou esconde o item (`src/renderer/src/app/Sidebar.tsx:40`), sem texto de estado: não invente um lá, a não ser que
o desenho aprovado traga.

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
- **CA6.** Dado um pedido que rejeita ou responde `{ error: 'service' }`, então o aviso de hoje (`whatsapp-pair-failed`) aparece, e
  o quadro segue a regra dos 15 s.
- **CA7.** Dado `parar()`, então nenhum pedido novo sai, e a resposta de um pedido em curso não muda nada.
- **CA8.** Dado os pedidos com telefone, então eles não recomeçam os 15 s nem mudam o quadro, a não ser pelo motivo.

### Telas (`whatsapp-section-estados.test.tsx`)
- **CA9. Nenhum quadro mudo.** Dado cada valor de `quadroDoQr` diferente de `'qr'`, então o HTML do quadro tem texto visível. O
  `div` vazio de `:69` não existe mais.
- **CA10. Atualizando.** Dado `{ state: 'stopped', busy: 'updating', progress: 'Criando o ambiente Python…' }`, então a linha
  `[data-whatsapp-line]` tem `Atualizando os componentes do WhatsApp…` e o andamento, "Ligar" e "Remover" não podem ser clicados e
  "Tentar de novo" não aparece.
- **CA11. Falhou.** Dado `{ state: 'stopped', error: 'update-failed' }`, então a nota tem o texto da tabela, `role="alert"` e o
  botão `Tentar de novo`, que chama `scribe:whatsapp-start` uma vez. Durante a nova tentativa, a nota sai.
- **CA12. Recusado no painel.** Dado `quadroDoQr` `'recusado'`, então o texto da tabela está no lugar do QR, o atalho leva a
  `/configuracoes/geral#atualizacoes` e não há `data-whatsapp-qr`.
- **CA13. Recusado fora do painel (R10).** Dado `{ state: 'disconnected', reason: 'outdated' }` ou `pairing` com o motivo, e
  nenhum painel aberto, então o texto da tabela e o atalho aparecem no bloco, **inteiros**: a linha de estado não pode cortar a
  frase com reticências (hoje ela tem `truncate`, `:172`).
- **CA14. QR não chegou.** Dado `'sem-qr'`, então o texto da tabela e `Tentar de novo` estão no lugar do QR.
- **CA15. Código por número.** Dado o pedido que falha, então o erro aparece ao lado do campo, com `role="alert"` e
  `data-whatsapp-code-error`, ligado ao campo por `aria-describedby`; com `reason: 'outdated'`, o texto é o da versão recusada. Um
  pedido novo, ou editar o número, tira o erro. O número digitado continua no campo.
- **CA16. Tela do WhatsApp.** Dado o motivo e o estado diferente de `connected`, então o aviso `whatsapp-not-connected` traz o texto
  da versão recusada no lugar de "O WhatsApp não está conectado…". Dado sem motivo, o texto de hoje não muda.
- **CA17. Sem motivo, igual a hoje.** Dado cada estado de `WHATSAPP_STATES` sem `reason`, sem `busy` e sem `error`, então a linha e
  os botões são os da base.
- **CA18.** Dado o código novo, então as mudanças de estado são anunciadas (`aria-live="polite"` ou `role`), só há `Note`,
  `Button`, `TextField` e `Icon` do design, e nenhuma cor, sombra ou raio fora dos tokens.

### Dependem do desenho aprovado
- **CA19. `[DESENHO]` O que se esconde na recusa.** Dado `'recusado'`, então a dica da câmera, a frase "Aponte a câmera…" e o
  bloco "Ou conecte pelo número" aparecem ou somem conforme o quadro aprovado, assim como o botão "Parear" fora do painel.
- **CA20. `[DESENHO]` Texto do erro do código.** Dado o pedido que falha sem motivo, então o texto é, letra por letra, o do quadro.
- **CA21. `[DESENHO]` Espera antes dos 15 s.** Dado `'esperando'`, então o quadro mostra o texto e o indicador do desenho.
- **CA22. `[DESENHO]` Fora de Configurações.** Dado CA16, então a ação do aviso (atalho para Atualizações, "Abrir Contas" ou as
  duas) e a posição são as do quadro.
- **CA23. `[DESENHO]` Fidelidade.** Dado cada estado nos dois temas, então medidas, ícones, ordem dos elementos e rótulo do atalho
  são os dos PNGs.

Cada critério `[DESENHO]` ganha um caso em `whatsapp-section-estados.test.tsx` com o texto do quadro; medidas e cores são
conferidas nos prints do 257.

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
- O painel fecha sozinho ao conectar (`:136`), e a recusa não o fecha.
- `data-whatsapp-state`, `data-whatsapp-line`, `data-whatsapp-qr`, `data-whatsapp-pairing` e os `data-action` de hoje continuam:
  o smoke usa todos.
- A constituição visual é `docs/specs/desktop-shell/design.md`: plano, sem sombra, sem pílula, raio de 4 ou 6 px, `Note` nunca
  modal.

## Fora de escopo desta tarefa
- Qualquer arquivo de `src/main`, `src/shared` ou do serviço. Faltou um dado: pare e relate (é do 253 ou do 255).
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
5. Para cada `[DESENHO]`: o nome do PNG usado e o que foi escolhido.
