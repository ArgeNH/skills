// node render.mjs stills   contact sheet of every scene, in both formats (fast)
// node render.mjs final    out/final/<format>.mp4, then measures each file
// Run from the work folder, after compose.mjs.
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { FORMATS, seconds } from './compose.mjs'

const HYPERFRAMES = 'hyperframes@0.10.80'
// Without HYPERFRAMES_SKIP_SKILLS it may install its own skills in the user's global agent folders.
const env = { ...process.env, DO_NOT_TRACK: '1', HYPERFRAMES_SKIP_SKILLS: '1' }
const hyperframes = (format, ...args) => execFileSync('npx', ['-y', HYPERFRAMES, ...args], { cwd: `out/${format}`, env, stdio: ['ignore', 'inherit', 'inherit'] })
const ffmpeg = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: 'inherit' })
const { total, middles } = JSON.parse(readFileSync('out/plan.json', 'utf8'))
const mode = process.argv[2]

if (mode === 'stills') {
  for (const format of Object.keys(FORMATS)) {
    const dir = `out/${format}/.hyperframes/artifacts/snapshots`
    rmSync(dir, { recursive: true, force: true })
    hyperframes(format, 'snapshot', '--at', middles.join(','))
    const run = readdirSync(dir)[0]
    ffmpeg('-pattern_type', 'glob', '-i', `${dir}/${run}/frame-*.png`, '-vf', `scale=330:-1,tile=5x${Math.ceil((middles.length + 1) / 5)}:padding=6`, '-frames:v', '1', `out/stills-${format}.png`)
    console.log(`out/stills-${format}.png`)
  }
} else if (mode === 'final') {
  mkdirSync('out/final', { recursive: true })
  let failed = false
  // One at a time: HyperFrames cancels concurrent renders.
  for (const format of Object.keys(FORMATS)) {
    const file = `out/final/${format}.mp4`
    hyperframes(format, 'render', '-o', `../${format}-silent.mp4`, '-q', 'high', '--quiet', '--browser-gpu')
    // X documents 1280x1024 as its maximum, so 4:5 goes out at 1024x1280.
    const scale = format === '4x5' ? 'scale=1024:1280:flags=lanczos,' : ''
    ffmpeg('-i', `out/${format}-silent.mp4`, '-i', 'out/audio.wav', '-map', '0:v', '-map', '1:a', '-vf', `${scale}format=yuv420p`, '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow', '-b:v', '7M', '-maxrate', '9M', '-bufsize', '14M', '-flags', '+cgop', '-r', '30', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-shortest', '-movflags', '+faststart', file)
    const log = spawnSync('ffmpeg', ['-hide_banner', '-i', file, '-vf', 'blackdetect=d=0.1,freezedetect=n=-60dB:d=1', '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' }).stderr
    const count = (word) => log.split(word).length - 1
    const length = seconds(file)
    const black = count('black_start')
    const ok = Math.abs(length - total) < 0.2 && !black
    failed ||= !ok
    ffmpeg('-i', file, '-frames:v', '1', `out/final/${format}-cover.png`)
    ffmpeg('-i', file, '-vf', `fps=${20 / total},scale=216:-2,tile=10x2`, '-frames:v', '1', `out/final/${format}-sheet.png`)
    console.log(`${ok ? 'OK  ' : 'FAIL'} ${file} ${length.toFixed(1)} s (plan ${total.toFixed(1)}), black ${black}, frozen ${count('freeze_start')}, ${/ I: +(-?[\d.]+ LUFS)/.exec(log.slice(log.lastIndexOf('Summary:')))?.[1]}`)
  }
  process.exit(failed ? 1 : 0)
} else {
  console.error('Usage: node render.mjs stills|final')
  process.exit(1)
}
