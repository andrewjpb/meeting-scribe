# Contrato 252 — Biblioteca 0.15.0 e Python mínimo 3.12

Feature: whatsapp-cliente-desatualizado · Versão: 0.35.1 · Wave: 1 · Depende de: —
Requisitos da spec: R1, R2 (DT1, DT2). Caminhos relativos à raiz do repositório.

## Pré-condições
- Spec aprovada em 31/12/2026. Base: a tag `v0.35.0`. Não há tela nova; muda só o número numa frase que já existe.
- Medido no ensaio, não refaça: a neonize 0.10.0 leva 405 e não recebe QR; a 0.15.0 recebe QR em menos de 1 s, sem diferença de
  API nos 49 itens que o serviço usa. O candidato foi instalado de verdade em Python 3.12, 3.14 e 3.15.
- O candidato e o gerador do ensaio, só para ler:
  `/Users/andrew/Documents/GitHub/meeting-scribe/.claude/worktrees/agent-aafb94461a7cd927e/ensaio-neonize/requirements-candidato.txt`
  e `gerar_requirements.py` na mesma pasta. Não abra os ambientes Python de lá. O candidato tem 24 pacotes e 37 hashes; o
  cabeçalho dele diz "arm64 e x86_64" e está errado: é só arm64.
- `versionAtLeast` (`apps/desktop/src/main/whatsapp/install.ts:84`) compara só maior e menor. Por isso o mínimo é 3.12, embora a
  biblioteca aceite 3.11.5.

## Superfície

| Arquivo | Hoje | Depois |
|---|---|---|
| `services/whatsapp-bridge/requirements.txt` | `neonize==0.10.0`, 25 pacotes, cabeçalho de 4 linhas | o corpo do candidato, sem mudar um byte, com o cabeçalho abaixo |
| `services/whatsapp-bridge/tools/gerar_requirements.py` | não existe | o gerador do ensaio, arrumado (ver abaixo) |
| `apps/desktop/src/shared/whatsapp.ts:35` | `WHATSAPP_PYTHON_MIN … = [3, 10]` | `[3, 12]`; o comentário de `:27` passa a "anterior ao 3.12" |
| `apps/desktop/src/renderer/src/features/whatsapp/format.ts:9` | `O Python 3 deste Mac é anterior ao 3.10. …` | `O Python 3 deste Mac é anterior ao 3.12. Instale uma versão nova pelo Homebrew (brew install python) ou em python.org.` |
| `apps/desktop/src/main/whatsapp/install-test.ts:34` | `bundled.includes('neonize==0.10.0')` | `'neonize==0.15.0'` |
| `apps/desktop/src/main/whatsapp/install-test.ts:43` | `/anyio==4\.16\.0\|No matching distribution/i` | `anyio==4\.17\.0`, o resto igual |
| `apps/desktop/test/whatsapp.test.ts:803-820` | caso "3.10 para cima" | 3.12, mais os casos dos critérios |
| `apps/desktop/test/renderer/whatsapp-details.test.ts` | não testa `whatsappErrorText` | um caso para CA6 |

### Cabeçalho do `requirements.txt`
```
# Dependências do serviço local do WhatsApp (contrato 24): o neonize em versão fixa e toda a árvore dele, com
# hashes (o app instala com `pip install --require-hashes`, só do PyPI). Resolvido em 31/12/2026 a partir dos
# metadados do PyPI, só para macOS em Apple Silicon (arm64) e Python 3.12 a 3.15. Trocar a versão: refazer a lista
# inteira com `tools/gerar_requirements.py` (passo a passo no README).
# O neonize é Apache-2.0 e embute o whatsmeow (Go), MPL-2.0. O app não copia código de nenhum dos dois.
```
Depois, uma linha em branco e o corpo.

### Gerador
- Uso fixo, que o README do contrato 254 também cita: `python3 tools/gerar_requirements.py 0.15.0 > requirements.txt`, rodado
  dentro de `services/whatsapp-bridge/`. A versão é argumento obrigatório, no formato `x.y.z`.
- Só Apple Silicon: a lista de arquiteturas fica com `macosx_12_0_arm64`. Os Pythons continuam os do ensaio (3.11.5, 3.12, 3.13,
  3.14 e 3.15), para o resultado ter os mesmos hashes do candidato.
- O cabeçalho sai pronto, igual ao de cima, com a data do dia.
- Mantém `--dry-run` e `--only-binary=:all:`: ele não instala nada. Se o `pip` falhar para algum Python, ou se um pacote sair em
  versões diferentes entre Pythons, diz qual em stderr e termina com código 1, sem escrever lista no stdout.
- Só biblioteca padrão, um comando por linha, comentário no topo dizendo o que faz e quando usar.

## Critérios de aceite

- **CA1. Versão e árvore.** Dado `requirements.txt`, então `grep -c '==' requirements.txt` é `24`, `grep -c -- '--hash=sha256:'` é
  `37`, `neonize==0.15.0` aparece uma vez e `0.10.0` nenhuma. Prova: caso novo em `apps/desktop/test/whatsapp.test.ts`, que lê o
  arquivo.
- **CA2. Corpo igual ao ensaiado.** Quando roda `grep -vE '^(#|$)' services/whatsapp-bridge/requirements.txt | shasum -a 256`,
  então sai `bce3d08622b18700f7064f4ccfda2a79125cb7ae9b4035913881000cdc2a3876`.
- **CA3. Cabeçalho certo.** Dado o cabeçalho, então ele diz `só para macOS em Apple Silicon (arm64)` e o arquivo não contém
  `x86_64` nem `CANDIDATO`. Prova: o mesmo caso de CA1.
- **CA4. Hashes conferidos sem instalar.** Num ambiente descartável dentro do worktree, quando roda o bloco abaixo, então o
  primeiro `pip` sai 0, a linha `Would install` contém `neonize-0.15.0`, e o segundo, com o hash do neonize estragado, sai
  diferente de 0:

  ```bash
  cd services/whatsapp-bridge
  python3 -m venv .venv-conferencia     # Python 3.12 ou mais novo; `.venv*/` já está no .gitignore da pasta
  conferir() { .venv-conferencia/bin/python -m pip install --dry-run --isolated --disable-pip-version-check --no-input --no-cache-dir --require-hashes --only-binary=:all: --index-url https://pypi.org/simple/ -r "$1"; }
  conferir requirements.txt; echo "codigo=$?"
  sed 's/488c586b/00000000/' requirements.txt > .venv-conferencia/ruim.txt; conferir .venv-conferencia/ruim.txt; echo "codigo=$?"
  rm -rf .venv-conferencia
  ```

  É a única ida à rede deste contrato, e só ao PyPI. Sem rede, marque CA4 como **não provado**.
- **CA5. Python antigo.** Dado só um `python3` 3.11.9, quando `findPython` roda, então devolve
  `{ ok: false, error: 'python-old', version: '3.11.9' }`; com 3.12.0, devolve `ok: true`. Prova:
  `apps/desktop/test/whatsapp.test.ts`, no caso de `:804`.
- **CA6. Mensagem.** Dado `whatsappErrorText('python-old')`, então o texto é, letra por letra,
  `O Python 3 deste Mac é anterior ao 3.12. Instale uma versão nova pelo Homebrew (brew install python) ou em python.org.`
  Prova: `apps/desktop/test/renderer/whatsapp-details.test.ts`, que já importa o `format.ts` (os testes
  de `test/` fora de `renderer/` não compilam com ele).
- **CA7. Autoteste acompanha a lista.** Dado `install-test.ts` lido como texto, então a versão do neonize e a do `anyio` citadas
  nele são as mesmas do `requirements.txt`. O teste tira as duas do `requirements.txt`, sem escrever o número à mão. Prova:
  `apps/desktop/test/whatsapp.test.ts`.
- **CA8. Gerador sem argumento.** Quando roda `python3 tools/gerar_requirements.py` sem argumento, ou com `abc`, então sai com
  código 2, a linha de uso vai para stderr, o stdout fica vazio e não há pedido de rede.
- **CA9. Gerador só para Apple Silicon.** Quando roda `grep -c x86_64 services/whatsapp-bridge/tools/gerar_requirements.py`,
  então sai `0`.
- **CA10. O serviço não quebra.** Dado o pytest do serviço, então o total que passa e pula é o da base (87 e 1): este contrato
  não muda `tests/`.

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
- Nada é instalado fora do worktree: sem `pip install` no Python do sistema, sem `brew`, sem `pipx`.
- `pack.sh` (`apps/desktop/scripts/pack.sh:38`) leva só os cinco arquivos de hoje: `tools/` não vai no pacote.
- `requirements-dev.txt` não muda. `BRIDGE_FILES` (`install.ts:37`) não muda.

## Fora de escopo desta tarefa
- `backend_neonize.py`, `server.py`, `backend_fake.py` e `tests/` do serviço, inclusive os comentários que citam a 0.10.0 (253).
- O README do serviço, `neonize-fixado.json` e o `release.sh` (254).
- Refazer o ambiente de quem já instalou, e os comentários de `install.ts` que citam o 3.10 (255).
- Tela (256); README da raiz, guia do app e smoke (257).

## Gates
Da raiz do worktree, os passos sem smoke de `apps/desktop/scripts/gates.sh`, todos verdes:

```bash
pnpm --filter @meeting-scribe/desktop typecheck
pnpm --filter @meeting-scribe/desktop lint
pnpm --filter @meeting-scribe/desktop test
pnpm --filter @meeting-scribe/desktop build
# literais de cor: tem de sair vazio
grep -rnE '#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(' apps/desktop/src/renderer/src --exclude=tokens.css
bash apps/desktop/scripts/check-shapes.sh apps/desktop/src/renderer/src
```

E o pytest do serviço (passo 8 do `gates.sh`; o ambiente de teste fica dentro do worktree e não tem o neonize):

```bash
B=services/whatsapp-bridge
[ -x "$B/.venv-test/bin/pytest" ] || { python3 -m venv "$B/.venv-test" && "$B/.venv-test/bin/python" -m pip install -q --isolated --disable-pip-version-check --require-hashes --only-binary=:all: -r "$B/requirements-dev.txt"; }
(cd "$B" && .venv-test/bin/python -m pytest -q -p no:cacheprovider tests)
```

O smoke **não** roda neste contrato: roda uma vez por wave, na integração, com `pnpm gates` inteiro.

## Relatório esperado
1. Arquivos criados e alterados (caminhos), com uma linha do que mudou em cada um.
2. Saída resumida de cada gate (comando, código de saída, totais dos testes).
3. Uma linha por critério de aceite: atendido ou não, e onde está a prova (arquivo e nome do teste, ou comando).
4. Dúvidas, linhas que não batiam com este contrato e qualquer ponto em que a instrução não pôde ser seguida ao pé da letra.
5. A saída de CA2 e de CA4 (sem os hashes completos), e a confirmação de que `.venv-conferencia` foi apagado.
