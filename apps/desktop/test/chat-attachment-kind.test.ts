// Contrato 195 (assistente-anexos D2, CA1 e CA2): o tipo do anexo pelos bytes, a extensão só desempatando e denunciando
// o disfarce; e as regras puras de nome e tamanho de `shared/chat-attachments.ts`.
import { describe, expect, it } from 'vitest'
import { classifyAttachment } from '../src/main/chat/attachment-kind'
import { zipEntryNames, zipEntryText } from '../src/main/chat/xlsx-text'
import { attachmentDisplayName, attachmentExt, attachmentSizeLabel } from '../src/shared/chat-attachments'
import { DOCX, M4A, MP3, MP4, ODT, OLE, PLAIN_ZIP, PPTX, RTF, WEBM, XLSX, zip } from './fixtures/attachment-bytes'
import { PNG, SVG } from './fixtures/media-bytes'

const PDF = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF\n', 'latin1')
const CSV = Buffer.from('nome;valor\nCafé;3,50\n', 'utf8')

describe('classifyAttachment (contrato 195, CA1)', () => {
  it.each([
    ['a.pdf', PDF, { ok: true, kind: 'pdf', ext: 'pdf' }],
    ['foto.jpeg', PNG, { ok: true, kind: 'imagem', ext: 'png' }],
    ['doc.docx', DOCX, { ok: true, kind: 'word', ext: 'bin' }],
    ['plan.xlsx', XLSX, { ok: true, kind: 'planilha', ext: 'bin' }],
    ['texto.odt', ODT, { ok: true, kind: 'word', ext: 'bin' }],
    ['velho.doc', OLE, { ok: true, kind: 'word', ext: 'bin' }],
    ['velho.xls', OLE, { ok: false, error: 'tipo' }],
    ['nota.rtf', RTF, { ok: true, kind: 'word', ext: 'bin' }],
    ['dados.csv', CSV, { ok: true, kind: 'texto', ext: 'bin' }],
    ['dados.csv', Buffer.from('a,b\n\0c,d\n', 'latin1'), { ok: false, error: 'tipo' }],
    ['sem-ext', Buffer.from('só texto', 'utf8'), { ok: false, error: 'tipo' }],
    ['audio.m4a', M4A, { ok: true, kind: 'audio', ext: 'bin' }],
    ['voz.mp3', MP3, { ok: true, kind: 'audio', ext: 'bin' }],
    ['clip.mp4', MP4, { ok: false, error: 'tipo' }],
    ['apres.pptx', PPTX, { ok: false, error: 'tipo' }],
    ['slides.key', PLAIN_ZIP, { ok: false, error: 'tipo' }],
    ['pacote.zip', PLAIN_ZIP, { ok: false, error: 'tipo' }],
    ['planilha.numbers', PLAIN_ZIP, { ok: false, error: 'tipo' }],
    ['video.webm', WEBM, { ok: false, error: 'tipo' }],
  ] as const)('%s', (name, bytes, expected) => {
    expect(classifyAttachment(name, new Uint8Array(bytes))).toEqual(expected)
  })

  it('texto com UTF-8 inválido não é texto; ODS (outro mimetype) não é Word', () => {
    expect(classifyAttachment('dados.txt', new Uint8Array([0x61, 0xc3, 0x28]))).toEqual({ ok: false, error: 'tipo' })
    const ods = zip({ mimetype: 'application/vnd.oasis.opendocument.spreadsheet', 'content.xml': '<x/>' })
    expect(classifyAttachment('conta.ods', ods)).toEqual({ ok: false, error: 'tipo' })
  })
})

describe('classifyAttachment: disfarce (contrato 195, CA2)', () => {
  it.each([
    ['relatorio.pdf', PNG, { ok: false, error: 'disfarcado' }],
    ['nota.txt', PDF, { ok: false, error: 'disfarcado' }],
    ['imagem.png', PDF, { ok: false, error: 'disfarcado' }],
    ['scan', PDF, { ok: true, kind: 'pdf', ext: 'pdf' }],
    ['arquivo.bin', PNG, { ok: true, kind: 'imagem', ext: 'png' }],
    ['logo.svg', SVG, { ok: false, error: 'tipo' }],
    ['texto.txt', RTF, { ok: false, error: 'disfarcado' }],
  ] as const)('%s', (name, bytes, expected) => {
    expect(classifyAttachment(name, new Uint8Array(bytes))).toEqual(expected)
  })
})

describe('xlsx-text: as entradas do zip (contrato 195)', () => {
  it('zipEntryNames lista as entradas; não é zip, null', () => {
    expect(zipEntryNames(DOCX)).toEqual(['[Content_Types].xml', 'word/document.xml'])
    expect(zipEntryNames(new Uint8Array(PDF))).toBeNull()
  })

  it('zipEntryText lê a entrada no limite; ausente ou acima do limite, null', () => {
    expect(zipEntryText(ODT, 'mimetype', 200)).toBe('application/vnd.oasis.opendocument.text')
    expect(zipEntryText(ODT, 'mimetype', 10)).toBeNull()
    expect(zipEntryText(ODT, 'nada.xml', 200)).toBeNull()
  })
})

describe('nome, extensão e tamanho do anexo (contrato 195, D1)', () => {
  it('attachmentDisplayName limpa controle, barras, dois-pontos, crase, aspas e « »', () => {
    expect(attachmentDisplayName('Relatório Q4.pdf')).toBe('Relatório Q4.pdf')
    expect(attachmentDisplayName('a\u0000b\nc/d:e`f"g«h»i.txt')).toBe("a b c d e'f'g'h'i.txt")
    expect(attachmentDisplayName('fatura\u202efdp.exe')).toBe('faturafdp.exe')
    expect(attachmentDisplayName('a\u200bb\u2066c\u2069\ufeff.pdf')).toBe('abc.pdf')
    expect(attachmentDisplayName('   ')).toBe('anexo')
    expect(attachmentDisplayName('\u0007')).toBe('anexo')
  })

  it('attachmentDisplayName corta acima de 200 preservando a extensão', () => {
    const long = `${'x'.repeat(300)}.docx`
    const cut = attachmentDisplayName(long)
    expect(cut).toHaveLength(200)
    expect(cut.endsWith('.docx')).toBe(true)
  })

  it('attachmentExt e attachmentSizeLabel', () => {
    expect(attachmentExt('Foto.JPEG')).toBe('jpeg')
    expect(attachmentExt('scan')).toBe('')
    expect(attachmentExt('.bashrc')).toBe('')
    expect(attachmentSizeLabel(820)).toBe('820 bytes')
    expect(attachmentSizeLabel(240 * 1024 + 100)).toBe('240 KB')
    expect(attachmentSizeLabel(1.4 * 1024 * 1024)).toBe('1,4 MB')
  })
})
