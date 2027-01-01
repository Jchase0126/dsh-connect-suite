import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

import {
  DEFAULT_RUNTIME_SETTINGS,
  CONTEXT_WINDOW_CHOICES,
  parseAutoCompactThreshold,
  parseContextWindowChoice,
  resolveBaseContextWindow,
  resolveEffectiveContextWindow,
  resolveEffectiveMaxTokens,
  normalizeRuntimeSettings,
  runtimeSettingsPreview,
  readRuntimeSettings,
  saveRuntimeSettings,
  makeRuntimeSettingsRoutes,
} from '../src/runtime-settings.js'
import { createZcodePlanProvider } from '../src/zcode-plan-provider.js'
import { classifyUpstreamError, codeForUpstreamKind } from '../vendor/zcode-startplan/lib/errors.js'
import { recoverStream } from '../vendor/zcode-startplan/lib/reconnect.js'

function sseResponse(events) {
  const payload = events.map(e => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('')
  return new Response(payload, {
    status: 200,
    headers: { 'content-type': 'text/event-stream; charset=utf-8' },
  })
}

async function* asLines(events) {
  for (const e of events) yield { event: e.type, data: JSON.stringify(e) }
}

function makeReq(method, body) {
  const headers = { 'x-dsh-token': 'ok' }
  return {
    method,
    headers,
    async *[Symbol.asyncIterator]() {
      if (body !== undefined) yield Buffer.from(typeof body === 'string' ? body : JSON.stringify(body), 'utf8')
    },
  }
}

function makeRes() {
  const state = { status: 200, headers: {}, body: '' }
  return {
    state,
    writeHead(status, headers = {}) {
      state.status = status
      state.headers = headers
    },
    end(chunk = '') {
      state.body += String(chunk)
    },
  }
}

test('parseAutoCompactThreshold supports empty, percentage, k-suffix and integer tokens, and rejects invalid inputs', () => {
  assert.deepEqual(parseAutoCompactThreshold(''), { kind: 'default', raw: '' })
  assert.deepEqual(parseAutoCompactThreshold('50%'), { kind: 'percent', percent: 50, raw: '50%' })
  assert.deepEqual(parseAutoCompactThreshold('80k'), { kind: 'tokens', tokens: 80000, raw: '80k' })
  assert.deepEqual(parseAutoCompactThreshold('120000'), { kind: 'tokens', tokens: 120000, raw: '120000' })
  assert.equal(parseAutoCompactThreshold('5%'), null)
  assert.equal(parseAutoCompactThreshold('150%'), null)
  assert.equal(parseAutoCompactThreshold('abc'), null)
  assert.equal(parseAutoCompactThreshold('100'), null)
})

test('resolveEffectiveContextWindow & resolveEffectiveMaxTokens scale and clamp safely', () => {
  assert.equal(resolveEffectiveContextWindow(200_000, ''), 200_000)
  assert.equal(resolveEffectiveContextWindow(200_000, '50%'), 100_000)
  assert.equal(resolveEffectiveContextWindow(1_000_000, '50%'), 500_000)
  assert.equal(resolveEffectiveContextWindow(200_000, '80k'), 80_000)
  assert.equal(resolveEffectiveContextWindow(200_000, '500k'), 200_000)
  assert.equal(resolveEffectiveMaxTokens(32_768, 0), 32_768)
  assert.equal(resolveEffectiveMaxTokens(32_768, 65_536), 65_536)
  assert.equal(resolveEffectiveContextWindow(1_000_000, ''), 1_000_000)
  assert.equal(resolveEffectiveContextWindow(1_000_000, '', 256_000), 256_000)
  assert.equal(resolveEffectiveContextWindow(1_000_000, '50%', 256_000), 128_000)
  assert.equal(resolveEffectiveContextWindow(128_000, '', 1_000_000), 128_000)
  assert.equal(resolveEffectiveContextWindow(200_000, '80k', 1_000_000), 80_000)
  assert.equal(resolveEffectiveContextWindow(1_000_000, '1m', 128_000), 128_000)
})

test('上下文窗口预算仅接受预设且只缩小模型原生上限', () => {
  assert.deepEqual(CONTEXT_WINDOW_CHOICES, [0, 128_000, 256_000, 512_000, 1_000_000])
  for (const automatic of [undefined, null, 0, '', 'auto']) assert.equal(parseContextWindowChoice(automatic), 0)
  assert.equal(parseContextWindowChoice('256000'), 256_000)
  assert.equal(parseContextWindowChoice(1_000_000), 1_000_000)
  for (const invalid of [-1, 1, 131_072, 2_000_000, '1m', '128k', 'unlimited', {}, true]) {
    assert.equal(parseContextWindowChoice(invalid), null, `rejects ${JSON.stringify(invalid)}`)
  }
  assert.equal(resolveBaseContextWindow(1_000_000, 0), 1_000_000)
  assert.equal(resolveBaseContextWindow(1_000_000, 128_000), 128_000)
  assert.equal(resolveBaseContextWindow(1_000_000, 1_000_000), 1_000_000)
  assert.equal(resolveBaseContextWindow(256_000, 512_000), 256_000)
  assert.equal(resolveBaseContextWindow(200_000, 0), 200_000)
})

test('runtime settings normalization preserves legacy files and previews both channels', () => {
  const storedWithoutContextWindow = {
    autoCompactThreshold: '70%',
    maxOutputTokens: 65_536,
    autoContinueOnMaxTokens: false,
    autoReconnectOnDrop: true,
    autoContinueProgressStop: false,
  }
  assert.equal(normalizeRuntimeSettings(storedWithoutContextWindow).contextWindow, 0)
  assert.equal(normalizeRuntimeSettings({ ...DEFAULT_RUNTIME_SETTINGS, contextWindow: 131_072 }), null)
  assert.equal(normalizeRuntimeSettings({ ...DEFAULT_RUNTIME_SETTINGS, contextWindow: '512000' }).contextWindow, 512_000)
  const auto = runtimeSettingsPreview(DEFAULT_RUNTIME_SETTINGS)
  assert.equal(auto.paidEffectiveWindow, 1_000_000)
  assert.equal(auto.startPlanEffectiveWindow, 1_000_000)
  assert.equal(auto.zcodePlan.modelContextWindow, 1_000_000)
  assert.equal(auto.zcodePlan.effectiveMaxOutputTokens, 128_000)
  assert.equal(auto.zcodeStartPlan.provider, 'zcode-start-plan')
  const tuned = runtimeSettingsPreview({ ...DEFAULT_RUNTIME_SETTINGS, contextWindow: 512_000, autoCompactThreshold: '50%', maxOutputTokens: 65_536 })
  assert.equal(tuned.paidBaseWindow, 512_000)
  assert.equal(tuned.paidEffectiveWindow, 256_000)
  assert.equal(tuned.zcodePlan.modelContextWindow, 1_000_000)
  assert.equal(tuned.zcodePlan.configuredContextWindow, 512_000)
  assert.equal(tuned.zcodePlan.baseContextWindow, 512_000)
  assert.equal(tuned.zcodePlan.effectiveContextWindow, 256_000)
  assert.equal(tuned.zcodePlan.effectiveMaxOutputTokens, 65_536)
  assert.equal(tuned.zcodeStartPlan.effectiveContextWindow, 256_000)
})

test('runtime settings persist to disk and HTTP routes validate, save and trigger refresh callback', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dcs-runtime-'))
  try {
    assert.deepEqual(await readRuntimeSettings({ dataDir: dir }), DEFAULT_RUNTIME_SETTINGS)
    const saved = await saveRuntimeSettings({
      autoCompactThreshold: '50%',
      maxOutputTokens: 65536,
      autoContinueOnMaxTokens: false,
    }, { dataDir: dir })
    assert.equal(saved.autoCompactThreshold, '50%')
    assert.equal(saved.maxOutputTokens, 65536)
    assert.equal(saved.autoContinueOnMaxTokens, false)
    assert.equal(saved.autoReconnectOnDrop, true)
    assert.deepEqual(await readRuntimeSettings({ dataDir: dir }), saved)

    let refreshed = 0
    const [route] = makeRuntimeSettingsRoutes({
      dataDir: dir,
      onSettingsSaved: () => { refreshed += 1 },
    })

    const getRes = makeRes()
    await route.handler(makeReq('GET'), getRes)
    assert.equal(getRes.state.status, 200)
    const getBody = JSON.parse(getRes.state.body)
    assert.equal(getBody.ok, true)
    assert.equal(getBody.settings.autoCompactThreshold, '50%')
    assert.equal(getBody.preview.paidEffectiveWindow, 500_000)
    assert.equal(getBody.preview.startPlanEffectiveWindow, 500_000)

    const badRes = makeRes()
    await route.handler(makeReq('POST', { autoCompactThreshold: '999%' }), badRes)
    assert.equal(badRes.state.status, 400)
    assert.equal(refreshed, 0)

    const okRes = makeRes()
    await route.handler(makeReq('POST', { autoCompactThreshold: '70%', maxOutputTokens: 32768 }), okRes)
    assert.equal(okRes.state.status, 200)
    const okBody = JSON.parse(okRes.state.body)
    assert.equal(okBody.settings.autoCompactThreshold, '70%')
    assert.equal(okBody.preview.paidEffectiveWindow, 700_000)
    assert.equal(okBody.preview.zcodePlan.modelContextWindow, 1_000_000)
    assert.equal(okBody.preview.zcodePlan.effectiveMaxOutputTokens, 32768)
    // A single-field patch must not reset sibling settings.
    assert.equal(okBody.settings.contextWindow, 0)
    assert.equal(okBody.settings.autoContinueOnMaxTokens, false)
    assert.equal(okBody.settings.autoReconnectOnDrop, true)
    assert.equal(refreshed, 1)

    const capRes = makeRes()
    await route.handler(makeReq('POST', { contextWindow: 256_000 }), capRes)
    assert.equal(capRes.state.status, 200)
    const capBody = JSON.parse(capRes.state.body)
    assert.equal(capBody.settings.contextWindow, 256_000)
    assert.equal(capBody.settings.autoCompactThreshold, '70%')
    assert.equal(capBody.settings.maxOutputTokens, 32768)
    assert.equal(capBody.settings.autoContinueOnMaxTokens, false)
    assert.equal(capBody.preview.zcodePlan.effectiveContextWindow, 179_200)
    assert.equal(capBody.preview.zcodeStartPlan.effectiveContextWindow, 179_200)
    assert.equal(refreshed, 2)

    const rejectedWindow = makeRes()
    await route.handler(makeReq('POST', { contextWindow: 131_072 }), rejectedWindow)
    assert.equal(rejectedWindow.state.status, 400)
    assert.equal(refreshed, 2)
    assert.equal((await readRuntimeSettings({ dataDir: dir })).contextWindow, 256_000)

    const cleared = makeRes()
    await route.handler(makeReq('POST', { contextWindow: 0 }), cleared)
    assert.equal(cleared.state.status, 200)
    assert.equal(JSON.parse(cleared.state.body).preview.zcodePlan.effectiveContextWindow, 700_000)
    assert.equal(refreshed, 3)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('ZCode Plan adapter applies effective contextWindow/maxTokens and auto-continues on max_tokens', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dcs-plan-rt-'))
  try {
    let runtime = { ...DEFAULT_RUNTIME_SETTINGS, autoCompactThreshold: '50%', maxOutputTokens: 65536 }
    let streamCalls = 0
    const fetchImpl = async (url, init) => {
      const target = String(url)
      if (target.endsWith('/api/biz/customer/getCustomerInfo')) {
        return Response.json({
          code: 200,
          data: {
            organizations: [{
              organizationId: 'org-1',
              organizationName: '默认机构',
              projects: [{ projectId: 'proj-1', projectName: '默认项目', status: 'active', projectType: 1 }],
            }],
          },
        })
      }
      if (target.includes('/api_keys') && !target.includes('/access_tokens')) {
        return Response.json({ total: 1, code: 200, msg: 'success', data: [{ apiKey: 'key-1', name: 'zcode-api-key' }] })
      }
      if (target.endsWith('/access_tokens')) {
        return Response.json({ code: 200, data: { accessToken: 'plan-tok-1', expiresIn: 18000 } })
      }
      streamCalls += 1
      const body = JSON.parse(String(init?.body ?? '{}'))
      assert.equal(body.max_tokens, 65536)
      if (streamCalls === 1) {
        return sseResponse([
          { type: 'message_start', message: { usage: { input_tokens: 100 } } },
          { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
          { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: '第一段输出' } },
          { type: 'content_block_stop', index: 0 },
          { type: 'message_delta', delta: { stop_reason: 'max_tokens' }, usage: { output_tokens: 40 } },
          { type: 'message_stop' },
        ])
      }
      return sseResponse([
        { type: 'message_start', message: { usage: { input_tokens: 120 } } },
        { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
        { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: '第二段续写' } },
        { type: 'content_block_stop', index: 0 },
        { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 30 } },
        { type: 'message_stop' },
      ])
    }

    const { adapter, dispose } = createZcodePlanProvider({
      dataDir: dir,
      fetchImpl,
      accounts: [{ id: 'acc-1', nickname: 'demo', enabled: true, credential: { login_channel: 'bigmodel', bigmodel_access_token: 'biz-tok' } }],
      readSelection: async () => ['GLM-5.4'],
      readPreferences: async () => ({ defaultReasoningEffort: 'auto', responseDetail: 'model' }),
      readRuntimeSettings: async () => runtime,
    })

    const models = await adapter.listModels('zcode-plan')
    assert.equal(models[0].context.contextWindow, 500_000)
    assert.equal(models[0].defaultMaxTokens, 65536)

    const chunks = []
    for await (const chunk of adapter.stream({
      provider: 'zcode-plan',
      model: 'GLM-5.4',
      messages: [{ role: 'user', content: '写一篇长文' }],
    })) {
      chunks.push(chunk)
    }
    assert.equal(streamCalls, 2)
    const text = chunks.filter(c => c.type === 'text-delta').map(c => c.text).join('')
    assert.equal(text, '第一段输出第二段续写')
    const finish = chunks.find(c => c.type === 'finish')
    assert.equal(finish.reason.kind, 'stop')
    const usage = chunks.find(c => c.type === 'usage')
    assert.equal(usage.usage.outputTokens, 70)

    // When autoContinueOnMaxTokens is disabled, it stops at length after 1 call.
    runtime = { ...runtime, autoContinueOnMaxTokens: false }
    streamCalls = 0
    const chunksDisabled = []
    for await (const chunk of adapter.stream({
      provider: 'zcode-plan',
      model: 'GLM-5.4',
      messages: [{ role: 'user', content: '写一篇长文' }],
    })) {
      chunksDisabled.push(chunk)
    }
    assert.equal(streamCalls, 1)
    assert.equal(chunksDisabled.find(c => c.type === 'finish').reason.kind, 'max-tokens')

    await dispose()
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('ZCode Plan native 1M metadata respects context budget and output cap', async () => {
  const nativeDir = mkdtempSync(join(tmpdir(), 'dcs-plan-window-'))
  const base = createZcodePlanProvider({
    dataDir: nativeDir,
    readSelection: async () => ['GLM-5.4', 'GLM-5.3', 'GLM-5.3-Flash'],
  })
  try {
    const ids = ['GLM-5.4', 'GLM-5.3', 'GLM-5.3-Flash']
    for (const id of ids) {
      const model = await base.adapter.resolveModel('zcode-plan', id)
      assert.equal(model.context.contextWindow, 1_000_000, id)
      assert.equal(model.defaultMaxTokens, 128_000, id)
    }
  } finally {
    await base.dispose()
    rmSync(nativeDir, { recursive: true, force: true })
  }

  let runtime = { ...DEFAULT_RUNTIME_SETTINGS }
  const budgetDir = mkdtempSync(join(tmpdir(), 'dcs-plan-budget-'))
  const service = createZcodePlanProvider({
    dataDir: budgetDir,
    readSelection: async () => ['GLM-5.4', 'GLM-5.3', 'GLM-5.3-Flash'],
    readRuntimeSettings: async () => runtime,
  })
  try {
    let models = await service.adapter.listModels('zcode-plan')
    assert.deepEqual(models.map(model => model.context.contextWindow), [1_000_000, 1_000_000, 1_000_000])
    assert.deepEqual(models.map(model => model.defaultMaxTokens), [128_000, 128_000, 128_000])
    runtime = { ...runtime, contextWindow: 512_000 }
    models = await service.adapter.listModels('zcode-plan')
    assert.deepEqual(models.map(model => model.context.contextWindow), [512_000, 512_000, 512_000])
    runtime = { ...runtime, autoCompactThreshold: '50%', maxOutputTokens: 65_536 }
    models = await service.adapter.listModels('zcode-plan')
    assert.deepEqual(models.map(model => model.context.contextWindow), [256_000, 256_000, 256_000])
    assert.deepEqual(models.map(model => model.defaultMaxTokens), [65_536, 65_536, 65_536])
  } finally {
    await service.dispose()
    rmSync(budgetDir, { recursive: true, force: true })
  }
})

test('Start Plan classifies 1261 / 413 as CONTEXT_WINDOW_EXCEEDED and honors runtime recovery toggles', async () => {
  assert.equal(classifyUpstreamError(400, '{"error":{"code":"1261","message":"Prompt is too long"}}'), 'context_overflow')
  assert.equal(classifyUpstreamError(413, 'Payload Too Large'), 'context_overflow')
  assert.equal(codeForUpstreamKind('context_overflow'), 'CONTEXT_WINDOW_EXCEEDED')

  let calls = 0
  const makeCallResult = (events) => ({
    head: events.map(e => ({ event: e.type, data: e })),
    decoder: {
      async read() { return { done: true } },
      async cancel() {},
    },
  })
  const client = {
    async call() {
      calls += 1
      if (calls === 1) {
        return makeCallResult([
          { type: 'message_start', message: { usage: { input_tokens: 50 } } },
          { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
          { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Part A ' } },
          { type: 'content_block_stop', index: 0 },
          { type: 'message_delta', delta: { stop_reason: 'max_tokens' }, usage: { output_tokens: 20 } },
          { type: 'message_stop' },
        ])
      }
      return makeCallResult([
        { type: 'message_start', message: { usage: { input_tokens: 60 } } },
        { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
        { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Part B' } },
        { type: 'content_block_stop', index: 0 },
        { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 15 } },
        { type: 'message_stop' },
      ])
    },
  }

  const out = []
  for await (const chunk of recoverStream(client, {
    options: { model: 'GLM-5.4', messages: [{ role: 'user', content: 'hi' }] },
    runtimeSettings: { autoContinueOnMaxTokens: true, autoReconnectOnDrop: true, autoContinueProgressStop: true },
  }, async () => {})) {
    out.push(chunk)
  }
  assert.equal(calls, 2)
  assert.equal(out.filter(c => c.type === 'text-delta').map(c => c.text).join(''), 'Part A Part B')
  assert.equal(out.find(c => c.type === 'finish').reason.kind, 'stop')

  calls = 0
  const outNoCont = []
  for await (const chunk of recoverStream(client, {
    options: { model: 'GLM-5.4', messages: [{ role: 'user', content: 'hi' }] },
    runtimeSettings: { autoContinueOnMaxTokens: false },
  }, async () => {})) {
    outNoCont.push(chunk)
  }
  assert.equal(calls, 1)
  assert.equal(outNoCont.find(c => c.type === 'finish').reason.kind, 'max-tokens')
})
