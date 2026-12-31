# Contrato 246 — Extensões do Chrome e instruções da IA

Feature: nome-lap-workspace · Versão: 0.36.0 · Wave: 1 · Depende de: —
Requisitos da spec: R16 e R17. Caminhos relativos a `apps/desktop/`, salvo indicação.

## Pré-condições
- Spec aprovada em 31/12/2026; não há tela neste contrato.
- As extensões ficam na **raiz do repositório**, em `extensions/meet/` e `extensions/navegador/` (o `pack.sh:44` e `:49` copia
  de lá).
- O teto do prompt do Assistente está quase no fim: `test/assistant-prompt-atendimento.test.ts:17` e `:170` aceitam até 3 500
  caracteres além da base, e sobravam 66 na 0.35.0. A frase nova deste contrato soma 5.

## Superfície

### Extensões (raiz do repositório)
| Arquivo:linha | Depois |
|---|---|
| `extensions/meet/manifest.json:3` | `"name": "LAP Workspace — Quem fala no Meet e no Teams"` |
| `extensions/meet/manifest.json:5` | `Manda ao app LAP Workspace, neste computador, os nomes de quem fala no Google Meet e no Microsoft Teams aberto no Chrome. Nada sai da máquina.` |
| `extensions/navegador/manifest.json:3` | `"name": "LAP Workspace — Controle do navegador"` |
| `extensions/navegador/manifest.json:5` | `Executa, numa janela própria do Chrome, os comandos que o app LAP Workspace manda deste computador (abrir, ler, clicar, digitar). Não mexe nas suas abas. Só fala com 127.0.0.1.` |
| `extensions/meet/README.md:3,19`, `extensions/navegador/README.md:3,24` | nome novo |
| `extensions/meet/background.js:1`, `extensions/meet/content.js:1`, `extensions/navegador/background.js:1` | nome novo, só no comentário |

### Instruções da IA
| Arquivo:linha | Hoje | Depois |
|---|---|---|
| `src/main/claude-cli/boards.ts:12` | `Você monta boards do LAP Reuniões a partir de um pedido.` | `Você monta boards do LAP Workspace a partir de um pedido.` |
| `test/fixtures/fake-claude.mjs:371` | a mesma frase, repetida à mão | a frase nova |
| `src/main/claude-cli/chat.ts:258` (só o começo) | `Você é o Assistente do app de reuniões que a pessoa usa neste Mac.` | `Você é o Assistente do LAP Workspace, o app que a pessoa usa neste Mac.` O resto da linha já diz o que o app reúne e não muda |
| `src/main/schedules/runner.ts:138` e `:139` (só a primeira frase de cada) | `Você é um agente do app de reuniões da pessoa que usa este app.` | `Você é um agente do LAP Workspace, o app que reúne as reuniões, o WhatsApp, o email, o funil, as tarefas e as redes da pessoa que o usa.` |
| `test/automations-runner.test.ts:468` | a frase antiga | a frase nova |

### Guia do app (`resources/assistente/guia-do-app.md`)
- `:3` → `Este é o guia do LAP Workspace, o app que reúne reuniões, WhatsApp, email, funil, tarefas, redes, automações, boards e
  o Assistente. Ele serve para o Assistente responder perguntas sobre o próprio app. Versão instalada: {{versao}}.`
- `:275` → `no Google Drive, na pasta "LAP Reuniões", com` vira `no Google Drive, na pasta do app no seu Drive, com`.
- `:303` e `:307` ficam: `LAP Reunioes - …` é o nome de verdade da pasta das extensões.

## Critérios de aceite
- **CA1. Nome das extensões.** Dado cada `manifest.json`, quando lido como JSON, então `name` e `description` são os da
  superfície e nenhum contém `Reuniões`. Prova: caso novo em `test/plugins.test.ts`.
- **CA2. Só isso muda no manifest.** Dado cada `manifest.json`, então `git diff` mostra só as linhas de `name` e
  `description`; `manifest_version`, `version`, `permissions`, `host_permissions`, `background` e `content_scripts` são os de
  hoje. Prova: `test/plugins.test.ts:66-69` sem edição e o `git diff` no relatório.
- **CA3. A pasta não muda.** Dado `pluginFolderName`, então devolve `LAP Reunioes - Quem fala no Meet` e
  `LAP Reunioes - Controle do navegador`. Prova: `test/plugins.test.ts:58,64,76,84` passam sem edição.
- **CA4. Salvar de novo atualiza a mesma pasta.** Dado uma pasta já salva com o manifest velho, quando a pessoa salva outra vez,
  então o `manifest.json` da mesma pasta tem o nome novo e nenhuma segunda pasta aparece. Prova: `test/plugins.test.ts:92-94`,
  com a verificação do `name`.
- **CA5. Frase dos boards com uma fonte só.** Dado `BOARD_SPEC_PROMPT_START`, então vale a frase nova e o texto de
  `test/fixtures/fake-claude.mjs` contém essa mesma constante. Se uma mudar sem a outra, o teste falha. Prova: caso novo em
  `test/boards-pedir.test.ts`, que lê o arquivo do falso e compara com a constante importada.
- **CA6. Assistente.** Dado `assistantSystemPrompt('all')`, `('all', 'cli')` e `('subset', true, true, [])`, então os três
  começam por `Você é o Assistente do LAP Workspace, o app que a pessoa usa neste Mac.` e nenhum contém `app de reuniões`; o
  teto de `test/assistant-prompt-atendimento.test.ts:170` passa sem mudar `ANTES` nem o limite. Prova: caso novo nesse arquivo.
- **CA7. Agente sem reuniões.** Dado `agentSystemPrompt('none', 'Resuma.')`, então o texto inteiro é o de
  `test/automations-runner.test.ts:467-478` com só a primeira frase trocada; e, com funil e tarefas ligados, a primeira frase é
  a mesma. Prova: o caso existente mais um novo no mesmo arquivo.
- **CA8. Agente com reuniões.** Dado `agentSystemPrompt('all', 'Resuma.')`, então o texto é byte por byte o de hoje. Prova: os
  outros casos de `test/automations-runner.test.ts` sem edição.
- **CA9. Guia.** Dado `guia-do-app.md`, então contém `Este é o guia do LAP Workspace`, mantém `{{versao}}` e não casa com
  `/LAP Reuniõ|app de reuniões/` (use essa expressão no teste, e não o nome antigo por extenso, por causa do gate do 250). Prova: caso novo em `test/assistant.test.ts`, no bloco `guia do app` (`:835`).
- **CA10. Nada sobrou.** Quando roda, da raiz,
  `grep -rnE 'app de reuniões|LAP Reuniões' extensions apps/desktop/src/main/claude-cli apps/desktop/src/main/schedules apps/desktop/resources`,
  então não sai nenhuma linha. Prova: o comando no relatório.

## Invariantes
- `src/main/index.ts:196` continua `const APP_NAME = 'Meeting Scribe'`, e `app.setName(APP_NAME)` (`:208`) continua antes de
  qualquer `getPath('userData')`. `test/branding.test.ts:219-228` passa sem edição desse caso.
- O identificador `com.lap.reunioes` (`scripts/pack.sh:60`) e o do auxiliar `com.lap.reunioes.calendar`, a pasta de dados
  (`~/Library/Application Support/Meeting Scribe`), o item do Chaveiro e os canais `scribe:` existentes não mudam.
- O item "Reuniões" da barra lateral, o ícone e a assinatura "LAP Software" não mudam (N4, N5).
- Regras do repositório: quem implementa não commita; textos em pt-BR com só a primeira letra maiúscula; nenhuma cor fora de
  `src/renderer/src/design/tokens.css`; nenhum segredo em arquivo, log ou teste; só dados fictícios em testes e no smoke.
- `src/shared/plugins.ts` e `src/main/plugins/save.ts` não são tocados. O campo `nome` de cada plugin na tela continua "Quem
  fala no Meet" e "Controle do navegador".
- Nenhuma regra, ferramenta ou exemplo dos prompts muda; só as frases da tabela.
- Os textos que falam de reuniões como função ("perguntas sobre as reuniões gravadas") ficam.

## Fora de escopo desta tarefa
- A descrição da extensão em Configurações e a frase da tela ao vivo (244). `pack.sh` e o serviço do WhatsApp (245). Quarentena,
  `User-Agent` e `PRODID` (247). Faixa e alerta (248). README da raiz e artboards (249). Gate do nome (250). Smoke (251).
- Subir a versão das extensões e avisar quem já tem a extensão instalada (limite conhecido da spec).
- Descrever no guia a faixa da cópia antiga.

## Gates
Da raiz do repositório, os passos sem smoke de `apps/desktop/scripts/gates.sh`, todos verdes:

```bash
pnpm --filter @meeting-scribe/desktop typecheck
pnpm --filter @meeting-scribe/desktop lint
pnpm --filter @meeting-scribe/desktop test
pnpm --filter @meeting-scribe/desktop build
# literais de cor: tem de sair vazio
grep -rnE '#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(' apps/desktop/src/renderer/src --exclude=tokens.css
bash apps/desktop/scripts/check-shapes.sh apps/desktop/src/renderer/src
```

O smoke **não** roda neste contrato: roda uma vez por wave, na integração, com `pnpm gates` inteiro.

## Relatório esperado
1. Arquivos criados e alterados (caminhos), com uma linha do que mudou em cada um.
2. Saída resumida de cada gate (comando, código de saída, totais dos testes).
3. Uma linha por critério de aceite: atendido ou não, e onde está a prova (teste ou comando).
4. Dúvidas, linhas que não batiam com este contrato e qualquer ponto em que a instrução não pôde ser seguida ao pé da letra.
