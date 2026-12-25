import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { buildClient } from '../scripts/build-client.mjs'

const ROOT = new URL('../', import.meta.url)
const CLIENT = new URL('../client.js', import.meta.url)
const source = readFileSync(CLIENT, 'utf8')

/** Load the browser bundle without a browser and return its loader definition. */
function loadBundle({ localeThrowsFor = null } = {}) {
  let definition
  const errors = []
  const sandbox = {
    window: { __ModuleLoader__: { load(def) { definition = def } } },
    console: { error(...args) { errors.push(args) }, warn() {}, log() {} },
    setTimeout, clearTimeout, setInterval, clearInterval,
    AbortController, URL, URLSearchParams, queueMicrotask,
    fetch: async () => { throw new Error('network disabled in client tests') },
  }
  runInNewContext(source, sandbox, { filename: 'client.js' })
  const requires = []
  const fakeReact = {
    createElement(type, props, ...children) { return { type, props, children } },
    Fragment: Symbol('Fragment'),
    useState(value) { return [typeof value === 'function' ? value() : value, () => {}] },
    useEffect() {},
    useRef(value) { return { current: value } },
    useMemo(value) { return value() },
    useCallback(value) { return value },
    useSyncExternalStore(_subscribe, getSnapshot) { return getSnapshot() },
    useReducer(reducer, initial) { return [initial, () => {}] },
    useLayoutEffect() {},
  }
  const make = () => definition.factory(name => {
    requires.push(name)
    if (name === 'react') return fakeReact
    throw new Error(`unexpected browser import: ${name}`)
  })
  return { definition, make, requires, errors, localeThrowsFor }
}

/** Minimal slots/locale/effect runtime with the same contribution model. */
function createClientContext({ localeThrowsFor = null } = {}) {
  const state = {
    slots: new Map(),
    registrations: [],
    effects: [],
    locales: new Map(),
    injections: [],
    errors: [],
  }
  const disposers = []
  let disposed = false

  function once(fn) {
    let done = false
    return () => {
      if (done) return
      done = true
      fn()
    }
  }

  function track(disposer) {
    const clean = once(() => {
      if (typeof disposer === 'function') disposer()
      else if (disposer && typeof disposer.dispose === 'function') disposer.dispose()
    })
    disposers.push(clean)
    return clean
  }

  const slots = {
    inject(name, callback) {
      state.injections.push(name)
      let value
      try {
        value = callback()
      } catch (error) {
        // The real slot runtime treats a throwing inject callback as a failed contribution;
        // upstream code wraps most of these in guardContribution itself.
        state.errors.push({ name, error })
        return () => {}
      }
      return track(value)
    },
    register(options, component) {
      const record = { options: { ...options }, component, active: true }
      const list = state.slots.get(options.name) ?? []
      list.push(record)
      state.registrations.push(record)
      state.slots.set(options.name, list)
      return track(() => {
        record.active = false
        const index = list.indexOf(record)
        if (index !== -1) list.splice(index, 1)
      })
    },
  }

  const locale = {
    register(ns, dictionaries) {
      if (localeThrowsFor === ns) throw new Error(`simulated locale failure for ${ns}`)
      state.locales.set(ns, dictionaries)
      return track(() => state.locales.delete(ns))
    },
    bind(ns) {
      return key => `${ns}:${key}`
    },
  }

  let ctx
  function scoped() {
    return new Proxy(ctx, {
      get(target, property) {
        if (Object.hasOwn(scopeServices, property)) return scopeServices[property]
        return target[property]
      },
    })
  }
  const scopeServices = { slots, locale }

  const base = {
    slots,
    locale,
    effect(fn, label) {
      const undo = fn()
      state.effects.push(label)
      return track(undo)
    },
    inject(names, callback) {
      state.injections.push([...names])
      if (names.every(name => Object.hasOwn(scopeServices, name))) {
        try {
          const result = callback(scoped())
          if (typeof result === 'function') track(result)
        } catch (error) {
          state.errors.push({ names, error })
        }
      }
    },
    console: { error(...args) { state.errors.push({ console: true, args }) }, warn() {} },
  }
  ctx = base

  return {
    ctx,
    state,
    addService(name, value) { scopeServices[name] = value },
    dispose() {
      if (disposed) return
      disposed = true
      for (const clean of disposers.reverse()) {
        try { clean() } catch (error) { state.errors.push({ dispose: error }) }
      }
    },
  }
}

test('client.js is generated deterministically from both vendored clients', () => {
  assert.equal(buildClient(), source)
  assert.match(source, /id: 'dsh-connect-suite',\n  factory\(require\)/)
  assert.equal(source.includes("const PACKAGE = 'dsh-connect-suite'"), true)
  assert.equal(source.includes("const BUNDLE_KEY = 'dsh-connect-suite'"), true)
  assert.equal(source.includes("const PACKAGE = 'dsh-connect-autoclaw'"), false)
  assert.equal(source.includes("const BUNDLE_KEY = 'dsh-zcode-startplan'"), false)
  assert.equal((source.match(/const PACKAGE = /g) ?? []).length, 1)
  assert.equal((source.match(/const BUNDLE_KEY = /g) ?? []).length, 1)
})

test('merged client factory is side-effect free and requires only React', () => {
  const { definition, make, requires, errors } = loadBundle()
  assert.equal(definition.id, 'dsh-connect-suite')
  assert.equal(typeof definition.factory, 'function')
  assert.deepEqual(requires, [])
  const mod = make()
  assert.equal(mod.name, 'dsh-connect-suite-client')
  assert.deepEqual([...mod.inject], ['slots', 'locale'])
  assert.equal(typeof mod.apply, 'function')
  assert.deepEqual(requires, ['react', 'react'])
  assert.equal(typeof mod.modules.autoclaw.apply, 'function')
  assert.equal(mod.modules.autoclaw.name, 'dsh-connect-autoclaw-client')
  assert.equal(typeof mod.modules.autoclaw.createStatusStore, 'function')
  assert.equal(typeof mod.modules.autoclaw.formatNumber, 'function')
  assert.equal(typeof mod.modules.autoclaw.selectedProvider, 'function')
  assert.equal(typeof mod.modules.autoclaw.copySettings, 'function')
  assert.equal(typeof mod.modules.autoclaw.creditsPositionOf, 'function')
  assert.equal(typeof mod.modules.autoclaw.creditsShown, 'function')
  assert.equal(mod.modules.autoclaw.locales.en['section.label'], 'AutoClaw')
  assert.equal(mod.modules.autoclaw.locales.zh['section.label'], 'AutoClaw')
  assert.equal(typeof mod.modules.zcode.apply, 'function')
  assert.deepEqual([...mod.modules.zcode.inject], ['slots'])
  assert.deepEqual(errors, [])
})

test('both client halves contribute to the merged page identity and dispose with the fiber', () => {
  const { make, errors } = loadBundle()
  const mod = make()
  const fake = createClientContext()
  const { state } = fake
  const cleanup = mod.apply(fake.ctx)
  assert.equal(typeof cleanup, 'function')
  assert.deepEqual(errors, [])
  assert.deepEqual(state.errors, [])

  // AutoClaw registers its settings section + icon under the merged package id,
  // and its two composer seats. ZCode registers its bundle config panel under the same id.
  const settings = state.slots.get('settings.section')
  assert.equal(settings.length, 1)
  assert.equal(settings[0].options.id, 'dsh-connect-suite')
  assert.equal(settings[0].options.order, 32)
  assert.equal(settings[0].options.label(), 'autoclaw:section.label')
  assert.equal(typeof settings[0].component, 'function')
  assert.equal(typeof settings[0].options.inject().surface, 'string')
  assert.equal(settings[0].options.inject().surface, 'section')
  assert.equal(settings[0].options.inject().store.getSnapshot().snapshot, null)

  const icons = state.slots.get('settings.section.icon')
  assert.equal(icons.length, 1)
  assert.equal(icons[0].options.id, 'dsh-connect-suite')
  assert.equal(typeof icons[0].component, 'function')
  assert.equal(typeof icons[0].component({ size: 20 }).type, 'string')

  const bundleConfig = state.slots.get('plugins.bundle.config')
  assert.equal(bundleConfig.length, 1)
  assert.equal(bundleConfig[0].options.key, 'dsh-connect-suite')
  assert.equal(typeof bundleConfig[0].component, 'function')

  assert.deepEqual(state.slots.get('conversation.input.left').map(record => record.options.id), ['autoclaw-credits'])
  assert.deepEqual(state.slots.get('conversation.composer.dock').map(record => record.options.id), ['autoclaw-credits-below'])
  // ZCode's own sidebar entry is independent of the merged settings section.
  assert.deepEqual(state.slots.get('main').map(record => record.options.key), ['zcode-start-plan'])
  assert.deepEqual(state.slots.get('sidebar.panellist').map(record => record.options.id), ['zcode-start-plan'])
  const sidebarLabel = state.slots.get('sidebar.panellist')[0].options.label
  assert.equal(typeof sidebarLabel(), 'string')
  assert.equal(sidebarLabel(), 'zcode-start-plan-sidebar:sidebarLabel')

  // Optional model-route badge is skipped while modelDirectories/remote are absent.
  assert.equal(state.slots.has('conversation.input.right'), false)
  assert.equal(state.injections.some(names => Array.isArray(names) && names.includes('modelDirectories')), true)
  assert.equal(state.injections.some(names => Array.isArray(names) && names.includes('locale')), true)

  // Locale dictionaries from both halves live in their original namespaces.
  assert.equal(state.locales.has('autoclaw'), true)
  assert.equal(state.locales.has('zcode-start-plan-sidebar'), true)
  assert.ok(state.effects.some(label => /autoclaw: requests and shared polling/.test(label)))
  assert.ok(state.effects.some(label => /autoclaw: locale dictionaries/.test(label)))

  // Merged disposer is idempotent; the host then tears down fiber-owned contributions.
  cleanup()
  cleanup()
  fake.dispose()
  assert.equal(state.registrations.every(record => record.active === false), true)
  assert.equal(state.slots.get('settings.section').length, 0)
  assert.equal(state.slots.get('plugins.bundle.config').length, 0)
  assert.equal(state.locales.size, 0)
  assert.deepEqual(errors, [])
})

test('ZCode route badge registers when its optional services are available', () => {
  const { make, errors } = loadBundle()
  const mod = make()
  const fake = createClientContext()
  fake.addService('modelDirectories', { directoryFor: () => undefined })
  fake.addService('remote', {})
  fake.addService('remote.session', {})
  mod.apply(fake.ctx)
  assert.deepEqual(errors, [])
  assert.deepEqual(fake.state.errors, [])
  const badges = fake.state.slots.get('conversation.input.right')
  assert.equal(badges.length, 1)
  assert.equal(badges[0].options.id, 'zcode-start-plan-route')
  assert.equal(badges[0].options.order, 10)
  assert.deepEqual(Object.keys(badges[0].options.inject('session-1')), [])
  fake.dispose()
  assert.equal(fake.state.slots.get('conversation.input.right').length, 0)
})

test('one client half throwing does not prevent the other half from mounting', () => {
  const { make, errors } = loadBundle()
  const mod = make()
  const fake = createClientContext({ localeThrowsFor: 'autoclaw' })
  const cleanup = mod.apply(fake.ctx)
  assert.equal(typeof cleanup, 'function')
  assert.equal(errors.length, 1)
  assert.match(errors[0][0], /\[dsh-connect-suite\] autoclaw client failed to apply:/)
  assert.match(errors[0][1].message, /simulated locale failure for autoclaw/)
  // AutoClaw's section never mounted, but ZCode's bundle config + sidebar did.
  assert.equal(fake.state.slots.has('settings.section'), false)
  assert.equal(fake.state.slots.get('plugins.bundle.config').length, 1)
  assert.equal(fake.state.slots.get('main').length, 1)
  // AutoClaw's already-created effect is still owned by the fiber and disposed.
  cleanup()
  fake.dispose()
  assert.deepEqual(fake.state.errors, [])
  assert.equal(fake.state.slots.get('plugins.bundle.config').length, 0)
})
