# `video.mjs`

Work folder: `video.mjs`, `clips/`, `voice/`, `music/`, `assets/`, and `out/` (generated).

```js
export default {
  url: 'http://localhost:3000/',
  lang: 'en', locale: 'en-US', timezone: 'America/New_York',
  clock: '2026-06-01T10:00:00-04:00',   // time the app believes it is
  ready: 'h1',                          // selector that means the app has loaded

  brand: {
    address: 'example.com',
    night: '#0d172c', paper: '#fbf3e3', accent: '#b92f26', shadow: '#5a1512', // six-digit hex
    font: 'assets/brand.woff2', backdrop: 'assets/backdrop.jpg',
  },

  voice: {
    id: 'es-419-podcaster-13', language: 'es-419', speed: 1.1,
    style: 'Warm storyteller, close to the microphone, natural and unhurried.',
  },

  // Runs before the page loads, once per shot. `page` is a Playwright page.
  setup: async (page, shot) => {
    await page.route('**/api/**', (route) => route.fulfill({ json: { orders: shot.orders ?? [] } }))
    await page.addInitScript(() => localStorage.setItem('session', 'demo'))
  },

  shots: {
    create: {
      seconds: 6,
      before: ['text=New order'],       // clicked before recording starts
      do: [
        [0.3, 'type', '#name', 'Rosa', 0.8],
        [1.5, 'tap', 'button[type=submit]'],
        [2.5, 'scroll', 'main', 1.4],
        [4, async (page) => page.setInputFiles('input[type=file]', 'assets/photo.png')],
      ],
    },
    dashboard: { seconds: 5, wide: true, path: '/dashboard', css: 'nav{display:none}' },
  },

  lines: {
    hook: { say: 'Rosa sold bread by phone.', style: 'Tender, a little wistful.' },
    create: { say: 'So she opened a shop.', style: 'Hopeful.' },
    visit: { say: 'Visit example dot com.', caption: 'Visit example.com', style: 'Warm invitation.' },
  },

  scenes: [
    { shot: 'create', crop: 0.3, bar: 'type', lines: ['hook', 'create'] },
    { shot: 'dashboard', look: 'wide', cta: true, tail: 1.1, lines: ['visit'] },
  ],

  music: [
    { file: 'music/calm.mp3', until: 'dashboard', volume: 0.35 },
    { file: 'music/bright.mp3', at: 'dashboard', volume: 0.4, fadeOut: 1.8 },
  ],
}
```

## Shots

Phone shots are 405×720 points recorded at 1080×1920. `wide` shots are 1280×720 at 1920×1080.

| Field | Meaning |
|---|---|
| `seconds` | Length of the clip. Leave about a second more than the line needs |
| `path`, `ready`, `clock` | Override the general ones for this shot |
| `settle` | Seconds that pass before recording (1.5) |
| `startWhen` | Function run in the page; recording starts when it returns true |
| `css` | Hides or adjusts things for this shot |
| `do` | `[second, action, selector, ...]`: `tap`, `point` (finger without clicking), `type` (text, seconds), `scroll` (seconds), or a function that receives `page` |

Any other field is yours: `setup` receives the whole shot, so use it to vary the invented data.

Time comes from Playwright's `page.clock`; CSS animations are paused and moved by hand. An app that gets the time from its server needs that answer built from `Date.now()` in the page. `<video>` elements in the app are not controlled.

## Lines

| Field | Meaning |
|---|---|
| `say` | What is spoken. Accepts tags such as `<long pause>` |
| `caption` | What is shown: text, an array of phrases, or `''` for nothing. By default, `say` |
| `style` | Acting direction, added to `voice.style`. English worked well for Spanish narration |
| `speed` | Overrides `voice.speed` |

## Scenes

| Field | Meaning |
|---|---|
| `look` | Card by default; `full` (fills the frame), `wide` (landscape shot), `image` (with `image: 'path'` and an `id` instead of `shot`) |
| `crop` | Card only: fraction of the top of the screen left out, so the part that matters is visible |
| `start`, `rate` | Second of the clip where it begins, and playback speed |
| `lines` | Ids in order. `{ line, at }` pins one to a second of the scene, as in a countdown |
| `lead`, `tail`, `min` | Silence before (0.2) and after (0.22), and minimum length |
| `bar` | Card only: address bar, `'type'` or `'pulse'` |
| `cta` | Large address button |
| `cut`, `zoom` | Hard cut; final scale of the slow zoom (1.12) |
| `id` | Name used by `music`; by default, the shot's. Needed when a shot is used twice |

## Music and effects

`at` and `until` accept seconds, `'scene'`, `'scene+1.2'` or `'scene-0.5'`. `skip` starts inside the file. The music drops by itself while the voice speaks.
