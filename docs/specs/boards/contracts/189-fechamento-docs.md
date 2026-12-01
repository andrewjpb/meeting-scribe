# Contrato 189: Fechamento: README, guia do app, `design.md`, `docs/telas`, auditoria dos prints e notas da versão

Feature `boards` · Wave 6 · Depende de: 188 (todos mesclados) · Spec `../spec.md` (inteira; "Telas de impacto no usuário") · Plan `../plan.md` (D20, D21, D22, D23, o catálogo e as regras de widget) · Mockups 01 a 07. **Você não commita.** Roda na própria branch `boards` (`~/Documents/GitHub/meeting-scribe-boards`). Só documentação; código do app só se a auditoria dos prints achar um defeito, e aí você **para** e devolve ao coordenador (correção em contrato próprio, 190 em diante).

## Pré-condições
- 180 a 188 mesclados; `pnpm gates` verde na ponta; os 10 PNGs novos do smoke na pasta de prints do último smoke (o caminho sai do relatório do smoke).
- Leia como molde: `docs/specs/_archive/whatsapp-arquivos/{auditoria-prints,notas-release}.md` e o contrato 178 desse arquivo; `docs/telas/README.md` e um artboard existente (`docs/telas/artboards/AssistenteTarefas.dc.html`); a seção "Telas" de `docs/specs/desktop-shell/design.md` (Início `:150`, Notificações `:172`) e a "Barra lateral em pilha" (`:84-96`).

## Superfície
- **`README.md`** (raiz): a feature Boards na lista de funcionalidades (o que é, os dois exemplos, pedir na tela e pelo Assistente, nada salvo sem clique, atualização ao vivo), e a linha `userData/boards.json` onde os arquivos do app são listados.
- **`apps/desktop/resources/assistente/guia-do-app.md`**: a seção Boards (com o marcador `<!-- tela: boards -->` que o 184 pôs) completa: o que é um board, a lista dos 7 tipos de widget, os 10 domínios em linguagem de gente (sem ids), os exemplos, "Pedir um board…" com a prévia, os cartões do Assistente ("monte um board…", "adicione…"), a fonte Boards no Contexto, renomear/duplicar/apagar, ⌘⇧B, e os limites (20 boards, 16 widgets). O `test/assistant.test.ts` do guia continua verde.
- **`docs/specs/desktop-shell/design.md`**: (a) na "Barra lateral em pilha", Boards na raiz (segundo item, `LayoutDashboard`) e na lista das seções com nível (só com boards, D21), com a linha "Novo board"; (b) uma seção **Boards** em "Telas" no formato das outras (data, feature, mockup aprovado, rota `/boards/:id?`, `features/boards/`): cabeçalho de 44 (D22), grade de 12 colunas com linhas de 120 e `gap-4` (D4), o cartão do widget no padrão do Início, cada tipo de widget com as medidas do 183, os estados (carregando, WhatsApp desligado, não pôde ser montado, vazio), a paleta `--chart-N` (D23), o estado vazio com os exemplos, a prévia do pedido e a confirmação inline de apagar; (c) a linha "Atualizada em 01/12/2026 com a tela Boards (feature `boards`)" no cabeçalho do arquivo. A tabela de cores já tem os `--chart-N` (183): não duplicar.
- **`docs/telas/`**: artboards novos no padrão dos existentes, a partir de `docs/specs/boards/mockups/Boards.html`: `Boards.dc.html` (WhatsApp ao vivo, claro e escuro), `BoardsVazio.dc.html` (vazio com os exemplos), `BoardsSemana.dc.html`, `BoardsPrevia.dc.html` e `AssistenteBoards.dc.html` (cartões criar e editar); o índice `docs/telas/README.md` com as cinco linhas; os artboards existentes que mostram a raiz da barra lateral ganham o item Boards (lista no relatório).
- **`docs/specs/boards/auditoria-prints.md`** (novo): uma linha por PNG novo (10) com o mockup correspondente (01 a 07), o que bate e o que diverge (layout, textos, cores, tema), e o veredito (ok / ajuste / defeito). Divergência aceitável (dado de fixture diferente do mockup) é anotada como tal; defeito de app → pare e devolva.
- **`docs/specs/boards/notas-release.md`** (novo): frontmatter `feature: boards`, `versao: 0.28.0`, `data`, `semana`; título "Notas da versão: Boards" e 5 a 7 tópicos em linguagem de quem usa (o que é, exemplos, pedir em uma frase, pelo Assistente, ao vivo, privacidade: só o que o app já mostra, nada sai do Mac além do pedido ao Claude, nada salvo sem clique).
- **`docs/specs/boards/plan.md`**: só o frontmatter `status: em-teste` e, na seção "Fechamento", a linha do que ficou pendente (se algo ficou).

## Critérios de aceite
- **CA1**: `grep -n "Boards" README.md` acha a seção; `grep -n "boards.json" README.md` acha a linha.
- **CA2**: o guia tem as palavras "Pedir um board", "⌘⇧B", "20 boards" e "16 widgets"; `test/assistant.test.ts` verde.
- **CA3**: `design.md` tem a seção "**Boards.**" em "Telas" e Boards na lista da raiz e das seções com nível; `test/tokens.test.ts` verde (a tabela não foi duplicada).
- **CA4**: os cinco artboards novos abrem no navegador sem erro de console e aparecem no `docs/telas/README.md`; nenhum literal de cor fora do padrão dos artboards existentes.
- **CA5**: `auditoria-prints.md` com 10 linhas, cada uma com o nome do PNG, o mockup e o veredito; nenhuma com "defeito" sem a devolução ao coordenador registrada.
- **CA6**: `notas-release.md` com o frontmatter completo e sem termo técnico (nenhum "zod", "IPC", "store", "JSON").

## Invariantes
- Nenhum arquivo de código muda (`git diff --stat` só em `README.md`, `apps/desktop/resources/assistente/guia-do-app.md`, `docs/**`).
- `spec.md` não muda; a spec só é arquivada pelo coordenador depois do teste navegado.

## Fora de escopo desta tarefa
- O teste navegado (sessão nova, skill `relatorio-teste-navegado`), a versão 0.28.0, o arquivamento em `docs/specs/_archive/boards/` e a apresentação do cliente (passos do coordenador, depois deste contrato).

## Gates
- `cd ~/Documents/GitHub/meeting-scribe-boards && SMOKE_NO_SANDBOX=1 caffeinate -dimsu pnpm gates`
- Nenhum teste novo.
