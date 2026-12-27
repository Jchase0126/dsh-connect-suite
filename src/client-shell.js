/**
 * Merged settings shell embedded into the generated root client by
 * scripts/build-client.mjs. It intentionally uses the generated factory's
 * `React` import and owns only navigation/chrome: both feature panels remain
 * in their vendored homes and keep their own state, requests and styles.
 */
const __suite = (() => {
  'use strict'
  const h = React.createElement
  const SETTINGS_NS = 'connect-suite-settings'
  const COPY = {
    en: {
      label: 'Zcodivity',
      title: 'Zcodivity',
      description: 'Manage AutoClaw accounts and credits, plus ZCode Plan (paid) and ZCode Start Plan (official gift) separately.',
      tabsLabel: 'Zcodivity views',
      'tab.autoclaw': 'AutoClaw',
      'tab.zcodePlan': 'ZCode Plan',
    },
    zh: {
      label: 'Zcodivity',
      title: 'Zcodivity',
      description: '统一管理 AutoClaw 账号与积分，并独立查看 ZCode Plan（官方付费套餐）与 ZCode Start Plan（官方赠送额度）。',
      tabsLabel: 'Zcodivity 视图',
      'tab.autoclaw': 'AutoClaw',
      'tab.zcodePlan': 'ZCode Plan',
    },
  }
  const CSS = `
    .dcs-page { box-sizing: border-box; width: 100%; max-width: 980px; margin: 0 auto; padding: 24px; color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; line-height: 1.6; }
    .dcs-page *, .dcs-page *::before, .dcs-page *::after { box-sizing: border-box; }
    .dcs-page ::selection { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-2); }
    .dcs-bar { display: flex; align-items: center; justify-content: space-between; gap: 14px 20px; flex-wrap: wrap; padding: 14px 16px; border: 0.5px solid var(--dsw-alias-settings-card-stroke); border-radius: var(--dsw-radius-panel, 12px); background: var(--dsw-alias-bg-layer-1); box-shadow: var(--dsw-shadow-lv1); }
    .dcs-brand { display: flex; align-items: center; gap: 12px; flex: 1 1 360px; min-width: 0; }
    .dcs-mark { display: grid; place-items: center; flex: none; width: 34px; height: 34px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 10px; color: var(--dsw-alias-brand-primary); background: var(--dsw-alias-bg-layer-2); }
    .dcs-copy { min-width: 0; }
    .dcs-title { margin: 0; font: inherit; font-size: 16px; line-height: 24px; font-weight: 600; color: var(--dsw-alias-label-primary); }
    .dcs-subtitle { margin: 2px 0 0; font: inherit; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
    .dcs-switch { display: flex; align-items: stretch; gap: 2px; flex: 0 1 460px; min-width: 360px; padding: 4px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 999px; background: var(--dsw-alias-bg-layer-2); }
    .dcs-tab { appearance: none; flex: 1 1 0; min-width: 0; min-height: 32px; margin: 0; padding: 4px 12px; border: 0; border-radius: 999px; background: transparent; box-shadow: none; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 13px; line-height: 20px; font-weight: 400; text-align: center; white-space: nowrap; cursor: pointer; transition: color var(--ds-transition-duration-fast, 150ms) var(--ds-ease-in-out, ease), background-color var(--ds-transition-duration-fast, 150ms) var(--ds-ease-in-out, ease); }
    .dcs-tab:hover { color: var(--dsw-alias-label-primary); background: transparent; }
    .dcs-tab[aria-selected='true'], .dcs-tab[aria-selected='true']:hover { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base); box-shadow: var(--dsw-shadow-lv1); font-weight: 600; }
    .dcs-tab:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
    .dcs-view { min-width: 0; margin-top: 16px; }
    .dcs-view[hidden] { display: none; }
    .dcs-plan-card { padding: 20px; border: 0.5px solid var(--dsw-alias-settings-card-stroke); border-radius: var(--dsw-radius-panel, 12px); background: var(--dsw-alias-bg-layer-1); box-shadow: var(--dsw-shadow-lv1); }
    .dcs-plan-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-bottom: 14px; }
    .dcs-plan-title { margin: 0; font: inherit; font-size: 16px; font-weight: 600; color: var(--dsw-alias-label-primary); }
    .dcs-plan-subtitle { margin: 3px 0 0; font-size: 12px; color: var(--dsw-alias-label-secondary); }
    .dcs-plan-badge { flex: none; padding: 2px 9px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 999px; color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2); font-size: 11px; }
    .dcs-plan-empty { padding: 12px 14px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 10px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); }
    .dcs-plan-list { display: grid; gap: 8px; }
    .dcs-plan-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 11px 13px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 10px; background: var(--dsw-alias-bg-layer-2); }
    .dcs-plan-row-main { display: grid; gap: 2px; min-width: 0; }
    .dcs-plan-name { font-weight: 600; color: var(--dsw-alias-label-primary); }
    .dcs-plan-reason { color: var(--dsw-alias-label-secondary); font-size: 12px; }
    .dcs-plan-pill { flex: none; padding: 2px 8px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 999px; color: var(--dsw-alias-label-secondary); font-size: 11px; }
    .dcs-plan-pill.is-ready { color: var(--dsw-alias-brand-primary); border-color: var(--dsw-alias-brand-primary); }
    .dcs-plan-meta { margin-top: 10px; color: var(--dsw-alias-label-secondary); font-size: 11px; }
    .dcs-plan-note { display: grid; gap: 4px; margin-top: 16px; padding-top: 14px; border-top: 0.5px solid var(--dsw-alias-border-l2); color: var(--dsw-alias-label-secondary); }
    .dcs-plan-note strong { color: var(--dsw-alias-label-primary); font-weight: 600; }
    .dcs-plan-note p { margin: 0; }
    .dcs-plan-actions { display: flex; align-items: center; gap: 10px; margin-top: 16px; }
    .dcs-plan-error { margin-bottom: 12px; padding: 10px 12px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 10px; color: var(--dsw-alias-error-primary, #e5484d); background: var(--dsw-alias-bg-layer-2); }
    .dcs-plan-button { appearance: none; min-height: 30px; padding: 4px 12px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 8px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); font: inherit; cursor: pointer; }
    .dcs-plan-button:hover:not(:disabled) { border-color: var(--dsw-alias-brand-primary); }
    .dcs-plan-button:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
    .dcs-plan-button:disabled { opacity: 0.55; cursor: default; }
    /* AutoClaw owns its inner page's spacing; the shell owns the outer gutter. */
    .dcs-view > .ac-page { width: 100%; max-width: none; margin: 0; padding: 0; }
    @media (max-width: 760px) {
      .dcs-switch { flex: 1 1 100%; min-width: 0; }
    }
    @media (max-width: 620px) {
      .dcs-page { padding: 16px; }
      .dcs-bar { padding: 12px; }
      .dcs-mark { width: 30px; height: 30px; }
      .dcs-tab { padding: 4px 7px; font-size: 12px; }
    }
    @media (prefers-reduced-motion: reduce) { .dcs-tab { transition: none; } }
  `

  async function fetchPlanOverview() {
    let response
    try {
      response = await fetch('/api/zcode-plan/overview', { credentials: 'same-origin', headers: { accept: 'application/json' } })
    } catch {
      throw new Error('无法连接本机 DSH 服务读取 ZCode Plan 状态，请确认插件已重新加载。')
    }
    let body = null
    try { body = await response.json() } catch { /* handled below */ }
    if (!response.ok || !body || body.ok !== true) {
      const reason = body && typeof body.error === 'string' && body.error.length > 0 ? body.error : `HTTP ${response.status}`
      throw new Error(`读取 ZCode Plan 状态失败：${reason}`)
    }
    return body
  }

  function formatPlanTime(ms) {
    if (!Number.isFinite(ms) || ms <= 0) return '未知时间'
    try { return new Date(ms).toLocaleString('zh-CN', { hour12: false }) } catch { return new Date(ms).toISOString() }
  }

  /** Pure state view so loading/empty/error/readback can be rendered and tested directly. */
  function ZcodePlanContent(props) {
    const { overview, loading, error, onRefresh } = props
    const providers = overview && Array.isArray(overview.providers) ? overview.providers : []
    return h('section', { className: 'dcs-plan-page', 'data-zcode-plan': 'paid' },
      h('div', { className: 'dcs-plan-card' },
        h('div', { className: 'dcs-plan-head' },
          h('div', null,
            h('h3', { className: 'dcs-plan-title' }, 'ZCode Plan'),
            h('p', { className: 'dcs-plan-subtitle' }, '官方付费 Coding Plan · 与官方赠送的 ZCode Start Plan 分开管理')
          ),
          h('span', { className: 'dcs-plan-badge' }, '付费套餐')
        ),
        error ? h('div', { className: 'dcs-plan-error', role: 'alert' }, error) : null,
        loading === true
          ? h('div', { className: 'dcs-plan-empty', 'data-zcode-plan-state': 'loading' }, '正在读取本机官方 ZCode 的付费套餐状态…')
          : overview
            ? overview.available === true
              ? h('div', { className: 'dcs-plan-list', 'data-zcode-plan-state': 'ready' },
                  providers.length > 0
                    ? providers.map(provider => h('div', {
                        key: provider.id,
                        className: 'dcs-plan-row',
                        'data-plan-provider': provider.provider,
                        'data-plan-status': provider.status,
                      },
                        h('div', { className: 'dcs-plan-row-main' },
                          h('span', { className: 'dcs-plan-name' }, provider.label),
                          h('span', { className: 'dcs-plan-reason' }, provider.reasonLabel)
                        ),
                        h('span', { className: `dcs-plan-pill${provider.available === true ? ' is-ready' : ''}` }, provider.available === true ? '已就绪' : '未就绪')
                      ))
                    : h('div', { className: 'dcs-plan-empty' }, '官方状态缓存没有返回付费套餐条目。')
                )
              : h('div', { className: 'dcs-plan-empty', 'data-zcode-plan-state': 'unavailable' }, overview.message || '暂未检测到本机官方 ZCode 的付费套餐状态。')
            : null,
        h('div', { className: 'dcs-plan-meta' },
          overview && overview.available === true
            ? `官方状态缓存更新于 ${formatPlanTime(overview.cacheUpdatedAt)} · 本页只读，不读取、不解密、不复制官方登录凭据。`
            : '本页不读取、不解密、不复制官方登录凭据。'
        ),
        h('div', { className: 'dcs-plan-note' },
          h('strong', null, '与 ZCode Start Plan 的区别'),
          h('p', null, 'ZCode Plan 是官方付费 Coding Plan；ZCode Start Plan 是官方赠送额度，继续使用独立的 Start Plan 账号池、体验套餐领取和免费选号。'),
          h('p', null, '此页只读报告官方 ZCode 已写入本机的付费套餐可用状态，不会把付费套餐混入 Start Plan 账号池，也不会自动领取或消耗任何额度。要在 DSH 中调用付费套餐，请使用官方 ZCode 客户端或独立的桥接方案。')
        ),
        h('div', { className: 'dcs-plan-actions' },
          h('button', { type: 'button', className: 'dcs-plan-button', disabled: loading === true, onClick: onRefresh }, loading === true ? '读取中…' : '重新读取')
        )
      )
    )
  }

  function ZcodePlanPanel() {
    const [revision, setRevision] = React.useState(0)
    const [state, setState] = React.useState({ loading: true, overview: null, error: null })
    React.useEffect(() => {
      let active = true
      setState(previous => ({ ...previous, loading: true, error: null }))
      fetchPlanOverview().then(overview => {
        if (active) setState({ loading: false, overview, error: null })
      }, failure => {
        if (active) setState({ loading: false, overview: null, error: failure instanceof Error ? failure.message : String(failure) })
      })
      return () => { active = false }
    }, [revision])
    return h(ZcodePlanContent, {
      overview: state.overview,
      loading: state.loading,
      error: state.error,
      onRefresh: () => setRevision(value => value + 1),
    })
  }

  function SettingsShell(props) {
    const { autoclaw, zcode, t } = props
    const [active, setActive] = React.useState('autoclaw')
    // Lazy-mount ZCode on first visit, then keep both panels mounted so hidden
    // forms/drafts survive switching. AutoClaw starts mounted as the default view.
    const [visitedZcode, setVisitedZcode] = React.useState(false)
    const [visitedZcodePlan, setVisitedZcodePlan] = React.useState(false)
    const baseId = React.useId()
    const tabs = [
      { id: 'autoclaw', label: t('tab.autoclaw') },
      { id: 'zcode-plan', label: t('tab.zcodePlan') },
      { id: 'zcode', label: zcode.label },
    ]
    const choose = id => {
      if (id === 'zcode') setVisitedZcode(true)
      if (id === 'zcode-plan') setVisitedZcodePlan(true)
      setActive(id)
    }
    const onTabKeyDown = (event, index) => {
      let nextIndex = null
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') nextIndex = (index + 1) % tabs.length
      else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') nextIndex = (index - 1 + tabs.length) % tabs.length
      else if (event.key === 'Home') nextIndex = 0
      else if (event.key === 'End') nextIndex = tabs.length - 1
      if (nextIndex === null) return
      event.preventDefault()
      choose(tabs[nextIndex].id)
      const host = event.currentTarget && event.currentTarget.parentElement
      const buttons = host && typeof host.querySelectorAll === 'function' ? host.querySelectorAll('[role="tab"]') : []
      if (buttons[nextIndex] && typeof buttons[nextIndex].focus === 'function') buttons[nextIndex].focus()
    }
    const tabId = id => `${baseId}-${id}-tab`
    const panelId = id => `${baseId}-${id}-panel`
    return h('section', { className: 'dcs-page', 'data-connect-suite': 'settings' },
      h('style', null, CSS),
      h('header', { className: 'dcs-bar' },
        h('div', { className: 'dcs-brand' },
          typeof autoclaw.icon === 'function'
            ? h('span', { className: 'dcs-mark', 'aria-hidden': true }, h(autoclaw.icon, { size: 18 }))
            : null,
          h('div', { className: 'dcs-copy' },
            h('h2', { className: 'dcs-title' }, t('title')),
            h('p', { className: 'dcs-subtitle' }, t('description'))
          )
        ),
        h('div', { className: 'dcs-switch', role: 'tablist', 'aria-label': t('tabsLabel') },
          tabs.map((tab, index) => h('button', {
            key: tab.id,
            type: 'button',
            role: 'tab',
            id: tabId(tab.id),
            className: 'dcs-tab',
            'aria-selected': active === tab.id,
            'aria-controls': panelId(tab.id),
            tabIndex: active === tab.id ? 0 : -1,
            onClick: () => choose(tab.id),
            onKeyDown: event => onTabKeyDown(event, index),
          }, tab.label))
        )
      ),
      h('div', {
        className: 'dcs-view dcs-view-autoclaw',
        role: 'tabpanel',
        id: panelId('autoclaw'),
        'aria-labelledby': tabId('autoclaw'),
        hidden: active !== 'autoclaw',
      }, h(autoclaw.component, { store: autoclaw.store, t: autoclaw.t, locale: autoclaw.locale })),
      visitedZcodePlan
        ? h('div', {
            className: 'dcs-view dcs-view-zcode-plan',
            role: 'tabpanel',
            id: panelId('zcode-plan'),
            'aria-labelledby': tabId('zcode-plan'),
            hidden: active !== 'zcode-plan',
          }, h(ZcodePlanPanel))
        : null,
      visitedZcode
        ? h('div', {
            className: 'dcs-view dcs-view-zcode',
            role: 'tabpanel',
            id: panelId('zcode'),
            'aria-labelledby': tabId('zcode'),
            hidden: active !== 'zcode',
          }, h(zcode.component))
        : null
    )
  }

  /**
   * Register one unified settings entry for both feature panels.
   * When ZCode is unavailable the build script leaves AutoClaw in standalone mode.
   */
  function registerSettings(ctx, options) {
    const { id, autoclaw, zcode } = options || {}
    if (!id || !autoclaw || typeof autoclaw.component !== 'function' || !zcode || typeof zcode.component !== 'function') {
      console.error('[dsh-connect-suite] unified settings requires both feature panels; keeping no merged entry')
      return
    }
    ctx.effect(() => ctx.locale.register(SETTINGS_NS, COPY), 'connect-suite: settings locale dictionaries')
    const t = ctx.locale.bind(SETTINGS_NS)
    const inject = () => ({ t, locale: ctx.locale, surface: 'section', autoclaw, zcode })
    try {
      ctx.slots.inject('settings.section', () => {
        const disposers = []
        disposers.push(ctx.slots.register({
          name: 'settings.section',
          id,
          order: 32,
          label: () => t('label'),
          locale: SETTINGS_NS,
          inject,
        }, SettingsShell))
        if (typeof autoclaw.icon === 'function') {
          try {
            const iconDisposer = ctx.slots.inject('settings.section.icon', () => ctx.slots.register({
              name: 'settings.section.icon', id, locale: SETTINGS_NS,
            }, autoclaw.icon))
            if (typeof iconDisposer === 'function') disposers.push(iconDisposer)
          } catch (error) {
            console.error('[dsh-connect-suite] unified settings icon failed to register (page still renders):', error)
          }
        }
        return () => { for (const dispose of disposers) try { if (typeof dispose === 'function') dispose() } catch {} }
      })
    } catch (error) {
      console.error('[dsh-connect-suite] unified settings failed to register:', error)
    }
  }

  return { SETTINGS_NS, COPY, CSS, ZcodePlanContent, ZcodePlanPanel, SettingsShell, registerSettings }
})()
