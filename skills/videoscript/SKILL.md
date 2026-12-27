---
name: "videoscript"
description: "Research a topic and write the script for an explainer video: collect sources, pick a story structure, and write a page-by-page script that says what is spoken, what is shown and which motion to use on each page. Follows the private videomaker notes. Use when asked to research a video topic, write or improve a video script, choose a structure, or make a storyboard. Does not make animations; videobuild and motionkit do. 影片題目、收集資料、寫稿、選骨架、排架構、分頁稿、分鏡。"
---

# Write an explainer video script

This skill ends with a page-by-page script. It does not animate. After the user approves the script, `videobuild` animates all of it, or the user picks single animations with `motionkit`.

## Steps

1. Load the notes (`python3` outside Windows):

   ```
   python scripts/notes.py
   ```

   The path is relative to this skill's folder. It downloads or updates the private `videomaker` repository in `~/.claude/videomaker` (or `$VIDEOMAKER_DIR`) and prints its README. If it prints `NO NOTES`, stop and tell the user why: the method lives in those notes.

2. Read `guides/寫稿.md` and `guides/架構.md` in full. Read `guides/動作.md` before filling in motions.

3. Research. Break the topic into small questions as 寫稿.md describes, and find an original source for each. Record the source, year and scope of every number and claim. Mark what you could not confirm as 未證實.

4. Pick a structure from 寫稿.md. Tell the user which one, why, and what else you considered. Read the matching example in `guides/範例.md`, only that one.

5. Write the script in the hand-over format at the end of 寫稿.md, with the page table from 架構.md. Motion names must come from `guides/動作.md`, so videobuild and motionkit can use them unchanged. Save it as `films/<name>/script.md`, and the source of every fact as `films/<name>/sources.md`, with a short English `<name>`. Put `films/` in the user's own copy of `videomaker` if there is one, not in `~/.claude/videomaker`; otherwise in their project folder. If videobuild is installed next to this skill, make the folder with `node ../videobuild/scripts/film.mjs init <name>`, run from the folder that holds `films/`. Commit or push only when the user says so.

6. Go through the checklist in 寫稿.md, fix what fails, then show the user the script and wait. Do not start animating until they approve it.

## Rules

- Never invent numbers, quotes or documents.
- Learn the method, not the content: do not copy sentences, pictures, title formats or characters from the studied channel.
- Write in the user's language.
- The notes are private. Never copy them into a public place.
