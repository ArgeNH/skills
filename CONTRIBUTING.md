# Contributing to `ArgeNH/skills`

Thanks for helping improve these skills. This repo follows the open [Agent Skills](https://agentskills.io) format so every skill works across Claude Code, Codex, and other `SKILL.md`-compatible agents.

## Where Each Request Goes

| What you have | Where to open it |
|---|---|
| A bug in an existing skill or helper script | **Bug Issue** |
| An improvement to an existing skill | **Issue** |
| A proposal for a new skill | **Issue** (open it before writing a large PR) |
| A usage question ("how do I...?") | **Issue / Discussion (Q&A)** |

## Issues Written with AI

You are welcome to use a coding agent to draft an issue, but you own what gets posted:

- **One problem per issue.** Split unrelated findings from the same session into separate issues.
- **Keep it short.** If it does not fit on one screen, trim it.
- **Repro first.** Put the exact steps, prompt, or output that shows the problem before any analysis.
- **Describe the problem, not a full rewrite.** Do not paste a rewritten `SKILL.md` or giant spec into an issue.
- **Check the target repository.** Make sure your agent is not filing tickets for *your own* project inside `ArgeNH/skills`.

## Pull Requests

Small, focused pull requests are welcome.

### 1. Local Setup

Enable the repository's pre-commit hook so checks run automatically before every commit:

```bash
git config core.hooksPath .githooks
```

### 2. Skill Standards

When adding or editing a skill:

- **Directory & frontmatter:** Place the skill in `skills/<skill-name>/SKILL.md` using lowercase hyphenated names. Frontmatter must include `name` (matching the folder) and `description` (≤ 1024 characters, stating what the skill does and when to trigger it).
- **Progressive disclosure:** Keep `SKILL.md` concise. Move large templates, schemas, or branch-specific guidance into `references/` and executable helpers into `scripts/`.
- **Zero-dependency scripts:** Prefer Python 3 stdlib or Node.js stdlib so skills work out of the box with no package install step.
- **Agent-agnostic by default:** Avoid locking core instructions to a single tool; isolate tool-specific config (Claude Code, Codex, etc.) into optional adapters.
- **Keep docs updated:** Update [README.md](README.md) (skills table + install command) and add an entry under `[Unreleased]` in [CHANGELOG.md](CHANGELOG.md).

### 3. Verification Before Opening a PR

Run all checks locally and make sure they pass:

```bash
node scripts/check.mjs
node scripts/check-workflow-skill.mjs
node scripts/check-launch-video.mjs
```

- `scripts/check.mjs` renders the `reviewing-app-flows` report in headless Chrome and checks its output.
- `scripts/check-workflow-skill.mjs` validates `configuring-agent-workflow` frontmatter, references, JSON snippets, and `stop-gate.py` and `clean-worktrees.py` behavior.
- `scripts/check-launch-video.mjs` validates `making-launch-videos` frontmatter, references, scripts, and its timing, caption, and audio logic (no network, key, or ffmpeg needed).
- If you change instructions in `skills/reviewing-app-flows/SKILL.md`, also run the evals described in [evals/README.md](evals/README.md).
- If you add a new skill with scripts or templates, add a matching check script in `scripts/` and wire it into `.githooks/pre-commit` and `.github/workflows/check.yml`.

### 4. Commits

Use concise [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, `chore:`), e.g.:

```text
feat: add <skill-name> skill
fix: handle missing config in stop-gate.py
docs: update changelog for new skill
```
