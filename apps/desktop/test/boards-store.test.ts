// Contrato 182 (boards, CA1 a CA3): o store de `boards.json` numa pasta temporária. Criar e atualizar no lugar, o
// limite de 20, a recusa com a mensagem do primeiro problema, duplicar, apagar, a quarentena do arquivo inválido, a
// leitura tolerante por widget, a cópia diária com as 7 mais recentes e o log sem nome de board.
import { randomUUID } from 'node:crypto'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { createBoardsStore } from '../src/main/boards/store'
import { BOARDS_FILE, type BoardInput } from '../src/shared/boards'
import { BOARDS_EXEMPLOS } from '../src/shared/boards-exemplos'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const DIA_MS = 24 * 60 * 60 * 1000

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function pasta(): string {
  const dir = mkdtempSync(join(tmpdir(), 'boards-store-'))
  dirs.push(dir)
  return dir
}

const exemplo = (chave: 'whatsapp' | 'semana'): BoardInput => structuredClone((BOARDS_EXEMPLOS.find((e) => e.chave === chave) as { input: BoardInput }).input)

function setup(start = Date.UTC(2026, 11, 1, 15)) {
  const dir = pasta()
  let at = start
  const logs: string[] = []
  const store = createBoardsStore({ dir, now: () => at, log: (message) => void logs.push(message) })
  return {
    dir,
    store,
    logs,
    file: join(dir, BOARDS_FILE),
    avancar: (ms: number) => {
      at += ms
    },
  }
}

describe('store dos boards', () => {
  it('CA1: vazio sem arquivo; cria com uuid, 0600 e ids de 8; atualizar mantém criadoEm, origem e posição', async () => {
    const ctx = setup()
    expect(await ctx.store.list()).toEqual({ boards: [] })
    expect(readdirSync(ctx.dir)).toEqual([])

    const criado = await ctx.store.save(exemplo('whatsapp'))
    expect(criado).toEqual({ ok: true, id: expect.stringMatching(UUID) })
    const id = (criado as { id: string }).id
    expect(statSync(ctx.file).mode & 0o777).toBe(0o600)
    const board = await ctx.store.get(id)
    expect(board?.widgets).toHaveLength(5)
    for (const w of board?.widgets ?? []) expect(w.id).toHaveLength(8)
    expect(new Set(board?.widgets.map((w) => w.id)).size).toBe(5)
    expect(board?.origem).toBe('exemplo')

    expect(await ctx.store.save(exemplo('semana'))).toMatchObject({ ok: true })
    ctx.avancar(60_000)
    const renomeado = await ctx.store.save({ id, nome: 'WhatsApp da equipe', origem: 'manual', widgets: board?.widgets ?? [] })
    expect(renomeado).toEqual({ ok: true, id })
    const depois = await ctx.store.get(id)
    expect(depois?.nome).toBe('WhatsApp da equipe')
    expect(depois?.atualizadoEm).toBeGreaterThan(board?.atualizadoEm ?? Infinity)
    expect(depois?.criadoEm).toBe(board?.criadoEm)
    expect(depois?.origem).toBe('exemplo')
    expect(depois?.widgets).toEqual(board?.widgets)
    expect((await ctx.store.list()).boards.map((b) => b.id)[0]).toBe(id)
  })

  it('CA2: o 21º é limite e o arquivo não muda; campo a mais é invalido com o nome dele; duplicar; apagar inexistente', async () => {
    const ctx = setup()
    for (let i = 0; i < 20; i++) expect(await ctx.store.save({ ...exemplo('whatsapp'), nome: `Board ${i}` })).toMatchObject({ ok: true })
    const antes = readFileSync(ctx.file, 'utf8')
    expect(await ctx.store.save(exemplo('whatsapp'))).toMatchObject({ ok: false, erro: 'limite' })
    expect(readFileSync(ctx.file, 'utf8')).toBe(antes)
    const cheio = (await ctx.store.list()).boards
    expect(await ctx.store.duplicate(cheio[0]?.id ?? '')).toMatchObject({ ok: false, erro: 'limite' })
    // Atualizar com 20 continua valendo.
    expect(await ctx.store.save({ ...exemplo('whatsapp'), id: cheio[3]?.id, nome: 'Trocado' })).toEqual({ ok: true, id: cheio[3]?.id })

    const outro = setup()
    const invalido = await outro.store.save({ ...exemplo('whatsapp'), cor: 'azul' })
    expect(invalido).toMatchObject({ ok: false, erro: 'invalido' })
    expect((invalido as { mensagem: string }).mensagem).toContain('cor')
    expect(existsSync(outro.file)).toBe(false)

    const a = (await outro.store.save(exemplo('whatsapp'))) as { id: string }
    const b = (await outro.store.save(exemplo('semana'))) as { id: string }
    const original = await outro.store.get(a.id)
    const copia = await outro.store.duplicate(a.id)
    expect(copia).toEqual({ ok: true, id: expect.stringMatching(UUID) })
    const lista = (await outro.store.list()).boards
    expect(lista.map((x) => x.id)).toEqual([a.id, (copia as { id: string }).id, b.id])
    const dup = lista[1]
    expect(dup?.nome).toBe('WhatsApp ao vivo (cópia)')
    expect(dup?.origem).toBe('manual')
    expect(dup?.widgets).toHaveLength(5)
    const idsOriginais = new Set(original?.widgets.map((w) => w.id))
    for (const w of dup?.widgets ?? []) {
      expect(w.id).toHaveLength(8)
      expect(idsOriginais.has(w.id)).toBe(false)
    }
    expect(dup?.widgets.map(({ id: _id, ...resto }) => resto)).toEqual(original?.widgets.map(({ id: _id, ...resto }) => resto))

    const longo = (await outro.store.save({ ...exemplo('semana'), nome: 'N'.repeat(40) })) as { id: string }
    const copiaLonga = (await outro.store.duplicate(longo.id)) as { id: string }
    expect((await outro.store.get(copiaLonga.id))?.nome).toHaveLength(40)

    expect(await outro.store.delete('nao-existe')).toMatchObject({ ok: false, erro: 'nao-encontrado' })
    expect(await outro.store.duplicate('nao-existe')).toMatchObject({ ok: false, erro: 'nao-encontrado' })
    expect(await outro.store.delete(b.id)).toEqual({ ok: true, id: null })
    expect(await outro.store.get(b.id)).toBeNull()
    // Vinte gravações com a validação inteira: folga para a máquina carregada (como `invite-rules.test.ts`).
  }, 15_000)

  it('CA3: JSON inválido vai para a quarentena; widget quebrado vem com erro e renomear passa; cópia diária com 7; log sem nome', async () => {
    const ctx = setup()
    writeFileSync(ctx.file, '{ não é json')
    expect(await ctx.store.list()).toEqual({ boards: [] })
    expect(readdirSync(ctx.dir).filter((n) => n.startsWith(`${BOARDS_FILE}.corrupt-`))).toHaveLength(1)
    expect(existsSync(ctx.file)).toBe(false)

    const outro = setup()
    const id = randomUUID()
    const widgets = exemplo('whatsapp').widgets.map((w, i) => ({ ...w, id: `w000000${i}` }))
    const quebrado = { ...widgets[4], tipo: 'mapa' }
    const gravado = { version: 1, boards: [{ id, nome: 'Painel secreto da Ana', criadoEm: 1, atualizadoEm: 1, origem: 'manual', widgets: [...widgets.slice(0, 4), quebrado] }] }
    writeFileSync(outro.file, JSON.stringify(gravado))
    const board = await outro.store.get(id)
    expect(board?.widgets).toHaveLength(5)
    for (const w of board?.widgets.slice(0, 4) ?? []) expect(w.erro).toBeUndefined()
    const comErro = board?.widgets[4]
    expect(comErro?.erro).toEqual(expect.any(String))
    expect(comErro?.tipo).toBe('mapa')
    expect(comErro?.titulo).toBe('Urgentes')

    // Renomear com o widget quebrado idêntico (com o `erro` que a leitura pôs) passa e o arquivo guarda sem o `erro`.
    expect(await outro.store.save({ id, nome: 'Painel novo da Ana', origem: 'manual', widgets: board?.widgets ?? [] })).toEqual({ ok: true, id })
    const noArquivo = JSON.parse(readFileSync(outro.file, 'utf8')) as { boards: { nome: string; widgets: Record<string, unknown>[] }[] }
    expect(noArquivo.boards[0]?.nome).toBe('Painel novo da Ana')
    expect(noArquivo.boards[0]?.widgets[4]).toEqual(quebrado)
    // A primeira gravação do dia guardou o arquivo de antes.
    const dia = new Date(Date.UTC(2026, 11, 1, 15)).toLocaleDateString('sv-SE')
    expect(JSON.parse(readFileSync(join(outro.dir, `${BOARDS_FILE}.bak-${dia}`), 'utf8'))).toEqual(gravado)
    // Duplicar leva o quebrado junto, com id novo.
    const copia = (await outro.store.duplicate(id)) as { id: string }
    expect((await outro.store.get(copia.id))?.widgets[4]).toMatchObject({ tipo: 'mapa', erro: expect.any(String) })

    for (let i = 1; i <= 8; i++) {
      outro.avancar(DIA_MS)
      expect(await outro.store.save({ ...exemplo('semana'), nome: `Dia ${i}` })).toMatchObject({ ok: true })
    }
    const copias = readdirSync(outro.dir).filter((n) => n.startsWith(`${BOARDS_FILE}.bak-`))
    expect(copias).toHaveLength(7)
    for (const nome of copias) expect(statSync(join(outro.dir, nome)).mode & 0o777).toBe(0o600)

    expect(outro.logs.length).toBeGreaterThan(0)
    for (const linha of [...outro.logs, ...ctx.logs]) {
      expect(linha).not.toContain('Ana')
      expect(linha).not.toContain('Urgentes')
      expect(linha).not.toContain('Dia ')
    }
  })

  it('o envelope inválido (versão errada) também vai para a quarentena; texto do widget fica fora do log', async () => {
    const ctx = setup()
    writeFileSync(ctx.file, JSON.stringify({ version: 2, boards: [] }))
    expect(await ctx.store.list()).toEqual({ boards: [] })
    expect(readdirSync(ctx.dir).some((n) => n.startsWith(`${BOARDS_FILE}.corrupt-`))).toBe(true)
    const texto = { tipo: 'texto' as const, titulo: 'Nota', pos: { col: 0, row: 0, w: 4, h: 1 }, consulta: null, opcoes: { texto: 'Ligar para o Carlos amanhã', escritoEm: 1 } }
    expect(await ctx.store.save({ nome: 'Notas', origem: 'manual', widgets: [texto] })).toMatchObject({ ok: true })
    for (const linha of ctx.logs) expect(linha).not.toContain('Carlos')
  })
})
