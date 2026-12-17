# Contrato 243 — A janela não se desloca ao abrir a conversa pelo Histórico dos atendimentos

Feature: assistente-edita-atendimento (entra na 0.35.0 a pedido do Andrew em 16/12/2026) · Wave: 3 · Depende de: —
Origem: teste navegado da 0.34.0 (16/12/2026), achados 1 (alta) e 2 (média). Caminhos relativos a `apps/desktop/`.

## O defeito (observado no app instalado 0.34.0, janela de 1120 pt)
- Em Automações › Atendimento › Histórico, focar uma linha com Tab e apertar Enter abre a conversa do WhatsApp na
  mensagem certa (realçada), mas **o conteúdo da janela inteira sobe 175 pt**: os primeiros itens da barra lateral
  (Início, Boards) somem por cima e sobra uma faixa branca embaixo, em todas as telas, até o foco de teclado ser levado
  de volta ao topo (Shift+Tab até "Início").
- Pelo clique na linha acontece o mesmo com 8 pt. Pelo item do painel "Atendimentos desta conversa" não acontece.
- Hipótese a confirmar (não é instrução): um `scrollIntoView`/`focus()` sem `preventScroll` rolando um ancestral que
  não deveria rolar (a raiz da janela/`body`) em vez de só o contêiner da lista de mensagens.

## Superfície
- A investigação é livre (só leitura) no renderer. A correção deve ficar nos arquivos do caminho "abrir a conversa na
  mensagem" (`irParaMensagem` em `src/renderer/src/features/whatsapp/whatsappStore.ts` e o componente que rola até a
  mensagem, contrato 230) e/ou na linha do Histórico (`src/renderer/src/features/atendimento/AtendimentoLog.tsx`, contrato
  235) e/ou no estilo da raiz, o que for a causa real.
- Testes do renderer onde der para provar (ex. que a rolagem usa o contêiner e `preventScroll`), em arquivos de teste
  já existentes desses componentes ou num novo.
- NÃO tocar: `src/main/**`, `src/preload/**`, `src/shared/ipc.ts`, `src/renderer/src/features/chat/**` (outra frente
  da wave 3 mexe nesses).

## Critérios de aceite
- CA1. Depois de abrir a conversa pelo Histórico com Tab+Enter, `document.scrollingElement.scrollTop === 0` e a raiz do
  app (e a barra lateral) não ficam deslocadas: o topo da barra lateral continua na mesma posição de antes da navegação.
- CA2. O mesmo pelo clique na linha do Histórico e pelo item do painel da conversa.
- CA3. A mensagem continua aberta, visível e realçada por 3 s (o comportamento do contrato 230 não muda).
- CA4. Nenhuma outra tela que rola até um item (lista de conversas, e-mail, reuniões) muda de comportamento.
- CA5. O relatório explica a causa real com arquivo:linha e como a correção a elimina.
- CA6. Teste que falharia sem a correção (por exemplo, conferindo `preventScroll`/o alvo da rolagem), quando for possível
  em jsdom; se não for, diga por quê no relatório — a prova final fica no smoke do contrato 242.

## Gates
`pnpm --filter @meeting-scribe/desktop typecheck`, `lint`, `test`, `build`, todos verdes. Pode rodar o smoke no máximo
duas vezes para reproduzir/confirmar, e SÓ se `ps -axo pid,comm,args | awk '$0 ~ /--smoke/ && $2 !~ /awk|zsh/'` não
mostrar outro smoke rodando. Não commitar.
