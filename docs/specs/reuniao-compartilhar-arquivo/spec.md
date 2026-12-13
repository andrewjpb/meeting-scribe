---
feature: reuniao-compartilhar-arquivo
titulo: Compartilhar uma reunião por arquivo, com quem também tem o app
status: aprovada
aprovada_em: 2026-12-13
versao_alvo: 0.35.0
data: 2026-12-13
semana: 2026-W50
depende_de: atendimento-historico-detalhado (0.34.0, ainda não publicada) pela fila de versões
---

# Spec — Compartilhar uma reunião por arquivo, com quem também tem o app

## Problema e objetivo

Hoje o que o app sabe de uma reunião (resumo, decisões, tarefas, anotações, transcrição, análises, áudio) só
existe no Mac de quem gravou. Para passar isso a outra pessoa, o caminho é copiar o resumo e colar numa
mensagem, ou baixar arquivo por arquivo. Quem recebe fica com texto solto, fora do app.

Pedido do Andrew em 13/12/2026: "eu quero poder compartilhar as anotações e tudo sobre a reunião com um
click para quem também tem o app". Decisão dele no mesmo dia: começar pelo arquivo; o link externo fica
para uma etapa seguinte.

Objetivo: de dentro da reunião, um botão gera um arquivo único que a pessoa manda por onde quiser. Quem
recebe e tem o app dá dois cliques no arquivo e a reunião entra no app dela, como uma cópia.

## Como é hoje (levantamento de 13/12/2026, main `4fb5f1a`)

- A reunião não é uma pasta. Fica espalhada no `userData`: o registro em `meetings.json`
  (`src/main/meetings/store.ts`), a transcrição em `meetings/<id>.json`, o resumo com decisões e tarefas em
  `<id>.summary.json`, as anotações em `<id>.notes.json`, as análises em `<id>.analyses.json`. O áudio e a
  transcrição em texto ficam numa pasta externa escolhida pela pessoa (`settings.audioFolder`).
- Tudo isso é texto claro, modo 0600. Nada de reunião é cifrado.
- Não existe importar nem duplicar reunião. O molde mais próximo de "ler arquivo de fora, mostrar prévia,
  confirmar" é a importação do funil (`scribe:funil-importar-abrir` e `-confirmar`).
- O app não abre por arquivo nem por link: não há `open-file`, e o pacote (`scripts/pack.sh`,
  `build/extendInfo.plist`) não declara nenhum tipo de documento.
- No detalhe da reunião (`MeetingDetailScreen.tsx`) há "Copiar transcrição", "Copiar resumo", "Copiar
  anotações" e "Baixar" arquivo por arquivo. Não há um botão que leve tudo junto.
- O app não tem um "seu nome". Só conhece o nome e o email das contas Google e Microsoft conectadas.
- Pelo WhatsApp do app só saem imagem e vídeo; documento não. O email do app aceita anexos até 20 MB.
- Uma hora de áudio pesa cerca de 30 MB.

## Requisitos

### Compartilhar

- R1. QUANDO a pessoa abre uma reunião já encerrada, O SISTEMA DEVE mostrar no cabeçalho a ação
  "Compartilhar". Enquanto a reunião está sendo gravada ou transcrita, a ação fica desabilitada, com a
  dica "Disponível quando a reunião terminar".
- R2. QUANDO a pessoa aciona "Compartilhar", O SISTEMA DEVE abrir um painel com o que pode ir no arquivo,
  um item marcável por linha, cada um com o tamanho: Resumo (com decisões e tarefas), Anotações,
  Transcrição, Análises e Áudio. Vêm marcados todos os que existem na reunião, **menos o Áudio**. O que a
  reunião não tem aparece desabilitado ("sem anotações"). O painel mostra o tamanho total do arquivo.
- R3. O painel DEVE ter o campo "Seu nome", que aparece para quem recebe. Na primeira vez vem preenchido
  com o nome da conta conectada, se houver; a pessoa pode trocar, e o app lembra o que ela escreveu.
- R4. O painel DEVE dizer, em texto fixo: "Quem tiver este arquivo consegue ler a reunião. Envie só para
  quem deve ver."
- R5. QUANDO a pessoa confirma, O SISTEMA DEVE gerar um arquivo único chamado
  `<título da reunião>.lapreuniao` e oferecer duas saídas: "Enviar…", que abre o menu de compartilhamento
  do macOS com o arquivo (AirDrop, Mail, Mensagens e os apps instalados que aceitam arquivo, como o
  WhatsApp), e "Salvar como…", que grava onde a pessoa escolher e mostra o arquivo no Finder.
- R6. SE nenhum item estiver marcado, O SISTEMA DEVE manter os botões desabilitados.
- R7. O arquivo DEVE levar: título, data, duração, nomes dos participantes, o nome de quem compartilhou, a
  data do compartilhamento, a versão do app e os itens marcados.
- R8. O arquivo NÃO DEVE levar: caminho de pasta deste Mac; identificador de conta; o evento de calendário
  e os emails dos convidados; a pasta em que a reunião está; o vínculo com conversa do WhatsApp; a proposta
  do funil; tarefas do painel Tarefas; conversas do Assistente sobre a reunião; configuração ou segredo de
  qualquer tipo.

### Receber

- R9. QUANDO a pessoa dá dois cliques num arquivo `.lapreuniao`, arrasta o arquivo para a janela do app,
  ou usa "Importar reunião…" na tela Reuniões, O SISTEMA DEVE abrir o app (se estiver fechado) e mostrar
  uma prévia, sem importar nada ainda.
- R10. A prévia DEVE mostrar: título, data e duração da reunião, quem compartilhou e quando, o que vem
  dentro (os mesmos itens do R2, com tamanho) e os botões "Importar" e "Cancelar".
- R11. QUANDO a pessoa confirma, O SISTEMA DEVE criar uma reunião nova no app dela, com identificadores
  novos, fora de qualquer pasta, e abrir essa reunião. A reunião funciona como qualquer outra: dá para
  ler, renomear, mover, anotar, pedir análise e apagar.
- R12. A reunião recebida DEVE ficar marcada: na lista, um selo "Recebida"; no detalhe, a linha "Recebida
  de <nome> em <data>".
- R13. QUANDO o arquivo traz áudio, O SISTEMA DEVE guardar o áudio na pasta de áudio de quem recebe, como
  o de uma reunião gravada ali. SE a pasta de áudio não estiver disponível, a reunião entra sem o áudio e
  a prévia avisa antes ("O áudio não será importado: a pasta de áudio não está disponível").
- R14. QUANDO a pessoa abre um arquivo que já importou, O SISTEMA DEVE avisar "Você já importou esta
  reunião em <data>" e oferecer "Abrir a que já tenho" e "Importar outra cópia".
- R15. QUANDO a pessoa compartilha uma reunião que ela mesma recebeu, o arquivo novo DEVE dizer quem
  compartilhou agora e de quem a reunião veio ("compartilhada por B; recebida de A").

### Segurança e erros

- R16. O SISTEMA DEVE tratar todo arquivo recebido como dado de fora: conferir o tamanho antes de ler
  (teto de 25 MB sem áudio e de 600 MB com áudio), validar cada parte contra o esquema, recusar qualquer
  caminho ou nome de arquivo vindo de dentro do pacote, e nunca executar nem interpretar como página o
  que veio nele. O texto recebido aparece como texto.
- R17. SE o arquivo estiver corrompido, incompleto, adulterado ou não for do app, O SISTEMA DEVE dizer
  "Este arquivo não pôde ser lido" e não importar nada. A importação é tudo ou nada: se falhar no meio,
  não sobra reunião pela metade.
- R18. SE o arquivo foi gerado por uma versão mais nova, com formato que este app não conhece, O SISTEMA
  DEVE dizer "Atualize o app para abrir este arquivo" e não importar nada.
- R19. ENQUANTO o app está bloqueado, O SISTEMA DEVE recusar compartilhar e importar. Um arquivo aberto
  com o app bloqueado fica esperando e a prévia aparece depois do desbloqueio.
- R20. Compartilhar e importar DEVEM depender de um gesto da pessoa. O app nunca gera nem envia arquivo
  sozinho, e nenhum agente pode fazer isso.

## Regras de negócio

- N1. O que chega é uma **cópia** do momento em que o arquivo foi gerado. Nada sincroniza: mudar a
  reunião de um lado não muda a do outro.
- N2. Nada passa por servidor. O arquivo só existe onde a pessoa o gravar ou para onde ela o mandar.
- N3. O arquivo não é cifrado e não tem senha. Quem tiver o arquivo lê. Reenviar não é impedido; o
  arquivo só registra de quem veio (R15).
- N4. Importar não cria nada fora da reunião: nenhuma tarefa no painel Tarefas, nenhum evento, nenhum
  vínculo com WhatsApp, funil ou Drive.
- N5. Importar não chama o Claude e não gasta nada. O conteúdo recebido só vai ao Claude se a pessoa
  pedir algo sobre aquela reunião depois, como em qualquer reunião.
- N6. Compartilhar não muda a reunião de origem.
- N7. Quem recebe precisa do app na versão 0.35.0 ou mais nova.

## Telas de impacto no usuário

1. **Detalhe da reunião**: ação "Compartilhar" no cabeçalho e o painel de escolha (itens, tamanhos, "Seu
   nome", o aviso, "Enviar…" e "Salvar como…").
2. **Prévia da reunião recebida**: tela nova, com os dados do arquivo e "Importar" / "Cancelar"; variações
   para arquivo já importado, sem pasta de áudio, arquivo ilegível e arquivo de versão mais nova.
3. **Reuniões (lista)**: selo "Recebida" nas reuniões importadas e a ação "Importar reunião…".
4. **Detalhe de uma reunião recebida**: a linha "Recebida de <nome> em <data>".
5. **Finder**: os arquivos `.lapreuniao` aparecem com o tipo "Reunião do LAP Reuniões" e abrem no app.

Há telas novas e mudadas, então o desenho (mockup) dessas telas vem antes dos contratos de interface e
precisa do ok do Andrew. Depois da implementação dá para gerar a apresentação de entrega com prints
reais; pergunto antes de gerar.

## Fora de escopo

1. Link externo para abrir a reunião (etapa seguinte, com o conteúdo cifrado e guardado fora do Mac).
2. Página na web para quem não tem o app.
3. Sincronizar a reunião entre as duas pessoas depois do envio.
4. Senha ou cifra no arquivo.
5. Enviar documento pelo WhatsApp de dentro do app (hoje só saem imagem e vídeo); nesta versão o envio
   pelo WhatsApp é pelo menu de compartilhamento do macOS ou arrastando o arquivo.
6. Anexar o arquivo direto no email do app (o Mail do macOS e outros apps de email aparecem no menu de
   compartilhamento).
7. Compartilhar várias reuniões, uma pasta ou um board de uma vez.
8. Juntar o arquivo a uma reunião que já existe (a importação sempre cria outra).
9. Levar as tarefas do painel Tarefas, a proposta do funil ou as conversas do Assistente.
10. Assinar e notarizar o app com conta de desenvolvedor da Apple. O app de quem recebe já está instalado;
    esta spec só registra o tipo de arquivo no pacote que existe hoje.
11. Windows e Linux.

## Verificação end-to-end

No mesmo Mac, com dois perfis de dados separados (A e B), ou em dois Macs:

1. Em A, abrir uma reunião com resumo, anotações, transcrição, análise e áudio. "Compartilhar" mostra os
   cinco itens com tamanho, o Áudio desmarcado, e "Seu nome" preenchido.
2. "Salvar como…" grava `<título>.lapreuniao` e mostra no Finder. O arquivo tem menos de 25 MB.
3. Abrir o arquivo num editor de texto ou descompactador: não há caminho de pasta de A, email de
   convidado, identificador de conta nem nada do funil, do WhatsApp ou do painel Tarefas.
4. Em B, com o app fechado, dois cliques no arquivo: o app abre na prévia, com o título, a data, "Enviado
   por <nome> em <data>" e os itens. Nada entrou na lista ainda.
5. "Importar": a reunião aparece na lista com o selo "Recebida", abre no detalhe com "Recebida de <nome>
   em <data>", e resumo, decisões, tarefas, anotações, transcrição e análise conferem com os de A. O
   painel Tarefas de B não ganhou nenhuma tarefa.
6. Dois cliques no mesmo arquivo de novo: "Você já importou esta reunião em <data>", com as duas opções.
7. Em A, compartilhar de novo com o Áudio marcado; em B, importar: o áudio toca na reunião recebida.
8. Abrir em B um arquivo truncado e um arquivo com a extensão trocada: "Este arquivo não pôde ser lido",
   nada importado, lista igual.
9. Bloquear B e dar dois cliques no arquivo: a prévia só aparece depois de desbloquear.
10. Renomear a reunião em B: a de A não muda.
11. "Enviar…" em A abre o menu de compartilhamento do macOS com o arquivo.
