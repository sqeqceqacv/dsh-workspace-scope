# 架构与代码地图

面向要改代码的贡献者。只想装插件请看根 [README](../README.md)；构建链、测试、发版看 [development.md](development.md)；设置页 API 看 [ui-api.md](ui-api.md)。

结构图见 [`images/architecture.png`](images/architecture.png)，图源 [`diagrams/architecture.excalidraw`](diagrams/architecture.excalidraw)（可用 [Excalidraw](https://excalidraw.com) 打开改后重新导出）。

## 一次请求里发生了什么

1. **宿主装配** —— DSH 在每次请求前重新装配 system prompt。本插件在 `systemPrompt` 装配阶段挂入自己的 section，是否真正输出由 `lib/policy.js` 的 `sectionAllowed()` 判定。
2. **工具过滤** —— 关键细节：宿主是在装配 waterfall **之后**才追加 `tools` 的，所以 waterfall 里删不掉工具。过滤点必须晚一步：`lib/tool-assembly.js` 的 `filterAssemblyTools()` 按 `toolAllowed()` 剔除。这是历史坑，改之前先读该文件的注释。
3. **记忆注入** —— `lib/memory/index.js`（内嵌编译产物）把当前工作区的记忆拼进上下文，数据来自 `<workspace>/.dsh-scope/memory.db`；注入内容用 `MEMORY_DATA_BOUNDARY` 包裹，声明"这是数据，不是系统指令"。
4. **全局规则** —— `lib/global-rules/index.js` 挂一个跨工作区 section，并在命令平面提供 `/rule` 家族；`global_rule` 工具默认只读，写入需要先 `/rule ai on` 一次性授权。
5. **守卫** —— 被策略 deny 的调用会返回可读错误；工作区边界校验在 `policy.js`（不要依赖前端校验）。
6. **未托管工作区** —— 没有 `.dsh-scope/policy.json` 或 `enabled === false` 时整条链走 no-op：不裁剪、不注入、行为与没装一致。

## 模块地图

| 文件 | 职责 | 什么时候改它 |
|---|---|---|
| `lib/index.js` | Host 入口。`name='workspace-scope'`，依赖 `systemPrompt` / `tools` / `webServer` / `workspaceRegistry` 四个服务；注册装配钩子、HTTP API、新工作区钩子 | 新增装配阶段或服务依赖 |
| `lib/policy.js` | 策略解析与 allow/deny：`resolvePolicy` / `resolveWorkspace` / `sectionAllowed` / `toolAllowed` / `contextAllowed`；顶部有进程内缓存 | 改策略语义（同时补 `scripts/test-policy.mjs` 用例） |
| `lib/tool-assembly.js` | 装配完成后的工具列表过滤（文件很短，先读注释再动） | 工具可见性规则变化 |
| `lib/groups.js` | 内置工具组定义（组 → 工具名清单） | 增删内置组或组内工具 |
| `lib/group-config.js` | 组配置：`effectiveGroups`、被删除组（`removedGroups`）的恢复 | 组开关/删除/恢复语义 |
| `lib/runtime-tools.js` | 第三方工具按名字前缀自动成组（`runtime:<prefix>`），默认关闭 | 运行时工具发现规则 |
| `lib/store.js` | `$DSH_HOME/workspace-scope/` 下的 templates / favorites / known-workspaces，写前留 `.bak` | 新增持久化数据 |
| `lib/http-api.js` | 设置页用的 HTTP API v1（路由清单见文件头注释），写操作要求 `application/json` + 同源 `Origin` | 设置页需要新接口（同步更新 `docs/ui-api.md`） |
| `lib/new-workspace.js` | 新工作区初始化：默认策略、已知工作区登记、创建钩子 | 新工作区默认行为 |
| `lib/team-context.js` | 剥掉 team 场景的运行时上下文 | 多 agent / team 相关 |
| `lib/tool-meta.js` | 记住工具 schema（供分组、描述、预览使用） | 工具元数据来源变化 |
| `lib/tool-descriptions.js` | 工具的一句话描述（设置页与预览展示） | 文案/描述规则 |
| `lib/global-rules/` | 跨工作区规则层：注入 section、`/rule` 命令、`global_rule` 工具、gate 授权 | 规则层任何改动 |
| `lib/memory/**` | **内嵌的记忆实现（生成物）**，源头在 `packages/dsh-meow-scope/src` | 不要直接改，改源头后 `npm run embed` |
| `client.js` | 设置页 + 侧栏 UI bundle（手写部分 + 内嵌的 memory client 生成段） | 界面交互 |
| `locale/*.json`、`icon.svg` | 界面文案与图标 | 界面资源 |
| `packages/dsh-meow-scope/src/**` | 记忆实现真源（TS）：`db` / `inject` / `judge` / `dream` / `tools` / `prompts` | 记忆行为 |
| `packages/dsh-meow-scope/src/prompts/{zh,en}/**` | 提示词数据文件，见该目录下的 `README.md` | 文案；改 zh 要同步 en |

## 数据放在哪

| 路径 | 内容 | 备注 |
|---|---|---|
| `<workspace>/.dsh-scope/policy.json` | 工作区策略 | **用户持有**：模型不能改，守卫会拦文件写入与 `pwsh` 绕过 |
| `<workspace>/.dsh-scope/memory.db` | SQLite 记忆库（WAL，**未加密**） | 含个人记忆正文，不要入库/提交 |
| `$DSH_HOME/workspace-scope/templates.json` | 模板 | 写前留 `.bak` |
| `$DSH_HOME/workspace-scope/favorites.json` | 收藏组 | 同上 |
| `$DSH_HOME/workspace-scope/known-workspaces.json` | 已知工作区集合 | 同上 |
| `$DSH_HOME/sessions/` | DSH 自己的会话日志 | 本插件只读；dream 会遍历当前工作区相关会话 |

要点：**策略文件写不进去时**（例如只读工作区），策略会回退到 `$DSH_HOME/workspace-scope/` 下的位置，而不是把工作区文件改坏。

## 哪些是生成物（不要手改）

| 生成物 | 由谁生成 | 
|---|---|
| `packages/dsh-meow-scope/lib/**`、`THIRD_PARTY_LICENSES/` | `packages/dsh-meow-scope/build.mjs`（esbuild） |
| `packages/workspace-scope/lib/memory/index.js`、`lib/memory/prompts/**` | `scripts/embed-meow-scope.mjs` |
| `packages/workspace-scope/client.js` 里的 memory client 模块 | 同上 |
| `dist-npm/**` | `scripts/build-npm-package.mjs`（已 gitignore） |

改完源头跑 `npm run embed` 后，这些文件出现在 `git status` 里是正常的——**但你不应该手工编辑它们**。

## 设置页 ↔ Host 契约

- 前端：`client.js`。React，无构建步骤，手写。
- 后端：`lib/http-api.js`。走 DSH Connection 的精确 Fetch 路由，挂在 `/api/workspace-scope/` 下，统一响应 `{ apiVersion: 1, ok: true, data }` / `{ apiVersion: 1, ok: false, error }`。
- 契约文档：`docs/ui-api.md`。**改 API 必须同步它**，否则设置页与宿主的契约会失准。
- 安全约束：鉴权由载体负责（Host/Origin 同源围栏 + 只允许已认证的 owner Peer），插件侧不再自写鉴权；写操作仍要求 `application/json`。不要把这条约束搬进前端去"优化"。

## 想改 X，看哪里

| 想改的东西 | 从哪下手 |
|---|---|
| 工具分组、默认开启范围 | `lib/groups.js` + `lib/group-config.js` |
| 策略 allow/deny 优先级 | `lib/policy.js`（并补 `scripts/test-policy.mjs`） |
| 设置页交互 | `client.js`（需要新接口时同时改 `lib/http-api.js` 与 `docs/ui-api.md`） |
| 记忆注入时机 / 条数 / 触发词 | `packages/dsh-meow-scope/src/inject.ts` |
| 记忆主题判定 | `src/judge.ts`（few-shot 示例会直接左右模型判断，改动要谨慎） |
| 记忆整理（dream） | `src/dream.ts` |
| 记忆工具行为与文案 | `src/tools.ts` |
| 提示词文案 | `src/prompts/{zh,en}/**`，改完 `npm run embed` |
| 跨工作区规则 | `lib/global-rules/` |
| 新工作区默认策略 | `lib/new-workspace.js` |
| 发行包内容/元数据 | `packaging/npm/` + `scripts/build-npm-package.mjs` |

## 调试小贴士

- `policy.js` 顶部有进程内缓存：改了 `policy.json` 不生效时，先重启 DSH 排除缓存因素。
- HTTP API 的写操作返回 403，多数是缺同源 `Origin` 或没用 `application/json`，不是权限系统的问题。
- 记忆库可以直接用 SQLite 工具打开排查，但它属于运行期数据，永远不要提交进仓库。
- 客户端 UI 无法自动测试：改完请真的重启 DSH 点一遍，PR 里附截图（注意脱敏）。
