# Contributing

> 中文版：[CONTRIBUTING.md](CONTRIBUTING.md)

A workspace-level policy + local memory plugin for DeepSeek Harness (DSH). Maintained by one person. Contributions are welcome — please read this page first; it is short.

> The root README and the deep technical docs (architecture, development) are currently Chinese-only; the install JSON snippet is language-neutral. Issues and pull requests in English are fine.

## What is welcome

| Kind | Example | Effort |
|---|---|---|
| Bug reports | Steps to reproduce + environment + redacted logs | Low |
| Docs & translation | Fix README, add examples, improve a prompt language pack | Low |
| Small fixes | Error wording, edge cases, obvious UI issues | Medium |
| New features | Open an issue first, then implement | High |

**Not welcome**: hard-coding other plugins' tool names into group definitions, or changing release/licensing structure without prior discussion.

## Get it running in 10 minutes

Prerequisites: Node ≥ 22.15.0, DSH Desktop installed, a writable `~/.dsh/profiles/desktop/`, and `pnpm`.

```powershell
git clone https://github.com/sqeqceqacv/dsh-workspace-scope.git C:\path\dsh-workspace-scope
cd C:\path\dsh-workspace-scope
```

Point your profile at the local directory (see "Source install" in [README](README.md) for the exact file and JSON), then:

```powershell
Set-Location "$env:USERPROFILE\.dsh\profiles\desktop"
pnpm install
```

**Fully quit and restart DSH.** The "Workspace Scope" settings page appearing means it worked.

## Development loop

```powershell
npm run setup         # first run: install deps for packages/dsh-meow-scope (esbuild + upstream packages)
npm test              # workspace policy (31 checks) + global rules (20 checks), a few seconds
npm run check:syntax  # syntax check of the settings-page bundle
npm run test:memory   # 4 memory suites (needs npm run setup)
npm run embed         # required after editing packages/dsh-meow-scope/src or its prompts
```

Rules of thumb:

- `packages/workspace-scope/lib/*.js` (hand-written host code) → restart DSH to take effect;
- `packages/dsh-meow-scope/src/**` or `src/prompts/**` → **must** run `npm run embed`, then restart;
- settings-page `client.js` → refresh the client (restart if in doubt);
- for "which files are generated and must not be edited by hand", see [docs/architecture.md](docs/architecture.md).

## Before you open a PR

CI runs the same commands; run them locally and save a round trip.

- [ ] `npm test` passes
- [ ] `npm run test:memory` passes when memory code changed
- [ ] after editing `dsh-meow-scope/src`, `npm run embed` was run and the artifacts are committed
- [ ] prompt changes to `zh/` are mirrored to `en/`; `labels.md` / `tools.md` keys match `zh/` exactly (a missing key throws)
- [ ] no local paths, usernames, credentials, or real session/memory content — **including in screenshots**
- [ ] no hand-edited generated files (`packages/dsh-meow-scope/lib/**`, `workspace-scope/lib/memory/**`, the memory module inside `client.js`)
- [ ] docs/README updated when behavior or usage changed

## Hard rules

1. **No private information**: machine paths such as `C:\Users\<name>` or `F:\...`, tokens/keys, real session text or memory content.
2. **Never hand-edit generated files**: they are overwritten by the next build and desync source from behavior. Fix the source.
3. **Keep prompt languages in sync**: `zh/` is the key-set source of truth; `en/` must match key for key.
4. **Declare third-party code**: embedding or adding a third-party dependency requires updating `THIRD_PARTY_NOTICES.md` and `THIRD_PARTY_LICENSES/`.
5. **There are two copies of release docs**: `packaging/npm/README.md` and `packaging/npm/NOTICE` are separate from the repo-root files; change both.
6. **Do not rewrite history**: no force-push to `main`; base PRs on the latest `main` and rebase when asked.

## Commit messages and PRs

Use `<type>(<scope>): <summary>` with `type` in `feat` / `fix` / `docs` / `test` / `build` / `chore` / `refactor`. Examples:

```
fix(policy): fix empty-policy fallback for unmanaged workspaces
docs(prompt): refine the soul definition and redaction guidance
```

One PR, one topic. In the description, state what changed, how it was verified, and the impact area (policy / tool filtering / settings UI / memory / build & release / docs only).

## Review expectations

This is a personal project: replies may be slow, no release cadence is promised, and a PR may need a rebase or split. Review prioritizes **security & privacy** and **artifact consistency** — please include evidence for both in your PR description.

## License

Contributions are licensed under this repository's MIT license (inbound = outbound). No CLA, no copyright assignment.

Changes under `packages/dsh-meow-scope/**` are increments on top of the upstream fork and are additionally governed by the upstream MIT license in [`packages/dsh-meow-scope/LICENSE`](packages/dsh-meow-scope/LICENSE); please explain the reason for the change in your PR so it can be traced.

## Code of conduct and security

- Code of conduct: [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)
- Security issues: **do not open a public issue**; use the private channel in [SECURITY.md](SECURITY.md).

## Where to read more

| Doc | Content |
|---|---|
| [docs/architecture.md](docs/architecture.md) | Request lifecycle, module map, data files, where to change what |
| [docs/development.md](docs/development.md) | Repository layout, build chain, embedding memory, tests, npm release |
| [docs/ui-api.md](docs/ui-api.md) | Settings page ↔ Host HTTP API v1 contract |
| [packages/dsh-meow-scope/src/prompts/README.md](packages/dsh-meow-scope/src/prompts/README.md) | Prompt packs: adding a language, editing rules |
