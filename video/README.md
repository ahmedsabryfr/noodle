# Noodle launch video

A 38 second teaser for Noodle: black glass, slow macro camera, one warm character in it. Every frame and every sound is made by the code in this folder.

## Render

```sh
cd video
npm install          # once: puppeteer-core, which drives the Chrome you already have
npm run render       # writes out/noodle-launch.mp4 and out/contact.png
```

It takes about 10 to 12 minutes on 16 cores. Options, passed after `node render.mjs`:

| Option | What it does |
| --- | --- |
| `--still 3.2,9,21.5` | Only render PNG stills at those seconds into `out/stills/`. Use this while working on a shot. |
| `--workers 8` | Number of Chrome instances rendering in parallel. Defaults to cores minus four, at most 12. |
| `--keep` | Keep the PNG frames in `out/frames/` after encoding. |
| `--encode-only` | Skip the frames: re-make the sound, the mp4 and the contact sheet from the frames already in `out/frames/` (needs an earlier `--keep`). |

Chrome is expected at `/usr/bin/google-chrome`; set `CHROME=/path/to/chrome` to use another one. The output is 1920x1080, 60 fps, H.264 high profile, yuv420p, AAC 256 kb/s at 48 kHz.

## How it works

| File | What it does |
| --- | --- |
| `src/timeline.js` | **The timeline.** Shot boundaries, every timed event (typing, pose changes, selections, the countdown), and `cues()`, the list of sound cues built from those same numbers. |
| `src/main.js` | The picture. `renderFrame(n)` puts the page in the exact state of frame `n`. No clocks, no CSS animations, all randomness seeded. |
| `src/noodle.js` | Noodle drawn in code, ported from `tools/noodle.py`, with pose blending so he can spring from upright to lean to slump and overshoot on the way. |
| `src/style.css` | Fonts and the materials (black glass, cards, tiles). |
| `audio/synth.mjs` | Synthesises every sound from oscillators and filtered noise, adds a small reverb, limits and normalises to -1 dBFS peak. `node audio/synth.mjs` writes just the WAV. |
| `render.mjs` | Serves the project root, renders frames in parallel headless Chrome, synthesises the sound, encodes with ffmpeg (adding fine luma grain), makes the contact sheet. |

The character art comes straight from `core/assets/*.svg` and `core/fonts/`. JetBrains Mono (OFL, licence in `fonts/`) is used for the mono cards.

The grid is 120 BPM: one beat is 0.5 s, 30 frames. All cuts land on whole or half beats. Picture and sound both read `src/timeline.js`, so moving an event there moves its sound with it.

## Shot list

Times are seconds (beats in brackets).

| # | Time | Shot | On screen | Sound |
| --- | --- | --- | --- | --- |
| 1 | 0.0 to 2.0 (0 to 4) | **Black glass.** Fade up on glossy black folds; a light streak crosses; a warm out-of-focus dot hints at him. | nothing | low whoosh with the streak |
| 2 | 2.0 to 6.0 (4 to 12) | **The top bar.** Macro camera glides along a dark GNOME top bar, past the clock, and lands on the indicator at 4.5 s. Noodle hops when found, blinks; 48m rolls to 47m. | `Thu 3 Dec 14:02`, `48m`, `47m` | glide whoosh and thud, tick on arrival, blink pips, tick on the roll |
| 3 | 6.0 to 13.0 (12 to 26) | **Posture.** Noodle on a glossy floor with his reflection. Minutes run 04 to 49; he springs upright to lean (8.0 s) to slump (10.0 s), with squash and overshoot. His lines rise in word by word. | `MINUTE 04 / 50` counter and bar; "Spine like a breadstick. Enjoy it." / "A slight lean. Nothing to tell your mother about." / "I am becoming a croissant." | thud on the cut, a soft tick per minute, rubbery squish on each pose change, blinks |
| 4 | 13.0 to 18.0 (26 to 36) | **The nudge.** Extreme close-up as the card types itself; camera follows the caret, then pulls back to the whole card while Noodle drops in from the top bar on a spring. A gold selection lands on Start break, then jumps to snooze, which gets pressed. | `MINUTE 50 · BREAK IS DUE`, "Psst. Down here.", "That's 50 minutes. Stand up with me for 5?", `Start break`, `5 more minutes` | pop on arrival, one key click per typed letter, ticks on the selection, a press |
| 5 | 18.0 to 21.0 (36 to 42) | **Escalation.** Glossy tiles slide past in 3D with motion blur; the gold selection climbs the levels, colour drains as it goes. A pill underneath quotes him. | `01 HEADS-UP`, `02 NUDGE`, `03 NAG`, `04 PRESSURE`, `05 TAKEOVER`; "Two minutes. Wrap up the sentence." / "Psst. Down here." / "Hi. It's me. Your spine." / "FINAL NOTICE." / "GET UP." | whoosh, rising ticks per level, the tension riser starts |
| 6 | 21.0 to 23.5 (42 to 47) | **Final notice.** Greyed screen, rays, red edges pulsing; Noodle draped over the card sweating; the countdown punches down each beat with a camera kick. | `LEVEL 4 OF 5 · 8 MIN OVERDUE`, "FINAL NOTICE.", "One of us has to stand up, and I do not have legs.", `Takeover in 0:04` to `0:00` | thud, a louder tick per count, drips, the riser climbs to the cut |
| 7 | 23.5 to 25.5 (47 to 51) | **Takeover.** "GET" slams in on the hit, "UP." on the half beat after; shake, flash, reflection. | "GET UP.", `TAKEOVER · IGNORED FOR 15 MINUTES` | big hit, smaller hit, tick |
| 8 | 25.5 to 28.0 (51 to 56) | **Reach up.** Noodle springs up from below at full length; lines pop in on the beat; sparkles. | "Reach up." / "Like me." / "Higher." / "Pretend the ceiling owes you money." | whoosh and boing, three rising plucks, shimmer, tick |
| 9 | 28.0 to 34.0 (56 to 68) | **Mono cards.** Hard cuts on black, tiny glyph of Noodle beside each. | `EYE BREAKS, EVERY 20 MIN` · `WATER, COUNTED` · `STREAKS` · `QUIET WHILE YOU ARE ON A CALL` · `FREE AND OPEN SOURCE` · `NOODLE` · `NOODLE` (centred) · `NOODLE / STAND UP WITH ME` | a crisp tick on every cut |
| 10 | 34.0 to 34.25 (68 to 68.5) | Black. | | |
| 11 | 34.25 to 38.0 (68.5 to 76) | **The mark.** Noodle pops up out of nothing with a warm bloom, blinks twice, fade to black. | `NOODLE` | warm chord hit with sub and shimmer, blink pips |
