# 参与贡献

> English version: [CONTRIBUTING.en.md](CONTRIBUTING.en.md)

这是一个为 DeepSeek Harness（DSH）做的**工作区级策略 + 本地记忆**插件。仓库由个人维护，欢迎贡献，但请先读这一页——它比你想贡献的东西更短。

## 什么样的贡献受欢迎

| 类型 | 例子 | 门槛 |
|---|---|---|
| 反馈问题 | 复现步骤 + 环境 + 已脱敏的日志/截图 | 低 |
| 文档与翻译 | 修正 README、补示例、改进提示词语言包 | 低 |
| 小修小补 | 报错文案、边界条件、明显的 UI 问题 | 中 |
| 新能力 | 先开 issue 讨论，再动手 | 高 |

**不欢迎**：把别人的工具名硬编码进组定义、未经讨论就改发行/许可结构。

## 10 分钟把项目跑起来

前置：Node ≥ 22.15.0、DSH Desktop 已装、`~/.dsh/profiles/desktop/` 可写、`pnpm` 可用。

```powershell
git clone https://github.com/sqeqceqacv/dsh-workspace-scope.git C:\path\dsh-workspace-scope
cd C:\path\dsh-workspace-scope
```

把 profile 指向本地目录（改哪一个文件、怎么写，见根 [README](README.md) 的「方式二：源码安装」），然后：

```powershell
Set-Location "$env:USERPROFILE\.dsh\profiles\desktop"
pnpm install
```

**完全退出并重启 DSH**，设置里出现「工作区扩展」即成功。

## 开发循环

```powershell
npm run setup         # 首次必跑：安装 packages/dsh-meow-scope 的依赖（esbuild + 上游包）
npm test              # 工作区策略 31 项 + 全局 RULE 20 项（几秒）
npm run check:syntax  # 设置页 bundle 语法检查
npm run test:memory   # 记忆 4 组（依赖 npm run setup）
npm run embed         # 改了 packages/dsh-meow-scope/src 或 prompts 后必跑
```

规则很简单：

- 改 `packages/workspace-scope/lib/*.js`（宿主手写代码）→ 重启 DSH 生效；
- 改 `packages/dsh-meow-scope/src/**` 或 `src/prompts/**` → **必须** `npm run embed`，再重启；
- 改设置页 `client.js` → 刷新客户端（必要时重启 DSH）；
- 判断"哪些文件是生成的、不能手改"，见 [docs/architecture.md](docs/architecture.md)。

## 提交前自检

CI 会跑同样的命令，先在本地跑一遍能省一轮来回。

- [ ] `npm test` 通过
- [ ] 改了记忆相关代码时 `npm run test:memory` 通过
- [ ] 改了 `dsh-meow-scope/src` 后跑过 `npm run embed`，并把产物一起提交
- [ ] 提示词改了 `zh/` 就同步 `en/`；`labels.md` / `tools.md` 的 key 集合与 `zh/` 完全一致（缺 key 会直接抛错）
- [ ] 没有本机路径、用户名、凭据、真实会话内容——**截图里也算**
- [ ] 没有手改生成物（`packages/dsh-meow-scope/lib/**`、`workspace-scope/lib/memory/**`、`client.js` 里的 memory 模块）
- [ ] 文档/README 受影响时一起改

## 硬规则

1. **不得提交私有信息**：`C:\Users\<名>`、`F:\...` 这类本机路径、token/密钥、真实会话原文或记忆正文，一律不行。
2. **不手改生成物**：生成物会在下次构建被覆盖，且会造成"源码与实际行为不一致"。改源头。
3. **提示词双语同步**：`zh/` 是 key 集合的真源，`en/` 必须逐键对齐。
4. **第三方代码要留痕**：内嵌或新增第三方依赖，必须同时更新 `THIRD_PARTY_NOTICES.md` 与 `THIRD_PARTY_LICENSES/`。
5. **发行版文档有两份**：`packaging/npm/README.md`、`packaging/npm/NOTICE` 与仓库根的同名文件是两套，改文案两边都要改。
6. **不碰历史**：不要 force push `main`；PR 请基于最新 `main`，必要时由你 rebase。

## 提交信息与 PR

提交信息用 `<type>(<scope>): <中文简述>`，`type` 取 `feat` / `fix` / `docs` / `test` / `build` / `chore` / `refactor`。例如：

```
fix(policy): 修复未托管工作区的空策略回退路径
docs(prompt): 细化 soul 定义并补充脱密处理
```

PR 建议一个 PR 只做一件事，并在描述里写清：改了什么、怎么验证的、影响面（策略 / 工具过滤 / 设置页 / 记忆 / 构建发布 / 纯文档）。

## 评审预期

个人项目，响应可能延迟；不承诺发版节奏；PR 可能要求你 rebase 或拆分。评审会优先看「安全和隐私」与「生成物一致性」，请在 PR 描述里附上这两项的验证说明。

## 许可

贡献即表示你同意按本仓库的 MIT 许可证授权（inbound = outbound），不需要签 CLA，也不要求版权转让。

对 `packages/dsh-meow-scope/**` 的改动属于上游 fork 的增量，同时遵循该目录 [`LICENSE`](packages/dsh-meow-scope/LICENSE) 所列的上游 MIT 许可；请在 PR 里说明改动理由，便于回溯。

## 行为准则与安全问题

- 行为准则：[CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)
- 安全漏洞：**不要开公开 issue**，走 [SECURITY.md](SECURITY.md) 里的私密渠道。

## 想看更多细节

| 文档 | 内容 |
|---|---|
| [docs/architecture.md](docs/architecture.md) | 一次请求的生命周期、模块地图、数据文件、改动指引 |
| [docs/development.md](docs/development.md) | 仓库结构、构建链、内嵌记忆同步、测试口径、npm 发布 |
| [docs/ui-api.md](docs/ui-api.md) | 设置页与 Host 的 HTTP API v1 契约 |
| [packages/dsh-meow-scope/src/prompts/README.md](packages/dsh-meow-scope/src/prompts/README.md) | 提示词语言包：加一门语言、改文案的规则 |
