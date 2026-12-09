// Contrato 198 (mockup 06): a linha Pastas do Contexto do Assistente com a lista de Configurações › Claude, "Adicionar
// pasta…" e "Remover", renderizada com `react-dom/server` (sem DOM nos testes); a regra que liga a fonte ao adicionar
// (`scopeAfterFolderAdd`), o "Adicionar pasta…" que não abre dois seletores (`createFolderAdder`), o destino `pastas` do
// trilho e a seção de Configurações com o mesmo HTML de antes.
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AssistantFolder, FolderAddResult } from '../../src/shared/assistant-folders'
import { chatSourcesOf, type ChatScope } from '../../src/shared/chat'
import { DEFAULT_SETTINGS } from '../../src/shared/settings-defaults'
import { useSettings } from '../../src/renderer/src/app/settingsStore'
import { CONTEXT_TARGETS } from '../../src/renderer/src/features/chat/ContextPanel'
import { scopeAfterFolderAdd, SourcesSection } from '../../src/renderer/src/features/chat/SourcesSection'
import { AssistantFoldersList, createFolderAdder } from '../../src/renderer/src/features/settings/AssistantFoldersList'
import { AssistantFoldersSection } from '../../src/renderer/src/features/settings/AssistantFoldersSection'
import { FOLDER_ADD_FAILED_TEXT, FOLDER_REFUSAL_TEXT, folderAddNotices, folderDisplayPath } from '../../src/renderer/src/features/settings/assistantFoldersFormat'

vi.mock('zustand', async (original) => (await import('./zustand-ssr')).withCurrentState(await original()))

const CLIENTES: AssistantFolder = { id: 'f1', path: '/Users/a/Documents/Clientes', addedAt: '2026-12-09T10:00:00.000Z' }
const CONTRATOS: AssistantFolder = { id: 'f2', path: '/Users/a/Contratos', addedAt: '2026-12-09T10:01:00.000Z' }

const seed = (folders: AssistantFolder[]): void => {
  useSettings.setState({ settings: { ...DEFAULT_SETTINGS, assistant: { ...DEFAULT_SETTINGS.assistant, folders } } })
}

const sources = (scope: ChatScope = { kind: 'all' }): string =>
  renderToStaticMarkup(
    <MemoryRouter>
      <SourcesSection scope={scope} onScope={() => undefined} />
    </MemoryRouter>,
  )

const count = (html: string, needle: string): number => html.split(needle).length - 1

/** O HTML da linha Pastas (o `div` com `data-chat-source="pastas"`, sem nada de dentro com `div`). */
const pastasRow = (html: string): string => /<div data-chat-source="pastas"[^>]*>.*?<\/button><\/div>/.exec(html)?.[0] ?? ''

beforeEach(() => {
  vi.stubGlobal('window', { __scribeApi: { invoke: vi.fn(() => new Promise(() => undefined)), send: vi.fn(), on: vi.fn(() => () => undefined) } })
})

afterEach(() => {
  vi.unstubAllGlobals()
  seed([])
})

describe('a linha Pastas do Contexto (CA1, CA2)', () => {
  it('mostra as pastas com nome, caminho curto, "Remover" e o "Adicionar pasta…" abaixo da linha', () => {
    seed([CLIENTES, CONTRATOS])
    const html = sources()
    expect(html).toContain('data-chat-source="pastas"')
    expect(html.indexOf('data-chat-folders')).toBeGreaterThan(html.indexOf('data-chat-source="pastas"'))
    expect(count(html, 'data-assistant-folder-id=')).toBe(2)
    expect(html).toContain('>Clientes<')
    expect(html).toContain('>Contratos<')
    expect(html).toContain(`>${folderDisplayPath(CLIENTES.path)}<`)
    expect(html).toContain(`>${folderDisplayPath(CONTRATOS.path)}<`)
    expect(folderDisplayPath(CLIENTES.path)).toBe('~/Documents/Clientes')
    expect(html).toContain(`title="${CLIENTES.path}"`)
    expect(count(html, 'data-action="chat-folder-remove"')).toBe(2)
    expect(count(html, 'data-assistant-folder-add')).toBe(1)
    expect(html).toContain('Adicionar pasta…')
    expect(html).toContain('Arquivos das pastas abaixo, as mesmas de Configurações › Claude; só leitura')
    // Com pasta, a linha não fica indisponível.
    expect(pastasRow(html)).not.toContain('data-chat-source-unavailable')
    expect(html).not.toContain('style=')
  })

  it('sem pasta: a linha indisponível com o interruptor desabilitado, sem o link para Configurações, e o "Adicionar pasta…" ali', () => {
    seed([])
    const html = sources()
    const row = pastasRow(html)
    expect(row).toContain('data-chat-source-unavailable')
    expect(row).toMatch(/role="switch"[^>]*disabled=""/)
    expect(row).toContain('Nenhuma pasta escolhida')
    expect(html).not.toContain('chat-source-pastas-settings')
    expect(html).not.toContain('data-chat-folders=')
    expect(html).toMatch(/data-chat-folders-block.*data-assistant-folder-add[^>]*>.*Adicionar pasta…/)
  })
})

describe('scopeAfterFolderAdd (CA3, R14)', () => {
  const added: FolderAddResult = { added: [CLIENTES], refused: [], replaced: [] }

  it('adicionou com a fonte desligada → a fonte ligada e o resto do escopo igual', () => {
    const scope: ChatScope = { kind: '7d', whatsappChats: ['5511999990000@s.whatsapp.net'], whatsappMode: 'chosen', mcpOff: ['github'], sources: { internet: false, funil: true } }
    const next = scopeAfterFolderAdd(scope, added) ?? { kind: 'all' }
    expect(chatSourcesOf(next).pastas).toBe(true)
    expect(next.kind).toBe('7d')
    expect(next.whatsappChats).toEqual(scope.whatsappChats)
    expect(next.whatsappMode).toBe('chosen')
    expect(next.mcpOff).toEqual(['github'])
    const { pastas: _pastas, ...rest } = chatSourcesOf(next)
    const { pastas: _antes, ...before } = chatSourcesOf(scope)
    expect(rest).toEqual(before)
  })

  it('nada adicionado (só recusa) → null', () => {
    expect(scopeAfterFolderAdd({ kind: 'all' }, { added: [], refused: [{ path: '/Users/a', reason: 'sensivel' }], replaced: [] })).toBeNull()
  })

  it('a fonte já ligada e uma pasta nova → null', () => {
    expect(scopeAfterFolderAdd({ kind: 'all', sources: { pastas: true } }, added)).toBeNull()
  })
})

describe('createFolderAdder (CA4, clique duplo)', () => {
  it('ignora a chamada enquanto a anterior não voltou e chama de novo depois', async () => {
    let resolve: (result: FolderAddResult) => void = () => undefined
    const invoke = vi.fn(() => new Promise<FolderAddResult>((done) => (resolve = done)))
    const add = createFolderAdder(invoke)
    const first = add()
    expect(first).not.toBeNull()
    expect(add()).toBeNull()
    expect(invoke).toHaveBeenCalledTimes(1)
    expect(invoke).toHaveBeenCalledWith('scribe:assistant-folder-add')
    const refused: FolderAddResult = { added: [], refused: [{ path: '/Users/a', reason: 'sensivel' }], replaced: [] }
    resolve(refused)
    expect(await first).toEqual({ result: refused, notices: folderAddNotices(refused) })
    expect((await first)?.notices).toEqual([FOLDER_REFUSAL_TEXT.sensivel])
    const third = add()
    expect(third).not.toBeNull()
    expect(invoke).toHaveBeenCalledTimes(2)
  })

  it('a rejeição do canal vira o aviso de falha, e a seguinte chama de novo', async () => {
    const invoke = vi.fn(() => Promise.reject(new Error('fora')))
    const add = createFolderAdder(invoke)
    expect(await add()).toEqual({ result: null, notices: [FOLDER_ADD_FAILED_TEXT] })
    expect(add()).not.toBeNull()
    expect(invoke).toHaveBeenCalledTimes(2)
  })
})

describe('os avisos do Contexto (CA5, N6)', () => {
  it('cada aviso numa linha com role="status", sem Note e sem janela; o "Remover" diz a pasta', () => {
    seed([CLIENTES, CONTRATOS])
    const notices = [FOLDER_REFUSAL_TEXT.sensivel, FOLDER_REFUSAL_TEXT.oculta]
    const html = renderToStaticMarkup(<AssistantFoldersList variant="contexto" initialNotices={notices} />)
    const lines = [...html.matchAll(/<p data-chat-folder-notice="true" role="status"[^>]*>([^<]*)<\/p>/g)].map((match) => match[1])
    expect(lines).toEqual(notices)
    expect(html).not.toContain('assistant-folder-refused')
    expect(html).not.toContain('data-notice')
    expect(html).not.toContain('role="dialog"')
    expect(html).not.toContain('role="alert"')
    expect(html).toContain('aria-label="Remover a pasta Clientes"')
    expect(html).toContain('aria-label="Remover a pasta Contratos"')
  })
})

describe('o destino pastas do trilho (CA6, R15)', () => {
  it('a seção é a linha Pastas e o foco é o "Adicionar pasta…" do bloco do Contexto', () => {
    expect(CONTEXT_TARGETS.pastas.section).toBe('[data-chat-source="pastas"]')
    expect(CONTEXT_TARGETS.pastas.focus).toBe('[data-chat-folders-block] [data-assistant-folder-add]')
    seed([CLIENTES, CONTRATOS])
    const html = sources()
    expect(count(html, 'data-chat-folders-block')).toBe(1)
    expect(html).toMatch(/<div data-chat-folders-block="true">.*data-assistant-folder-add=""/)
  })
})

describe('Configurações › Claude não muda (CA7)', () => {
  it('a seção com as duas pastas tem os mesmos data-* e textos de antes', () => {
    seed([CLIENTES, CONTRATOS])
    const html = renderToStaticMarkup(<AssistantFoldersSection active />)
    expect(html).toContain('id="settings-assistant-folders"')
    expect(html).toContain('data-settings-assistant-folders="true"')
    expect(html).toContain('aria-label="Pastas que o Assistente pode ler"')
    expect(html).toContain('Abre a janela do Mac para escolher.')
    expect(count(html, 'data-assistant-folder-id=')).toBe(2)
    expect(count(html, 'data-action="assistant-folder-remove"')).toBe(2)
    expect(html).toMatch(/data-action="assistant-folder-add" data-assistant-folder-add=""[^>]*>.*Adicionar pasta…/)
    expect(html).toContain('data-setting-name="Pastas que o Assistente pode ler"')
    expect(html).toContain('Em cada conversa, ligue a fonte Pastas no painel Contexto.')
    expect(html).not.toContain('data-chat-folders')
    expect(html).not.toContain('chat-folder-remove')
  })

  it('sem pasta, "Nenhuma pasta escolhida" dentro da seção', () => {
    seed([])
    const html = renderToStaticMarkup(<AssistantFoldersSection active />)
    expect(html).toContain('Nenhuma pasta escolhida')
    expect(html).not.toContain('data-assistant-folder-refused')
  })
})
