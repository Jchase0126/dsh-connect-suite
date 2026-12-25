import test from 'node:test'
import assert from 'node:assert/strict'
import {
  Config,
  VOLATILE_WRITE,
  createVolatile,
  isVolatile,
  updateVolatile,
  volatileEntries,
  validateMergedConfig,
} from '../index.js'

function isRecord(value) {
  if (!value || typeof value !== 'object') return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

function deepEqual(left, right) {
  if (Object.is(left, right)) return true
  // @deepseek-ai/cosmokit's deepEqual treats any two volatile references as equal.
  if (isVolatile(left) && isVolatile(right)) return true
  if (Array.isArray(left) || Array.isArray(right)) {
    return Array.isArray(left) && Array.isArray(right) && left.length === right.length
      && left.every((value, index) => deepEqual(value, right[index]))
  }
  if (!isRecord(left) || !isRecord(right)) return false
  const keys = new Set([...Object.keys(left), ...Object.keys(right)])
  for (const key of keys) if (!deepEqual(left[key], right[key])) return false
  return true
}

/**
 * Mirror of @deepseek-ai/cordis-plugin-loader/src/config/diff.ts
 * equalExceptVolatile() for the native schema shape used by DSH.
 */
function equalExceptVolatile(previous, next, schema, ancestors = new Set()) {
  if (schema?.meta?.volatile) return true
  if (schema?.type !== 'object' || !schema.dict || ancestors.has(schema)) return deepEqual(previous, next)
  const left = previous ?? schema.meta?.default
  const right = next ?? schema.meta?.default
  if (!isRecord(left) || !isRecord(right)) return deepEqual(left, right)
  ancestors.add(schema)
  try {
    return Object.keys({ ...left, ...right }).every(key =>
      equalExceptVolatile(left[key], right[key], Object.hasOwn(schema.dict, key) ? schema.dict[key] : undefined, ancestors))
  } finally {
    ancestors.delete(schema)
  }
}

test('volatile reference contract: stable identity, live snapshot, frozen data', () => {
  const first = createVolatile({ refreshIntervalSeconds: 60, nested: { a: [1, 2] } })
  const second = createVolatile({ refreshIntervalSeconds: 120, nested: { a: [3] } })
  assert.equal(isVolatile(first), true)
  assert.equal(isVolatile(first), isVolatile(second))
  assert.equal(isVolatile({}), false)
  assert.equal(isVolatile(null), false)
  assert.equal(typeof VOLATILE_WRITE, 'symbol')
  const { [VOLATILE_WRITE]: write } = first
  assert.equal(typeof write, 'function')

  const before = first.get()
  assert.deepEqual(before, { refreshIntervalSeconds: 60, nested: { a: [1, 2] } })
  assert.equal(Object.isFrozen(before), true)
  assert.equal(Object.isFrozen(before.nested), true)
  assert.equal(Object.isFrozen(before.nested.a), true)
  // get() returns the same frozen snapshot until a write occurs.
  assert.equal(first.get(), before)
  updateVolatile(first, second)
  assert.equal(typeof first, 'object')
  assert.equal(isVolatile(first), true)
  assert.deepEqual(first.get(), { refreshIntervalSeconds: 120, nested: { a: [3] } })
  assert.notEqual(first.get(), before)
  assert.equal(Object.isFrozen(first.get()), true)

  // Candidate is cloned on write: mutating the source afterwards changes nothing.
  const source = { refreshIntervalSeconds: 90 }
  updateVolatile(first, createVolatile(source))
  source.refreshIntervalSeconds = 999
  assert.equal(first.get().refreshIntervalSeconds, 90)

  // Updating through the symbol writer applies the same semantics.
  first[VOLATILE_WRITE](createVolatile({ refreshIntervalSeconds: 45 }).get())
  assert.equal(first.get().refreshIntervalSeconds, 45)

  assert.throws(() => createVolatile({ bad: () => 1 }), /functions/)
  assert.throws(() => createVolatile({ bad: { toJSON() { return 1 } } }), /functions/)
  assert.throws(() => createVolatile({ when: new Date() }), /plain objects/)
  const cyclic = {}
  cyclic.self = cyclic
  assert.throws(() => createVolatile(cyclic), /cycles/)
})

test('volatileEntries discovers the autoclaw reference at path [autoclaw]', () => {
  const resolved = validateMergedConfig({ autoclaw: { refreshIntervalSeconds: 75 }, zcode: { modelCacheMs: 1 } })
  const entries = volatileEntries(resolved)
  assert.equal(entries.length, 1)
  assert.deepEqual(entries[0].path, ['autoclaw'])
  assert.equal(entries[0].ref, resolved.autoclaw)
  const handwritten = { plain: { value: 1 }, live: createVolatile({ x: 1 }), nested: { alsoLive: createVolatile({ y: 2 }) } }
  assert.deepEqual(volatileEntries(handwritten).map(entry => entry.path), [['live'], ['nested', 'alsoLive']])
  assert.deepEqual(volatileEntries({ nothing: true }), [])
})

test('DSH schema-aware diff treats AutoClaw-only edits as volatile', () => {
  const schema = Config
  const base = {}
  assert.equal(equalExceptVolatile(base, { autoclaw: { refreshIntervalSeconds: 60 } }, schema), true)
  assert.equal(equalExceptVolatile(base, { autoclaw: { refreshIntervalSeconds: 120, disabledModels: ['m'] } }, schema), true)
  assert.equal(equalExceptVolatile(base, { autoclaw: { userDataDir: 'D:/somewhere' } }, schema), true)
  assert.equal(equalExceptVolatile({ autoclaw: { autoFailover: false } }, { autoclaw: { autoFailover: true } }, schema), true)

  // Absent zcode equals its schema default; an explicit default is still equal.
  assert.equal(equalExceptVolatile(base, { zcode: Config.meta.default.zcode }, schema), true)
  // Any real ZCode change must take the ordinary restart path.
  assert.equal(equalExceptVolatile(base, { zcode: { modelCacheMs: 0 } }, schema), false)
  assert.equal(equalExceptVolatile({ zcode: { modelCacheMs: 0 } }, base, schema), false)
  assert.equal(equalExceptVolatile({ autoclaw: { refreshIntervalSeconds: 60 } }, { autoclaw: { refreshIntervalSeconds: 90 }, zcode: { modelCacheMs: 0 } }, schema), false)
  // Unknown top-level fields are compared strictly, as in DSH.
  assert.equal(equalExceptVolatile(base, { stray: true }, schema), false)
  assert.equal(equalExceptVolatile(base, { zcode: { unknownField: 1 } }, schema), false)
})

test('simulated DSH _commitVolatile hot path preserves refs and notifies listeners', () => {
  let raw = { autoclaw: { refreshIntervalSeconds: 60, disabledModels: [] }, zcode: { modelCacheMs: 10 } }
  const effective = Config(raw)
  const ref = effective.autoclaw
  const zcodeBefore = effective.zcode
  let notifications = 0
  // Mirrors Entry._commitVolatile(): compare candidate, update refs, emit event.
  function commit(nextRaw) {
    if (!equalExceptVolatile(raw, nextRaw, Config)) return 'restart'
    const candidate = Config(nextRaw)
    if (!deepEqual(effective, candidate)) return 'restart'
    for (const { path, ref: target } of volatileEntries(effective)) {
      const source = path.reduce((value, key) => value[key], candidate)
      if (deepEqual(target.get(), source.get())) continue
      updateVolatile(target, source)
      notifications += 1
    }
    raw = nextRaw
    return 'hot'
  }

  assert.equal(commit({ autoclaw: { refreshIntervalSeconds: 120, disabledModels: [] }, zcode: { modelCacheMs: 10 } }), 'hot')
  assert.equal(effective.autoclaw, ref)
  assert.equal(ref.get().refreshIntervalSeconds, 120)
  assert.equal(effective.zcode, zcodeBefore)
  assert.equal(notifications, 1)

  // zcode-only edit: candidate effective config differs -> normal fiber restart.
  assert.equal(commit({ autoclaw: { refreshIntervalSeconds: 120, disabledModels: [] }, zcode: { modelCacheMs: 5 } }), 'restart')
  assert.equal(ref.get().refreshIntervalSeconds, 120)
  assert.equal(effective.zcode.modelCacheMs, 10)

  // mixed edit also takes the restart path.
  assert.equal(commit({ autoclaw: { refreshIntervalSeconds: 150, disabledModels: [] }, zcode: { modelCacheMs: 0 } }), 'restart')
  assert.equal(ref.get().refreshIntervalSeconds, 120)
})
