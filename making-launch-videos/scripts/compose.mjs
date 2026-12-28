// Turns video.mjs + clips/ + voice/ into out/<format>/index.html, out/audio.wav and out/captions.srt.
// Run from the work folder: node <skill>/scripts/compose.mjs
import { execFileSync, spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, realpathSync, writeFileSync } from 'node:fs'
import { basename, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const FORMATS = { '9x16': { W: 1080, H: 1920 }, '4x5': { W: 1080, H: 1350 } }
const CROSSFADE = 0.35
const n3 = (n) => n.toFixed(3)
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

// Splits a line into on-screen phrases. An array in `caption` overrides the automatic split.
export function phrases(line) {
  const text = line.caption ?? line.say.replace(/<[^>]+> ?/g, '')
  if (Array.isArray(text)) return text
  return text
    .split(/(?<=[.?!:,])\s+/)
    .filter(Boolean)
    .reduce((out, s) => {
      if (out.length && `${out.at(-1)} ${s}`.length <= 30) out[out.length - 1] += ` ${s}`
      else out.push(s)
      return out
    }, [])
    .flatMap((s) => {
      if (s.length <= 40) return [s]
      const words = s.split(' ')
      let m = 1
      while (m < words.length - 1 && words.slice(0, m + 1).join(' ').length <= s.length / 2 + 1) m++
      // A phrase should not end on a short word such as "the" or "la".
      while (m > 1 && words[m - 1].length <= 3) m--
      return [words.slice(0, m).join(' '), words.slice(m).join(' ')].filter(Boolean)
    })
}

// The voice sets the length of every scene. `duration(id)` returns the seconds of voice/<id>.wav.
export function timeline(video, duration) {
  let t = 0
  const voices = []
  const captions = []
  const scenes = video.scenes.map((s) => {
    const scene = { ...s, id: s.id ?? s.shot, t }
    let v = t + (s.lead ?? 0.2)
    ;(s.lines ?? []).forEach((ref, i) => {
      const { line: id, at } = typeof ref === 'string' ? { line: ref } : ref
      const line = video.lines[id]
      if (!line) throw new Error(`Scene "${scene.id}" uses line "${id}", which is not in lines`)
      const speed = line.speed ?? video.voice?.speed ?? 1
      const d = duration(id) / speed
      if (at != null) v = t + at
      else if (i) v += 0.12
      voices.push({ id, at: v, speed })
      const parts = phrases(line)
      const letters = parts.join('').length
      let u = v
      for (const text of parts) {
        const share = (d * text.length) / letters
        if (text) captions.push({ at: u, d: share, text })
        u += share
      }
      scene.lastLine = v
      v += d
    })
    t = Math.max(v + (s.tail ?? 0.22), t + (s.min ?? 0))
    scene.d = t - scene.t
    return scene
  })
  const total = Math.ceil(t * 30) / 30
  captions.forEach((c, i) => {
    const next = captions[i + 1]?.at ?? total
    if (next - (c.at + c.d) < 0.6) c.d = next - c.at - 0.02
  })
  return { scenes, voices, captions, total }
}

// 12.5, 'scene', 'scene+1.2' or 'scene-0.5' -> seconds
export function moment(ref, scenes) {
  if (typeof ref === 'number') return ref
  const [, id, offset] = /^(.+?)([+-][\d.]+)?$/.exec(ref)
  const scene = scenes.find((s) => s.id === ref) ?? scenes.find((s) => s.id === id)
  if (!scene) throw new Error(`"${ref}" does not name a scene`)
  return scene.t + (scene.id === ref ? 0 : Number(offset ?? 0))
}

export function srt(captions) {
  const ts = (s) => new Date(Math.round(s * 1000)).toISOString().slice(11, 23).replace('.', ',')
  return captions.map((c, i) => `${i + 1}\n${ts(c.at)} --> ${ts(c.at + c.d)}\n${c.text}\n`).join('\n')
}

export function html(video, { scenes, captions, total }, format) {
  const { W, H } = FORMATS[format]
  const tall = format === '9x16'
  const b = { night: '#0d172c', paper: '#fbf3e3', accent: '#b92f26', shadow: '#5a1512', ...video.brand }
  const cardW = tall ? 920 : 740
  const cardH = (cardW * 16) / 9
  const top = tall ? 610 : 345
  let body = ''
  let js = ''
  scenes.forEach((s, i) => {
    const slot = Math.min(s.d + CROSSFADE, total - s.t)
    const clip = `<video id="v${i}" class="clip" src="assets/${s.shot}.mp4" muted playsinline data-start="${n3(s.t)}" data-duration="${n3(slot)}" data-media-start="${s.start ?? 0}" data-playback-rate="${s.rate ?? 1}" data-track-index="${i % 2}"></video>`
    const backdrop = b.backdrop ? `<img src="assets/${basename(b.backdrop)}" class="backdrop">` : ''
    let inner
    if (s.look === 'full') inner = `<div id="z${i}" class="fill full">${clip}</div><div class="shade"></div>`
    else {
      inner = `<div id="z${i}" class="fill">${backdrop}</div>`
      if (s.look === 'wide') inner += `<div id="c${i}" class="wide" style="top:${tall ? 760 : 470}px">${clip}</div>`
      else if (s.look === 'image') {
        const w = tall ? 620 : 480
        inner += `<div id="c${i}" class="photo" style="top:${top}px;width:${w}px;left:${(W - w) / 2}px"><img src="assets/${basename(s.image)}"></div>`
      } else {
        const crop = s.crop ?? 0
        const y = top + (s.bar ? 116 : 0)
        const h = Math.min(cardH * (1 - crop), H - y + 30)
        const left = (W - cardW) / 2
        if (s.bar) inner += `<div id="b${i}" class="bar" style="left:${left}px;top:${top}px;width:${cardW}px"><span>${[...b.address].map((l) => `<i class="l${i}">${esc(l)}</i>`).join('')}</span></div>`
        inner += `<div id="c${i}" class="card" style="left:${left}px;top:${y}px;width:${cardW}px;height:${h.toFixed(0)}px"><div style="position:absolute;top:${(-crop * cardH).toFixed(0)}px;width:${cardW}px;height:${cardH.toFixed(0)}px">${clip}</div></div>`
      }
    }
    if (s.cta) inner += `<div id="cta${i}" class="cta" style="top:${tall ? 890 : 575}px">${esc(b.address)}</div>`
    body += `<div id="e${i}" class="scene" style="z-index:${i + 1}">${inner}</div>\n`

    if (i) js += `tl.set('#e${i}',{opacity:0},0).to('#e${i}',{opacity:1,duration:${s.cut ? 0.12 : 0.3},ease:'power1.inOut'},${n3(s.t)});`
    if (i + 1 < scenes.length) js += `tl.set('#e${i}',{opacity:0},${n3(s.t + s.d + CROSSFADE - 0.01)});`
    js += `tl.fromTo('#z${i}',{scale:${s.look === 'full' ? 1 : 1.05}},{scale:${s.zoom ?? 1.12},duration:${n3(slot)},ease:'none'},${n3(s.t)});`
    if (s.look === 'image') js += `tl.fromTo('#c${i}',{y:500,rotation:9,opacity:0},{y:0,rotation:-2.5,opacity:1,duration:.7,ease:'back.out(1.3)'},${n3(s.t)});`
    else if (s.look !== 'full') js += `tl.fromTo('#c${i}',{y:${i ? 420 : 60}},{y:0,duration:.6,ease:'power3.out'},${n3(s.t)});tl.fromTo('#c${i}',{scale:1},{scale:1.035,duration:${n3(Math.max(0.5, slot - 0.6))},ease:'none'},${n3(s.t + 0.6)});`
    if (s.bar) {
      js += `tl.fromTo('#b${i}',{y:${i ? 420 : 60}},{y:0,duration:.6,ease:'power3.out'},${n3(s.t)});`
      js += s.bar === 'type'
        ? `tl.fromTo('.l${i}',{opacity:0},{opacity:1,duration:.01,stagger:.055},${n3(s.t + 0.35)});`
        : `tl.fromTo('#b${i}',{scale:1},{scale:1.07,duration:.35,yoyo:true,repeat:1,ease:'power1.inOut'},${n3(s.t + 0.8)});`
    }
    if (s.cta) {
      const shown = Math.min(1.5, s.d / 3)
      js += `tl.fromTo('#cta${i}',{scale:.6,opacity:0},{scale:1,opacity:1,duration:.55,ease:'back.out(1.7)'},${n3(s.t + shown)});`
      if (s.lastLine > s.t + shown + 0.6) js += `tl.to('#cta${i}',{scale:1.2,duration:.5,ease:'back.out(2)'},${n3(s.lastLine)});`
    }
  })
  captions.forEach((c, i) => {
    body += `<div id="r${i}" class="clip caption" data-start="${n3(c.at)}" data-duration="${n3(c.d)}" data-track-index="5"><span id="s${i}">${esc(c.text.replace(/,$/, ''))}</span></div>\n`
    js += `tl.fromTo('#s${i}',{y:26,opacity:0,scale:.95},{y:0,opacity:1,scale:1,duration:.24,ease:'power2.out'},${n3(c.at)});`
  })
  if (b.address) {
    // The address stays on screen except where the scene already shows it.
    const hidden = (s) => Boolean(s.bar || s.cta)
    body += `<div id="address"${hidden(scenes[0]) ? ' style="opacity:0"' : ''}>${esc(b.address)}</div>\n`
    scenes.forEach((s, i) => {
      if (i && hidden(s) !== hidden(scenes[i - 1])) js += `tl.to('#address',{opacity:${hidden(s) ? 0 : 1},duration:.25},${n3(s.t)});`
    })
  }
  const side = tall ? 140 : 76
  return `<!doctype html><html lang="${esc(video.lang ?? 'en')}"><head><meta charset="UTF-8"><meta name="viewport" content="width=${W}, height=${H}"><script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script><style>
${b.font ? `@font-face{font-family:Brand;src:url(assets/${basename(b.font)})}` : ''}*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${W}px;height:${H}px;overflow:hidden;background:${b.night}}#root{position:relative;width:${W}px;height:${H}px;overflow:hidden;font-family:Brand,sans-serif}
.scene,.fill{position:absolute;inset:0;overflow:hidden}.scene{background:${b.night}}.fill{transform-origin:50% 64%}video,.photo img{width:100%;height:100%;display:block}
.full video,.backdrop{width:100%;height:100%;object-fit:cover;object-position:50% 62%}.backdrop{filter:brightness(.5)}
.shade{position:absolute;inset:0 0 55%;background:linear-gradient(${b.night}e0,${b.night}00)}
.card{position:absolute;border-radius:38px;overflow:hidden;background:${b.paper};box-shadow:0 24px 80px #000a}
.wide{position:absolute;left:36px;width:1008px;height:567px;border:14px solid #080b14;border-radius:18px;overflow:hidden;box-shadow:0 24px 80px #000c}
.photo{position:absolute;border:18px solid #fffdf6;border-radius:10px;box-shadow:0 28px 80px #000b}
.caption{position:absolute;z-index:${scenes.length + 10};left:${side}px;right:${side}px;top:${tall ? 290 : 96}px;height:${tall ? 280 : 236}px;display:flex;align-items:center;justify-content:center;text-align:center}
.caption span{font-size:80px;line-height:1.1;color:${b.paper};text-shadow:0 5px 0 ${b.shadow},0 8px 34px #000d;text-wrap:balance}
#address{position:absolute;z-index:${scenes.length + 20};left:50%;top:${tall ? 196 : 22}px;transform:translateX(-50%);padding:10px 34px 14px;border-radius:40px;background:${b.accent};color:#fff;font-size:${tall ? 46 : 42}px;line-height:1.1;white-space:nowrap;box-shadow:0 8px 28px #0008}
.bar{position:absolute;height:98px;border-radius:49px;background:#fffdf6;display:flex;align-items:center;padding:0 44px;box-shadow:0 14px 46px #0009;font-size:${tall ? 64 : 54}px;color:${b.shadow}}.bar i{font-style:normal}
.cta{position:absolute;left:160px;right:160px;padding:34px 20px;border-radius:32px;background:${b.accent};color:#fff;font-size:70px;text-align:center;box-shadow:0 16px 50px #0009}
</style></head><body><div id="root" data-composition-id="main" data-start="0" data-duration="${n3(total)}" data-width="${W}" data-height="${H}">
${body}</div><script>const tl=gsap.timeline({paused:true});${js}window.__timelines=window.__timelines||{};window.__timelines["main"]=tl;tl.seek(0);</script></body></html>`
}

// Voice levelled to -19 dB, music ducked under it, mix at -14 LUFS.
export function audioArgs(video, { scenes, voices, total }, meanVolume, out) {
  const inputs = []
  const chains = []
  const add = (file, chain, at) => {
    const i = inputs.push(file) - 1
    chains.push(`[${i}]aresample=48000,aformat=channel_layouts=stereo,${chain},adelay=${Math.round(at * 1000)}:all=1[a${i}]`)
    return `[a${i}]`
  }
  const voice = voices.map((v) => {
    const file = `voice/${v.id}.wav`
    return add(file, `atempo=${v.speed},volume=${(-19 - meanVolume(file)).toFixed(1)}dB`, v.at)
  })
  const music = (video.music ?? []).map((m) => {
    const at = moment(m.at ?? 0, scenes)
    const d = Math.min(m.until == null ? total : moment(m.until, scenes), total) - at
    if (!(d > 0)) throw new Error(`Music "${m.file}" ends before it starts`)
    const skip = m.skip ?? 0
    const fadeOut = Math.min(m.fadeOut ?? 0.6, d)
    return add(m.file, `atrim=${n3(skip)}:${n3(skip + d)},asetpts=PTS-STARTPTS,volume=${m.volume ?? 0.35},afade=t=in:d=${m.fadeIn ?? 0.05},afade=t=out:st=${n3(d - fadeOut)}:d=${fadeOut}`, at)
  })
  if (!voice.length) throw new Error('No scene has lines')
  const finish = `atrim=0:${n3(total)},loudnorm=I=-14:TP=-1.5:LRA=9,aresample=48000[o]`
  const speech = `${voice.join('')}amix=inputs=${voice.length}:normalize=0:duration=longest,highpass=f=70,acompressor=threshold=0.12:ratio=2.5:attack=8:release=120:makeup=1.8,apad=whole_dur=${n3(total)}`
  const graph = music.length
    ? [...chains, `${speech},asplit[v1][v2]`, `${music.join('')}amix=inputs=${music.length}:normalize=0:duration=longest,apad=whole_dur=${n3(total)}[m]`, `[m][v2]sidechaincompress=threshold=0.03:ratio=5:attack=40:release=420[md]`, `[v1][md]amix=inputs=2:normalize=0,${finish}`]
    : [...chains, `${speech},${finish}`]
  return ['-v', 'error', '-y', ...inputs.flatMap((f) => ['-i', f]), '-filter_complex', graph.join(';'), '-map', '[o]', '-ac', '2', out]
}

export const seconds = (file) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]))
export const loadVideo = async () => (await import(pathToFileURL(resolve('video.mjs')))).default
export const isMain = (url) => Boolean(process.argv[1]) && realpathSync(process.argv[1]) === fileURLToPath(url)

if (isMain(import.meta.url)) {
  const video = await loadVideo()
  const plan = timeline(video, (id) => seconds(`voice/${id}.wav`))
  const missing = [
    ...plan.scenes.map((s) => (s.look === 'image' ? s.image : `clips/${s.shot}.mp4`)),
    ...(video.music ?? []).map((m) => m.file),
    ...[video.brand?.font, video.brand?.backdrop].filter(Boolean),
  ].filter((f) => !existsSync(f))
  if (missing.length) throw new Error(`Missing files: ${[...new Set(missing)].join(', ')}`)

  for (const s of plan.scenes.filter((s) => s.look !== 'image')) {
    const needs = (s.start ?? 0) + Math.min(s.d + CROSSFADE, plan.total - s.t) * (s.rate ?? 1)
    const has = seconds(`clips/${s.shot}.mp4`)
    if (needs > has + 0.05) console.warn(`WARN ${s.id}: needs ${needs.toFixed(1)} s of clip and has ${has.toFixed(1)}; it will freeze at the end`)
  }
  for (const format of Object.keys(FORMATS)) {
    const assets = `out/${format}/assets`
    mkdirSync(assets, { recursive: true })
    for (const s of plan.scenes) {
      if (s.look === 'image') copyFileSync(s.image, `${assets}/${basename(s.image)}`)
      else copyFileSync(`clips/${s.shot}.mp4`, `${assets}/${s.shot}.mp4`)
    }
    for (const f of [video.brand?.font, video.brand?.backdrop].filter(Boolean)) copyFileSync(f, `${assets}/${basename(f)}`)
    writeFileSync(`out/${format}/index.html`, html(video, plan, format))
  }
  const meanVolume = (file) => Number(/mean_volume: (-?[\d.]+)/.exec(spawnSync('ffmpeg', ['-hide_banner', '-i', file, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }).stderr)[1])
  execFileSync('ffmpeg', audioArgs(video, plan, meanVolume, 'out/audio.wav'), { stdio: 'inherit' })
  writeFileSync('out/captions.srt', srt(plan.captions))
  writeFileSync('out/plan.json', JSON.stringify({ total: plan.total, middles: plan.scenes.map((s) => Number((s.t + s.d / 2).toFixed(2))) }))
  console.log(`Total ${plan.total.toFixed(1)} s`)
  console.log(plan.scenes.map((s) => `${s.id} ${s.t.toFixed(1)}+${s.d.toFixed(1)}`).join(' | '))
  console.log(plan.captions.map((c) => c.text).join(' / '))
}
