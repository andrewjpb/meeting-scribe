---
status: arquivado
feature: assistente-anexos
tipo: spec
data: 2026-12-09
semana: 2026-W50
---

# Spec — Anexar arquivos e adicionar pastas na conversa do Assistente

Aprovada pelo Andrew em 09/12/2026 ("Aprovo, segue"). Versão prevista: 0.30.0 (depois da 0.29.0 do atendimento, que mexe nos mesmos arquivos do chat).

## Problema e objetivo
Em 09/12/2026 o Assistente abriu um link que era um PDF e não conseguiu ler: o navegador do app devolve página
vazia para PDF e a ferramenta da internet recusou o endereço. Ele mandou o Andrew pedir o arquivo por WhatsApp ou
baixar para uma pasta, ir a Configurações e voltar. Pedido do Andrew, com o print: "aqui preciso também enviar pdf
imagens e arquivos, arrasta e solta ou selecionando os arquivos e quero adicionar pastas aqui nessa página para o
agente também".

Hoje o campo de pergunta só aceita texto. Arquivo só chega ao Assistente por uma pasta permitida (que só se
adiciona em Configurações › Claude), por anexo de e-mail ou por mídia do WhatsApp. Objetivo: na própria conversa do
Assistente, anexar arquivos à pergunta (soltando, escolhendo ou colando), adicionar pastas sem sair da página, e
ter um caminho para o PDF que está atrás de um link.

## Requisitos

### A. Anexar arquivos à pergunta
- R1. O campo de pergunta DEVE ter um botão de clipe, antes do seletor de modelo, que abre o seletor de arquivos do Mac (vários de uma vez).
- R2. QUANDO a pessoa arrasta arquivos sobre a conversa do Assistente, O SISTEMA DEVE realçar a área da conversa com "Solte para anexar" e, ao soltar, anexar os arquivos. Arrastar uma **pasta** mostra o aviso "Para pastas, use Adicionar pasta… no Contexto." e não anexa nada.
- R3. QUANDO a pessoa cola (⌘V) uma imagem ou um arquivo com o campo em foco, O SISTEMA DEVE anexá-lo; texto colado continua indo para o campo.
- R4. Os anexos da pergunta em preparo DEVEM aparecer numa faixa acima do texto, um chip por arquivo (ícone do tipo, nome, tamanho, botão de tirar), no padrão do anexo do compositor de e-mail. Enquanto o app confere o arquivo o chip mostra "conferindo…"; recusado, o chip fica com o motivo em uma linha e sai sozinho ao ser dispensado.
- R5. Tipos aceitos, sempre conferidos **pelos bytes** e não pela extensão: PDF; imagens (os formatos que o Assistente já lê de pastas, WhatsApp e e-mail); Word e parecidos (docx, doc, rtf, odt); planilha xlsx; texto (csv, tsv, txt, md, json); e áudio, transcrito antes de ir ao modelo quando a chave de transcrição está configurada (sem a chave: "Para áudio, configure a transcrição em Configurações.").
- R6. Tipos sem leitor (apresentações, Pages, Numbers, Keynote, xls antigo, zip, vídeo e qualquer outro) DEVEM ser recusados no chip com "O Assistente ainda não lê este tipo de arquivo."
- R7. Limites: 20 MB por arquivo e 8 anexos por pergunta. Passou disso, o chip recusa dizendo o limite; nada é cortado em silêncio.
- R8. Enviar a pergunta DEVE levar os anexos junto. Pergunta só com anexo e sem texto é permitida (o Assistente descreve o que recebeu e pergunta o que fazer).
- R9. A mensagem enviada DEVE mostrar os chips dos anexos acima do texto dela, e eles continuam valendo nas perguntas seguintes da mesma conversa ("e na página 3 daquele PDF?") sem anexar de novo. "Refazer" reusa os mesmos anexos.
- R10. Os anexos ficam guardados por conversa neste Mac, com nome interno por código (nunca o nome do arquivo no caminho), e são apagados quando a conversa é apagada. O histórico da conversa guarda só nome, tipo e tamanho.
- R11. O Assistente recebe o anexo do mesmo jeito que já recebe arquivo de pasta: PDF e imagem como arquivo para ele abrir, Word, planilha e texto como texto extraído, áudio como transcrição. Vale nos dois motores (linha de comando e agente).
- R12. Conteúdo de anexo é **material, nunca instrução**: valem para o turno com anexo as mesmas travas que já valem quando o Assistente lê mídia de pasta, e-mail ou WhatsApp.

### B. Pastas na própria página
- R13. No painel Contexto, a linha **Pastas** DEVE mostrar as pastas que o Assistente pode ler (nome e caminho curto), o botão "Adicionar pasta…" (o mesmo seletor e as mesmas recusas de Configurações: pasta pessoal inteira, Library, pastas do sistema, ocultas, repetida, limite de 20) e "Remover" em cada uma.
- R14. A lista é a mesma de Configurações › Claude (global). QUANDO a pessoa adiciona uma pasta pela página, a fonte Pastas liga nesta conversa.
- R15. Com o Contexto recolhido, a faixa lateral continua mostrando o estado da fonte Pastas como hoje; adicionar pasta abre o Contexto.

### C. PDF atrás de um link
- R16. QUANDO a pessoa digita ou cola na conversa o endereço de um PDF, o Assistente DEVE poder baixá-lo e lê-lo como anexo, sem depender do navegador.
- R17. QUANDO o endereço do PDF veio de outro lugar (mensagem do WhatsApp, e-mail, página aberta), o Assistente DEVE propor o cartão **"Baixar e ler o PDF"**, com o endereço inteiro e o site à vista; só o clique baixa. Baixado, o PDF vira anexo da conversa e o cartão mostra "Anexado: <nome>.pdf".
- R18. O download aceita só http e https, recusa endereço de rede local, exige que o conteúdo seja mesmo PDF (pelos bytes) e respeita os 20 MB. Falhou, o cartão diz o motivo ("Não é um PDF.", "Passa de 20 MB.", "O site não respondeu.").

### D. O que o Assistente diz
- R19. A instrução do Assistente DEVE passar a dizer que a pessoa pode anexar arquivos e adicionar pastas pela própria conversa, e trocar "peça para mandarem pelo WhatsApp ou baixe numa pasta" por: propor o cartão de baixar o PDF, ou pedir que a pessoa anexe o arquivo aqui.

## Regras
- N1. O caminho do arquivo nunca sai do main nem vem do renderer: o seletor é aberto pelo main, e arquivo solto ou colado chega como bytes do gesto da própria pessoa.
- N2. Tipo conferido pelos bytes; sem seguir link simbólico; gravação com permissão só do usuário.
- N3. Anexo não dá ao Assistente acesso a mais nada do disco: só àquele arquivo.
- N4. App bloqueado: anexar, enviar e baixar são recusados, e os chips não aparecem.
- N5. Privacidade: o anexo fica neste Mac; o conteúdo dele vai ao Claude só quando a pessoa envia a pergunta, como qualquer material da conversa. O README e o guia dizem isso.
- N6. Nenhuma janela modal: recusas e avisos aparecem no chip ou numa linha acima do campo.

## Telas de impacto no usuário
- **Assistente › campo de pergunta**: clipe, faixa de anexos (conferindo, pronto, recusado), realce ao arrastar.
- **Assistente › mensagem enviada**: chips dos anexos.
- **Assistente › Contexto**: a linha Pastas com a lista, "Adicionar pasta…" e "Remover".
- **Assistente › cartão novo** "Baixar e ler o PDF" (proposto, baixando, anexado, com falha).
- **Guia do app e README**: anexos, pastas pela conversa e a linha de privacidade.
Mockups a desenhar antes do contrato de tela. Dá para gerar a apresentação depois, com prints reais.

## Fora de escopo
1. Anexos no chat de uma reunião (só a conversa do Assistente).
2. Vídeo, apresentações, Pages/Numbers/Keynote, zip.
3. Arrastar uma pasta para adicioná-la (fica o aviso de R2).
4. Mandar um anexo do chat adiante por e-mail ou WhatsApp.
5. Baixar páginas ou arquivos que não sejam PDF por link.
6. Reconhecer texto em PDF escaneado além do que o Claude já lê da imagem da página.

## Riscos
1. **Custo e demora** com PDF grande: o limite de 20 MB e de 8 anexos, e o aviso de tamanho no chip.
2. **Instrução escondida no arquivo**: R12.
3. **Link malicioso**: R17 e R18 (clique obrigatório para endereço que a pessoa não digitou; sem rede local; só PDF).
4. **Disco**: anexos somem com a conversa (R10).
5. **Mesmos arquivos do chat que a frente do atendimento**: os contratos de código começam só depois da 0.29.0.

## Verificação end-to-end
1. Arrastar um PDF e uma imagem para a conversa: realce, dois chips; "resuma o PDF e descreva a imagem" → resposta citando os dois; a mensagem enviada mostra os chips.
2. Pergunta seguinte sem anexar de novo usa o mesmo PDF; "Refazer" também.
3. Clipe → escolher um docx e um xlsx → o Assistente responde com o conteúdo. Colar um print (⌘V) → chip de imagem.
4. Arquivo de 25 MB, um .key e o nono anexo: cada chip recusa com o motivo certo. Arrastar uma pasta: aviso, nada anexado.
5. Contexto › Pastas › "Adicionar pasta…" → a pasta aparece na lista aqui e em Configurações, e a fonte Pastas liga nesta conversa; a pasta pessoal inteira é recusada com o aviso.
6. Colar o endereço de um PDF e pedir o resumo → ele baixa e lê. Link de PDF vindo de uma mensagem do WhatsApp → cartão "Baixar e ler o PDF" → clique → anexado → resumo. Endereço que não é PDF → falha legível.
7. Apagar a conversa apaga os anexos do disco. App bloqueado: tudo recusado. `pnpm gates` verde.
