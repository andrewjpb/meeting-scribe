# Contrato 190: Corrigir os defeitos de tela achados na auditoria dos prints

Feature `boards` · Wave 7 (correção) · Depende de: 189 (mesclado) · Spec `../spec.md` (R11, R12, N5) · Auditoria `../auditoria-prints.md` · Mockups `../mockups/png/01..07`

## Pré-condições
- 180 a 189 mesclados na main. A auditoria (`auditoria-prints.md`) registrou 2 defeitos e 3 ajustes; este contrato corrige todos.
- Decisões da coordenadora (01/12/2026): os mockups aprovados pelo Andrew são o alvo; nenhum widget corta conteúdo no meio de uma linha; o que não cabe vira "+N" no rodapé do cartão.

## Superfície
- `apps/desktop/src/renderer/src/features/boards/widgets/` (WidgetTabela, WidgetLista, WidgetBarra, WidgetCartao, WidgetNumero e o que for preciso), `features/boards/boardsFormat.ts`, `features/boards/BoardsVazio.tsx`.
- `apps/desktop/src/shared/boards-catalogo.ts` (só rótulos de exibição e `descreverConsulta`), `apps/desktop/src/shared/boards-exemplos.ts` (só alturas, se a decisão D2 pedir).
- `apps/desktop/src/renderer/src/features/chat/BoardCards.tsx` (só a linha de descrição do widget).
- `apps/desktop/src/main/smoke-fixtures.ts` e, se necessário, `src/main/smoke.ts` (fixture e asserções dos prints dos Boards).
- Testes em `apps/desktop/test/renderer/boards-widgets.test.tsx`, `test/boards-catalogo.test.ts` e onde couber.
- `docs/specs/boards/auditoria-prints.md` (refazer as linhas dos 5 prints afetados com os prints novos).

## Critérios de aceite
- **CA1 (defeito, tabela)**: os cabeçalhos das colunas saem com a primeira letra maiúscula e no rótulo curto do mockup 02 ("Conversa", "De", "Mensagem", "Hora"): o catálogo ganha um `rotuloColuna` (ou equivalente) por campo, usado só na tabela; nos campos sem rótulo curto, o rótulo do catálogo capitalizado. Teste: tabela de `whatsapp-mensagens` com `conversa, autor, texto, em` renderiza exatamente esses quatro cabeçalhos.
- **CA2 (defeito, tabela)**: a coluna de texto longo (tipo `texto` com o campo marcado `longo` no catálogo: mensagem, assunto, última mensagem, título de tarefa) ocupa o espaço que sobra; as outras colunas de texto têm largura máxima (ex.: `max-w-[28%]`) com reticências. Teste: na tabela acima, só a coluna "Mensagem" é a flexível (`w-full`/`flex-1` ou sem `max-w`), e "Conversa"/"De" têm a largura máxima.
- **CA3 (defeito, corte)**: lista, tabela e barra nunca mostram uma linha cortada no meio: o widget calcula quantas linhas cabem na altura (`h` × 120 px, menos o cabeçalho do cartão, com a altura de linha de cada tipo: lista 44 com apoio / 32 sem, tabela 28, barra 28) e mostra só essas; se sobrar, um rodapé 11/16 muted "+N" (ou "e mais N"). Teste: lista com 10 linhas em `h: 1` mostra só as que cabem e o "+N" certo; barra com 8 categorias em `h: 1` idem.
- **CA4 (defeito, número)**: no widget número, o apoio `contagem-verdadeiro` igual a 0 não aparece (nada de "0 importante"); com 1 ou mais aparece como hoje. Teste.
- **CA5 (exemplos)**: no "Minha semana", "Tarefas por responsável" deixa de ficar espremido: ou passa a `h: 2` reorganizando a grade sem sobreposição (`posicionar`/`validarBoardInput` passam) ou mantém `h: 1` mostrando as barras que cabem com "+N", o que ficar mais fiel ao mockup 03; decisão registrada no relatório. `boards-exemplos.test.ts` atualizado.
- **CA6 (ajuste)**: o ícone do quadro tracejado do estado vazio tem 24 px (mockup 01).
- **CA7 (ajuste)**: a descrição do widget no cartão `board-editar`/`board-criar` não mostra "contagem" para lista e tabela (ex.: "Reuniões · últimos 7 dias" em vez de "Reuniões · contagem"); `descreverConsulta` só inclui a métrica para número, barra, linha e rosca. Teste em `boards-catalogo.test.ts`.
- **CA8 (prints)**: as fixtures do smoke passam a ter conversas com não lidas e etiquetas da triagem suficientes para a rosca "Por etiqueta" aparecer desenhada no print `boards-whatsapp-*`, e com linhas bastantes para o "+N" aparecer em pelo menos um widget do "Minha semana". `expectedShots` não muda.
- **CA9 (auditoria)**: `auditoria-prints.md` refeito para os 5 prints afetados (vazio ×2, whatsapp ×2, semana, cartão editar) com veredito "ok", conferidos contra os mockups abrindo os PNGs novos.

## Invariantes
- Nenhum atributo `style` inline; cores só por token; tipografia e alturas do design.md.
- Motor (`boards-query.ts`) e store não mudam de comportamento; só apresentação, catálogo de rótulos, exemplos e fixtures.
- Nenhum check existente do smoke é afrouxado.

## Fora de escopo
- Arrastar/redimensionar widgets; novos tipos de widget.

## Gates
- `pnpm gates` completo na raiz (tela desbloqueada, `caffeinate -d -i -u -t 2400 &`, sem outro smoke rodando).
- Testes novos exigidos por CA1–CA5 e CA7.
