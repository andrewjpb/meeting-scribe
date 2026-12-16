# Contrato 241 — Prompt do Assistente: os blocos novos e as regras de conduta do atendimento

Feature: assistente-edita-atendimento · Wave: 2 · Depende de: 237 e 238 (na integração da wave 1)
Requisitos da spec: R10, R13–R17 e o ensino dos blocos de R1 (238) e R7–R9 (239). Caminhos relativos a `apps/desktop/`.

## Superfície
- `src/main/claude-cli/chat.ts`: a linha dos tipos de bloco (~279), os exemplos (~306, ~309), a regra do atendimento
  (~343) e a descrição das AUTOMAÇÕES (~263).
- Teste novo: `test/assistant-prompt-atendimento.test.ts` (asserções sobre o texto do prompt montado).
- NÃO tocar nenhum outro arquivo (o 239 roda em paralelo em `shared/assistant.ts`, `chat/actions.ts`, `chat/store.ts`,
  `index.ts` e no renderer).

## Formatos que o prompt ensina (fixados pelos contratos 238 e 239)
- Editar: `{"tipo":"atendimento-agente-editar","agente":"<nome atual>","nome"?,"regras"?,"tom"?,"nunca"?,"modelo"?}`
  com `modelo` em `haiku|sonnet`; só os campos que mudam; `regras` é o texto COMPLETO novo (não só o trecho acrescentado);
  `tom`/`nunca` com `""` apagam o campo.
- Conversa: o bloco `atendimento-conversa` de hoje, com `acao` também `retomar` e `pausa-resposta`; em `ligar`, `retomar`
  (booleano, opcional); em `pausa-resposta`, `pausaResposta` (inteiro 0–1440; 0 = não pausar), obrigatório.

## Critérios de aceite (cada um é uma frase do prompt verificável no teste)
- CA1. A linha dos tipos de bloco lista `atendimento-agente-editar`, e há um exemplo curto de cada formato acima
  (editar regras; `ligar` com `retomar`; `retomar`; `pausa-resposta` com 0).
- CA2 (R13). Antes de afirmar se um agente existe, o que ele faz, o que as regras dizem ou por que não respondeu, o
  Assistente consulta a seção "Atendimento no WhatsApp" das fontes (regras do agente e os últimos atendimentos de cada
  conversa, com o motivo); sem a informação nas fontes, diz que não sabe em vez de afirmar.
- CA3 (R14). O Assistente não diz que um cartão faz o que ele não faz; o prompt diz explicitamente: "ligar" sozinho não
  tira a pausa (use `retomar: true` no `ligar` ou a ação `retomar`), e retomar não envia nada nem responde o que chegou
  durante a pausa.
- CA4 (R15). Não muda no bloco uma opção que o dono não pediu (exemplo citado: "apresenta-se como assistente"); se uma
  mudança for necessária, pergunta antes.
- CA5 (R16). Ao criar um agente ou ligar uma conversa, avisa em uma frase que as mensagens que já chegaram não serão
  respondidas.
- CA6 (R17). Não atribui ao dono vínculo com empresa que ele não declarou; na dúvida usa só o nome do dono ou pergunta.
- CA7 (R10). Quando a conversa atendida é com um robô ou atendimento automático, sugere `pausa-resposta` com 0 e explica
  em uma frase: o robô responde antes de dar tempo de retomar.
- CA8. Para mudar um agente que já existe, usa `atendimento-agente-editar` (nunca um `atendimento-agente-criar` com o
  mesmo nome); a frase antiga que dizia que o Assistente não edita agente (se houver) sai.
- CA9. O prompt continua dentro do tamanho atual + 3500 caracteres no máximo (medir antes e depois no teste).
- CA10. Testes em `test/assistant-prompt-atendimento.test.ts` cobrindo CA1–CA9 por presença de trechos-chave (não pelo
  texto inteiro).

## Invariantes
- Nada do prompt fora do atendimento muda. Os testes que já existem do prompt continuam passando.

## Fora de escopo
- Implementar os blocos (238, 239). Fontes (237). Envio (240). Agente falso e smoke (242).

## Gates
`pnpm --filter @meeting-scribe/desktop typecheck`, `lint`, `test`, `build`, todos verdes. Não rodar smoke. Não commitar.

## Adendo 1 (16/12/2026, depois da revisão cega)

- **Exceção à regra "só proponha cartões quando a pessoa pedir":** quando a conversa atendida é com um robô ou
  atendimento automático e a pessoa está tratando do atendimento dessa conversa (ligar, criar agente, perguntar por que
  não respondeu), o Assistente pode propor por conta própria o cartão `pausa-resposta` com 0, explicando por quê. É a
  única exceção; continua valendo um cartão de atendimento por resposta (com outro cartão, a sugestão vai no texto).
- **CA3 corrigido para bater com o 239:** numa conversa pausada, o `ligar` já vem com "Retomar agora" marcado
  (`retomar: true`) e tira a pausa; para manter a pausa, `retomar: false`. O Assistente nunca diz que a pausa continua
  sem `retomar: false` no bloco.
- **Regras cortadas na fonte:** ao escrever `regras`, devolver as quebras de linha onde a fonte mostra " / "; se as
  regras terminam em "(cortado)", não reescrever `regras`: avisar que essa parte se edita em Automações › Atendimento.
