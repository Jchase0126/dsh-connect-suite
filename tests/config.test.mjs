import test from 'node:test'
import assert from 'node:assert/strict'
import {
  AUTOCLAW_DEFAULTS,
  AUTOCLAW_KEYS,
  Config,
  ZCODE_DEFAULTS,
  ZCODE_KEYS,
  isVolatile,
  validateAutoclawConfig,
  validateMergedConfig,
  validateZcodeSubtree,
} from '../index.js'

test('Config({}) resolves both subtrees with upstream defaults', () => {
  const resolved = Config({})
  assert.deepEqual(Object.keys(resolved).sort(), ['autoclaw', 'zcode'])
  assert.equal(isVolatile(resolved.autoclaw), true)
  assert.equal(isVolatile(resolved.zcode), false)
  assert.deepEqual(resolved.autoclaw.get(), AUTOCLAW_DEFAULTS)
  assert.deepEqual(resolved.zcode, ZCODE_DEFAULTS)
  assert.deepEqual(Object.keys(resolved.autoclaw.get()).sort(), [...AUTOCLAW_KEYS].sort())
  assert.deepEqual(Object.keys(resolved.zcode).sort(), [...ZCODE_KEYS].sort())
  // null/undefined are treated like an empty config, as native schemastery does.
  assert.deepEqual(Config(null).autoclaw.get(), AUTOCLAW_DEFAULTS)
  assert.deepEqual(Config(undefined).zcode, ZCODE_DEFAULTS)
})

test('both subtrees accept overrides and normalize lists', () => {
  const raw = {
    autoclaw: {
      selectedAccountKey: 'acct-1',
      autoFailover: false,
      showComposerCredits: false,
      creditsPosition: 'below',
      refreshIntervalSeconds: 120,
      disabledModels: ['a', 'b', 'a', 'b'],
      imageDisabledModels: ['vision'],
      contextOverrides: { 'model-a': 16384 },
      userDataDir: 'D:/temp/autoclaw',
      tokenCacheDataDir: 'D:/temp/tokens',
    },
    zcode: {
      provider: 'zcode-custom',
      displayName: 'Custom ZCode',
      models: ['glm-5', 'glm-5-air'],
      accountProviders: false,
      selectionOrder: 'manual',
      headTimeoutMs: 0,
      readTimeoutMs: 5000,
      modelCacheMs: 0,
      dataDir: 'D:/temp/zcode',
      channel: 'intl',
      captcha: { mode: 'manual', debugPort: 1234 },
      endpoint: { enabled: true, port: 12345 },
      openaiGateway: { enabled: true, port: 17901 },
      autoClaim: { enabled: true, intervalMs: 300000 },
      statusTool: false,
    },
  }
  const resolved = Config(raw)
  const autoclaw = resolved.autoclaw.get()
  assert.equal(autoclaw.selectedAccountKey, 'acct-1')
  assert.equal(autoclaw.autoFailover, false)
  assert.equal(autoclaw.showComposerCredits, false)
  assert.equal(autoclaw.creditsPosition, 'below')
  assert.equal(autoclaw.refreshIntervalSeconds, 120)
  assert.deepEqual(autoclaw.disabledModels, ['a', 'b'])
  assert.deepEqual(autoclaw.imageDisabledModels, ['vision'])
  assert.deepEqual(autoclaw.contextOverrides, { 'model-a': 16384 })
  assert.equal(autoclaw.userDataDir, 'D:/temp/autoclaw')
  assert.equal(autoclaw.tokenCacheDataDir, 'D:/temp/tokens')

  const zcode = resolved.zcode
  assert.equal(zcode.provider, 'zcode-custom')
  assert.equal(zcode.displayName, 'Custom ZCode')
  assert.deepEqual(zcode.models, ['glm-5', 'glm-5-air'])
  assert.equal(zcode.accountProviders, false)
  assert.equal(zcode.selectionOrder, 'manual')
  assert.equal(zcode.headTimeoutMs, 0)
  assert.equal(zcode.readTimeoutMs, 5000)
  assert.equal(zcode.modelCacheMs, 0)
  assert.equal(zcode.dataDir, 'D:/temp/zcode')
  assert.equal(zcode.channel, 'intl')
  assert.equal(zcode.captcha.mode, 'manual')
  assert.equal(zcode.captcha.debugPort, 1234)
  assert.equal(typeof zcode.captcha.origin, 'string')
  assert.deepEqual(zcode.endpoint, { ...ZCODE_DEFAULTS.endpoint, enabled: true, port: 12345 })
  assert.deepEqual(zcode.openaiGateway, { enabled: true, port: 17901 })
  assert.deepEqual(zcode.autoClaim, { enabled: true, intervalMs: 300000 })
  assert.equal(zcode.statusTool, false)
  // Partial nested objects keep upstream defaults for omitted keys.
  assert.deepEqual(Config({ zcode: { endpoint: { enabled: true } } }).zcode.endpoint, {
    ...ZCODE_DEFAULTS.endpoint,
    enabled: true,
  })
  // Empty model whitelist means "auto" upstream.
  assert.equal(Config({ zcode: { models: [] } }).zcode.models, 'auto')
})

test('top-level legacy keys are rejected with a migration hint', () => {
  assert.throws(
    () => Config({ refreshIntervalSeconds: 120 }),
    error => error instanceof TypeError
      && /未知的顶层配置项 "refreshIntervalSeconds"/.test(error.message)
      && /config\.autoclaw/.test(error.message),
  )
  assert.throws(() => Config([]), /config 必须是对象/)
  assert.throws(() => Config('nope'), /config 必须是对象/)
})

test('invalid AutoClaw settings are rejected at the schema boundary', () => {
  assert.throws(() => validateAutoclawConfig('x'), /config\.autoclaw 必须是对象/)
  assert.throws(() => validateAutoclawConfig({ userDataDir: 42 }), /userDataDir 必须是字符串/)
  assert.throws(() => validateAutoclawConfig({ tokenCacheDataDir: {} }), /tokenCacheDataDir 必须是字符串/)
  assert.throws(() => Config({ autoclaw: { refreshIntervalSeconds: 14 } }), /15–600/)
  assert.throws(() => Config({ autoclaw: { refreshIntervalSeconds: 15.5 } }), /整数/)
  assert.throws(() => Config({ autoclaw: { creditsPosition: 'top' } }), /input 或 below/)
  assert.throws(() => Config({ autoclaw: { autoFailover: 'yes' } }), /布尔值/)
  assert.throws(() => Config({ autoclaw: { disabledModels: [''] } }), /模型 ID 数组/)
  assert.throws(() => Config({ autoclaw: { contextOverrides: { m: 8191 } } }), /8192–2097152/)
  assert.throws(() => Config({ autoclaw: { unknownSetting: true } }), /未知设置: unknownSetting/)
})

test('invalid ZCode settings are rejected with a subtree-qualified error', () => {
  assert.throws(() => validateZcodeSubtree(7), /config\.zcode 必须是对象/)
  assert.throws(() => Config({ zcode: { modelCacheMs: -1 } }), /config\.zcode 无效.*modelCacheMs/)
  assert.throws(() => Config({ zcode: { selectionOrder: 'random' } }), /selectionOrder/)
  assert.throws(() => Config({ zcode: { provider: '' } }), /provider/)
  assert.throws(() => Config({ zcode: { models: ['glm', 5] } }), /models/)
  assert.throws(() => Config({ zcode: { channel: 'eu' } }), /channel/)
  assert.throws(() => Config({ zcode: { captcha: { mode: 'magic' } } }), /captcha\.mode/)
  assert.throws(() => Config({ zcode: { endpoint: { port: 70000 } } }), /endpoint\.port/)
  assert.throws(() => Config({ zcode: { autoClaim: { intervalMs: 299999 } } }), /autoClaim\.intervalMs/)
  assert.throws(() => Config({ zcode: { statusTool: 'yes' } }), /statusTool/)
})

test('native schemastery projection exposes only autoclaw as volatile', () => {
  assert.equal(Reflect.get(Config, Symbol.for('schemastery')), true)
  assert.equal(Config.type, 'object')
  assert.equal(typeof Config, 'function')
  assert.deepEqual(Object.keys(Config.dict), ['autoclaw', 'zcode'])
  assert.equal(Config.dict.autoclaw.meta.volatile, true)
  assert.deepEqual(Config.dict.autoclaw.meta.default, AUTOCLAW_DEFAULTS)
  assert.equal(Object.isFrozen(AUTOCLAW_DEFAULTS), true)
  assert.deepEqual(Object.keys(Config.dict.zcode.dict).sort(), [...ZCODE_KEYS].sort())
  assert.deepEqual(Config.dict.zcode.meta.default, ZCODE_DEFAULTS)
  assert.equal(Config.dict.zcode.meta.volatile, undefined)

  const visit = node => {
    assert.equal(Reflect.get(node, Symbol.for('schemastery')), true)
    assert.equal(typeof node.type, 'string')
    assert.equal(typeof node.meta, 'object')
    if (node !== Config.dict.autoclaw) assert.equal(node.meta.volatile, undefined)
    for (const child of Object.values(node.dict ?? {})) visit(child)
    if (node.inner) visit(node.inner)
  }
  visit(Config.dict.autoclaw)
  visit(Config.dict.zcode)
  assert.equal(Config.meta.volatile, undefined)
  assert.deepEqual(Config.meta.default, { autoclaw: AUTOCLAW_DEFAULTS, zcode: ZCODE_DEFAULTS })
})

test('Standard Schema validator returns values or issues without throwing', () => {
  const standard = Config['~standard']
  assert.equal(standard.version, 1)
  assert.equal(standard.vendor, 'schemastery')
  const ok = standard.validate({ autoclaw: { refreshIntervalSeconds: 90 }, zcode: { modelCacheMs: 5 } })
  assert.equal(ok.issues, undefined)
  assert.equal(isVolatile(ok.value.autoclaw), true)
  assert.equal(ok.value.autoclaw.get().refreshIntervalSeconds, 90)
  assert.equal(ok.value.zcode.modelCacheMs, 5)
  const bad = standard.validate({ zcode: { modelCacheMs: -5 } })
  assert.equal(bad.value, undefined)
  assert.match(bad.issues[0].message, /config\.zcode 无效.*modelCacheMs/)
  // Direct validateMergedConfig throws instead of wrapping.
  assert.throws(() => validateMergedConfig({ zcode: { modelCacheMs: -5 } }), /modelCacheMs/)
})
