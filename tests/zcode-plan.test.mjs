import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { apply } from '../index.js'
import {
  ZCODE_PLAN_DEFAULT_MODEL_PATH,
  ZCODE_PLAN_MODELS_PATH,
  ZCODE_PLAN_OVERVIEW_PATH,
  ZCODE_PLAN_PREFERENCES_PATH,
  fetchOfficialPaidModelCatalog,
  makeZcodePlanRoutes,
  projectOfficialCodingPlanCache,
  projectOfficialPaidModelCatalog,
  readLocalZcodePlanOverview,
  readZcodePlanSelection,
  saveZcodePlanSelection,
} from '../src/zcode-plan.js'
import { ZCODE_PLAN_PROVIDER } from '../src/zcode-plan-provider.js'
import { createFakeContext, tempDir, waitFor, withFetch } from './helpers.mjs'

const offlineFetch = async () => { throw new Error('offline during tests') }

test('ZCode Plan projects only official paid Coding Plan availability, never gift plans or secrets', () => {
  const projected = projectOfficialCodingPlanCache({
    entryStatus: {
      updatedAt: 1_700_000_000_123,
      items: {
        'builtin:bigmodel-coding-plan': { status: 'available', secret: 'DO-NOT-LEAK-A' },
        'builtin:zai-coding-plan': { status: 'unavailable', reason: 'coding_plan_not_authenticated', accessToken: 'DO-NOT-LEAK-B' },
        'builtin:bigmodel-start-plan': { status: 'available', accessToken: 'DO-NOT-LEAK-C' },
        'builtin:zai-start-plan': { status: 'unavailable', reason: 'coding_plan_not_entitled' },
      },
    },
  })
  assert.equal(projected.cacheUpdatedAt, 1_700_000_000_123)
  assert.deepEqual(projected.providers.map(provider => [provider.provider, provider.status, provider.available]), [
    ['bigmodel', 'available', true],
    ['zai', 'unavailable', false],
  ])
  assert.equal(projected.providers[0].label, 'BigModel Coding Plan（智谱）')
  assert.equal(projected.providers[1].reasonLabel, '官方 ZCode 尚未登录此套餐')
  assert.doesNotMatch(JSON.stringify(projected), /DO-NOT-LEAK|secret|token|start-plan/i)
  const malformed = projectOfficialCodingPlanCache({ entryStatus: { items: { 'builtin:bigmodel-coding-plan': { status: 'available' } } } })
  assert.equal(malformed.cacheUpdatedAt, null)
  assert.equal(malformed.providers.length, 2, 'gift-only cache entries are never shown as paid plans')
})

test('ZCode Plan reads the official local cache read-only and distinguishes missing cache from absent ZCode', async () => {
  const dir = tempDir('zcode-plan-cache-')
  try {
    const absent = await readLocalZcodePlanOverview({ dataDir: dir.dir })
    assert.equal(absent.available, false)
    assert.equal(absent.reason, 'official_zcode_not_detected')
    assert.equal(absent.credentialStoreDetected, false)
    assert.deepEqual(absent.providers, [])

    writeFileSync(join(dir.dir, 'credentials.json'), JSON.stringify({ token: 'encrypted-secret-placeholder' }))
    const credentialsOnly = await readLocalZcodePlanOverview({ dataDir: dir.dir })
    assert.equal(credentialsOnly.available, false)
    assert.equal(credentialsOnly.reason, 'official_status_unreadable')
    assert.equal(credentialsOnly.credentialStoreDetected, true)
    assert.doesNotMatch(JSON.stringify(credentialsOnly), /encrypted-secret-placeholder/)

    writeFileSync(join(dir.dir, 'coding-plan-cache.json'), JSON.stringify({
      entryStatus: { updatedAt: 1_700_000_000_123, items: { 'builtin:bigmodel-coding-plan': { status: 'available' }, 'builtin:zai-coding-plan': { status: 'unavailable', reason: 'coding_plan_not_entitled' } } },
    }))
    const ready = await readLocalZcodePlanOverview({ dataDir: dir.dir })
    assert.equal(ready.ok, true)
    assert.equal(ready.available, true)
    assert.equal(ready.credentialStoreDetected, true)
    assert.equal(ready.providers[0].available, true)
    assert.equal(ready.providers[1].reasonLabel, '当前官方账号未开通此套餐')

    writeFileSync(join(dir.dir, 'coding-plan-cache.json'), '{ not json')
    const corrupt = await readLocalZcodePlanOverview({ dataDir: dir.dir })
    assert.equal(corrupt.available, false)
    assert.equal(corrupt.reason, 'official_status_unreadable')
    assert.doesNotMatch(corrupt.message, /SyntaxError|position|credential/)
  } finally {
    dir.cleanup()
  }
})

test('ZCode Plan route is authenticated, GET-only and returns the read-only overview', async () => {
  let called = 0
  const route = makeZcodePlanRoutes({ readOverview: async () => { called += 1; return { ok: true, available: false, reason: 'official_zcode_not_detected' } } })[0]
  assert.equal(route.kind, 'exact')
  assert.equal(route.path, ZCODE_PLAN_OVERVIEW_PATH)
  assert.equal(route.auth, 'required')
  const response = () => ({ writableEnded: false, destroyed: false, writeHead(status, headers) { this.status = status; this.headers = headers }, end(text) { this.text = text; this.writableEnded = true } })
  const get = response()
  await route.handler({ method: 'GET' }, get)
  assert.equal(get.status, 200)
  assert.equal(get.headers['cache-control'], 'no-store')
  assert.deepEqual(JSON.parse(get.text), { ok: true, available: false, reason: 'official_zcode_not_detected' })
  assert.equal(called, 1)
  const post = response()
  await route.handler({ method: 'POST' }, post)
  assert.equal(post.status, 405)
  assert.equal(called, 1)
  const failing = makeZcodePlanRoutes({ readOverview: async () => { throw new Error('simulated cache failure') } })[0]
  const errorResponse = response()
  await failing.handler({ method: 'GET' }, errorResponse)
  assert.equal(errorResponse.status, 500)
  assert.deepEqual(JSON.parse(errorResponse.text), { ok: false, error: 'simulated cache failure' })
})

test('merged host registers the separate ZCode Plan route and disposes it with the fiber', async () => {
  await withFetch(offlineFetch, async () => {
    const fake = createFakeContext({ rawConfig: { autoclaw: {}, zcode: { autoClaim: { enabled: false }, statusTool: false } }, captureWebServer: true })
    const cleanup = apply(fake.ctx, {})
    try {
      await waitFor(() => fake.state.webRoutes.some(record => record.active && record.route.path.startsWith('/api/zcode-start-plan/')), { label: 'Start Plan management routes' })
      const routes = fake.state.webRoutes.filter(record => record.active && record.route.path === ZCODE_PLAN_OVERVIEW_PATH)
      assert.equal(routes.length, 1)
      assert.equal(routes[0].route.auth, 'required')
      assert.ok(fake.state.webRoutes.filter(record => record.active && record.route.path.startsWith('/api/zcode-start-plan/')).length > 1, 'the independent Start Plan routes remain registered')
      assert.ok(fake.state.webRoutes.filter(record => record.active && record.route.path === '/api/autoclaw').length === 1, 'AutoClaw API remains registered')
    } finally {
      await cleanup()
      await fake.disposeEffects()
    }
    // The fake ctx does not model Cordis's automatic disposal of resources
    // registered inside an inject callback, so scope this assertion to the
    // two routes owned by this merged host (the vendor routes use that scope).
    assert.equal(fake.state.webRoutes.some(record => record.active && [ZCODE_PLAN_OVERVIEW_PATH, '/api/autoclaw'].includes(record.route.path)), false)
  })
})

test('saving ZCode Plan models refreshes the live DSH catalogue and adapter routes', async () => {
  const dir = tempDir('zcode-plan-live-models-')
  const fake = createFakeContext({
    rawConfig: { autoclaw: {}, zcode: { dataDir: dir.dir, autoClaim: { enabled: false }, statusTool: false } },
    captureWebServer: true,
  })
  const refreshed = []
  fake.ctx.on('llm/models-updated', provider => refreshed.push(provider))
  const cleanup = apply(fake.ctx, {})
  try {
    await waitFor(() => fake.state.webRoutes.some(record => record.active && record.route.path === ZCODE_PLAN_MODELS_PATH), { label: 'ZCode Plan models route' })
    const route = fake.state.webRoutes.find(record => record.active && record.route.path === ZCODE_PLAN_MODELS_PATH).route
    const req = Readable.from([Buffer.from(JSON.stringify({ models: ['GLM-5.4', 'GLM-5.3-Flash'] }))])
    req.method = 'POST'
    req.headers = { 'content-type': 'application/json' }
    const res = { writableEnded: false, destroyed: false, writeHead(status) { this.status = status }, end(text) { this.text = text; this.writableEnded = true } }
    await route.handler(req, res)
    assert.equal(res.status, 200)
    assert.deepEqual(JSON.parse(res.text), { ok: true, selectedModels: ['GLM-5.4', 'GLM-5.3-Flash'] })
    assert.deepEqual(refreshed, ['zcode-plan'])
    assert.deepEqual(fake.state.adapterReplaces.at(-1), [ZCODE_PLAN_PROVIDER])
  } finally {
    await cleanup()
    await fake.disposeEffects()
    dir.cleanup()
  }
})

const officialCatalogDocument = {
  revision: 52,
  config: {
    providerConfigRules: {
      providerRules: [
        { providerId: 'account:bigmodel-individual-coding-plan', config: { builtinModelIds: ['GLM-5.4', 'GLM-5.3', 'GLM-5.3-Flash'] } },
        { providerId: 'account:bigmodel-team-coding-plan', config: { builtinModelIds: ['GLM-5.4'] } },
        { providerId: 'account:zai-individual-coding-plan', config: { builtinModelIds: ['GLM-5.4', 'GLM-5.3'] } },
        { providerId: 'account:bigmodel-start-plan', config: { builtinModelIds: ['GIFT-ONLY'] } },
        { providerId: 'account:zai-offpeak-idle-plan', config: { builtinModelIds: ['OFFPEAK-ONLY'] } },
      ],
    },
    modelConfigRules: {
      builtinProviderModelRules: [
        { providerId: 'account:bigmodel-individual-coding-plan', modelId: 'GLM-5.2', config: { enabled: true } },
        { providerId: 'account:bigmodel-individual-coding-plan', modelId: 'GLM-5-Turbo', config: { enabled: true } },
        { providerId: 'account:zai-team-coding-plan', modelId: 'GLM-5-Turbo', config: { enabled: true } },
        { providerId: 'account:bigmodel-individual-coding-plan', modelId: 'DISABLED-MODEL', config: { enabled: false } },
        { providerId: 'account:bigmodel-start-plan', modelId: 'GIFT-RULE-ONLY', config: { enabled: true } },
        { providerId: 'account:zai-individual-coding-plan', modelId: 'GLM-5.3-Flash', extra: { secret: 'DO-NOT-COPY' } },
      ],
    },
  },
}

test('official paid catalogue projection keeps only paid Coding Plan model ids and provider modes', () => {
  const projected = projectOfficialPaidModelCatalog(officialCatalogDocument)
  assert.equal(projected.revision, 52)
  assert.deepEqual(projected.models.map(model => model.id), ['GLM-5.4', 'GLM-5.3', 'GLM-5.3-Flash', 'GLM-5.2', 'GLM-5-Turbo'])
  const flash = projected.models.find(model => model.id === 'GLM-5.3-Flash')
  assert.deepEqual(flash.providers, [
    { provider: 'bigmodel', modes: ['individual'] },
    { provider: 'zai', modes: ['individual'] },
  ])
  assert.doesNotMatch(JSON.stringify(projected), /GIFT|OFFPEAK|DISABLED|DO-NOT-COPY/)
  assert.throws(() => projectOfficialPaidModelCatalog({ config: {} }), /格式异常/)
})

test('official paid catalogue fetches public configs then trusted z.ai directory without credentials', async () => {
  const calls = []
  const fetchImpl = async (url, init) => {
    calls.push({ url, init })
    if (calls.length === 1) {
      return new Response(JSON.stringify({ data: { configs: { builtin_provider_config_json: 'https://cdn-zcode.z.ai/zcode/assets/catalog.json' } } }), { status: 200 })
    }
    return new Response(JSON.stringify(officialCatalogDocument), { status: 200 })
  }
  const catalog = await fetchOfficialPaidModelCatalog({ fetchImpl })
  assert.equal(catalog.ok, true)
  assert.equal(catalog.revision, 52)
  assert.match(catalog.source, /候选模型/)
  assert.equal(catalog.models.length, 5)
  assert.equal(typeof catalog.fetchedAt, 'number')
  assert.match(calls[0].url, /^https:\/\/zcode\.z\.ai\/api\/v1\/client\/configs\?/)
  assert.equal(calls[1].url, 'https://cdn-zcode.z.ai/zcode/assets/catalog.json')
  for (const call of calls) assert.equal(new Headers(call.init.headers).has('authorization'), false)
  const rejected = await fetchOfficialPaidModelCatalog({ fetchImpl: async () => new Response(JSON.stringify({ data: { configs: { builtin_provider_config_json: 'https://evil.example/catalog.json' } } }), { status: 200 }) })
    .catch(error => error)
  assert.match(rejected.message, /不在受信任的 z\.ai 域名下/)
})

test('paid model selection persists separately from the pool, deduplicates and rejects malformed input', async () => {
  const dir = tempDir('zcode-plan-selection-')
  try {
    assert.deepEqual(await readZcodePlanSelection({ dataDir: dir.dir }), [])
    assert.deepEqual(await saveZcodePlanSelection([' GLM-5.4 ', 'GLM-5.3', 'GLM-5.4'], { dataDir: dir.dir }), ['GLM-5.4', 'GLM-5.3'])
    assert.deepEqual(await readZcodePlanSelection({ dataDir: dir.dir }), ['GLM-5.4', 'GLM-5.3'])
    assert.equal(JSON.parse(readFileSync(join(dir.dir, 'zcode-plan-selection.json'), 'utf8')).version, 1)
    await assert.rejects(() => saveZcodePlanSelection('GLM-5.4', { dataDir: dir.dir }), /格式无效/)
    await assert.rejects(() => saveZcodePlanSelection(['valid', ''], { dataDir: dir.dir }), /格式无效/)
    writeFileSync(join(dir.dir, 'zcode-plan-selection.json'), '{ broken json')
    assert.deepEqual(await readZcodePlanSelection({ dataDir: dir.dir }), [])
  } finally {
    dir.cleanup()
  }
})

test('ZCode Plan models route reads official candidates, saves selection and isolates catalogue failures', async () => {
  const dir = tempDir('zcode-plan-models-route-')
  const makeResponse = () => ({ writableEnded: false, destroyed: false, writeHead(status, headers) { this.status = status; this.headers = headers }, end(text) { this.text = text; this.writableEnded = true } })
  const request = (method, body, contentType = 'application/json') => {
    const req = Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))])
    req.method = method
    req.headers = body === undefined ? {} : { 'content-type': contentType }
    return req
  }
  try {
    const catalog = { ok: true, source: '官方公开客户端模型目录（候选模型，不代表账号实时权益）', fetchedAt: 123, revision: 52, models: [{ id: 'GLM-5.4', name: 'GLM-5.4', providers: [{ provider: 'bigmodel', modes: ['individual'] }] }] }
    const routes = makeZcodePlanRoutes({ dataDir: dir.dir, fetchCatalog: async () => catalog, readOverview: async () => ({ ok: true, available: false, reason: 'official_zcode_not_detected' }) })
    assert.deepEqual(routes.map(route => route.path), [ZCODE_PLAN_OVERVIEW_PATH, ZCODE_PLAN_MODELS_PATH, ZCODE_PLAN_PREFERENCES_PATH, ZCODE_PLAN_DEFAULT_MODEL_PATH])
    const modelsRoute = routes[1]
    assert.equal(modelsRoute.auth, 'required')
    const emptyGet = makeResponse()
    await modelsRoute.handler(request('GET'), emptyGet)
    assert.equal(emptyGet.status, 200)
    assert.deepEqual(JSON.parse(emptyGet.text), { ok: true, catalog, selectedModels: [] })

    const wrongType = makeResponse()
    await modelsRoute.handler(request('POST', { models: ['GLM-5.4'] }, 'text/plain'), wrongType)
    assert.equal(wrongType.status, 415)
    const malformed = makeResponse()
    await modelsRoute.handler(request('POST', { models: ['GLM-5.4', 42] }), malformed)
    assert.equal(malformed.status, 400)
    const saved = makeResponse()
    await modelsRoute.handler(request('POST', { models: ['GLM-5.4', 'GLM-5.3'] }), saved)
    assert.equal(saved.status, 200)
    assert.deepEqual(JSON.parse(saved.text), { ok: true, selectedModels: ['GLM-5.4', 'GLM-5.3'] })
    assert.deepEqual(await readZcodePlanSelection({ dataDir: dir.dir }), ['GLM-5.4', 'GLM-5.3'])

    const getAfterSave = makeResponse()
    await modelsRoute.handler(request('GET'), getAfterSave)
    assert.deepEqual(JSON.parse(getAfterSave.text).selectedModels, ['GLM-5.4', 'GLM-5.3'])
    const failing = makeZcodePlanRoutes({ dataDir: dir.dir, fetchCatalog: async () => { throw new Error('offline catalogue') } })[1]
    const degraded = makeResponse()
    await failing.handler(request('GET'), degraded)
    assert.equal(degraded.status, 200)
    const body = JSON.parse(degraded.text)
    assert.equal(body.ok, true)
    assert.equal(body.catalog.ok, false)
    assert.match(body.catalog.error, /offline catalogue/)
    assert.deepEqual(body.selectedModels, ['GLM-5.4', 'GLM-5.3'])
    const wrongMethod = makeResponse()
    await modelsRoute.handler(request('DELETE'), wrongMethod)
    assert.equal(wrongMethod.status, 405)
  } finally {
    dir.cleanup()
  }
})
