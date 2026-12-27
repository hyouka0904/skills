"""Build and render a .3d.json scene inside Blender: blender -b --factory-startup -P scene3d.py -- WORKDIR"""
import bpy, bmesh, json, math, os, random, sys
from mathutils import Vector, Matrix
from bpy_extras.object_utils import world_to_camera_view

out = sys.argv[sys.argv.index("--") + 1]
job = json.load(open(os.path.join(out, "job.json"), encoding="utf-8"))
S, FPS, COL = job["scene"], job["fps"], job["colors"]
AX = {"x": Vector((1, 0, 0)), "y": Vector((0, 1, 0)), "z": Vector((0, 0, 1))}
KEYS = {"name", "type", "at", "turn", "axis", "color", "material", "with", "count", "image", "note", "alpha"}
TYPES = {"box": {"w", "d", "h"}, "cylinder": {"r", "len"}, "tube": {"r", "inner", "len"}, "sphere": {"r"}, "cone": {"r", "top", "len"}, "torus": {"r", "wire"},
         "gear": {"r", "len", "teeth", "hole"}, "pipe": {"points", "wire"}, "coil": {"r", "len", "turns", "wire"}, "text": {"text", "h", "depth"},
         "terrain": {"w", "d", "h", "seed"}, "building": {"w", "d", "h", "floors", "seed"}, "model": {"model", "size"}}
DO = {"turn": {"by", "up"}, "push": {"part", "zoom"}, "explode": {"parts", "axis", "gap", "back"}, "assemble": {"parts", "from", "step", "far"}, "fade": {"part", "to"}, "cut": {"parts", "keep", "side", "to", "back", "quarter"},
      "label": {"part", "text", "sub", "dx", "dy", "until", "spot", "size"}, "highlight": {"part", "color"}, "spin": {"part", "turns", "axis"}, "move": {"part", "by"}}

class Bad(Exception): pass
def bad(m): raise Bad(m)
def lin(c):
    c = COL.get(c, c)
    if not (isinstance(c, str) and c.startswith("#") and len(c) == 7): bad(f'color "{c}" must be #rrggbb or one of {", ".join(COL)}')
    v = [int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in v]

MATS = {"metal": (1, .32), "plastic": (0, .38), "matte": (0, .85), "copper": (1, .28), "glass": (0, .08), "glow": (0, .5), "rubber": (0, .7)}
def bsdf(m): return next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
def material(o, spec):
    kind = spec.get("material", "plastic")
    if kind not in MATS: bad(f'material "{kind}" is not one of {", ".join(MATS)}')
    m = bpy.data.materials.new(spec["name"]); b = bsdf(m)
    c = lin(spec.get("color", {"copper": "#c9713d", "glass": "#cfe4ec", "metal": "#9aa4ad", "rubber": "#22262a"}.get(kind, "card")))
    b.inputs["Base Color"].default_value = (*c, 1); b.inputs["Metallic"].default_value, b.inputs["Roughness"].default_value = MATS[kind]
    a = spec.get("alpha", .28 if kind == "glass" else 1); b.inputs["Alpha"].default_value = a
    if kind == "glow": b.inputs["Emission Color"].default_value = (*c, 1); b.inputs["Emission Strength"].default_value = 2.2
    if spec.get("image"):
        t = m.node_tree.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(spec["image"]); m.node_tree.links.new(t.outputs["Color"], b.inputs["Base Color"])
    if a < 1: see_through(m)
    o.data.materials.clear(); o.data.materials.append(m)
def see_through(m): m.surface_render_method = "BLENDED"; m.use_transparency_overlap = False

def obj(name, me):
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
def mesh(name, v, f):
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); me.validate(); bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); return obj(name, me)
def rings(name, prof, n=128):
    "closed profile [(r, z)...] turned around z"
    k = len(prof); v = [(r * math.cos(a), r * math.sin(a), z) for i in range(n) for a in [2 * math.pi * i / n] for r, z in prof]
    return mesh(name, v, [(i * k + j, ((i + 1) % n) * k + j, ((i + 1) % n) * k + (j + 1) % k, i * k + (j + 1) % k) for i in range(n) for j in range(k)])
def op(name, f, **k): f(**k); o = bpy.context.object; o.name = name; o.data.name = name; return o
def tube_along(name, pts, r, smooth=True):
    c = bpy.data.curves.new(name, "CURVE"); c.dimensions = "3D"; c.bevel_depth = r; c.bevel_resolution = 6; c.use_fill_caps = True
    if smooth and len(pts) > 2 and len(pts) < 60:
        s = c.splines.new("BEZIER"); s.bezier_points.add(len(pts) - 1)
        for p, q in zip(s.bezier_points, pts): p.co = q; p.handle_left_type = p.handle_right_type = "AUTO"
        s.resolution_u = 16
    else:
        s = c.splines.new("POLY"); s.points.add(len(pts) - 1)
        for p, q in zip(s.points, pts): p.co = (*q, 1)
    return to_mesh(obj(name, c))
def only(o): bpy.ops.object.select_all(action="DESELECT"); o.select_set(True); bpy.context.view_layer.objects.active = o
def to_mesh(o): only(o); bpy.ops.object.convert(target="MESH"); return bpy.context.object
def join(l, name):
    bpy.ops.object.select_all(action="DESELECT")
    for x in l: x.select_set(True)
    bpy.context.view_layer.objects.active = l[0]
    if len(l) > 1: bpy.ops.object.join()
    l[0].name = name; return l[0]

def build(s):
    t, n, g = s["type"], s["name"], s.get
    P = bpy.ops.mesh
    if t == "box": o = op(n, P.primitive_cube_add, size=1); o.data.transform(Matrix.Diagonal((g("w", 1), g("d", 1), g("h", 1), 1)))
    elif t == "cylinder": o = op(n, P.primitive_cylinder_add, radius=g("r", .5), depth=g("len", 1), vertices=128)
    elif t == "tube":
        r, i, l = g("r", 1), g("inner", g("r", 1) * .85), g("len", 2) / 2
        if i >= r: bad(f'"{n}": inner must be smaller than r')
        o = rings(n, [(i, -l), (r, -l), (r, l), (i, l)])
    elif t == "sphere": o = op(n, P.primitive_uv_sphere_add, radius=g("r", .5), segments=96, ring_count=48)
    elif t == "cone": o = op(n, P.primitive_cone_add, radius1=g("r", .5), radius2=g("top", 0), depth=g("len", 1), vertices=128)
    elif t == "torus": o = op(n, P.primitive_torus_add, major_radius=g("r", 1), minor_radius=g("wire", .12), major_segments=128, minor_segments=32)
    elif t == "gear":
        r, z, k, ho = g("r", 1), g("len", .3) / 2, g("teeth", 16), g("hole", g("r", 1) * .25); outer = []
        for i in range(k):
            for f, q in ((0, .84), (.22, .84), (.32, 1), (.62, 1), (.72, .84)): outer.append((2 * math.pi * (i + f) / k, r * q))
        m = len(outer); v = [(R * math.cos(a), R * math.sin(a), h) for h in (-z, z) for a, R in outer] + [(ho * math.cos(a), ho * math.sin(a), h) for h in (-z, z) for a, _ in outer]; F = []
        for i in range(m): j = (i + 1) % m; F += [(i, j, m + j, m + i), (2 * m + j, 2 * m + i, 3 * m + i, 3 * m + j), (j, i, 2 * m + i, 2 * m + j), (m + i, m + j, 3 * m + j, 3 * m + i)]
        o = mesh(n, v, F)
    elif t == "pipe": o = tube_along(n, g("points") or bad(f'"{n}": pipe needs points'), g("wire", .1))
    elif t == "coil":
        r, l, k = g("r", .6), g("len", 1.5), g("turns", 10); N = int(k * 40); o = tube_along(n, [(r * math.cos(2 * math.pi * k * i / N), r * math.sin(2 * math.pi * k * i / N), l * (i / N - .5)) for i in range(N + 1)], g("wire", .05), False)
    elif t == "text":
        c = bpy.data.curves.new(n, "FONT"); c.body = g("text", n); c.size = g("h", 1); c.extrude = g("depth", .08); c.align_x = c.align_y = "CENTER"
        for f in ("C:/Windows/Fonts/msjhbd.ttc", "C:/Windows/Fonts/msjh.ttc", "/System/Library/Fonts/PingFang.ttc", "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"):
            if os.path.exists(f): c.font = bpy.data.fonts.load(f); break
        o = to_mesh(obj(n, c)); o.data.transform(Matrix.Rotation(math.pi / 2, 4, "X"))
    elif t == "terrain":
        rnd = random.Random(g("seed", 1)); w, d, h, N = g("w", 6), g("d", 4), g("h", 1), 90; waves = [(rnd.uniform(.4, 1.1) * 1.7 ** k, rnd.uniform(0, 6.28), rnd.uniform(0, 6.28), .55 ** k) for k in range(5) for _ in range(2)]
        z = lambda x, y: h * max(.03, .5 + .28 * sum(a * math.sin(x * f * math.cos(q) + y * f * math.sin(q) + p) for f, p, q, a in waves))
        v = [(w * (i / N - .5), d * (j / N - .5), z(w * i / N, d * j / N)) for i in range(N + 1) for j in range(N + 1)]; M = len(v); v += [(x, y, -h * .35) for x, y, _ in v]; q = lambda i, j: i * (N + 1) + j
        F = [(q(i, j), q(i + 1, j), q(i + 1, j + 1), q(i, j + 1)) for i in range(N) for j in range(N)]; F += [tuple(M + a for a in reversed(f)) for f in F]
        for i in range(N): F += [(q(i, 0), M + q(i, 0), M + q(i + 1, 0), q(i + 1, 0)), (q(i, N), q(i + 1, N), M + q(i + 1, N), M + q(i, N)), (q(0, i), q(0, i + 1), M + q(0, i + 1), M + q(0, i)), (q(N, i), M + q(N, i), M + q(N, i + 1), q(N, i + 1))]
        o = mesh(n, v, F)
    elif t == "building":
        w, d, h, k = g("w", 1), g("d", 1), g("h", 3), g("floors", 8); l = []
        def bx(x, y, z, a, b, c): q = op(n, P.primitive_cube_add, size=1, location=(x, y, z)); q.data.transform(Matrix.Diagonal((a, b, c, 1))); l.append(q)
        bx(0, 0, h / 2, w * .94, d * .94, h)
        for i in range(k + 1): bx(0, 0, h * i / k, w, d, h / k * .28)
        for i in range(5): [bx(w * (i / 4 - .5) * .97, sy * d * .49, h / 2, w * .05, d * .04, h) for sy in (-1, 1)]; [bx(sx * w * .49, d * (i / 4 - .5) * .97, h / 2, w * .04, d * .05, h) for sx in (-1, 1)]
        bx(w * .15, 0, h * 1.04, w * .35, d * .35, h * .08); bpy.context.view_layer.update(); o = join(l, n)
    elif t == "model":
        f = g("model") or bad(f'"{n}": model needs the file in "model"'); e = os.path.splitext(f)[1].lower(); before = set(bpy.data.objects)
        imp = {".glb": bpy.ops.import_scene.gltf, ".gltf": bpy.ops.import_scene.gltf, ".fbx": bpy.ops.import_scene.fbx, ".obj": bpy.ops.wm.obj_import, ".stl": bpy.ops.wm.stl_import, ".ply": bpy.ops.wm.ply_import}.get(e) or bad(f'"{n}": cannot open {e}; use glb, gltf, fbx, obj, stl or ply')
        imp(filepath=f); new = [x for x in bpy.data.objects if x not in before]; root = bpy.data.objects.new(n, None); bpy.context.scene.collection.objects.link(root); bpy.context.view_layer.update()
        ms = [x for x in new if x.type == "MESH"] or bad(f'"{n}": no mesh in {f}'); pts = [x.matrix_world @ Vector(c) for x in ms for c in x.bound_box]; lo = Vector(map(min, *pts)); hi = Vector(map(max, *pts)); z = g("size", 3) / max(hi - lo); mid = (lo + hi) / 2
        for x in ms: mw = x.matrix_world.copy(); x.parent = None; x.animation_data_clear(); x.matrix_world = Matrix.Scale(z, 4) @ Matrix.Translation(-mid) @ mw; [x.modifiers.remove(k) for k in list(x.modifiers)]
        for x in new:
            if x.type != "MESH": bpy.data.objects.remove(x)
        bpy.context.view_layer.update()
        for x in ms: only(x); bpy.ops.object.transform_apply(location=False, rotation=True, scale=True); x.parent = root; part(f"{n}:{x.name}", x)
        print("NOTE parts in " + n + ": " + ", ".join(x.name for x in ms[:40]))
        if g("color") or g("material"):
            for x in ms: material(x, {**s, "name": x.name})
        return root
    if g("axis", "z") not in AX: bad(f'"{n}": axis must be x, y or z')
    r = {"x": Matrix.Rotation(math.pi / 2, 4, "Y"), "y": Matrix.Rotation(-math.pi / 2, 4, "X"), "z": Matrix()}[g("axis", "z")]; o.data.transform(r)
    if g("count"):
        c = g("count"); l = [o]
        for i in range(1, int(c["n"])): q = o.copy(); q.data = o.data.copy(); bpy.context.scene.collection.objects.link(q); l.append(q)
        ax = c.get("axis", g("axis", "z"))
        for i, q in enumerate(l):
            if "ring" in c: q.matrix_world = Matrix.Rotation(2 * math.pi * i / len(l), 4, ax.upper()) @ Matrix.Translation(AX["y" if ax != "y" else "z"] * c["ring"])
            else: q.matrix_world = Matrix.Translation(Vector(c.get("step", (1, 0, 0))) * (i - (len(l) - 1) / 2))
        bpy.context.view_layer.update(); o = join(l, n); only(o); bpy.ops.object.transform_apply()
    if t in ("box", "cylinder", "tube", "cone", "gear", "text") and min(o.dimensions) > 0:
        b = o.modifiers.new("edge", "BEVEL"); b.width = min(.035, min(o.dimensions) * .08); b.segments = 3; b.limit_method = "ANGLE"; b.angle_limit = math.radians(50)
    only(o); bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40)); material(o, s); return o

PART = {}
def part(n, o): PART[n] = o
def get(n):
    if n in PART: return PART[n]
    if n in bpy.data.objects: return bpy.data.objects[n]
    bad(f'no part called "{n}". Parts: {", ".join(PART)}')
def meshes(o): return ([o] if o.type == "MESH" else []) + [m for c in o.children for m in meshes(c)]
def corners(o): return [m.matrix_world @ Vector(c) for m in meshes(o) for c in m.bound_box]
def span(o, a): v = [p.dot(a) for p in corners(o)]; return min(v), max(v)
fr = lambda t: 1 + t * FPS

def curves(idb):
    a = idb.animation_data.action if idb.animation_data else None
    return [c for l in a.layers for s in l.strips for b in s.channelbags for c in b.fcurves] if a else []
def key(idb, path, t, v, idx=-1):
    if idx < 0: setattr(idb, path, v)
    idb.keyframe_insert(path, frame=fr(t))
def key_in(m, sock, t, v): s = bsdf(m).inputs[sock]; s.default_value = v; s.keyframe_insert("default_value", frame=fr(t))
WHERE = {}  # where every part has got to, action by action
def slide(o, t, sec, d): a = WHERE.setdefault(o, o.location.copy()); key(o, "location", t, a.copy()); WHERE[o] = a + d; key(o, "location", t + sec, WHERE[o].copy())

def main():
    sc = bpy.context.scene; acts = S.get("actions", []); own = S.get("blend")
    for i, a in enumerate(acts):
        if a.get("do") not in DO: bad(f'actions[{i}]: "{a.get("do")}" is not one of {", ".join(DO)}')
        x = set(a) - DO[a["do"]] - {"do", "at", "sec", "note"}
        if x: bad(f'actions[{i}] ({a["do"]}): unknown setting {", ".join(sorted(x))}. It has: {", ".join(sorted(DO[a["do"]] | {"at", "sec"}))}')
    if own: bpy.ops.wm.open_mainfile(filepath=own); sc = bpy.context.scene; dur = S.get("duration") or (sc.frame_end - sc.frame_start + 1) / sc.render.fps
    else:
        bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; dur = S.get("duration") or max([a.get("at", 0) + a.get("sec", 1) for a in acts] + [3]) + 1
        for i, s in enumerate(S.get("objects") or bad('needs "objects"')):
            s.setdefault("name", f"part{i + 1}"); t = s.get("type")
            if t not in TYPES: bad(f'objects[{i}]: type "{t}" is not one of {", ".join(TYPES)}')
            x = set(s) - KEYS - TYPES[t]
            if x: bad(f'objects[{i}] ({t}): unknown setting {", ".join(sorted(x))}. It has: {", ".join(sorted(TYPES[t]))}, and {", ".join(sorted(KEYS))}')
            if s["name"] in PART: bad(f'two objects are called "{s["name"]}"')
            o = build(s); o.location = s.get("at", (0, 0, 0)); o.rotation_euler = [math.radians(v) for v in s.get("turn", (0, 0, 0))]; part(s["name"], o); bpy.context.view_layer.update()
        for s in S["objects"]:
            if s.get("with"): o, p = PART[s["name"]], get(s["with"]); o.parent = p; o.matrix_parent_inverse = p.matrix_world.inverted()
        bpy.context.view_layer.update()
    top = [s["name"] for s in S.get("objects", []) if not s.get("with")]
    if len(top) == 1 and PART[top[0]].type == "EMPTY": top = [k for k in PART if k.startswith(top[0] + ":")]
    N = max(1, round(dur * FPS)); v = S.get("view", {}); az, el, zoom = [(0, v.get("side", 35))], [(0, v.get("up", 22))], []; labels = []; ease = lambda x: 0 if x <= 0 else 1 if x >= 1 else x * x * (3 - 2 * x)
    ang = []
    for a in ([] if own else acts):
        d, t, sec = a["do"], a.get("at", 0), a.get("sec", 1)
        if d == "turn": ang.append((t, sec, a.get("by", 60), a.get("up", 0)))
        elif d == "push": zoom.append((t, sec, get(a["part"]) if a.get("part") else None, a.get("zoom", 2)))
        elif d == "move": o = get(a["part"]); slide(o, t, sec, Vector(a["by"]))
        elif d == "explode":
            ps = [get(p) for p in a.get("parts", top)]; ax = AX.get(a.get("axis", "x")) or bad("explode axis must be x, y or z"); ps = ps if a.get("parts") else sorted(ps, key=lambda o: round(sum(span(o, ax)) / 2, 2)); sp = [span(p, ax) for p in ps]; gap = a.get("gap", .35); tot = sum(q - p for p, q in sp) + gap * (len(sp) - 1); mid = (min(p for p, _ in sp) + max(q for _, q in sp)) / 2; x = mid - tot / 2; ds = []
            for o, (p, q) in zip(ps, sp): dv = ax * (x - p); ds.append(dv); slide(o, t, sec, dv); x += q - p + gap
            if a.get("back") is not None: [slide(o, a["back"], sec, -dv) for o, dv in zip(ps, ds)]
        elif d == "assemble":
            ps = [get(p) for p in a.get("parts", top)]; st = a.get("step", sec * .8); dirs = {"top": (0, 0, 1), "bottom": (0, 0, -1), "left": (-1, 0, 0), "right": (1, 0, 0), "front": (0, -1, 0), "back": (0, 1, 0)}
            if a.get("from", "top") not in dirs: bad("assemble from must be " + ", ".join(dirs))
            for i, o in enumerate(ps):
                home = o.location.copy(); o.location = home + Vector(dirs[a.get("from", "top")]) * a.get("far", 2.5); key(o, "location", t + i * st, o.location); key(o, "location", t + i * st + sec, home); WHERE[o] = home
                for m in meshes(o):
                    m.hide_render = True; m.keyframe_insert("hide_render", frame=0); m.hide_render = i * st + t > 0; m.keyframe_insert("hide_render", frame=1); m.hide_render = False; m.keyframe_insert("hide_render", frame=max(1, round(fr(t + i * st)))); m["show_at"] = fr(t + i * st)
        elif d == "fade":
            for m in meshes(get(a["part"])):
                for q in {s.material for s in m.material_slots if s.material}: see_through(q); key_in(q, "Alpha", t, bsdf(q).inputs["Alpha"].default_value); key_in(q, "Alpha", t + sec, a.get("to", .15))
        elif d == "highlight":
            for m in meshes(get(a["part"])):
                for q in {s.material for s in m.material_slots if s.material}: bsdf(q).inputs["Emission Color"].default_value = (*lin(a.get("color", "accent")), 1); [key_in(q, "Emission Strength", t + u * sec, w) for u, w in ((0, 0), (.25, .9), (.7, .9), (1, 0))]
        elif d == "spin": o = get(a["part"]); i = "xyz".index(a.get("axis", "x")); r = o.rotation_euler.copy(); key(o, "rotation_euler", t, r.copy()); r[i] += 2 * math.pi * a.get("turns", 2); key(o, "rotation_euler", t + sec, r); o["spin"] = 1
        elif d == "cut":
            pts = [c for n in top for c in corners(PART[n])]; lo = Vector(map(min, *pts)); hi = Vector(map(max, *pts)); mid = (lo + hi) / 2; big = max(hi - lo) * 3 + 1; dirs = {"front": (0, -1, 0), "back": (0, 1, 0), "left": (-1, 0, 0), "right": (1, 0, 0), "top": (0, 0, 1)}
            if a.get("side", "front") not in dirs: bad("cut side must be " + ", ".join(dirs))
            n = Vector(dirs[a.get("side", "front")]); edge = max((c - mid).dot(n) for c in pts) + .02; bpy.ops.mesh.primitive_cube_add(size=big); k = bpy.context.object; k.name = "cutter"; k.hide_render = True; k.display_type = "WIRE"
            side = Vector((0, 0, big / 2)) if a.get("quarter") else Vector(); base = mid + side; fa = base + n * (big / 2 + edge); fb = base + n * (big / 2 + a.get("to", 0) * edge); key(k, "location", t, fa); key(k, "location", t + sec, fb)
            if a.get("back") is not None: key(k, "location", a["back"], fb); key(k, "location", a["back"] + sec, fa)
            for p in a.get("parts", [x for x in top if x not in a.get("keep", [])]):
                for m in meshes(get(p)): b = m.modifiers.new("cut", "BOOLEAN"); b.object = k; b.operation = "DIFFERENCE"; b.solver = "EXACT"; b.show_viewport = False
    for a in acts:
        if a["do"] == "label": get(a["part"]); labels.append(a)
    for o in bpy.data.objects:
        if o.get("spin"):
            for c in curves(o):
                if c.data_path == "rotation_euler": [setattr(p, "interpolation", "LINEAR") for p in c.keyframe_points]
    if own and not sc.camera: bad("the .blend file has no camera")
    if not own:
        cam = bpy.data.objects.new("camera", bpy.data.cameras.new("camera")); sc.collection.objects.link(cam); cam.data.lens = 60; sc.camera = cam; cam.rotation_mode = "QUATERNION"; th = 18 / 60; tv = th * job["h"] / job["w"]; marg = 1.2 / v.get("zoom", 1); step = max(1, FPS // 6); fs = sorted(set(list(range(1, N + 1, step)) + [N])); shots = []
        for f in fs:
            sc.frame_set(f); t = (f - 1) / FPS; A = math.radians(v.get("side", 35) + sum(b * ease((t - a) / s) for a, s, b, _ in ang)); E = math.radians(max(-85, min(85, v.get("up", 22) + sum(u * ease((t - a) / s) for a, s, _, u in ang))))
            d = Vector((math.sin(A) * math.cos(E), -math.cos(A) * math.cos(E), math.sin(E))); R = Vector((math.cos(A), math.sin(A), 0)); U = d.cross(R)
            def fit(obs, m):
                p = [c for o in obs for c in corners(o)]; x = [c.dot(R) for c in p]; y = [c.dot(U) for c in p]; cx, cy = (min(x) + max(x)) / 2, (min(y) + max(y)) / 2; z = sum(c.dot(d) for c in p) / len(p); D = max(max((abs(a - cx) * m / th, abs(b - cy) * m / tv)) + c.dot(d) - z for a, b, c in zip(x, y, p)); return R * cx + U * cy + d * z, D
            seen = [m for n in top for m in meshes(PART[n]) if m.get("show_at", 0) <= f] or [m for n in top for m in meshes(PART[n])]
            c, D = fit(seen, marg)
            for zt, zs, zp, zz in zoom:
                q = ease((t - zt) / zs)
                if q: c2, D2 = fit([zp], 1.28) if zp and zz == "fit" else ((sum(corners(zp), Vector()) / len(corners(zp))) if zp else c, D / float(zz)); c = c.lerp(c2, q); D = D * (D2 / D) ** q
            shots.append((c, D, d, R, U))
        k = 3; sm = [(sum((shots[max(0, min(len(shots) - 1, i + j))][0] for j in range(-k, k + 1)), Vector()) / (2 * k + 1), sum(shots[max(0, min(len(shots) - 1, i + j))][1] for j in range(-k, k + 1)) / (2 * k + 1)) for i in range(len(shots))]
        last = None
        for f, (c, D), (_, _, d, R, U) in zip(fs, sm, shots):
            q = Matrix((R, U, d)).transposed().to_quaternion()
            if last and q.dot(last) < 0: q.negate()
            last = q; cam.location = c + d * D; cam.rotation_quaternion = q; cam.keyframe_insert("location", frame=f); cam.keyframe_insert("rotation_quaternion", frame=f)
        far = max(D for _, D in sm); cam.data.clip_end = far * 10 + 100; cam.data.clip_start = .01
        for (x, y, z), e, s, col in (((-.55, .75, .1), 1.0, .5, (1, .97, .92)), ((.8, .15, .15), .35, .6, (.85, .93, 1)), ((.1, .7, -1.9), 1.1, .5, (1, 1, 1))):
            l = bpy.data.lights.new("light", "AREA"); l.energy = e * far * far * 11 * v.get("light", 1); l.size = s * far; l.color = col; o = bpy.data.objects.new("light", l); sc.collection.objects.link(o); o.parent = cam; p = Vector((x, y, z)) * far; o.location = p; o.rotation_mode = "QUATERNION"; o.rotation_quaternion = (p - Vector((0, 0, -far))).to_track_quat("Z", "Y")
        w = bpy.data.worlds.new("world"); sc.world = w; b = next((n for n in w.node_tree.nodes if n.type == "BACKGROUND"), None) if w.node_tree else None
        if not b: w.use_nodes = True; b = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND")
        b.inputs[0].default_value = (.62, .68, .74, 1); b.inputs[1].default_value = .55; sc.view_settings.view_transform = "Standard"; sc.render.engine = "BLENDER_EEVEE"; sc.eevee.taa_render_samples = 32; sc.render.fps = FPS; sc.frame_start = 1
    r = sc.render; r.resolution_x, r.resolution_y, r.resolution_percentage, r.film_transparent, r.use_persistent_data = job["w"], job["h"], 100, S.get("see_through", True), True; r.image_settings.file_format = "PNG"; r.image_settings.color_mode = "RGBA"; r.image_settings.compression = 15
    base = sc.frame_start; ratio = r.fps / FPS if own else 1; frames = []
    if not own: sc.frame_end = N; bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, "scene.blend"))
    def goto(i): f = base + i * ratio; sc.frame_set(int(f), subframe=f % 1)
    for i in range(N if labels else 0):
        goto(i); row = []
        for l in labels:
            o = get(l["part"]); c = corners(o); lo, hi = Vector(map(min, *c)), Vector(map(max, *c)); s = l.get("spot", (.5, .5, .5)); p = world_to_camera_view(sc, sc.camera, Vector(lo[k] + (hi[k] - lo[k]) * s[k] for k in range(3))); row.append([round(p.x, 5), round(1 - p.y, 5), int(p.z > 0)])
        frames.append(row)
    if ratio == 1: r.filepath = os.path.join(out, "f_"); sc.frame_start, sc.frame_end = base, base + N - 1; bpy.ops.render.render(animation=True)
    else:
        for i in range(N): goto(i); r.filepath = os.path.join(out, f"f_{i + 1:04d}.png"); bpy.ops.render.render(write_still=True)
    json.dump({"fps": FPS, "labels": [{"text": l.get("text", l["part"]), "at": l.get("at", 0), **{k: l[k] for k in ("sub", "until", "dx", "dy", "size") if k in l}} for l in labels], "frames": frames}, open(os.path.join(out, "track.json"), "w", encoding="utf-8"))

try: main()
except Bad as x: print("SCENE ERROR:", x); sys.stdout.flush(); sys.exit(1)
except KeyError as x: import traceback; traceback.print_exc(); print("SCENE ERROR: missing setting", x); sys.stdout.flush(); sys.exit(1)
