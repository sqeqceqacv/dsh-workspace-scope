# dsh-workspace-scope

> 给 DeepSeek Harness（DSH）做的工作区级策略插件，附带一个完全本地的工作区内跨会话记忆库。

| 项目 | 说明 |
| --- | --- |
| npm 包 | `@sqeqceqacv/dsh-workspace-scope` |
| 当前版本 | `0.4.4` |
| 运行环境 | Node.js ≥ 22.15.0 |
| DSH 版本支持 | `>= 0.3.0-rc.3`（由包内 `engines.dsh` 声明，低于此版本无法安装） |
| 平台 | 目前仅提供 Windows 端（Linux 支持进行中） |
| 许可 | MIT License |
| 仓库 | <https://github.com/sqeqceqacv/dsh-workspace-scope> |

---

## 一、项目简介

DSH 默认把已注册的工具定义全部塞进每次请求，工具装得越多，模型留给正经任务的上下文就越少，尤其对于本地模型，上下文更是严重紧缺；此外 AI 在 A 项目可能需要一部分工具、在 B 项目却只需要另一部分工具，工具定义的全量注入会导致 AI 在功能类似的工具中难以做出正确选择。本插件把控制粒度从全局下沉到工作区：每个工作区由自己持有的 `policy.json` 决定 AI 能看到什么、能用什么、能记住什么、以及拥有什么样的 SOUL；没有策略文件的工作区完全不介入，行为和没装插件一致。

本项目为**非官方社区插件**，由个人开发者独立维护，与 DeepSeek 及其关联公司无隶属、合作或背书关系；DSH 及相关商标归其权利人所有，本项目仅在描述兼容性时使用这些名称。仓库采用 MIT License。

---

## 二、一些说明

1. 本项目记忆及 SOUL 部分源于喵记忆 fork（<https://github.com/Phant0Meow/dsh-meow-memory>），在此向所有上游贡献者表示感谢（详见 `NOTICE`、`THIRD_PARTY_NOTICES.md`、`packages/dsh-meow-scope/LICENSE`）。
2. 本项目基于 vibe coding，但所有项目文件均经过审查（不包括源于上游 fork 的文件）。
3. 本项目由个人开发者开发，精力有限，回 issue、维护等可能不及时，万望理解。
4. 本项目暂时仅支持 Windows Desktop 端， WEB 端及 Linux 端支持已纳入开发计划，欢迎各位开发者参与贡献。

---

## 三、快速开始

### 前置条件

- 已安装 DeepSeek Harness Desktop（自带运行时，无需为本插件单独安装 Node）
- 手动安装或源码安装时需要本机可用 `pnpm` 与 Node.js ≥ 22.15.0
- `~/.dsh/profiles/desktop/` 可写

### 方式一：从 npm 安装（推荐）

**① 在插件页一键安装（推荐）：**

打开 DSH 侧栏的 **插件（Plugins）→ Add plugin**，粘贴下面的包名并安装，装完点 **启用 / Enable now**：

```
@sqeqceqacv/dsh-workspace-scope
```

这一步会一次性完成「下载依赖 + 写入 `dsh.profile.bundles` + 启用」，随后**完全退出并重启 DSH** 即可。

**② CLI 安装（无界面或脚本化场景）：**

```bash
dsh plugin --profile desktop add @sqeqceqacv/dsh-workspace-scope
```

> ⚠️ **注意**：`dsh plugin` 只是把参数转发给 profile 目录里的 pnpm，**只装依赖、不会自动启用**。执行后仍需到插件页把该 bundle 打开（或手动加进 `dsh.profile.bundles`），再完全重启 DSH。

**③ 手动安装（插件页不可用时）：**

编辑 `~/.dsh/profiles/desktop/package.json`，**在保留已有内容的前提下**加两项（注释仅为说明，复制时请删除）：

```jsonc
{
  "dependencies": {
    // ...保留原有依赖...
    "@sqeqceqacv/dsh-workspace-scope": "^0.4.4"
  },
  "dsh": {
    "profile": {
      "bundles": [
        // ...保留原有 bundle...
        "@sqeqceqacv/dsh-workspace-scope"
      ]
    }
  }
}
```

然后在 `~/.dsh/profiles/desktop` 执行 `pnpm install`，最后**完全退出并重启 DSH**。设置里出现「工作区扩展」即安装成功。

### 方式二：源码安装

```bash
git clone https://github.com/sqeqceqacv/dsh-workspace-scope.git
```

把 profile 的 `dependencies` 与 `dsh.profile.bundles` 中的包名改成：

```jsonc
"@local/dsh-workspace-scope": "link:<仓库路径>/packages/workspace-scope"
```

执行 `pnpm install` 后重启 DSH。

### 首次使用

只有存在 `.dsh-scope/policy.json` 的工作区才会被托管，未托管工作区不进行任何修改，保持全开。

安装完成后，对于安装本插件之前已存在的工作区，可在本插件设置页选定对应工作区，完成设置后**保存一次策略**即可纳入管理。

**设置页**及安装本插件后**每次新建工作区时**提供四步向导：

<details>
<summary>展开查看新建工作区向导（4 步）</summary>

**步骤 1 / 4 · 选择模板** —— 模板只切换能力组和单工具，规则 / SOUL / 记忆保持默认：

> **注**：可在本插件设置页自定义模板内容。

![向导步骤 1：选择模板](docs/images/01-wizard-template.png)

**步骤 2 / 4 · 调整能力** —— 按需开启能力组，每个工具下方有说明，也可以单独调整：

> **注**：能力组默认以工具定义名称形式注册，可在本插件设置页进一步调整。

![向导步骤 2：调整能力](docs/images/02-wizard-capabilities.png)

**步骤 3 / 4 · 规则与 SOUL** —— 全局 RULE 开关、记忆审核模式、judge 模型与记忆主题：

![向导步骤 3：规则与 SOUL](docs/images/03-wizard-rules-soul.png)

**步骤 4 / 4 · 确认并保存** —— 确认后写入该工作区的 `policy.json`；当前已打开的会话仍受旧策略影响，新会话按新策略装配：

![向导步骤 4：确认并保存](docs/images/04-wizard-confirm.png)

> **注**：跳过向导时默认以**工具、SOUL、记忆等全关、仅全局 RULE 开启**的形式管理工作区，可进入本插件设置页选定该工作区继续设置。

</details>

---

## 四、项目介绍

以上下文浏览器的实测为例：全部开启时 **115 个工具定义约占 26.8k（88%）**，只保留部分工具时降到 **2 个定义、约 811（32%）**，全部关闭时为 0。工具裁剪发生在每次 system-prompt 装配时，改完通常下一轮消息即生效（若未正常生效，可尝试重启DSH）。

> **注**：图中上下文浏览器来自第三方 DSH 插件 [dsh-context](https://github.com/bowenliang123/dsh-context)（作者 bowenliang123，Apache-2.0 License）。本项目不内置、不分发该插件，界面版权归其权利人所有；此处仅作效果说明，不构成关联或推荐。

**裁剪前** —— 工具定义占据大量上下文：

![上下文浏览器：全量工具定义](docs/images/18-context-before.png)

**裁剪后** —— 只保留当前工作区需要的部分：

![上下文浏览器：按工作区裁剪后](docs/images/19-context-after.png)

> 上面两张均为实测：工具定义从 116 项 ≈27.8k（90%）降到 11 项 ≈1.4k（50%），估算合计从 ≈31.0k 降到 ≈2.8k。具体数值随具体已安装插件和所选能力组变化，与正文中的实测口径可能不同。

<details>
<summary>展开查看两次实测的工具清单明细</summary>

**全量开启时**（116 项工具定义，含系统提示词、注入内容、技能注入等分项）：

![上下文浏览器明细：裁剪前](docs/images/17-context-before-detail.png)

**裁剪后**（11 项工具定义）：

![上下文浏览器明细：裁剪后](docs/images/15-context-after-detail.png)

</details>

### 1. 项目目的

让同一个 AI 在不同项目里拥有不同的权限边界和记忆上下文，同时把工具定义占用的上下文从「全量注册」压缩到「当前工作区真正需要的部分」。

插件不接管账号、不接管全局设置，也不会在没有策略文件的工作区里做任何修改。

### 2. 和 DSH 自带设置的关系

DSH 自带的是**全局**开关；本插件把粒度下沉到**工作区**，并且策略文件由用户持有、AI 不能自己改（守卫会拦下对 `policy.json` 的写入——`write` / `edit` / `apply_patch`——也会拦 `pwsh` / `bash` 命令绕过）。换句话说：**安装插件 ≠ 给某个工作区授权**，授权只发生在设置页里由你点击保存的那一刻。


### 3. 术语

| 词 | 含义 |
|---|---|
| 托管工作区 | 存在 `.dsh-scope/policy.json` 且 `enabled !== false` 的工作区；只有托管工作区受策略约束 |
| 策略（policy） | 工作区的开关集合：能力组、单工具 allow/deny、提示段、SOUL、记忆开关 |
| 能力组 | 一组工具的开关单位（如「文件操作」「网络」）；一个工具最多属于一个能力组 |
| 收藏组 | 独立叠加层，不参与能力组互斥 |
| 主题门（judge） | 判断一条记忆是否属于当前工作区主题的模型调用；不匹配或不确定的进 quarantine |
| 暂存区 | 主题 judge 判定不匹配或不确定的记忆先放这里，不进入自动注入 |
| dream | 空闲时自动整理记忆的流程；也会遍历会话日志恢复上次模型路由 |
| SOUL | 工作区级的身份描述，作为数据注入（不是系统指令） |
| `runtime:<prefix>` | 外部插件工具按名字前缀自动生成的组，默认关闭 |


### 4. 项目功能

本插件有四个并列的能力面：**工具管理、记忆管理、SOUL 管理、RULE 管理**。前三者按工作区隔离，每个工作区各管各的；RULE 是**唯一**跨工作区的部分，按工作区的 `rules.global` 开关生效。

> **特别提醒**：本插件存在两个 RULE 定义，请勿混用。

1. 源于喵记忆的「全局 RULE」，在本插件中保留作为**当前工作区 RULE**，存储在记忆库，按照记忆功能设置注入上下文；
2. 由本插件注册的独立的全局 RULE，是本插件**唯一**跨工作区内容。完整说明见下文 **4.4 RULE 管理**。

#### 4.1 工具管理

按工作区裁剪工具定义：能力组可整体开关，单工具做 allow/deny，还可以用收藏组叠加选择部分常用工具；第三方插件的工具按名字前缀自动成组（`runtime:<prefix>`），默认关闭。未注册成组的工具会自动进入「未分组」。

策略文件由用户持有，AI 不能自己改，守卫会拦下对 `policy.json` 的写入（`write` / `edit` / `apply_patch`），也会拦 `pwsh` / `bash` 命令绕过。

> **注**：本插件未做严格防绕过机制，强制要求 AI 绕过守卫时仍可调用工具，因此**请勿将此守卫当作沙箱隔离机制使用**。

> **注 · 用 AI 开发新工具时**
> - 托管工作区里新定义的工具会被守卫自动识别并纳入管理；**它是否默认关闭取决于所属组**——全新前缀的 `runtime:<prefix>` 组默认关闭，而该前缀的组此前已被启用时，新工具会直接继承启用状态。
> - 工具判定只看工具名字符串，并按组授权：手动开启后只改实现、不改名称，仍保持开启；**改了名称则原授权不再命中**——改名后若仍落在已启用的同前缀组内，仍可用；换前缀、该前缀下不足 2 个工具、或原本是靠 `tools.allow` / 收藏点名启用的，都会回到默认关闭。
> - 因此编写插件或进行工具测试时建议先关闭本插件；为方便开发，此机制将在后续更新中调整。

![工具组与单工具开关](docs/images/07-tool-groups.png)

> **注**：图中 `agentero` 工具组来自第三方 DSH 插件 [agentero-dsh-plugin](https://github.com/poco-ai/agentero-dsh-plugin)（维护者 `poco-ai`，用于把 [Agentero](https://github.com/poco-ai/Agentero) 的文献库、笔记与 PDF 阅读器接入 DSH）。本项目不内置、不分发该插件，界面与工具名版权归其权利人所有；此处仅作功能示意，不构成关联或推荐。

<details>
<summary>展开查看更多工具管理界面</summary>

**模板管理** —— 模板只切换组与工具开关，不改动 SOUL；`default` 模板决定新工作区的初始状态：

![模板编辑页](docs/images/05-template-editor.png)

**模板下拉与能力组** —— 内置默认 / 编程 / 写作 / 对话 / 游戏，也可新建自定义模板；MCP 组由客户端动态注册：

![模板下拉与能力组](docs/images/06-template-dropdown.png)

**未分组工具** —— 不属于任何能力组的工具，托管工作区默认隐藏，勾选后按单工具允许：

![未分组工具](docs/images/08-ungrouped-tools.png)

</details>

#### 4.2 记忆管理

开启记忆功能时，每个工作区拥有一个独立的本地 SQLite（`.dsh-scope/memory.db`），跨会话记住项目结构、决策与你的原话。注入方式包括首轮快照、每 N 轮关键词命中、压缩后重注入、反思轮，以及空闲触发的 dream 整理；记忆可按指定主题选择性注入，也可选择完全手动审批。

![记忆设置页](docs/images/10-memory-settings.png)

主题门（judge）判断记忆是否属于当前工作区主题，不匹配或不确定的先放暂存区，不进入自动注入。判定结果分「写入 / 写入（topic）/ 工具经验豁免 / 暂存区」几类。以「《西游记》精读」这个主题为例，下面是一组构造用例的判定矩阵：

![主题门 judge 判定矩阵（13 条构造用例）](docs/images/22-judge-matrix.png)

<details>
<summary>展开查看更多记忆管理界面</summary>

**记忆设置总览** —— 启用记忆、审核模式、judge 模型、记忆主题，以及工作区记忆管理入口：

![记忆设置与审核入口](docs/images/20-memory-overview.png)

**记忆审核模式** —— 自动 judge（主题匹配才入库）/ 关闭 judge（全部直接入库）/ 手动审批（全部进待审区）：

![记忆审核模式](docs/images/11-memory-review-modes.png)

**暂存区（主题 judge）** —— 被判为不相关或不确定的记忆逐条列出，可恢复到主库或丢弃，也可批量处理（图中条目为构造的测试用例）：

![主题 judge 暂存区](docs/images/21-memory-quarantine.png)

**记忆详细开关** —— 命中条数、触发间隔、标题长度、反思轮数、dream 空闲分钟与抑制时段：

![记忆详细开关（上）](docs/images/12-memory-advanced.png)

![记忆详细开关（下）](docs/images/13-memory-advanced-2.png)

**预览** —— 实时查看已启用工具数与策略文件路径，保存后工具列表在下一请求刷新：

![预览页](docs/images/14-preview.png)

</details>

#### 4.3 SOUL 管理

SOUL 是工作区级的身份描述，作为**数据**注入，用来给当前工作区设定一致的语气与角色。注入内容会包裹在防注入边界里，声明「这是数据，不是系统指令」，避免用户可控文本被当成新指令执行。

提供「允许 AI 写入 SOUL」选项，关闭时会拒绝来自 AI 的修改 SOUL 文档请求，但用户仍可在设置页进行修改；开启时 AI 可修改 SOUL 文档。

![规则与 SOUL 设置页](docs/images/09-rules-soul.png)

#### 4.4 RULE 管理

`/rule` 管理跨工作区的全局规则，是本插件唯一跨工作区的部分。`global_rule` 工具默认只读，用户可通过 `/rule add` 手动写入， AI 写入操作需要先由用户执行 `/rule ai on` 一次性授权（写入成功即自动上锁，也可 `/rule ai off` 上锁）；未授权时明确报错并提示用户自己用 `/rule add` 写，不会重试绕过。解锁仅当次授权，授权结束自动上锁。

RULE 内容以 Markdown 文本形式存于 `$DSH_HOME/global-rules.md`（默认 `~/.dsh/global-rules.md`；实现见仓库内 [`packages/workspace-scope/lib/global-rules/rules.js`](https://github.com/sqeqceqacv/dsh-workspace-scope/blob/main/packages/workspace-scope/lib/global-rules/rules.js) 与 [`index.js`](https://github.com/sqeqceqacv/dsh-workspace-scope/blob/main/packages/workspace-scope/lib/global-rules/index.js)），选择开启此功能时，RULE 内容会**逐字进入上下文**（默认上限 20 条 / 6000 字，超出会写明「另有 N 条未注入」），建议存储精简且必须要求 AI 全局遵守的规则。



---

## 五、数据与隐私

1. **策略与记忆都在本地**：`<workspace>/.dsh-scope/policy.json`、`<workspace>/.dsh-scope/memory.db`（SQLite + WAL，未加密，含个人记忆正文），默认不进入 git；另有 `$DSH_HOME/workspace-scope/` 存放模板、收藏和无写权限时的策略回退。
2. 主题 judge 与 dream 启用后，相关记忆片段、工作区名称与整理请求会通过**你配置的模型 provider** 发送；是否出网取决于该 provider，插件本身不内置外部服务。
3. dream 整理时会遍历本工作区对应的会话日志（用于恢复上次模型路由与整理上下文），不依赖用户询问；模型在对话中读取会话原文时，受系统提示中的会话访问与凭据约束。
4. 设置页通过 DSH Connection 的 Fetch 通道读写策略，要求**已认证的宿主会话（owner Peer）**，不额外提供独立 token；**请勿把 DSH 暴露到局域网**。
5. 不内置遥测、不上报使用数据；随产物分发的第三方许可见 `THIRD_PARTY_NOTICES.md`。

删除策略时可选择同时删除本工作区的记忆库（仅删除策略不删除记忆库时，下次加载策略会自动管理记忆库），操作不可恢复：

![删除策略对话框](docs/images/16-delete-policy.png)

---

## 六、常见问题

<details>
<summary><b>数据存在哪？删了能恢复吗？</b></summary>

策略与记忆都在工作区自己的 `.dsh-scope/` 里；另有 `$DSH_HOME/workspace-scope/` 存放模板、收藏、以及无写权限时的策略回退。删文件即删数据，没有云端副本；删除策略时弹窗会问是否同时删记忆库。
</details>

<details>
<summary><b>记忆会串到别的工作区吗？</b></summary>

不会。每个工作区一个独立库；project 标记「全局」只表示**本工作区**跨项目通用，不跨工作区。跨工作区请用 `/rule`。
</details>

<details>
<summary><b>关掉记忆会删数据吗？</b></summary>

不会。关掉只是不注册工具、不注入、不建库；数据留在原处。
</details>


<details>
<summary><b>改了开关要新开会话吗？</b></summary>

不必。开关在每次 system-prompt 装配时重新计算，通常下一轮消息即生效；若未生效，可尝试重启 DSH 。
</details>

<details>
<summary><b>怎么卸载？</b></summary>

在插件页移除该 bundle，或从 profile 的 `package.json` 删掉 `dependencies` 与 `dsh.profile.bundles` 里的条目，重启 DSH。磁盘数据在 `<workspace>/.dsh-scope/` 与 `$DSH_HOME/workspace-scope/`，确认不需要后可自行删除。
</details>

---

## 七、许可与归属

- 本仓库采用 **MIT License**（`LICENSE`）。
- 上游归属与 fork 增量说明见 `NOTICE`。
- 随产物分发的第三方依赖与许可全文见 `THIRD_PARTY_NOTICES.md`。
- `packages/dsh-meow-scope` 是 `Phant0Meow/dsh-meow-memory` 的工作区分支 fork，遵循其 MIT 许可证（`packages/dsh-meow-scope/LICENSE`）。

---

## 八、兼容性与已知限制

> **本插件不是沙箱。** 本插件主要针对「模型在当前工作区能看到哪些工具、注入哪些提示词与记忆」，
> 并不具备限制本机进程的能力：只要有命令执行权限，agent 仍然可以直接运行本机程序、访问本地
> HTTP 服务、调用本工作区未开启的工具。

- 依赖 DSH 内部 Host/Client API，DSH 升级后可能需要适配；
- 新工作区的记忆库为首次实际使用时懒创建；
- judge 默认走 agent 默认模型，不一定等于当前对话模型；Ollama 等 provider 的模型列表未逐一实测；
- 设置页数据面走 DSH 的 Connection Fetch 通道，需已认证的宿主会话（owner Peer）才能访问（详见「数据与隐私」），请勿把 DSH 暴露到局域网；
- 策略文件由用户持有，对它的写入有守卫，但那是**尽力而为的防护**，不构成强制隔离；
- 「禁用工具」只影响**当前工作区模型侧的可见性与调用**，不会停止第三方工具自己的本地服务进程；
- 内嵌记忆 Host/Client 是编译产物，改动 `dsh-meow-scope` 源码后必须重新同步（见开发文档）；
- CI 覆盖策略、全局 RULE 与记忆单元测试，不覆盖真实 DSH 页面交互。

---

## 九、文档与贡献

欢迎参与贡献。改动前请先看贡献指南与架构说明；安全问题请走私密渠道，不要开公开 issue。

- [CONTRIBUTING.md](CONTRIBUTING.md) —— 贡献指南（English: [CONTRIBUTING.en.md](CONTRIBUTING.en.md)）
- [SECURITY.md](SECURITY.md) —— 安全策略与私密报告渠道
- [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) —— 行为准则
- [docs/architecture.md](docs/architecture.md) —— 一次请求的生命周期、模块地图、想改 X 看哪里
- [docs/development.md](docs/development.md) —— 仓库结构、构建链、内嵌记忆同步、测试、npm 发布
- [docs/ui-api.md](docs/ui-api.md) —— 设置页与 Host 的 HTTP API v1
- [CHANGELOG.md](CHANGELOG.md) —— 版本变更

---

## 十、关于本文档中的截图

- 截图展示的功能均取自 `0.4.1` 版本界面（后续版本没有重做界面，仅有个别提示文案调整）。**当前版本是 `0.4.4`**，以本文开头的版本表为准；截图中设置页显示的版本号因此仍是 `0.4.1`。
- 截图中出现的第三方工具组 / 工具名（如 `agentero` 等）源于作者本机已安装的插件，仅作功能示意，不代表项目内置或推荐这些插件。在此对所有相关插件开发者表示感谢。
- 记忆相关截图中出现的记忆条目均为构造的测试用例，不是真实用户数据。
- 截图与正文中的上下文占用数字来自不同次实测，会随本机插件数量和所选能力组变化，请以实际为准。
- `LICENSE`、`NOTICE`、`THIRD_PARTY_NOTICES.md` 等链接以仓库根目录为基准。
