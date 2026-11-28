# Spec — whatsapp-qr-renovacao (0.26.3)

status: arquivado
arquivado_em: 2026-11-28
versao: 0.26.3 · commit do contrato 179: bc831d7

Feature: o QR de conexão do WhatsApp volta a aparecer quando o usuário clica em Conectar, mesmo minutos depois de a ponte ter subido.
Data: 2026-11-28 · Base: `22c488a` (main, 0.26.2) · Contrato: 179 · Origem: relato do Andrew às 19:00 ("não estou conseguindo mais gerar QR code") e diagnóstico da sessão coordenadora.

## Problema e objetivo
Quando o WhatsApp desvincula o aparelho (sair pelo celular, expiração), a ponte sobe sem conta e o whatsmeow emite um QR de 60 s e mais alguns de 20 s; depois desiste e fecha a conexão **sem avisar o lado Python**. `Bridge.qr` fica com um código vencido (ou `None` se chegar Disconnected) e a tela mostra QR inválido ou o quadro cinza para sempre. O botão Conectar (`/pair` sem telefone) só lê o estado: nada gera código novo até a ponte reiniciar. Objetivo: Conectar sempre leva a um QR válido em poucos segundos, e a ponte deixa rastro de erro em arquivo para o próximo diagnóstico.

## Requisitos
- R1. QUANDO `/pair` é chamado sem telefone, a ponte não está `connected`, nenhuma leitura de QR está em andamento (R7) e o QR está ausente ou vencido, O SISTEMA DEVE recriar o cliente do WhatsApp (ou reiniciar a ponte) de modo que um QR novo seja publicado em até 10 s. Vencido = o primeiro código da sessão com mais de 65 s (o whatsmeow o mantém por 60 s) ou um código seguinte com mais de 25 s (válidos por 20 s).
- R2. O reinício de R1 DEVE acontecer no máximo uma vez a cada 30 s, porque a tela consulta `/pair` a cada 3 s.
- R3. QUANDO o QR é publicado (`on_qr`), O SISTEMA DEVE registrar o instante de emissão (relógio monotônico) para R1.
- R4. O pareamento por número (`/pair?phone=`) DEVE continuar funcionando e, se o socket estiver fechado, DEVE passar pelo mesmo reinício antes de pedir o código.
- R5. QUANDO o processo da ponte sai (por erro ou por Desligar), O SISTEMA DEVE gravar o fim do stderr (até 4000 caracteres) em `userData/whatsapp/bridge.log`, com data e código de saída, mantendo o arquivo em até 200 KB (corta o início). Hoje isso fica só em memória.
- R7. QUANDO o WhatsApp avisa que um QR foi lido (`PairStatusEv` sem erro, ou evento equivalente), O SISTEMA DEVE marcar o pareamento em andamento e não reiniciar o cliente por 90 s a partir daí, até conectar ou receber erro de pareamento.
- R8. O que vai para `bridge.log` DEVE ter sequências de 8 ou mais dígitos mascaradas (ex.: `5511…`→`…`) antes de gravar, e o nível de log do neonize DEVE ser WARNING, porque o whatsmeow imprime JIDs (números) em INFO.
- R6. O backend falso (`backend_fake.py`, usado por smoke e pytest) DEVE implementar o mesmo reinício, emitindo um QR novo, para que R1 e R2 sejam testáveis.

## Regras de negócio
- N1. O reinício nunca apaga a sessão nem o banco de mensagens: é só o cliente de rede que é recriado.
- N2. Com a ponte `connected`, `/pair` não reinicia nada.
- N3. Nenhum segredo (token, QR, telefone) vai para `bridge.log`.

## Telas de impacto no usuário
Nenhuma tela nova nem alterada. A diferença visível é que o QR em Configurações › WhatsApp aparece ao clicar em Conectar a qualquer momento, e não só no primeiro minuto depois de ligar a ponte.

## Fora de escopo
1. Reconectar sozinho uma conta que caiu (isso a ponte já tenta pelo whatsmeow).
2. Mostrar o `bridge.log` dentro do app.
3. Mudança no fluxo de aceite de risco do pareamento.
4. Qualquer mudança na frente `whatsapp-arquivos` (contratos 174–178), que entra depois desta versão.

## Verificação end-to-end
1. Ponte ligada há mais de 3 minutos sem conta (sessão sem aparelho). Em Configurações › WhatsApp, clicar Conectar: em até 10 s aparece um QR; lendo-o no celular, a conta conecta.
2. Clicar Conectar repetidamente: a ponte não reinicia mais que uma vez a cada 30 s (log da ponte).
3. Desligar a ponte: `userData/whatsapp/bridge.log` ganha uma entrada datada com o código de saída e o fim do stderr.
4. `pnpm gates` verde na raiz do repo (pytest da ponte cobrindo R1, R2 e R6; smoke sem regressão nos checks do WhatsApp).
