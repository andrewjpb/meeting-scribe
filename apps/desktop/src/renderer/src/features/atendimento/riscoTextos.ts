// Contrato 193 (D15): as frases do aviso de risco do "Responder sozinho", num lugar só. O painel da conversa
// (`AtendimentoRisk.tsx`) e os cartões do Assistente (`features/chat/AtendimentoCards.tsx`) mostram as mesmas.
import { ritmoDeAte } from '@shared/whatsapp-ritmo'

export const RISCO_TITULO = 'Antes de deixar um agente responder sozinho'
export const RISCO_CLIENTE =
  'O WhatsApp do app funciona com um cliente não oficial. Responder mensagens de forma automática aumenta a chance de o WhatsApp suspender ou bloquear o seu número, às vezes sem aviso.'
export const RISCO_DIMINUIR = 'Para diminuir o risco, nesta conversa o agente:'
export const RISCO_MESMO_ASSIM = 'Mesmo assim o risco continua. Se preferir, use o modo Rascunho: o agente só propõe e quem envia é você.'

/**
 * Contrato 206 (Decisão 1 do plan `whatsapp-ritmo`): a lista do aviso de risco com o ritmo que vale na conversa (o padrão
 * das configurações ou o atraso próprio), em segundos. Lida, divisão e "digitando…" entram só ligados.
 */
export function riscoLinhas(r: { minSeconds: number; maxSeconds: number; markRead: boolean; typing: boolean; split: boolean; maxPerHour: number }): string[] {
  const atraso = ritmoDeAte(r.minSeconds, r.maxSeconds)
  return [
    r.minSeconds === r.maxSeconds ? `espera ${atraso} antes de responder;` : `espera de ${atraso} antes de responder;`,
    ...(r.markRead ? ['marca como lida e “lê” por alguns segundos;'] : []),
    ...(r.typing ? ['mostra “digitando…” antes de enviar;'] : []),
    ...(r.split ? ['manda respostas longas em até 3 mensagens curtas;'] : []),
    `responde no máximo ${r.maxPerHour} vezes por hora.`,
  ]
}
