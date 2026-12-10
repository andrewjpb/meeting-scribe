# Contrato 209: Catálogo dos 18 personagens, artes reduzidas no pacote, avatar único, registro de origem e regra no `design.md`

Feature `agentes-personagem` · Wave 1 · Depende de: 0.31.0 na main · Spec `../spec.md` (R1, R6 nos tamanhos pequenos, R10, R11, R12; N1, N4, N5) · Plan `../plan.md` (D1, D3, D4, D17) · Mockup `../mockups/png/09-folha-de-estados.png` (aprovado). **Você não commita.** Worktree `~/Documents/GitHub/meeting-scribe-personagem-209` (branch `personagem-209`). Roda em paralelo com o 211: você **não** edita `src/main/**`, `src/shared/ipc.ts`, `src/shared/agentes-ao-vivo.ts` nem `src/main/index.ts`.

Constituição: `CLAUDE.md` do usuário e o do projeto, e `docs/specs/desktop-shell/design.md`. Prevalecem sobre este contrato.

## Pré-condições
- `git merge --ff-only main` feito; a 0.31.0 na main.
- As artes em `~/Documents/LAP/Entregas/meeting-scribe/2026-W50-agentes-personagem/arte/` (`c2-massinha`, `c2-trabalhando`, `c2-pausado`, `c2-chamando`, 18 arquivos cada, nomes `<id>.png`; o conteúdo é JPEG 1024×1024) e `gerar_artes.py` na pasta acima. `cwebp` (`/opt/homebrew/bin/cwebp`) e `sips` disponíveis.
- Leia: `scripts/gates.sh` (passos 6 e 7), `scripts/check-shapes.sh`, `electron.vite.config.ts` (`renderer.root`, `assetsInlineLimit: 0`), `src/main/security.ts` (`img-src 'self'`), `src/main/protocol.ts` (`handleAppScheme`), `src/renderer/src/features/agents/parts.tsx` (`AgentBadge`, `AGENT_ICON_GLYPHS`), `src/renderer/src/design/StickyNote.tsx` (`COLOR_CLASS`), `src/renderer/src/features/atendimento/AtendimentoTab.tsx` (o quadrado com `Bot` de hoje), `docs/specs/agentes-personagem/mockups/copiar-arte.sh` (molde do `sips`).

## Superfície

### `src/shared/personagens.ts` (novo)
O catálogo do D1: `CHARACTER_IDS` (na ordem da tabela da spec), `CharacterId`, `CHARACTER_POSES`, `CharacterPose`, `Character`, `CHARACTERS`, `characterById`, `isCharacterId`, `CHARACTER_DEFAULT`, `POSE_LABELS`, `characterAlt`, `characterImagePath`. Bicho, papel, nome e jeito **palavra por palavra** da tabela "Nomes e jeitos sugeridos" da spec; `funcao` e `tipo` do D1. Sem zod, sem Node.

### `src/renderer/public/personagens/<id>/{padrao,trabalhando,pausado,chamando,rosto}.webp` (novos, 90 arquivos)
192×192 nas quatro poses, 72×72 no rosto (recorte do rosto da pose padrão). Gerados só pelo script abaixo; nada à mão.

### `scripts/personagens.sh` (novo)
`#!/usr/bin/env bash`, `set -euo pipefail`. Origem pela variável `ARTE` (padrão o caminho das pré-condições). **O tipo vem dos bytes, nunca da extensão** (decisão 8): antes de converter, cada origem tem de começar com `FF D8 FF` (JPEG) ou `89 50 4E 47` (PNG), lido com `head -c 4 | xxd -p`; outra coisa → "não é imagem: <pose>/<id>" e sai com 1. Para cada id e pose: `sips -s format png -Z 192 <origem> --out <tmp>.png` e `cwebp -quiet -q 82 <tmp>.png -o <destino>.webp`; rosto: `sips -c <lado> <lado> --cropOffset <y> <x>` na padrão de 1024, com a tabela `RECORTE` por id (comece com `lado=560 y=90 x=232` para todos e ajuste o id cujo rosto sair cortado), depois `-Z 72` e `cwebp`. Arquivo de origem faltando: para com "falta: <pose>/<id>" e sai com 1, sem apagar o que já existe. Temporários numa pasta `mktemp -d` apagada no fim. No fim imprime o total em KB.

### `src/renderer/src/features/agents/AgentAvatar.tsx` (novo)
O componente do D4, com a assinatura de lá. Moldura: `overflow-hidden border border-line bg-bg-sunken`, raio `rounded-[var(--radius-panel)]` em 40, 56 e 64 e `rounded-[var(--radius-control)]` em 20 e 24; tamanhos `size-5`, `size-6`, `size-10`, `size-14`, `size-16`. `<img>` com `width`/`height` iguais ao tamanho, `draggable={false}`, `loading="lazy"` fora do 64, `data-agent-avatar={id}`, `data-agent-pose={pose efetiva}` (`'rosto'` em 20 e 24). Sem personagem: o selo de hoje (ícone do lucide na cor de anotação, `data-agent-badge={color}`) ou o quadrado com `Bot` do atendimento, no tamanho pedido, com o ícone de 14 em 20/24 e de 16 acima. `onError` troca para o selo, uma vez. Exporta também `useAvatarPose(size, pose)` só se precisar; nada de `style`.

### `docs/telas/personagens/README.md` (novo)
Frontmatter (`feature`, `data`, `semana`). Uma tabela com os 18 (id, bicho, papel, nome) e, para cada pose, a origem: serviço (OpenRouter), modelo `google/gemini-nano-banana-3` (decisão 8 do plan; não está gravado em `gerar_artes.py`, que o recebe por argumento), data (09/12/2026), o texto do pedido (o `COMUM` e o estilo `c2-massinha` de `gerar_artes.py`, e o texto de cada uma das três poses de `ESTADOS`, copiados palavra por palavra) e a referência usada (a imagem `c-fauna-massinha/atendente.png` para o estilo; a própria padrão para as poses). Uma seção "Redução para o app" com o comando do `scripts/personagens.sh`, os tamanhos e o total em KB. Nenhuma chave, nenhum segredo.

### `docs/specs/desktop-shell/design.md`
A regra do D17, palavra por palavra, em "Espaço, forma, movimento" logo depois da linha "Nenhuma sombra (`box-shadow` proibido)…"; e em "Telas", um parágrafo "**Automações com personagem.**" com os tamanhos (64 nos cartões, 56 no seletor, 40 no cartão do Assistente, 24 e 20 nos lugares pequenos), a regra da pose só em 64 e onde as imagens e a origem moram.

## Critérios de aceite
- **CA1** (R1) `test/personagens.test.ts`: `CHARACTER_IDS` é exatamente a lista do D1, na ordem; `CHARACTERS.length === 18`; `characterById('vendas')` → `{ bicho: 'Onça', papel: 'Vendas', nome: 'Jaci', jeito: 'Confiante e cordial, conduz a conversa até o próximo passo.', tipo: 'atendimento' }`; os 18 nomes e jeitos batem com a tabela da spec (o teste lê `docs/specs/agentes-personagem/spec.md` com `readFileSync` e compara as linhas da tabela); `tipo === 'atendimento'` só em `atendente`, `vendas`, `suporte`; `isCharacterId('dragao')` → `false`, `isCharacterId(7)` → `false`.
- **CA2** (R1, N5) `test/personagens.test.ts`: para cada id existem os 5 arquivos em `src/renderer/public/personagens/<id>/`; cada um começa com `RIFF` e tem `WEBP` nos bytes 8 a 11; a largura e a altura lidas do cabeçalho (VP8, VP8L ou VP8X) são 192 nas poses e 72 no rosto; a soma de todos os arquivos da pasta é ≤ 4 × 1024 × 1024 bytes (o teste imprime o total); nenhum arquivo passa de 40 KB.
- **CA3** (N1) `test/personagens.test.ts`: `characterImagePath('saude', 'chamando')` → `'personagens/saude/chamando.webp'`; `characterImagePath('saude', 'rosto')` → `'personagens/saude/rosto.webp'`; nenhum texto de `src/shared/personagens.ts` nem de `AgentAvatar.tsx` contém `http:`, `https:` ou `data:`.
- **CA4** (R11) `test/personagens.test.ts`: `characterAlt('atendente', 'trabalhando')` → `'Capivara, atendente, trabalhando'`; `characterAlt('atendente', 'padrao')` → `'Capivara, atendente'`; `characterAlt('juridico', 'chamando')` → `'Jabuti, jurídico, chamando'`.
- **CA5** (R6, R10) `test/renderer/agent-avatar.test.tsx` (`renderToStaticMarkup`): `size={64} character="atendente" pose="pausado"` → `src` termina em `personagens/atendente/pausado.webp`, `data-agent-pose="pausado"`, classe com `--radius-panel`; `size={24} pose="chamando"` → `src` termina em `rosto.webp`, `data-agent-pose="rosto"`, `alt="Capivara, atendente"`, classe com `--radius-control`; `size={20}` idem com `size-5`; `character={null}` com fallback de Automações `{ icon: 'list-checks', color: 'green' }` → nenhum `<img>` e `data-agent-badge="green"`; `character="dragao"` (forçado por `as never`) → o selo; fallback de atendimento → nenhum `<img>` e o ícone `Bot`; `decorative` → `alt=""` e `aria-hidden="true"`; nenhum HTML tem `style=`.
- **CA6** (R12, N4): `docs/telas/personagens/README.md` existe com as 18 linhas e os quatro textos de pedido; `grep -n "Imagem de personagem de agente é conteúdo" docs/specs/desktop-shell/design.md` acha uma linha; `bash apps/desktop/scripts/personagens.sh` roda duas vezes seguidas e a segunda não muda nenhum byte (`shasum` das 90 imagens antes e depois, iguais; o relatório traz os dois resumos).
- **CA8** (decisão 8): rodar o script com `ARTE` apontando para uma cópia em que um `<id>.png` foi trocado por um arquivo de texto → sai com 1 e a mensagem "não é imagem"; com as origens reais (JPEG com extensão `.png`) → converte os 90. O README registra `google/gemini-nano-banana-3`.
- **CA7** (N1, gates): os passos 6 e 7 do `gates.sh` passam com as 90 imagens no lugar (nenhuma está dentro de `src/renderer/src`); `pnpm --filter @meeting-scribe/desktop build` gera `out/renderer/personagens/atendente/padrao.webp`.

## Invariantes
- Nenhuma tela muda nesta tarefa: `AgentAvatar` ainda não é usado por ninguém (212 a 216 usam).
- Nenhuma imagem é baixada, gerada ou lida de fora do pacote em tempo de uso (N1).
- O personagem é só aparência: nada aqui toca permissão, modelo ou envio (N2).
- Agente antigo sem personagem fica igual: o fallback reproduz o selo e o quadrado de hoje.

## Fora de escopo
- Os campos nos tipos (210), as listas (212), os formulários (213) e os lugares pequenos (214).
- Gerar arte nova, animação ou tamanho além dos cinco (fora de escopo 1 e 2 da spec).

## Gates
- `cd ~/Documents/GitHub/meeting-scribe-personagem-209 && SMOKE_NO_SANDBOX=1 caffeinate -dimsu pnpm gates`
- Testes exigidos: `test/personagens.test.ts` (novo: CA1 a CA4, CA2 com o total), `test/renderer/agent-avatar.test.tsx` (novo: CA5).
- Conferência do smoke por arquivo (plan, "Gates"): `report.json` novo, PNGs = a vigente na main + 0, zero `"ok": false`.

## Relatório final
Arquivos criados e alterados; o total das 90 imagens em KB e o maior arquivo; a tabela `RECORTE` final e quais ids precisaram de ajuste; a checagem dos bytes de origem (quantos JPEG, quantos PNG); resultado dos gates com as contagens do smoke. Não commitar.
