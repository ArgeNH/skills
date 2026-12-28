---
name: making-launch-videos
description: Use when the user wants a narrated launch or promo video of their own app made from its real screens, for TikTok, Instagram, WhatsApp, Facebook, LinkedIn or X, or wants to change one made this way. Covers script, screen capture, AI voice, captions, music and export. Triggers - "make a launch video for my app", "video para redes de mi app", "video de lanzamiento", "redo the video with the new design". Not for AI-generated footage, avatars or ad strategy.
---

# Making Launch Videos

Turn a running web app into a 9:16 and a 4:5 video that tells a story, narrated and captioned.
**Core principle:** the voice sets the timing. Every scene lasts as long as its line, so a change to the script re-times the whole video by itself.

Write the script and talk to the user in their language.

## Setup

Needs Node 22.19+, ffmpeg and Google Chrome. Work in a folder **outside the app's repository**, somewhere durable (`~/Movies/<app>/source`, for example), because the user will ask for changes later:

```bash
npm init -y && npm i playwright-core
```

One file, `video.mjs`, holds everything about this video: brand, shots, lines, scenes and music. Read [`references/video-file.md`](references/video-file.md) before writing it. The scripts in `scripts/` are generic and run from the work folder: `node <skill folder>/scripts/<name>.mjs`.

## 1. Script

Read the app's README, screens and styles, then write a story with one character who wants something, an obstacle, and a payoff that only the app makes possible. Features appear because the story needs them.

- One short sentence per scene, about 3 to 5 seconds. The first scene hooks without context.
- The address is visible from the first second, and the last scene says it aloud.
- Aim for 45 s and stay at 60 s or less, the shortest limit among the networks. [`references/platforms.md`](references/platforms.md) has limits, safe zones and music rights.

Show the user a table of scene, screen, spoken line and on-screen text. **Done when** the user approves the script.

## 2. Voice sample

Do this before recording anything: a voice the user dislikes changes every scene.

1. The key goes in `GEMINI_API_KEY`, or in a private file named by `GEMINI_API_KEY_FILE`. Ask the user to set it outside the chat. With another voice provider, or a human, save each line as `voice/<line id>.wav` and skip `make`.
2. `voice.mjs voices <regex>` lists voices. Choose by accent, persona and description.
3. Generate one line plus the brand name or address. When its pronunciation is not obvious, write two or three phonetic spellings as separate lines (for "acme.io": "Acmi dot eye oh", "Ac-mee dot ee-oh") and let the user choose by ear. `say` holds what is spoken and `caption` what is shown.

**Done when** the user has listened and approved the voice and the pronunciation.

## 3. Capture

Run the app locally with invented data: intercept its backend in `setup` so that no real user appears and the repository stays unchanged. Open the page once before recording, since parallel captures fail while the dev server is still compiling.

`capture.mjs <shot,shot>` controls the page's clock and saves 30 exact frames per second, so heavy scenes come out smooth. Run up to four processes in parallel with different shots.

Look at a strip of each clip:

```bash
ffmpeg -i clips/NAME.mp4 -vf "fps=2,scale=230:-2,tile=8x2" -frames:v 1 NAME.png
```

**Done when** you have looked at every clip: phone layout, right data, the finger lands on its button, no loading states.

## 4. Narration

`voice.mjs make` generates the missing lines; `make <id>` repeats one. Repeat every line whose `say` or `style` changed, or the old audio stays under the new caption. Then `voice.mjs check`:

- **What was heard** matches `say`.
- **Pitch** is close between neighbouring lines. The same voice can come out much higher in one take and sound like another person: regenerate that line. Shouted lines are higher by nature.

**Done when** every line passes, or you have told the user which one does not.

## 5. Edit

`compose.mjs` writes both compositions, the mixed audio and the subtitles, and prints the length and the captions. Then `render.mjs stills` makes a contact sheet per format.

- Fix every `WARN`: the scene outlasts its clip. Lower `rate`, move `start`, or record a longer shot.
- Read the printed captions. Where a break falls badly, give that line a `caption` array.
- In both sheets, no text covers a face, a button or other text, and the important part of the screen is inside the card.

**Done when** both sheets are clean and the total is within the limit agreed in step 1. Check the total again after every later edit: one added closing line can push it past 60 s.

## 6. Render and check

Run `render.mjs final` in the background with a long timeout: it takes minutes, and HyperFrames cancels the render if the command that launched it ends. It renders one format at a time, because concurrent renders cancel each other.

It fails on black frames or a wrong length. Then look at `<format>-cover.png`: many networks use the first frame as the cover, so it has to work alone. Look at `<format>-sheet.png` too, and explain any frozen stretch it reports.

**Done when** both files say `OK` and you have seen the four images.

## 7. Deliver

Copy the videos and `captions.srt` to a folder the user can find, next to the source. Move earlier versions to a subfolder. Tell the user:

- Which file goes to which network, and the length.
- That you cannot hear: the audio was measured, and transcribed by a model if there was a key. Ask them to listen before publishing.
- Where the music comes from, and whether its licence covers promotion on every network. Unknown means it is not cleared.
