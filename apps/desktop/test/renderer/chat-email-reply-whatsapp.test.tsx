// Contrato 177 (CA4, mockup 06): a linha do anexo do WhatsApp no cartão `email-resposta`, renderizada com
// `react-dom/server`: o ícone do tipo no lugar do clipe, "pedido" (muted) → (faint) "WhatsApp · Bruno Lima / nome" (text)
// "· tamanho" (faint), a origem que encolhe antes do nome e o `title` com tudo. A linha da pasta continua a mesma.
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import type { EmailReplyAction, EmailReplyAttachment } from '../../src/shared/assistant'
import { ActionCards } from '../../src/renderer/src/features/chat/ActionCards'

const WHATSAPP: EmailReplyAttachment = {
  id: '0123456789abcdef',
  source: 'whatsapp',
  chatId: '5511922220000@s.whatsapp.net',
  messageId: 'm9',
  mediaKind: 'document',
  name: 'Proposta_Migracao_Tribecca_LAP.pdf',
  relPath: 'Proposta_Migracao_Tribecca_LAP.pdf',
  folderLabel: 'WhatsApp · Bruno Lima',
  bytes: 319 * 1024,
  requested: 'proposta da Tribecca',
}
const card = (attachments: EmailReplyAttachment[]): EmailReplyAction => ({
  id: 'a1',
  status: 'proposed',
  result: null,
  kind: 'email-resposta',
  accountId: '0a1b2c3d-1111-4222-8333-444455556666',
  account: 'andrew.teste@lap.example',
  messageId: '3',
  mailbox: null,
  inReplyTo: null,
  to: ['michel@cliente.example'],
  toLabel: 'Michel <michel@cliente.example>',
  subject: 'Re: Proposta de migração da Tribecca',
  text: 'Oi, Michel.',
  attachments,
  missing: [],
})
const html = (action: EmailReplyAction): string =>
  renderToStaticMarkup(
    <MemoryRouter>
      <ActionCards chatId="c1" index={1} actions={[action]} />
    </MemoryRouter>,
  )
const rowOf = (out: string, id: string): string => {
  const start = out.indexOf(`data-email-reply-attachment="${id}"`)
  expect(start).toBeGreaterThan(-1)
  return out.slice(out.lastIndexOf('<li', start), out.indexOf('</li>', start))
}

describe('renderer: anexo do WhatsApp no cartão de resposta (contrato 177)', () => {
  it('a linha do mockup 06: ícone do documento, pedido muted, seta faint, origem e nome em text, tamanho faint', () => {
    const row = rowOf(html(card([WHATSAPP])), WHATSAPP.id)
    expect(row).toContain('data-email-reply-source="whatsapp"')
    expect(row).toContain('lucide-file-text')
    expect(row).not.toContain('lucide-paperclip')
    expect(row).toMatch(/class="[^"]*text-text-muted[^"]*">proposta da Tribecca</)
    expect(row).toMatch(/class="[^"]*text-text-faint[^"]*">→</)
    expect(row).toMatch(/data-email-reply-origin="true" class="[^"]*text-text[^"]*">WhatsApp · Bruno Lima</)
    expect(row).toMatch(/data-email-reply-name="true" class="[^"]*text-text[^"]*">Proposta_Migracao_Tribecca_LAP.pdf</)
    expect(row).toMatch(/class="[^"]*text-text-faint[^"]*">· 319 KB</)
    expect(row).toContain('title="proposta da Tribecca → WhatsApp · Bruno Lima / Proposta_Migracao_Tribecca_LAP.pdf · 319 KB"')
    // Nenhum caminho de arquivo.
    expect(row).not.toMatch(/\/Users\//)
  })

  it('quando não cabe, a origem encolhe antes do nome (shrink maior), e o tamanho não encolhe', () => {
    const row = rowOf(html(card([WHATSAPP])), WHATSAPP.id)
    const origin = /data-email-reply-origin="true" class="([^"]*)"/.exec(row)?.[1] ?? ''
    const name = /data-email-reply-name="true" class="([^"]*)"/.exec(row)?.[1] ?? ''
    expect(origin).toContain('shrink-[1000]')
    expect(origin).toContain('truncate')
    expect(name).toContain('truncate')
    expect(name).not.toMatch(/shrink-\[/)
    expect(row).toMatch(/class="shrink-0 text-text-faint">· 319 KB</)
  })

  it('ícone pelo tipo da mídia (imagem); sem pedido, sem a seta', () => {
    const row = rowOf(html(card([{ ...WHATSAPP, mediaKind: 'image', requested: null }])), WHATSAPP.id)
    expect(row).toContain('lucide-image')
    expect(row).not.toContain('→')
  })

  it('a linha da pasta (e a do cartão antigo, sem `source`) continua com o clipe e "pasta/caminho"', () => {
    const pasta: EmailReplyAttachment = { id: 'fedcba9876543210', name: 'c.pdf', relPath: 'Contratos/c.pdf', folderLabel: 'Documentos LAP', bytes: 1000, requested: null }
    const out = html(card([pasta, WHATSAPP]))
    const row = rowOf(out, pasta.id)
    expect(row).toContain('lucide-paperclip')
    expect(row).toContain('title="Documentos LAP/Contratos/c.pdf"')
    expect(row).not.toContain('data-email-reply-source')
    expect(out).toContain('data-email-reply-attachments="2"')
  })
})
