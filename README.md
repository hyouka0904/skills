# skills

My Claude Code skill library. `main` is the source of truth.

| Skill | Purpose |
|---|---|
| [motionkit](skills/motionkit/SKILL.md) | Make the 2D or 3D animation you pick ([how to use](#motionkit)) |
| [onboard](skills/onboard/SKILL.md) | Write standard agent rules into a project and build its `docs/` |
| [skillsync](skills/skillsync/SKILL.md) | Sync this library to a machine or cloud session |
| [videobuild](skills/videobuild/SKILL.md) | Animate a whole video script, choosing the motions itself ([how to use](#videobuild)) |
| [videoparse](skills/videoparse/SKILL.md) | Turn videos into scripts, shot sheets and key frames an agent can read |
| [videoscript](skills/videoscript/SKILL.md) | Research a topic and write a page-by-page video script ([how to use](#videoscript)) |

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

## 做一支影片

1. `/videoscript`:給題目,AI 收集資料、選骨架、寫出分頁稿。
2. 你看過、改到滿意。
3. 做動畫,兩種方式選一種,也可以混用:
   - `/videobuild`:AI 自己選動畫,把整份分頁稿做完,一頁一個檔案。
   - `/motionkit`:你指定要用哪個動畫,一個一個做,最後說一聲就接成一支。
4. 音效可以一起做;有錄好的旁白,動畫會自動對準說到的詞(都是選用)。再到剪輯軟體加音樂、拼成影片。

## videoscript

收集資料和寫稿。每次使用會先下載或更新影片製作筆記(私人 repo [videomaker](https://github.com/hyouka0904/videomaker):寫稿手法、架構、範例、動作對照),再照筆記做。沒有權限讀那個 repo 就不能用。

需要:Python 3、Git,而且已經登入有權限的 GitHub 帳號。

| 你想要 | 可以這樣說 |
|---|---|
| 從題目開始 | `/videoscript 題目是「電梯為什麼不會掉下來」` |
| 已經有資料 | `/videoscript 用這個資料夾的資料寫稿` |
| 只選骨架 | `/videoscript 這個題目適合哪一種骨架?給我兩個選擇` |
| 改稿 | `/videoscript 照檢查表幫我改這份稿` |

交出來的是一份分頁稿:每頁的旁白、畫面、動作、來源。動作名稱和 motionkit 一樣,可以直接拿去做動畫。

## videobuild

AI 讀完整份分頁稿,替每一頁選動畫,用 motionkit 全部做出來。需要的東西和 motionkit 一樣,兩個都要裝。

| 你想要 | 可以這樣說 |
|---|---|
| 整份做完 | `/videobuild 把 電梯分頁稿.md 做成動畫` |
| 指定風格 | `/videobuild 把這份稿做成動畫,用紙本圖解風格` |
| 先看選了什麼 | `/videobuild 先列出每一頁打算用什麼動畫,不要開始做` |
| 換掉一頁 | `/videobuild 第 7 頁改用「拉線標註」` |

交出來的是:每頁一個 MP4、一支接好的完整預覽、一張「哪頁用了什麼、為什麼」的表。缺的照片或影片會放「待補」的字卡,不會自己編。

### 一支影片一個資料夾

稿子、素材、設定、環境紀錄都放在 `films/題目/`,可以傳上 GitHub。成品影片不用傳,需要時再做一次。

| 你想要 | 可以這樣說 |
|---|---|
| 重新做出來 | `/videobuild 把 films/microwave 重新做成影片` |
| 確認可以上傳 | `/videobuild 檢查 films/microwave 能不能傳上 GitHub` |
| 加自己拍的影片 | `/videobuild 把 D:\拍攝\工廠.mp4 的第 12 到 18 秒加進 films/microwave` |

- 電腦環境和紀錄不同時,會先說明差在哪、能不能補,問你要不要繼續。
- 做完會和存好的對照圖比對,說出哪幾秒不一樣。
- 自己拍的影片只留用到的那幾秒(最高 1080p),原始檔請自己保存。

## motionkit

動畫工具箱:**你選要用哪個動畫,它照做**。沒說要用哪個時,會列幾個適合的,並開預覽頁讓你選,不會自己決定。整份稿子要 AI 自己選,用 [videobuild](#videobuild)。

### 需要先裝

- Node 22 以上、Chrome 或 Edge、ffmpeg
- 要做 3D 才需要 Blender 5.x

### 怎麼說

| 你想要 | 可以這樣說 |
|---|---|
| 看有哪些可以選 | `/motionkit 開預覽頁給我看` |
| 不確定用哪個 | `/motionkit 我想比較三種電池的容量,有哪些動畫可以選?` |
| 指定一個動畫 | `/motionkit 用「拉線標註」標出 engine.png 的三個部位,深色風格` |
| 做 3D | `/motionkit 做一個 3D 馬達,剖開看裡面,再拆開標上零件名字` |
| 疊在自己的影片上 | `/motionkit 做透明背景的標註,我要放進剪輯軟體` |
| 用預覽頁複製的設定 | `/motionkit 用這段設定,文字改成……`(貼上設定) |

### 做好的一段一段怎麼接成一支

全部做完後說一句就好:

| 你想要 | 可以這樣說 |
|---|---|
| 全部接起來 | `/motionkit 把這個資料夾做好的每一段照編號接成一支影片` |
| 加轉場 | `/motionkit 接成一支,第 2 段和第 3 段中間用「穿進去」` |
| 換掉其中一段 | `/motionkit 第 3 段改用「比大小」,再重新接一次` |
| 加自己拍的影片 | `/motionkit 在第 4 段後面插入 工廠.mp4` |

會得到一支接好的 `film.mp4`,再放進剪輯軟體加音樂。有寫旁白和音效的段落會有聲音;自己拍的影片放進去,原本的聲音會不見。也可以不接,直接把每一段拖進剪輯軟體排好。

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

設定檔怎麼寫:[平面](skills/motionkit/references/project.md)、[3D](skills/motionkit/references/scene3d.md)。範例在 [examples](skills/motionkit/examples)。

### 限制

沒有背景音樂,只有橫式 16:9。人物、動物和真實車款要有現成的 3D 模型檔。3D 比較慢,1080p 一格約半秒以上。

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
