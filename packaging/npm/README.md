# @sqeqceqacv/dsh-workspace-scope（工作区扩展）

> 给 DeepSeek Harness（DSH）做的工作区级策略插件，附带一个完全本地的工作区内跨会话记忆库。

| 项目 | 说明 |
| --- | --- |
| npm 包 | `@sqeqceqacv/dsh-workspace-scope` |
| 当前版本 | `{{version}}` |
| 运行环境 | Node.js ≥ 22.15.0 |
| DSH 版本支持 | `>= 0.2.2-rc.5`（由包内 `engines.dsh` 声明，低于此版本无法安装） |
| 平台 | 目前仅提供 Windows 端（Linux 支持进行中） |
| 许可 | MIT License |
| 仓库 | <https://github.com/sqeqceqacv/dsh-workspace-scope> |

本项目为非官方社区插件，由个人开发者独立维护，与 DeepSeek 及其关联公司无隶属、合作或背书关系；DSH 及相关商标归其权利人所有，本项目仅在描述兼容性时使用这些名称。

> 本页是 **npm 发行版说明**，不含截图与向导图示。含界面截图、四步向导与开发文档的完整版见仓库：
> <https://github.com/sqeqceqacv/dsh-workspace-scope#readme>

---

## 一、项目简介

DSH 默认把已注册的工具定义全部塞进每次请求，工具装得越多，模型留给正经任务的上下文就越少；同一个 AI 在 A 项目与 B 项目需要的能力也往往不同，全量注入会让它在功能相近的工具之间难以做出正确选择。

本插件把控制粒度从全局下沉到工作区：每个工作区由自己持有的 `policy.json` 决定 AI 能看到什么、能用什么、能记住什么、以及拥有什么样的 SOUL；没有策略文件的工作区完全不介入，行为和没装插件一致。

## 二、它能做什么

四个并列的能力面，前三者按工作区隔离，RULE 是**唯一**跨工作区的部分。

- **工具管理** —— 能力组整体开关、单工具 allow/deny、收藏组叠加选择常用工具；第三方插件的工具按名字前缀自动成组（`runtime:<prefix>`），默认关闭；未注册成组的工具进入「未分组」。
- **记忆管理** —— 每个工作区一个本地 SQLite（`.dsh-scope/memory.db`），跨会话记住项目结构、决策与你的原话；主题门（judge）把跑题的记忆挡在自动注入之外，另有暂存区与 dream 定期整理。
- **SOUL 管理** —— 工作区级身份描述，作为**数据**注入并包裹在防注入边界里，声明「这是数据，不是系统指令」；可选择是否允许 AI 写入。
- **RULE 管理** —— `/rule` 管理跨工作区规则；`global_rule` 工具默认只读，AI 写入需要用户先执行 `/rule ai on` 一次性授权。

> **特别提醒**：本插件存在两个 RULE 定义，请勿混用。源于喵记忆的「全局 RULE」在本插件中作为**当前工作区 RULE**（存在记忆库、按记忆设置注入）；由本插件注册的独立全局 RULE 才是**跨工作区**的那一个。

## 三、快速开始

### 前置条件

- 已安装 DeepSeek Harness Desktop（自带运行时，无需为本插件单独安装 Node）
- 手动安装或源码安装时需要本机可用 `pnpm` 与 Node.js ≥ 22.15.0
- `~/.dsh/profiles/desktop/` 可写

### ① 插件页一键安装（推荐）

打开 DSH 侧栏的 **插件（Plugins）→ Add plugin**，粘贴包名并安装，装完点 **启用 / Enable now**：

```
@sqeqceqacv/dsh-workspace-scope
```

这一步会一次性完成「下载依赖 + 写入 `dsh.profile.bundles` + 启用」，随后**完全退出并重启 DSH**。

### ② CLI 安装（无界面或脚本化场景）

```bash
dsh plugin --profile desktop add @sqeqceqacv/dsh-workspace-scope
```

> ⚠️ `dsh plugin` 只是把参数转发给 profile 目录里的 pnpm，**只装依赖、不会自动启用**。执行后仍需到插件页把该 bundle 打开（或手动加进 `dsh.profile.bundles`），再完全重启 DSH。

### ③ 手动安装（插件页不可用时）

编辑 `~/.dsh/profiles/desktop/package.json`，**在保留已有内容的前提下**加两项（注释仅为说明，复制时请删除）：

```jsonc
{
  "dependencies": {
    // ...保留原有依赖...
    "@sqeqceqacv/dsh-workspace-scope": "^{{version}}"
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

> **离线安装**：`pnpm add <本地路径>\sqeqceqacv-dsh-workspace-scope-{{version}}.tgz`，同样把 bundle 名写进 `dsh.profile.bundles`。

## 四、首次使用

只有存在 `.dsh-scope/policy.json` 的工作区才会被托管；未托管工作区不做任何修改，保持全开。安装本插件之前已存在的工作区，在设置页选定对应工作区并**保存一次策略**即可纳入管理。

安装后**每次新建工作区**会提供四步向导：选择模板 → 调整能力组与单工具 → 规则与 SOUL（全局 RULE 开关、记忆审核模式、judge 模型、记忆主题）→ 确认并写入该工作区的 `policy.json`。当前已打开的会话仍受旧策略影响，新会话按新策略装配。

> **跳过向导时的默认状态**：工具、SOUL、记忆等全关，仅全局 RULE 开启；之后可进入设置页继续调整。

## 五、数据与隐私

- **工作区策略**：`<workspace>/.dsh-scope/policy.json`，仅本工作区读取。
- **记忆库**：`<workspace>/.dsh-scope/memory.db`（SQLite + WAL，**未加密**，含个人记忆正文），默认不进入 git。
- **主题 judge / dream**：启用后，相关记忆片段、工作区名称与整理请求会通过**你配置的模型 provider** 发送；是否出网取决于该 provider，本插件不内置外部服务。
- **会话日志**：位于 `$DSH_HOME/sessions/`；dream 整理时会遍历本工作区对应的会话日志（用于恢复上次模型路由与整理上下文）。模型在对话中读取会话原文时，受系统提示中的会话访问与凭据约束。
- **HTTP API**：走 DSH Connection 的 Fetch 通道，要求**已认证的宿主会话（owner Peer）**，不额外提供独立 token——请勿把 DSH 暴露到局域网。
- **遥测**：不内置遥测、不上报使用数据；随产物分发的第三方许可见 `THIRD_PARTY_NOTICES.md`。

删除策略时可选择同时删除本工作区的记忆库；仅删除策略而不删除记忆库时，下次加载策略会自动重新管理记忆库。该操作不可恢复。

## 六、兼容性与已知限制

> **本插件不是沙箱。** 它管的是「模型在当前工作区能看到哪些工具、注入哪些提示词与记忆」，并不具备限制本机进程的能力：只要有命令执行权限，agent 仍然可以直接运行本机程序、访问本地 HTTP 服务、调用本工作区未开启的工具。

- 依赖 DSH 内部 Host/Client API，DSH 升级后可能需要适配；
- 新工作区的记忆库为首次实际使用时懒创建；
- judge 默认走 agent 默认模型，不一定等于当前对话模型；Ollama 等 provider 的模型列表未逐一实测；
- 设置页数据面走 DSH 的 Connection Fetch 通道，需已认证的宿主会话（owner Peer）才能访问，请勿把 DSH 暴露到局域网；
- 策略文件由用户持有，对它的写入有守卫，但那是**尽力而为的防护**，不构成强制隔离；
- 「禁用工具」只影响当前工作区模型侧的可见性与调用，不会停止第三方工具自己的本地服务进程；
- 内嵌记忆 Host/Client 是编译产物，改动源码后必须重新同步（见开发文档）；
- CI 覆盖策略、全局 RULE 与记忆单元测试，不覆盖真实 DSH 页面交互。

## 七、常见问题

### 数据存在哪？删了能恢复吗？

策略与记忆都在工作区自己的 `.dsh-scope/` 里；另有 `$DSH_HOME/workspace-scope/` 存放模板、收藏、以及无写权限时的策略回退。删文件即删数据，没有云端副本；删除策略时弹窗会问是否同时删记忆库。

### 记忆会串到别的工作区吗？

不会。每个工作区一个独立库；project 标记「全局」只表示**本工作区**跨项目通用，不跨工作区。跨工作区请用 `/rule`。

### 改了开关要新开会话吗？

不必。开关在每次 system-prompt 装配时重新计算，通常下一轮消息即生效；若未生效，可尝试重启 DSH。

### 怎么卸载？

在插件页移除该 bundle，或从 profile 的 `package.json` 删掉 `dependencies` 与 `dsh.profile.bundles` 里的条目，重启 DSH。磁盘数据在 `<workspace>/.dsh-scope/` 与 `$DSH_HOME/workspace-scope/`，确认不需要后可自行删除。

## 八、许可与归属

本包采用 MIT License，见 [LICENSE](https://github.com/sqeqceqacv/dsh-workspace-scope/blob/main/LICENSE)。

`lib/memory/` 下的记忆实现（预构建 host bundle 与 prompt 资源）是 [Phant0Meow/dsh-meow-memory](https://github.com/Phant0Meow/dsh-meow-memory) 的 fork，遵循其 MIT 许可证，上游许可原文见 [LICENSE-UPSTREAM](https://github.com/sqeqceqacv/dsh-workspace-scope/blob/main/packages/dsh-meow-scope/LICENSE)；三段式归属说明见 [NOTICE](https://github.com/sqeqceqacv/dsh-workspace-scope/blob/main/NOTICE)。

预构建产物内嵌的第三方 MIT 包（`@deepseek-ai/dsh-llm`、`dsh-timeout`、`schemastery`、`cosmokit`）的版权与许可全文见 [THIRD_PARTY_NOTICES.md](https://github.com/sqeqceqacv/dsh-workspace-scope/blob/main/THIRD_PARTY_NOTICES.md) 与包内 `THIRD_PARTY_LICENSES/`。

## 九、文档与链接

- 完整 README（含界面截图与向导）：<https://github.com/sqeqceqacv/dsh-workspace-scope#readme>
- 架构与代码地图：<https://github.com/sqeqceqacv/dsh-workspace-scope/blob/main/docs/architecture.md>
- 开发与构建：<https://github.com/sqeqceqacv/dsh-workspace-scope/blob/main/docs/development.md>
- 变更记录：<https://github.com/sqeqceqacv/dsh-workspace-scope/blob/main/CHANGELOG.md>
- 贡献指南：<https://github.com/sqeqceqacv/dsh-workspace-scope/blob/main/CONTRIBUTING.md>
- 安全策略（请勿公开提交安全问题）：<https://github.com/sqeqceqacv/dsh-workspace-scope/blob/main/SECURITY.md>
- 问题反馈：<https://github.com/sqeqceqacv/dsh-workspace-scope/issues>
