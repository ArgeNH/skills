# Skills

Agent skills for Claude Code, Codex and other agents that support `SKILL.md`.

| Skill | What it does |
|---|---|
| [reviewing-app-flows](reviewing-app-flows/SKILL.md) | Reviews every user flow of an app and reports failures and improvements, with a diagram per flow. |

## Install

With the [skills CLI](https://github.com/vercel-labs/skills) (needs Node.js):

```bash
npx skills add ArgeNH/skills --skill reviewing-app-flows
```

Add `-g` to install it for all your projects.

Or by hand, with Git:

```bash
git clone https://github.com/ArgeNH/skills.git argenh-skills
mkdir -p ~/.claude/skills
cp -R argenh-skills/reviewing-app-flows ~/.claude/skills/
```

That is the Claude Code folder. For Codex and other agents that read it, use `~/.agents/skills` instead.

## Use

Open a new session in the project you want to review and ask:

> Review all the flows of this app

In Claude Code you can also type `/reviewing-app-flows`.

## What you get

- A summary with the verdict and the number of failures and improvements.
- One section per flow, with a BPMN-style diagram that marks the steps with failures.
- Short findings: what happens and how to fix it, without code or file names.
- A list of what could not be verified.

The report is an artifact if your agent can publish them, or a local HTML file if not. It is written in your language; section labels come in English and Spanish.

The skill tells the agent not to change your repository. It reviews by reading the code, so it does not replace testing the app.

## License

[MIT](LICENSE)
