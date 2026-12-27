---
name: "videobuild"
description: "Animate a whole video script: read a finished page-by-page script or storyboard, choose the motion for every page yourself, make all pages and transitions with motionkit, and deliver one video per page plus a joined preview. Use when asked to turn an entire script, storyboard or 分頁稿 into animation. For one animation the user picks, use motionkit; to write the script, use videoscript. 把整份分頁稿做成動畫、自動選動畫、整支影片。"
---

# Animate a whole script

You choose the motions. The `motionkit` skill, installed next to this one (`../motionkit`), makes them. If it is missing, stop and say so. Read its [references/project.md](../motionkit/references/project.md) first, and [references/scene3d.md](../motionkit/references/scene3d.md) when a page needs 3D. Its rules about media and invented facts apply here too.

`MK` below means `node <path to motionkit>/scripts/motion.mjs`.

## Steps

1. **Read the whole script.** You need the pages, the spoken text and what each page shows. If it is only an idea or loose text without pages, say that videoscript makes the script, and stop. If a page has no time, use its spoken text: about 5 Chinese characters a second.

2. **Plan every page before making any.** Choose with the table below, then check the settings with `MK list NAME`. Motions named in the script are suggestions: keep them when they fit, and tell the user where you changed one. Then:
   - Settle the look first, in one short card: one sentence, colours, fonts, materials, how things move, what to avoid. Fit it to the subject: food is not blue tech. Use the user's, or propose one and get a yes. Write it as the project's `style`.
   - Decide what the main picture is and keep using it: same object, new part, new angle, more added. A new drawing on every page looks like slides.
   - Main pictures are photos, footage or 3D. Plain drawn shapes are only for diagrams.
   - Say for each page what changes in the picture and what keeps moving after that. If nothing does, stack another motion with `over`, or use moving footage or 3D behind it.
   - Reuse the same main picture and layout when the script returns to it.
   - Do not use the same motion on neighbouring pages unless they are a set.
   - Cut straight between most pages. Save transitions for a new part or a reveal.
   - Use 3D when seeing the shape or the inside matters.

3. **List the missing material**: photos, footage, documents, logos, model files, numbers without a source. Use files the user has. For the rest, put a plain text page that says what belongs there, such as `{ "text": "待補:工廠實拍" }`. Never make up a document or a number; documents are real pages, not redrawn ones. Fill in every picture, list and data setting of a motion: those show demo content when left out. Demo words go blank by themselves.

4. **Write one project**, `film.json`, in the user's project folder, outside public repositories. Give every clip its script page number:

   ```json
   { "style": "dark", "clips": [
     { "page": 1, "motion": "大字登場", "duration": 4, "params": { "text": "電梯為什麼不會掉?" } },
     { "transition": "穿進去", "sec": 0.8 },
     { "page": 2, "motion": "拉線標註", "duration": 9.2, "params": { "image": "elevator.png" } }
   ] }
   ```

   A page may have several clips with the same `page`. A transition counts as part of the page after it, so take its `sec` off that page: page 2 above lasts 10 seconds. Set `start` and `step` so that each item appears when it is spoken. If the user has recorded the narration, put the file in `voice` and the spoken text of each page in `say`, use `@` cues and leave out `duration`: read motionkit's [references/sound.md](../motionkit/references/sound.md).

5. **Check** with `MK check film.json`. It prints the length of every page: compare them with the script.

6. **Look at it** with `MK render film.json --sheet 24`, using at least two moments a page (`--sheet 40` for 20 pages). Fix cut-off or tiny text, overlaps, wrong labels, empty pages, pictures that stand still for more than two seconds, rough-looking main pictures, and pictures that do not match the spoken text. Repeat until clean.

7. **Render** with `MK render film.json` in the background. It writes `film.mp4` and one file per page in `film_pages/`. Look at a few frames of the result.

8. **Report**: a table of page, motion and reason; the motions you changed; what is still 待補; whether it has sound. To change one page, the user names the page and the motion: edit that clip and render again.

## Which motion

| The page does this | Motions |
|---|---|
| Asks a question, starts a part, gives a name to something | 大字登場, 章節字卡, 底色換掉 |
| Gives many examples | 列舉很多, 小窗彈出, 一個變無數個 |
| Says what the parts are | 拉線標註, 沿長軸拆開, 零件逐個加, 3D |
| Explains how it works inside | 長出外殼, 資料變講解圖, 局部放大圈, 3D cut |
| Follows a process or money | 線條自己畫出來, 東西沿箭頭流動, 地圖標點連線, 大圖上走鏡頭 |
| Compares | 拉開對比, 比大小, 表格填格 |
| Shows change over time | 曲線畫出, 時間軸往右走, 改數字重算 |
| Calculates | 算式接龍, 數字滾動 |
| Proves with a source | 從下升起蓋住 (document, then a second behind it), 畫線翻譯, 長頁快捲後停住, 小窗彈出, 影片裝進老電視 |
| Goes through a list | 目錄點亮, 圓圖彈出, 講完縮到角落 |
| Rejects or warns | 打叉、打勾、蓋章, 變紅警告 |
| Brings in or picks the subject | 主角登場, 超大字墊在主體後面, 只亮一個, 從一群選一個放大 |
| Swaps one thing for another | 手伸進來拿放, 拉開對比 |
| Breaks into branches or widens the scope | 樹狀分支長出, 範圍一層層變大 |
| Explains an abbreviation | 縮寫展開 |
| Only moves to the next page | 穿進去, 從下升起蓋住, 整排推過去, 縮出來, 閃白換場, 掉格、雜訊換場, 碎成粒子, 主題物撲鏡頭 |
