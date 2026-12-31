# Contrato 254 — Aviso de 60 dias e passo a passo da biblioteca

Feature: whatsapp-cliente-desatualizado · Versão: 0.35.1 · Wave: 1 · Depende de: —
Requisitos da spec: R15, R16 (DT12). Caminhos relativos à raiz do repositório.

## Pré-condições
- Spec aprovada em 31/12/2026. Base: a tag `v0.35.0`. Não há tela.
- A neonize 0.15.0 foi publicada no PyPI em **2026-12-25** (conferido em 31/12/2026 em `https://pypi.org/pypi/neonize/0.15.0/json`,
  campo `upload_time_iso_8601`).
- `release.sh` exige `main` limpa, faz commit e cria tag: **não o rode**. Por isso a conta fica num script à parte, no molde de
  `apps/desktop/scripts/check-smoke.mjs`, testado pela linha de comando.
- O `requirements.txt` deste worktree ainda tem a 0.10.0: quem troca é o contrato 252, na mesma wave. Não o edite.

## Superfície

### `services/whatsapp-bridge/neonize-fixado.json` (novo)
```json
{
  "pacote": "neonize",
  "versao": "0.15.0",
  "publicadaEm": "2026-12-25"
}
```

### `apps/desktop/scripts/idade-biblioteca.mjs` (novo)
Uso: `node idade-biblioteca.mjs [--arquivo <json>] [--hoje AAAA-MM-DD]`. Sem `--arquivo`, lê o arquivo acima pelo caminho relativo ao
próprio script. Sem `--hoje`, usa a data de hoje. A idade é a diferença em dias de calendário. Sai **sempre** com código 0. Só a
biblioteca padrão do Node.

### `apps/desktop/scripts/release.sh`
- Entre a conferência da versão (`:45`) e os gates (`:47`): roda o script, guarda a saída numa variável e, se não for vazia, imprime
  em stderr. Uma falha do `node` não derruba o `release.sh` (que tem `set -euo pipefail`).
- Depois da última linha (`:107`): imprime a mesma saída outra vez, se houver, porque a primeira some no meio dos gates.
- Não mexa nas linhas 94, 98 e 107 (outro trabalho em andamento muda essas três).

### `services/whatsapp-bridge/README.md`
- `:14`: `python3` do sistema `(3.12 ou mais novo)`.
- `:65`: `o neonize 0.15.0 é Apache-2.0 …`, o resto igual.
- Seção nova `## Atualizar a biblioteca do WhatsApp`, depois de `## Desenvolvimento`, com o porquê (o WhatsApp recusa versões
  antigas com 405, "Client outdated") e os passos numerados:
  1. ver a versão nova e a data dela em `https://pypi.org/project/neonize/`;
  2. dentro de `services/whatsapp-bridge/`: `python3 tools/gerar_requirements.py <versão> > requirements.txt` (o script entra pelo
     contrato 252; use este comando exato);
  3. conferir os hashes sem instalar, num ambiente descartável:
     `pip install --dry-run --require-hashes --only-binary=:all: -r requirements.txt`;
  4. atualizar `neonize-fixado.json` com a versão e a data;
  5. atualizar as versões citadas em `apps/desktop/src/main/whatsapp/install-test.ts` (o teste acusa se esquecer);
  6. rodar o pytest e, com um aparelho de teste e sem parear, ver se o QR chega;
  7. publicar: quem já instalou tem o ambiente refeito sozinho ao ligar o WhatsApp, sem perder as mensagens.

### `apps/desktop/test/idade-biblioteca.test.ts` (novo)
Roda o script com `execFileSync(process.execPath, …)`, com arquivos em pasta temporária e **sempre** com `--hoje`.

## Critérios de aceite

Todos em `apps/desktop/test/idade-biblioteca.test.ts`, salvo indicação.

- **CA1. Passou de 60.** Dado `publicadaEm: "2026-12-25"` e `--hoje 2027-02-24`, então o stdout é exatamente
  `A biblioteca do WhatsApp tem 61 dias: confira se há versão nova antes de publicar.` e uma quebra de linha; código 0.
- **CA2. No limite.** Dado o mesmo arquivo e `--hoje 2027-02-23` (60 dias), então o stdout é vazio; código 0.
- **CA3. Nova, ou data no futuro.** Dado `--hoje 2026-12-31` ou `--hoje 2026-12-01`, então o stdout é vazio; código 0.
- **CA4. Arquivo ruim.** Dado arquivo inexistente, JSON inválido, sem `publicadaEm`, ou com `publicadaEm: "ontem"` ou
  `"2026-02-31"`, então o stdout é exatamente
  `Não deu para conferir a idade da biblioteca do WhatsApp: confira neonize-fixado.json.` e o código é 0.
- **CA5. Fuso.** Dado CA1 e CA2 rodados com `TZ=America/Sao_Paulo` e com `TZ=Pacific/Auckland`, então a saída é a mesma.
- **CA6. Arquivo do repositório.** Dado `neonize-fixado.json`, então tem as três chaves e os três valores da superfície.
- **CA7. Não derruba o `release.sh`.** Dado o texto do `release.sh`, então a chamada ao script vem antes de `gates.sh`, está
  protegida contra falha (`|| true` ou equivalente) e a variável é impressa duas vezes: antes dos gates e no fim. `bash -n
  apps/desktop/scripts/release.sh` sai 0.
- **CA8. Sem depender de hoje.** Dado o arquivo de teste, então toda execução do script passa `--hoje`.
- **CA9. README.** Dado o README do serviço, então existe o título `## Atualizar a biblioteca do WhatsApp`, o comando do passo 2
  aparece letra por letra, e `git grep -nE '0\.10\.0|3\.10' services/whatsapp-bridge/README.md` sai vazio. Prova: comando.

## Invariantes
- **`session/` é intocável**: `userData/whatsapp/session/` (as mensagens e a sessão) nunca é apagada, recriada nem movida por
  nada desta tarefa. O que "Sair da conta" e "Remover" apagam hoje não muda.
- Nada é baixado fora do PyPI, nem sem hash (`--require-hashes`, `--only-binary=:all:`). Ninguém troca a versão anunciada ao
  WhatsApp, em memória ou em arquivo.
- Nenhum número de telefone, conteúdo de QR, texto de mensagem, token ou chave em arquivo, log, teste, print ou relatório. Os
  testes usam só dados fictícios.
- Nenhum teste nem o smoke encerra um processo que ele mesmo não criou, nem olha a pasta de dados instalada
  (`~/Library/Application Support/Meeting Scribe`). O ambiente Python instalado na máquina não é tocado.
- Esta versão ainda se chama "LAP Reuniões": nenhum texto diz "LAP Workspace".
- Quem implementa trabalha só no worktree dele e não commita. Textos em pt-BR, com só a primeira letra maiúscula. Nenhuma cor
  fora de `apps/desktop/src/renderer/src/design/tokens.css`.
- O aviso nunca falha a publicação, nunca vai à rede e nunca troca a versão sozinho.
- As conferências do `release.sh` (`:8-45`) e a ordem dele não mudam.

## Fora de escopo desta tarefa
- `requirements.txt` e `tools/gerar_requirements.py` (252). A conferência de que a versão de `neonize-fixado.json` é a do
  `requirements.txt` fica no 255, que já vê os dois.
- O resto do README do serviço (log, saída, motivo, refazer ao ligar), que muda com o comportamento dos outros contratos: 257.
- `backend_neonize.py`, `server.py` e `tests/` (253); tela (256); notas da versão (257).

## Gates
Este contrato não toca código do app. Rode só estes, todos verdes, para não disputar a máquina com os outros dois da wave:

```bash
pnpm --filter @meeting-scribe/desktop typecheck
pnpm --filter @meeting-scribe/desktop lint
pnpm --filter @meeting-scribe/desktop exec vitest run test/idade-biblioteca.test.ts
bash -n apps/desktop/scripts/release.sh
B=services/whatsapp-bridge
[ -x "$B/.venv-test/bin/pytest" ] || { python3 -m venv "$B/.venv-test" && "$B/.venv-test/bin/python" -m pip install -q --isolated --disable-pip-version-check --require-hashes --only-binary=:all: -r "$B/requirements-dev.txt"; }
(cd "$B" && .venv-test/bin/python -m pytest -q -p no:cacheprovider tests)
```

A suíte inteira, o build, os literais de cor e as formas rodam na integração da wave, com o smoke, por `pnpm gates`.

## Relatório esperado
1. Arquivos criados e alterados (caminhos), com uma linha do que mudou em cada um.
2. Saída resumida de cada gate (comando, código de saída, totais dos testes).
3. Uma linha por critério de aceite: atendido ou não, e onde está a prova (arquivo e nome do teste, ou comando).
4. Dúvidas, linhas que não batiam com este contrato e qualquer ponto em que a instrução não pôde ser seguida ao pé da letra.
