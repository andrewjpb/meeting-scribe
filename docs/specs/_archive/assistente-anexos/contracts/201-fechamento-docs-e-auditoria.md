# Contrato 201: Fechamento: guia do app, README, `design.md`, `docs/telas`, auditoria dos prints e notas da 0.30.0

Feature `assistente-anexos` · Wave 5 · Depende de: 200 · Spec `../spec.md` ("Telas de impacto no usuário", N5, R19) · Plan `../plan.md` (D14) · Mockups `../mockups/png/01` a `08`. **Você não commita.** Roda na própria `assistente-anexos` (`~/Documents/GitHub/meeting-scribe-anexos`), com o 200 commitado. Só documentação, salvo o caso previsto no CA6.

Constituição: `CLAUDE.md` do usuário e o do projeto, e `docs/specs/desktop-shell/design.md`. Prevalecem sobre este contrato.

## Pré-condições
- 200 aceito e commitado; um `pnpm gates` verde na ponta, com a pasta de saída do smoke (os PNGs) à mão.
- Mockups 01 a 08 aprovados (os nomes estão no plan).
- Leia: `apps/desktop/resources/assistente/guia-do-app.md` (a seção do Assistente: "O que o Assistente faz", "Mídia no Assistente", "Pastas no Assistente", "O que o Assistente não faz", "Internet"), `README.md` (a seção do Assistente e a de privacidade), `docs/specs/desktop-shell/design.md` (componentes e padrões de chip e de cartão), `docs/telas/` (o formato das telas já documentadas, com os prints), `test/assistant.test.ts` (o que ele exige do guia: os marcadores `<!-- tela: … -->`), o `auditoria-prints.md` de `docs/specs/_archive/boards/` como molde.

## Superfície

### Guia do app (`resources/assistente/guia-do-app.md`)
Na seção do Assistente, um parágrafo novo "Anexos na conversa" (depois de "Mídia no Assistente") com, em texto corrido: o clipe antes do seletor de modelo, arrastar e soltar (o realce "Solte para anexar"), colar um print ou um arquivo com ⌘V; os tipos aceitos (PDF, imagens PNG, JPEG, GIF e WebP, Word docx, doc, rtf e odt, planilha xlsx, texto csv, tsv, txt, md e json, e áudio, transcrito quando a transcrição está configurada) e os que não abrem (apresentações, Pages, Numbers, Keynote, xls antigo, zip e vídeo); que o tipo é conferido pelo conteúdo e não pelo nome; os limites (20 MB por arquivo, 8 por pergunta) e as recusas no chip; a pergunta só com anexo; que os anexos continuam valendo nas perguntas seguintes da mesma conversa e no "Refazer"; que ficam guardados só neste Mac, por conversa, e somem quando a conversa é apagada (os que não foram enviados somem ao fechar o app); a frase de privacidade de N5: "O anexo fica neste Mac; o conteúdo dele vai ao Claude só quando você envia a pergunta, como qualquer material da conversa." e que o áudio vai à AssemblyAI só ao enviar; que o conteúdo do anexo é material, e que na pergunta com anexo ele não move emails nem cria pasta ou rascunho. "Pastas no Assistente" ganha: as pastas também se adicionam e removem pela linha Pastas do Contexto, a mesma lista de Configurações, e adicionar por ali liga a fonte na conversa; arrastar uma pasta para a conversa só mostra o aviso. Um parágrafo "PDF atrás de um link": o endereço que você escreve ou cola é baixado e lido direto; o que vem de uma mensagem, de um email ou de uma página vira o cartão "Baixar e ler o PDF", com o endereço inteiro e o site, que só baixa no clique e mostra "Anexado: <nome>"; só http e https, nada da rede local, só PDF de verdade, até 20 MB; os motivos de falha. Em "O que o Assistente faz", o cartão novo na lista. Em "O que o Assistente não faz", trocar "pastas do Mac além das que você escolheu em Configurações › Claude" por "… em Configurações › Claude ou no Contexto, e os arquivos que você anexou".

### README (`README.md`)
Na seção do Assistente, os anexos (como entram, tipos, limites), as pastas pelo Contexto e o PDF por link, em três a seis linhas; na parte de privacidade, a frase de N5 e a guarda `userData/chat-attachments/` (apagada com a conversa).

### `docs/specs/desktop-shell/design.md`
Na parte de componentes: o chip de anexo (estados conferindo, pronto, recusado; ícone por tipo; o mesmo padrão do anexo do Composer), a sobreposição de soltar (borda tracejada `--accent`, a mesma do WhatsApp) e o cartão "Baixar e ler o PDF" (endereço inteiro sem corte). Se o chip do cartão do PDF (199) e o da faixa (197) ficaram com duas implementações, registre aqui como pendência de unificação (sem mexer em código).

### `docs/telas/**`
As telas novas no formato das que já existem: Assistente › campo com anexos (prints 01, 03, 04, 08), › arrastando (02), › mensagem enviada (05), › Contexto › Pastas (06), › cartão "Baixar e ler o PDF" (07), cada uma com o print do smoke e uma linha do que mudou.

### `docs/specs/assistente-anexos/auditoria-prints.md` (novo)
Uma tabela por print: o mockup, o print do smoke, o que confere e o que diverge (textos, ordem dos controles, tamanhos, tokens, tema escuro), e o veredito ("igual", "divergência aceitável" com o porquê, ou "defeito"). Defeito de tela vira item para contrato próprio (202 em diante), devolvido à coordenadora; nenhum código é corrigido aqui.

### `docs/specs/assistente-anexos/notas-release.md` (novo)
As notas da 0.30.0 para quem usa: o que mudou em cinco a oito linhas (anexar, colar, arrastar, pastas pelo Contexto, PDF por link e o cartão, a privacidade), sem termos técnicos.

## Critérios de aceite
- **CA1** (Telas de impacto, N5): o guia tem o parágrafo "Anexos na conversa" com a frase de privacidade de N5 palavra por palavra, os limites "20 MB" e "8", os tipos aceitos e os recusados da spec (R5, R6), e o parágrafo "PDF atrás de um link" com "Baixar e ler o PDF" e "Anexado:".
- **CA2** (R13 a R15): "Pastas no Assistente" cita a linha Pastas do Contexto, "Adicionar pasta…", "Remover", que a lista é a mesma de Configurações e que a fonte liga ao adicionar.
- **CA3** (R19): o guia não diz em lugar nenhum para mandar arquivo pelo WhatsApp ou baixar numa pasta para o Assistente ler (`grep -n "pelo WhatsApp" resources/assistente/guia-do-app.md` só acha as frases sobre o próprio WhatsApp).
- **CA4**: o README tem a frase de N5 e o caminho `chat-attachments`; `design.md` tem os três componentes; `docs/telas` tem as cinco telas com os prints.
- **CA5**: `auditoria-prints.md` cobre os 8 prints contra os 8 mockups, um veredito por print.
- **CA6**: `test/assistant.test.ts` verde com o guia novo; se a auditoria achar um print fotografado no estado errado (não defeito do app), o `smoke.ts` pode ser ajustado só nesse ponto, dito no relatório.

## Invariantes
- Nenhum código do app muda (só `smoke.ts` no caso do CA6).
- As outras seções do guia e do README não mudam de sentido.

## Fora de escopo desta tarefa
- Publicar a versão (é do `release.sh` da coordenadora); o teste navegado (sessão nova); arquivar a spec (passo da coordenadora depois do teste navegado); corrigir defeitos achados na auditoria (contrato próprio).

## Gates
- `cd ~/Documents/GitHub/meeting-scribe-anexos && SMOKE_NO_SANDBOX=1 caffeinate -dimsu pnpm gates`
- Nenhum teste novo; `test/assistant.test.ts` verde.

## Adendo de 09/12/2026 (coordenadora)

### 1. Divergências entre o README e o guia do app, a corrigir neste contrato
- Agenda Google e Microsoft: o README diz "em breve", o guia (`apps/desktop/resources/assistente/guia-do-app.md`) descreve funcionando. Vale o que o código faz hoje: confira e alinhe os dois.
- Google Drive: mesma divergência, mesma regra.
- Licença: o README cita uma licença e o arquivo de licença do repositório diz outra (GPL-3.0 × MIT). Vale o arquivo `LICENSE` da raiz; alinhe o README e o `package.json` se divergirem, sem trocar a licença.

### 2. A versão 0.30.0 leva também o "Retomar agora" (contrato 219, feature `atendimento-retomar`)
- `notas-release.md` da 0.30.0 inclui o botão "Retomar agora" do atendimento pausado.
- Guia do app e README: onde descrevem a pausa "porque você respondeu", dizer que dá para retomar na hora pelo painel.
- Smoke: no passo `pausaMinha` de `apps/desktop/src/main/smoke.ts`, trocar o atalho `ctx.atendimento.clearPause(...)` pelo clique no botão `[data-action="atendimento-resume"]` do painel, mantendo as mesmas asserções (o selo volta a "Recados · atendendo") e acrescentando a de que o histórico tem a linha "Retomado por você". O comentário "Não há 'Retomar agora'" sai.
- Fechamento: arquivar também `docs/specs/atendimento-retomar/` em `docs/specs/_archive/atendimento-retomar/`.
- O prompt de teste navegado da 0.30.0 inclui um bloco para o "Retomar agora".

### 3. Pendências a registrar nas notas internas (não corrigir aqui)
- Arquivo colado ou solto enquanto a pergunta está sendo enviada é descartado sem aviso.
- Clique no cartão "Baixar e ler" não exige a fonte Internet ligada; redirecionamento de https para http é aceito.

## Adendo 2 de 09/12/2026 (coordenadora): corrida no check `atendimento audio` do smoke

Motivo: no gate do contrato 200 a 1ª rodada falhou só em `atendimento audio` (`respondeuNaTela: false`), com a ação
`sent` já gravada no disco; a 2ª rodada, com o mesmo código, passou. O revisor apontou a causa: o `waitFor` desse
passo (em `apps/desktop/src/main/smoke.ts`, no grupo do atendimento, perto do check `atendimento audio`) se satisfaz
com uma linha antiga da mesma conversa, e a leitura da tela acontece antes de a linha nova aparecer. Como o gate agora
falha de verdade quando um check falha, essa corrida custa uma rodada inteira.

### Superfície a mais
- `apps/desktop/src/main/smoke.ts`, só o passo do áudio do atendimento. Nenhum arquivo de produto.

### Critérios de aceite a mais
- **CA-A1** O passo espera pela linha DESTE passo antes de ler a tela: a espera só se satisfaz quando a primeira linha
  do histórico na tela é a resposta enviada depois do áudio (por exemplo comparando com a contagem de linhas ou com o
  texto da primeira linha lido antes de o áudio chegar), e não com qualquer linha da conversa. O check
  `respondeuNaTela` continua existindo e continua podendo dar `false` se a tela de fato não mostrar a resposta.
- **CA-A2** Nenhuma asserção do passo é removida nem afrouxada; nenhum `sleep` fixo novo maior que 300 ms.

### Contagem do smoke neste contrato
- Depois do contrato 200 a contagem vigente é 348 PNGs (`expectedShots` gravado no `report.json`), e o `gates.sh` já
  confere isso sozinho. Este contrato não cria print novo.
