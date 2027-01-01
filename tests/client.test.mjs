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
  const hookStates = []
  let hookCursor = 0
  const fakeReact = {
    createElement(type, props, ...children) { return { type, props, children } },
    Fragment: Symbol('Fragment'),
    useState(value) {
      const index = hookCursor++
      if (!Object.hasOwn(hookStates, index)) hookStates[index] = typeof value === 'function' ? value() : value
      return [hookStates[index], next => {
        hookStates[index] = typeof next === 'function' ? next(hookStates[index]) : next
      }]
    },
    useEffect() {},
    useRef(value) { return { current: value } },
    useMemo(value) { return value() },
    useCallback(value) { return value },
    useSyncExternalStore(_subscribe, getSnapshot) { return getSnapshot() },
    useReducer(reducer, initial) { return [initial, () => {}] },
    useLayoutEffect() {},
    useId() { return `test-id-${hookCursor++}` },
  }
  const make = () => definition.factory(name => {
    requires.push(name)
    if (name === 'react') return fakeReact
    throw new Error(`unexpected browser import: ${name}`)
  })
  /** Render a hook-bearing component with persistent hook state across calls. */
  function render(component, props) {
    hookCursor = 0
    return component(props)
  }
  return { definition, make, requires, errors, localeThrowsFor, render }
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
  assert.deepEqual(requires, ['react', 'react', 'react'])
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

  // The shared shell registers ONE settings section + icon under the merged
  // package id. AutoClaw keeps its composer seats; ZCode keeps its own bundle page.
  const settings = state.slots.get('settings.section')
  assert.equal(settings.length, 1)
  assert.equal(settings[0].options.id, 'dsh-connect-suite')
  assert.equal(settings[0].options.order, 32)
  assert.equal(settings[0].options.label(), 'connect-suite-settings:label')
  assert.equal(settings[0].options.locale, 'connect-suite-settings')
  assert.equal(typeof settings[0].component, 'function')
  const settingsProps = settings[0].options.inject()
  assert.equal(typeof settingsProps.surface, 'string')
  assert.equal(settingsProps.surface, 'section')
  assert.equal(settingsProps.t('title'), 'connect-suite-settings:title')
  assert.equal(typeof settingsProps.autoclaw.component, 'function')
  assert.equal(settingsProps.autoclaw.store.getSnapshot().snapshot, null)
  assert.equal(settingsProps.zcode.label, 'ZCode Start Plan')
  assert.equal(settingsProps.zcode.component, mod.modules.zcode.Panel)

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
  // The merged client owns the only entry: ZCode's old sidebar page/panel
  // registrations must not reappear next to the Zcodivity settings section.
  assert.equal((state.slots.get('main') ?? []).length, 0)
  assert.equal((state.slots.get('sidebar.panellist') ?? []).length, 0)

  // Optional model-route badge is skipped while modelDirectories/remote are absent.
  assert.equal(state.slots.has('conversation.input.right'), false)
  assert.equal(state.injections.some(names => Array.isArray(names) && names.includes('modelDirectories')), true)

  // Locale dictionaries from both halves live in their original namespaces;
  // the merged shell adds its own small namespace for the outer navigation.
  assert.equal(state.locales.has('autoclaw'), true)
  assert.equal(state.locales.has('zcode-start-plan-sidebar'), false)
  assert.equal(state.locales.has('connect-suite-settings'), true)
  assert.equal(state.locales.get('connect-suite-settings').en.label, 'Zcodivity')
  assert.equal(state.locales.get('connect-suite-settings').en.title, 'Zcodivity')
  assert.equal(state.locales.get('connect-suite-settings').en.tabsLabel, 'Zcodivity views')
  assert.equal(state.locales.get('connect-suite-settings').zh.label, 'Zcodivity')
  assert.equal(state.locales.get('connect-suite-settings').zh.title, 'Zcodivity')
  assert.equal(state.locales.get('connect-suite-settings').zh.tabsLabel, 'Zcodivity 视图')
  assert.ok(state.effects.some(label => /autoclaw: requests and shared polling/.test(label)))
  assert.ok(state.effects.some(label => /autoclaw: locale dictionaries/.test(label)))
  assert.ok(state.effects.some(label => /connect-suite: settings locale dictionaries/.test(label)))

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

test('one settings entry keeps all three distinct views alive while switching tabs lazily', () => {
  const { make, render, errors } = loadBundle()
  const mod = make()
  const fake = createClientContext()
  const cleanup = mod.apply(fake.ctx)
  const { state } = fake
  assert.deepEqual(errors, [])
  assert.deepEqual(state.errors, [])

  const settings = state.slots.get('settings.section')
  assert.equal(settings.length, 1, 'both panels must share exactly one settings entry')
  const shell = settings[0].component
  const props = settings[0].options.inject()

  const flatten = tree => {
    const out = []
    const visit = node => {
      if (Array.isArray(node)) { node.forEach(visit); return }
      if (typeof node === 'string') { out.push(node); return }
      if (node === null || node === undefined || typeof node !== 'object') return
      out.push(node)
      if (Array.isArray(node.children)) node.children.forEach(visit)
    }
    visit(tree)
    return out
  }
  const tabsOf = nodes => nodes.filter(node => node.type === 'button' && node.props && node.props.role === 'tab')
  const panelsOf = nodes => nodes.filter(node => node.props && node.props.role === 'tabpanel')

  const initial = flatten(render(shell, props))
  assert.equal(initial.some(node => node.props && node.props['data-connect-suite'] === 'settings'), true)
  const initialTabs = tabsOf(initial)
  assert.equal(initialTabs.length, 4)
  assert.deepEqual(initialTabs.map(tab => tab.children.join('')), ['connect-suite-settings:tab.zcodePlan', 'ZCode Start Plan', 'connect-suite-settings:tab.autoclaw', 'connect-suite-settings:tab.runtime'])
  assert.equal(initialTabs[0].props['aria-selected'], false)
  assert.equal(initialTabs[1].props['aria-selected'], false)
  assert.equal(initialTabs[2].props['aria-selected'], true)
  assert.equal(initialTabs[3].props['aria-selected'], false)
  assert.equal(initialTabs[0].props.id.endsWith('-zcode-plan-tab'), true)
  assert.equal(initialTabs[1].props.id.endsWith('-zcode-tab'), true)
  assert.equal(initialTabs[2].props.id.endsWith('-autoclaw-tab'), true)
  assert.equal(initialTabs[3].props.id.endsWith('-runtime-tab'), true)
  // AutoClaw is still the default view. Secondary tabs are mounted lazily on
  // first selection so opening settings sends no ZCode or runtime requests.
  assert.equal(initial.some(node => node.type === props.autoclaw.component), true)
  assert.equal(initial.some(node => node.type === props.zcode.component), false)
  assert.equal(panelsOf(initial).length, 1)
  assert.equal(panelsOf(initial)[0].props.hidden, false)
  assert.equal(initialTabs[2].props['aria-controls'], panelsOf(initial)[0].props.id)
  assert.equal(panelsOf(initial)[0].props['aria-labelledby'], initialTabs[2].props.id)

  initialTabs[1].props.onClick()
  const zcodeView = flatten(render(shell, props))
  const zcodeTabs = tabsOf(zcodeView)
  const zcodePanels = panelsOf(zcodeView)
  assert.equal(zcodeTabs[1].props['aria-selected'], true)
  assert.equal(zcodePanels.length, 2)
  const autoPanel = zcodePanels.find(panel => panel.props.className.includes('dcs-view-autoclaw'))
  const zPanel = zcodePanels.find(panel => panel.props.className.includes('dcs-view-zcode'))
  assert.equal(autoPanel.props.hidden, true)
  assert.equal(zPanel.props.hidden, false)
  // Both stay mounted: AutoClaw keeps unsaved drafts and ZCode keeps its state.
  assert.equal(zcodeView.some(node => node.type === props.autoclaw.component), true)
  assert.equal(zcodeView.some(node => node.type === props.zcode.component), true)
  assert.equal(zPanel.props.id.endsWith('-zcode-panel'), true)
  assert.equal(zPanel.props['aria-labelledby'], zcodeTabs[1].props.id)

  zcodeTabs[3].props.onClick()
  const runtimeView = flatten(render(shell, props))
  assert.equal(tabsOf(runtimeView)[3].props['aria-selected'], true)
  assert.equal(panelsOf(runtimeView).find(panel => panel.props.className.includes('dcs-view-runtime')).props.hidden, false)
  assert.equal(panelsOf(runtimeView).find(panel => panel.props.className.includes('dcs-view-autoclaw')).props.hidden, true)

  // Arrow keys switch and move the controlled selection (focus itself is
  // delegated to the real tab DOM when available).
  let prevented = false
  tabsOf(runtimeView)[3].props.onKeyDown({
    key: 'ArrowRight',
    preventDefault() { prevented = true },
    currentTarget: { parentElement: null },
  })
  const afterKey = flatten(render(shell, props))
  assert.equal(prevented, true)
  assert.equal(tabsOf(afterKey)[0].props['aria-selected'], true, 'ArrowRight wraps from the rightmost Runtime tab to ZCode Plan')

  cleanup()
  fake.dispose()
  assert.equal(state.registrations.every(record => record.active === false), true)
  assert.equal(state.slots.get('settings.section').length, 0)
  assert.equal(state.slots.get('settings.section.icon').length, 0)
  assert.equal(state.locales.size, 0)
  assert.deepEqual(errors, [])
  assert.deepEqual(state.errors, [])
})

test('ZCode Plan view is distinct from Start Plan and renders paid-plan states, errors and retry', () => {
  const { make, render } = loadBundle()
  const mod = make()
  assert.match(source, /fetchPlanOverview/)
  assert.match(source, /fetch\('\/api\/zcode-plan\/overview'/)
  assert.equal(mod.settings.ZcodePlanContent({ overview: null, loading: true }).props.className, 'dcs-plan-page')
  const ready = mod.settings.ZcodePlanContent({
    loading: false,
    overview: {
      ok: true,
      available: true,
      cacheUpdatedAt: 1_700_000_000_000,
      providers: [
        { id: 'builtin:bigmodel-coding-plan', provider: 'bigmodel', label: 'BigModel Coding Plan（智谱）', status: 'available', available: true, reasonLabel: '已登录并可用（官方状态缓存）' },
        { id: 'builtin:zai-coding-plan', provider: 'zai', label: 'Z.AI Coding Plan（国际站）', status: 'unavailable', available: false, reasonLabel: '官方 ZCode 尚未登录此套餐' },
      ],
    },
    onRefresh() {},
  })
  const flatten = tree => {
    const out = []
    const visit = node => {
      if (Array.isArray(node)) { node.forEach(visit); return }
      if (typeof node === 'string') { out.push(node); return }
      if (node === null || node === undefined || typeof node !== 'object') return
      out.push(node)
      if (Array.isArray(node.children)) node.children.forEach(visit)
    }
    visit(tree)
    return out
  }
  const text = flatten(ready).filter(node => typeof node === 'string').join('')
  assert.match(text, /ZCode Plan/)
  assert.match(text, /付费套餐/)
  assert.match(text, /BigModel Coding Plan/)
  assert.match(text, /已就绪/)
  assert.match(text, /未就绪/)
  assert.doesNotMatch(text, /与 ZCode Start Plan 的区别|本页不读取|不会把付费套餐混入 Start Plan 账号池/)
  assert.equal(flatten(ready).some(node => node.props && node.props.className === 'dcs-plan-note'), false)
  const rows = flatten(ready).filter(node => node.props && node.props['data-plan-provider'])
  assert.deepEqual(rows.map(row => row.props['data-plan-status']), ['available', 'unavailable'])
  const unavailable = flatten(mod.settings.ZcodePlanContent({
    loading: false,
    overview: { ok: true, available: false, message: '请先安装并登录官方 ZCode 客户端或 CLI。', providers: [] },
    onRefresh() {},
  }))
  assert.equal(unavailable.some(node => node.props && node.props['data-zcode-plan-state'] === 'unavailable'), true)
  assert.match(unavailable.filter(node => typeof node === 'string').join(''), /请先安装并登录官方 ZCode/)
  const failed = flatten(mod.settings.ZcodePlanContent({ loading: false, overview: null, error: '读取失败：网络不可用', onRefresh() {} }))
  assert.equal(failed.some(node => node.props && node.props.role === 'alert'), true)
  const retry = flatten(mod.settings.ZcodePlanContent({ loading: false, overview: null, error: '读取失败', onRefresh() {} })).find(node => node.type === 'button' && Array.isArray(node.children) && node.children.includes('重新读取'))
  assert.equal(typeof retry.props.onClick, 'function')
  assert.equal(typeof mod.settings.ZcodePlanPanel, 'function')
  assert.equal(typeof mod.settings.ZcodePlanPanel({}).type, 'function')
})

test('ZCode Plan renders official paid model choices, toggles selection and exposes save feedback', () => {
  const { make } = loadBundle()
  const mod = make()
  assert.match(source, /fetchPlanModels/)
  assert.match(source, /fetch\('\/api\/zcode-plan\/models'/)
  assert.match(source, /method: 'POST'/)
  const toggled = []
  const props = {
    loading: false,
    overview: { ok: true, available: true, cacheUpdatedAt: 1_700_000_000_000, providers: [] },
    catalog: {
      ok: true, revision: 52, fetchedAt: 1_700_000_000_000,
      source: '官方公开客户端模型目录（候选模型，不代表账号实时权益）',
      models: [
        { id: 'GLM-5.4', name: 'GLM-5.4', providers: [{ provider: 'bigmodel', modes: ['individual'] }, { provider: 'zai', modes: ['individual'] }] },
        { id: 'GLM-5.3-Flash', name: 'GLM-5.3-Flash', providers: [{ provider: 'bigmodel', modes: ['individual'] }] },
      ],
    },
    selectedModels: ['GLM-5.4'],
    savedModels: ['GLM-5.4'],
    onToggleModel(id) { toggled.push(id) },
    onSaveModels() {},
    onRefresh() {},
  }
  const flatten = tree => {
    const out = []
    const visit = node => {
      if (Array.isArray(node)) { node.forEach(visit); return }
      if (typeof node === 'string') { out.push(node); return }
      if (node === null || node === undefined || typeof node !== 'object') return
      out.push(node)
      if (Array.isArray(node.children)) node.children.forEach(visit)
    }
    visit(tree)
    return out
  }
  const nodes = flatten(mod.settings.ZcodePlanContent(props))
  const checkboxes = nodes.filter(node => node.type === 'input' && node.props.type === 'checkbox')
  assert.equal(checkboxes.length, 2)
  assert.equal(checkboxes[0].props.checked, true)
  assert.equal(checkboxes[1].props.checked, false)
  checkboxes[1].props.onChange()
  assert.deepEqual(toggled, ['GLM-5.3-Flash'])
  const text = nodes.filter(node => typeof node === 'string').join('')
  assert.match(text, /付费套餐可选模型/)
  assert.match(text, /GLM-5\.4/)
  assert.match(text, /BigModel \/ Z\.AI/)
  assert.match(text, /候选模型/)
  assert.match(text, /在 DSH 模型选择器中选择 ZCode Plan 即可调用官方付费通道/)
  assert.match(text, /不消耗 Start Plan 赠送额度/)
  const save = nodes.find(node => node.type === 'button' && Array.isArray(node.children) && node.children.includes('保存已选模型'))
  assert.equal(save.props.disabled, true, 'unchanged selection cannot be saved twice')
  const dirtyNodes = flatten(mod.settings.ZcodePlanContent({ ...props, selectedModels: ['GLM-5.4', 'GLM-5.3-Flash'] }))
  const dirtySave = dirtyNodes.find(node => node.type === 'button' && Array.isArray(node.children) && node.children.includes('保存已选模型'))
  assert.equal(dirtySave.props.disabled, false)
  assert.match(dirtyNodes.filter(node => typeof node === 'string').join(''), /选择已修改，尚未保存/)
  const noticeNodes = flatten(mod.settings.ZcodePlanContent({ ...props, notice: '已保存 1 个 ZCode Plan 模型选择。' }))
  assert.equal(noticeNodes.some(node => node.props && node.props.role === 'status'), true)
  const failedNodes = flatten(mod.settings.ZcodePlanContent({ ...props, catalog: { ok: false, error: 'offline catalogue', models: [] } }))
  assert.match(failedNodes.filter(node => typeof node === 'string').join(''), /模型目录读取失败：offline catalogue/)
})

test('ZCode Plan renders paid account quota and Start Plan excludes accounts classified as paid', () => {
  const { make } = loadBundle()
  const mod = make()
  assert.match(source, /fetchPlanAccounts/)
  assert.match(source, /fetch\('\/api\/zcode-start-plan\/paid-accounts'/)
  const nodes = []
  const visit = node => {
    if (Array.isArray(node)) { node.forEach(visit); return }
    if (typeof node === 'string') { nodes.push(node); return }
    if (node === null || node === undefined || typeof node !== 'object') return
    nodes.push(node)
    if (Array.isArray(node.children)) node.children.forEach(visit)
  }
  visit(mod.settings.ZcodePlanContent({
    loading: false,
    overview: { ok: true, available: true, providers: [] },
    accounts: {
      ok: true,
      accounts: [{
        id: 'paid-1', nickname: '付费测试账号', channel: 'bigmodel', enabled: true,
        limits: [
          { type: 'CREDIT_LIMIT', unit: 3, number: 5, usage: 2000, currentValue: 0, remaining: 2000, remainingPercent: 100 },
          { type: 'CREDIT_LIMIT', unit: 6, number: 1, usage: 10000, currentValue: 2140, remaining: 7859, remainingPercent: 79, nextResetTime: 1798641961983 },
        ],
      }],
    },
    onRefresh() {},
  }))
  const text = nodes.filter(node => typeof node === 'string').join('')
  assert.match(text, /付费 Coding Plan 账号/)
  assert.match(text, /已归入 1 个付费账号/)
  assert.match(text, /付费测试账号/)
  assert.match(text, /5 小时：剩余 2000 \/ 2000（100%）/)
  assert.match(text, /每周：剩余 7859 \/ 10000（79%）/)
  assert.equal(nodes.some(node => node.props && node.props['data-plan-account'] === 'paid-1'), true)
  const meters = nodes.filter(node => node.props && node.props.role === 'progressbar')
  assert.equal(meters.length, 2, '每个付费额度窗口都要有进度条')
  assert.equal(meters[0].props['aria-label'], '5 小时额度剩余比例')
  assert.equal(meters[0].props['aria-valuenow'], 100)
  assert.equal(meters[1].props['aria-label'], '每周额度剩余比例')
  assert.equal(meters[1].props['aria-valuenow'], 79)
  const fills = nodes.filter(node => node.props && node.props['data-plan-percent'] !== undefined)
  assert.deepEqual(fills.map(node => node.props.style.width), ['100%', '79%'])
  assert.match(source, /dcs-plan-progress-fill/)
})

test('ZCode Plan paid quota meters derive remaining percent and never invent missing data', () => {
  const { make } = loadBundle()
  const mod = make()
  const nodes = []
  const visit = node => {
    if (Array.isArray(node)) { node.forEach(visit); return }
    if (node === null || node === undefined || typeof node !== 'object') return
    nodes.push(node)
    if (Array.isArray(node.children)) node.children.forEach(visit)
  }
  visit(mod.settings.ZcodePlanContent({
    loading: false,
    overview: null,
    accounts: {
      ok: true,
      accounts: [{
        id: 'paid-2', nickname: '测试账号', channel: 'zai', enabled: true,
        limits: [
          { unit: 6, usage: 100, remaining: 25 },
          { unit: 3, usage: 10, currentValue: 4, percentage: 40 },
          { unit: 3, usage: 10 },
        ],
      }],
    },
    onRefresh() {},
  }))
  const meters = nodes.filter(node => node.props && node.props.role === 'progressbar')
  assert.deepEqual(meters.map(node => node.props['aria-valuenow']), [25, 60, undefined])
  assert.equal(meters[2].props['aria-valuetext'], '剩余比例未知')
  const fills = nodes.filter(node => node.props && node.props['data-plan-percent'] !== undefined)
  assert.deepEqual(fills.map(node => node.props.style.width), ['25%', '60%', '0%'])
  assert.deepEqual(fills.map(node => node.props['data-plan-percent']), ['25', '60', 'unknown'])
})

test('ZCode Start Plan shows a logged-in paid account as membership only and omits OpenAI/API key panels', () => {
  assert.match(source, /data-other-account/)
  assert.match(source, /function OtherPlanAccountCard\(props\)/)
  assert.match(source, /giftAccounts\.filter\(\(account\) => !startPlanAccountIds\.has\(account\.id\)\)/)
  assert.match(source, /已登录 \$\{giftAccounts\.length\} 个账号 · Start Plan 可用 \$\{accounts\?\.length \?\? 0\} 个/)
  assert.match(source, /h\(OtherPlanAccountCard,\s*\{[\s\S]{0,350}onRemove: \(\) => void act\('\/remove', \{ id: account\.id \}\)/)
  assert.match(source, /已保存在本机，但不属于 Start Plan 赠送号池，不参与赠送额度选号；额度与模型请在 ZCode Plan 查看。/)
  assert.match(source, /h\(ClaimSection,\s*\{\s*accounts: claimAccounts/)
  assert.doesNotMatch(source, /h\(OpenAiGatewaySection/)
  assert.doesNotMatch(source, /h\(DistributionKeysSection/)
  assert.doesNotMatch(source, /const \[distKeys, setDistKeys\]|setDistKeys\(|api\('\/openai-gateway'\)|fetch\(`\$\{API\}\/distribution-keys`\)/)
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
  // AutoClaw's section never mounted, but ZCode's bundle config still did.
  // The merged client never falls back to the separate ZCode sidebar entry.
  assert.equal(fake.state.slots.has('settings.section'), false)
  assert.equal(fake.state.slots.get('plugins.bundle.config').length, 1)
  assert.equal((fake.state.slots.get('main') ?? []).length, 0)
  assert.equal((fake.state.slots.get('sidebar.panellist') ?? []).length, 0)
  // AutoClaw's already-created effect is still owned by the fiber and disposed.
  cleanup()
  fake.dispose()
  assert.deepEqual(fake.state.errors, [])
  assert.equal(fake.state.slots.get('plugins.bundle.config').length, 0)
})

test('vendored ZCode client keeps its standalone sidebar when applied without suite options', () => {
  const { make, errors } = loadBundle()
  const mod = make()
  const fake = createClientContext()
  mod.modules.zcode.apply(fake.ctx)
  assert.deepEqual(errors, [])
  assert.deepEqual(fake.state.errors, [])
  assert.deepEqual(fake.state.slots.get('main').map(record => record.options.key), ['zcode-start-plan'])
  assert.deepEqual(fake.state.slots.get('sidebar.panellist').map(record => record.options.id), ['zcode-start-plan'])
  fake.dispose()
  assert.equal(fake.state.slots.get('main').length, 0)
  assert.equal(fake.state.slots.get('sidebar.panellist').length, 0)
})

test('ZCode Plan 偏好面板只提供有效选项、显示未保存状态并保持加载/保存期间不可编辑', () => {
  const { make } = loadBundle()
  const mod = make()
  const flatten = tree => {
    const out = []
    const visit = node => {
      if (Array.isArray(node)) { node.forEach(visit); return }
      if (typeof node === 'string') { out.push(node); return }
      if (node === null || node === undefined || typeof node !== 'object') return
      out.push(node)
      if (typeof node.type === 'function') visit(node.type(node.props))
      if (Array.isArray(node.children)) node.children.forEach(visit)
    }
    visit(tree)
    return out
  }
  const changes = []
  let saves = 0
  const props = {
    preferences: { defaultReasoningEffort: 'auto', responseDetail: 'model' },
    savedPreferences: { defaultReasoningEffort: 'auto', responseDetail: 'model' },
    defaults: { available: true, managed: false, provider: 'deepseek', model: 'deepseek-chat', resetAvailable: false },
    savedModels: ['GLM-5.4', 'GLM-5.3-Flash'],
    onPreferenceChange: (key, value) => changes.push([key, value]),
    onSavePreferences: () => { saves += 1 },
  }
  const nodes = flatten(mod.settings.ZcodePlanPreferencesSection(props))
  const choices = nodes.filter(node => node.props && node.props['data-plan-choice'])
  assert.deepEqual(choices.map(node => node.props['data-plan-choice']), [
    'reasoning:auto', 'reasoning:low', 'reasoning:high', 'reasoning:max',
    'detail:model', 'detail:concise', 'detail:balanced', 'detail:detailed',
  ])
  assert.deepEqual(choices.map(node => node.children.join('')), ['自动', '低', '高', '最高', '跟随模型', '简洁', '均衡', '详细'])
  assert.equal(choices.every(node => node.props.disabled === false && node.props.role === 'radio'), true)
  assert.equal(choices[0].props['aria-checked'], true)
  assert.equal(choices[4].props['aria-checked'], true)
  choices[2].props.onClick()
  choices[6].props.onClick()
  assert.deepEqual(changes, [['defaultReasoningEffort', 'high'], ['responseDetail', 'balanced']])
  const saveOf = list => list.find(node => node.props && node.props['data-plan-save-preferences'])
  assert.equal(saveOf(nodes).props.disabled, true)
  const dirty = flatten(mod.settings.ZcodePlanPreferencesSection({ ...props, preferences: { defaultReasoningEffort: 'high', responseDetail: 'balanced' } }))
  assert.equal(saveOf(dirty).props.disabled, false)
  assert.match(dirty.filter(node => typeof node === 'string').join(''), /偏好已修改，尚未保存/)
  saveOf(dirty).props.onClick()
  assert.equal(saves, 1)
  const saving = flatten(mod.settings.ZcodePlanPreferencesSection({ ...props, prefSaving: true }))
  assert.equal(saveOf(saving).props.disabled, true)
  assert.equal(saveOf(saving).children.join(''), '保存中…')
  assert.equal(saving.filter(node => node.props && node.props['data-plan-choice']).every(node => node.props.disabled === true), true)
  const loading = flatten(mod.settings.ZcodePlanPreferencesSection({ ...props, loading: true }))
  assert.equal(loading.filter(node => node.props && node.props['data-plan-choice']).every(node => node.props.disabled === true), true)
  const broken = flatten(mod.settings.ZcodePlanPreferencesSection({ ...props, preferences: null, savedPreferences: null, preferencesError: '读取偏好失败：HTTP 500' }))
  assert.equal(broken.filter(node => node.props && node.props['data-plan-choice']).every(node => node.props.disabled === true), true)
  assert.equal(broken.some(node => node.props && node.props.role === 'alert' && node.children.includes('读取偏好失败：HTTP 500')), true)
  const text = nodes.filter(node => typeof node === 'string').join('')
  assert.match(text, /仅作用于 ZCode Plan 付费通道/)
  assert.match(text, /不是上游原生 verbosity 参数/)
  assert.doesNotMatch(text, /速度|闪电|输入预测|推理摘要|Beta|输出详略/)
})

test('ZCode Plan 默认模型面板仅对已保存模型提供操作，显示真实状态、回退错误和缺失模型警告', () => {
  const { make } = loadBundle()
  const mod = make()
  const flatten = tree => {
    const out = []
    const visit = node => {
      if (Array.isArray(node)) { node.forEach(visit); return }
      if (typeof node === 'string') { out.push(node); return }
      if (node === null || node === undefined || typeof node !== 'object') return
      out.push(node)
      if (typeof node.type === 'function') visit(node.type(node.props))
      if (Array.isArray(node.children)) node.children.forEach(visit)
    }
    visit(tree)
    return out
  }
  const selected = []
  let resets = 0
  const props = {
    preferences: { defaultReasoningEffort: 'auto', responseDetail: 'model' },
    savedPreferences: { defaultReasoningEffort: 'auto', responseDetail: 'model' },
    defaults: { available: true, managed: true, provider: 'zcode-plan', model: 'GLM-5.4', reasoningEffort: 'max', resetAvailable: true },
    savedModels: ['GLM-5.4', 'GLM-5.3-Flash'],
    onSelectDefault: id => selected.push(id),
    onResetDefault: () => { resets += 1 },
  }
  const render = overrides => flatten(mod.settings.ZcodePlanPreferencesSection({ ...props, ...overrides }))
  const nodes = render({})
  const textOf = list => list.filter(node => typeof node === 'string').join('')
  assert.match(textOf(nodes), /当前默认：ZCode Plan · GLM-5\.4 · 推理档位 max/)
  const modelButtons = list => list.filter(node => node.props && node.props['data-default-model'])
  assert.equal(modelButtons(nodes).length, 2)
  assert.equal(modelButtons(nodes)[0].props.disabled, true, 'the current model must not be selected again')
  assert.equal(modelButtons(nodes)[0].props['data-default-current'], 'true')
  assert.equal(modelButtons(nodes)[1].props.disabled, false)
  modelButtons(nodes)[1].props.onClick()
  assert.deepEqual(selected, ['GLM-5.3-Flash'])
  const reset = nodes.find(node => node.type === 'button' && node.children.includes('恢复 DSH 内置默认'))
  assert.ok(reset)
  reset.props.onClick()
  assert.equal(resets, 1)
  const busy = render({ defaultBusy: true })
  assert.equal(modelButtons(busy).every(node => node.props.disabled === true), true)
  assert.equal(busy.find(node => node.type === 'button' && node.children.includes('处理中…')).props.disabled, true)
  const gap = render({ defaults: { ...props.defaults, model: 'GLM-OLD' } })
  assert.match(textOf(gap), /这个默认模型已不在已保存的 ZCode Plan 模型列表中/)
  const inherited = render({ defaults: { available: true, managed: false, provider: 'deepseek', model: 'deepseek-chat' } })
  assert.match(textOf(inherited), /当前默认：deepseek · deepseek-chat（非 ZCode Plan）/)
  assert.equal(inherited.some(node => node.type === 'button' && node.children.includes('恢复 DSH 内置默认')), false)
  const noReset = render({ defaults: { ...props.defaults, resetAvailable: false } })
  assert.match(textOf(noReset), /未提供可验证的恢复内置默认入口/)
  const fallback = render({ defaults: { available: true, managed: true, provider: 'zcode-plan', model: 'GLM-5.4', resetAvailable: false } })
  assert.match(textOf(fallback), /推理档位跟随模型默认/)
  const unavailable = render({ defaults: { available: false, managed: false, resetAvailable: false, reason: '当前宿主未提供默认模型服务。' } })
  assert.match(textOf(unavailable), /当前宿主未提供默认模型服务/)
  assert.equal(modelButtons(unavailable).length, 0)
  const empty = render({ savedModels: [] })
  assert.equal(modelButtons(empty).length, 0)
  assert.match(textOf(empty), /请先在“付费套餐可选模型”中勾选并保存至少一个模型/)
  const loading = render({ loading: true, defaults: null })
  assert.match(textOf(loading), /正在读取 DSH 当前默认模型/)
  const other = render({ defaults: { available: true, managed: false, provider: 'deepseek', model: 'deepseek-chat' }, savedModels: ['GLM-5.4'] })
  modelButtons(other)[0].props.onClick()
  assert.deepEqual(selected, ['GLM-5.3-Flash', 'GLM-5.4'])
})

test('ZCode 模型菜单入口仅在付费或赠送通道显示，并可打开上下文面板', () => {
  const { make } = loadBundle()
  const mod = make()
  const { ZcodeContextOption, ZcodeContextPane } = mod.settings
  assert.equal(ZcodeContextOption({}), null)
  assert.equal(ZcodeContextOption({ useProjection: key => { assert.equal(key, 'modelSelection'); return { next: { provider: 'deepseek' } } }, openPane() {} }), null)
  let opened
  const props = {
    useProjection: () => ({ next: null, lastUsed: { provider: 'zcode-plan' } }),
    openPane: pane => { opened = pane },
  }
  const row = ZcodeContextOption(props)
  assert.equal(row.type, 'button')
  assert.equal(row.props.role, 'menuitem')
  assert.equal(row.props['data-model-menu-pane'], 'zcodivity-context')
  assert.equal(row.children.map(child => typeof child === 'string' ? child : child.children.join('')).join(' '), '上下文与压缩 窗口 · 压缩 ›')
  row.props.onClick()
  assert.equal(opened.key, 'zcodivity-context')
  assert.equal(opened.title, '上下文与压缩')
  for (const provider of ['zcode-start-plan', 'zcode-start-plan-acct-123']) {
    assert.ok(ZcodeContextOption({ useProjection: () => ({ next: { provider } }), openPane() {} }))
  }
  let lockedOpened = false
  const locked = ZcodeContextOption({ ...props, locked: true, openPane() { lockedOpened = true } })
  assert.equal(locked.props.disabled, true)
  locked.props.onClick()
  assert.equal(lockedOpened, false)
  assert.equal(ZcodeContextPane, mod.settings.ZcodeContextPane)
})

test('模型菜单 slot 注册相互隔离，卸载时一并移除', () => {
  const { make, errors } = loadBundle()
  const mod = make()
  const fake = createClientContext()
  mod.settings.registerModelMenu(fake.ctx)
  assert.deepEqual(errors, [])
  assert.deepEqual(fake.state.errors, [])
  const options = fake.state.slots.get('conversation.input.model.options')
  const panes = fake.state.slots.get('conversation.input.model.pane')
  assert.equal(options.length, 1)
  assert.equal(options[0].options.id, 'zcodivity-context')
  assert.equal(options[0].component, mod.settings.ZcodeContextOption)
  assert.equal(panes.length, 1)
  assert.equal(panes[0].options.key, 'zcodivity-context')
  assert.equal(panes[0].component, mod.settings.ZcodeContextPane)
  fake.dispose()
  assert.equal((fake.state.slots.get('conversation.input.model.options') ?? []).length, 0)
  assert.equal((fake.state.slots.get('conversation.input.model.pane') ?? []).length, 0)
  assert.deepEqual(errors, [])
  assert.deepEqual(fake.state.errors, [])
})

test('上下文与压缩菜单提供窗口和阈值选择、真实预览、错误重试与忙碌保护', () => {
  const { make } = loadBundle()
  const mod = make()
  const flatten = tree => {
    const out = []
    const visit = node => {
      if (Array.isArray(node)) { node.forEach(visit); return }
      if (typeof node === 'string') { out.push(node); return }
      if (node === null || node === undefined || typeof node !== 'object') return
      out.push(node)
      if (Array.isArray(node.children)) node.children.forEach(visit)
    }
    visit(tree)
    return out
  }
  const textOf = nodes => nodes.filter(node => typeof node === 'string').join('')
  const preview = {
    zcodePlan: {
      modelContextWindow: 1_000_000,
      baseContextWindow: 1_000_000,
      effectiveContextWindow: 1_000_000,
      effectiveMaxOutputTokens: 128_000,
    },
    zcodeStartPlan: {
      modelContextWindow: 1_000_000,
      baseContextWindow: 1_000_000,
      effectiveContextWindow: 500_000,
      effectiveMaxOutputTokens: 65_536,
    },
  }
  const settings = { contextWindow: 0, autoCompactThreshold: '', maxOutputTokens: 0 }
  const calls = { context: [], threshold: [], retry: 0 }
  const render = overrides => flatten(mod.settings.ZcodeContextPaneContent({
    settings,
    preview,
    provider: 'zcode-plan',
    locked: false,
    loading: false,
    saving: false,
    error: null,
    notice: null,
    onSelectContext: value => calls.context.push(value),
    onSelectThreshold: value => calls.threshold.push(value),
    onRetry: () => { calls.retry += 1 },
    ...overrides,
  }))
  const nodes = render({})
  const text = textOf(nodes)
  assert.match(text, /ZCode Plan · 当前生效自动压缩窗口约 1M选定预算 跟随模型 · 模型上限 1M · 最大输出 128K/)
  assert.match(text, /只影响 ZCode Plan 与 ZCode Start Plan/)
  assert.match(text, /思考强度由 DSH 原生选项管理/)
  const ctxButtons = list => list.filter(node => node.props && Object.hasOwn(node.props, 'data-context-window'))
  const thresholdButtons = list => list.filter(node => node.props && Object.hasOwn(node.props, 'data-compact-threshold'))
  assert.deepEqual(ctxButtons(nodes).map(node => node.props['data-context-window']), ['0', '128000', '256000', '512000', '1000000'])
  assert.deepEqual(ctxButtons(nodes).map(node => node.props['aria-checked']), [true, false, false, false, false])
  assert.deepEqual(thresholdButtons(nodes).map(node => node.props['data-compact-threshold']), ['default', '85%', '70%', '50%'])
  assert.deepEqual(thresholdButtons(nodes).map(node => node.props['aria-checked']), [true, false, false, false])
  assert.equal(ctxButtons(nodes)[0].props.autoFocus, true)
  assert.equal(thresholdButtons(nodes)[0].props.autoFocus, undefined)
  ctxButtons(nodes)[2].props.onClick()
  thresholdButtons(nodes)[2].props.onClick()
  ctxButtons(nodes)[0].props.onClick()
  thresholdButtons(nodes)[0].props.onClick()
  assert.deepEqual(calls.context, [256_000])
  assert.deepEqual(calls.threshold, ['70%'])

  const tuned = render({
    settings: { contextWindow: 512_000, autoCompactThreshold: '70%', maxOutputTokens: 65_536 },
    preview: {
      ...preview,
      zcodePlan: { modelContextWindow: 1_000_000, baseContextWindow: 512_000, effectiveContextWindow: 358_400, effectiveMaxOutputTokens: 65_536 },
    },
    provider: 'zcode-start-plan',
    notice: '已应用，下一次请求生效。',
  })
  assert.match(textOf(tuned), /已应用，下一次请求生效。/)
  const startText = textOf(tuned)
  assert.match(startText, /ZCode Start Plan · 当前生效自动压缩窗口约 500K/)
  const tunedPlan = render({
    settings: { contextWindow: 512_000, autoCompactThreshold: '70%', maxOutputTokens: 65_536 },
    preview: {
      ...preview,
      zcodePlan: { modelContextWindow: 1_000_000, baseContextWindow: 512_000, effectiveContextWindow: 358_400, effectiveMaxOutputTokens: 65_536 },
    },
  })
  assert.match(textOf(tunedPlan), /自动压缩窗口约 358K选定预算 512K · 模型上限 1M · 最大输出 64K/)
  assert.equal(ctxButtons(tunedPlan).find(node => node.props['data-context-window'] === '512000').props['aria-checked'], true)
  assert.equal(ctxButtons(tunedPlan).find(node => node.props['data-context-window'] === '512000').props.autoFocus, true)
  assert.equal(thresholdButtons(tunedPlan).find(node => node.props['data-compact-threshold'] === '70%').props['aria-checked'], true)

  const loading = render({ settings: null, preview: null, loading: true })
  assert.match(textOf(loading), /正在读取当前预算…/)
  assert.equal([...ctxButtons(loading), ...thresholdButtons(loading)].every(node => node.props.disabled === true), true)
  const saving = render({ saving: true })
  assert.equal([...ctxButtons(saving), ...thresholdButtons(saving)].every(node => node.props.disabled === true), true)
  const locked = render({ locked: true })
  assert.equal([...ctxButtons(locked), ...thresholdButtons(locked)].every(node => node.props.disabled === true), true)
  ctxButtons(locked)[1].props.onClick()
  thresholdButtons(locked)[1].props.onClick()
  assert.deepEqual(calls.context, [256_000])
  assert.deepEqual(calls.threshold, ['70%'])
  const failed = render({ error: '读取失败：HTTP 500' })
  const alert = failed.find(node => node.props && node.props.role === 'alert')
  assert.equal(alert.children.join(''), '读取失败：HTTP 500')
  const retry = failed.find(node => node.type === 'button' && node.children.includes('重新读取'))
  retry.props.onClick()
  assert.equal(calls.retry, 1)
})

test('运行与生态页显示新预算预览并可切换上下文窗口', () => {
  const { make } = loadBundle()
  const mod = make()
  const flatten = tree => {
    const out = []
    const visit = node => {
      if (Array.isArray(node)) { node.forEach(visit); return }
      if (typeof node === 'string') { out.push(node); return }
      if (node === null || node === undefined || typeof node !== 'object') return
      out.push(node)
      if (Array.isArray(node.children)) node.children.forEach(visit)
    }
    visit(tree)
    return out
  }
  const textOf = nodes => nodes.filter(node => typeof node === 'string').join('')
  const settings = { contextWindow: 0, autoCompactThreshold: '', maxOutputTokens: 0, autoContinueOnMaxTokens: true, autoReconnectOnDrop: true, autoContinueProgressStop: true }
  const preview = {
    zcodePlan: { modelContextWindow: 1_000_000, baseContextWindow: 1_000_000, effectiveContextWindow: 1_000_000, effectiveMaxOutputTokens: 128_000 },
    zcodeStartPlan: { modelContextWindow: 1_000_000, baseContextWindow: 1_000_000, effectiveContextWindow: 1_000_000, effectiveMaxOutputTokens: 128_000 },
  }
  const updates = []
  const render = overrides => flatten(mod.settings.RuntimeEcosystemContent({
    settings,
    preview,
    draftThreshold: '',
    loading: false,
    saving: false,
    error: null,
    notice: null,
    onUpdateField: (field, value) => updates.push([field, value]),
    ...overrides,
  }))
  const nodes = render({})
  const text = textOf(nodes)
  assert.match(text, /GLM-5\.4、GLM-5\.3、GLM-5\.3-Flash 原生支持 1M/)
  assert.match(text, /ZCode Plan（付费）当前生效预算/)
  assert.match(text, /自动压缩窗口约 1M · 选定预算 1M \/ 模型上限 1M · 最大输出 128K/)
  assert.match(text, /ZCode Start Plan（赠送）当前生效预算/)
  const radios = nodes.filter(node => node.props && Object.hasOwn(node.props, 'data-context-window'))
  assert.equal(radios.length, 5)
  assert.equal(radios[0].props['aria-checked'], true)
  radios[2].props.onClick()
  radios[0].props.onClick()
  assert.deepEqual(updates, [['contextWindow', 256_000]])

  const maxOutputRadios = nodes.filter(node => node.props && node.props.role === 'radio' && node.type === 'button' && node.props.className === 'dcs-pref-choice' && !Object.hasOwn(node.props, 'data-context-window'))
  assert.equal(maxOutputRadios.length, 5, 'default max-output option should be selected for numeric zero')
  assert.equal(maxOutputRadios[0].children.join(''), '默认')
  assert.equal(maxOutputRadios[0].props['aria-checked'], true)

  const tuned = render({
    settings: { ...settings, contextWindow: 512_000, autoCompactThreshold: '70%', maxOutputTokens: 65_536 },
    preview: {
      zcodePlan: { modelContextWindow: 1_000_000, baseContextWindow: 512_000, effectiveContextWindow: 358_400, effectiveMaxOutputTokens: 65_536 },
      zcodeStartPlan: { modelContextWindow: 1_000_000, baseContextWindow: 512_000, effectiveContextWindow: 358_400, effectiveMaxOutputTokens: 65_536 },
    },
  })
  assert.match(textOf(tuned), /自动压缩窗口约 358K · 选定预算 512K \/ 模型上限 1M · 最大输出 64K/)
  assert.equal(tuned.filter(node => node.props && node.props['data-context-window'] === '512000')[0].props['aria-checked'], true)
})
