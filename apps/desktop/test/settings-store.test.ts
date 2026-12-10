import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseSettings, parseSettingsPatch } from '../src/main/settings/schema'
import { createFileSettingsStore, SETTINGS_FILE } from '../src/main/settings/store'
import { applySettingsPatch, DEFAULT_SETTINGS, SETTINGS_MAIN_ONLY_KEYS, settingsSemCamposDoMain, type AppSettings } from '../src/shared/settings-defaults'
import { settingsIndex } from '../src/shared/settings-index'
import { WHATSAPP_RITMO_DEFAULTS } from '../src/shared/whatsapp-ritmo'
import { parseWhatsAppRitmoSave } from '../src/shared/whatsapp-ritmo-schema'

describe('esquema de configurações (CA1)', () => {
  it('padrões de N5', () => {
    expect(DEFAULT_SETTINGS).toEqual({
      translationEnabled: true,
      translationModel: 'qwen3.5-4b-32k-fast',
      sourceLanguage: 'pt',
      targetLanguage: 'en',
      echoCancellation: false,
      removeEcho: true,
      theme: 'system',
      micDeviceId: null,
      translationEngine: 'assemblyai',
      claudeModel: 'haiku',
      chatModel: 'sonnet',
      claudePath: null,
      claudeTransport: 'acp',
      agentProfile: 'claude',
      saveToFolder: true,
      audioFolder: null,
      summarizeOnStop: true,
      liveCards: false,
      whatsappInsights: true,
      whatsappAutoCorrect: false,
      whatsappNotifications: true,
      whatsappNotifyGroups: true,
      whatsappTypingSignal: false,
      whatsappTriagem: true,
      identifySpeakers: false,
      meetSpeakers: true,
      meetingPrompt: true,
      navegadorPlugin: false,
      brandName: null,
      brandSubtitle: null,
      brandLogo: null,
      autoCheckUpdates: true,
      lockUseTouchId: false,
      lockAfterMinutes: 0,
      lockOnSystemLock: true,
      lockOnLaunch: false,
      saveToDrive: true,
      closeBehavior: 'tray',
      openAtLogin: false,
      scheduledRunsDailyLimit: 50,
      calendarAlerts: true,
      calendarLeadMinutes: 5,
      calendarNotRecordingAlert: true,
      calendarIds: { google: null, microsoft: null },
      emailPollMinutes: 5,
      emailNotifications: true,
      emailCollapsed: [],
      inviteCalendarId: null,
      inviteAddOnAccept: true,
      inviteSuggest: false,
      emailFoldersCollapsed: [],
      emailRecentFolders: {},
      claudeConnectors: {},
      // 73: comentários
      redesPollMinutes: 5,
      // fim 73
      funil: { detectarNasReunioes: true, diasEsfriar: 7, avisarEsfriadas: true },
      tarefas: { horaLembrete: '09:00', lembrarNoPrazo: true, avisoDiario: true, sugerirDasReunioes: true },
      inicio: { telaInicial: 'inicio', blocos: { agenda: true, tarefas: true, pendencias: true, ultimaReuniao: true, automacoes: true } },
      emailDashboard: { enabled: true, model: 'haiku' },
      assistant: { media: true, folders: [] },
      // 182: boards
      boardsUltimoAberto: null,
      // fim 182
      whatsappRitmo: { preset: 'natural', minSeconds: 120, maxSeconds: 300, markRead: true, split: true, maxPerHour: 30, maxPerDay: 80, quiet: { enabled: false, start: '22:00', end: '07:00' } },
    })
    expect(parseSettings(undefined)).toEqual(DEFAULT_SETTINGS)
    expect(parseSettings({})).toEqual(DEFAULT_SETTINGS)
    expect(parseSettings([1, 2])).toEqual(DEFAULT_SETTINGS)
    expect(parseSettings('texto')).toEqual(DEFAULT_SETTINGS)
  })

  it.each(['system', 'light', 'dark'])('tema %s é aceito', (theme) => {
    expect(parseSettings({ theme }).theme).toBe(theme)
  })

  it.each(['pt', 'en', 'es', 'ja', 'ko', 'zh'])('idioma %s é aceito', (code) => {
    const other = code === 'pt' ? 'en' : 'pt'
    expect(parseSettings({ sourceLanguage: code, targetLanguage: other }).sourceLanguage).toBe(code)
    expect(parseSettings({ sourceLanguage: other, targetLanguage: code }).targetLanguage).toBe(code)
  })

  it('campo inválido cai no padrão daquele campo e os demais ficam', () => {
    const saved: AppSettings = {
      translationEnabled: false,
      translationModel: 'gpt-oss-120b',
      sourceLanguage: 'es',
      targetLanguage: 'ja',
      echoCancellation: true,
      removeEcho: false,
      theme: 'dark',
      micDeviceId: 'usb-1',
      translationEngine: 'claude-cli',
      claudeModel: 'sonnet',
      chatModel: 'opus',
      claudePath: '/opt/claude/bin/claude',
      claudeTransport: 'cli',
      agentProfile: 'claude',
      saveToFolder: false,
      audioFolder: '/Users/teste/Reuniões',
      summarizeOnStop: false,
      liveCards: true,
      whatsappInsights: false,
      whatsappAutoCorrect: true,
      whatsappNotifications: false,
      whatsappNotifyGroups: false,
      whatsappTypingSignal: true,
      whatsappTriagem: false,
      identifySpeakers: true,
      meetSpeakers: false,
      meetingPrompt: false,
      navegadorPlugin: true,
      brandName: 'Atas da Diretoria',
      brandSubtitle: '',
      brandLogo: 'logo-0123456789ab.png',
      autoCheckUpdates: false,
      lockUseTouchId: true,
      lockAfterMinutes: 15,
      lockOnSystemLock: false,
      lockOnLaunch: true,
      saveToDrive: false,
      closeBehavior: 'quit',
      openAtLogin: true,
      scheduledRunsDailyLimit: 10,
      calendarAlerts: false,
      calendarLeadMinutes: 10,
      calendarNotRecordingAlert: false,
      calendarIds: { google: ['primary', 'equipe@group.calendar.google.com'], microsoft: null },
      emailPollMinutes: 15,
      emailNotifications: false,
      emailCollapsed: ['0b6f2c1e-3a4d-4c5b-8e9f-0a1b2c3d4e5f'],
      inviteCalendarId: 'cal-trabalho',
      inviteAddOnAccept: false,
      inviteSuggest: true,
      emailFoldersCollapsed: ['0b6f2c1e-3a4d-4c5b-8e9f-0a1b2c3d4e5f\nClientes'],
      emailRecentFolders: { '0b6f2c1e-3a4d-4c5b-8e9f-0a1b2c3d4e5f': ['Clientes/ABF', 'Resolvidos'] },
      claudeConnectors: { Notion: { enabled: true, tools: { 'notion-search': 'allow', 'notion-create-pages': 'deny' } }, 'Google Drive': { enabled: false, tools: {} } },
      // 73: comentários
      redesPollMinutes: 15,
      // fim 73
      funil: { detectarNasReunioes: true, diasEsfriar: 7, avisarEsfriadas: true },
      tarefas: { horaLembrete: '07:45', lembrarNoPrazo: false, avisoDiario: true, sugerirDasReunioes: false },
      inicio: { telaInicial: 'reunioes', blocos: { agenda: true, tarefas: false, pendencias: true, ultimaReuniao: false, automacoes: true } },
      emailDashboard: { enabled: false, model: 'sonnet' },
      assistant: { media: false, folders: [{ id: '5d1c2b3a-4e5f-4a6b-8c7d-9e0f1a2b3c4d', path: '/Users/x/Documentos', addedAt: '2026-11-23T10:00:00.000Z' }] },
      // 182: boards
      boardsUltimoAberto: '0b6f2c1e-3a4d-4c5b-8e9f-0a1b2c3d4e5f',
      // fim 182
      whatsappRitmo: { preset: 'personalizado', minSeconds: 45, maxSeconds: 180, markRead: false, split: false, maxPerHour: 12, maxPerDay: 40, quiet: { enabled: true, start: '21:30', end: '08:00' } },
    }
    expect(parseSettings(saved)).toEqual(saved)
    // 73: comentários
    expect(parseSettings({ ...saved, redesPollMinutes: 7 })).toEqual({ ...saved, redesPollMinutes: 5 })
    // fim 73
    // Contrato 12: minutos fora da lista e uma lista de agendas inválida voltam ao padrão, sem perder a outra conta.
    expect(parseSettings({ ...saved, calendarLeadMinutes: 3 })).toEqual({ ...saved, calendarLeadMinutes: 5 })
    expect(parseSettings({ ...saved, calendarIds: { google: 'primary', microsoft: ['default'] } })).toEqual({ ...saved, calendarIds: { google: null, microsoft: ['default'] } })
    expect(parseSettings({ ...saved, calendarIds: 'tudo' })).toEqual({ ...saved, calendarIds: { google: null, microsoft: null } })
    // Contrato 23: valores fora da lista voltam ao padrão de cada campo.
    expect(parseSettings({ ...saved, closeBehavior: 'minimize' })).toEqual({ ...saved, closeBehavior: 'tray' })
    expect(parseSettings({ ...saved, scheduledRunsDailyLimit: 7 })).toEqual({ ...saved, scheduledRunsDailyLimit: 50 })
    expect(parseSettings({ ...saved, theme: 'sepia' })).toEqual({ ...saved, theme: 'system' })
    expect(parseSettings({ ...saved, sourceLanguage: 'fr' })).toEqual({ ...saved, sourceLanguage: 'pt' })
    expect(parseSettings({ ...saved, translationEnabled: 'sim' })).toEqual({ ...saved, translationEnabled: true })
    // Contrato 17: conexão desconhecida volta ao agente (padrão).
    expect(parseSettings({ ...saved, claudeTransport: 'grpc' })).toEqual({ ...saved, claudeTransport: 'acp' })
    expect(parseSettings({ ...saved, translationModel: '' })).toEqual({ ...saved, translationModel: 'qwen3.5-4b-32k-fast' })
    expect(parseSettings({ ...saved, echoCancellation: 1 })).toEqual({ ...saved, echoCancellation: false })
    expect(parseSettings({ ...saved, micDeviceId: 42 })).toEqual({ ...saved, micDeviceId: null })
    expect(parseSettings({ ...saved, micDeviceId: null })).toEqual({ ...saved, micDeviceId: null })
  })

  it('origem e destino iguais no arquivo: o destino volta ao padrão', () => {
    expect(parseSettings({ sourceLanguage: 'es', targetLanguage: 'es' })).toMatchObject({ sourceLanguage: 'es', targetLanguage: 'en' })
    expect(parseSettings({ sourceLanguage: 'en', targetLanguage: 'en' })).toMatchObject({ sourceLanguage: 'en', targetLanguage: 'pt' })
  })

  it('id de modelo no arquivo: até 128 caracteres ASCII imprimíveis', () => {
    expect(parseSettings({ translationModel: 'gpt-oss-120b' }).translationModel).toBe('gpt-oss-120b')
    expect(parseSettings({ translationModel: 'x'.repeat(129) }).translationModel).toBe(DEFAULT_SETTINGS.translationModel)
    expect(parseSettings({ translationModel: 'modelo com espaço' }).translationModel).toBe(DEFAULT_SETTINGS.translationModel)
    expect(parseSettings({ translationModel: 'modelo-é' }).translationModel).toBe(DEFAULT_SETTINGS.translationModel)
  })

  it('mudança vinda do renderer é validada sem correção e não troca o modelo', () => {
    expect(() => parseSettingsPatch({ translationModel: 'gpt-oss-120b' })).toThrow()
    expect(parseSettingsPatch({ theme: 'dark', micDeviceId: null })).toEqual({ theme: 'dark', micDeviceId: null })
    expect(() => parseSettingsPatch({ theme: 'sepia' })).toThrow()
    expect(() => parseSettingsPatch({ apiKey: 'x' })).toThrow()
    expect(() => parseSettingsPatch('x')).toThrow()
  })

  it('Claude CLI (contrato 05, CA1): motor, modelo e caminho com padrão próprio cada um', () => {
    // `settings.json` do contrato 04, sem os campos novos: carrega com os padrões deles e mantém o resto.
    const old = { translationEnabled: false, translationModel: 'gpt-oss-120b', sourceLanguage: 'es', targetLanguage: 'ja', echoCancellation: true, theme: 'dark', micDeviceId: null }
    expect(parseSettings(old)).toEqual({ ...old, removeEcho: true, translationEngine: 'assemblyai', claudeModel: 'haiku', chatModel: 'sonnet', claudePath: null, claudeTransport: 'acp', agentProfile: 'claude', saveToFolder: true, audioFolder: null, summarizeOnStop: true, liveCards: false, whatsappInsights: true, whatsappAutoCorrect: false, whatsappNotifications: true, whatsappNotifyGroups: true, whatsappTypingSignal: false, whatsappTriagem: true, identifySpeakers: false, meetSpeakers: true, meetingPrompt: true, navegadorPlugin: false, brandName: null, brandSubtitle: null, brandLogo: null, autoCheckUpdates: true, lockUseTouchId: false, lockAfterMinutes: 0, lockOnSystemLock: true, lockOnLaunch: false, saveToDrive: true, closeBehavior: 'tray', openAtLogin: false, scheduledRunsDailyLimit: 50, calendarAlerts: true, calendarLeadMinutes: 5, calendarNotRecordingAlert: true, calendarIds: { google: null, microsoft: null }, emailPollMinutes: 5, emailNotifications: true, emailCollapsed: [], emailFoldersCollapsed: [], emailRecentFolders: {}, inviteCalendarId: null, inviteAddOnAccept: true, inviteSuggest: false, claudeConnectors: {}, redesPollMinutes: 5, funil: { detectarNasReunioes: true, diasEsfriar: 7, avisarEsfriadas: true }, tarefas: { horaLembrete: '09:00', lembrarNoPrazo: true, avisoDiario: true, sugerirDasReunioes: true }, inicio: { telaInicial: 'inicio', blocos: { agenda: true, tarefas: true, pendencias: true, ultimaReuniao: true, automacoes: true } }, emailDashboard: { enabled: true, model: 'haiku' }, assistant: { media: true, folders: [] }, boardsUltimoAberto: null, whatsappRitmo: { preset: 'natural', minSeconds: 120, maxSeconds: 300, markRead: true, split: true, maxPerHour: 30, maxPerDay: 80, quiet: { enabled: false, start: '22:00', end: '07:00' } } })
    expect(parseSettings({ translationEngine: 'claude-cli', claudeModel: 'sonnet' })).toMatchObject({ translationEngine: 'claude-cli', claudeModel: 'sonnet' })
    // Fora da lista cai no padrão: só `haiku` e `sonnet`, só os dois motores.
    expect(parseSettings({ translationEngine: 'openai' }).translationEngine).toBe('assemblyai')
    expect(parseSettings({ claudeModel: 'opus' }).claudeModel).toBe('haiku')
    expect(parseSettings({ claudeModel: 'claude-haiku-5-5' }).claudeModel).toBe('haiku')
    // Caminho: absoluto, sem caractere de controle, até 1024 caracteres.
    expect(parseSettings({ claudePath: '/Users/a/.local/bin/claude' }).claudePath).toBe('/Users/a/.local/bin/claude')
    expect(parseSettings({ claudePath: 'claude' }).claudePath).toBeNull()
    expect(parseSettings({ claudePath: '/bin/claude\n--x' }).claudePath).toBeNull()
    expect(parseSettings({ claudePath: `/${'a'.repeat(1024)}` }).claudePath).toBeNull()
    expect(parseSettings({ claudePath: 42 }).claudePath).toBeNull()
  })

  it('Remover eco (contrato 06, CA1): padrão ligado; arquivo antigo e valor inválido voltam ao padrão', () => {
    // `settings.json` do contrato 05, sem o campo novo.
    const old = { ...DEFAULT_SETTINGS, translationEngine: 'claude-cli', claudeModel: 'sonnet' } as Record<string, unknown>
    delete old['removeEcho']
    expect(parseSettings(old)).toEqual({ ...DEFAULT_SETTINGS, translationEngine: 'claude-cli', claudeModel: 'sonnet', removeEcho: true })
    expect(parseSettings({ removeEcho: false }).removeEcho).toBe(false)
    expect(parseSettings({ removeEcho: 'nao' }).removeEcho).toBe(true)
    expect(parseSettings({ removeEcho: 0 }).removeEcho).toBe(true)
    expect(parseSettings({ removeEcho: null }).removeEcho).toBe(true)
    expect(parseSettingsPatch({ removeEcho: false })).toEqual({ removeEcho: false })
    expect(() => parseSettingsPatch({ removeEcho: 'nao' })).toThrow()
  })

  it('Arquivos da reunião (contrato 07, CA1): ligado por padrão, pasta padrão; arquivo antigo e valor inválido voltam ao padrão', () => {
    // `settings.json` do contrato 06, sem os campos novos.
    const old = { ...DEFAULT_SETTINGS, theme: 'dark', removeEcho: false } as Record<string, unknown>
    delete old['saveToFolder']
    delete old['audioFolder']
    expect(parseSettings(old)).toEqual({ ...DEFAULT_SETTINGS, theme: 'dark', removeEcho: false, saveToFolder: true, audioFolder: null })
    expect(parseSettings({ saveToFolder: false }).saveToFolder).toBe(false)
    expect(parseSettings({ saveToFolder: 'sim' }).saveToFolder).toBe(true)
    expect(parseSettings({ audioFolder: '/Users/teste/Drive/Reuniões' }).audioFolder).toBe('/Users/teste/Drive/Reuniões')
    expect(parseSettings({ audioFolder: 'relativa/pasta' }).audioFolder).toBeNull()
    expect(parseSettings({ audioFolder: '/pasta\n/x' }).audioFolder).toBeNull()
    expect(parseSettings({ audioFolder: 42 }).audioFolder).toBeNull()
  })

  it('Arquivos da reunião pelo renderer: o interruptor passa; a pasta nunca (só o diálogo do main)', () => {
    expect(parseSettingsPatch({ saveToFolder: false })).toEqual({ saveToFolder: false })
    expect(() => parseSettingsPatch({ saveToFolder: 'nao' })).toThrow()
    expect(() => parseSettingsPatch({ audioFolder: '/tmp/qualquer' })).toThrow()
    expect(() => parseSettingsPatch({ audioFolder: null })).toThrow()
  })

  it('Resumir ao encerrar (contrato 08, CA3): ligado por padrão; arquivo antigo e valor inválido voltam ao padrão', () => {
    // `settings.json` do contrato 07, sem o campo novo.
    const old = { ...DEFAULT_SETTINGS, theme: 'dark', saveToFolder: false } as Record<string, unknown>
    delete old['summarizeOnStop']
    expect(DEFAULT_SETTINGS.summarizeOnStop).toBe(true)
    expect(parseSettings(old)).toEqual({ ...DEFAULT_SETTINGS, theme: 'dark', saveToFolder: false, summarizeOnStop: true })
    expect(parseSettings({ summarizeOnStop: false }).summarizeOnStop).toBe(false)
    expect(parseSettings({ summarizeOnStop: 'sim' }).summarizeOnStop).toBe(true)
    expect(parseSettingsPatch({ summarizeOnStop: false })).toEqual({ summarizeOnStop: false })
  })

  it('Agenda (contrato 12, CA3): avisos ligados, 5 min, "não está gravando" ligado e a agenda principal; antigo carrega com os padrões', () => {
    const added = ['calendarAlerts', 'calendarLeadMinutes', 'calendarNotRecordingAlert', 'calendarIds']
    const old = Object.fromEntries(Object.entries({ ...DEFAULT_SETTINGS, theme: 'dark' }).filter(([name]) => !added.includes(name)))
    expect(parseSettings(old)).toEqual({ ...DEFAULT_SETTINGS, theme: 'dark' })
    expect(DEFAULT_SETTINGS).toMatchObject({ calendarAlerts: true, calendarLeadMinutes: 5, calendarNotRecordingAlert: true, calendarIds: { google: null, microsoft: null } })
    expect(parseSettingsPatch({ calendarLeadMinutes: 1, calendarIds: { google: ['primary'], microsoft: [] } })).toEqual({ calendarLeadMinutes: 1, calendarIds: { google: ['primary'], microsoft: [] } })
    expect(() => parseSettingsPatch({ calendarLeadMinutes: 15 })).toThrow()
    expect(() => parseSettingsPatch({ calendarIds: { google: ['primary'] } })).toThrow()
    expect(() => parseSettingsPatch({ calendarIds: { google: ['linha\nquebrada'], microsoft: null } })).toThrow()
  })

  it('identifySpeakers: desligado por padrão, antigo carrega desligado, inválido volta ao padrão', () => {
    expect(DEFAULT_SETTINGS.identifySpeakers).toBe(false)
    expect(parseSettings({ theme: 'dark' }).identifySpeakers).toBe(false)
    expect(parseSettings({ identifySpeakers: true }).identifySpeakers).toBe(true)
    expect(parseSettings({ identifySpeakers: 'sim' }).identifySpeakers).toBe(false)
    expect(parseSettingsPatch({ identifySpeakers: true })).toEqual({ identifySpeakers: true })
    expect(() => parseSettingsPatch({ summarizeOnStop: 'nao' })).toThrow()
  })

  it('meetSpeakers (contrato 27, CA6): ligado por padrão, antigo carrega ligado, inválido volta ao padrão', () => {
    expect(DEFAULT_SETTINGS.meetSpeakers).toBe(true)
    expect(parseSettings({ theme: 'dark' }).meetSpeakers).toBe(true)
    expect(parseSettings({ meetSpeakers: false }).meetSpeakers).toBe(false)
    expect(parseSettings({ meetSpeakers: 'sim' }).meetSpeakers).toBe(true)
    expect(parseSettingsPatch({ meetSpeakers: false })).toEqual({ meetSpeakers: false })
    expect(() => parseSettingsPatch({ meetSpeakers: 'nao' })).toThrow()
  })

  it('meetingPrompt (contrato 48): ligado por padrão, antigo carrega ligado, inválido volta ao padrão', () => {
    expect(DEFAULT_SETTINGS.meetingPrompt).toBe(true)
    expect(parseSettings({ theme: 'dark' }).meetingPrompt).toBe(true)
    expect(parseSettings({ meetingPrompt: false }).meetingPrompt).toBe(false)
    expect(parseSettings({ meetingPrompt: 'sim' }).meetingPrompt).toBe(true)
    expect(parseSettingsPatch({ meetingPrompt: false })).toEqual({ meetingPrompt: false })
    expect(() => parseSettingsPatch({ meetingPrompt: 'nao' })).toThrow()
  })

  it('navegadorPlugin (contrato 46): desligado por padrão, antigo carrega desligado, inválido volta ao padrão', () => {
    expect(DEFAULT_SETTINGS.navegadorPlugin).toBe(false)
    expect(parseSettings({ theme: 'dark' }).navegadorPlugin).toBe(false)
    expect(parseSettings({ navegadorPlugin: true }).navegadorPlugin).toBe(true)
    expect(parseSettings({ navegadorPlugin: 'sim' }).navegadorPlugin).toBe(false)
    expect(parseSettingsPatch({ navegadorPlugin: true })).toEqual({ navegadorPlugin: true })
    expect(() => parseSettingsPatch({ navegadorPlugin: 'sim' })).toThrow()
  })

  it('Email (contrato 42): "Buscar emails novos a cada" 5 min por padrão, só os minutos da lista', () => {
    expect(DEFAULT_SETTINGS.emailPollMinutes).toBe(5)
    expect(parseSettings({ theme: 'dark' }).emailPollMinutes).toBe(5)
    for (const minutes of [1, 5, 15, 30, 60]) expect(parseSettings({ emailPollMinutes: minutes }).emailPollMinutes).toBe(minutes)
    expect(parseSettings({ emailPollMinutes: 2 }).emailPollMinutes).toBe(5)
    expect(parseSettings({ emailPollMinutes: '15' }).emailPollMinutes).toBe(5)
    expect(parseSettingsPatch({ emailPollMinutes: 30 })).toEqual({ emailPollMinutes: 30 })
    expect(() => parseSettingsPatch({ emailPollMinutes: 7 })).toThrow()
    // As contas não passam pelo renderer.
    expect(() => parseSettingsPatch({ emailAccounts: [] })).toThrow()
  })

  it('Email (contrato 43): "Notificações de email" ligado por padrão; contas recolhidas só por id', () => {
    expect(DEFAULT_SETTINGS.emailNotifications).toBe(true)
    expect(DEFAULT_SETTINGS.emailCollapsed).toEqual([])
    expect(parseSettings({ emailNotifications: 'sim' }).emailNotifications).toBe(true)
    expect(parseSettings({ emailCollapsed: ['../x'] }).emailCollapsed).toEqual([])
    expect(parseSettingsPatch({ emailNotifications: false })).toEqual({ emailNotifications: false })
    const id = '0b6f2c1e-3a4d-4c5b-8e9f-0a1b2c3d4e5f'
    expect(parseSettingsPatch({ emailCollapsed: [id] })).toEqual({ emailCollapsed: [id] })
    expect(() => parseSettingsPatch({ emailCollapsed: ['conta'] })).toThrow()
  })

  it('Email (contrato 55): subárvores recolhidas por conta e pasta; até 3 pastas recentes por conta', () => {
    const id = '0b6f2c1e-3a4d-4c5b-8e9f-0a1b2c3d4e5f'
    expect(DEFAULT_SETTINGS.emailFoldersCollapsed).toEqual([])
    expect(DEFAULT_SETTINGS.emailRecentFolders).toEqual({})
    expect(parseSettingsPatch({ emailFoldersCollapsed: [`${id}\nClientes/ABF`] })).toEqual({ emailFoldersCollapsed: [`${id}\nClientes/ABF`] })
    expect(() => parseSettingsPatch({ emailFoldersCollapsed: ['Clientes'] })).toThrow()
    expect(() => parseSettingsPatch({ emailFoldersCollapsed: [`${id}\nA\nB`] })).toThrow()
    expect(parseSettings({ emailFoldersCollapsed: ['x'] }).emailFoldersCollapsed).toEqual([])
    expect(parseSettingsPatch({ emailRecentFolders: { [id]: ['Resolvidos', 'Clientes/ABF'] } })).toEqual({ emailRecentFolders: { [id]: ['Resolvidos', 'Clientes/ABF'] } })
    expect(() => parseSettingsPatch({ emailRecentFolders: { [id]: ['a', 'b', 'c', 'd'] } })).toThrow()
    expect(() => parseSettingsPatch({ emailRecentFolders: { conta: ['a'] } })).toThrow()
    expect(parseSettings({ emailRecentFolders: { conta: ['a'] } }).emailRecentFolders).toEqual({})
  })

  it('Conectores do claude.ai (contrato 57, CA2): vazio por padrão; arquivo antigo carrega igual; entrada inválida sai sozinha', () => {
    expect(DEFAULT_SETTINGS.claudeConnectors).toEqual({})
    // `settings.json` de antes do contrato 57: os mesmos valores, com os conectores desligados.
    const old = { ...DEFAULT_SETTINGS, theme: 'dark', chatModel: 'opus' } as Record<string, unknown>
    delete old['claudeConnectors']
    expect(parseSettings(old)).toEqual({ ...DEFAULT_SETTINGS, theme: 'dark', chatModel: 'opus', claudeConnectors: {} })
    // Um conector fora do formato sai sem levar o outro (e nunca vira ligado).
    expect(
      parseSettings({
        claudeConnectors: {
          Notion: { enabled: true, tools: { 'notion-search': 'allow' } },
          Figma: { enabled: 'sim', tools: {} },
          Gmail: { enabled: true, tools: { 'envia.email': 'allow' } },
          'Linha\nquebrada': { enabled: true, tools: {} },
          'Google Drive': { enabled: false, tools: {}, extra: 1 },
        },
      }).claudeConnectors,
    ).toEqual({ Notion: { enabled: true, tools: { 'notion-search': 'allow' } } })
    expect(parseSettings({ claudeConnectors: 'tudo' }).claudeConnectors).toEqual({})
    expect(parseSettings({ claudeConnectors: [1] }).claudeConnectors).toEqual({})
    // Pelo renderer: estrito, recusa em vez de corrigir.
    const patch = { claudeConnectors: { 'Notion (2)': { enabled: true, tools: { 'notion-fetch': 'deny' } }, 'Ação Café': { enabled: false, tools: {} } } }
    expect(parseSettingsPatch(patch)).toEqual(patch)
    expect(() => parseSettingsPatch({ claudeConnectors: { Notion: { enabled: true } } })).toThrow()
    expect(() => parseSettingsPatch({ claudeConnectors: { Notion: { enabled: true, tools: { soma: 'sempre' } } } })).toThrow()
    expect(() => parseSettingsPatch({ claudeConnectors: { '': { enabled: true, tools: {} } } })).toThrow()
    expect(() => parseSettingsPatch({ claudeConnectors: Object.fromEntries(Array.from({ length: 101 }, (_, n) => [`c${n}`, { enabled: false, tools: {} }])) })).toThrow()
  })

  it('Funil de vendas (contrato 109, CA1): três linhas na aba Geral, na Section "Funil de vendas"', () => {
    const rows = settingsIndex('Claude').filter((entry) => entry.section === 'Funil de vendas')
    expect(rows.map((entry) => [entry.tab, entry.name, entry.description])).toEqual([
      ['geral', 'Detectar oportunidades nas reuniões', 'Depois do resumo, propõe criar ou atualizar uma oportunidade.'],
      [
        'geral',
        'Considerar esfriada após (dias)',
        'Sem reunião, e-mail, WhatsApp, tarefa concluída nem mudança de etapa nesse prazo, o cartão ganha o marcador esfriou. De 1 a 90.',
      ],
      ['geral', 'Incluir oportunidades esfriadas no aviso Hoje', 'Soma "Funil: N esfriadas" ao aviso diário das tarefas, só quando houver alguma.'],
    ])
  })

  it('Funil de vendas (contrato 128, CA9): a busca acha "Incluir oportunidades esfriadas no aviso Hoje" na Section do funil', () => {
    const found = settingsIndex('Claude').filter((entry) => entry.name === 'Incluir oportunidades esfriadas no aviso Hoje')
    expect(found).toEqual([expect.objectContaining({ tab: 'geral', section: 'Funil de vendas' })])
    expect(settingsIndex('Claude').some((entry) => entry.name === 'Avisar oportunidades esfriadas e passos vencidos')).toBe(false)
  })

  it('Tarefas (contrato 128): quatro linhas na aba Geral, na Section "Tarefas", logo depois das do funil', () => {
    const index = settingsIndex('Claude')
    const rows = index.filter((entry) => entry.section === 'Tarefas')
    expect(rows.map((entry) => [entry.tab, entry.name])).toEqual([
      ['geral', 'Hora do lembrete'],
      ['geral', 'Lembrar no prazo'],
      ['geral', 'Aviso diário Hoje'],
      ['geral', 'Sugerir tarefas das reuniões'],
    ])
    const lastFunil = index.map((entry) => entry.section).lastIndexOf('Funil de vendas')
    expect(index[lastFunil + 1]?.name).toBe('Hora do lembrete')
  })

  it('Tarefas pelo renderer (contrato 128, CA15 da spec): HH:MM de 00:00 a 23:59, os quatro campos juntos', () => {
    const tarefas = { horaLembrete: '08:00', lembrarNoPrazo: false, avisoDiario: true, sugerirDasReunioes: true }
    expect(parseSettingsPatch({ tarefas })).toEqual({ tarefas })
    expect(parseSettingsPatch({ tarefas: { ...tarefas, horaLembrete: '00:00' } }).tarefas?.horaLembrete).toBe('00:00')
    expect(parseSettingsPatch({ tarefas: { ...tarefas, horaLembrete: '23:59' } }).tarefas?.horaLembrete).toBe('23:59')
    for (const hora of ['25:00', '24:00', '8:00', '08:60', '0800', '', ' 08:00', '08:00:00']) {
      expect(() => parseSettingsPatch({ tarefas: { ...tarefas, horaLembrete: hora } })).toThrow()
    }
    expect(() => parseSettingsPatch({ tarefas: { ...tarefas, extra: true } })).toThrow()
    expect(() => parseSettingsPatch({ tarefas: { horaLembrete: '08:00', lembrarNoPrazo: true, avisoDiario: true } })).toThrow()
    expect(() => parseSettingsPatch({ tarefas: { ...tarefas, avisoDiario: 'sim' } })).toThrow()
    // Recusa o pedido inteiro, não só o campo.
    expect(() => parseSettingsPatch({ theme: 'dark', tarefas: { ...tarefas, horaLembrete: '25:00' } })).toThrow()
  })

  it('Tarefas no arquivo (contrato 128, CA15 da spec): arquivo antigo vem com os padrões; campo inválido volta ao padrão dele', () => {
    expect(DEFAULT_SETTINGS.tarefas).toEqual({ horaLembrete: '09:00', lembrarNoPrazo: true, avisoDiario: true, sugerirDasReunioes: true })
    const old = { ...DEFAULT_SETTINGS, theme: 'dark' } as Record<string, unknown>
    delete old['tarefas']
    expect(parseSettings(old)).toEqual({ ...DEFAULT_SETTINGS, theme: 'dark' })
    expect(parseSettings({ tarefas: { horaLembrete: 'x', lembrarNoPrazo: false, avisoDiario: false, sugerirDasReunioes: false } }).tarefas).toEqual({
      horaLembrete: '09:00',
      lembrarNoPrazo: false,
      avisoDiario: false,
      sugerirDasReunioes: false,
    })
    expect(parseSettings({ tarefas: { horaLembrete: '07:30', lembrarNoPrazo: 'não', avisoDiario: true, sugerirDasReunioes: false } }).tarefas).toEqual({
      horaLembrete: '07:30',
      lembrarNoPrazo: true,
      avisoDiario: true,
      sugerirDasReunioes: false,
    })
    expect(parseSettings({ tarefas: 'tudo' }).tarefas).toEqual(DEFAULT_SETTINGS.tarefas)
    expect(parseSettings({ tarefas: null }).tarefas).toEqual(DEFAULT_SETTINGS.tarefas)
  })

  it('Início (contrato 133, D13): padrão abre no Início com os cinco blocos; seis linhas na aba Geral, antes do funil', () => {
    expect(DEFAULT_SETTINGS.inicio).toEqual({ telaInicial: 'inicio', blocos: { agenda: true, tarefas: true, pendencias: true, ultimaReuniao: true, automacoes: true } })
    expect(Object.isFrozen(DEFAULT_SETTINGS.inicio.blocos)).toBe(true)
    const index = settingsIndex('Claude')
    const rows = index.filter((entry) => entry.section === 'Início')
    expect(rows.map((entry) => [entry.tab, entry.name])).toEqual([
      ['geral', 'Tela inicial'],
      ['geral', 'Mostrar agenda de hoje'],
      ['geral', 'Mostrar tarefas'],
      ['geral', 'Mostrar pendências'],
      ['geral', 'Mostrar última reunião'],
      ['geral', 'Mostrar automações'],
    ])
    const lastJanela = index.map((entry) => entry.section).lastIndexOf('Janela')
    expect(index[lastJanela + 1]?.name).toBe('Tela inicial')
    expect(index[lastJanela + 7]?.section).toBe('Funil de vendas')
  })

  it('Início no arquivo (contrato 133, D13): arquivo antigo vem com os padrões; lixo volta ao padrão de cada campo', () => {
    const old = { ...DEFAULT_SETTINGS, theme: 'dark' } as Record<string, unknown>
    delete old['inicio']
    expect(parseSettings(old)).toEqual({ ...DEFAULT_SETTINGS, theme: 'dark' })
    const blocos = { agenda: false, tarefas: true, pendencias: false, ultimaReuniao: true, automacoes: false }
    expect(parseSettings({ inicio: { telaInicial: 'reunioes', blocos } }).inicio).toEqual({ telaInicial: 'reunioes', blocos })
    // Tela desconhecida volta ao Início sem levar os blocos.
    expect(parseSettings({ inicio: { telaInicial: 'tarefas', blocos } }).inicio).toEqual({ telaInicial: 'inicio', blocos })
    // Um bloco inválido volta ao padrão dele (ligado) sem levar os outros nem a tela.
    expect(parseSettings({ inicio: { telaInicial: 'reunioes', blocos: { ...blocos, agenda: 'não', pendencias: 0 } } }).inicio).toEqual({
      telaInicial: 'reunioes',
      blocos: { ...blocos, agenda: true, pendencias: true },
    })
    // Bloco que falta volta ao padrão; chave a mais sai.
    expect(parseSettings({ inicio: { telaInicial: 'reunioes', blocos: { agenda: false, extra: true } } }).inicio).toEqual({
      telaInicial: 'reunioes',
      blocos: { ...DEFAULT_SETTINGS.inicio.blocos, agenda: false },
    })
    expect(parseSettings({ inicio: { telaInicial: 'reunioes', blocos: 'todos' } }).inicio).toEqual({ telaInicial: 'reunioes', blocos: DEFAULT_SETTINGS.inicio.blocos })
    expect(parseSettings({ inicio: 'tudo' }).inicio).toEqual(DEFAULT_SETTINGS.inicio)
    expect(parseSettings({ inicio: null }).inicio).toEqual(DEFAULT_SETTINGS.inicio)
    expect(parseSettings({ inicio: [1, 2] }).inicio).toEqual(DEFAULT_SETTINGS.inicio)
  })

  it('Início pelo renderer (contrato 133, D13): patch só com o inicio troca só ele; a tela e os cinco blocos vão juntos', () => {
    const inicio = { telaInicial: 'reunioes' as const, blocos: { agenda: true, tarefas: false, pendencias: true, ultimaReuniao: true, automacoes: false } }
    const patch = parseSettingsPatch({ inicio })
    expect(patch).toEqual({ inicio })
    const current = { ...DEFAULT_SETTINGS, theme: 'dark' as const }
    expect(applySettingsPatch(current, patch)).toEqual({ ...current, inicio })
    expect(applySettingsPatch(current, parseSettingsPatch({ theme: 'light' })).inicio).toEqual(DEFAULT_SETTINGS.inicio)
    expect(() => parseSettingsPatch({ inicio: { ...inicio, telaInicial: 'tarefas' } })).toThrow()
    expect(() => parseSettingsPatch({ inicio: { telaInicial: 'inicio' } })).toThrow()
    expect(() => parseSettingsPatch({ inicio: { ...inicio, blocos: { agenda: false } } })).toThrow()
    expect(() => parseSettingsPatch({ inicio: { ...inicio, blocos: { ...inicio.blocos, agenda: 'sim' } } })).toThrow()
    expect(() => parseSettingsPatch({ inicio: { ...inicio, blocos: { ...inicio.blocos, extra: true } } })).toThrow()
    expect(() => parseSettingsPatch({ inicio: { ...inicio, extra: 1 } })).toThrow()
    expect(() => parseSettingsPatch({ inicio: null })).toThrow()
    // Recusa o pedido inteiro, não só o campo.
    expect(() => parseSettingsPatch({ theme: 'dark', inicio: { ...inicio, telaInicial: 'x' } })).toThrow()
  })

  it('Painel de e-mail (contrato 155, CA8): arquivo antigo vem com a análise ligada no haiku; opus é recusado', () => {
    expect(DEFAULT_SETTINGS.emailDashboard).toEqual({ enabled: true, model: 'haiku' })
    const old = { ...DEFAULT_SETTINGS, theme: 'dark' } as Record<string, unknown>
    delete old['emailDashboard']
    expect(parseSettings(old)).toEqual({ ...DEFAULT_SETTINGS, theme: 'dark' })
    expect(parseSettings(old).emailDashboard).toEqual({ enabled: true, model: 'haiku' })
    // No arquivo, cada campo à parte volta ao padrão dele.
    expect(parseSettings({ emailDashboard: { enabled: false, model: 'opus' } }).emailDashboard).toEqual({ enabled: false, model: 'haiku' })
    expect(parseSettings({ emailDashboard: 'sim' }).emailDashboard).toEqual({ enabled: true, model: 'haiku' })
    // Pelo renderer, os dois campos juntos; opus (ou chave a mais) recusa o pedido inteiro.
    const emailDashboard = { enabled: false, model: 'sonnet' as const }
    expect(parseSettingsPatch({ emailDashboard })).toEqual({ emailDashboard })
    expect(() => parseSettingsPatch({ emailDashboard: { enabled: true, model: 'opus' } })).toThrow()
    expect(() => parseSettingsPatch({ emailDashboard: { enabled: true } })).toThrow()
    expect(() => parseSettingsPatch({ emailDashboard: { ...emailDashboard, extra: 1 } })).toThrow()
  })

  it('mídia do Assistente (contrato 149, R8): padrão ligado; arquivo de antes ganha o padrão; lixo volta ao padrão; pelo renderer, o objeto inteiro', () => {
    expect(DEFAULT_SETTINGS.assistant).toEqual({ media: true, folders: [] })
    expect(Object.isFrozen(DEFAULT_SETTINGS.assistant)).toBe(true)
    // Migração: quem já tem configurações salvas (sem o campo) fica com a função ligada.
    const old = { ...DEFAULT_SETTINGS, theme: 'dark' } as Record<string, unknown>
    delete old['assistant']
    expect(parseSettings(old)).toEqual({ ...DEFAULT_SETTINGS, theme: 'dark' })
    expect(parseSettings({ assistant: { media: false } }).assistant).toEqual({ media: false, folders: [] })
    expect(parseSettings({ assistant: { media: 'não' } }).assistant).toEqual({ media: true, folders: [] })
    expect(parseSettings({ assistant: null }).assistant).toEqual({ media: true, folders: [] })
    expect(parseSettings({ assistant: { media: false, extra: 1 } }).assistant).toEqual({ media: false, folders: [] })
    expect(parseSettingsPatch({ assistant: { media: false } })).toEqual({ assistant: { media: false } })
    expect(applySettingsPatch(DEFAULT_SETTINGS, parseSettingsPatch({ assistant: { media: false } })).assistant).toEqual({ media: false, folders: [] })
    expect(() => parseSettingsPatch({ assistant: { media: 'sim' } })).toThrow()
    expect(() => parseSettingsPatch({ assistant: {} })).toThrow()
    expect(() => parseSettingsPatch({ assistant: { media: true, extra: 1 } })).toThrow()
  })

  it('pastas do Assistente (contrato 165, CA9): padrão vazio; arquivo de antes ganha a lista vazia; lixo volta à vazia; o patch aceita a lista e a ignora; entrada no índice', () => {
    const folder = { id: '5d1c2b3a-4e5f-4a6b-8c7d-9e0f1a2b3c4d', path: '/Users/x/Documentos', addedAt: '2026-11-23T10:00:00.000Z' }
    expect(DEFAULT_SETTINGS.assistant.folders).toEqual([])
    expect(parseSettings({ assistant: { media: true } }).assistant).toEqual({ media: true, folders: [] })
    expect(parseSettings({ assistant: { media: false, folders: [folder] } }).assistant).toEqual({ media: false, folders: [folder] })
    expect(parseSettings({ assistant: { media: false, folders: 'todas' } }).assistant).toEqual({ media: false, folders: [] })
    expect(parseSettings({ assistant: { media: false, folders: [{ ...folder, path: 'relativo' }] } }).assistant).toEqual({ media: false, folders: [] })
    expect(parseSettings({ assistant: { media: false, folders: [{ ...folder, extra: 1 }] } }).assistant).toEqual({ media: false, folders: [] })
    // Pelo renderer: a lista vem junto (o objeto inteiro) e sai do patch; o que vale é a gravada.
    expect(parseSettingsPatch({ assistant: { media: false, folders: [folder] } })).toEqual({ assistant: { media: false } })
    const current = { ...DEFAULT_SETTINGS, assistant: { media: true, folders: [folder] } }
    expect(applySettingsPatch(current, parseSettingsPatch({ assistant: { media: false, folders: [] } })).assistant).toEqual({ media: false, folders: [folder] })
    expect(applySettingsPatch(current, { assistant: { media: false, folders: [] } }).assistant).toEqual({ media: false, folders: [folder] })
    expect(() => parseSettingsPatch({ assistant: { media: false, folders: 'x' } })).toThrow()
    const entry = settingsIndex('Claude').find((row) => row.name === 'Pastas que o Assistente pode ler')
    expect(entry).toMatchObject({ tab: 'claude', description: 'Pastas do Mac que o Assistente lê, só leitura. Pastas ocultas, a pasta pessoal inteira e as do sistema não podem ser escolhidas.' })
  })

  it('Boards no arquivo (contrato 182, CA8, D8): padrão null; arquivo antigo sem a chave lê null; lixo volta a null; o patch confere 1 a 64', () => {
    expect(DEFAULT_SETTINGS.boardsUltimoAberto).toBeNull()
    const old: Record<string, unknown> = { ...DEFAULT_SETTINGS }
    delete old['boardsUltimoAberto']
    expect(parseSettings(old).boardsUltimoAberto).toBeNull()
    expect(parseSettings({ boardsUltimoAberto: 'abc' }).boardsUltimoAberto).toBe('abc')
    expect(parseSettings({ boardsUltimoAberto: 12 }).boardsUltimoAberto).toBeNull()
    expect(parseSettings({ boardsUltimoAberto: 'x'.repeat(65) }).boardsUltimoAberto).toBeNull()
    expect(parseSettingsPatch({ boardsUltimoAberto: 'abc' })).toEqual({ boardsUltimoAberto: 'abc' })
    expect(parseSettingsPatch({ boardsUltimoAberto: null })).toEqual({ boardsUltimoAberto: null })
    expect(() => parseSettingsPatch({ boardsUltimoAberto: 'x'.repeat(65) })).toThrow()
    expect(() => parseSettingsPatch({ boardsUltimoAberto: 1 })).toThrow()
    expect(() => parseSettingsPatch({ boardsUltimoAberto: 'x'.repeat(65), theme: 'dark' })).toThrow()
  })

  it('ritmo do WhatsApp no arquivo (contrato 202, CA4): arquivo de antes ganha o padrão; campo inválido volta ao padrão dele sem levar os outros', () => {
    const antigo = parseSettings({ theme: 'dark', whatsappTriagem: false })
    expect(antigo.whatsappRitmo).toEqual(WHATSAPP_RITMO_DEFAULTS)
    expect(antigo).toEqual({ ...DEFAULT_SETTINGS, theme: 'dark', whatsappTriagem: false })
    const gravado = { preset: 'personalizado', minSeconds: 45, maxSeconds: 180, markRead: false, split: false, maxPerHour: 12, maxPerDay: 40, quiet: { enabled: true, start: '21:30', end: '08:00' } }
    expect(parseSettings({ whatsappRitmo: { ...gravado, maxPerDay: 1000, markRead: 'sim' } }).whatsappRitmo).toEqual({ ...gravado, maxPerDay: 80, markRead: true })
    expect(parseSettings({ whatsappRitmo: 'rápido' }).whatsappRitmo).toEqual(WHATSAPP_RITMO_DEFAULTS)
    // Num ritmo pronto, o atraso é o da tabela; máximo abaixo do mínimo sobe até o mínimo (ritmoEfetivo).
    expect(parseSettings({ whatsappRitmo: { ...gravado, preset: 'calmo' } }).whatsappRitmo).toMatchObject({ preset: 'calmo', minSeconds: 300, maxSeconds: 900 })
    expect(parseSettings({ whatsappRitmo: { ...gravado, minSeconds: 600, maxSeconds: 300 } }).whatsappRitmo).toMatchObject({ minSeconds: 600, maxSeconds: 600 })
    // Pelo renderer, nunca: o patch estrito recusa o campo.
    expect(() => parseSettingsPatch({ whatsappRitmo: gravado })).toThrow()
  })

  it('Triagem do WhatsApp (contrato 159, CA8): padrão ligado; arquivo de antes ganha o padrão; lixo volta ao padrão; pelo renderer, booleano estrito', () => {
    expect(DEFAULT_SETTINGS.whatsappTriagem).toBe(true)
    const old: Record<string, unknown> = { ...DEFAULT_SETTINGS }
    delete old['whatsappTriagem']
    expect(parseSettings(old).whatsappTriagem).toBe(true)
    expect(parseSettings({ whatsappTriagem: false }).whatsappTriagem).toBe(false)
    expect(parseSettings({ whatsappTriagem: 'não' }).whatsappTriagem).toBe(true)
    expect(parseSettingsPatch({ whatsappTriagem: false })).toEqual({ whatsappTriagem: false })
    expect(() => parseSettingsPatch({ whatsappTriagem: 'sim' })).toThrow()
    const entry = settingsIndex('Claude').find((row) => row.name === 'Triagem do WhatsApp por agente')
    expect(entry).toMatchObject({ tab: 'claude', section: 'Chat e resumo' })
    expect(entry?.description).toBe('O agente de triagem das Automações etiqueta cada conversa que recebe mensagem (urgente, pessoal, profissional). Só grava etiquetas no seu Mac; nunca envia nem apaga.')
  })

  it('Funil de vendas pelo renderer (contrato 109, CA2): dias inteiros de 1 a 90, os três campos juntos', () => {
    const funil = { detectarNasReunioes: true, avisarEsfriadas: true }
    expect(() => parseSettingsPatch({ funil: { ...funil, diasEsfriar: 0 } })).toThrow()
    expect(() => parseSettingsPatch({ funil: { ...funil, diasEsfriar: 91 } })).toThrow()
    expect(parseSettingsPatch({ funil: { ...funil, diasEsfriar: 14 } }).funil?.diasEsfriar).toBe(14)
    expect(parseSettingsPatch({ funil: { detectarNasReunioes: false, diasEsfriar: 1, avisarEsfriadas: false } })).toEqual({ funil: { detectarNasReunioes: false, diasEsfriar: 1, avisarEsfriadas: false } })
    expect(parseSettingsPatch({ funil: { ...funil, diasEsfriar: 90 } }).funil?.diasEsfriar).toBe(90)
    expect(() => parseSettingsPatch({ funil: { ...funil, diasEsfriar: 7.5 } })).toThrow()
    expect(() => parseSettingsPatch({ funil: { ...funil, diasEsfriar: '7' } })).toThrow()
    expect(() => parseSettingsPatch({ funil: { ...funil, diasEsfriar: null } })).toThrow()
    expect(() => parseSettingsPatch({ funil: { detectarNasReunioes: true, diasEsfriar: 7 } })).toThrow()
    expect(() => parseSettingsPatch({ funil: { ...funil, diasEsfriar: 7, extra: 1 } })).toThrow()
    expect(() => parseSettingsPatch({ funil: { ...funil, detectarNasReunioes: 'sim', diasEsfriar: 7 } })).toThrow()
    // Recusa o pedido inteiro, não só o campo.
    expect(() => parseSettingsPatch({ theme: 'dark', funil: { ...funil, diasEsfriar: 0 } })).toThrow()
  })

  it('Funil de vendas no arquivo (contrato 109, CA3): arquivo antigo vem com os padrões; campo inválido volta ao padrão dele', () => {
    const old = { ...DEFAULT_SETTINGS, theme: 'dark' } as Record<string, unknown>
    delete old['funil']
    expect(parseSettings(old).funil).toEqual(DEFAULT_SETTINGS.funil)
    expect(parseSettings(old)).toEqual({ ...DEFAULT_SETTINGS, theme: 'dark' })
    expect(parseSettings({ funil: { detectarNasReunioes: false, diasEsfriar: 500, avisarEsfriadas: false } }).funil).toEqual({ detectarNasReunioes: false, diasEsfriar: 7, avisarEsfriadas: false })
    expect(parseSettings({ funil: { detectarNasReunioes: false, diasEsfriar: 0, avisarEsfriadas: true } }).funil).toEqual({ detectarNasReunioes: false, diasEsfriar: 7, avisarEsfriadas: true })
    expect(parseSettings({ funil: { detectarNasReunioes: 'não', diasEsfriar: 30, avisarEsfriadas: false } }).funil).toEqual({ detectarNasReunioes: true, diasEsfriar: 30, avisarEsfriadas: false })
    expect(parseSettings({ funil: { diasEsfriar: 2.5 } }).funil).toEqual(DEFAULT_SETTINGS.funil)
    expect(parseSettings({ funil: 'tudo' }).funil).toEqual(DEFAULT_SETTINGS.funil)
    expect(parseSettings({ funil: null }).funil).toEqual(DEFAULT_SETTINGS.funil)
  })

  it('Marca (contrato 09, CA1): padrões nulos; arquivo antigo carrega com os padrões; inválido volta ao padrão', () => {
    // `settings.json` do contrato 08, sem os campos novos.
    const old = { ...DEFAULT_SETTINGS, theme: 'dark', identifySpeakers: true } as Record<string, unknown>
    delete old['brandName']
    delete old['brandSubtitle']
    delete old['brandLogo']
    expect(parseSettings(old)).toEqual({ ...DEFAULT_SETTINGS, theme: 'dark', identifySpeakers: true, brandName: null, brandSubtitle: null, brandLogo: null })

    // Nome: aparado, de 1 a 40 caracteres, numa linha só.
    expect(parseSettings({ brandName: '  Atas da Diretoria  ' }).brandName).toBe('Atas da Diretoria')
    expect(parseSettings({ brandName: 'x'.repeat(40) }).brandName).toBe('x'.repeat(40))
    expect(parseSettings({ brandName: 'x'.repeat(41) }).brandName).toBeNull()
    expect(parseSettings({ brandName: '   ' }).brandName).toBeNull()
    expect(parseSettings({ brandName: '' }).brandName).toBeNull()
    expect(parseSettings({ brandName: 'Duas\nlinhas' }).brandName).toBeNull()
    expect(parseSettings({ brandName: 'Com\rretorno' }).brandName).toBeNull()
    expect(parseSettings({ brandName: 42 }).brandName).toBeNull()

    // Subtítulo: aparado, de 0 a 40; vazio é "sem subtítulo" (não volta ao padrão).
    expect(parseSettings({ brandSubtitle: '' }).brandSubtitle).toBe('')
    expect(parseSettings({ brandSubtitle: '  Jurídico ' }).brandSubtitle).toBe('Jurídico')
    expect(parseSettings({ brandSubtitle: 'y'.repeat(41) }).brandSubtitle).toBeNull()
    expect(parseSettings({ brandSubtitle: 'a\nb' }).brandSubtitle).toBeNull()
    expect(parseSettings({ brandSubtitle: false }).brandSubtitle).toBeNull()

    // Logo: só o nome no formato gerado pelo main.
    expect(parseSettings({ brandLogo: 'logo-deadbeef.png' }).brandLogo).toBe('logo-deadbeef.png')
    expect(parseSettings({ brandLogo: '../settings.json' }).brandLogo).toBeNull()
    expect(parseSettings({ brandLogo: '/Users/x/logo-deadbeef.png' }).brandLogo).toBeNull()
    expect(parseSettings({ brandLogo: 'logo-DEADBEEF.png' }).brandLogo).toBeNull()
    expect(parseSettings({ brandLogo: 'logo-deadbee.png' }).brandLogo).toBeNull()
    expect(parseSettings({ brandLogo: 'logo-deadbeef.svg' }).brandLogo).toBeNull()
  })

  it('Marca pelo renderer: nome e subtítulo validados sem correção; o logo nunca (só o diálogo do main)', () => {
    expect(parseSettingsPatch({ brandName: ' Atas ', brandSubtitle: '' })).toEqual({ brandName: 'Atas', brandSubtitle: '' })
    expect(parseSettingsPatch({ brandName: null, brandSubtitle: null })).toEqual({ brandName: null, brandSubtitle: null })
    expect(() => parseSettingsPatch({ brandName: '' })).toThrow()
    expect(() => parseSettingsPatch({ brandName: 'x'.repeat(41) })).toThrow()
    expect(() => parseSettingsPatch({ brandName: 'a\nb' })).toThrow()
    expect(() => parseSettingsPatch({ brandSubtitle: 'y'.repeat(41) })).toThrow()
    expect(() => parseSettingsPatch({ brandLogo: 'logo-deadbeef.png' })).toThrow()
    expect(() => parseSettingsPatch({ brandLogo: null })).toThrow()
  })

  it('Modelo do chat (contrato 15, CA2): haiku, sonnet ou opus, padrão sonnet', () => {
    expect(parseSettings({}).chatModel).toBe('sonnet')
    for (const model of ['haiku', 'sonnet', 'opus']) expect(parseSettings({ chatModel: model }).chatModel).toBe(model)
    expect(parseSettings({ chatModel: 'claude-opus-5-5' }).chatModel).toBe('sonnet')
    expect(parseSettingsPatch({ chatModel: 'opus' })).toEqual({ chatModel: 'opus' })
    expect(() => parseSettingsPatch({ chatModel: 'gpt' })).toThrow()
  })

  it('Atualizações (contrato 14): "Procurar automaticamente" ligado por padrão, só booleano', () => {
    expect(parseSettings({}).autoCheckUpdates).toBe(true)
    expect(parseSettings({ autoCheckUpdates: false }).autoCheckUpdates).toBe(false)
    expect(parseSettings({ autoCheckUpdates: 'não' }).autoCheckUpdates).toBe(true)
    expect(parseSettingsPatch({ autoCheckUpdates: false })).toEqual({ autoCheckUpdates: false })
    expect(() => parseSettingsPatch({ autoCheckUpdates: 'sim' })).toThrow()
  })

  it('Bloqueio (contrato 22): padrões, minutos só do seletor e booleanos estritos no renderer', () => {
    expect(parseSettings({})).toMatchObject({ lockUseTouchId: false, lockAfterMinutes: 0, lockOnSystemLock: true, lockOnLaunch: false })
    for (const minutes of [0, 1, 5, 15, 30]) expect(parseSettings({ lockAfterMinutes: minutes }).lockAfterMinutes).toBe(minutes)
    expect(parseSettings({ lockAfterMinutes: 2 }).lockAfterMinutes).toBe(0)
    expect(parseSettings({ lockAfterMinutes: '5' }).lockAfterMinutes).toBe(0)
    expect(parseSettings({ lockOnSystemLock: 'não' }).lockOnSystemLock).toBe(true)
    expect(parseSettingsPatch({ lockAfterMinutes: 30, lockOnLaunch: true })).toEqual({ lockAfterMinutes: 30, lockOnLaunch: true })
    expect(() => parseSettingsPatch({ lockAfterMinutes: 10 })).toThrow()
    expect(() => parseSettingsPatch({ lockUseTouchId: 'sim' })).toThrow()
  })

  it('Claude CLI pelo renderer: motor e modelo validados; o caminho não passa por aqui', () => {
    expect(parseSettingsPatch({ translationEngine: 'claude-cli', claudeModel: 'sonnet' })).toEqual({ translationEngine: 'claude-cli', claudeModel: 'sonnet' })
    expect(() => parseSettingsPatch({ translationEngine: 'openai' })).toThrow()
    expect(() => parseSettingsPatch({ claudeModel: 'opus' })).toThrow()
    expect(() => parseSettingsPatch({ claudePath: '/tmp/claude' })).toThrow()
  })

  it('escolher para um lado o idioma do outro troca os dois (CA10)', () => {
    const base = { ...DEFAULT_SETTINGS }
    expect(applySettingsPatch(base, { targetLanguage: 'pt' })).toMatchObject({ sourceLanguage: 'en', targetLanguage: 'pt' })
    expect(applySettingsPatch(base, { sourceLanguage: 'en' })).toMatchObject({ sourceLanguage: 'en', targetLanguage: 'pt' })
    expect(applySettingsPatch(base, { sourceLanguage: 'ja' })).toMatchObject({ sourceLanguage: 'ja', targetLanguage: 'en' })
  })
})

describe('store de configurações (CA2)', () => {
  let dir: string
  const onDisk = (): { version: number; settings: AppSettings } => JSON.parse(readFileSync(join(dir, SETTINGS_FILE), 'utf8'))

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'settings-store-'))
  })
  afterEach(() => rmSync(dir, { recursive: true, force: true }))

  it('mutate (contrato 57): a mudança sai do valor gravado agora, na fila; duas ao mesmo tempo não se perdem', async () => {
    const store = createFileSettingsStore({ dir })
    await store.update({ claudeConnectors: { Notion: { enabled: true, tools: {} }, Gmail: { enabled: true, tools: {} } } })
    const allow = (name: string, tool: string) =>
      store.mutate((current) => {
        const entry = current.claudeConnectors[name]
        return entry ? { claudeConnectors: { ...current.claudeConnectors, [name]: { ...entry, tools: { ...entry.tools, [tool]: 'allow' } } } } : null
      })
    await Promise.all([allow('Notion', 'notion-search'), allow('Gmail', 'search'), allow('Notion', 'notion-fetch'), store.update({ theme: 'dark' })])
    expect(onDisk().settings.claudeConnectors).toEqual({ Notion: { enabled: true, tools: { 'notion-search': 'allow', 'notion-fetch': 'allow' } }, Gmail: { enabled: true, tools: { search: 'allow' } } })
    expect(onDisk().settings.theme).toBe('dark')
    // `null` não grava; mudança inválida lança.
    expect((await allow('Figma', 'x')).claudeConnectors['Figma']).toBeUndefined()
    await expect(store.mutate(() => ({ theme: 'sepia' }) as never)).rejects.toThrow()
  })

  it('Boards (contrato 182, CA8, D8): o último board aberto grava e relê; 65 caracteres ou número recusa o patch inteiro e o arquivo não muda', async () => {
    const store = createFileSettingsStore({ dir })
    expect((await store.get()).boardsUltimoAberto).toBeNull()
    expect((await store.update({ boardsUltimoAberto: 'abc' })).boardsUltimoAberto).toBe('abc')
    expect(onDisk().settings.boardsUltimoAberto).toBe('abc')
    expect((await createFileSettingsStore({ dir }).get()).boardsUltimoAberto).toBe('abc')
    const before = readFileSync(join(dir, SETTINGS_FILE), 'utf8')
    await expect(store.update({ boardsUltimoAberto: 'x'.repeat(65), theme: 'dark' })).rejects.toThrow()
    await expect(store.update({ boardsUltimoAberto: 7, theme: 'dark' } as never)).rejects.toThrow()
    await expect(store.update({ boardsUltimoAberto: '' })).rejects.toThrow()
    expect(readFileSync(join(dir, SETTINGS_FILE), 'utf8')).toBe(before)
    expect((await store.update({ boardsUltimoAberto: null })).boardsUltimoAberto).toBeNull()
  })

  it('Tarefas (contrato 128, CA15 da spec): grava e relê; hora inválida ou campo a mais é recusado e o arquivo não muda', async () => {
    const store = createFileSettingsStore({ dir })
    expect((await store.get()).tarefas).toEqual(DEFAULT_SETTINGS.tarefas)
    const tarefas = { horaLembrete: '08:00', lembrarNoPrazo: false, avisoDiario: true, sugerirDasReunioes: true }
    expect((await store.update({ tarefas })).tarefas).toEqual(tarefas)
    expect(onDisk().settings.tarefas).toEqual(tarefas)
    expect((await createFileSettingsStore({ dir }).get()).tarefas).toEqual(tarefas)
    const before = readFileSync(join(dir, SETTINGS_FILE), 'utf8')
    await expect(store.update({ tarefas: { ...tarefas, horaLembrete: '25:00' } })).rejects.toThrow()
    await expect(store.update({ tarefas: { ...tarefas, horaLembrete: '8:00' } })).rejects.toThrow()
    await expect(store.update({ tarefas: { ...tarefas, extra: 1 } } as never)).rejects.toThrow()
    expect(readFileSync(join(dir, SETTINGS_FILE), 'utf8')).toBe(before)
    // Arquivo com a hora inválida (editado à mão): lê o padrão daquele campo.
    writeFileSync(join(dir, SETTINGS_FILE), JSON.stringify({ version: 1, settings: { ...onDisk().settings, tarefas: { ...tarefas, horaLembrete: 'x' } } }))
    expect((await createFileSettingsStore({ dir }).get()).tarefas).toEqual({ ...tarefas, horaLembrete: '09:00' })
  })

  it('Início (contrato 133, D13): grava e relê só o inicio sem mexer no resto; pedido inválido não muda o arquivo', async () => {
    const store = createFileSettingsStore({ dir })
    expect((await store.get()).inicio).toEqual(DEFAULT_SETTINGS.inicio)
    await store.update({ theme: 'dark' })
    const inicio = { telaInicial: 'reunioes' as const, blocos: { ...DEFAULT_SETTINGS.inicio.blocos, pendencias: false } }
    expect(await store.update({ inicio })).toEqual({ ...DEFAULT_SETTINGS, theme: 'dark', inicio })
    expect(onDisk().settings.inicio).toEqual(inicio)
    expect((await createFileSettingsStore({ dir }).get()).inicio).toEqual(inicio)
    const before = readFileSync(join(dir, SETTINGS_FILE), 'utf8')
    await expect(store.update({ inicio: { ...inicio, telaInicial: 'tarefas' } } as never)).rejects.toThrow()
    await expect(store.update({ inicio: { telaInicial: 'inicio' } } as never)).rejects.toThrow()
    expect(readFileSync(join(dir, SETTINGS_FILE), 'utf8')).toBe(before)
  })

  it('pastas do Assistente (contrato 165, CA9): só o main grava a lista; o patch do renderer muda a mídia e mantém a lista', async () => {
    const store = createFileSettingsStore({ dir })
    expect((await store.get()).assistant.folders).toEqual([])
    const updated = await store.update({ assistant: { media: false, folders: [{ id: 'x', path: '/tmp', addedAt: '2026-11-23T10:00:00.000Z' }] } })
    expect(updated.assistant).toEqual({ media: false, folders: [] })
    expect(onDisk().settings.assistant).toEqual({ media: false, folders: [] })
    const folder = { id: '5d1c2b3a-4e5f-4a6b-8c7d-9e0f1a2b3c4d', path: '/Users/x/Documentos', addedAt: '2026-11-23T10:00:00.000Z' }
    expect((await store.updateAssistantFolders(() => [folder])).assistant).toEqual({ media: false, folders: [folder] })
    expect((await store.update({ assistant: { media: true, folders: [] } })).assistant).toEqual({ media: true, folders: [folder] })
    expect((await createFileSettingsStore({ dir }).get()).assistant.folders).toEqual([folder])
    // A mesma lista não grava; fora do formato lança e o arquivo não muda.
    const before = readFileSync(join(dir, SETTINGS_FILE), 'utf8')
    await store.updateAssistantFolders((current) => current as typeof folder[])
    await expect(store.updateAssistantFolders(() => [{ ...folder, path: 'relativo' }])).rejects.toThrow()
    expect(readFileSync(join(dir, SETTINGS_FILE), 'utf8')).toBe(before)
    // Arquivo sem a lista (de antes do 165): vazia.
    writeFileSync(join(dir, SETTINGS_FILE), JSON.stringify({ version: 1, settings: { assistant: { media: true } } }))
    expect((await createFileSettingsStore({ dir }).get()).assistant).toEqual({ media: true, folders: [] })
  })

  it('ritmo do WhatsApp (contrato 202, CA4 e CA7): o update recusa o campo; só setWhatsAppRitmo grava, com a tabela num ritmo pronto', async () => {
    const changes: AppSettings[] = []
    const store = createFileSettingsStore({ dir, onChange: (next) => void changes.push(next) })
    await store.update({ theme: 'dark' })
    const before = readFileSync(join(dir, SETTINGS_FILE), 'utf8')
    const proprio = { preset: 'personalizado' as const, minSeconds: 45, maxSeconds: 180, markRead: false, split: true, maxPerHour: 12, maxPerDay: 40, quiet: { enabled: true, start: '22:00', end: '07:00' } }
    await expect(store.update({ whatsappRitmo: proprio } as never)).rejects.toThrow()
    expect(readFileSync(join(dir, SETTINGS_FILE), 'utf8')).toBe(before)
    expect((await store.get()).whatsappRitmo).toEqual(WHATSAPP_RITMO_DEFAULTS)

    // Pedido fora dos limites: o canal devolve `invalid` (parse nulo) e a gravação direta lança, sem mudar o arquivo.
    expect(parseWhatsAppRitmoSave({ ...proprio, maxPerHour: 61 })).toBeNull()
    await expect(store.setWhatsAppRitmo({ ...proprio, maxPerHour: 61 })).rejects.toThrow()
    expect(readFileSync(join(dir, SETTINGS_FILE), 'utf8')).toBe(before)
    expect(changes).toHaveLength(1)

    const gravado = await store.setWhatsAppRitmo(proprio)
    expect(gravado.whatsappRitmo).toEqual(proprio)
    expect(gravado.theme).toBe('dark')
    expect(onDisk().settings.whatsappRitmo).toEqual(proprio)
    expect(changes.at(-1)?.whatsappRitmo).toEqual(proprio)
    expect((await createFileSettingsStore({ dir }).get()).whatsappRitmo).toEqual(proprio)

    const rapido = await store.setWhatsAppRitmo({ ...proprio, preset: 'rapido', minSeconds: 999, maxSeconds: 999 })
    expect(rapido.whatsappRitmo).toEqual({ ...proprio, preset: 'rapido', minSeconds: 20, maxSeconds: 60 })
  })

  it('contrato 202: as configurações inteiras sem os campos do main cabem no update (a volta aos padrões do smoke), com o ritmo gravado', async () => {
    expect([...SETTINGS_MAIN_ONLY_KEYS]).toEqual(['translationModel', 'claudePath', 'audioFolder', 'brandLogo', 'whatsappRitmo'])
    // Cada campo do main é recusado pelo patch; todo o resto das configurações passa.
    for (const key of SETTINGS_MAIN_ONLY_KEYS) expect(() => parseSettingsPatch({ [key]: DEFAULT_SETTINGS[key] })).toThrow()
    expect(Object.keys(settingsSemCamposDoMain(DEFAULT_SETTINGS)).sort()).toEqual(Object.keys(DEFAULT_SETTINGS).filter((key) => !(SETTINGS_MAIN_ONLY_KEYS as readonly string[]).includes(key)).sort())
    const store = createFileSettingsStore({ dir })
    const ritmo = { ...DEFAULT_SETTINGS.whatsappRitmo, preset: 'calmo' as const }
    const comRitmo = await store.setWhatsAppRitmo(ritmo)
    const atual = await store.update({ ...settingsSemCamposDoMain(comRitmo), theme: 'dark' })
    expect(atual.theme).toBe('dark')
    expect(atual.whatsappRitmo).toEqual({ ...ritmo, minSeconds: 300, maxSeconds: 900 })
    const voltou = await store.update(settingsSemCamposDoMain(DEFAULT_SETTINGS))
    expect(voltou).toEqual({ ...DEFAULT_SETTINGS, whatsappRitmo: atual.whatsappRitmo })
  })

  it('sem arquivo valem os padrões e nada é criado', async () => {
    const store = createFileSettingsStore({ dir })
    expect(await store.get()).toEqual(DEFAULT_SETTINGS)
    expect((await store.get()).whatsappTriagem).toBe(true)
    expect(readdirSync(dir)).toEqual([])
  })

  it('atualizar regrava o arquivo de forma atômica (0600) e avisa', async () => {
    const onChange = vi.fn()
    const store = createFileSettingsStore({ dir, onChange })
    const next = await store.update({ theme: 'dark' })
    expect(next).toEqual({ ...DEFAULT_SETTINGS, theme: 'dark' })
    expect(onDisk()).toEqual({ version: 1, settings: next })
    expect(statSync(join(dir, SETTINGS_FILE)).mode & 0o777).toBe(0o600)
    expect(onChange).toHaveBeenCalledWith(next)

    await Promise.all([store.update({ echoCancellation: true }), store.update({ micDeviceId: 'usb-2' }), store.update({ targetLanguage: 'ja' })])
    expect(readdirSync(dir)).toEqual([SETTINGS_FILE])
    expect(onDisk().settings).toEqual({ ...DEFAULT_SETTINGS, theme: 'dark', echoCancellation: true, micDeviceId: 'usb-2', targetLanguage: 'ja' })
    expect(onChange).toHaveBeenCalledTimes(4)

    // Outra instância (app reaberto) lê o que foi gravado.
    expect(await createFileSettingsStore({ dir }).get()).toEqual(onDisk().settings)
  })

  it('o modelo só muda pela função interna, com id válido', async () => {
    const onChange = vi.fn()
    const store = createFileSettingsStore({ dir, onChange })
    await expect(store.update({ translationModel: 'gpt-oss-120b' })).rejects.toThrow()
    expect(readdirSync(dir)).toEqual([])
    expect(await store.setTranslationModel('gpt-oss-120b')).toEqual({ ...DEFAULT_SETTINGS, translationModel: 'gpt-oss-120b' })
    expect(onDisk().settings.translationModel).toBe('gpt-oss-120b')
    await expect(store.setTranslationModel('x'.repeat(129))).rejects.toThrow()
    expect(onChange).toHaveBeenCalledTimes(1)
  })

  it('o caminho do claude só muda pela função interna, com caminho absoluto (contrato 05)', async () => {
    const store = createFileSettingsStore({ dir })
    expect(await store.setClaudePath('/opt/claude/claude')).toEqual({ ...DEFAULT_SETTINGS, claudePath: '/opt/claude/claude' })
    expect(onDisk().settings.claudePath).toBe('/opt/claude/claude')
    await expect(store.setClaudePath('relativo/claude')).rejects.toThrow()
    await expect(store.update({ claudePath: '/tmp/claude' })).rejects.toThrow()
    expect(await store.setClaudePath(null)).toEqual(DEFAULT_SETTINGS)
  })

  it('a pasta dos arquivos só muda pela função interna, com caminho absoluto (contrato 07)', async () => {
    const store = createFileSettingsStore({ dir })
    await expect(store.update({ audioFolder: '/tmp/x' })).rejects.toThrow()
    expect(readdirSync(dir)).toEqual([])
    expect(await store.setAudioFolder('/Users/teste/Reuniões')).toEqual({ ...DEFAULT_SETTINGS, audioFolder: '/Users/teste/Reuniões' })
    expect(onDisk().settings.audioFolder).toBe('/Users/teste/Reuniões')
    await expect(store.setAudioFolder('relativa')).rejects.toThrow()
    expect(await store.setAudioFolder(null)).toEqual(DEFAULT_SETTINGS)
  })

  it('o logo só muda pela função interna, com nome no formato (contrato 09)', async () => {
    const store = createFileSettingsStore({ dir })
    await expect(store.update({ brandLogo: 'logo-deadbeef.png' })).rejects.toThrow()
    expect(readdirSync(dir)).toEqual([])
    expect(await store.setBrandLogo('logo-deadbeef01.png')).toEqual({ ...DEFAULT_SETTINGS, brandLogo: 'logo-deadbeef01.png' })
    expect(onDisk().settings.brandLogo).toBe('logo-deadbeef01.png')
    await expect(store.setBrandLogo('../logo-deadbeef.png')).rejects.toThrow()
    expect(await store.setBrandLogo(null)).toEqual(DEFAULT_SETTINGS)
  })

  it('contas de email (contrato 42): só pela função interna, ao lado de settings, sem aviso às janelas', async () => {
    const onChange = vi.fn()
    const store = createFileSettingsStore({ dir, onChange })
    expect(await store.getEmailAccounts()).toEqual([])
    const account = {
      id: '0b8f5a52-6f6c-4f0e-9a51-6c1f0f7e9d10',
      address: 'ana@exemplo.com.br',
      name: 'Ana',
      username: 'ana@exemplo.com.br',
      incoming: { protocol: 'imap' as const, host: 'imap.exemplo.com.br', port: 993, security: 'tls' as const },
      outgoing: { host: 'smtp.exemplo.com.br', port: 587, security: 'starttls' as const },
      deleteFromServer: false,
      password: Buffer.from('cifrado').toString('base64'),
    }
    expect(await store.setEmailAccounts([account])).toEqual([account])
    expect(JSON.parse(readFileSync(join(dir, SETTINGS_FILE), 'utf8'))).toEqual({ version: 1, settings: DEFAULT_SETTINGS, emailAccounts: [account] })
    expect(onChange).not.toHaveBeenCalled()
    // Mudar uma configuração mantém as contas; outra instância lê as duas coisas.
    await store.update({ theme: 'dark' })
    expect(JSON.parse(readFileSync(join(dir, SETTINGS_FILE), 'utf8')).emailAccounts).toEqual([account])
    const reopened = createFileSettingsStore({ dir })
    expect(await reopened.getEmailAccounts()).toEqual([account])
    expect((await reopened.get()).theme).toBe('dark')
    // Conta fora do formato: nada é gravado.
    await expect(store.setEmailAccounts([{ ...account, password: 'senha em claro' }])).rejects.toThrow()
    await expect(store.setEmailAccounts([{ ...account, incoming: { ...account.incoming, port: 0 } }])).rejects.toThrow()
    expect(await store.getEmailAccounts()).toEqual([account])
    // No arquivo, a conta inválida sai sozinha e a válida fica.
    writeFileSync(join(dir, SETTINGS_FILE), JSON.stringify({ version: 1, settings: {}, emailAccounts: [account, { ...account, id: 'x' }, 'lixo'] }))
    expect(await createFileSettingsStore({ dir }).getEmailAccounts()).toEqual([account])
    // Sem contas, o arquivo volta ao formato antigo.
    expect(await store.setEmailAccounts([])).toEqual([])
    expect(Object.keys(JSON.parse(readFileSync(join(dir, SETTINGS_FILE), 'utf8')))).toEqual(['version', 'settings'])
  })

  it('mudança inválida não grava nem avisa', async () => {
    const onChange = vi.fn()
    const store = createFileSettingsStore({ dir, onChange })
    await expect(store.update({ theme: 'sepia' })).rejects.toThrow()
    await expect(store.update({ sourceLanguage: 'en', targetLanguage: 'en' })).rejects.toThrow()
    expect(readdirSync(dir)).toEqual([])
    expect(onChange).not.toHaveBeenCalled()
  })

  it.each([
    ['JSON quebrado', '{"version":1,"settings":{'],
    ['vazio', ''],
    ['formato errado', '[1,2,3]'],
  ])('arquivo corrompido (%s) resulta nos padrões; ao gravar, o original é guardado', async (_label, content) => {
    writeFileSync(join(dir, SETTINGS_FILE), content)
    const store = createFileSettingsStore({ dir, now: () => Date.parse('2026-11-14T18:00:00.000Z') })
    expect(await store.get()).toEqual(DEFAULT_SETTINGS)
    await store.update({ theme: 'light' })
    expect(onDisk().settings).toEqual({ ...DEFAULT_SETTINGS, theme: 'light' })
    const kept = readdirSync(dir).filter((file) => file !== SETTINGS_FILE)
    if (content.startsWith('{') || content === '') expect(kept).toEqual(['settings.json.corrupt-2026-11-14T18-00-00-000Z'])
  })

  it('campo inválido no arquivo cai no padrão e mantém os demais', async () => {
    writeFileSync(join(dir, SETTINGS_FILE), JSON.stringify({ version: 1, settings: { theme: 'roxo', echoCancellation: true, targetLanguage: 'ko' } }))
    expect(await createFileSettingsStore({ dir }).get()).toEqual({ ...DEFAULT_SETTINGS, echoCancellation: true, targetLanguage: 'ko' })
  })
})

vi.mock('electron', () => ({ ipcMain: {} }))

describe('aviso de mudança (CA2)', () => {
  it('vai para todas as janelas que ainda existem', async () => {
    const { broadcast } = await import('../src/main/ipc')
    const window = (destroyed: boolean) => ({ webContents: { isDestroyed: () => destroyed, send: vi.fn() } })
    const windows = [window(false), window(false), window(true)]
    broadcast(windows as never, 'scribe:settings-changed', { ...DEFAULT_SETTINGS, theme: 'dark' })
    expect(windows[0]?.webContents.send).toHaveBeenCalledWith('scribe:settings-changed', { ...DEFAULT_SETTINGS, theme: 'dark' })
    expect(windows[1]?.webContents.send).toHaveBeenCalledTimes(1)
    expect(windows[2]?.webContents.send).not.toHaveBeenCalled()
  })
})
