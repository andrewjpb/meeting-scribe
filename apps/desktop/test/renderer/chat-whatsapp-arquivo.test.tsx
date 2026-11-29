// Contrato 176 (CA2, CA4, mockup 05): o cartão `whatsapp-arquivo` renderizado com `react-dom/server` (sem DOM nos testes):
// o título, a linha do arquivo, a nota, "Abrir" e "Salvar…", o estado salvo com "Mostrar no Finder" e o erro gravado. Os
// cliques (conferidos no código em `test/assistant-whatsapp-arquivo.test.ts`) vão direto aos `scribe:whatsapp-file-*`.
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import type { WhatsAppFileAction } from '../../src/shared/assistant'
import { ActionCards } from '../../src/renderer/src/features/chat/ActionCards'

const card = (patch: Partial<WhatsAppFileAction> = {}): WhatsAppFileAction => ({
  id: 'a1',
  status: 'proposed',
  result: null,
  kind: 'whatsapp-arquivo',
  chatId: '5511922220000@s.whatsapp.net',
  messageId: 'm9',
  name: 'Proposta_Migracao_Tribecca_LAP.pdf',
  mediaKind: 'document',
  size: 319 * 1024,
  chatName: 'Bruno Lima',
  note: 'Proposta de migração enviada ontem às 12:58.',
  savedFolderLabel: null,
  error: null,
  ...patch,
})
const html = (action: WhatsAppFileAction): string =>
  renderToStaticMarkup(
    <MemoryRouter>
      <ActionCards chatId="c1" index={1} actions={[action]} />
    </MemoryRouter>,
  )

describe('renderer: cartão do arquivo do WhatsApp no Assistente (contrato 176)', () => {
  it('proposto: título com o celular, o nome, "· 319 KB · Bruno Lima", a nota, "Abrir" e "Salvar…" de 28 px', () => {
    const out = html(card())
    expect(out).toContain('data-chat-action="whatsapp-arquivo"')
    expect(out).toContain('data-chat-action-status="proposed"')
    expect(out).toContain('lucide-smartphone')
    expect(out).toContain('Arquivo do WhatsApp')
    expect(out).toContain('lucide-file-text')
    expect(out).toMatch(/<span data-chat-file-name="true" class="font-medium text-title">Proposta_Migracao_Tribecca_LAP.pdf<\/span>/)
    expect(out).toContain('· 319 KB')
    expect(out).toContain('· Bruno Lima')
    expect(out).toMatch(/data-chat-file-note="true" class="text-13[^"]*">Proposta de migração enviada ontem às 12:58.</)
    expect(out).toMatch(/data-chat-file-open=""[^>]*class="[^"]*h-7[^"]*"[^>]*>.*?Abrir</)
    expect(out).toMatch(/data-chat-file-save=""[^>]*>.*?Salvar…</)
    expect(out).not.toContain('data-chat-file-saved')
    expect(out).not.toContain('data-chat-file-reveal')
    expect(out).not.toContain('role="alert"')
    // Sem "Descartar" e sem nenhum caminho de arquivo.
    expect(out).not.toContain('Descartar')
    expect(out).not.toMatch(/\/Users\//)
  })

  it('salvo: "Salvo em ~/Downloads" (12, muted, status) e "Mostrar no Finder" no lugar do "Salvar…"; "Abrir" continua', () => {
    const out = html(card({ status: 'done', result: 'Salvo', savedFolderLabel: '~/Downloads' }))
    expect(out).toContain('data-chat-action-status="done"')
    expect(out).toMatch(/<span role="status" data-chat-file-saved="true" class="text-12 text-text-muted">Salvo em ~\/Downloads<\/span>/)
    expect(out).toMatch(/data-chat-file-reveal=""[^>]*>.*?Mostrar no Finder</)
    expect(out).toContain('data-chat-file-open')
    expect(out).not.toContain('data-chat-file-save=""')
  })

  it('aberto (`done` sem pasta): continua com "Abrir" e "Salvar…"', () => {
    const out = html(card({ status: 'done', result: 'Aberto' }))
    expect(out).toContain('data-chat-file-open')
    expect(out).toContain('data-chat-file-save=""')
  })

  it('falhou: a frase gravada em 12 `--rec`, com as ações', () => {
    const out = html(card({ status: 'failed', error: 'O Mac não conseguiu abrir o arquivo.' }))
    expect(out).toMatch(/<p role="alert" data-chat-action-failure="true" class="text-12 text-rec">O Mac não conseguiu abrir o arquivo.<\/p>/)
    expect(out).toContain('data-chat-file-open')
    expect(out).toContain('data-chat-file-save=""')
  })

  it('fora da lista do "Abrir" (instalador.command): só "Salvar…"; salvo, "Salvo em …" e "Mostrar no Finder"', () => {
    const out = html(card({ name: 'instalador.command', mediaKind: 'document' }))
    expect(out).toContain('instalador.command')
    expect(out).not.toContain('data-chat-file-open')
    expect(out).toContain('data-chat-file-save=""')
    const saved = html(card({ name: 'instalador.command', status: 'done', result: 'Salvo', savedFolderLabel: '~/Downloads' }))
    expect(saved).not.toContain('data-chat-file-open')
    expect(saved).toContain('Salvo em ~/Downloads')
    expect(saved).toContain('data-chat-file-reveal')
  })

  it('figurinha e imagem com o ícone do tipo; sem tamanho e sem nota, só o nome e a conversa', () => {
    expect(html(card({ mediaKind: 'sticker', name: 'figurinha.webp' }))).toContain('lucide-sticker')
    const out = html(card({ mediaKind: 'image', name: 'foto.jpg', size: null, note: null }))
    expect(out).toContain('lucide-image')
    expect(out).not.toContain(' KB')
    expect(out).not.toContain('data-chat-file-note')
  })
})
