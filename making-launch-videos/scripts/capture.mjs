// node capture.mjs shot[,shot]   records clips/<shot>.mp4 frame by frame from the running app
// Run from the work folder, where playwright-core is installed. Needs Google Chrome and ffmpeg.
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { loadVideo } from './compose.mjs'

const { chromium } = createRequire(resolve('package.json'))('playwright-core')
const video = await loadVideo()
const names = process.argv[2]?.split(',') ?? Object.keys(video.shots)
const unknown = names.filter((n) => !video.shots[n])
if (unknown.length) throw new Error(`Not in shots: ${unknown.join(', ')}`)
mkdirSync('clips', { recursive: true })

function inPage() {
  // page.clock does not drive CSS animations: pause them and move them by hand.
  window.__css = (ms) => {
    for (const a of document.getAnimations()) {
      if (!a.__held) { a.pause(); a.currentTime = 0; a.__held = true; continue }
      if (a.playState === 'finished') continue
      const t = a.currentTime + ms
      if (t >= a.effect.getComputedTiming().endTime) a.finish()
      else a.currentTime = t
    }
  }
  window.__finger = (x, y, k, color) => {
    let d = document.getElementById('__finger')
    if (!d) {
      d = document.createElement('div')
      d.id = '__finger'
      d.style.cssText = `position:fixed;width:54px;height:54px;margin:-27px;border-radius:50%;background:#fff9;border:3px solid ${color};box-shadow:0 3px 12px #0008;pointer-events:none;z-index:2147483647`
    }
    // An open <dialog> is in the top layer, so the finger has to live inside it.
    const host = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body
    if (d.parentNode !== host) host.append(d)
    Object.assign(d.style, { left: `${x}px`, top: `${y}px`, opacity: k <= 0 ? 0 : Math.min(1, k * 2), transform: `scale(${k > 0.55 ? 1.25 - 0.45 * k : 1 + 0.5 * (0.55 - k)})` })
  }
}

const mac = process.platform === 'darwin'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', ...(mac ? ['--use-angle=metal'] : [])] })
try {
  for (const name of names) {
    const shot = video.shots[name]
    // 405x720 keeps the phone layout; the scale turns it into 1080x1920 real pixels.
    const context = await browser.newContext({
      viewport: shot.wide ? { width: 1280, height: 720 } : { width: 405, height: 720 },
      deviceScaleFactor: shot.wide ? 1.5 : 8 / 3,
      isMobile: !shot.wide,
      hasTouch: !shot.wide,
      locale: video.locale,
      timezoneId: video.timezone,
    })
    const page = await context.newPage()
    page.on('pageerror', (e) => console.error(name, 'page error:', e.message))
    await page.addInitScript(inPage)
    await video.setup?.(page, shot)
    await page.clock.install({ time: new Date(shot.clock ?? video.clock ?? Date.now()) })
    await page.goto(new URL(shot.path ?? '', video.url).href)
    await page.locator(shot.ready ?? video.ready ?? 'body').first().waitFor()
    await page.addStyleTag({ content: `:focus,:focus-visible{outline:none!important}${shot.css ?? ''}` })
    await page.clock.pauseAt(new Date((await page.evaluate(() => Date.now())) + 300))
    // ~16 ms steps: with larger ones the app sees a slow device and may lower its quality.
    const advance = async (s) => { for (let k = 0; k < s * 60; k++) await page.clock.runFor(16) }
    await advance(shot.settle ?? 1.5)
    for (const selector of shot.before ?? []) {
      await page.locator(selector).first().evaluate((el) => el.click())
      await page.waitForTimeout(250)
      await advance(0.8)
    }
    if (shot.startWhen) {
      let k = 0
      while (!(await page.evaluate(shot.startWhen))) {
        if (++k > 1800) throw new Error(`${name}: startWhen was never true in 30 s`)
        await page.clock.runFor(16)
      }
    }
    for (let k = 0; k < 40; k++) await page.evaluate(() => window.__css(50))

    const actions = (shot.do ?? []).map(([at, ...rest]) => [Math.round(at * 30), ...rest])
    const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', '30', '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'fast', '-crf', '14', '-pix_fmt', 'yuv420p', '-g', '15', `clips/${name}.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] })
    const closed = new Promise((done, fail) => { ff.on('error', fail); ff.on('close', (code) => (code ? fail(new Error(`ffmpeg exited with ${code}`)) : done())) })
    const frames = Math.round(shot.seconds * 30)
    let finger = null
    for (let i = 0; i < frames; i++) {
      for (const [at, kind, selector, value, secs = 1] of actions) {
        if (typeof kind === 'function') {
          if (i === at) await kind(page)
        } else if (kind === 'tap' || kind === 'point') {
          // The finger arrives 9 frames before the tap. `point` shows it without clicking.
          if (i === Math.max(0, at - 9)) {
            const [x, y] = await page.locator(selector).first().evaluate((el) => {
              const target = el.matches('input[type=radio],input[type=checkbox]') ? (el.closest('label') ?? el) : el
              target.scrollIntoView({ block: 'nearest', inline: 'nearest' })
              const r = target.getBoundingClientRect()
              return [r.x + r.width / 2, r.y + r.height / 2]
            })
            finger = { x, y, at }
          }
          if (i === at && kind === 'tap') await page.locator(selector).first().evaluate((el) => el.click())
        } else if (kind === 'type') {
          if (i >= at && i <= at + secs * 30) await page.locator(selector).first().evaluate((el, text) => {
            // The native setter makes React and other frameworks notice the change.
            Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, text)
            el.dispatchEvent(new Event('input', { bubbles: true }))
          }, value.slice(0, Math.ceil((value.length * (i - at)) / (secs * 30))))
        } else if (kind === 'scroll') {
          // value: seconds the scroll takes, from top to bottom of the element
          const p = (i - at) / (value * 30)
          if (p >= 0 && p <= 1) await page.locator(selector).first().evaluate((el, z) => { el.scrollTop = (el.scrollHeight - el.clientHeight) * z }, 0.5 - 0.5 * Math.cos(Math.PI * p))
        } else throw new Error(`${name}: unknown action "${kind}"`)
      }
      if (finger) {
        const d = i - finger.at
        await page.evaluate((a) => window.__finger(...a), [finger.x, finger.y, d < 0 ? 1 + (d / 9) * 0.45 : d < 8 ? 1 - d / 8 : 0, video.brand?.accent ?? '#b92f26'])
        if (d > 8) finger = null
      }
      await page.clock.runFor(16)
      await page.clock.runFor(17)
      await page.evaluate(() => window.__css(1000 / 30))
      const image = await page.screenshot({ type: 'jpeg', quality: 94, scale: 'device' })
      if (!ff.stdin.write(image)) await Promise.race([new Promise((r) => ff.stdin.once('drain', r)), closed])
    }
    ff.stdin.end()
    await closed
    await context.close()
    console.log(`clips/${name}.mp4 ${shot.seconds} s`)
  }
} finally {
  await browser.close()
}
