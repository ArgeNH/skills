---
name: reviewing-app-flows
description: Use when the user wants every flow or user journey of an app reviewed for failures and improvements, in any stack (web, mobile, API, desktop, CLI). Triggers - "review all flows", "audit the app", "app flow audit", "what is broken in this app", "failures and improvements", "user journey review". Not for reviewing a diff or PR, nor for one known bug.
---

# Reviewing App Flows

A flow is one user goal from start to finish (sign up, pay, export), not a file or a screen.
**Core principle:** map every flow cheaply first; then read only each flow's own path.

The review is read-only: the repository stays exactly as it was.

## 1. Map (without opening code)

1. Read the README and the dependency manifest to learn the stack.
2. Count files per folder with `rg --files` (it respects `.gitignore`; without `rg`, use `git ls-files`).
3. Find the entry points, only the kinds that apply, and trim all output (`cut -c1-160 | head -80`; if it gets cut off, continue folder by folder):

| App | Entry point |
|---|---|
| File-based routes | File names of pages or screens |
| Declared routes, API | Route registration, controllers |
| Mobile, desktop | Navigators, windows, deep links |
| Actions that write data | Server actions, mutations, database functions |
| CLI, processes | Commands, scheduled jobs, queues, webhooks |

4. Write the **complete** list of flows, ordered by risk: money, access and data first.

## 2. Verify each flow

Follow entry → logic → storage or external service → response. Locate with `rg -n` and read only that range; read shared parts (session, HTTP client, validation) once. Check:

- **Input:** validation and permissions, on the server too.
- **States:** loading, empty and retry.
- **Errors:** follow each one from where it occurs to the screen. The user learns what happened and what to do next; an error that is swallowed, only logged or shown as success is a failure.
- **Data:** double submit, concurrency, partial saves, loss.
- **Exit:** clear confirmation, no dead ends.
- **Misuse:** try on paper to skip a step, repeat it, do it out of order, and abandon halfway. The server refuses the first three where they cause harm, and abandoning leaves nothing half done.

A **failure** requires having read the path that causes it, including the layer that could prevent it (server, database rules). When something is defined several times, as in migrations, the latest version counts. Whatever you could not confirm goes in `unverified`, and so do flows you did not review.

**Refute every `high` failure before reporting it.** Assume it is wrong and search for what would prevent it: callers, middleware, database constraints and triggers, the external service's own guarantees. Then:

- Found a guard that covers it: drop the finding.
- Found none, and the path is fully read: report it.
- Part of the path is out of reach: move it to `unverified` and say what is missing.

Run the app only if it is already running or the user asks.

## 3. Findings

Each finding is two sentences of up to 90 characters, in the words of the app's user (screen, action, consequence):

- `what`: what happens. "Pressing Pay twice charges twice."
- `fix`: what to do. "Disable the button and accept one charge per order."
- `step`: number of the diagram step where it happens, if any.

Merge findings that share a cause. A healthy flow has `findings: []`.

## 4. Diagram

Each flow has `steps`, its real path as you read it; the template draws it BPMN-style, with one lane per actor. Use 3 to 8 steps, with texts of up to 40 characters:

- **Task:** `["Actor", "action"]`
- **Decision:** `["Actor", "question?", "what happens if no"]`. "Yes" continues to the next step.

Actors: whoever takes part, always under the same name (User, App, Bank).

## 5. Report

Use `report-template.html` (next to this file) without reading it: it already has the design and sections. Write only the data, in the user's language (`lang`: `en` or `es` sets the labels), and save the result in the temp folder:

```bash
OUT="$(mktemp -d)/index.html"
{ cat "<this skill's folder>/report-template.html"; cat <<'DATA'
<script>render({
  "lang": "en", "app": "Name", "date": "YYYY-MM-DD",
  "verdict": "Conclusion in one sentence of up to 90 characters.",
  "flows": [
    { "name": "Pay for an order", "summary": "From cart to receipt.",
      "steps": [["User", "Presses Pay"], ["App", "In stock?", "Says it sold out"], ["Bank", "Charges"], ["App", "Shows the receipt"]],
      "findings": [
        { "type": "bug", "severity": "high", "step": 1, "what": "…", "fix": "…" },
        { "type": "improvement", "severity": "low", "what": "…", "fix": "…" }
      ] }
  ],
  "unverified": ["Receipt emails: they depend on an external service."]
})</script>
DATA
} > "$OUT"; echo "$OUT"
```

`severity`: `high` (money, access, data or a blocked flow), `medium` (there is a workaround), `low` (annoyance). Inside texts, write `<` as `\u003c`.

**Delivery:** if you have a tool that publishes artifacts, publish that file and give the link. Otherwise, give the full path of the HTML.
In the chat: link or path, total failures and improvements, and the most severe one. Two lines at most.
