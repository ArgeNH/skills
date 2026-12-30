# Changelog

All notable changes to `ArgeNH/skills` are documented in this file.

## [Unreleased]

### Added
- **`configuring-agent-workflow`**: optional one-worktree-per-task policy, with `scripts/clean-worktrees.py` to delete the worktree and local branch of tasks confirmed as merged into the target branch.
- `GLOSSARY.md` with the terms *task*, *task worktree*, *target branch* and *merged task*.
- **`making-launch-videos` skill** (`skills/making-launch-videos/SKILL.md`): script, frame-by-frame capture of the running app, Gemini narration, HyperFrames edit and measured 9:16 and 4:5 exports, with `scripts/check-launch-video.mjs`.
- `CONTRIBUTING.md` and `CHANGELOG.md` with contribution guidelines, AI-assisted issue rules, and release history.
- Updated `.githooks/pre-commit` and `.github/workflows/check.yml` to run both `scripts/check.mjs` and `scripts/check-workflow-skill.mjs`.

### Changed
- **`configuring-agent-workflow`**: recommend one branch per task in the current checkout. Worktrees are now opt-in, and the interview says that each one is another copy of the project's files.
- Moved every skill into `skills/`. Update links or copies that point to the old folders at the repo root.
- **`reviewing-app-flows`**: the closing chat message is no longer limited to two lines.

### Fixed
- **`configuring-agent-workflow`**: the `Stop` hook now works when the session is in a subfolder.
- **`configuring-agent-workflow`**: new task branches no longer track the target branch.
- **`configuring-agent-workflow`**: recommend Codex `approval_policy = "on-request"` when the agent commits, because `.git` is read-only under `workspace-write`.
- **`configuring-agent-workflow`**: the force-push deny rule no longer blocks pushing branches whose name contains `-f`, such as `worktree-fix-login`.

## 2026-12-21

### Added
- **`configuring-agent-workflow` skill** (`configuring-agent-workflow/SKILL.md`):
  - 5-phase agent-agnostic workflow setup and audit (Inspect → Interview → Preview → Apply → Verify).
  - Structured 4-block interview covering local, cloud (GitHub, Bitbucket, GitLab, Linear, Jira), and hybrid task sources, execution cadence, Git commit/push policy, and security guardrails.
  - Progressive-disclosure references (`interview-guide.md`, `agents-md-template.md`, `adapters.md`) for universal `AGENTS.md` + `CLAUDE.md` linking and optional Claude Code / Codex adapters.
  - Zero-dependency Python 3 `Stop` hook (`scripts/stop-gate.py`) with `stop_hook_active` loop protection and JSON config (`.claude/hooks/stop-gate.json`).
  - Automated validation suite in `scripts/check-workflow-skill.mjs`.
- `.gitignore` excluding local `/docs/` notes and `.DS_Store`.

### Changed
- **`reviewing-app-flows`**: cite exact source lines, certainty (`proven`, `confirmed`, `risk`, `documented`), and branch/production scope for each failure.

## 2026-12-17

### Added
- **`reviewing-app-flows` skill** (`reviewing-app-flows/SKILL.md` and `report-template.html`):
  - End-to-end user flow review with BPMN-style diagrams, heat map by severity, cross-flow checks, and recommended improvements.
  - Refutation step for `critical` and `high` findings, misuse and error-path checks, and light/dark theme toggle.
  - Helper script `reviewing-app-flows/logic.py` for extracting logic from React screens without markup.
  - Automated report verification (`scripts/check.mjs`), pre-commit hook (`.githooks/pre-commit`), GitHub Actions workflow (`.github/workflows/check.yml`), and evaluation fixture (`evals/shop`).
- Repository `README.md` and MIT `LICENSE`.
