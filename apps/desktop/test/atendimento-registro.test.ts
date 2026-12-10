// Contrato 228 (atendimento-historico-detalhado, CA1 a CA16, com o adendo 1): o registro dos atendimentos em
// `whatsapp/atendimentos.jsonl`. Gravação por acréscimo com a última versão de cada `id` valendo, leitura tolerante,
// compactação, lista e totais sobre todo o filtro, as linhas antigas do histórico convertidas e o canal recusado com o
// app bloqueado.
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createAtendimentosRegistro, listarAtendimentosPedido } from '../src/main/whatsapp/atendimento/registro'
import { ATENDIMENTOS_FILE, ATENDIMENTOS_LIST_DEFAULT, ATENDIMENTOS_MAX, type Atendimento, type AtendimentoLogEntry } from '../src/shared/atendimento'
import { INVOKE_CHANNELS, WHEN_LOCKED } from '../src/shared/ipc'

// Hora local fixa: os períodos contam a partir da meia-noite local.
const NOW = new Date(2026, 11, 10, 15, 0, 0).getTime()
const C1 = '5511999990000@s.whatsapp.net'
const C2 = '5511888880000@s.whatsapp.net'

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function setup(antigas: AtendimentoLogEntry[] = []) {
  const dir = mkdtempSync(join(tmpdir(), 'atendimento-registro-'))
  dirs.push(dir)
  const lerAntigas = vi.fn(async () => antigas)
  const registro = createAtendimentosRegistro({ dir, antigas: lerAntigas, now: () => NOW })
  return { dir, file: join(dir, ATENDIMENTOS_FILE), registro, lerAntigas }
}

const iso = (ms: number): string => new Date(ms).toISOString()
const minuto = 60_000

function atendimento(extra: Partial<Atendimento> = {}): Atendimento {
  return { id: 'msg-1', chatId: C1, agentId: 'ag-1', desfecho: 'respondeu', chegouEm: iso(NOW - 10 * minuto), mensagens: 1, registradoEm: iso(NOW - 9 * minuto), ...extra }
}

const linhas = (file: string): Record<string, unknown>[] =>
  readFileSync(file, 'utf8')
    .split('\n')
    .filter((row) => row !== '')
    .map((row) => JSON.parse(row) as Record<string, unknown>)

/** As linhas do disco sem a marca de início (adendo 3). */
const atendimentosNoDisco = (file: string): Record<string, unknown>[] => linhas(file).filter((linha) => Object.hasOwn(linha, 'id'))

const escrever = (file: string, registros: readonly unknown[]): void => writeFileSync(file, registros.map((registro) => `${JSON.stringify(registro)}\n`).join(''), { mode: 0o600 })

describe('registro dos atendimentos', () => {
  it('CA1: o primeiro atendimento cria o arquivo 0600 com uma linha JSON', async () => {
    const { registro, file } = setup()
    expect(existsSync(file)).toBe(false)
    expect(await registro.gravar(atendimento())).toBe(true)
    expect(statSync(file).mode & 0o777).toBe(0o600)
    expect(linhas(file)).toEqual([atendimento()])
  })

  it('CA2: atendimento fora do esquema devolve false e o arquivo não muda', async () => {
    const { registro, file } = setup()
    expect(await registro.gravar(atendimento({ mensagens: 0 }))).toBe(false)
    expect(existsSync(file)).toBe(false)
    await registro.gravar(atendimento())
    const antes = readFileSync(file, 'utf8')
    expect(await registro.gravar(atendimento({ id: 'msg-2', mensagens: 0 }))).toBe(false)
    expect(readFileSync(file, 'utf8')).toBe(antes)
  })

  it('CA3: a segunda versão com o mesmo id vale em obter e listar', async () => {
    const { registro } = setup()
    const a = atendimento({ desfecho: 'nao-respondeu', semResposta: 'pausada' })
    const encerradoEm = iso(NOW - minuto)
    await registro.gravar(a)
    await registro.gravar({ ...a, mensagens: 3, encerradoEm })
    expect(await registro.obter(a.id)).toEqual({ ...a, mensagens: 3, encerradoEm })
    const { atendimentos } = await registro.listar()
    expect(atendimentos.filter((item) => item.id === a.id)).toEqual([{ ...a, mensagens: 3, encerradoEm, abrirEm: a.id }])
    expect(atendimentos).toHaveLength(1)
    expect(await registro.obter('outro')).toBeNull()
  })

  it('CA4: linha que não é JSON e linha fora do esquema são ignoradas', async () => {
    const { registro, file } = setup()
    const bom = atendimento({ id: 'bom' })
    writeFileSync(file, `isto não é json\n${JSON.stringify({ ...atendimento({ id: 'ruim' }), mensagens: 0 })}\n${JSON.stringify(bom)}\n`, { mode: 0o600 })
    expect((await registro.listar()).atendimentos.map((item) => item.id)).toEqual(['bom'])
    expect(await registro.obter('ruim')).toBeNull()
    expect(await registro.obter('bom')).toEqual(bom)
  })

  it('CA5: chave desconhecida não sai do módulo e sobrevive à compactação', async () => {
    const { registro, file } = setup()
    const futuro = { ...atendimento({ id: 'futuro' }), futuro: 1 }
    const outros = Array.from({ length: ATENDIMENTOS_MAX + 100 }, (_, index) => atendimento({ id: `x-${index}`, chegouEm: iso(NOW - index * 1000) }))
    escrever(file, [futuro, ...outros])
    // A 5.102ª linha compacta: `futuro` (o mais recente por `chegouEm`) fica, com a chave.
    await registro.gravar(atendimento({ id: 'novo', chegouEm: iso(NOW - 20 * minuto) }))
    const disco = atendimentosNoDisco(file)
    expect(disco).toHaveLength(ATENDIMENTOS_MAX)
    expect(linhas(file)).toHaveLength(ATENDIMENTOS_MAX + 1)
    expect(disco.find((linha) => linha.id === 'futuro')).toEqual(futuro)
    expect(await registro.obter('futuro')).toEqual(atendimento({ id: 'futuro' }))
    expect((await registro.listar({ limit: 1000 })).atendimentos.find((item) => item.id === 'futuro')).toEqual({ ...atendimento({ id: 'futuro' }), abrirEm: 'futuro' })
    expect(atendimentosNoDisco(file).find((linha) => linha.id === 'futuro')).toEqual(futuro)
  })

  it('CA6: 5.101 ids e mais um compacta para os 5.000 de chegouEm mais recente, 0600', async () => {
    const { registro, file } = setup()
    // `x-0` é o mais recente; quanto maior o índice, mais velho.
    escrever(
      file,
      Array.from({ length: ATENDIMENTOS_MAX + 101 }, (_, index) => atendimento({ id: `x-${index}`, chegouEm: iso(NOW - index * 1000) })),
    )
    await registro.gravar(atendimento({ id: 'novo', chegouEm: iso(NOW) }))
    // A primeira linha é a marca de início (adendo 3), fora da conta dos 5.000.
    expect(linhas(file)[0]).toEqual({ inicio: atendimento().registradoEm })
    const disco = atendimentosNoDisco(file)
    expect(disco).toHaveLength(ATENDIMENTOS_MAX)
    expect(new Set(disco.map((linha) => linha.id)).size).toBe(ATENDIMENTOS_MAX)
    const esperados = new Set(['novo', ...Array.from({ length: ATENDIMENTOS_MAX - 1 }, (_, index) => `x-${index}`)])
    expect(disco.every((linha) => esperados.has(linha.id as string))).toBe(true)
    expect(statSync(file).mode & 0o777).toBe(0o600)
  })

  it('CA6: 5.200 linhas de 100 ids (atualizações) compactam para 100 linhas, as últimas', async () => {
    const { registro, file } = setup()
    escrever(
      file,
      Array.from({ length: 5200 }, (_, index) => atendimento({ id: `x-${index % 100}`, mensagens: Math.floor(index / 100) + 1 })),
    )
    await registro.gravar(atendimento({ id: 'x-0', mensagens: 99 }))
    expect(linhas(file)).toHaveLength(101)
    const disco = atendimentosNoDisco(file)
    expect(disco).toHaveLength(100)
    const porId = new Map(disco.map((linha) => [linha.id, linha.mensagens]))
    expect(porId.size).toBe(100)
    expect(porId.get('x-0')).toBe(99)
    expect(porId.get('x-1')).toBe(52)
    expect(porId.get('x-99')).toBe(52)
    expect(statSync(file).mode & 0o777).toBe(0o600)
  })

  it('CA7: do mais novo para o mais velho, limite padrão, limit e total antes do corte', async () => {
    const { registro, file } = setup()
    const total = ATENDIMENTOS_LIST_DEFAULT + 10
    escrever(
      file,
      Array.from({ length: total }, (_, index) => atendimento({ id: `x-${index}`, chegouEm: iso(NOW - (total - index) * minuto) })),
    )
    const padrao = await registro.listar()
    expect(padrao.atendimentos).toHaveLength(ATENDIMENTOS_LIST_DEFAULT)
    expect(padrao.total).toBe(total)
    expect(padrao.atendimentos[0]?.id).toBe(`x-${total - 1}`)
    const chegadas = padrao.atendimentos.map((item) => Date.parse(item.chegouEm))
    expect(chegadas).toEqual([...chegadas].sort((a, b) => b - a))
    const cinco = await registro.listar({ limit: 5 })
    expect(cinco.atendimentos.map((item) => item.id)).toEqual([`x-${total - 1}`, `x-${total - 2}`, `x-${total - 3}`, `x-${total - 4}`, `x-${total - 5}`])
    expect(cinco.total).toBe(total)
  })

  it('CA8: chatId, agentId e desfecho combinam por "e"; períodos pela meia-noite local', async () => {
    const { registro } = setup()
    const ontem2359 = iso(new Date(2026, 11, 9, 23, 59).getTime())
    const hojeCedo = iso(new Date(2026, 11, 10, 0, 0).getTime())
    const seisDias = iso(new Date(2026, 11, 4, 0, 0).getTime())
    const seteDias = iso(new Date(2026, 11, 3, 23, 59).getTime())
    const vinteNove = iso(new Date(2026, 10, 11, 0, 0).getTime())
    const trinta = iso(new Date(2026, 10, 10, 23, 59).getTime())
    await registro.gravar(atendimento({ id: 'ontem', chegouEm: ontem2359 }))
    await registro.gravar(atendimento({ id: 'hoje', chegouEm: hojeCedo }))
    await registro.gravar(atendimento({ id: 'seis', chegouEm: seisDias }))
    await registro.gravar(atendimento({ id: 'sete', chegouEm: seteDias }))
    await registro.gravar(atendimento({ id: 'vinte-nove', chegouEm: vinteNove }))
    await registro.gravar(atendimento({ id: 'trinta', chegouEm: trinta }))
    await registro.gravar(atendimento({ id: 'c2', chatId: C2, chegouEm: hojeCedo }))
    await registro.gravar(atendimento({ id: 'ag2', agentId: 'ag-2', chegouEm: hojeCedo }))
    await registro.gravar(atendimento({ id: 'falhou', desfecho: 'falhou', chegouEm: hojeCedo }))
    await registro.gravar(atendimento({ id: 'c2-ag2-falhou', chatId: C2, agentId: 'ag-2', desfecho: 'falhou', chegouEm: hojeCedo }))

    const ids = async (request: Parameters<typeof registro.listar>[0]) => (await registro.listar(request)).atendimentos.map((item) => item.id).sort()
    expect(await ids({ periodo: 'hoje', chatId: C1, agentId: 'ag-1', desfecho: 'respondeu' })).toEqual(['hoje'])
    expect(await ids({ periodo: '7d', chatId: C1, agentId: 'ag-1', desfecho: 'respondeu' })).toEqual(['hoje', 'ontem', 'seis'].sort())
    expect(await ids({ periodo: '30d', chatId: C1, agentId: 'ag-1', desfecho: 'respondeu' })).toEqual(['hoje', 'ontem', 'seis', 'sete', 'vinte-nove'].sort())
    expect(await ids({ periodo: 'tudo', chatId: C1, agentId: 'ag-1', desfecho: 'respondeu' })).toEqual(['hoje', 'ontem', 'seis', 'sete', 'trinta', 'vinte-nove'].sort())
    expect(await ids({ chatId: C1, agentId: 'ag-1', desfecho: 'respondeu' })).toEqual(['hoje', 'ontem', 'seis', 'sete', 'trinta', 'vinte-nove'].sort())
    expect(await ids({ chatId: C2 })).toEqual(['c2', 'c2-ag2-falhou'])
    expect(await ids({ agentId: 'ag-2' })).toEqual(['ag2', 'c2-ag2-falhou'])
    expect(await ids({ desfecho: 'falhou' })).toEqual(['c2-ag2-falhou', 'falhou'])
    expect(await ids({ chatId: C2, agentId: 'ag-2', desfecho: 'falhou' })).toEqual(['c2-ag2-falhou'])
    expect(await ids({ periodo: 'hoje', chatId: C1 })).not.toContain('ontem')
  })

  it('CA9: totais sobre todo o filtro, não sobre a página; respondidos, sem resposta e espera média', async () => {
    const { registro, file } = setup()
    // 300 atendimentos: 100 `respondeu` (espera de 1 a 100 s), 50 `propos` enviada, 50 `propos` descartada,
    // 100 `nao-respondeu`.
    const registros = Array.from({ length: 300 }, (_, index): Atendimento => {
      const chegouEm = NOW - (index + 1) * minuto
      const base = atendimento({ id: `x-${index}`, chegouEm: iso(chegouEm) })
      if (index < 100) return { ...base, desfecho: 'respondeu', respondidoEm: iso(chegouEm + (index + 1) * 1000) }
      if (index < 150) return { ...base, desfecho: 'propos', proposta: 'enviada' }
      if (index < 200) return { ...base, desfecho: 'propos', proposta: 'descartada' }
      return { ...base, desfecho: 'nao-respondeu', semResposta: 'pausada' }
    })
    escrever(file, registros)
    const pagina = await registro.listar({ limit: 10 })
    expect(pagina.atendimentos).toHaveLength(10)
    expect(pagina.total).toBe(300)
    // Média de 1 a 100 s = 50,5 s.
    expect(pagina.totais).toEqual({ chegaram: 300, respondidos: 150, naoRespondidos: 150, esperaMediaMs: 50_500 })
    expect(pagina.totais.respondidos + pagina.totais.naoRespondidos).toBe(pagina.totais.chegaram)
    // Arredondada.
    const { registro: outro, file: arquivo } = setup()
    escrever(arquivo, [
      atendimento({ id: 'a', respondidoEm: iso(NOW - 10 * minuto + 1) }),
      atendimento({ id: 'b', respondidoEm: iso(NOW - 10 * minuto + 2) }),
    ])
    expect((await outro.listar()).totais.esperaMediaMs).toBe(2)
    // Sem `respondidoEm` em nenhum: `null`.
    expect((await registro.listar({ desfecho: 'nao-respondeu' })).totais).toEqual({ chegaram: 100, respondidos: 0, naoRespondidos: 100, esperaMediaMs: null })
  })

  it('CA10: abertos devolve os sem respondidoEm e sem encerradoEm da conversa, de qualquer desfecho, na última versão', async () => {
    const { registro } = setup()
    const naoRespondeu = atendimento({ id: 'nr', desfecho: 'nao-respondeu', semResposta: 'pausada' })
    const passou = atendimento({ id: 'passou', desfecho: 'passou' })
    const propos = atendimento({ id: 'propos', desfecho: 'propos' })
    const encerrado = atendimento({ id: 'enc', desfecho: 'nao-respondeu', semResposta: 'pausada' })
    const respondeu = atendimento({ id: 'resp', desfecho: 'respondeu', respondidoEm: iso(NOW - 5 * minuto) })
    await registro.gravar(naoRespondeu)
    await registro.gravar(passou)
    await registro.gravar(propos)
    await registro.gravar(encerrado)
    await registro.gravar({ ...encerrado, encerradoEm: iso(NOW - minuto) })
    await registro.gravar(respondeu)
    await registro.gravar(atendimento({ id: 'outra-conversa', chatId: C2, desfecho: 'nao-respondeu', semResposta: 'pausada' }))
    await registro.gravar({ ...naoRespondeu, mensagens: 2 })
    const abertos = await registro.abertos(C1)
    expect(abertos.map((item) => item.id).sort()).toEqual(['nr', 'passou', 'propos'])
    expect(abertos.find((item) => item.id === 'nr')?.mensagens).toBe(2)
  })

  it('CA11: as linhas antigas do histórico viram atendimentos antigos (sete: o contrato diz "seis" e lista sete)', async () => {
    const at = (minutos: number): string => iso(NOW - minutos * minuto)
    const log: AtendimentoLogEntry[] = [
      { at: at(20), chatId: C1, agentId: 'ag-1', action: 'sent', messageId: 'm-sent' },
      { at: at(19), chatId: C1, agentId: 'ag-1', action: 'sent-part', messageId: 'm-part' },
      { at: at(18), chatId: C1, agentId: 'ag-1', action: 'drafted' },
      { at: at(17), chatId: C1, agentId: 'ag-1', action: 'draft-sent', messageId: 'm-draft' },
      { at: at(16), chatId: C1, agentId: 'ag-1', action: 'handed-off', reason: 'pediu preço', messageId: 'm-passou' },
      { at: at(15), chatId: C1, agentId: 'ag-1', action: 'failed' },
      { at: at(14), chatId: C1, agentId: 'ag-1', action: 'cancelled' },
      { at: at(13), chatId: C1, agentId: 'ag-1', action: 'paused' },
      { at: at(12), chatId: C1, agentId: 'ag-1', action: 'resumed' },
      { at: at(11), chatId: C1, agentId: 'ag-1', action: 'rate-limited', motivo: 'dia' },
      { at: at(10), chatId: C1, agentId: 'ag-1', action: 'out-of-hours', motivo: 'silencio' },
      { at: at(9), chatId: C1, agentId: 'ag-1', action: 'draft-discarded' },
    ]
    const { registro } = setup(log)
    const { atendimentos, totais } = await registro.listar()
    const base = (minutos: number) => ({ chatId: C1, agentId: 'ag-1', chegouEm: at(minutos), registradoEm: at(minutos), mensagens: 1, antigo: true })
    expect(atendimentos.map(({ id: _id, ...resto }) => resto)).toEqual([
      { ...base(10), desfecho: 'nao-respondeu', semResposta: 'fora-do-horario', limite: 'silencio' },
      { ...base(11), desfecho: 'nao-respondeu', semResposta: 'limite', limite: 'dia' },
      { ...base(14), desfecho: 'cancelou' },
      { ...base(15), desfecho: 'falhou' },
      { ...base(16), desfecho: 'passou', detalhe: 'pediu preço', abrirEm: 'm-passou' },
      { ...base(18), desfecho: 'propos' },
      { ...base(20), desfecho: 'respondeu', respondidoEm: at(20), abrirEm: 'm-sent' },
    ])
    // Sem tema; ids únicos e estáveis (uma segunda leitura dá os mesmos).
    expect(atendimentos.every((item) => item.tema === undefined)).toBe(true)
    const ids = atendimentos.map((item) => item.id)
    expect(new Set(ids).size).toBe(7)
    expect((await registro.listar()).atendimentos.map((item) => item.id)).toEqual(ids)
    // O `sent` (com `respondidoEm`) não entra na espera média.
    expect(totais).toEqual({ chegaram: 7, respondidos: 1, naoRespondidos: 6, esperaMediaMs: null })
  })

  it('CA11: out-of-hours sem motivo vira fora-do-horario sem limite; linhas iguais têm ids diferentes', async () => {
    const linha: AtendimentoLogEntry = { at: iso(NOW - minuto), chatId: C1, agentId: 'ag-1', action: 'out-of-hours' }
    const { registro } = setup([linha, { ...linha }])
    const { atendimentos } = await registro.listar()
    expect(atendimentos).toHaveLength(2)
    expect(atendimentos[0]).toMatchObject({ desfecho: 'nao-respondeu', semResposta: 'fora-do-horario', antigo: true })
    expect(atendimentos[0]).not.toHaveProperty('limite')
    expect(atendimentos[0]).not.toHaveProperty('abrirEm')
    expect(atendimentos[0]?.id).not.toBe(atendimentos[1]?.id)
  })

  it('CA12: só as linhas antigas anteriores ao primeiro registradoEm entram, e contam nos filtros e totais', async () => {
    const T = NOW - 60 * minuto
    const log: AtendimentoLogEntry[] = [
      { at: iso(T - 2 * minuto), chatId: C1, agentId: 'ag-1', action: 'sent' },
      { at: iso(T - minuto), chatId: C2, agentId: 'ag-1', action: 'handed-off' },
      { at: iso(T + minuto), chatId: C1, agentId: 'ag-1', action: 'sent' },
      { at: iso(T + 2 * minuto), chatId: C1, agentId: 'ag-1', action: 'failed' },
    ]
    const { registro } = setup(log)
    await registro.gravar(atendimento({ id: 'v1', chegouEm: iso(T + 5 * minuto), registradoEm: iso(T + 10 * minuto) }))
    await registro.gravar(atendimento({ id: 'v1', chegouEm: iso(T + 5 * minuto), registradoEm: iso(T + 20 * minuto), respondidoEm: iso(T + 6 * minuto) }))
    await registro.gravar(atendimento({ id: 'v0', chegouEm: iso(T - 30 * minuto), registradoEm: iso(T), desfecho: 'nao-respondeu', semResposta: 'pausada' }))
    const tudo = await registro.listar()
    expect(tudo.atendimentos.map((item) => [item.id.startsWith('antigo-') ? 'antigo' : item.id, item.chegouEm])).toEqual([
      ['v1', iso(T + 5 * minuto)],
      ['antigo', iso(T - minuto)],
      ['antigo', iso(T - 2 * minuto)],
      ['v0', iso(T - 30 * minuto)],
    ])
    expect(tudo.totais).toEqual({ chegaram: 4, respondidos: 2, naoRespondidos: 2, esperaMediaMs: minuto })
    const c2 = await registro.listar({ chatId: C2 })
    expect(c2.total).toBe(1)
    expect(c2.atendimentos[0]).toMatchObject({ desfecho: 'passou', antigo: true })
    expect((await registro.listar({ desfecho: 'respondeu' })).totais).toEqual({ chegaram: 2, respondidos: 2, naoRespondidos: 0, esperaMediaMs: minuto })
  })

  it('CA13: atendimento novo listado tem abrirEm igual ao id e não tem antigo', async () => {
    const { registro } = setup()
    await registro.gravar(atendimento({ id: 'msg-abc' }))
    const [listado] = (await registro.listar()).atendimentos
    expect(listado?.abrirEm).toBe('msg-abc')
    expect(listado).not.toHaveProperty('antigo')
  })

  it('CA14: o canal é recusado com o app bloqueado, como os outros do atendimento', () => {
    expect(INVOKE_CHANNELS).toContain('scribe:atendimentos-list')
    expect(WHEN_LOCKED['scribe:atendimentos-list']).toBe('refused')
    expect(WHEN_LOCKED['scribe:atendimentos-list']).toBe(WHEN_LOCKED['scribe:atendimento-log-list'])
  })

  it('CA15: pedido com chave extra devolve invalid e nada é lido do disco', async () => {
    const { registro, lerAntigas } = setup()
    const listar = vi.spyOn(registro, 'listar')
    expect(await listarAtendimentosPedido(registro, { limit: 5, extra: true })).toEqual({ ok: false, error: 'invalid' })
    expect(await listarAtendimentosPedido(registro, { limit: 0 })).toEqual({ ok: false, error: 'invalid' })
    expect(listar).not.toHaveBeenCalled()
    expect(lerAntigas).not.toHaveBeenCalled()
    expect(await listarAtendimentosPedido(registro, undefined)).toEqual({ ok: true, atendimentos: [], total: 0, totais: { chegaram: 0, respondidos: 0, naoRespondidos: 0, esperaMediaMs: null } })
    expect(listar).toHaveBeenCalledTimes(1)
  })

  it('CA16: duas gravações sem await entre elas dão duas linhas íntegras, na ordem das chamadas', async () => {
    const { registro, file } = setup()
    const primeira = registro.gravar(atendimento({ id: 'um' }))
    const segunda = registro.gravar(atendimento({ id: 'dois' }))
    expect(await Promise.all([primeira, segunda])).toEqual([true, true])
    expect(linhas(file).map((linha) => linha.id)).toEqual(['um', 'dois'])
  })

  it('CA16: 50 gravações juntas dão 50 atendimentos legíveis, na ordem das chamadas', async () => {
    const { registro, file } = setup()
    const ids = Array.from({ length: 50 }, (_, index) => `p-${index}`)
    expect(await Promise.all(ids.map((id) => registro.gravar(atendimento({ id }))))).toEqual(ids.map(() => true))
    expect(linhas(file).map((linha) => linha.id)).toEqual(ids)
    expect((await registro.listar()).total).toBe(50)
  })

  it('CA16: 20 gravações juntas a uma linha do limite da compactação não perdem nenhuma nem deixam linha inválida', async () => {
    const { registro, file } = setup()
    // 5.100 linhas: a próxima gravação passa do teto com folga e compacta no meio das 20.
    escrever(
      file,
      Array.from({ length: ATENDIMENTOS_MAX + 100 }, (_, index) => atendimento({ id: `x-${index}`, chegouEm: iso(NOW - (index + 60) * minuto) })),
    )
    const ids = Array.from({ length: 20 }, (_, index) => `p-${index}`)
    expect(await Promise.all(ids.map((id) => registro.gravar(atendimento({ id, chegouEm: iso(NOW) }))))).toEqual(ids.map(() => true))
    const disco = linhas(file)
    expect(disco[0]).toEqual({ inicio: atendimento().registradoEm })
    expect(atendimentosNoDisco(file)).toHaveLength(disco.length - 1)
    const noDisco = new Set(atendimentosNoDisco(file).map((linha) => linha.id))
    expect(ids.every((id) => noDisco.has(id))).toBe(true)
    for (const id of ids) expect(await registro.obter(id)).toEqual(atendimento({ id, chegouEm: iso(NOW) }))
  })

  it('CA17: a marca de início fixa o corte das linhas antigas através das compactações', async () => {
    const T0 = NOW - 100 * minuto
    const T1 = T0 + 10 * minuto
    const T2 = T0 + 20 * minuto
    const log: AtendimentoLogEntry[] = [
      { at: iso(T0 - minuto), chatId: C1, agentId: 'ag-1', action: 'sent', messageId: 'antes' },
      { at: iso(T1), chatId: C1, agentId: 'ag-1', action: 'sent', messageId: 'depois' },
    ]
    const { registro, file } = setup(log)
    const a = atendimento({ id: 'A', chegouEm: iso(T0 - 2 * minuto), registradoEm: iso(T0) })
    await registro.gravar(a)
    await registro.gravar({ ...a, registradoEm: iso(T2), respondidoEm: iso(T0) })
    const antigasNaLista = async () =>
      (await registro.listar({ chatId: C1, limit: 1000 })).atendimentos.filter((item) => item.antigo).map((item) => item.abrirEm)
    expect(await antigasNaLista()).toEqual(['antes'])
    // Gravações bastantes (em outra conversa, registradas depois de T1) forçam a compactação, que apaga a versão de A em T0.
    for (let index = 0; index < ATENDIMENTOS_MAX + 100; index += 1) {
      await registro.gravar(atendimento({ id: `x-${index}`, chatId: C2, chegouEm: iso(T2 + index), registradoEm: iso(T2 + index) }))
    }
    expect(linhas(file)[0]).toEqual({ inicio: iso(T0) })
    expect(atendimentosNoDisco(file).filter((linha) => linha.id === 'A')).toHaveLength(0)
    expect(await antigasNaLista()).toEqual(['antes'])
    const [antiga] = (await registro.listar({ chatId: C1, desfecho: 'respondeu', limit: 1000 })).atendimentos.filter((item) => item.antigo)
    expect(antiga).toMatchObject({ abrirEm: 'antes', antigo: true })
    // Segunda compactação: a marca continua em T0.
    for (let index = 0; index < 200; index += 1) {
      await registro.gravar(atendimento({ id: `y-${index}`, chatId: C2, chegouEm: iso(NOW + index), registradoEm: iso(NOW + index) }))
    }
    expect(linhas(file).filter((linha) => !Object.hasOwn(linha, 'id'))).toEqual([{ inicio: iso(T0) }])
    expect(await antigasNaLista()).toEqual(['antes'])
    // Mais de uma marca: vale a menor; uma marca não é atendimento nem linha inválida.
    const { registro: outro, file: arquivo } = setup(log)
    escrever(arquivo, [{ inicio: iso(T1 + minuto) }, { inicio: iso(T0) }, atendimento({ id: 'B', registradoEm: iso(T2) })])
    const lista = await outro.listar()
    expect(lista.atendimentos.filter((item) => !item.antigo).map((item) => item.id)).toEqual(['B'])
    expect(lista.atendimentos.filter((item) => item.antigo).map((item) => item.abrirEm)).toEqual(['antes'])
  })

  it('CA18: com o histórico antigo ilegível, listar devolve só os atendimentos do registro e os totais deles', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'atendimento-registro-'))
    dirs.push(dir)
    const registro = createAtendimentosRegistro({ dir, antigas: () => Promise.reject(new Error('EACCES')), now: () => NOW })
    await registro.gravar(atendimento({ id: 'r', respondidoEm: iso(NOW - 10 * minuto + 3000) }))
    await registro.gravar(atendimento({ id: 'n', desfecho: 'nao-respondeu', semResposta: 'pausada' }))
    const lista = await registro.listar()
    expect(lista.atendimentos.map((item) => item.id).sort()).toEqual(['n', 'r'])
    expect(lista.totais).toEqual({ chegaram: 2, respondidos: 1, naoRespondidos: 1, esperaMediaMs: 3000 })
    expect(await listarAtendimentosPedido(registro, undefined)).toMatchObject({ ok: true, total: 2 })
  })
})
