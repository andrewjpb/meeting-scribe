---
feature: whatsapp-cliente-desatualizado
versao: 0.35.1
data: 2026-12-31
semana: 2026-W53
---

# Notas da versão: o QR do WhatsApp volta a aparecer

O QR tinha sumido porque o WhatsApp passou a recusar a versão antiga que o app usava para se conectar. A tela ficava em branco, sem explicar.

## O que fazer

1. Ligue o WhatsApp em Configurações › Contas › WhatsApp. O app atualiza os componentes sozinho, uma vez: precisa de internet e leva alguns minutos. A tela mostra "Atualizando os componentes do WhatsApp…".
2. Clique em "Parear" e leia o QR de novo com o celular.

As conversas guardadas neste Mac ficam.

## O que você vai ver

- Se a atualização falhar ou o QR não chegar, a tela diz isso e mostra "Tentar de novo".
- Enquanto o QR não chega, aparece "Gerando o QR…".
- Se o pedido de código pelo número falhar, o aviso aparece abaixo do campo.
- Se o WhatsApp recusar o app: "O WhatsApp recusou esta versão do app. Atualize o LAP Reuniões para parear de novo." Quem já está pareado lê "conectar de novo" no lugar de "parear de novo". O botão "Abrir Atualizações" leva ao lugar certo.

## Limites conhecidos

- O WhatsApp agora precisa do Python 3.12 ou mais novo. Para instalar, rode `brew install python` no Terminal.
- O recurso é só para Mac com Apple Silicon (M1 ou mais novo).
- O WhatsApp pode voltar a recusar o app no futuro. Nesse caso, a tela avisa e o caminho é atualizar o app.
- Sem conexão, uma mídia que já expirou no WhatsApp aparece como indisponível.
