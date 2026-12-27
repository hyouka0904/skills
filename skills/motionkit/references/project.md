# Project format

A project is one motion, or `clips` played in a row.

```json
{ "style": "dark", "fps": 30, "size": [1920, 1080],
  "clips": [
    { "motion": "大字登場", "duration": 2.5, "params": { "text": "為什麼？" } },
    { "transition": "穿進去", "sec": 0.8 },
    { "motion": "曲線畫出", "params": { "series": [{ "name": "用量", "data": [3, 5, 9] }] } }
  ] }
```

| Top level | Meaning |
|---|---|
| `style` | A style name, or an object (below) |
| `fps`, `size` | Default 30 and 1920 x 1080. Only 16:9 |
| `transparent` | `true` makes a `.mov` with a see-through background |
| `voice` | The recording of the narration in `say`. See [sound.md](sound.md) |
| `out` | Output file, relative to the project |

## Clips

| Key | Meaning |
|---|---|
| `motion`, `params` | Which motion and its settings. Leave out what should stay at its default |
| `duration` | Seconds. Left out: long enough for everything to finish plus time to read |
| `source` | Instead of `motion`: just play a picture, a video or a `.3d.json` |
| `bg` | What is behind it: any media. `"none"` for nothing |
| `shade` | Darken `bg`, 0 to 1. Use about 0.5 when text sits on a picture |
| `over` | List of more motions drawn on top, at the same time |
| `style` | Another style for this clip only |
| `speed`, `from` | Play faster or slower; skip the first seconds |
| `fadeIn`, `fadeOut` | Seconds to or from black |
| `page` | Page number in the script. When clips have one, the render also writes one file per page in `NAME_pages/`. A transition goes with the page after it |
| `say`, `sfx`, `lead`, `tail` | Narration and sound effects. See [sound.md](sound.md) |
| `transition`, `sec` | Goes between two clips. It shows the end of one and the start of the next. Motions marked `*` in `list` can do this |

A transition adds its own `sec` to the total length. Settings shared by all motions: `start` (wait before it begins), `sec` (length of each move), and often `step` (gap between items). Motions that list `times` also take one moment per item, such as `[0.5, 2.1, 3]`, instead of `start` and `step`.

## Media

Any setting that takes a picture (`image`, `a`, `b`, `source`, `bg`, `items`…) accepts:

| Form | Example |
|---|---|
| Picture | `"engine.png"` (png, jpg, webp, svg, gif). Relative to the project file |
| Video | `"clip.mp4"`. Silent. Holds its last frame when it runs out |
| 3D scene | `"motor.3d.json"` |
| Colour | `"#c8452f"` |
| Text page | `{ "text": "難的部分", "bg": "#c8452f" }` |
| Another motion | `{ "motion": "比大小", "params": { … } }` |
| With options | `{ "src": "clip.mp4", "from": 12, "loop": true, "fit": "contain", "focus": [0.5, 0.2] }` |
| Stand-in, full screen | `"sample:0"` microwave oven, `"sample:1"` cut open, `"sample:2"` food, `"sample:3"` patent page |
| Stand-in, see-through | `"sample:oven"`, `front`, `cut`, `tray`, `mag`, `page`, `page2`, `page3`; line art `line`, `part0` to `part6` |

`fit`: `cover` fills and crops, `contain` shows everything. `focus` picks which part stays when cropping. `gray` (0 to 1) and `bright` (1 is normal) recolour it. Positions such as `at`, `spot` and `box` are 0 to 1 of the screen, from the top left. When marking a picture that is not 16:9, crop it to 16:9 first so the positions match. Documents are the exception: `marks` in 畫線翻譯 and `mark` in 長頁快捲後停住 are measured on the page itself. Give the page's height divided by its width as `ratio`.

Motions that move one thing (主角登場, 超大字墊在主體後面, 圓圖彈出, 長出外殼) need a cut-out picture with a see-through background.

## Styles

`dark`, `paper`, `film` and `terminal` are in `engine/styles.js`. Change parts of one:

```json
"style": { "base": "dark", "accent": "#e0503a", "font": "\"Noto Sans TC\", sans-serif" }
```

Keys: `bg`, `glow` (lighter middle of the background), `grid`, `fg`, `dim`, `ghost` (huge words behind things), `panel` (quiet fills), `card`, `ink`, `accent`, `warn` (`#rrggbb`; `grid` and `glow` can be `""`), `font` (main), `serif`, `num` (numbers and English), `weight`, `frame` (`plain`, `photo`, `film`, `line`), `feel` (`crisp`, `soft`, `heavy`), `post` (`""`, `grain`, `scan`). Use one style for the whole video: greys plus one accent, and give the accent one meaning.

## On top of the user's own footage

Two ways:

- Put the footage in the project: `"bg": "clip.mp4"`, or `"image": "clip.mp4"` for 拉線標註.
- Make a see-through overlay for the editor. Set `"transparent": true` and turn off the motion's own picture:

  ```json
  { "transparent": true, "motion": "拉線標註", "params": { "image": "none", "points": [ … ] } }
  ```

The MOV is ProRes 4444 with alpha, several times larger than MP4. Page changes cover the whole screen, so they gain nothing from it.
