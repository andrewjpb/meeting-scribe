// Contrato 237 (assistente-edita-atendimento, D4): a seção "Atendimento no WhatsApp" do `AUTOMACOES.md` passa a levar as
// regras, o tom e o "nunca" de cada agente (uma linha cada, com teto por campo), e em cada conversa atendida o ritmo, o
// horário, a pausa quando você responde e os últimos 5 atendimentos dos últimos 7 dias, lidos do registro do contrato 228.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { AUTOMATIONS_FILE, atendimentoOverview, automationsMarkdown, writeSources, type AtendimentoOverviewFontes } from '../src/main/chat/sources'
import { createAtendimentosRegistro, type AtendimentosRegistro } from '../src/main/whatsapp/atendimento/registro'
import { ATENDIMENTO_BINDING_DEFAULTS, type Atendimento, type AtendimentoAgent, type AtendimentoBinding, type AtendimentoState } from '../src/shared/atendimento'
import { WHATSAPP_RITMO_DEFAULTS } from '../src/shared/whatsapp-ritmo'

const SP = 'America/Sao_Paulo'
const NOW = Date.parse('2026-11-23T10:00:00-03:00')
const PEDRO = '5511933330000@s.whatsapp.net'
const BRUNO = '5511922220000@s.whatsapp.net'
const MIN = 60_000
const H = 60 * MIN
const D = 24 * H
const SNAPSHOT = { agents: [], tasks: [], runs: [] }
const iso = (ms: number): string => new Date(ms).toISOString()

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

const agente = (extra: Partial<AtendimentoAgent> = {}): AtendimentoAgent => ({
  id: 'ag-1',
  name: 'Atendente da loja',
  instructions: '',
  tone: '',
  never: '',
  model: 'sonnet',
  createdAt: iso(NOW - D),
  updatedAt: iso(NOW - D),
  ...extra,
})

const vinculo = (extra: Partial<AtendimentoBinding> = {}): AtendimentoBinding => ({ ...ATENDIMENTO_BINDING_DEFAULTS, chatId: PEDRO, agentId: 'ag-1', updatedAt: iso(NOW - D), ...extra })

const estado = (agents: AtendimentoAgent[], bindings: AtendimentoBinding[] = []): AtendimentoState => ({ agents, bindings, pausedAll: false, riskAcceptedAt: null })

const nomes: Record<string, string> = { [PEDRO]: 'Pedro Alves', [BRUNO]: 'Bruno Lima' }
const chatName = (chatId: string): Promise<string | null> => Promise.resolve(nomes[chatId] ?? null)

async function fonte(state: AtendimentoState, fontes: AtendimentoOverviewFontes = {}): Promise<string> {
  return automationsMarkdown(SNAPSHOT, SP, await atendimentoOverview(state, chatName, NOW, fontes))
}

/** A linha que começa com `prefixo` (a primeira), sem o fim de linha. */
const linha = (text: string, prefixo: string): string => text.split('\n').find((row) => row.startsWith(prefixo)) ?? ''

/** As linhas de atendimento recente logo embaixo da conversa de `nome`. */
function recentes(text: string, nome: string): string[] {
  const rows = text.split('\n')
  const start = rows.findIndex((row) => row.startsWith(`- Conversa atendida: ${nome} `))
  if (start < 0) return []
  const out: string[] = []
  for (const row of rows.slice(start + 1)) {
    if (!row.startsWith('  - ')) break
    out.push(row)
  }
  return out
}

function registroReal(): AtendimentosRegistro {
  const dir = mkdtempSync(join(tmpdir(), 'assistente-fontes-atendimento-'))
  dirs.push(dir)
  return createAtendimentosRegistro({ dir, antigas: () => Promise.resolve([]), now: () => NOW })
}

const atendimento = (n: number, chegouEm: number, extra: Partial<Atendimento> = {}): Atendimento => ({
  id: `msg-${n}`,
  chatId: PEDRO,
  agentId: 'ag-1',
  desfecho: 'respondeu',
  chegouEm: iso(chegouEm),
  mensagens: 1,
  registradoEm: iso(chegouEm + MIN),
  respondidoEm: iso(chegouEm + 3 * MIN),
  ...extra,
})

describe('contrato 237: as fontes do atendimento', () => {
  it('CA1: regras, tom e "nunca" na linha do agente, cada um numa linha só', async () => {
    const text = await fonte(
      estado([
        agente({
          instructions: 'Responda dúvidas sobre prazos.\n\n  Para   orçamento,\r\npasse para mim.\r\n',
          tone: 'Cordial,\tsem   gírias',
          never: 'Nunca prometa desconto.\nNunca passe o telefone.',
        }),
      ]),
    )
    expect(linha(text, '- Agente de atendimento:')).toBe(
      '- Agente de atendimento: Atendente da loja · modelo Sonnet · regras: Responda dúvidas sobre prazos. / Para orçamento, / passe para mim. · tom: Cordial, sem gírias · nunca: Nunca prometa desconto. / Nunca passe o telefone.',
    )
    // Cerca de código vinda das regras não fecha bloco nenhum.
    const cerca = await fonte(estado([agente({ instructions: 'antes\n```\ndepois' })]))
    expect(linha(cerca, '- Agente de atendimento:')).toContain("regras: antes / ''' / depois")
  })

  it('CA2: o teto de cada campo (regras 2000, "nunca" 1000, tom 300) e o campo vazio que não aparece', async () => {
    const noTeto = await fonte(estado([agente({ instructions: 'r'.repeat(2000), tone: 't'.repeat(300), never: 'n'.repeat(1000) })]))
    expect(linha(noTeto, '- Agente de atendimento:')).toBe(`- Agente de atendimento: Atendente da loja · modelo Sonnet · regras: ${'r'.repeat(2000)} · tom: ${'t'.repeat(300)} · nunca: ${'n'.repeat(1000)}`)
    expect(noTeto).not.toContain('(cortado)')

    const regras = linha(await fonte(estado([agente({ instructions: 'r'.repeat(2001) })])), '- Agente de atendimento:')
    expect(regras).toBe(`- Agente de atendimento: Atendente da loja · modelo Sonnet · regras: ${'r'.repeat(2000)}… (cortado)`)
    const tom = linha(await fonte(estado([agente({ tone: 't'.repeat(301) })])), '- Agente de atendimento:')
    expect(tom).toBe(`- Agente de atendimento: Atendente da loja · modelo Sonnet · tom: ${'t'.repeat(300)}… (cortado)`)
    const nunca = linha(await fonte(estado([agente({ never: 'n'.repeat(1001) })])), '- Agente de atendimento:')
    expect(nunca).toBe(`- Agente de atendimento: Atendente da loja · modelo Sonnet · nunca: ${'n'.repeat(1000)}… (cortado)`)

    // O teto conta depois de juntar as linhas.
    const juntas = linha(await fonte(estado([agente({ tone: `${'a'.repeat(150)}\n${'b'.repeat(150)}` })])), '- Agente de atendimento:')
    expect(juntas).toBe(`- Agente de atendimento: Atendente da loja · modelo Sonnet · tom: ${'a'.repeat(150)} / ${'b'.repeat(147)}… (cortado)`)

    // Vazio, ou só espaços e quebras: o campo não aparece.
    const vazio = linha(await fonte(estado([agente({ instructions: 'Só isto.', tone: '  \n \n', never: '' })])), '- Agente de atendimento:')
    expect(vazio).toBe('- Agente de atendimento: Atendente da loja · modelo Sonnet · regras: Só isto.')
    expect(vazio).not.toContain('tom:')
    expect(vazio).not.toContain('nunca:')
  })

  it('CA3: ritmo, horário e pausa quando você responde no fim da linha da conversa, sem mudar o que já existia', async () => {
    const state = estado(
      [agente()],
      [
        vinculo({ pausedUntil: iso(NOW + H), hours: { days: [1, 2, 3, 4, 5], start: '08:00', end: '18:00' }, pauseOnMyReplyMinutes: 60 }),
        vinculo({ chatId: BRUNO, ritmo: 'proprio', delayMinSeconds: 45, delayMaxSeconds: 180, hours: { days: [0, 1, 2, 3, 4, 5, 6], start: '22:00', end: '06:00' }, pauseOnMyReplyMinutes: 0 }),
      ],
    )
    // Sem o ritmo das Configurações, o padrão do app (Natural, 2 a 5 min).
    const text = await fonte(state)
    expect(linha(text, '- Conversa atendida: Pedro Alves')).toBe(
      `- Conversa atendida: Pedro Alves · id da conversa: ${PEDRO} · agente Atendente da loja · modo Rascunho · ligado · apresenta-se como assistente: não · pausado até seg 23/11 11:00 · responde em 2 a 5 min · atende das 08:00 às 18:00 (seg, ter, qua, qui, sex) · pausa 60 min quando você responde`,
    )
    // Ritmo próprio, todos os dias (sem a lista dos dias) e pausa 0.
    expect(linha(text, '- Conversa atendida: Bruno Lima')).toBe(
      `- Conversa atendida: Bruno Lima · id da conversa: ${BRUNO} · agente Atendente da loja · modo Rascunho · ligado · apresenta-se como assistente: não · responde em 45 s a 3 min · atende das 22:00 às 06:00 · não pausa quando você responde`,
    )

    // O ritmo padrão das Configurações, com os pisos de `ritmoEfetivo`; sem horário, nada de "atende".
    const rapido = await fonte(estado([agente()], [vinculo({ pauseOnMyReplyMinutes: 15 })]), { ritmo: { ...WHATSAPP_RITMO_DEFAULTS, preset: 'rapido' } })
    expect(linha(rapido, '- Conversa atendida: Pedro Alves')).toMatch(/ · apresenta-se como assistente: não · responde em 20 s a 1 min · pausa 15 min quando você responde$/)
    const personalizado = await fonte(estado([agente()], [vinculo()]), { ritmo: { ...WHATSAPP_RITMO_DEFAULTS, preset: 'personalizado', minSeconds: 1, maxSeconds: 600 } })
    expect(linha(personalizado, '- Conversa atendida: Pedro Alves')).toContain(' · responde em 5 s a 10 min · ')
    expect(personalizado).not.toContain('atende das')
  })

  it('CA4: os últimos 5 atendimentos dos últimos 7 dias, do mais novo para o mais velho, com as frases de atendimento-texto', async () => {
    const registro = registroReal()
    const state = estado([agente()], [vinculo(), vinculo({ chatId: BRUNO })])

    // Nenhum atendimento: a linha que diz isso.
    const zero = await fonte(state, { registro })
    expect(recentes(zero, 'Pedro Alves')).toEqual(['  - nenhum atendimento nos últimos 7 dias'])
    expect(zero).toContain('Embaixo de cada conversa atendida, os últimos 5 atendimentos dela nos últimos 7 dias, do mais novo para o mais velho.')

    // Três: na ordem, cada um com a hora (dd/mm HH:MM no fuso), o desfecho, o motivo ou detalhe e a espera.
    await registro.gravar(atendimento(1, NOW - 2 * D, { tema: 'TEMA-SECRETO', mensagens: 2 }))
    await registro.gravar(
      atendimento(2, NOW - D, { desfecho: 'nao-respondeu', semResposta: 'dono-respondeu', ate: iso(NOW - D + H), respondidoEm: undefined, encerradoEm: iso(NOW - D + 9 * MIN), mensagens: 3 }),
    )
    await registro.gravar(atendimento(3, NOW - 30 * MIN, { desfecho: 'passou', detalhe: 'Pediu orçamento', respondidoEm: undefined }))
    const tres = await fonte(state, { registro })
    expect(recentes(tres, 'Pedro Alves')).toEqual([
      '  - 23/11 09:30 · Passou para você · Pediu orçamento · esperando há 30 min',
      '  - 22/11 10:00 · Não respondeu · você tinha respondido há pouco (pausa até 22/11 11:00) · 3 mensagens · esperou 9 min',
      '  - 21/11 10:00 · Respondeu · 2 mensagens · esperou 3 min',
    ])
    expect(tres).not.toContain('TEMA-SECRETO')
    // A outra conversa continua sem atendimento.
    expect(recentes(tres, 'Bruno Lima')).toEqual(['  - nenhum atendimento nos últimos 7 dias'])

    // Oito no período e um de 8 dias atrás: só os 5 mais novos, e o de 8 dias nunca.
    for (let n = 4; n <= 8; n += 1) await registro.gravar(atendimento(n, NOW - n * H))
    await registro.gravar(atendimento(9, NOW - 8 * D))
    const oito = recentes(await fonte(state, { registro }), 'Pedro Alves')
    expect(oito).toEqual([
      '  - 23/11 09:30 · Passou para você · Pediu orçamento · esperando há 30 min',
      '  - 23/11 06:00 · Respondeu · esperou 3 min',
      '  - 23/11 05:00 · Respondeu · esperou 3 min',
      '  - 23/11 04:00 · Respondeu · esperou 3 min',
      '  - 23/11 03:00 · Respondeu · esperou 3 min',
    ])
    expect(oito.join('\n')).not.toContain('15/11')

    // Só o de 8 dias atrás: fora do período, a conversa diz que não houve nenhum.
    const velho = registroReal()
    await velho.gravar(atendimento(1, NOW - 8 * D))
    expect(recentes(await fonte(state, { registro: velho }), 'Pedro Alves')).toEqual(['  - nenhum atendimento nos últimos 7 dias'])
  })

  it('CA5: o registro que falha deixa a conversa sem os recentes, sem erro; sem registro, nenhuma conversa traz', async () => {
    const state = estado([agente()], [vinculo(), vinculo({ chatId: BRUNO })])
    const bom = registroReal()
    await bom.gravar(atendimento(1, NOW - H, { chatId: BRUNO }))
    const registro: Pick<AtendimentosRegistro, 'listar'> = {
      listar: (request) => (request?.chatId === PEDRO ? Promise.reject(new Error('ilegível')) : bom.listar(request)),
    }
    const text = await fonte(state, { registro })
    expect(linha(text, '- Conversa atendida: Pedro Alves')).toContain('pausa 60 min quando você responde')
    expect(recentes(text, 'Pedro Alves')).toEqual([])
    expect(recentes(text, 'Bruno Lima')).toEqual(['  - 23/11 09:00 · Respondeu · esperou 3 min'])

    // Tudo falhando: o `AUTOMACOES.md` sai inteiro, com as conversas e sem os recentes.
    const folder = mkdtempSync(join(tmpdir(), 'assistente-fonte-'))
    dirs.push(folder)
    const quebrado: Pick<AtendimentosRegistro, 'listar'> = { listar: () => Promise.reject(new Error('ilegível')) }
    await writeSources(
      {
        state: () => Promise.resolve({ now: NOW, timeZone: SP, version: '0.35.0', recording: null, google: 'não conectada', whatsapp: 'Conectado', automationsPaused: null, agents: [], tasks: [] }),
        guide: () => Promise.resolve('guia'),
        automations: () => Promise.resolve(SNAPSHOT),
        atendimento: () => atendimentoOverview(state, chatName, NOW, { registro: quebrado }),
      },
      folder,
      { kind: 'all' },
    )
    const arquivo = readFileSync(join(folder, AUTOMATIONS_FILE), 'utf8')
    expect(arquivo).toContain('- Conversa atendida: Pedro Alves')
    expect(arquivo).toContain('- Conversa atendida: Bruno Lima')
    expect(arquivo).not.toContain('  - ')

    // Sem registro, nenhuma conversa traz os recentes (nem o "nenhum atendimento", nem a frase que os explica).
    const semRegistro = await fonte(state)
    expect(semRegistro).not.toContain('nenhum atendimento nos últimos 7 dias')
    expect(semRegistro).not.toContain('Embaixo de cada conversa atendida')
  })

  it('CA5 e CA6: em index.ts, o registro do contrato 228 e o ritmo das Configurações; bloqueado, nada como antes', () => {
    const index = readFileSync(join(__dirname, '../src/main/index.ts'), 'utf8')
    expect(index).toContain('const atendimentosRegistro = createAtendimentosRegistro(')
    expect(index).toContain('if (lockService?.isLocked()) return null\n      const chats = await whatsapp.knownChats()')
    expect(index).toContain('const ritmo = (await settings.get().catch(() => null))?.whatsappRitmo')
    expect(index).toContain('registro: atendimentosRegistro,')
  })
})
