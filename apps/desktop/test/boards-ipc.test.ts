// Contrato 182 (boards, CA6): os canais `scribe:boards-*` sobre o store real numa pasta temporária, com um `ipcMain`
// falso, como em `tarefas-ipc.test.ts`. Pedido fora do formato não toca no store; gravação boa emite
// `scribe:boards-changed` uma vez com a view nova; bloqueado, o `handle` recusa antes e nada é emitido; as mensagens
// com `dias` fora de 1 a 30 devolvem `desligado` sem chamar a dependência.
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BOARDS_ERRO_TEXTO, BOARDS_FILE, type BoardsView } from '../src/shared/boards'
import { BOARDS_EXEMPLOS } from '../src/shared/boards-exemplos'

const invokeHandlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
vi.mock('electron', () => ({
  ipcMain: {
    handle: (channel: string, handler: (event: unknown, ...args: unknown[]) => unknown) => invokeHandlers.set(channel, handler),
    on: () => undefined,
  },
}))

const { setLockGate } = await import('../src/main/ipc')
const { createBoardsStore } = await import('../src/main/boards/store')
const { registerBoardsIpc } = await import('../src/main/boards/ipc')

const ORIGIN = 'scribe://app'
const trusted = { senderFrame: { url: `${ORIGIN}/index.html` } }
const INVALIDO = { ok: false, erro: 'invalido', mensagem: BOARDS_ERRO_TEXTO.invalido }
const exemplo = (): unknown => structuredClone(BOARDS_EXEMPLOS[0]?.input)

const dirs: string[] = []
let locked = false
afterEach(() => {
  locked = false
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'boards-ipc-'))
  dirs.push(dir)
  const emitidas: BoardsView[] = []
  // O mesmo desenho do `index.ts`: o `onChange` do store só manda às janelas desbloqueado.
  const store = createBoardsStore({ dir, onChange: (view) => void (!locked && emitidas.push(view)) })
  const mensagens = vi.fn(() => Promise.resolve({ estado: 'desligado' as const }))
  setLockGate(() => locked)
  invokeHandlers.clear()
  registerBoardsIpc({ appOrigin: ORIGIN, store, mensagens })
  return { store, emitidas, mensagens, file: join(dir, BOARDS_FILE) }
}

function canal(nome: string): (event: unknown, ...args: unknown[]) => unknown {
  const handler = invokeHandlers.get(nome)
  if (!handler) throw new Error(`canal não registrado: ${nome}`)
  return handler
}

describe('canais dos boards', () => {
  it('registra os sete canais (o scribe:boards-pedir é do contrato 185)', () => {
    setup()
    expect([...invokeHandlers.keys()].sort()).toEqual(['scribe:boards-delete', 'scribe:boards-duplicate', 'scribe:boards-get', 'scribe:boards-list', 'scribe:boards-pedir', 'scribe:boards-save', 'scribe:boards-whatsapp-mensagens'])
  })

  it('CA6: campo a mais é invalido sem chamar o store; save bom emite uma vez a view nova', async () => {
    const ctx = setup()
    const save = vi.spyOn(ctx.store, 'save')
    expect(await canal('scribe:boards-save')(trusted, { board: exemplo(), extra: 1 })).toEqual(INVALIDO)
    expect(await canal('scribe:boards-delete')(trusted, { id: 'x'.repeat(65) })).toEqual(INVALIDO)
    expect(await canal('scribe:boards-duplicate')(trusted, { id: '' })).toEqual(INVALIDO)
    expect(await canal('scribe:boards-get')(trusted, { id: 'b1', mais: true })).toBeNull()
    expect(save).not.toHaveBeenCalled()
    expect(existsSync(ctx.file)).toBe(false)
    expect(ctx.emitidas).toHaveLength(0)

    // O board em si é conferido pelo store, com a mensagem do primeiro problema.
    expect(await canal('scribe:boards-save')(trusted, { board: { nome: '', origem: 'manual', widgets: [] } })).toMatchObject({ ok: false, erro: 'invalido', mensagem: expect.stringContaining('nome') })
    expect(ctx.emitidas).toHaveLength(0)

    const criado = (await canal('scribe:boards-save')(trusted, { board: exemplo() })) as { ok: true; id: string }
    expect(criado).toMatchObject({ ok: true, id: expect.any(String) })
    expect(ctx.emitidas).toHaveLength(1)
    expect(ctx.emitidas[0]).toEqual(await ctx.store.list())
    expect(ctx.emitidas[0]?.boards.map((b) => b.id)).toEqual([criado.id])
    expect(await canal('scribe:boards-list')(trusted)).toEqual(ctx.emitidas[0])
    expect(await canal('scribe:boards-get')(trusted, { id: criado.id })).toMatchObject({ id: criado.id, nome: 'WhatsApp ao vivo' })

    const copia = (await canal('scribe:boards-duplicate')(trusted, { id: criado.id })) as { ok: true; id: string }
    expect(copia.ok).toBe(true)
    expect(ctx.emitidas).toHaveLength(2)
    expect(await canal('scribe:boards-delete')(trusted, { id: copia.id })).toEqual({ ok: true, id: null })
    expect(ctx.emitidas).toHaveLength(3)
    expect(await canal('scribe:boards-delete')(trusted, { id: copia.id })).toMatchObject({ ok: false, erro: 'nao-encontrado' })
    expect(ctx.emitidas).toHaveLength(3)
  })

  it('CA6: bloqueado, o handle recusa antes do handler e nada é emitido', async () => {
    const ctx = setup()
    locked = true
    await expect(Promise.resolve().then(() => canal('scribe:boards-save')(trusted, { board: exemplo() }))).rejects.toThrow(/^locked$/)
    await expect(Promise.resolve().then(() => canal('scribe:boards-whatsapp-mensagens')(trusted, { dias: 7 }))).rejects.toThrow(/^locked$/)
    expect(ctx.emitidas).toHaveLength(0)
    expect(ctx.mensagens).not.toHaveBeenCalled()
    expect(existsSync(ctx.file)).toBe(false)
  })

  it('CA6: mensagens com dias fora de 1 a 30 devolvem desligado sem chamar a dependência', async () => {
    const ctx = setup()
    const mensagens = canal('scribe:boards-whatsapp-mensagens')
    expect(await mensagens(trusted, { dias: 31 })).toEqual({ estado: 'desligado' })
    expect(await mensagens(trusted, { dias: 0 })).toEqual({ estado: 'desligado' })
    expect(await mensagens(trusted, { dias: 1.5 })).toEqual({ estado: 'desligado' })
    expect(await mensagens(trusted, { dias: 7, chat: 'x' })).toEqual({ estado: 'desligado' })
    expect(ctx.mensagens).not.toHaveBeenCalled()
    expect(await mensagens(trusted, { dias: 30 })).toEqual({ estado: 'desligado' })
    expect(ctx.mensagens).toHaveBeenCalledWith(30)
  })

  it('exceção ao gravar vira falhou; leitura com exceção responde tipado', async () => {
    const ctx = setup()
    const logs: string[] = []
    invokeHandlers.clear()
    registerBoardsIpc({
      appOrigin: ORIGIN,
      store: { ...ctx.store, save: () => Promise.reject(new Error('disco cheio')), list: () => Promise.reject(new Error('quebrou')), get: () => Promise.reject(new Error('quebrou')) },
      mensagens: () => Promise.reject(new Error('ponte caiu')),
      log: (message) => void logs.push(message),
    })
    const falhou = { ok: false, erro: 'falhou', mensagem: BOARDS_ERRO_TEXTO.falhou }
    expect(await canal('scribe:boards-save')(trusted, { board: exemplo() })).toEqual(falhou)
    expect(await canal('scribe:boards-list')(trusted)).toEqual(falhou)
    expect(await canal('scribe:boards-get')(trusted, { id: 'b1' })).toBeNull()
    expect(await canal('scribe:boards-whatsapp-mensagens')(trusted, { dias: 7 })).toEqual({ estado: 'desligado' })
    expect(logs).toHaveLength(4)
    for (const linha of logs) expect(linha).not.toContain('WhatsApp ao vivo')
  })
})
