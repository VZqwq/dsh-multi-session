import test from 'node:test'
import assert from 'node:assert/strict'
import { apply, buildCreateSessionTool, ALLOWED_TOOLS, ORIGIN_NOTE, TITLE_PREFIX, TOOL_NAME } from './index.js'

function makeHarness({ workspace, cwd, composedPreset } = {}) {
  const registered = []
  const guards = []
  const listeners = []
  const creates = []
  const renames = []
  const prompts = []
  const order = []
  const ctx = {
    on(event, fn) {
      listeners.push({ event, fn })
      return () => {}
    },
    tools: {
      register(tool) {
        registered.push(tool)
        return () => {}
      },
      guard(fn) {
        guards.push(fn)
        return () => {}
      },
    },
    get(service) {
      if (service === 'workspaceRegistry') {
        return workspace === undefined ? undefined : { list: () => [workspace] }
      }
      if (service === 'workingDirectory') {
        return cwd === undefined ? undefined : { get: () => cwd }
      }
      if (service === 'agentPresets') {
        return { composedPreset: () => composedPreset }
      }
      return undefined
    },
    sessionController: {
      async create(request) {
        creates.push(request)
        order.push('create')
        return { sessionId: 'new-session-1' }
      },
      async rename(request) {
        renames.push(request)
        order.push('rename')
        return { title: request.title, seq: 0 }
      },
      async prompt(request, signal) {
        prompts.push({ request, signal })
        order.push('prompt')
        return { accepted: true }
      },
    },
  }
  return { ctx, registered, guards, listeners, creates, renames, prompts, order }
}

test('apply registers create_session and the read-only guard', () => {
  const { ctx, registered, guards, listeners } = makeHarness()
  apply(ctx)
  assert.equal(registered.length, 1)
  assert.equal(registered[0].name, TOOL_NAME)
  assert.deepEqual(Object.keys(registered[0].parameters.properties), ['title', 'message'])
  assert.deepEqual(registered[0].parameters.required, ['title', 'message'])
  assert.equal(guards.length, 1)
  assert.equal(listeners.length, 1)
  assert.equal(listeners[0].event, 'agent/created')
  for (const name of ALLOWED_TOOLS) assert.equal(guards[0]({ name }), undefined)
  assert.match(guards[0]({ name: 'write' }), /not available in 派单模式/)
  assert.match(guards[0]({ name: 'bash' }), /not available in 派单模式/)
  assert.match(guards[0]({ name: 'subagent' }), /not available in 派单模式/)
})

test('create_session rejects empty titles, empty messages and missing agents', async () => {
  const { ctx, registered } = makeHarness()
  apply(ctx)
  const tool = registered[0]
  const exec = { agent: { id: 'caller-1', session: { header: { cwd: 'D:/work' } } }, signal: new AbortController().signal }
  await assert.rejects(() => tool.execute({ title: '任务', message: '   ' }, exec), /message must be a non-empty string/)
  await assert.rejects(() => tool.execute({ title: '  ', message: 'do it' }, exec), /title must be a non-empty string/)
  await assert.rejects(() => tool.execute({ message: 'do it' }, exec), /title must be a non-empty string/)
  await assert.rejects(() => tool.execute({ title: '任务', message: 'do it' }, { signal: exec.signal }), /requires a calling agent/)
})

test('create_session uses the caller workspace and default preset', async () => {
  const workspace = { id: 'ws-1', sessionIds: ['caller-1'] }
  const { ctx, registered, creates, renames, prompts, order } = makeHarness({ workspace, cwd: 'D:/ignored' })
  apply(ctx)
  const tool = registered[0]
  const signal = new AbortController().signal
  const result = await tool.execute({ title: '修改组织描述文件', message: '修复 ACR 的登录 bug' }, {
    agent: { id: 'caller-1', session: { header: { cwd: 'D:/work' } } },
    signal,
  })
  assert.deepEqual(result, { session_id: 'new-session-1' })
  assert.deepEqual(creates, [{ workspaceId: 'ws-1' }])
  assert.equal('agentPreset' in creates[0], false)
  assert.deepEqual(renames, [{ sessionId: 'new-session-1', title: `${TITLE_PREFIX}修改组织描述文件` }])
  assert.deepEqual(order, ['create', 'rename', 'prompt'])
  assert.equal(prompts.length, 1)
  assert.equal(prompts[0].signal, signal)
  assert.equal(prompts[0].request.sessionId, 'new-session-1')
  assert.equal(prompts[0].request.mode, 'queue')
  assert.equal(typeof prompts[0].request.requestId, 'string')
  assert.equal(prompts[0].request.content.length, 1)
  assert.equal(prompts[0].request.content[0].text, `${ORIGIN_NOTE}修复 ACR 的登录 bug`)
})

test('create_session falls back to the current directory without a workspace', async () => {
  const { ctx, registered, creates } = makeHarness({ cwd: 'D:/project-a' })
  apply(ctx)
  const tool = registered[0]
  await tool.execute({ title: '新增导出功能', message: '新增导出功能' }, {
    agent: { id: 'caller-2', session: { header: { cwd: 'D:/fallback' } } },
    signal: new AbortController().signal,
  })
  assert.deepEqual(creates, [{ cwd: 'D:/project-a' }])
})

test('create_session falls back to the session header directory', async () => {
  const { ctx, registered, creates } = makeHarness()
  apply(ctx)
  const tool = registered[0]
  await tool.execute({ title: '查日志', message: '查一下日志' }, {
    agent: { id: 'caller-3', session: { header: { cwd: 'D:/header-cwd' } } },
    signal: new AbortController().signal,
  })
  assert.deepEqual(creates, [{ cwd: 'D:/header-cwd' }])
})

test('agent/created restricts inherited tools only for multi-session agents', () => {
  const applied = []
  const { ctx, listeners } = makeHarness({ composedPreset: 'multi-session' })
  apply(ctx)
  const restrictCalls = []
  const makeAgent = () => ({
    ctx: { tools: { restrict: filter => { restrictCalls.push(filter); return () => {} } } },
    session: { header: { agentPreset: 'multi-session' } },
  })
  listeners[0].fn({ agent: makeAgent() })
  assert.deepEqual(restrictCalls, [{ allow: ALLOWED_TOOLS }])

  const other = makeHarness({ composedPreset: 'standard' })
  apply(other.ctx)
  other.listeners[0].fn({ agent: makeAgent() })
  assert.equal(restrictCalls.length, 1)
})

test('create_session does not double the title prefix', async () => {
  const { ctx, registered, renames } = makeHarness()
  apply(ctx)
  const tool = registered[0]
  await tool.execute({ title: '[被派单]修改组织描述文件', message: '改一下描述' }, {
    agent: { id: 'caller-4', session: { header: { cwd: 'D:/work' } } },
    signal: new AbortController().signal,
  })
  assert.deepEqual(renames, [{ sessionId: 'new-session-1', title: '[被派单]修改组织描述文件' }])
})

test('buildCreateSessionTool exposes title and message parameters', () => {
  const { ctx } = makeHarness()
  const tool = buildCreateSessionTool(ctx)
  assert.deepEqual(tool.parameters.required, ['title', 'message'])
  assert.equal(tool.parameters.additionalProperties, false)
  assert.equal(tool.parameters.properties.title.type, 'string')
  assert.equal(tool.parameters.properties.message.type, 'string')
  assert.deepEqual(tool.output.render({}, { session_id: 's1' }), [{ type: 'text', text: '{"session_id":"s1"}' }])
})
