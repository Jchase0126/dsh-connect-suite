/**
 * 官方实时额度 / 主动重置只读状态 / Start Plan 预览的专项测试。
 *
 * 协议形状取自官方 ZCode 4.2.1 构建产物（quota/limit、coding-plan/reset/status、
 * client/configs.startPlanPreview）；这里用假 fetch 固定请求头、业务码与降级语义。
 * 重点：
 * 1. 实时额度用原始 zcode JWT；主动重置才用 Bearer + BigModel 双凭据；
 * 2. 重置接口只允许 GET /status，本模块没有任何 /use 路径；
 * 3. 两项查询独立容错，缺一项不能拖垮另一项；
 * 4. Start Plan 预览只是套餐展示，不等同于可领取活动。
 */

import test from 'node:test'
import assert from 'node:assert/strict'

import {
  normalizeQuotaLimits,
  fetchQuotaLimits,
  normalizeResetStatus,
  fetchCodingPlanResetStatus,
  fetchStartPlanPreview,
  fetchBalance,
} from '../lib/upstream-api.js'
import { makeManageRoutes, isPaidCodingPlanQuota } from '../lib/manage-routes.js'

const jsonResponse = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json' },
})
const headerOf = (headers, name) => {
  const target = name.toLowerCase()
  for (const [key, value] of Object.entries(headers ?? {})) {
    if (key.toLowerCase() === target) return value
  }
  return undefined
}
const credential = Object.freeze({
  zcode_jwt: 'ZCODE_RAW_JWT',
  bigmodel_access_token: 'BIGMODEL_ACCESS_TOKEN',
  device_mid: 'DEVICE_MID_FOR_TEST',
  app_version: '4.2.1',
})

test('normalizeQuotaLimits: 已用百分比换算剩余、秒/毫秒重置时间与字符串数字', () => {
  const out = normalizeQuotaLimits({
    code: 0,
    data: {
      limits: [
        {
          type: 'TOKENS_LIMIT', unit: 3, number: 1000, usage: 250, currentValue: 260,
          remaining: 750, percentage: 25.5, nextResetTime: 1_760_000_000_000,
          usageDetails: [
            { modelCode: 'glm-5', displayName: 'GLM-5', usage: 120 },
            { model_code: 'glm-5-flash', display_name: 'GLM-5-Flash', usage: '3' },
            null,
          ],
        },
        { type: 'TOKENS_LIMIT', unit: 6, number: '100', currentValue: '30', nextResetTime: 1_760_000_000 },
        { type: 'TOKENS_LIMIT', number: '100', remaining: '25' },
        { type: 'TIME_LIMIT', unit: 5, number: 80, usage: 5, percentage: 150, nextResetTime: 0 },
        { type: 'UNKNOWN', remaining: 'bad', percentage: 'abc', usageDetails: 'not-an-array' },
      ],
    },
  })
  assert.equal(out.length, 5)
  assert.deepEqual(out[0], {
    type: 'TOKENS_LIMIT', unit: 3, number: 1000, usage: 250, currentValue: 260,
    remaining: 750, percentage: 25.5, remainingPercent: 74.5,
    nextResetTime: 1_760_000_000_000,
    usageDetails: [
      { modelCode: 'glm-5', displayName: 'GLM-5', usage: 120 },
      { modelCode: 'glm-5-flash', displayName: 'GLM-5-Flash', usage: 3 },
    ],
  })
  assert.equal(out[1].remainingPercent, null, '缺 percentage 且缺 remaining 时不臆造剩余比例')
  assert.equal(out[1].currentValue, 30)
  assert.equal(out[1].usage, null)
  assert.equal(out[1].nextResetTime, 1_760_000_000_000, '秒级时间戳统一为毫秒')
  assert.equal(out[2].remainingPercent, 25, '缺 percentage 时用 remaining / number')
  assert.equal(out[3].percentage, 100, '已用超过 100 要 clamp')
  assert.equal(out[3].remainingPercent, 0)
  assert.equal(out[3].nextResetTime, null, '0 重置时间视为未知')
  assert.equal(out[4].remainingPercent, null)
  assert.equal(out[4].usageDetails.length, 0)
})

test('normalizeQuotaLimits: 无 limits 数组时返回 undefined，空数组是合法响应', () => {
  assert.equal(normalizeQuotaLimits(null), undefined)
  assert.equal(normalizeQuotaLimits({ data: null }), undefined)
  assert.equal(normalizeQuotaLimits({ code: 0, data: {} }), undefined)
  assert.equal(normalizeQuotaLimits({ code: 0, data: { limits: 'no' } }), undefined)
  assert.deepEqual(normalizeQuotaLimits({ code: 0, data: { limits: [] } }), [])
})

test('fetchQuotaLimits: 按渠道走 bigmodel.cn / api.z.ai，authorization 用平台业务凭据', async () => {
  const seen = []
  const fetchImpl = async (url, init) => {
    seen.push({ url: String(url), init })
    return jsonResponse({
      code: 200,
      success: true,
      data: {
        limits: [
          { type: 'CREDIT_LIMIT', unit: 3, number: 5, usage: 2000, currentValue: 702, remaining: 1297, percentage: 35, nextResetTime: 1_760_000_100_000 },
          { type: 'CREDIT_LIMIT', unit: 6, number: 1, usage: 10000, currentValue: 2140, remaining: 7859, percentage: 21, nextResetTime: 1_760_600_100_000 },
        ],
        level: 'lite',
      },
    })
  }
  const cnResult = await fetchQuotaLimits({ ...credential, login_channel: 'bigmodel' }, fetchImpl)
  assert.equal(seen[0].url, 'https://bigmodel.cn/api/monitor/usage/quota/limit')
  assert.equal(seen[0].init.method, 'GET')
  assert.equal(headerOf(seen[0].init.headers, 'authorization'), 'BIGMODEL_ACCESS_TOKEN')
  assert.match(String(headerOf(seen[0].init.headers, 'x-device-mid')), /DEVICE_MID_FOR_TEST/)
  assert.equal(cnResult.limits.length, 2)
  assert.equal(cnResult.limits[0].remainingPercent, 65)
  assert.equal(cnResult.limits[1].remainingPercent, 79)
  assert.equal(typeof cnResult.fetchedAt, 'number')

  const intlResult = await fetchQuotaLimits({ ...credential, login_channel: 'zai' }, fetchImpl)
  assert.equal(seen[1].url, 'https://api.z.ai/api/monitor/usage/quota/limit')
  assert.equal(headerOf(seen[1].init.headers, 'authorization'), 'BIGMODEL_ACCESS_TOKEN')
  assert.equal(intlResult.limits.length, 2)
})

test('fetchQuotaLimits: 缺登录、网络失败、上游业务失败、坏响应都抛可读中文错误', async () => {
  let called = 0
  const neverFetch = async () => { called += 1; throw new Error('不应发请求') }
  await assert.rejects(() => fetchQuotaLimits({}, neverFetch), /缺少平台业务凭据/)
  await assert.rejects(() => fetchQuotaLimits({ zcode_jwt: 'jwt-only' }, neverFetch), /缺少平台业务凭据/)
  assert.equal(called, 0)

  await assert.rejects(
    () => fetchQuotaLimits(credential, async () => { throw new Error('boom') }),
    /额度查询网络失败：boom/,
  )
  await assert.rejects(
    () => fetchQuotaLimits(credential, async () => jsonResponse({ code: 401, msg: 'token expired' }, 401)),
    /token expired/,
  )
  await assert.rejects(
    () => fetchQuotaLimits(credential, async () => jsonResponse({ success: false, message: 'rate denied' })),
    /rate denied/,
  )
  await assert.rejects(
    () => fetchQuotaLimits(credential, async () => jsonResponse({ code: 500, msg: '' }, 500)),
    /额度查询失败（HTTP 500）/,
  )
  await assert.rejects(
    () => fetchQuotaLimits(credential, async () => new Response('<html>oops</html>', { status: 200 })),
    /无法解析的响应/,
  )
  await assert.rejects(
    () => fetchQuotaLimits(credential, async () => jsonResponse({ code: 0, data: {} })),
    /缺少 limits/,
  )
})

test('normalizeResetStatus: 官方 snake_case，过期时间升序转毫秒并保留历史', () => {
  const out = normalizeResetStatus({
    code: 200,
    data: {
      available_five_hour_resets: [{ expire_at: 1_760_000_200 }, { expire_at: 1_760_000_100 }, { expire_at: 'bad' }],
      available_week_resets: [{ expire_at: 1_761_000_000 }],
      latest_five_hour_reset_history: { used_at: 1_760_000_000 },
      latest_week_reset_history: null,
      has_unread_history: true,
    },
  })
  assert.deepEqual(out, {
    fiveHour: { available: [1_760_000_100_000, 1_760_000_200_000], lastUsedAt: 1_760_000_000_000 },
    week: { available: [1_761_000_000_000], lastUsedAt: null },
    hasUnreadHistory: true,
  })
})

test('normalizeResetStatus: 兼容 camelCase、毫秒输入、空次数与无法识别的 data', () => {
  const out = normalizeResetStatus({
    data: {
      availableFiveHourResets: [1_760_000_300_000],
      availableWeekResets: [],
      latestFiveHourResetHistory: { usedAt: 1_760_000_400_000 },
      latestWeekResetHistory: { usedAt: 1_760_000_500_000 },
      hasUnreadHistory: false,
    },
  })
  assert.deepEqual(out, {
    fiveHour: { available: [1_760_000_300_000], lastUsedAt: 1_760_000_400_000 },
    week: { available: [], lastUsedAt: 1_760_000_500_000 },
    hasUnreadHistory: false,
  })
  assert.equal(normalizeResetStatus(null), undefined)
  assert.equal(normalizeResetStatus({ data: [] }), undefined)
  assert.equal(normalizeResetStatus({ data: { foo: 'bar' } }), undefined)
})

test('fetchCodingPlanResetStatus: 双凭据头 + 只调用 GET /status，成功归一', async () => {
  let seen
  const fetchImpl = async (url, init) => {
    seen = { url: String(url), init }
    return jsonResponse({
      code: 200,
      data: {
        available_five_hour_resets: [{ expire_at: 1_760_000_100 }],
        available_week_resets: [],
        latest_five_hour_reset_history: null,
        latest_week_reset_history: { used_at: 1_750_000_000 },
        has_unread_history: false,
      },
    })
  }
  const result = await fetchCodingPlanResetStatus(credential, fetchImpl)
  assert.equal(seen.url, 'https://zcode.z.ai/api/v1/coding-plan/reset/status')
  assert.equal(seen.init.method, 'GET')
  assert.equal(seen.url.includes('/use'), false, '只读查询不得碰消耗机会的 /use')
  assert.equal(headerOf(seen.init.headers, 'authorization'), 'Bearer ZCODE_RAW_JWT')
  assert.equal(headerOf(seen.init.headers, 'x-bigmodel-authorization'), 'BIGMODEL_ACCESS_TOKEN')
  assert.equal(headerOf(seen.init.headers, 'bigmodel-target-type'), 'PERSONAL')
  assert.equal(result.ok, true)
  assert.deepEqual(result.fiveHour.available, [1_760_000_100_000])
  assert.equal(result.week.lastUsedAt, 1_750_000_000_000)
})

test('fetchCodingPlanResetStatus: 缺凭据不发请求；网络/HTTP/业务码/格式错误结构化降级', async () => {
  let called = 0
  const neverFetch = async () => { called += 1; throw new Error('不应发请求') }
  assert.deepEqual(await fetchCodingPlanResetStatus({}, neverFetch), {
    ok: false, reason: 'missing_login', error: '缺少 ZCode 登录凭据，请先重新登录',
  })
  assert.deepEqual(await fetchCodingPlanResetStatus({ zcode_jwt: 'jwt-only' }, neverFetch), {
    ok: false, reason: 'missing_bigmodel_credential', error: '当前账号缺少 BigModel 访问凭据，无法查询主动重置次数',
  })
  assert.equal(called, 0)

  const network = await fetchCodingPlanResetStatus(credential, async () => { throw new Error('offline') })
  assert.equal(network.ok, false)
  assert.equal(network.reason, 'network')
  assert.match(network.error, /offline/)

  const badJson = await fetchCodingPlanResetStatus(credential, async () => new Response('oops', { status: 200 }))
  assert.equal(badJson.ok, false)
  assert.equal(badJson.reason, 'invalid_response')

  const upstream = await fetchCodingPlanResetStatus(credential, async () => jsonResponse({ code: 403, msg: '团队套餐不支持' }, 403))
  assert.equal(upstream.ok, false)
  assert.equal(upstream.reason, 'upstream')
  assert.equal(upstream.error, '团队套餐不支持')

  const business = await fetchCodingPlanResetStatus(credential, async () => jsonResponse({ success: false, message: 'denied' }))
  assert.equal(business.reason, 'upstream')
  assert.equal(business.error, 'denied')

  const shape = await fetchCodingPlanResetStatus(credential, async () => jsonResponse({ code: 200, data: { foo: 'bar' } }))
  assert.equal(shape.ok, false)
  assert.equal(shape.reason, 'invalid_response')
})

test('fetchStartPlanPreview: 读取 client/configs 并只保留官方字段，缺失与失败可区分', async () => {
  const calls = []
  const preview = {
    planId: 'zcode-start-plan-preview',
    name: 'Start Plan Preview',
    extra: 'drop-me',
    entitlements: [
      { grantUnits: 300_000_000, meter: 'tokens', period: 'monthly', showName: 'GLM-5.3', unitType: 'tokens', ignored: true },
      { grantUnits: '300000000', meter: 'tokens', period: 'monthly', showName: 'string grant', unitType: 'tokens' },
      null,
    ],
  }
  const fetchImpl = async (url, init) => {
    calls.push({ url: String(url), init })
    return jsonResponse({ code: 0, data: { configs: { startPlanPreview: preview }, builtinModels: {} } })
  }
  const result = await fetchStartPlanPreview(credential, fetchImpl)
  assert.equal(calls.length, 1)
  assert.match(calls[0].url, /\/api\/v1\/client\/configs\?/)
  assert.match(calls[0].url, /app_version=4\.2\.1/)
  assert.match(calls[0].url, /platform=unknown/)
  assert.deepEqual(result, {
    planId: 'zcode-start-plan-preview',
    name: 'Start Plan Preview',
    entitlements: [{ grantUnits: 300_000_000, meter: 'tokens', period: 'monthly', showName: 'GLM-5.3', unitType: 'tokens' }],
  })

  assert.equal(await fetchStartPlanPreview(credential, async () => jsonResponse({ code: 0, data: { configs: {} } })), null)
  assert.equal(await fetchStartPlanPreview(credential, async () => jsonResponse({ code: 0, data: { configs: { startPlanPreview: 'bad' } } })), null)
  assert.equal(await fetchStartPlanPreview(credential, async () => jsonResponse({ code: 500 }, 500)), undefined)
  assert.equal(await fetchStartPlanPreview(credential, async () => { throw new Error('offline') }), undefined)
})

/** 极简 req/res 桩。 */
function makeReqRes({ method = 'GET', url = '/' } = {}) {
  const req = {
    method,
    url,
    socket: { remoteAddress: '127.0.0.1' },
    headers: { host: '127.0.0.1:58962', 'content-type': 'application/json' },
    on() { return req },
    destroy() {},
  }
  let captured
  let status = 200
  const res = {
    writableEnded: false,
    destroyed: false,
    writeHead(code) { status = code },
    end(text) { res.writableEnded = true; captured = text },
    get body() { return captured === undefined ? undefined : JSON.parse(captured) },
    get status() { return status },
  }
  return { req, res }
}

const pool = {
  list({ withCredentials } = {}) {
    return [{
      id: 'acc-1', nickname: 'ACC', user_id: 'u1', enabled: true, added_at: 1, model_rate_limits: {},
      ...(withCredentials === true ? { credential } : {}),
    }]
  },
  get() { return undefined },
}

async function callRoute(routes, path, options) {
  const route = routes.find((item) => item.path === path)
  assert.ok(route, `未注册路由 ${path}`)
  const { req, res } = makeReqRes(options)
  await route.handler(req, res)
  return res
}

test('/usage: 默认装配真实查询函数，额度与主动重置都返回；响应不泄露凭据', async () => {
  const seen = []
  const fakeFetch = async (url, init) => {
    const target = String(url)
    seen.push(target)
    if (target.includes('/api/monitor/usage/quota/limit')) {
      return jsonResponse({ code: 0, data: { limits: [{ type: 'TOKENS_LIMIT', unit: 3, number: 1000, usage: 250, percentage: 25, nextResetTime: 1_760_000_100_000 }] } })
    }
    if (target.includes('/api/v1/coding-plan/reset/status')) {
      return jsonResponse({ code: 200, data: { available_five_hour_resets: [{ expire_at: 1_760_000_200 }], available_week_resets: [], latest_five_hour_reset_history: null, latest_week_reset_history: null, has_unread_history: false } })
    }
    throw new Error(`未预期 URL：${target}`)
  }
  const routes = makeManageRoutes({
    pool,
    client: {},
    fetchBalance: async () => undefined,
    // 路由真实调用新函数，只把网络层替换成 mock（函数签名带 fetchImpl）。
    fetchQuotaLimits: (cred) => fetchQuotaLimits(cred, fakeFetch),
    fetchResetStatus: (cred) => fetchCodingPlanResetStatus(cred, fakeFetch),
    settings: {},
    log: () => {},
  })
  const res = await callRoute(routes, '/api/zcode-start-plan/usage', { url: '/api/zcode-start-plan/usage?id=acc-1' })
  assert.equal(res.status, 200)
  assert.equal(res.body.ok, true)
  assert.equal(res.body.id, 'acc-1')
  assert.equal(res.body.quota.ok, true)
  assert.equal(res.body.quota.limits[0].remainingPercent, 75)
  assert.equal(res.body.reset.ok, true)
  assert.deepEqual(res.body.reset.fiveHour.available, [1_760_000_200_000])
  assert.equal(seen.filter((url) => url.includes('/reset/use')).length, 0, '只读接口绝不消耗主动重置')
  const raw = JSON.stringify(res.body)
  assert.equal(raw.includes('ZCODE_RAW_JWT'), false)
  assert.equal(raw.includes('BIGMODEL_ACCESS_TOKEN'), false)
  assert.equal(raw.includes('DEVICE_MID_FOR_TEST'), false)
})

test('/usage: 两个上游互相隔离，一侧抛错另一侧仍成功；账号不存在 404', async () => {
  const routes = makeManageRoutes({
    pool,
    client: {},
    fetchBalance: async () => undefined,
    fetchQuotaLimits: async () => { throw new Error('quota exploded') },
    fetchResetStatus: async () => ({ ok: true, fiveHour: { available: [1], lastUsedAt: null }, week: { available: [], lastUsedAt: null }, hasUnreadHistory: false }),
    settings: {},
    log: () => {},
  })
  const res = await callRoute(routes, '/api/zcode-start-plan/usage', { url: '/api/zcode-start-plan/usage?id=acc-1' })
  assert.equal(res.status, 200)
  assert.deepEqual(res.body.quota, { ok: false, error: 'quota exploded' })
  assert.equal(res.body.reset.ok, true)

  const reverseRoutes = makeManageRoutes({
    pool,
    client: {},
    fetchBalance: async () => undefined,
    fetchQuotaLimits: async () => ({ limits: [], fetchedAt: 123 }),
    fetchResetStatus: async () => { throw new Error('reset exploded') },
    settings: {},
    log: () => {},
  })
  const reverse = await callRoute(reverseRoutes, '/api/zcode-start-plan/usage', { url: '/api/zcode-start-plan/usage?id=acc-1' })
  assert.deepEqual(reverse.body.quota, { ok: true, limits: [], fetchedAt: 123 })
  assert.deepEqual(reverse.body.reset, { ok: false, reason: 'failed', error: 'reset exploded' })

  const missing = await callRoute(routes, '/api/zcode-start-plan/usage', { url: '/api/zcode-start-plan/usage?id=nope' })
  assert.equal(missing.status, 404)
  assert.equal(missing.body.ok, false)
  assert.match(missing.body.error, /账号不存在/)
})

test('fetchBalance: 保留已领取 Start Plan 的真实套餐、用量、周期与到期时间', async () => {
  const serverTime = 1_760_000_000
  const endsAt = serverTime + 86_400
  const balance = await fetchBalance({ zcode_jwt: 'jwt', device_mid: 'mid' }, async () => jsonResponse({
    code: 0,
    data: {
      server_time: serverTime,
      plans: [
        {
          plan_id: 'zcode-v3-start-plan',
          user_plan_id: 'user-plan-1',
          name: 'Start Plan',
          status: 'active',
          starts_at: serverTime - 3_600,
          ends_at: endsAt,
          entitlements: [{ entitlement_id: 'ent-1', show_name: 'GLM-5.3', unit_type: 'tokens', period: 'daily', grant_units: 300_000_000, effective_at: serverTime - 3_600 }],
        },
        { plan_id: 'other-plan', user_plan_id: 'user-plan-2', name: '其他套餐', status: 'active', ends_at: endsAt, entitlements: [] },
      ],
      balances: [
        { bucket_id: 'bucket-1', plan_id: 'zcode-v3-start-plan', user_plan_id: 'user-plan-1', show_name: 'GLM-5.3', unit_type: 'tokens', total_units: 300_000_000, used_units: 30_000_000, remaining_units: 270_000_000, available_units: 270_000_000, period_start: serverTime - 3_600, period_end: endsAt },
        { bucket_id: 'bucket-2', plan_id: 'other-plan', show_name: '其他套餐', unit_type: 'tokens', total_units: 1_000, used_units: 200, remaining_units: 800, available_units: 800 },
      ],
    },
  }))
  assert.equal(balance.startPlan.active, true)
  assert.deepEqual(balance.startPlan.plans.map(plan => plan.planId), ['zcode-v3-start-plan'])
  assert.equal(balance.startPlan.plans[0].endsAt, endsAt * 1000)
  assert.deepEqual(balance.startPlan.balances.map(bucket => bucket.bucketId), ['bucket-1'])
  const bucket = balance.startPlan.balances[0]
  assert.equal(bucket.usedUnits, 30_000_000)
  assert.equal(bucket.remainingUnits, 270_000_000)
  assert.equal(bucket.periodEnd, endsAt * 1000)
  assert.equal(bucket.expiresAt, endsAt * 1000, '余额未单独返回到期时间时继承所属套餐的 ends_at')
  // Start Plan 账号池只汇总赠送额度；同一账号下的付费套餐桶不能混入。
  assert.deepEqual(balance.buckets.map(bucket => bucket.planId), ['zcode-v3-start-plan'])
  assert.equal(balance.buckets[0].userPlanId, 'user-plan-1')
  assert.equal(balance.remaining, 270_000_000)
  assert.equal(balance.total, 300_000_000)
})

test('活动只返回余额时，按明确赠送 ID 显示，不混入付费桶或虚构已用量', async () => {
  const balance = await fetchBalance({ zcode_jwt: 'jwt', device_mid: 'mid' }, async () => jsonResponse({
    code: 0, data: { plans: [], balances: [
      { plan_id: 'zcode-v3-start-plan-1231-test', total_units: 100000000, remaining_units: 90000000, expires_at: 1800000000 },
      { plan_id: 'coding-plan', total_units: 999 },
    ] },
  }))
  assert.equal(balance.startPlan.balances.length, 1)
  assert.equal(balance.startPlan.balances[0].expiresAt, 1800000000000)
  assert.equal(balance.startPlan.balances[0].usedUnits, undefined)
})

test('fetchBalance: 没有 Start Plan 时不把其它付费套餐误标为 Start Plan 实际用量', async () => {
  const balance = await fetchBalance({ zcode_jwt: 'jwt', device_mid: 'mid' }, async () => jsonResponse({
    code: 0,
    data: {
      server_time: 1_760_000_000,
      plans: [{ plan_id: 'coding-plan-pro', user_plan_id: 'paid-1', name: 'Coding Plan Pro', status: 'active', ends_at: 1_760_086_400 }],
      balances: [{ bucket_id: 'paid-bucket', plan_id: 'coding-plan-pro', user_plan_id: 'paid-1', show_name: 'GLM-5.3', total_units: 1_000, used_units: 200, remaining_units: 800, available_units: 800 }],
    },
  }))
  assert.deepEqual(balance.startPlan.plans, [])
  assert.deepEqual(balance.startPlan.balances, [])
  assert.equal(balance.startPlan.active, false)
  assert.deepEqual(balance.buckets, [])
  assert.equal(balance.remaining, 0, '付费 Coding Plan 的额度绝不能进入 Start Plan 账号池')
  assert.equal(balance.total, 0)
})

test('付费账号分类：CREDIT_LIMIT 的 5h/周限额归 ZCode Plan，Start Plan 额度类型与未知形状不误判', () => {
  assert.equal(isPaidCodingPlanQuota({ limits: [{ type: 'CREDIT_LIMIT', unit: 3, number: 5, usage: 2000 }] }), true)
  assert.equal(isPaidCodingPlanQuota({ limits: [{ type: 'CREDIT_LIMIT', unit: 6, number: 1 }] }), true)
  assert.equal(isPaidCodingPlanQuota({ limits: [{ type: 'TOKENS_LIMIT', unit: 3, number: 2000, usage: 2000 }] }), false)
  assert.equal(isPaidCodingPlanQuota({ limits: [{ type: 'TIME_LIMIT', unit: 5, number: 1 }] }), false)
  assert.equal(isPaidCodingPlanQuota({ limits: [{ type: 'CREDIT_LIMIT', unit: 3, number: 0 }] }), false)
  assert.equal(isPaidCodingPlanQuota(undefined), false)
})

test('/paid-accounts: 只返回已识别的付费账号并脱敏，查询失败保持未知', async () => {
  const mixedPool = {
    list({ withCredentials } = {}) {
      return [
        { id: 'paid-1', nickname: 'Paid', user_id: 'u1', enabled: true, added_at: 1, model_rate_limits: {}, ...(withCredentials === true ? { credential: { ...credential, login_channel: 'bigmodel' } } : {}) },
        { id: 'gift-1', nickname: 'Gift', user_id: 'u2', enabled: true, added_at: 2, model_rate_limits: {}, ...(withCredentials === true ? { credential: { ...credential, login_channel: 'zai' } } : {}) },
        { id: 'unknown-1', nickname: 'Unknown', user_id: 'u3', enabled: true, added_at: 3, model_rate_limits: {}, ...(withCredentials === true ? { credential: { ...credential, login_channel: 'zai' } } : {}) },
      ]
    },
  }
  const routes = makeManageRoutes({
    pool: mixedPool,
    client: {},
    fetchQuotaLimits: async (cred) => {
      if (cred.login_channel === 'zai') throw new Error('offline')
      return { limits: [{ type: 'CREDIT_LIMIT', unit: 3, number: 5, usage: 2000, remaining: 2000, percentage: 0, remainingPercent: 100 }, { type: 'CREDIT_LIMIT', unit: 6, number: 1, usage: 10000, remaining: 7859, percentage: 21, remainingPercent: 79 }], fetchedAt: 1 }
    },
    settings: {},
    log: () => {},
  })
  const res = await callRoute(routes, '/api/zcode-start-plan/paid-accounts', { url: '/api/zcode-start-plan/paid-accounts' })
  assert.equal(res.status, 200)
  assert.equal(res.body.ok, true)
  assert.equal(res.body.total, 3)
  assert.equal(res.body.unknown, 2)
  assert.equal(res.body.accounts.length, 1)
  assert.equal(res.body.accounts[0].id, 'paid-1')
  assert.equal(res.body.accounts[0].limits.length, 2)
  const raw = JSON.stringify(res.body)
  assert.equal(raw.includes('ZCODE_RAW_JWT'), false)
  assert.equal(raw.includes('BIGMODEL_ACCESS_TOKEN'), false)
  assert.equal(raw.includes('DEVICE_MID_FOR_TEST'), false)
})
