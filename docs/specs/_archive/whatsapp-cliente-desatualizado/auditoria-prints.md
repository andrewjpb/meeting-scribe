---
feature: whatsapp-cliente-desatualizado
tipo: auditoria-prints
contrato: 257
data: 2026-12-31
semana: 2026-W53
---

# Auditoria dos prints: os estados novos do WhatsApp (0.35.1)

Os onze prints novos do grupo `whatsapp` do smoke (CA1 a CA6 do contrato 257), abertos um a um contra os quadros aprovados
`mockups/png/01` a `08`. A coordenação revê com os PNGs do gate da wave.

Diferenças que vêm só do ambiente do smoke e não contam como divergência: a faixa "Nova versão 0.36.0" do atualizador falso,
"Áudio do sistema · não verificado", "Bloquear" esmaecido (sem senha criada), a falta das três bolinhas da janela, "Só pessoas
(sem grupos)" desligado, o rodapé da seção anterior aparecendo no topo (a rolagem para 12 px antes do bloco) e a barra de rolagem
do macOS em alguns prints. As cores saem um pouco diferentes nos PNGs pelo perfil de cor do monitor; no CSS são os tokens.

| Print | Quadro | O que conferir | Visto no print |
|---|---|---|---|
| `whatsapp-atualizando-light` | 01 | A linha do estado com "Atualizando os componentes do WhatsApp…" e o andamento; nenhum botão no bloco; o aviso fixo; sem nota de erro. | Confere. O andamento é "Criando o ambiente Python…" (o primeiro passo; o quadro mostra o segundo, "Baixando e instalando do PyPI…"). |
| `whatsapp-atualizar-falhou-light` | 02 | "Parado", a nota com a frase da falha e "Tentar de novo" em link à direita; sem "Ligar" nem "Remover". | Confere. |
| `whatsapp-atualizar-falhou-dark` | 02 (não há quadro escuro) | O mesmo, com os tokens do escuro. | Confere com o 02 no conteúdo e com o 04 nas cores; o texto e o link leem bem sobre o fundo. |
| `whatsapp-gerando-qr-light` | 06 | O quadro de 232 com os 12 blocos do esqueleto e "Gerando o QR…" embaixo; as instruções, o número e "Cancelar". | Confere no quadro do QR. Diverge: o campo do número não estica até "Pedir código" (nota 1). |
| `whatsapp-sem-qr-light` | 05 | O ícone, "O QR não chegou. Verifique a internet e tente de novo." em duas linhas e "Tentar de novo", à esquerda e centrados na altura do quadro. | Confere no quadro do QR. Diverge no campo do número (nota 1). |
| `whatsapp-sem-qr-dark` | 05 (não há quadro escuro) | O mesmo no escuro: o quadro em `--bg-raised` sobre o painel em `--bg-sunken`. | Confere com o 05 no conteúdo e com o 04 nas cores. Diverge no campo do número (nota 1). |
| `whatsapp-versao-recusada-light` | 03 | "Aguardando pareamento"; o painel só com a nota "…para parear de novo.", "Abrir Atualizações" (primário) e "Cancelar"; sem QR, dica nem campo do número. | Confere. O botão primário é 2 px mais estreito que no quadro (o do app não tem contorno). |
| `whatsapp-versao-recusada-dark` | 04 | O mesmo no escuro. | Confere, com os mesmos 2 px. |
| `whatsapp-codigo-falhou-light` | 07 | O erro em `--rec` logo abaixo do campo, com o número no lugar; o QR continua à mostra. | Confere. Diverge no campo do número (nota 1) e nos cantos do quadro do QR, retos no app e de 4 px no mockup (nota 2). O QR é o texto falso do serviço; o do quadro é um desenho. |
| `whatsapp-recusado-config-light` | 08, parte de baixo, claro | "Desconectado"; a nota "…para conectar de novo." com "Abrir Atualizações" em link; só "Desligar", sem "Parear". | Confere. |
| `whatsapp-recusado-tela-light` | 08, parte de cima, claro | Na tela do WhatsApp, a mesma nota no topo, no lugar das conversas, com "Abrir Atualizações". | Confere. |

## Prints que não podiam mudar

Comparados com os da base (contrato 256, 31/12/2026, 384 prints):

- `whatsapp-pareamento-light`: idêntico, pixel a pixel. O print é do topo de Contas, com o bloco do WhatsApp só começando
  embaixo: ele não mostra o painel do QR.
- `configuracoes-whatsapp-light`: igual. Doze pixels de suavização de borda em ícones da barra lateral mudam (tolerância de 2 por
  canal); o bloco do WhatsApp não tem nenhum pixel diferente.

## Para a coordenação conferir

1. O campo do número fica com cerca de 162 px e deixa um vão até "Pedir código"; nos quadros 05, 06 e 07 ele ocupa a linha. Já era
   assim na 0.35.0 (o campo dentro de um `div` que não é flex) e só apareceu agora porque nenhum print mostrava o painel inteiro.
   Fora da superfície deste contrato: não foi mexido.
2. O QR desenhado tem os cantos retos; o quadro da espera e o do aviso têm raio de 4 px. Também é o de antes.
3. O contorno de foco no quadro do QR depois do Enter em "Tentar de novo" não tem print; o foco é conferido no check
   `qrRetryFocus`.
4. Sem print no smoke: a recusa com a conta pareada no escuro (quadro 08, metade direita).
