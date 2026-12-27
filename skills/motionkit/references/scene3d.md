# 3D scenes

A file ending in `.3d.json`. Render it alone, or use its name anywhere media goes. Start from [examples/motor.3d.json](../examples/motor.3d.json).

```json
{ "style": "dark", "duration": 8,
  "view": { "side": 35, "up": 20 },
  "objects": [ { "name": "外殼", "type": "tube", "axis": "x", "r": 1, "inner": 0.9, "len": 2, "material": "metal" } ],
  "actions": [ { "do": "cut", "at": 1, "sec": 1.2, "side": "front" } ] }
```

`x` is right, `y` is away from the viewer, `z` is up. Sizes are free units: the camera always frames what is there. `view.side` and `view.up` are camera angles in degrees; `view.zoom` and `view.light` are multipliers. Inside a project, colours follow the project's style.

## Objects

Every object: `name`, `type`, `at` [x, y, z], `turn` [degrees], `color` (`#rrggbb` or a style colour such as `accent`), `material`, `alpha`, `image` (wrap a picture around it), `with` (moves together with that part), `count`.

| Type | Settings |
|---|---|
| `box` | `w`, `d`, `h` |
| `cylinder` | `r`, `len` |
| `tube` | `r`, `inner`, `len` |
| `sphere` | `r` |
| `cone` | `r`, `top`, `len` |
| `torus` | `r`, `wire` |
| `gear` | `r`, `len`, `teeth`, `hole` |
| `pipe` | `points` [[x, y, z], …], `wire` |
| `coil` | `r`, `len`, `turns`, `wire` |
| `text` | `text`, `h`, `depth` |
| `terrain` | `w`, `d`, `h`, `seed` (made-up land, not a real place) |
| `building` | `w`, `d`, `h`, `floors` |
| `model` | `model` (glb, gltf, fbx, obj, stl, ply), `size` of its longest side |

- `axis`: `x`, `y` or `z`, the direction round things point.
- `count`: `{ "n": 8, "ring": 1.2, "axis": "x" }` in a circle, or `{ "n": 5, "step": [1, 0, 0] }` in a row.
- `material`: `metal`, `plastic`, `matte`, `copper`, `glass`, `glow`, `rubber`.
- Parts of a model file are called `名字:part`. The render prints their names.

## Actions

Every action: `do`, `at` (start second), `sec` (length).

| `do` | Settings |
|---|---|
| `turn` | `by` degrees around, `up` degrees up |
| `push` | `part`, `zoom` (or `"fit"` to fill the screen with it) |
| `explode` | `axis`, `gap`, `parts` in order, `back` (second when it closes) |
| `assemble` | `parts` in order, `from` (`top`, `left`…), `step`, `far` |
| `cut` | `side` (`front`, `back`, `left`, `right`, `top`), `to` (0 is the middle, 1 the surface), `quarter`, `keep` or `parts`, `back` |
| `fade` | `part`, `to` (0.15 is almost clear) |
| `highlight` | `part`, `color` |
| `spin` | `part`, `turns`, `axis` |
| `move` | `part`, `by` [x, y, z] |
| `label` | `part`, `text`, `sub` (small English), `dx`, `dy` (pixels from the part), `until`, `spot` [0 to 1 in its box] |

- Actions on the same part must not overlap in time, and `assemble` goes first.
- `cut` needs closed shapes. Many downloaded models are not closed; use `fade` for those.
- Labels alternate above and below. Use `dy` when two collide.

## What it can and cannot model

Machines, pipes, buildings, layers, molecules and simple land work well. People, animals, organs and real car models do not: ask the user for a model file, and check its licence.

## Changing it by hand

Every render prints an editable copy, `.motion-cache/NAME-…/scene.blend`. Copy it somewhere else, change it in Blender, then use the changed file:

```json
{ "blend": "my-scene.blend", "actions": [ { "do": "label", "part": "外殼", "at": 1 } ] }
```

The camera, movement and light then come from the `.blend` file. Only `label` still works from `actions`.
