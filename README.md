# skills

My Claude Code skill library. `main` is the source of truth.

| Skill | Purpose |
|---|---|
| [motionkit](skills/motionkit/SKILL.md) | Plan explainer videos and make their 2D and 3D motion graphics ([how to use](#motionkit)) |
| [onboard](skills/onboard/SKILL.md) | Write standard agent rules into a project and build its `docs/` |
| [skillsync](skills/skillsync/SKILL.md) | Sync this library to a machine or cloud session |
| [videoparse](skills/videoparse/SKILL.md) | Turn videos into scripts, shot sheets and key frames an agent can read |

## First-time setup

Needs Git and Python 3. Use `python` instead of `python3` on Windows.

```bash
git clone https://github.com/hyouka0904/skills.git
```

```bash
python3 skills/skills/skillsync/scripts/sync.py sync
```

```bash
python3 ~/.claude/skills/skillsync/scripts/sync.py install-hook
```

The last command syncs at every session start, so whatever is on `main` gets installed and run automatically.

## motionkit

用 AI 做講解影片的動畫。直接跟 Claude 說要做什麼,或輸入 `/motionkit` 再接你的要求。

它會先下載或更新影片製作筆記(私人 repo [videomaker](https://github.com/hyouka0904/videomaker):寫稿手法、架構、範例、動作對照),再照筆記做事。沒有權限讀那個 repo 的人,只能用動畫的部分。

### 需要先裝

- Node 22 以上、Chrome 或 Edge、ffmpeg
- 要做 3D 才需要 Blender 5.x
- 要讀筆記:Git,而且已經登入有權限的 GitHub 帳號

### 怎麼說

| 你想要 | 可以這樣說 |
|---|---|
| 從題目開始 | `/motionkit 題目是「電梯為什麼不會掉下來」,幫我收集資料、選骨架、寫分頁稿` |
| 把稿子變動畫 | `/motionkit 照這份分頁稿,一頁做一段動畫` |
| 做一個動畫 | `/motionkit 用「拉線標註」標出 engine.png 的三個部位,深色風格` |
| 做 3D | `/motionkit 做一個 3D 馬達,剖開看裡面,再拆開標上零件名字` |
| 疊在自己的影片上 | `/motionkit 做透明背景的標註,我要放進剪輯軟體` |
| 看有哪些動作 | `/motionkit 開預覽頁給我看` |

### 流程

1. AI 收集資料,選一種寫稿手法和架構,寫出分頁稿。
2. 你看過、改到滿意。
3. AI 把每一頁做成動畫,先給你看截圖,再輸出影片。
4. 你在剪輯軟體加配音和音樂,拼成影片。

### 有什麼

- **48 個平面動作**:換頁、東西出場、指出重點、文字和數字、圖表和地圖、放證據。
- **3D**:用基本零件或現成模型檔,剖開、拆開、組裝、旋轉、標名字。輸出後可以用 Blender 手動改。
- **4 種風格**:`dark` 深色簡報、`paper` 紙本圖解、`film` 老電影、`terminal` 終端機。顏色和字體可以改。
- **輸出**:MP4,或透明背景的 MOV。

### 自己下指令

在 `skills/motionkit` 資料夾裡:

| 指令 | 做什麼 |
|---|---|
| `node scripts/motion.mjs preview -o 預覽.html` | 產生可以播放 48 個動作的網頁 |
| `node scripts/motion.mjs list` | 列出動作;後面加名稱可以看設定 |
| `node scripts/motion.mjs demo 比大小` | 印出一份可以直接改的設定 |
| `node scripts/motion.mjs check 檔案.json` | 檢查設定有沒有寫錯 |
| `node scripts/motion.mjs render 檔案.json --sheet 12` | 先看 12 張截圖 |
| `node scripts/motion.mjs render 檔案.json` | 輸出影片 |
| `node scripts/motion.mjs notes` | 下載或更新筆記 |

設定檔怎麼寫:[平面](skills/motionkit/references/project.md)、[3D](skills/motionkit/references/scene3d.md)。範例在 [examples](skills/motionkit/examples)。

### 限制

沒有聲音,只有橫式 16:9。人物、動物和真實車款要有現成的 3D 模型檔。3D 比較慢,1080p 一格約半秒以上。

## Cloud environments

Put this in the environment's setup script:

```bash
d="$(mktemp -d)"
if git clone -q https://github.com/hyouka0904/skills.git "$d" && python3 "$d/skills/skillsync/scripts/sync.py" sync; then
  python3 "$HOME/.claude/skills/skillsync/scripts/sync.py" install-hook || echo "skillsync: hook not installed"
else
  echo "skillsync: sync failed, continuing without it"
fi
rm -rf "$d"
```
