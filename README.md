# Skills

Agent skills for Claude Code, Codex and other agents that support `SKILL.md`.

| Skill | What it does |
|---|---|
| [reviewing-app-flows](skills/reviewing-app-flows/SKILL.md) | Reviews every user flow of an app and reports failures and improvements, with a diagram per flow. |
| [configuring-agent-workflow](skills/configuring-agent-workflow/SKILL.md) | Configures or audits a repo's agent workflow (local/cloud tasks, anti-stalling cadence, safe git commit/push, one branch per task or optional worktrees with cleanup after merge, and optional Claude Code / Codex adapters). |
| [making-launch-videos](skills/making-launch-videos/SKILL.md) | Makes a narrated launch video of an app from its real screens, vertical and 4:5, with voice, captions and music. |

## Install

With the [skills CLI](https://github.com/vercel-labs/skills) (needs Node.js):

```bash
npx skills add ArgeNH/skills --skill reviewing-app-flows
npx skills add ArgeNH/skills --skill configuring-agent-workflow
npx skills add ArgeNH/skills --skill making-launch-videos
```

Add `-g` to install it for all your projects.

Or by hand, with Git:

```bash
git clone https://github.com/ArgeNH/skills.git argenh-skills
mkdir -p ~/.claude/skills
cp -R argenh-skills/skills/reviewing-app-flows ~/.claude/skills/
```

That is the Claude Code folder. For Codex and other agents that read it, use `~/.agents/skills` instead.

## Use

Open a new session in the project you want to review and ask:

> Review all the flows of this app

In Claude Code you can also type `/reviewing-app-flows`.

## What you get

- A summary with the verdict and a heat map of failures per flow: critical, high, medium and low.
- Failures that only show up between flows, such as deleting something that another flow still uses.
- What to fix first, and the improvements most worth making.
- One section per flow, with a BPMN-style diagram that colors the steps with failures.
- Short findings in plain words: what happens and a suggested fix, with the lines that cause it, how certain it is and which versions have it.
- A list of what could not be verified.

The report is an artifact if your agent can publish them, or a local HTML file if not. It is written in your language; section labels come in English and Spanish.

The skill tells the agent not to change your repository. It reviews by reading the code, so it does not replace testing the app.

## Contribute

See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines and [CHANGELOG.md](CHANGELOG.md) for release history.

`node scripts/check.mjs` renders the `reviewing-app-flows` report in headless Chrome and checks it. `node scripts/check-workflow-skill.mjs` validates `configuring-agent-workflow` and its `stop-gate.py` and `clean-worktrees.py` scripts. `node scripts/check-launch-video.mjs` checks the timing, captions and audio logic of `making-launch-videos`. To run checks before every commit:

```bash
git config core.hooksPath .githooks
```

When you change the instructions in `SKILL.md`, also run the [evals](evals/README.md).

## License

[MIT](LICENSE)
