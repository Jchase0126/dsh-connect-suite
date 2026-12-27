import test from 'node:test'
import assert from 'node:assert/strict'
import {
  MISSING_TOOL_RESULT_TEXT,
  buildZcodePlanBody,
  classifyZcodePlanHttpError,
  isContextOverflowError,
  normalizeZcodePlanMessages,
  upstreamErrorInfo,
} from '../src/zcode-plan-wire.js'

test('付费通道保留真实 DSH system/tool 角色并转换成配对的 Anthropic 工具轮次', () => {
  const dropped = []
  const messages = [
    { role: 'system', content: [{ type: 'text', text: 'DSH system snapshot' }] },
    { role: 'system', content: [{ type: 'text', text: 'later host update' }] },
    { role: 'user', content: [{ type: 'text', text: 'inspect the workspace' }] },
    {
      role: 'assistant',
      content: [
        { type: 'reasoning', text: 'unsigned private chain of thought' },
        { type: 'text', text: 'I will inspect it.' },
        { type: 'tool-call', id: 'call_a', name: 'ops_glob', arguments: '{"pattern":"*.js"}' },
        { type: 'tool-call', id: 'call_b', name: 'ops_bash', arguments: '{not-json' },
      ],
    },
    { role: 'tool', toolCallId: 'call_a', content: [{ type: 'text', text: 'a.js' }] },
    { role: 'tool', toolCallId: 'call_b', content: [{ type: 'text', text: 'command failed' }], isError: true },
    { role: 'user', content: [{ type: 'text', text: 'continue after both results' }] },
  ]
  const result = normalizeZcodePlanMessages(messages, { onDrop: type => dropped.push(type) })
  assert.equal(result.system, 'DSH system snapshot\n\nlater host update')
  assert.deepEqual(result.messages, [
    { role: 'user', content: [{ type: 'text', text: 'inspect the workspace' }] },
    {
      role: 'assistant',
      content: [
        { type: 'text', text: 'I will inspect it.' },
        { type: 'tool_use', id: 'call_a', name: 'ops_glob', input: { pattern: '*.js' } },
        { type: 'tool_use', id: 'call_b', name: 'ops_bash', input: {} },
      ],
    },
    {
      role: 'user',
      content: [
        { type: 'tool_result', tool_use_id: 'call_a', content: [{ type: 'text', text: 'a.js' }] },
        { type: 'tool_result', tool_use_id: 'call_b', content: [{ type: 'text', text: 'command failed' }], is_error: true },
        { type: 'text', text: 'continue after both results' },
      ],
    },
  ])
  assert.deepEqual(dropped, [])
})

test('历史修复：缺失结果补明确错误，孤立结果与重复调用被移除，提醒始终排在结果后', () => {
  const dropped = []
  const messages = [
    { role: 'user', content: 'remember me' },
    { role: 'user', content: [{ type: 'tool-result', toolCallId: 'orphan', output: 'stale' }] },
    { role: 'assistant', content: [
      { type: 'tool-call', id: 'dup', name: 'read', arguments: '{}' },
      { type: 'tool-call', id: 'dup', name: 'read', arguments: '{}' },
      { type: 'tool-call', id: 'never_answered', name: 'glob', arguments: '{}' },
    ] },
    { role: 'user', content: [{ type: 'text', text: 'reminder' }] },
    { role: 'user', content: [{ type: 'tool-result', toolCallId: 'dup', output: [{ type: 'text', text: 'ok' }] }] },
    { role: 'user', content: [{ type: 'tool-result', toolCallId: 'dup', output: 'duplicate answer' }] },
    { role: 'assistant', content: [{ type: 'tool-call', id: 'last', name: 'read', arguments: '[]' }] },
  ]
  const result = normalizeZcodePlanMessages(messages, { onDrop: type => dropped.push(type) })
  assert.deepEqual([...dropped].sort(), ['tool-call:duplicate-id', 'tool-call:missing-result', 'tool-result:orphan'])
  assert.deepEqual(result.messages.map(message => message.role), ['user', 'assistant', 'user', 'assistant', 'user'])
  assert.deepEqual(result.messages[0].content, [{ type: 'text', text: 'remember me' }])
  assert.equal(result.messages[1].content.length, 2)
  assert.deepEqual(result.messages[2].content, [
    { type: 'tool_result', tool_use_id: 'dup', content: [{ type: 'text', text: 'ok' }] },
    { type: 'tool_result', tool_use_id: 'never_answered', content: [{ type: 'text', text: MISSING_TOOL_RESULT_TEXT }], is_error: true },
    { type: 'text', text: 'reminder' },
  ])
  assert.deepEqual(result.messages[4].content, [
    { type: 'tool_result', tool_use_id: 'last', content: [{ type: 'text', text: MISSING_TOOL_RESULT_TEXT }], is_error: true },
  ])
})

test('付费请求体不包含 Start Plan CLI 身份注入；无输入字段时不发送空 system/messages', () => {
  const body = buildZcodePlanBody({
    model: 'GLM-5.3-Flash',
    maxTokens: 2048,
    reasoningEffort: 'max',
    temperature: 0.2,
    messages: [{ role: 'system', content: 'custom host instructions' }, { role: 'user', content: '你好' }],
    tools: [{ name: 'demo', description: 'demo tool', parameters: { type: 'object', properties: {} } }],
  })
  assert.equal(body.model, 'GLM-5.3-Flash')
  assert.equal(body.max_tokens, 2048)
  assert.equal(body.stream, true)
  assert.equal(body.system, 'custom host instructions')
  assert.deepEqual(body.messages, [{ role: 'user', content: [{ type: 'text', text: '你好' }] }])
  assert.equal(body.tools[0].name, 'demo')
  assert.deepEqual(body.output_config, { effort: 'max' })
  assert.equal(body.temperature, 0.2)
  for (const forbidden of ['system', 'messages', 'metadata', 'user_id']) assert.equal(JSON.stringify(body).includes('You are ZCode'), false, forbidden)
  assert.equal(JSON.stringify(body).includes('赠送'), false)
  const minimal = buildZcodePlanBody({ model: 'GLM-5.3-Flash' })
  assert.equal('system' in minimal, false)
  assert.equal('messages' in minimal, false)
  assert.equal('tools' in minimal, false)
  assert.equal('output_config' in minimal, false)
  assert.equal(minimal.max_tokens, 32768)
})

test('回答详略仅通过 system 提示追加，保留宿主/历史系统文本；跟随模型不更改请求，不用原生参数伪装', () => {
  const options = {
    model: 'GLM-5.3-Flash',
    reasoningEffort: 'high',
    messages: [{ role: 'system', content: 'DSH system snapshot' }, { role: 'user', content: '解释这个错误' }],
  }
  const neutral = buildZcodePlanBody(options, { responseDetail: 'model' })
  assert.equal(neutral.system, 'DSH system snapshot')
  assert.deepEqual(neutral.output_config, { effort: 'high' })
  for (const detail of ['concise', 'balanced', 'detailed']) {
    const body = buildZcodePlanBody(options, { responseDetail: detail })
    assert.match(body.system, /^DSH system snapshot\n\n回答详略偏好：当用户没有明确要求详略或固定格式时/)
    assert.doesNotMatch(body.system, /You are ZCode|Start Plan|Current date/)
    assert.deepEqual({ ...body, system: neutral.system }, neutral)
    assert.equal(JSON.stringify(body).includes('verbosity'), false)
  }
  const caller = buildZcodePlanBody({ ...options, system: 'caller first' }, { responseDetail: 'concise' })
  assert.match(caller.system, /^caller first\n\nDSH system snapshot\n\n回答详略偏好/)
  assert.equal(buildZcodePlanBody({ model: 'GLM-5.3-Flash' }, { responseDetail: 'unknown-future-value' }).system, undefined, 'unknown detail values produce no prompt add-on')
})

test('图片引用按附件字节转换或在缺失/不支持时给出可读占位', () => {
  const attachment = { attachmentId: 'att-123', mediaType: 'image/webp' }
  const messages = [{
    role: 'user',
    content: [
      { type: 'text', text: 'look' },
      { type: 'image', attachment },
      { type: 'image', attachment: { attachmentId: 'missing', mediaType: 'image/png' } },
      { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AQID' } },
    ],
  }]
  const resolved = new Map([['att-123', { data: new Uint8Array([1, 2, 3]), ref: attachment }]])
  const textOnly = normalizeZcodePlanMessages(messages, { supportsImages: false })
  assert.equal(textOnly.messages[0].content.every(block => block.type === 'text'), true)
  const withImages = normalizeZcodePlanMessages(messages, { resolvedImages: resolved })
  assert.deepEqual(withImages.messages[0].content[1], { type: 'image', source: { type: 'base64', media_type: 'image/webp', data: 'AQID' } })
  assert.match(withImages.messages[0].content[2].text, /image omitted: attachment missing/)
  assert.deepEqual(withImages.messages[0].content[3], { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AQID' } })
})

test('错误分类区分上下文溢出 1261/413 与普通 400，解析不暴露任意上游正文', () => {
  assert.deepEqual(upstreamErrorInfo('{"error":{"code":1261,"type":"invalid_request_error","message":"[1261][prompt is too long][trace]"}}'), {
    code: '1261', type: 'invalid_request_error', message: '[1261][prompt is too long][trace]',
  })
  assert.deepEqual(upstreamErrorInfo('<html>secret gateway</html>'), { code: undefined, type: '', message: '' })
  assert.deepEqual(classifyZcodePlanHttpError(400, '{"error":{"code":"1261","message":"prompt is too long"}}'), { code: 'CONTEXT_WINDOW_EXCEEDED', upstreamCode: '1261' })
  assert.deepEqual(classifyZcodePlanHttpError(400, '{"error":{"code":1210,"message":"invalid parameter"}}'), { code: 'INVALID_REQUEST', upstreamCode: '1210' })
  assert.deepEqual(classifyZcodePlanHttpError(400, 'request body <bad> secret'), { code: 'INVALID_REQUEST', upstreamCode: undefined })
  assert.deepEqual(classifyZcodePlanHttpError(413, ''), { code: 'CONTEXT_WINDOW_EXCEEDED', upstreamCode: undefined })
  assert.deepEqual(classifyZcodePlanHttpError(429, ''), { code: 'QUOTA', upstreamCode: undefined })
  assert.deepEqual(classifyZcodePlanHttpError(403, ''), { code: 'AUTH', upstreamCode: undefined })
  assert.deepEqual(classifyZcodePlanHttpError(503, ''), { code: 'PROVIDER_ERROR', upstreamCode: undefined })
  assert.equal(isContextOverflowError({ code: 1261 }), true)
  assert.equal(isContextOverflowError({ code: 'too-long', message: 'prompt is too long' }), true)
  assert.equal(isContextOverflowError({ code: 1200, message: 'unknown tool' }), false)
})
