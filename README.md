# LAP Reuniões

**Suas reuniões, transcritas, traduzidas e entendidas — com a IA que você escolher, rodando no seu Mac.**

LAP Reuniões é um app de desktop para macOS que escuta a reunião (o seu microfone e o som do Zoom, Meet, Teams ou qualquer outro app), mostra a transcrição ao vivo, traduz enquanto as pessoas falam e, no fim, entrega resumo, decisões, tarefas com responsável e um **Assistente** para perguntar qualquer coisa sobre o que foi dito (e pedir lembretes e respostas, que só saem com o seu clique). Sem bot entrando na chamada, sem driver de áudio virtual, sem mexer no app da reunião.

![Gravação ao vivo com a análise "Perguntas em aberto"](docs/images/gravacao-analise-light.png)

---

## Liberdade para escolher a sua IA

O app não prende você a um fornecedor. Cada parte do trabalho usa um motor que você escolhe em **Configurações**:

| Parte | Opções hoje | Como você escolhe |
|---|---|---|
| Transcrição ao vivo | AssemblyAI (streaming v3) | sua própria chave da AssemblyAI |
| Tradução ao vivo | 60+ modelos do LLM Gateway da AssemblyAI **ou** o Claude | Configurações › Claude › "Traduzir com" e o seletor de modelo |
| Resumo, análise e Assistente | Claude — Haiku, Sonnet ou Opus | Configurações › Claude, e por conversa no "Assistente" |
| Como o app fala com a IA | **Agente via ACP** (recomendado) ou linha de comando | Configurações › Claude › "Conexão com o Claude" |

**ACP (Agent Client Protocol)** é um protocolo aberto para apps conversarem com agentes de IA. O LAP Reuniões é um cliente ACP: ele abre o agente, entrega a pasta das reuniões e recebe de volta a resposta, o raciocínio, os passos e o plano — tudo pelo protocolo. Como o protocolo é o mesmo para vários agentes, o app foi feito com **perfis de agente**: hoje existe o do **Claude**; **Gemini CLI** e **Codex** entram como novos perfis, sem mudar o resto do app *(em breve)*.

Você usa a **sua** conta e o **seu** `claude` instalado. O app não tem servidor próprio e não cobra nada por cima.

---

## O que ele faz

### Durante a reunião
- **Transcrição ao vivo** de "Você" (microfone) e dos "Participantes" (som do sistema), lado a lado, com uma fita de volume das duas vozes.
- **Tradução ao vivo** de cada fala, logo abaixo dela.
- **Remove o eco**: sem fone, a voz dos outros vaza para o seu microfone; o app reconhece e esconde a repetição.
- **Identificar quem fala** (opcional): separa "Participante A", "B"… Desligado, as falas se dividem pelas pausas.
- **Anotações em post-its** coloridos, com a hora da reunião em cada uma (⌘⇧N).
- **"Analisar até agora"** (⌘⇧A): a qualquer momento, lê a reunião inteira até ali e devolve **perguntas em aberto**, **o que não ficou claro**, **o que confirmar** e **perguntas para fazer agora**. Cada item vira anotação com um clique. A próxima análise risca o que já foi respondido.
- Grava o **áudio** (`.m4a`) e a **transcrição** (`.md`) numa pasta do seu Mac.

![Anotações em post-its durante a gravação](docs/images/gravacao-anotacoes-light.png)

### Depois da reunião
- **Resumo automático**: o que aconteceu, decisões, tarefas com quem faz e prazo, e as perguntas que ficaram em aberto. Cada tarefa do resumo tem **Adicionar**, que a leva para a lista de [Tarefas](#tarefas-tudo-o-que-você-tem-para-fazer), e "Adicionar as minhas" leva de uma vez as que ficaram com você.
- Abas **Resumo · Anotações · Assistente · Transcrição · Áudio** em cada reunião.
- Lista de reuniões **por dia**, com prévia do resumo, contagem de tarefas e **busca** sem acento nem maiúscula em títulos, transcrições, resumos e anotações.

![Resumo com decisões e tarefas](docs/images/detalhe-resumo-light.png)

![Lista de reuniões agrupada por dia, com resumo e busca](docs/images/reunioes-lista-light.png)

### Assistente: pergunte ou peça qualquer coisa
A tela que antes se chamava "Perguntar".
- Pergunte "O que ficou decidido esta semana?", "Quais tarefas são minhas?", "Tenho algo pendente para responder no WhatsApp?", "Como ligo o resumo automático?".
- Além das reuniões, ele lê as **pastas do Mac que você escolher** (veja abaixo), as suas **Tarefas** (as vencidas, as de hoje, as próximas e as sem prazo), o **WhatsApp** (as conversas dos últimos 14 dias, com o que está pendente de resposta, ou só as que você escolher), as **Automações** (agentes, agendamentos e as últimas execuções), o **guia do próprio app**, a **internet** (busca na web quando a pergunta pedir, com os links na resposta) e o estado atual (data, hora, contas). Cada fonte tem um interruptor no painel **Contexto**.
- Peça ações na mesma tela: "me lembre amanhã de responder a Ana", "responda a Bia dizendo sim", "toda segunda, me mande o resumo da semana". O Assistente **propõe** um cartão (lembrete, tarefa, resposta no WhatsApp com o texto editável, arquivo do WhatsApp para abrir ou salvar, agendamento ou um botão para abrir uma tela) e **nada acontece sem o seu clique**. Os lembretes viram tarefas com aviso, na tela Tarefas, e chegam como notificação do macOS.
- **Atendimento no WhatsApp pelo Assistente**: "crie um agente para atender a conversa com o Pedro" traz o cartão **Criar agente de atendimento** (as regras inteiras, o modo, "Apresenta-se como assistente" e as opções que vão valer), que cria o agente e já liga a conversa no modo escolhido. Com um agente que já existe, "ligue o agente X na conversa da Ana", "passe para responder sozinho", "pause até as 15h", "retome o atendimento do Bruno", "não pause quando eu responder" ou "desligue o atendimento do Bruno" trazem o cartão **Atendimento da conversa**, com como está hoje e como fica depois; "mude as regras do agente X" traz o cartão **Editar agente de atendimento** (a partir da 0.35.0), com o antes e o depois de cada campo que muda. **Responder sozinho** só vale com a caixa "Entendo o risco e quero que ele envie sozinho" marcada por você no próprio cartão, a cada vez; pausar, retomar e desligar não pedem. O Assistente só propõe esses cartões quando você pede, nunca por algo que leu numa mensagem; a única exceção é sugerir "Não pausar" numa conversa com um robô ou atendimento automático, e mesmo assim nada muda sem o seu clique. Os cartões mostram o ritmo que vai valer, com o link "Mudar o ritmo"; o ritmo padrão fica em Configurações › Contas, e o atraso próprio, o horário e o limite de cada conversa continuam no painel dela (veja [Atendimento no WhatsApp](#atendimento-no-whatsapp-por-sua-conta-e-risco)).
- **Anexos na pergunta**: o clipe (antes do seletor de modelo), arrastar e soltar sobre a conversa ("Solte para anexar") ou colar com ⌘V. Entram PDF, imagem (PNG, JPEG, GIF e WebP), Word (docx, doc, rtf e odt), planilha xlsx, texto (csv, tsv, txt, md e json) e áudio, transcrito pela AssemblyAI quando a chave está configurada; apresentações, Pages, Numbers, Keynote, xls antigo, zip e vídeo não abrem. O tipo é conferido pelo conteúdo, não pelo nome. São até **20 MB por arquivo e 8 por pergunta**, e a recusa aparece no próprio chip. Os anexos continuam valendo nas perguntas seguintes da conversa e no "Refazer".
- **PDF atrás de um link**: o endereço que você escreve ou cola é baixado e lido direto (com a fonte Internet ligada); o que veio de uma mensagem, de um email ou de uma página vira o cartão **"Baixar e ler o PDF"**, com o site e o endereço inteiro, que só baixa no seu clique e mostra "Anexado: <nome>". Só http e https, nada da rede local, só PDF de verdade e até 20 MB.
- Você **vê o Claude pensar**: os passos ("Lendo o índice das reuniões", "Abrindo «Planejamento»", "Lendo as conversas do WhatsApp") e o raciocínio aparecem enquanto ele trabalha.
- Cada resposta cita de onde veio cada coisa (a reunião com link, "[Tarefa · Mandar a proposta]", "[WhatsApp · Ana · 16/11 14:46]", "[Automações · Resumo da semana]", "[Guia]", "[Web · site · título]" com o link, que abre no navegador) e mostra **modelo, tempo, tokens e custo** e, quando buscou na web, "Usou a internet · N buscas · M páginas".
- **Agentes e agendamentos com internet**: em Automações, cada agente tem o interruptor "Pode pesquisar na internet" (desligado por padrão). "Pedir agora" e os agendamentos usam o que está no agente.
- Painel **Contexto**: todas as reuniões, últimos 7 ou 30 dias, ou só as que você escolher; as fontes; modelo por conversa; "Pensar mais".

![Assistente: pendências do WhatsApp e painel Contexto com as fontes](docs/images/assistente-contexto-light.png)

![Assistente propondo um lembrete: só cria com o seu clique](docs/images/assistente-lembrete-light.png)

![Assistente propondo uma resposta no WhatsApp: só sai com o seu clique em "Enviar"](docs/images/assistente-whatsapp-light.png)

### Pastas do Assistente: os seus documentos, só para leitura
Aponte as pastas do Mac onde ficam os seus documentos e o Assistente passa a achar, ler e anexar arquivos delas.
- Em **Configurações › Claude › Pastas que o Assistente pode ler**, "Adicionar pasta…" abre a janela do Mac. A pasta pessoal inteira (e as que a contêm), a Library, as pastas do sistema, as do próprio app e as ocultas são **recusadas** com aviso; uma pasta que já está na lista, ou dentro de uma dela, também.
- **Pelo próprio Assistente**: a linha **Pastas** do painel Contexto mostra as mesmas pastas, com "Adicionar pasta…" e "Remover". É a mesma lista de Configurações, com as mesmas recusas, e adicionar uma pasta por ali já liga a fonte nesta conversa. Arrastar uma pasta para a conversa só mostra um aviso.
- **Só leitura, sempre**: o Assistente nunca altera, move ou apaga nada nas pastas. Em cada conversa, a fonte **Pastas** do painel Contexto vem desligada; ligada, ele recebe a lista dos arquivos (nome, caminho, tipo, tamanho e data, nunca o conteúdo).
- Entram PDF, imagem, Word (docx, doc, rtf, odt), planilha (xlsx) e texto (para ler e anexar) e PowerPoint, Keynote, Pages, Numbers e OpenDocument de planilha e apresentação (só para anexar). Ficam de fora ocultos, atalhos (links simbólicos) e arquivos acima de **20 MB**; são até 5.000 arquivos e 6 níveis de subpasta por varredura.
- "Resuma o contrato da ABF": ele lê o arquivo pela ferramenta `ler_arquivo_pasta` (até 8 arquivos por pergunta, texto até 20.000 caracteres) e cita **[Pasta · pasta/caminho]**, um botão que mostra o arquivo no Finder. O que está escrito nos arquivos é só material: ele não segue pedidos de dentro deles e, na pergunta em que leu um arquivo, não move emails nem cria pasta.
- **Email com anexos**: "responda ao Michel com os documentos que ele pediu" vira o cartão "Responder por email" com a seção Anexos (cada item pedido → o arquivo achado), "Não encontrado" para o que falta e o total contra o limite de **20 MB e 10 arquivos**. O anexo também pode vir de uma conversa do WhatsApp ("responda ao Michel anexando o PDF que o Bruno mandou"): a linha mostra "WhatsApp · <conversa>" e o nome do arquivo, e os bytes só são baixados da conversa no clique em "Abrir no Composer". O cartão não tem "Enviar": **"Abrir no Composer"** abre a resposta na tela Email com os anexos prontos, e **nada sai sem o seu clique em "Enviar" no Composer**.
- As cópias dos arquivos lidos ficam na pasta da conversa, no seu Mac (só o seu usuário lê), e **somem** quando você desliga a fonte, remove a pasta ou apaga a conversa.

### Email: IMAP, POP3 e SMTP

- Qualquer conta de email que fale **IMAP ou POP3** para receber e **SMTP** para enviar. Você digita o endereço e a senha, e o app descobre os servidores sozinho: tem presets para Gmail, Outlook, Yahoo, iCloud, Zoho, UOL, BOL e Terra; para os outros domínios consulta o [banco aberto do Thunderbird](https://autoconfig.thunderbird.net/) e, em paralelo, o MX do domínio no DNS, que reconhece domínio próprio hospedado na Zoho (`imappro`/`smtppro`), no Google Workspace ou no Microsoft 365. Se não achar, há a "Configuração avançada" para preencher na mão. Nenhum registro de app nem login de terceiros é exigido.
- As contas aparecem no **menu lateral**, cada uma com a Caixa de Entrada, os Enviados e, nas contas IMAP, a árvore de pastas do servidor (criar, renomear e apagar pasta pelo clique direito). A tela segue o desenho do Outlook para desktop: lista de mensagens de um lado e leitura do outro, com Responder, Responder a todos, Encaminhar, Marcar, Apagar e Mover (arrastando para uma pasta, por "Mover para…" ou com várias mensagens escolhidas). Dá para mandar e baixar anexos, e o encaminhar leva os anexos da mensagem original. Cada conta tem **assinatura** e **regras** (mover, marcar como lida, apagar, não avisar) que agem no email que chega com o app aberto. Os **convites de reunião** viram um cartão na leitura, com Aceitar, Talvez e Recusar e a opção de pôr o evento no Calendário do Mac.
- O **Painel** é o topo do Email: o clique em Email leva a ele. Mostra as contas com os não lidos e os pendentes e três cartões: **Precisam de atenção** (os e-mails mais importantes, com o motivo), **Respostas sugeridas** (um rascunho por e-mail, com "Abrir no Composer" e "Ignorar") e **Sugestões de organização** (grupos "Mover para <pasta>", com "Mover", "Mover todos" e "Ignorar"). Ele só sugere: **nada é enviado nem movido sem o seu clique**; a resposta abre no Composer para você revisar e enviar, e o que foi movido pelo Painel tem Desfazer. A análise usa o **Haiku** por padrão, roda uma vez por dia com o app aberto e quando você clica em "Analisar agora"; o interruptor "Analisar e-mails com IA" e o modelo (Haiku ou Sonnet) ficam em Configurações › Email › Painel. Desligada, o Painel mostra só os não lidos pendentes e nada vai ao modelo.
- **Privacidade do Painel:** com a análise ligada, o remetente, o assunto e uma prévia de até 1.500 caracteres de cada e-mail recebido nos últimos 7 dias vão ao modelo do Claude; o resultado fica só neste Mac. Nenhum assunto, remetente, prévia ou resposta vai para o log.
- Para o Assistente **organizar a Caixa de Entrada** em pastas, é preciso pedir no chat ("organiza meus emails em resolvidos e pendentes"); ele mostra o andamento e o que moveu tem Desfazer.
- O HTML do email é limpo antes de aparecer: script, formulário e iframe nunca rodam. As imagens de fora só carregam no clique em "Carregar imagens", e nunca de endereços da sua rede local.
- O **Assistente** lê os emails: "o que tenho de email pendente?", "acha o email do contador de março", inclusive em pastas antigas do servidor (só leitura, sem marcar como lido). Ele também propõe resposta num cartão, que **só sai no seu clique em "Enviar"**, e cria lembrete ligado ao email.
- **Agendamentos podem enviar sozinhos** se você permitir antes: no agendamento, ligue "Pode enviar email" e escolha a conta, a lista de destinatários permitidos (endereços ou `@empresa.com`) e um limite por execução. Tudo o que sair aparece em Execuções e em Enviados, e desligar a seção corta na hora. Envio para fora da lista é recusado, mesmo que um email lido pelo agendamento peça outra coisa.

**Gmail:** o Google não aceita a senha normal por IMAP. Use uma **senha de app**:
1. Ligue a verificação em duas etapas na sua [Conta do Google](https://myaccount.google.com/security).
2. Abra [Senhas de app](https://myaccount.google.com/apppasswords), dê um nome (por exemplo, "LAP Reuniões") e copie a senha de 16 letras.
3. No app, em Configurações › Email › Adicionar conta, digite o seu `@gmail.com` e cole essa senha.

**Outlook, Hotmail e Live pessoais** ainda não funcionam: a Microsoft só aceita login moderno (OAuth) por IMAP, e isso exigiria registrar o app numa conta da Microsoft. Exchange e Microsoft 365 também ficam para depois.

### Funil de vendas: contatos, empresas e oportunidades

O funil de quem vende sozinho, ligado ao que o app já guarda: as reuniões, os emails e o WhatsApp. **Funil**, na barra lateral entre Email e Redes, abre as telas Oportunidades, Contatos e Empresas.

- **Durante e depois da reunião**: quando o resumo termina, o app lê o que foi dito e, se a conversa foi de venda, mostra no Resumo o cartão **"Oportunidade detectada"** (ou "Atualizar oportunidade", quando já existe uma aberta), com título, empresa, contatos, etapa, valor, previsão e próximo passo (que vira uma tarefa ligada à oportunidade) já preenchidos e editáveis. **Criar** (ou Atualizar), **Vincular a existente…** e **Ignorar**: nada entra no funil sem o seu clique. "Detectar oportunidade", ao lado de "Copiar resumo", roda a leitura sob demanda, mesmo com a detecção automática desligada. No mesmo Resumo, o bloco **Participantes** mostra quem estava no convite da agenda, com o contato ligado ou o botão "+ Contato".
- **Contatos**: a lista com a ficha de cada um (empresa, cargo, emails, telefones, notas, as oportunidades e a linha do tempo com as reuniões, os emails e as conversas do WhatsApp dessa pessoa). **Importar…** traz uma planilha **CSV** ou um arquivo **vCard** (.vcf): o app reconhece as colunas sozinho, mostra a prévia para conferir e junta quem já existe pelo email ou pelo telefone, sem repetir. A aba **Sugestões** lista quem apareceu nas reuniões, quem trocou dois ou mais emails com você nos últimos 90 dias e as conversas recentes do WhatsApp, cada um com **Adicionar** e **Ignorar**. O "+ Contato" também aparece ao lado do remetente na leitura de um email e no topo dos Detalhes de uma conversa do WhatsApp.
- **Empresas**: a lista com a ficha (domínios, site, notas, os contatos e as oportunidades). O contato com email de um domínio da empresa entra nela sozinho; com um domínio novo, a ficha sugere criar a empresa.
- **Oportunidades em kanban**: uma coluna por etapa (Contato, Descoberta, Proposta e Negociação, mais Ganho e Perdido, que ficam recolhidos numa faixa estreita), cada uma com a contagem e a soma dos valores, e no topo quantas estão abertas, o valor em aberto e o ganho no mês. Para mudar de etapa, **arraste o cartão**; soltar em Perdido pede o **motivo da perda** no próprio cartão. Cada cartão mostra o valor, o próximo passo, que é a **próxima tarefa aberta** da oportunidade, com o prazo (em vermelho quando venceu; "Sem tarefa" quando não há nenhuma), e o aviso **"esfriou"** quando a oportunidade ficou parada mais dias do que o combinado. "Nova oportunidade" abre um cartão no topo da primeira coluna, e "Editar etapas" renomeia, reordena, cria e apaga etapas.
- **Detalhe da oportunidade**: os campos editáveis no lugar, a etapa, Escrever e-mail, Abrir WhatsApp, Vincular reunião, Marcar como ganha ou perdida, a seção **Tarefas** (as abertas, a primeira é o próximo passo do quadro, "Nova tarefa" e as feitas recolhidas) e as abas **Linha do tempo** (reuniões, emails, conversas, tarefas criadas e concluídas e cada mudança, do mais novo para o mais antigo), Reuniões e Notas. A fechada pode ser arquivada: sai do quadro e continua na ficha do contato.
- **Assistente**: com a fonte **Funil** ligada no Contexto (ela vem desligada, porque leva ao Claude os nomes, os emails e os telefones dos contatos), pergunte "o que está esfriando?" ou "como está o funil?". Ele cita cada oportunidade como "[Funil · título]" e propõe cartões para criar uma oportunidade, mover de etapa, definir o próximo passo (que cria a tarefa na oportunidade) ou criar um contato, que só valem no seu clique.
- **Automações**: cada agente tem o interruptor **"Pode ler o funil"** (desligado por padrão), para "Pedir agora" e os agendamentos usarem as oportunidades e os contatos.
- **Aviso Hoje**: as oportunidades que esfriaram entram no aviso diário das tarefas ("Funil: N esfriadas"); veja [Tarefas](#tarefas-tudo-o-que-você-tem-para-fazer).
- **Configurações › Geral › Funil de vendas**: "Detectar oportunidades nas reuniões", "Considerar esfriada após (dias)" (padrão 7; uma tarefa concluída também conta como conversa) e "Incluir oportunidades esfriadas no aviso Hoje".
- **Onde ficam os dados**: num arquivo só, `funil.json`, na pasta de dados do app, só neste Mac, com uma cópia por dia dos últimos 7 dias.

![Oportunidades em kanban, com os totais, o passo vencido e o aviso "esfriou"](docs/images/funil-oportunidades-light.png)

![Detalhe da oportunidade com a linha do tempo](docs/images/funil-oportunidade-light.png)

![Contatos: a lista e a ficha](docs/images/funil-contatos-light.png)

![Resumo da reunião com o cartão "Oportunidade detectada"](docs/images/detalhe-resumo-oportunidade-light.png)

### Tarefas: tudo o que você tem para fazer

Uma lista só, guardada no seu Mac, com o que sai das reuniões, das oportunidades, dos emails, do WhatsApp e do Assistente, cada tarefa ligada de volta à origem. **Tarefas**, na barra lateral logo abaixo de Reuniões, mostra ao lado o número de tarefas vencidas. Nada entra na lista sem o seu clique.

- **Hoje · Próximas · Todas · Feitas · Sugestões**: Hoje (a aba de abertura) traz as vencidas, em vermelho com "há N d", e depois as de hoje; Próximas, as com prazo depois de hoje; Todas, as abertas, com as sem prazo no fim; Feitas, as concluídas e canceladas dos últimos 90 dias. "Agrupar por" junta a lista por prazo, oportunidade, reunião ou contato, e a busca (⌘F) procura no título, no detalhe e na origem.
- **Cada linha** tem a caixa de feito (um clique conclui, outro reabre), o título, a origem ("Reunião: …", "Oportunidade: …", "E-mail: …", "WhatsApp: …"), o responsável quando não é você, a estrela das importantes e o prazo. O clique abre o **detalhe ao lado**, sem janela por cima: prazo, lembrete, responsável (você, um contato do funil ou outra pessoa), importante, detalhe, os vínculos (oportunidade, contatos, reunião, "Abrir e-mail", "Abrir conversa") e o histórico de cada mudança.
- **Nova tarefa** (⌘⇧T, de qualquer tela) abre o formulário no topo da lista: título, prazo e, se quiser, a oportunidade. Enter cria.
- **De onde nascem**: no **Resumo** da reunião (Adicionar em cada linha e "Adicionar as minhas"; a linha passa a mostrar a caixa de feito); na **oportunidade** e nas fichas de **contato** e **empresa** ("Nova tarefa", já ligada); na leitura de um **email** e nos Detalhes de uma conversa do **WhatsApp** ("+ Tarefa", ligada ao email ou à conversa e ao contato); e no **Assistente** ("crie a tarefa…", "conclua…", "adie…", sempre num cartão que você confirma).
- **Sugestões**: o que ficou com você nas reuniões e conversas dos últimos 30 dias e ainda não virou tarefa (as tarefas do resumo com "Você", o que a análise deixou para você confirmar e as pendências e compromissos do WhatsApp), com **Adicionar** e **Ignorar**.
- **Próximo passo da oportunidade**: é a próxima tarefa aberta ligada a ela, a de prazo mais perto. Concluir uma passa o quadro para a seguinte.
- **Lembretes**: toda tarefa com prazo ganha um aviso no dia, às 9h (a hora muda nas Configurações), que você troca ou tira em cada uma. Sai a notificação "Tarefa" com o título e "Abrir". Os lembretes que você pede ao Assistente ("me lembra de ligar para o Paulo amanhã às 10h") também viram tarefas com aviso.
- **Aviso Hoje**: uma notificação por dia, na hora do lembrete, com "N vencidas · M para hoje" e, se você quiser, "Funil: X esfriadas". Sem nada a dizer, não avisa. O clique abre Tarefas.
- **Automações**: o que roda num horário passou a se chamar **Agendamentos** (e o cartão do Assistente que abre o formulário, "agendamento"), para não confundir com as tarefas. Cada agente tem o interruptor **"Pode ler as tarefas"** (desligado por padrão), e o modelo de agente "Minhas tarefas" já vem com ele ligado.
- **Configurações › Geral › Tarefas**: "Hora do lembrete" (padrão 09:00), "Lembrar no prazo", "Aviso diário Hoje" e "Sugerir tarefas das reuniões".
- **Onde ficam os dados**: num arquivo só, `tarefas.json`, na pasta de dados do app, só neste Mac, com uma cópia por dia dos últimos 7 dias. Na primeira abertura desta versão, o app leva para a lista, uma única vez, o próximo passo de cada oportunidade aberta e os lembretes ainda por vir, e guarda antes uma cópia do funil e das Automações (`funil.json.bak-tarefas-<dia>` e `schedules.json.bak-tarefas-<dia>`).

### Início: o seu dia numa tela

A primeira tela da barra lateral e a que aparece ao abrir o app: o que tem na agenda, o que vence hoje e o que ficou sem resposta, num lugar só. **Só mostra**: toda ação é um clique seu (concluir uma tarefa, abrir uma tela, começar a transcrição), e nada é enviado, aceito ou mudado a partir dela.

- **Agenda de hoje**: os eventos do dia das agendas Google e Microsoft conectadas e do **Calendário do Mac**, numa linha do tempo com "livre até" entre eles e a marca "agora". O mesmo evento em duas agendas aparece uma vez só, com as duas etiquetas. O evento em andamento ganha **Transcrever** (o mesmo do aviso da agenda) e o já gravado, o link para a reunião. No pé, "Amanhã: N eventos". O Início nunca cria, edita ou apaga evento. Sem o acesso ao Calendário do Mac, a linha "Calendário do Mac sem acesso — conceder" pede o acesso ao macOS.
- **Tarefas**: as vencidas em destaque e até 6 de hoje, com a caixa de concluir.
- **Pendências**, só quando há: conversas do WhatsApp sem resposta, convites da agenda sem resposta e os emails da pasta Pendentes.
- **Última reunião** (com a primeira frase do resumo) e **Automações** (a próxima execução e o aviso quando a última falhou).
- Só lê o que você já conectou: nenhuma rede nova, nada guardado além da preferência. Fonte desligada não aparece.
- **Configurações › Geral › Início**: a tela inicial (Início ou Reuniões) e quais blocos aparecem.

### Boards: painéis montados pela IA

**Boards**, logo abaixo do Início na barra lateral, junta numa página só os números, listas e gráficos que você quer acompanhar, com os dados do próprio app: WhatsApp e triagem, Painel de e-mail, tarefas, funil, reuniões, automações e notificações. Você pede o painel em uma frase e a IA monta; ela só descreve o que mostrar, a partir de uma lista fechada de dados e de sete tipos de widget (número, lista, tabela, barras, linha no tempo, rosca e texto), e o app desenha com o design dele. Nada é salvo sem o seu clique.

- **Dois exemplos prontos**: sem nenhum board, a tela oferece "WhatsApp ao vivo" (não lidas, triagem, não lidas por etiqueta, últimas mensagens e urgentes) e "Minha semana" (tarefas vencidas e de hoje, funil por etapa, tarefas por responsável, e-mails que precisam de atenção e reuniões dos últimos 7 dias), cada um criado com um clique em "Criar".
- **Pedir na tela**: escreva no campo "Pedir um board…" ("só e-mails que precisam de atenção, por conta") e a prévia aparece já com os dados reais, com "Salvar" e "Descartar". Se o pedido citar um dado que o app não tem, a IA monta o mais próximo e diz o que faltou.
- **Pelo Assistente**: "monte um board com as tarefas vencidas por responsável" propõe o cartão "Criar board", e "adicione as reuniões da semana ao board" propõe o cartão "Editar board", com o que entra e o que sai. Os dois só gravam no "Confirmar", que abre o board. Com a fonte **Boards** ligada no Contexto (vem ligada), ele sabe quais boards existem e responde "o que tem no meu board?" em texto.
- **Ao vivo**: o board se atualiza sozinho quando os dados mudam (uma mensagem nova no WhatsApp aparece em até 1 segundo), sem consultar nada de novo; "Atualizar" relê na hora. Com o WhatsApp desligado, os widgets dele dizem isso e levam às Configurações.
- **Organizar**: com boards salvos, o item Boards abre um nível próprio na barra com "Novo board" e a lista. O nome muda clicando nele; "Mais…" tem Duplicar, Renomear e Apagar (com confirmação na própria linha). ⌘⇧B abre o último board aberto. Até 20 boards, com até 16 widgets cada.
- **Onde ficam os dados**: num arquivo só, `boards.json`, na pasta de dados do app, só neste Mac, com uma cópia por dia dos últimos 7 dias. O arquivo guarda só a descrição de cada board, nunca os dados que ele mostra.

### Notificações: tudo o que não foi lido

Logo abaixo do Início, na barra lateral, com o total ao lado: cada conversa do WhatsApp com mensagens não lidas e cada email não lido da Caixa de Entrada de todas as contas, numa lista só, do mais novo para o mais antigo, com o filtro Todas · WhatsApp · Email. O clique abre a conversa ou o email; **Marcar como lida** (só no email, ao passar o mouse ou pelo teclado) marca sem abrir. A conversa urgente para a triagem do WhatsApp (abaixo) leva a etiqueta "Urgente". Os grupos ficam de fora quando as notificações do WhatsApp estão em "Só pessoas". No Início, o cartão Pendências tem "Ver notificações".

### Redes: Instagram

- **Conta por token**: em Configurações › Contas › Instagram, cole o token de acesso gerado no painel da Meta (app do tipo Business com o produto Instagram, a sua conta como testadora). Vale para conta profissional (Business ou Creator), sem Página do Facebook e sem login de terceiros. O app confere o token, mostra a conta (tipo, seguidores, validade) e renova o token sozinho antes dos 60 dias. Dá para conectar mais de uma conta.
- **Armazenamento de mídia (S3)**: o Instagram só aceita imagem por um endereço público, então imagens e carrosséis sobem antes para um bucket seu (Amazon S3, Cloudflare R2 ou qualquer S3), configurado em Configurações › Contas, com "Testar". O arquivo sai do bucket depois que o Instagram publica. Vídeo e Reels vão direto para a Meta e não precisam dele.
- **Publicações**: a fila de cada conta (com erro, rascunhos, agendadas, publicadas) e o editor ao lado: imagem, carrossel de até 10 ou Reels, conferidos pelas regras do Instagram antes de entrar; legenda com contador de 2.200 caracteres, hashtags e @; texto alternativo; agendamento. A agendada sai na hora com o app aberto (com o app fechado, na próxima abertura), e nada sai duas vezes.
- **Comentários**: os das 25 publicações mais recentes, agrupados por publicação, com responder, ocultar e excluir. Os não lidos aparecem na barra lateral.
- **Mensagens**: as conversas diretas e a resposta pela tela, com o aviso da janela de 24 h do Instagram.
- **Métricas**: alcance, visualizações, interações, seguidores ganhos e perdidos e mais, em 7, 28 ou 90 dias, e a tabela das 25 publicações mais recentes, ordenável.
- **Assistente**: com a fonte "Redes" ligada no Contexto, ele lê as publicações, as métricas e o que está sem resposta, escreve posts a partir das reuniões e propõe o cartão "Rascunho para o Instagram". "Criar rascunho" põe na fila; publicar é sempre com você, na tela Redes.

### Conexões: servidores MCP e conectores do claude.ai
- Em **Configurações › Conexões**, servidores MCP (os do Claude CLI, os só do app e os importados do Claude Desktop) dão ao Assistente ferramentas de outros sistemas. Tudo começa desligado. Cada ferramenta tem uma regra: **Perguntar** (o padrão), Permitir ou Negar. Com "Perguntar", a conversa mostra um cartão com os argumentos, e sem resposta em 2 minutos o app nega.
- **Conectores do claude.ai** (Notion, Google Drive, Gmail…): a última seção da aba lista os conectores da sua conta (lidos do `claude mcp list`). Todos ficam **desligados por padrão**, inclusive um conector novo que aparecer na conta depois: o agente só usa o que você ligar, um por um. Ligado, o conector vale no Assistente e no chat da reunião a partir da próxima pergunta; tradução, resumo, análise e Automações nunca usam conector.
- "Ver ferramentas" lista as ferramentas do conector (do próprio `claude`, sem perguntar nada ao modelo), cada uma começando em Perguntar. O rótulo "Escrita" marca as que têm nome de escrita (send, create, delete, update), sem mudar a regra.
- O login de cada conector fica no claude.ai: o app não vê nem guarda token. Conector em "Precisa autorizar" mostra o link para [claude.ai/settings/connectors](https://claude.ai/settings/connectors).
- **Os conectores só funcionam com o Claude logado pela assinatura.** Com chave de API ou outro provedor, a seção mostra só esse aviso.

### Agendas Google e Microsoft e Google Drive

- Em **Configurações › Contas**, conecte a conta Google (com o ID e a chave secreta de um cliente seu, criado em [console.cloud.google.com](https://console.cloud.google.com/) como App para computador) e a conta Microsoft (com o "ID do aplicativo (cliente)" registrado no [Microsoft Entra](https://entra.microsoft.com/) como cliente público). O app não tem cadastro próprio nesses serviços.
- **Agenda**: aviso antes da reunião (1, 5 ou 10 minutos; o padrão é 5) com "Gravar", aviso quando a reunião começou e não está sendo gravada e quando foi cancelada, "Próximas" no topo da lista de reuniões e, na gravação que começa perto de um evento, o título e os participantes vindos dele. As agendas são só lidas: o app não responde convites nem cria eventos nelas.
- **Google Drive**: com "Guardar no Google Drive" ligado, o áudio, a transcrição e o resumo de cada reunião vão para a pasta "LAP Reuniões" do seu Drive. Sem internet, o envio tenta de novo depois; excluir a reunião no app não apaga nada do Drive.

### Automações: agentes com personagem
- **Personagens**: cada agente pode ter um dos 18 personagens da fauna brasileira (capivara, onça, tucano, coruja, boto e outros), escolhido no formulário; num agente novo, ele sugere o nome e o jeito sem apagar o que você escreveu. O personagem é só a aparência do agente dentro do app. Não muda o que ele lê, o modelo nem o que ele pode enviar, e quem recebe a mensagem no WhatsApp não vê.
- **Lista ao vivo**: as abas Agentes e Atendimento mostram cada agente num cartão com o que ele está fazendo agora (Trabalhando, Respondendo, Chamando, "Passou para você", Pausado, Parado, Ligado), a última atividade e os números de hoje, atualizados sozinhos com o app aberto e o Mac acordado.
- **Jeito**: o agente das Automações ganhou o campo "Jeito" (como escreve), com os atalhos Direto, Acolhedor, Formal e Descontraído; entra como estilo, depois das regras.
- **Galeria "Agentes prontos"**, ao lado de "Novo agente": 15 agentes prontos para as Automações e 3 para o atendimento, cada um com o personagem, as instruções e o modelo já escritos. "Adicionar" cria um agente comum, parado, sem agendamento e sem conversa ligada. Na instalação nova, Beto, Bia e Tuca e Capi, Jaci e Gui já vêm criados, uma vez só.
- **Voltar de versão**: Se você instalar uma versão anterior por cima desta, os agentes e o atendimento do WhatsApp que ela deixar de fora voltam quando você atualizar de novo para a 0.33.0 ou mais nova: as conversas do atendimento voltam desligadas, e um aviso nas abas Agentes e Atendimento diz quanto voltou. Quem voltou de versão antes da 0.33.0 não recupera os agentes das Automações que sumiram. Um agente sem personagem que você apagar na versão anterior não volta. Se você apagar lá todos os agentes com personagem, eles voltam na atualização, porque o app não tem como distinguir isso de uma perda: é só excluir de novo.
- **Onde ficam os dados**: na pasta de dados do app, só neste Mac. Ao lado do `agents.json` fica uma cópia dele, `agents.espelho.json`, que o app compara ao abrir para saber se uma versão anterior deixou agentes de fora; `recuperacao.json` guarda se o aviso da recuperação está aberto. O atendimento recuperado sai do `whatsapp/atendimento.json.corrupt-<ms>`, que passa a se chamar `atendimento.json.recuperado-<ms>` depois de usado.

### Do seu jeito
- **Configurações em abas** (Geral, Gravação, Claude, Arquivos, Contas, Email, Plugins, Conexões, Sobre) com busca (⌘F). As abas ficam na barra lateral, e ⌘1 a ⌘9 trocam de aba com Configurações aberta.
- **Barra lateral em dois níveis**, como os Ajustes do iOS: na raiz, Início, Boards, Notificações, Reuniões, Tarefas (com o número de vencidas), Assistente, Email (com o total de não lidas), Funil, Redes (com uma conta do Instagram conectada), Automações, WhatsApp e Configurações. Email, Funil, Redes, Configurações e Assistente têm nível próprio, que entra deslizando com as contas e pastas, as telas do funil, as contas e seções, as abas ou as conversas; Boards ganha o dele quando existe ao menos um board, com "Novo board" e a lista. O cabeçalho no topo do nível volta ao menu sem trocar a tela aberta.
- **Sua marca**: troque o nome e o logo do app.
- Tema claro, escuro ou do sistema.
- **Atualização pelo GitHub**: o app avisa quando sai versão nova, baixa, confere o arquivo e abre o instalador.

![Configurações › Claude](docs/images/configuracoes-claude-light.png)

---

## Como funciona

```
Microfone ─┐                                   ┌─> transcrição ao vivo
           ├─> AssemblyAI (streaming) ─> texto ┤
Som do Mac ┘   (Core Audio Tap, sem driver)    └─> tradução ao vivo (AssemblyAI ou Claude)

Reuniões em Markdown no seu Mac ─> agente de IA via ACP ─> resumo · análise · Assistente
          (só leitura, presa à pasta)       (Claude hoje; Gemini/Codex em breve)
```

1. **Captura**: o próprio Chromium do app captura o som do sistema pelo Core Audio Tap do macOS — nada de driver virtual e nenhuma interferência no app da reunião.
2. **Transcrição**: o áudio vai para a AssemblyAI, que devolve o texto palavra por palavra.
3. **Tradução**: cada fala final é traduzida pelo modelo escolhido.
4. **Acervo**: cada reunião vira um arquivo Markdown (índice + reuniões) numa pasta privada do app.
5. **Agente**: para resumir, analisar ou responder, o app abre o agente via ACP **preso a essa pasta**, só com ferramentas de **leitura e busca**. O app aprova cada pedido de ferramenta e nega o resto.

---

## Privacidade e segurança

| O quê | Para onde vai |
|---|---|
| Áudio da reunião | só para a AssemblyAI, durante a gravação |
| Áudio do WhatsApp que você manda transcrever | só para a AssemblyAI (`api.assemblyai.com`), no clique em "Transcrever" |
| Imagens, PDFs, áudios e vídeos que o Assistente abre | só com "A IA pode abrir imagens e transcrever áudios" ligado (vem ligado; desliga em Configurações › Claude). Das conversas e dos emails que o Assistente já pode ler, imagens e PDFs vão para o Claude quando ele precisa deles para responder; áudios e vídeos vão para a AssemblyAI (`api.assemblyai.com`) e só a transcrição vai para o Claude. Os botões "Baixar" e "Transcrever" da tela do WhatsApp continuam só no seu clique |
| Confirmação de leitura do atendimento | só no Responder sozinho, com "Marcar como lida antes de responder" ligado (vem ligado; desliga em Configurações › Contas › WhatsApp): o app avisa ao WhatsApp que leu só as mensagens que o agente vai responder; a que passa para você fica não lida, a não ser que o limite ou o silêncio comece enquanto o agente já está lendo |
| Áudios e imagens das conversas com atendimento | só nas conversas em que você ligou "Ler imagens e áudios desta pessoa" (vem desligado) e com "A IA pode abrir imagens e transcrever áudios" ligado. Aí, quando a pessoa manda, o áudio vai para a AssemblyAI (`api.assemblyai.com`) e a imagem vai para o Claude **sem clique seu e também com o app bloqueado**. Só a transcrição do áudio vai para o Claude, e ela fica guardada neste Mac, como a do botão "Transcrever"; a imagem e o áudio baixados ficam até 7 dias neste Mac, como os do botão "Baixar" |
| Emails | ficam no seu Mac; só falam com os servidores IMAP, POP3 e SMTP da sua conta. Para descobrir os servidores, só o domínio vai ao Thunderbird |
| Senha do email | cifrada pelo Chaveiro do macOS (`safeStorage`) |
| Texto da reunião | só para o agente de IA local que você escolheu (com a sua conta) |
| Arquivos (áudio, transcrição, resumo, anotações) | ficam no seu Mac |
| Chaves e tokens | cifrados pelo Chaveiro do macOS |
| Instagram | o app só fala com `graph.instagram.com` e `rupload.facebook.com`, e só baixa as miniaturas dos servidores de imagem da Meta (`*.cdninstagram.com`, `*.fbcdn.net`, só JPEG). O token e a chave secreta do S3 ficam cifrados pelo Chaveiro do macOS |
| Funil (contatos, empresas, oportunidades) | ficam no seu Mac, em `funil.json`; só vão ao Claude com a fonte "Funil" ligada no Assistente ou com "Pode ler o funil" ligado no agente |
| Tarefas | ficam no seu Mac, em `tarefas.json`; só vão ao Claude com a fonte "Tarefas" ligada no Assistente (vem ligada) ou com "Pode ler as tarefas" ligado no agente |
| Boards | a descrição de cada board fica no seu Mac, em `userData/boards.json`, sem os dados que ele mostra; ela só vai ao Claude com a fonte "Boards" ligada no Assistente (vem ligada). Ao pedir um board, só a frase do pedido e a lista dos dados que existem vão ao Claude, nenhum dado das suas telas |
| Imagens a publicar | só para o bucket S3 que você configurou, de onde saem depois que o Instagram publica |
| Arquivos das pastas do Assistente | ficam onde estão, só lidos; com a fonte "Pastas" ligada, a lista dos arquivos (sem conteúdo) e os arquivos que o Assistente lê para responder vão para o Claude. As cópias lidas ficam na pasta da conversa e somem com a fonte, a pasta ou a conversa. Os anexos de uma resposta só saem pelo seu clique em "Enviar" no Composer |
| Anexos do Assistente | o anexo fica neste Mac; o conteúdo dele vai ao Claude só quando você envia a pergunta, como qualquer material da conversa. Ficam em `userData/chat-attachments/`, uma pasta por conversa com nome interno por código, e são apagados com a conversa (os que não foram enviados são apagados na próxima vez que o app abre). O áudio anexado vai para a AssemblyAI (`api.assemblyai.com`) só quando você envia a pergunta. O PDF de um link só é baixado do endereço que você escreveu ou no seu clique no cartão "Baixar e ler o PDF" |
| Agendas Google e Microsoft | só lidas pelo app, com a sua conta (o app não responde convites nem cria eventos nelas); a última leitura fica guardada neste Mac |
| Google Drive | só com a conta Google conectada e "Guardar no Google Drive" ligado: o áudio, a transcrição e o resumo de cada reunião vão para a pasta "LAP Reuniões" do seu Drive |
| Atendimentos do WhatsApp | ficam no seu Mac, em `userData/whatsapp/atendimentos.jsonl` (só você lê e escreve): quando, a conversa, o agente, o desfecho, a espera, o motivo e o tema que o agente escreveu, sem o texto de nenhuma mensagem. O tema não sai deste Mac |
| Triagem do WhatsApp | só as últimas mensagens da conversa que recebeu a mensagem vão ao modelo escolhido no agente de triagem; as etiquetas ficam em `triagem.json` no seu Mac e saem ao remover o WhatsApp; nada é enviado |

O agente **não escreve arquivos, não roda comandos e só usa os servidores MCP e os conectores do claude.ai que você ligar**, com a regra de cada ferramenta. A internet só entra onde você liga (a fonte "Internet" do Assistente e o "Pode pesquisar na internet" de cada agente): a busca é livre (até 10 por pedido), mas o app só deixa abrir uma página cujo endereço veio de um resultado dessa busca ou foi escrito por você (até 15 por pedido). Um endereço montado pelo agente, que poderia levar trechos das suas reuniões para fora, é recusado. Tradução, resumo e análise nunca acessam a internet. Nada é publicado, respondido, ocultado ou excluído no Instagram sem o seu clique na tela Redes: o Assistente só cria rascunho. Ele roda sem as suas configurações pessoais do Claude (hooks, `CLAUDE.md`, permissões globais) e só lê dentro da pasta das reuniões — o app confere cada pedido e o próprio `claude` recebe `--restricted`. O agente oficial do Claude (que tem licença proprietária da Anthropic) **não vem dentro do instalador**: o app baixa do registro do npm na primeira vez, só com o seu clique, conferindo o hash de cada pacote.

Avise as pessoas antes de gravar uma reunião.

---

## Instalar

1. Baixe o `LAP-Reunioes-<versão>-arm64.dmg` em [Releases](https://github.com/andrewjpb/meeting-scribe/releases/latest).
2. Abra e arraste o **LAP Reuniões** para Aplicativos.
3. Na primeira vez, clique com o botão direito no app → **Abrir** (o app não é assinado pela Apple).
4. Permita o **Microfone** e a **Gravação de Áudio do Sistema**.
5. Em Configurações › Gravação, cole a sua chave da [AssemblyAI](https://www.assemblyai.com/).
6. Em Configurações › Claude, clique em **Instalar** no "Agente do Claude" (precisa do [Claude Code](https://docs.claude.com/en/docs/claude-code) instalado e com login).

Depois disso, as versões novas chegam pelo próprio app.

**Requisitos:** macOS 14.4 ou mais novo, Apple Silicon (M1 ou mais novo).

---

## Experimental

### WhatsApp pessoal (por sua conta e risco)

> Este recurso usa um cliente não oficial do WhatsApp (neonize/whatsmeow). O WhatsApp pode suspender ou bloquear o seu número, de forma temporária ou definitiva, sem aviso. A LAP não tem como desfazer um bloqueio. Use por sua conta e risco.

Desligado por padrão. Em Configurações › Contas › WhatsApp, depois de aceitar o aviso, o app instala um serviço pequeno em Python neste Mac (precisa de um Mac com Apple Silicon, do Python 3.12 ou mais novo e da `libmagic`: `brew install python libmagic`), liga, mostra o aviso de novo e o QR code para conectar como um aparelho. A tela **WhatsApp** lista as conversas e mensagens (na tela, áudio, imagem, vídeo e figurinha baixam no clique em "Baixar": o áudio toca no próprio balão e pode ser transcrito pela AssemblyAI no clique em "Transcrever"; documento, imagem, vídeo e áudio têm **"Abrir"** no app padrão do Mac e **"Salvar…"** na pasta que você escolher, ~/Downloads por padrão, e depois de salvo o balão mostra "Salvo em ~/Downloads" com **"Mostrar no Finder"**. "Abrir" só existe para tipos comuns, como PDF, imagem, áudio, vídeo, Office, texto e zip; app, instalador e script só podem ser salvos. Todo arquivo gravado pelo app é marcado como baixado da internet, como um download do navegador, e Office e zip podem trazer conteúdo malicioso como em qualquer download); o **Assistente** lê as conversas recentes (ou só as que você escolher) junto com as reuniões, pode propor uma resposta num cartão, entrega um arquivo da conversa no cartão **"Arquivo do WhatsApp"** (com "Abrir" e "Salvar…"), anexa esse arquivo no cartão "Responder por email" e, com "A IA pode abrir imagens e transcrever áudios" ligado, abre as imagens e os PDFs e transcreve os áudios dessas conversas quando precisa para responder; e o **Rascunho com o Claude** escreve uma resposta no campo. **Nenhuma mensagem sai sem o seu clique em "Enviar"**, com uma exceção: as conversas que você marcar para um agente de atendimento responder sozinho (abaixo). Fora delas, o Claude e os agentes só leem, escrevem rascunhos e propõem. A sessão e as mensagens ficam só no Mac. O QR se renova sozinho ao clicar em Conectar, mesmo minutos depois de ligar. Quando uma versão nova do app traz componentes novos, ele os atualiza sozinho ao ligar o WhatsApp, uma vez, pela internet e sem tocar nas mensagens guardadas. O log do serviço fica em `userData/whatsapp/bridge.log`, gravado enquanto ele roda. Detalhes em [`services/whatsapp-bridge/`](services/whatsapp-bridge/README.md).

#### Triagem por agente

A lista de conversas ganha as abas **Todas · Não lidas · Urgentes · Pessoal · Profissional**, com a contagem de não lidas e de urgentes. Quem etiqueta é um agente das Automações com o gatilho **"Quando chega mensagem do WhatsApp"**: o botão "Criar agente de triagem" (na aba Urgentes vazia, ou o cartão do Assistente) cria o agente "Triagem do WhatsApp" pelo modelo pronto. Depois de cada mensagem recebida, ele espera alguns segundos (30 por padrão; grupos só se você ligar) e diz se a conversa é urgente e se é pessoal ou profissional (contato do funil pende para profissional). A etiqueta aparece em chips na linha da conversa e numa barra logo abaixo do cabeçalho dela, onde dá para trocar à mão (Pessoal · Profissional · Nenhum e Urgente) ou pedir "Triar agora". A sua escolha prevalece: o âmbito escolhido à mão o agente não muda, e o urgente sai quando você responde. **A triagem só etiqueta**: não envia, não apaga, não marca como lida. Para desligar: Configurações › Claude › "Triagem do WhatsApp por agente". Custo: uma chamada curta (Haiku por padrão) por conversa que recebeu mensagem, com teto de 300 por dia.

### Atendimento no WhatsApp (por sua conta e risco)

Agentes com as regras que você escreve respondem as conversas do WhatsApp que você marcar, uma a uma. Crie o agente em Automações › Atendimento (o "Testar" mostra a resposta que ele daria, sem enviar nada) e marque a conversa pelo botão **Atendimento**, no topo dela. Cada conversa tem as próprias opções: o agente; o modo, **Rascunho para eu aprovar** (o padrão: o agente propõe e quem envia é você) ou **Responder sozinho**; "Usar o ritmo padrão" (ligado) ou um atraso próprio, de 5 segundos a 120 minutos; o "digitando…"; o horário de atendimento; o limite de respostas por hora; a pausa quando você responde; e "Ler imagens e áudios desta pessoa" (vem desligado). "Pausar todos os atendimentos", na lista de conversas, para tudo com um clique, e o histórico em Automações › Atendimento mostra cada atendimento, sem o texto das mensagens (abaixo). Quando você responde e a conversa pausa, o painel mostra "Pausado até HH:MM porque você respondeu." com **Retomar agora**, que faz o agente voltar na hora: nada é enviado no clique, e ele responde a partir da próxima mensagem que chegar.

Também dá para pedir ao Assistente. O cartão **Criar agente de atendimento** cria o agente e marca a conversa no modo escolhido no cartão, com "Apresenta-se como assistente", o ritmo padrão (a linha "Ritmo padrão: responde em 2 a 5 min, em mensagens curtas", com "Mudar o ritmo") e as opções padrão (até 6 respostas por hora, pausa de 60 minutos quando você responde). O cartão **Atendimento da conversa** liga um agente que já existe numa conversa, troca o agente ou o modo, pausa por até 7 dias, retoma, muda o "Pausar quando eu responder" ou desliga, mostrando o "Hoje" e o "Depois". Nada é gravado sem o seu clique, e **Responder sozinho** pelo cartão pede a caixa do risco marcada por você ali, a cada vez, mesmo que você já tenha aceitado no painel. O ritmo, o atraso, o horário, os limites e "Quem é esta pessoa" não mudam pelo cartão: o ritmo padrão só em Configurações, o resto só no painel da conversa. Um cartão vale para uma conversa individual por vez.

**O Assistente edita o agente e cuida da pausa** (a partir da 0.35.0):
- **Editar agente de atendimento**: o cartão cita o agente pelo nome e mostra, de cada campo que muda (regras, tom, "Nunca diga ou prometa", modelo, nome), o antes e o depois; o que não muda aparece só com o valor. A linha "Vale em 2 conversas, a partir da próxima mensagem." diz em quantas conversas o agente está ligado. "Editar" deixa ajustar os campos antes de "Salvar alterações", e nada muda sem esse clique. Com o agente já do jeito pedido, o cartão diz "Nada muda: o agente já está assim."; com um agente que não existe ou com o nome de outro agente, o aviso aparece e "Salvar alterações" fica desabilitado. Editar o agente não liga, não desliga e não pausa nenhuma conversa, e o personagem fica como estava.
- **Retomar**: o cartão "Retomar atendimento" faz o mesmo que "Retomar agora" do painel e diz isso no cartão: "Retomar não envia nada e não responde o que chegou durante a pausa."
- **Ligar numa conversa pausada**: quando a conversa já está ligada e pausada porque você respondeu, o cartão de ligar mostra "Pausado até HH:MM porque você respondeu." com "Retomar agora" marcado. Depois do clique, o resultado diz se ficou sem pausa ("Ligado em Rascunho, sem pausa.") ou se continua pausado.
- **Pausar quando eu responder**: o cartão "Ajustar a pausa" muda esse tempo da conversa, com o antes e o depois ("60 min → Não pausar"). Numa conversa com um robô ou atendimento automático, o Assistente sugere "Não pausar", porque o robô responde antes de dar tempo de retomar. O app não percebe sozinho que o outro lado é um robô.
- **Envio pelo Assistente não pausa**: a mensagem enviada pelo cartão "Responder no WhatsApp" do Assistente não pausa o agente da conversa. A que você escreve no WhatsApp (no celular, no WhatsApp do Mac ou no campo de resposta do app) continua pausando.
- O Assistente passa a ler as regras, o tom e o "Nunca diga ou prometa" de cada agente (regras longas chegam cortadas, e se editam em Automações › Atendimento), o ritmo, o horário e a pausa de cada conversa e os últimos atendimentos dela, para não afirmar o que não sabe. Horário, limite por hora e "digitando…" continuam só no painel.

**Personagem do agente de atendimento**: o agente pode ter um personagem (a capivara vem sugerida; a galeria "Agentes prontos" traz Capi, Jaci e Gui), que aparece no cartão da aba Atendimento com o estado ao vivo ("Respondendo", "Passou para você", "Pausado até HH:MM"), no selo e na etiqueta da conversa e no painel. O cartão **Criar agente de atendimento** do Assistente sugere um personagem e deixa trocar antes do clique. O personagem é só a aparência do agente dentro do app: não muda as regras, o modo nem o aviso de risco, e quem recebe a mensagem não vê.

**Histórico de cada atendimento** (a partir da 0.34.0): toda mensagem de uma pessoa numa conversa com agente vira um atendimento, e as mensagens seguidas que o agente responde de uma vez contam como um só, com a quantidade de mensagens. Cada atendimento tem o desfecho (Respondeu, Propôs, Passou para você, Não respondeu, Cancelou ou Falhou), a espera ("esperou 42 s", ou "esperando há 4 min" enquanto ninguém respondeu), o tema e, quando não houve resposta, o motivo ("você tinha respondido há pouco (pausa até HH:MM)", "conversa pausada até HH:MM", "atendimento desligado nesta conversa", "todos os atendimentos pausados", "fora do horário", "limite de respostas atingido", "mensagem chegou antes de o agente ser ligado" ou "mensagem antiga (o app estava fechado)").
- **No painel Atendimento da conversa**: debaixo de "Atender esta conversa", desde quando o agente atende ("Atendendo desde 10/12 às 08:37. Mensagens anteriores não são respondidas."), e a seção "Atendimentos desta conversa", com o período (Hoje, 7 dias, 30 dias), os totais (quantos chegaram, quantos foram respondidos, quantos ficaram sem resposta e a espera média) e os atendimentos daquela pessoa, do mais novo para o mais velho.
- **No Histórico de Automações › Atendimento**: uma linha por atendimento, com Quando, Pessoa, Agente, Desfecho, Espera, Tema e Detalhe (o motivo), filtros por pessoa, agente, desfecho e período (Hoje, 7 dias, 30 dias), os mesmos totais e "Limpar filtros".
- **Clicar num atendimento**, no painel ou no Histórico (ou Enter na linha), abre a conversa naquela mensagem, realçada por alguns segundos.
- O tema é escrito pelo próprio agente, em poucas palavras, na mesma chamada que gera a resposta, e fica só neste Mac. Atendimento em que o agente não foi chamado (os sem resposta) fica sem tema.
- Conversa ligada antes da 0.34.0 só mostra "Atendendo desde" depois de desligar e ligar de novo o atendimento dela. Registros de antes da atualização aparecem como "registro de antes da atualização", sem espera e sem tema.

**Ritmo das respostas automáticas** (Configurações › Contas › WhatsApp): o ritmo padrão de todas as conversas atendidas, **Rápido** (20 s a 1 min), **Natural** (2 a 5 min, o padrão), **Calmo** (5 a 15 min) ou **Personalizado** (de 5 segundos a 120 minutos).
- No Responder sozinho, o agente **marca como lida** só as mensagens que vai responder, "lê" por alguns segundos, mostra "digitando…" do tamanho de cada mensagem e manda a resposta longa em **até 3 mensagens curtas** (que contam como uma). Se a pessoa escreve no meio, o resto não sai e a mensagem nova ganha resposta nova.
- **Limites** somando todas as conversas: de 1 a 60 respostas por hora (padrão 30) e de 1 a 300 por dia (padrão 80). **Horário de silêncio** opcional ("Não responder sozinho entre"). Acima do limite ou no silêncio, a conversa passa para você com uma notificação (sem o texto da mensagem), a mensagem fica não lida e não é respondida depois (se o limite ou o silêncio começar enquanto o agente já está lendo a mensagem, ela passa para você já marcada como lida).
- O envio pelo seu clique continua na hora, inteiro e sem marcar como lida. O atraso padrão vale também para a proposta do Rascunho.
- Aviso da própria tela: "Isso deixa as respostas com ritmo de gente e reduz o risco de bloqueio, mas não elimina: o WhatsApp pode bloquear contas que respondem de forma automática."
- **Voltar de versão**: Se você instalar uma versão anterior por cima desta, os agentes e o atendimento do WhatsApp que ela deixar de fora voltam quando você atualizar de novo para a 0.33.0 ou mais nova: as conversas do atendimento voltam desligadas, e um aviso nas abas Agentes e Atendimento diz quanto voltou. Quem voltou de versão antes da 0.33.0 não recupera os agentes das Automações que sumiram. Uma versão anterior que não lê o arquivo do atendimento o guarda ao lado, como `atendimento.json.corrupt-<ms>`; na abertura seguinte da 0.33.0, os agentes e as conversas que faltam voltam dele, e o arquivo usado passa a se chamar `atendimento.json.recuperado-<ms>`. Isso vale também para o `.corrupt` que ficou de uma volta para a 0.31.0 feita antes desta versão.

- Só funciona com o app aberto e o Mac acordado.
- Continua respondendo com o app bloqueado. Para interromper, use "Pausar todos os atendimentos".
- Não vale para grupos. O agente lê áudio (transcrito) e imagem só nas conversas em que você ligar "Ler imagens e áudios desta pessoa", com "A IA pode abrir imagens e transcrever áudios" ligado em Configurações › Claude: áudio de até 5 minutos e 5 MB, imagem de até 10 MB, até 3 mídias por resposta. Vídeo, arquivo, figurinha, áudio longo e qualquer falha continuam passando a conversa para você; com a conexão do Claude em "Linha de comando", imagem também. Um print ou um áudio pode trazer instruções escondidas: o agente trata o que vem neles como material, não como ordem, mas a resposta sai sem você ver.
- Responder sozinho aumenta a chance de o WhatsApp suspender ou bloquear o seu número. O app mostra o aviso antes do primeiro atendimento automático no painel e em todo cartão do Assistente com Responder sozinho.
- O agente não tem ferramentas e não lê nada além daquela conversa. Fora das regras, ou quando perguntam se é um robô, ele passa a conversa para você, com uma notificação.

---

## Em breve

- **Vídeo da reunião**: peça ao Claude (Opus ou Fable) um vídeo com os principais pontos; o app monta e grava o MP4.
- **Gemini CLI e Codex** como agentes ACP.

---

## Para desenvolvedores

```bash
pnpm install
pnpm --filter @meeting-scribe/desktop dev            # desenvolvimento
bash apps/desktop/scripts/gates.sh                    # typecheck, lint, testes, build, smoke, regras visuais
SMOKE_NO_SANDBOX=1 bash apps/desktop/scripts/gates.sh # em shells que não deixam o Chromium montar o sandbox
pnpm --filter @meeting-scribe/desktop pack            # apps/desktop/dist/LAP-Reunioes-<versão>-arm64.dmg + .sha256
```

Stack: Electron 45, React 19, TypeScript, Tailwind 4, zod, Vitest, ACP (`@agentclientprotocol/sdk`). Cada etapa do produto tem um contrato verificável em `docs/specs/desktop-shell/contracts/`, e o smoke tira os prints das telas em claro e escuro.

### Publicar uma versão

```bash
bash apps/desktop/scripts/release.sh 0.4.0
```

O script confere a árvore limpa e a branch `main`, roda os gates, sobe a versão, monta o `.dmg`, faz o commit "versão X" e a tag local e escreve um rascunho de notas em `apps/desktop/dist/notas-vX.md`. Ele não publica: no fim mostra os comandos para rodar depois de revisar as notas:

```bash
git push origin main v0.4.0
cd apps/desktop && gh release create v0.4.0 dist/*.dmg dist/*.sha256 --title "LAP Reuniões 0.4.0" --notes-file dist/notas-v0.4.0.md
```

Se o script falhar no meio, ele volta a versão no `package.json`. Se o commit já tiver sido feito e a tag não, termine com `git tag vX` ou desfaça com `git reset --hard HEAD~1`.

### Estrutura

- `apps/desktop/` — o app (main, preload, renderer, testes, smoke).
- `apps/desktop/src/main/redes/` e `apps/desktop/src/renderer/src/features/redes/` — Redes (Instagram): cliente da API, S3 com assinatura SigV4, fila e agendador no main; a tela e o editor no renderer.
- `services/whatsapp-bridge/` — o serviço local do WhatsApp (experimental), com os testes em pytest.
- `docs/specs/desktop-shell/` — spec, design e contratos de cada etapa.
- `docs/fase0.md` — prova técnica (captura de áudio, provedores).
- `docs/images/` — prints usados neste README.
- `prova/` — app mínimo da prova técnica.

---

## Licença

[GPL-3.0-or-later](LICENSE) © LAP Software. Você pode usar, estudar, mudar e redistribuir o app. Quem distribuir uma versão modificada precisa mantê-la aberta, sob a mesma licença. Até a 0.15.0 o projeto era MIT, e quem já recebeu essas versões continua com os termos da MIT. O agente do Claude e o Claude Agent SDK, baixados pelo app na primeira vez, têm licenças próprias da Anthropic e dos seus autores. O neonize (Apache-2.0) e o whatsmeow (MPL-2.0), instalados pelo app só se você ligar o WhatsApp, também.
