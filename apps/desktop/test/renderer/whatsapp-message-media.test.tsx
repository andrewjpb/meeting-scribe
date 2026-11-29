// Balão de mídia do WhatsApp (contrato 175, CA1 a CA3 e CA5): renderizado com `react-dom/server` (sem DOM nos testes).
// Documento com "Abrir" e "Salvar…", só "Salvar…" fora da lista, o chip das mensagens antigas, a figurinha com "Baixar",
// imagem e áudio mostrados com a linha de ações e o estado "Salvo em ~/Downloads" com "Mostrar no Finder".
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'
import type { WhatsAppMedia, WhatsAppMessage } from '../../src/shared/whatsapp'
import { MessageMedia } from '../../src/renderer/src/features/whatsapp/MessageMedia'
import { mediaKey, OLD_MEDIA_TITLE, savedFiles, sessionBlobs, sessionTranscripts } from '../../src/renderer/src/features/whatsapp/media'

const message = (media: WhatsAppMedia, id = 'm9'): WhatsAppMessage => ({
  id,
  chatId: 'bruno@s.whatsapp.net',
  author: 'Bruno Lima',
  fromMe: false,
  at: 0,
  type: media.kind,
  text: '',
  media,
})
const pdf: WhatsAppMedia = { kind: 'document', mime: 'application/pdf', size: 319 * 1024, name: 'Proposta_Migracao_Tribecca_LAP.pdf', downloadable: true }
const html = (media: WhatsAppMedia, mine = false, id?: string): string => renderToStaticMarkup(<MessageMedia message={message(media, id)} mine={mine} />)

afterEach(() => {
  savedFiles.clear()
  sessionBlobs.clear()
  sessionTranscripts.clear()
})

describe('renderer: balão de mídia com Abrir, Salvar… e Mostrar no Finder (contrato 175)', () => {
  it('CA1: documento com o nome, o tamanho, "Abrir" e "Salvar…"; fora da lista só "Salvar…"; antigo continua chip', () => {
    const out = html(pdf)
    expect(out).toContain('data-wa-document')
    expect(out).toContain('Proposta_Migracao_Tribecca_LAP.pdf')
    expect(out).toContain('· 319 KB')
    expect(out).not.toContain('documento Proposta')
    expect(out).toContain('bg-bg-sunken')
    expect(out).toMatch(/data-wa-open=""[^>]*>.*?Abrir</)
    expect(out).toMatch(/data-wa-save=""[^>]*>.*?Salvar…</)
    expect(out).not.toContain('data-wa-saved')
    expect(out).not.toContain('data-wa-download')
    // No balão enviado o bloco fica em `--bg-raised`, com os mesmos botões.
    const mine = html(pdf, true)
    expect(mine).toContain('bg-bg-raised')
    expect(mine).toContain('data-wa-open')

    const script = html({ ...pdf, name: 'instalador.command', mime: null })
    expect(script).toContain('instalador.command')
    expect(script).toContain('data-wa-save=""')
    expect(script).not.toContain('data-wa-open')

    const old = html({ ...pdf, downloadable: false })
    expect(old).toContain(`title="${OLD_MEDIA_TITLE}"`)
    expect(old).not.toContain('data-wa-save=""')
    expect(old).not.toContain('data-wa-open')
  })

  it('CA5: já salvo (lista do main ao abrir a conversa) → "Salvo em ~/Downloads" e "Mostrar no Finder"; "Abrir" continua', () => {
    savedFiles.hydrate('bruno@s.whatsapp.net', [{ messageId: 'm9', saved: { name: 'Proposta_Migracao_Tribecca_LAP.pdf', folderLabel: '~/Downloads', at: 1 } }])
    const out = html(pdf)
    expect(out).toMatch(/<span role="status" data-wa-saved="true" class="text-12 text-text-muted">Salvo em ~\/Downloads<\/span>/)
    expect(out).toMatch(/data-wa-reveal=""[^>]*>.*?Mostrar no Finder</)
    expect(out).toContain('data-wa-open')
    expect(out).not.toContain('data-wa-save=""')
    // Outra mensagem da conversa não está salva.
    expect(html(pdf, false, 'm10')).toContain('data-wa-save=""')
    // Nenhum caminho além da pasta com `~`.
    expect(out).not.toMatch(/\/Users\//)
  })

  it('CA2 e CA3: figurinha e imagem baixam no "Baixar"; a figurinha fica só inline, a imagem ganha "Abrir" e "Salvar…"', () => {
    const sticker: WhatsAppMedia = { kind: 'sticker', mime: 'image/webp', size: 18 * 1024, name: null, downloadable: true }
    const before = html(sticker, false, 'm10')
    expect(before).toContain('data-wa-download')
    expect(before).toContain('Baixar')
    expect(before).not.toContain('data-wa-open')

    const bytes = new Blob([new Uint8Array(4)], { type: 'image/webp' })
    sessionBlobs.put(mediaKey('bruno@s.whatsapp.net', 'm10'), bytes)
    const shown = html(sticker, false, 'm10')
    expect(shown).toContain('data-wa-image')
    expect(shown).toContain('max-h-[160px]')
    // Figurinha mostrada fica só inline (mockup 04): sem "Abrir" nem "Salvar…".
    expect(shown).not.toContain('data-wa-open')
    expect(shown).not.toContain('data-wa-save=""')
    expect(shown).not.toContain('data-wa-download')

    const image: WhatsAppMedia = { kind: 'image', mime: 'image/jpeg', size: 1024, name: null, downloadable: true }
    sessionBlobs.put(mediaKey('bruno@s.whatsapp.net', 'm8'), new Blob([new Uint8Array(4)], { type: 'image/jpeg' }))
    // Recebido: o `ActionButton`; enviado: a variante na cor do texto do balão com a borda a 35%.
    const received = html(image, false, 'm8')
    expect(received).toContain('max-h-[320px]')
    expect(received).toMatch(/data-wa-open=""[^>]*class="[^"]*border-line-strong/)
    const sent = html(image, true, 'm8')
    expect(sent).toMatch(/data-wa-open=""[^>]*class="[^"]*border-current\/35/)
    expect(sent).not.toMatch(/data-wa-open=""[^>]*class="[^"]*border-line-strong/)
  })

  it('CA3: áudio mostrado → "Transcrever" primeiro, na mesma linha de "Abrir" e "Salvar…"', () => {
    const audio: WhatsAppMedia = { kind: 'audio', mime: 'audio/ogg; codecs=opus', size: 1024, name: null, downloadable: true, seconds: 42 }
    const key = mediaKey('bruno@s.whatsapp.net', 'm7')
    sessionTranscripts.set(key, null)
    expect(html(audio, true, 'm7')).not.toContain('data-wa-file-actions')
    sessionBlobs.put(key, new Blob([new Uint8Array(4)], { type: 'audio/ogg' }))
    const out = html(audio, true, 'm7')
    const row = out.slice(out.indexOf('data-wa-file-actions'))
    expect(row.indexOf('data-wa-transcribe')).toBeGreaterThan(-1)
    expect(row.indexOf('data-wa-transcribe')).toBeLessThan(row.indexOf('data-wa-open'))
    expect(row.indexOf('data-wa-open')).toBeLessThan(row.indexOf('data-wa-save=""'))
    // Já transcrito: o texto aparece e o botão sai.
    sessionTranscripts.set(key, 'Oi, tudo certo para amanhã?')
    const done = html(audio, true, 'm7')
    expect(done).toContain('data-wa-transcript')
    expect(done).not.toContain('data-wa-transcribe=')
  })
})
