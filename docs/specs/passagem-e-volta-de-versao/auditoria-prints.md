---
feature: passagem-e-volta-de-versao
tipo: auditoria-prints
contrato: 226
data: 2026-12-10
semana: 2026-W50
---

# Auditoria dos prints: faixa da recuperação (0.33.0)

Os três prints novos do grupo `recuperacao` do smoke (D13), contra os quadros aprovados `mockups/png/01`, `02` e `04`.

**Situação:** este texto foi escrito no contrato 226 sem o smoke rodar (um smoke por vez na máquina, e quem roda é a
coordenação). Cada parágrafo compara o que o código da faixa (`FaixaRecuperacao.tsx`, `Note`, `AgentsTab`,
`AtendimentoTab`) e o roteiro do smoke vão pôr na tela com o quadro. O que só o PNG pode confirmar está marcado como
"a conferir no print"; quem abrir os PNGs do gate da wave 4 completa ou corrige esses pontos.

Diferenças que vêm só do ambiente do smoke e não contam como divergência: a janela de 1120 px (o mockup tem 1280, por
isso a lista fica em duas colunas e não em três), os agentes e o histórico que os grupos anteriores do smoke deixaram, a
faixa "Nova versão" do atualizador falso, a falta das três bolinhas da janela e as horas da madrugada. As contagens da
faixa (3 agentes e 2 conversas) vêm do aviso aberto à mão no marcador do smoke: os cartões do print não são os
recuperados.

## `recuperacao-agentes-light` (quadro 01)

Bate: a faixa fica entre a linha de cima ("Cada agente tem instruções…", "Agentes prontos" e "Novo agente") e a lista,
com os 16 px da coluna da aba; é a mesma `Note` da faixa dos agentes prontos (fundo `--bg-sunken`, barra de 3 px em
`--title`, texto 13 em `--text`), com o ícone de arquivo restaurado em `--text-muted` e, à direita, só o X de 28 com o
ícone de 14, sem link nem outro botão; o texto é o do quadro, palavra por palavra: "Recuperamos 3 agentes e 2 conversas
do atendimento que uma versão anterior do app tinha deixado de fora. As conversas voltaram desligadas: ligue as que
quiser." (conferido pelo check `faixa`, que compara o texto exato). A faixa dos agentes prontos não aparece, como no
quadro 01 (o marcador dos prontos do smoke está fechado). Não bate: a lista abaixo da faixa não é a do quadro (Bia,
Tuca e Jaci recuperados com personagem); é a que o smoke tem depois do grupo `personagem`, em duas colunas. A conferir
no print: se o texto quebra em duas linhas em 1120 como no quadro e se o X fica alinhado ao centro da faixa.

## `recuperacao-agentes-dark` (quadro 04)

Bate: a mesma faixa no tema escuro, trocado no lugar, sem recarregar a janela; só tokens: `--bg-sunken` do escuro, barra
em `--title` (branco), texto em `--text` e ícones em `--text-muted`, como o quadro 04. Não bate: a lista, pelos mesmos
motivos do print claro. A conferir no print: o contraste da barra branca com o fundo escuro e a cor do X.

## `recuperacao-atendimento-light` (quadro 02)

Bate: a faixa na aba Atendimento, entre a linha de cima ("Respondem as conversas do WhatsApp que você marcar…") e a
lista, com o mesmo componente e o mesmo X. Não bate, por desenho: o quadro 02 mostra o texto de quando só voltaram
conversas ("Recuperamos 2 conversas do atendimento… Elas voltaram desligadas: ligue as que quiser."), e o print mostra
o texto com agentes e conversas, porque o aviso é um só para as duas abas e o smoke abre com 3 agentes e 2 conversas;
os três textos (os dois, só agentes, só conversas) são provados pelos testes de `textoRecuperacao`. Também não bate: no
smoke, a aba Atendimento chega sem agente de atendimento (os grupos anteriores apagam os seus), então abaixo da faixa
aparece "Nenhum agente de atendimento ainda…" no lugar dos cartões de Capi, Jaci e Gui, e o Histórico tem as linhas dos
grupos anteriores. A conferir no print: se a faixa fica acima do texto de lista vazia, com o intervalo de 16 px.

## Limitações conhecidas da feature

Registradas aqui para o fechamento; nenhuma aparece nos prints.

1. Um agente recuperado pode ter o mesmo nome de um criado na versão antiga, e salvar um deles pede renomear. A
   recuperação não olha o limite de agentes.
2. Um espelho do `agents.json` desatualizado depois de uma falha ao gravar o espelho poderia devolver um agente excluído.
3. Regravar uma conversa do Assistente que já existe pelo `save` do store de conversas (hoje nenhum caminho faz isso)
   perderia a chave desconhecida do escopo.
4. Um erro de leitura num `atendimento.json.corrupt-<n>` (por exemplo, uma pasta com esse nome) impede o exame dos outros
   `.corrupt` em toda abertura, sem perder dado.
