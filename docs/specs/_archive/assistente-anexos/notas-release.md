---
feature: assistente-anexos
inclui: atendimento-retomar
versao: 0.30.0
data: 2026-12-09
semana: 2026-W50
---

# Notas da versão: arquivos e pastas na conversa do Assistente

Agora dá para mandar arquivos ao Assistente na própria conversa, adicionar pastas sem sair dela e pedir que ele leia o PDF que está atrás de um link. No WhatsApp, o atendimento pausado volta com um clique.

- **Anexar arquivos à pergunta.** O clipe, ao lado do seletor de modelo, abre a janela do Mac para escolher um ou vários arquivos. Também dá para arrastar arquivos e soltar sobre a conversa ("Solte para anexar") ou colar com ⌘V um print, uma imagem ou um arquivo copiado no Finder. Cada anexo aparece num chip acima do campo, com o nome e o tamanho, e dá para enviar só o anexo, sem escrever nada.
- **O que ele lê.** PDF, imagem, Word, planilha xlsx, texto (csv, txt, md, json) e áudio, que é transcrito quando a transcrição está configurada. Apresentações, Pages, Numbers, Keynote, zip e vídeo ainda não. São até 20 MB por arquivo e 8 anexos por pergunta; o que não entra é recusado no próprio chip, com o motivo.
- **Os anexos continuam valendo.** Nas perguntas seguintes da mesma conversa ("e na página 3 daquele PDF?") e no "Refazer", sem anexar de novo. A mensagem enviada mostra os anexos acima do texto.
- **Pastas pela conversa.** A linha Pastas do Contexto agora mostra as pastas que o Assistente pode ler, com "Adicionar pasta…" e "Remover". É a mesma lista de Configurações, e adicionar uma pasta por ali já liga a fonte nesta conversa.
- **PDF atrás de um link.** O endereço de um PDF que você escreve ou cola é baixado e lido, com a fonte Internet ligada no Contexto. Quando o link veio de uma mensagem, de um email ou de uma página, o Assistente mostra o cartão "Baixar e ler o PDF", com o endereço inteiro, e só baixa no seu clique. Ele só baixa PDF de verdade, até 20 MB, e nunca da sua rede local.
- **Privacidade.** O anexo fica neste Mac; o conteúdo dele vai ao Claude só quando você envia a pergunta, como qualquer material da conversa. Os anexos somem quando a conversa é apagada, e o Assistente não faz nenhuma ação por causa do que está escrito num anexo.
- **Retomar agora, no atendimento do WhatsApp.** Quando você responde numa conversa atendida e o agente pausa, o aviso "Pausado até … porque você respondeu." ganhou o botão "Retomar agora". O agente volta na hora, a partir da próxima mensagem que chegar, sem enviar nada no clique, e o histórico mostra "Retomado por você".
