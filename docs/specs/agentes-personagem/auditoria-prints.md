---
feature: agentes-personagem
tipo: auditoria-prints
contrato: 218
data: 2026-12-10
semana: 2026-W50
---

# Auditoria dos prints: agentes com personagem (0.32.0)

Os 13 prints do grupo `personagem` do smoke (D18) do gate verde da ponta do contrato 217 (10/12/2026, 02:41: 369 PNGs,
503 checks ok, nenhum `"ok": false`), abertos um a um contra os quadros aprovados `mockups/png/01` a `12`. O smoke não
foi rodado de novo neste contrato (a versão refaz o gate inteiro logo depois).

Diferenças que vêm só do ambiente do smoke e não contam como divergência: a janela de 1120 px (o mockup tem 1280, por
isso as listas e as galerias ficam em duas colunas e não em três), os nomes com "Smoke" e os agentes, conversas e
execuções dos outros grupos do smoke, os contatos do WhatsApp falso em quadrado azul, a faixa "Nova versão 0.32.0" do
atualizador falso, a falta das três bolinhas da janela e do nível Redes na barra lateral, e as horas da madrugada.

Conferido também contra `docs/specs/desktop-shell/design.md`: cores dos tokens nos dois temas (nada fora deles à vista),
nenhuma sombra fora da imagem do personagem, raios 4 e 6, a moldura de raio 6 nos avatares de 40 px para cima e de
raio 4 nos rostos de 20 e 24, texto em pt-BR, e os rostos de 20 e 24 que aparecem (onça, tatu, coruja, beija-flor e
bem-te-vi) sem orelha ou bico cortados.

| # | Quadro | Print do smoke | O que confere | O que diverge | Veredito |
|---|---|---|---|---|---|
| 1 | `01-agentes` | `agentes-personagem-agentes-light` | Cartões com o personagem em 64 (raio 6, fundo claro da arte), nome, descrição, o estado com o quadrado de 8 e a cor certa ("Trabalhando · rodando agora" em `--accent`, "Chamando · a última execução falhou" em `--rec`, "Pausado · agendamento desligado" em `--text-faint`), a pose de cada estado (a coruja trabalhando, o tatu chamando, o beija-flor pausado), a última atividade ("Começou às 02:39", "Falhou às 02:39 · Ver em Execuções", "Ainda não rodou"), "Hoje" com "2 execuções", "1 execução 1 falha" e "nada ainda", o rodapé (modelo, reuniões, "1 agendamento") e Editar, Duplicar e Excluir. | O print foi tirado com a lista rolada: a frase da aba e os botões "Agentes prontos" e "Novo agente" ficam acima, fora da vista (P11). "A cada mensagem" não aparece porque o agente da triagem não está neste estado do roteiro (provado por check). Tamanhos de texto do contrato, não do quadro (P6). | Divergência aceitável |
| 2 | `08-agentes-escuro` | `agentes-personagem-agentes-dark` | Os mesmos cartões no escuro: fundo `--bg-raised`, fio `--line-strong`, o `--accent` e o `--rec` do escuro, e a arte com o seu fundo claro dentro da moldura, como no quadro. | Os mesmos do item 1 (lista rolada). | Divergência aceitável |
| 3 | `02-atendimento` | `agentes-personagem-atendimento-light` | A aba Atendimento em cartões: Jaci "Passou para você · atendendo 1 conversa" com a onça chamando e a linha "Ana Souza chegou uma imagem", Gui "Ligado · atendendo 1 conversa" com "Ainda não respondeu", Capi "Parado · nenhuma conversa" com a pose pausada (decisão 4); "Hoje" com "1 passada"; o rodapé "Haiku · 1 conversa · Rascunho"; "Agentes prontos" antes de "Novo agente". | O cartão "Respondendo" do quadro 02 está no print 10 (decisão 5: vale a folha 09). O Histórico fica abaixo, fora da vista. O texto do motivo é o do modelo, sem "·" (adendo A3 do 212). | Divergência aceitável |
| 4 | `03-form-atendimento` | `agentes-personagem-form-atendimento-light` | "Novo agente de atendimento" com "Personagem", a grade de 6 × 3 com o bicho em 13/600 e o papel em 12, a Onça marcada com o fio forte e o fundo `--bg-sunken`, todos os 18 na ordem do catálogo. | "Sem personagem" aparece como uma caixa quadrada, não como rádio do mesmo grupo (P7). "Mico-leão-dour…" sai cortado com reticências em 1120 (P10). O Nome e o Tom sugeridos ficam abaixo, fora da vista (provados por check). | Fora do padrão |
| 5 | `04-form-automacoes` | `agentes-personagem-form-automacoes-light` | Nome "Cora", Descrição vazia, "Jeito" com "Atenta e ponderada, mostra os números antes da opinião." e "55/500", os atalhos Direto, Acolhedor, Formal e Descontraído, a dica "Como ele escreve. Entra nas instruções como estilo, depois das regras. Os atalhos só preenchem o campo.", o bloco "Ícone e cor" fechado com o selo de 20 e "Vale quando o agente está sem personagem.". | Texto do formulário passando por baixo da barra de abas fixa ao rolar (P4, visível logo abaixo de "Agentes"). A grade fica acima, fora da vista (está no print 4). | Fora do padrão |
| 6 | `05-whatsapp` | `agentes-personagem-whatsapp-light` | O selo do cabeçalho com o rosto da onça; no painel, o Agente "Jaci Loja" com o rosto de 24 ao lado; a resposta do agente com a marca "Agente · 02:38"; o restante do painel da 0.31.0 igual. Em 20 e 24 px, sempre o rosto da pose padrão (decisão 6). | Com o painel aberto em 1120 px, o selo sai cortado ("Jaci L… · passou para v…") e a lista de conversas some, então a etiqueta com o rosto não aparece no print (P3). | Fora do padrão |
| 7 | `06-assistente` | `agentes-personagem-assistente-light` | O cartão "Criar agente de atendimento" com "Personagem", o avatar de 40, "Onça · Vendas", "Sugerido pelo Assistente", "Trocar" aberto com a grade de 9 × 2 e a onça marcada, "Trocar o personagem não muda o nome nem o tom deste cartão.", "Sem personagem", Nome, Regras, Tom, "Nunca diga ou prometa", Modelo e os botões. | Com o Contexto aberto, a coluna fica estreita: o Modelo vai para baixo das Regras (no quadro, ao lado do Nome) e "Sem personagem" quebra em duas linhas (P12). | Divergência aceitável |
| 8 | `07-execucoes-agendamentos` (alto) | `agentes-personagem-execucoes-light` | A coluna Agente com o rosto de 20 (bem-te-vi em "Pesquisa na internet") e o selo de ícone e cor nos agentes sem personagem; agentes excluídos só com o nome, sem imagem quebrada. | As execuções do roteiro (Cora e Tito) não ficam à vista; os filtros e o cabeçalho da tabela ficam acima (P8). | Fora do padrão (roteiro) |
| 9 | `07-execucoes-agendamentos` (baixo) | `agentes-personagem-agendamentos-light` | A coluna Agente com o rosto de 20 (bem-te-vi, beija-flor, tatu, coruja) e o selo de "Minhas tarefas"; "Ainda não rodou", "Erro · 0 s · agora" em `--rec`, os interruptores e as ações de hoje. | Em 1120 os nomes do agendamento e do agente quebram em duas linhas ("Agente do / smoke", "Agenda da / semana") e o cabeçalho fica acima, fora da vista (P13). | Divergência aceitável |
| 10 | `09-folha-de-estados` | `agentes-personagem-estados-light` | Os três estados na própria aba: Jaci "Passou para você" (onça chamando), Gui "Respondendo · atendendo 1 conversa" com "Respondendo Bruno Lima agora" (sagui trabalhando), em `--accent`. | O terceiro estado sai "Parado · nenhuma conversa" com a pose pausada, e não "Pausado até HH:MM" (P8; o "Pausado até" é provado por check). A folha do quadro (as quatro poses e os tamanhos de 20 e 24, nos dois temas) não tem print próprio: o escuro está no print 2 e os rostos pequenos nos prints 6, 8 e 9. | Fora do padrão (roteiro) |
| 11 | `10-agentes-prontos` | `agentes-personagem-prontos-agentes-light` | "← Agentes", "Agentes prontos", "Cada agente pronto chega parado: sem agendamento, até você pedir ou agendar.", os cartões na ordem do catálogo (Tadeu, Tuca, Bia, Lara…) com avatar de 64, nome em 15/600, papel em 12 `--text-muted`, a descrição, a nota com `Globe` "Precisa da fonte Internet ligada." no Tuca, o fio e "Adicionar" com `Plus`. | Duas colunas em 1120; só os quatro primeiros à vista; nenhum "Já adicionado" neste estado (provado por check). | Divergência aceitável |
| 12 | `11-atendimento-prontos` | `agentes-personagem-prontos-atendimento-light` | "← Atendimento", "Agente de atendimento só responde nas conversas em que você o colocar.", Capi, Jaci e Gui com o papel, a descrição, "Tom" e o jeito, "Adicionar". | Avatar de 64, não o maior do quadro (decisão 13). Duas colunas em 1120. | Divergência aceitável |
| 13 | `12-instalacao-nova` | `agentes-personagem-instalacao-nova-light` | "Agentes prontos" antes de "Novo agente", a faixa `Note` com `Info` "Estes três já vieram prontos. Veja os outros em Agentes prontos." com o link, Beto, Bia e Tuca "Parado · sem agendamento", "Ainda não rodou", "Hoje nada ainda", o rodapé sem contagem de agendamento (decisão 14). | A faixa tem o X de fechar, que o quadro não desenha (D15, aceito). O "Internet desligada" do rodapé da Tuca fica abaixo, fora da vista. | Divergência aceitável |

Resumo: 8 com divergência aceitável (1, 2, 3, 7, 9, 11, 12 e 13), 5 fora do padrão (3 de tela: itens 4, 5 e 6; 2 do
roteiro do smoke: itens 8 e 10), nenhum quebrado. Nenhum print saiu no estado errado a ponto de não mostrar a tela; os dois do roteiro
mostram a regra (o rosto na coluna, os estados com pose), mas não o caso que o D18 pedia.

## Desvios autorizados

- **Decisão 5**: o cartão trabalhando do atendimento diz "Respondendo" (vale a folha 09 sobre o quadro 02).
- **Decisão 6**: em 20 e 24 px, sempre o rosto da pose padrão (o Gui pausado do quadro 05 não muda de pose no selo).
- **Decisão 7**: "às HH:MM" em todos os lugares ("Rodou às 08:00", e não "Rodou hoje às 08:00").
- **Decisão 13**: avatar de 64 nas duas galerias (o quadro 11 desenhou maior).
- **Decisão 14**: o rodapé do cartão sem a contagem quando é zero, e "Internet desligada" no pronto que precisa dela.
- **D15**: o X na faixa da instalação nova.

## Pendências (para contrato próprio, do 220 em diante; nada corrigido aqui)

Nenhum código foi alterado por este contrato. Severidade: quebrado / fora do padrão / sugestão.

1. **Fora do padrão** (antigo, anterior à 0.32.0). Na aba Atendimento, a lista de agentes e o uso de cada um ("1 conversa · Rascunho") não acompanham o que outra janela salva; só o estado ao vivo acompanha. Não visível nos prints.
2. **Fora do padrão.** A passagem "Passou para você" de uma conversa sobrevive ao vínculo apagado: um agente novo ligado nessa conversa já nasce "Passou para você". Não visível nos prints (no print 3 a Jaci está "Passou para você" pela passagem do próprio roteiro).
3. **Fora do padrão**, confirmado no print `agentes-personagem-whatsapp-light`. WhatsApp com o painel aberto em 1120 px: o selo do agente no cabeçalho sai cortado ("Jaci L… · passou para v…") e a lista de conversas some.
4. **Fora do padrão**, confirmado no print `agentes-personagem-form-automacoes-light`. No formulário de agente, o texto passa visível por baixo da barra de abas fixa ao rolar.
5. **Divergência aceita** (decisão 13 e D15). Galeria com avatar de 64 em vez de 96; X na faixa, fora do quadro 12. Confirmado nos prints 12 e 13.
6. **Sugestão.** Cartão da lista: o texto extraído "Falhou às HH:MM ·Ver em Execuções" fica sem espaço antes do link (no print a linha lê bem: "Falhou às 02:39 · Ver em Execuções"); a linha do agente de triagem mostra "A cada mensagem · 1 agendamento", e o quadro 01 não mostra a contagem; os tamanhos de texto seguem o contrato (rótulo 13/600, nome 15/600), não o quadro (12/500 e 14/700).
7. **Fora do padrão**, visível no print `agentes-personagem-form-atendimento-light`. No formulário, o rádio "Sem personagem" fica fora do grupo de rádios (aparece como caixa quadrada na linha do rótulo); depois de "Sem personagem" não há sugestão anterior para comparar, então escolher um personagem em seguida não troca o nome nem o jeito que ficaram.
8. **Fora do padrão, do roteiro do smoke** (destaque: o print não mostra o caso pedido; `smoke.ts` não foi mexido, por ordem do adendo A2). `agentes-personagem-execucoes-light`: as execuções do roteiro (Cora e Tito) não ficam à vista, e deviam aparecer no alto da aba com o rosto de 20 na coluna Agente. `agentes-personagem-estados-light`: o terceiro estado sai "Parado" com a pose de pausado, e devia ser um cartão "Pausado até HH:MM" com a pose pausado; o "Pausado até HH:MM" é provado por check, não por print.
9. **Sugestão, do smoke.** Risco remanescente de virar a meia-noite entre semear e conferir a lista de reuniões (`smoke.ts` perto de 1371). O grupo `personagem` não restaura ids, execuções, conversas do Assistente, notificações nem o histórico do atendimento (por desenho, adendo 2 do 217).
10. **Sugestão**, visível no print `agentes-personagem-form-atendimento-light`. Na grade do seletor, "Mico-leão-dourado" sai cortado com reticências em 1120 px ("Mico-leão-dour…"); o quadro, em 1280, mostra inteiro.
11. **Sugestão, do roteiro do smoke.** `agentes-personagem-agentes-light` e `-agentes-dark` foram tirados com a lista rolada: a frase da aba e os botões "Agentes prontos" e "Novo agente" ficam fora da vista (o quadro 01 mostra a linha).
12. **Sugestão**, visível no print `agentes-personagem-assistente-light`. Com o Contexto aberto, "Sem personagem" quebra em duas linhas ao lado da frase "Trocar o personagem não muda o nome nem o tom deste cartão.".
13. **Sugestão**, visível no print `agentes-personagem-agendamentos-light`. Em 1120 px os nomes do agendamento e do agente quebram em duas linhas na tabela de Agendamentos.
