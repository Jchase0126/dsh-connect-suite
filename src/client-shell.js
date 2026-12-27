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
    .dcs-plan-account { display: grid; gap: 6px; padding: 11px 13px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 10px; background: var(--dsw-alias-bg-layer-2); }
    .dcs-plan-account-head { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
    .dcs-plan-account-limits { display: grid; gap: 8px; color: var(--dsw-alias-label-secondary); font-size: 12px; }
    .dcs-plan-limit { display: grid; gap: 4px; min-width: 0; }
    .dcs-plan-limit-label { line-height: 18px; }
    .dcs-plan-progress { width: 100%; height: 6px; border-radius: 999px; overflow: hidden; background: var(--dsw-alias-bg-layer-1); }
    .dcs-plan-progress-fill { height: 100%; border-radius: inherit; background: var(--dsw-alias-state-business-primary); transition: width 180ms ease; }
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
            h('p', { className: 'dcs-plan-subtitle' }, '官方付费 Coding Plan · 与官方赠送的 ZCode Start Plan 分开管理')
          ),
          h('span', { className: 'dcs-plan-badge' }, '付费套餐')
        ),
        error ? h('div', { className: 'dcs-plan-error', role: 'alert' }, error) : null,
        props.notice ? h('div', { className: 'dcs-plan-notice', role: 'status' }, props.notice) : null,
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
        h('div', { className: 'dcs-plan-meta' },
          overview && overview.available === true
            ? `官方状态缓存更新于 ${formatPlanTime(overview.cacheUpdatedAt)} · 本页不读取、不解密、不复制官方登录凭据。`
            : '本页不读取、不解密、不复制官方登录凭据。'
        ),
        h('div', { className: 'dcs-plan-note' },
          h('strong', null, '与 ZCode Start Plan 的区别'),
          h('p', null, 'ZCode Plan 是官方付费 Coding Plan；ZCode Start Plan 是官方赠送额度，继续使用独立的 Start Plan 账号池、体验套餐领取和免费选号。'),
          h('p', null, '本页不会把付费套餐混入 Start Plan 账号池，也不会自动领取或消耗任何额度。模型选择会独立保存；从官方公开目录拉取的模型是候选列表，不代表账号实时权益，也不能证明本插件已经接入付费模型推理。当前付费账号仅从 Start Plan 列表归入本页展示；要在 DSH 中实际调用付费套餐，仍请使用官方 ZCode 客户端或独立的桥接方案。')
        ),
        h('div', { className: 'dcs-plan-actions' },
          h('button', { type: 'button', className: 'dcs-plan-button', disabled: loading === true, onClick: onRefresh }, loading === true ? '读取中…' : '重新读取')
        )
      )
    )
  }

  function ZcodePlanPanel() {
    const [revision, setRevision] = React.useState(0)
    const [state, setState] = React.useState({ loading: true, overview: null, catalog: null, accounts: null, accountsError: null, selectedModels: [], savedModels: [], error: null, notice: null, saving: false })
    React.useEffect(() => {
      let active = true
      setState(previous => ({ ...previous, loading: true, error: null, notice: null }))
      Promise.allSettled([fetchPlanOverview(), fetchPlanModels(), fetchPlanAccounts()]).then(([overviewResult, modelResult, accountsResult]) => {
        if (!active) return
        if (overviewResult.status === 'rejected') {
          const failure = overviewResult.reason
          setState({ loading: false, overview: null, catalog: null, accounts: null, accountsError: null, selectedModels: [], savedModels: [], error: failure instanceof Error ? failure.message : String(failure), notice: null, saving: false })
          return
        }
        const overview = overviewResult.value
        const modelPayload = modelResult.status === 'fulfilled' ? modelResult.value : null
        const catalog = modelPayload ? modelPayload.catalog : { ok: false, error: modelResult.status === 'rejected' ? (modelResult.reason instanceof Error ? modelResult.reason.message : String(modelResult.reason)) : '读取模型目录失败', models: [] }
        const selectedModels = modelPayload && Array.isArray(modelPayload.selectedModels) ? modelPayload.selectedModels : []
        const accounts = accountsResult.status === 'fulfilled' ? accountsResult.value : null
        const accountsError = accountsResult.status === 'rejected' ? (accountsResult.reason instanceof Error ? accountsResult.reason.message : String(accountsResult.reason)) : null
        setState({ loading: false, overview, catalog, accounts, accountsError, selectedModels, savedModels: selectedModels, error: null, notice: null, saving: false })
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
        setState(previous => ({ ...previous, saving: false, selectedModels: saved, savedModels: saved, notice: `已保存 ${saved.length} 个 ZCode Plan 模型选择。` }))
      } catch (failure) {
        setState(previous => ({ ...previous, saving: false, error: failure instanceof Error ? failure.message : String(failure) }))
      }
    }
    return h(ZcodePlanContent, {
      overview: state.overview,
      catalog: state.catalog,
      accounts: state.accounts,
      accountsError: state.accountsError,
      selectedModels: state.selectedModels,
      savedModels: state.savedModels,
      loading: state.loading,
      error: state.error,
      notice: state.notice,
      saving: state.saving,
      onToggleModel: toggleModel,
      onSaveModels: persistModels,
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
