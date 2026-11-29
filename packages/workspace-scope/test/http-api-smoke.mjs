// Connection Fetch 路由冒烟测试。
//
// 用假 ctx 直接调用真的 registerHttpApi，读的是真 store 文件（groups/templates/
// favorites），但所有策略写入都关在 %TEMP% 下的一次性工作区里，跑完即删。
// 记忆桥（memoryHost）是模块级单例，测试和 lib/http-api.js 共享同一个实例，
// 因此可以打桩覆盖「已成功 / 被拒绝 / 抛错 / 未就绪」四种删除结果。

import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { registerHttpApi } from '../lib/http-api.js'
import { memoryHost } from '../lib/memory/index.js'

const wsPath = mkdtempSync(join(tmpdir(), 'ws-scope-http-'))
const row = { id: 'smoke-ws', path: wsPath, title: 'Smoke Workspace', updatedAt: new Date().toISOString() }

const routes = new Map()
const warnings = []
const ctx = {
  effect: (fn) => { const dispose = fn(); return () => { try { dispose?.() } catch { /* ignore */ } } },
  logger: { info() {}, warn: (message) => warnings.push(String(message)) },
  get(name) {
    if (name === 'connection') {
      return {
        fetch: {
          register: (route) => {
            routes.set(route.path, route)
            return () => routes.delete(route.path)
          },
        },
      }
    }
    if (name === 'workspaceRegistry') return { list: () => [row] }
    if (name === 'llm') {
      return {
        listProviders: () => [{ id: 'deepseek', name: 'DeepSeek' }],
        listModels: async (id) => (id === 'deepseek' ? [{ id: 'deepseek-chat', name: 'DeepSeek Chat' }] : []),
      }
    }
    return undefined
  },
}

const call = async (path, { method = 'GET', body } = {}) => {
  const route = [...routes.values()].find((item) => path.split('?')[0] === item.path)
  assert.ok(route, `没有注册 ${path}`)
  assert.ok(route.methods.includes(method), `${path} 不接受 ${method}`)
  const init = { method }
  if (body !== undefined) {
    init.body = JSON.stringify(body)
    init.headers = { 'content-type': 'application/json' }
  }
  const response = await route.fetch(new Request(`http://local${path}`, init))
  const text = await response.text()
  let json = null
  try { json = JSON.parse(text) } catch { /* 纯文本 */ }
  return { status: response.status, json, text, type: response.headers.get('content-type') ?? '' }
}

const policyFile = () => join(wsPath, '.dsh-scope', 'policy.json')
const restoreBridge = () => {
  if (memoryHost.deleteWorkspaceDb !== undefined) delete memoryHost.deleteWorkspaceDb
}

let pass = 0
const t = async (name, fn) => {
  try {
    await fn()
    pass += 1
    console.log(`  ok  ${name}`)
  } catch (error) {
    console.error(`  FAIL ${name}\n       ${error instanceof Error ? error.message : String(error)}`)
    process.exitCode = 1
  }
}

try {
  restoreBridge()
  registerHttpApi(ctx)

  await t('注册 9 条 Connection Fetch 路由，路径全部位于 /api/ 下', () => {
    assert.equal(routes.size, 9)
    for (const path of routes.keys()) assert.ok(path.startsWith('/api/workspace-scope/'), path)
  })

  await t('每条路由都声明 methods 且 requestBody 为 buffered', () => {
    for (const route of routes.values()) {
      assert.ok(Array.isArray(route.methods) && route.methods.length > 0, route.path)
      assert.equal(new Set(route.methods).size, route.methods.length, route.path)
      assert.equal(route.requestBody, 'buffered', route.path)
    }
  })

  await t('GET /capabilities 返回分组、模板、section 与 JSON 类型', async () => {
    const res = await call('/api/workspace-scope/capabilities')
    assert.equal(res.status, 200)
    assert.equal(res.json?.ok, true)
    assert.match(res.type, /application\/json/)
    assert.ok(res.json.data.groups.length > 0)
    assert.ok(res.json.data.templates.length > 0)
    assert.ok(res.json.data.sectionNames.length > 0)
  })

  await t('GET /models 走 llm 服务拼出 provider/model', async () => {
    const res = await call('/api/workspace-scope/models')
    assert.equal(res.status, 200)
    assert.equal(res.json?.data?.models?.[0]?.value, 'deepseek/deepseek-chat')
  })

  await t('GET /workspaces 列出工作区且未托管时 managed=false', async () => {
    const res = await call('/api/workspace-scope/workspaces')
    assert.equal(res.status, 200)
    assert.equal(res.json.data[0].id, 'smoke-ws')
    assert.equal(res.json.data[0].managed, false)
  })

  await t('GET /templates、GET /group-config、GET /favorites 可用', async () => {
    const templates = await call('/api/workspace-scope/templates')
    assert.equal(templates.status, 200)
    assert.ok(Array.isArray(templates.json.data.templates))
    const groupConfig = await call('/api/workspace-scope/group-config')
    assert.equal(groupConfig.status, 200)
    assert.ok(Array.isArray(groupConfig.json.data.groups))
    const favorites = await call('/api/workspace-scope/favorites')
    assert.equal(favorites.status, 200)
    assert.ok(Array.isArray(favorites.json.data.favorites))
  })

  await t('DELETE /templates 的参数校验：缺 id 400、default 400、未知 404', async () => {
    assert.equal((await call('/api/workspace-scope/templates', { method: 'DELETE' })).status, 400)
    assert.equal((await call('/api/workspace-scope/templates?id=default', { method: 'DELETE' })).status, 400)
    assert.equal((await call('/api/workspace-scope/templates?id=__nope__', { method: 'DELETE' })).status, 404)
  })

  await t('GET /policy 缺 workspace 400、未知工作区 404、未托管返回 draft', async () => {
    const noQuery = await call('/api/workspace-scope/policy')
    assert.equal(noQuery.status, 400)
    assert.match(noQuery.json.error, /workspace/)
    assert.equal((await call('/api/workspace-scope/policy?workspace=__unknown__')).status, 404)
    const draft = await call('/api/workspace-scope/policy?workspace=smoke-ws')
    assert.equal(draft.status, 200)
    assert.equal(draft.json.data.policy, null)
    assert.ok(draft.json.data.draft)
    assert.ok(String(draft.json.data.policyPath).startsWith(wsPath))
  })

  await t('PUT /policy 落盘到工作区 .dsh-scope/policy.json 并可读回', async () => {
    const res = await call('/api/workspace-scope/policy?workspace=smoke-ws', {
      method: 'PUT',
      body: {
        policy: {
          enabled: true,
          template: 'custom',
          groups: { file: true, shell: true },
          tools: { allow: ['read'], deny: ['web_search'] },
          memory: { enabled: true, project: 'smoke', reviewMode: 'manual' },
        },
      },
    })
    assert.equal(res.status, 200)
    assert.equal(res.json.ok, true)
    assert.ok(existsSync(policyFile()))
    const read = await call('/api/workspace-scope/policy?workspace=smoke-ws')
    assert.equal(read.json.data.workspace.managed, true)
    assert.deepEqual(read.json.data.policy.tools.deny, ['web_search'])
    assert.equal(read.json.data.policy.memory.reviewMode, 'manual')
    assert.equal(read.json.data.policy.memory.judge, false)
    assert.equal(typeof read.json.data.revision, 'string')
  })

  await t('PUT /policy 陈旧 revision 返回 409、非对象 policy 返回 400', async () => {
    const stale = await call('/api/workspace-scope/policy?workspace=smoke-ws', {
      method: 'PUT',
      body: { revision: 'stale-rev', policy: { enabled: true } },
    })
    assert.equal(stale.status, 409)
    const bad = await call('/api/workspace-scope/policy?workspace=smoke-ws', {
      method: 'PUT',
      body: { policy: 'not-an-object' },
    })
    assert.equal(bad.status, 400)
  })

  await t('GET /preview 反映托管状态、工具可见性与 section 列表', async () => {
    const res = await call('/api/workspace-scope/preview?workspace=smoke-ws')
    assert.equal(res.status, 200)
    assert.equal(res.json.data.managed, true)
    assert.ok(res.json.data.tools.some((tool) => tool.name === 'read'))
    assert.equal(res.json.data.tools.find((tool) => tool.name === 'web_search').enabled, false)
    assert.ok(res.json.data.sections.length > 0)
  })

  await t('POST /apply-template 应用模板并处理未知模板与缺参', async () => {
    const templates = await call('/api/workspace-scope/templates')
    const templateId = templates.json.data.templates[0].id
    const applied = await call('/api/workspace-scope/apply-template', { method: 'POST', body: { workspace: 'smoke-ws', templateId } })
    assert.equal(applied.status, 200)
    assert.equal(applied.json.data.policy.template, templateId)
    assert.equal((await call('/api/workspace-scope/apply-template', { method: 'POST', body: { workspace: 'smoke-ws', templateId: '__nope__' } })).status, 404)
    assert.equal((await call('/api/workspace-scope/apply-template', { method: 'POST', body: { templateId } })).status, 400)
  })

  await t('DELETE /policy 删除策略文件且再次删除幂等', async () => {
    const first = await call('/api/workspace-scope/policy?workspace=smoke-ws', { method: 'DELETE' })
    assert.equal(first.status, 200)
    assert.equal(first.json.data.memoryDeleted, false)
    assert.equal(existsSync(policyFile()), false)
    const again = await call('/api/workspace-scope/policy?workspace=smoke-ws', { method: 'DELETE' })
    assert.equal(again.status, 200)
    assert.deepEqual(again.json.data.removed, [])
  })

  await t('记忆桥未就绪时 deleteMemory=1 返回 409 且策略保留', async () => {
    await call('/api/workspace-scope/policy?workspace=smoke-ws', { method: 'PUT', body: { policy: { enabled: true } } })
    const res = await call('/api/workspace-scope/policy?workspace=smoke-ws&deleteMemory=1', { method: 'DELETE' })
    assert.equal(res.status, 409)
    assert.match(res.json.error, /记忆插件未就绪/)
    assert.ok(existsSync(policyFile()))
  })

  await t('记忆桥成功删除：传的是工作区路径，返回 memoryDeleted=true', async () => {
    const seen = []
    memoryHost.deleteWorkspaceDb = async (workspace) => { seen.push(workspace); return { ok: true, removed: ['memory.db'] } }
    const res = await call('/api/workspace-scope/policy?workspace=smoke-ws&deleteMemory=1', { method: 'DELETE' })
    assert.equal(res.status, 200)
    assert.equal(res.json.data.memoryDeleted, true)
    assert.deepEqual(seen, [wsPath])
    assert.equal(existsSync(policyFile()), false)
  })

  await t('记忆未启用被拒：409 带中文二次确认文案，策略不删', async () => {
    await call('/api/workspace-scope/policy?workspace=smoke-ws', { method: 'PUT', body: { policy: { enabled: true } } })
    memoryHost.deleteWorkspaceDb = async () => ({ ok: false, status: 403, error: 'memory is not enabled for this workspace' })
    const res = await call('/api/workspace-scope/policy?workspace=smoke-ws&deleteMemory=1', { method: 'DELETE' })
    assert.equal(res.status, 409)
    assert.match(res.json.error, /记忆功能已关闭/)
    assert.match(res.json.error, /启用记忆并保存/)
    assert.match(res.json.error, /二次确认/)
    assert.equal(res.json.error.includes('memory is not enabled'), false)
    assert.ok(existsSync(policyFile()), '策略不应被删除')
  })

  await t('未注册工作区被拒：409 带中文定位失败文案', async () => {
    memoryHost.deleteWorkspaceDb = async () => ({ ok: false, status: 403, error: 'workspace is not registered' })
    const res = await call('/api/workspace-scope/policy?workspace=smoke-ws&deleteMemory=1', { method: 'DELETE' })
    assert.equal(res.status, 409)
    assert.match(res.json.error, /未注册到 DSH/)
    assert.ok(existsSync(policyFile()))
  })

  await t('记忆桥抛错：409 且带回原始信息，策略保留', async () => {
    memoryHost.deleteWorkspaceDb = async () => { throw new Error('EBUSY: 文件被占用') }
    const res = await call('/api/workspace-scope/policy?workspace=smoke-ws&deleteMemory=1', { method: 'DELETE' })
    assert.equal(res.status, 409)
    assert.match(res.json.error, /EBUSY/)
    assert.ok(existsSync(policyFile()))
  })

  await t('全程没有路由处理器写过警告日志', () => {
    assert.deepEqual(warnings, [])
  })
} finally {
  restoreBridge()
  rmSync(wsPath, { recursive: true, force: true })
}

if (process.exitCode !== 1) console.log(`通过 ${pass} 项`)
