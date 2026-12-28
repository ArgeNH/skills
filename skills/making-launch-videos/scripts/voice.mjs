// node voice.mjs voices [regex]   lists Gemini voices for voice.language
// node voice.mjs make [id,id]     generates voice/<id>.wav (without ids: only the missing ones)
// node voice.mjs check [id,id]    length and pitch of each take; with a key, also what a model hears
// Key: GEMINI_API_KEY, or GEMINI_API_KEY_FILE with the path of a file that holds it.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { isMain, loadVideo, seconds } from './compose.mjs'

const MODELS = { speech: 'gemini-3.8-flash-tts', listen: 'gemini-3.5-flash' } // worked on 2026-12-24

// Median pitch in Hz of 16-bit mono samples, by autocorrelation over the loud 80 ms windows.
export function pitch(samples, rate) {
  const step = Math.max(1, Math.floor(rate / 16000))
  const a = Float64Array.from({ length: Math.floor(samples.length / step) }, (_, i) => samples[i * step])
  const sr = rate / step
  const size = Math.round(0.08 * sr)
  const rms = (from, to) => Math.sqrt(a.subarray(from, to).reduce((sum, x) => sum + x * x, 0) / (to - from))
  const loud = rms(0, a.length) * 0.6
  const found = []
  for (let i = 0; i + size < a.length; i += size) {
    if (rms(i, i + size) < loud) continue
    let best = 0
    let lag = 0
    let zero = 0
    for (let k = 0; k < size; k++) zero += a[i + k] ** 2
    for (let l = Math.floor(sr / 420); l < sr / 90; l++) {
      let c = 0
      for (let k = 0; k < size - l; k++) c += a[i + k] * a[i + k + l]
      if (c > best) [best, lag] = [c, l]
    }
    if (best > zero * 0.5) found.push(sr / lag)
  }
  return found.sort((x, y) => x - y)[Math.floor(found.length / 2)] ?? NaN
}

if (isMain(import.meta.url)) {
  const video = await loadVideo()
  const [command, arg] = process.argv.slice(2)
  const key = (process.env.GEMINI_API_KEY ?? (process.env.GEMINI_API_KEY_FILE && readFileSync(process.env.GEMINI_API_KEY_FILE, 'utf8')))?.trim()
  const api = async (path, body) => {
    if (!key) throw new Error('Set GEMINI_API_KEY or GEMINI_API_KEY_FILE')
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { 'x-goog-api-key': key, 'content-type': 'application/json' },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(80000),
    })
    const json = await res.json()
    if (!res.ok) throw new Error(`${res.status} ${JSON.stringify(json).slice(0, 400)}`)
    return json
  }
  const ids = arg?.split(',') ?? Object.keys(video.lines)
  const unknown = command === 'voices' ? [] : ids.filter((id) => !video.lines[id])
  if (unknown.length) throw new Error(`Not in lines: ${unknown.join(', ')}`)
  const wav = (id) => `voice/${id}.wav`
  let failed = false

  if (command === 'voices') {
    const match = new RegExp(arg ?? '.', 'i')
    let page = ''
    do {
      const r = await api(`voices?language_code=${video.voice.language}&page_size=100${page && `&page_token=${encodeURIComponent(page)}`}`)
      for (const v of r.voices ?? []) {
        const row = [v.id, v.accent, v.gender, v.pitch, v.persona, v.context, v.description].join(' | ')
        if (match.test(row)) console.log(row.slice(0, 260))
      }
      page = r.next_page_token ?? r.nextPageToken ?? ''
    } while (page)
  } else if (command === 'make') {
    mkdirSync('voice', { recursive: true })
    const queue = arg ? ids : ids.filter((id) => !existsSync(wav(id)))
    const make = async (id, attempt = 1) => {
      const { say, style = '' } = video.lines[id]
      try {
        const r = await api('interactions', {
          model: video.voice.model ?? MODELS.speech,
          input: [{ type: 'user_input', content: [{ type: 'text', text: say, annotations: [{ type: 'speech_metadata', style: `${video.voice.style ?? ''} ${style}`.trim() }] }] }],
          response_format: { type: 'audio' },
          generation_config: { speech_config: [{ voice: video.voice.id }] },
        })
        const audio = r.steps.filter((s) => s.type === 'model_output').flatMap((s) => s.content).filter((c) => c.type === 'audio').at(-1).data
        writeFileSync(`voice/${id}.raw`, Buffer.from(audio, 'base64'))
        const trim = 'silenceremove=start_periods=1:start_threshold=-45dB'
        execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', `voice/${id}.raw`, '-af', `${trim},areverse,${trim},areverse,aresample=48000`, '-ac', '1', wav(id)])
        console.log(id, `${seconds(wav(id)).toFixed(2)} s`)
      } catch (e) {
        if (attempt === 4) {
          failed = true
          return console.error(id, 'FAILED', e.message)
        }
        await new Promise((r) => setTimeout(r, e.message.startsWith('429') ? 9000 : 1500))
        return make(id, attempt + 1)
      }
    }
    await Promise.all(Array.from({ length: 5 }, async () => { while (queue.length) await make(queue.shift()) }))
  } else if (command === 'check') {
    await Promise.all(ids.map(async (id) => {
      const pcm = execFileSync('ffmpeg', ['-v', 'error', '-i', wav(id), '-ac', '1', '-ar', '16000', '-f', 's16le', '-'], { maxBuffer: 1 << 28 })
      const hz = pitch(new Int16Array(pcm.buffer, pcm.byteOffset, pcm.length >> 1), 16000)
      let heard = ''
      if (key) try {
        const r = await api(`models/${MODELS.listen}:generateContent`, { contents: [{ parts: [
          { inlineData: { mimeType: 'audio/wav', data: readFileSync(wav(id)).toString('base64') } },
          { text: 'Transcribe exactly what is heard. Then, in 15 words at most: accent, emotion and any defect (cut, noise, mispronounced word, robotic voice). Format: TRANSCRIPT | NOTE' },
        ] }] })
        heard = `\n  expected: ${video.lines[id].say}\n  heard:    ${r.candidates[0].content.parts.map((p) => p.text).join('').trim().replace(/\n/g, ' ')}`
      } catch (e) {
        failed = true
        heard = `\n  listening FAILED: ${e.message}`
      }
      console.log(`${id} ${seconds(wav(id)).toFixed(2)} s, ${hz.toFixed(0)} Hz${heard}`)
    }))
    if (!key) console.log('No key: nothing listened to these takes, only measured them')
  } else {
    console.error('Usage: node voice.mjs voices|make|check')
    failed = true
  }
  process.exit(failed ? 1 : 0)
}
