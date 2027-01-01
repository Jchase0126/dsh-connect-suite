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
      'tab.runtime': 'Runtime & Ecosystem',
    },
    zh: {
      label: 'Zcodivity',
      title: 'Zcodivity',
      description: '统一管理 AutoClaw 账号与积分，并独立查看 ZCode Plan（官方付费套餐）与 ZCode Start Plan（官方赠送额度）。',
      tabsLabel: 'Zcodivity 视图',
      'tab.autoclaw': 'AutoClaw',
      'tab.zcodePlan': 'ZCode Plan',
      'tab.runtime': '运行与生态',
    },
  }
  const CSS = `
    .dcs-page { box-sizing: border-box; width: 100%; max-width: 980px; margin: 0 auto; padding: 24px; color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; line-height: 1.6; }
    .dcs-page *, .dcs-page *::before, .dcs-page *::after { box-sizing: border-box; }
    .dcs-page ::selection { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-2); }
    .dcs-bar { display: flex; align-items: center; justify-content: space-between; gap: 14px 20px; flex-wrap: wrap; padding: 14px 16px; border: 0.5px solid var(--dsw-alias-settings-card-stroke); border-radius: var(--dsw-radius-panel, 12px); background: var(--dsw-alias-bg-layer-1); box-shadow: var(--dsw-shadow-lv1); }
    .dcs-brand { display: flex; align-items: center; gap: 12px; flex: 1 1 320px; min-width: 0; }
    .dcs-mark { display: grid; place-items: center; flex: none; width: 34px; height: 34px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 10px; color: var(--dsw-alias-brand-primary); background: var(--dsw-alias-bg-layer-2); }
    .dcs-copy { min-width: 0; }
    .dcs-title { margin: 0; font: inherit; font-size: 16px; line-height: 24px; font-weight: 600; color: var(--dsw-alias-label-primary); }
    .dcs-subtitle { margin: 2px 0 0; font: inherit; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
    .dcs-switch { display: flex; align-items: stretch; gap: 2px; flex: 0 1 560px; min-width: 380px; padding: 4px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 999px; background: var(--dsw-alias-bg-layer-2); }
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
    .dcs-plan-actions { display: flex; align-items: center; gap: 10px; margin-top: 16px; }
    .dcs-plan-error { margin-bottom: 12px; padding: 10px 12px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 10px; color: var(--dsw-alias-error-primary, #e5484d); background: var(--dsw-alias-bg-layer-2); }
    .dcs-plan-button { appearance: none; min-height: 30px; padding: 4px 12px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 8px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); font: inherit; cursor: pointer; }
    .dcs-plan-button:hover:not(:disabled) { border-color: var(--dsw-alias-brand-primary); }
    .dcs-plan-button:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
    .dcs-plan-button:disabled { opacity: 0.55; cursor: default; }
    .dcs-plan-section { margin-top: 16px; padding-top: 14px; border-top: 0.5px solid var(--dsw-alias-border-l2); }
    .dcs-plan-section-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
    .dcs-plan-section-title { margin: 0; font: inherit; font-size: 14px; font-weight: 600; color: var(--dsw-alias-label-primary); }
    .dcs-plan-section-hint { color: var(--dsw-alias-label-secondary); font-size: 12px; }
    .dcs-plan-models { display: grid; gap: 8px; margin-top: 10px; }
    .dcs-plan-model { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 9px 12px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 9px; background: var(--dsw-alias-bg-layer-2); cursor: pointer; }
    .dcs-plan-model:focus-within { border-color: var(--dsw-alias-brand-primary); }
    .dcs-plan-model-label { display: flex; align-items: center; gap: 9px; min-width: 0; font-weight: 600; color: var(--dsw-alias-label-primary); }
    .dcs-plan-model-label input { accent-color: var(--dsw-alias-brand-primary); width: 15px; height: 15px; margin: 0; }
    .dcs-plan-model-meta { color: var(--dsw-alias-label-secondary); font-size: 11px; white-space: nowrap; }
    .dcs-plan-model-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-top: 12px; }
    .dcs-plan-notice { margin-top: 10px; padding: 9px 12px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 9px; color: var(--dsw-alias-brand-primary); background: var(--dsw-alias-bg-layer-2); }
    .dcs-plan-route-note { margin: 0 0 12px; padding: 10px 12px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 9px; color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2); line-height: 1.6; }
    .dcs-plan-account { display: grid; gap: 6px; padding: 11px 13px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 10px; background: var(--dsw-alias-bg-layer-2); }
    .dcs-plan-account-head { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
    .dcs-plan-account-limits { display: grid; gap: 8px; color: var(--dsw-alias-label-secondary); font-size: 12px; }
    .dcs-plan-limit { display: grid; gap: 4px; min-width: 0; }
    .dcs-plan-limit-label { line-height: 18px; }
    .dcs-plan-progress { width: 100%; height: 6px; border-radius: 999px; overflow: hidden; background: var(--dsw-alias-bg-layer-1); }
    .dcs-plan-progress-fill { height: 100%; border-radius: inherit; background: var(--dsw-alias-state-business-primary); transition: width 180ms ease; }
    .dcs-pref-list { display: grid; gap: 10px; margin-top: 12px; }
    .dcs-pref-row { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px 18px; flex-wrap: wrap; padding: 12px 14px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 10px; background: var(--dsw-alias-bg-layer-2); }
    .dcs-pref-info { display: grid; gap: 3px; flex: 1 1 280px; min-width: 0; }
    .dcs-pref-label { color: var(--dsw-alias-label-primary); font-weight: 600; }
    .dcs-pref-help { color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.65; }
    .dcs-pref-options { display: inline-flex; align-items: center; flex: none; flex-wrap: wrap; gap: 2px; max-width: 100%; padding: 3px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 10px; background: var(--dsw-alias-bg-layer-1); }
    .dcs-pref-choice { appearance: none; min-height: 28px; margin: 0; padding: 3px 12px; border: 0; border-radius: 7px; background: transparent; box-shadow: none; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; line-height: 20px; white-space: nowrap; cursor: pointer; }
    .dcs-pref-choice:hover:not(:disabled) { color: var(--dsw-alias-label-primary); }
    .dcs-pref-choice[aria-checked='true'] { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base); box-shadow: var(--dsw-shadow-lv1); font-weight: 600; }
    .dcs-pref-choice:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
    .dcs-pref-choice:disabled { opacity: 0.55; cursor: default; }
    .dcs-pref-default-body { flex: 1 1 100%; min-width: 0; }
    .dcs-pref-status { color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.65; overflow-wrap: anywhere; }
    .dcs-pref-models { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
    .dcs-pref-model-button { min-height: 28px; padding: 3px 11px; font-size: 12px; }
    .dcs-pref-model-button[data-default-current='true'] { border-color: var(--dsw-alias-brand-primary); }
    .dcs-pref-warning { margin-top: 8px; padding: 8px 10px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 8px; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-1); font-size: 12px; line-height: 1.6; }
    .dcs-pref-error { margin-top: 8px; padding: 8px 10px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 8px; color: var(--dsw-alias-error-primary, #e5484d); background: var(--dsw-alias-bg-layer-2); font-size: 12px; line-height: 1.6; }
    .dcs-pref-actions { display: flex; align-items: center; gap: 8px 10px; flex-wrap: wrap; margin-top: 12px; }
    .dcs-runtime-controls { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .dcs-runtime-input { width: 132px; min-height: 30px; padding: 4px 10px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 8px; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; line-height: 20px; }
    .dcs-runtime-input:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
    .dcs-runtime-presets { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-top: 6px; }
    .dcs-runtime-chip { appearance: none; min-height: 24px; margin: 0; padding: 2px 9px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 999px; background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-secondary); font: inherit; font-size: 11px; line-height: 18px; cursor: pointer; }
    .dcs-runtime-chip:hover:not(:disabled) { color: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-brand-primary); }
    .dcs-runtime-chip[data-active='true'] { color: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-brand-primary); background: var(--dsw-alias-bg-base); font-weight: 600; }
    .dcs-runtime-chip:disabled { opacity: 0.55; cursor: default; }
    .dcs-runtime-preview { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 10px; margin-top: 12px; }
    .dcs-runtime-stat { display: grid; gap: 2px; padding: 10px 12px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 10px; background: var(--dsw-alias-bg-layer-2); }
    .dcs-runtime-stat-title { color: var(--dsw-alias-label-secondary); font-size: 12px; font-weight: 500; }
    .dcs-runtime-stat-value { color: var(--dsw-alias-label-primary); font-size: 13px; font-weight: 600; }
    /* Zcodivity controls appended to DSH's native model menu. */
    .dcs-model-context-row { appearance: none; display: flex; align-items: center; gap: 6px; width: 100%; height: 34px; margin: 0; padding: 0 8px; border: 0; border-radius: var(--dsw-radius-md, 8px); background: transparent; color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; line-height: 20px; text-align: start; cursor: pointer; }
    .dcs-model-context-row:hover:not(:disabled), .dcs-model-context-row:focus-visible { background: var(--dsw-alias-interactive-bg-hover); outline: none; }
    .dcs-model-context-row:disabled { opacity: 0.5; cursor: default; }
    .dcs-model-context-label { flex: 1 1 auto; min-width: 0; }
    .dcs-model-context-hint { color: var(--dsw-alias-label-secondary); font-size: 11px; white-space: nowrap; }
    .dcs-model-context-chevron { color: var(--dsw-alias-label-secondary); font-size: 16px; line-height: 1; }
    .dcs-menu-pane { display: flex; flex-direction: column; gap: 10px; min-width: 220px; color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; line-height: 1.55; }
    .dcs-menu-pane-title { margin: 0; font-size: 13px; line-height: 20px; font-weight: 600; }
    .dcs-menu-pane-summary { display: grid; gap: 2px; padding: 10px 11px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 10px; background: var(--dsw-alias-bg-layer-2); }
    .dcs-menu-pane-summary-label { color: var(--dsw-alias-label-secondary); font-size: 11px; }
    .dcs-menu-pane-summary-value { font-size: 13px; font-weight: 600; }
    .dcs-menu-pane-summary-meta { color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.5; }
    .dcs-menu-pane-section { display: grid; gap: 3px; }
    .dcs-menu-pane-heading { margin: 0; padding: 0 2px; color: var(--dsw-alias-label-secondary); font-size: 11px; font-weight: 500; }
    .dcs-menu-pane-options { display: grid; gap: 1px; }
    .dcs-menu-choice { appearance: none; display: flex; align-items: baseline; justify-content: space-between; gap: 12px; width: 100%; min-height: 32px; margin: 0; padding: 6px 8px; border: 0; border-radius: var(--dsw-radius-md, 8px); background: transparent; color: var(--dsw-alias-label-primary); font: inherit; text-align: start; cursor: pointer; }
    .dcs-menu-choice:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
    .dcs-menu-choice[aria-checked='true'] { background: var(--dsw-alias-bg-layer-2); font-weight: 600; box-shadow: inset 2px 0 0 var(--dsw-alias-brand-primary); }
    .dcs-menu-choice:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: -2px; }
    .dcs-menu-choice:disabled { opacity: 0.5; cursor: default; }
    .dcs-menu-choice-label { flex: none; white-space: nowrap; }
    .dcs-menu-choice-desc { color: var(--dsw-alias-label-secondary); font-size: 11px; font-weight: 400; text-align: end; }
    .dcs-menu-pane-note { margin: 0; padding: 0 2px; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.6; }
    .dcs-menu-pane-error { margin: 0; padding: 8px 10px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 8px; color: var(--dsw-alias-error-primary, #e5484d); background: var(--dsw-alias-bg-layer-2); }
    .dcs-menu-pane-status { margin: 0; padding: 8px 10px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 8px; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-2); }
    .dcs-menu-pane-retry { appearance: none; align-self: flex-start; min-height: 28px; margin: 0; padding: 3px 10px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 8px; background: transparent; color: var(--dsw-alias-label-primary); font: inherit; cursor: pointer; }
    .dcs-menu-pane-retry:hover { border-color: var(--dsw-alias-brand-primary); }
    .dcs-menu-pane-retry:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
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
      .dcs-pref-row { flex-direction: column; align-items: stretch; }
      .dcs-pref-options { align-self: flex-start; }
    }
    @media (prefers-reduced-motion: reduce) { .dcs-tab { transition: none; } .dcs-plan-progress-fill { transition: none; } }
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

  async function fetchPlanModels() {
    let response
    try {
      response = await fetch('/api/zcode-plan/models', { credentials: 'same-origin', headers: { accept: 'application/json' } })
    } catch {
      throw new Error('无法连接本机 DSH 服务读取 ZCode Plan 模型目录，请确认插件已重新加载。')
    }
    let body = null
    try { body = await response.json() } catch { /* handled below */ }
    if (!response.ok || !body || body.ok !== true) {
      const reason = body && typeof body.error === 'string' && body.error.length > 0 ? body.error : `HTTP ${response.status}`
      throw new Error(`读取 ZCode Plan 模型目录失败：${reason}`)
    }
    return body
  }

  async function fetchPlanAccounts() {
    let response
    try {
      response = await fetch('/api/zcode-start-plan/paid-accounts', { credentials: 'same-origin', headers: { accept: 'application/json' } })
    } catch {
      throw new Error('无法连接本机 DSH 服务读取付费套餐账号，请确认插件已重新加载。')
    }
    let body = null
    try { body = await response.json() } catch { /* handled below */ }
    if (!response.ok || !body || body.ok !== true) {
      const reason = body && typeof body.error === 'string' && body.error.length > 0 ? body.error : `HTTP ${response.status}`
      throw new Error(`读取付费套餐账号失败：${reason}`)
    }
    return body
  }

  async function savePlanModels(models) {
    let response
    try {
      response = await fetch('/api/zcode-plan/models', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { accept: 'application/json', 'content-type': 'application/json' },
        body: JSON.stringify({ models }),
      })
    } catch {
      throw new Error('无法连接本机 DSH 服务保存模型选择，请确认插件已重新加载。')
    }
    let body = null
    try { body = await response.json() } catch { /* handled below */ }
    if (!response.ok || !body || body.ok !== true) {
      const reason = body && typeof body.error === 'string' && body.error.length > 0 ? body.error : `HTTP ${response.status}`
      throw new Error(`保存 ZCode Plan 模型选择失败：${reason}`)
    }
    return body
  }

  async function fetchPlanPreferences() {
    let response
    try {
      response = await fetch('/api/zcode-plan/preferences', { credentials: 'same-origin', headers: { accept: 'application/json' } })
    } catch {
      throw new Error('无法连接本机 DSH 服务读取 ZCode Plan 偏好设置，请确认插件已重新加载。')
    }
    let body = null
    try { body = await response.json() } catch { /* handled below */ }
    if (!response.ok || !body || body.ok !== true || !body.preferences) {
      const reason = body && typeof body.error === 'string' && body.error.length > 0 ? body.error : `HTTP ${response.status}`
      throw new Error(`读取 ZCode Plan 偏好设置失败：${reason}`)
    }
    return body.preferences
  }

  async function savePlanPreferences(preferences) {
    let response
    try {
      response = await fetch('/api/zcode-plan/preferences', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { accept: 'application/json', 'content-type': 'application/json' },
        body: JSON.stringify(preferences),
      })
    } catch {
      throw new Error('无法连接本机 DSH 服务保存偏好设置，请确认插件已重新加载。')
    }
    let body = null
    try { body = await response.json() } catch { /* handled below */ }
    if (!response.ok || !body || body.ok !== true || !body.preferences) {
      const reason = body && typeof body.error === 'string' && body.error.length > 0 ? body.error : `HTTP ${response.status}`
      throw new Error(`保存 ZCode Plan 偏好设置失败：${reason}`)
    }
    return body.preferences
  }

  async function fetchPlanDefaultModel() {
    let response
    try {
      response = await fetch('/api/zcode-plan/default-model', { credentials: 'same-origin', headers: { accept: 'application/json' } })
    } catch {
      throw new Error('无法连接本机 DSH 服务读取默认模型。')
    }
    let body = null
    try { body = await response.json() } catch { /* handled below */ }
    if (!response.ok || !body || body.ok !== true || !body.status) {
      const reason = body && typeof body.error === 'string' && body.error.length > 0 ? body.error : `HTTP ${response.status}`
      throw new Error(`读取 DSH 默认模型失败：${reason}`)
    }
    return body.status
  }

  async function applyPlanDefaultModel(action) {
    let response
    try {
      response = await fetch('/api/zcode-plan/default-model', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { accept: 'application/json', 'content-type': 'application/json' },
        body: JSON.stringify(action),
      })
    } catch {
      throw new Error('无法连接本机 DSH 服务修改默认模型，请确认插件已重新加载。')
    }
    let body = null
    try { body = await response.json() } catch { /* handled below */ }
    if (!response.ok || !body || body.ok !== true || !body.status) {
      const reason = body && typeof body.error === 'string' && body.error.length > 0 ? body.error : `HTTP ${response.status}`
      throw new Error(`修改 DSH 默认模型失败：${reason}`)
    }
    return body.status
  }

  function formatPlanTime(ms) {
    if (!Number.isFinite(ms) || ms <= 0) return '未知时间'
    try { return new Date(ms).toLocaleString('zh-CN', { hour12: false }) } catch { return new Date(ms).toISOString() }
  }

  function formatPlanLimit(limit) {
    if (!limit || typeof limit !== 'object') return ''
    const window = Number(limit.unit) === 3 ? '5 小时' : Number(limit.unit) === 6 ? '每周' : '额度'
    const remaining = Number.isFinite(Number(limit.remaining)) ? Number(limit.remaining) : null
    const used = Number.isFinite(Number(limit.currentValue)) ? Number(limit.currentValue) : null
    const percent = Number.isFinite(Number(limit.remainingPercent)) ? `${Math.round(Number(limit.remainingPercent))}%` : null
    const amount = remaining !== null ? `剩余 ${remaining}${limit.usage != null ? ` / ${limit.usage}` : ''}` : '额度'
    return `${window}：${amount}${percent ? `（${percent}）` : ''}${used !== null ? `，已用 ${used}` : ''}${Number.isFinite(Number(limit.nextResetTime)) && Number(limit.nextResetTime) > 0 ? `，重置 ${formatPlanTime(Number(limit.nextResetTime))}` : ''}`
  }

  /** Remaining quota percentage for the meter; never invent a percentage when the source is missing. */
  function planLimitRemainingPercent(limit) {
    if (!limit || typeof limit !== 'object') return null
    const clamp = value => Math.max(0, Math.min(100, value))
    const remainingPercent = Number(limit.remainingPercent)
    if (limit.remainingPercent !== null && limit.remainingPercent !== undefined && Number.isFinite(remainingPercent)) return Math.round(clamp(remainingPercent))
    const remaining = Number(limit.remaining)
    const usage = Number(limit.usage)
    if (limit.remaining !== null && limit.remaining !== undefined && Number.isFinite(remaining) && Number.isFinite(usage) && usage > 0) return Math.round(clamp(remaining / usage * 100))
    const usedPercent = Number(limit.percentage)
    if (limit.percentage !== null && limit.percentage !== undefined && Number.isFinite(usedPercent)) return Math.round(clamp(100 - usedPercent))
    const currentValue = Number(limit.currentValue)
    if (limit.currentValue !== null && limit.currentValue !== undefined && Number.isFinite(currentValue) && Number.isFinite(usage) && usage > 0) return Math.round(clamp(100 - currentValue / usage * 100))
    return null
  }

  function planLimitMeterLabel(limit) {
    const window = Number(limit?.unit) === 3 ? '5 小时额度' : Number(limit?.unit) === 6 ? '每周额度' : '额度'
    return `${window}剩余比例`
  }

  const PLAN_REASONING_CHOICES = [
    { value: 'auto', label: '自动' },
    { value: 'low', label: '低' },
    { value: 'high', label: '高' },
    { value: 'max', label: '最高' },
  ]
  const PLAN_DETAIL_CHOICES = [
    { value: 'model', label: '跟随模型' },
    { value: 'concise', label: '简洁' },
    { value: 'balanced', label: '均衡' },
    { value: 'detailed', label: '详细' },
  ]

  function PlanPreferenceRow(props) {
    const { name, label, help, value, choices, disabled, onChange } = props
    return h('div', { className: 'dcs-pref-row', 'data-plan-pref': name },
      h('div', { className: 'dcs-pref-info' },
        h('span', { className: 'dcs-pref-label' }, label),
        h('span', { className: 'dcs-pref-help' }, help)
      ),
      h('div', { className: 'dcs-pref-options', role: 'radiogroup', 'aria-label': label },
        choices.map(choice => h('button', {
          key: choice.value,
          type: 'button',
          className: 'dcs-pref-choice',
          role: 'radio',
          'aria-checked': value === choice.value,
          'data-plan-choice': `${name}:${choice.value}`,
          disabled: disabled === true,
          onClick: () => { if (typeof onChange === 'function') onChange(choice.value) },
        }, choice.label))
      )
    )
  }

  /** Pure preference editor: every visible control maps to a persisted, effective adapter setting. */
  function ZcodePlanPreferencesSection(props) {
    const preferences = props.preferences && typeof props.preferences === 'object' ? props.preferences : null
    const saved = props.savedPreferences && typeof props.savedPreferences === 'object' ? props.savedPreferences : null
    const defaults = props.defaults && typeof props.defaults === 'object' ? props.defaults : null
    const savedModels = Array.isArray(props.savedModels) ? props.savedModels : []
    const loading = props.loading === true
    const prefSaving = props.prefSaving === true
    const defaultBusy = props.defaultBusy === true
    const editable = preferences !== null && saved !== null && !loading && !prefSaving
    const dirty = editable && (preferences.defaultReasoningEffort !== saved.defaultReasoningEffort || preferences.responseDetail !== saved.responseDetail)
    const valueOf = (key, fallback) => preferences && typeof preferences[key] === 'string' ? preferences[key] : fallback
    const change = (key, value) => {
      if (editable && typeof props.onPreferenceChange === 'function') props.onPreferenceChange(key, value)
    }
    const defaultReady = defaults !== null && defaults.available === true
    const managed = defaultReady && defaults.managed === true
    const missingDefault = managed && !savedModels.includes(defaults.model)
    let defaultText
    if (defaults === null) defaultText = loading ? '正在读取 DSH 当前默认模型…' : '尚未读取 DSH 当前默认模型。'
    else if (!defaultReady) defaultText = defaults.reason || '当前宿主未提供默认模型服务。'
    else if (managed) defaultText = `当前默认：ZCode Plan · ${defaults.model}${defaults.reasoningEffort ? ` · 推理档位 ${defaults.reasoningEffort}` : ' · 推理档位跟随模型默认'}`
    else defaultText = `当前默认：${defaults.provider || 'DSH 内置'} · ${defaults.model || '未设置'}（非 ZCode Plan）`
    return h('div', { className: 'dcs-plan-section', 'data-zcode-plan-preferences': 'paid', 'data-plan-default-managed': managed ? 'true' : 'false' },
      h('div', { className: 'dcs-plan-section-head' },
        h('h4', { className: 'dcs-plan-section-title' }, '默认选择与回答偏好'),
        h('span', { className: 'dcs-plan-section-hint' }, '仅作用于 ZCode Plan 付费通道')
      ),
      props.preferencesError
        ? h('div', { className: 'dcs-pref-error', role: 'alert', 'data-plan-pref-state': 'error' }, String(props.preferencesError))
        : null,
      h('div', { className: 'dcs-pref-list' },
        h('div', { className: 'dcs-pref-row', 'data-plan-pref': 'default-model' },
          h('div', { className: 'dcs-pref-info' },
            h('span', { className: 'dcs-pref-label' }, 'DSH 默认模型'),
            h('span', { className: 'dcs-pref-help' }, '把已保存的 ZCode Plan 模型设为 DSH 全局默认；不在本页修改其它供应商的默认设置。')
          ),
          h('div', { className: 'dcs-pref-default-body' },
            h('div', { className: 'dcs-pref-status', 'data-plan-default-status': managed ? 'managed' : defaultReady ? 'other' : 'unavailable' }, defaultText),
            defaultReady && savedModels.length > 0
              ? h('div', { className: 'dcs-pref-models', role: 'group', 'aria-label': '将已选 ZCode Plan 模型设为 DSH 默认' },
                  savedModels.map(id => {
                    const current = managed && defaults.model === id
                    return h('button', {
                      key: id,
                      type: 'button',
                      className: 'dcs-plan-button dcs-pref-model-button',
                      'data-default-model': id,
                      'data-default-current': current ? 'true' : 'false',
                      disabled: defaultBusy || current || (typeof props.onSelectDefault !== 'function'),
                      onClick: () => { if (typeof props.onSelectDefault === 'function') props.onSelectDefault(id) },
                    }, current ? `${id} · 当前默认` : `设为默认：${id}`)
                  })
                )
              : defaultReady
                ? h('div', { className: 'dcs-pref-status' }, '请先在“付费套餐可选模型”中勾选并保存至少一个模型。')
                : null,
            managed && defaults.resetAvailable === true
              ? h('div', { className: 'dcs-pref-actions' },
                  h('button', {
                    type: 'button', className: 'dcs-plan-button', disabled: defaultBusy,
                    onClick: () => { if (typeof props.onResetDefault === 'function') props.onResetDefault() },
                  }, defaultBusy ? '处理中…' : '恢复 DSH 内置默认')
                )
              : managed
                ? h('div', { className: 'dcs-pref-status' }, '当前宿主未提供可验证的恢复内置默认入口；仍可选择另一个已保存的 ZCode Plan 模型。')
                : null,
            missingDefault
              ? h('div', { className: 'dcs-pref-warning', role: 'status' }, '这个默认模型已不在已保存的 ZCode Plan 模型列表中。请重新启用它，或改用其它模型 / 恢复内置默认。')
              : null
          )
        ),
        h(PlanPreferenceRow, {
          name: 'reasoning',
          label: '默认推理等级',
          help: '未在输入框手动指定档位时使用。自动跟随各模型默认；当前模型不支持所选档位时回退到模型默认。',
          value: valueOf('defaultReasoningEffort', 'auto'),
          choices: PLAN_REASONING_CHOICES,
          disabled: !editable,
          onChange: value => change('defaultReasoningEffort', value),
        }),
        h(PlanPreferenceRow, {
          name: 'detail',
          label: '回答详略',
          help: '以系统提示偏好调整默认回答的详略，不覆盖你的明确要求。“跟随模型”不追加提示；这是提示词偏好，不是上游原生 verbosity 参数。',
          value: valueOf('responseDetail', 'model'),
          choices: PLAN_DETAIL_CHOICES,
          disabled: !editable,
          onChange: value => change('responseDetail', value),
        }),
        h('div', { className: 'dcs-pref-actions' },
          h('button', {
            type: 'button',
            className: 'dcs-plan-button',
            disabled: !editable || !dirty,
            'data-plan-save-preferences': 'true',
            onClick: () => { if (typeof props.onSavePreferences === 'function') props.onSavePreferences() },
          }, prefSaving ? '保存中…' : '保存偏好'),
          h('span', { className: 'dcs-plan-section-hint' }, dirty ? '偏好已修改，尚未保存' : '偏好单独保存，不改已选模型或 DSH 默认模型。')
        )
      )
    )
  }

  /** Pure state view so loading/empty/error/readback can be rendered and tested directly. */
  function ZcodePlanContent(props) {
    const { overview, loading, error, onRefresh } = props
    const catalog = props.catalog && typeof props.catalog === 'object' ? props.catalog : null
    const selectedModels = Array.isArray(props.selectedModels) ? props.selectedModels : []
    const savedModels = Array.isArray(props.savedModels) ? props.savedModels : []
    const saving = props.saving === true
    const dirty = selectedModels.length !== savedModels.length || selectedModels.some(id => !savedModels.includes(id))
    const models = catalog && catalog.ok === true && Array.isArray(catalog.models) ? catalog.models : []
    const providers = overview && overview.available === true ? (Array.isArray(overview.providers) ? overview.providers : []) : []
    const accounts = props.accounts && props.accounts.ok === true && Array.isArray(props.accounts.accounts) ? props.accounts.accounts : []
    return h('section', { className: 'dcs-plan-page', 'data-zcode-plan': 'paid' },
      h('div', { className: 'dcs-plan-card' },
        h('div', { className: 'dcs-plan-head' },
          h('div', null,
            h('h3', { className: 'dcs-plan-title' }, 'ZCode Plan'),
            h('p', { className: 'dcs-plan-subtitle' }, '官方付费 Coding Plan · 独立于官方赠送的 ZCode Start Plan')
          ),
          h('span', { className: 'dcs-plan-badge' }, '付费套餐')
        ),
        error ? h('div', { className: 'dcs-plan-error', role: 'alert' }, error) : null,
        props.notice ? h('div', { className: 'dcs-plan-notice', role: 'status' }, props.notice) : null,
        h('div', { className: 'dcs-plan-route-note' }, '在下方勾选并保存模型后，在 DSH 模型选择器中选择 ZCode Plan 即可调用官方付费通道；使用本机账号的业务凭据换取官方项目令牌，不消耗 Start Plan 赠送额度。实际可用性取决于你的官方套餐与账号状态。'),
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
        h('div', { className: 'dcs-plan-section', 'data-zcode-plan-accounts': 'paid' },
          h('div', { className: 'dcs-plan-section-head' },
            h('h4', { className: 'dcs-plan-section-title' }, '付费 Coding Plan 账号'),
            h('span', { className: 'dcs-plan-section-hint' }, accounts.length > 0 ? `已归入 ${accounts.length} 个付费账号（不再显示于 ZCode Start Plan）` : '未检测到付费套餐账号')
          ),
          loading === true
            ? h('div', { className: 'dcs-plan-empty' }, '正在按实时额度识别付费套餐账号…')
            : accounts.length > 0
              ? h('div', { className: 'dcs-plan-list' },
                  accounts.map(account => h('div', { key: account.id, className: 'dcs-plan-account', 'data-plan-account': account.id },
                    h('div', { className: 'dcs-plan-account-head' },
                      h('span', { className: 'dcs-plan-name' }, account.nickname || account.id),
                      h('span', { className: 'dcs-plan-reason' }, `${account.channel === 'zai' ? 'Z.AI' : 'BigModel'} · ${account.enabled === false ? '已停用' : '已启用'}`)
                    ),
                    h('div', { className: 'dcs-plan-account-limits' },
                      ...(Array.isArray(account.limits) ? account.limits : []).map((limit, index) => {
                        const remainingPercent = planLimitRemainingPercent(limit)
                        return h('div', { key: index, className: 'dcs-plan-limit', 'data-plan-limit': String(limit?.unit ?? 'unknown') },
                          h('span', { className: 'dcs-plan-limit-label' }, formatPlanLimit(limit)),
                          h('div', {
                            className: 'dcs-plan-progress',
                            role: 'progressbar',
                            'aria-label': planLimitMeterLabel(limit),
                            'aria-valuemin': 0,
                            'aria-valuemax': 100,
                            ...(remainingPercent === null
                              ? { 'aria-valuetext': '剩余比例未知' }
                              : { 'aria-valuenow': remainingPercent }),
                          }, h('div', {
                            className: 'dcs-plan-progress-fill',
                            'data-plan-percent': remainingPercent === null ? 'unknown' : String(remainingPercent),
                            style: { width: `${remainingPercent ?? 0}%` },
                          }))
                        )
                      })
                    )
                  ))
                )
              : h('div', { className: 'dcs-plan-empty', 'data-zcode-plan-accounts-state': 'empty' },
                  props.accountsError ? `读取付费账号失败：${props.accountsError}` : '没有账号返回付费 Coding Plan 额度（CREDIT_LIMIT）；查询失败的账号会保守留在 Start Plan。')
        ),
        h('div', { className: 'dcs-plan-section', 'data-zcode-plan-models': 'paid' },
          h('div', { className: 'dcs-plan-section-head' },
            h('h4', { className: 'dcs-plan-section-title' }, '付费套餐可选模型'),
            h('span', { className: 'dcs-plan-section-hint' }, catalog && catalog.ok === true ? `官方目录 revision ${catalog.revision ?? '未知'} · 已选 ${selectedModels.length} 个` : '等待读取官方目录')
          ),
          loading === true
            ? h('div', { className: 'dcs-plan-empty', 'data-zcode-plan-models-state': 'loading' }, '正在从官方公开目录拉取付费套餐模型…')
            : catalog && catalog.ok === true
              ? models.length > 0
                ? h('div', { className: 'dcs-plan-models' },
                    models.map(model => h('label', { key: model.id, className: 'dcs-plan-model', 'data-plan-model': model.id },
                      h('span', { className: 'dcs-plan-model-label' },
                        h('input', {
                          type: 'checkbox',
                          checked: selectedModels.includes(model.id),
                          disabled: saving,
                          onChange: () => { if (typeof props.onToggleModel === 'function') props.onToggleModel(model.id) },
                        }),
                        model.name || model.id
                      ),
                      h('span', { className: 'dcs-plan-model-meta' }, Array.isArray(model.providers) ? model.providers.map(item => item.provider === 'zai' ? 'Z.AI' : 'BigModel').join(' / ') : '')
                    ))
                  )
                : h('div', { className: 'dcs-plan-empty' }, '官方目录没有返回付费套餐模型。')
              : h('div', { className: 'dcs-plan-empty', 'data-zcode-plan-models-state': 'error' }, catalog && catalog.error ? `模型目录读取失败：${catalog.error}` : '暂未读取官方模型目录。'),
          h('div', { className: 'dcs-plan-model-actions' },
            h('button', {
              type: 'button', className: 'dcs-plan-button', disabled: saving || loading === true || catalog?.ok !== true || !dirty,
              onClick: props.onSaveModels,
            }, saving ? '保存中…' : '保存已选模型'),
            dirty ? h('span', { className: 'dcs-plan-section-hint' }, '选择已修改，尚未保存') : null
          ),
          catalog && catalog.ok === true ? h('div', { className: 'dcs-plan-meta' }, `${catalog.source || '官方公开客户端模型目录'} · 读取于 ${formatPlanTime(catalog.fetchedAt)}`) : null
        ),
        h(ZcodePlanPreferencesSection, {
          preferences: props.preferences,
          savedPreferences: props.savedPreferences,
          preferencesError: props.preferencesError,
          loading: loading,
          prefSaving: props.prefSaving,
          onPreferenceChange: props.onPreferenceChange,
          onSavePreferences: props.onSavePreferences,
          defaults: props.defaults,
          defaultBusy: props.defaultBusy,
          savedModels: savedModels,
          onSelectDefault: props.onSelectDefault,
          onResetDefault: props.onResetDefault,
        }),
        h('div', { className: 'dcs-plan-actions' },
          h('button', { type: 'button', className: 'dcs-plan-button', disabled: loading === true, onClick: onRefresh }, loading === true ? '读取中…' : '重新读取')
        )
      )
    )
  }

  function ZcodePlanPanel() {
    const [revision, setRevision] = React.useState(0)
    const [state, setState] = React.useState({ loading: true, overview: null, catalog: null, accounts: null, accountsError: null, selectedModels: [], savedModels: [], preferences: null, savedPreferences: null, preferencesError: null, defaults: null, error: null, notice: null, saving: false, prefSaving: false, defaultBusy: false })
    React.useEffect(() => {
      let active = true
      setState(previous => ({ ...previous, loading: true, error: null, notice: null }))
      Promise.allSettled([fetchPlanOverview(), fetchPlanModels(), fetchPlanAccounts(), fetchPlanPreferences(), fetchPlanDefaultModel()]).then(([overviewResult, modelResult, accountsResult, preferenceResult, defaultResult]) => {
        if (!active) return
        if (overviewResult.status === 'rejected') {
          const failure = overviewResult.reason
          setState({ loading: false, overview: null, catalog: null, accounts: null, accountsError: null, selectedModels: [], savedModels: [], preferences: null, savedPreferences: null, preferencesError: null, defaults: null, error: failure instanceof Error ? failure.message : String(failure), notice: null, saving: false, prefSaving: false, defaultBusy: false })
          return
        }
        const overview = overviewResult.value
        const modelPayload = modelResult.status === 'fulfilled' ? modelResult.value : null
        const catalog = modelPayload ? modelPayload.catalog : { ok: false, error: modelResult.status === 'rejected' ? (modelResult.reason instanceof Error ? modelResult.reason.message : String(modelResult.reason)) : '读取模型目录失败', models: [] }
        const selectedModels = modelPayload && Array.isArray(modelPayload.selectedModels) ? modelPayload.selectedModels : []
        const accounts = accountsResult.status === 'fulfilled' ? accountsResult.value : null
        const accountsError = accountsResult.status === 'rejected' ? (accountsResult.reason instanceof Error ? accountsResult.reason.message : String(accountsResult.reason)) : null
        const preferences = preferenceResult.status === 'fulfilled' ? preferenceResult.value : null
        const preferencesError = preferenceResult.status === 'rejected' ? (preferenceResult.reason instanceof Error ? preferenceResult.reason.message : String(preferenceResult.reason)) : null
        const defaults = defaultResult.status === 'fulfilled'
          ? defaultResult.value
          : { available: false, managed: false, resetAvailable: false, reason: defaultResult.reason instanceof Error ? defaultResult.reason.message : String(defaultResult.reason) }
        setState({ loading: false, overview, catalog, accounts, accountsError, selectedModels, savedModels: selectedModels, preferences: preferences ? { ...preferences } : null, savedPreferences: preferences ? { ...preferences } : null, preferencesError, defaults, error: null, notice: null, saving: false, prefSaving: false, defaultBusy: false })
      })
      return () => { active = false }
    }, [revision])
    const toggleModel = id => {
      setState(previous => {
        const selected = previous.selectedModels.includes(id) ? previous.selectedModels.filter(item => item !== id) : [...previous.selectedModels, id]
        return { ...previous, selectedModels: selected, notice: null, error: null }
      })
    }
    const persistModels = async () => {
      setState(previous => ({ ...previous, saving: true, error: null, notice: null }))
      try {
        const result = await savePlanModels(state.selectedModels)
        const saved = Array.isArray(result.selectedModels) ? result.selectedModels : state.selectedModels
        setState(previous => ({ ...previous, saving: false, selectedModels: saved, savedModels: saved, notice: `已保存 ${saved.length} 个 ZCode Plan 模型，DSH 模型选择器已刷新。` }))
      } catch (failure) {
        setState(previous => ({ ...previous, saving: false, error: failure instanceof Error ? failure.message : String(failure) }))
      }
    }
    const changePreference = (key, value) => {
      setState(previous => {
        if (!previous.preferences || !previous.savedPreferences || previous.loading || previous.prefSaving) return previous
        if (key !== 'defaultReasoningEffort' && key !== 'responseDetail') return previous
        return { ...previous, preferences: { ...previous.preferences, [key]: value }, preferencesError: null, error: null, notice: null }
      })
    }
    const persistPreferences = async () => {
      const draft = state.preferences
      if (!draft || !state.savedPreferences || state.prefSaving || state.loading) return
      setState(previous => ({ ...previous, prefSaving: true, preferencesError: null, error: null, notice: null }))
      try {
        const saved = await savePlanPreferences({ ...draft })
        setState(previous => ({ ...previous, prefSaving: false, preferences: { ...saved }, savedPreferences: { ...saved }, preferencesError: null, notice: '已保存 ZCode Plan 推理与回答偏好；从下一次请求生效，显式指定的推理等级仍然优先。' }))
      } catch (failure) {
        setState(previous => ({ ...previous, prefSaving: false, preferencesError: failure instanceof Error ? failure.message : String(failure) }))
      }
    }
    const applyDefault = async (action, message) => {
      if (state.defaultBusy || state.loading) return
      setState(previous => ({ ...previous, defaultBusy: true, error: null, notice: null }))
      try {
        const status = await applyPlanDefaultModel(action)
        setState(previous => ({ ...previous, defaultBusy: false, defaults: status, notice: message }))
      } catch (failure) {
        setState(previous => ({ ...previous, defaultBusy: false, error: failure instanceof Error ? failure.message : String(failure) }))
      }
    }
    return h(ZcodePlanContent, {
      overview: state.overview,
      catalog: state.catalog,
      accounts: state.accounts,
      accountsError: state.accountsError,
      selectedModels: state.selectedModels,
      savedModels: state.savedModels,
      preferences: state.preferences,
      savedPreferences: state.savedPreferences,
      preferencesError: state.preferencesError,
      defaults: state.defaults,
      loading: state.loading,
      error: state.error,
      notice: state.notice,
      saving: state.saving,
      prefSaving: state.prefSaving,
      defaultBusy: state.defaultBusy,
      onToggleModel: toggleModel,
      onSaveModels: persistModels,
      onPreferenceChange: changePreference,
      onSavePreferences: persistPreferences,
      onSelectDefault: id => applyDefault({ action: 'select', model: id }, `已将 ZCode Plan · ${id} 设为 DSH 默认模型（已回读确认）。`),
      onResetDefault: () => applyDefault({ action: 'reset' }, '已恢复 DSH 内置默认模型（已回读确认）。'),
      onRefresh: () => setRevision(value => value + 1),
    })
  }

  const RUNTIME_SETTINGS_ROUTE = '/api/dsh-connect-suite/runtime-settings'
  const COMPACT_PRESETS = [
    { value: '50%', label: '50%' },
    { value: '70%', label: '70%' },
    { value: '85%', label: '85%' },
    { value: '', label: '默认' },
  ]
  const CONTEXT_WINDOW_OPTIONS = [
    { value: 0, label: '跟随模型', description: '使用模型原生上限（GLM 最高 1M）' },
    { value: 128000, label: '128K', description: '较小预算，给历史留出余量' },
    { value: 256000, label: '256K', description: '适合日常长对话' },
    { value: 512000, label: '512K', description: '适合长文档与密集工具调用' },
    { value: 1000000, label: '1M', description: 'GLM-5.4 / 5.3 系列全量窗口' },
  ]
  const CONTEXT_COMPACT_OPTIONS = [
    { value: '', label: '默认', description: '不额外提前，交给 DSH 默认阈值' },
    { value: '85%', label: '85%', description: '较晚压缩，尽量保留原文' },
    { value: '70%', label: '70%', description: '均衡，提前整理历史' },
    { value: '50%', label: '50%', description: '更早压缩，适合重工具长任务' },
  ]
  const MAX_OUTPUT_OPTIONS = [
    { value: 0, label: '默认' },
    { value: 16384, label: '16K' },
    { value: 32768, label: '32K' },
    { value: 65536, label: '64K' },
    { value: 128000, label: '128K' },
  ]

  function formatCompactWindow(value) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return '—'
    if (value >= 1_000_000) {
      const m = value / 1_000_000
      return `${Number.isInteger(m) ? m : m.toFixed(1)}M`
    }
    if (value >= 1000) {
      if (value < 1_000_000 && (value & (value - 1)) === 0) return `${value / 1024}K`
      const k = value / 1000
      return `${Number.isInteger(k) ? k : Math.round(k)}K`
    }
    return String(value)
  }

  async function fetchRuntimeSettings(signal) {
    const response = await fetch(RUNTIME_SETTINGS_ROUTE, { credentials: 'same-origin', signal })
    const text = await response.text()
    let data = null
    try { data = text ? JSON.parse(text) : null } catch { data = null }
    if (!response.ok) {
      throw new Error((data && typeof data.error === 'string' && data.error) || `HTTP ${response.status}`)
    }
    return data && typeof data === 'object' ? data : { ok: true, settings: {}, preview: null }
  }

  async function saveRuntimeSettingsRequest(payload) {
    const response = await fetch(RUNTIME_SETTINGS_ROUTE, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const text = await response.text()
    let data = null
    try { data = text ? JSON.parse(text) : null } catch { data = null }
    if (!response.ok) {
      throw new Error((data && typeof data.error === 'string' && data.error) || `HTTP ${response.status}`)
    }
    return data && typeof data === 'object' ? data : { ok: true, settings: {}, preview: null }
  }

  function RuntimeToggleRow(props) {
    const { label, help, checked, disabled, onChange } = props
    return h('div', { className: 'dcs-pref-row' },
      h('div', { className: 'dcs-pref-info' },
        h('span', { className: 'dcs-pref-label' }, label),
        h('span', { className: 'dcs-pref-help' }, help)
      ),
      h('div', { className: 'dcs-pref-options', role: 'radiogroup', 'aria-label': label },
        h('button', {
          type: 'button',
          role: 'radio',
          className: 'dcs-pref-choice',
          'aria-checked': checked === true,
          disabled,
          onClick: () => { if (checked !== true) onChange(true) },
        }, '开启'),
        h('button', {
          type: 'button',
          role: 'radio',
          className: 'dcs-pref-choice',
          'aria-checked': checked !== true,
          disabled,
          onClick: () => { if (checked !== false) onChange(false) },
        }, '关闭')
      )
    )
  }

  function RuntimeEcosystemContent(props) {
    const {
      settings,
      preview,
      draftThreshold,
      loading,
      saving,
      error,
      notice,
      onDraftThresholdChange,
      onSaveThreshold,
      onClearThreshold,
      onUpdateField,
      onRefresh,
    } = props || {}
    const current = settings && typeof settings === 'object' ? settings : {
      contextWindow: 0,
      autoCompactThreshold: '',
      maxOutputTokens: 0,
      autoContinueOnMaxTokens: true,
      autoReconnectOnDrop: true,
      autoContinueProgressStop: true,
    }
    const thresholdValue = typeof draftThreshold === 'string' ? draftThreshold : (current.autoCompactThreshold || '')
    const busy = loading === true || saving === true
    const planPreview = preview && preview.zcodePlan ? preview.zcodePlan : null
    const startPreview = preview && preview.zcodeStartPlan ? preview.zcodeStartPlan : null

    return h('div', { className: 'dcs-plan-page', 'data-zcodivity-runtime': 'panel' },
      h('section', { className: 'dcs-plan-card' },
        h('div', { className: 'dcs-plan-head' },
          h('div', { className: 'dcs-plan-copy' },
            h('h3', { className: 'dcs-plan-title' }, '运行与生态'),
            h('p', { className: 'dcs-plan-note' }, '控制 ZCode Plan 与 ZCode Start Plan 的上下文窗口预算、自动压缩阈值、输出上限与断流恢复策略；保存后立即刷新模型元数据，无需重启 DSH。')
          ),
          h('div', { className: 'dcs-plan-actions' },
            h('button', {
              type: 'button',
              className: 'dcs-plan-button',
              disabled: busy,
              onClick: onRefresh,
            }, loading === true ? '读取中…' : '刷新')
          )
        ),
        error ? h('div', { className: 'dcs-pref-error', role: 'alert' }, error) : null,
        notice ? h('div', { className: 'dcs-pref-warning', role: 'status' }, notice) : null,
        h('div', { className: 'dcs-pref-list' },
          h('div', { className: 'dcs-pref-row' },
            h('div', { className: 'dcs-pref-info' },
              h('span', { className: 'dcs-pref-label' }, '最大上下文窗口'),
              h('span', { className: 'dcs-pref-help' }, '选择向 DSH 声明的上下文预算。GLM-5.4、GLM-5.3、GLM-5.3-Flash 原生支持 1M；这里只缩小窗口，不会超过模型原生上限。实际触发压缩的窗口还会按下方阈值提前折算。')
            ),
            h('div', { className: 'dcs-pref-options', role: 'radiogroup', 'aria-label': '最大上下文窗口' },
              CONTEXT_WINDOW_OPTIONS.map(option => h('button', {
                key: option.label,
                type: 'button',
                role: 'radio',
                className: 'dcs-pref-choice',
                'data-context-window': String(option.value),
                'aria-checked': (Number.isFinite(current.contextWindow) ? current.contextWindow : 0) === option.value,
                disabled: busy,
                onClick: () => {
                  if ((Number.isFinite(current.contextWindow) ? current.contextWindow : 0) !== option.value && onUpdateField) {
                    onUpdateField('contextWindow', option.value)
                  }
                },
              }, option.label))
            )
          ),
          h('div', { className: 'dcs-pref-row' },
            h('div', { className: 'dcs-pref-info' },
              h('span', { className: 'dcs-pref-label' }, '上下文自动压缩阈值'),
              h('span', { className: 'dcs-pref-help' }, '在所选上下文窗口基础上提前触发 DSH 自动压缩，为历史压缩和后续推理预留空间。支持百分比（如 50%、70%）或 token 数（如 80k、120000）；留空不额外提前。'),
              h('div', { className: 'dcs-runtime-presets' },
                COMPACT_PRESETS.map(preset => h('button', {
                  key: preset.label,
                  type: 'button',
                  className: 'dcs-runtime-chip',
                  'data-active': (current.autoCompactThreshold || '') === preset.value,
                  disabled: busy,
                  onClick: () => onSaveThreshold(preset.value),
                }, preset.label))
              )
            ),
            h('div', { className: 'dcs-runtime-controls' },
              h('input', {
                type: 'text',
                className: 'dcs-runtime-input',
                'aria-label': '上下文自动压缩阈值',
                placeholder: '如 50% 或 80k',
                value: thresholdValue,
                disabled: busy,
                onChange: event => onDraftThresholdChange && onDraftThresholdChange(event.target.value),
                onKeyDown: event => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    if (onSaveThreshold) onSaveThreshold(thresholdValue)
                  }
                },
              }),
              h('button', {
                type: 'button',
                className: 'dcs-plan-button',
                disabled: busy,
                onClick: () => onSaveThreshold && onSaveThreshold(thresholdValue),
              }, saving === true ? '保存中…' : '保存'),
              h('button', {
                type: 'button',
                className: 'dcs-plan-button',
                disabled: busy || (!thresholdValue && !current.autoCompactThreshold),
                onClick: () => onClearThreshold && onClearThreshold(),
              }, '清除')
            )
          ),
          h('div', { className: 'dcs-pref-row' },
            h('div', { className: 'dcs-pref-info' },
              h('span', { className: 'dcs-pref-label' }, '单次最大输出 Token'),
              h('span', { className: 'dcs-pref-help' }, '控制模型单轮回复的默认最大输出预算，减少长回答频繁达到输出上限被截断。')
            ),
            h('div', { className: 'dcs-pref-options', role: 'radiogroup', 'aria-label': '单次最大输出 Token' },
              MAX_OUTPUT_OPTIONS.map(option => h('button', {
                key: option.label,
                type: 'button',
                role: 'radio',
                className: 'dcs-pref-choice',
                'aria-checked': (Number.isFinite(current.maxOutputTokens) ? current.maxOutputTokens : 0) === option.value,
                disabled: busy,
                onClick: () => onUpdateField && onUpdateField('maxOutputTokens', option.value),
              }, option.label))
            )
          ),
          h(RuntimeToggleRow, {
            label: '输出截断自动续写',
            help: '当模型因达到输出上限（max_tokens）被截断时，保留已输出内容并自动续写最多 2 轮（工具调用中途不会续写）。',
            checked: current.autoContinueOnMaxTokens !== false,
            disabled: busy,
            onChange: value => onUpdateField && onUpdateField('autoContinueOnMaxTokens', value),
          }),
          h(RuntimeToggleRow, {
            label: '异常断流自动重连（Start Plan）',
            help: '网络抖动、响应超时或上游异常断流时，保留上下文自动重连最多 2 次。',
            checked: current.autoReconnectOnDrop !== false,
            disabled: busy,
            onChange: value => onUpdateField && onUpdateField('autoReconnectOnDrop', value),
          }),
          h(RuntimeToggleRow, {
            label: '提前结束任务续检（Start Plan）',
            help: '工具执行过程中若模型宣布下一步操作却未发起工具调用就结束，自动核对一次是否遗漏步骤。',
            checked: current.autoContinueProgressStop !== false,
            disabled: busy,
            onChange: value => onUpdateField && onUpdateField('autoContinueProgressStop', value),
          })
        ),
        (planPreview || startPreview)
          ? h('div', { className: 'dcs-runtime-preview' },
              planPreview
                ? h('div', { className: 'dcs-runtime-stat' },
                    h('span', { className: 'dcs-runtime-stat-title' }, 'ZCode Plan（付费）当前生效预算'),
                    h('span', { className: 'dcs-runtime-stat-value' },
                      `自动压缩窗口约 ${formatCompactWindow(planPreview.effectiveContextWindow)} · 选定预算 ${formatCompactWindow(planPreview.baseContextWindow)} / 模型上限 ${formatCompactWindow(planPreview.modelContextWindow || planPreview.baseContextWindow)} · 最大输出 ${formatCompactWindow(planPreview.effectiveMaxOutputTokens)}`)
                  )
                : null,
              startPreview
                ? h('div', { className: 'dcs-runtime-stat' },
                    h('span', { className: 'dcs-runtime-stat-title' }, 'ZCode Start Plan（赠送）当前生效预算'),
                    h('span', { className: 'dcs-runtime-stat-value' },
                      `自动压缩窗口约 ${formatCompactWindow(startPreview.effectiveContextWindow)} · 选定预算 ${formatCompactWindow(startPreview.baseContextWindow)} / 模型上限 ${formatCompactWindow(startPreview.modelContextWindow || startPreview.baseContextWindow)} · 最大输出 ${formatCompactWindow(startPreview.effectiveMaxOutputTokens)}`)
                  )
                : null
            )
          : null
      )
    )
  }

  function RuntimeEcosystemPanel() {
    const [settings, setSettings] = React.useState(null)
    const [preview, setPreview] = React.useState(null)
    const [draftThreshold, setDraftThreshold] = React.useState('')
    const [loading, setLoading] = React.useState(true)
    const [saving, setSaving] = React.useState(false)
    const [error, setError] = React.useState(null)
    const [notice, setNotice] = React.useState(null)
    const [revision, setRevision] = React.useState(0)

    React.useEffect(() => {
      let active = true
      const controller = typeof AbortController === 'function' ? new AbortController() : null
      setLoading(true)
      setError(null)
      fetchRuntimeSettings(controller ? controller.signal : undefined)
        .then(data => {
          if (!active) return
          const next = data && data.settings ? data.settings : null
          setSettings(next)
          setPreview(data && data.preview ? data.preview : null)
          setDraftThreshold(next && typeof next.autoCompactThreshold === 'string' ? next.autoCompactThreshold : '')
          setLoading(false)
        })
        .catch(err => {
          if (!active || (err && err.name === 'AbortError')) return
          setError(err instanceof Error ? err.message : String(err))
          setLoading(false)
        })
      return () => {
        active = false
        if (controller) controller.abort()
      }
    }, [revision])

    const applyPatch = (patch, message) => {
      setSaving(true)
      setError(null)
      setNotice(null)
      saveRuntimeSettingsRequest(patch)
        .then(data => {
          const next = data && data.settings ? data.settings : null
          setSettings(next)
          setPreview(data && data.preview ? data.preview : null)
          if (next && typeof next.autoCompactThreshold === 'string') {
            setDraftThreshold(next.autoCompactThreshold)
          }
          setNotice(message || '已保存运行与生态配置，模型预算已立即刷新。')
          setSaving(false)
        })
        .catch(err => {
          setError(err instanceof Error ? err.message : String(err))
          setSaving(false)
        })
    }

    return h(RuntimeEcosystemContent, {
      settings,
      preview,
      draftThreshold,
      loading,
      saving,
      error,
      notice,
      onDraftThresholdChange: value => setDraftThreshold(value),
      onSaveThreshold: value => {
        const trimmed = typeof value === 'string' ? value.trim() : ''
        setDraftThreshold(trimmed)
        applyPatch(
          { autoCompactThreshold: trimmed },
          trimmed
            ? `已保存上下文自动压缩阈值（${trimmed}），模型上下文预算已立即刷新。`
            : '已恢复默认上下文自动压缩阈值，模型上下文预算已立即刷新。'
        )
      },
      onClearThreshold: () => {
        setDraftThreshold('')
        applyPatch({ autoCompactThreshold: '' }, '已清除自定义压缩阈值，恢复模型默认上下文上限。')
      },
      onUpdateField: (field, value) => {
        const selectedWindow = CONTEXT_WINDOW_OPTIONS.find(option => option.value === value)
        applyPatch(
          { [field]: value },
          field === 'contextWindow' && selectedWindow
            ? `已应用上下文窗口预算：${selectedWindow.label}，模型元数据已立即刷新。`
            : '已保存运行与生态配置，模型元数据已立即刷新。'
        )
      },
      onRefresh: () => setRevision(value => value + 1),
    })
  }

  function SettingsShell(props) {
    const { autoclaw, zcode, t } = props
    const [active, setActive] = React.useState('autoclaw')
    // Lazy-mount secondary tabs on first visit, then keep panels mounted so hidden
    // forms/drafts survive switching. AutoClaw stays mounted as the default view.
    const [visitedZcode, setVisitedZcode] = React.useState(false)
    const [visitedZcodePlan, setVisitedZcodePlan] = React.useState(false)
    const [visitedRuntime, setVisitedRuntime] = React.useState(false)
    const baseId = React.useId()
    const tabs = [
      { id: 'zcode-plan', label: t('tab.zcodePlan') },
      { id: 'zcode', label: zcode.label },
      { id: 'autoclaw', label: t('tab.autoclaw') },
      { id: 'runtime', label: t('tab.runtime') },
    ]
    const choose = id => {
      if (id === 'zcode') setVisitedZcode(true)
      if (id === 'zcode-plan') setVisitedZcodePlan(true)
      if (id === 'runtime') setVisitedRuntime(true)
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
        : null,
      visitedRuntime
        ? h('div', {
            className: 'dcs-view dcs-view-runtime',
            role: 'tabpanel',
            id: panelId('runtime'),
            'aria-labelledby': tabId('runtime'),
            hidden: active !== 'runtime',
          }, h(RuntimeEcosystemPanel))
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

  const ZCODE_MENU_PANE_KEY = 'zcodivity-context'

  function isZcodeMenuProvider(provider) {
    return provider === 'zcode-plan' || provider === 'zcode-start-plan' ||
      (typeof provider === 'string' && provider.startsWith('zcode-start-plan-'))
  }

  function isZcodeStartPlanProvider(provider) {
    return provider === 'zcode-start-plan' ||
      (typeof provider === 'string' && provider.startsWith('zcode-start-plan-'))
  }

  function selectedMenuProvider(controls) {
    if (!controls || typeof controls.useProjection !== 'function') return undefined
    const selection = controls.useProjection('modelSelection')
    if (!selection || typeof selection !== 'object') return undefined
    return (selection.next && selection.next.provider) || (selection.lastUsed && selection.lastUsed.provider)
  }

  /**
   * Extra root row in DSH's native model menu. Keyboard navigation, focus
   * trapping and the detail pane itself stay owned by DSH; this contribution
   * only opens a keyed pane when the current model is served by Zcodivity.
   */
  function ZcodeContextOption(props) {
    const controls = props || {}
    const provider = selectedMenuProvider(controls)
    if (!isZcodeMenuProvider(provider)) return null
    const locked = controls.locked === true
    return h('button', {
      type: 'button',
      role: 'menuitem',
      className: 'dcs-model-context-row',
      'data-model-menu-pane': ZCODE_MENU_PANE_KEY,
      'aria-label': '上下文与压缩（Zcodivity）',
      disabled: locked,
      onClick: () => {
        if (!locked && typeof controls.openPane === 'function') {
          controls.openPane({ key: ZCODE_MENU_PANE_KEY, title: '上下文与压缩' })
        }
      },
    },
      h('span', { className: 'dcs-model-context-label' }, '上下文与压缩'),
      h('span', { className: 'dcs-model-context-hint' }, '窗口 · 压缩'),
      h('span', { className: 'dcs-model-context-chevron', 'aria-hidden': true }, '›')
    )
  }

  /**
   * Pure content for offline rendering/tests. The stateful pane below is the
   * thin fetch/save adapter over the same runtime-settings endpoint.
   */
  function ZcodeContextPaneContent(props) {
    const {
      settings,
      preview,
      provider,
      locked,
      loading,
      saving,
      error,
      notice,
      onSelectContext,
      onSelectThreshold,
      onRetry,
    } = props || {}
    const current = settings && typeof settings === 'object' ? settings : {}
    const selectedContext = Number.isFinite(current.contextWindow) ? current.contextWindow : 0
    const selectedThreshold = typeof current.autoCompactThreshold === 'string' ? current.autoCompactThreshold : ''
    const startPlan = isZcodeStartPlanProvider(provider)
    const channelPreview = preview && typeof preview === 'object'
      ? (startPlan ? preview.zcodeStartPlan : preview.zcodePlan)
      : null
    const busy = loading === true || saving === true || locked === true
    return h('div', { className: 'dcs-menu-pane', 'data-zcodivity-context-pane': 'panel' },
      h('h3', { className: 'dcs-menu-pane-title' }, '上下文与压缩'),
      error
        ? h('div', { className: 'dcs-menu-pane-error', role: 'alert' }, String(error))
        : null,
      notice
        ? h('div', { className: 'dcs-menu-pane-status', role: 'status' }, String(notice))
        : null,
      loading === true && !channelPreview
        ? h('div', { className: 'dcs-menu-pane-status', role: 'status' }, '正在读取当前预算…')
        : null,
      error && typeof onRetry === 'function'
        ? h('button', { type: 'button', className: 'dcs-menu-pane-retry', disabled: saving === true, onClick: onRetry }, '重新读取')
        : null,
      channelPreview && typeof channelPreview === 'object'
        ? h('div', { className: 'dcs-menu-pane-summary', role: 'status' },
            h('span', { className: 'dcs-menu-pane-summary-label' }, startPlan ? 'ZCode Start Plan · 当前生效' : 'ZCode Plan · 当前生效'),
            h('span', { className: 'dcs-menu-pane-summary-value' }, `自动压缩窗口约 ${formatCompactWindow(channelPreview.effectiveContextWindow)}`),
            h('span', { className: 'dcs-menu-pane-summary-meta' },
              `选定预算 ${selectedContext === 0 ? '跟随模型' : formatCompactWindow(channelPreview.baseContextWindow)} · 模型上限 ${formatCompactWindow(channelPreview.modelContextWindow)} · 最大输出 ${formatCompactWindow(channelPreview.effectiveMaxOutputTokens)}`)
          )
        : null,
      h('div', { className: 'dcs-menu-pane-section' },
        h('span', { className: 'dcs-menu-pane-heading', id: 'dcs-context-window-heading' }, '上下文窗口'),
        h('div', { className: 'dcs-menu-pane-options', role: 'radiogroup', 'aria-labelledby': 'dcs-context-window-heading' },
          CONTEXT_WINDOW_OPTIONS.map(option => h('button', {
            key: option.label,
            type: 'button',
            role: 'radio',
            className: 'dcs-menu-choice',
            'aria-checked': selectedContext === option.value,
            'data-context-window': String(option.value),
            disabled: busy,
            autoFocus: selectedContext === option.value && !busy,
            onClick: () => {
              if (!busy && selectedContext !== option.value && typeof onSelectContext === 'function') {
                onSelectContext(option.value)
              }
            },
          },
            h('span', { className: 'dcs-menu-choice-label' }, option.label),
            h('span', { className: 'dcs-menu-choice-desc' }, option.description)
          ))
        )
      ),
      h('div', { className: 'dcs-menu-pane-section' },
        h('span', { className: 'dcs-menu-pane-heading', id: 'dcs-compact-threshold-heading' }, '上下文自动压缩'),
        h('div', { className: 'dcs-menu-pane-options', role: 'radiogroup', 'aria-labelledby': 'dcs-compact-threshold-heading' },
          CONTEXT_COMPACT_OPTIONS.map(option => h('button', {
            key: option.label,
            type: 'button',
            role: 'radio',
            className: 'dcs-menu-choice',
            'aria-checked': selectedThreshold === option.value,
            'data-compact-threshold': option.value || 'default',
            disabled: busy,
            onClick: () => {
              if (!busy && selectedThreshold !== option.value && typeof onSelectThreshold === 'function') {
                onSelectThreshold(option.value)
              }
            },
          },
            h('span', { className: 'dcs-menu-choice-label' }, option.label),
            h('span', { className: 'dcs-menu-choice-desc' }, option.description)
          ))
        )
      ),
      h('p', { className: 'dcs-menu-pane-note' },
        '只影响 ZCode Plan 与 ZCode Start Plan。窗口只缩小、不会超过模型原生上限；压缩阈值以选定预算为基数，提前触发 DSH 自动压缩。设置全局保存，下一次请求起生效。'),
      h('p', { className: 'dcs-menu-pane-note' },
        '思考强度由 DSH 原生选项管理，可返回上一层选择。')
    )
  }

  function ZcodeContextPane(props) {
    const controls = props || {}
    const provider = selectedMenuProvider(controls)
    const [data, setData] = React.useState(null)
    const [loading, setLoading] = React.useState(true)
    const [saving, setSaving] = React.useState(false)
    const [error, setError] = React.useState(null)
    const [notice, setNotice] = React.useState(null)
    const [revision, setRevision] = React.useState(0)

    React.useEffect(() => {
      let active = true
      const controller = typeof AbortController === 'function' ? new AbortController() : null
      setLoading(true)
      setError(null)
      fetchRuntimeSettings(controller ? controller.signal : undefined)
        .then(result => {
          if (!active) return
          setData(result)
          setLoading(false)
        })
        .catch(err => {
          if (!active || (err && err.name === 'AbortError')) return
          setError(err instanceof Error ? err.message : String(err))
          setLoading(false)
        })
      return () => {
        active = false
        if (controller) controller.abort()
      }
    }, [revision])

    const persist = (patch, message) => {
      setSaving(true)
      setError(null)
      setNotice(null)
      saveRuntimeSettingsRequest(patch)
        .then(result => {
          setData(result)
          setNotice(message)
          setSaving(false)
        })
        .catch(err => {
          const messageText = err instanceof Error ? err.message : String(err)
          setError(messageText)
          setSaving(false)
          if (typeof controls.reportFailure === 'function') {
            try { controls.reportFailure(`保存上下文设置失败：${messageText}`) } catch {}
          }
        })
    }

    return h(ZcodeContextPaneContent, {
      settings: data && data.settings,
      preview: data && data.preview,
      provider,
      locked: controls.locked === true,
      loading,
      saving,
      error,
      notice,
      onSelectContext: value => {
        const option = CONTEXT_WINDOW_OPTIONS.find(item => item.value === value)
        persist({ contextWindow: value }, `已应用上下文窗口预算：${option ? option.label : formatCompactWindow(value)}，下一次请求起生效。`)
      },
      onSelectThreshold: value => {
        const option = CONTEXT_COMPACT_OPTIONS.find(item => item.value === value)
        persist({ autoCompactThreshold: value }, `已应用自动压缩策略：${option ? option.label : value}，下一次请求起生效。`)
      },
      onRetry: () => setRevision(value => value + 1),
    })
  }

  function registerModelMenu(ctx) {
    if (!ctx || !ctx.slots || typeof ctx.slots.inject !== 'function' || typeof ctx.slots.register !== 'function') return
    const contributions = [
      {
        slot: 'conversation.input.model.options',
        registration: { name: 'conversation.input.model.options', id: 'zcodivity-context' },
        component: ZcodeContextOption,
      },
      {
        slot: 'conversation.input.model.pane',
        registration: { name: 'conversation.input.model.pane', key: ZCODE_MENU_PANE_KEY },
        component: ZcodeContextPane,
      },
    ]
    for (const contribution of contributions) {
      try {
        ctx.slots.inject(contribution.slot, () => ctx.slots.register(contribution.registration, contribution.component))
      } catch (error) {
        console.error(`[dsh-connect-suite] model menu ${contribution.slot} failed to register (other features still work):`, error)
      }
    }
  }

  return {
    SETTINGS_NS,
    COPY,
    CSS,
    CONTEXT_WINDOW_OPTIONS,
    CONTEXT_COMPACT_OPTIONS,
    ZcodePlanContent,
    ZcodePlanPreferencesSection,
    ZcodePlanPanel,
    RuntimeEcosystemContent,
    RuntimeEcosystemPanel,
    ZcodeContextOption,
    ZcodeContextPaneContent,
    ZcodeContextPane,
    SettingsShell,
    registerSettings,
    registerModelMenu,
  }
})()
