/**
 * Multi-session mode preset plugin for DeepSeek Harness.
 * Provides the create_session tool and a read-only tool allowlist guard.
 */
import { randomUUID } from 'node:crypto'

export const name = 'multi-session'
export const inject = ['tools', 'sessionController']

export const TOOL_NAME = 'create_session'
export const ALLOWED_TOOLS = Object.freeze(['read', 'glob', 'grep', TOOL_NAME])
export const ORIGIN_NOTE = '[派单模式] 本会话由派单模式的主会话自动创建，请直接处理下面分配给你的任务：\n\n'
export const TITLE_PREFIX = '[被派单]'

function findWorkspace(registry, sessionId) {
  if (!registry || typeof registry.list !== 'function') return undefined
  for (const workspace of registry.list()) {
    if (workspace && Array.isArray(workspace.sessionIds) && workspace.sessionIds.includes(sessionId)) {
      return workspace
    }
  }
  return undefined
}

function currentDirectory(ctx, caller) {
  const workingDirectory = typeof ctx.get === 'function' ? ctx.get('workingDirectory') : undefined
  if (workingDirectory && typeof workingDirectory.get === 'function') {
    try {
      const cwd = workingDirectory.get(caller.session)
      if (typeof cwd === 'string' && cwd.length > 0) return cwd
    } catch {
      // 回退到会话头里的初始目录
    }
  }
  const cwd = caller.session && caller.session.header ? caller.session.header.cwd : undefined
  return typeof cwd === 'string' && cwd.length > 0 ? cwd : undefined
}

function codedError(message, code) {
  const error = new Error(message)
  error.code = code
  return error
}

export function buildCreateSessionTool(ctx) {
  return {
    name: TOOL_NAME,
    description: 'Create a new independent conversation with the default new-session settings (default mode, default permission, same workspace), name it [被派单] + title, and send one message to it as its first user message. The new conversation is told that dispatch mode created it. Call once for each independent project.',
    host: 'independent',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        title: {
          type: 'string',
          description: 'Short task title for the new conversation, such as 修改组织描述文件. Do not add the [被派单] prefix; the tool adds it automatically.',
        },
        message: {
          type: 'string',
          description: 'Self-contained task message for the new conversation: goal, relevant project or paths, background, and acceptance criteria. The new conversation cannot see this conversation, so include everything it needs.',
        },
      },
      required: ['title', 'message'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          session_id: { type: 'string' },
        },
        required: ['session_id'],
      },
      render(_args, value) {
        return [{ type: 'text', text: JSON.stringify(value) }]
      },
    },
    presentCall(args) {
      const message = args && typeof args === 'object' && typeof args.message === 'string' ? args.message : ''
      return {
        card: 'generic',
        kind: 'other',
        title: 'Create session',
        content: [{ type: 'text', text: message }],
      }
    },
    async execute(args, exec) {
      const rawTitle = args && typeof args === 'object' ? args.title : undefined
      const message = args && typeof args === 'object' ? args.message : undefined
      if (typeof rawTitle !== 'string' || rawTitle.trim().length === 0) {
        throw codedError('invalid arguments: title must be a non-empty string', 'INVALID_ARGS')
      }
      if (typeof message !== 'string' || message.trim().length === 0) {
        throw codedError('invalid arguments: message must be a non-empty string', 'INVALID_ARGS')
      }
      const caller = exec.agent
      if (caller === undefined) {
        throw codedError('create_session requires a calling agent', 'TOOL_CONTEXT_UNAVAILABLE')
      }
      const registry = typeof ctx.get === 'function' ? ctx.get('workspaceRegistry') : undefined
      const workspace = findWorkspace(registry, caller.id)
      let location
      if (workspace !== undefined) {
        location = { workspaceId: workspace.id }
      } else {
        const cwd = currentDirectory(ctx, caller)
        location = cwd === undefined ? {} : { cwd }
      }
      const created = await ctx.sessionController.create(location)
      const trimmedTitle = rawTitle.trim()
      const finalTitle = trimmedTitle.startsWith(TITLE_PREFIX) ? trimmedTitle : `${TITLE_PREFIX}${trimmedTitle}`
      await ctx.sessionController.rename({ sessionId: created.sessionId, title: finalTitle })
      await ctx.sessionController.prompt({
        sessionId: created.sessionId,
        requestId: randomUUID(),
        mode: 'queue',
        content: [{ type: 'text', text: `${ORIGIN_NOTE}${message}` }],
      }, exec.signal)
      return { session_id: created.sessionId }
    },
  }
}

function isMultiSessionAgent(ctx, agent) {
  const presets = typeof ctx.get === 'function' ? ctx.get('agentPresets') : undefined
  if (presets && typeof presets.composedPreset === 'function') {
    try {
      const id = presets.composedPreset(agent.ctx)
      if (id !== undefined) return id === 'multi-session'
    } catch {
      // 回退到会话头记录
    }
  }
  return agent.session && agent.session.header && agent.session.header.agentPreset === 'multi-session'
}

export function apply(ctx) {
  ctx.tools.register(buildCreateSessionTool(ctx))
  // 对派单模式的会话屏蔽从 Host 继承来的工具，只保留预设自己挂载的四个工具
  ctx.on('agent/created', ({ agent }) => {
    if (!isMultiSessionAgent(ctx, agent)) return
    try {
      agent.ctx.tools.restrict({ allow: ALLOWED_TOOLS })
    } catch (error) {
      if (ctx.logger && typeof ctx.logger.warn === 'function') {
        ctx.logger.warn(`multi-session: unable to restrict inherited tools: ${String(error && error.message ? error.message : error)}`)
      }
    }
  })
  ctx.tools.guard((exec) => {
    if (ALLOWED_TOOLS.includes(exec.name)) return undefined
    return `tool "${exec.name}" is not available in 派单模式; only read, glob, grep, and create_session are allowed`
  })
}
