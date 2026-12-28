// Renders the report in headless Chrome and checks it. Needs Node, Bash and Chrome (or CHROME=/path/to/chrome).
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const skill = new URL('../skills/reviewing-app-flows/', import.meta.url).pathname
const tmp = mkdtempSync(join(tmpdir(), 'flow-check-'))
const chrome = [process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => p && existsSync(p))
assert(chrome, 'Chrome not found: set CHROME')

const dom = (file) => execFileSync(chrome, ['--headless', '--disable-gpu', '--no-sandbox', `--user-data-dir=${join(tmp, 'profile')}`, '--dump-dom', `file://${file}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 60000 })
const template = readFileSync(join(skill, 'report-template.html'), 'utf8')
const page = (script) => {
  const file = join(tmp, 'page.html')
  writeFileSync(file, `${template}<script>${script}</script>`)
  // Only the rendered part: the page's own source would match too.
  return dom(file).replace(/<script[\s\S]*?<\/script>/g, '')
}
const flow = (name, findings, steps = [['User', 'Acts'], ['App', 'Ok?', 'Stops']]) => ({ name, steps, findings })
const bug = (severity, step) => ({ type: 'bug', severity, step, what: `what ${severity}`, fix: `fix ${severity}`, certainty: 'confirmed', where: ['src/a.js:1'] })
const report = (flows, extra = {}) => `render(${JSON.stringify({ lang: 'en', app: 'A', date: 'D', verdict: 'V', flows, ...extra })})`

const tests = {
  'SKILL.md frontmatter is valid'() {
    const [, name, description] = readFileSync(join(skill, 'SKILL.md'), 'utf8').match(/^---\nname: (.+)\ndescription: (.+)\n---\n/)
    assert.equal(name, 'reviewing-app-flows')
    assert(description.length <= 1024)
  },
  'the example in SKILL.md renders'() {
    const script = readFileSync(join(skill, 'SKILL.md'), 'utf8').match(/```bash\n([\s\S]*?)```/)[1].replace("<this skill's folder>", skill)
    const out = execFileSync('bash', ['-c', script], { encoding: 'utf8' }).trim()
    const html = dom(out)
    rmSync(join(out, '..'), { recursive: true })
    assert.match(html, /<svg width="\d+"/)
    assert.match(html, /<title>Flow review: Name<\/title>/)
  },
  'logic.py keeps handlers and drops markup'() {
    const file = join(tmp, 'Screen.jsx')
    writeFileSync(file, 'const useStyles = makeStyles(() => ({\n  root: {},\n}));\nexport default function Screen() {\n  const save = () => send();\n  return (\n    <div>\n      <p>Plain text</p>\n      <button onClick={save}>Save</button>\n    </div>\n  );\n}\n')
    const out = execFileSync('python3', [join(skill, 'logic.py'), file], { encoding: 'utf8' })
    assert.match(out, /const save/)
    assert.match(out, /onClick=\{save\}/)
    assert.doesNotMatch(out, /Plain text|makeStyles/)
  },
  'heat map counts failures by severity, hottest flow first'() {
    const html = page(report([flow('Cold', []), flow('Hot', [bug('critical', 1), bug('low'), bug('low'), { ...bug('high'), type: 'improvement' }])]))
    const rows = [...html.matchAll(/<tr><th scope="row">.*?<\/tr>/g)].map((m) => m[0])
    assert.match(rows[0], /Hot/)
    assert.deepEqual([...rows[0].matchAll(/<td class="(\w+)">(\d*)/g)].map((m) => [m[1], m[2]]), [['critical', '1'], ['none', ''], ['none', ''], ['low', '2']])
    assert.match(html, /Fix first<\/h2><ol[^>]*><li[^>]*>fix critical/)
    assert.match(html, /Recommended improvements<\/h2><ol[^>]*><li[^>]*>fix high/)
    assert.match(html, /<rect[^>]*class="shape critical"/)
  },
  'a failure shows its certainty, versions and lines'() {
    const html = page(report([flow('F', [{ ...bug('low'), certainty: 'proven', scope: 'Branch and production', where: ['src/a.js:1', 'src/b.js:2'] }])]))
    assert.match(html, /Proven · Branch and production/)
    assert.match(html, /<code>src\/a\.js:1<\/code>.*<code>src\/b\.js:2<\/code>/)
  },
  'text is never treated as markup'() {
    assert.match(page(report([flow('<b>x</b>', [])])), /&lt;b&gt;x&lt;\/b&gt;/)
  },
  'the theme button switches and is remembered'() {
    const html = page(`${report([flow('F', [])])};document.documentElement.dataset.theme='light';document.getElementById('theme').click();document.title=document.documentElement.dataset.theme+localStorage.getItem('flow-review-theme')`)
    assert.match(html, /<title>darkdark<\/title>/)
  },
}
for (const [name, script] of Object.entries({
  'a syntax error': 'render({,})',
  'an unknown severity': report([flow('F', [bug('urgent')])]),
  'a failure without lines': report([flow('F', [{ ...bug('low'), where: [] }])]),
  'a failure without certainty': report([flow('F', [{ ...bug('low'), certainty: undefined }])]),
  'missing steps': report([{ name: 'F', findings: [] }]),
  'a step that does not exist': report([flow('F', [bug('low', 9)])]),
})) tests[`${name} shows the error message`] = () => assert.match(page(script), /The report could not be shown/)

let failed = 0
for (const [name, test] of Object.entries(tests)) {
  try { test(); console.log(`ok    ${name}`) } catch (e) { failed++; console.error(`FAIL  ${name}\n      ${e.message.slice(0, 160)}`) }
}
rmSync(tmp, { recursive: true, force: true })
process.exit(failed ? 1 : 0)
