import test from 'node:test'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { apply } from '../index.js'
import { ZCODE_PLAN_OVERVIEW_PATH, makeZcodePlanRoutes, projectOfficialCodingPlanCache, readLocalZcodePlanOverview } from '../src/zcode-plan.js'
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
