---
feature: whatsapp-cliente-desatualizado
titulo: O QR do WhatsApp volta a aparecer, o app atualiza sozinho a biblioteca de quem já instalou e diz o motivo quando o QR não vem
status: aprovada
aprovada_em: 2026-12-31
desenho_aprovado_em: 2026-12-31
versao_alvo: 0.35.1
data: 2026-12-31
semana: 2026-W53
tipo: correcao
passa_a_frente_de: nome-lap-workspace (0.36.0), cuja wave 1 fica nos branches até esta sair
---

# Spec — O QR do WhatsApp volta a aparecer

## Problema e objetivo

Desde algum dia entre 24/12 e 31/12/2026, o WhatsApp recusa a conexão do app com "Client outdated (405)": a biblioteca que o
app usa (neonize 0.10.0) anuncia uma versão do WhatsApp Web que o servidor não aceita mais. A recusa vem antes de qualquer
QR, e a tela de pareamento fica com o quadro em branco, sem prazo e sem mensagem. Quem estava pareado e foi desconectado
(aconteceu em 24/12 na máquina do Andrew) não consegue voltar, e o atendimento automático fica parado.

O objetivo é o pareamento voltar a funcionar para quem já tem o app instalado, sem perder as mensagens guardadas, e a tela
passar a dizer o que está acontecendo. Junto, fecha três defeitos que o diagnóstico achou no mesmo caminho: a queda do
serviço com o aparelho despareado, o processo esquecido quando o app fecha, e o log que só é gravado quando o serviço sai.

## Como é hoje (diagnóstico e ensaio de 31/12/2026, código da tag `v0.35.0`)

Prefixos: **SVC** = `services/whatsapp-bridge`, **M** = `apps/desktop/src/main`, **R** = `apps/desktop/src/renderer/src`,
**S** = `apps/desktop/src/shared`.

- **A recusa.** `neonize==0.10.0` está fixado com hashes em `SVC/requirements.txt`. Ensaio com aparelho novo e anônimo, sem
  parear: a 0.10.0 leva 405 e não recebe QR; a 0.15.0 recebe QR em menos de 1 s, e o nosso backend funciona com ela sem
  mudança de API (49 itens comparados). A causa é só o número de versão anunciado; o servidor parece aceitar versões de até
  uns 100 dias, então a 0.15.0 deve vencer por volta do fim de março de 2027.
- **A tela.** `R/features/settings/WhatsAppSection.tsx:69` desenha um quadro vazio enquanto o QR é nulo, sem prazo. O aviso de
  falha só aparece se o pedido der erro, e aqui a resposta é normal, com o QR nulo. A falha do "Ou conecte pelo número" some
  em silêncio (`:60-63`).
- **O backend não fica sabendo do 405 sem conta pareada.** Os eventos do neonize só chegam ao Python depois que existe conta.
  Dois sinais chegam: o logger `whatsmeow.Client` em erro com "Client outdated", e o callback de estado de login com
  `err-client-outdated`.
- **Atualizar o app não atualiza a biblioteca.** `isInstalled` (`M/whatsapp/install.ts:107`) só olha se o ambiente existe;
  `installed.json` guarda só data e versão do Python. Quem já instalou continuaria na 0.10.0 para sempre.
- **Python.** A 0.15.0 exige Python 3.11.5 ou mais novo; o app aceita 3.10 (`S/whatsapp.ts:35`).
- **Queda com o aparelho despareado.** Com conversas guardadas e sem conta, qualquer leitura de conversas (`GET /chats` →
  `phone_for` → `get_pn_from_lid`, `SVC/backend_neonize.py:605`) derruba o serviço com um pânico do Go que o `try/except` não
  segura. Cinco quedas desde 28/11. A 0.15.0 não corrige: na tela do QR ela cai igual, e duas outras chamadas travam por mais
  de 45 s.
- **Processo esquecido.** Ao sair, o app não espera o serviço encerrar (`M/index.ts:3737`), e não há checagem de serviço
  duplicado. Há um processo de 28/11 ainda vivo na máquina do Andrew.
- **Log.** `bridge.log` só é gravado quando o serviço sai (`M/whatsapp/process.ts:97`), então o motivo fica escondido
  justamente enquanto o problema acontece.
- **Risco de dados.** "Remover" e "Sair da conta" apagam `session/`, onde ficam as mensagens (`messages.db`).

## Requisitos

### Biblioteca

- **R1.** `SVC/requirements.txt` passa a fixar `neonize==0.15.0`, com a árvore inteira regenerada com hashes para Apple
  Silicon. O serviço e os testes dele continuam passando.
- **R2.** O Python mínimo passa a 3.12. QUANDO a máquina só tem Python mais antigo, O SISTEMA DEVE dizer isso com a mensagem
  que já existe para esse caso, com o número novo.

### Quem já tem o app instalado

- **R3.** O app grava, junto com a marca de instalação, a identidade do `requirements.txt` com que o ambiente foi montado.
- **R4.** QUANDO o serviço vai ligar e a identidade gravada não bate com a do `requirements.txt` do app (ou não existe), O
  SISTEMA DEVE refazer só o ambiente da biblioteca, sem tocar em `session/`: monta o ambiente novo ao lado, e só troca pelo
  antigo depois que a instalação terminou bem.
- **R5.** ENQUANTO o ambiente é refeito, a tela mostra "Atualizando os componentes do WhatsApp…", com o mesmo andamento da
  instalação de hoje. Não pede clique: acontece ao ligar.
- **R6.** QUANDO refazer falha (sem internet, por exemplo), O SISTEMA DEVE manter o ambiente antigo, dizer "Não foi possível
  atualizar os componentes do WhatsApp. Verifique a internet e tente de novo." e oferecer "Tentar de novo". Nenhuma mensagem
  guardada se perde. Neste estado a tela não mostra "Ligar" (faria o mesmo que "Tentar de novo") nem "Remover" (que apaga as
  mensagens guardadas e não deve ficar ao lado de um erro).

### A tela dizer o motivo

- **R7.** QUANDO o WhatsApp recusa a versão (405), O SISTEMA DEVE mostrar, no lugar do QR: "O WhatsApp recusou esta versão do
  app. Atualize o LAP Reuniões para parear de novo.", com o botão "Abrir Atualizações" (leva a Configurações › Geral, na
  parte de atualizações) e "Cancelar". O quadro do QR, as instruções do celular e o campo do número ficam escondidos, porque
  não funcionam neste estado. O serviço para de recriar a conexão em ciclo.
- **R8.** QUANDO o QR não chega em 15 s e não há motivo conhecido, O SISTEMA DEVE mostrar "O QR não chegou. Verifique a
  internet e tente de novo.", com "Tentar de novo", dentro do próprio quadro; as instruções e o campo do número continuam.
  Antes dos 15 s, o quadro mostra um esqueleto com a forma de um QR e a legenda "Gerando o QR…". O quadro em branco sem
  prazo deixa de existir.
- **R9.** QUANDO o pedido de código por número falha, O SISTEMA DEVE mostrar, abaixo do campo e mantendo o número digitado,
  "Não foi possível pedir o código. Confira o número e tente de novo."; QUANDO o motivo é a recusa por versão, a tela passa
  para o estado de R7.
- **R10.** O motivo da recusa também vale para quem já está pareado: QUANDO a conexão de uma conta pareada é recusada por
  versão, a tela mostra "O WhatsApp recusou esta versão do app. Atualize o LAP Reuniões para conectar de novo." — "conectar",
  e não "parear", porque a conta não se perdeu — em Configurações (abaixo do estado, sem o botão "Parear") e no aviso da tela
  do WhatsApp, onde "Abrir Contas" vira "Abrir Atualizações".

### Estabilidade do serviço

- **R11.** O serviço só consulta nomes, números e contatos na biblioteca com conta pareada e conectada. Sem conta, essas
  leituras devolvem vazio em vez de derrubar ou travar o serviço, e a lista de conversas guardadas continua abrindo.
- **R12.** Ao sair, o app espera o serviço do WhatsApp encerrar, com prazo. O serviço, depois de fechar tudo, termina o
  processo mesmo que uma linha da biblioteca não devolva.
- **R13.** QUANDO o serviço vai ligar e já existe outro processo do serviço com a mesma pasta de dados, O SISTEMA DEVE
  encerrá-lo antes, conferindo o comando do processo.
- **R14.** `bridge.log` passa a ser gravado enquanto o serviço roda, com o mesmo limite de tamanho de hoje.

### Para não repetir

- **R15.** O repositório guarda a data da versão da biblioteca fixada. O `release.sh` avisa, sem falhar, quando ela tem mais
  de 60 dias, com a frase "A biblioteca do WhatsApp tem N dias: confira se há versão nova antes de publicar."
- **R16.** O README do serviço ganha o passo a passo para atualizar a biblioteca e regenerar o `requirements.txt` com hashes.

## Regras de negócio

- **N1.** Nenhum caminho desta correção apaga ou recria `session/`. O pareamento novo não duplica o histórico já guardado.
- **N2.** Nada é baixado de fora do PyPI, e a instalação continua exigindo os hashes fixados e só pacotes binários.
- **N3.** O app não tenta trocar a versão anunciada por conta própria (buscar o número na web, alterar a biblioteca em
  memória ou no arquivo). O caminho é atualizar a biblioteca.
- **N4.** Esta versão ainda se chama "LAP Reuniões". A troca de nome é a 0.36.0 e leva os textos novos junto.
- **N5.** Os fatos e os logs continuam sem número de telefone, conteúdo de QR e texto de mensagem.

## Telas de impacto no usuário

- **Configurações › WhatsApp:** quatro estados novos no lugar do quadro em branco — atualizando os componentes; não foi
  possível atualizar; o WhatsApp recusou esta versão; o QR não chegou — e o erro do pedido de código. Passam por desenho e
  pelo seu ok antes do contrato de tela.
- **Tela do WhatsApp:** o aviso de "não está conectado" passa a dizer a recusa por versão e leva para Atualizações. A barra
  lateral não mostra estado do WhatsApp e não muda.

Dá para montar a apresentação do cliente depois, com prints reais; pergunto antes de gerar.

## Limites conhecidos

- **A 0.15.0 também vence.** Pela medição de hoje, por volta do fim de março de 2027. R15 e R16 existem para a próxima troca
  ser de rotina; R7 existe para a tela dizer o que fazer se ela atrasar.
- **O ensaio não pareou nada.** Ele prova que o QR chega. Pareamento, envio, mídia, histórico e a migração de uma sessão real
  só se provam na máquina do Andrew, com ele lendo o QR.
- **Quem está na 0.35.0** continua com o quadro em branco até atualizar o app; a tela nova só existe a partir desta versão.

## Fora de escopo

1. Mecanismo próprio para trocar a versão anunciada (N3).
2. Mac Intel: a biblioteca e as dependências só têm pacote para Apple Silicon, como já era.
3. Descobrir por que o WhatsApp desconectou o aparelho em 24/12.
4. Recuperar ou responder as mensagens que chegaram enquanto o atendimento esteve parado.
5. Mudar o que "Remover" e "Sair da conta" apagam.
6. A troca de nome do app.

## Verificação end-to-end

1. Numa pasta de dados de teste montada com a 0.10.0 e com mensagens guardadas, abrir a 0.35.1 e ligar o WhatsApp: aparece
   "Atualizando os componentes do WhatsApp…"; ao fim, a biblioteca instalada é a 0.15.0 e `messages.db` tem a mesma
   quantidade de mensagens de antes.
2. Repetir sem internet: fica o ambiente antigo, aparece a mensagem de R6, e "Tentar de novo" funciona quando a rede volta.
3. Com a 0.15.0, a tela de pareamento mostra o QR em poucos segundos.
4. Com a recusa por versão simulada no serviço falso: a frase de R7 e o atalho para Atualizações; o serviço não recria a
   conexão em ciclo.
5. Com o serviço falso que nunca entrega QR: aos 15 s, a frase de R8 e "Tentar de novo".
6. Com conversas guardadas e sem conta pareada, abrir Início, Assistente, funil e a aba de atendimento: o serviço não cai, e
   `bridge.log` não ganha pânico.
7. Ligar o WhatsApp com um processo do serviço esquecido rodando na mesma pasta: ele é encerrado. Fechar o app: não sobra
   processo do serviço.
8. Com o serviço rodando, `bridge.log` mostra as linhas novas sem precisar fechar o app.
9. **Na máquina do Andrew, com ele:** instalar a 0.35.1 com cópia dos dados antes; ligar; ler o QR com o celular; conferir que
   as conversas antigas continuam lá e que o atendimento automático volta a responder numa conversa de teste.
10. Gate inteiro verde.
