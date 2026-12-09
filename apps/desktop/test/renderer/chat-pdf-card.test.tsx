// Contrato 199 (CA10, mockup 07): o cartão `pdf-baixar` renderizado com `react-dom/server` (sem DOM nos testes): o
// cabeçalho, o site, o endereço inteiro (nunca encurtado), a nota, "Baixar e ler" e "Descartar"; feito, "Anexado: …" e o
// chip com o tamanho, sem o botão; com falha, a frase e "Tentar de novo". Nada de estilo inline nem diálogo.
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import type { ChatActionPdfBaixar } from '../../src/shared/assistant'
import { ActionCards } from '../../src/renderer/src/features/chat/ActionCards'

const LONG_URL = `https://ex.com/${'pasta/'.repeat(40)}${'x'.repeat(300 - 'https://ex.com/'.length - 'pasta/'.length * 40 - '.pdf'.length)}.pdf`

const card = (patch: Partial<ChatActionPdfBaixar> = {}): ChatActionPdfBaixar => ({
  id: 'p1',
  status: 'proposed',
  result: null,
  kind: 'pdf-baixar',
  url: LONG_URL,
  site: 'ex.com',
  note: 'WhatsApp · Instituto Exemplo',
  attachment: null,
  error: null,
  ...patch,
})

const html = (action: ChatActionPdfBaixar): string =>
  renderToStaticMarkup(
    <MemoryRouter>
      <ActionCards chatId="c1" index={1} actions={[action]} />
    </MemoryRouter>,
  )

describe('renderer: o cartão do PDF por link (contrato 199)', () => {
  it('proposto: o título, o site, o endereço inteiro de 300 caracteres, a nota, "Baixar e ler" e "Descartar"', () => {
    expect(LONG_URL).toHaveLength(300)
    const out = html(card())
    expect(out).toContain('data-chat-action="pdf-baixar"')
    expect(out).toContain('data-pdf-card="proposed"')
    expect(out).toContain('Baixar e ler o PDF')
    expect(out).toContain('lucide-file-down')
    expect(out).toContain('ex.com')
    expect(out).toContain(`data-pdf-url="${LONG_URL}"`)
    expect(out).toContain(`>${LONG_URL}</span>`)
    expect(out).toMatch(/data-pdf-url="[^"]*"[^>]*class="[^"]*break-all/)
    expect(out).not.toContain('…')
    expect(out).toContain('WhatsApp · Instituto Exemplo')
    expect(out).toMatch(/data-action="chat-action-pdf-baixar"[^>]*>.*?Baixar e ler<\/span>/)
    expect(out).not.toMatch(/data-action="chat-action-pdf-baixar"[^>]*disabled=""/)
    expect(out).toContain('data-action="chat-action-dismiss"')
    expect(out).toContain('Descartar')
    expect(out).not.toContain('style=')
    expect(out).not.toContain('role="dialog"')
  })

  it('feito: "Anexado: a.pdf", o chip com o tamanho e nenhum "Baixar e ler"', () => {
    const out = html(card({ status: 'done', result: 'Anexado: a.pdf', attachment: { id: '0123456789abcdef', name: 'a.pdf', kind: 'pdf', size: 2.4 * 1024 * 1024 } }))
    expect(out).toContain('data-pdf-card="done"')
    expect(out).toContain('Anexado: a.pdf')
    expect(out).toContain('data-pdf-attachment="0123456789abcdef"')
    expect(out).toContain('lucide-file-text')
    expect(out).toContain('2,4 MB')
    expect(out).not.toContain('chat-action-pdf-baixar')
    expect(out).not.toContain('chat-action-dismiss')
    expect(out).not.toContain('Tirar o anexo')
    expect(out).toContain(`data-pdf-url="${LONG_URL}"`)
    expect(out).not.toContain('style=')
    expect(out).not.toContain('role="dialog"')
  })

  it('falhou: "Não é um PDF." e "Tentar de novo" (o mesmo botão), com "Descartar"', () => {
    const out = html(card({ status: 'failed', error: 'Não é um PDF.' }))
    expect(out).toContain('data-pdf-card="failed"')
    expect(out).toContain('Não é um PDF.')
    expect(out).toContain('role="alert"')
    expect(out).toMatch(/data-action="chat-action-pdf-baixar"[^>]*>.*?Tentar de novo<\/span>/)
    expect(out).toContain('Descartar')
    expect(out).not.toContain('O arquivo é baixado para este Mac')
    expect(out).not.toContain('style=')
    expect(out).not.toContain('role="dialog"')
  })

  it('sem nota, sem a linha da nota; descartado, "Descartado" sem botões', () => {
    expect(html(card({ note: null }))).not.toContain('data-pdf-note')
    const out = html(card({ status: 'dismissed', result: 'Descartado' }))
    expect(out).toContain('Descartado')
    expect(out).not.toContain('chat-action-pdf-baixar')
  })
})
