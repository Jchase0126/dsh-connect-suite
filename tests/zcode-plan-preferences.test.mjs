import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync, statSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  DEFAULT_ZCODE_PLAN_PREFERENCES,
  ZCODE_PLAN_PREFERENCES_FILE,
  normalizeZcodePlanPreferences,
  readZcodePlanPreferences,
  responseDetailInstruction,
  saveZcodePlanPreferences,
} from '../src/zcode-plan-preferences.js'
import { tempDir } from './helpers.mjs'

test('ZCode Plan preferences: strict validation, neutral defaults and explicit prompt mapping', () => {
  assert.deepEqual(normalizeZcodePlanPreferences({}), DEFAULT_ZCODE_PLAN_PREFERENCES)
  assert.deepEqual(normalizeZcodePlanPreferences({ defaultReasoningEffort: 'max' }), { defaultReasoningEffort: 'max', responseDetail: 'model' })
  assert.deepEqual(normalizeZcodePlanPreferences({ responseDetail: 'concise' }), { defaultReasoningEffort: 'auto', responseDetail: 'concise' })
  for (const invalid of [
    null, [], 'high', { defaultReasoningEffort: null }, { defaultReasoningEffort: 'medium' },
    { responseDetail: 'native-verbosity' }, { responseDetail: null }, { extra: true },
    { defaultReasoningEffort: 'high', responseDetail: 'concise', extra: true },
  ]) {
    assert.equal(normalizeZcodePlanPreferences(invalid), null)
  }
  assert.equal(responseDetailInstruction('model'), '')
  assert.equal(responseDetailInstruction('default'), '')
  assert.match(responseDetailInstruction('balanced'), /没有明确要求详略或固定格式/)
  assert.match(responseDetailInstruction('balanced'), /依据/)
  assert.match(responseDetailInstruction('concise'), /先给结论/)
  assert.match(responseDetailInstruction('concise'), /固定格式/)
  assert.match(responseDetailInstruction('detailed'), /分节或列表/)
  assert.notEqual(responseDetailInstruction('concise'), responseDetailInstruction('detailed'))
})

test('ZCode Plan preferences: atomic save/read round trip, isolated directory and malformed-file fallback', async () => {
  const dir = tempDir('zcode-plan-preferences-')
  try {
    assert.deepEqual(await readZcodePlanPreferences({ dataDir: dir.dir }), DEFAULT_ZCODE_PLAN_PREFERENCES)
    const saved = await saveZcodePlanPreferences({ defaultReasoningEffort: 'high', responseDetail: 'detailed' }, { dataDir: dir.dir })
    assert.deepEqual(saved, { defaultReasoningEffort: 'high', responseDetail: 'detailed' })
    assert.deepEqual(await readZcodePlanPreferences({ dataDir: dir.dir }), saved, 'the stored version wrapper must remain readable')
    const path = join(dir.dir, ZCODE_PLAN_PREFERENCES_FILE)
    const raw = JSON.parse(await readFile(path, 'utf8'))
    assert.equal(raw.version, 1)
    assert.equal(raw.defaultReasoningEffort, 'high')
    assert.equal(raw.responseDetail, 'detailed')

    await saveZcodePlanPreferences({ defaultReasoningEffort: 'low', responseDetail: 'concise' }, { dataDir: dir.dir })
    assert.deepEqual(await readZcodePlanPreferences({ dataDir: dir.dir }), { defaultReasoningEffort: 'low', responseDetail: 'concise' }, 'a second save replaces the previous value')
    await assert.rejects(() => saveZcodePlanPreferences({ defaultReasoningEffort: 'invalid' }, { dataDir: dir.dir }), /偏好设置格式无效/)
    assert.deepEqual(await readZcodePlanPreferences({ dataDir: dir.dir }), { defaultReasoningEffort: 'low', responseDetail: 'concise' }, 'a rejected write keeps the previous preferences')

    writeFileSync(path, JSON.stringify({ version: 1, defaultReasoningEffort: 'max', responseDetail: 'bogus' }))
    assert.deepEqual(await readZcodePlanPreferences({ dataDir: dir.dir }), DEFAULT_ZCODE_PLAN_PREFERENCES)
    writeFileSync(path, JSON.stringify({ version: 2, defaultReasoningEffort: 'max', responseDetail: 'concise' }))
    assert.deepEqual(await readZcodePlanPreferences({ dataDir: dir.dir }), DEFAULT_ZCODE_PLAN_PREFERENCES)
    writeFileSync(path, JSON.stringify({ version: 1, defaultReasoningEffort: 'max', responseDetail: 'concise', token: 'must-not-be-used' }))
    assert.deepEqual(await readZcodePlanPreferences({ dataDir: dir.dir }), DEFAULT_ZCODE_PLAN_PREFERENCES)
    writeFileSync(path, '{ corrupt')
    assert.deepEqual(await readZcodePlanPreferences({ dataDir: dir.dir }), DEFAULT_ZCODE_PLAN_PREFERENCES)

    const indirect = tempDir('zcode-plan-preferences-env-')
    try {
      mkdirSync(join(indirect.dir, '.dsh', 'zcode-start-plan'), { recursive: true })
      writeFileSync(join(indirect.dir, '.dsh', 'zcode-start-plan', ZCODE_PLAN_PREFERENCES_FILE), JSON.stringify({ version: 1, defaultReasoningEffort: 'max', responseDetail: 'concise' }))
      assert.deepEqual(await readZcodePlanPreferences({ homeDir: indirect.dir, env: {} }), { defaultReasoningEffort: 'max', responseDetail: 'concise' })
      assert.deepEqual(await readZcodePlanPreferences({ homeDir: indirect.dir, env: { ZCODE_START_PLAN_DATA_DIR: dir.dir } }), DEFAULT_ZCODE_PLAN_PREFERENCES, 'explicit dataDir wins over home fallback')
      assert.ok(statSync(path).isFile())
    } finally { indirect.cleanup() }
  } finally { dir.cleanup() }
})
