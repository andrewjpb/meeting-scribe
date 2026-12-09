// A ferramenta `baixar_pdf` (contrato 199, assistente-anexos D12, R16): o PDF de um endereço que a própria pessoa escreveu
// nesta conversa (a pergunta do turno ou uma pergunta anterior dela), pelas regras de `WebUrlList` (consulta diferente
// não vale). Endereço que veio de material (mensagem, email, página, arquivo) é recusado sem baixar: para ele existe o
// cartão `pdf-baixar`, que só baixa no clique. O download é o de `pdf-link.ts`; o PDF entra na conversa como anexo
// enviado (`addDownloaded`, origem link) e a cópia `Midia - Anexo - <hash>.pdf` vai para a pasta da conversa.
// É ferramenta de mídia (conta no limite de mídias da pergunta). O passo mostra só o site, nunca o endereço inteiro.
// Nada daqui vai para log.
import { z } from 'zod'
import { ASSISTANT_MEDIA_PER_QUESTION_MAX } from '../../shared/assistant'
import { CHAT_ATTACH_REFUSAL_TEXT, PDF_LINK_ERROR_TEXT, type ChatAttachAddResult } from '../../shared/chat-attachments'
import { fetchableUrl, urlsIn, WebUrlList } from '../acp/web'
import { mediaFileName, writeMediaFile, type MediaBudget } from './media-files'
import type { PdfLinkResult } from './pdf-link'
import { TOOL_ROUNDS_MAX, type AssistantTool, type ToolResult } from './tools'

export const PDF_TOOL_NAME = 'baixar_pdf'
const PENDING = 'Baixando um PDF'
export const PDF_TOOL_NOT_TYPED_NOTE =
  'Recusado: este endereço não foi escrito pela pessoa nesta conversa. Se ele veio de uma mensagem, de um email, de uma página ou de um arquivo, proponha o cartão pdf-baixar.'

export interface PdfToolsDeps {
  /** `downloadPdf` com a rede do app (o teste troca). */
  download: (url: string) => Promise<PdfLinkResult>
  /** `chatAttachments.addDownloaded`. */
  attach: (chatId: string, name: string, bytes: Uint8Array, site: string) => Promise<ChatAttachAddResult>
  budget: MediaBudget
  /** As perguntas da pessoa gravadas na conversa (só o texto dela). */
  userTexts: (chatId: string) => Promise<readonly string[]>
}

const argsSchema = z.object({ ferramenta: z.literal(PDF_TOOL_NAME).optional(), url: z.string().min(1).max(4_000) }).strict()

const refused = (label: string, note: string): ToolResult => ({ file: null, ok: false, label: `${PENDING}: ${label}`, note })

/** A ferramenta `baixar_pdf` (uma lista com ela só, para juntar às outras do Assistente). */
export function createPdfTools(deps: PdfToolsDeps): AssistantTool[] {
  const tool: AssistantTool = {
    name: PDF_TOOL_NAME,
    describe:
      'Baixa o PDF de um endereço que a própria pessoa escreveu nesta conversa e o deixa na pasta para abrir com Read. Campo: "url" (o endereço inteiro, como a pessoa escreveu). Endereço que veio de uma mensagem, de um email, de uma página ou de um arquivo não serve aqui: proponha o cartão pdf-baixar.',
    pending: PENDING,
    step: 'Read',
    media: true,
    rounds: TOOL_ROUNDS_MAX + ASSISTANT_MEDIA_PER_QUESTION_MAX,
    async run(args, folder, context) {
      const parsed = argsSchema.safeParse(args)
      if (!parsed.success) return refused('pedido inválido', 'Pedido inválido: use "url", o endereço inteiro do PDF como a pessoa escreveu.')
      const url = fetchableUrl(parsed.data.url)
      if (!url) return refused(PDF_LINK_ERROR_TEXT.endereco, `${PDF_LINK_ERROR_TEXT.endereco} Nada foi baixado.`)
      if (!context) return refused('endereço não escrito pela pessoa', PDF_TOOL_NOT_TYPED_NOTE)
      const typed = new WebUrlList()
      const texts = [context.request, ...(await deps.userTexts(context.chatId).catch(() => [] as readonly string[]))]
      for (const text of texts) for (const found of urlsIn(text)) typed.add(found)
      if (!typed.has(url)) return refused('endereço não escrito pela pessoa', PDF_TOOL_NOT_TYPED_NOTE)
      if (!deps.budget.take(context.turnId, `Link\n${url.href}`))
        return refused(
          'limite da pergunta',
          `Recusado: já foram abertas ${ASSISTANT_MEDIA_PER_QUESTION_MAX} mídias nesta pergunta, o limite de ${ASSISTANT_MEDIA_PER_QUESTION_MAX} arquivos por pergunta. Responda com o que já tem e diga que a pessoa pode perguntar de novo.`,
        )
      const got = await deps.download(url.href)
      // "Parar" durante o download: nada é anexado nem gravado.
      if (context.signal.aborted) return refused('interrompido', 'Interrompido pela pessoa: o PDF não foi anexado. Nada foi gravado.')
      if (!got.ok) {
        const text = PDF_LINK_ERROR_TEXT[got.error]
        return refused(text, `Não foi possível baixar o PDF: ${text} Nada foi gravado.`)
      }
      const added = await deps.attach(context.chatId, got.name, got.bytes, got.site)
      if (!added.ok) {
        const text = added.error === 'tipo' || added.error === 'disfarcado' ? PDF_LINK_ERROR_TEXT['nao-pdf'] : CHAT_ATTACH_REFUSAL_TEXT[added.error]
        return refused(text, `Não foi possível guardar o PDF: ${text} Nada foi gravado.`)
      }
      const file = mediaFileName('Anexo', `${context.chatId}\n${added.attachment.id}`, 'pdf')
      await writeMediaFile(folder, file, got.bytes)
      return { file, label: `Baixou o PDF «${added.attachment.name}» de ${got.site}` }
    },
  }
  return [tool]
}
