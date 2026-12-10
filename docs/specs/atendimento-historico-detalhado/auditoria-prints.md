---
feature: atendimento-historico-detalhado
tipo: auditoria-prints
contrato: 236
data: 2026-12-10
semana: 2026-W50
---

# Auditoria dos prints: histórico detalhado dos atendimentos (0.34.0)

Os seis prints novos do grupo `atendimentos` do smoke (CA9 do contrato 236), da segunda rodada do implementador (378
PNGs, 518 checks ok, nenhuma falha), abertos um a um contra os quadros aprovados `mockups/png/01`, `04`, `05`, `06` e
`09`. A coordenação revê com os PNGs do gate da wave.

Diferenças que vêm só do ambiente do smoke e não contam como divergência: a janela de 1120 px (o mockup tem 1280, por
isso Tema e Detalhe ficam mais estreitos e quebram em mais linhas), a faixa "Nova versão 0.34.0" do atualizador falso e
"Áudio do sistema · não verificado" na barra lateral, a falta das três bolinhas da janela e do item Redes, os números da
barra, a foto da Ana como um quadrado azul, o agente "Recados" no lugar de Capi (sem personagem), o tema fixo "Assunto de
teste" do agente falso e os horários (tudo "Hoje, HH:MM", com segundos de espera, pela escala de tempo do smoke). A lista
e os totais incluem os atendimentos dos grupos anteriores do smoke na conversa da Ana; os agentes desses grupos já foram
excluídos, então a coluna Agente mostrava "Agente excluído" cortado em "Agente …"; corrigido depois desta auditoria: a célula passou a dizer "Excluído" e as células de pessoa e agente ganharam o nome completo na dica.

| Print | Quadro | O que conferir | Visto no print |
|---|---|---|---|
| `whatsapp-atendimentos-painel-light` | 01 | Painel Atendimento da conversa da Ana com a seção "Atendimentos desta conversa": período com "7 dias" marcado, os totais (chegaram, respondidos, sem resposta em `--rec`, espera média), pelo menos dois itens, o primeiro "Não respondeu" com "você tinha respondido há pouco (pausa até HH:MM)" e "esperando há …" em `--rec` com a ampulheta, o segundo "Respondeu" com o tema e "esperou … · 2 mensagens"; seta à direita de cada item; "Mostrar mais N"; nada de estado vazio. | Confere: "20 chegaram · 10 respondidos · 10 sem resposta · 1 s de espera média", "Não respondeu · você tinha respondido há pouco (pausa até 15:20) · esperando há 1 s", "Respondeu · Assunto de teste · esperou 4 s · 2 mensagens", depois "Passou para você" e "Propôs", e "Mostrar mais 16". Difere do quadro: a seção está rolada até o título, então "Atendendo desde…" e a nota "Pausado até… porque você respondeu." ficam acima, fora do print (o `desde` confere o texto pelo DOM); o item do "Respondeu" não está marcado como atual (o clique vem depois, no `abrirDoPainel`). |
| `whatsapp-atendimentos-painel-dark` | 04 | O mesmo no escuro: só tokens do escuro, `--rec` claro no "Não respondeu" e na espera correndo, `--accent` no "Passou para você", segmentado com "7 dias" em destaque. | Confere, com o mesmo conteúdo do claro; o segmentado marca "7 dias" com fundo claro e texto escuro, como o quadro 04. |
| `whatsapp-atendimentos-mensagem-light` | (02, o clique) | Depois do clique na linha do Histórico: a rota do WhatsApp com a conversa da Ana aberta, a mensagem "Fico no aguardo então." realçada (fundo `--bg-sunken` na largura da conversa) e à vista. | Confere: a conversa da Ana aberta, rolada até o fim, com a faixa do realce na mensagem do `pausaDoDono`; o selo "Reca… · pausado até 15…" no cabeçalho e "1 atendida" na lista. O quadro 02 mostra o realce a partir do painel; o print é o caminho pelo Histórico (o realce pelo painel é conferido pelo DOM no `abrirDoPainel`). |
| `automacoes-atendimentos-historico-light` | 05 | Aba Atendimento rolada até o Histórico: título e "Uma linha por atendimento. Clique para abrir na conversa.", os três seletores ("Todas as pessoas", "Todos os agentes", "Todos os desfechos") e o período com "7 dias", os totais e a tabela Quando · Pessoa · Agente · Desfecho · Espera · Tema · Detalhe com pelo menos três linhas, a seta em cada uma e nenhum "Limpar filtros". | Confere: "25 chegaram · 10 respondidos · 15 sem resposta · 1 s de espera média", seis linhas à vista (o "Não respondeu" da Ana com "há 2 s" em `--rec`, o "Respondeu" com "Assunto de teste" e "2 mensagens", Propôs, Passou para você), sem "Limpar filtros". Difere do quadro: os cartões dos agentes ficam acima, fora do print (o quadro mostra o rodapé deles). |
| `automacoes-atendimentos-historico-dark` | 09 | O mesmo no escuro. | Confere, mesmo conteúdo do claro, com `--rec` claro e `--accent` claro. |
| `automacoes-atendimentos-filtrado-light` | 06 | Filtros "Ana Souza" e "Não respondeu" com a borda em `--accent`, "Limpar filtros" à vista, totais que batem com a lista e só linhas "Não respondeu" da Ana. | Confere: quatro linhas da Ana, todas "Não respondeu" (o do roteiro com a espera correndo, "fora do horário", "mensagem chegou antes de o agente ser ligado · 2 mensagens" e "todos os atendimentos pausados"), "4 chegaram · 0 respondidos · 4 sem resposta". Difere do quadro em dois pontos: "Limpar filtros" quebra para a linha de baixo na janela de 1120 (no quadro, em 1280, fica ao lado do período); e a espera média diz "sem dados", não "11 min", porque a média conta só os atendimentos com resposta (regra do contrato 228), enquanto o quadro 06 calculou a média dos "Não respondeu". |

## Para a coordenação conferir

- A espera média do filtro "Não respondeu" ("sem dados" no app, "11 min" no quadro 06): decidir se o quadro ou a regra
  do contrato 228 vale. Hoje o app segue o contrato.
- O "Limpar filtros" na segunda linha em 1120 px: o quadro 08 só desenha a barra sem filtro nessa largura.
