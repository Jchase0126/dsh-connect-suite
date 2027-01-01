import test from 'node:test'
import assert from 'node:assert/strict'
import { recoverStream, reconnectStatus } from '../vendor/zcode-startplan/lib/reconnect.js'
const options = { model: 'GLM-5.4', messages: [{role:'user', content:'task'}] }
const text = value => ({data:{type:'content_block_start', index:0, content_block:{type:'text',text:value}}})
const stop = {data:{type:'message_stop'}}
const tool = id => ({data:{type:'content_block_start', index:1, content_block:{type:'tool_use',id,name:'write',input:{}}}})
test('progress-only stop checks once, but never resumes confirmation or final summaries', async () => {
  for (const [line, expected] of [['开始执行阶段 3。',2],['直接重跑阶段 3：移动步骤会跳过，然后完成链接重建。',2],['请确认。开始执行阶段 3。',1],['任务已完成。',1]]) {
    let count = 0
    const client = { call: async () => { count++; return { head: [text(line), stop] } } }
    const chunks = await Array.fromAsync(recoverStream(client, { options: { ...options, tools: [{name:'read'}], messages: [...options.messages, {role:'tool',content:[]}] } }))
    assert.equal(count, expected)
    assert.equal(chunks.filter(c => c.type === 'finish').length, 1)
  }
})

test('EOF resumes visible text, preserves history and discards incomplete tools', async () => {
  const calls = []
  const client = {call: async req => { calls.push(req); return {head: calls.length === 1 ? [text('one'),tool('lost')] : [text('two'),tool('ok'),stop]} }}
  const chunks = await Array.fromAsync(recoverStream(client,{options},async ms => {
    assert.equal(ms,3000); assert.equal(reconnectStatus(client, options.model).phase,'waiting')
  }))
  assert.equal(calls.length,2)
  assert.equal(calls[1].options.messages[0], options.messages[0])
  assert.equal(calls[1].options.messages[1].content[0].text,'one')
  assert.equal(options.messages.length,1)
  assert.equal(chunks.filter(c=>c.type==='finish').length,1)
  assert.deepEqual(chunks.filter(c=>c.type==='block-start').map(c=>c.index),[0,1,2])
  assert.ok(!JSON.stringify(chunks).includes('lost'))
  assert.equal(reconnectStatus(client,options.model).phase,'connected')
})
test('bounded timeout retries, no retry on quota, normal stop or cancellation', async () => {
  for (const code of ['TIMEOUT','QUOTA','AUTH','RISK_BLOCKED']) {
    let n=0
    const client={call:async()=>{n++;throw Object.assign(new Error(code),{code})}}
    await assert.rejects(Array.fromAsync(recoverStream(client,{options},async()=>{})),{code})
    assert.equal(n,code==='TIMEOUT'?3:1)
  }
  const controller=new AbortController()
  let calls=0
  const client={call:async()=>{calls++;return {head:[text('a')]}}}
  await assert.rejects(Array.fromAsync(recoverStream(client,{options,signal:controller.signal},async()=>controller.abort())),{name:'AbortError'})
  assert.equal(calls,1)
  assert.equal(reconnectStatus(client,options.model),undefined)
  await Array.fromAsync(recoverStream({call:async()=>({head:[text('ok'),stop]})},{options},()=>assert.fail()))
})
