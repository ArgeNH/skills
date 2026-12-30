# Agent Adapters Reference

Load this file during **Phase 4 (Apply)** only when the user selected the Claude Code or Codex adapter, or when setting up `CLAUDE.md`, `.gitignore`, or worktrees.

---

## 1. Universal `CLAUDE.md` Link & `.gitignore`

- **Symlink (preferred on macOS/Linux):**
  - If `CLAUDE.md` does not exist: run `ln -s AGENTS.md CLAUDE.md`.
  - If `CLAUDE.md` already exists and is a regular file: merge its unique rules into `AGENTS.md` (with user approval in Phase 3), remove the duplicate file, and create the symlink.
  - **Fallback** (if symlink creation fails, e.g., restricted Windows environment): write a 1-line `CLAUDE.md` containing `@AGENTS.md`.
- **`.gitignore` (when Personal / `.local` scope is selected):**
  Append only missing lines:
  ```gitignore
  .claude/settings.local.json
  CLAUDE.local.md
  ```
- **Worktrees (when 5B is selected, for any agent):**
  1. Copy `<this-skill>/scripts/clean-worktrees.py` to `scripts/clean-worktrees.py` and commit it with the rest of the setup, so every worktree has it.
  2. Append only missing lines to `.gitignore`. Without them, the main checkout always looks dirty and the `Stop` hook blocks every turn:
     ```gitignore
     .worktrees/
     .claude/worktrees/
     ```
  3. Write the confirmed local files to `.worktreeinclude` (`.gitignore` syntax, committed). With Personal scope, add `.claude/settings.local.json` and `CLAUDE.local.md`, or new worktrees lose those permissions and hooks. Claude Code reads this file for worktrees it creates itself; the `AGENTS.md` rule covers the rest.

---

## 2. Claude Code Adapter (`.claude/settings.json` or `.claude/settings.local.json`)

**Merge rule:** If the target settings file already exists, parse it as JSON and merge into `permissions.allow`, `permissions.deny`, `permissions.ask`, and `hooks` without deleting unrelated user keys. Remember: **`deny` always overrides `allow`**.

### Permissions by Git Policy

#### Auto-commit + Auto-push (3A)
```json
{
  "permissions": {
    "allow": [
      "Bash(git status)",
      "Bash(git diff:*)",
      "Bash(git log:*)",
      "Bash(git add *)",
      "Bash(git commit *)",
      "Bash(git push *)"
    ],
    "deny": [
      "Bash(git push --force*)",
      "Bash(git push * --force*)",
      "Bash(git push -f*)",
      "Bash(git push * -f*)",
      "Bash(git push origin main*)",
      "Bash(git push origin master*)",
      "Bash(git reset --hard*)"
    ]
  }
}
```
*(Add extra `Bash(git push origin <branch>*)` entries for any additional protected branches named by the user.)*

#### Auto-commit only, manual push (3B)
```json
{
  "permissions": {
    "allow": [
      "Bash(git status)",
      "Bash(git diff:*)",
      "Bash(git log:*)",
      "Bash(git add *)",
      "Bash(git commit *)"
    ],
    "ask": [
      "Bash(git push*)"
    ],
    "deny": [
      "Bash(git push --force*)",
      "Bash(git push * --force*)",
      "Bash(git push -f*)",
      "Bash(git push * -f*)",
      "Bash(git reset --hard*)"
    ]
  }
}
```

### Branch Permissions (5A)

Merge these on top of the Git policy above:
```json
{
  "permissions": {
    "allow": [
      "Bash(git fetch *)",
      "Bash(git switch --no-track -c *)",
      "Bash(git branch -d *)"
    ]
  }
}
```

### Worktree Permissions (5B)

Merge these on top of the Git policy above. The script checks the merge itself, so do not allow `git branch -D` or `git worktree remove`:
```json
{
  "permissions": {
    "allow": [
      "Bash(git fetch *)",
      "Bash(git worktree list*)",
      "Bash(git worktree add *)",
      "Bash(python3 scripts/clean-worktrees.py *)"
    ],
    "deny": [
      "Bash(git worktree remove *--force*)",
      "Bash(git worktree remove * -f*)",
      "Bash(git worktree remove -f*)"
    ]
  }
}
```
Worktrees go in `.claude/worktrees/` because Claude Code asks for approval before entering one anywhere else.

### `Stop` Hook (Anti-Stalling Gate)

1. Copy `<this-skill>/scripts/stop-gate.py` to `.claude/hooks/stop-gate.py` and mark executable (`chmod +x`).
   The script always checks `stop_hook_active` on `stdin` and exits `0` immediately when `true` so it cannot enter an infinite loop.
2. Write `.claude/hooks/stop-gate.json` matching the user's choices:
```json
{
  "require_clean_git": true,
  "check_tasks_file": true,
  "tasks_path": "TASKS.md",
  "verify_cmd": null,
  "verify_timeout_sec": 60
}
```
   - Set `require_clean_git` to `true` only when the user chose auto-commit (3A or 3B).
   - Set `check_tasks_file` to `true` only when using local or hybrid `TASKS.md`.
   - Set `verify_cmd` to a fast command (array or string, e.g. `["npm", "test"]`) only if the user explicitly wants the `Stop` hook to re-run verification automatically; otherwise keep `null` so verification stays fast and under agent control.
3. Register the hook in `.claude/settings[.local].json`. Keep `$CLAUDE_PROJECT_DIR`: with a relative path, Python exits 2 from a subfolder, which blocks the stop:
```json
{
  "hooks": {
    "Stop": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "python3 \"$CLAUDE_PROJECT_DIR/.claude/hooks/stop-gate.py\""
          }
        ]
      }
    ]
  }
}
```

### Optional `Notification` Hook (macOS / Linux)

Add under `hooks.Notification` only if the user opted in:
- **macOS:**
```json
{
  "hooks": {
    "Notification": [
      {
        "matcher": "",
        "hooks": [
          {
            "type": "command",
            "command": "osascript -e 'display notification \"Agent needs your attention\" with title \"Claude Code\"'"
          }
        ]
      }
    ]
  }
}
```
- **Linux (`notify-send`):** replace the command with `notify-send "Claude Code" "Agent needs your attention"`.

---

## 3. Codex CLI Adapter (`.codex/config.toml`)

**Important:** Use only `"on-request"` or `"never"` for `approval_policy` (legacy/retired policy values cause Codex startup errors).

- **Any auto-commit policy (3A, 3B), task branches or worktrees (5A, 5B), or Guided / Conservative (2B, 2C):**
```toml
sandbox_mode = "workspace-write"
approval_policy = "on-request"
```

- **Continuous with manual Git on the current branch (2A + 3C + 5C):**
```toml
sandbox_mode = "workspace-write"
approval_policy = "never"
```

**Why auto-commit and worktrees need `"on-request"`:** Codex documents `.git` as read-only under `workspace-write`, including the Git directory a worktree points to. `git commit` and `git worktree add` write there, so with `"never"` they are expected to fail instead of prompting. Tell the user that this means approval prompts in Codex.

**Sandbox note to share with the user:** Under `sandbox_mode = "workspace-write"`, network access (including `git push`) may be restricted by the sandbox; with `approval_policy = "never"`, blocked network commands fail instead of prompting. Tell the user clearly if they need to enable network access or use `"on-request"` for `git push` in Codex.
