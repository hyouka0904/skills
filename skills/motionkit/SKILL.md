---
name: "motionkit"
description: "Make motion graphics for explainer videos: 48 ready animations (labels, zooms, charts, maps, timelines, documents, big text, page transitions) plus 3D scenes built in Blender (models from simple shapes or a 3D file, cutaway, taking apart, assembling, labels), rendered to MP4 or to transparent MOV for a video editor, with optional sound effects, and with the user's recorded narration lined up so motions and subtitles land on the spoken words. Use when asked to animate something, make a clip, transition, chart animation, title, callout, 3D or exploded view, or to see which animations there are. The user picks the animation; this skill offers choices and makes it. For a whole script with the motions chosen for them use videobuild; to write a script use videoscript. 動畫製作、做動畫、選動畫、轉場、標註、圖表動畫、3D 拆解、音效、字幕、旁白錄音對時間。"
---

# Make motion graphics

Paths below are relative to this skill's folder. You write a small JSON project, a script renders it.

Needs Node 22+, Chrome or Edge, and `ffmpeg`. 3D also needs Blender 5.x. Recorded narration also needs Python 3.12+ and a one-time setup. If one is missing, ask before installing it.

## Rules

- Keep projects and results out of this folder and out of public repositories. Work where the user's video lives.
- Only use pictures, footage and models the user may use. Say where borrowed footage comes from with `credit` or `source`.
- Never invent numbers, quotes or documents. A document on screen is the real one: a page of the PDF or a screenshot. No original, no document shot.
- The built-in pictures, chart values and map are stand-ins: replace them, or tell the user which ones are still there.
- Look at a picture sheet before handing over any video.

## Steps

1. Settle which motion. **The user chooses, not you.**
   - They named one: use exactly that one. If the name is slightly off, use the match and say so. If it cannot do what they want, say why and let them decide.
   - They did not name one: offer two to four that fit, one line each on how it would look, and make the page that plays all 48 so they can see them. Then wait for their choice.
   - They pasted settings from that page: use them as they are and replace the content.
   - They want a whole script animated without choosing: that is the `videobuild` skill.

   ```
   node scripts/motion.mjs preview -o OUT.html
   ```

   `node scripts/motion.mjs list` shows all 48 with a short description. `list NAME` shows every setting of one, `demo NAME` prints a project to start from. 3D is a choice too: cutaway, taking apart, assembling, turning, labels.

2. Write the project. [references/project.md](references/project.md) has the format, media, styles, transitions and transparent output. For 3D read [references/scene3d.md](references/scene3d.md).

   ```json
   { "style": "dark", "motion": "拉線標註",
     "params": { "image": "engine.png", "points": [{ "at": [0.4, 0.5], "to": [0.2, 0.2], "text": "汽缸" }] } }
   ```

3. Check it, then look at the sheet it makes (a PNG with N moments):

   ```
   node scripts/motion.mjs check FILE.json
   node scripts/motion.mjs render FILE.json --sheet 12
   ```

   Look for text that is cut off or too small, labels on the wrong spot, things that overlap, and stand-in pictures. Look at the main picture too: a rough drawing stays rough however well it moves, so use a photo, footage or 3D. Fix and repeat.

4. Render. The video goes next to the project unless you pass `-o`.

   ```
   node scripts/motion.mjs render FILE.json
   ```

   Run it in the background when a project is longer than about a minute or has 3D: 3D takes roughly half a second or more per frame at 1080p. Finished 3D is cached in `.motion-cache/`, so changing only the 2D parts is quick.

5. Tell the user the file, its length, what is still a stand-in, and whether it has sound. You cannot hear it: ask them to listen.

## Narration and sound effects

Only when the user wants sound. [references/sound.md](references/sound.md) has the format. In short: `sfx` adds effects. With a recording, put its file in `voice` and the spoken text in `say`, and write `"@詞"` where a motion wants seconds, so it lands on that word. This skill does not generate speech.

## Joining pieces into one video

The user makes pieces one at a time and joins them at the end, so:

- Number each piece in the order it appears, such as `01_開場.json` and `01_開場.mp4`, in one project folder. Keep every JSON file: it is what gets joined.
- When they ask to join, write `film.json` with one entry in `clips` per piece, in number order. Copy in each piece's settings, including its `style`, and give it its number as `page`. Use the finished video (`{ "source": "03.mp4" }`) only when there is no JSON, or for their own footage.
- Show the order and ask where they want transitions, offering the ones marked `*` in `list`. Straight cuts are the default.
- Check, look at the sheet, and render as usual. To replace a piece later, change its clip and render `film.json` again.
- Narration and effects are kept when joining. The sound of the user's own footage is not: say so before joining footage whose sound they need.

## Notes

- Once you set any content of your own, demo words, marks and labels you left out become blank. Pictures, chart data and lists do not: `list NAME` shows which are which.
- Follow the narration: with a recording use `say` and `@` cues, otherwise set `start`, `step` and `duration` by hand.
- Rendering runs at low priority on 4 cores. `--cores 8` is faster but the computer may feel slow.
- If no motion fits, first try nesting one inside another or `over`. To add a new one, copy a similar `MK.def` in `engine/motions-*.js`; it must depend only on time, never on earlier frames.
