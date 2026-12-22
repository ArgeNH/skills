---
name: configuring-agent-workflow
description: Configure or audit a repository's agent workflow so coding agents stop stalling between tasks and handle git commit/push safely without repetitive prompts. Works across any agent (AGENTS.md + optional Claude Code and Codex adapters) with local or cloud tasks (GitHub, Bitbucket, GitLab, Linear, Jira). Triggers - "configure agent workflow", "setup repo for tasks", "auto commit and push", "agent keeps stalling", "audit AGENTS.md".
---

# Configuring Agent Workflow

Configure a repository for predictable, security-aware task execution across any coding agent.
**Core principle:** inspect the repo first, let the user choose every autonomy and security parameter, generate a concise universal core (`AGENTS.md`), and layer tool-specific permissions/hooks only for selected agents.

Write all user-facing messages and generated docs in the user's language (English or Spanish).

## 1. Inspect (read-only)

Gather real repo facts without modifying any file:

1. **Verification commands:** check `package.json`, `pyproject.toml`, `Makefile`, `Cargo.toml`, `go.mod`, or `.github/workflows/` for the exact `test`, `lint`, `typecheck`, and `build` commands.
2. **Git & remote:** check `git remote -v` (GitHub, Bitbucket, GitLab, or none) and the default/protected branch (`main`, `master`, `develop`).
3. **Existing agent setup:** check for `AGENTS.md`, `CLAUDE.md`, `.claude/settings.json`, `.claude/settings.local.json`, `.codex/config.toml`, `.claude/rules/`, `TASKS.md` (or existing plan files), and `.gitignore`.
4. **Cloud CLIs (optional):** check `command -v gh glab` only if a cloud remote is present.

**Done when:** you have the real verification commands, remote host, default branch, and list of existing config files.

## 2. Interview

Read [`references/interview-guide.md`](references/interview-guide.md) and run the 4-block interview pre-filled with Phase 1 findings:

1. **Task source:** Local (`TASKS.md` / existing plan), Cloud (GitHub, Bitbucket, GitLab, Linear, Jira via CLI or MCP), or Hybrid.
2. **Execution cadence:** Continuous (autopilot), Guided without friction (always propose next task ready for `"ok"`), or Conservative.
3. **Git policy:** Auto-commit + auto-push, Auto-commit only, or Manual — plus commit style and branch scope.
4. **Security, scope & adapters:** Protected branches, mandatory verification commands before commit/push, secret protection, shared vs personal (`.local`) scope, and which adapters to install (universal core only, Claude Code permissions/hooks, Codex `config.toml`).

Every autonomy and security choice must come from the user's explicit answer.

**Done when:** all 4 blocks are answered or explicitly accepted as defaults.

## 3. Preview & Confirm

Present a short preview before writing any file:

- Exact files to **create**, **merge** (stating what existing content is preserved), or **symlink**.
- Active **security guardrails** (protected branches, blocked destructive commands, mandatory verification commands, secret protection).
- Scope (committed vs `.gitignore`d personal overrides).

Wait for the user's confirmation before proceeding to Phase 4.

## 4. Apply

1. **Universal core:** read [`references/agents-md-template.md`](references/agents-md-template.md) and write or merge `AGENTS.md` keeping it **under 150 lines** (strict cap: 200). If an existing `AGENTS.md`/`CLAUDE.md` is bloated, preserve its real pitfalls/commands and suggest moving folder-specific rules to `.claude/rules/`.
2. **`CLAUDE.md` link:** create `ln -s AGENTS.md CLAUDE.md` (if `CLAUDE.md` had unique rules, merge them into `AGENTS.md` first). If symlinks fail on the platform, write a 1-line `CLAUDE.md` with `@AGENTS.md`.
3. **Local task tracker:** if Local or Hybrid was chosen and no tracker exists, create `TASKS.md` from the template.
4. **Agent adapters & `.gitignore`:** if Claude Code, Codex, or personal `.local` scope was selected, read [`references/adapters.md`](references/adapters.md) and apply only the selected pieces:
   - **Claude Code:** merge `permissions.allow`/`ask`/`deny` into `.claude/settings.json` or `.claude/settings.local.json`. If the `Stop` hook was selected, copy [`scripts/stop-gate.py`](scripts/stop-gate.py) to `.claude/hooks/stop-gate.py` (`chmod +x`), write `.claude/hooks/stop-gate.json` matching the user's answers, and register the hook. Register `Notification` hook if selected.
   - **Codex:** merge `sandbox_mode` and `approval_policy` (`"on-request"` or `"never"`) into `.codex/config.toml` and note any sandbox network caveat for `git push`.
   - **`.gitignore`:** append any personal `.local` paths that are not already ignored.

**Done when:** every previewed file is written/merged cleanly without clobbering unrelated settings.

## 5. Verify

Run these checks before finishing:

1. Confirm `AGENTS.md` exists and is under 200 lines (`wc -l AGENTS.md`).
2. Confirm `CLAUDE.md` resolves to `AGENTS.md` (valid symlink or `@AGENTS.md` import).
3. Parse every generated/modified JSON file (`python3 -m json.tool <file> >/dev/null`) and verify TOML syntax if `.codex/config.toml` was touched.
4. If `.claude/hooks/stop-gate.py` was installed, smoke-test the loop guard:
   ```bash
   printf '{"stop_hook_active": true}\n' | python3 .claude/hooks/stop-gate.py
   ```
   Confirm exit code `0` and empty stdout.

Report a concise summary of what is active, which security guardrails are enforced, and how to adjust or disable any piece.
