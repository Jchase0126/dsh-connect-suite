import test from 'node:test'
import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  ZCODE_PLAN_DEFAULT_MODEL_PATH,
  ZCODE_PLAN_PREFERENCES_PATH,
  makeZcodePlanRoutes,
  saveZcodePlanSelection,
} from '../src/zcode-plan.js'
import { tempDir } from './helpers.mjs'

function setup(dir, extra = {}) {
  let refreshCount = 0
  const routes = makeZcodePlanRoutes({ dataDir: dir.dir, ...(extra.onPreferencesSaved === false ? {} : { onPreferencesSaved: () => { refreshCount += 1 } }), ...extra })
  const preferences = routes.find(route => route.path === ZCODE_PLAN_PREFERENCES_PATH)
  const defaults = routes.find(route => route.path === ZCODE_PLAN_DEFAULT_MODEL_PATH)
  return { preferences, defaults, refreshCount: () => refreshCount }
}
const response = () => ({ writableEnded: false, destroyed: false, writeHead(status, headers) { this.status = status; this.headers = headers }, end(text) { this.text = text; this.writableEnded = true } })
const request = (method, body, contentType = 'application/json') => {
  const req = Readable.from(body === undefined ? [] : [Buffer.from(typeof body === 'string' ? body : JSON.stringify(body))])
  req.method = method
  req.headers = body === undefined ? {} : { 'content-type': contentType }
  return req
}
async function invoke(route, method, body, type) {
  const res = response()
  await route.handler(request(method, body, type), res)
  return { status: res.status, body: JSON.parse(res.text) }
}

test('偏好路由：会话鉴权、严格校验、持久化回读与刷新通知；读写失败不伪装成功', async () => {
  const dir = tempDir('zcode-plan-preferences-route-')
  try {
    const { preferences: route, refreshCount } = setup(dir)
    assert.equal(route.kind, 'exact')
    assert.equal(route.auth, 'required')
    assert.deepEqual(await invoke(route, 'GET'), { status: 200, body: { ok: true, preferences: { defaultReasoningEffort: 'auto', responseDetail: 'model' } } })
    for (const method of ['PUT', 'DELETE']) assert.equal((await invoke(route, method)).status, 405)
    assert.equal((await invoke(route, 'POST', { responseDetail: 'concise' }, 'text/plain')).status, 415)
    for (const bad of [{}, { defaultReasoningEffort: 'medium' }, { responseDetail: 'verbose' }, { defaultReasoningEffort: null }, { extra: 'x' }, {}, []]) {
      if (typeof bad === 'object' && !(bad instanceof Array) && Object.keys(bad).length === 0) continue
      const result = await invoke(route, 'POST', bad)
      assert.equal(result.status, 400, JSON.stringify(bad))
      assert.equal(result.body.ok, false)
      assert.match(result.body.error, /defaultReasoningEffort.*responseDetail/)
    }
    assert.equal((await invoke(route, 'POST', '{ broken', 'application/json')).status, 400)
    assert.equal(refreshCount(), 0)

    const partial = { defaultReasoningEffort: 'high' }
    const saved = await invoke(route, 'POST', partial, 'application/json; charset=utf-8')
    assert.equal(saved.status, 200)
    assert.deepEqual(saved.body, { ok: true, preferences: { defaultReasoningEffort: 'high', responseDetail: 'model' } })
    assert.equal(refreshCount(), 1)
    assert.deepEqual((await invoke(route, 'GET')).body.preferences, saved.body.preferences)
    assert.equal(JSON.parse(readFileSync(join(dir.dir, 'zcode-plan-preferences.json'), 'utf8')).defaultReasoningEffort, 'high')

    const full = { defaultReasoningEffort: 'max', responseDetail: 'detailed' }
    assert.deepEqual((await invoke(route, 'POST', full)).body.preferences, full)
    assert.equal(refreshCount(), 2)
    assert.deepEqual((await invoke(route, 'GET')).body.preferences, full)
  } finally { dir.cleanup() }
})

test('偏好路由：拒绝值不经保存；写入失败/非法读回均安全返回 500，通知异常不回滚保存', async () => {
  let saves = 0
  const invalid = setup({ dir: 'unused' }, { readPreferences: async () => ({ extra: 1 }), savePreferences: async () => { saves += 1 } })
  assert.deepEqual(await invoke(invalid.preferences, 'GET'), { status: 500, body: { ok: false, error: '读取 ZCode Plan 偏好设置失败：设置文件格式无效。' } })
  assert.equal((await invoke(invalid.preferences, 'POST', { defaultReasoningEffort: 'bad' })).status, 400)
  assert.equal(saves, 0, 'invalid input never reaches the persistence layer')
  const throwingRead = setup({ dir: 'unused' }, { readPreferences: async () => { throw new Error('secret path') } })
  const readFailed = await invoke(throwingRead.preferences, 'GET')
  assert.equal(readFailed.status, 500)
  assert.doesNotMatch(JSON.stringify(readFailed), /secret path/)

  let notified = 0
  const failNotify = setup({ dir: 'unused' }, {
    readPreferences: async () => ({ defaultReasoningEffort: 'low', responseDetail: 'concise' }),
    savePreferences: async normalized => normalized,
    onPreferencesSaved: () => { notified += 1; throw new Error('refresh failed') },
  })
  const saved = await invoke(failNotify.preferences, 'POST', { defaultReasoningEffort: 'high', responseDetail: 'balanced' })
  assert.equal(saved.status, 200)
  assert.equal(notified, 1)
  assert.deepEqual(saved.body.preferences, { defaultReasoningEffort: 'high', responseDetail: 'balanced' })
  const throwingSave = setup({ dir: 'unused' }, { savePreferences: async () => { throw new Error('EACCES /secret/path') } })
  const failed = await invoke(throwingSave.preferences, 'POST', { defaultReasoningEffort: 'high' })
  assert.equal(failed.status, 500)
  assert.equal(throwingSave.refreshCount(), 0)
  assert.doesNotMatch(JSON.stringify(failed), /secret|EACCES/)
  const badResult = setup({ dir: 'unused' }, { savePreferences: async () => ({ invalid: true }) })
  assert.equal((await invoke(badResult.preferences, 'POST', { defaultReasoningEffort: 'high' })).status, 500)
})

test('默认模型路由：GET 只读状态；POST 仅接受已保存的 ZCode Plan 模型或明确恢复动作', async () => {
  const dir = tempDir('zcode-plan-defaults-route-')
  try {
    const calls = []
    const status = { available: true, managed: false, resetAvailable: true, provider: 'deepseek', model: 'deepseek-chat' }
    const defaultModel = {
      status: async () => status,
      select: async model => { calls.push(['select', model]); return { available: true, managed: true, resetAvailable: true, provider: 'zcode-plan', model, reasoningEffort: 'high' } },
      reset: async () => { calls.push(['reset']); return status },
    }
    await saveZcodePlanSelection(['GLM-5.4', 'GLM-5.3-Flash'], { dataDir: dir.dir })
    const { defaults: route, ...rest } = setup(dir, { defaultModel })
    assert.equal(route.auth, 'required')
    assert.equal(route.kind, 'exact')
    assert.deepEqual(await invoke(route, 'GET'), { status: 200, body: { ok: true, status } })
    assert.equal((await invoke(route, 'PUT')).status, 405)
    assert.equal((await invoke(route, 'POST', { action: 'select', model: 'GLM-5.4' }, 'text/plain')).status, 415)
    assert.equal((await invoke(route, 'POST', { action: 'select', model: 'GLM-5.4' }, 'application/json; charset=utf-8')).status, 200)
    assert.deepEqual(calls.at(-1), ['select', 'GLM-5.4'])
    for (const bad of [{}, { action: 'delete' }, { action: 'select' }, { action: 'select', model: '' }, { action: 'select', model: 42 }, { action: 'select', model: 'UNSAVED-MODEL' }, { action: 'select', model: { nested: true } }]) {
      assert.equal((await invoke(route, 'POST', bad)).status, 400, JSON.stringify(bad))
    }
    assert.equal(calls.length, 1, 'unsaved models and malformed actions never reach the default-model service')
    assert.equal((await invoke(route, 'POST', { action: 'reset' })).status, 200)
    assert.deepEqual(calls.at(-1), ['reset'])
    assert.equal((await invoke(route, 'POST', '{ broken', 'application/json')).status, 400)

    const failures = [
      ['INVALID_MODEL', 400], ['DEFAULT_MODEL_UNAVAILABLE', 409], ['RESET_UNAVAILABLE', 409],
      ['DEFAULT_MODEL_SAVE_FAILED', 500], ['DEFAULT_MODEL_NOT_APPLIED', 409], ['RESET_NOT_APPLIED', 409],
    ]
    for (const [code, expected] of failures) {
      const errorDefault = { status: async () => status, select: async () => { throw Object.assign(new Error('安全的错误说明'), { code }) }, reset: async () => { throw Object.assign(new Error('安全的错误说明'), { code }) } }
      const failing = makeZcodePlanRoutes({ dataDir: dir.dir, readSelection: async () => ['GLM-5.4'], defaultModel: errorDefault }).find(item => item.path === ZCODE_PLAN_DEFAULT_MODEL_PATH)
      const action = code.startsWith('RESET') ? { action: 'reset' } : { action: 'select', model: 'GLM-5.4' }
      const result = await invoke(failing, 'POST', action)
      assert.equal(result.status, expected, code)
      assert.equal(result.body.ok, false)
      assert.equal(result.body.error, '安全的错误说明')
    }
    const unknown = { status: async () => status, select: async () => { throw new Error('EACCES secret') }, reset: async () => ({}) }
    const hidden = makeZcodePlanRoutes({ dataDir: dir.dir, readSelection: async () => ['GLM-5.4'], defaultModel: unknown }).find(item => item.path === ZCODE_PLAN_DEFAULT_MODEL_PATH)
    const hiddenResult = await invoke(hidden, 'POST', { action: 'select', model: 'GLM-5.4' })
    assert.equal(hiddenResult.status, 500)
    assert.doesNotMatch(hiddenResult.body.error, /EACCES|secret/)
  } finally { dir.cleanup() }
})

test('默认模型路由：旧宿主无控制器时只读返回不可用，写请求 503 不修改默认', async () => {
  const { defaults } = setup({ dir: 'unused' })
  const status = await invoke(defaults, 'GET')
  assert.equal(status.status, 200)
  assert.deepEqual(status.body, { ok: true, status: { available: false, managed: false, resetAvailable: false, reason: '当前宿主未提供默认模型服务。' } })
  const select = await invoke(defaults, 'POST', { action: 'select', model: 'GLM-5.4' })
  assert.equal(select.status, 503)
  assert.equal((await invoke(defaults, 'POST', { action: 'reset' })).status, 503)
  const brokenStatus = setup({ dir: 'unused' }, { defaultModel: { status: async () => { throw new Error('secret') }, select: async () => undefined, reset: async () => undefined } })
  const result = await invoke(brokenStatus.defaults, 'GET')
  assert.equal(result.status, 500)
  assert.doesNotMatch(result.body.error, /secret/)
})
