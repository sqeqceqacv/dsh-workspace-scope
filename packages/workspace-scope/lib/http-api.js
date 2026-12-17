// HTTP API for the workspace-scope UI.
//
// Transport: DSH Connection exact Fetch routes (`ctx.connection.fetch`), served
// under /api by the framework. That carrier applies the Host/Origin fence and
// requires an authenticated owner Peer, so this file carries no authentication
// code of its own. Fetch routes are exact-match only, so workspace and template
// ids travel as query parameters instead of path segments.
//
//   GET    /api/workspace-scope/models
//   GET    /api/workspace-scope/capabilities
//   GET    /api/workspace-scope/group-config           PUT 同路径
//   GET    /api/workspace-scope/workspaces
//   GET    /api/workspace-scope/templates              PUT / DELETE ?id=
//   GET    /api/workspace-scope/favorites              PUT 同路径
//   GET    /api/workspace-scope/policy?workspace=      PUT / DELETE [?deleteMemory=1]
//   GET    /api/workspace-scope/preview?workspace=
//   POST   /api/workspace-scope/apply-template         body { workspace, templateId }
//
// DELETE /policy?deleteMemory=1 先删记忆库再删策略：记忆未启用或删库失败时返回
// 409 且策略保留（fail-closed）。「记忆未启用」的拒绝文案就是删库的二次确认。
//
// Responses are JSON: { apiVersion: 1, ok: true, data } or
// { apiVersion: 1, ok: false, error }. Authentication failures are produced by
// the carrier as plain-text 401/403, not JSON.


import { allKnownToolNames, groupStateSummary } from './groups.js'
import { effectiveGroups, loadGroupConfig, saveGroupConfig } from './group-config.js'
import { runtimeToolDescriptions } from './tool-meta.js'
import { setRuntimeToolNames } from './runtime-tools.js'
import { TOOL_DESCRIPTIONS } from './tool-descriptions.js'
import { memoryHost } from './memory/index.js'

/** 记忆侧只在自己的守卫里拒绝，返回的是英文原因码。这里翻成可操作的中文：
 *  「记忆功能已关闭」这一条同时承担删库的二次确认——用户必须先启用记忆再回来删，
 *  避免把不可恢复的删库做成一步误点。 */
const MEMORY_DB_REFUSALS = [
  [/memory is not enabled/i, '本工作区记忆功能已关闭，无法删除记忆库。如确需删除，请先在设置页选择启用记忆并保存，再回来删除策略（此步骤兼作二次确认）。'],
  [/not registered/i, '该工作区未注册到 DSH，无法定位记忆库。'],
  [/workspace required/i, '缺少工作区路径。'],
]

function memoryDbRefusalText(raw) {
  const text = typeof raw === 'string' ? raw.trim() : ''
  if (text === '') return '记忆库删除失败。'
  for (const [pattern, friendly] of MEMORY_DB_REFUSALS) {
    if (pattern.test(text)) return friendly
  }
  return text
}

async function deleteWorkspaceMemoryDb(ctx, workspace) {
  // /meow-memory/* 已加鉴权闸（#57）：宿主侧的服务端 fetch 不带浏览器 cookie，
  // 走 HTTP 只会得到 401。因此改走内嵌记忆暴露的模块级同进程函数
  // （两者共享同一个 bundle 实例；不能写 ctx，Cordis 会拒绝未 provide 的属性）。
  const deleter = memoryHost.deleteWorkspaceDb
  if (typeof deleter !== 'function') {
    return { ok: false, error: '记忆插件未就绪（缺少同进程删除接口）' }
  }
  try {
    const result = await deleter(workspace.path)
    if (!result || result.ok !== true) {
      return { ok: false, error: memoryDbRefusalText(result && result.error) }
    }
    return { ok: true, removed: Array.isArray(result.removed) ? result.removed : [] }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}


/** Runtime MCP tools are normal tools with a `mcp__<server>__<tool>` name.
 *  Keep them out of the ungrouped bucket and present them as dynamic groups. */
function collectMcpServers(toolDescriptions) {
  const servers = new Map()
  for (const [name, description] of Object.entries(toolDescriptions)) {
    const match = /^mcp__(.+?)__(.+)$/.exec(name)
    if (!match) continue
    const [, server, tool] = match
    if (!servers.has(server)) servers.set(server, [])
    servers.get(server).push({ name, label: tool, description })
  }
  return [...servers.entries()]
    .map(([id, tools]) => ({
      id,
      name: id,
      tools: tools.sort((a, b) => a.name.localeCompare(b.name)),
    }))
    .sort((a, b) => a.name.localeCompare(b.name))
}

/** Capabilities can be opened before the first system-prompt assembly.
 *  Merge the live tool registry so dynamic MCP tools are visible immediately.
 *  DSH 0.3.0 removed ctx.tools.schemas() and keeps most built-in tools in the
 *  per-Agent-preset scopes: the unscoped getAll() sees only the global layer,
 *  so union the preset scopes (agentPresets.acquireScope) and live Agents.
 *  The live registry wins over the assembly cache: removed tools must not
 *  linger and a changed description must show up without waiting for a step. */
async function liveToolDescriptions(ctx) {
  const live = {}
  const add = (definition) => {
    if (typeof definition?.name !== 'string') return
    live[definition.name] = typeof definition.description === 'string' ? definition.description : ''
  }
  try {
    const service = ctx.get?.('tools') ?? ctx.tools
    if (typeof service?.getAll === 'function') {
      // The global layer: profile-level plugins (this bundle, third-party tools).
      for (const definition of service.getAll()) add(definition)
      // 0.3.0: built-in tools live in per-preset scopes.
      const presets = ctx.get?.('agentPresets') ?? ctx.agentPresets
      if (presets && typeof presets.list === 'function' && typeof presets.acquireScope === 'function') {
        let rows = []
        try { rows = await presets.list() } catch { rows = [] }
        for (const preset of Array.isArray(rows) ? rows : []) {
          let lease
          try {
            lease = await presets.acquireScope(preset.id)
            for (const definition of service.getAll(lease.key)) add(definition)
          } catch { /* broken preset, or a host without scoped tool views */ }
          finally {
            try {
              if (lease && typeof lease[Symbol.asyncDispose] === 'function') await lease[Symbol.asyncDispose]()
            } catch { /* best-effort lease release */ }
          }
        }
      }
      // Tools an AgentToolRegistry added for a live Agent (e.g. web, document).
      const agents = ctx.get?.('agents') ?? ctx.agents
      if (agents && typeof agents.list === 'function') {
        let list = []
        try { list = agents.list() } catch { list = [] }
        for (const agent of Array.isArray(list) ? list : []) {
          try {
            for (const definition of service.getAll(agent)) add(definition)
          } catch { /* this agent's scope is unavailable */ }
        }
      }
    }
    const schemas = typeof service?.schemas === 'function' ? service.schemas() : []
    for (const schema of schemas) {
      if (typeof schema?.name === 'string' && typeof schema.description === 'string') {
        live[schema.name] = schema.description
      }
    }
  } catch { /* registry may be unavailable during startup */ }
  // Live data first; the assembly cache is only a fallback for hosts whose
  // registry could not be read at all.
  const merged = Object.keys(live).length > 0 ? live : { ...runtimeToolDescriptions() }
  setRuntimeToolNames(Object.keys(merged))
  return merged
}
import {
  BASE_SECTIONS,
  deletePolicyForWorkspace,
  fallbackPolicyPath,
  policyPathFor,
  policyText,
  resolvePolicy,
  revisionOf,
  savePolicyForWorkspace,
  sectionAllowed,
  toolAllowed,
} from './policy.js'
import {
  applyTemplate,
  fullOpenPolicy,
  loadFavorites,
  loadTemplates,
  policyFromTemplate,
  saveFavorites,
  saveTemplates,
} from './store.js'

const API_VERSION = 1
const BASE = '/api/workspace-scope'
const MAX_BODY = 1024 * 1024

const SPECIAL_SECTIONS = [
  'global-rules',
  'meow-memory:guide',
  'team:policy',
  'ui:deliverable-file-references',
  'harness:source',
  'app:web-surface',
  'tool:jobs',
  'tool:goal',
]


function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
}

function ok(data) {
  return jsonResponse({ apiVersion: API_VERSION, ok: true, data })
}

function fail(status, error) {
  return jsonResponse({ apiVersion: API_VERSION, ok: false, error }, status)
}

async function readJson(request) {
  const type = request.headers.get('content-type') ?? ''
  if (!type.toLowerCase().includes('application/json')) {
    throw new Error('content-type must be application/json')
  }
  const text = await request.text()
  if (text.length > MAX_BODY) throw new Error('request body too large')
  if (text.length === 0) return undefined
  return JSON.parse(text)
}


function strings(value) {
  return Array.isArray(value) ? value.filter((item) => typeof item === 'string') : []
}

function normalizeMemory(input) {
  const memory = input && typeof input === 'object' && !Array.isArray(input) ? input : {}
  const inject = memory.inject && typeof memory.inject === 'object' ? memory.inject : {}
  const tools = memory.tools && typeof memory.tools === 'object' ? memory.tools : {}
  const auto = memory.auto && typeof memory.auto === 'object' ? memory.auto : {}
  const dream = memory.dream && typeof memory.dream === 'object' ? memory.dream : {}
  const reviewMode = ['auto', 'off', 'manual'].includes(memory.reviewMode)
    ? memory.reviewMode
    : (memory.judge === false ? 'off' : 'auto')
  const number = (value, fallback, min = 0, max = 1_000_000) => {
    const n = typeof value === 'number' ? value : Number(value)
    return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : fallback
  }
  const parseSuppress = (value) => {
    if (Array.isArray(value)) {
      return value.filter((item) => item && typeof item === 'object'
        && typeof item.start === 'string' && typeof item.end === 'string')
        .map((item) => ({ start: item.start, end: item.end }))
    }
    if (typeof value === 'string') {
      const out = []
      for (const part of value.split(/[,，]/)) {
        const m = /^(\d{1,2}:\d{2})-(\d{1,2}:\d{2})$/.exec(part.trim())
        if (m) out.push({ start: m[1], end: m[2] })
      }
      return out
    }
    return []
  }
  return {
    enabled: memory.enabled === true,
    project: typeof memory.project === 'string' ? memory.project : '',
    theme: typeof memory.theme === 'string' ? memory.theme : '',
    judgeModel: typeof memory.judgeModel === 'string' ? memory.judgeModel : '',
    judge: reviewMode === 'auto',
    reviewMode,
    hitTopK: number(memory.hitTopK, 6, 1, 20),
    hitEveryN: number(memory.hitEveryN, 2, 1, 20),
    titleMax: number(memory.titleMax, 40, 10, 200),
    reflectTurns: number(memory.reflectTurns, 20, 1, 50),
    delegateModel: typeof memory.delegateModel === 'string' ? memory.delegateModel : '',
    inject: {
      snapshot: inject.snapshot !== false,
      hits: inject.hits !== false,
      reinject: inject.reinject !== false,
    },
    tools: {
      read: tools.read !== false,
      write: tools.write !== false,
    },
    auto: {
      reflect: auto.reflect !== false,
      dream: auto.dream === true,
      theme: auto.theme !== false,
    },
    dream: {
      idleMinutes: number(dream.idleMinutes, 180, 1, 10080),
      suppressWindows: parseSuppress(dream.suppressWindows),
      suppressLeadMinutes: number(dream.suppressLeadMinutes, 15, 0, 1440),
      checkMinutes: number(dream.checkMinutes, 15, 1, 1440),
      timeZone: typeof dream.timeZone === 'string' && dream.timeZone.trim() ? dream.timeZone.trim() : 'Asia/Shanghai',
      rulesReviewDays: number(dream.rulesReviewDays, 2, 0, 365),
    },
    soulAiWritable: memory.soulAiWritable === true,
  }
}

function normalizePolicy(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('policy must be an object')
  }
  const groups = {}
  if (input.groups && typeof input.groups === 'object' && !Array.isArray(input.groups)) {
    for (const [key, value] of Object.entries(input.groups)) {
      if (value === true) groups[key] = true
    }
  }
  const persona = typeof input.identity?.persona === 'string' ? input.identity.persona : ''
  const soul = typeof input.identity?.soul === 'string' ? input.identity.soul : ''
  return {
    version: 1,
    enabled: input.enabled !== false,
    template: typeof input.template === 'string' ? input.template : 'default',
    groups,
    favorites: input.favorites === true,
    tools: { allow: strings(input.tools?.allow), deny: strings(input.tools?.deny) },
    sections: { allow: strings(input.sections?.allow), deny: strings(input.sections?.deny) },
    rules: {
      global: input.rules?.global !== false,
    },
    identity: { persona, soulEnabled: input.identity?.soulEnabled === true, soul },
    memory: normalizeMemory(input.memory),
  }
}

function workspacesOf(ctx) {
  return ctx.get('workspaceRegistry')?.list?.() ?? []
}

function findWorkspace(ctx, key) {
  let decoded = key
  try { decoded = decodeURIComponent(key) } catch { /* keep raw */ }
  const rows = workspacesOf(ctx)
  return rows.find((row) => row.id === decoded)
    ?? rows.find((row) => row.path === decoded)
    ?? rows.find((row) => row.path.toLowerCase() === decoded.toLowerCase())
}

function workspaceSummary(ctx, workspace) {
  const info = resolvePolicy(ctx, workspace.path)
  return {
    id: workspace.id,
    path: workspace.path,
    title: workspace.title,
    managed: info.managed,
    enabled: info.policy?.enabled ?? false,
    template: info.policy?.template ?? null,
    groups: groupStateSummary(info.policy?.groups ?? {}, effectiveGroups()),
    policyPath: info.policyPath ?? null,
    fallback: info.policyPath === fallbackPolicyPath(workspace),
    revision: revisionOf(info.policyPath),
    updatedAt: workspace.updatedAt,
  }
}

function allSectionNames() {
  const names = new Set(BASE_SECTIONS)
  for (const name of SPECIAL_SECTIONS) names.add(name)
  for (const name of allKnownToolNames()) names.add(`tool:${name}`)
  return [...names].sort()
}

function preview(ctx, workspace) {
  const info = resolvePolicy(ctx, workspace.path)
  if (!info.managed) {
    return {
      managed: false,
      policy: null,
      tools: [...allKnownToolNames()].sort().map((name) => ({ name, enabled: true })),
      sections: allSectionNames().map((name) => ({ name, enabled: true })),
    }
  }
  return {
    managed: true,
    policy: info.policy,
    policyText: policyText(info.policy, workspace),
    tools: [...allKnownToolNames()].sort().map((name) => ({
      name,
      enabled: toolAllowed(info.policy, name),
    })),
    sections: allSectionNames().map((name) => ({
      name,
      enabled: sectionAllowed(info.policy, name),
    })),
  }
}

/** Resolve `?workspace=` to a registry row. */
function workspaceFrom(ctx, url) {
  const key = url.searchParams.get('workspace')
  if (!key) return { status: 400, error: 'workspace query parameter is required' }
  const workspace = findWorkspace(ctx, key)
  return workspace ? { workspace } : { status: 404, error: 'workspace not found' }
}

async function modelsRoute(ctx) {
  const llm = (typeof ctx.get === 'function' ? ctx.get('llm') : undefined) ?? ctx.llm
  if (!llm || typeof llm.listProviders !== 'function' || typeof llm.listModels !== 'function') {
    return ok({ models: [] })
  }
  let providers = []
  try {
    providers = llm.listProviders()
  } catch {
    return ok({ models: [] })
  }
  const models = []
  for (const provider of providers) {
    try {
      const listed = await llm.listModels(provider.id)
      for (const model of listed ?? []) {
        models.push({
          provider: provider.id,
          providerName: provider.name,
          id: model.id,
          name: model.name || model.id,
          description: model.description || '',
          value: `${provider.id}/${model.id}`,
        })
      }
    } catch {
      /* one provider discovery failure must not hide the rest */
    }
  }
  return ok({ models })
}

async function capabilitiesRoute(ctx) {
  const runtime = await liveToolDescriptions(ctx)
  const groups = effectiveGroups()
  const groupedNames = new Set()
  for (const group of groups) {
    for (const tool of group.tools ?? []) groupedNames.add(tool)
    for (const sub of group.subgroups ?? []) for (const tool of sub.tools ?? []) groupedNames.add(tool)
  }
  const toolDescriptions = { ...runtime, ...TOOL_DESCRIPTIONS }
  const mcp = collectMcpServers(toolDescriptions)
  const mcpNames = new Set(mcp.flatMap((server) => server.tools.map((tool) => tool.name)))
  const ungroupedNames = new Set(
    Object.keys(runtime).filter((toolName) => !groupedNames.has(toolName) && !mcpNames.has(toolName)),
  )
  const ungrouped = [...ungroupedNames]
    .filter((toolName) => !groupedNames.has(toolName))
    .sort()
    .map((toolName) => ({ name: toolName, description: toolDescriptions[toolName] ?? '' }))
  return ok({
    groups,
    groupConfig: loadGroupConfig(),
    toolDescriptions,
    ungrouped,
    mcp,
    favorites: loadFavorites(),
    templates: loadTemplates(),
    sectionNames: allSectionNames(),
  })
}

async function groupConfigRoute(ctx, request) {
  if (request.method === 'GET') return ok({ config: loadGroupConfig(), groups: effectiveGroups() })
  if (request.method !== 'PUT') return fail(405, 'method not allowed')
  const body = await readJson(request)
  const config = saveGroupConfig(body?.config ?? body)
  return ok({ config, groups: effectiveGroups() })
}

function workspacesRoute(ctx) {
  return ok(workspacesOf(ctx).map((workspace) => workspaceSummary(ctx, workspace)))
}

async function templatesRoute(ctx, request, url) {
  if (request.method === 'GET') return ok({ templates: loadTemplates() })
  if (request.method === 'PUT') {
    const body = await readJson(request)
    if (!Array.isArray(body?.templates)) return fail(400, 'templates must be an array')
    return ok({ templates: saveTemplates(body.templates) })
  }
  if (request.method === 'DELETE') {
    const id = url.searchParams.get('id')
    if (!id) return fail(400, 'id query parameter is required')
    if (id === 'default') return fail(400, 'default template cannot be deleted')
    const templates = loadTemplates()
    if (!templates.some((template) => template.id === id)) return fail(404, 'template not found')
    const next = templates.filter((template) => template.id !== id)
    return ok({ deleted: id, templates: saveTemplates(next) })
  }
  return fail(405, 'method not allowed')
}

async function favoritesRoute(ctx, request) {
  if (request.method === 'GET') return ok({ favorites: loadFavorites() })
  if (request.method !== 'PUT') return fail(405, 'method not allowed')
  const body = await readJson(request)
  if (!Array.isArray(body?.favorites)) return fail(400, 'favorites must be an array')
  return ok({ favorites: saveFavorites(body.favorites) })
}

async function policyRoute(ctx, request, url) {
  const found = workspaceFrom(ctx, url)
  if (found.error) return fail(found.status, found.error)
  const workspace = found.workspace

  if (request.method === 'GET') {
    const info = resolvePolicy(ctx, workspace.path)
    return ok({
      workspace: workspaceSummary(ctx, workspace),
      policy: info.policy,
      draft: info.managed ? null : fullOpenPolicy(),
      policyPath: info.policyPath,
      fallback: info.policyPath === fallbackPolicyPath(workspace),
      revision: revisionOf(info.policyPath),
    })
  }

  if (request.method === 'PUT') {
    const body = await readJson(request)
    const current = resolvePolicy(ctx, workspace.path)
    const currentRevision = revisionOf(current.policyPath)
    if (body?.revision && currentRevision && body.revision !== currentRevision) {
      return fail(409, 'policy changed since it was read')
    }
    let policy
    try {
      policy = normalizePolicy(body?.policy)
    } catch (error) {
      return fail(400, error instanceof Error ? error.message : String(error))
    }
    const saved = savePolicyForWorkspace(workspace, policy)
    return ok({ saved })
  }

  if (request.method === 'DELETE') {
    const deleteMemory = url.searchParams.get('deleteMemory') === '1'
    let memoryDeleted = false
    if (deleteMemory) {
      const result = await deleteWorkspaceMemoryDb(ctx, workspace)
      if (!result.ok) return fail(409, `策略未删除。${result.error}`)
      memoryDeleted = true
    }
    const removed = deletePolicyForWorkspace(workspace)
    return ok({ removed, memoryDeleted })
  }

  return fail(405, 'method not allowed')
}

function previewRoute(ctx, request, url) {
  const found = workspaceFrom(ctx, url)
  if (found.error) return fail(found.status, found.error)
  return ok(preview(ctx, found.workspace))
}

async function applyTemplateRoute(ctx, request) {
  const body = await readJson(request)
  const key = typeof body?.workspace === 'string' ? body.workspace : ''
  if (key === '') return fail(400, 'workspace is required')
  const workspace = findWorkspace(ctx, key)
  if (!workspace) return fail(404, 'workspace not found')
  const templates = loadTemplates()
  const template = templates.find((item) => item.id === body?.templateId)
  if (!template) return fail(404, 'template not found')
  const current = resolvePolicy(ctx, workspace.path)
  const base = current.policy ?? policyFromTemplate(templates.find((t) => t.id === 'default'))
  const applied = applyTemplate(base, template)
  const saved = savePolicyForWorkspace(workspace, applied)
  return ok({ saved, policy: applied })
}

const ROUTES = [
  { path: `${BASE}/models`, methods: ['GET'], handle: (ctx) => modelsRoute(ctx) },
  { path: `${BASE}/capabilities`, methods: ['GET'], handle: (ctx) => capabilitiesRoute(ctx) },
  { path: `${BASE}/group-config`, methods: ['GET', 'PUT'], handle: groupConfigRoute },
  { path: `${BASE}/workspaces`, methods: ['GET'], handle: (ctx) => workspacesRoute(ctx) },
  { path: `${BASE}/templates`, methods: ['GET', 'PUT', 'DELETE'], handle: templatesRoute },
  { path: `${BASE}/favorites`, methods: ['GET', 'PUT'], handle: favoritesRoute },
  { path: `${BASE}/policy`, methods: ['GET', 'PUT', 'DELETE'], handle: policyRoute },
  { path: `${BASE}/preview`, methods: ['GET'], handle: previewRoute },
  { path: `${BASE}/apply-template`, methods: ['POST'], handle: applyTemplateRoute },
]

export function registerHttpApi(ctx) {
  const disposers = []
  let timer = 0
  let registered = false

  // connection 服务可能晚于本插件就绪（fiber 并发启动），与内嵌记忆的
  // webServer 路由同款处理：立即尝试，未就绪每 1s 重试，最多 20 次。
  ctx.effect(() => () => {
    if (timer) clearTimeout(timer)
    for (const dispose of disposers) {
      try { dispose() } catch { /* ignore */ }
    }
  })

  const tryRegister = (attempt) => {
    if (registered) return
    const connection = (typeof ctx.get === 'function' ? ctx.get('connection') : undefined) ?? ctx.connection
    const registry = connection && connection.fetch
    if (!registry || typeof registry.register !== 'function') {
      if (attempt < 20) {
        timer = setTimeout(() => tryRegister(attempt + 1), 1000)
        if (timer && typeof timer.unref === 'function') timer.unref()
        return
      }
      try {
        ctx.logger.warn('[workspace-scope] connection.fetch 20s 内未就绪；HTTP API 未注册（需要带 Web UI 的 profile）')
      } catch { /* ignore */ }
      return
    }
    for (const route of ROUTES) {
      try {
        disposers.push(registry.register({
          path: route.path,
          methods: route.methods,
          requestBody: 'buffered',
          fetch: async (request) => {
            try {
              const url = new URL(request.url)
              return await route.handle(ctx, request, url)
            } catch (error) {
              try {
                ctx.logger.warn(`[workspace-scope] ${route.path} 失败: ${error instanceof Error ? error.message : String(error)}`)
              } catch { /* ignore */ }
              return fail(500, 'internal error')
            }
          },
        }))
      } catch (error) {
        try {
          ctx.logger.warn(`[workspace-scope] 注册 ${route.path} 失败: ${error instanceof Error ? error.message : String(error)}`)
        } catch { /* ignore */ }
      }
    }
    registered = true
  }

  tryRegister(0)
}
