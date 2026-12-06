# Noodle collage launch video

A 42 second launch promo for Noodle in a paper cut-out collage style: flat shapes taken from Noodle himself, kinetic type, the real UI rebuilt as cards, and drawn desk-life cut-outs. Every frame and every sound comes from the code in this folder. There is no music and no voice. The sound is a percussive bed on the beat grid plus designed effects, with one chime on the end card.

## Render

```sh
cd video-collage
npm install                     # once: puppeteer-core, which drives the Chrome you already have
node render.mjs --workers 6     # writes out/noodle-collage.mp4 and out/contact.png
```

A full render takes 15 to 25 minutes with 6 workers. Other options:

| Option | What it does |
| --- | --- |
| `--still 3.2,9,21.5` | Only render PNG stills at those seconds into `out/stills/`. Use this while working on a shot. |
| `--from 600 --to 900 --clip` | Render only those frames and encode them, with their stretch of sound, to `out/clip.mp4`. |
| `--keep` | Keep the PNG frames in `out/frames/` after encoding. |
| `--encode-only` | Re-make the sound, mp4 and contact sheet from `out/frames/` (needs an earlier `--keep`). |

Chrome is expected at `/usr/bin/google-chrome` (set `CHROME=` for another). Output: 1920x1080, 60 fps, H.264 high, yuv420p, AAC 256 kb/s 48 kHz, audio peak trimmed to about -1.2 dBFS after encoding.

## Where things live

| File | What it does |
| --- | --- |
| `src/timeline.js` | **The timeline.** Shot boundaries and wipes, every timed event (`EV`), and `cues()`, the sound cue list built from those same numbers. Move an event there and its sound moves with it. |
| `src/main.js` | The picture. `renderFrame(n)` builds frame `n` from scratch: one function per shot, the geometric wipes between them, springs with overshoot and squash on the type, cut-outs stepped at 12 fps. No clocks, no CSS animation, seeded randomness. |
| `src/art.js` | The drawn cut-outs: the person at the desk (side view, with a spine drawn in Noodle's colours that bends with him), standing and stretching, chair, desk, monitor, mug, glass, plant, eye, headset. |
| `src/noodle.js` | Noodle in code (from `video/`, ported from `tools/noodle.py`) with pose blending, so he and the person can slump together. |
| `src/style.css`, `src/index.html` | Fonts (Fredoka, Nunito from `core/fonts`), the paper cut-out filter (cream edge and hard offset shadow), the static paper grain, the UI card styles rebuilt from `design/a-noodle`. |
| `audio/synth.mjs` | Synthesises every sound (knock, woodblock, shaker, rimshot, paper flips, pops, whooshes, clink, confetti, the chime), adds a small reverb, limits and normalises. `node audio/synth.mjs` writes just the WAV. |
| `render.mjs` | Serves the project root, renders frames in parallel headless Chrome, synthesises the sound, encodes with ffmpeg, makes the contact sheet. |

Noodle's poses come from `core/assets/*.svg` and his code twin. Nothing is photographic: every image is drawn in SVG here or taken from the project's own assets (see CREDITS.md).

## The grid

120 BPM: one beat is 0.5 s, 30 frames. Every cut lands on a whole beat; words and cut-outs land on whole, half or quarter beats. The bed is a soft low knock on beats 1 and 3 of each bar, a woodblock on 2 and 4 and a shaker tick on every off-beat. It drops out for the GET UP hit, whispers through "Quiet on calls", and stops for the end chime.

## Shot list

Times in seconds (beats in brackets).

| # | Time | Shot | On screen | Sound |
| --- | --- | --- | --- | --- |
| 1 | 0.0 to 3.0 (0 to 6) | **Say hello.** A pasta yellow field. A tomato half circle flips up, a mint dot pops, a noodle stroke draws itself and gets a head. A cream circle grows out of the dot. Words pop in with squash and stretch, then drop away. | "Say hello to..." | knock and shaker start, paper flip, pops, marker zip, a woodblock per word |
| 2 | 3.0 to 6.0 (6 to 12) | **The mark.** The noodle stroke flies into place, gets a face and blinks; the letters spring in and lock beside him. | "noodle" | whoosh, boing, a rising woodblock per letter, rimshot on the lock |
| 3 | 6.0 to 11.0 (12 to 22) | **What it is.** A GNOME top bar slams down, Noodle jumps into its indicator, the letters fall away, desk cut-outs burst out from behind him. A marker arrow runs from the sentence to the indicator; 48m becomes 47m. | "A break reminder / that lives in / your top bar." · "he slumps as you sit, then gets you up" · `Thu 3 Dec 14:02`, `48m` | flip, five paper flips for the burst, pops, sticker slap, zip, tick |
| 4 | 11.0 to 17.0 (22 to 34) | **He copies your spine.** Slide wipe through yellow and tomato bands. The person at the desk, his spine drawn as a noodle, and Noodle on a lilac block bend together: upright, lean (13 s), slump (15 s). A minutes dial runs 04 to 49. | "He copies your spine." · `MIN 04` to `49`, "sitting" · tags "you", "him" · bubbles "Spine like a breadstick." / "A slight lean. Mostly." / "I am becoming a croissant." | woodblocks on the words, rubbery squish on each pose change |
| 5 | 17.0 to 22.0 (34 to 44) | **Sit too long, he nags.** Circle wipe out of Noodle's head. A level ladder fills 1 to 4 while the real cards slide in and shove each other aside, each bigger and hotter; the block behind them flips colour each level. The last card shakes, Noodle ties himself in a knot and sweats. | "Sit too long, he nags." · "level 1: heads-up" to "level 4: pressure" · cards: "Two minutes. Wrap up the sentence." / "Psst. Down here. That's 50 minutes. Stand up with me for 5?" / "Hi. It's me. Your spine." / "FINAL NOTICE. One of us has to stand up, and I do not have legs." `Takeover in 0:03` to `0:00` | flip and pop per card, boing, countdown ticks, a riser into the cut |
| 6 | 22.0 to 25.0 (44 to 50) | **GET UP.** Dark circle wipe, then tomato. The words slam in with a camera kick; the slumped person springs up and stretches, Noodle goes from knot to tall. | "TAKEOVER · IGNORED FOR 15 MINUTES" · "GET UP." · "Fine. I'm taking the break for both of us." | two hits (the bed stops for them), boing, shimmer |
| 7 | 25.0 to 28.0 (50 to 56) | **Quiet on calls.** Mint blinds wipe. The person in a headset, a call card with a live dot, chips for what Noodle listens for, Noodle in headphones. | "Quiet on calls." · "mic", "camera", "screen share" · "On a call · 12:41" · "You talk. I count." | the bed drops to a whisper, a "shh", soft ticks |
| 8 | 28.0 to 32.0 (56 to 64) | **The extras.** Sky slide wipe, then a carousel of three panels sliding left. | "Eye breaks." "Every 20 minutes, look far away." card "Look far away. A window counts." with a 20 s ring · "Water, counted." "I drank a glass" `3 of 8` to `4 of 8` · "Streaks & stats." "3 of 4 move breaks", "4 of 8 glasses", "2 days" to "3 days streak" | blink, whooshes, glass clink, pop |
| 9 | 32.0 to 36.0 (64 to 72) | **Break done.** Mint and yellow slide wipe. A break ring counts 0:03 to 0:00 with Noodle peeking; at 0:00 confetti bursts, the person and Noodle stretch tall, the ring tucks into a corner. | "Break time." · `0:03` to `0:00`, "break left" / "break done" · "Less slump. More stretch." · "Break done. You look taller." | count ticks, confetti pop and scatter, woodblocks on the words |
| 10 | 36.0 to 42.0 (72 to 84) | **End card.** Four colour panels slam in from the edges, then pull back to frame the cream centre: Noodle and the wordmark, the line, the chip. He blinks. | "noodle" · "The break reminder that lives in your top bar." · "Free and open source · GNOME today, more platforms coming" | whoosh, slap, flip, the one chime |
