# 变更记录

本文件从 0.4.0 起开始记录；更早的历史见 git log。版本号对应仓库快照，0.4.1 起同步发布到 npm。

## 0.4.4 — 2026-12-17

兼容 DSH 0.3.0（0.3.0-rc.2 / rc.3）的修复：策略提示、设置页工具列表与分组名单跟上新宿主。

### 修复

- **策略提示误报**：`isRegisteredTool()` 改用 DSH 0.3.0 在策略执行前解析好的 `execution.definition` 判断工具是否已注册（保留旧宿主 `definitions()` / `ctx.tools.get` / `execution.schema` 的回退）。被工作区策略禁用的已注册工具不再被误报为「未知工具：没有在当前 DSH 注册」，而是正确提示「在当前工作区未启用（工作区隔离）」。拦截行为本身不变。
- **设置页工具列表 /「未分组」缺工具**：DSH 0.3.0 移除了 `ctx.tools.schemas()`，内置工具也移进了各 agent preset 的 scope。`capabilities` 的实时工具描述改为汇总「全局层 + 各 preset scope（`agentPresets.acquireScope`）+ 在线 Agent scope」的 `getAll()`，旧宿主保留 `schemas()` 分支；同时以实时注册表优先于 assembly 缓存，避免工具描述过期或已卸载工具残留（幽灵条目）。
- **静态分组与中文说明跟上 0.3.0**：`bash` 归入「命令」；`apply_patch`、`enter_worktree`、`exit_worktree`、`document_render` / `document_convert` / `document_recalculate` 归入「文件操作」；`cordis_inspect`、`plugin_market` 归入「系统」；`list_subagent_models`、`session_send_message` 归入「Agent 能力 / 子代理与团队」。移除 0.3.0 已不存在的旧名 `working_directory`、`create_worktree`、`cordis_inspect_list`、`cordis_inspect_query`、`spawn_teammate`，并补齐对应中文工具说明；`TEAM_TOOLS` 同步去掉 `spawn_teammate`，`FILE_TOOLS` 纳入 `apply_patch`。
- **Computer Use 权限别名**：`cua_run_code` 程序内调用的 `cua` 是内部绑定工具名。现在 `cua` 与 `cua_run_code` 在 `allow` / `deny` / 分组 / 收藏判定上互为别名——放行其中一个即同时放行另一个；设置页勾选 `cua_run_code` 后，程序内的 `cua` 调用不再被工作区守卫拒绝。
- **策略文件自修改守卫缺口**：原守卫只检查 `write` / `edit` 的 `file_path` 与 `pwsh` 命令；本轮加入文件组/命令组的 `apply_patch`（路径在补丁文本里）和 `bash` 都能绕过。现在把策略文件——工作区 `.dsh-scope/policy.json`、`$DSH_HOME/workspace-scope/workspaces/<hash>.json` 回退副本及它们的 `.bak`——作为受保护资源：`write` / `edit` / `apply_patch`（解析 `*** Add File` / `*** Update File` / `*** Delete File` / `*** Move to` 文件头）/ `str_replace_editor`（非 `view`）命中即拦截；`pwsh` 与 `bash` 命令按同一规则检查（含路径被拆开写的命令与回退路径）。

### 变更

- `engines.dsh` 最低要求提升为 `>=0.3.0-rc.3`（与本次验证的 DSH 版本一致）；仓库 README 与 npm 版 README 的「DSH 版本支持」一栏同步。
- 策略测试新增 `cua` / `cua_run_code` 权限别名回归用例，以及策略文件保护（`apply_patch` 路径解析、受保护路径、`bash`/`pwsh` 命令文本）用例（`scripts/test-policy.mjs`，共 35 项）。

## 0.4.3 — 2026-11-29

设置页 HTTP 接口迁移到 DSH Connection Fetch；删库链路重做，并补上接口级自动化测试。

### 变更

- **接口迁移**：`lib/http-api.js` 从 `ctx.webServer` 前缀路由改为 `ctx.connection.fetch.register` 的精确 Fetch 路由，9 条接口全部挂在 `/api/workspace-scope/` 下。鉴权交给载体（Host/Origin 同源围栏 + 只允许已认证 owner Peer），插件侧不再自写 `Origin` 校验，也不再手写 HTTP 响应。
- Fetch 路由只支持精确匹配，因此工作区与模板 id 改走 query 参数：`/policy?workspace=`、`/preview?workspace=`、`/templates?id=`、`/apply-template`（body 带 `workspace`）。`client.js` 全部调用点同步调整。
- **删除记忆库改走同进程调用**：原实现用服务端 `fetch` 请求 `/meow-memory/workspace-db`，在记忆路由加上鉴权闸后必然 401；改为调用内嵌记忆暴露的模块级 `memoryHost.deleteWorkspaceDb`（不写 `ctx`，避免 Cordis 的 `cannot set property … without provide`）。
- **删库二次确认**：`DELETE /policy?deleteMemory=1` 保持 fail-closed（先删库、失败则策略不删并返回 409），被拒时给出可操作的中文文案；记忆开关关闭时，这条拒绝即为不可恢复删库的二次确认。设置页删除弹窗在记忆未启用时前置说明这一点。
- **内嵌记忆的路由加鉴权闸**：从上游 `dsh-meow-memory` 移植 `auth-gate`（`packages/dsh-meow-scope/src/auth-gate.ts`），`/meow-memory/*` 不再对未认证请求开放。
- `engines.dsh` 声明为 `>=0.2.2-rc.5`（npm 上 `latest` 当前即此版本）。

### 新增

- `packages/workspace-scope/test/http-api-smoke.mjs`：19 项进程内接口冒烟测试，覆盖 9 条路由的注册、读接口、策略增删改查、模板应用、错误分支，以及删除记忆库的四种结果（未就绪 / 成功 / 被拒 / 抛错）；已并入根 `npm test`。
- `packages/dsh-meow-scope/test-auth-gate.mjs`：鉴权闸回归测试，并入记忆侧 `npm test`。

### 文档

- `docs/ui-api.md` 重写传输层与接口表；`docs/architecture.md` 同步「设置页 ↔ Host 契约」；两份 README 说明接口需要已认证宿主会话，而非旧文案里的「无 token」。

## 0.4.2 — 2026-11-28

文档与发行说明更新，无功能变更。

### 变更

- 重写仓库 `README.md`：三条安装路径（插件页一键 / CLI / 手动）、项目介绍、四步向导、数据与隐私、常见问题、术语表、已知限制与贡献入口；新增 22 张界面截图（`docs/images/`）。
- 新增贡献文档：`CONTRIBUTING.md` / `CONTRIBUTING.en.md`、`SECURITY.md`、`CODE_OF_CONDUCT.md`、`docs/architecture.md`、PR 模板与 issue 表单。
- npm 版 README 同步重写：去掉图片与折叠块、链接改为绝对地址，并说明「插件页安装」与「CLI 只装依赖不启用」的差别。
- `THIRD_PARTY_NOTICES.md`：删去「MIT 要求原样复现权利人声明」的括注（版权行本身仍逐字保留）。
- CI：根 `package.json` 统一脚本入口，新增「生成物与源码一致」检查；依赖安装改回官方源。

## 0.4.1 — 2026-11-21

首个 npm 发布版本。

### 变更

- 发布到 npm：`@sqeqceqacv/dsh-workspace-scope`（scoped 公开包，`publishConfig.access = public`）。
- 包内自带 `README.md`、`LICENSE-UPSTREAM`（上游 Phant0Meow 的 MIT 原文）与 `THIRD_PARTY_LICENSES/`。
- 通知文件改用包内相对路径（`lib/memory/…`、`THIRD_PARTY_LICENSES/…`），修正原先指向不存在文件的路径。
- 包元数据补齐 `author` / `repository` / `homepage` / `bugs` / `keywords`，并移除无法运行的 `test:global-rules` 脚本。

### 修复

- 会话日志引导统一为「需用户明确同意」：`memory_project` 尾部提示与 `memory_search` 两处 hint 不再主动给出 `~/.dsh/sessions` 路径。
- judge 判定示例去掉内部技术栈（「DSH 开发 / pwsh ACL 报错」→「后端服务开发 / 构建脚本报错」）。
- `/rule ai on`：删除不可达的「已临时解锁」假分支（真正的解锁在命令 handler 中，会调用 `arm()`）。
- Node 版本声明统一为 `>=22.15.0`（内嵌记忆使用 `zlib.zstdDecompressSync`）。
- `cordis.patch.yml` 与 `lib/index.js` 去掉内部里程碑措辞（`P0 Host probe` / `P1 Host core`）。

## 0.4.0 — 2026-11-15

首个公开源码快照。

### 新增

- 工作区级工具裁剪：能力组 / 单工具 allow-deny / 收藏组叠加；未托管工作区完全 no-op。
- 组管理：列出、删除、恢复与**永久删除**能力组；删除后组内工具进入未分组。
- 运行时工具发现：外部插件工具按名字前缀生成 `runtime:<prefix>` 组，默认关闭，不硬编码第三方工具名。
- 全局 RULE 并入本插件（原独立的 `dsh-global-rules` bundle），规则文件仍是 `~/.dsh/global-rules.md`。
- Agent Teams 感知：`team:policy` / `team:identity` 只在启用 Agent 组或团队工具时注入；未托管工作区默认不注入。
- 内嵌记忆库：每工作区一个 SQLite，含主题门（judge）、quarantine 暂存区、SOUL、dream 整理。
- 第三方许可合规：随产物附 4 份 MIT 许可原文（`THIRD_PARTY_LICENSES/`），重写 NOTICE 三段式归属。

### 变更

- 工具可见性改由**每次装配时重算**（`system-prompt/assemble` + 装配后过滤），不再安装 agent 级粘性 deny 列表，避免新启用工具在旧会话里显示为未知。
- SOUL 作为数据注入：加边界标记、剥控制字符、限制长度；策略段不再拼接工作区绝对路径。
- 移除首轮语言引导与开发期诊断写入；`promptLang` 仅支持 `zh` / `en`，其他值静默回退 `zh`。
- 移除 `user` 记忆层与 persona，身份统一走工作区 SOUL；移除 `pt-br` 语言包。
- `archived` 语义明确为「归档（软删除，可恢复）」，不再是「删除」。
- domain=tooling 的描述改为中性的「不参与内容主题匹配」，去掉 bypass 类措辞。

### 修复

- 工具定义过滤：宿主在 waterfall 之后才追加 `tools`，改为在装配结果上再过滤一次。
- 团队上下文：pre-step 与 `refreshContext` 两条路径都会剥离，避免仅装配层过滤被还原。
- 区分「未知工具」与「被策略禁用的工具」，报错文案分开。
- 装配与守卫失败一律 fail-open，并写日志，不因单次异常改变工具集。
- 测试夹具不再使用作者本机路径。

### 文档

- README 重写：截图、架构图、快速开始、数据与隐私、FAQ、术语表；开发者内容移入 `docs/development.md`。
