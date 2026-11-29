---
feature: whatsapp-arquivos
contrato: 178
status: concluido
data: 2026-11-29
semana: 2026-W48
---

# Auditoria dos prints do smoke (whatsapp-arquivos)

Os 4 prints novos (2240×1480, `out/smoke/`, copiados para o scratchpad da sessão), da rodada do smoke de 29/11/2026.
Cada um foi aberto inteiro e comparado com o quadro do mockup (`mockups/png/`) e com `docs/specs/desktop-shell/design.md`
("Balão de mídia do WhatsApp"). O que se procurou: corte, sobreposição, texto técnico (id, JSON, "undefined"), cor fora
dos tokens, contraste no escuro, nome sem reticências, sombra, pílula, raio acima de 6.

| Print | Mockup | Resultado | Observação |
|---|---|---|---|
| `whatsapp-arquivo-light` | 01 | ok | Conversa do Bruno com o PDF no topo: bloco em `--bg-sunken`, `FileText`, nome, "· 603 B" em `--text-faint`, "Abrir" e "Salvar…" de 28 com fio. A figurinha, o áudio e a imagem com "Baixar" (janela nova: nada baixado na sessão). |
| `whatsapp-arquivo-dark` | 07 | ok | O mesmo balão no escuro; bloco e botões legíveis, sem cor fora dos tokens. |
| `whatsapp-arquivo-salvo-light` | 03 | ok | "Abrir", "Salvo em ~/Downloads" em 12 `--text-muted` e "Mostrar no Finder" numa linha só; o balão alarga para caber, sem quebra. |
| `assistente-whatsapp-arquivo-light` | 05 | ok | Cartão "Arquivo do WhatsApp" com `Smartphone`, a linha do arquivo (nome, "· 603 B · Bruno Lima"), a nota e "Abrir"/"Salvar…", antes do clique. O cartão não mostra "Salvo em" embora o mesmo PDF já tenha sido salvo pela tela do WhatsApp (o estado do cartão é só dele; ver o relatório do contrato 178). |

Nos três prints da conversa há uma barrinha azul cortada no canto inferior direito, logo acima do campo de mensagem: são os cantos superiores do balão **enviado** seguinte (`[data-wa-bubble]` com `--accent`), cortado pela borda da área de mensagens na posição de rolagem do `centerIn`. Não é defeito nem regressão desta frente (o estilo do balão não mudou); o teste navegado não deve tomá-la por erro.

Desvio aceito do CA11: a guarda procura "Bruno" só no grupo `whatsappArquivo`, porque outros grupos do WhatsApp (`details`, `notify`) já citam o nome no `detail` e a regra literal reprovaria sempre.

Nenhum reenquadramento necessário. O PDF é a mensagem mais antiga do Bruno: fica no topo da lista e não dá para centralizar,
mas aparece inteiro. No `report.json`, os `detail` do grupo `whatsappArquivo` têm só números, booleanos e a extensão
(`ext=pdf`), e a guarda do contrato 178 (nomes `contrato-revisado`/`script.command` no relatório e "Bruno" no grupo) não
reprovou.
