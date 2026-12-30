# AGENTS.md & TASKS.md Templates

Assemble `AGENTS.md` using only the blocks matching the user's interview answers. Write in the user's language (English or Spanish). Keep the final `AGENTS.md` **under 150 lines** (strict cap: 200 lines).

**Merge rule for existing repos:** Read any existing `AGENTS.md` or `CLAUDE.md` first. Preserve project-specific architecture notes, pitfalls, and commands; add or update only the workflow, verification, and Git/security sections. If existing docs exceed 180 lines, suggest moving folder-specific rules into `.claude/rules/<area>.md`.

---

## Modular `AGENTS.md` Skeleton

```markdown
# AGENTS.md

## Verification Commands
Run these before marking any task done or committing:
- `<real test command>`
- `<real lint / typecheck command>`
- `<real build command if applicable>`

## Task Workflow
<!-- Insert ONE of: Local, Cloud, or Hybrid block below -->

## Branches
<!-- Insert ONE of: Branch block (5A) or Worktree block (5B, titled "Worktrees"); drop this section for 5C -->

## Turn-Closing Cadence
<!-- Insert ONE of: Continuous, Guided, or Conservative block below -->

## Git & Security Policy
<!-- Insert selected Git + Security block below -->
```

---

## Task Source Blocks (pick one)

### Local (`TASKS.md` or existing plan path)
```markdown
- Source of truth: `<TASKS.md>` using `[ ]` todo, `[~]` in progress, `[x]` done, `[!]` blocked.
- Start each session by reading `<TASKS.md>` and `git status` + `git log -n 5 --oneline`.
- Keep at most one task marked `[~]` at a time <with worktrees: per worktree>. Mark `[x]` only after verification commands pass.
- If blocked, mark `[!]` with the exact blocker and what decision is needed.
```

### Cloud (GitHub / Bitbucket / GitLab / Linear / Jira)
```markdown
- Source of truth: `<GitHub Issues / Bitbucket / GitLab / Linear / Jira>` via `<gh CLI / glab / MCP server>`.
- Start each session by checking the active issue/branch and `git status`.
- Reference the issue ID in commits and update the issue status/comment when a task finishes.
- If the tracker CLI or MCP is unavailable or unauthenticated, report the exact missing command/auth and pause instead of guessing.
```

### Hybrid (Cloud + Local handoff)
```markdown
- Source of truth for backlog: `<Cloud tracker>` via `<CLI / MCP>`.
- Local handoff state: `<TASKS.md>` tracks the current slice (`[ ]`, `[~]`, `[x]`, `[!]`) and links each item to its cloud issue ID so new sessions resume without re-explaining context.
- Keep `<TASKS.md>` updated at the end of every completed task.
```

---

## Branch Block (only if 5A was chosen)

Without a remote, use `<target>` instead of `origin/<target>` and drop the fetch. With 3C, the user commits before the next branch is created.

```markdown
- **One branch per task**, in this checkout. Don't create worktrees unless asked. Never commit on `<target>`. Reuse the task's branch if it exists.
- **Create:** with a clean working tree, run `git fetch origin <target>` and `git switch --no-track -c <type>/<task> origin/<target>`. If there are uncommitted changes you didn't make, stop and ask.
- **Dependent tasks:** a task that needs another unmerged task is blocked. Take an independent one, or stop and say so. Do not stack branches unless asked.
- **Merging:** the user merges. Merge only when explicitly asked.
- **Clean up:** at session start, delete each local task branch confirmed as merged into `<target>` (e.g. `gh pr view <branch> --json state`) with `git branch -d`. If Git refuses, keep it and say so. Never use `-D`, and never delete remote branches.
```

---

## Worktree Block (only if 5B was chosen)

Drop the install, `.worktreeinclude`, `TASKS.md`, or Claude Code parts that do not apply. Without a remote, use `<target>` instead of `origin/<target>` and drop the fetch.

```markdown
- **One worktree per task:** never change files in the main checkout. Any task that changes files, whatever its size, gets its own worktree and branch, named after the task ID or slug. Reuse the worktree if the task already has one. Reading or answering questions needs none.
- **Create:** from the main checkout, run `git fetch origin <target>` and `git worktree add --no-track .worktrees/<task> -b <type>/<task> origin/<target>`. Claude Code uses `.claude/worktrees/<task>` instead, then enters that path.
- **Prepare:** copy the files listed by `git ls-files --others --ignored --exclude-from=.worktreeinclude` in the main checkout to the same paths in the worktree, then run `<install command>`. Never commit them.
- **Work in progress:** run `git worktree list` before picking a task, and skip any task that already has a worktree or branch even if it still shows `[ ]`. Update `<TASKS.md>` inside the task's worktree, as part of its commits.
- **Dependent tasks:** a task that needs another unmerged task is blocked. Take an independent one, or stop and say so. Do not stack branches unless asked.
- **Merging:** the user merges. Merge only when explicitly asked.
- **Clean up:** run `python3 scripts/clean-worktrees.py --target <target>` from the main checkout at session start, before creating a worktree, and after a merge you made. Report what it kept and why. Never delete a kept worktree by hand or with `--force`.
```

---

## Cadence Blocks (pick one)

### Continuous (Autopilot)
```markdown
- Complete the current task, run all verification commands, update task state, and apply the Git policy below.
- Immediately start the next unblocked task without asking for confirmation <with 5A: on its own new branch; with 5B: in its own new worktree>.
- Stop only when: (1) all tasks in scope are done, (2) a product/architecture decision is genuinely ambiguous, or (3) verification fails and cannot be resolved cleanly. When stopping, state the exact blocker and next option in 3 lines.
```

### Guided without Friction
```markdown
- Complete the current task, run all verification commands, update task state, and apply the Git policy below.
- End every turn with:
  1. What was completed and verified (1-2 lines).
  2. Commit/push status.
  3. **Next task:** `<ID/title>` — one-line summary of the first step, ready for `"ok"` to proceed.
```

### Conservative
```markdown
- Complete the current task, run all verification commands, and report what changed plus verification output.
- Wait for the user's next instruction before starting another task.
```

---

## Git & Security Block (tailor to answers)

```markdown
- **Policy:** `<Auto-commit and auto-push per verified task on the working branch | Auto-commit per verified task; push manually | Propose diff and commit message only>`.
- **Commit format:** `<Conventional Commits (feat:, fix:, chore:) | Match recent git log style>`, atomic per task.
- **Verification gate:** Run all Verification Commands first; never commit or push while checks fail.
- **Protected branches (`<main, master, ...>`):** Never push directly to protected branches. Never run `git push --force`, `git push -f`, or `git reset --hard`.
- **Secrets:** Never stage or commit `.env*`, API keys, tokens, or private key files. Check `git status` before committing.
```

---

## Minimal `TASKS.md` Starter (only for Local or Hybrid if none exists)

```markdown
# Tasks

Legend: `[ ]` todo · `[~]` in progress · `[x]` done · `[!]` blocked

## Active
- [ ] Example task — verify with `<real verify command>`

## Done
```
