---
feature: agentes-personagem
titulo: Agentes com personagem e área de agentes ao vivo
status: aprovada
aprovada_em: 2026-12-09
desenho_aprovado_em: 2026-12-09
agentes_prontos_aprovado_em: 2026-12-09
desenho_agentes_prontos_aprovado_em: 2026-12-09
versao_alvo: 0.32.0
data: 2026-12-09
semana: 2026-W50
depende_de: whatsapp-ritmo (0.31.0) só pela fila de versões
---

# Spec — Agentes com personagem e área de agentes ao vivo

## Problema e objetivo

A área de agentes é uma lista de texto. O agente de atendimento nem ícone tem: é um quadrado cinza
com um robô. O agente de Automações tem 8 ícones e 6 cores. Nenhum tem rosto, jeito ou sinal de que
está trabalhando. O dono pediu, em 09/12/2026, deixar a parte de agentes "mais bonitinha", com
personagem "como no Muse", e "mais dinâmica", e escolheu o estilo: fauna brasileira em massinha 3D.

Objetivo: cada agente ganha um personagem (rosto, nome e jeito sugeridos), a lista de agentes passa a
mostrar o que cada um está fazendo agora, e o personagem acompanha o agente em todo lugar onde ele
aparece. Os agentes continuam rodando só com a máquina ligada: é a proposta do sistema.

## Como é hoje (levantamento de 09/12/2026, main `d748e4c`)

- Dois tipos de agente, com stores separados: `Agent` de Automações (`src/shared/automations.ts`:
  nome, descrição, `icon` entre 8 do lucide, `color` entre 6 cores de anotação, instruções, modelo,
  saída) e `AtendimentoAgent` (`src/shared/atendimento.ts`: nome, instruções, tom, "nunca", modelo;
  sem ícone, cor nem descrição).
- Telas: `features/agents/AutomationsScreen.tsx` com as abas Agentes (`AgentsTab`, cartão com selo de
  32 px), Agendamentos, Execuções e Atendimento (`features/atendimento/AtendimentoTab.tsx`).
- O nome do agente aparece ainda no selo e na etiqueta da conversa do WhatsApp, no painel de
  atendimento, nos cartões do Assistente, nas Execuções, nos Agendamentos e na notificação de passagem.
- O design system proíbe sombra, degradê, pílula, emoji e cor fora dos tokens, e não tem regra para
  imagem ilustrada de personagem (só cita foto de contato).

## As artes (prontas, fora do repositório)

18 personagens em massinha 3D, 1024 px, mesmo enquadramento, luz e fundo, em
`~/Documents/LAP/Entregas/meeting-scribe/2026-W50-agentes-personagem/arte/c2-massinha/`:
capivara (atendente), tamanduá (triagem), tucano (pesquisa), beija-flor (agenda), arara (redação),
coruja (análise), onça (vendas), tatu (financeiro), sagui (suporte), boto (reuniões), lobo-guará
(redes), preguiça (ensino), jabuti (jurídico), quati (compras), garça (saúde), mico-leão-dourado
(pessoas), anta (viagens) e bem-te-vi (geral). Cada um com três poses a mais, geradas a partir do
próprio personagem: trabalhando, pausado e chamando.

## Nomes e jeitos sugeridos (aprovados em 09/12/2026)

| Id | Bicho | Papel | Nome | Jeito |
|---|---|---|---|---|
| atendente | Capivara | Atendimento | Capi | Acolhedora e paciente, responde com calma. |
| triagem | Tamanduá | Triagem | Tadeu | Organizado, separa o que é urgente sem alarde. |
| pesquisa | Tucano | Pesquisa | Tuca | Curioso e minucioso, sempre diz de onde tirou. |
| agenda | Beija-flor | Agenda | Bia | Pontual e leve, cuida dos horários sem atropelar. |
| redacao | Arara | Redação | Lara | Clara e caprichosa, escreve sem rodeios. |
| analise | Coruja | Análise | Cora | Atenta e ponderada, mostra os números antes da opinião. |
| vendas | Onça | Vendas | Jaci | Confiante e cordial, conduz a conversa até o próximo passo. |
| financeiro | Tatu | Financeiro | Tito | Cuidadoso com cada centavo, confere duas vezes. |
| suporte | Sagui | Suporte | Gui | Prestativo e rápido, explica passo a passo. |
| reunioes | Boto | Reuniões | Beto | Bom ouvinte, resume o que foi dito sem perder o fio. |
| social | Lobo-guará | Redes | Guto | Antenado e simpático, escreve curto para as redes. |
| ensino | Preguiça | Ensino | Lia | Paciente e didática, explica sem pressa. |
| juridico | Jabuti | Jurídico | Joca | Prudente e preciso, lê as letras miúdas. |
| compras | Quati | Compras | Quim | Esperto nas compras, compara antes de decidir. |
| saude | Garça | Saúde | Graça | Serena e cuidadosa com o que importa para a saúde. |
| pessoas | Mico-leão-dourado | Pessoas | Mica | Atenta às pessoas, trata cada um pelo nome. |
| viagens | Anta | Viagens | Nina | Prática e tranquila, monta o roteiro sem esquecer nada. |
| geral | Bem-te-vi | Geral | Bento | Atento e versátil, ajuda no que precisar. |

## Requisitos

- **R1 Catálogo embutido.** O app traz um catálogo fechado de 18 personagens, cada um com
  identificador, bicho, papel, nome sugerido, jeito sugerido em uma frase e 4 poses (padrão,
  trabalhando, pausado, chamando). As imagens vão dentro do app, reduzidas; nada é baixado.
- **R2 Personagem no agente.** Os dois tipos de agente ganham o campo opcional `character`
  (identificador do catálogo). Agente que já existe continua como está, sem personagem, até a pessoa
  escolher um. Agente novo nasce com o personagem sugerido para o tipo (atendimento: capivara;
  triagem: tamanduá; demais: bem-te-vi), que a pessoa pode trocar ou tirar.
- **R3 Escolher o personagem.** Os formulários de agente (Automações e atendimento) ganham o seletor
  "Personagem": uma grade com os 18, o nome do bicho e o papel. Escolher um personagem, num agente
  novo e com os campos ainda vazios, preenche o nome sugerido e o jeito sugerido; nunca sobrescreve
  o que a pessoa já escreveu. No agente de Automações o seletor de ícone e cor continua existindo e
  vale quando não há personagem.
- **R4 Jeito.** O agente de Automações ganha o campo "Jeito" (até 500 caracteres), igual ao "Tom" que
  o de atendimento já tem, com quatro atalhos que só preenchem o campo: Direto, Acolhedor, Formal,
  Descontraído. O jeito entra nas instruções do agente como estilo de escrita, depois das regras.
- **R5 Lista de agentes ao vivo.** As abas Agentes e Atendimento passam a mostrar cartões com o
  personagem em 64 px, o nome, o papel em uma linha, o estado atual em texto e a última atividade
  ("respondeu há 3 min", "próxima execução às 14:00", "pausado até 15:30"). O estado muda sozinho,
  sem recarregar a tela, em até 2 s depois do fato.
- **R6 Pose segue o estado.** Trabalhando: execução ou resposta em andamento. Pausado: agente
  desligado, atendimento pausado ou sem nada agendado. Chamando: passou a conversa para a pessoa, ou
  a última execução falhou. Padrão: os demais casos. O texto do estado está sempre ao lado: a pose
  nunca é a única informação. A pose só troca onde o personagem aparece em 64 px (cartões das
  listas); em 20 e 24 px vale sempre a pose padrão, recortada no rosto, porque a pose não se lê.
- **R7 Resumo do dia no cartão.** Cada cartão mostra até dois números do dia, quando houver:
  respostas enviadas e conversas passadas (atendimento); execuções e falhas (Automações).
- **R8 O personagem acompanha o agente.** Onde hoje aparece o nome do agente, passa a aparecer também
  o personagem pequeno (20 ou 24 px): selo e etiqueta da conversa no WhatsApp, painel de atendimento,
  cartões de atendimento do Assistente, linhas de Execuções e de Agendamentos. O histórico do
  atendimento e o rodapé da bolha da mensagem ficam como hoje.
- **R9 O Assistente propõe o personagem.** Nos cartões "Criar agente" e "Criar agente de
  atendimento", o Assistente pode sugerir um personagem do catálogo; o cartão mostra o personagem e
  deixa trocar antes do clique. Identificador fora do catálogo é descartado e vale o sugerido do tipo.
- **R10 Tema escuro.** O personagem mantém o seu fundo claro nos dois temas, numa moldura de raio 6
  de 40 px para cima e de raio 4 em 20 e 24 px, como uma foto de contato.
- **R11 Acessibilidade.** Toda imagem de personagem tem texto alternativo ("Capivara, atendente,
  trabalhando"); o seletor é navegável por teclado; o estado tem texto.
- **R12 Registro das artes.** O repositório guarda, em `docs/telas/personagens/`, a origem de cada
  imagem: modelo gerador, data e o texto do pedido.
- **R13 Agentes prontos.** O app traz 18 agentes prontos, um por personagem, cada um com tipo
  (Automações ou atendimento), personagem, nome, jeito e as instruções do papel já escritas (anexo
  `agentes-prontos.md`). As abas Agentes e Atendimento ganham a galeria "Agentes prontos", cada uma
  com os modelos do seu tipo: personagem, nome, papel, uma linha do que faz e o botão "Adicionar".
  Adicionar cria um agente comum, cópia do modelo, que a pessoa edita ou apaga como qualquer outro.
  O modelo que já tem agente criado a partir dele mostra "Já adicionado" e continua podendo ser
  adicionado de novo. O botão "Agentes prontos" fica ao lado de "Novo agente" nas duas abas. Cada
  modelo traz também o modelo de IA e o período de reuniões já definidos, que a pessoa muda depois.
- **R14 Instalação nova já vem com seis.** QUANDO o app abre pela primeira vez numa instalação nova,
  O SISTEMA DEVE criar seis agentes a partir dos modelos: Beto (reuniões), Bia (agenda) e Tuca
  (pesquisa) em Agentes; Capi (atendente), Jaci (vendas) e Gui (suporte) em Atendimento. Isso acontece
  uma única vez: apagar um deles não o recria. Instalação que já existia antes desta versão não ganha
  nenhum agente criado sozinho, mesmo que esteja sem agentes; ganha só a galeria.
  Na instalação nova, uma faixa acima da lista avisa que os agentes vieram prontos e aponta a galeria;
  tem um X e não volta depois de fechada.
- **R15 Chegam parados.** Agente pronto, criado na instalação ou pela galeria, nasce sem agendamento,
  sem conversa atendida e com as mesmas permissões de um agente criado à mão: nenhuma fonte é ligada
  por conta própria. O modelo que depende de uma fonte desligada (a pesquisa depende da internet) diz
  isso no cartão da galeria.
- **R16 Papéis sensíveis.** Os modelos de saúde, jurídico e financeiro trazem trava nas instruções:
  organizam, resumem e preparam perguntas; não dão diagnóstico, parecer jurídico nem recomendação de
  investimento; dizem para procurar o profissional; e, no atendimento, passam a conversa para a pessoa.

## Regras de negócio

- **N1** Catálogo fechado: o identificador é validado por lista no processo principal e na tela.
  Nenhuma imagem vem da IA, da internet ou de arquivo da pessoa.
- **N2** Personagem é aparência. Não muda permissão, modelo, escopo nem o que o agente pode enviar.
  O aceite de risco do "Responder sozinho" continua igual.
- **N3** O personagem não aparece para quem recebe a mensagem no WhatsApp: é só dentro do app.
- **N4** O design system ganha uma regra explícita: imagem de personagem é conteúdo, como foto de
  contato, e é o único lugar em que volume e sombra existem, dentro da própria imagem. Fora dela,
  nada muda: sem sombra, sem degradê, raio de 4 ou 6, cores dos tokens, ícones só do lucide.
- **N5** O peso das imagens dentro do app não passa de 4 MB somadas.
- **N6** Estado ao vivo é derivado do que o app já sabe (execução em andamento, vínculo pausado,
  passagem de conversa). Nenhum dado novo sai da máquina.
- **N7** Os modelos são conteúdo fixo do app, em português, e as instruções descrevem só o que o tipo
  de agente consegue fazer de verdade (o de Automações lê e responde, não envia nada a ninguém).
  Atualizar o app não altera agente já criado a partir de um modelo.
- **N8** Criar agente pronto, na instalação ou pela galeria, nunca cria agendamento, vínculo de
  conversa nem aceite de risco. O "Responder sozinho" continua pedindo o aceite conversa por conversa.

## Telas de impacto no usuário

1. **Automações › Agentes** e **Automações › Atendimento**: lista em cartões com personagem, estado
   ao vivo, última atividade e números do dia.
2. **Formulários de agente** (os dois): seletor de personagem; campo "Jeito" no de Automações.
3. **WhatsApp**: selo e etiqueta da conversa com o personagem; painel de atendimento.
4. **Assistente**: cartões de criar agente e de atendimento com o personagem.
5. **Execuções e Agendamentos**: personagem pequeno na linha.
6. **Galeria "Agentes prontos"** nas abas Agentes e Atendimento, e a lista já preenchida com seis
   agentes parados na instalação nova.

Há telas: o desenho (artboards com as artes reais, claro e escuro) vai para aprovação antes do
primeiro contrato de tela, e depois da implementação dá para gerar a apresentação com prints reais.

## Fora de escopo

1. Gerar personagem novo por IA dentro do app, ou enviar imagem própria.
2. Animação, vídeo ou voz do personagem (a mudança de estado é troca de imagem).
3. Personagem para o Assistente principal (a conversa "Assistente"), para a triagem como tela própria
   ou para o Início.
4. Juntar os dois tipos de agente num só.
5. Mostrar o personagem na notificação do macOS.
6. Agentes rodando com o app fechado ou em servidor (decisão de produto: só com a máquina ligada).
7. Baixar, compartilhar, importar ou exportar modelos de agente.
8. Criar agente sozinho em instalação que já existia, ou recriar agente pronto que a pessoa apagou.

## Verificação end-to-end

No smoke: criar um agente de atendimento pela tela escolhendo a onça → o nome e o jeito sugeridos
aparecem, o cartão da lista mostra a onça em 64 px e "ligado"; simular uma mensagem → a pose vira
"trabalhando" e o texto "respondendo"; pausar → pose "pausado" e "pausado até HH:MM"; forçar uma
passagem de conversa → pose "chamando"; o selo da conversa no WhatsApp mostra a onça pequena; um
agente antigo sem personagem aparece igual a hoje; um bloco do Assistente com personagem inexistente
vira o sugerido do tipo; tema escuro com a moldura correta.

Agentes prontos, no smoke: numa pasta de dados nova, a primeira abertura mostra três agentes em Agentes
e três em Atendimento, todos parados, sem agendamento e sem conversa atendida; apagar o Beto e reabrir
não o recria; numa pasta de dados que já existia, nenhum agente aparece sozinho; na galeria, "Adicionar"
na Cora cria a agente com a coruja, o nome e o jeito, e o cartão passa a dizer "Já adicionado"; o
modelo da Graça traz a trava de saúde nas instruções.
