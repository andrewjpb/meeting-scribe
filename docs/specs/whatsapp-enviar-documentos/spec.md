---
feature: whatsapp-enviar-documentos
titulo: Enviar PDF, Word, planilha e outros documentos pelo WhatsApp do app, arrastando, colando ou pelo clipe
status: aprovada
aprovada_em: 2026-12-16
versao_alvo: 0.36.0
data: 2026-12-16
semana: 2026-W51
depende_de: assistente-edita-atendimento (0.35.0, em implementação) pela fila de versões
passa_a_frente_de: reuniao-compartilhar-arquivo (passa a 0.37.0)
---

# Spec — Enviar PDF, Word, planilha e outros documentos pelo WhatsApp do app

## Problema e objetivo

Pedido do Andrew em 16/12/2026: "eu preciso que o chat aceite pdf e arquivos que o whats já aceita, quero enviar um
pdf e não consigo, quero colocar do que está na minha área de transferência ou arrastar, seja planilha ou documento
word preciso poder enviar e baixar".

Hoje a conversa do WhatsApp no app só envia imagem e vídeo. Um PDF solto na conversa mostra "Só dá para anexar imagem
(JPG, PNG, WebP ou GIF) ou vídeo (MP4 ou MOV)."; o clipe nem lista PDF; colar com ⌘V não faz nada. Receber e baixar
documento já funciona desde a 0.27.0 (Abrir, Salvar…, Mostrar no Finder).

Objetivo: enviar os documentos de trabalho comuns (PDF, Word, Excel, PowerPoint, OpenDocument, CSV, texto, RTF, ZIP)
pelos três caminhos — clipe, arrastar e colar —, com prévia antes de enviar e legenda opcional, e fechar as lacunas de
baixar que ainda existem.

## Como é hoje (levantamento de 16/12/2026, main `7a9cec6`)

- Envio: `scribe:whatsapp-send-media` (tela `WhatsAppScreen.tsx` → preload com gesto e token de clique → main
  `whatsapp.sendMedia` → cliente HTTP → ponte Python `POST /chats/:id/send-media` → neonize/whatsmeow). O arquivo vai
  em bytes (nunca caminho), validado por magic bytes (`shared/whatsapp-attach.ts`: JPEG, PNG, WebP, GIF, MP4, MOV;
  16 MB imagem, 64 MB vídeo). O documento é recusado em cinco camadas (tela, diálogo do clipe, leitura do arquivo,
  esquema do main, ponte).
- A biblioteca da ponte (neonize 0.10.0) já tem `build_document_message`/`send_document` (com nome, mimetype e
  legenda); a ponte não usa.
- Colar com ⌘V: não existe na conversa.
- Baixar: documento até 64 MB baixa; o "Abrir" vale para a lista fechada `WHATSAPP_OPENABLE_EXTENSIONS` (pdf, doc,
  docx, xls, xlsx, csv, ppt, pptx, odt, ods, odp, rtf, txt, md, json, zip). Documento que chega SEM extensão no nome só
  ganha extensão se for PDF; Word ou planilha sem extensão fica sem "Abrir".
- O documento que eu envio volta como eco e pausa o agente de atendimento como uma imagem hoje (`pauseOnMyReplyMinutes`).

## Requisitos

### Enviar

- R1. QUANDO a pessoa anexa um arquivo na conversa (clipe, arrastar ou colar), O SISTEMA DEVE aceitar, além de imagem e
  vídeo, os documentos: PDF; Word (doc, docx); Excel (xls, xlsx); CSV; PowerPoint (ppt, pptx); OpenDocument (odt, ods,
  odp); RTF; texto (txt, md); JSON; ZIP.
- R2. O clipe passa a se chamar "Anexar arquivo" e o diálogo lista imagens, vídeos e os documentos do R1.
- R3. Arrastar um arquivo para a conversa continua mostrando "Solte para anexar" e passa a aceitar os documentos do R1.
- R4. QUANDO a pessoa aperta ⌘V com o foco na conversa (no campo de mensagem ou na lista), O SISTEMA DEVE anexar o que
  estiver na área de transferência: um arquivo copiado no Finder, ou uma imagem copiada (por exemplo, um print). Texto
  copiado continua sendo colado como texto no campo, como hoje.
- R5. Antes de enviar, a prévia do documento mostra: ícone do tipo, nome do arquivo, tamanho e o tipo por extenso
  ("PDF", "Planilha do Excel", "Documento do Word"…), a frase "O texto abaixo vai como legenda. Esc descarta." e o botão
  de enviar. Imagem e vídeo continuam com a miniatura de hoje.
- R6. O documento chega no WhatsApp de quem recebe como documento, com o nome original do arquivo e a legenda, se houver.
- R7. Na conversa, o documento enviado aparece como os documentos recebidos (ícone, nome, tamanho, Abrir, Salvar…,
  Mostrar no Finder).
- R8. Um arquivo por vez. Soltar ou colar mais de um arquivo anexa o primeiro e avisa: "Um arquivo por vez: anexei
  <nome>."
- R9. Limite de 64 MB por documento. Acima disso: "Arquivo grande demais: o limite é 64 MB." e nada é enviado.
- R10. Arquivo fora do R1 (por exemplo .app, .dmg, .pkg, .sh, .command, .py, .js, .html, .svg, .exe): "Esse tipo de
  arquivo não dá para enviar por aqui." e nada é enviado.
- R11. O conteúdo tem de bater com a extensão: PDF começa como PDF; docx/xlsx/pptx/odt/ods/odp são pacotes do Office ou
  do OpenDocument de verdade (não qualquer zip renomeado); doc/xls/ppt são arquivos do Office antigo; csv/txt/md/json são
  texto; rtf é RTF. Não bate: "O arquivo não é o que o nome diz." e nada é enviado.

### Baixar

- R12. Documento recebido sem extensão no nome ganha a extensão pelo tipo informado pelo WhatsApp para todos os tipos do
  R1 (hoje só PDF), e então tem "Abrir" quando o tipo estiver na lista fechada.
- R13. Baixar, Abrir, Salvar… e Mostrar no Finder continuam como na 0.27.0 para tudo o que chega, inclusive para o que eu
  envio (R7).

### Segurança e comportamento

- R14. O envio continua exigindo o gesto da pessoa (clique ou Enter no botão de enviar) e o token de clique de hoje;
  nada é enviado só por arrastar ou colar.
- R15. Com o app bloqueado, anexar e enviar são recusados como hoje.
- R16. O app nunca lê um arquivo do disco que a pessoa não escolheu, arrastou ou colou naquele momento.
- R17. O documento que eu envio pausa o agente de atendimento como uma imagem que eu envio hoje (nada muda no
  atendimento).

## Regras de negócio

- N1. A lista de tipos aceitos para envio (R1) é fechada e igual à do "Abrir" (`WHATSAPP_OPENABLE_EXTENSIONS`); entrar um
  tipo novo exige mudar as duas.
- N2. O arquivo sai do Mac só para o WhatsApp, como as imagens hoje. Nada é guardado fora da pasta de dados do app.
- N3. O nome do arquivo vai como está, sem o caminho e sem caracteres de controle.

## Telas de impacto no usuário

1. **Conversa do WhatsApp — compositor**: clipe "Anexar arquivo"; prévia do documento (ícone, nome, tamanho, tipo,
   legenda); mensagens de erro de R8–R11.
2. **Conversa do WhatsApp — área de soltar**: igual, aceitando documentos.
3. **Conversa do WhatsApp — balão do documento enviado**: igual ao do recebido, do lado de quem envia.

Há telas mudadas: o desenho (mockup) vem antes dos contratos de interface e precisa do ok do Andrew.

## Fora de escopo

1. Enviar vários arquivos de uma vez (álbum ou lista).
2. Enviar documento pelo Assistente (cartão `whatsapp-resposta` continua só texto).
3. Documento acima de 64 MB (o WhatsApp aceita mais; exigiria mudar o caminho inteiro para não carregar tudo na memória).
4. Áudio como arquivo (mp3, m4a) e figurinhas.
5. Grupos que hoje o app não deixa responder continuam iguais.
6. Prévia do conteúdo do documento (primeira página do PDF) na conversa.

## Verificação end-to-end

Com o WhatsApp do app conectado e uma conversa de teste:
1. Clipe "Anexar arquivo" → escolher um PDF → a prévia mostra ícone, nome, tamanho e "PDF" → escrever uma legenda →
   enviar. No celular, chega um documento com o nome original e a legenda. Na conversa do app, o balão do enviado tem
   Abrir, Salvar… e Mostrar no Finder.
2. Arrastar um .docx e um .xlsx (um de cada vez) → enviam como documento.
3. No Finder, copiar um PDF (⌘C) → na conversa, ⌘V → aparece a prévia → enviar. Copiar um print (⌘⇧4 com Control) →
   ⌘V → prévia de imagem → enviar. Copiar texto → ⌘V cola o texto no campo.
4. Soltar dois arquivos → anexa o primeiro e avisa "Um arquivo por vez…".
5. Soltar um .app zipado renomeado para .docx → "O arquivo não é o que o nome diz.". Soltar um .sh → "Esse tipo de
   arquivo não dá para enviar por aqui.". Soltar um PDF de 70 MB → "Arquivo grande demais…".
6. Receber no app um .xlsx enviado do celular sem extensão no nome → ganha .xlsx e tem "Abrir".
7. Com o app bloqueado, arrastar, colar e o clipe não fazem nada.
8. Numa conversa com agente de atendimento em "Responder sozinho", enviar um PDF → o agente pausa como pausaria com uma
   imagem.
