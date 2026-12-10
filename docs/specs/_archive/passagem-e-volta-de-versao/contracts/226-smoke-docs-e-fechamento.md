# Contrato 226: smoke, prints, documentação e notas da 0.33.0

Feature `passagem-e-volta-de-versao` · Wave 4 · Depende de: 221 a 225 na main · Spec `../spec.md` (R11 e a Verificação end-to-end) · Plan `../plan.md` (D13) · Mockups `../mockups/png/01` a `04`. **Você não commita.** Caminhos relativos a `apps/desktop/`, salvo os de `docs/` e o `README.md`, que são da raiz.

Constituição: `CLAUDE.md` do usuário e o do projeto, e `docs/specs/desktop-shell/design.md`. Prevalecem sobre este contrato.

## Pré-condições
- `git merge --ff-only main` feito, com os contratos 221 a 225 na main.
- Leia em `src/main/smoke.ts`: o grupo `personagem` (checks `aoVivo`, `instalacaoNova`, `limpo`, e o trecho do `aoVivo` que, depois de ligar o Gui à conversa do Bruno, manda "uma resposta minha" para tirar a passagem antiga), como um check cria stores novos numa pasta à parte, como os prints são tirados e nomeados, e `expectedShots`. Leia `src/main/recuperacao/` inteiro, `src/shared/recuperacao.ts` e o componente `FaixaRecuperacao`.
- Leia como o contrato anterior de fechamento documentou a 0.32.0: `docs/specs/_archive/agentes-personagem/contracts/218-fechamento-docs-e-auditoria.md`, `auditoria-prints.md` e `notas-release.md` da mesma pasta.

## Superfície

### `src/main/smoke.ts`
- **Passagem (R1).** No check `aoVivo` do grupo `personagem`, tirar a "resposta minha" que contornava a passagem antiga. O check passa a conferir direto que, depois de ligar o Gui à conversa do Bruno, o cartão do Gui mostra "Ligado" e não conta a conversa como passada.
- **Grupo novo `recuperacao`**, com os checks:
  - `agentes`: numa pasta à parte, preparar `agents.json` e `agents.espelho.json` como uma versão antiga deixaria (espelho com um agente com `character` que falta no arquivo; arquivo sem nenhum agente com campo novo; resumo diferente). Chamar `recuperarAoAbrir` e, com um store novo, conferir que o agente voltou e que a contagem devolvida é 1.
  - `atendimento`: na mesma técnica, um `atendimento.json.corrupt-<ms>` válido com um agente e um vínculo ligado. Conferir: agente e vínculo de volta, vínculo com `enabled: false`, arquivo `.recuperado-<ms>` no lugar do `.corrupt`, contagem 1 conversa.
  - `tolerante`: `agents.json` e `atendimento.json` com uma chave desconhecida num item; stores novos leem os itens e nenhum `.corrupt-*` é criado.
  - `faixa`: abrir o aviso no marcador do ambiente do smoke com 3 agentes e 2 conversas; conferir `[data-recuperacao-faixa]` com o texto exato nas abas Agentes e Atendimento; tirar os prints; clicar no X; conferir que a faixa sumiu nas duas abas e que o marcador fechou.
  - `limpo`: o marcador termina fechado e nenhuma pasta à parte sobra.
- **Prints novos (3):** `recuperacao-agentes-light`, `recuperacao-atendimento-light`, `recuperacao-agentes-dark`. `expectedShots` passa de 369 para 372.

### Documentação
- `apps/desktop/resources/assistente/guia-do-app.md`: trocar a frase que avisa sobre voltar de versão por uma que diga o que acontece agora (os agentes e o atendimento voltam ao atualizar de novo; as conversas voltam desligadas; a faixa avisa; quem voltou de versão antes da 0.33.0 não recupera os agentes das Automações). Acrescentar, onde o guia fala de "Passou para você", que excluir, desligar ou trocar o agente da conversa encerra a passagem.
- `README.md`: os dois trechos que falam da volta de versão e do `.corrupt` vindo da 0.31.0, com o mesmo conteúdo, e os arquivos novos da pasta de dados (`agents.espelho.json`, `recuperacao.json`, `atendimento.json.recuperado-<ms>`).
- `docs/telas/README.md` e `docs/telas/artboards/`: um quadro da faixa da recuperação na aba Agentes e um na aba Atendimento, e a entrada no `canvas.json`, no molde dos quadros que o 218 acrescentou.
- `docs/specs/passagem-e-volta-de-versao/auditoria-prints.md` (novo): um parágrafo por print novo, comparando com o mockup, com o que bate e o que não bate.
- `docs/specs/passagem-e-volta-de-versao/notas-release.md` (novo): frontmatter `versao: 0.33.0`, `data: 2026-12-10`, `semana: 2026-W50`; notas em linguagem de quem usa, com o que mudou e o limite (o que não é recuperado).

## Critérios de aceite
- **CA1** O check `aoVivo` não manda mais nenhuma mensagem "minha" para limpar a passagem e passa.
- **CA2** Os cinco checks do grupo `recuperacao` existem no `report.json` com `"ok": true`.
- **CA3** Os três prints novos existem, mostram a faixa com o texto "Recuperamos 3 agentes e 2 conversas do atendimento que uma versão anterior do app tinha deixado de fora. As conversas voltaram desligadas: ligue as que quiser." e nenhum outro print existente muda de nome. `expectedShots` é 372.
- **CA4** Depois do grupo, o `recuperacao.json` do ambiente do smoke está com `avisoAberto: false`, e os grupos seguintes rodam como antes.
- **CA5** No guia e no README não sobra a frase antiga sobre perder os agentes ao voltar de versão; a frase nova é idêntica nos dois arquivos e nas notas.
- **CA6** `canvas.json` continua JSON válido, com dois quadros a mais, e cada quadro novo aponta para um arquivo que existe.
- **CA7** `notas-release.md` e `auditoria-prints.md` existem com o conteúdo pedido; a auditoria cobre os três prints.

## Invariantes
- Nenhum arquivo de `src/` além do `smoke.ts` muda. Se o smoke revelar um defeito de produto, pare, não corrija, e relate com a evidência.
- Os 369 prints atuais continuam com o mesmo nome e passam nas mesmas checagens.

## Fora de escopo
- Arquivar a spec e gerar a versão (coordenação). Corrigir pendências antigas da auditoria da 0.32.0.

## Gates
- Da raiz do worktree: `SMOKE_NO_SANDBOX=1 caffeinate -dimsu pnpm gates`, **só quando a coordenadora disser que a vez do smoke é sua** (um smoke por vez na máquina, tela destravada). Antes disso, rode `typecheck`, `lint`, `test` e `build`.
- Conferência por arquivo: `apps/desktop/out/smoke/report.json` novo, 372 PNGs, zero `"ok": false`, "gates ok" no fim do log.

## Relatório final
Arquivos alterados; contagens do smoke (PNGs, checagens ok, falhas); o que a auditoria achou em cada print; a frase nova sobre voltar de versão; qualquer defeito de produto encontrado. Não commitar.
