// Contrato 141 (whatsapp-agentes, CA1 a CA22): o serviço do atendimento com relógio, temporizador, motor e WhatsApp
// falsos (o store e o histórico em memória), a prova de envio do agente no cliente HTTP contra um serviço local falso,
// o envio do agente sem a correção, a prova estática de quem emite a prova e os canais recusados com o app bloqueado.
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type IncomingMessage, type Server } from 'node:http'
import { tmpdir } from 'node:os'
import { join, relative, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { createVault } from '../src/main/accounts/vault'
import { memorySafeStorage } from '../src/main/secrets'
import { createAcompanhamento } from '../src/main/whatsapp/atendimento/acompanhamento'
import type { AtendimentosRegistro } from '../src/main/whatsapp/atendimento/registro'
import type { ReplyInput, ReplyOutcome } from '../src/main/whatsapp/atendimento/reply'
import { typingMs } from '../src/main/whatsapp/atendimento/ritmo'
import { createAtendimentoScheduler, type AtendimentoScheduler, type SchedulerDeps } from '../src/main/whatsapp/atendimento/scheduler'
import { createAtendimentoService, type AtendimentoNotice } from '../src/main/whatsapp/atendimento/service'
import { createBridgeClient } from '../src/main/whatsapp/client'
import { AGENT_PROOF_TTL_MS, createAgentSendAuthority, spendAgentSendProof, type AgentSendAuthority, type AgentSendProof } from '../src/main/whatsapp/send-guard'
import { createWhatsAppService } from '../src/main/whatsapp/service'
import { ATENDIMENTO_BINDING_DEFAULTS, ATENDIMENTO_MEDIA_AUDIO_MAX_BYTES, type Atendimento, type AtendimentoAgent, type AtendimentoBinding, type AtendimentoLogEntry, type AtendimentoState } from '../src/shared/atendimento'
import { INVOKE_CHANNELS, MAIN_EVENT_CHANNELS, WHEN_LOCKED } from '../src/shared/ipc'
import type { WhatsAppMediaResult, WhatsAppMessage, WhatsAppSendRequest, WhatsAppSendResult, WhatsAppTranscribeResult } from '../src/shared/whatsapp'
import { WHATSAPP_RITMO_DEFAULTS, type WhatsAppRitmoSettings } from '../src/shared/whatsapp-ritmo'

const ANA = '5511911110000@s.whatsapp.net'
const BETO = '5511922220000@s.whatsapp.net'
const GRUPO = '120363000000000001@g.us'
const MINUTE = 60_000
/** Segunda, 23/11/2026, 10:00 na hora local. */
const START = new Date(2026, 10, 23, 10, 0).getTime()
const CLICK = '11111111-2222-4333-8444-555555555555'
const SEGREDO = 'INSTRUCOES-SECRETAS: nunca fale de preço'
const TEXTO_CONTATO = 'Oi, quanto custa o plano anual?'

/** Contrato 233: o acompanhamento dos atendimentos, como o serviço o recebe. */
type Acompanhamento = ReturnType<typeof createAcompanhamento>

/** O primeiro atendimento do estado (o teste sempre tem um). */
const primeiro = (state: AtendimentoState): AtendimentoBinding => {
  const binding = state.bindings[0]
  if (!binding) throw new Error('sem atendimento')
  return binding
}

/** A prova do agente para uma conversa individual (nunca `null` nos testes). */
const prova = (authority: AgentSendAuthority, chatId: string): AgentSendProof => {
  const proof = authority.issue(chatId)
  if (!proof) throw new Error('sem prova')
  return proof
}

const flush = async (): Promise<void> => {
  for (let i = 0; i < 12; i++) await new Promise<void>((done) => setImmediate(done))
}

const agente = (extra: Partial<AtendimentoAgent> = {}): AtendimentoAgent => ({
  id: 'ag-1',
  name: 'Bia',
  instructions: SEGREDO,
  tone: '',
  never: '',
  model: 'haiku',
  createdAt: new Date(START).toISOString(),
  updatedAt: new Date(START).toISOString(),
  ...extra,
})

const atendimentoDe = (chatId: string, extra: Partial<AtendimentoBinding> = {}): AtendimentoBinding => ({
  ...ATENDIMENTO_BINDING_DEFAULTS,
  chatId,
  agentId: 'ag-1',
  mode: 'auto',
  delayMinSeconds: 0,
  delayMaxSeconds: 0,
  typing: false,
  updatedAt: new Date(START).toISOString(),
  ...extra,
})

/**
 * Contrato 204: os casos de antes que acompanham o "digitando…" no tempo rodam na escala 1, com o atraso próprio no piso
 * de 5 s (o 0 de antes) e sem a "lida" (sem a leitura antes de digitar).
 */
const PISO_MS = 5000
const NO_TEMPO = { timeScale: 1, ritmo: { markRead: false } } as const

interface Options {
  bindings?: AtendimentoBinding[]
  outcome?: ReplyOutcome | ((input: ReplyInput) => ReplyOutcome | Promise<ReplyOutcome>)
  locked?: boolean
  history?: AtendimentoLogEntry[]
  messages?: (chatId: string) => WhatsAppMessage[]
  agentSend?: (proof: AgentSendProof, chatId: string, text: string) => Promise<WhatsAppSendResult>
  /** Contrato 240: a janela vem por último, para o envio com clique de verdade (o guarda é por janela). */
  clickSend?: (request: WhatsAppSendRequest, onText?: (text: string) => void, senderId?: number) => Promise<WhatsAppSendResult>
  /** Contrato 150: a função de mídia das Configurações; sem ela, a dependência não existe. */
  mediaEnabled?: boolean | (() => boolean)
  media?: (chatId: string, messageId: string) => Promise<WhatsAppMediaResult>
  transcribe?: (chatId: string, messageId: string, maxBytes: number) => Promise<WhatsAppTranscribeResult>
  savedTranscript?: (chatId: string, messageId: string) => Promise<string | null>
  /**
   * Contrato 204: o ritmo das Configurações (um objeto trocável no meio do teste ou uma função). Padrão: o de fábrica.
   */
  ritmo?: Partial<WhatsAppRitmoSettings> | (() => Promise<WhatsAppRitmoSettings>)
  /**
   * Contrato 204: a escala das esperas. Os casos de antes (atraso 0 e respostas na hora) rodam com 0, que zera também a
   * leitura, o "digitando…" e a pausa entre partes; os do ritmo passam 1 ou 1/60.
   */
  timeScale?: number
  /** O sorteio (padrão 0). */
  random?: () => number
  /** Contrato 233: o acompanhamento (espião, quebrado ou ausente). */
  acompanhamento?: Acompanhamento
}

/** Uma chamada ao WhatsApp falso, na ordem: lida, presença e envio numa lista só (contrato 204). */
type Call = { kind: 'markRead'; ids: string[]; at: number } | { kind: 'composing' | 'paused'; at: number } | { kind: 'send'; text: string; at: number }

/** O serviço com tudo falso: relógio e temporizadores controlados, store e histórico em memória, motor e WhatsApp registrando. */
function harness(options: Options = {}) {
  let now = START
  let nextTimer = 1
  const timers = new Map<number, { fn: () => void; at: number }>()
  const state: AtendimentoState = { agents: [agente()], bindings: options.bindings ?? [atendimentoDe(ANA)], pausedAll: false, riskAcceptedAt: new Date(START).toISOString() }
  const history: AtendimentoLogEntry[] = [...(options.history ?? [])]
  const paused: { chatId: string; iso: string | null }[] = []
  const sent: { chatId: string; text: string; valid: boolean; at: number }[] = []
  const presence: { chatId: string; state: string; at: number }[] = []
  const clicks: { senderId: number; request: WhatsAppSendRequest }[] = []
  const tokens = new Set([CLICK])
  const replies: ReplyInput[] = []
  const notices: AtendimentoNotice[] = []
  const changed: string[] = []
  const logs: string[] = []
  const lastMessagesCalls: { chatId: string; max: number }[] = []
  const mediaCalls: string[] = []
  const transcribeCalls: string[] = []
  const transcribeLimits: number[] = []
  const recorded: string[] = []
  const incoming: string[] = []
  const lock = { locked: options.locked ?? false }
  const calls: Call[] = []
  const issued: string[] = []
  const authority = createAgentSendAuthority(() => now)
  const ritmo: WhatsAppRitmoSettings = { ...structuredClone(WHATSAPP_RITMO_DEFAULTS), ...(typeof options.ritmo === 'object' ? options.ritmo : {}) }
  let sentCount = 0
  let schedulerRef: AtendimentoScheduler | null = null

  const service = createAtendimentoService({
    store: {
      state: () => Promise.resolve(structuredClone(state)),
      setPausedUntil: (chatId, iso) => {
        paused.push({ chatId, iso })
        const binding = state.bindings.find((item) => item.chatId === chatId)
        if (!binding) return Promise.resolve(false)
        binding.pausedUntil = iso
        return Promise.resolve(true)
      },
    },
    history: {
      append: (entry) => {
        history.push(entry)
        return Promise.resolve(true)
      },
      read: () => Promise.resolve([...history]),
    },
    whatsapp: {
      lastMessages: (chatId, max) => {
        lastMessagesCalls.push({ chatId, max })
        return Promise.resolve(options.messages?.(chatId) ?? [mensagem('m1', { chatId, text: TEXTO_CONTATO })])
      },
      agentSend:
        options.agentSend ??
        ((proof, chatId, text) => {
          sent.push({ chatId, text, valid: spendAgentSendProof(proof, chatId), at: now })
          calls.push({ kind: 'send', text, at: now })
          sentCount++
          return Promise.resolve({ ok: true, id: `env-${sentCount}` })
        }),
      agentPresence: (chatId, value) => {
        presence.push({ chatId, state: value, at: now })
        calls.push({ kind: value, at: now })
        return Promise.resolve(true)
      },
      agentMarkRead: (_chatId, ids) => {
        calls.push({ kind: 'markRead', ids: [...ids], at: now })
        return Promise.resolve(true)
      },
      clickSend: (senderId, request, onText) => {
        clicks.push({ senderId, request })
        if (options.clickSend) return options.clickSend(request, onText, senderId)
        onText?.(request.text)
        if (!tokens.delete(request.clickToken)) return Promise.resolve({ ok: false, error: 'click' })
        return Promise.resolve({ ok: true, id: `clique-${clicks.length}` })
      },
      ownerName: () => 'Andrea',
      ...(options.savedTranscript ? { transcript: options.savedTranscript } : {}),
      ...(options.media
        ? {
            media: (chatId: string, messageId: string) => {
              mediaCalls.push(messageId)
              return options.media?.(chatId, messageId) ?? Promise.resolve({ ok: false, error: 'unavailable' } as const)
            },
          }
        : {}),
      ...(options.transcribe
        ? {
            transcribe: (chatId: string, messageId: string, maxBytes: number) => {
              transcribeCalls.push(messageId)
              transcribeLimits.push(maxBytes)
              return options.transcribe?.(chatId, messageId, maxBytes) ?? Promise.resolve({ ok: false, error: 'failed' } as const)
            },
          }
        : {}),
    },
    ...(options.mediaEnabled !== undefined
      ? { mediaEnabled: () => Promise.resolve(typeof options.mediaEnabled === 'function' ? options.mediaEnabled() : options.mediaEnabled === true) }
      : {}),
    authority: {
      issue: (chatId) => {
        issued.push(chatId)
        return authority.issue(chatId)
      },
    },
    reply: (input) => {
      replies.push(input)
      const outcome = options.outcome ?? { acao: 'responder', texto: 'Oi, Ana! Já te respondo.' }
      return Promise.resolve(typeof outcome === 'function' ? outcome(input) : outcome)
    },
    notify: (notice) => notices.push(notice),
    appName: () => 'Meeting Scribe',
    locked: () => lock.locked,
    changed: (chatId) => changed.push(chatId),
    now: () => now,
    setTimer: (fn, ms) => {
      const id = nextTimer++
      timers.set(id, { fn, at: now + ms })
      return id
    },
    clearTimer: (handle) => void timers.delete(handle as number),
    random: options.random ?? (() => 0),
    timeScale: options.timeScale ?? 0,
    ritmo: typeof options.ritmo === 'function' ? options.ritmo : () => Promise.resolve(structuredClone(ritmo)),
    createScheduler: (deps: SchedulerDeps) => {
      const scheduler = createAtendimentoScheduler(deps)
      schedulerRef = scheduler
      return {
        ...scheduler,
        onIncoming: (input) => {
          incoming.push(input.messageId)
          return scheduler.onIncoming(input)
        },
        recordSent: (chatId) => {
          recorded.push(chatId)
          scheduler.recordSent(chatId)
        },
      }
    },
    log: (line) => logs.push(line),
    ...(options.acompanhamento ? { acompanhamento: options.acompanhamento } : {}),
  })

  /** Avança o relógio disparando os temporizadores vencidos, em ordem, e deixando as promessas andarem. */
  const advance = async (ms: number): Promise<void> => {
    const target = now + ms
    await flush()
    for (;;) {
      const next = [...timers.entries()].filter(([, timer]) => timer.at <= target).sort((a, b) => a[1].at - b[1].at)[0]
      if (!next) break
      timers.delete(next[0])
      now = next[1].at
      next[1].fn()
      await flush()
    }
    now = target
    await flush()
  }

  function mensagem(id: string, extra: Partial<WhatsAppMessage> = {}): WhatsAppMessage {
    return { id, chatId: ANA, author: 'Ana Souza', fromMe: false, at: now, type: 'text', text: TEXTO_CONTATO, media: null, ...extra }
  }

  const receive = async (message: WhatsAppMessage, chatName = 'Ana Souza'): Promise<void> => {
    await service.onMessage(message, chatName)
    await flush()
  }

  return {
    service,
    state,
    history,
    paused,
    sent,
    presence,
    clicks,
    tokens,
    replies,
    notices,
    changed,
    logs,
    lastMessagesCalls,
    mediaCalls,
    transcribeCalls,
    transcribeLimits,
    recorded,
    incoming,
    timers,
    lock,
    calls,
    issued,
    ritmo,
    advance,
    mensagem,
    receive,
    now: () => now,
    setNow: (value: number) => void (now = value),
    scheduler: () => schedulerRef,
    actions: (chatId = ANA) => history.filter((entry) => entry.chatId === chatId).map((entry) => entry.action),
  }
}

describe('serviço do atendimento (contrato 141)', () => {
  it('CA1: conversa sem atendimento não chama agendador, motor nem WhatsApp, e não grava histórico', async () => {
    const h = harness({ bindings: [] })
    await h.receive(h.mensagem('m1'))
    await h.receive(h.mensagem('m2', { chatId: GRUPO }))
    await h.advance(10 * MINUTE)
    expect(h.incoming).toEqual([])
    expect(h.replies).toEqual([])
    expect(h.sent).toEqual([])
    expect(h.lastMessagesCalls).toEqual([])
    expect(h.presence).toEqual([])
    expect(h.history).toEqual([])
    expect(h.changed).toEqual([])
  })

  it('CA2: automático com atraso 0 e "responder": um envio com o texto do motor, linha sent com o id e recordSent', async () => {
    const h = harness()
    await h.receive(h.mensagem('m1'))
    await h.advance(0)
    expect(h.sent).toEqual([{ chatId: ANA, text: 'Oi, Ana! Já te respondo.', valid: true, at: START }])
    expect(h.history).toEqual([{ at: new Date(START).toISOString(), chatId: ANA, agentId: 'ag-1', action: 'sent', messageId: 'env-1' }])
    expect(h.recorded).toEqual([ANA])
  })

  it('CA3: "digitando" ligado espera o tempo do texto e encerra; desligado, nenhuma presença', async () => {
    // Contrato 204: o tempo do "digitando…" passou a ser o `typingMs` (200 ms por caractere, ±25%, de 2 a 45 s).
    const texto = 'x'.repeat(60)
    const digita = typingMs(texto, () => 0)
    expect(digita).toBe(9000)
    const h = harness({ ...NO_TEMPO, bindings: [atendimentoDe(ANA, { typing: true, ritmo: 'proprio' })], outcome: { acao: 'responder', texto } })
    await h.receive(h.mensagem('m1'))
    await h.advance(PISO_MS)
    const t0 = START + PISO_MS
    expect(h.presence).toEqual([{ chatId: ANA, state: 'composing', at: t0 }])
    expect(h.sent).toEqual([])
    await h.advance(digita - 1)
    expect(h.sent).toEqual([])
    await h.advance(1)
    expect(h.sent.map((item) => item.at)).toEqual([t0 + digita])
    expect(h.presence).toEqual([
      { chatId: ANA, state: 'composing', at: t0 },
      { chatId: ANA, state: 'paused', at: t0 + digita },
    ])

    const off = harness()
    await off.receive(off.mensagem('m1'))
    await off.advance(0)
    expect(off.sent).toHaveLength(1)
    expect(off.presence).toEqual([])
  })

  it('CA4: depois do "digitando", relê o estado: desligado, pausado, rascunho ou "Pausar todos" não envia e registra cancelled', async () => {
    const mudancas: ((state: AtendimentoState, now: number) => void)[] = [
      (state) => void (primeiro(state).enabled = false),
      (state, now) => void (primeiro(state).pausedUntil = new Date(now + 30 * MINUTE).toISOString()),
      (state) => void (primeiro(state).mode = 'draft'),
      (state) => void (state.pausedAll = true),
    ]
    for (const muda of mudancas) {
      const h = harness({ ...NO_TEMPO, bindings: [atendimentoDe(ANA, { typing: true, ritmo: 'proprio' })] })
      await h.receive(h.mensagem('m1'))
      await h.advance(PISO_MS)
      expect(h.presence.map((item) => item.state)).toEqual(['composing'])
      muda(h.state, h.now())
      await h.advance(12_000)
      expect(h.sent).toEqual([])
      expect(h.actions()).toEqual(['cancelled'])
    }
  })

  it('CA5: modo rascunho guarda a proposta (a nova substitui), registra drafted, avisa e o runtime devolve', async () => {
    let n = 0
    const h = harness({ bindings: [atendimentoDe(ANA, { mode: 'draft' })], outcome: () => ({ acao: 'responder', texto: `Proposta ${++n}` }) })
    await h.receive(h.mensagem('m1'))
    await h.advance(0)
    expect(h.sent).toEqual([])
    expect(h.actions()).toEqual(['drafted'])
    expect(h.changed).toContain(ANA)
    expect((await h.service.runtime())[ANA]).toEqual({ dueAt: null, draft: { text: 'Proposta 1', at: new Date(START).toISOString(), agentId: 'ag-1' }, handedOffAt: null })
    await h.advance(MINUTE)
    await h.receive(h.mensagem('m2'))
    await h.advance(0)
    expect((await h.service.runtime())[ANA]?.draft?.text).toBe('Proposta 2')
    expect(h.actions()).toEqual(['drafted', 'drafted'])
    expect(h.sent).toEqual([])
  })

  it('CA6: enviar a proposta usa o caminho de clique com o texto editado; sem token, recusado e mantida; descartar limpa', async () => {
    const h = harness({ bindings: [atendimentoDe(ANA, { mode: 'draft' })] })
    await h.receive(h.mensagem('m1'))
    await h.advance(0)
    // Sem token válido: recusado, a proposta fica, nada no histórico além do drafted.
    expect(await h.service.draftSend(7, { chatId: ANA, text: 'Editado', clickToken: '99999999-2222-4333-8444-555555555555' })).toEqual({ ok: false, error: 'click' })
    expect((await h.service.runtime())[ANA]?.draft).not.toBeNull()
    expect(h.actions()).toEqual(['drafted'])
    // Com o clique: o texto editado vai pelo envio de clique, a proposta sai e fica a linha draft-sent com o id.
    expect(await h.service.draftSend(7, { chatId: ANA, text: 'Texto editado pela pessoa', clickToken: CLICK })).toEqual({ ok: true, id: 'clique-2' })
    expect(h.clicks.at(-1)).toEqual({ senderId: 7, request: { chatId: ANA, text: 'Texto editado pela pessoa', clickToken: CLICK } })
    expect(h.sent).toEqual([])
    expect((await h.service.runtime())[ANA]?.draft).toBeNull()
    expect(h.history.at(-1)).toMatchObject({ action: 'draft-sent', messageId: 'clique-2', agentId: 'ag-1' })
    // Sem proposta: nada sai.
    expect(await h.service.draftSend(7, { chatId: ANA, text: 'de novo', clickToken: CLICK })).toEqual({ ok: false, error: 'no-draft' })
    // Descartar.
    await h.advance(MINUTE)
    await h.receive(h.mensagem('m2'))
    await h.advance(0)
    expect(await h.service.draftDiscard({ chatId: ANA })).toEqual({ ok: true })
    expect((await h.service.runtime())[ANA]?.draft).toBeNull()
    expect(h.actions().at(-1)).toBe('draft-discarded')
    expect(await h.service.draftDiscard({ chatId: ANA })).toEqual({ ok: false, error: 'not-found' })
    expect(await h.service.draftDiscard({ chatId: 'x' })).toEqual({ ok: false, error: 'invalid' })
  })

  it('CA7: "passar" não envia, registra handed-off com o motivo, notifica e marca handedOffAt', async () => {
    const h = harness({ outcome: { acao: 'passar', motivo: 'pediu desconto' } })
    await h.receive(h.mensagem('m1'))
    await h.advance(0)
    expect(h.sent).toEqual([])
    expect(h.history).toEqual([{ at: new Date(START).toISOString(), chatId: ANA, agentId: 'ag-1', action: 'handed-off', reason: 'pediu desconto' }])
    expect(h.notices).toEqual([{ chatId: ANA, title: 'Ana Souza', body: 'Bia passou a conversa com Ana Souza para você' }])
    expect((await h.service.runtime())[ANA]?.handedOffAt).toBe(new Date(START).toISOString())
  })

  it('CA8: "falhou" (ou o motor lançando) não envia, registra failed e notifica como no CA7', async () => {
    for (const outcome of [{ acao: 'falhou', motivo: 'o Claude não respondeu a tempo' } as ReplyOutcome, () => Promise.reject(new Error('quebrou'))]) {
      const h = harness({ outcome: outcome as NonNullable<Options['outcome']> })
      await h.receive(h.mensagem('m1'))
      await h.advance(0)
      expect(h.sent).toEqual([])
      expect(h.actions()).toEqual(['failed'])
      expect(h.notices).toEqual([{ chatId: ANA, title: 'Ana Souza', body: 'Bia passou a conversa com Ana Souza para você' }])
    }
  })

  it('CA9: resposta minha cancela a pendência, descarta a proposta, pausa pelo tempo configurado e zera a passagem', async () => {
    const h = harness({ bindings: [atendimentoDe(ANA, { delayMinSeconds: 120, delayMaxSeconds: 120 }), atendimentoDe(BETO, { mode: 'draft', pauseOnMyReplyMinutes: 0 })], outcome: { acao: 'passar', motivo: 'outro assunto' } })
    await h.receive(h.mensagem('m1'))
    await h.advance(2 * MINUTE)
    expect((await h.service.runtime())[ANA]?.handedOffAt).not.toBeNull()
    await h.receive(h.mensagem('m2'))
    expect((await h.service.runtime())[ANA]?.dueAt).not.toBeNull()
    await h.receive(h.mensagem('eu-1', { fromMe: true }))
    expect(h.actions()).toEqual(['handed-off', 'cancelled', 'paused'])
    expect(h.paused).toEqual([{ chatId: ANA, iso: new Date(h.now() + 60 * MINUTE).toISOString() }])
    expect((await h.service.runtime())[ANA]).toEqual({ dueAt: null, draft: null, handedOffAt: null })
    await h.advance(10 * MINUTE)
    expect(h.replies).toHaveLength(1)
    // Com a pausa em 0, nada é gravado; a proposta sai igual.
    const b = harness({ bindings: [atendimentoDe(BETO, { mode: 'draft', pauseOnMyReplyMinutes: 0 })] })
    await b.receive(b.mensagem('m1', { chatId: BETO }), 'Beto')
    await b.advance(0)
    expect((await b.service.runtime())[BETO]?.draft).not.toBeNull()
    await b.receive(b.mensagem('eu-1', { chatId: BETO, fromMe: true }), 'Beto')
    expect(b.paused).toEqual([])
    expect((await b.service.runtime())[BETO]?.draft).toBeNull()
    expect(b.actions(BETO)).toEqual(['drafted'])
  })

  it('CA10: o eco do envio do próprio atendimento não pausa, chegue depois (id conhecido) ou antes do retorno (enviando)', async () => {
    const h = harness()
    await h.receive(h.mensagem('m1'))
    await h.advance(0)
    await h.receive(h.mensagem('env-1', { fromMe: true }))
    expect(h.paused).toEqual([])
    expect(h.actions()).toEqual(['sent'])

    // O eco que chega antes de o envio voltar.
    let release: (value: WhatsAppSendResult) => void = () => undefined
    const early = harness({ agentSend: () => new Promise((done) => (release = done)) })
    await early.receive(early.mensagem('m1'))
    await early.advance(0)
    await early.receive(early.mensagem('eco-cedo', { fromMe: true, text: 'Oi, Ana! Já te respondo.' }))
    release({ ok: true, id: 'eco-cedo' })
    await early.advance(0)
    expect(early.paused).toEqual([])
    expect(early.actions()).toEqual(['sent'])

    // O eco da proposta enviada com o clique também não pausa.
    const draft = harness({ bindings: [atendimentoDe(ANA, { mode: 'draft' })] })
    await draft.receive(draft.mensagem('m1'))
    await draft.advance(0)
    expect(await draft.service.draftSend(1, { chatId: ANA, text: 'ok', clickToken: CLICK })).toMatchObject({ ok: true, id: 'clique-1' })
    await draft.receive(draft.mensagem('clique-1', { fromMe: true }))
    expect(draft.paused).toEqual([])
    // Uma resposta minha de verdade depois disso pausa.
    await draft.receive(draft.mensagem('eu-2', { fromMe: true }))
    expect(draft.paused).toHaveLength(1)
  })

  it('CA9/CA10: resposta minha durante o "digitando" cancela a resposta e pausa', async () => {
    const h = harness({ ...NO_TEMPO, bindings: [atendimentoDe(ANA, { typing: true, ritmo: 'proprio' })] })
    await h.receive(h.mensagem('m1'))
    await h.advance(PISO_MS)
    expect(h.presence.map((item) => item.state)).toEqual(['composing'])
    await h.receive(h.mensagem('eu-1', { fromMe: true, text: 'Deixa que eu respondo' }))
    await h.advance(12_000)
    expect(h.sent).toEqual([])
    expect(h.actions()).toEqual(['cancelled', 'paused'])
    expect(h.paused).toHaveLength(1)
    expect(h.presence.map((item) => item.state)).toEqual(['composing', 'paused'])
  })

  it('CA9/CA10: na janela do envio, só o texto idêntico é eco, um por envio; outra mensagem minha pausa', async () => {
    const janela = async () => {
      let release: (value: WhatsAppSendResult) => void = () => undefined
      const h = harness({ outcome: { acao: 'responder', texto: 'Oi, Ana!' }, agentSend: () => new Promise((done) => (release = done)) })
      await h.receive(h.mensagem('m1'))
      await h.advance(0)
      return { h, release: (id: string) => release({ ok: true, id }) }
    }
    // (ii) texto diferente durante o envio: é resposta do dono.
    const diferente = await janela()
    await diferente.h.receive(diferente.h.mensagem('eu-1', { fromMe: true, text: 'Ana, já te ligo' }))
    expect(diferente.h.paused).toHaveLength(1)
    diferente.release('env-1')
    await diferente.h.advance(0)
    expect(diferente.h.actions()).toEqual(['paused', 'sent'])
    // (iii) texto idêntico (com espaços nas pontas) durante o envio: eco, não pausa.
    const igual = await janela()
    await igual.h.receive(igual.h.mensagem('eco-1', { fromMe: true, text: '  Oi, Ana!  ' }))
    expect(igual.h.paused).toEqual([])
    igual.release('eco-1')
    await igual.h.advance(0)
    expect(igual.h.actions()).toEqual(['sent'])
    // (iv) o mesmo texto de novo, com o eco já consumido: é resposta do dono.
    const duas = await janela()
    await duas.h.receive(duas.h.mensagem('eco-1', { fromMe: true, text: 'Oi, Ana!' }))
    await duas.h.receive(duas.h.mensagem('eu-2', { fromMe: true, text: 'Oi, Ana!' }))
    expect(duas.h.paused).toHaveLength(1)
    // Depois do retorno, vale o id: o eco atrasado pelo id não pausa.
    duas.release('env-9')
    await duas.h.advance(0)
    await duas.h.receive(duas.h.mensagem('env-9', { fromMe: true, text: 'qualquer' }))
    expect(duas.h.paused).toHaveLength(1)
  })

  it('CA10: na proposta enviada com clique, o texto pedido ou o corrigido é eco (um só); outro texto pausa', async () => {
    let release: (value: WhatsAppSendResult) => void = () => undefined
    const h = harness({
      bindings: [atendimentoDe(ANA, { mode: 'draft' })],
      clickSend: (_request, onText) => {
        onText?.('Texto corrigido.')
        return new Promise((done) => (release = done))
      },
    })
    await h.receive(h.mensagem('m1'))
    await h.advance(0)
    const pending = h.service.draftSend(1, { chatId: ANA, text: 'texto corrigido', clickToken: CLICK })
    await h.advance(0)
    await h.receive(h.mensagem('eco', { fromMe: true, text: 'Texto corrigido.' }))
    expect(h.paused).toEqual([])
    await h.receive(h.mensagem('eu-1', { fromMe: true, text: 'texto corrigido' }))
    expect(h.paused).toHaveLength(1)
    release({ ok: true, id: 'eco' })
    expect(await pending).toEqual({ ok: true, id: 'eco' })
  })

  it('contrato 240, CA1/CA2/CA3: o envio do cartão do Assistente não pausa (eco pelo id depois do retorno); o resto pausa', async () => {
    const h = harness({ bindings: [atendimentoDe(ANA, { pauseOnMyReplyMinutes: 60 })] })
    const pedido = { chatId: ANA, text: 'Pode ser amanhã às 10h', clickToken: CLICK }
    expect(await h.service.assistantSend(7, pedido)).toEqual({ ok: true, id: 'clique-1' })
    // O pedido vai inteiro, com a janela, ao envio com clique.
    expect(h.clicks).toEqual([{ senderId: 7, request: pedido }])
    // Depois do retorno, o eco vale pelo id (qualquer texto).
    await h.receive(h.mensagem('clique-1', { fromMe: true, text: 'qualquer' }))
    expect(h.paused).toEqual([])
    expect(primeiro(h.state).pausedUntil).toBeNull()
    expect(h.history).toEqual([])
    // CA3: a mensagem minha que não saiu por este canal (o campo de resposta do app, o celular) pausa como hoje, mesmo
    // com o texto do envio do Assistente.
    await h.receive(h.mensagem('eu-1', { fromMe: true, text: 'Pode ser amanhã às 10h' }))
    expect(h.paused).toEqual([{ chatId: ANA, iso: new Date(h.now() + 60 * MINUTE).toISOString() }])
    expect(h.actions()).toEqual(['paused'])
  })

  it('contrato 240, CA2: o eco que chega antes do retorno vale pelo texto pedido ou pelo corrigido, um só por envio', async () => {
    const janela = async (corrigido: string) => {
      let release: (value: WhatsAppSendResult) => void = () => undefined
      const h = harness({
        bindings: [atendimentoDe(ANA, { pauseOnMyReplyMinutes: 60 })],
        clickSend: (_request, onText) => {
          onText?.(corrigido)
          return new Promise((done) => (release = done))
        },
      })
      const pending = h.service.assistantSend(1, { chatId: ANA, text: 'pode ser amanha', clickToken: CLICK })
      await h.advance(0)
      return { h, pending, release: (id: string) => release({ ok: true, id }) }
    }
    const corrigido = await janela('Pode ser amanhã.')
    await corrigido.h.receive(corrigido.h.mensagem('eco', { fromMe: true, text: 'Pode ser amanhã.' }))
    expect(corrigido.h.paused).toEqual([])
    // Um eco só: a segunda mensagem minha com o mesmo texto é resposta do dono.
    await corrigido.h.receive(corrigido.h.mensagem('eu-1', { fromMe: true, text: 'Pode ser amanhã.' }))
    expect(corrigido.h.paused).toHaveLength(1)
    corrigido.release('eco')
    expect(await corrigido.pending).toEqual({ ok: true, id: 'eco' })
    // O texto pedido (sem a correção) também é eco antes do retorno.
    const pedido = await janela('Pode ser amanhã.')
    await pedido.h.receive(pedido.h.mensagem('eco', { fromMe: true, text: '  pode ser amanha ' }))
    expect(pedido.h.paused).toEqual([])
    pedido.release('eco')
    await pedido.pending
    expect(pedido.h.actions()).toEqual([])
  })

  it('contrato 240 (devolução 1): o eco do Assistente cancela a resposta agendada e zera a passagem, sem pausar', async () => {
    const h = harness({ bindings: [atendimentoDe(ANA, { delayMinSeconds: 120, delayMaxSeconds: 120, pauseOnMyReplyMinutes: 60 })], outcome: { acao: 'passar', motivo: 'outro assunto' } })
    await h.receive(h.mensagem('m1'))
    await h.advance(2 * MINUTE)
    expect((await h.service.runtime())[ANA]?.handedOffAt).not.toBeNull()
    await h.receive(h.mensagem('m2'))
    expect((await h.service.runtime())[ANA]?.dueAt).not.toBeNull()
    expect(await h.service.assistantSend(1, { chatId: ANA, text: 'Já te respondo', clickToken: CLICK })).toEqual({ ok: true, id: 'clique-1' })
    await h.receive(h.mensagem('clique-1', { fromMe: true, text: 'Já te respondo' }))
    expect((await h.service.runtime())[ANA]).toEqual({ dueAt: null, draft: null, handedOffAt: null })
    expect(h.actions()).toEqual(['handed-off', 'cancelled'])
    expect(h.paused).toEqual([])
    expect(primeiro(h.state).pausedUntil).toBeNull()
    // A agendada não sai mais: o motor só rodou a primeira vez, e nada foi enviado pelo agente.
    await h.advance(10 * MINUTE)
    expect(h.replies).toHaveLength(1)
    expect(h.sent).toEqual([])
    // Sem pausa, a próxima mensagem do contato é respondida.
    await h.receive(h.mensagem('m3'))
    expect((await h.service.runtime())[ANA]?.dueAt).not.toBeNull()

    // O eco pelo texto, antes do retorno, faz o mesmo.
    let release: (value: WhatsAppSendResult) => void = () => undefined
    const cedo = harness({ bindings: [atendimentoDe(ANA, { delayMinSeconds: 120, delayMaxSeconds: 120 })], clickSend: () => new Promise((done) => (release = done)) })
    await cedo.receive(cedo.mensagem('m1'))
    // Sem avançar o relógio: na escala 0 do harness, a agendada sairia no primeiro avanço.
    const pending = cedo.service.assistantSend(1, { chatId: ANA, text: 'Já te respondo', clickToken: CLICK })
    await cedo.receive(cedo.mensagem('eco', { fromMe: true, text: 'Já te respondo' }))
    release({ ok: true, id: 'eco' })
    await pending
    await cedo.advance(10 * MINUTE)
    expect(cedo.sent).toEqual([])
    expect((await cedo.service.runtime())[ANA]?.dueAt).toBeNull()
    expect(cedo.actions()).toEqual(['cancelled'])
    expect(cedo.paused).toEqual([])
  })

  it('contrato 240 (devolução 1): o eco do Assistente descarta a proposta em rascunho, sem pausar', async () => {
    const h = harness({ bindings: [atendimentoDe(ANA, { mode: 'draft', pauseOnMyReplyMinutes: 60 })] })
    await h.receive(h.mensagem('m1'))
    await h.advance(0)
    expect((await h.service.runtime())[ANA]?.draft).not.toBeNull()
    expect(await h.service.assistantSend(1, { chatId: ANA, text: 'Respondi eu', clickToken: CLICK })).toEqual({ ok: true, id: 'clique-1' })
    await h.receive(h.mensagem('clique-1', { fromMe: true, text: 'Respondi eu' }))
    expect((await h.service.runtime())[ANA]?.draft).toBeNull()
    expect(h.actions()).toEqual(['drafted'])
    expect(h.paused).toEqual([])
    expect(primeiro(h.state).pausedUntil).toBeNull()
    expect(h.changed).toContain(ANA)
  })

  it('contrato 240 (devolução 1): o eco do envio do agente continua sem cancelar nada nem descartar a proposta', async () => {
    // A resposta do agente sai e a mensagem seguinte do contato fica agendada; o eco atrasado da primeira não a cancela.
    let release: (value: WhatsAppSendResult) => void = () => undefined
    const h = harness({ bindings: [atendimentoDe(ANA, { delayMinSeconds: 120, delayMaxSeconds: 120 })], agentSend: () => new Promise((done) => (release = done)) })
    await h.receive(h.mensagem('m1'))
    await h.advance(2 * MINUTE)
    release({ ok: true, id: 'env-1' })
    await h.advance(0)
    await h.receive(h.mensagem('m2'))
    expect((await h.service.runtime())[ANA]?.dueAt).not.toBeNull()
    await h.receive(h.mensagem('env-1', { fromMe: true, text: 'Oi, Ana! Já te respondo.' }))
    expect((await h.service.runtime())[ANA]?.dueAt).not.toBeNull()
    expect(h.actions()).toEqual(['sent'])
    expect(h.paused).toEqual([])
    // O eco da proposta enviada com o clique também continua eco puro: a proposta nova não é descartada.
    const d = harness({ bindings: [atendimentoDe(ANA, { mode: 'draft' })] })
    await d.receive(d.mensagem('m1'))
    await d.advance(0)
    expect(await d.service.draftSend(1, { chatId: ANA, text: 'ok', clickToken: CLICK })).toMatchObject({ ok: true, id: 'clique-1' })
    await d.receive(d.mensagem('m2'))
    await d.advance(0)
    expect((await d.service.runtime())[ANA]?.draft).not.toBeNull()
    await d.receive(d.mensagem('clique-1', { fromMe: true, text: 'ok' }))
    expect((await d.service.runtime())[ANA]?.draft).not.toBeNull()
    expect(d.paused).toEqual([])
  })

  it('contrato 240, CA4: conversa sem atendimento envia normalmente e o eco não grava nada', async () => {
    const h = harness({ bindings: [] })
    expect(await h.service.assistantSend(1, { chatId: ANA, text: 'Oi!', clickToken: CLICK })).toEqual({ ok: true, id: 'clique-1' })
    await h.receive(h.mensagem('clique-1', { fromMe: true, text: 'Oi!' }))
    expect(h.paused).toEqual([])
    expect(h.history).toEqual([])
    expect(h.changed).toEqual([])
    expect(h.notices).toEqual([])
  })

  it('contrato 240, CA5: a falha volta como o envio com clique devolveu e não deixa eco marcado', async () => {
    const falhas: [string, (request: WhatsAppSendRequest) => Promise<WhatsAppSendResult>, WhatsAppSendResult][] = [
      ['state', () => Promise.resolve({ ok: false, error: 'state' }), { ok: false, error: 'state' }],
      ['invalid', () => Promise.resolve({ ok: false, error: 'invalid' }), { ok: false, error: 'invalid' }],
      ['rejeitou', () => Promise.reject(new Error('caiu')), { ok: false, error: 'failed' }],
    ]
    for (const [nome, clickSend, esperado] of falhas) {
      const h = harness({ bindings: [atendimentoDe(ANA, { pauseOnMyReplyMinutes: 60 })], clickSend })
      expect(await h.service.assistantSend(1, { chatId: ANA, text: 'Pode ser amanhã', clickToken: CLICK }), nome).toEqual(esperado)
      await h.receive(h.mensagem('eu-1', { fromMe: true, text: 'Pode ser amanhã' }))
      expect(h.paused, nome).toHaveLength(1)
    }
    // Sem o token certo, recusado pelo envio com clique; a mensagem minha com o mesmo texto pausa.
    const h = harness({ bindings: [atendimentoDe(ANA, { pauseOnMyReplyMinutes: 60 })] })
    expect(await h.service.assistantSend(1, { chatId: ANA, text: 'Pode ser amanhã', clickToken: crypto.randomUUID() })).toEqual({ ok: false, error: 'click' })
    await h.receive(h.mensagem('eu-1', { fromMe: true, text: 'Pode ser amanhã' }))
    expect(h.paused).toHaveLength(1)
  })

  it('contrato 240, CA6: o envio com clique de verdade: o mesmo guarda e a mesma validação do scribe:whatsapp-send', async () => {
    const bridge = await fakeBridge()
    const root = mkdtempSync(join(tmpdir(), 'scribe-atend-'))
    dirs.push(root)
    try {
      const safe = memorySafeStorage()
      createVault(join(root, 'service.bin'), safe, (raw) => raw).write({ token: TOKEN, port: bridge.port, on: true, instanceId: INSTANCE })
      mkdirSync(join(root, 'venv', 'bin'), { recursive: true })
      writeFileSync(join(root, 'venv', 'bin', 'python'), '')
      writeFileSync(join(root, 'installed.json'), '{}')
      const whatsapp = createWhatsAppService({
        root,
        bridgeSource: root,
        bridgeFiles: [],
        backend: 'fake',
        index: { kind: 'local', dir: root },
        pythonCandidates: [],
        exec: () => Promise.resolve({ ok: false, stderr: '' }),
        safeStorage: safe,
        baseEnv: {},
        draft: () => Promise.resolve({ ok: false, error: 'failed' }),
        meeting: () => Promise.resolve(null),
        onStatus: () => undefined,
        onMessage: () => undefined,
      })
      await whatsapp.init()
      const h = harness({ bindings: [atendimentoDe(ANA, { pauseOnMyReplyMinutes: 60 })], clickSend: (request, onText, senderId) => whatsapp.send(senderId ?? -1, request, onText) })
      const texto = { chatId: ANA, text: 'Pode ser amanhã' }
      // Sem token, com token inventado ou com o token de outra janela: recusado.
      expect(await h.service.assistantSend(1, texto)).toEqual({ ok: false, error: 'click' })
      expect(await h.service.assistantSend(1, { ...texto, clickToken: crypto.randomUUID() })).toEqual({ ok: false, error: 'click' })
      whatsapp.registerClick(2, CLICK)
      expect(await h.service.assistantSend(1, { ...texto, clickToken: CLICK })).toEqual({ ok: false, error: 'click' })
      // Com o token, o pedido passa pela mesma validação: campo a mais ou texto vazio, inválido (e o token gasto).
      const outro = crypto.randomUUID()
      whatsapp.registerClick(1, outro)
      expect(await h.service.assistantSend(1, { ...texto, clickToken: outro, extra: true })).toEqual({ ok: false, error: 'invalid' })
      expect(await h.service.assistantSend(1, { ...texto, clickToken: outro })).toEqual({ ok: false, error: 'click' })
      const vazio = crypto.randomUUID()
      whatsapp.registerClick(1, vazio)
      expect(await h.service.assistantSend(1, { ...texto, text: '   ', clickToken: vazio })).toEqual({ ok: false, error: 'invalid' })
      expect(bridge.sent).toEqual([])
      expect(h.paused).toEqual([])
      // O clique certo envia uma vez; o token não serve de novo.
      const certo = crypto.randomUUID()
      whatsapp.registerClick(1, certo)
      expect(await h.service.assistantSend(1, { ...texto, clickToken: certo })).toEqual({ ok: true, id: 'enviada-1' })
      expect(await h.service.assistantSend(1, { ...texto, clickToken: certo })).toEqual({ ok: false, error: 'click' })
      expect(bridge.sent).toEqual(['Pode ser amanhã'])
      await h.receive(h.mensagem('enviada-1', { fromMe: true, text: 'Pode ser amanhã' }))
      expect(h.paused).toEqual([])
      await whatsapp.dispose()
    } finally {
      bridge.server.close()
    }
    // Com o app bloqueado, a mesma política do canal de envio de sempre.
    expect(INVOKE_CHANNELS).toContain('scribe:whatsapp-send-assistente')
    expect(WHEN_LOCKED['scribe:whatsapp-send-assistente']).toBe(WHEN_LOCKED['scribe:whatsapp-send'])
    expect(WHEN_LOCKED['scribe:whatsapp-send-assistente']).toBe('refused')
    // O preload só pede com a ativação viva e o token registrado; o main só repassa a janela ao atendimento; o cartão do
    // Assistente usa o canal novo e o campo de resposta do WhatsApp continua no de sempre.
    const SRC = resolve(import.meta.dirname, '../src')
    const preload = readFileSync(join(SRC, 'preload/index.ts'), 'utf8')
    const bloco = preload.slice(preload.indexOf('whatsappSendAssistente('), preload.indexOf("'scribe:whatsapp-send-assistente'"))
    expect(bloco.indexOf('navigator.userActivation.isActive')).toBeGreaterThan(0)
    expect(bloco.indexOf('navigator.userActivation.isActive')).toBeLessThan(bloco.indexOf('crypto.randomUUID()'))
    expect(bloco).toContain("ipcRenderer.send('scribe:whatsapp-click', clickToken)")
    const index = readFileSync(join(SRC, 'main/index.ts'), 'utf8')
    expect(index).toContain("handle('scribe:whatsapp-send-assistente', appOrigin, (event, request) => atendimentoService.assistantSend(event.sender.id, request))")
    expect(index).toContain("handle('scribe:whatsapp-send', appOrigin, (event, request) => whatsapp.send(event.sender.id, request))")
    const cards = readFileSync(join(SRC, 'renderer/src/features/chat/ActionCards.tsx'), 'utf8')
    expect(cards).toContain('window.__scribeApi.whatsappSendAssistente({ chatId: action.chatId, text: body })')
    expect(cards).not.toContain('whatsappSend(')
    const screen = readFileSync(join(SRC, 'renderer/src/features/whatsapp/WhatsAppScreen.tsx'), 'utf8')
    expect(screen).toContain('whatsappSend(')
    expect(screen).not.toContain('whatsappSendAssistente')
  })

  it('CA11: fora do horário e limite por hora viram linha (uma por conversa a cada 10 min); os outros motivos não', async () => {
    const fechado = { days: [0], start: '08:00', end: '09:00' }
    const h = harness({ bindings: [atendimentoDe(ANA, { hours: fechado })] })
    await h.receive(h.mensagem('m1'))
    await h.advance(5 * MINUTE)
    await h.receive(h.mensagem('m2'))
    expect(h.actions()).toEqual(['out-of-hours'])
    await h.advance(5 * MINUTE)
    await h.receive(h.mensagem('m3'))
    expect(h.actions()).toEqual(['out-of-hours', 'out-of-hours'])

    const r = harness({ bindings: [atendimentoDe(ANA, { maxPerHour: 1 })] })
    await r.receive(r.mensagem('m1'))
    await r.advance(0)
    await r.receive(r.mensagem('m2'))
    await r.receive(r.mensagem('m3'))
    expect(r.actions()).toEqual(['sent', 'rate-limited'])

    const outros = harness({ bindings: [atendimentoDe(ANA, { enabled: false }), atendimentoDe(BETO, { pausedUntil: new Date(START + 60 * MINUTE).toISOString() })] })
    outros.state.pausedAll = false
    await outros.receive(outros.mensagem('m1'))
    await outros.receive(outros.mensagem('m2', { chatId: BETO }), 'Beto')
    outros.state.pausedAll = true
    await outros.receive(outros.mensagem('m3', { chatId: BETO }), 'Beto')
    expect(outros.history).toEqual([])
  })

  it('CA12: "Pausar todos" cancela toda pendência (uma linha por conversa) e nada novo é agendado; retomar não responde o que chegou', async () => {
    const h = harness({ bindings: [atendimentoDe(ANA, { delayMinSeconds: 120, delayMaxSeconds: 120 }), atendimentoDe(BETO, { delayMinSeconds: 120, delayMaxSeconds: 120 })] })
    await h.receive(h.mensagem('m1'))
    await h.receive(h.mensagem('m2', { chatId: BETO }), 'Beto')
    h.state.pausedAll = true
    h.service.stateChanged(structuredClone(h.state))
    await h.advance(0)
    expect(h.actions(ANA)).toEqual(['cancelled'])
    expect(h.actions(BETO)).toEqual(['cancelled'])
    await h.receive(h.mensagem('m3'))
    expect(h.scheduler()?.pending(ANA)).toBeNull()
    h.state.pausedAll = false
    h.service.stateChanged(structuredClone(h.state))
    await h.advance(30 * MINUTE)
    expect(h.replies).toEqual([])
    expect(h.sent).toEqual([])
    // Depois de retomar, a próxima mensagem volta a ser respondida.
    await h.receive(h.mensagem('m4'))
    await h.advance(2 * MINUTE)
    expect(h.sent).toHaveLength(1)
  })

  it('CA13: desligar ou apagar o atendimento, ou excluir o agente, descarta a pendência e a proposta', async () => {
    const mudancas: ((state: AtendimentoState) => void)[] = [
      (state) => void (primeiro(state).enabled = false),
      (state) => void (state.bindings = state.bindings.filter((item) => item.chatId !== ANA)),
      (state) => {
        state.agents = []
        state.bindings = state.bindings.map((item) => ({ ...item, enabled: false }))
      },
    ]
    for (const muda of mudancas) {
      const h = harness({ bindings: [atendimentoDe(ANA, { mode: 'draft', delayMinSeconds: 120, delayMaxSeconds: 120 })] })
      await h.receive(h.mensagem('m1'))
      await h.advance(2 * MINUTE)
      await h.receive(h.mensagem('m2'))
      const before = await h.service.runtime()
      expect(before[ANA]?.draft).not.toBeNull()
      expect(before[ANA]?.dueAt).not.toBeNull()
      muda(h.state)
      h.service.stateChanged(structuredClone(h.state))
      expect(h.scheduler()?.pending(ANA)).toBeNull()
      await h.advance(10 * MINUTE)
      expect(h.replies).toHaveLength(1)
      expect(h.actions()).toEqual(['drafted', 'cancelled'])
      h.state.bindings = [atendimentoDe(ANA, { mode: 'draft' })]
      expect((await h.service.runtime())[ANA]?.draft).toBeNull()
    }
  })

  it('CA14: mensagem de antes do serviço começar, ou mais velha que 5 minutos, é ignorada', async () => {
    const h = harness()
    await h.receive(h.mensagem('antiga', { at: START - 1000 }))
    await h.advance(10 * MINUTE)
    await h.receive(h.mensagem('velha', { at: h.now() - 6 * MINUTE }))
    await h.advance(MINUTE)
    expect(h.incoming).toEqual([])
    expect(h.sent).toEqual([])
    await h.receive(h.mensagem('nova', { at: h.now() - 4 * MINUTE }))
    await h.advance(0)
    expect(h.sent).toHaveLength(1)
  })

  it('CA15: o pedido leva as últimas 50 mensagens lidas na hora, o primeiro do dia pelo histórico e o nome da conta', async () => {
    const muitas = (chatId: string): WhatsAppMessage[] => Array.from({ length: 60 }, (_, index) => ({ id: `h${index}`, chatId, author: 'Ana Souza', fromMe: index % 2 === 1, at: START - (60 - index) * 1000, type: 'text', text: `t${index}`, media: null }))
    const ontem = new Date(START - 24 * 60 * MINUTE).toISOString()
    const h = harness({ messages: muitas, history: [{ at: ontem, chatId: ANA, agentId: 'ag-1', action: 'sent', messageId: 'velho' }] })
    await h.receive(h.mensagem('m1'))
    await h.advance(0)
    expect(h.lastMessagesCalls).toEqual([{ chatId: ANA, max: 50 }])
    const first = h.replies[0]
    expect(first?.history).toHaveLength(50)
    expect(first?.history[0]?.id).toBe('h10')
    expect(first?.history.at(-1)).toEqual({ id: 'h59', fromMe: true, author: 'Ana Souza', at: new Date(START - 1000).toISOString(), type: 'text', text: 't59' })
    expect(first).toMatchObject({ ownerName: 'Andrea', contactName: 'Ana Souza', pendingIds: ['m1'], firstReplyToday: true })
    await h.advance(MINUTE)
    await h.receive(h.mensagem('m2'))
    await h.advance(0)
    expect(h.replies[1]?.firstReplyToday).toBe(false)
    // A proposta enviada hoje também conta.
    const d = harness({ history: [{ at: new Date(START - MINUTE).toISOString(), chatId: ANA, agentId: 'ag-1', action: 'draft-sent', messageId: 'x' }] })
    await d.receive(d.mensagem('m1'))
    await d.advance(0)
    expect(d.replies[0]?.firstReplyToday).toBe(false)
  })

  it('CA16: o envio do agente não passa pela correção ao enviar; o envio com clique continua passando', async () => {
    const bridge = await fakeBridge()
    const root = mkdtempSync(join(tmpdir(), 'scribe-atend-'))
    dirs.push(root)
    try {
      const safe = memorySafeStorage()
      createVault(join(root, 'service.bin'), safe, (raw) => raw).write({ token: TOKEN, port: bridge.port, on: true, instanceId: INSTANCE })
      mkdirSync(join(root, 'venv', 'bin'), { recursive: true })
      writeFileSync(join(root, 'venv', 'bin', 'python'), '')
      writeFileSync(join(root, 'installed.json'), '{}')
      const corrected: string[] = []
      const whatsapp = createWhatsAppService({
        root,
        bridgeSource: root,
        bridgeFiles: [],
        backend: 'fake',
        index: { kind: 'local', dir: root },
        pythonCandidates: [],
        exec: () => Promise.resolve({ ok: false, stderr: '' }),
        safeStorage: safe,
        baseEnv: {},
        draft: () => Promise.resolve({ ok: false, error: 'failed' }),
        correct: (text) => {
          corrected.push(text)
          return Promise.resolve(`${text} (corrigido)`)
        },
        meeting: () => Promise.resolve(null),
        onStatus: () => undefined,
        onMessage: () => undefined,
      })
      await whatsapp.init()
      const authority = createAgentSendAuthority()
      expect(await whatsapp.agentSend(prova(authority, ANA), ANA, 'resposta do agente')).toEqual({ ok: true, id: 'enviada-1' })
      expect(corrected).toEqual([])
      whatsapp.registerClick(1, CLICK)
      expect(await whatsapp.send(1, { chatId: ANA, text: 'minha', clickToken: CLICK })).toEqual({ ok: true, id: 'enviada-2' })
      expect(corrected).toEqual(['minha'])
      expect(bridge.sent).toEqual(['resposta do agente', 'minha (corrigido)'])
      // O "digitando…" do agente não depende do interruptor da tela.
      expect(await whatsapp.agentPresence(ANA, 'composing')).toBe(true)
      expect(bridge.requests.filter((request) => request.path.endsWith('/presence')).map((request) => request.body)).toEqual(['{"state":"composing"}'])
      await whatsapp.dispose()
    } finally {
      bridge.server.close()
    }
  })

  it('CA17: o cliente recusa sem prova, com a prova vencida, já usada ou de outra conversa; grupo nunca recebe prova', async () => {
    const bridge = await fakeBridge()
    try {
      let now = START
      const authority = createAgentSendAuthority(() => now)
      const client = createBridgeClient(bridge.port, TOKEN)
      expect(authority.issue(GRUPO)).toBeNull()
      await expect(client.send(undefined as never, ANA, 'sem prova')).rejects.toThrow(/click/)
      await expect(client.send({ chatId: ANA } as never, ANA, 'objeto parecido')).rejects.toThrow(/click/)
      const late = prova(authority, ANA)
      now += AGENT_PROOF_TTL_MS + 1
      await expect(client.send(late, ANA, 'vencida')).rejects.toThrow(/click/)
      const other = prova(authority, BETO)
      await expect(client.send(other, ANA, 'outra conversa')).rejects.toThrow(/click/)
      // A tentativa recusada gasta a prova: nem para a conversa certa ela vale depois.
      await expect(client.send(other, BETO, 'depois de recusada')).rejects.toThrow(/click/)
      const good = prova(authority, ANA)
      await expect(client.send(good, ANA, 'vale', 'm1')).rejects.toThrow(/click/)
      const proof = prova(authority, ANA)
      expect(await client.send(proof, ANA, 'uma vez')).toBe('enviada-1')
      await expect(client.send(proof, ANA, 'duas vezes')).rejects.toThrow(/click/)
      // Anexo e reação continuam só com o clique.
      const media = prova(authority, ANA)
      await expect(client.sendMedia(media as never, ANA, { name: 'a.png', mime: 'image/png', bytes: new Uint8Array([1]) })).rejects.toThrow(/click/)
      await expect(client.react(prova(authority, ANA) as never, ANA, 'm1', '')).rejects.toThrow(/click/)
      expect(bridge.sent).toEqual(['uma vez'])
    } finally {
      bridge.server.close()
    }
  })

  it('CA18: a função que emite a prova do agente só aparece na guarda e na montagem; o serviço recebe só a autoridade', () => {
    const SRC = resolve(import.meta.dirname, '../src')
    const files = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? files(join(dir, entry.name)) : /\.(ts|tsx)$/.test(entry.name) ? [join(dir, entry.name)] : []))
    const all = files(SRC).map((file) => ({ file: relative(SRC, file), text: readFileSync(file, 'utf8') }))
    const allowed = ['main/index.ts', 'main/whatsapp/atendimento/service.ts', 'main/whatsapp/send-guard.ts']
    const emitters = all.filter(({ text }) => /createAgentSendAuthority|AgentSendAuthority\b/.test(text)).map(({ file }) => file)
    expect(emitters.every((file) => allowed.includes(file))).toBe(true)
    expect(all.filter(({ text }) => /createAgentSendAuthority\(/.test(text)).map(({ file }) => file).sort()).toEqual(['main/index.ts', 'main/whatsapp/send-guard.ts'])
    // Na montagem, uma vez, dentro do serviço de atendimento.
    const index = all.find(({ file }) => file === 'main/index.ts')?.text ?? ''
    expect(index.match(/createAgentSendAuthority\(/g)).toHaveLength(1)
    expect(index).toContain('authority: createAgentSendAuthority(),')
    // Quem emite de fato (`.issue(`) é só o serviço de atendimento.
    expect(all.filter(({ file, text }) => /authority\.issue\(/.test(text) && file !== 'main/whatsapp/send-guard.ts').map(({ file }) => file)).toEqual(['main/whatsapp/atendimento/service.ts'])
    // O envio do agente no serviço do WhatsApp só é chamado pelo atendimento, montado no main.
    expect(all.filter(({ text }) => /\.agentSend\(/.test(text)).map(({ file }) => file).sort()).toEqual(['main/index.ts', 'main/whatsapp/atendimento/service.ts'])
    // Automações, tarefas agendadas, chat e Assistente continuam sem acesso a nada disso.
    const outside = all.filter(({ file }) => /^main\/(agents|schedules|tray|chat|assistant|meetings|acp|claude-cli|tasks)\//.test(file) || /^renderer\//.test(file))
    expect(outside.length).toBeGreaterThan(20)
    for (const { file, text } of outside) expect(`${file}: ${/AgentSendProof|AgentSendAuthority|agentSend|atendimento\/service/.test(text)}`).toBe(`${file}: false`)
  })

  it('CA19: "Testar agente" devolve a decisão e não grava, não agenda, não envia nem notifica', async () => {
    const h = harness({ outcome: { acao: 'passar', motivo: 'pediu preço' } })
    const request = { agent: { id: null, name: 'Bia', instructions: SEGREDO, model: 'haiku' }, about: 'Cliente antiga', message: 'Quanto custa?' }
    expect(await h.service.testAgent(request)).toEqual({ ok: true, decision: { acao: 'passar', motivo: 'pediu preço' } })
    expect(h.replies[0]).toMatchObject({ ownerName: 'Andrea', pendingIds: ['teste'], binding: { about: 'Cliente antiga' }, agent: { name: 'Bia', instructions: SEGREDO } })
    expect(h.replies[0]?.history.map((message) => message.text)).toEqual(['Quanto custa?'])
    expect(h.history).toEqual([])
    expect(h.incoming).toEqual([])
    expect(h.sent).toEqual([])
    expect(h.notices).toEqual([])
    expect(h.timers.size).toBe(0)
    expect(await h.service.testAgent({ ...request, message: '  ' })).toEqual({ ok: false, error: 'invalid' })
    const failing = harness({ outcome: { acao: 'falhou', motivo: 'x' } })
    expect(await failing.service.testAgent(request)).toEqual({ ok: false, error: 'failed' })
    expect(failing.notices).toEqual([])
  })

  it('CA20: bloqueado, recebe, agenda e responde; não avisa as janelas; a notificação sem o nome no título; canais recusados', async () => {
    const h = harness({ locked: true, bindings: [atendimentoDe(ANA), atendimentoDe(BETO)] })
    await h.receive(h.mensagem('m1'))
    await h.advance(0)
    expect(h.sent).toHaveLength(1)
    expect(h.actions()).toEqual(['sent'])
    expect(h.changed).toEqual([])
    const passa = harness({ locked: true, outcome: { acao: 'passar', motivo: TEXTO_CONTATO } })
    await passa.receive(passa.mensagem('m1'))
    await passa.advance(0)
    expect(passa.notices).toEqual([{ chatId: ANA, title: 'Meeting Scribe', body: 'Bia passou a conversa com Ana Souza para você' }])
    expect(JSON.stringify(passa.notices)).not.toContain(TEXTO_CONTATO)
    expect(passa.changed).toEqual([])
    for (const channel of ['scribe:atendimento-runtime', 'scribe:atendimento-agent-test', 'scribe:atendimento-draft-send', 'scribe:atendimento-draft-discard'] as const) {
      expect(INVOKE_CHANNELS).toContain(channel)
      expect(WHEN_LOCKED[channel]).toBe('refused')
    }
    expect(MAIN_EVENT_CHANNELS).toContain('scribe:atendimento-changed')
    // O main só manda o evento com o app desbloqueado.
    const index = readFileSync(resolve(import.meta.dirname, '../src/main/index.ts'), 'utf8')
    expect(index).toContain("if (!lockService?.isLocked()) broadcast(appWindows(), 'scribe:atendimento-changed', { chatId })")
  })

  it('CA21: dispose limpa temporizadores e propostas, e nada é enviado depois', async () => {
    const h = harness({
      ...NO_TEMPO,
      bindings: [
        atendimentoDe(ANA, { typing: true, ritmo: 'proprio' }),
        atendimentoDe(BETO, { ritmo: 'proprio', delayMinSeconds: 180, delayMaxSeconds: 180 }),
        atendimentoDe('5511933330000@s.whatsapp.net', { mode: 'draft', ritmo: 'proprio' }),
      ],
    })
    await h.receive(h.mensagem('m1'))
    await h.receive(h.mensagem('m2', { chatId: BETO }), 'Beto')
    await h.receive(h.mensagem('m3', { chatId: '5511933330000@s.whatsapp.net' }), 'Caio')
    await h.advance(PISO_MS)
    expect(h.presence.map((item) => item.state)).toEqual(['composing'])
    expect((await h.service.runtime())['5511933330000@s.whatsapp.net']?.draft).not.toBeNull()
    h.service.dispose()
    expect(h.timers.size).toBe(0)
    await h.advance(60 * MINUTE)
    expect(h.sent).toEqual([])
    const runtime = await h.service.runtime()
    expect(Object.values(runtime).every((entry) => entry.draft === null && entry.dueAt === null)).toBe(true)
    await h.receive(h.mensagem('m4'))
    await h.advance(MINUTE)
    expect(h.sent).toEqual([])
    expect(await h.service.draftSend(1, { chatId: '5511933330000@s.whatsapp.net', text: 'x', clickToken: CLICK })).toEqual({ ok: false, error: 'no-draft' })
  })

  it('CA22: nenhum log leva o texto da mensagem, da resposta ou das regras do agente', async () => {
    const resposta = 'RESPOSTA-PRIVADA para a Ana'
    const h = harness({ outcome: { acao: 'responder', texto: resposta } })
    await h.receive(h.mensagem('m1'))
    await h.advance(0)
    const p = harness({ outcome: { acao: 'passar', motivo: 'MOTIVO-PRIVADO' } })
    await p.receive(p.mensagem('m1'))
    await p.advance(0)
    const logs = [...h.logs, ...p.logs].join('\n')
    expect(logs.length).toBeGreaterThan(0)
    for (const secret of [resposta, TEXTO_CONTATO, SEGREDO, 'MOTIVO-PRIVADO']) expect(logs).not.toContain(secret)
  })
})

describe('atendimento lê áudio e imagem (contrato 150)', () => {
  const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13])
  const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16])
  const TRANSCRICAO = 'TRANSCRICAO-PRIVADA: dá para marcar amanhã?'
  const audio = (seconds: number | undefined, size: number | null = 40_000) => ({ type: 'audio' as const, text: '', media: { kind: 'audio' as const, mime: 'audio/ogg', size, name: null, ...(seconds !== undefined ? { seconds } : {}) } })
  const imagem = (text = '', size: number | null = 120_000) => ({ type: 'image' as const, text, media: { kind: 'image' as const, mime: 'image/jpeg', size, name: null } })
  const ligado = (extra: Partial<AtendimentoBinding> = {}) => [atendimentoDe(ANA, { media: true, ...extra })]
  const transcreve = (): Promise<WhatsAppTranscribeResult> => Promise.resolve({ ok: true, text: TRANSCRICAO })
  /** A função de mídia das Configurações, trocável no meio do teste. */
  const geral = { on: true }
  const baixa = (bytes: Uint8Array) => (): Promise<WhatsAppMediaResult> => Promise.resolve({ ok: true, mime: 'image/svg+xml', bytes })

  /** Recebe uma mensagem que é a conversa inteira e deixa o atraso 0 vencer. */
  async function recebe(h: ReturnType<typeof harness>, message: WhatsAppMessage): Promise<void> {
    await h.receive(message)
    await h.advance(0)
  }

  it('CA1: opção da conversa ou função de mídia desligada: o motor recebe a mídia sem preparo; nada é baixado nem transcrito', async () => {
    for (const [bindings, mediaEnabled] of [
      [[atendimentoDe(ANA)], true],
      [ligado(), false],
      [ligado(), undefined],
    ] as const) {
      let msgs: WhatsAppMessage[] = []
      const h = harness({ bindings: [...bindings], ...(mediaEnabled !== undefined ? { mediaEnabled } : {}), media: baixa(PNG), transcribe: transcreve, messages: () => msgs, outcome: { acao: 'passar', motivo: 'chegou um áudio' } })
      msgs = [h.mensagem('m1', audio(20)), h.mensagem('m2', imagem())]
      await h.receive(msgs[0] as WhatsAppMessage)
      await recebe(h, msgs[1] as WhatsAppMessage)
      expect(h.mediaCalls).toEqual([])
      expect(h.transcribeCalls).toEqual([])
      expect(h.replies).toHaveLength(1)
      expect(h.replies[0]?.media).toBeUndefined()
      expect(h.replies[0]?.images).toBeUndefined()
      expect(h.replies[0]?.history.map((item) => item.transcript ?? item.image ?? null)).toEqual([null, null])
      expect(h.actions()).toEqual(['handed-off'])
    }
  })

  it('CA2: áudio de 20 s é transcrito antes do motor e a resposta sai pelo fluxo normal; a transcrição guardada não vai de novo à rede', async () => {
    let msgs: WhatsAppMessage[] = []
    const h = harness({ bindings: ligado(), mediaEnabled: true, transcribe: transcreve, messages: () => msgs })
    msgs = [h.mensagem('m0', { text: 'Oi' }), h.mensagem('m1', audio(20))]
    await recebe(h, msgs[1] as WhatsAppMessage)
    expect(h.transcribeCalls).toEqual(['m1'])
    expect(h.replies[0]?.media).toBe(true)
    expect(h.replies[0]?.images).toEqual([])
    expect(h.replies[0]?.history.map((item) => item.transcript ?? null)).toEqual([null, TRANSCRICAO])
    expect(h.sent).toHaveLength(1)
    expect(h.actions()).toEqual(['sent'])

    let again: WhatsAppMessage[] = []
    const g = harness({ bindings: ligado(), mediaEnabled: true, transcribe: transcreve, savedTranscript: () => Promise.resolve('já guardada'), messages: () => again })
    again = [g.mensagem('m1', audio(20))]
    await recebe(g, again[0] as WhatsAppMessage)
    expect(g.transcribeCalls).toEqual([])
    expect(g.replies[0]?.history[0]?.transcript).toBe('já guardada')
    expect(g.sent).toHaveLength(1)
  })

  it('CA3: imagem é baixada e o tipo sai dos bytes (o declarado não vale); vai numerada ao motor com a legenda', async () => {
    let msgs: WhatsAppMessage[] = []
    const bytes: Record<string, Uint8Array> = { m1: JPG, m2: PNG }
    const h = harness({ bindings: ligado(), mediaEnabled: true, media: (_chat, id) => baixa(bytes[id] ?? PNG)(), messages: () => msgs })
    msgs = [h.mensagem('m1', imagem('o print')), h.mensagem('m2', imagem())]
    await h.receive(msgs[0] as WhatsAppMessage)
    await recebe(h, msgs[1] as WhatsAppMessage)
    expect(h.mediaCalls).toEqual(['m1', 'm2'])
    const input = h.replies[0]
    expect(input?.images?.map((image) => image.mime)).toEqual(['image/jpeg', 'image/png'])
    expect(input?.images?.[1]?.data.equals(Buffer.from(PNG))).toBe(true)
    expect(input?.history.map((item) => [item.image, item.text])).toEqual([
      [1, 'o print'],
      [2, ''],
    ])
    expect(h.sent).toHaveLength(1)
  })

  it('CA4: passam para o dono sem chamar o motor, com o motivo; o que dá para recusar antes não baixa nada', async () => {
    const MB = 1024 * 1024
    const casos: { nome: string; mensagens: Partial<WhatsAppMessage>[]; motivo: string; media?: Options['media']; transcribe?: Options['transcribe']; baixou?: boolean }[] = [
      { nome: 'vídeo', mensagens: [{ type: 'video', text: '' }], motivo: 'chegou um vídeo' },
      { nome: 'documento', mensagens: [{ type: 'document', text: '' }], motivo: 'chegou um arquivo' },
      { nome: 'figurinha', mensagens: [{ type: 'sticker', text: '' }], motivo: 'chegou uma figurinha' },
      { nome: 'áudio e vídeo juntos', mensagens: [audio(20), { type: 'video', text: '' }], motivo: 'chegou um vídeo' },
      { nome: 'áudio de 301 s', mensagens: [audio(301)], motivo: 'chegou um áudio longo demais' },
      { nome: 'áudio sem duração acima de 5 MB', mensagens: [audio(undefined, 5 * MB + 1)], motivo: 'chegou um áudio longo demais' },
      { nome: 'áudio sem duração nem tamanho', mensagens: [audio(undefined, null)], motivo: 'chegou um áudio longo demais' },
      { nome: 'imagem declarada acima de 10 MB', mensagens: [imagem('', 10 * MB + 1)], motivo: 'chegou uma imagem acima de 10 MB' },
      { nome: '4 mídias', mensagens: [imagem(), imagem(), audio(5), audio(5)], motivo: 'chegaram mais de 3 mídias de uma vez' },
      { nome: 'transcrição falha', mensagens: [audio(20)], motivo: 'não deu para transcrever o áudio', transcribe: () => Promise.resolve({ ok: false, error: 'no-key' }), baixou: true },
      { nome: 'transcrição vazia', mensagens: [audio(20)], motivo: 'não deu para transcrever o áudio', transcribe: () => Promise.resolve({ ok: true, text: '  ' }), baixou: true },
      { nome: 'transcrição lança', mensagens: [audio(20)], motivo: 'não deu para transcrever o áudio', transcribe: () => Promise.reject(new Error('rede')), baixou: true },
      { nome: 'download falha', mensagens: [imagem()], motivo: 'não deu para baixar a imagem', media: () => Promise.resolve({ ok: false, error: 'gone' }), baixou: true },
      { nome: 'bytes acima de 10 MB', mensagens: [imagem('', null)], motivo: 'chegou uma imagem acima de 10 MB', media: baixa(new Uint8Array(10 * MB + 1).fill(0xff, 0, 3).fill(0xd8, 1, 2)), baixou: true },
      { nome: 'bytes que não são imagem (SVG)', mensagens: [imagem()], motivo: 'chegou um arquivo que não é imagem', media: baixa(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>')), baixou: true },
      { nome: 'PDF com cara de imagem', mensagens: [imagem()], motivo: 'chegou um arquivo que não é imagem', media: baixa(new TextEncoder().encode('%PDF-1.7')), baixou: true },
    ]
    for (const caso of casos) {
      let msgs: WhatsAppMessage[] = []
      const h = harness({ bindings: ligado(), mediaEnabled: true, media: caso.media ?? baixa(PNG), transcribe: caso.transcribe ?? transcreve, messages: () => msgs })
      msgs = caso.mensagens.map((extra, index) => h.mensagem(`m${index + 1}`, extra))
      for (const message of msgs.slice(0, -1)) await h.receive(message)
      await recebe(h, msgs.at(-1) as WhatsAppMessage)
      expect(h.replies, caso.nome).toEqual([])
      expect(h.sent, caso.nome).toEqual([])
      expect(h.history.map((entry) => [entry.action, entry.reason]), caso.nome).toEqual([['handed-off', caso.motivo]])
      expect(h.notices, caso.nome).toHaveLength(1)
      if (!caso.baixou) expect([...h.mediaCalls, ...h.transcribeCalls], caso.nome).toEqual([])
    }
  })

  it('CA8: com "digitando", o envio espera a transcrição e o tempo sai do texto da resposta; uma resposta só', async () => {
    const texto = 'x'.repeat(60)
    let release: (value: WhatsAppTranscribeResult) => void = () => undefined
    let msgs: WhatsAppMessage[] = []
    const h = harness({
      ...NO_TEMPO,
      bindings: ligado({ typing: true, ritmo: 'proprio' }),
      mediaEnabled: true,
      transcribe: () => new Promise((resolve) => (release = resolve)),
      messages: () => msgs,
      outcome: { acao: 'responder', texto },
    })
    msgs = [h.mensagem('m1', audio(20))]
    await recebe(h, msgs[0] as WhatsAppMessage)
    await h.advance(30_000)
    // A transcrição ainda não voltou: nem motor, nem "digitando", nem envio.
    expect(h.replies).toEqual([])
    expect(h.presence).toEqual([])
    expect(h.sent).toEqual([])
    const back = h.now()
    release({ ok: true, text: TRANSCRICAO })
    await h.advance(0)
    expect(h.replies).toHaveLength(1)
    expect(h.presence).toEqual([{ chatId: ANA, state: 'composing', at: back }])
    await h.advance(typingMs(texto, () => 0) - 1)
    expect(h.sent).toEqual([])
    await h.advance(1)
    expect(h.sent.map((item) => item.at)).toEqual([back + typingMs(texto, () => 0)])
    await h.advance(60_000)
    expect(h.sent).toHaveLength(1)
    expect(h.transcribeCalls).toEqual(['m1'])
  })

  it('CA9: o histórico e os logs não levam transcrição nem legenda; a passagem traz só o motivo curto', async () => {
    let msgs: WhatsAppMessage[] = []
    const h = harness({ bindings: ligado(), mediaEnabled: true, transcribe: transcreve, media: baixa(PNG), messages: () => msgs })
    msgs = [h.mensagem('m1', audio(20)), h.mensagem('m2', imagem('LEGENDA-PRIVADA'))]
    await h.receive(msgs[0] as WhatsAppMessage)
    await recebe(h, msgs[1] as WhatsAppMessage)
    const p = harness({ bindings: ligado(), mediaEnabled: true, transcribe: () => Promise.resolve({ ok: false, error: 'failed' }), messages: () => msgs })
    await p.receive(msgs[0] as WhatsAppMessage)
    await recebe(p, msgs[1] as WhatsAppMessage)
    expect(p.history).toEqual([{ at: expect.any(String) as string, chatId: ANA, agentId: 'ag-1', action: 'handed-off', reason: 'não deu para transcrever o áudio' }])
    const all = JSON.stringify([h.history, p.history]) + [...h.logs, ...p.logs].join('\n') + JSON.stringify([...h.notices, ...p.notices])
    for (const secret of ['TRANSCRICAO-PRIVADA', 'LEGENDA-PRIVADA', 'marcar amanhã']) expect(all).not.toContain(secret)
  })

  it('devolução 1: a transcrição pede o teto de 5 MB nos bytes baixados; acima dele, passa sem resposta', async () => {
    let msgs: WhatsAppMessage[] = []
    // Declara 10 s, mas o download passa de 5 MB: o serviço do WhatsApp devolve `too-big` sem ir à AssemblyAI.
    const h = harness({ bindings: ligado(), mediaEnabled: true, transcribe: () => Promise.resolve({ ok: false, error: 'too-big' }), messages: () => msgs })
    msgs = [h.mensagem('m1', audio(10))]
    await recebe(h, msgs[0] as WhatsAppMessage)
    expect(h.transcribeLimits).toEqual([ATENDIMENTO_MEDIA_AUDIO_MAX_BYTES])
    expect(ATENDIMENTO_MEDIA_AUDIO_MAX_BYTES).toBe(5 * 1024 * 1024)
    expect(h.replies).toEqual([])
    expect(h.history.map((entry) => [entry.action, entry.reason])).toEqual([['handed-off', 'chegou um áudio longo demais']])
  })

  it('devolução 2: transcrição do áudio pendente acima de 2.000 caracteres passa; a guardada de mensagem antiga continua cortada', async () => {
    const longa = 'palavra '.repeat(300)
    for (const options of [{ transcribe: () => Promise.resolve({ ok: true as const, text: longa }) }, { savedTranscript: () => Promise.resolve(longa) }]) {
      let msgs: WhatsAppMessage[] = []
      const h = harness({ bindings: ligado(), mediaEnabled: true, transcribe: transcreve, ...options, messages: () => msgs })
      msgs = [h.mensagem('m1', audio(200))]
      await recebe(h, msgs[0] as WhatsAppMessage)
      expect(h.replies).toEqual([])
      expect(h.history.map((entry) => [entry.action, entry.reason])).toEqual([['handed-off', 'chegou um áudio longo demais']])
    }
    let msgs: WhatsAppMessage[] = []
    const h = harness({ bindings: ligado(), mediaEnabled: true, transcribe: transcreve, savedTranscript: (_chat, id) => Promise.resolve(id === 'velho' ? longa : null), messages: () => msgs })
    msgs = [h.mensagem('velho', { ...audio(200), at: START - 60 * MINUTE }), h.mensagem('m1', audio(20))]
    await recebe(h, msgs[1] as WhatsAppMessage)
    expect(h.replies[0]?.history.map((item) => item.transcript)).toEqual([longa, TRANSCRICAO])
    expect(h.sent).toHaveLength(1)
  })

  it('devolução 3: opção da conversa ou função de mídia desligada durante a transcrição: não envia nem deixa proposta, passa para o dono', async () => {
    for (const [mode, desliga] of [
      ['auto', (h: ReturnType<typeof harness>) => void (primeiro(h.state).media = false)],
      ['draft', (h: ReturnType<typeof harness>) => void (primeiro(h.state).media = false)],
      ['auto', () => void (geral.on = false)],
      ['draft', () => void (geral.on = false)],
    ] as const) {
      geral.on = true
      let release: (value: WhatsAppTranscribeResult) => void = () => undefined
      let msgs: WhatsAppMessage[] = []
      const h = harness({ bindings: ligado({ mode }), mediaEnabled: () => geral.on, transcribe: () => new Promise((resolve) => (release = resolve)), messages: () => msgs })
      msgs = [h.mensagem('m1', audio(20))]
      await recebe(h, msgs[0] as WhatsAppMessage)
      desliga(h)
      release({ ok: true, text: TRANSCRICAO })
      await h.advance(60_000)
      expect(h.sent).toEqual([])
      expect((await h.service.runtime())[ANA]?.draft).toBeNull()
      expect(h.history.map((entry) => [entry.action, entry.reason])).toEqual([['handed-off', 'a leitura de imagens e áudios foi desligada']])
      expect(h.notices).toHaveLength(1)
    }
  })

  it('devolução 3: desligada durante o "digitando": a releitura antes do envio também passa para o dono', async () => {
    geral.on = true
    let msgs: WhatsAppMessage[] = []
    const h = harness({ ...NO_TEMPO, bindings: ligado({ typing: true, ritmo: 'proprio' }), mediaEnabled: () => geral.on, transcribe: transcreve, messages: () => msgs })
    msgs = [h.mensagem('m1', audio(20))]
    await h.receive(msgs[0] as WhatsAppMessage)
    await h.advance(PISO_MS)
    expect(h.presence.map((item) => item.state)).toEqual(['composing'])
    geral.on = false
    await h.advance(60_000)
    expect(h.sent).toEqual([])
    expect(h.history.map((entry) => [entry.action, entry.reason])).toEqual([['handed-off', 'a leitura de imagens e áudios foi desligada']])
  })

  it('devolução 4: erro inesperado ao preparar a mídia passa para o dono com o motivo e a notificação de sempre', async () => {
    let msgs: WhatsAppMessage[] = []
    const h = harness({
      bindings: ligado(),
      mediaEnabled: true,
      transcribe: () => {
        throw new Error('inesperado')
      },
      messages: () => msgs,
    })
    msgs = [h.mensagem('m1', audio(20))]
    await recebe(h, msgs[0] as WhatsAppMessage)
    expect(h.replies).toEqual([])
    expect(h.history.map((entry) => [entry.action, entry.reason])).toEqual([['handed-off', 'não deu para preparar a mídia']])
    expect(h.notices).toEqual([{ chatId: ANA, title: 'Ana Souza', body: 'Bia passou a conversa com Ana Souza para você' }])
  })

  it('CA7: o serviço e o motor não gravam nada em disco (sem fs) e o motor continua pedindo a execução sem ferramentas', () => {
    const pasta = join(import.meta.dirname, '../src/main/whatsapp/atendimento')
    for (const nome of ['service.ts', 'reply.ts']) expect(readFileSync(join(pasta, nome), 'utf8'), nome).not.toMatch(/from 'node:fs|from 'fs/)
    expect(readFileSync(join(pasta, 'reply.ts'), 'utf8')).toContain("purpose: 'whatsapp-atendimento'")
  })

  it('CA10: rascunho com mídia ligada gera a proposta do mesmo jeito e nada sai sem o clique', async () => {
    let msgs: WhatsAppMessage[] = []
    const h = harness({ bindings: ligado({ mode: 'draft' }), mediaEnabled: true, transcribe: transcreve, media: baixa(PNG), messages: () => msgs })
    msgs = [h.mensagem('m1', audio(20)), h.mensagem('m2', imagem())]
    await h.receive(msgs[0] as WhatsAppMessage)
    await recebe(h, msgs[1] as WhatsAppMessage)
    expect(h.replies[0]?.history.map((item) => item.transcript ?? item.image ?? null)).toEqual([TRANSCRICAO, 1])
    expect(h.replies[0]?.images).toHaveLength(1)
    expect(h.actions()).toEqual(['drafted'])
    expect(h.sent).toEqual([])
    expect((await h.service.runtime())[ANA]?.draft?.text).toBe('Oi, Ana! Já te respondo.')
  })
})

describe('"Retomar agora" do atendimento pausado (contrato 219)', () => {
  it('CA1: conversa pausada 30 min à frente: limpa a pausa, grava resumed para a conversa e o agente, avisa e responde ok', async () => {
    const h = harness({ bindings: [atendimentoDe(ANA, { pausedUntil: new Date(START + 30 * MINUTE).toISOString() })] })
    const result = await h.service.resume({ chatId: ANA })
    expect(result.ok).toBe(true)
    expect(result.ok && primeiro(result.state).pausedUntil).toBeNull()
    expect(h.paused).toEqual([{ chatId: ANA, iso: null }])
    expect(h.history).toEqual([{ at: new Date(START).toISOString(), chatId: ANA, agentId: 'ag-1', action: 'resumed' }])
    expect(h.changed).toEqual([ANA])
  })

  it('CA2: sem pausa, pausa vencida ou sem atendimento: nada muda e responde ok; id inválido é recusado como os outros canais', async () => {
    for (const pausedUntil of [null, new Date(START - MINUTE).toISOString()]) {
      const h = harness({ bindings: [atendimentoDe(ANA, { pausedUntil })] })
      expect((await h.service.resume({ chatId: ANA })).ok).toBe(true)
      expect(h.paused).toEqual([])
      expect(h.history).toEqual([])
      expect(h.changed).toEqual([])
    }
    const sem = harness({ bindings: [atendimentoDe(BETO, { pausedUntil: new Date(START + 30 * MINUTE).toISOString() })] })
    expect((await sem.service.resume({ chatId: ANA })).ok).toBe(true)
    expect(sem.paused).toEqual([])
    expect(sem.history).toEqual([])
    const invalido = harness({ bindings: [atendimentoDe(ANA, { pausedUntil: new Date(START + 30 * MINUTE).toISOString() })] })
    for (const lixo of [{ chatId: 'nao-e-conversa' }, { chatId: '' }, {}, null, ANA, { chatId: ANA, extra: 1 }]) {
      expect(await invalido.service.resume(lixo)).toEqual({ ok: false, error: 'invalid' })
    }
    expect(invalido.paused).toEqual([])
    expect(invalido.history).toEqual([])
  })

  it('CA3: retomar não envia nem agenda nada; a mensagem que chega depois é respondida no "Responder sozinho"', async () => {
    const h = harness({ bindings: [atendimentoDe(ANA, { delayMinSeconds: 120, delayMaxSeconds: 120 })] })
    // A pausa nasce como hoje: resposta minha na conversa; a mensagem que chega durante ela não agenda nada.
    await h.receive(h.mensagem('eu-1', { fromMe: true }))
    await h.receive(h.mensagem('m1'))
    expect(h.scheduler()?.pending(ANA)).toBeNull()
    expect((await h.service.resume({ chatId: ANA })).ok).toBe(true)
    expect(h.actions()).toEqual(['paused', 'resumed'])
    expect(h.scheduler()?.pending(ANA)).toBeNull()
    await h.advance(30 * MINUTE)
    expect(h.sent).toEqual([])
    expect(h.clicks).toEqual([])
    expect(h.replies).toEqual([])
    await h.receive(h.mensagem('m2'))
    expect(h.scheduler()?.pending(ANA)).not.toBeNull()
    await h.advance(2 * MINUTE)
    expect(h.sent).toHaveLength(1)
    expect(h.actions()).toEqual(['paused', 'resumed', 'sent'])
  })
})

describe('ritmo humano da resposta automática (contrato 204)', () => {
  const MARINA = '5511944440000@s.whatsapp.net'
  const RESPOSTA = 'Temos sim.\n\nEntrega em 5 dias.'
  /** O Rápido: 20 a 60 s; com o sorteio 0, a resposta vence em 20 s. */
  const RAPIDO_MS = 20_000
  const at = (hour: number, minute: number, day = 23): number => new Date(2026, 10, day, hour, minute).getTime()

  /** A lista `calls` em texto curto, na ordem. */
  const kinds = (h: ReturnType<typeof harness>): string[] => h.calls.map((call) => (call.kind === 'send' ? `send:${call.text}` : call.kind === 'markRead' ? `markRead:${call.ids.join(',')}` : call.kind))
  const instantes = (h: ReturnType<typeof harness>): number[] => h.calls.map((call) => call.at)

  /** O caso do CA3: automático, "digitando…" ligado, ritmo padrão Rápido com "lida" e "mensagens curtas" ligados. */
  function caso(options: Options = {}, binding: Partial<AtendimentoBinding> = {}) {
    const box: { msgs: WhatsAppMessage[] } = { msgs: [] }
    const h = harness({ timeScale: 1, ritmo: { preset: 'rapido' }, outcome: { acao: 'responder', texto: RESPOSTA }, messages: () => box.msgs, ...options, bindings: options.bindings ?? [atendimentoDe(ANA, { typing: true, ritmo: 'padrao', ...binding })] })
    return { h, box }
  }

  /** `dia` linhas `sent` de hoje entre 1:00 e 9:00 (fora da última hora) e `hora` na última hora, em várias conversas. */
  const enviosDeHoje = (dia: number, hora = 0, chatId = (i: number) => `55119000${String(i % 9).padStart(5, '0')}@s.whatsapp.net`): AtendimentoLogEntry[] => [
    ...Array.from({ length: dia }, (_, i) => ({ at: new Date(at(1, 0) + i * 60_000).toISOString(), chatId: chatId(i), agentId: 'ag-1', action: 'sent' as const, messageId: `d${i}` })),
    ...Array.from({ length: hora }, (_, i) => ({ at: new Date(START - (i + 1) * 30_000).toISOString(), chatId: chatId(i), agentId: 'ag-1', action: 'sent' as const, messageId: `h${i}` })),
  ]

  it('CA3: lida, leitura, "digitando…" e envio de cada parte, com uma prova por parte', async () => {
    const { h, box } = caso()
    box.msgs = [h.mensagem('m1', { text: 'Tem banco?' })]
    await h.receive(box.msgs[0] as WhatsAppMessage)
    await h.advance(RAPIDO_MS - 1)
    expect(h.calls).toEqual([])
    await h.advance(60_000)
    expect(kinds(h)).toEqual(['markRead:m1', 'composing', 'paused', 'send:Temos sim.', 'composing', 'paused', 'send:Entrega em 5 dias.'])
    const t = instantes(h)
    expect(t[0]).toBe(START + RAPIDO_MS)
    expect((t[1] ?? 0) - (t[0] ?? 0)).toBe(1250)
    const gap = (t[4] ?? 0) - (t[3] ?? 0)
    expect(gap).toBeGreaterThanOrEqual(1000)
    expect(gap).toBeLessThanOrEqual(4000)
    expect(h.issued).toEqual([ANA, ANA])
    expect(h.sent.map((item) => item.valid)).toEqual([true, true])
  })

  it('CA4: rascunho, "passar", "falhou", "lida" desligada e grupo não marcam como lido; a lida leva só as pendentes', async () => {
    const semLida: [string, Options, Partial<AtendimentoBinding>][] = [
      ['rascunho', {}, { mode: 'draft' }],
      ['passar', { outcome: { acao: 'passar', motivo: 'pediu desconto' } }, {}],
      ['falhou', { outcome: { acao: 'falhou', motivo: 'o Claude não respondeu' } }, {}],
    ]
    for (const [nome, options, binding] of semLida) {
      const { h, box } = caso(options, binding)
      box.msgs = [h.mensagem('m1')]
      await h.receive(box.msgs[0] as WhatsAppMessage)
      await h.advance(2 * MINUTE)
      expect(h.replies, nome).toHaveLength(1)
      expect(h.calls.filter((call) => call.kind === 'markRead'), nome).toEqual([])
    }
    // "Lida" desligada: sem a lida e sem a leitura, o "digitando…" começa no vencimento.
    const off = caso({ ritmo: { preset: 'rapido', markRead: false } })
    off.box.msgs = [off.h.mensagem('m1', { text: 'Tem banco?' })]
    await off.h.receive(off.box.msgs[0] as WhatsAppMessage)
    await off.h.advance(2 * MINUTE)
    expect(kinds(off.h)[0]).toBe('composing')
    expect(off.h.calls[0]?.at).toBe(START + RAPIDO_MS)
    expect(off.h.calls.some((call) => call.kind === 'markRead')).toBe(false)
    // Grupo: nada é marcado.
    const grupo = caso({ bindings: [atendimentoDe(GRUPO, { typing: true })] })
    await grupo.h.receive(grupo.h.mensagem('g1', { chatId: GRUPO }), 'Grupo')
    await grupo.h.advance(2 * MINUTE)
    expect(grupo.h.calls).toEqual([])
    // Só os ids pendentes: `m0` é antigo, `m1` e `m2` entraram na resposta.
    const ids = caso()
    const m0 = ids.h.mensagem('m0', { at: START - 60 * MINUTE })
    const m1 = ids.h.mensagem('m1')
    await ids.h.receive(m1)
    await ids.h.advance(5000)
    const m2 = ids.h.mensagem('m2')
    ids.box.msgs = [m0, m1, m2]
    await ids.h.receive(m2)
    await ids.h.advance(2 * MINUTE)
    expect(ids.h.calls[0]).toEqual({ kind: 'markRead', ids: ['m1', 'm2'], at: expect.any(Number) as number })
  })

  it('CA5: "digitando…" de 25 s reenviado a cada 10 s; desligado, a mesma espera sem presença nenhuma', async () => {
    const texto = 'x'.repeat(125)
    expect(typingMs(texto, () => 0.5)).toBe(25_000)
    const sends: number[] = []
    for (const typing of [true, false]) {
      const { h, box } = caso({ random: () => 0.5, outcome: { acao: 'responder', texto }, ritmo: { preset: 'rapido', markRead: false } }, { typing })
      box.msgs = [h.mensagem('m1')]
      await h.receive(box.msgs[0] as WhatsAppMessage)
      const due = h.scheduler()?.pending(ANA)?.dueAt ?? 0
      await h.advance(2 * MINUTE)
      if (typing) {
        expect(h.calls.map((call) => [call.kind, call.at - due])).toEqual([
          ['composing', 0],
          ['composing', 10_000],
          ['composing', 20_000],
          ['paused', 25_000],
          ['send', 25_000],
        ])
      } else {
        expect(h.presence).toHaveLength(0)
        expect(kinds(h)).toEqual([`send:${texto}`])
      }
      sends.push((h.sent[0]?.at ?? 0) - due)
    }
    expect(sends).toEqual([25_000, 25_000])
  })

  it('CA6: a resposta dividida conta uma vez: uma linha sent com o id da primeira parte (e, no 220, sent-part para a outra)', async () => {
    const { h, box } = caso()
    box.msgs = [h.mensagem('m1', { text: 'Tem banco?' })]
    await h.receive(box.msgs[0] as WhatsAppMessage)
    const limites = { maxPerHour: 30, maxPerDay: 80 }
    expect(h.scheduler()?.limitReason(ANA, 1, limites)).toBeNull()
    await h.advance(60_000)
    expect(h.sent).toHaveLength(2)
    // Contrato 220: a segunda parte ganha a linha `sent-part` (só para a marca do balão), sem contar de novo.
    expect(h.history).toEqual([
      { at: expect.any(String) as string, chatId: ANA, agentId: 'ag-1', action: 'sent', messageId: 'env-1' },
      { at: expect.any(String) as string, chatId: ANA, agentId: 'ag-1', action: 'sent-part', messageId: 'env-2' },
    ])
    expect(h.recorded).toEqual([ANA])
    expect(h.scheduler()?.limitReason(ANA, 1, limites)).toBe('conversa-hora')
  })

  it('CA7: a pessoa escrevendo no meio corta o resto e gera resposta nova; resposta minha corta e pausa; o eco não corta', async () => {
    /** Até o primeiro envio: 20 s de atraso, 1,25 s de leitura e 2 s de "digitando…". */
    const ATE_PRIMEIRA = RAPIDO_MS + 1250 + 2000
    let n = 0
    const pessoa = caso({ outcome: () => ({ acao: 'responder', texto: ++n === 1 ? RESPOSTA : 'Chega na sexta.' }) })
    pessoa.box.msgs = [pessoa.h.mensagem('m1', { text: 'Tem banco?' })]
    await pessoa.h.receive(pessoa.box.msgs[0] as WhatsAppMessage)
    await pessoa.h.advance(ATE_PRIMEIRA)
    expect(pessoa.h.sent.map((item) => item.text)).toEqual(['Temos sim.'])
    const m2 = pessoa.h.mensagem('m2', { text: 'E a cor?' })
    pessoa.box.msgs = [...pessoa.box.msgs, m2]
    await pessoa.h.receive(m2)
    expect(pessoa.h.history.at(-1)).toMatchObject({ action: 'cancelled', reason: 'a pessoa escreveu no meio; o resto da resposta não saiu' })
    expect((await pessoa.h.service.runtime())[ANA]?.dueAt).not.toBeNull()
    await pessoa.h.advance(60_000)
    expect(pessoa.h.sent.map((item) => item.text)).toEqual(['Temos sim.', 'Chega na sexta.'])
    expect(pessoa.h.calls.flatMap((call) => (call.kind === 'markRead' ? [call.ids] : []))).toEqual([['m1'], ['m2']])

    const eu = caso()
    eu.box.msgs = [eu.h.mensagem('m1', { text: 'Tem banco?' })]
    await eu.h.receive(eu.box.msgs[0] as WhatsAppMessage)
    await eu.h.advance(ATE_PRIMEIRA)
    await eu.h.receive(eu.h.mensagem('eu-1', { fromMe: true, text: 'Deixa comigo' }))
    await eu.h.advance(60_000)
    expect(eu.h.sent.map((item) => item.text)).toEqual(['Temos sim.'])
    expect(eu.h.actions()).toEqual(['sent', 'cancelled', 'paused'])
    expect(eu.h.paused).toEqual([{ chatId: ANA, iso: new Date(START + ATE_PRIMEIRA + 60 * MINUTE).toISOString() }])

    const eco = caso()
    eco.box.msgs = [eco.h.mensagem('m1', { text: 'Tem banco?' })]
    await eco.h.receive(eco.box.msgs[0] as WhatsAppMessage)
    await eco.h.advance(ATE_PRIMEIRA)
    await eco.h.receive(eco.h.mensagem('env-1', { fromMe: true, text: 'Temos sim.' }))
    await eco.h.advance(60_000)
    expect(eco.h.sent.map((item) => item.text)).toEqual(['Temos sim.', 'Entrega em 5 dias.'])
    expect(eco.h.actions()).toEqual(['sent', 'sent-part'])
    expect(eco.h.paused).toEqual([])
  })

  it('CA8: com 80 respostas de hoje no histórico, a primeira mensagem já é barrada pelo limite do dia', async () => {
    const h = harness({ history: enviosDeHoje(80) })
    await h.receive(h.mensagem('m1'))
    await h.advance(MINUTE)
    expect(h.incoming).toEqual(['m1'])
    expect(h.sent).toEqual([])
    expect(h.history.at(-1)).toEqual({ at: new Date(START).toISOString(), chatId: ANA, agentId: 'ag-1', action: 'rate-limited', motivo: 'dia' })
  })

  it('CA9: os pisos e tetos valem no serviço: 60 por hora, 300 por dia, atraso de 5 s, no máximo 3 partes', async () => {
    const forcado = { preset: 'personalizado', minSeconds: 1, maxSeconds: 1, maxPerHour: 500, maxPerDay: 9000 } as const
    const cinco = harness({ ritmo: forcado, timeScale: 1 })
    await cinco.receive(cinco.mensagem('m1'))
    expect((cinco.scheduler()?.pending(ANA)?.dueAt ?? 0) - cinco.now()).toBe(5000)

    const novas = async (history: AtendimentoLogEntry[]): Promise<AtendimentoLogEntry[]> => {
      const h = harness({ ritmo: forcado, history })
      await h.receive(h.mensagem('m1'))
      return h.history.slice(history.length)
    }
    expect(await novas(enviosDeHoje(0, 59))).toEqual([])
    expect(await novas(enviosDeHoje(0, 60))).toMatchObject([{ action: 'rate-limited', motivo: 'geral-hora' }])
    expect(await novas(enviosDeHoje(299))).toEqual([])
    expect(await novas(enviosDeHoje(300))).toMatchObject([{ action: 'rate-limited', motivo: 'dia' }])

    const cincoParagrafos = ['Um.', 'Dois.', 'Três.', 'Quatro.', 'Cinco.'].join('\n\n')
    const partes = harness({ ritmo: { ...forcado, split: true }, outcome: { acao: 'responder', texto: cincoParagrafos } })
    await partes.receive(partes.mensagem('m1'))
    await partes.advance(MINUTE)
    expect(partes.sent).toHaveLength(3)
  })

  it('CA10: limite do dia: nada sai, a linha leva o motivo, a conversa passa e a notificação não leva a mensagem', async () => {
    const passa = async (options: Options) => {
      const h = harness({ bindings: [atendimentoDe(MARINA)], ...options })
      const primeiroAgente = h.state.agents[0]
      if (primeiroAgente) primeiroAgente.name = 'Vendas da loja'
      await h.receive(h.mensagem('m1', { chatId: MARINA, text: 'quero o preço' }), 'Marina Alves')
      return h
    }
    const h = await passa({ history: enviosDeHoje(80) })
    expect(h.scheduler()?.pending(MARINA)).toBeNull()
    await h.advance(MINUTE)
    expect(h.sent).toEqual([])
    expect(h.replies).toEqual([])
    expect(h.history.at(-1)).toEqual({ at: new Date(START).toISOString(), chatId: MARINA, agentId: 'ag-1', action: 'rate-limited', motivo: 'dia' })
    expect((await h.service.runtime())[MARINA]?.handedOffAt).not.toBeNull()
    expect(h.notices).toEqual([{ chatId: MARINA, title: 'Marina Alves', body: 'Limite do dia atingido. Vendas da loja passou a conversa com Marina Alves para você.' }])
    expect(JSON.stringify(h.notices)).not.toContain('preço')

    const bloqueado = await passa({ history: enviosDeHoje(80), locked: true })
    expect(bloqueado.notices.map((notice) => notice.title)).toEqual(['Meeting Scribe'])

    const geral = await passa({ history: enviosDeHoje(0, 30) })
    const conversa = await passa({ history: enviosDeHoje(0, 1, () => MARINA), bindings: [atendimentoDe(MARINA, { maxPerHour: 1 })] })
    const silencio = await passa({ ritmo: { quiet: { enabled: true, start: '09:00', end: '11:00' } } })
    expect([geral, conversa, silencio].map((item) => item.notices[0]?.body.split('.')[0])).toEqual(['Limite geral da hora atingido', 'Limite da conversa na hora atingido', 'Horário de silêncio'])
    expect(silencio.history.at(-1)).toMatchObject({ action: 'out-of-hours', motivo: 'silencio' })
  })

  it('CA11: uma notificação por conversa e motivo a cada hora; a linha no máximo a cada 10 min', async () => {
    const h = harness({ bindings: [atendimentoDe(MARINA), atendimentoDe(BETO)], history: enviosDeHoje(80) })
    const seed = h.history.length
    const marina = async (id: string) => h.receive(h.mensagem(id, { chatId: MARINA }), 'Marina Alves')
    await marina('m1')
    for (const minuto of [5, 20, 59]) {
      h.setNow(START + minuto * MINUTE)
      await marina(`m-${minuto}`)
    }
    expect(h.notices).toHaveLength(1)
    expect(h.history.slice(seed).map((entry) => Date.parse(entry.at))).toEqual([START, START + 20 * MINUTE, START + 59 * MINUTE])
    h.setNow(START + 60 * MINUTE)
    await marina('m-60')
    expect(h.notices).toHaveLength(2)
    await h.receive(h.mensagem('b1', { chatId: BETO }), 'Beto')
    expect(h.notices).toHaveLength(3)
    h.ritmo.quiet = { enabled: true, start: '09:00', end: '12:00' }
    await marina('m-silencio')
    expect(h.notices).toHaveLength(4)
    expect(h.notices.at(-1)?.body).toMatch(/^Horário de silêncio\./)
  })

  it('CA12: silêncio só no "Responder sozinho", na chegada e no vencimento; o horário da conversa continua sem notificação', async () => {
    const quiet = { enabled: true, start: '22:00', end: '07:00' }
    const h = harness({ ritmo: { quiet } })
    h.setNow(at(23, 30))
    await h.receive(h.mensagem('m1'))
    expect(h.scheduler()?.pending(ANA)).toBeNull()
    expect(h.history).toEqual([{ at: new Date(at(23, 30)).toISOString(), chatId: ANA, agentId: 'ag-1', action: 'out-of-hours', motivo: 'silencio' }])
    expect(h.notices).toHaveLength(1)
    h.setNow(at(7, 0, 24))
    await h.receive(h.mensagem('m2'))
    expect(h.scheduler()?.pending(ANA)).not.toBeNull()

    const rascunho = harness({ ritmo: { quiet }, bindings: [atendimentoDe(ANA, { mode: 'draft' })] })
    rascunho.setNow(at(23, 30))
    await rascunho.receive(rascunho.mensagem('m1'))
    await rascunho.advance(0)
    expect(rascunho.actions()).toEqual(['drafted'])
    expect(rascunho.notices).toEqual([])

    const vence = harness({ ritmo: { quiet }, timeScale: 1, bindings: [atendimentoDe(ANA, { ritmo: 'proprio', delayMinSeconds: 120, delayMaxSeconds: 120 })] })
    vence.setNow(at(21, 59))
    await vence.receive(vence.mensagem('m1'))
    await vence.advance(3 * MINUTE)
    expect(vence.replies).toHaveLength(1)
    expect(vence.calls).toEqual([])
    expect(vence.history).toEqual([{ at: new Date(at(22, 1)).toISOString(), chatId: ANA, agentId: 'ag-1', action: 'out-of-hours', motivo: 'silencio' }])

    const horario = harness({ bindings: [atendimentoDe(ANA, { hours: { days: [0], start: '08:00', end: '09:00' } })] })
    await horario.receive(horario.mensagem('m1'))
    expect(horario.history).toEqual([{ at: new Date(START).toISOString(), chatId: ANA, agentId: 'ag-1', action: 'out-of-hours' }])
    expect(horario.notices).toEqual([])
  })

  it('CA14: a proposta enviada com o clique sai inteira, sem lida, presença nem espera; agentSend só no envio das partes', async () => {
    const texto = `${'a'.repeat(299)}.\n\n${'b'.repeat(299)}.`
    expect(texto).toHaveLength(602)
    const h = harness({ timeScale: 1, bindings: [atendimentoDe(ANA, { mode: 'draft', typing: true, ritmo: 'proprio' })], outcome: { acao: 'responder', texto } })
    await h.receive(h.mensagem('m1'))
    await h.advance(MINUTE)
    const antes = h.now()
    const timers = h.timers.size
    expect(await h.service.draftSend(1, { chatId: ANA, text: texto, clickToken: CLICK })).toEqual({ ok: true, id: 'clique-1' })
    expect(h.clicks.map((click) => click.request.text)).toEqual([texto])
    expect(h.calls).toEqual([])
    expect(h.now()).toBe(antes)
    expect(h.timers.size).toBe(timers)
    const source = readFileSync(resolve(import.meta.dirname, '../src/main/whatsapp/atendimento/service.ts'), 'utf8')
    expect(source.match(/\.agentSend\(/g)).toHaveLength(1)
    const index = source.indexOf('.agentSend(')
    expect(index).toBeGreaterThan(source.indexOf('for (const [index, part] of parts.entries())'))
    expect(index).toBeGreaterThan(source.indexOf('async function respond('))
    expect(index).toBeLessThan(source.indexOf('async function onMine('))
  })

  it('CA15: bloqueado, a sequência é a mesma e as janelas não são avisadas', async () => {
    const { h, box } = caso({ locked: true })
    box.msgs = [h.mensagem('m1', { text: 'Tem banco?' })]
    await h.receive(box.msgs[0] as WhatsAppMessage)
    await h.advance(60_000)
    expect(kinds(h)).toEqual(['markRead:m1', 'composing', 'paused', 'send:Temos sim.', 'composing', 'paused', 'send:Entrega em 5 dias.'])
    expect(h.changed).toEqual([])
  })

  it('CA16: na escala do smoke, as esperas da sequência caem 60 vezes; janelas, notificação e pausa não', async () => {
    const { h, box } = caso({ timeScale: 1 / 60 })
    box.msgs = [h.mensagem('m1', { text: 'Tem banco?' })]
    await h.receive(box.msgs[0] as WhatsAppMessage)
    await h.advance(5000)
    const t = instantes(h)
    expect(t[0]).toBe(START + Math.round(RAPIDO_MS / 60))
    // Leitura 1.250 → 21; "digitando…" 2.000 → 33; pausa 1.000 → 17; "digitando…" 2.700 → 45.
    expect(t.slice(1).map((value, i) => value - (t[i] ?? 0))).toEqual([21, 33, 0, 17, 45, 0])
    // A janela da hora não encolhe: aos 59 min a conversa ainda está no limite de 1.
    h.setNow(START + 59 * MINUTE)
    expect(h.scheduler()?.limitReason(ANA, 1, { maxPerHour: 30, maxPerDay: 80 })).toBe('conversa-hora')
    h.setNow(START + 60 * MINUTE + 1000)
    expect(h.scheduler()?.limitReason(ANA, 1, { maxPerHour: 30, maxPerDay: 80 })).toBeNull()
    // A pausa de "Pausar quando eu responder" continua em minutos inteiros.
    await h.receive(h.mensagem('eu-1', { fromMe: true, text: 'Eu sigo daqui' }))
    expect(h.paused).toEqual([{ chatId: ANA, iso: new Date(h.now() + 60 * MINUTE).toISOString() }])

    // O intervalo de 60 min da notificação também não encolhe.
    const n = harness({ timeScale: 1 / 60, bindings: [atendimentoDe(MARINA)], history: enviosDeHoje(80) })
    await n.receive(n.mensagem('m1', { chatId: MARINA }), 'Marina Alves')
    n.setNow(START + 59 * MINUTE)
    await n.receive(n.mensagem('m2', { chatId: MARINA }), 'Marina Alves')
    expect(n.notices).toHaveLength(1)
    n.setNow(START + 60 * MINUTE)
    await n.receive(n.mensagem('m3', { chatId: MARINA }), 'Marina Alves')
    expect(n.notices).toHaveLength(2)
  })

  /** Devolução 1: a primeira parte fica presa no envio até `release`; as outras saem na hora. */
  function presoNaPrimeira(options: Options = {}, binding: Partial<AtendimentoBinding> = {}) {
    const box: { msgs: WhatsAppMessage[]; release: () => void; enviados: string[]; count: number } = { msgs: [], release: () => undefined, enviados: [], count: 0 }
    let n = 0
    const h = harness({
      timeScale: 1,
      ritmo: { markRead: false, split: true },
      bindings: [atendimentoDe(ANA, { ritmo: 'proprio', delayMinSeconds: 5, delayMaxSeconds: 5, typing: false, ...binding })],
      outcome: () => ({ acao: 'responder', texto: ++n === 1 ? 'A.\n\nB.\n\nC.' : 'X.' }),
      agentSend: async (_proof, _chatId, text) => {
        const call = ++box.count
        if (call === 1) await new Promise<void>((done) => (box.release = done))
        box.enviados.push(text)
        return { ok: true, id: `env-${call}` }
      },
      ...options,
    })
    return { h, box }
  }

  it('devolução 1: a resposta nova que começa com a parte 1 da anterior saindo corta as partes seguintes dela', async () => {
    const { h, box } = presoNaPrimeira()
    await h.receive(h.mensagem('m1'))
    // Vence em 5 s e digita a parte 1 por 2 s; a pessoa escreve antes da parte 1 (m2 vence em 11 s).
    await h.advance(6000)
    await h.receive(h.mensagem('m2'))
    await h.advance(1000)
    expect(box.count).toBe(1)
    // 12 s: m2 venceu com a parte 1 ainda saindo.
    await h.advance(5000)
    box.release()
    await h.advance(60_000)
    expect(box.enviados).toEqual(['A.', 'X.'])
    expect(h.actions()).toContain('cancelled')
  })

  it('devolução 1: a pessoa escrevendo com a parte 1 saindo deixa a parte ir e corta as seguintes, com o motivo', async () => {
    const { h, box } = presoNaPrimeira()
    await h.receive(h.mensagem('m1'))
    await h.advance(7000)
    expect(box.count).toBe(1)
    await h.receive(h.mensagem('m2'))
    box.release()
    // Antes de m2 vencer: só a parte 1 saiu e o resto foi cortado.
    await h.advance(4000)
    expect(box.enviados).toEqual(['A.'])
    expect(h.history.find((entry) => entry.action === 'cancelled')).toMatchObject({ reason: 'a pessoa escreveu no meio; o resto da resposta não saiu' })
    expect((await h.service.runtime())[ANA]?.dueAt).not.toBeNull()
    await h.advance(60_000)
    expect(box.enviados).toEqual(['A.', 'X.'])
  })

  it('devolução 1: mensagem minha com a parte 1 saindo corta as seguintes mesmo com a pausa em 0, sem "digitando…" depois', async () => {
    const { h, box } = presoNaPrimeira({}, { typing: true, pauseOnMyReplyMinutes: 0 })
    await h.receive(h.mensagem('m1'))
    await h.advance(7000)
    expect(box.count).toBe(1)
    await h.receive(h.mensagem('eu-1', { fromMe: true, text: 'Deixa comigo' }))
    const depois = h.calls.length
    box.release()
    await h.advance(60_000)
    expect(box.enviados).toEqual(['A.'])
    expect(h.calls.slice(depois)).toEqual([])
    expect(h.paused).toEqual([])
    expect(h.actions()).toEqual(['sent', 'cancelled'])
  })

  it('CA17: depois do "Retomar agora", a mensagem seguinte é agendada com o atraso do ritmo que vale', async () => {
    const casos: [Partial<AtendimentoBinding>, number][] = [
      [{ ritmo: 'padrao' }, RAPIDO_MS],
      [{ ritmo: 'proprio', delayMinSeconds: 7, delayMaxSeconds: 7 }, 7000],
    ]
    for (const [binding, esperado] of casos) {
      const h = harness({ timeScale: 1, ritmo: { preset: 'rapido' }, bindings: [atendimentoDe(ANA, binding)] })
      await h.receive(h.mensagem('eu-1', { fromMe: true }))
      expect(primeiro(h.state).pausedUntil).not.toBeNull()
      expect((await h.service.resume({ chatId: ANA })).ok).toBe(true)
      expect(primeiro(h.state).pausedUntil).toBeNull()
      expect(h.actions()).toEqual(['paused', 'resumed'])
      await h.receive(h.mensagem('m1'))
      expect((h.scheduler()?.pending(ANA)?.dueAt ?? 0) - h.now()).toBe(esperado)
    }
  })
})

describe('a marca do agente em cada mensagem curta (contrato 220)', () => {
  const DUAS = 'Temos sim.\n\nEntrega em 5 dias.'
  const TRES = 'Temos sim.\n\nEntrega em 5 dias.\n\nO frete é grátis.'
  /** Até o primeiro envio no Rápido com o sorteio 0: 20 s de atraso, 1,25 s de leitura e 2 s de "digitando…". */
  const ATE_PRIMEIRA = 20_000 + 1250 + 2000

  function caso(options: Options = {}, binding: Partial<AtendimentoBinding> = {}) {
    const box: { msgs: WhatsAppMessage[] } = { msgs: [] }
    const h = harness({ timeScale: 1, ritmo: { preset: 'rapido' }, outcome: { acao: 'responder', texto: DUAS }, messages: () => box.msgs, ...options, bindings: [atendimentoDe(ANA, { typing: true, ritmo: 'padrao', ...binding })] })
    box.msgs = [h.mensagem('m1', { text: 'Tem banco?' })]
    return { h, box }
  }
  const linhas = (h: ReturnType<typeof harness>, action: AtendimentoLogEntry['action']): AtendimentoLogEntry[] => h.history.filter((entry) => entry.action === action)

  it('CA1: resposta em 2 partes: uma sent com o id da 1ª e uma sent-part com o id da 2ª, mesmo agente e conversa', async () => {
    const { h, box } = caso()
    await h.receive(box.msgs[0] as WhatsAppMessage)
    await h.advance(MINUTE)
    expect(h.sent.map((item) => item.text)).toEqual(['Temos sim.', 'Entrega em 5 dias.'])
    expect(linhas(h, 'sent')).toEqual([{ at: expect.any(String) as string, chatId: ANA, agentId: 'ag-1', action: 'sent', messageId: 'env-1' }])
    expect(linhas(h, 'sent-part')).toEqual([{ at: expect.any(String) as string, chatId: ANA, agentId: 'ag-1', action: 'sent-part', messageId: 'env-2' }])
    // A linha de cada parte vem depois do envio dela.
    expect(Date.parse(linhas(h, 'sent-part')[0]?.at ?? '')).toBe(h.sent[1]?.at)
  })

  it('CA2: resposta em 3 partes: uma sent e duas sent-part; conta uma vez no limite e em "respostas hoje"', async () => {
    const { h, box } = caso({ outcome: { acao: 'responder', texto: TRES } })
    await h.receive(box.msgs[0] as WhatsAppMessage)
    await h.advance(MINUTE)
    expect(h.sent).toHaveLength(3)
    expect(h.actions()).toEqual(['sent', 'sent-part', 'sent-part'])
    expect(h.history.map((entry) => entry.messageId)).toEqual(['env-1', 'env-2', 'env-3'])
    expect(h.recorded).toEqual([ANA])
    const limites = { maxPerHour: 30, maxPerDay: 80 }
    expect(h.scheduler()?.limitReason(ANA, 2, limites)).toBeNull()
    expect(h.scheduler()?.limitReason(ANA, 1, limites)).toBe('conversa-hora')
    // "N respostas hoje" (`repliesToday`, do renderer) sobre este mesmo log: `test/renderer/atendimento-status.test.ts`.
    expect(h.history.filter((entry) => entry.action === 'sent' || entry.action === 'draft-sent')).toHaveLength(1)
  })

  it('CA3: a 2ª parte falhando não grava sent-part; a conversa passa para a pessoa com failed', async () => {
    let n = 0
    const { h, box } = caso({ agentSend: () => Promise.resolve(++n === 1 ? { ok: true as const, id: 'env-1' } : { ok: false as const, error: 'failed' as const }) })
    await h.receive(box.msgs[0] as WhatsAppMessage)
    await h.advance(MINUTE)
    expect(n).toBe(2)
    expect(h.actions()).toEqual(['sent', 'failed'])
    expect(h.history.at(-1)).toMatchObject({ action: 'failed', reason: 'o envio pelo WhatsApp falhou' })
    expect(linhas(h, 'sent-part')).toEqual([])
  })

  it('CA4: corte entre a 1ª e a 2ª parte, pelo contato ou pelo dono, não grava sent-part das partes que não saíram', async () => {
    let n = 0
    const pessoa = caso({ outcome: () => ({ acao: 'responder', texto: ++n === 1 ? TRES : 'Chega na sexta.' }) })
    await pessoa.h.receive(pessoa.box.msgs[0] as WhatsAppMessage)
    await pessoa.h.advance(ATE_PRIMEIRA)
    expect(pessoa.h.sent.map((item) => item.text)).toEqual(['Temos sim.'])
    const m2 = pessoa.h.mensagem('m2', { text: 'E a cor?' })
    pessoa.box.msgs = [...pessoa.box.msgs, m2]
    await pessoa.h.receive(m2)
    await pessoa.h.advance(MINUTE)
    expect(pessoa.h.sent.map((item) => item.text)).toEqual(['Temos sim.', 'Chega na sexta.'])
    expect(pessoa.h.actions()).toEqual(['sent', 'cancelled', 'sent'])

    const dono = caso({ outcome: { acao: 'responder', texto: TRES } })
    await dono.h.receive(dono.box.msgs[0] as WhatsAppMessage)
    await dono.h.advance(ATE_PRIMEIRA)
    await dono.h.receive(dono.h.mensagem('eu-1', { fromMe: true, text: 'Deixa comigo' }))
    await dono.h.advance(MINUTE)
    expect(dono.h.sent.map((item) => item.text)).toEqual(['Temos sim.'])
    expect(dono.h.actions()).toEqual(['sent', 'cancelled', 'paused'])
  })

  it('CA5: resposta de uma mensagem só grava só a sent; o "Enviar" da proposta grava só draft-sent', async () => {
    const uma = caso({ outcome: { acao: 'responder', texto: 'Temos sim, entrega em 5 dias.' } })
    await uma.h.receive(uma.box.msgs[0] as WhatsAppMessage)
    await uma.h.advance(MINUTE)
    expect(uma.h.sent).toHaveLength(1)
    expect(uma.h.actions()).toEqual(['sent'])

    const rascunho = caso({}, { mode: 'draft' })
    await rascunho.h.receive(rascunho.box.msgs[0] as WhatsAppMessage)
    await rascunho.h.advance(MINUTE)
    expect(await rascunho.h.service.draftSend(1, { chatId: ANA, text: DUAS, clickToken: CLICK })).toEqual({ ok: true, id: 'clique-1' })
    expect(rascunho.h.actions()).toEqual(['drafted', 'draft-sent'])
  })

  it('CA8: a semente dos limites ao abrir o app conta só as sent, por hora e por dia', async () => {
    const linha = (action: AtendimentoLogEntry['action'], i: number): AtendimentoLogEntry => ({ at: new Date(START - (i + 1) * 60_000).toISOString(), chatId: ANA, agentId: 'ag-1', action, messageId: `x${i}` })
    const h = harness({ history: [linha('sent', 0), linha('sent-part', 1), linha('sent-part', 2)] })
    await h.advance(0)
    expect(h.scheduler()?.limitReason(ANA, 2, { maxPerHour: 30, maxPerDay: 80 })).toBeNull()
    expect(h.scheduler()?.limitReason(ANA, 1, { maxPerHour: 30, maxPerDay: 80 })).toBe('conversa-hora')
    expect(h.scheduler()?.limitReason(ANA, 30, { maxPerHour: 2, maxPerDay: 80 })).toBeNull()
    expect(h.scheduler()?.limitReason(ANA, 30, { maxPerHour: 30, maxPerDay: 2 })).toBeNull()
    expect(h.scheduler()?.limitReason(ANA, 30, { maxPerHour: 30, maxPerDay: 1 })).toBe('dia')
  })
})

describe('a passagem e os estados da conversa acompanham o vínculo (contrato 221)', () => {
  const GUI = agente({ id: 'ag-2', name: 'Gui' })
  const SILENCIO = { quiet: { enabled: true, start: '09:00', end: '11:00' } } as const

  /** A conversa da Ana passada para a pessoa pelo horário de silêncio (a passagem por limite). */
  async function passadaPorLimite(binding: Partial<AtendimentoBinding> = {}) {
    const h = harness({ ritmo: SILENCIO, bindings: [atendimentoDe(ANA, binding)] })
    h.state.agents.push(structuredClone(GUI))
    await h.receive(h.mensagem('m1'))
    expect(h.history.at(-1)).toMatchObject({ action: 'out-of-hours', motivo: 'silencio', agentId: 'ag-1' })
    expect((await h.service.runtime())[ANA]?.handedOffAt).toBe(new Date(START).toISOString())
    return h
  }

  it('CA1: o agente excluído leva a passagem embora e a tela é avisada', async () => {
    const h = await passadaPorLimite()
    const avisos = h.changed.length
    // O que `deleteAgent` grava: o agente sai e o vínculo dele fica desligado.
    h.state.agents = h.state.agents.filter((agent) => agent.id !== 'ag-1')
    h.state.bindings = h.state.bindings.map((binding) => ({ ...binding, enabled: false, pausedUntil: null }))
    h.service.stateChanged(structuredClone(h.state))
    expect((await h.service.runtime())[ANA]?.handedOffAt).toBeNull()
    expect(h.changed.slice(avisos)).toEqual([ANA])
  })

  it('CA2: o vínculo apagado leva a passagem embora (ligado de novo, a conversa não aparece passada)', async () => {
    const h = await passadaPorLimite()
    h.state.bindings = []
    h.service.stateChanged(structuredClone(h.state))
    expect((await h.service.runtime())[ANA]).toBeUndefined()
    h.state.bindings = [atendimentoDe(ANA)]
    expect((await h.service.runtime())[ANA]?.handedOffAt).toBeNull()
  })

  it('CA3: o vínculo passa para outro agente: passagem, proposta e pendência do anterior saem; a pausa fica', async () => {
    let n = 0
    const outcome = (): ReplyOutcome => (++n === 1 ? { acao: 'passar', motivo: 'pediu desconto' } : { acao: 'responder', texto: 'Proposta da Bia' })
    const h = harness({ bindings: [atendimentoDe(ANA, { mode: 'draft', delayMinSeconds: 120, delayMaxSeconds: 120 })], outcome })
    h.state.agents.push(structuredClone(GUI))
    await h.receive(h.mensagem('m1'))
    await h.advance(2 * MINUTE)
    await h.receive(h.mensagem('m2'))
    await h.advance(2 * MINUTE)
    await h.receive(h.mensagem('m3'))
    const pausa = new Date(h.now() + 30 * MINUTE).toISOString()
    primeiro(h.state).pausedUntil = pausa
    const antes = (await h.service.runtime())[ANA]
    expect(antes?.handedOffAt).not.toBeNull()
    expect(antes?.draft?.agentId).toBe('ag-1')
    expect(antes?.dueAt).not.toBeNull()
    const avisos = h.changed.length
    // O que `saveBinding` grava ao trocar o agente com o vínculo ligado: a pausa fica.
    h.state.bindings = [{ ...primeiro(h.state), agentId: 'ag-2' }]
    h.service.stateChanged(structuredClone(h.state))
    expect((await h.service.runtime())[ANA]).toEqual({ dueAt: null, draft: null, handedOffAt: null })
    expect(h.scheduler()?.pending(ANA)).toBeNull()
    expect(primeiro(h.state).pausedUntil).toBe(pausa)
    expect(h.paused).toEqual([])
    expect(h.changed.slice(avisos)).toEqual([ANA])
    expect(h.history.at(-1)).toMatchObject({ action: 'cancelled', agentId: 'ag-1' })
  })

  it('CA4: salvar o vínculo com o mesmo agente e outro modo mantém a passagem com a mesma hora, sem aviso', async () => {
    const h = await passadaPorLimite()
    const em = (await h.service.runtime())[ANA]?.handedOffAt
    await h.advance(5 * MINUTE)
    const avisos = h.changed.length
    h.state.bindings = [{ ...primeiro(h.state), mode: 'draft' }]
    h.service.stateChanged(structuredClone(h.state))
    expect((await h.service.runtime())[ANA]?.handedOffAt).toBe(em)
    expect(h.changed.length).toBe(avisos)
  })

  it('CA5: o vínculo desligado leva a passagem embora', async () => {
    const h = await passadaPorLimite()
    h.state.bindings = [{ ...primeiro(h.state), enabled: false, pausedUntil: null }]
    h.service.stateChanged(structuredClone(h.state))
    expect((await h.service.runtime())[ANA]?.handedOffAt).toBeNull()
  })

  it('CA7: a resposta de hoje de outro agente não conta como a primeira do dia do agente atual', async () => {
    const respostaDaBia: AtendimentoLogEntry[] = [{ at: new Date(START - MINUTE).toISOString(), chatId: ANA, agentId: 'ag-1', action: 'sent', messageId: 'bia-1' }]
    const gui = harness({ bindings: [atendimentoDe(ANA, { agentId: 'ag-2' })], history: respostaDaBia })
    gui.state.agents.push(structuredClone(GUI))
    await gui.receive(gui.mensagem('m1'))
    await gui.advance(0)
    expect(gui.replies[0]?.agent.id).toBe('ag-2')
    expect(gui.replies[0]?.firstReplyToday).toBe(true)
    // Sem troca de agente, a resposta da Bia continua contando para ela.
    const bia = harness({ history: respostaDaBia })
    await bia.receive(bia.mensagem('m1'))
    await bia.advance(0)
    expect(bia.replies[0]?.firstReplyToday).toBe(false)
  })
})

describe('o serviço avisa o acompanhamento dos atendimentos (contrato 233)', () => {
  const CARLA = '5511955550000@s.whatsapp.net'
  const DANI = '5511966660000@s.whatsapp.net'
  const RESPOSTA = 'Temos sim.\n\nEntrega em 5 dias.'
  const RAPIDO_MS = 20_000
  /** Até o primeiro envio no Rápido: 20 s de atraso, 1,25 s de leitura e 2 s de "digitando…" (como no 204). */
  const ATE_PRIMEIRA = RAPIDO_MS + 1250 + 2000
  const HORA = 60 * MINUTE
  const DIA = 24 * HORA
  const iso = (ms: number): string => new Date(ms).toISOString()
  /** Uma mensagem fora do harness (para o `messages` falso). */
  const msg = (id: string, extra: Partial<WhatsAppMessage> = {}): WhatsAppMessage => ({ id, chatId: ANA, author: 'Ana Souza', fromMe: false, at: START, type: 'text', text: TEXTO_CONTATO, media: null, ...extra })
  const METODOS = ['chegou', 'aguardando', 'respondeu', 'cortou', 'propos', 'propostaEnviada', 'propostaDescartada', 'passou', 'falhou', 'cancelou', 'barrou', 'pulou', 'saiu', 'ligou'] as const satisfies readonly (keyof Acompanhamento)[]

  /** Registro em memória com a interface do contrato 228. */
  const registroEmMemoria = (): Pick<AtendimentosRegistro, 'gravar' | 'obter' | 'abertos'> => {
    const atuais = new Map<string, Atendimento>()
    return {
      gravar: (atendimento) => {
        atuais.set(atendimento.id, atendimento)
        return Promise.resolve(true)
      },
      obter: (id) => Promise.resolve(atuais.get(id) ?? null),
      abertos: (chatId) => Promise.resolve([...atuais.values()].filter((a) => a.chatId === chatId && a.respondidoEm === undefined && a.encerradoEm === undefined)),
    }
  }

  /** O acompanhamento de verdade com um espião na frente: cada aviso (menos `aguardando`) fica em `avisos`, na ordem. */
  function espiao() {
    const avisos: unknown[][] = []
    const real = createAcompanhamento({ registro: registroEmMemoria() })
    const acompanhamento = Object.fromEntries(
      METODOS.map((metodo) => [
        metodo,
        (...args: unknown[]) => {
          if (metodo !== 'aguardando') avisos.push([metodo, ...(structuredClone(args) as unknown[])])
          return (real[metodo] as (...a: unknown[]) => unknown)(...args)
        },
      ]),
    ) as unknown as Acompanhamento
    return { acompanhamento, avisos, de: (metodo: (typeof METODOS)[number]) => avisos.filter((aviso) => aviso[0] === metodo) }
  }

  /** Um acompanhamento em que todo método lança na hora, rejeita ou nunca resolve. */
  const quebrado = (modo: 'lanca' | 'rejeita' | 'nunca'): Acompanhamento =>
    Object.fromEntries(
      METODOS.map((metodo) => [
        metodo,
        () => {
          if (modo === 'lanca') throw new Error(`quebrou em ${metodo}`)
          if (modo === 'rejeita') return Promise.reject(new Error(`rejeitou em ${metodo}`))
          return new Promise<void>(() => undefined)
        },
      ]),
    ) as unknown as Acompanhamento

  /** Uma promessa que o teste resolve quando quiser. */
  function adiada<T>() {
    let solta: (valor: T) => void = () => undefined
    const promessa = new Promise<T>((resolve) => {
      solta = resolve
    })
    return { promessa, solta: (valor: T) => solta(valor) }
  }

  it('CA1: duas mensagens e a resposta automática: chegou 2 vezes, respondeu 1 com o tema e o "esperando" no runtime até a resposta', async () => {
    const e = espiao()
    const h = harness({ acompanhamento: e.acompanhamento, outcome: { acao: 'responder', texto: 'Oi, Ana! Já te respondo.', tema: 'preço do plano' } })
    await h.receive(h.mensagem('m1'))
    await h.receive(h.mensagem('m2'))
    expect((await h.service.runtime())[ANA]?.aguardando).toEqual({ desde: iso(START), mensagens: 2 })
    await h.advance(0)
    expect(h.sent).toHaveLength(1)
    expect(e.de('chegou')).toEqual([
      ['chegou', ANA, 'ag-1', { id: 'm1', at: START }],
      ['chegou', ANA, 'ag-1', { id: 'm2', at: START }],
    ])
    expect(e.de('respondeu')).toEqual([['respondeu', ANA, { tema: 'preço do plano' }]])
    expect((await h.service.runtime())[ANA]).not.toHaveProperty('aguardando')
    // Sem acompanhamento, o campo nem aparece.
    const sem = harness()
    await sem.receive(sem.mensagem('m1'))
    expect((await sem.service.runtime())[ANA]).toEqual({ dueAt: expect.any(String) as string, draft: null, handedOffAt: null })
    expect((await sem.service.runtime())[ANA]).not.toHaveProperty('aguardando')
  })

  it('CA2 (onIncoming agenda): chegou com o agente do vínculo e a hora da mensagem, não a do relógio', async () => {
    const e = espiao()
    const h = harness({ acompanhamento: e.acompanhamento, bindings: [atendimentoDe(ANA, { delayMinSeconds: 120, delayMaxSeconds: 120 })] })
    await h.advance(MINUTE)
    await h.receive(h.mensagem('m1', { at: START + 30_000 }))
    expect(e.avisos).toEqual([['chegou', ANA, 'ag-1', { id: 'm1', at: START + 30_000 }]])
  })

  it('CA2 (recusa disabled): pulou com motivo desligado', async () => {
    const e = espiao()
    const h = harness({ acompanhamento: e.acompanhamento, bindings: [atendimentoDe(ANA, { enabled: false })] })
    await h.receive(h.mensagem('m1'))
    expect(e.avisos).toEqual([['pulou', ANA, 'ag-1', { id: 'm1', at: START }, { motivo: 'desligado' }]])
  })

  it('CA2 (recusa paused-all): pulou com motivo pausa-geral', async () => {
    const e = espiao()
    const h = harness({ acompanhamento: e.acompanhamento })
    h.state.pausedAll = true
    await h.receive(h.mensagem('m1'))
    expect(e.avisos).toEqual([['pulou', ANA, 'ag-1', { id: 'm1', at: START }, { motivo: 'pausa-geral' }]])
  })

  it('CA2 (recusa paused): pulou com motivo pausada e ate igual ao pausedUntil do vínculo', async () => {
    const e = espiao()
    const ate = iso(START + 30 * MINUTE)
    const h = harness({ acompanhamento: e.acompanhamento, bindings: [atendimentoDe(ANA, { pausedUntil: ate })] })
    await h.receive(h.mensagem('m1'))
    expect(e.avisos).toEqual([['pulou', ANA, 'ag-1', { id: 'm1', at: START }, { motivo: 'pausada', ate }]])
  })

  it('CA2 (recusa out-of-hours): pulou com motivo fora-do-horario, sem limite', async () => {
    const e = espiao()
    const h = harness({ acompanhamento: e.acompanhamento, bindings: [atendimentoDe(ANA, { hours: { days: [0, 1, 2, 3, 4, 5, 6], start: '14:00', end: '18:00' } })] })
    await h.receive(h.mensagem('m1'))
    expect(e.avisos).toEqual([['pulou', ANA, 'ag-1', { id: 'm1', at: START }, { motivo: 'fora-do-horario' }]])
  })

  it('CA2 (recusa rate-limited): pulou com motivo limite e o limite que barrou', async () => {
    const e = espiao()
    const history: AtendimentoLogEntry[] = [{ at: iso(START - MINUTE), chatId: ANA, agentId: 'ag-1', action: 'sent', messageId: 'antes' }]
    const h = harness({ acompanhamento: e.acompanhamento, history, bindings: [atendimentoDe(ANA, { maxPerHour: 1 })] })
    await h.receive(h.mensagem('m1'))
    expect(h.history.at(-1)).toMatchObject({ action: 'rate-limited', motivo: 'conversa-hora' })
    expect(e.avisos).toEqual([['pulou', ANA, 'ag-1', { id: 'm1', at: START }, { motivo: 'limite', limite: 'conversa-hora' }]])
  })

  it('CA2 (silêncio antes de agendar): pulou com fora-do-horario e limite silencio', async () => {
    const e = espiao()
    const h = harness({ acompanhamento: e.acompanhamento, ritmo: { quiet: { enabled: true, start: '09:00', end: '11:00' } } })
    await h.receive(h.mensagem('m1'))
    expect(h.history.at(-1)).toMatchObject({ action: 'out-of-hours', motivo: 'silencio' })
    expect(e.avisos).toEqual([['pulou', ANA, 'ag-1', { id: 'm1', at: START }, { motivo: 'fora-do-horario', limite: 'silencio' }]])
  })

  it('CA2 (mensagem barrada pela idade): pulou com motivo antiga (detalhes no CA4)', async () => {
    const e = espiao()
    const h = harness({ acompanhamento: e.acompanhamento, bindings: [atendimentoDe(ANA, { ligadoEm: iso(START - 2 * HORA) })] })
    await h.receive(h.mensagem('m1', { at: START - HORA }))
    expect(e.avisos).toEqual([['pulou', ANA, 'ag-1', { id: 'm1', at: START - HORA }, { motivo: 'antiga' }]])
  })

  it('CA2 (respond cancela antes da 1ª parte): current nulo, latest nulo e last nulo ou fora de auto avisam cancelou', async () => {
    // `current` nulo: desligado antes do vencimento (sem `stateChanged`).
    const a = espiao()
    const h1 = harness({ acompanhamento: a.acompanhamento })
    await h1.receive(h1.mensagem('m1'))
    primeiro(h1.state).enabled = false
    await h1.advance(0)
    expect(h1.actions()).toEqual(['cancelled'])
    expect(a.avisos).toEqual([['chegou', ANA, 'ag-1', { id: 'm1', at: START }], ['cancelou', ANA]])
    // `latest` nulo: desligado enquanto o motor pensava.
    const b = espiao()
    const box: { state?: AtendimentoState } = {}
    const h2 = harness({
      acompanhamento: b.acompanhamento,
      outcome: () => {
        if (box.state) primeiro(box.state).enabled = false
        return { acao: 'responder', texto: 'Oi' }
      },
    })
    box.state = h2.state
    await h2.receive(h2.mensagem('m1'))
    await h2.advance(0)
    expect(h2.actions()).toEqual(['cancelled'])
    expect(b.de('cancelou')).toEqual([['cancelou', ANA]])
    // `last` fora de auto: trocado para rascunho durante o "digitando…".
    const c = espiao()
    const h3 = harness({ ...NO_TEMPO, acompanhamento: c.acompanhamento, bindings: [atendimentoDe(ANA, { typing: true, ritmo: 'proprio' })] })
    await h3.receive(h3.mensagem('m1'))
    await h3.advance(PISO_MS)
    primeiro(h3.state).mode = 'draft'
    await h3.advance(12_000)
    expect(h3.actions()).toEqual(['cancelled'])
    expect(c.de('cancelou')).toEqual([['cancelou', ANA]])
  })

  it('CA2 (respond handOff handed-off): passou com o motivo e o tema só quando veio do modelo', async () => {
    const com = espiao()
    const h1 = harness({ acompanhamento: com.acompanhamento, outcome: { acao: 'passar', motivo: 'pediu desconto', tema: 'desconto' } })
    await h1.receive(h1.mensagem('m1'))
    await h1.advance(0)
    expect(com.de('passou')).toEqual([['passou', ANA, { detalhe: 'pediu desconto', tema: 'desconto' }]])
    // Passagem do próprio serviço (mídia sem a função ligada não chega aqui; aqui, a mídia que não dá para preparar).
    const sem = espiao()
    const h2 = harness({
      acompanhamento: sem.acompanhamento,
      bindings: [atendimentoDe(ANA, { media: true })],
      mediaEnabled: true,
      messages: () => [msg('v1', { type: 'video', text: '' })],
    })
    await h2.receive(h2.mensagem('v1', { type: 'video', text: '' }))
    await h2.advance(0)
    expect(h2.actions()).toEqual(['handed-off'])
    expect(sem.de('passou')).toEqual([['passou', ANA, { detalhe: h2.history[0]?.reason }]])
  })

  it('CA2 (respond handOff failed e "conversa sem envio do agente"): falhou com o detalhe', async () => {
    const motor = espiao()
    const h1 = harness({ acompanhamento: motor.acompanhamento, outcome: { acao: 'falhou', motivo: 'o Claude não respondeu a tempo' } })
    await h1.receive(h1.mensagem('m1'))
    await h1.advance(0)
    expect(motor.de('falhou')).toEqual([['falhou', ANA, { detalhe: 'o Claude não respondeu a tempo' }]])
    // A leitura da conversa falhando.
    const leitura = espiao()
    const h2 = harness({
      acompanhamento: leitura.acompanhamento,
      messages: () => {
        throw new Error('sem conversa')
      },
    })
    await h2.receive(h2.mensagem('m1'))
    await h2.advance(0)
    expect(leitura.de('falhou')).toEqual([['falhou', ANA, { detalhe: 'não deu para ler a conversa' }]])
    // O envio da 1ª parte falhando.
    const envio = espiao()
    const h3 = harness({ acompanhamento: envio.acompanhamento, agentSend: () => Promise.resolve({ ok: false, error: 'failed' }) })
    await h3.receive(h3.mensagem('m1'))
    await h3.advance(0)
    expect(envio.de('falhou')).toEqual([['falhou', ANA, { detalhe: 'o envio pelo WhatsApp falhou' }]])
    // O "respondeu" só é avisado depois de o envio dar certo.
    expect(envio.de('respondeu')).toEqual([])
    // Sem a prova do agente: a linha `failed` sem notificação.
    const SEM_ENVIO = 'conversa-sem-arroba'
    const prova = espiao()
    const h4 = harness({ acompanhamento: prova.acompanhamento, bindings: [atendimentoDe(SEM_ENVIO)] })
    await h4.receive(h4.mensagem('m1', { chatId: SEM_ENVIO }))
    await h4.advance(0)
    expect(h4.history.map((entry) => [entry.action, entry.reason])).toEqual([['failed', 'conversa sem envio do agente']])
    expect(h4.notices).toEqual([])
    expect(prova.de('falhou')).toEqual([['falhou', SEM_ENVIO, { detalhe: 'conversa sem envio do agente' }]])
  })

  it('CA2 (respond draft): propos com o tema', async () => {
    const e = espiao()
    const h = harness({ acompanhamento: e.acompanhamento, bindings: [atendimentoDe(ANA, { mode: 'draft' })], outcome: { acao: 'responder', texto: 'Proposta', tema: 'orçamento' } })
    await h.receive(h.mensagem('m1'))
    await h.advance(0)
    expect(h.actions()).toEqual(['drafted'])
    expect(e.de('propos')).toEqual([['propos', ANA, { tema: 'orçamento' }]])
  })

  it('CA2 (respond barrier antes da 1ª parte): barrou com o mesmo mapeamento (silêncio e limite)', async () => {
    const silencio = espiao()
    const h1 = harness({ acompanhamento: silencio.acompanhamento })
    await h1.receive(h1.mensagem('m1'))
    h1.ritmo.quiet = { enabled: true, start: '09:00', end: '11:00' }
    await h1.advance(0)
    expect(h1.history.at(-1)).toMatchObject({ action: 'out-of-hours', motivo: 'silencio' })
    expect(silencio.de('barrou')).toEqual([['barrou', ANA, { motivo: 'fora-do-horario', limite: 'silencio' }]])
    const limite = espiao()
    const h2 = harness({ acompanhamento: limite.acompanhamento, bindings: [atendimentoDe(ANA, { maxPerHour: 1 })] })
    await h2.receive(h2.mensagem('m1'))
    h2.scheduler()?.recordSent(ANA)
    await h2.advance(0)
    expect(h2.history.at(-1)).toMatchObject({ action: 'rate-limited', motivo: 'conversa-hora' })
    expect(limite.de('barrou')).toEqual([['barrou', ANA, { motivo: 'limite', limite: 'conversa-hora' }]])
  })

  it('CA2 (respond 1ª parte enviada): respondeu uma vez só, mesmo com duas partes (sent-part não avisa)', async () => {
    const e = espiao()
    const h = harness({ acompanhamento: e.acompanhamento, ritmo: { split: true }, outcome: { acao: 'responder', texto: RESPOSTA } })
    await h.receive(h.mensagem('m1'))
    await h.advance(MINUTE)
    expect(h.actions()).toEqual(['sent', 'sent-part'])
    expect(e.avisos).toEqual([
      ['chegou', ANA, 'ag-1', { id: 'm1', at: START }],
      ['respondeu', ANA, {}],
    ])
  })

  it('CA2 (laço das partes cortado): cortou pelo contato e pelo dono, com uma parte saindo ou entre as partes', async () => {
    // Com a 1ª parte saindo: a pessoa escreve; a parte sai e o resto não.
    const sair = async (quem: 'contato' | 'dono') => {
      const e = espiao()
      const envio = adiada<WhatsAppSendResult>()
      let n = 0
      const h = harness({
        acompanhamento: e.acompanhamento,
        ritmo: { split: true },
        outcome: { acao: 'responder', texto: RESPOSTA },
        agentSend: () => (++n === 1 ? envio.promessa : Promise.resolve({ ok: true, id: `env-${n}` })),
      })
      await h.receive(h.mensagem('m1'))
      await h.advance(0)
      expect(n).toBe(1)
      if (quem === 'contato') await h.receive(h.mensagem('m2', { text: 'E a cor?' }))
      else await h.receive(h.mensagem('eu-1', { fromMe: true, text: 'Deixa comigo' }))
      envio.solta({ ok: true, id: 'env-1' })
      await h.advance(0)
      const respondeu = e.avisos.findIndex((aviso) => aviso[0] === 'respondeu')
      const cortou = e.avisos.findIndex((aviso) => aviso[0] === 'cortou')
      expect(e.de('cortou')).toEqual([['cortou', ANA, quem]])
      expect(respondeu).toBeGreaterThanOrEqual(0)
      expect(cortou).toBeGreaterThan(respondeu)
    }
    await sair('contato')
    await sair('dono')

    // Entre as partes: a pessoa escreve (`cutByContact`) ou eu respondo (o cancelamento da execução).
    const entre = async (quem: 'contato' | 'dono') => {
      const e = espiao()
      const box: { msgs: WhatsAppMessage[] } = { msgs: [] }
      const h = harness({ acompanhamento: e.acompanhamento, timeScale: 1, ritmo: { preset: 'rapido' }, outcome: { acao: 'responder', texto: RESPOSTA }, messages: () => box.msgs, bindings: [atendimentoDe(ANA, { typing: true, ritmo: 'padrao' })] })
      box.msgs = [h.mensagem('m1', { text: 'Tem banco?' })]
      await h.receive(box.msgs[0] as WhatsAppMessage)
      await h.advance(ATE_PRIMEIRA)
      expect(h.sent.map((item) => item.text)).toEqual(['Temos sim.'])
      if (quem === 'contato') await h.receive(h.mensagem('m2', { text: 'E a cor?' }))
      else await h.receive(h.mensagem('eu-1', { fromMe: true, text: 'Deixa comigo' }))
      expect(e.de('cortou')).toEqual([['cortou', ANA, quem]])
    }
    await entre('contato')
    await entre('dono')
  })

  it('CA2 (onMine cancela pendência): cancelou pelo dono e depois saiu com a hora da mensagem', async () => {
    const e = espiao()
    const h = harness({ acompanhamento: e.acompanhamento, bindings: [atendimentoDe(ANA, { delayMinSeconds: 120, delayMaxSeconds: 120 })] })
    await h.receive(h.mensagem('m1'))
    await h.receive(h.mensagem('eu-1', { fromMe: true, at: START + 1000 }))
    expect(h.actions()).toEqual(['cancelled', 'paused'])
    expect(e.avisos).toEqual([['chegou', ANA, 'ag-1', { id: 'm1', at: START }], ['cancelou', ANA, 'dono'], ['saiu', ANA, START + 1000]])
  })

  it('contrato 240 (devolução 1): o eco do cartão do Assistente avisa como mensagem minha (cancelou e saiu), sem pausar', async () => {
    const e = espiao()
    const h = harness({ acompanhamento: e.acompanhamento, bindings: [atendimentoDe(ANA, { delayMinSeconds: 120, delayMaxSeconds: 120 })] })
    await h.receive(h.mensagem('m1'))
    expect(await h.service.assistantSend(1, { chatId: ANA, text: 'Respondi eu', clickToken: CLICK })).toEqual({ ok: true, id: 'clique-1' })
    await h.receive(h.mensagem('clique-1', { fromMe: true, text: 'Respondi eu', at: START + 1000 }))
    expect(h.actions()).toEqual(['cancelled'])
    expect(e.avisos).toEqual([['chegou', ANA, 'ag-1', { id: 'm1', at: START }], ['cancelou', ANA, 'dono'], ['saiu', ANA, START + 1000]])
  })

  it('CA2 (onMine sempre): saiu também sem pendência e para a minha barrada pela idade; eco e grupo, nada', async () => {
    const e = espiao()
    const h = harness({ acompanhamento: e.acompanhamento, bindings: [atendimentoDe(ANA, { pauseOnMyReplyMinutes: 0 }), atendimentoDe(GRUPO)] })
    await flush()
    await h.receive(h.mensagem('eu-1', { fromMe: true }))
    await h.receive(h.mensagem('eu-velha', { fromMe: true, at: START - 10 * MINUTE }))
    await h.receive(h.mensagem('eu-grupo', { fromMe: true, chatId: GRUPO }), 'Grupo')
    await h.receive(h.mensagem('eu-grupo-velha', { fromMe: true, chatId: GRUPO, at: START - 10 * MINUTE }), 'Grupo')
    // O eco do envio do agente não é mensagem minha.
    await h.receive(h.mensagem('m1'))
    await h.advance(0)
    await h.receive(h.mensagem('env-1', { fromMe: true, text: 'Oi, Ana! Já te respondo.' }))
    expect(e.de('saiu')).toEqual([
      ['saiu', ANA, START],
      ['saiu', ANA, START - 10 * MINUTE],
    ])
    expect(h.sent).toHaveLength(1)
  })

  it('CA2 (stateChanged cancela pendência): cancelou sem lado, para vínculo desligado e "Pausar todos"', async () => {
    const desligado = espiao()
    const h1 = harness({ acompanhamento: desligado.acompanhamento, bindings: [atendimentoDe(ANA, { delayMinSeconds: 120, delayMaxSeconds: 120 })] })
    await h1.receive(h1.mensagem('m1'))
    h1.state.bindings = [{ ...primeiro(h1.state), enabled: false }]
    h1.service.stateChanged(structuredClone(h1.state))
    expect(h1.actions()).toEqual(['cancelled'])
    expect(desligado.de('cancelou')).toEqual([['cancelou', ANA]])
    const todos = espiao()
    const h2 = harness({ acompanhamento: todos.acompanhamento, bindings: [atendimentoDe(ANA, { delayMinSeconds: 120, delayMaxSeconds: 120 })] })
    await h2.receive(h2.mensagem('m1'))
    h2.state.pausedAll = true
    h2.service.stateChanged(structuredClone(h2.state))
    expect(h2.actions()).toEqual(['cancelled'])
    expect(todos.de('cancelou')).toEqual([['cancelou', ANA]])
  })

  it('CA2 (draftSend e draftDiscard): propostaEnviada e propostaDescartada; recusado, nada', async () => {
    const e = espiao()
    const h = harness({ acompanhamento: e.acompanhamento, bindings: [atendimentoDe(ANA, { mode: 'draft' })] })
    await h.receive(h.mensagem('m1'))
    await h.advance(0)
    expect(await h.service.draftSend(7, { chatId: ANA, text: 'Editado', clickToken: '99999999-2222-4333-8444-555555555555' })).toEqual({ ok: false, error: 'click' })
    expect(e.de('propostaEnviada')).toEqual([])
    expect(await h.service.draftSend(7, { chatId: ANA, text: 'Editado', clickToken: CLICK })).toMatchObject({ ok: true })
    expect(e.de('propostaEnviada')).toEqual([['propostaEnviada', ANA]])
    await h.receive(h.mensagem('m2'))
    await h.advance(0)
    expect(await h.service.draftDiscard({ chatId: ANA })).toEqual({ ok: true })
    expect(e.de('propostaDescartada')).toEqual([['propostaDescartada', ANA]])
  })

  it('CA2 (stateChanged liga o vínculo): ligou com as últimas mensagens (detalhes no CA5)', async () => {
    const e = espiao()
    const h = harness({ acompanhamento: e.acompanhamento, bindings: [atendimentoDe(ANA, { enabled: false })], messages: () => [msg('m0', { at: START - HORA })] })
    await flush()
    h.state.bindings = [{ ...primeiro(h.state), enabled: true, ligadoEm: iso(START) }]
    h.service.stateChanged(structuredClone(h.state))
    await flush()
    expect(e.de('ligou')).toEqual([['ligou', ANA, 'ag-1', [{ id: 'm0', at: START - HORA, fromMe: false }]]])
  })

  it('CA2 (não avisar): execução parada, preparo substituído, falha depois da 1ª parte, grupo e conversa sem vínculo', async () => {
    // Execução parada sem linha (o app saiu com o motor pensando).
    const parado = espiao()
    const motor = adiada<ReplyOutcome>()
    const h1 = harness({ acompanhamento: parado.acompanhamento, outcome: () => motor.promessa })
    await h1.receive(h1.mensagem('m1'))
    await h1.advance(0)
    h1.service.dispose()
    motor.solta({ acao: 'responder', texto: 'Oi' })
    await flush()
    expect(parado.avisos).toEqual([['chegou', ANA, 'ag-1', { id: 'm1', at: START }]])
    // Preparo substituído por outro: as mensagens seguem na mesma sequência e só a nova resposta avisa.
    const substituido = espiao()
    const primeiroMotor = adiada<ReplyOutcome>()
    let n = 0
    const h2 = harness({ acompanhamento: substituido.acompanhamento, outcome: () => (++n === 1 ? primeiroMotor.promessa : { acao: 'responder', texto: 'Oi' }) })
    await h2.receive(h2.mensagem('m1'))
    await h2.advance(0)
    await h2.receive(h2.mensagem('m2'))
    await h2.advance(0)
    primeiroMotor.solta({ acao: 'responder', texto: 'velha' })
    await h2.advance(0)
    expect(h2.sent.map((item) => item.text)).toEqual(['Oi'])
    expect(substituido.avisos).toEqual([
      ['chegou', ANA, 'ag-1', { id: 'm1', at: START }],
      ['chegou', ANA, 'ag-1', { id: 'm2', at: START }],
      ['respondeu', ANA, {}],
    ])
    // A 2ª parte falhando: a passagem continua, sem aviso.
    const depois = espiao()
    let envios = 0
    const h3 = harness({ acompanhamento: depois.acompanhamento, ritmo: { split: true }, outcome: { acao: 'responder', texto: RESPOSTA }, agentSend: () => Promise.resolve(++envios === 1 ? { ok: true, id: 'env-1' } : { ok: false, error: 'failed' }) })
    await h3.receive(h3.mensagem('m1'))
    await h3.advance(MINUTE)
    expect(h3.actions()).toEqual(['sent', 'failed'])
    expect(h3.notices).toHaveLength(1)
    expect(depois.avisos.map((aviso) => aviso[0])).toEqual(['chegou', 'respondeu'])
    // Grupo e conversa sem vínculo.
    const fora = espiao()
    const h4 = harness({ acompanhamento: fora.acompanhamento, bindings: [atendimentoDe(GRUPO)] })
    await h4.receive(h4.mensagem('g1', { chatId: GRUPO }), 'Grupo')
    await h4.receive(h4.mensagem('b1', { chatId: BETO }), 'Beto')
    await h4.receive(h4.mensagem('b2', { chatId: BETO, fromMe: true }), 'Beto')
    await h4.receive(h4.mensagem('b3', { chatId: BETO, at: START - HORA }), 'Beto')
    await h4.advance(MINUTE)
    expect(fora.avisos).toEqual([])
  })

  it('CA3: a pausa posta pela minha resposta dá dono-respondeu; a posta por outro caminho, pausada; "Retomar agora" não prende o motivo', async () => {
    const e = espiao()
    const h = harness({ acompanhamento: e.acompanhamento, bindings: [atendimentoDe(ANA, { pauseOnMyReplyMinutes: 60 })] })
    await h.receive(h.mensagem('eu-1', { fromMe: true }))
    await h.advance(5 * MINUTE)
    await h.receive(h.mensagem('m1'))
    const ate = primeiro(h.state).pausedUntil
    expect(ate).toBe(iso(START + 60 * MINUTE))
    expect(e.de('pulou')).toEqual([['pulou', ANA, 'ag-1', { id: 'm1', at: START + 5 * MINUTE }, { motivo: 'dono-respondeu', ate }]])
    // "Retomar agora" e uma pausa nova por outro caminho (o `setPausedUntil` direto).
    expect(await h.service.resume({ chatId: ANA })).toMatchObject({ ok: true })
    const outra = iso(h.now() + 30 * MINUTE)
    primeiro(h.state).pausedUntil = outra
    await h.receive(h.mensagem('m2'))
    expect(e.de('pulou').at(-1)).toEqual(['pulou', ANA, 'ag-1', { id: 'm2', at: h.now() }, { motivo: 'pausada', ate: outra }])
    // A pausa posta direto, sem resposta minha neste processo.
    const direto = espiao()
    const d = harness({ acompanhamento: direto.acompanhamento, bindings: [atendimentoDe(ANA, { pausedUntil: iso(START + 60 * MINUTE) })] })
    await d.receive(d.mensagem('m1'))
    expect(direto.de('pulou')).toEqual([['pulou', ANA, 'ag-1', { id: 'm1', at: START }, { motivo: 'pausada', ate: iso(START + 60 * MINUTE) }]])
  })

  it('CA4: a mensagem antiga, depois de ligar e com até 7 dias, vira pulou antiga e nada mais; antes de ligar, sem ligadoEm, velha demais ou em grupo, nenhum aviso', async () => {
    const T0 = START - 2 * HORA
    const e = espiao()
    const h = harness({ acompanhamento: e.acompanhamento, bindings: [atendimentoDe(ANA, { ligadoEm: iso(T0) })] })
    await h.receive(h.mensagem('m1', { at: T0 + HORA }))
    await h.advance(MINUTE)
    expect(h.incoming).toEqual([])
    expect(h.sent).toEqual([])
    expect(h.history).toEqual([])
    expect(h.replies).toEqual([])
    expect(e.avisos).toEqual([['pulou', ANA, 'ag-1', { id: 'm1', at: T0 + HORA }, { motivo: 'antiga' }]])
    // Depois do início, mas mais velha que 5 minutos: também antiga.
    await h.advance(10 * MINUTE)
    await h.receive(h.mensagem('m2', { at: START + 30_000 }))
    expect(e.avisos.at(-1)).toEqual(['pulou', ANA, 'ag-1', { id: 'm2', at: START + 30_000 }, { motivo: 'antiga' }])
    expect(h.incoming).toEqual([])

    const nenhum = async (binding: AtendimentoBinding, at: number) => {
      const s = espiao()
      const x = harness({ acompanhamento: s.acompanhamento, bindings: [binding] })
      await x.receive(x.mensagem('m1', { chatId: binding.chatId, at }), binding.chatId === GRUPO ? 'Grupo' : 'Ana Souza')
      await x.advance(MINUTE)
      expect(s.avisos).toEqual([])
      expect(x.history).toEqual([])
    }
    await nenhum(atendimentoDe(ANA, { ligadoEm: iso(T0) }), T0 - MINUTE)
    await nenhum(atendimentoDe(ANA), T0 + HORA)
    await nenhum(atendimentoDe(ANA, { ligadoEm: iso(START - 10 * DIA) }), START - 8 * DIA)
    await nenhum(atendimentoDe(GRUPO, { ligadoEm: iso(T0) }), T0 + HORA)
  })

  it('CA5: ligar o vínculo com o serviço de pé chama ligou uma vez com id, hora e quem mandou; o 1º estado visto, a troca de agente e a falha de leitura, não', async () => {
    const e = espiao()
    let quebra = false
    const h = harness({
      acompanhamento: e.acompanhamento,
      bindings: [atendimentoDe(ANA, { ligadoEm: iso(START - HORA) }), atendimentoDe(BETO, { enabled: false })],
      messages: (chatId) => {
        if (quebra) throw new Error('sem conversa')
        return [msg('m0', { chatId, at: START - 3 * HORA }), msg('eu-0', { chatId, fromMe: true, at: START - 2 * HORA, text: 'Oi' }), msg('m1', { chatId, at: START - HORA })]
      },
    })
    await flush()
    // O primeiro estado visto (o do início) não liga nada, nem chamado de novo igual.
    h.service.stateChanged(structuredClone(h.state))
    await flush()
    expect(e.de('ligou')).toEqual([])
    expect(h.lastMessagesCalls).toEqual([])
    // O Beto ligado agora.
    const beto = h.state.bindings[1] as AtendimentoBinding
    h.state.bindings[1] = { ...beto, enabled: true, ligadoEm: iso(START) }
    h.service.stateChanged(structuredClone(h.state))
    await flush()
    expect(e.de('ligou')).toEqual([
      [
        'ligou',
        BETO,
        'ag-1',
        [
          { id: 'm0', at: START - 3 * HORA, fromMe: false },
          { id: 'eu-0', at: START - 2 * HORA, fromMe: true },
          { id: 'm1', at: START - HORA, fromMe: false },
        ],
      ],
    ])
    expect(h.lastMessagesCalls).toEqual([{ chatId: BETO, max: 50 }])
    // Trocar o agente não renova o `ligadoEm`: nada.
    h.state.agents.push(agente({ id: 'ag-2', name: 'Gui' }))
    h.state.bindings[1] = { ...(h.state.bindings[1] as AtendimentoBinding), agentId: 'ag-2' }
    h.service.stateChanged(structuredClone(h.state))
    await flush()
    expect(e.de('ligou')).toHaveLength(1)
    // Desligado e ligado de novo, com a leitura falhando: sem aviso e sem erro.
    quebra = true
    h.state.bindings[0] = { ...(h.state.bindings[0] as AtendimentoBinding), ligadoEm: iso(START + MINUTE) }
    expect(() => h.service.stateChanged(structuredClone(h.state))).not.toThrow()
    await flush()
    expect(e.de('ligou')).toHaveLength(1)
    // O primeiro estado visto pode vir antes da leitura do início: também não liga.
    const cedo = espiao()
    const c = harness({ acompanhamento: cedo.acompanhamento, bindings: [atendimentoDe(ANA, { ligadoEm: iso(START) })] })
    c.service.stateChanged(structuredClone(c.state))
    await flush()
    expect(cedo.de('ligou')).toEqual([])
  })

  /**
   * O roteiro do N1: chegada, resposta em duas partes, corte pelo contato, pausa do dono, pulo, proposta enviada, limite
   * e passagem, em quatro conversas, com o relógio falso. Devolve o que o serviço fez para fora.
   */
  async function roteiro(acompanhamento?: Acompanhamento) {
    const caixas = new Map<string, WhatsAppMessage[]>()
    const nomes: Record<string, string> = { [ANA]: 'Ana Souza', [BETO]: 'Beto', [CARLA]: 'Carla', [DANI]: 'Dani' }
    let respostasAna = 0
    const h = harness({
      timeScale: 1,
      ritmo: { preset: 'rapido' },
      ...(acompanhamento ? { acompanhamento } : {}),
      bindings: [atendimentoDe(ANA, { typing: true, ritmo: 'padrao' }), atendimentoDe(BETO, { mode: 'draft', ritmo: 'padrao' }), atendimentoDe(CARLA, { maxPerHour: 1, ritmo: 'padrao' }), atendimentoDe(DANI, { ritmo: 'padrao' })],
      messages: (chatId) => caixas.get(chatId) ?? [],
      outcome: (input) => {
        const chat = input.binding.chatId
        if (chat === ANA) return { acao: 'responder', texto: ++respostasAna === 1 ? RESPOSTA : 'Chega na sexta.', tema: 'entrega' }
        if (chat === BETO) return { acao: 'responder', texto: 'Proposta para o Beto', tema: 'orçamento' }
        if (chat === CARLA) return { acao: 'responder', texto: 'Ok.' }
        return { acao: 'passar', motivo: 'pediu desconto', tema: 'desconto' }
      },
    })
    const chega = async (chatId: string, id: string, extra: Partial<WhatsAppMessage> = {}): Promise<void> => {
      const m = h.mensagem(id, { chatId, text: 'Tem banco?', ...extra })
      caixas.set(chatId, [...(caixas.get(chatId) ?? []), m])
      await h.receive(m, nomes[chatId])
    }
    const runtimes: unknown[] = []
    const foto = async (): Promise<void> => {
      const runtime = await h.service.runtime()
      runtimes.push(Object.fromEntries(Object.entries(runtime).map(([chatId, { aguardando: _a, ...resto }]) => [chatId, resto])))
    }
    // Chegada e resposta em duas partes, cortada pelo contato entre elas; a resposta nova leva a mensagem dele.
    await chega(ANA, 'm1')
    await foto()
    await h.advance(ATE_PRIMEIRA)
    await chega(ANA, 'm2', { text: 'E a cor?' })
    await foto()
    await h.advance(MINUTE)
    // Pausa do dono e o pulo da mensagem seguinte.
    await h.receive(h.mensagem('eu-1', { fromMe: true, text: 'Deixa comigo' }))
    await h.advance(5 * MINUTE)
    await chega(ANA, 'm3')
    await foto()
    // Proposta enviada.
    await chega(BETO, 'b1')
    await h.advance(MINUTE)
    await foto()
    const enviada = await h.service.draftSend(7, { chatId: BETO, text: 'Proposta para o Beto', clickToken: CLICK })
    // Limite da conversa na hora.
    await chega(CARLA, 'c1')
    await h.advance(MINUTE)
    await chega(CARLA, 'c2')
    // Passagem.
    await chega(DANI, 'd1')
    await h.advance(MINUTE)
    await foto()
    return {
      sent: h.sent.map(({ chatId, text, at, valid }) => ({ chatId, text, at, valid })),
      history: structuredClone(h.history),
      notices: structuredClone(h.notices),
      paused: structuredClone(h.paused),
      clicks: structuredClone(h.clicks),
      changed: [...h.changed],
      enviada,
      runtimes,
    }
  }

  it('CA6 (N1): o roteiro sai idêntico sem acompanhamento, com o espião, com um que lança e com um que rejeita em tudo', async () => {
    const base = await roteiro()
    // O roteiro passa por tudo o que interessa.
    expect(base.sent.map((item) => `${item.chatId === ANA ? 'ana' : 'carla'}:${item.text}`)).toEqual(['ana:Temos sim.', 'ana:Chega na sexta.', 'carla:Ok.'])
    expect(base.history.map((entry) => entry.action)).toEqual(['sent', 'cancelled', 'sent', 'paused', 'drafted', 'draft-sent', 'sent', 'rate-limited', 'handed-off'])
    expect(base.notices).toHaveLength(2)
    expect(base.enviada).toMatchObject({ ok: true })
    const e = espiao()
    const comEspiao = await roteiro(e.acompanhamento)
    expect(comEspiao).toEqual(base)
    expect(await roteiro(quebrado('lanca'))).toEqual(base)
    expect(await roteiro(quebrado('rejeita'))).toEqual(base)
    // O espião ouviu o roteiro inteiro.
    expect(e.avisos.map((aviso) => aviso[0])).toEqual([
      'chegou',
      'respondeu',
      'cortou',
      'chegou',
      'respondeu',
      'saiu',
      'pulou',
      'chegou',
      'propos',
      'propostaEnviada',
      'chegou',
      'respondeu',
      'pulou',
      'chegou',
      'passou',
    ])
  })

  it('CA7: com um acompanhamento que nunca resolve, a resposta do CA1 sai no mesmo instante', async () => {
    const envios = async (acompanhamento?: Acompanhamento) => {
      const h = harness({ ...(acompanhamento ? { acompanhamento } : {}), outcome: { acao: 'responder', texto: 'Oi, Ana! Já te respondo.', tema: 'preço do plano' } })
      await h.receive(h.mensagem('m1'))
      await h.receive(h.mensagem('m2'))
      await h.advance(0)
      return { sent: h.sent, history: h.history }
    }
    const nunca = await envios(quebrado('nunca'))
    expect(nunca.sent.map((item) => item.at)).toEqual([START])
    expect(nunca).toEqual(await envios())
  })

  it('CA8: nenhum texto de mensagem chega ao acompanhamento; os argumentos só têm id, hora, fromMe, motivo, detalhe e tema', async () => {
    const e = espiao()
    await roteiro(e.acompanhamento)
    const PERMITIDAS = new Set(['id', 'at', 'fromMe', 'motivo', 'detalhe', 'tema', 'ate', 'limite'])
    const TEXTOS = ['Tem banco?', 'E a cor?', 'Deixa comigo', 'Temos sim.', 'Entrega em 5 dias.', 'Chega na sexta.', 'Proposta para o Beto', 'Ok.']
    const chaves: string[] = []
    const strings: string[] = []
    const percorre = (valor: unknown): void => {
      if (typeof valor === 'string') strings.push(valor)
      else if (Array.isArray(valor)) valor.forEach(percorre)
      else if (typeof valor === 'object' && valor !== null)
        for (const [chave, item] of Object.entries(valor)) {
          chaves.push(chave)
          percorre(item)
        }
    }
    for (const [, ...args] of e.avisos) percorre(args)
    expect(e.avisos.length).toBeGreaterThan(10)
    expect(chaves.filter((chave) => !PERMITIDAS.has(chave))).toEqual([])
    expect(strings.filter((texto) => TEXTOS.some((proibido) => texto.includes(proibido)))).toEqual([])
    // Os textos livres são só o motivo da passagem e o tema.
    expect(e.de('passou')).toEqual([['passou', DANI, { detalhe: 'pediu desconto', tema: 'desconto' }]])
  })

  it('CA9: os testes de antes rodam sem acompanhamento e o runtime continua sem o campo novo', async () => {
    const h = harness()
    await h.receive(h.mensagem('m1'))
    await h.advance(0)
    expect(h.history).toEqual([{ at: iso(START), chatId: ANA, agentId: 'ag-1', action: 'sent', messageId: 'env-1' }])
    expect(Object.keys((await h.service.runtime())[ANA] ?? {})).toEqual(['dueAt', 'draft', 'handedOffAt'])
  })
})

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

const TOKEN = '0123456789abcdef'.repeat(4)
const INSTANCE = 'a1b2c3d4'.repeat(4)

/** Serviço HTTP falso do WhatsApp: saúde, conversas, envio e presença; guarda o que recebeu. */
function fakeBridge(): Promise<{ server: Server; port: number; requests: { path: string; body: string }[]; sent: string[] }> {
  const requests: { path: string; body: string }[] = []
  const sent: string[] = []
  const server = createServer((req: IncomingMessage, res) => {
    let body = ''
    req.on('data', (chunk: Buffer) => (body += chunk.toString('utf8')))
    req.on('end', () => {
      requests.push({ path: req.url ?? '', body })
      const json = (status: number, value: unknown): void => {
        res.writeHead(status, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify(value))
      }
      const url = new URL(req.url ?? '/', 'http://127.0.0.1')
      if (url.pathname === '/health' && req.headers.authorization !== `Bearer ${TOKEN}`) return json(200, { id: INSTANCE })
      if (req.headers.authorization !== `Bearer ${TOKEN}`) return json(401, { error: 'unauthorized' })
      if (url.pathname === '/health') return json(200, { version: '0.1.0', state: 'connected', me: { name: 'Andrea', phone: '+5511900000000' }, id: INSTANCE, pid: 999_999 })
      if (url.pathname === '/chats') return json(200, { chats: [{ id: ANA, name: 'Ana Souza', kind: 'person', unread: 0, lastMessage: null }] })
      if (url.pathname.endsWith('/send')) {
        sent.push((JSON.parse(body) as { text: string }).text)
        return json(200, { id: `enviada-${sent.length}` })
      }
      if (url.pathname.endsWith('/presence')) return json(200, { ok: true })
      if (url.pathname === '/events') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream' })
        res.write(`event: state\ndata: ${JSON.stringify({ version: '0.1.0', state: 'connected', me: { name: 'Andrea', phone: '+5511900000000' } })}\n\n`)
        return undefined
      }
      return json(404, { error: 'not-found' })
    })
  })
  return new Promise((done) =>
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      done({ server, port: typeof address === 'object' && address ? address.port : 0, requests, sent })
    }),
  )
}
