---
feature: nome-lap-workspace
titulo: O app passa a se chamar LAP Workspace em tudo que aparece, sem mudar dados, identificador nem a atualização de quem já usa
status: aprovada
aprovada_em: 2026-12-31
desenho_aprovado_em: 2026-12-31
versao_alvo: 0.36.0
data: 2026-12-31
semana: 2026-W53
depende_de: assistente-edita-atendimento (0.35.0) publicada
passa_a_frente_de: whatsapp-enviar-documentos (passa a 0.37.0), reuniao-compartilhar-arquivo (passa a 0.38.0), agentes-topologia (passa a 0.39.0)
---

# Spec — O app passa a se chamar LAP Workspace

## Problema e objetivo

O produto se chama "LAP Reuniões", mas hoje reúne reuniões, WhatsApp, email, funil, tarefas, redes, automações, agentes e o
Assistente. O nome descreve só o ponto de partida. O objetivo é trocar o nome para **LAP Workspace** em tudo que a pessoa vê
— dentro do app, no Finder, no Dock, nas notificações, no instalador e na documentação — sem perder dados, sem perder as
contas conectadas e sem cortar a atualização de quem já tem o app instalado.

## Decisões já tomadas (Andrew, 31/12/2026)

- **D1. Nome:** LAP Workspace. A assinatura "LAP Software" continua.
- **D2. Alcance:** tudo que aparece, inclusive o app em Aplicativos, o Dock, as notificações e o instalador.
- **D3. Ordem:** é a próxima versão (0.36.0). As três frentes já aprovadas andam uma casa.
- **D4. Desenho aprovado** (`mockups/NomeLapWorkspace.html` e `mockups/png/`, 5 quadros): a faixa da cópia antiga com a ação
  em link, o aviso do antigo aberto como alerta do sistema e o nome novo nos lugares onde aparece.

## Como é hoje (levantamento de 31/12/2026, main `fd92210`)

- **Dois nomes, de propósito.** O `.app` é "LAP Reuniões" (`scripts/pack.sh:8`), mas o código fixa `app.setName('Meeting Scribe')`
  (`src/main/index.ts:196`). É esse nome interno que define a pasta de dados e o item do Chaveiro que guarda os segredos.
  Trocar o nome do `.app` não mexe em nenhum dos dois; trocar o nome interno deixaria ilegíveis as contas conectadas, as
  senhas de email e o cofre do WhatsApp.
- **O nome visível já é uma constante.** `DEFAULT_BRAND_NAME` (`src/shared/branding.ts:6`) alimenta o título da janela, a
  barra lateral, a tela de bloqueio, o Sobre, a barra de menus e as notificações. Quem personalizou a marca em Configurações
  tem o nome dele gravado; quem não personalizou tem `null` e segue o padrão.
- **Textos fixos.** Sete lugares escrevem "LAP Reuniões" à mão e dois ainda dizem "Meeting Scribe" para o usuário.
- **A atualização depende do nome do arquivo.** O app procura na release o arquivo exato `LAP-Reunioes-<versão>-arm64.dmg` e
  o `.sha256` (`src/shared/updates.ts:6`, `src/main/updates/release.ts:103`). Sem eles, responde "nenhuma versão nova", sem
  aviso. O título da release e o nome do `.app` não entram na conta.
- **Um app com outro nome não substitui o antigo.** Arrastar "LAP Workspace.app" para Aplicativos deixa os dois lá, com os
  mesmos dados. Só um abre por vez: com o antigo aberto, o novo sai e a janela do antigo vem para a frente.
- **Contagem.** "LAP Reuniões" aparece 433 vezes no repositório: 22 no código do app, 28 em testes, 112 em `docs/telas`, 43
  em specs abertas e 192 em `_archive`. As formas sem acento (`LAP-Reunioes`, `LAP Reunioes`) somam 54 e não saem numa busca
  pelo nome com acento.

## Requisitos

### Dentro do app

- **R1.** `DEFAULT_BRAND_NAME` passa a "LAP Workspace". Título da janela, barra lateral, tela de bloqueio, Sobre, barra de
  menus, menu do app ("Sobre o…", "Bloquear…", "Ocultar…", "Encerrar…") e notificações passam a mostrar o nome novo. A
  janela não escreve o título na barra de cima: ele aparece no menu Janela, no Dock e no Mission Control.
- **R2.** QUANDO a pessoa tem um nome próprio gravado em Configurações › Marca, O SISTEMA DEVE mantê-lo.
- **R3.** Os textos fixos passam a dizer "LAP Workspace": o `<title>` da página, a frase da extensão do Meet na tela ao vivo,
  "Publica quando o … estiver aberto" em Redes, a descrição da extensão em Configurações e a instrução de instalação da
  atualização ("Arraste o LAP Workspace para Aplicativos…").
- **R4.** Os dois textos que ainda dizem "Meeting Scribe" (regras de email) passam a dizer "LAP Workspace". O caminho da
  pasta de dados mostrado na tela de bloqueio continua igual, porque é o caminho de verdade.
- **R5.** Os textos sobre a pasta do Google Drive deixam de citar o nome e passam a dizer "a pasta do app no seu Drive". Conta
  nova cria a pasta "LAP Workspace"; quem já tem a pasta "LAP Reuniões" continua com ela. QUANDO a conta é reconectada e o
  app perde a referência da pasta, O SISTEMA DEVE procurar pelo nome novo e, se não achar, pelo antigo, antes de criar outra.

### O app no sistema

- **R6.** O `.app`, o executável, os auxiliares e o volume do instalador passam a se chamar "LAP Workspace". `CFBundleName` e
  `CFBundleDisplayName` acompanham. Os dois textos de permissão que citam o nome (microfone e áudio do sistema) também.
- **R7.** O identificador (`com.lap.reunioes` e os dos auxiliares), o nome interno `Meeting Scribe`, a pasta de dados e o item
  do Chaveiro NÃO mudam. Depois de instalar por cima da 0.35.0, as reuniões, os agentes, as contas conectadas, as senhas de
  email e o WhatsApp vinculado continuam lá, sem pedir login de novo.
- **R8. Cópia antiga.** QUANDO o LAP Workspace abre e existe "LAP Reuniões.app" em Aplicativos, O SISTEMA DEVE mostrar uma
  faixa no alto da área de conteúdo, em qualquer tela: "O app mudou de nome. O LAP Reuniões antigo ainda está em
  Aplicativos.", com o link "Mover o antigo para o Lixo" e o botão discreto "Agora não".
  - O link manda a cópia antiga para o Lixo, de onde dá para tirar, e a faixa passa a dizer "O LAP Reuniões antigo foi para o
    Lixo.", com "Fechar".
  - Se não der para mover, a faixa diz "Não foi possível mover o LAP Reuniões antigo. Apague-o pela pasta Aplicativos do
    Finder.", com "Fechar", e volta na próxima abertura enquanto a cópia existir.
  - "Agora não" fecha a faixa e ela não volta.
  - A faixa segue o desenho das outras faixas do app (fio, link sublinhado, sem botão cheio). Quando aparece junto com a
    faixa da agenda, fica acima dela.
- **R9. Antigo aberto.** QUANDO o LAP Workspace é aberto com o LAP Reuniões antigo rodando, O SISTEMA DEVE mostrar um alerta
  do sistema antes de sair, com o título "O LAP Reuniões antigo está aberto", o texto "Feche-o e abra o LAP Workspace de
  novo." e o botão "OK". Hoje o novo sairia calado e a pessoa veria a janela do antigo.
- **R10. Abrir ao entrar no Mac.** QUANDO a opção está ligada, O SISTEMA DEVE refazer o registro na primeira abertura com o
  nome novo, para o Mac abrir o LAP Workspace e não o antigo.

### Atualização

- **R11.** O instalador passa a se chamar `LAP-Workspace-<versão>-arm64.dmg`, com o `.sha256` dele.
- **R12.** Toda release publica TAMBÉM o mesmo instalador com o nome antigo, `LAP-Reunioes-<versão>-arm64.dmg`, e o `.sha256`
  dele. É o que faz a 0.35.0 e as anteriores encontrarem a versão nova. Isso continua até uma decisão em contrário.
- **R13.** A partir desta versão, o app procura o nome novo e, se não achar, o antigo.
- **R14.** O título da release passa a "LAP Workspace <versão>", e as notas desta versão abrem com o aviso da troca: o app
  mudou de nome, é para arrastar o LAP Workspace para Aplicativos, e o LAP Reuniões antigo pode ir para o Lixo. Quem atualiza
  a partir da 0.35.0 lê esse texto na tela de atualização do app antigo, que ainda diz "Arraste o LAP Reuniões".

### O que sai do app

- **R15.** Passam a levar o nome novo: o `PRODID` das respostas a convite, o `User-Agent` da consulta de atualização e do
  download de PDF, e a marca de quarentena dos arquivos do WhatsApp.
- **R16.** As duas extensões do Chrome passam a "LAP Workspace — Quem fala no Meet e no Teams" e "LAP Workspace — Controle do
  navegador", com as descrições. O nome da pasta onde a extensão é salva NÃO muda (`LAP Reunioes - <plugin>`): mudar criaria
  uma segunda extensão no Chrome ao lado da antiga.

### A IA

- **R17.** As instruções do Assistente, dos agentes e do montador de boards deixam de chamar o produto de "app de reuniões" e
  de "LAP Reuniões": dizem "LAP Workspace" e o que ele reúne. O guia do app acompanha.

### Documentação e desenho

- **R18.** README, `docs/telas/README.md`, os artboards (os 6 componentes de barra lateral, os 42 arquivos que repetem a marca
  e os que a citam no conteúdo), o `canvas.json` e os prints de `docs/images` passam ao nome novo.
- **R19.** A seção Marca do `design.md` é reescrita: ela ainda diz que o app se chama "Meeting Scribe".
- **R20.** Specs e contratos ainda não implementados que citam o nome ou o caminho do `.app` são atualizados:
  `arquitetura-seguranca` (prd e contratos), `reuniao-compartilhar-arquivo` e `assistente-agenda` (spec e mockup). Em
  `desktop-shell` mudam só o `design.md` e a `spec.md`; os contratos e mockups dela são registro do que já foi entregue. Os
  mockups aprovados de `agentes-topologia` não mudam: valem pelo desenho. Os mockups ainda não aprovados das duas frentes
  seguintes já saem com o nome novo.
- **R21.** Um script de conferência lista toda ocorrência de "LAP Reuniões", "LAP Reunioes", "LAP-Reunioes" e "Meeting Scribe"
  fora de uma lista de permitidas, e entra nos gates. Sem ele, a troca vaza em algum texto esquecido.

## Regras de negócio

- **N1.** Nada é apagado sem clique. A cópia antiga só vai para o Lixo pelo botão de R8, e vai para o Lixo, não é excluída.
- **N2.** `_archive` não é reescrito: é o registro do que foi feito com o nome antigo.
- **N3.** Ficam com o nome antigo, de propósito, e entram na lista de permitidas de R21: o identificador `com.lap.reunioes`,
  o nome interno `Meeting Scribe`, a pasta de dados, o repositório `meeting-scribe`, os nomes de pacote, os canais `scribe:`,
  a pasta de áudio `~/Documents/Meeting Scribe`, a pasta das extensões, o instalador de compatibilidade de R12 e a pasta
  `docs/telas/ds/lap-reunioes/`.
- **N4.** O item "Reuniões" da barra lateral e tudo que fala de reuniões como função continuam.
- **N5.** O ícone (o "L" com o quadrado azul) e a assinatura "LAP Software" não mudam.

## Telas de impacto no usuário

- **Todas as telas**, pelo título da janela e pela marca na barra lateral.
- **Novas:** a faixa da cópia antiga (R8) e o aviso do antigo aberto (R9). As duas passam por desenho e pelo seu ok antes do
  contrato de tela.
- **Tela de bloqueio, Sobre, Configurações** (Marca, Sobre, extensões, Drive, regras de email), **barra de menus e menu do
  app**, **notificações**.
- **Fora do app:** nome em Aplicativos, no Dock e em Ajustes › Privacidade; instalador; página da release; extensões no Chrome.

Dá para montar a apresentação do cliente depois da implementação, com prints reais; pergunto antes de gerar.

## Limites conhecidos

- **O macOS pode pedir as permissões de novo** (microfone, áudio do sistema, agenda). A assinatura do app muda a cada versão,
  e isso já acontecia; manter o identificador não garante que não peça.
- **A primeira atualização é contada pela versão antiga.** Quem está na 0.35.0 vê "Arraste o LAP Reuniões para Aplicativos e
  substitua" e encontra "LAP Workspace" no instalador. As notas da versão e a faixa de R8 cobrem isso.
- **Extensão do Chrome já instalada** só mostra o nome novo depois de salva e recarregada de novo.

## Fora de escopo

1. Trocar o identificador, o nome interno, a pasta de dados, o repositório ou os nomes de pacote.
2. Renomear a pasta "LAP Reuniões" que já existe no Drive de alguém.
3. Ícone novo ou logotipo novo.
4. O menu do app usar a marca personalizada em vez do nome padrão: hoje usa o padrão, e continua.
5. Assinatura de desenvolvedor e notarização.
6. Reescrever `_archive`.
7. Parar de publicar o instalador com o nome antigo.

## Verificação end-to-end

1. Gerar a versão: o `.app` se chama "LAP Workspace"; o `Info.plist` tem o nome novo e o identificador `com.lap.reunioes`;
   existem os dois instaladores com os dois `.sha256`.
2. Instalar numa máquina com a 0.35.0 e dados reais: mesmas reuniões, agentes e conversas; contas Google e de email
   conectadas sem pedir login; WhatsApp vinculado.
3. Com a cópia antiga em Aplicativos: a faixa aparece; "Mover o antigo para o Lixo" manda a cópia para o Lixo; a faixa some e
   não volta.
4. Abrir o LAP Workspace com o LAP Reuniões antigo rodando: aparece o aviso de R9.
5. Com "Abrir ao entrar no Mac" ligado: depois de reiniciar a sessão, quem abre é o LAP Workspace.
6. Na 0.35.0 instalada, "Procurar atualização" acha a 0.36.0, baixa e confere o SHA-256.
7. Título da janela, barra lateral, bloqueio, Sobre, barra de menus, menu do app e uma notificação mostram "LAP Workspace".
   Com um nome próprio gravado em Marca, ele continua.
8. Responder a um convite: o `.ics` sai com o `PRODID` novo.
9. O script de R21 não acha nenhuma ocorrência fora da lista de permitidas, e o gate inteiro passa.
