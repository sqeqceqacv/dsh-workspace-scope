## 这个 PR 做了什么 / What this PR does

<!-- 一两句话说清改了什么、为什么改 / One or two sentences: what and why -->

## 关联 issue / Related issue

<!-- 例：Closes #12。没有 issue 的新功能请先开 issue 讨论 / e.g. Closes #12 -->

## 验证方式 / How this was verified

- [ ] `npm test` 通过（策略 31 项 + 全局 RULE 20 项）
- [ ] `npm run test:memory` 通过（改了记忆相关代码）
- [ ] 改了 `packages/dsh-meow-scope/src` → 跑过 `npm run embed`，产物已一并提交
- [ ] 真实重启 DSH 验证过（含截图或复现步骤，**已脱敏**）

<!-- 贴关键命令输出/截图，注意去掉本机路径、用户名、会话内容 -->

## 自检清单 / Checklist

- [ ] 没有本机路径、用户名、凭据、真实会话或记忆正文（**截图里也算**）
- [ ] 没有手改生成物（`packages/dsh-meow-scope/lib/**`、`workspace-scope/lib/memory/**`、`client.js` 内的 memory 模块）
- [ ] 提示词 `zh/` ↔ `en/` 同步；`labels.md` / `tools.md` 的 key 与 `zh/` 完全一致
- [ ] 涉及发行版文案时，`packaging/npm/` 与仓库根的同名文件**两份都改了**
- [ ] 新增/内嵌了第三方代码时，已更新 `THIRD_PARTY_NOTICES.md` 与 `THIRD_PARTY_LICENSES/`
- [ ] 改了 API 时同步了 `docs/ui-api.md`；改了行为/用法时同步了 README 或 docs
- [ ] 没有 force push，没有改写 `main` 历史

## 影响面 / Impact

- [ ] 策略 `policy`　- [ ] 工具过滤　- [ ] 设置页 UI　- [ ] 记忆 / judge / dream
- [ ] 构建与发布　- [ ] 纯文档 / 文案
