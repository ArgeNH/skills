#!/usr/bin/env python3
"""Remove the worktree and local branch of every task merged into its target branch.

Usage: clean-worktrees.py --target main [--dry-run]

Only looks inside .worktrees/ and .claude/worktrees/ of the main checkout. Any
doubt keeps the worktree and prints why. Remote branches are never touched.
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path

MANAGED_DIRS = (".worktrees", ".claude/worktrees")


def run(cmd: list[str], cwd: Path) -> subprocess.CompletedProcess:
    try:
        return subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, timeout=60)
    except (OSError, subprocess.TimeoutExpired) as exc:
        return subprocess.CompletedProcess(cmd, 1, "", str(exc))


def git(cwd: Path, *args: str) -> str:
    res = run(["git", *args], cwd)
    if res.returncode != 0:
        raise RuntimeError(res.stderr.strip() or f"git {args[0]} failed")
    return res.stdout


def list_worktrees(cwd: Path) -> list[dict[str, str]]:
    """The main checkout is always the first entry."""
    entries = []
    for block in git(cwd, "worktree", "list", "--porcelain").strip().split("\n\n"):
        entries.append({k: v for k, _, v in (line.partition(" ") for line in block.splitlines())})
    return entries


def fetch_target(main: Path, target: str) -> str:
    """Return the up-to-date ref of the target branch."""
    remotes = git(main, "remote").split()
    if not remotes:
        git(main, "rev-parse", "--verify", f"refs/heads/{target}")
        return target
    remote = "origin" if "origin" in remotes else remotes[0]
    git(main, "fetch", "--quiet", remote, f"+refs/heads/{target}:refs/remotes/{remote}/{target}")
    return f"{remote}/{target}"


def has_merged_pr(main: Path, branch: str, tip: str, target: str) -> bool:
    queries = (
        (["gh", "pr", "list", "--head", branch, "--state", "merged", "--json", "headRefOid,baseRefName"],
         "headRefOid", "baseRefName"),
        (["glab", "mr", "list", "--source-branch", branch, "--merged", "--output", "json"],
         "sha", "target_branch"),
    )
    for cmd, sha_key, base_key in queries:
        res = run(cmd, main)
        try:
            prs = json.loads(res.stdout) if res.returncode == 0 else []
        except ValueError:
            continue
        if any(pr.get(sha_key) == tip and pr.get(base_key) == target for pr in prs or []):
            return True
    return False


def is_merged_by_history(main: Path, branch: str, tip: str, target_ref: str) -> bool:
    # A branch with no commits of its own is also an ancestor of the target, so
    # the reflog must show that its tip came from a commit.
    log = git(main, "reflog", "show", "--format=%gs", f"refs/heads/{branch}", "--").splitlines()
    if not log or not log[0].startswith("commit"):
        return False
    return run(["git", "merge-base", "--is-ancestor", tip, target_ref], main).returncode == 0


def changed_local_file(main: Path, path: Path) -> str | None:
    """First copied local file (.env...) whose content exists only in this worktree."""
    include = main / ".worktreeinclude"
    if not include.is_file():
        return None
    files = git(path, "ls-files", "-z", "--others", "--ignored", f"--exclude-from={include}")
    for name in filter(None, files.split("\0")):
        try:
            same = (path / name).read_bytes() == (main / name).read_bytes()
        except OSError:
            same = False
        if not same:
            return name
    return None


def clean(main: Path, entry: dict[str, str], target: str, target_ref: str, dry_run: bool) -> str:
    path = Path(entry["worktree"]).resolve()
    if "locked" in entry:
        return "kept: locked"
    if not path.is_dir():
        return "kept: folder is missing, run `git worktree prune`"
    if path in (Path.cwd().resolve(), *Path.cwd().resolve().parents):
        return "kept: it is the current directory, run this from the main checkout"
    if "branch" not in entry:
        return "kept: detached HEAD"
    branch, tip = entry["branch"].removeprefix("refs/heads/"), entry["HEAD"]
    if branch == target:
        return "kept: it is on the target branch"

    by_pr = has_merged_pr(main, branch, tip, target)
    if not by_pr and not is_merged_by_history(main, branch, tip, target_ref):
        return f"kept: not confirmed as merged into {target}"

    status = git(path, "status", "--porcelain", "-z", "--ignored", "--untracked-files=normal").split("\0")
    if any(line and not line.startswith("!! ") for line in status):
        return "kept: merged, but has uncommitted changes"
    changed = changed_local_file(main, path)
    if changed:
        return f"kept: merged, but local file {changed} differs from the main checkout"

    ignored = [line[3:] for line in status if line]
    note = f"; ignored files deleted with it: {', '.join(ignored)}" if ignored else ""
    if dry_run:
        return f"would remove: merged into {target}{note}"
    if ignored:
        print(f"{path} ({branch}) deleting ignored files: {', '.join(ignored)}", flush=True)
    git(main, "worktree", "remove", str(path))
    if by_pr:
        # Squash and rebase merges rewrite the commits, so -d would refuse.
        git(main, "branch", "-D", branch)
    else:
        # -d compares with the upstream, so point it at the branch just checked.
        git(main, "branch", "--quiet", f"--set-upstream-to={target_ref}", branch)
        git(main, "branch", "-d", branch)
    return f"removed: merged into {target}"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--target", required=True, help="branch that tasks are merged into")
    parser.add_argument("--dry-run", action="store_true", help="report without deleting anything")
    args = parser.parse_args()

    try:
        first, *others = list_worktrees(Path.cwd())
        root = Path(first["worktree"]).resolve()
        managed = [root / d for d in MANAGED_DIRS]
        tasks = [e for e in others if any(d in Path(e["worktree"]).resolve().parents for d in managed)]
        if not tasks:
            print("No task worktrees.")
            return 0
        target_ref = fetch_target(root, args.target)
    except RuntimeError as exc:
        print(f"Nothing deleted: {exc}", file=sys.stderr)
        return 1

    failed = False
    for entry in tasks:
        try:
            result = clean(root, entry, args.target, target_ref, args.dry_run)
        except RuntimeError as exc:
            failed, result = True, f"error: {exc}"
        print(f"{entry['worktree']} ({entry.get('branch', 'detached').removeprefix('refs/heads/')}) {result}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
