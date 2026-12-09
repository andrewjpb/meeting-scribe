---
feature: assistente-anexos
inclui: atendimento-retomar
versao: 0.30.0
tipo: prompt-teste-navegado
data: 2026-12-09
semana: 2026-W50
---

# Teste navegado da 0.30.0: anexos do Assistente e "Retomar agora"

Para uma sessão NOVA (quem implementou não testa). Use a skill `relatorio-teste-navegado`. Documento interno.

## Antes de começar
- Confira que o app instalado é a 0.30.0: `/Applications/LAP Reuniões.app` (Configurações › Sobre mostra a versão) e que o processo aberto é esse, não um `pnpm dev`.
- Prints por `screencapture` da janela do app, um por passo marcado com **[print]**, nomeados `NN-<passo>.png` na pasta da entrega (`entregas.py pasta --slug anexos-assistente --criar`).
- Arquivos de teste numa pasta temporária sua, sem dado pessoal: um PDF de 2 a 3 páginas, um PNG, um docx, um xlsx, um txt, um `.key` (ou qualquer apresentação), um arquivo acima de 20 MB e um PDF renomeado para `.png`. Nada de documento real de cliente.
- O WhatsApp precisa estar conectado para o bloco 4, com uma conversa de teste sua (um segundo número seu ou um contato que topou) e um agente de atendimento criado. Sem isso, registre o bloco 4 como "não executado" e o motivo.

## Bloco 1: anexos na pergunta
1. Assistente › Nova conversa. Esperado: o clipe aparece na barra do campo, antes do seletor de modelo. **[print]**
2. Clipe → escolher o PDF e o PNG. Esperado: dois chips acima do campo (ícone do tipo, nome, tamanho, "x"); enquanto confere, "conferindo…" e "Enviar" desabilitado.
3. Arrastar o docx e o xlsx do Finder sobre a conversa. Esperado: durante o arrasto, a borda tracejada com "Solte para anexar" **[print]**; ao soltar, mais dois chips.
4. Copiar um print de tela (⇧⌘⌃4) e colar com ⌘V no campo. Esperado: chip de imagem. Colar um texto qualquer: vai para o campo, sem chip.
5. Anexar o `.key`, o arquivo acima de 20 MB e o PDF renomeado para `.png`. Esperado: cada chip recusado em vermelho, com "O Assistente ainda não lê este tipo de arquivo.", "Passa de 20 MB, o limite por arquivo." e "O conteúdo não corresponde ao tipo do arquivo." **[print]**
6. Com 8 anexos prontos, anexar um nono. Esperado: "Já são 8 anexos nesta pergunta, o limite." Tire os chips recusados e os excedentes pelo "x".
7. Escrever "resuma o PDF e descreva a imagem" e enviar. Esperado: a mensagem enviada mostra os chips acima do texto **[print]**; a resposta fala dos dois arquivos.
8. Pergunta seguinte, sem anexar: "e o que diz a página 2 daquele PDF?". Esperado: responde pelo mesmo PDF. Depois, "Refazer": responde de novo com os mesmos anexos.
9. Nova conversa, enviar só um anexo, sem texto. Esperado: ele diz o que recebeu e pergunta o que fazer.
10. Arrastar uma pasta do Finder. Esperado: nada anexado e o aviso "Para pastas, use Adicionar pasta… no Contexto." com o atalho, que abre o Contexto na linha Pastas.

## Bloco 2: pastas no Contexto
1. Contexto › linha Pastas. Esperado: as pastas de Configurações › Claude, com "Remover", e "Adicionar pasta…". **[print]**
2. "Adicionar pasta…" → uma pasta de teste. Esperado: aparece aqui e em Configurações › Claude, e a fonte Pastas liga nesta conversa.
3. "Adicionar pasta…" → a pasta pessoal inteira. Esperado: recusada, com o aviso numa linha.
4. "Remover" na pasta de teste. Esperado: sai da lista aqui e em Configurações.

## Bloco 3: PDF por link
1. Com a fonte Internet ligada, colar o endereço público de um PDF (por exemplo, um edital ou manual público) e pedir o resumo. Esperado: o passo "Baixando um PDF" e o resumo do arquivo.
2. Mandar para a sua conversa de teste do WhatsApp uma mensagem com o endereço de um PDF público e perguntar ao Assistente "o que diz o PDF que me mandaram no WhatsApp?". Esperado: o cartão "Baixar e ler o PDF", com o site e o endereço inteiro **[print]**; nada é baixado antes do clique.
3. Clicar em "Baixar e ler". Esperado: "Baixando…" e depois "Anexado: <nome>.pdf" com o chip **[print]**; a pergunta seguinte usa o PDF.
4. Repetir com um endereço que não é PDF (uma página comum). Esperado: "Não é um PDF." e "Tentar de novo".
5. Apagar a conversa. Esperado: some da lista; os anexos dela somem do disco (`~/Library/Application Support/<pasta do app>/chat-attachments/` não tem mais a pasta da conversa).

## Bloco 4: "Retomar agora" no atendimento
1. Na conversa de teste do WhatsApp, ligar o atendimento em "Rascunho para eu aprovar", com "Pausar quando eu responder" em 60 minutos.
2. Responder a conversa pelo celular. Esperado: o selo "pausado até HH:MM" e, no painel do atendimento, "Pausado até HH:MM porque você respondeu." com o botão "Retomar agora". **[print]**
3. Clicar em "Retomar agora". Esperado: o aviso some, o selo volta a "<agente> · atendendo", nenhuma mensagem sai e nenhuma proposta aparece por causa do clique. **[print]**
4. Automações › Atendimento › Histórico. Esperado: a linha "Retomado por você" nessa conversa. **[print]**
5. Mandar uma mensagem nova do outro número. Esperado: o agente volta a agir (no Rascunho, a proposta aparece acima do campo).
6. Ligar "Pausar todos os atendimentos" e repetir o passo 2. Esperado: o botão "Retomar agora" não aparece; a pausa geral sai por "Retomar atendimentos". Desligue o atendimento da conversa de teste no fim.

## Bloco 5: bloqueio
1. Bloquear o app (⌘⇧L) com chips no campo. Esperado: nada do Assistente à vista enquanto bloqueado. Ao desbloquear, anote se os chips em preparo voltaram (o esperado pelo plan é voltarem enquanto o app não foi fechado).

## Relatório
Uma linha por passo: esperado, obtido, ok ou falhou, e o print. Defeito vira item para contrato próprio; não corrigir nesta sessão.
