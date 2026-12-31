// Contrato 254: avisa, ao gerar a versão, quando a biblioteca do WhatsApp fixada passou de 60 dias (o WhatsApp recusa
// cliente velho). Só lê o arquivo local: não vai à rede, não troca nada e sai sempre com código 0. Sem aviso, não imprime.
// Uso: node idade-biblioteca.mjs [--arquivo <json>] [--hoje AAAA-MM-DD]
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const LIMITE_DIAS = 60
const DIA_MS = 86_400_000
const ARQUIVO = fileURLToPath(new URL('../../../services/whatsapp-bridge/neonize-fixado.json', import.meta.url))

/** O dia de calendário em ms à meia-noite UTC (o fuso e o horário de verão não entram na conta); data que não existe lança. */
function dia(texto) {
  if (typeof texto !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(texto)) throw new Error('data fora do formato')
  const ms = Date.parse(`${texto}T00:00:00Z`)
  if (Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== texto) throw new Error('data que não existe')
  return ms
}

/** O dia de hoje no fuso do Mac, também em ms à meia-noite UTC. */
function diaDeHoje() {
  const agora = new Date()
  return Date.UTC(agora.getFullYear(), agora.getMonth(), agora.getDate())
}

try {
  const { values } = parseArgs({ options: { arquivo: { type: 'string' }, hoje: { type: 'string' } } })
  const { publicadaEm } = JSON.parse(readFileSync(values.arquivo ?? ARQUIVO, 'utf8'))
  const hoje = values.hoje === undefined ? diaDeHoje() : dia(values.hoje)
  const idade = (hoje - dia(publicadaEm)) / DIA_MS
  if (idade > LIMITE_DIAS) console.log(`A biblioteca do WhatsApp tem ${idade} dias: confira se há versão nova antes de publicar.`)
} catch {
  console.log('Não deu para conferir a idade da biblioteca do WhatsApp: confira neonize-fixado.json.')
}
