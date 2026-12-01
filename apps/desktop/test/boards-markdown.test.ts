// Contrato 182 (boards, CA5): o `BOARDS.md`. Uma seção por board na ordem da lista, uma linha por widget com a
// consulta em palavras (`descreverConsulta`), o texto cortado em 200, o widget quebrado avisado e nenhum valor das views.
import { describe, expect, it } from 'vitest'
import { boardsMarkdown } from '../src/main/boards/markdown'
import type { Board, BoardsView, Widget } from '../src/shared/boards'
import { descreverConsulta } from '../src/shared/boards-catalogo'
import { BOARDS_EXEMPLOS } from '../src/shared/boards-exemplos'
import type { WhatsAppChat } from '../src/shared/whatsapp'

const TZ = 'America/Sao_Paulo'
const CRIADO = Date.UTC(2026, 10, 28, 15)

function board(chave: 'whatsapp' | 'semana', id: string, extra: Widget[] = []): Board {
  const input = (BOARDS_EXEMPLOS.find((e) => e.chave === chave) as (typeof BOARDS_EXEMPLOS)[number]).input
  return {
    id,
    nome: input.nome,
    criadoEm: CRIADO,
    atualizadoEm: CRIADO,
    origem: input.origem,
    widgets: [...input.widgets.map((w, i): Widget => ({ ...w, id: `${chave.slice(0, 2)}00000${i}` })), ...extra],
  }
}

describe('BOARDS.md', () => {
  it('CA5: duas seções na ordem, a linha do numero com a consulta, texto cortado em 200, widget quebrado e nenhum dado das views', () => {
    const texto300 = 'a'.repeat(150) + ' ' + 'b'.repeat(149)
    const nota: Widget = { id: 'nota0001', tipo: 'texto', titulo: 'Recado', pos: { col: 0, row: 4, w: 4, h: 1 }, consulta: null, opcoes: { texto: texto300, escritoEm: CRIADO } }
    const quebrado = { id: 'quebra01', tipo: 'mapa', titulo: 'Mapa', pos: { col: 4, row: 4, w: 4, h: 1 }, consulta: null, erro: 'valor fora da lista' } as unknown as Widget
    const whatsapp = board('whatsapp', '11111111-1111-4111-8111-111111111111', [nota, quebrado])
    const semana = board('semana', '22222222-2222-4222-8222-222222222222')
    // Uma view de WhatsApp ao lado, no mesmo objeto: o gerador só lê os boards, e o nome dela não pode aparecer.
    const viewAoLado: WhatsAppChat[] = [{ id: '5511@s.whatsapp.net', name: 'Ana Souza', kind: 'person', unread: 3, lastMessage: null }]

    const md = boardsMarkdown({ boards: [whatsapp, semana], chats: viewAoLado } as BoardsView, TZ)
    const linhas = md.split('\n')
    const s1 = linhas.indexOf(`## WhatsApp ao vivo · id: ${whatsapp.id}`)
    const s2 = linhas.indexOf(`## Minha semana · id: ${semana.id}`)
    expect(s1).toBeGreaterThan(0)
    expect(s2).toBeGreaterThan(s1)
    expect(linhas[s1 + 1]).toBe('exemplo · criado 28/11 · 7 widgets')
    expect(linhas[s2 + 1]).toBe('exemplo · criado 28/11 · 6 widgets')

    const naoLidas = whatsapp.widgets[0] as Widget
    expect(linhas).toContain(`- ${naoLidas.id} · numero · Não lidas · ${descreverConsulta(naoLidas.consulta)}`)
    const linhaNota = linhas.find((l) => l.startsWith('- nota0001 · texto · Recado · '))
    expect(linhaNota).toBe(`- nota0001 · texto · Recado · ${texto300.slice(0, 200)}`)
    expect(linhas).toContain('- quebra01 · mapa · Mapa · não pôde ser montado')
    for (const w of semana.widgets) expect(linhas).toContain(`- ${w.id} · ${w.tipo} · ${w.titulo} · ${descreverConsulta(w.consulta)}`)

    expect(viewAoLado[0]?.name).toBe('Ana Souza')
    expect(md).not.toContain('Ana Souza')
    expect(md).toContain('board-editar')
  })

  it('CA5: sem boards, "Nenhum board ainda."', () => {
    const md = boardsMarkdown({ boards: [] }, TZ)
    expect(md).toContain('Nenhum board ainda.')
    expect(md).not.toContain('## ')
  })
})
