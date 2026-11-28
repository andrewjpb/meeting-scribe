# LAP Reuniões 0.26.3

Correção do WhatsApp: o QR de conexão volta a aparecer ao clicar em Conectar.

## O que mudou
- Quando o WhatsApp desvincula o aparelho, a ponte do app só gerava o QR nos primeiros minutos; depois disso a tela ficava com o código vencido ou em branco até reiniciar a ponte. Agora, ao clicar em Conectar com o código ausente ou vencido, a ponte recria a conexão e mostra um QR novo em poucos segundos (no máximo um reinício a cada 30 segundos, e nunca enquanto um QR acabou de ser lido).
- O fim do registro de erro da ponte passa a ser gravado em `bridge.log`, na pasta de dados do app, com números longos mascarados e tamanho limitado, para facilitar o próximo diagnóstico.

## Nada muda na tela
Configurações › WhatsApp continua igual; a diferença é que o QR aparece a qualquer momento.
