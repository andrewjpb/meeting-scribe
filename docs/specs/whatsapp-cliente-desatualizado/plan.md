---
feature: whatsapp-cliente-desatualizado
versao_alvo: 0.35.1
data: 2026-12-31
semana: 2026-W53
spec: ./spec.md
contratos: 252 a 257
ensaio: .claude/worktrees/agent-aafb94461a7cd927e/ensaio-neonize/ (fora do git; relatório no cofre)
---

# Plan — O QR do WhatsApp volta a aparecer

Prefixos: **SVC** = `services/whatsapp-bridge`, **D** = `apps/desktop`, **M** = `D/src/main`, **R** = `D/src/renderer/src`,
**S** = `D/src/shared`, **T** = `D/test`. Constituição: `docs/specs/desktop-shell/design.md`, `docs/telas/README.md` e as
regras do repositório. Base: a tag `v0.35.0` (a main local só tem docs depois dela).

## Decisões técnicas

- **DT1. neonize 0.15.0, árvore regenerada.** O ensaio mediu QR em menos de 1 s e nenhuma diferença de API nos 49 itens que
  o backend usa. O `requirements.txt` sai do candidato do ensaio (24 pacotes, 37 hashes, só Apple Silicon), com o cabeçalho
  corrigido. O gerador do ensaio (`gerar_requirements.py`) entra no repositório em `SVC/tools/`, para a próxima troca.
- **DT2. Python mínimo 3.12.** A biblioteca aceita 3.11.5, mas `versionAtLeast` só compara maior e menor, e a instalação de
  verdade só foi testada em 3.12, 3.14 e 3.15. Exigir 3.12 fecha o furo sem mexer na comparação.
- **DT3. A identidade do ambiente é o hash do `requirements.txt`.** Gravada em `installed.json` ao lado do que já existe.
  Instalação antiga, sem o campo, conta como diferente e é refeita.
- **DT4. Ambiente novo ao lado, troca no fim.** Monta em `venv.novo`, instala com os mesmos argumentos de hoje
  (`--require-hashes --only-binary=:all:`), confere com o teste de instalação e só então renomeia: `venv` → `venv.antigo`,
  `venv.novo` → `venv`, apaga `venv.antigo`. Falha em qualquer ponto deixa o `venv` de antes no lugar e apaga o `venv.novo`.
  Sobra de uma tentativa interrompida é limpa na próxima. `session/` não entra em nenhum desses passos.
- **DT5. O motivo do 405 vem do logger.** Sem conta pareada, os eventos do neonize não chegam ao Python. O backend instala um
  tratador no logger `whatsmeow.Client` que reconhece "Client outdated" e marca o motivo `outdated`; registra também
  `ClientOutdatedEv`, para a conta já pareada. Com o motivo marcado, `renew_qr` não recria o cliente.
- **DT6. Guarda de conta, não `try/except`.** O pânico é do Go e mata o processo. Uma marca "pareado e conectado" é ligada no
  `ConnectedEv` e desligada em `start`, `stop`, `restart` e logout; `phone_for`, `lookup_name`, `refresh_names` e as leituras
  de contato, grupo e foto só chamam a biblioteca com a marca ligada, e devolvem vazio sem ela. A troca de cliente no
  `restart` fica sob trava.
- **DT7. O motivo viaja num campo novo, opcional.** `/pair` e o estado do serviço ganham `reason`; o cliente HTTP do main, o
  tipo em S e o canal `scribe:whatsapp-pair` repassam. Campo ausente = comportamento de hoje, para o serviço antigo e o
  falso do smoke continuarem valendo.
- **DT8. O prazo do QR é da tela.** Os 15 s de R8 contam no renderer, a partir do momento em que o estado vira pareamento; o
  serviço não muda por isso.
- **DT9. Sair esperando, com prazo.** `will-quit` segura a saída até o `dispose()` do WhatsApp terminar ou até 4 s. O serviço,
  depois de `backend.stop()` e `store.close()`, encerra o processo à força se a linha da biblioteca não devolver.
- **DT10. Duplicado se acha pelo comando.** Antes de subir o serviço, o main lista os processos cujo comando tem o `server.py`
  e o `--data-dir` desta instalação e os encerra com `killBridgePid`, que já confere o comando e faz SIGTERM e depois SIGKILL.
  No smoke e nos testes, a listagem é injetada: nunca se mata processo de verdade fora do que o próprio teste criou.
- **DT11. Log por acréscimo.** O `bridge.log` passa a receber as linhas enquanto o serviço roda, com rotação pelo mesmo limite
  de tamanho de hoje, e continua sem número de telefone nem conteúdo de QR.
- **DT12. A data da biblioteca é um arquivo.** `SVC/neonize-fixado.json` com a versão e a data de publicação; o `release.sh`
  lê e avisa acima de 60 dias, sem falhar.
- **DT13. Sem a troca de nome.** Os textos desta versão dizem "LAP Reuniões". Os três branches da wave 1 da troca de nome
  ficam como estão; na volta deles, `server.py`, `release.sh` e o README do serviço são os pontos de conflito previsíveis.

## Grafo de tarefas

| Contrato | Microtarefa | Arquivos que toca | Depende de | Wave |
|---|---|---|---|---|
| 252 | Biblioteca 0.15.0 e Python mínimo 3.12 (R1, R2) | `SVC/requirements.txt`, `SVC/tools/gerar_requirements.py` (novo), `S/whatsapp.ts` (só `WHATSAPP_PYTHON_MIN`), `R/features/whatsapp/format.ts`, `M/whatsapp/install-test.ts`, `T/whatsapp.test.ts` | — | 1 |
| 253 | Serviço: motivo da recusa, guarda de conta, fim do ciclo de recriação, saída forçada (R7 e R10 no serviço, R9 no serviço, R11, R12 no serviço) | `SVC/backend_neonize.py`, `SVC/server.py`, `SVC/tests/*` | — | 1 |
| 254 | Aviso de 60 dias e passo a passo (R15, R16) | `SVC/neonize-fixado.json` (novo), `D/scripts/release.sh`, `SVC/README.md`, teste do aviso | — | 1 |
| 255 | Processo principal: refazer o ambiente (R3–R6), repassar o motivo (R7, R9, R10), esperar ao sair, encerrar duplicado, log durante a execução (R12–R14) | `M/whatsapp/install.ts`, `M/whatsapp/service.ts`, `M/whatsapp/process.ts`, `M/whatsapp/client.ts`, `M/index.ts`, `S/whatsapp.ts`, `S/ipc.ts` se preciso, testes | 252, 253 | 2 |
| 256 | Tela: os estados novos de Configurações › WhatsApp e o estado fora dela (R5–R10) | `R/features/settings/WhatsAppSection.tsx`, o componente do estado do WhatsApp fora de Configurações, testes de renderer | 255 e o desenho aprovado | 3 |
| 257 | Smoke, prints, artboards, guia do app, README, auditoria dos prints e notas da versão | `M/smoke.ts`, `M/smoke-fixtures.ts`, `docs/telas/**`, `D/resources/assistente/guia-do-app.md`, `README.md`, `auditoria-prints.md`, `notas-release.md` | 256 | 4 |

Regras de wave conferidas: nenhuma dupla da mesma wave toca o mesmo arquivo. `S/whatsapp.ts` aparece no 252 (wave 1, uma
constante) e no 255 (wave 2). Por causa da carga da máquina medida em 31/12, na wave 1 só dois implementadores rodam a suíte
ao mesmo tempo: o 254 não tem código do app e roda só o teste dele e o pytest.

## Critérios que os contratos vão carregar

- **Invariante em todos:** `session/` não é apagada, recriada nem movida; nada é baixado fora do PyPI nem sem hash; nenhum
  número de telefone, conteúdo de QR ou texto de mensagem em log, fato, teste ou print; nenhum processo de verdade é morto por
  teste ou smoke.
- **252:** o teste de instalação reconhece a 0.15.0; Python 3.11 é recusado com a mensagem de hoje e o número novo; o pytest
  do serviço passa.
- **253:** com o logger dizendo "Client outdated", `/pair` devolve `reason: "outdated"` e `renew_qr` não recria; sem conta,
  `GET /chats` com conversas `@lid` guardadas responde sem chamar a biblioteca; o processo sai em até 3 s depois do
  `shutdown` mesmo com a linha do cliente presa (provado com o cliente falso).
- **255:** identidade diferente → refaz; igual → não refaz; falha no meio → o `venv` de antes continua e a mensagem de R6
  aparece; `session/` com o mesmo conteúdo antes e depois, byte a byte, nos três casos.
- **256:** cada estado com o texto exato da spec e do desenho; os 15 s com relógio falso; nenhum quadro em branco sem legenda.
- **257:** checks novos no smoke para os cinco estados, com o serviço falso; contagem de prints atualizada.

## Gates desta feature

- **Por contrato:** typecheck, lint, testes, build, literais de cor, formas e o pytest do serviço; sem smoke.
- **Por wave:** `pnpm gates` inteiro num branch de integração, com a tela destravada e um smoke por vez.
- **Antes de publicar:** varredura de chaves; instalação local com cópia dos dados (`Meeting Scribe-copia-antes-0.35.1`).
- **Aceite final:** o passo 9 da verificação da spec, com o Andrew lendo o QR.

## Riscos

- **O ensaio não pareou.** A migração da sessão de verdade (esquema 15 → 16) e o comportamento com conta só aparecem no
  aceite final. A cópia dos dados antes de instalar é obrigatória, e a volta é reinstalar a 0.35.0 com a cópia.
- **Rede no ambiente novo.** O pip baixa uns 135 MB. Sem rede, vale R6; com rede lenta, o prazo de 600 s de hoje continua.
- **O gate roda o pytest com o cliente falso.** A prova de que a 0.15.0 funciona de verdade é o ensaio e o aceite, não o gate.
- **Junção com a troca de nome.** Os três branches da 0.36.0 nasceram da `v0.35.0`; depois desta versão eles precisam ser
  trazidos para cima da main nova antes da integração.

## Ajustes depois da redação dos contratos (31/12/2026)

Os contratos foram escritos conferindo arquivo e linha no código. Onde houver diferença entre o que está acima e um contrato,
vale o contrato.

- **Prazo de 15 s (DT8).** Conta da abertura do painel de pareamento, ou de quando o QR some, e não de quando o estado vira
  pareamento: esse estado começa ao ligar o serviço, talvez minutos antes de a pessoa abrir a tela (256).
- **Serviço falso.** `SVC/backend_fake.py` entra no 253, com as rotas que o smoke precisa: recusa por versão, QR que não
  chega e pedido de código que falha.
- **`backend.stop()` pode travar.** O 253 põe prazo no `stop` e um relógio de segurança de 2,5 s antes da saída forçada (DT9).
- **Conferência do ambiente novo (DT4).** `install-test.ts` é o autoteste do app empacotado e não serve para isso. O 255
  confere, pelos metadados instalados, que cada `nome==versão` do `requirements.txt` está lá.
- **Ambiente entre as duas renomeações.** Se o app cair nesse instante, o `venv` some e ele diria "Não instalado". O 255
  recupera ao abrir.
- **Reencontro do serviço antigo.** O `init` se ligaria a um serviço que ainda roda a biblioteca velha; o 255 proíbe quando a
  identidade difere.
- **Estado durante o refazer.** `stopped` com `busy: 'updating'`, para o item WhatsApp não sumir da barra lateral (que some
  quando o estado é de instalação).
- **Refazer falhou.** O serviço não sobe com o ambiente antigo, que seria recusado de qualquer jeito, e a lembrança de
  "ligado" fica: tenta de novo no "Tentar de novo" ou na próxima abertura.
- **`reason` só quando há motivo**, e some com QR novo, conexão ou "Sair da conta". Pedido de código com recusa por versão
  responde 502 com o motivo, sem chamar a biblioteca.
- **A guarda de conta** também desliga em desconexão, banimento e falha de conexão.
- **Dependência nova:** o 255 precisa do 254 na base, porque é ele que confere que `neonize-fixado.json` e o
  `requirements.txt` dizem a mesma versão. Como os dois são de waves diferentes, nada muda na ordem.
- **`format.ts`** é tocado pelo 252 (wave 1) e pelo 255 (wave 2); **o README do serviço** pelo 254 (o passo a passo) e pelo
  257 (o que mudou no comportamento).
- **Aviso de 60 dias:** o `release.sh` imprime antes dos gates e de novo no fim. Data da biblioteca: 2026-12-25; o aviso
  começa em 24/02/2027.
- **Prints:** nove novos, de 384 para 393; muda se o desenho juntar ou tirar estados.
- **O 255 é o maior (28 critérios).** Fica inteiro; se o implementador não fechar, divide-se em série: primeiro o ambiente
  refeito e o log, depois o motivo, a saída e o duplicado.
- **Sem prova até o aceite:** `download_media` sem conta (o ensaio não mediu se derruba); o `ClientOutdatedEv` com conta já
  pareada; o `pip` que segue rodando se o app fechar no meio do refazer (a sobra é limpa na vez seguinte).
