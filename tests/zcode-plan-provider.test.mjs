import test from 'node:test'
import assert from 'node:assert/strict'
import { chooseZcodeApiKey, chooseCodingPlanProject, createZcodePlanProvider, withZcodePlanDefaultReasoning, ZCODE_PLAN_PROVIDER } from '../src/zcode-plan-provider.js'

const credential = {
  login_channel: 'bigmodel',
  bigmodel_access_token: 'login-secret',
  zcode_jwt: 'gift-secret-must-not-be-used',
}
const accounts = [{ id: 'acc-1', nickname: 'paid-account', enabled: true, credential }]
// Existing protocol tests exercise the neutral auto/model preferences; readings from the user's real profile are never allowed.
const neutralPreferences = async () => ({ defaultReasoningEffort: 'auto', responseDetail: 'model' })

function sseResponse(text = 'hello paid plan') {
  const events = [
    ['message_start', { type: 'message_start', message: { id: 'msg_1', model: 'GLM-5.4', usage: { input_tokens: 12, output_tokens: 0 } } }],
    ['content_block_start', { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }],
    ['content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } }],
    ['content_block_stop', { type: 'content_block_stop', index: 0 }],
    ['message_delta', { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 3 } }],
    ['message_stop', { type: 'message_stop' }],
  ]
  const body = events.map(([event, data]) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`).join('')
  return new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } })
}

function metadataFetch({ messagesStatus = 200, messages = () => sseResponse(), messagesFailure } = {}) {
  const calls = []
  async function fetchImpl(url, init = {}) {
    calls.push({ url: String(url), init })
    const textUrl = String(url)
    if (textUrl.endsWith('/api/biz/customer/getCustomerInfo')) {
      return Response.json({ code: 200, data: { organizations: [
        { organizationId: 'org-1', organizationName: '默认机构', projects: [{ projectId: 'skip-type', projectType: '2' }, { projectId: 'proj-1', projectName: '默认项目', status: 'active', projectType: 1 }] },
      ] } })
    }
    if (textUrl.includes('/api_keys') && !textUrl.includes('/access_tokens')) {
      return Response.json({ total: 2, code: 200, msg: 'success', data: [{ apiKey: 'other', name: 'zcode-team-api-key' }, { apiKey: 'key-1', name: 'zcode-api-key' }] })
    }
    if (textUrl.endsWith('/access_tokens')) {
      return Response.json({ code: 200, data: { accessToken: 'project-secret', expiresIn: 18000 } })
    }
    if (textUrl.endsWith('/api/anthropic/v1/messages')) {
      if (messagesStatus !== 200) return new Response(messagesFailure ?? 'upstream details mentioning project-secret', { status: messagesStatus })
      return messages(init)
    }
    throw new Error(`unexpected URL ${textUrl}`)
  }
  return { calls, fetchImpl }
}

function collect(adapter, model = 'GLM-5.4', extra = {}) {
  return (async () => {
    const chunks = []
    const prepared = await adapter.prepareCall(ZCODE_PLAN_PROVIDER, model)
    for await (const chunk of prepared.stream({ provider: ZCODE_PLAN_PROVIDER, model, messages: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }], maxTokens: 1024, signal: new AbortController().signal, ...extra })) chunks.push(chunk)
    return chunks
  })()
}

test('付费项目选择过滤 type=2，优先默认机构/默认项目，并只选 zcode-api-key', () => {
  const document = { data: { organizations: [
    { id: 'org-other', organizationName: '其它机构', projects: [{ id: 'p0' }] },
    { id: 'org-main', organizationName: '默认机构', projects: [{ id: 'bad', projectType: '2' }, { id: 'p1', projectName: '普通项目' }, { id: 'p2', projectName: '默认项目' }] },
  ] } }
  assert.deepEqual(chooseCodingPlanProject(document), { orgId: 'org-main', projectId: 'p2' })
  assert.equal(chooseZcodeApiKey({ data: [{ apiKey: 'team', name: 'zcode-team-api-key' }, { apiKey: 'key', name: 'zcode-api-key' }] }), 'key')
  assert.throws(() => chooseZcodeApiKey({ data: [{ id: 'other', name: 'other' }] }), /尚未创建官方 ZCode API Key/)
  assert.throws(() => chooseCodingPlanProject({ data: { organizations: [] } }), /没有可用于 ZCode Plan/)
})

test('ZCode Plan 使用平台登录凭据换官方项目令牌，并直连 Anthropic 兼容 SSE；不发送赠送 JWT', async () => {
  const mock = metadataFetch()
  const service = createZcodePlanProvider({
    accounts,
    readSelection: async () => ['GLM-5.4', 'GLM-5.3-Flash', 'UNKNOWN-MODEL'],
    fetchImpl: mock.fetchImpl,
    readPreferences: neutralPreferences,
  })
  try {
    assert.deepEqual(service.adapter.providerInfo(), { id: 'zcode-plan', name: 'ZCode Plan（官方付费 Coding Plan）' })
    // 宿主注册适配器时无保护地调用；undefined 交给宿主默认重试策略。
    assert.equal(typeof service.adapter.providerRetryPolicy, 'function')
    assert.equal(service.adapter.providerRetryPolicy('zcode-plan'), undefined)
    assert.equal(service.adapter.imageRequestTarget('zcode-plan', 'GLM-5.4', undefined), undefined)
    const listed = await service.adapter.listModels(ZCODE_PLAN_PROVIDER)
    assert.deepEqual(listed.map(model => model.id), ['GLM-5.4', 'GLM-5.3-Flash', 'UNKNOWN-MODEL'])
    assert.deepEqual(listed[0].reasoning.efforts.map(effort => effort.id), ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'])
    assert.deepEqual(listed[1].inputModalities, ['text', 'image'])
    assert.deepEqual(listed[2].inputModalities, ['text'])

    const chunks = await collect(service.adapter)
    const serialized = JSON.stringify(chunks)
    assert.match(serialized, /text-delta/)
    assert.match(serialized, /hello paid plan/)
    assert.match(serialized, /finish/)
    assert.equal(mock.calls.length, 4)

    const [customer, keys, token, messages] = mock.calls
    assert.equal(customer.url, 'https://open.bigmodel.cn/api/biz/customer/getCustomerInfo')
    assert.equal(customer.init.headers.authorization, 'login-secret')
    assert.match(keys.url, /organization\/org-1\/projects\/proj-1\/api_keys$/)
    assert.match(token.url, /api_keys\/key-1\/access_tokens$/)
    assert.equal(token.init.method, 'POST')
    assert.equal(token.init.headers.authorization, 'login-secret')
    assert.deepEqual(JSON.parse(token.init.body), { clientType: 'zcode', clientVersion: '4.2.1' })
    assert.equal(messages.url, 'https://open.bigmodel.cn/api/anthropic/v1/messages')
    assert.equal(messages.init.headers.authorization, 'Bearer project-secret')
    assert.equal(messages.init.headers['anthropic-version'], '2023-06-01')
    // Keep ZCode's official product first; the optional DSH peer appends its
    // attribution token when resolvable, so accept either standalone or hosted.
    assert.match(messages.init.headers['user-agent'], /^ZCode\/4\.2\.1(?: deepseek-harness\/\S+ \(\+https?:\/\/\S+\))?$/)
    const body = JSON.parse(messages.init.body)
    assert.equal(body.model, 'GLM-5.4')
    assert.equal(body.stream, true)
    assert.equal(mock.calls.some(call => JSON.stringify(call.init.headers ?? {}).includes('gift-secret-must-not-be-used')), false)
    assert.equal(mock.calls.some(call => String(call.url).includes('zcode.z.ai')), false)

    // Short-lived project tokens are cached per login generation; the next inference does not re-exchange it.
    await collect(service.adapter)
    assert.equal(mock.calls.length, 5)
    assert.match(mock.calls.at(-1).url, /api\/anthropic\/v1\/messages$/)
  } finally {
    await service.dispose()
  }
})

test('ZCode Plan 选择为空时隐藏 provider；Z.AI 使用 api.z.ai 与 zai 业务令牌', async () => {
  let selection = []
  const mock = metadataFetch()
  const zai = { id: 'acc-zai', enabled: true, credential: { login_channel: 'zai', zai_access_token: 'zai-login', bigmodel_access_token: 'wrong-token' } }
  const service = createZcodePlanProvider({ accounts: [zai], readSelection: async () => selection, fetchImpl: mock.fetchImpl, readPreferences: neutralPreferences })
  try {
    assert.deepEqual(await service.adapter.listModels(ZCODE_PLAN_PROVIDER), [])
    selection = ['GLM-5.3']
    assert.equal((await service.adapter.listModels(ZCODE_PLAN_PROVIDER))[0].id, 'GLM-5.3')
    await collect(service.adapter, 'GLM-5.3')
    assert.equal(mock.calls[0].url, 'https://api.z.ai/api/biz/customer/getCustomerInfo')
    assert.equal(mock.calls[0].init.headers.authorization, 'Bearer zai-login')
    assert.equal(mock.calls[3].url, 'https://api.z.ai/api/anthropic/v1/messages')
  } finally {
    await service.dispose()
  }
})

test('ZCode Plan 请求被拒转成脱敏终止 chunk，不泄露上游正文或令牌', async () => {
  const mock = metadataFetch({ messagesStatus: 400 })
  const service = createZcodePlanProvider({ accounts, readSelection: async () => ['GLM-5.4'], fetchImpl: mock.fetchImpl, readPreferences: neutralPreferences })
  try {
    const chunks = await collect(service.adapter)
    const serialized = JSON.stringify(chunks)
    assert.match(serialized, /"kind":"error"/)
    assert.match(serialized, /"code":"INVALID_REQUEST"/)
    assert.match(serialized, /ZCode Plan HTTP 400：ZCode Plan 上游拒绝了请求格式或参数，请检查模型、工具配置与上下文长度。/)
    assert.doesNotMatch(serialized, /模型通道暂时不可用/)
    assert.doesNotMatch(serialized, /project-secret|upstream details|login-secret/)
  } finally {
    await service.dispose()
  }
})

test('ZCode Plan 保留具体 HTTP 错误文案：413 提示压缩上下文，429 归为 QUOTA 且不泄露正文', async () => {
  for (const [status, expected, code] of [
    [413, /上下文超出模型窗口，请压缩上下文、减少工具或附件后重试/, 'CONTEXT_WINDOW_EXCEEDED'],
    [429, /配额或频率受限/, 'QUOTA'],
    [403, /未获付费套餐授权或凭据已失效/, 'AUTH'],
  ]) {
    const mock = metadataFetch({ messagesStatus: status })
    const service = createZcodePlanProvider({ accounts, readSelection: async () => ['GLM-5.4'], fetchImpl: mock.fetchImpl, readPreferences: neutralPreferences })
    try {
      const chunks = await collect(service.adapter)
      const finish = chunks.at(-1)
      assert.equal(finish.type, 'finish')
      assert.equal(finish.reason.kind, 'error')
      assert.equal(finish.reason.failure.code, code)
      assert.match(finish.reason.failure.message, expected)
      assert.doesNotMatch(JSON.stringify(chunks), /project-secret|upstream details|login-secret/)
    } finally {
      await service.dispose()
    }
  }
})

test('付费目录的官方模型使用原生百万窗口与 128k 输出，未知模型保守回退', async () => {
  const mock = metadataFetch()
  const ids = ['GLM-5.4', 'GLM-5.3', 'GLM-5.3-Flash', 'GLM-5.2']
  const service = createZcodePlanProvider({ accounts, readSelection: async () => ids, fetchImpl: mock.fetchImpl, readPreferences: neutralPreferences })
  try {
    const models = await service.adapter.listModels(ZCODE_PLAN_PROVIDER)
    assert.equal(models.length, ids.length)
    for (const model of models) {
      const native = !model.id.endsWith('GLM-5.2')
      assert.equal(model.context.contextWindow, native ? 1_000_000 : 200_000, model.id)
      assert.equal(model.defaultMaxTokens, native ? 128_000 : 32_768, model.id)
      const prepared = await service.adapter.prepareCall(ZCODE_PLAN_PROVIDER, model.id)
      assert.equal(prepared.model.context.contextWindow, native ? 1_000_000 : 200_000, model.id)
    }
    for (const maxTokens of [128000, undefined, 1024]) await collect(service.adapter, 'GLM-5.4', { maxTokens })
    assert.deepEqual(mock.calls.filter(c => c.url.endsWith('/messages')).map(c => JSON.parse(c.init.body).max_tokens), [128000, 128000, 1024])
  } finally { await service.dispose() }
})

test('ZCode Plan 将真实 1261 拒绝归为上下文超限，不换账号重试也不泄漏上游详情', async () => {
  const upstream = JSON.stringify({
    type: 'error',
    error: { code: 1261, type: 'invalid_request_error', message: '[1261][prompt is too long][202612272201112fa7402c99b44ae3] project-secret' },
  })
  const mock = metadataFetch({ messagesStatus: 400, messagesFailure: upstream })
  const second = { ...accounts[0], id: 'acc-2', nickname: 'paid-account-2' }
  const service = createZcodePlanProvider({ accounts: [...accounts, second], readSelection: async () => ['GLM-5.3-Flash'], fetchImpl: mock.fetchImpl, readPreferences: neutralPreferences })
  try {
    const chunks = await collect(service.adapter, 'GLM-5.3-Flash')
    const finish = chunks.at(-1)
    assert.equal(finish.type, 'finish')
    assert.equal(finish.reason.kind, 'error')
    assert.equal(finish.reason.failure.code, 'CONTEXT_WINDOW_EXCEEDED')
    assert.match(finish.reason.failure.message, /HTTP 400：ZCode Plan 上下文超出模型窗口/)
    assert.match(finish.reason.failure.message, /上游错误码 1261/)
    const serialized = JSON.stringify(chunks)
    assert.doesNotMatch(serialized, /project-secret|prompt is too long|202612272201112fa7402c99b44ae3|login-secret|upstream details/)
    assert.equal(mock.calls.filter(call => call.url.endsWith('/api/anthropic/v1/messages')).length, 1)
  } finally {
    await service.dispose()
  }
})

test('ZCode Plan 发送真实 DSH 角色与工具历史，不混入 Start Plan 的 CLI 注入', async () => {
  const mock = metadataFetch()
  const service = createZcodePlanProvider({ accounts, readSelection: async () => ['GLM-5.4'], fetchImpl: mock.fetchImpl, readPreferences: neutralPreferences })
  try {
    await collect(service.adapter, 'GLM-5.4', {
      system: 'caller system override',
      messages: [
        { role: 'system', content: [{ type: 'text', text: 'DSH host system snapshot' }] },
        { role: 'user', content: [{ type: 'text', text: 'check the directory' }] },
        { role: 'assistant', content: [{ type: 'reasoning', text: 'private reasoning without a signature' }, { type: 'tool-call', id: 'call_real', name: 'ops_glob', arguments: '{"pattern":"*"}' }] },
        { role: 'tool', toolCallId: 'call_real', content: [{ type: 'text', text: 'package.json' }], isError: false },
        { role: 'user', content: [{ type: 'text', text: 'gentle reminder after the tool result' }] },
      ],
    })
    const body = JSON.parse(mock.calls.find(call => call.url.endsWith('/api/anthropic/v1/messages')).init.body)
    assert.match(body.system, /^caller system override\n\nDSH host system snapshot$/)
    assert.doesNotMatch(body.system, /You are ZCode|Current date|OFFICIAL|Start Plan/)
    assert.deepEqual(body.messages.map(message => message.role), ['user', 'assistant', 'user'])
    assert.deepEqual(body.messages[1].content, [{ type: 'tool_use', id: 'call_real', name: 'ops_glob', input: { pattern: '*' } }])
    assert.deepEqual(body.messages[2].content[0], { type: 'tool_result', tool_use_id: 'call_real', content: [{ type: 'text', text: 'package.json' }] })
    assert.equal(body.messages[2].content[1].text, 'gentle reminder after the tool result')
    assert.equal(body.messages.some(message => message.role === 'tool' || message.role === 'system'), false)
  } finally {
    await service.dispose()
  }
})

test('ZCode Plan 对无 retry-after 的 502 同账号重试一次成功后不再重放工具结果', async () => {
  let messageAttempts = 0
  const mock = metadataFetch({
    messages: () => {
      messageAttempts += 1
      return messageAttempts === 1
        ? new Response('upstream gateway detail', { status: 502 })
        : sseResponse('recovered')
    },
  })
  const service = createZcodePlanProvider({ accounts, readSelection: async () => ['GLM-5.4'], fetchImpl: mock.fetchImpl, readPreferences: neutralPreferences })
  try {
    const chunks = await collect(service.adapter)
    assert.equal(messageAttempts, 2)
    assert.equal(mock.calls.filter(call => call.url.endsWith('/api/anthropic/v1/messages')).length, 2)
    assert.match(JSON.stringify(chunks), /recovered/)
    assert.equal(chunks.at(-1).reason.kind, 'stop')
    assert.doesNotMatch(JSON.stringify(chunks), /upstream gateway detail|模型通道暂时不可用/)
  } finally {
    await service.dispose()
  }
})

test('ZCode Plan 流内错误脱敏并退出，不返回上游原始错误正文', async () => {
  const body = [
    ['message_start', { type: 'message_start', message: { id: 'msg_err', usage: { input_tokens: 8, output_tokens: 0 } } }],
    ['error', { type: 'error', error: { type: 'rate_limit_error', message: 'upstream detail with project-secret' } }],
  ].map(([event, data]) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`).join('')
  const mock = metadataFetch({ messages: () => new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } }) })
  const service = createZcodePlanProvider({ accounts, readSelection: async () => ['GLM-5.4'], fetchImpl: mock.fetchImpl, readPreferences: neutralPreferences })
  try {
    const chunks = await collect(service.adapter)
    const finish = chunks.at(-1)
    assert.equal(finish.type, 'finish')
    assert.equal(finish.reason.kind, 'error')
    assert.equal(finish.reason.failure.code, 'RATE_LIMIT')
    assert.match(finish.reason.failure.message, /流内错误：ZCode Plan 当前账号配额或频率受限/)
    assert.doesNotMatch(JSON.stringify(chunks), /project-secret|upstream detail/)
  } finally {
    await service.dispose()
  }
})

test('ZCode Plan 把相邻工具结果的用户批次排在提醒前，避免官方接口拒绝工具结果顺序', async () => {
  const mock = metadataFetch()
  const service = createZcodePlanProvider({ accounts, readSelection: async () => ['GLM-5.4'], fetchImpl: mock.fetchImpl, readPreferences: neutralPreferences })
  try {
    await collect(service.adapter, 'GLM-5.4', {
      messages: [
        { role: 'user', content: [{ type: 'text', text: 'please use a tool' }] },
        { role: 'assistant', content: [{ type: 'tool-call', id: 'call_1', name: 'read_file', arguments: '{}' }] },
        { role: 'user', content: [{ type: 'text', text: 'context reminder' }] },
        { role: 'user', content: [{ type: 'tool-result', toolCallId: 'call_1', output: { type: 'text', text: 'result' } }] },
      ],
    })
    const body = JSON.parse(mock.calls.find(call => call.url.endsWith('/api/anthropic/v1/messages')).init.body)
    const batch = body.messages[2].content
    assert.equal(batch[0].type, 'tool_result')
    assert.equal(batch.at(-1).type, 'text')
  } finally {
    await service.dispose()
  }
})

test('ZCode Plan 凭据错误时所有候选都失败，返回 AUTH 而非冒充成功', async () => {
  const mock = metadataFetch({ messagesStatus: 401 })
  const service = createZcodePlanProvider({ accounts, readSelection: async () => ['GLM-5.4'], fetchImpl: mock.fetchImpl, readPreferences: neutralPreferences })
  try {
    const chunks = await collect(service.adapter)
    const finish = chunks.find(chunk => chunk.type === 'finish')
    assert.equal(finish.reason.kind, 'error')
    assert.equal(finish.reason.failure.code, 'AUTH')
    assert.equal(chunks.at(-1), finish)
  } finally {
    await service.dispose()
  }
})

test('ZCode Plan 未输出前网络连接失败会尝试下一个付费账号，成功后不暴露网络错误', async () => {
  const mock = metadataFetch()
  let messageAttempts = 0
  const fetchImpl = async (url, init) => {
    if (String(url).endsWith('/api/anthropic/v1/messages')) {
      messageAttempts += 1
      if (messageAttempts === 1) throw new TypeError('fetch failed with login-secret')
    }
    return mock.fetchImpl(url, init)
  }
  const second = { ...accounts[0], id: 'acc-2', nickname: 'paid-account-2' }
  const service = createZcodePlanProvider({ accounts: [...accounts, second], readSelection: async () => ['GLM-5.4'], fetchImpl, readPreferences: neutralPreferences })
  try {
    const chunks = await collect(service.adapter)
    assert.equal(messageAttempts, 2)
    assert.equal(chunks.at(-1).reason.kind, 'stop')
    assert.match(JSON.stringify(chunks), /hello paid plan/)
    assert.doesNotMatch(JSON.stringify(chunks), /login-secret|fetch failed/)
  } finally {
    await service.dispose()
  }
})

test('ZCode Plan 流内 1261 同样给出标准上下文超限失败，不把它当普通限流或重放', async () => {
  const body = [
    ['message_start', { type: 'message_start', message: { id: 'msg_overflow', usage: { input_tokens: 8, output_tokens: 0 } } }],
    ['error', { type: 'error', error: { type: 'invalid_request_error', code: '1261', message: '[1261][prompt is too long] project-secret' } }],
  ].map(([event, data]) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`).join('')
  const mock = metadataFetch({ messages: () => new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } }) })
  const service = createZcodePlanProvider({ accounts, readSelection: async () => ['GLM-5.3-Flash'], fetchImpl: mock.fetchImpl, readPreferences: neutralPreferences })
  try {
    const chunks = await collect(service.adapter, 'GLM-5.3-Flash')
    const finish = chunks.at(-1)
    assert.equal(finish.type, 'finish')
    assert.equal(finish.reason.kind, 'error')
    assert.equal(finish.reason.failure.code, 'CONTEXT_WINDOW_EXCEEDED')
    assert.match(finish.reason.failure.message, /流内错误：ZCode Plan 上下文超出模型窗口/)
    const serialized = JSON.stringify(chunks)
    assert.doesNotMatch(serialized, /project-secret|prompt is too long/)
    assert.equal(mock.calls.filter(call => call.url.endsWith('/api/anthropic/v1/messages')).length, 1)
  } finally {
    await service.dispose()
  }
})

test('偏好：只给支持该档位的模型改默认推理；自动/不支持/异常读取不改原对象', () => {
  const info = { provider: 'zcode-plan', id: 'demo', reasoning: { efforts: [{ id: 'low' }, { id: 'high' }], defaultEffort: 'low' } }
  const preferred = withZcodePlanDefaultReasoning(info, 'high')
  assert.equal(preferred.reasoning.defaultEffort, 'high')
  assert.equal(info.reasoning.defaultEffort, 'low', 'the original model metadata is not mutated')
  assert.equal(withZcodePlanDefaultReasoning(info, 'auto'), info)
  assert.equal(withZcodePlanDefaultReasoning(info, 'max'), info)
  assert.equal(withZcodePlanDefaultReasoning(undefined, 'high'), undefined)
  const raw = { id: 'demo', reasoningLevels: ['low', 'high'], defaultReasoningLevel: 'low' }
  assert.equal(withZcodePlanDefaultReasoning(raw, 'high').defaultReasoningLevel, 'high')
  assert.equal(withZcodePlanDefaultReasoning(raw, 'max'), raw)
})

test('偏好：默认推理进入元数据与 output_config；回答详略只追加提示；显式推理优先', async () => {
  const mock = metadataFetch()
  let preferences = { defaultReasoningEffort: 'high', responseDetail: 'balanced' }
  const service = createZcodePlanProvider({ accounts, readSelection: async () => ['GLM-5.4', 'GLM-5.3-Flash'], readPreferences: async () => preferences, fetchImpl: mock.fetchImpl })
  const sent = () => JSON.parse(mock.calls.at(-1).init.body)
  try {
    const listed = await service.adapter.listModels(ZCODE_PLAN_PROVIDER)
    assert.equal(listed[0].reasoning.efforts.find(effort => effort.id === 'high') !== undefined, true)
    assert.equal(listed[0].reasoning.defaultEffort, 'high')
    assert.equal(listed[1].reasoning.defaultEffort, 'high')
    assert.equal((await service.adapter.resolveModel(ZCODE_PLAN_PROVIDER, 'GLM-5.3-Flash')).reasoning.defaultEffort, 'high')

    await collect(service.adapter, 'GLM-5.3-Flash')
    let body = sent()
    assert.equal(body.model, 'GLM-5.3-Flash')
    assert.deepEqual(body.output_config, { effort: 'high' })
    assert.match(body.system, /回答详略偏好/)
    assert.match(body.system, /先给结论/)
    assert.doesNotMatch(JSON.stringify(body), /verbosity|reasoningSummary|speed|输入预测/)
    assert.equal(mock.calls.every(call => call.url === undefined || !call.url.includes('zcode.z.ai')), true, 'preferences never route through the gift endpoint')

    await collect(service.adapter, 'GLM-5.3-Flash', { reasoningEffort: 'low', system: 'caller instructions' })
    body = sent()
    assert.deepEqual(body.output_config, { effort: 'low' })
    assert.match(body.system, /^caller instructions\n\n回答详略偏好/)

    preferences = { defaultReasoningEffort: 'auto', responseDetail: 'model' }
    const neutral = await service.adapter.listModels(ZCODE_PLAN_PROVIDER)
    assert.equal(neutral[1].reasoning.defaultEffort, 'max', 'auto restores the model’s own default')
    await collect(service.adapter, 'GLM-5.3-Flash')
    body = sent()
    assert.deepEqual(body.output_config, { effort: 'max' })
    assert.equal('system' in body, false, 'model detail preference adds no prompt')

    preferences = { defaultReasoningEffort: 'high', responseDetail: 'concise' }
    await collect(service.adapter, 'GLM-5.4')
    body = sent()
    assert.deepEqual(body.output_config, { effort: 'high' })
    assert.match(body.system, /简洁|避免重复/)

    preferences = { defaultReasoningEffort: 'high', responseDetail: 'detailed' }
    await collect(service.adapter, 'GLM-5.4')
    assert.match(sent().system, /分节或列表/)

    preferences = { defaultReasoningEffort: 'high', responseDetail: 'model', extra: 'must be ignored' }
    assert.equal((await service.adapter.listModels(ZCODE_PLAN_PROVIDER))[0].reasoning.defaultEffort, 'max', 'malformed persisted preferences fall back to auto/model')
    await collect(service.adapter, 'GLM-5.4')
    assert.deepEqual(sent().output_config, { effort: 'max' })
    assert.equal('system' in sent(), false)
  } finally {
    await service.dispose()
  }
})

test('偏好：实际读取异常时回退中性设置，不阻断请求', async () => {
  const mock = metadataFetch()
  const broken = createZcodePlanProvider({ accounts, readSelection: async () => ['GLM-5.3-Flash'], readPreferences: async () => { throw new Error('EACCES /private/preferences') }, fetchImpl: mock.fetchImpl })
  try {
    const info = await broken.adapter.resolveModel(ZCODE_PLAN_PROVIDER, 'GLM-5.3-Flash')
    assert.equal(info.reasoning.defaultEffort, 'max')
    await collect(broken.adapter, 'GLM-5.3-Flash')
    const body = JSON.parse(mock.calls.at(-1).init.body)
    assert.deepEqual(body.output_config, { effort: 'max' })
    assert.equal('system' in body, false)
  } finally {
    await broken.dispose()
  }
})
