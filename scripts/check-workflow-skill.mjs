// Checks configuring-agent-workflow skill structure, references, and stop-gate.py and clean-worktrees.py behavior.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// Git hooks export GIT_INDEX_FILE and similar, which would point the test repos at this one.
for (const key of Object.keys(process.env)) if (key.startsWith('GIT_')) delete process.env[key]

const repoRoot = new URL('../', import.meta.url).pathname
const skillDir = join(repoRoot, 'skills', 'configuring-agent-workflow')
const stopGateScript = join(skillDir, 'scripts', 'stop-gate.py')
const cleanScript = join(skillDir, 'scripts', 'clean-worktrees.py')
const tmp = mkdtempSync(join(tmpdir(), 'workflow-skill-check-'))

function makeRepo(name, { git = true, config = null, files = {} } = {}) {
  const dir = join(tmp, name)
  mkdirSync(dir, { recursive: true })
  if (git) {
    execFileSync('git', ['init', '-q'], { cwd: dir })
    execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: dir })
    execFileSync('git', ['config', 'user.name', 'Test'], { cwd: dir })
    writeFileSync(join(dir, 'README.md'), '# test\n')
    execFileSync('git', ['add', 'README.md'], { cwd: dir })
    execFileSync('git', ['commit', '-q', '-m', 'init'], { cwd: dir })
  }
  if (config !== null) {
    const hooksDir = join(dir, '.claude', 'hooks')
    mkdirSync(hooksDir, { recursive: true })
    writeFileSync(join(hooksDir, 'stop-gate.json'), typeof config === 'string' ? config : JSON.stringify(config, null, 2))
    if (git) {
      execFileSync('git', ['add', '.claude/hooks/stop-gate.json'], { cwd: dir })
      execFileSync('git', ['commit', '-q', '-m', 'add stop-gate config'], { cwd: dir })
    }
  }
  for (const [rel, content] of Object.entries(files)) {
    const full = join(dir, rel)
    mkdirSync(join(full, '..'), { recursive: true })
    writeFileSync(full, content)
  }
  return dir
}

function runStopGate(cwd, stdinPayload) {
  const input = typeof stdinPayload === 'string' ? stdinPayload : JSON.stringify(stdinPayload)
  return spawnSync('python3', [stopGateScript], {
    cwd,
    input,
    encoding: 'utf8',
    timeout: 10000,
  })
}

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe' }).trim()

// A clone with a bare origin. Stub gh and glab come first on PATH so the real ones never run.
function makeClone(name) {
  const base = join(tmp, name)
  const dir = join(base, 'repo')
  const bin = join(base, 'bin')
  mkdirSync(bin, { recursive: true })
  for (const cli of ['gh', 'glab']) {
    writeFileSync(join(bin, cli), `#!/bin/sh\ncat "${base}/${cli}.json" 2>/dev/null || echo '[]'\n`)
    chmodSync(join(bin, cli), 0o755)
  }
  git(base, 'init', '-q', '--bare', '-b', 'main', 'origin.git')
  git(base, 'clone', '-q', 'origin.git', 'repo')
  git(dir, 'config', 'user.email', 'test@example.com')
  git(dir, 'config', 'user.name', 'Test')
  git(dir, 'checkout', '-q', '-B', 'main')
  writeFileSync(join(dir, '.gitignore'), '.env\n.worktrees/\n.claude/worktrees/\n')
  writeFileSync(join(dir, '.worktreeinclude'), '.env\n')
  writeFileSync(join(dir, '.env'), 'KEY=1\n')
  git(dir, 'add', '.')
  git(dir, 'commit', '-q', '-m', 'init')
  git(dir, 'push', '-q', '-u', 'origin', 'main')
  return {
    dir,
    add(task, { commit = true, folder = '.worktrees' } = {}) {
      const path = join(dir, folder, task)
      git(dir, 'worktree', 'add', '-q', path, '-b', task, 'origin/main')
      if (commit) {
        writeFileSync(join(path, `${task}.txt`), task)
        git(path, 'add', '.')
        git(path, 'commit', '-q', '-m', task)
      }
      return path
    },
    merge(task, ...flags) {
      git(dir, 'merge', '-q', ...flags, task)
      if (flags.includes('--squash')) git(dir, 'commit', '-q', '-m', `squash ${task}`)
      git(dir, 'push', '-q', 'origin', 'main')
    },
    prs(cli, list) {
      writeFileSync(join(base, `${cli}.json`), JSON.stringify(list))
    },
    clean(cwd = dir, ...flags) {
      return spawnSync('python3', [cleanScript, '--target', 'main', ...flags], {
        cwd, encoding: 'utf8', timeout: 30000, env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
      })
    },
    hasBranch: (task) => git(dir, 'branch', '--list', task) !== '',
  }
}

function assertKept(repo, path, task, res, why) {
  assert(existsSync(path), `${task} worktree was deleted`)
  assert(repo.hasBranch(task), `${task} branch was deleted`)
  assert.match(res.stdout, why)
}

function assertRemoved(repo, path, task, res) {
  assert.equal(res.status, 0, res.stdout + res.stderr)
  assert(!existsSync(path), `${task} worktree still exists: ${res.stdout}`)
  assert(!repo.hasBranch(task), `${task} branch still exists`)
}

const tests = {
  'clean-worktrees removes fast-forward and merge-commit tasks, even with a stale local main'() {
    const repo = makeClone('merged')
    const ff = repo.add('ff')
    repo.merge('ff', '--ff-only')
    const mc = repo.add('mc', { folder: '.claude/worktrees' })
    git(mc, 'push', '-q', '-u', 'origin', 'mc')
    writeFileSync(join(mc, '.env'), 'KEY=1\n')
    repo.merge('mc', '--no-ff')
    git(repo.dir, 'reset', '-q', '--hard', 'HEAD~2')

    const dry = repo.clean(repo.dir, '--dry-run')
    assert.match(dry.stdout, /would remove/)
    assert(existsSync(ff) && existsSync(mc), 'dry run deleted a worktree')

    const res = repo.clean()
    assertRemoved(repo, ff, 'ff', res)
    assertRemoved(repo, mc, 'mc', res)
    assert.match(res.stdout, /ignored files.*\.env/)
    assert.match(git(repo.dir, 'ls-remote', 'origin', 'mc'), /refs\/heads\/mc/)
  },

  'clean-worktrees needs a PR with the same tip and target to remove a squashed task'() {
    const repo = makeClone('squash')
    const path = repo.add('sq')
    repo.merge('sq', '--squash')
    const tip = git(path, 'rev-parse', 'HEAD')
    assertKept(repo, path, 'sq', repo.clean(), /not confirmed/)
    repo.prs('gh', [{ headRefOid: 'other', baseRefName: 'main' }, { headRefOid: tip, baseRefName: 'develop' }])
    assertKept(repo, path, 'sq', repo.clean(), /not confirmed/)
    repo.prs('gh', [{ headRefOid: tip, baseRefName: 'main' }])
    assertRemoved(repo, path, 'sq', repo.clean())

    const mr = repo.add('mr')
    repo.prs('glab', [{ sha: git(mr, 'rev-parse', 'HEAD'), target_branch: 'main' }])
    assertRemoved(repo, mr, 'mr', repo.clean())
  },

  'clean-worktrees keeps fresh and pushed-but-unmerged tasks'() {
    const repo = makeClone('unmerged')
    const fresh = repo.add('fresh', { commit: false })
    const pushed = repo.add('pushed')
    git(pushed, 'push', '-q', '-u', 'origin', 'pushed')
    const res = repo.clean()
    assertKept(repo, fresh, 'fresh', res, /\(fresh\) kept: not confirmed/)
    assertKept(repo, pushed, 'pushed', res, /\(pushed\) kept: not confirmed/)
  },

  'clean-worktrees keeps merged worktrees that hold unsaved work, are locked, in use or elsewhere'() {
    const repo = makeClone('unsafe')
    const paths = {}
    for (const task of ['untracked', 'env', 'locked', 'current']) {
      paths[task] = repo.add(task)
      repo.merge(task, '--no-ff')
    }
    const outside = repo.add('outside', { folder: '../elsewhere' })
    repo.merge('outside', '--no-ff')
    writeFileSync(join(paths.untracked, 'new.txt'), 'x')
    writeFileSync(join(paths.env, '.env'), 'KEY=2\n')
    git(repo.dir, 'worktree', 'lock', paths.locked)

    const res = repo.clean(paths.current)
    assertKept(repo, paths.untracked, 'untracked', res, /uncommitted changes/)
    assertKept(repo, paths.env, 'env', res, /local file \.env differs/)
    assertKept(repo, paths.locked, 'locked', res, /kept: locked/)
    assertKept(repo, paths.current, 'current', res, /current directory/)
    assert(existsSync(outside), 'deleted a worktree outside the managed folders')
    assert.doesNotMatch(res.stdout, /outside/)
  },

  'clean-worktrees deletes nothing when the fetch fails, and works without a remote'() {
    const repo = makeClone('remote')
    const path = repo.add('task')
    repo.merge('task', '--no-ff')
    git(repo.dir, 'remote', 'set-url', 'origin', join(tmp, 'missing.git'))
    const res = repo.clean()
    assert.equal(res.status, 1)
    assert.match(res.stderr, /Nothing deleted/)
    assert(existsSync(path))
    git(repo.dir, 'remote', 'remove', 'origin')
    assertRemoved(repo, path, 'task', repo.clean())
  },

  'stop-gate.py exists'() {
    assert(existsSync(stopGateScript), `Missing ${stopGateScript}`)
  },

  'stop_hook_active=true exits 0 with no output even when repo is dirty'() {
    const dir = makeRepo('loop-guard', {
      config: { require_clean_git: true, check_tasks_file: true, verify_cmd: ['false'] },
      files: { 'dirty.txt': 'uncommitted\n', 'TASKS.md': '- [~] Active task\n' },
    })
    const res = runStopGate(dir, { stop_hook_active: true, cwd: dir })
    assert.equal(res.status, 0)
    assert.equal(res.stdout.trim(), '')
  },

  'malformed or empty stdin fails open (exits 0, empty stdout)'() {
    const dir = makeRepo('bad-stdin', { config: { require_clean_git: true }, files: { 'dirty.txt': 'x' } })
    for (const bad of ['', '{not json', '   \n']) {
      const res = runStopGate(dir, bad)
      assert.equal(res.status, 0)
      assert.equal(res.stdout.trim(), '')
    }
  },

  'missing or corrupt stop-gate.json fails open'() {
    const missing = makeRepo('missing-cfg', { files: { 'dirty.txt': 'x' } })
    const res1 = runStopGate(missing, { stop_hook_active: false, cwd: missing })
    assert.equal(res1.status, 0)
    assert.equal(res1.stdout.trim(), '')

    const corrupt = makeRepo('corrupt-cfg', { config: '{bad', files: { 'dirty.txt': 'x' } })
    const res2 = runStopGate(corrupt, { stop_hook_active: false, cwd: corrupt })
    assert.equal(res2.status, 0)
    assert.equal(res2.stdout.trim(), '')
  },

  'require_clean_git blocks when dirty and passes when clean'() {
    const clean = makeRepo('clean-git', { config: { require_clean_git: true } })
    const resClean = runStopGate(clean, { stop_hook_active: false, cwd: clean })
    assert.equal(resClean.status, 0)
    assert.equal(resClean.stdout.trim(), '')

    const dirty = makeRepo('dirty-git', {
      config: { require_clean_git: true },
      files: { 'changed.txt': 'hello\n' },
    })
    const resDirty = runStopGate(dirty, { stop_hook_active: false, cwd: dirty })
    assert.equal(resDirty.status, 0)
    const parsed = JSON.parse(resDirty.stdout)
    assert.equal(parsed.decision, 'block')
    assert.match(parsed.reason, /changed\.txt/)

    mkdirSync(join(dirty, 'sub'))
    const resSub = runStopGate(join(dirty, 'sub'), { stop_hook_active: false, cwd: join(dirty, 'sub') })
    assert.equal(JSON.parse(resSub.stdout).decision, 'block')
  },

  'require_clean_git in a non-git directory fails open without crashing'() {
    const dir = makeRepo('non-git', { git: false, config: { require_clean_git: true }, files: { 'a.txt': 'x' } })
    const res = runStopGate(dir, { stop_hook_active: false, cwd: dir })
    assert.equal(res.status, 0)
    assert.equal(res.stdout.trim(), '')
  },

  'check_tasks_file blocks when TASKS.md has in_progress item and passes otherwise'() {
    const active = makeRepo('tasks-active', {
      config: { check_tasks_file: true, tasks_path: 'TASKS.md' },
      files: { 'TASKS.md': '# Tasks\n- [x] Done\n- [~] Implement auth\n- [ ] Next\n' },
    })
    const resActive = runStopGate(active, { stop_hook_active: false, cwd: active })
    assert.equal(resActive.status, 0)
    const parsed = JSON.parse(resActive.stdout)
    assert.equal(parsed.decision, 'block')
    assert.match(parsed.reason, /Implement auth/)

    const idle = makeRepo('tasks-idle', {
      config: { check_tasks_file: true, tasks_path: 'TASKS.md' },
      files: { 'TASKS.md': '# Tasks\n- [x] Done\n- [ ] Next\n- [!] Blocked\n' },
    })
    const resIdle = runStopGate(idle, { stop_hook_active: false, cwd: idle })
    assert.equal(resIdle.status, 0)
    assert.equal(resIdle.stdout.trim(), '')
  },

  'verify_cmd blocks on failure, passes on success, and blocks cleanly on timeout'() {
    const failDir = makeRepo('verify-fail', {
      config: { verify_cmd: ['python3', '-c', 'import sys; print("boom test"); sys.exit(1)'] },
    })
    const resFail = runStopGate(failDir, { stop_hook_active: false, cwd: failDir })
    assert.equal(resFail.status, 0)
    const parsedFail = JSON.parse(resFail.stdout)
    assert.equal(parsedFail.decision, 'block')
    assert.match(parsedFail.reason, /boom test/)

    const passDir = makeRepo('verify-pass', {
      config: { verify_cmd: ['python3', '-c', 'print("all good")'] },
    })
    const resPass = runStopGate(passDir, { stop_hook_active: false, cwd: passDir })
    assert.equal(resPass.status, 0)
    assert.equal(resPass.stdout.trim(), '')

    const timeoutDir = makeRepo('verify-timeout', {
      config: { verify_cmd: ['python3', '-c', 'import time; time.sleep(5)'], verify_timeout_sec: 1 },
    })
    const resTimeout = runStopGate(timeoutDir, { stop_hook_active: false, cwd: timeoutDir })
    assert.equal(resTimeout.status, 0)
    const parsedTimeout = JSON.parse(resTimeout.stdout)
    assert.equal(parsedTimeout.decision, 'block')
    assert.match(parsedTimeout.reason, /timed out/i)
  },

  'all three reference files exist and are non-empty'() {
    for (const file of ['interview-guide.md', 'agents-md-template.md', 'adapters.md']) {
      const full = join(skillDir, 'references', file)
      assert(existsSync(full), `Missing references/${file}`)
      assert(readFileSync(full, 'utf8').trim().length > 100, `Empty references/${file}`)
    }
  },

  'adapters.md JSON snippets parse cleanly and never use deprecated Codex untrusted policy'() {
    const content = readFileSync(join(skillDir, 'references', 'adapters.md'), 'utf8')
    const jsonBlocks = [...content.matchAll(/```json\n([\s\S]*?)```/g)]
    assert(jsonBlocks.length >= 3, 'Expected at least 3 JSON snippets in adapters.md')
    for (const [, block] of jsonBlocks) {
      JSON.parse(block)
    }
    assert.doesNotMatch(content, /approval_policy\s*=\s*["']untrusted["']/)
    assert.match(content, /stop_hook_active/)
    assert.match(content, /\.claude\/hooks\/stop-gate\.json/)
  },

  'agents-md-template.md covers all cadence modes and local/cloud task workflows'() {
    const content = readFileSync(join(skillDir, 'references', 'agents-md-template.md'), 'utf8')
    assert.match(content, /TASKS\.md/)
    assert.match(content, /\[~\]/)
    assert.match(content, /GitHub|Bitbucket|GitLab/i)
    assert.match(content, /Continuous|Autopilot/i)
    assert.match(content, /Guided/i)
    assert.match(content, /Conservative/i)
    assert.match(content, /git switch --no-track -c/)
    assert.match(content, /git worktree add/)
    assert.match(content, /clean-worktrees\.py --target/)
  },

  'SKILL.md frontmatter, length, and relative pointers are valid'() {
    const skillPath = join(skillDir, 'SKILL.md')
    assert(existsSync(skillPath), `Missing ${skillPath}`)
    const content = readFileSync(skillPath, 'utf8')
    const match = content.match(/^---\nname: (.+)\ndescription: (.+)\n---\n/)
    assert(match, 'Invalid SKILL.md YAML frontmatter')
    const [, name, description] = match
    assert.equal(name, 'configuring-agent-workflow')
    assert(description.length > 20 && description.length <= 1024, `Unexpected description length: ${description.length}`)
    const lineCount = content.split('\n').length
    assert(lineCount <= 160, `SKILL.md too long (${lineCount} lines > 160)`)
    for (const rel of [
      'references/interview-guide.md',
      'references/agents-md-template.md',
      'references/adapters.md',
      'scripts/stop-gate.py',
      'scripts/clean-worktrees.py',
    ]) {
      assert(content.includes(rel), `SKILL.md missing pointer to ${rel}`)
      assert(existsSync(join(skillDir, rel)), `Referenced path missing on disk: ${rel}`)
    }
  },
}

let failed = 0
for (const [name, fn] of Object.entries(tests)) {
  try {
    fn()
    console.log(`ok    ${name}`)
  } catch (e) {
    failed++
    console.error(`FAIL  ${name}\n      ${e.message.slice(0, 200)}`)
  }
}
rmSync(tmp, { recursive: true, force: true })
process.exit(failed ? 1 : 0)
