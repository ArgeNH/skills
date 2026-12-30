#!/usr/bin/env python3
"""Claude Code Stop hook for configuring-agent-workflow.

Reads Claude Code's Stop hook JSON payload from stdin and optional repo config
from <cwd>/.claude/hooks/stop-gate.json. Fails open on missing/invalid input
and always exits 0 when stop_hook_active is true to prevent infinite loops.
"""

from __future__ import annotations

import json
import os
import re
import subprocess
import sys
from pathlib import Path

IN_PROGRESS_RE = re.compile(r"^\s*[-*]\s*\[\s*~\s*\]|\bstatus\s*:\s*in_progress\b", re.IGNORECASE)


def load_stdin_payload() -> dict | None:
    try:
        raw = sys.stdin.read()
        if not raw or not raw.strip():
            return None
        data = json.loads(raw)
        return data if isinstance(data, dict) else None
    except Exception:
        return None


def load_config(cwd: Path) -> dict | None:
    cfg_path = cwd / ".claude" / "hooks" / "stop-gate.json"
    if not cfg_path.is_file():
        return None
    try:
        data = json.loads(cfg_path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else None
    except Exception:
        return None


def check_git_clean(cwd: Path) -> str | None:
    try:
        res = subprocess.run(
            ["git", "status", "--porcelain"],
            cwd=cwd,
            capture_output=True,
            text=True,
            timeout=15,
        )
    except Exception:
        return None
    if res.returncode != 0:
        return None
    lines = [line.strip() for line in res.stdout.splitlines() if line.strip()]
    if not lines:
        return None
    preview = ", ".join(lines[:5])
    extra = f" (+{len(lines) - 5} more)" if len(lines) > 5 else ""
    return (
        f"Uncommitted changes remain in the repository ({preview}{extra}). "
        "Verify your work and commit/push according to AGENTS.md before stopping, "
        "or explain why changes must stay uncommitted."
    )


def check_tasks_in_progress(cwd: Path, tasks_path: str) -> str | None:
    path = cwd / tasks_path
    if not path.is_file():
        return None
    try:
        lines = path.read_text(encoding="utf-8").splitlines()
    except Exception:
        return None
    active = [line.strip() for line in lines if IN_PROGRESS_RE.search(line)]
    if not active:
        return None
    preview = "; ".join(active[:3])
    return (
        f"In-progress task(s) remain open in {tasks_path}: {preview}. "
        "Finish and mark them [x] (done), or mark them [!] (blocked) with the reason before stopping."
    )


def check_verify_cmd(cwd: Path, cmd: list[str] | str, timeout_sec: int) -> str | None:
    try:
        res = subprocess.run(
            cmd,
            cwd=cwd,
            shell=isinstance(cmd, str),
            capture_output=True,
            text=True,
            timeout=timeout_sec,
        )
    except subprocess.TimeoutExpired:
        return f"Verification command timed out after {timeout_sec}s. Fix or investigate before stopping."
    except Exception as exc:
        return f"Verification command could not run ({exc}). Check your verification setup before stopping."
    if res.returncode == 0:
        return None
    combined = ((res.stdout or "") + "\n" + (res.stderr or "")).strip()
    tail = combined[-600:] if combined else f"exit code {res.returncode}"
    return f"Verification command failed before stopping:\n{tail}"


def main() -> None:
    payload = load_stdin_payload()
    if payload is None:
        sys.exit(0)

    if payload.get("stop_hook_active") is True:
        sys.exit(0)

    cwd = Path(payload.get("cwd") or os.getcwd())
    # The session may sit in a subfolder; the config and the status belong to the worktree root.
    top = subprocess.run(["git", "rev-parse", "--show-toplevel"], cwd=cwd, capture_output=True, text=True)
    if top.returncode == 0:
        cwd = Path(top.stdout.strip())
    config = load_config(cwd)
    if config is None:
        sys.exit(0)

    reasons: list[str] = []

    if config.get("require_clean_git") is True:
        reason = check_git_clean(cwd)
        if reason:
            reasons.append(reason)

    if config.get("check_tasks_file") is True:
        tasks_path = str(config.get("tasks_path") or "TASKS.md")
        reason = check_tasks_in_progress(cwd, tasks_path)
        if reason:
            reasons.append(reason)

    verify_cmd = config.get("verify_cmd")
    if verify_cmd:
        timeout_sec = int(config.get("verify_timeout_sec") or 60)
        reason = check_verify_cmd(cwd, verify_cmd, timeout_sec)
        if reason:
            reasons.append(reason)

    if reasons:
        print(json.dumps({"decision": "block", "reason": "\n\n".join(reasons)}))
    sys.exit(0)


if __name__ == "__main__":
    main()
