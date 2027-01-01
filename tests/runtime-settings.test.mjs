import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

import {
  DEFAULT_RUNTIME_SETTINGS,
  parseAutoCompactThreshold,
  resolveEffectiveContextWindow,
  resolveEffectiveMaxTokens,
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
    assert.equal(getBody.preview.paidEffectiveWindow, 64_000)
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
    assert.equal(okBody.preview.paidEffectiveWindow, 89_600)
    assert.equal(refreshed, 1)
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
    assert.equal(models[0].context.contextWindow, 64_000)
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
