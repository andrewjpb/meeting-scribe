// Contrato 185 (boards, CA1 a CA6): o one-shot `board-spec` com um `runOneShot` falso, sem nenhuma chamada ao modelo.
// A instrução e o pedido (escape, `<hoje>`), a leitura (texto em volta do JSON, `aviso`), a política de reparo (uma
// segunda chamada só, com `<erro>` e `<resposta_anterior>`), as falhas de transporte que não reparam, o pedido fora do
// tamanho sem chamada e o log sem o texto do pedido. E o canal `scribe:boards-pedir` sobre um `ipcMain` falso.
import { describe, expect, it, vi } from 'vitest'
import type { BoardsPedidoResult, Widget } from '../src/shared/boards'
import { catalogoParaPrompt } from '../src/shared/boards-catalogo'
import { sobrepoe } from '../src/shared/boards-grade'
import type { OneShotResult } from '../src/main/claude-cli/summary'

const invokeHandlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
vi.mock('electron', () => ({
  ipcMain: {
    handle: (channel: string, handler: (event: unknown, ...args: unknown[]) => unknown) => invokeHandlers.set(channel, handler),
    on: () => undefined,
  },
}))

const { BOARD_SPEC_PROMPT_START, boardSpecSystemPrompt, buildBoardSpecPrompt, lerBoardSpec } = await import('../src/main/claude-cli/boards')
const { pedirBoard, BOARD_SPEC_TIMEOUT_MS } = await import('../src/main/boards/pedir')
const { setLockGate } = await import('../src/main/ipc')
const { registerBoardsIpc } = await import('../src/main/boards/ipc')

// 2026-12-01 12:00 em São Paulo (terça-feira).
const NOW = Date.UTC(2026, 11, 1, 15, 0, 0)
const PEDIDO = 'quero ver minhas conversas do WhatsApp não lidas'

const WIDGETS_VALIDOS = [
  { tipo: 'numero', titulo: 'Não lidas', consulta: { dominio: 'whatsapp', filtros: [], metrica: 'soma', campo: 'naoLidas' } },
  {
    tipo: 'rosca',
    titulo: 'Por etiqueta',
    consulta: { dominio: 'whatsapp', filtros: [{ campo: 'naoLidas', op: 'maior', valor: 0 }], agrupar: 'etiqueta', metrica: 'soma', campo: 'naoLidas' },
    opcoes: { rotuloCentro: 'não lidas' },
  },
  {
    tipo: 'lista',
    titulo: 'Urgentes',
    consulta: { dominio: 'whatsapp', filtros: [{ campo: 'urgente', op: 'igual', valor: true }], ordenar: { campo: 'ultimaEm', direcao: 'desc' }, limite: 10 },
    opcoes: { titulo: 'nome', apoio: ['ultimaMensagem'], direita: 'ultimaEm' },
  },
]
const valido = (extra: Record<string, unknown> = {}): string => JSON.stringify({ nome: 'WhatsApp', widgets: WIDGETS_VALIDOS, aviso: null, ...extra })
const comCor = (): string => JSON.stringify({ nome: 'WhatsApp', widgets: [{ ...WIDGETS_VALIDOS[0], cor: 'azul' }], aviso: null })

const ok = (content: string): OneShotResult<string> => ({ ok: true, content, costUsd: null, durationMs: null })

function setup(respostas: OneShotResult<string>[]) {
  const fila = [...respostas]
  const runOneShot = vi.fn((_request: { systemPrompt: string; input: string; timeoutMs: number; signal: AbortSignal }) => Promise.resolve(fila.shift() ?? { ok: false as const, error: 'failed' as const }))
  const log = vi.fn((_message: string) => undefined)
  let n = 0
  const deps = { runOneShot, now: () => NOW, newId: () => `id${String(n++).padStart(6, '0')}-resto`, timeZone: () => 'America/Sao_Paulo', log }
  return { deps, runOneShot, log, pedir: (pedido = PEDIDO) => pedirBoard(deps, pedido) }
}

const semSobreposicao = (widgets: readonly Widget[]): boolean => widgets.every((a, i) => widgets.every((b, j) => i === j || !sobrepoe(a.pos, b.pos)))

describe('board-spec: instrução e pedido (CA1)', () => {
  it('a instrução começa pela linha reconhecível, leva o catálogo inteiro e as regras', () => {
    const prompt = boardSpecSystemPrompt()
    expect(prompt.startsWith(BOARD_SPEC_PROMPT_START)).toBe(true)
    expect(prompt).toContain(catalogoParaPrompt())
    expect(prompt).toContain('nunca escreve HTML')
    expect(prompt).toContain('não invente')
    expect(prompt).toContain('widgets: []')
  })

  it('o pedido sai escapado, com o dia de hoje e o dia da semana', () => {
    const input = buildBoardSpecPrompt({ pedido: '  só <b>e-mails</b> & atenção  ', hoje: '2026-12-01', diaSemana: 'terça-feira' })
    expect(input).toContain('&lt;b&gt;')
    expect(input).toContain('&amp;')
    expect(input).not.toContain('<b>')
    expect(input).toContain('<pedido>\nsó &lt;b&gt;e-mails&lt;/b&gt; &amp; atenção\n</pedido>')
    expect(input).toContain('<hoje>2026-12-01 (terça-feira)</hoje>')
  })

  it('o pedirBoard manda a instrução, o dia no fuso e 60 s', async () => {
    const ctx = setup([ok(valido())])
    await ctx.pedir()
    const request = ctx.runOneShot.mock.calls[0]?.[0]
    expect(request?.systemPrompt).toBe(boardSpecSystemPrompt())
    expect(request?.input).toContain('<hoje>2026-12-01 (terça-feira)</hoje>')
    expect(request?.timeoutMs).toBe(BOARD_SPEC_TIMEOUT_MS)
    expect(BOARD_SPEC_TIMEOUT_MS).toBe(60_000)
  })
})

describe('board-spec: resposta válida (CA2)', () => {
  it('três widgets sem tamanho viram o rascunho com ids e posições sem sobreposição, numa chamada', async () => {
    const ctx = setup([ok(valido())])
    const result = await ctx.pedir()
    expect(result).toMatchObject({ ok: true, reparado: false })
    if (!result.ok) throw new Error('esperava ok')
    expect(result.rascunho.widgets).toHaveLength(3)
    expect(result.rascunho.widgets.map((w) => w.id)).toEqual(['id000000', 'id000001', 'id000002'])
    expect(semSobreposicao(result.rascunho.widgets)).toBe(true)
    expect(result.rascunho.aviso).toBeNull()
    expect(ctx.runOneShot).toHaveBeenCalledTimes(1)
  })

  it('texto antes e depois do JSON (e cercas) também vale', async () => {
    const ctx = setup([ok(`Aqui está o board:\n\`\`\`json\n${valido()}\n\`\`\`\nEspero que ajude.`)])
    expect(await ctx.pedir()).toMatchObject({ ok: true, reparado: false })
    expect(ctx.runOneShot).toHaveBeenCalledTimes(1)
  })
})

describe('board-spec: reparo (CA3)', () => {
  it('primeira com o campo cor e segunda válida: reparado, duas chamadas, com o erro e a resposta anterior', async () => {
    const ctx = setup([ok(comCor()), ok(valido())])
    expect(await ctx.pedir()).toMatchObject({ ok: true, reparado: true })
    expect(ctx.runOneShot).toHaveBeenCalledTimes(2)
    const segunda = ctx.runOneShot.mock.calls[1]?.[0].input ?? ''
    expect(segunda).toMatch(/<erro>\n[^<]*cor[^<]*\n<\/erro>/)
    expect(segunda).toContain('<resposta_anterior>')
    expect(segunda).toMatch(/<resposta_anterior>\n[^\n]*"cor":"azul"[^\n]*\n<\/resposta_anterior>/)
    expect(segunda).toContain('A resposta anterior não passou na validação pelos motivos em <erro>. Corrija e responda só com o JSON completo.')
    expect(segunda).toContain(`<pedido>\n${PEDIDO}\n</pedido>`)
  })

  it('as duas inválidas: invalido com cor na mensagem e exatamente duas chamadas', async () => {
    const ctx = setup([ok(comCor()), ok(comCor()), ok(valido())])
    const result = await ctx.pedir()
    expect(result).toMatchObject({ ok: false, erro: 'invalido', mensagem: expect.stringMatching(/^A IA não montou um board válido: .*cor.*\.$/) })
    expect(ctx.runOneShot).toHaveBeenCalledTimes(2)
  })

  it('resposta sem JSON repara uma vez', async () => {
    const ctx = setup([ok('Não consigo montar isso.'), ok(valido())])
    expect(await ctx.pedir()).toMatchObject({ ok: true, reparado: true })
    expect(ctx.runOneShot).toHaveBeenCalledTimes(2)
    expect(ctx.runOneShot.mock.calls[1]?.[0].input).toContain('a resposta não tem um objeto JSON')
  })

  it('resposta anterior longa volta cortada em 4 000 caracteres', async () => {
    const longa = `${'x'.repeat(5000)}`
    const ctx = setup([ok(longa), ok(valido())])
    await ctx.pedir()
    const segunda = ctx.runOneShot.mock.calls[1]?.[0].input ?? ''
    expect(segunda).toContain(`<resposta_anterior>\n${'x'.repeat(4000)}\n</resposta_anterior>`)
  })

  it('widgets vazios sem aviso não é um board: repara', async () => {
    const ctx = setup([ok(JSON.stringify({ nome: 'x', widgets: [], aviso: '   ' })), ok(valido())])
    expect(await ctx.pedir()).toMatchObject({ ok: true, reparado: true })
    expect(ctx.runOneShot.mock.calls[1]?.[0].input).toContain('widgets: pelo menos 1 widget')
  })

  it('falha de transporte na segunda vale como na primeira', async () => {
    const ctx = setup([ok(comCor()), { ok: false, error: 'timeout' }])
    expect(await ctx.pedir()).toMatchObject({ ok: false, erro: 'timeout' })
    expect(ctx.runOneShot).toHaveBeenCalledTimes(2)
  })
})

describe('board-spec: aviso (CA4)', () => {
  it('widgets vazios com aviso: sem-dado com o aviso, numa chamada', async () => {
    const ctx = setup([ok(JSON.stringify({ nome: 'x', widgets: [], aviso: 'Não existe cor de conversa; posso agrupar por etiqueta.' }))])
    expect(await ctx.pedir()).toEqual({ ok: false, erro: 'sem-dado', mensagem: 'Não existe cor de conversa; posso agrupar por etiqueta.' })
    expect(ctx.runOneShot).toHaveBeenCalledTimes(1)
  })

  it('válida com aviso: ok com o aviso no rascunho', async () => {
    const ctx = setup([ok(valido({ aviso: 'Não existe cor; agrupei por etiqueta.' }))])
    const result = await ctx.pedir()
    expect(result).toMatchObject({ ok: true, reparado: false, rascunho: { aviso: 'Não existe cor; agrupei por etiqueta.' } })
  })

  it('aviso só com espaços vira null, não texto vazio', async () => {
    const ctx = setup([ok(valido({ aviso: '   ' }))])
    const result = await ctx.pedir()
    expect(result).toMatchObject({ ok: true, rascunho: { aviso: null } })
  })
})

describe('board-spec: falhas e pedido (CA5)', () => {
  it('timeout na primeira: timeout, uma chamada; failed, agent e format: falhou', async () => {
    const t = setup([{ ok: false, error: 'timeout' }])
    expect(await t.pedir()).toEqual({ ok: false, erro: 'timeout', mensagem: 'A IA demorou demais para responder. Tente de novo.' })
    expect(t.runOneShot).toHaveBeenCalledTimes(1)
    for (const error of ['failed', 'agent', 'format'] as const) {
      const f = setup([{ ok: false, error }])
      expect(await f.pedir()).toEqual({ ok: false, erro: 'falhou', mensagem: 'Não foi possível falar com a IA agora.' })
      expect(f.runOneShot).toHaveBeenCalledTimes(1)
    }
  })

  it('pedido de 501 caracteres ou só espaços: invalido sem chamar o modelo; 500 depois de aparar vale', async () => {
    const INVALIDO: BoardsPedidoResult = { ok: false, erro: 'invalido', mensagem: 'Escreva o pedido em até 500 caracteres.' }
    for (const pedido of ['a'.repeat(501), '   \n  ', '']) {
      const ctx = setup([ok(valido())])
      expect(await ctx.pedir(pedido)).toEqual(INVALIDO)
      expect(ctx.runOneShot).not.toHaveBeenCalled()
    }
    const ctx = setup([ok(valido())])
    expect(await ctx.pedir(`  ${'a'.repeat(500)}  `)).toMatchObject({ ok: true })
  })

  it('o log nunca recebe o texto do pedido nem o da resposta', async () => {
    const segredo = 'pedido-secreto-do-cliente-acme'
    const ctx = setup([ok(`${comCor()} resposta-secreta`), ok(valido())])
    await ctx.pedir(segredo)
    expect(ctx.log).toHaveBeenCalledTimes(2)
    for (const [linha] of ctx.log.mock.calls) {
      expect(linha).not.toContain(segredo)
      expect(linha).not.toContain('resposta-secreta')
      expect(linha).not.toContain('cor')
    }
  })
})

describe('board-spec: bloqueio durante o pedido', () => {
  it('bloqueado entre a chamada e a resposta: falhou, sem o rascunho', async () => {
    const ctx = setup([])
    let locked = false
    ctx.runOneShot.mockImplementationOnce(() => {
      locked = true
      return Promise.resolve(ok(valido()))
    })
    const result = await pedirBoard({ ...ctx.deps, isLocked: () => locked }, PEDIDO)
    expect(result).toEqual({ ok: false, erro: 'falhou', mensagem: 'Não foi possível falar com a IA agora.' })
    expect(JSON.stringify(result)).not.toContain('Não lidas')
  })

  it('bloqueado depois da primeira inválida: não repara', async () => {
    const ctx = setup([ok(valido())])
    let locked = false
    ctx.runOneShot.mockImplementationOnce(() => {
      locked = true
      return Promise.resolve(ok(comCor()))
    })
    expect(await pedirBoard({ ...ctx.deps, isLocked: () => locked }, PEDIDO)).toMatchObject({ ok: false, erro: 'falhou' })
    expect(ctx.runOneShot).toHaveBeenCalledTimes(1)
  })

  it('desbloqueado: o rascunho volta normalmente', async () => {
    const ctx = setup([ok(valido())])
    expect(await pedirBoard({ ...ctx.deps, isLocked: () => false }, PEDIDO)).toMatchObject({ ok: true })
  })
})

describe('board-spec: nada fora do esquema chega ao rascunho (CA6, N2)', () => {
  const comHtml = JSON.stringify({ nome: 'x', widgets: [{ ...WIDGETS_VALIDOS[0], opcoes: { html: '<script>' } }], aviso: null })
  const comSql = JSON.stringify({ nome: 'x', widgets: [{ ...WIDGETS_VALIDOS[0], consulta: { dominio: 'x', sql: 'select * from chats' } }], aviso: null })

  it.each([
    ['opcoes.html', comHtml],
    ['consulta.sql', comSql],
  ])('%s é reprovado pelo esquema e reparado', async (_nome, resposta) => {
    expect(lerBoardSpec(resposta, { now: NOW, newId: () => 'abcdefgh' })).toMatchObject({ ok: false, problemas: expect.any(Array) })
    const ctx = setup([ok(resposta), ok(valido())])
    const result = await ctx.pedir()
    expect(result).toMatchObject({ ok: true, reparado: true })
    expect(JSON.stringify(result)).not.toMatch(/html|<script>|sql|select/)
  })

  it('o rascunho só tem as chaves do esquema', async () => {
    const ctx = setup([ok(valido())])
    const result = await ctx.pedir()
    if (!result.ok) throw new Error('esperava ok')
    expect(Object.keys(result.rascunho).sort()).toEqual(['aviso', 'nome', 'widgets'])
    for (const w of result.rascunho.widgets) for (const k of Object.keys(w)) expect(['id', 'tipo', 'titulo', 'pos', 'consulta', 'opcoes']).toContain(k)
  })
})

describe('canal scribe:boards-pedir', () => {
  const ORIGIN = 'scribe://app'
  const trusted = { senderFrame: { url: `${ORIGIN}/index.html` } }
  const store = {} as Parameters<typeof registerBoardsIpc>[0]['store']
  const mensagens = () => Promise.resolve({ estado: 'desligado' as const })

  function canal(pedir?: (pedido: string) => Promise<BoardsPedidoResult>) {
    setLockGate(() => false)
    invokeHandlers.clear()
    registerBoardsIpc({ appOrigin: ORIGIN, store, mensagens, pedir })
    const handler = invokeHandlers.get('scribe:boards-pedir')
    if (!handler) throw new Error('canal não registrado')
    return handler
  }

  it('fora do formato é invalido sem chamar o pedir; sem pedir ligado, falhou; exceção vira falhou', async () => {
    const pedir = vi.fn((_pedido: string) => Promise.resolve<BoardsPedidoResult>({ ok: false, erro: 'sem-dado', mensagem: 'x' }))
    const handler = canal(pedir)
    expect(await handler(trusted, { pedido: 'a', extra: 1 })).toMatchObject({ ok: false, erro: 'invalido' })
    expect(await handler(trusted, { pedido: 'a'.repeat(2001) })).toMatchObject({ ok: false, erro: 'invalido' })
    expect(await handler(trusted, { pedido: 3 })).toMatchObject({ ok: false, erro: 'invalido' })
    expect(pedir).not.toHaveBeenCalled()
    expect(await handler(trusted, { pedido: 'quero ver' })).toEqual({ ok: false, erro: 'sem-dado', mensagem: 'x' })
    expect(pedir).toHaveBeenCalledWith('quero ver')

    expect(await canal()(trusted, { pedido: 'quero ver' })).toEqual({ ok: false, erro: 'falhou', mensagem: 'Não foi possível falar com a IA agora.' })
    expect(await canal(() => Promise.reject(new Error('boom')))(trusted, { pedido: 'quero ver' })).toMatchObject({ ok: false, erro: 'falhou' })
  })
})
