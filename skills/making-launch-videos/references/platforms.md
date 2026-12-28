# Platforms

Checked on 2026-12-24 in official pages; several limits come from API or ads documentation, and apps can allow more. Look up again whatever a decision depends on.

| Network | File | Limits that matter |
|---|---|---|
| TikTok | 9:16 | H.264, 23–60 fps |
| Instagram Reels | 9:16 | 300 MB |
| Instagram Stories | 9:16 | **60 s**, 100 MB |
| WhatsApp status | 9:16 | 90 s |
| WhatsApp chat | 9:16 | 64 MB on a slow connection |
| Facebook | 9:16 | Videos are published as reels |
| LinkedIn | 4:5 | 15 min; 10 min on pages |
| X | 4:5 or 9:16 | 140 s on free accounts; documented maximum 1280×1024, hence 1024×1280 |

At the bitrate of `render.mjs`, a minute weighs about 53 MB. The choice of 4:5 for LinkedIn and X is a judgement (it takes up more height), not an official recommendation.

## Safe zones

Meta asks ads to keep text and logos out of the top 14 %, the bottom 35 % and 6 % on each side. In 1080×1920 that leaves y 269–1248 and x 65–1015. The composition keeps captions and the call to action inside. The small address label sits at y 196, slightly above.

## Music

- One video for every network needs music that is the user's own or licensed for promotion on all of them.
- The TikTok commercial library covers TikTok only. CapCut's commercial sounds cover CapCut and TikTok.
- Meta requires a licence for commercial use of music. Announcing an app can count as commercial even when it is free.

## Captions

Text inside the picture is the only kind that looks the same everywhere. `captions.srt` is an extra for Facebook, LinkedIn and X.
