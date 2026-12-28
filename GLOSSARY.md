# Agent Skills

Language shared by the skills in this repository, starting with how an agent carries out work in a user's repo.

## Language

**Task**:
A unit of work that changes files in the repo, whatever its size. Reading, researching or answering a question is not a task.
_Avoid_: Job, ticket

**Task worktree**:
The isolated checkout, with its own branch, that belongs to exactly one task.
_Avoid_: Workspace, sandbox

**Target branch**:
The branch a task is meant to be merged into.
_Avoid_: Base branch, parent branch, "another branch"

**Merged task**:
A task whose own commits are confirmed to be in the up-to-date target branch, including through a squash or rebase. A task with no commits yet is not merged.
_Avoid_: Done, closed
