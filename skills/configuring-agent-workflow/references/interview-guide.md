# Interview Guide

Use this guide during **Phase 2 (Interview)**. Ask in the user's language (English or Spanish).

**Rules for a sharp interview:**
- Pre-fill everything already detected in Phase 1 (stack, verification commands, remote host, default branch, existing files) so the user only confirms or overrides it.
- If the agent environment supports structured multi-choice prompts, present these 5 blocks with it, split over as many prompts as its question limit needs. Otherwise, present all 5 blocks concisely in a single message with clear lettered options so the user can answer in one reply (e.g. `1A, 2A, 3A, 4: defaults, 5A`).
- Never enable autonomous push, continuous execution, hook gates, or worktree cleanup without explicit user selection.

---

## Block 1 — Task Source (Where tasks live)

State what Phase 1 found (e.g., existing `TASKS.md`/plan files, detected GitHub/Bitbucket/GitLab remote, available CLI like `gh` or `glab`) and ask:

- **1A. Local (`TASKS.md` or existing plan file):** Tasks are tracked in-repo using `[ ]` todo, `[~]` in progress, `[x]` done, `[!]` blocked. Best for offline/fast loops and session handoffs.
- **1B. Cloud tracker (GitHub, Bitbucket, GitLab, Linear, Jira):** Agent reads/updates tasks via the repo's CLI (`gh`, `glab`, Bitbucket CLI) or configured MCP server. Ask which tracker and interface (CLI vs MCP) to reference.
- **1C. Hybrid (Cloud + Local handoff):** Cloud issues are the source of truth; a lightweight local `TASKS.md` tracks the active slice and session state so context resets never lose progress.

## Block 2 — Execution Cadence (Anti-stalling)

Ask how the agent should behave when a task finishes and passes verification:

- **2A. Continuous (Autopilot):** Finish task → verify → apply Git policy → immediately start the next unblocked task. Stop only on a real blocker, ambiguous product decision, failed verification that cannot be resolved, or empty backlog.
- **2B. Guided without friction:** Finish task → verify → apply Git policy → always end the turn with a 3-line summary plus the exact next recommended task and first step, ready for a one-word `"ok"` to continue.
- **2C. Conservative:** Finish task → verify → report result and wait for the next instruction.

## Block 3 — Git Policy (Commit & Push)

Ask what the agent is allowed to do after verification passes:

- **3A. Auto-commit + auto-push per task** on the working branch (no confirmation prompt per task).
- **3B. Auto-commit only** per task (user runs `git push` manually).
- **3C. Manual Git** (agent proposes diff and commit message only).

Also confirm two quick details (only if 3A or 3B is selected):
- **Commit format:** Conventional Commits (`feat:`, `fix:`, `chore:`) *(default)* or free-form matching recent `git log`.
- **Branch rule:** Feature/working branches only *(recommended default)* or allow commits on the current branch even if it is the default branch. Skip this question if 5A or 5B is selected: each task then has its own branch.

## Block 4 — Security Parameters, Scope & Agent Adapters

Present the detected defaults and ask the user to confirm or adjust:

1. **Protected branches:** Confirm detected protected branches (e.g., `main`, `master`, `production`). Direct push to protected branches, `git push --force` / `-f`, and `git reset --hard` are **blocked by default**.
2. **Mandatory verification gate:** Confirm the exact detected commands (e.g., `npm test`, `npm run lint`, `pnpm tsc --noEmit`) that **must pass** before any commit or push. If verification fails, commit/push is prohibited.
3. **Secret protection:** Never stage or commit `.env*`, credentials, private keys, or tokens *(always on)*.
4. **Configuration scope:**
   - **Shared (committed to repo):** Team-wide `AGENTS.md` and shared tool settings.
   - **Personal (`.local` + `.gitignore`):** Keep `AGENTS.md` shared, but put personal auto-push permissions/hooks in `.claude/settings.local.json` and `CLAUDE.local.md` (gitignored).
5. **Target agents / adapters:**
   - **Universal core (always):** `AGENTS.md` + `CLAUDE.md` symlink (or `@AGENTS.md` fallback).
   - **Claude Code adapter (optional):** Permissions (`allow`/`deny`) in `.claude/settings[.local].json`, optional `Stop` hook (`stop-gate.py`) to prevent stalling/uncommitted stops, optional `Notification` hook (macOS/Linux alert when human input is needed).
   - **Codex CLI adapter (optional):** `.codex/config.toml` (`sandbox_mode = "workspace-write"` + `approval_policy`).

## Block 5 — Task Isolation

Ask where the agent should work on each task:

- **5A. One branch per task, same folder** *(recommended)*: the agent switches branches in the current checkout. One task at a time, and nothing is duplicated on disk.
- **5B. One worktree per task:** every task that changes files gets its own worktree and branch, whatever its size. Say plainly that each worktree is **another folder with a copy of the project's files**, plus its own dependencies and build output. Worth it only to run several tasks or agents at the same time. Once the task is merged into the target branch, its worktree and local branch are deleted without asking. The remote branch is never touched.
- **5C. Current branch:** no worktrees and no task branches. Not compatible with a protected branch that is checked out.

If 5B is selected, confirm what Phase 1 detected:
- **Target branch:** the branch tasks are merged into (e.g. `main`, `develop`).
- **Install command:** what a fresh checkout needs before it works (e.g. `npm ci`), or none.
- **Local files to copy:** gitignored files a task needs (e.g. `.env`). They are listed in `.worktreeinclude` and never committed.

Tell the user that they do the merging: the agent merges only when explicitly asked. With 3C, they also commit inside the task's worktree.
