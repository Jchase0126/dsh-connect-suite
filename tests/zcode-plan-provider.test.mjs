import test from 'node:test'
import assert from 'node:assert/strict'
import { chooseZcodeApiKey, chooseCodingPlanProject, createZcodePlanProvider, ZCODE_PLAN_PROVIDER } from '../src/zcode-plan-provider.js'

const credential = {
  login_channel: 'bigmodel',
  bigmodel_access_token: 'login-secret',
  zcode_jwt: 'gift-secret-must-not-be-used',
}
const accounts = [{ id: 'acc-1', nickname: 'paid-account', enabled: true, credential }]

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

function metadataFetch({ messagesStatus = 200, messages = () => sseResponse() } = {}) {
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
      if (messagesStatus !== 200) return new Response('upstream details mentioning project-secret', { status: messagesStatus })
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
    assert.equal(messages.init.headers['user-agent'], 'ZCode/4.2.1')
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
  const service = createZcodePlanProvider({ accounts: [zai], readSelection: async () => selection, fetchImpl: mock.fetchImpl })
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
  const service = createZcodePlanProvider({ accounts, readSelection: async () => ['GLM-5.4'], fetchImpl: mock.fetchImpl })
  try {
    const chunks = await collect(service.adapter)
    const serialized = JSON.stringify(chunks)
    assert.match(serialized, /"kind":"error"/)
    assert.match(serialized, /模型通道暂时不可用/)
    assert.doesNotMatch(serialized, /project-secret|upstream details|login-secret/)
  } finally {
    await service.dispose()
  }
})

test('ZCode Plan 凭据错误时所有候选都失败，返回 AUTH 而非冒充成功', async () => {
  const mock = metadataFetch({ messagesStatus: 401 })
  const service = createZcodePlanProvider({ accounts, readSelection: async () => ['GLM-5.4'], fetchImpl: mock.fetchImpl })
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
