---
feature: passagem-e-volta-de-versao
tipo: auditoria-prints
contrato: 226
data: 2026-12-10
semana: 2026-W50
---

# Auditoria dos prints: faixa da recuperação (0.33.0)

Os três prints novos do grupo `recuperacao` do smoke (D13), do gate da wave 4 (372 PNGs, 508 checks ok, nenhuma falha),
abertos um a um contra os quadros aprovados `mockups/png/01`, `02` e `04`.

Diferenças que vêm só do ambiente do smoke e não contam como divergência: a janela de 1120 px (o mockup tem 1280, por
isso a lista fica em duas colunas e não em três, e a frase de cima quebra em duas linhas), a faixa "Nova versão 0.33.0"
do atualizador falso na barra lateral, a falta das três bolinhas da janela e do nível Redes na barra, e os números da
barra lateral. As contagens da faixa (3 agentes e 2 conversas) vêm do aviso aberto à mão no marcador do smoke: os
cartões do print não são os recuperados.

## `recuperacao-agentes-light` (quadro 01)

O print mostra a aba Agentes com a faixa entre a linha de cima ("Cada agente tem instruções…", "Agentes prontos" e
"Novo agente") e a lista, como no quadro: fundo `--bg-sunken`, barra de 3 px em `--title` à esquerda, o ícone de
arquivo restaurado em `--text-muted`, o texto inteiro em duas linhas, "Recuperamos 3 agentes e 2 conversas do
atendimento que uma versão anterior do app tinha deixado de fora. As conversas voltaram desligadas: ligue as que
quiser.", sem corte, e só o X à direita, centrado na altura da faixa. A faixa dos agentes prontos não aparece, como no
quadro 01 (o marcador dos prontos do smoke está fechado). Difere do desenho só na lista: no lugar de Resumo da semana,
Bia, Tuca, Jaci, Tadeu e Minhas tarefas com personagem, o print mostra a lista que o smoke tem depois do grupo
`personagem` (Resumo da semana, Minhas tarefas, Pendências da reunião e Triagem do WhatsApp, com o selo de ícone e cor e
quase todos "Parado · sem agendamento"), em duas colunas. A quebra do texto cai em outro ponto ("As conversas /
voltaram…" no print, "ligue as / que quiser." no quadro) por causa da largura. Veredito: confere.

## `recuperacao-agentes-dark` (quadro 04)

O print mostra a mesma tela no tema escuro, trocado no lugar: faixa no `--bg-sunken` do escuro, um pouco mais escuro que
o fundo da página, barra branca (`--title`) bem visível, texto branco legível e o ícone e o X em `--text-muted`, sem
problema de contraste, como no quadro 04. Difere do desenho na lista, pelos mesmos motivos do print claro. Veredito:
confere.

## `recuperacao-atendimento-light` (quadro 02)

O print mostra a aba Atendimento com a faixa entre a linha de cima ("Respondem as conversas do WhatsApp que você
marcar…", "Agentes prontos" e "Novo agente") e o resto da aba, no mesmo componente, com o mesmo ícone e o mesmo X.
Difere do desenho em três pontos, todos esperados: (1) o texto é o de 3 agentes e 2 conversas, não o de "só conversas"
do quadro 02 ("Recuperamos 2 conversas do atendimento… Elas voltaram desligadas: ligue as que quiser."), porque o aviso
é um só para as duas abas e o smoke o abre com as duas contagens (os três textos são provados pelos testes de
`textoRecuperacao`); (2) no lugar dos cartões de Capi, Jaci e Gui, a frase de lista vazia "Nenhum agente de atendimento
ainda. Crie um e depois marque a conversa na tela do WhatsApp.", porque os grupos anteriores do smoke apagam os seus
agentes de atendimento; (3) o Histórico abaixo traz as linhas desses grupos (Propôs, Passou para você, Pausou), com
"Agente excluído" na coluna Agente. A faixa dos agentes prontos não aparece. Veredito: confere.

## Achados

Nenhum defeito visual na faixa nos três prints: texto inteiro, X no lugar, ícone presente, contraste bom no escuro e
nenhuma faixa dos prontos acima ou abaixo dela.

## Limitações conhecidas da feature

Registradas aqui para o fechamento; nenhuma aparece nos prints.

1. Um agente recuperado pode ter o mesmo nome de um criado na versão antiga, e salvar um deles pede renomear. A
   recuperação não olha o limite de agentes.
2. Um espelho do `agents.json` desatualizado depois de uma falha ao gravar o espelho poderia devolver um agente excluído.
3. Regravar uma conversa do Assistente que já existe pelo `save` do store de conversas (hoje nenhum caminho faz isso)
   perderia a chave desconhecida do escopo.
4. Um erro de leitura num `atendimento.json.corrupt-<n>` (por exemplo, uma pasta com esse nome) impede o exame dos outros
   `.corrupt` em toda abertura, sem perder dado.
