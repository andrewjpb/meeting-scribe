---
feature: whatsapp-arquivos
versao: 0.27.0
data: 2026-11-29
semana: 2026-W48
---

# Notas da versão: arquivos e documentos do WhatsApp (destaques para o release)

Agora dá para trazer para o Mac os arquivos que chegam pelo WhatsApp, sem sair do app.

- **Abrir e salvar documentos.** O documento da conversa (PDF, Word, planilha, zip…) deixou de ser só um nome: o balão mostra "Abrir", que abre no app padrão do Mac, e "Salvar…", que pergunta onde gravar e sugere a pasta Downloads. Imagem, vídeo e áudio ganham os mesmos botões depois de baixados, e a figurinha agora também baixa e aparece no balão.
- **Mostrar no Finder.** Depois de salvo, o balão mostra "Salvo em ~/Downloads" e "Mostrar no Finder", que seleciona o arquivo no Finder. O estado continua ao fechar e reabrir a conversa.
- **Pelo Assistente.** Peça "abre o PDF que o Bruno mandou" e o Assistente propõe o cartão "Arquivo do WhatsApp", com Abrir e Salvar…. No "Responder por email", o anexo pode vir de uma conversa do WhatsApp: a linha mostra "WhatsApp · conversa" e o nome do arquivo, e ele vai para o Composer no clique em "Abrir no Composer". Nada é enviado sem o seu clique em "Enviar".
- **Segurança.** O app só abre tipos comuns (PDF, imagem, áudio, vídeo, Office, texto, csv, json e zip); app, instalador, script e página da web podem ser salvos, mas nunca são abertos pelo app. Todo arquivo gravado é marcado como baixado da internet, para o macOS tratar como um download. **Atenção:** abrir um arquivo pelo app é como abrir um download do navegador; arquivos zip e documentos do Office podem conter conteúdo malicioso, então abra só o que você espera receber.
- **Privacidade.** Os bytes vêm sempre do serviço do WhatsApp neste Mac, só no seu clique; as cópias de "Abrir" ficam na pasta do app (só o seu usuário lê) e somem ao sair da conta do WhatsApp ou remover o serviço. Nenhum nome de arquivo ou de conversa vai para o log.
