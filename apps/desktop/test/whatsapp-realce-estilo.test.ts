// Contrato 230 (adendo 1, CA10): a faixa de realce da mensagem pedida pela navegação, em base.css. Fica fora de
// `test/renderer/` porque lê o CSS do disco (o `?raw` de CSS chega vazio no vitest).
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const CSS = readFileSync(resolve(__dirname, '../src/renderer/src/design/base.css'), 'utf8')
const REGRA = /\[data-whatsapp-message-foco\]\s*\{([^}]*)\}/.exec(CSS)?.[1] ?? ''

describe('a faixa do realce em base.css (contrato 230, CA10)', () => {
  it('CA10: fundo do token --hl, na largura inteira da conversa, sem cor literal, sombra, raio nem animação', () => {
    expect(REGRA).toMatch(/background:\s*var\(--hl\);/)
    // A faixa passa por cima do `px-5` (20 px) da lista: de ponta a ponta da conversa.
    expect(REGRA).toMatch(/margin-inline:\s*-20px;/)
    expect(REGRA).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i)
    expect(REGRA).not.toMatch(/shadow|radius|animation|transition/)
    // Só uma regra com o atributo (nenhuma no balão, que não muda de cor) e nenhuma exceção de movimento reduzido.
    expect(CSS.match(/data-whatsapp-message-foco/g)).toHaveLength(1)
  })
})
