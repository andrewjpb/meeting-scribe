import { Folder, FolderOpen, TriangleAlert } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { folderLabel, type FolderAddResult } from '@shared/assistant-folders'
import { ASSISTANT_FOLDERS_NAME } from '@shared/settings-index'
import { useSettings } from '../../app/settingsStore'
import { Button } from '../../design/Button'
import { Icon } from '../../design/Icon'
import { Note } from '../../design/Note'
import { Section } from '../../design/Section'
import { FOLDER_ADD_FAILED_TEXT, FOLDER_REMOVE_FAILED_TEXT, folderAddNotices, folderDisplayPath } from './assistantFoldersFormat'

/** A descrição da seção em Configurações › Claude. */
export const ASSISTANT_FOLDERS_HELP =
  'O Assistente só lê; nunca altera, move ou apaga. Pastas ocultas, a pasta pessoal inteira e as do sistema não podem ser escolhidas. Em cada conversa, ligue a fonte Pastas no painel Contexto.'

/** O que um "Adicionar pasta…" devolve: a resposta do main (`null` quando o canal rejeitou) e os avisos para mostrar. */
export interface FolderAddOutcome {
  result: FolderAddResult | null
  notices: string[]
}

/**
 * Contrato 198 (clique duplo): o "Adicionar pasta…" chama o canal só uma vez por vez. Enquanto a chamada anterior não
 * voltou (o seletor do Mac ainda aberto), a nova devolve `null` sem chamar o canal; a recusa vira `folderAddNotices` e a
 * rejeição do canal, `[FOLDER_ADD_FAILED_TEXT]`. Sem DOM: testado em test/renderer/chat-pastas-contexto.test.tsx.
 */
export function createFolderAdder(invoke: (channel: 'scribe:assistant-folder-add') => Promise<FolderAddResult>): () => Promise<FolderAddOutcome> | null {
  let pending = false
  return () => {
    if (pending) return null
    pending = true
    return invoke('scribe:assistant-folder-add')
      .then(
        (result): FolderAddOutcome => ({ result, notices: folderAddNotices(result) }),
        (): FolderAddOutcome => ({ result: null, notices: [FOLDER_ADD_FAILED_TEXT] }),
      )
      .finally(() => {
        pending = false
      })
  }
}

/**
 * Contrato 198: a lista de "Pastas que o Assistente pode ler" (contrato 167), a mesma em Configurações › Claude
 * (`configuracoes`, o desenho de sempre) e na linha Pastas do Contexto do Assistente (`contexto`, mockup 06: linhas de
 * 28, "Remover" como texto e os avisos numa linha 12 com `role="status"`, nunca `Note` nem janela). A lista só muda pelo
 * main (`scribe:assistant-folder-add`, o diálogo nativo, e `scribe:assistant-folder-remove`); a tela mostra
 * `settings.assistant.folders`, que volta pelo `scribe:settings-changed`. Os avisos somem ao adicionar com sucesso ou
 * quando `active` vira `false`. `onAdded` recebe cada resposta do canal. `initialNotices`: só para o render estático dos
 * testes.
 */
export function AssistantFoldersList({
  variant,
  active = true,
  onAdded,
  initialNotices = [],
}: {
  variant: 'configuracoes' | 'contexto'
  active?: boolean
  onAdded?: (result: FolderAddResult) => void
  initialNotices?: string[]
}) {
  const folders = useSettings((state) => state.settings.assistant.folders)
  const [adding, setAdding] = useState(false)
  const [notices, setNotices] = useState<string[]>(initialNotices)
  const [adder] = useState(() => createFolderAdder((channel) => window.__scribeApi.invoke(channel)))
  // A resposta chega depois do diálogo: vale o `onAdded` (e o escopo dele) do render mais recente.
  const onAddedRef = useRef(onAdded)
  useEffect(() => {
    onAddedRef.current = onAdded
  })

  // Saiu da aba (ou abriu a busca): os avisos somem. Ajuste no próprio render, sem efeito.
  const [wasActive, setWasActive] = useState(active)
  if (active !== wasActive) {
    setWasActive(active)
    if (!active) setNotices([])
  }

  const add = (): void => {
    const run = adder()
    if (!run) return
    setAdding(true)
    void run
      .then(({ result, notices: next }) => {
        setNotices(next)
        if (result) onAddedRef.current?.(result)
      })
      .finally(() => setAdding(false))
  }
  const remove = (id: string): void => {
    window.__scribeApi.invoke('scribe:assistant-folder-remove', { id }).then(
      ({ ok }) => setNotices(ok ? [] : [FOLDER_REMOVE_FAILED_TEXT]),
      () => setNotices([FOLDER_REMOVE_FAILED_TEXT]),
    )
  }

  if (variant === 'contexto') {
    return (
      <div className="flex flex-col gap-1">
        {folders.length > 0 && (
          <ul data-chat-folders className="flex flex-col">
            {folders.map((folder) => {
              const name = folderLabel(folder.path)
              return (
                <li key={folder.id} data-assistant-folder-id={folder.id} className="flex h-7 min-w-0 items-center gap-2">
                  <span className="shrink-0 text-text-muted">
                    <Icon icon={Folder} size={14} />
                  </span>
                  <span className="flex min-w-0 flex-1 items-baseline gap-1.5" title={folder.path}>
                    <span className="max-w-full shrink-0 truncate text-13 text-text">{name}</span>
                    <span className="min-w-0 truncate text-12 text-text-muted">{folderDisplayPath(folder.path)}</span>
                  </span>
                  <button
                    type="button"
                    data-action="chat-folder-remove"
                    aria-label={`Remover a pasta ${name}`}
                    onClick={() => remove(folder.id)}
                    className="no-drag shrink-0 rounded-[var(--radius-control)] px-1 text-12 font-medium text-text-muted hover:text-title"
                  >
                    Remover
                  </button>
                </li>
              )
            })}
          </ul>
        )}
        <div className="flex">
          <button
            type="button"
            data-action="assistant-folder-add"
            data-assistant-folder-add=""
            disabled={adding}
            onClick={add}
            className="no-drag inline-flex h-7 shrink-0 items-center gap-1.5 rounded-[var(--radius-control)] border border-line-strong bg-bg-raised px-2 text-12 font-medium whitespace-nowrap text-title transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out)] hover:bg-bg-sunken disabled:pointer-events-none disabled:opacity-50"
          >
            <Icon icon={FolderOpen} size={14} />
            Adicionar pasta…
          </button>
        </div>
        {notices.map((text) => (
          <p key={text} data-chat-folder-notice role="status" className="text-12 text-rec">
            {text}
          </p>
        ))}
      </div>
    )
  }

  // A `Section` fica aqui, e não em quem monta: os avisos de Configurações vêm logo abaixo dela, fora do contêiner com fio.
  return (
    <>
      <Section title={ASSISTANT_FOLDERS_NAME} description={ASSISTANT_FOLDERS_HELP}>
        {folders.length === 0 ? (
          <p className="py-3 text-13 text-text-muted">Nenhuma pasta escolhida</p>
        ) : (
          folders.map((folder) => (
            <div key={folder.id} data-assistant-folder-id={folder.id} className="flex min-h-11 items-center gap-3 py-2">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] bg-bg-sunken text-text-muted">
                <Icon icon={Folder} />
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-px">
                <p className="truncate text-13 font-medium text-text">{folderLabel(folder.path)}</p>
                <p className="truncate text-12 text-text-muted" title={folder.path}>
                  {folderDisplayPath(folder.path)}
                </p>
              </div>
              <Button variant="secondary" action="assistant-folder-remove" onClick={() => remove(folder.id)}>
                Remover
              </Button>
            </div>
          ))
        )}
        <div data-setting-row data-setting-name={ASSISTANT_FOLDERS_NAME} className="flex min-h-11 flex-wrap items-center gap-3 py-2">
          <Button variant="secondary" icon={FolderOpen} action="assistant-folder-add" data={{ 'data-assistant-folder-add': '' }} disabled={adding} onClick={add}>
            Adicionar pasta…
          </Button>
          <span className="text-12 text-text-faint">Abre a janela do Mac para escolher.</span>
        </div>
      </Section>
      {notices.length > 0 && (
        <div data-assistant-folder-refused className="flex flex-col gap-1">
          {notices.map((text) => (
            <Note key={text} id="assistant-folder-refused" icon={TriangleAlert} role="alert">
              {text}
            </Note>
          ))}
        </div>
      )}
    </>
  )
}
