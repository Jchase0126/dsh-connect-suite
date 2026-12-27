import test from 'node:test'
import assert from 'node:assert/strict'
import { createZcodePlanDefaultModel } from '../src/zcode-plan-defaults.js'

function fixture({ withEditor = true, withService = true, failSave = false, ignoreSave = false, staleReadback = false, keepOverrideOnReset = false } = {}) {
  const entry = { options: { id: 'agent-default-model', name: '@deepseek-ai/dsh-agent-default-model' } }
  const builtin = { provider: 'deepseek', model: 'deepseek-chat' }
  let override = undefined
  const saves = []
  const edits = []
  const service = {
    currentSelection() {
      return staleReadback ? { provider: 'other', model: 'unrelated' } : structuredClone(override ?? builtin)
    },
    async saveSelection(next) {
      saves.push(structuredClone(next))
      if (failSave) throw new Error('simulated disk/permission failure')
      if (!ignoreSave && withEditor) override = structuredClone(next)
    },
  }
  const editor = {
    entries: () => [entry],
    configuration: () => [{ entry, override: override === undefined ? {} : structuredClone(override) }],
    async edit(target, change) {
      const base = structuredClone(builtin)
      const previous = structuredClone(override ?? builtin)
      edits.push({ target, previous })
      const next = change(previous, base)
      if (!keepOverrideOnReset) override = Object.keys(next).length === 0 || JSON.stringify(next) === JSON.stringify(base) ? undefined : next
    },
  }
  const controller = createZcodePlanDefaultModel({
    resolveService: () => withService ? service : undefined,
    resolveEditor: () => withEditor ? editor : undefined,
  })
  return { controller, entry, builtin, saves, edits, override: () => override }
}

test('默认模型控制器：无宿主/非法 ID 时不写入；选择只写 provider/model，并以真实回读为准', async () => {
  const unavailable = createZcodePlanDefaultModel()
  assert.deepEqual(await unavailable.status(), { available: false, managed: false, resetAvailable: false, reason: '当前宿主未提供默认模型服务。' })
  await assert.rejects(() => unavailable.select('GLM-5.4'), error => error.code === 'DEFAULT_MODEL_UNAVAILABLE')
  await assert.rejects(() => unavailable.reset(), error => error.code === 'DEFAULT_MODEL_UNAVAILABLE')

  const f = fixture()
  assert.deepEqual(await f.controller.status(), { available: true, managed: false, resetAvailable: true, provider: 'deepseek', model: 'deepseek-chat' })
  for (const bad of ['', ' ', '../escape', 'bad model', null, 123, 'x'.repeat(130)]) {
    await assert.rejects(() => f.controller.select(bad), error => error.code === 'INVALID_MODEL')
  }
  assert.equal(f.saves.length, 0)
  const status = await f.controller.select('GLM-5.3-Flash')
  assert.deepEqual(f.saves, [{ provider: 'zcode-plan', model: 'GLM-5.3-Flash' }], 'choosing a default must not carry the auxiliary reasoning-effort preference')
  assert.deepEqual(status, { available: true, managed: true, resetAvailable: true, provider: 'zcode-plan', model: 'GLM-5.3-Flash' })
  assert.deepEqual(f.override(), { provider: 'zcode-plan', model: 'GLM-5.3-Flash' })
})

test('默认模型控制器：拒绝写入/未生效/回读失败不能假装成功；只清理自己的配置覆盖前先确认', async () => {
  const failing = fixture({ failSave: true })
  await assert.rejects(() => failing.controller.select('GLM-5.4'), error => error.code === 'DEFAULT_MODEL_SAVE_FAILED')
  assert.equal(failing.override(), undefined)
  assert.equal((await failing.controller.status()).managed, false)

  const ignored = fixture({ ignoreSave: true })
  await assert.rejects(() => ignored.controller.select('GLM-5.4'), error => error.code === 'DEFAULT_MODEL_NOT_APPLIED')
  assert.equal(ignored.saves.length, 1)

  const stale = fixture({ staleReadback: true })
  await assert.rejects(() => stale.controller.select('GLM-5.4'), error => error.code === 'DEFAULT_MODEL_NOT_APPLIED')

  const noEditor = fixture({ withEditor: false })
  await assert.rejects(() => noEditor.controller.select('GLM-5.4'), error => error.code === 'DEFAULT_MODEL_NOT_APPLIED', 'a host that silently skips persistence must not pass readback')
  assert.equal((await noEditor.controller.status()).resetAvailable, false)
  await assert.rejects(() => noEditor.controller.reset(), error => error.code === 'RESET_UNAVAILABLE')

  const notClean = fixture({ keepOverrideOnReset: true })
  await notClean.controller.select('GLM-5.4')
  await assert.rejects(() => notClean.controller.reset(), error => error.code === 'RESET_NOT_APPLIED')
  assert.equal((await notClean.controller.status()).managed, true)
})

test('默认模型控制器：选择后可恢复继承的内置默认；其它供应商默认不做修改', async () => {
  const f = fixture()
  const external = { provider: 'deepseek', model: 'deepseek-reasoner', reasoningEffort: 'high' }
  f.saves.length = 0
  // Simulate the host choosing an unrelated provider/model in its own selector between our reads.
  await f.controller.select('GLM-5.4')
  assert.equal((await f.controller.status()).managed, true)
  f.edits.length = 0
  const restored = await f.controller.reset()
  assert.equal(f.edits.length, 1)
  assert.equal(f.edits[0].target, f.entry)
  assert.deepEqual(f.edits[0].previous, { provider: 'zcode-plan', model: 'GLM-5.4' })
  assert.deepEqual(f.override(), undefined)
  assert.deepEqual(restored, { available: true, managed: false, resetAvailable: true, provider: 'deepseek', model: 'deepseek-chat' })
  assert.equal(external.provider, 'deepseek', 'the controller does not touch another provider service directly')
})

test('默认模型控制器：恢复失败保留错误类型；操作串行，后一次选择不会被前一次回读误判', async () => {
  const f = fixture({ failSave: true })
  await assert.rejects(() => f.controller.select('GLM-5.4'), error => error.code === 'DEFAULT_MODEL_SAVE_FAILED')
  f.edits.length = 0
  assert.deepEqual(await f.controller.reset(), { available: true, managed: false, resetAvailable: true, provider: 'deepseek', model: 'deepseek-chat' }, 'reset is possible even when no override existed')
  assert.equal(f.edits.length, 1)

  const g = fixture()
  const [first, second] = await Promise.all([g.controller.select('GLM-5.4'), g.controller.select('GLM-5.3-Flash')])
  assert.equal(first.model, 'GLM-5.4')
  assert.equal(second.model, 'GLM-5.3-Flash')
  assert.deepEqual(g.saves.map(item => item.model), ['GLM-5.4', 'GLM-5.3-Flash'])
  assert.deepEqual(g.override(), { provider: 'zcode-plan', model: 'GLM-5.3-Flash' })
})
