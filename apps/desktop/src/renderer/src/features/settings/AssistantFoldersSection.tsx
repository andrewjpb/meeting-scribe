import { AssistantFoldersList } from './AssistantFoldersList'

/**
 * "Pastas que o Assistente pode ler" (contrato 167, mockups 01 e 02). Contrato 198: a lista, os botões e os avisos vivem
 * em `AssistantFoldersList` (o mesmo miolo da linha Pastas do Contexto do Assistente); aqui fica só o bloco com a âncora.
 * As recusas viram avisos abaixo do bloco, que somem ao adicionar com sucesso ou ao sair da aba (`active`).
 */
export function AssistantFoldersSection({ active }: { active: boolean }) {
  return (
    <div id="settings-assistant-folders" data-settings-assistant-folders className="flex flex-col gap-2">
      <AssistantFoldersList variant="configuracoes" active={active} />
    </div>
  )
}
