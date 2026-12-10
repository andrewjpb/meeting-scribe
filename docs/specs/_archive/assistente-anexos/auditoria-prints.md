---
feature: assistente-anexos
tipo: auditoria-prints
contrato: 201
data: 2026-12-09
semana: 2026-W50
---

# Auditoria dos prints: anexos do Assistente (0.30.0)

Os 8 prints do smoke do gate do contrato 201 (2ª rodada, `apps/desktop/out/gates-201-b.log`, 348 PNGs, nenhum check com `"ok": false`), abertos um a um contra os mockups aprovados `mockups/png/01` a `08`. Diferenças que vêm só dos dados do smoke (nomes "relatorio.pdf" e "nota-N.txt", tamanhos em bytes, "Sonnet" no lugar de "Opus", 9 reuniões em vez de 8, as conversas da barra lateral, a faixa "Nova versão 0.30.0" do atualizador falso, a falta das três bolinhas da janela) não contam como divergência e não se repetem na tabela.

| # | Mockup | Print do smoke | O que confere | O que diverge | Veredito |
|---|---|---|---|---|---|
| 1 | `01-campo-com-clipe` | `assistente-anexos-campo-light` | Clipe antes do seletor de modelo, na barra do campo; a ordem clipe, modelo, escopo, "Pensar mais", "Enviar"; "Enviar" desabilitado com o campo vazio; tamanhos e tokens do campo. | Nenhuma além dos dados. | Igual |
| 2 | `02-arrastando` | `assistente-anexos-arrastando-light` | A sobreposição tracejada de 2 px em `--accent` sobre a área da conversa (a barra lateral fica de fora), o conteúdo esmaecido por baixo e "Solte para anexar" no centro, em 15/500 `--title`. | Nenhuma além dos dados. | Igual |
| 3 | `03-faixa-de-anexos` | `assistente-anexos-faixa-light` | A faixa acima do texto, um chip por arquivo com o ícone do tipo (PDF e imagem), o nome, o tamanho em `--text-faint` e o "x"; o texto da pergunta abaixo; "Enviar" habilitado com chips prontos. | O print mostra só dois chips prontos; os estados "conferindo…" e recusado do mockup estão nos prints 04 e 08 (o "conferindo" dura milissegundos no smoke e não é fotografado). | Divergência aceitável: estado da cena, não do desenho |
| 4 | `04-limites` | `assistente-anexos-limites-light` | Chips recusados com fio e ícone `TriangleAlert` em `--rec`, o "x" para dispensar, os motivos de 20 MB, do tipo sem leitor e do disfarce; "Enviar" desabilitado sem chip pronto. | (a) Texto e forma do chip recusado (D10, abaixo). (b) O mockup mostra junto o aviso da pasta e oito chips prontos; o print mostra os três recusados de uma pergunta nova (o nono anexo recusado está no print 08; o aviso da pasta solta não é simulável no smoke, plan D13, e fica provado no vitest do 197). | Divergência aceitável (D10 autorizado; a cena difere pelo que o smoke consegue simular) |
| 5 | `05-mensagem-enviada` | `assistente-anexos-mensagem-light` | Os chips dos anexos acima do balão da pergunta enviada, alinhados à direita, sem o "x"; a resposta abaixo; o Contexto aberto à direita com a descrição nova da fonte Pastas ("Arquivos das pastas abaixo, as mesmas de Configurações › Claude; só leitura"). | Nenhuma além dos dados (a resposta é a do agente falso). | Igual |
| 6 | `06-contexto-pastas` | `assistente-anexos-contexto-pastas-light` | A linha Pastas com o interruptor ligado, a descrição nova, a lista das pastas com o nome e o caminho curto, "Remover" em cada uma e "Adicionar pasta…" no fim. | (a) Linhas compactas (D11, abaixo). (b) O aviso de recusa da pasta pessoal não aparece no print: o smoke confere a recusa (`recusaDaPastaPessoal: true`) mas fotografa a lista depois. (c) Os caminhos do smoke são de pasta temporária (`/private/var/fol…`), não `~/Documents/…`. | Divergência aceitável (D11 autorizado; o resto é dado do smoke) |
| 7 | `07-cartao-baixar-pdf` | `assistente-anexos-cartao-pdf-light` | O cartão "Baixar e ler o PDF" com `FileDown`, a origem do link à direita do título, `Globe` com o site em 13/600 e o endereço inteiro em 12 `--text-muted`, a frase "O arquivo é baixado para este Mac e vira anexo desta conversa.", o botão primário e "Descartar". | (a) O botão diz "Baixar e ler" (D12, abaixo). (b) O mockup traz também os estados anexado e com falha; o print mostra só o proposto (os outros dois são conferidos pelos checks `pdfCartao` e `pdfFalha`, sem print). (c) O endereço do smoke é curto e não quebra linha; a quebra em qualquer ponto (`break-all`) está no código. | Divergência aceitável (D12 autorizado; estados sem print cobertos pelos checks) |
| 8 | `08-faixa-de-anexos-escuro` | `assistente-anexos-faixa-dark` | Tema escuro: chips em `--bg-sunken` com fio `--line`, a caixa do campo em `--bg-raised`, o recusado com fio e texto em `--rec` do escuro, o ícone de texto (`FileCode`) nos `.txt`. | (a) A cena é a dos limites (7 prontos e o nono recusado com "Já são 8 anexos nesta pergunta, o limite."), não a do quadro 03. (b) Texto e forma do recusado (D10). (c) O chip pronto da mesma linha do recusado estica até a altura dele (a linha da faixa alinha os itens pela altura maior); fica alto e vazio embaixo. | Divergência aceitável; o item (c) é miudeza visual, registrada em Pendências como sugestão, não defeito |

Nenhum print foi tirado no estado errado: nada mudou no `smoke.ts` por causa desta auditoria (CA6).

## Desvios autorizados

- **D10, texto e forma do chip recusado.** O mockup põe o motivo na mesma linha do nome, depois de um ponto do meio, com textos curtos ("· Passa de 20 MB.", "· No máximo 8 anexos por pergunta."). O app põe o motivo numa segunda linha dentro do chip, sem o ponto, e com os textos de `CHAT_ATTACH_REFUSAL_TEXT` (`shared/chat-attachments.ts`): "Passa de 20 MB, o limite por arquivo.", "Já são 8 anexos nesta pergunta, o limite.", "O Assistente ainda não lê este tipo de arquivo.", "O conteúdo não corresponde ao tipo do arquivo.". Porquê: o motivo inteiro cabe sem cortar o nome, e o texto diz o limite, como pede a R7.
- **D11, linhas compactas das pastas no Contexto.** O mockup repete no Contexto a linha de pasta de Configurações (44 px, quadrado de 32 com o ícone, nome e caminho em duas linhas, "Remover" como botão secundário, a dica "Abre a janela do Mac para escolher." e o aviso como `Note`). O app usa `AssistantFoldersList variant="contexto"`: linhas de 28, ícone de 14 sem o quadrado, nome 13 e caminho curto 12 `--text-muted` numa linha só, "Remover" como botão de texto, sem a dica, e o aviso numa linha 12 com `role="status"` (plan D11). Porquê: o painel do Contexto tem 300 px e já lista dez fontes.
- **D12, "Baixar e ler".** O mockup chama o botão de "Baixar"; o app, de "Baixar e ler" (`data-action="chat-action-pdf-baixar"`), e "Tentar de novo" depois de uma falha. Porquê: o clique baixa e já deixa o PDF como anexo para o Assistente ler.

## Pendências (para contrato próprio; nada corrigido aqui)

- (a) Arquivo colado ou solto enquanto a pergunta está sendo enviada é descartado sem aviso.
- (b) O clique no cartão "Baixar e ler" não exige a fonte Internet ligada (decisão do plan D12, a confirmar como produto: o cartão é clique da pessoa, a ferramenta `baixar_pdf` exige a fonte).
- (c) No download do PDF, um redirecionamento de https para http é aceito.
- (d) A trava do "Retomar agora" (o pedido em curso) vale para o app inteiro, não por conversa, e a falha mostra a frase genérica do painel ("Não foi possível salvar.").
- (e) No `scripts/check-smoke.mjs`, a busca de `ok: false` olha qualquer objeto do relatório, não só os checks.
- (f) No check `colar` do smoke, a contagem de chips é lida sem esperar a faixa estabilizar.
- (g) Sugestão visual (print 08): o chip pronto na mesma linha de um chip recusado estica até a altura dele; `items-start` na faixa resolveria.
- (h) `clearPause` do contexto do smoke (`main/index.ts` e o tipo em `smoke.ts`) ficou sem uso depois da troca pelo clique em "Retomar agora"; pode sair num contrato que toque o `index.ts`.
