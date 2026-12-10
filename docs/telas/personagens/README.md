---
feature: agentes-personagem
data: 2026-12-09
semana: 2026-W50
---

# Personagens dos agentes: origem das artes (R12)

As 72 artes de origem (18 personagens × 4 poses, 1024 × 1024) ficam fora do repositório, em
`~/Documents/LAP/Entregas/meeting-scribe/2026-W50-agentes-personagem/arte/`, nas pastas `c2-massinha` (pose padrão),
`c2-trabalhando`, `c2-pausado` e `c2-chamando`, com o nome `<id>.png`. O conteúdo é JPEG, apesar da extensão. O app só
leva a versão reduzida (abaixo), e nenhuma imagem é gerada, baixada ou lida de fora do pacote em tempo de uso (N1). O
personagem é só aparência: não muda permissão, modelo nem envio de nada (N2).

## Origem

Todas as 72 artes vieram do mesmo lugar, pelo roteiro `gerar_artes.py` (na pasta da entrega, acima de `arte/`):

| Campo | Valor |
|---|---|
| Serviço | OpenRouter (`/api/v1/chat/completions`, `modalities: ["image", "text"]`, `aspect_ratio: "1:1"`) |
| Modelo | `google/gemini-nano-banana-3` (o roteiro recebe o modelo por argumento; ver a decisão 8 do plan) |
| Data | 09/12/2026 |
| Referência da pose padrão | a imagem `c-fauna-massinha/atendente.png`, só como referência de estilo |
| Referência das outras três poses | a pose padrão do próprio personagem (`c2-massinha/<id>.png`) |

### Os personagens

`bicho (inglês)` e `papel (inglês)` são os valores que entram no pedido no lugar de `{bicho}` e `{papel}`.

| Id | Bicho | Papel | Nome | bicho (inglês) | papel (inglês) |
|---|---|---|---|---|---|
| atendente | Capivara | Atendimento | Capi | capybara | a customer-service attendant wearing a small headset with microphone |
| triagem | Tamanduá | Triagem | Tadeu | giant anteater | a sorter holding a small stack of labeled envelopes |
| pesquisa | Tucano | Pesquisa | Tuca | toco toucan | a researcher holding a magnifying glass |
| agenda | Beija-flor | Agenda | Bia | hummingbird | a personal secretary holding a small desk calendar |
| redacao | Arara | Redação | Lara | scarlet macaw drawn in the navy and blue palette | a writer holding a pencil and a notepad |
| analise | Coruja | Análise | Cora | burrowing owl | a data analyst wearing round glasses and holding a small tablet that shows a tiny bar chart, no headset |
| vendas | Onça | Vendas | Jaci | jaguar | a salesperson wearing a blazer, with a small target-and-arrow pin on the lapel |
| financeiro | Tatu | Financeiro | Tito | armadillo | a finance assistant holding a small calculator |
| suporte | Sagui | Suporte | Gui | marmoset monkey | a tech-support helper holding a small wrench |
| reunioes | Boto | Reuniões | Beto | river dolphin (boto) colored only in navy, royal blue and light blue, absolutely no pink | a meeting note-taker holding a small notebook and a pen, with a tiny lapel microphone clipped to the collar, no headset |
| social | Lobo-guará | Redes | Guto | maned wolf | a social-media helper holding a small megaphone |
| ensino | Preguiça | Ensino | Lia | sloth | a teacher holding an open book |
| juridico | Jabuti | Jurídico | Joca | red-footed tortoise (jabuti) | a legal assistant holding a small balance scale |
| compras | Quati | Compras | Quim | coati (quati) with a ringed tail | a purchasing helper holding a small paper shopping bag |
| saude | Garça | Saúde | Graça | great egret (white heron) | a health assistant with a small stethoscope around the neck |
| pessoas | Mico-leão-dourado | Pessoas | Mica | golden lion tamarin | a people-and-HR helper wearing a small ID badge on a lanyard and holding a clipboard |
| viagens | Anta | Viagens | Nina | lowland tapir (anta) | a travel helper holding a small suitcase and a boarding pass |
| geral | Bem-te-vi | Geral | Bento | great kiskadee bird (bem-te-vi) with an amber chest | a general personal assistant with a tiny four-point spark pin on the collar |

### Pedido da pose padrão (`c2-massinha`)

O estilo `c2-massinha` seguido do `COMUM` de `gerar_artes.py`, com `{fundo}` = `light blue #DCE6F7`, palavra por palavra:

> Use the attached image ONLY as the style reference: same soft 3D clay / matte plasticine material, same chunky rounded modeling, same gentle studio light, same camera angle and same scale. Create a NEW character in exactly that style: a stylized {bicho}, {papel}. Do NOT copy the headset or any accessory from the reference: the character wears and holds only what its own role describes. Framing identical to the reference: head and upper torso only, cropped at the chest by the bottom edge, character centered and filling about 75 percent of the frame, no ground, no cast shadow on the floor, no full body. The animal keeps its natural fur or feather color in soft muted tones; the clothing is navy and royal blue with an off-white collar. Square 1:1 avatar icon of a single character, centered, head and shoulders bust, turned slightly three-quarters toward the viewer, calm friendly confident expression. Plain solid flat background in a single color ({fundo}), filling the whole square edge to edge. Strictly limited palette: deep navy #13265A, royal blue #2F57B3, light blue #DCE6F7, off-white #F6F8FC, and one small warm accent in amber #F2A541. No text, no letters, no numbers, no logo, no frame, no border, no watermark, no speech bubble. Original character design, not based on any existing mascot or brand.

### Pedido das outras três poses

O mesmo texto para as três, com `{estado}` trocado pelo texto de `ESTADOS` da pose, palavra por palavra:

> The attached image shows a character. Recreate EXACTLY the same character: same species, same face, same colors, same soft 3D clay material, same clothes, same accessory, same framing (head and upper torso, cropped at the chest), same plain light blue background, same light. Change ONLY the pose and expression: the character is now {estado}. No text, no letters, no symbols floating in the air, no speech bubble, no frame, no watermark.

| Pose | Pasta | `{estado}` |
|---|---|---|
| trabalhando | `c2-trabalhando` | busy at work: leaning slightly forward, eyes focused down on what it holds, a small concentrated smile, actively using its own accessory |
| pausado | `c2-pausado` | resting: eyes gently closed, head tilted a little to one side, relaxed peaceful smile, arms down, as if taking a short nap while standing |
| chamando | `c2-chamando` | asking for the user's attention: looking straight at the viewer with raised eyebrows and a friendly worried expression, one hand raised in a small wave |

## Redução para o app

```bash
bash apps/desktop/scripts/personagens.sh   # ARTE=<pasta> troca a origem
```

O roteiro confere as 72 origens antes de converter qualquer uma: o tipo vem dos 4 primeiros bytes (JPEG `FF D8 FF` ou
PNG `89 50 4E 47`), nunca da extensão; arquivo faltando ou que não é imagem para o roteiro sem apagar nada. Depois grava
em `apps/desktop/src/renderer/public/personagens/<id>/` (fora de `src/renderer/src`, que os passos 6 e 7 dos gates leem):

| Arquivo | Tamanho | Como |
|---|---|---|
| `padrao.webp`, `trabalhando.webp`, `pausado.webp`, `chamando.webp` | 192 × 192 | `sips -s format png -Z 192` e `cwebp -q 82` |
| `rosto.webp` | 72 × 72 | recorte quadrado da pose padrão de 1024 (`sips -c <lado> <lado> --cropOffset <y> <x>`, tabela `RECORTE` no roteiro), `sips -Z 72` e `cwebp -q 82` |

Total: 90 imagens, 318 KB (325.608 bytes) em 09/12/2026; a maior, `analise/trabalhando.webp`, com 5,3 KB. O teto da
N5 é 4 MB. Rodar o roteiro de novo com as mesmas origens não muda nenhum byte.
