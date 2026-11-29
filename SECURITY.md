# 安全策略 / Security Policy

## 中文

### 报告渠道

**请不要开公开 issue。** 请用 GitHub 的私密漏洞报告：

👉 https://github.com/sqeqceqacv/dsh-workspace-scope/security/advisories/new

在这个渠道里可以附复现步骤、PoC、日志（请先脱敏）。如果你不确定某个问题算不算安全问题，也可以先走私密渠道，由维护者判断。

**兜底渠道**：如果私密表单打不开（未登录，或该功能未在本仓库开启），请用 Bug 模板开一个 issue——标题只写 `[私密渠道请求]`，正文**不要写任何漏洞细节**，我会回复并转为私密渠道沟通。

### 本项目关心的安全问题

这个插件读写工作区文件、遍历会话日志、并通过本地 HTTP API 提供设置页，因此以下都算安全范围：

- **路径处理**：路径穿越、符号链接逃逸、工作区边界判断错误；
- **本地 HTTP API**：绕过载体鉴权（未认证 Peer 调用设置页接口）、跨站请求触发写操作；
- **提示词注入**：通过 SOUL、记忆内容或第三方工具输出，诱导模型越界读取会话原文或凭据；
- **信息泄露**：日志、错误信息、诊断输出中带出本机路径、会话内容或记忆正文；
- **依赖与产物**：内嵌第三方代码的许可/来源问题，或构建产物被替换。

### 不在本项目范围

- DSH 本体（DeepSeek Harness）的漏洞——请报给 DSH 项目；
- 需要攻击者已具备本机管理员权限的情形；
- 社会工程、钓鱼；
- 把 DSH 的 Web 端口暴露到局域网或公网（本插件不额外提供独立 token，鉴权依赖 DSH 载体，请勿暴露）。

### 我们会怎么做

1. 尽快确认收到（目标：7 天内，个人项目请谅解延迟）；
2. 评估影响并提出修复方案，必要时先出临时缓解措施；
3. 修复后发版并在 [CHANGELOG](CHANGELOG.md) 中记录；
4. 在修复版本发布后致谢报告者（除非你要求匿名）。

### 支持范围

只维护**最新发布版本**（当前 0.4.x）。旧版本不单独回补补丁，请先升级再复现。

## English

### How to report

**Do not open a public issue.** Use GitHub's private vulnerability reporting:

👉 https://github.com/sqeqceqacv/dsh-workspace-scope/security/advisories/new

Include reproduction steps, a PoC if available, and redacted logs. If you are unsure whether something qualifies, report it privately and let the maintainer triage.

**Fallback channel**: if the private form is unavailable (not signed in, or the feature is not enabled on this repository), open an issue with the Bug template — put only `[private channel request]` in the title and **no vulnerability details** in the body; I will reply and move the conversation to a private channel.

### In scope

This plugin reads/writes workspace files, walks session logs and serves a settings page over a local HTTP API, so the following are in scope:

- **Path handling**: traversal, symlink escape, wrong workspace boundary decisions;
- **Local HTTP API**: bypassing the carrier's owner-Peer check, cross-site writes;
- **Prompt injection**: using SOUL, memory content or third-party tool output to make the model read session text or credentials;
- **Information disclosure**: machine paths, session content or memory text leaking into logs, errors or diagnostics;
- **Dependencies & artifacts**: licensing/provenance of embedded third-party code, or substituted build artifacts.

### Out of scope

- Vulnerabilities in DSH itself — report them to the DSH project;
- Attacks requiring an attacker who already has local administrator rights;
- Social engineering or phishing;
- Exposing the DSH web port to a LAN or the public internet (this plugin ships no separate token — authentication is delegated to the DSH connection carrier, so do not expose it).

### What we do

1. Acknowledge as soon as possible (target: within 7 days; this is a personal project);
2. Assess impact, prepare a fix, and offer mitigations if needed;
3. Release the fix and record it in [CHANGELOG](CHANGELOG.md);
4. Credit the reporter once the fixed version ships (unless you ask to stay anonymous).

### Supported versions

Only the **latest published version** is maintained (currently 0.4.x). Older versions are not patched separately — please reproduce on the latest release.
