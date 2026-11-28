# Plan — whatsapp-qr-renovacao (0.26.3)

Base: `22c488a` · Spec: `spec.md` · Contrato único: 179 · Worktree próprio; junção por fast-forward na main e `release.sh 0.26.3` na cópia principal.

## Decisões técnicas
1. **Um contrato só**: três arquivos da ponte (`server.py`, `backend_neonize.py`, `backend_fake.py`), um do main (`process.ts`) e testes. Dividir custaria mais coordenação que o diff.
2. **Reinício dentro do processo primeiro** (`backend.restart()` = `stop()` + `start(bridge)`), porque é o que preserva porta, token e os eventos SSE já abertos. **Condição**: o implementador confirma que `client.disconnect()` do neonize 0.10.0 libera a thread do `connect` (teste manual com a ponte real, sem conta). Se não liberar de forma confiável, a alternativa aceita é o reinício do processo em `service.ts` (`pair()`: `stopNow(false)` + `startNow()`), com o mesmo limite de 30 s, e a spec vale igual.
3. **Idade do QR por relógio monotônico** (`time.monotonic()`), não pelo horário de parede.
4. **Limite de 30 s** guardado na `Bridge` (`last_restart_at`), não no backend, para valer para qualquer backend.
5. **`bridge.log`** gravado por `process.ts` no `exit` do filho (e no `stop()`), em `userData/whatsapp/bridge.log`, truncando pelo início quando passar de 200 KB. Nada de stdout (a primeira linha é a porta e o resto é vazio).
6. **Sem mudança de tela**: a tela já consulta `/pair` a cada 3 s e troca o quadro cinza pelo QR quando ele chega.

## Grafo de tarefas
| # | Microtarefa | Arquivos que toca | Depende de | Wave |
|---|---|---|---|---|
| 179 | Renovar o QR no `/pair` com limite de 30 s, reinício no backend real e no falso, log do stderr da ponte, testes | `services/whatsapp-bridge/{server,backend_neonize,backend_fake}.py`, `services/whatsapp-bridge/tests/*`, `apps/desktop/src/main/whatsapp/process.ts`, `apps/desktop/test/main/*whatsapp*process*` (novo se não houver), `README.md` (uma linha em WhatsApp), `services/whatsapp-bridge/README.md` | — | 1 |

## Gates
- `pnpm gates` na raiz do repo (typecheck, eslint, vitest, build, smoke, literais de cor, check-shapes, pytest da ponte). Smoke exige tela desbloqueada e nenhum outro smoke rodando.
