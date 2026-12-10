---
feature: passagem-e-volta-de-versao
versao: 0.33.0
data: 2026-12-10
semana: 2026-W50
---

# Notas da versão: a conversa acompanha o agente, e voltar de versão não custa mais os seus agentes

Duas correções que evitam confusão no atendimento do WhatsApp e perda de agentes quando alguém instala uma versão mais
antiga por cima.

- **"Passou para você" acompanha o agente.** Quando o agente passa uma conversa para você, ela fica em "Passou para você"
  até você responder. Agora isso também acaba quando o agente sai da conversa: excluir o agente, desligar o atendimento
  da conversa ou trocar o agente encerra a passagem, e o agente que entra começa sem ela. Antes, o agente novo já
  aparecia em "Passou para você" no selo e no cartão sem ter passado nada.
- **O agente novo da conversa se apresenta.** Trocando o agente de uma conversa com "Apresenta-se como assistente"
  ligado, a primeira resposta do dia do agente novo começa com a apresentação, mesmo que o anterior já tenha respondido
  hoje. A proposta que o agente anterior tinha deixado no Rascunho some na troca.
- **Desligar tira a pausa.** Desligar o atendimento de uma conversa, ou excluir o agente dela, tira também o "Pausado até
  HH:MM". Ligando de novo, o agente começa sem pausa. Trocar o agente com o atendimento ligado mantém a pausa que já
  estava.
- **O cartão do agente conta só o que é dele.** Na aba Atendimento, "Passou para você" e o motivo mostrado são só das
  conversas ligadas àquele agente.
- **Voltar de versão.** Se você instalar uma versão anterior por cima desta, os agentes e o atendimento do WhatsApp que ela deixar de fora voltam quando você atualizar de novo para a 0.33.0 ou mais nova: as conversas do atendimento voltam desligadas, e um aviso nas abas Agentes e Atendimento diz quanto voltou. Quem voltou de versão antes da 0.33.0 não recupera os agentes das Automações que sumiram.
- **O aviso da recuperação.** Ele aparece acima da lista, nas abas Agentes e Atendimento, com quantos agentes e quantas
  conversas voltaram, por exemplo: "Recuperamos 3 agentes e 2 conversas do atendimento que uma versão anterior do app
  tinha deixado de fora. As conversas voltaram desligadas: ligue as que quiser." O X fecha o aviso nas duas abas, e ele
  só volta se outra coisa for recuperada. As conversas recuperadas não respondem sozinhas: ligue cada uma na tela do
  WhatsApp, conferindo o agente e o modo. Depois da recuperação, confira na aba Agendamentos das Automações se os agendamentos desses agentes continuam lá.
- **O atendimento que já tinha sumido também volta.** Se você já tinha voltado para a 0.31.0 e o atendimento do WhatsApp
  sumiu, ele volta na primeira abertura desta versão, com as conversas desligadas.
- **Daqui em diante, um campo novo não apaga nada.** Esta versão aceita os arquivos de agentes, do atendimento e das
  conversas do Assistente gravados por uma versão mais nova, mesmo com informação que ela não conhece, e mantém essa
  informação nos itens que você não editar.

## Limites da recuperação

- Os agentes das Automações de quem voltou de versão antes da 0.33.0: a versão antiga reescreveu o arquivo e não sobrou
  cópia.
- Enquanto você estiver na versão anterior, os agentes novos continuam fora da lista dela. Eles voltam ao atualizar.
- Um agente sem personagem que você apagar na versão anterior não volta. Se você apagar lá todos os agentes com personagem, eles voltam na atualização, porque o app não tem como distinguir isso de uma perda: é só excluir de novo.
- Um agente recuperado pode ter o mesmo nome de um que você criou na versão anterior. Os dois aparecem, e para salvar um
  deles o app pede outro nome. A recuperação também não olha o limite de agentes: se voltarem muitos, a lista pode
  passar do limite, e só dá para criar outro depois de apagar alguns.
- Se o app não conseguir gravar a cópia de segurança dos agentes (por exemplo, com o disco cheio), um agente apagado
  depois disso pode voltar na abertura seguinte. É só apagar de novo.
