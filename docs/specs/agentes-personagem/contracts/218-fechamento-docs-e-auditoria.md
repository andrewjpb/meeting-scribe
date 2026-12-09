# Contrato 218: Fechamento: guia do app, README, `docs/telas`, auditoria dos prints, notas da 0.32.0 e o prompt do teste navegado

Feature `agentes-personagem` · Wave 6 · Depende de: 217 · Spec `../spec.md` ("Telas de impacto no usuário", "Verificação end-to-end", N2, N3) · Plan `../plan.md` (D19) · Mockups `../mockups/png/01` a `12`. **Você não commita.** Roda na própria `agentes-personagem` (`~/Documents/GitHub/meeting-scribe-personagem`), com o 217 commitado. Só documentação, salvo o caso previsto no CA6.

Constituição: `CLAUDE.md` do usuário e o do projeto, e `docs/specs/desktop-shell/design.md`. Prevalecem sobre este contrato.

## Pré-condições
- 217 aceito e commitado; um `pnpm gates` verde na ponta, com `apps/desktop/out/smoke/` (os PNGs e o `report.json`) à mão.
- Leia: `apps/desktop/resources/assistente/guia-do-app.md` (as seções das Automações, do atendimento no WhatsApp e do Assistente), `README.md` (as mesmas seções), `docs/telas/README.md` (o formato), `docs/telas/personagens/README.md` (do 209), `test/assistant.test.ts` (os marcadores `<!-- tela: … -->`), `../agentes-prontos.md`, e como molde `docs/specs/_archive/assistente-atendimento-auto/{auditoria-prints,notas-release}.md`.

## Superfície
- `apps/desktop/resources/assistente/guia-do-app.md`: nas Automações, um parágrafo "Personagens" (cada agente pode ter um dos 18 personagens da fauna brasileira, escolhido no formulário; num agente novo ele sugere nome e jeito sem apagar o que você escreveu; é só a aparência dentro do app: não muda o que o agente lê, o modelo, o que ele pode enviar nem o aviso de risco, e quem recebe a mensagem no WhatsApp não vê); "A lista ao vivo" (os estados Trabalhando, Chamando, Pausado, Parado, Ligado e, no atendimento, Respondendo e "Passou para você", a última atividade e os números de hoje; só com o app aberto e o Mac acordado); "Jeito" (o campo, os quatro atalhos, que entra como estilo depois das regras); "Agentes prontos" (o botão ao lado de "Novo agente", os 15 de Automações e os 3 de atendimento, "Adicionar" cria um agente comum, "Já adicionado", chegam parados e sem fonte ligada, a Tuca precisa da Internet, Tito, Joca e Graça organizam e não recomendam investimento, não dão parecer jurídico nem diagnóstico; na instalação nova, Beto, Bia e Tuca e Capi, Jaci e Gui já vêm, uma vez só, com o aviso que se fecha no X); no Assistente, que os cartões "Criar agente de atendimento" e "Criar agente de triagem do WhatsApp" sugerem um personagem e deixam trocar antes do clique. Marcadores `<!-- tela: … -->` intactos.
- `README.md`: as mesmas novidades em três a seis linhas nas seções das Automações e do atendimento, com a frase "O personagem é só a aparência do agente dentro do app."
- `docs/telas/**`: as telas novas no formato da pasta (Automações › Agentes e › Atendimento ao vivo, os dois formulários com o seletor, o WhatsApp com o personagem, o cartão do Assistente, Execuções e Agendamentos, as duas galerias e a instalação nova), cada uma com o print do smoke e uma linha do que mudou.
- `docs/specs/agentes-personagem/auditoria-prints.md` (novo): uma linha por print do grupo `personagem` (os 13 do D18) contra o quadro correspondente: o que confere, o que diverge e a severidade (quebrado / fora do padrão / sugestão), conferindo `design.md` (cores por variável, sem sombra fora da imagem, raio 4 ou 6, moldura de raio 4 em 20 e 24 px e de 6 de 40 para cima, texto pt-BR, nada cortado no meio da linha, rosto recortado sem cortar orelha ou bico). As divergências que o plan já escolheu (decisões 5, 6, 7, 13 e 14) entram como "divergência aceitável" com o porquê.
- `docs/specs/agentes-personagem/notas-release.md` (novo): as notas da 0.32.0 para quem usa, no molde da 0.29.0, em pt-BR e sem termos técnicos: personagens, lista ao vivo, Jeito, galeria, os seis da instalação nova, o Assistente sugerindo personagem, e a frase de que o personagem não muda o que o agente pode fazer nem aparece para quem recebe a mensagem, e o aviso (decisão 9): "Depois de instalar esta versão, não volte para uma versão anterior: os agentes com personagem e os atendimentos das conversas deixam de abrir nela."
- O **prompt do teste navegado** no relatório final (não num arquivo): no formato da skill `relatorio-teste-navegado`, seguindo a "Verificação end-to-end" da spec (as duas partes) no app instalado da 0.32.0, com a lista dos 13 prints esperados.

## Critérios de aceite
- **CA1** (Telas de impacto, N2, N3): o guia tem os quatro parágrafos das Automações com, palavra por palavra, "Estes três já vieram prontos." e "Agentes prontos", os nomes dos seis da instalação nova e a frase de que o personagem não muda o que o agente lê, o modelo nem o que ele pode enviar e não aparece para quem recebe a mensagem no WhatsApp.
- **CA2**: o README tem "O personagem é só a aparência do agente dentro do app." e a galeria; `docs/telas` tem as telas da lista com os prints.
- **CA3**: `auditoria-prints.md` cobre os 13 prints, um veredito por print, e uma seção "Pendências" com o que for defeito de tela (para contrato próprio, 220 em diante; o 219 é do `atendimento-retomar`).
- **CA4**: `notas-release.md` da 0.32.0 existe, com o aviso de não voltar de versão palavra por palavra, com frontmatter (`feature`, `versao: 0.32.0`, `data`, `semana`) e sem "backend", "IPC", "stub" nem "fase".
- **CA5**: `test/assistant.test.ts` verde com o guia novo.
- **CA6**: divergência **quebrada** que seja só do roteiro do smoke (print tirado antes da hora, cartão fora da tela) é corrigida em `smoke.ts` sem mexer em check nenhum e o print é refeito; divergência de tela (componente) **não** é corrigida aqui: vai para "Pendências".

## Invariantes
- Nenhum código fora de `smoke.ts` (e este só no caso do CA6). Nenhum check removido ou afrouxado.
- Nada em `~/Documents/LAP/Entregas/` nem no cofre: isso é da coordenadora.

## Fora de escopo
- Corrigir defeito de tela achado na auditoria (contrato próprio); publicar a versão (`release.sh` é da coordenadora); rodar o teste navegado (sessão nova, depois da versão); arquivar a spec.

## Gates
- `cd ~/Documents/GitHub/meeting-scribe-personagem && SMOKE_NO_SANDBOX=1 caffeinate -dimsu pnpm gates` (tela desbloqueada).
- Conferência por arquivo: `report.json` novo, PNGs = a vigente no início da wave (já com os 13 do 217), zero `"ok": false`.
- Nenhum teste novo; `test/assistant.test.ts` verde.

## Relatório final
Arquivos alterados; resultado dos gates com as contagens do smoke; a tabela da auditoria resumida (quantos conferem, quantos divergem, quais pendências); se `smoke.ts` mudou, o quê e por quê; o prompt do teste navegado inteiro. Não commitar.
