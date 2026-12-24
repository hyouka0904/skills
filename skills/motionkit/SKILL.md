---
name: "motionkit"
description: "Plan and make explainer videos: loads the video-making notes (script writing, structure, worked examples, which motion fits which page), then makes motion graphics: 48 ready animations (labels, zooms, charts, maps, timelines, documents, big text, page transitions) plus 3D scenes built in Blender (models from simple shapes or a 3D file, cutaway, taking apart, assembling, labels), rendered to MP4 or to transparent MOV for a video editor. Use when asked to animate something, make a clip, transition, chart animation, title, callout, 3D or exploded view, to write a video script or storyboard, or to turn one into video pieces. 影片製作、寫稿、排架構、動畫製作、做動畫、轉場、標註、圖表動畫、3D 拆解、把分鏡做成影片。"
---

# Make motion graphics

Paths below are relative to this skill's folder. You write a small JSON project, a script renders it.

Needs Node 22+, Chrome or Edge, and `ffmpeg`. 3D also needs Blender 5.x. If one is missing, ask before installing it.

## First: load the video-making notes

```
node scripts/motion.mjs notes
```

This downloads or updates the private `videomaker` repository in `~/.claude/videomaker` (or `$VIDEOMAKER_DIR`) and prints its README, which says what to read for each kind of task. Then:

- **Idea, sources, script, structure or storyboard**: read the files the README names before writing. Show the page-by-page script to the user and wait for their approval before animating.
- **A finished script to animate**: read `guides/動作.md`. Motion names there are the same as here.
- **One specific animation**: the README is enough.

If it prints `NO NOTES`, tell the user in one line and go on with this skill alone. Those notes are private: never copy them into a public place.

## Rules

- Keep projects and results out of this folder and out of public repositories. Work where the user's video lives.
- Only use pictures, footage and models the user may use. Say where borrowed footage comes from with `credit` or `source`.
- Never invent numbers, quotes or documents. The built-in sample pictures, map and page are stand-ins: replace them, or tell the user which ones are still there.
- Look at a picture sheet before handing over any video.

## Steps

1. Pick the motion by what the sentence has to do:

   | The script does this | Motions |
   |---|---|
   | Asks a question, starts a part | 大字登場, 章節字卡, 底色換掉 |
   | Gives many examples | 列舉很多, 小窗彈出, 一個變無數個 |
   | Says what the parts are | 拉線標註, 沿長軸拆開, 零件逐個加, 3D |
   | Explains how it works inside | 長出外殼, 資料變講解圖, 局部放大圈, 3D cut |
   | Follows a process or money | 線條自己畫出來, 東西沿箭頭流動, 地圖標點連線, 大圖上走鏡頭 |
   | Compares | 拉開對比, 比大小, 表格填格 |
   | Shows change over time | 曲線畫出, 時間軸往右走, 改數字重算 |
   | Calculates | 算式接龍, 數字滾動 |
   | Proves with a source | 畫線翻譯, 長頁快捲後停住, 影片裝進老電視 |
   | Goes through a list | 目錄點亮, 圓圖彈出, 講完縮到角落 |
   | Rejects or warns | 打叉、打勾、蓋章, 變紅警告 |
   | Brings in or picks the subject | 主角登場, 超大字墊在主體後面, 只亮一個, 從一群選一個放大 |
   | Swaps one thing for another | 手伸進來拿放, 拉開對比 |
   | Breaks into branches or widens the scope | 樹狀分支長出, 範圍一層層變大 |
   | Explains an abbreviation | 縮寫展開 |
   | Only moves to the next page | 從下升起蓋住, 整排推過去, 縮出來, 閃白換場, 掉格、雜訊換場, 碎成粒子, 主題物撲鏡頭 |

   `node scripts/motion.mjs list` shows all 48. `list NAME` shows every setting of one, `demo NAME` prints a project to start from.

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

   Look for text that is cut off or too small, labels on the wrong spot, things that overlap, and stand-in pictures. Fix and repeat.

4. Render. The video goes next to the project unless you pass `-o`.

   ```
   node scripts/motion.mjs render FILE.json
   ```

   Run it in the background when a project is longer than about a minute or has 3D: 3D takes roughly half a second or more per frame at 1080p. Finished 3D is cached in `.motion-cache/`, so changing only the 2D parts is quick.

5. Tell the user the file, its length, what is still a stand-in, and that it has no sound. Sound and final cutting happen in their editor.

## Notes

- One motion per file is easiest to use in an editor. Use `clips` when the user wants the pieces already joined.
- Follow the narration: set `start`, `step` and `duration` so each item lands on its word.
- The user can choose from a page that plays all 48: `node scripts/motion.mjs preview -o OUT.html`.
- Rendering runs at low priority on 4 cores. `--cores 8` is faster but the computer may feel slow.
- If no motion fits, first try nesting one inside another or `over`. To add a new one, copy a similar `MK.def` in `engine/motions-*.js`; it must depend only on time, never on earlier frames.
