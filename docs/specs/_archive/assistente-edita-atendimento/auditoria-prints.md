---
feature: assistente-edita-atendimento
tipo: auditoria-prints
contrato: 242
data: 2026-12-16
semana: 2026-W51
---

# Auditoria dos prints: o Assistente editando o agente de atendimento (0.35.0)

Os seis prints novos do grupo `assistenteEditaAtendimento` do smoke (CA1, CA3, CA4 e CA5 do contrato 242), abertos um a um
contra os quadros aprovados `mockups/png/01`, `01e`, `03`, `04`, `05` e `06`. A coordenação revê com os PNGs do gate da wave.

Diferenças que vêm só do ambiente do smoke e não contam como divergência: a barra lateral no nível Assistente (com as
conversas do smoke) no lugar da raiz que o mockup desenha, o painel Contexto aberto à direita (por isso a coluna da conversa é
mais estreita e algumas frases quebram em mais linhas), a faixa "Nova versão 0.35.0" do atualizador falso e "Áudio do
sistema · não verificado", a falta das três bolinhas da janela, o título da conversa (o primeiro pedido do roteiro, "Mude as
regras do agente Reca…"), "Todas as reuniões (9)", os horários e o rodapé de custo do agente falso, e os textos do Assistente
acima de cada cartão, que são os curtos do agente falso e não os do mockup. Os cartões rolam até o fim da conversa, então a
pergunta da pessoa às vezes fica acima, fora do print.

| Print | Quadro | O que conferir | Visto no print |
|---|---|---|---|
| `assistente-atendimento-editar-light` | 01 | Título "Editar agente de atendimento · Recados"; Nome e Modelo lado a lado só com o valor; "Regras" com "Antes:" esmaecido e "Depois:" logo abaixo; Tom e "Nunca diga ou prometa" só com o valor quando não mudam; a linha "Vale em 2 conversas, a partir da próxima mensagem." com o ícone de informação acima de um traço; "Salvar alterações" (primário, com o visto), "Editar" (com o lápis) e "Descartar". | Confere. Difere do quadro em dois pontos de roteiro: só as regras mudam (o quadro muda também o "nunca", por isso lá o "Nunca diga ou prometa" tem antes e depois), e as regras aparecem em três linhas, uma por regra, porque o agente do smoke tem as regras com quebras de linha (o quadro as escreve num parágrafo). A regra nova é "Se perguntarem o horário, informar que a recepção abre às 8h." e não a do e-mail do quadro (um pedido com "e-mail" cai na regra do email do agente falso). |
| `assistente-atendimento-editar-dark` | 01e | O mesmo no escuro, só com os tokens do escuro: "Antes:" esmaecido, o botão primário em `--accent` claro, o traço acima da linha "Vale em…". | Confere, com o mesmo conteúdo do claro. |
| `assistente-atendimento-editar-salvo-light` | 03 (o último cartão) | O cartão depois de "Salvar alterações": os valores em cinza, o antes e o depois das regras mantidos, "Agente de atendimento atualizado" com o visto e o atalho "Abrir em Automações › Atendimento"; sem botões e sem a linha "Vale em…". | Confere. Os outros três estados do quadro 03 ("Nada muda: o agente já está assim.", "Já existe um agente com esse nome." com "Recados → Cadastro Aurora" e o botão desabilitado) são conferidos pelo DOM no check `editarSemMudanca`, sem print; o do agente que não existe não está no smoke (só nos testes do 238). |
| `assistente-atendimento-conversa-ligar-pausado-light` | 04 | Título "Ligar atendimento · Bruno Lima" com o telefone; "Hoje: Recados · … · ligado · pausado até HH:MM" e "Depois: … · ligado · sem pausa"; a nota em `--bg-sunken` com a barra `--title`, o ícone de pausa, "Pausado até HH:MM porque você respondeu.", a caixa "Retomar agora" marcada e a frase "Retomar não envia nada e não responde o que chegou durante a pausa."; o Modo, "Apresenta-se como assistente", a linha do ritmo e a das opções; "Confirmar" e "Descartar". | Confere a nota, a caixa marcada, a frase e as linhas "Hoje" e "Depois". Difere do quadro em três pontos de roteiro e um de app: o modo é "Rascunho para eu aprovar" (o quadro está em "Responder sozinho", por isso lá aparecem o aviso de risco e a caixa do aceite); a linha do ritmo diz "em mensagens curtas" (o ritmo padrão das Configurações do smoke divide mensagens); o cartão depois de "Confirmar" do quadro não sai neste print (o resultado "Ligado em Rascunho, sem pausa." aparece no topo do print seguinte e é conferido pelo DOM no `ligarPausado`); e, porque o agente do smoke tem personagem, o rosto da capivara aparece antes de "Recados" nas linhas "Hoje" e "Depois" (comportamento do contrato 214, que o quadro não desenha). |
| `assistente-atendimento-conversa-retomar-light` | 05 | Título "Retomar atendimento · Bruno Lima"; "Hoje" pausado e "Depois" sem pausa; a frase fixa numa nota com o ícone de informação; só "Confirmar" e "Descartar", sem Modo nem aviso de risco. | Confere. No topo do print, o cartão do `ligarPausado` já feito, com "Ligado em Rascunho, sem pausa." e "Abrir a conversa". Difere do quadro: o modo é Rascunho (o quadro, "Responder sozinho"), o rosto do personagem nas linhas, e a frase quebra em duas linhas por causa do Contexto aberto. O cartão depois de "Confirmar" ("Atendimento retomado.") aparece no topo do print seguinte. |
| `assistente-atendimento-conversa-pausa-resposta-light` | 06 | Título "Ajustar a pausa · Bruno Lima"; o agente e o modo só para leitura, em cinza; "Pausar quando eu responder"; "60 min → Não pausar" com a seta; o segmentado "Pausar | Não pausar" com "Não pausar" marcado; "Confirmar" e "Descartar". | Confere. No topo, o cartão do retomar já feito ("Atendimento retomado."). Difere do quadro: a conversa é a do Bruno e o agente é o Recados em Rascunho (o quadro usa a Recepção Aurora, um robô, com o Cadastro Aurora em "Responder sozinho"), e o rótulo "Pausar quando eu responder" sai em peso 500 no app (no quadro, peso normal), como os rótulos de campo do painel. O cartão depois de "Confirmar" ("Não pausa mais quando você responde.") é conferido pelo DOM no `pausaResposta`. |

## Para a coordenação conferir

- O rótulo "Pausar quando eu responder" em peso 500 no cartão "Ajustar a pausa" (no quadro 06, peso normal). É o único
  desvio de estilo visto; o resto dos seis prints segue os quadros.
- Os quadros 02 (o "Editar" aberto) e 04e (o ligar pausado no escuro) não têm print no smoke.
