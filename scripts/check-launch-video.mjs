// Checks making-launch-videos: structure, pointers, and the timing, caption and audio logic. No network, key or ffmpeg.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { audioArgs, html, moment, phrases, srt, timeline } from '../skills/making-launch-videos/scripts/compose.mjs'
import { pitch } from '../skills/making-launch-videos/scripts/voice.mjs'

const dir = fileURLToPath(new URL('../skills/making-launch-videos/', import.meta.url))
const near = (a, b) => assert(Math.abs(a - b) < 0.001, `${a} != ${b}`)
const video = {
  brand: { address: 'example.com' },
  voice: { speed: 2 },
  lines: { a: { say: 'Hello there.' }, b: { say: 'Second <long pause> line.' }, three: { say: 'Three!', caption: '', speed: 1 }, x: { say: 'Visit example dot com.', caption: 'Visit <example.com>' } },
  scenes: [
    { shot: 'one', bar: 'type', lines: ['a', 'b'] },
    { shot: 'count-down', look: 'full', lines: [{ line: 'three', at: 1 }] },
    { shot: 'end', cta: true, lines: ['x'] },
  ],
  music: [{ file: 'm.mp3', at: 'count-down-0.5', until: 'end' }],
}
const plan = timeline(video, () => 2)

const tests = {
  'scenes follow the voice'() {
    near(plan.scenes[0].d, 0.2 + 1 + 0.12 + 1 + 0.22)
    near(plan.scenes[1].t, plan.scenes[0].d)
    near(plan.voices[2].at, plan.scenes[1].t + 1)
    near(plan.scenes[1].d, 1 + 2 + 0.22)
    near((plan.total * 30) % 1, 0)
    assert.throws(() => timeline({ ...video, scenes: [{ shot: 'one', lines: ['nope'] }] }, () => 1), /nope/)
  },
  'captions split well, keep addresses whole and never overlap'() {
    assert.deepEqual(phrases({ say: 'So Rosa then opened the shop on her own phone.' }), ['So Rosa then opened', 'the shop on her own phone.'])
    assert.deepEqual(phrases({ say: 'x', caption: 'Visit my.example.com' }), ['Visit my.example.com'])
    assert.deepEqual(phrases({ say: 'x', caption: ['one', 'two'] }), ['one', 'two'])
    assert(!plan.captions.some((c) => c.text === '' || c.text.includes('pause')))
    plan.captions.forEach((c, i) => assert(c.d > 0 && c.at + c.d <= (plan.captions[i + 1]?.at ?? plan.total)))
  },
  'moments resolve, also with hyphens in the name'() {
    near(moment('count-down', plan.scenes), plan.scenes[1].t)
    near(moment('count-down-0.5', plan.scenes), plan.scenes[1].t - 0.5)
    near(moment('end+1.2', plan.scenes), plan.scenes[2].t + 1.2)
    assert.throws(() => moment('nope+1', plan.scenes), /nope/)
  },
  'subtitles use the SRT time format'() {
    assert.match(srt(plan.captions), /^1\n00:00:00,200 --> 00:00:01,\d{3}\nHello there\.\n/)
  },
  'both formats escape text and declare the same length'() {
    for (const format of ['9x16', '4x5']) {
      const page = html(video, plan, format)
      assert(page.includes('Visit &lt;example.com&gt;') && page.includes(`data-duration="${plan.total.toFixed(3)}"`))
      new Function(page.match(/<script>([\s\S]+)<\/script>/)[1])
    }
  },
  'audio works with and without music'() {
    const graph = (v) => audioArgs(v, plan, () => -25, 'o.wav').join(' ')
    assert(graph(video).includes('sidechaincompress') && graph(video).includes('volume=6.0dB'))
    assert(!graph({ ...video, music: [] }).includes('sidechaincompress'))
    assert.throws(() => graph({ ...video, music: [{ file: 'm', at: 'end', until: 'one' }] }), /ends before/)
  },
  'pitch is measured'() {
    const tone = Int16Array.from({ length: 16000 }, (_, i) => 8000 * Math.sin((2 * Math.PI * 200 * i) / 16000))
    assert(Math.abs(pitch(tone, 16000) - 200) < 3)
  },
  'the example in video-file.md is valid and complete'() {
    const code = readFileSync(join(dir, 'references/video-file.md'), 'utf8').match(/```js\n([\s\S]+?)```/)[1]
    const example = new Function(code.replace('export default', 'return'))()
    timeline(example, () => 2)
    for (const s of example.scenes) assert(example.shots[s.shot], s.shot)
  },
  'scripts parse'() {
    for (const f of readdirSync(join(dir, 'scripts'))) execFileSync(process.execPath, ['--check', join(dir, 'scripts', f)])
  },
  'SKILL.md frontmatter, length and pointers are valid'() {
    const text = readFileSync(join(dir, 'SKILL.md'), 'utf8')
    const [, name, description] = text.match(/^---\nname: (.+)\ndescription: (.+)\n---\n/)
    assert.equal(name, 'making-launch-videos')
    assert(description.length <= 1024 && !description.includes(': '), 'description too long or not plain YAML')
    assert(text.split('\n').length <= 160)
    for (const [, path] of text.matchAll(/\]\((references\/[^)]+)\)/g)) assert(existsSync(join(dir, path)), path)
    for (const [, script] of text.matchAll(/`(\w+\.mjs)[ `]/g)) assert(script === 'video.mjs' || existsSync(join(dir, 'scripts', script)), script)
  },
}

let failed = 0
for (const [name, fn] of Object.entries(tests)) {
  try {
    fn()
    console.log(`ok    ${name}`)
  } catch (e) {
    failed++
    console.error(`FAIL  ${name}\n      ${e.message.slice(0, 300)}`)
  }
}
process.exit(failed ? 1 : 0)
