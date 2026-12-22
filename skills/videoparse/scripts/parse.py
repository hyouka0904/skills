"""Turn videos into something an LLM can read: shots, full key frames, overview sheets, one checked script.

usage: parse.py --root DIR [--lang zh] [--prompt WORDS] [--jobs N] [--redo] [-- VIDEO_ID...]
Expects DIR/videos/<id>/<id>.mp4. Writes DIR/parsed/<id>/. Finished stages are skipped on a rerun.
"""
import argparse, difflib, functools, json, os, re, shutil, subprocess, sys, time, traceback
from collections import Counter
from pathlib import Path

import numpy as np
from filelock import FileLock, Timeout
from PIL import Image, ImageDraw, ImageFont


def add_gpu_dlls():
    """Pip-installed CUDA libraries are not on PATH on Windows."""
    base = Path(sys.prefix) / "Lib/site-packages/nvidia"
    dirs = sorted({str(p.parent) for p in base.rglob("*.dll")}) if base.exists() else []
    os.environ["PATH"] = os.pathsep.join(dirs + [os.environ["PATH"]])


def has_gpu():
    import ctranslate2
    return ctranslate2.get_cuda_device_count() > 0


def save(path, data):
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=0), encoding="utf-8")
    tmp.replace(path)


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def clock(t):
    return f"{int(t // 60):02d}:{t % 60:04.1f}"


def probe(video):
    r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                        "stream=width,height,avg_frame_rate:format=duration", "-of", "json", str(video)],
                       capture_output=True, text=True, check=True)
    d = json.loads(r.stdout)
    s = d["streams"][0]
    a, b = s["avg_frame_rate"].split("/")
    return {"width": s["width"], "height": s["height"], "fps": int(a) / int(b), "duration": float(d["format"]["duration"])}


def raw_frames(video, vf, w, h, ch):
    """Yield decoded frames as arrays, failing loudly if ffmpeg does."""
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-i", str(video), "-vf", vf, "-an", "-f", "rawvideo",
                          "-pix_fmt", "bgr24" if ch == 3 else "gray", "-"], stdout=subprocess.PIPE)
    size = w * h * ch
    while True:
        buf = p.stdout.read(size)
        if len(buf) < size:
            break
        yield np.frombuffer(buf, np.uint8).reshape(h, w, ch)
    if p.wait():
        raise RuntimeError(f"ffmpeg failed on {video}")


# ---------- shots ----------
def find_shots(video, info):
    """A cut is one frame-to-frame jump that is large and far above its neighbours."""
    prev, diffs = None, [0.0]
    for f in raw_frames(video, "scale=64:36", 64, 36, 3):
        f = f.astype(np.int16)
        if prev is not None:
            diffs.append(float(np.abs(f - prev).mean()))
        prev = f
    d, fps = np.array(diffs), info["fps"]
    cuts = [0]
    for i in range(1, len(d)):
        near = np.r_[d[max(1, i - 12):i], d[i + 1:i + 13]]
        if d[i] > 5 and d[i] > 4 * (np.median(near) + 0.3) and d[i] >= near.max() * 0.999 and i - cuts[-1] >= fps * 0.2:
            cuts.append(i)
    ends = cuts[1:] + [len(d)]
    return [{"n": k + 1, "start": round(a / fps, 3), "end": round(b / fps, 3), "last_frame": max(a, b - 3)}
            for k, (a, b) in enumerate(zip(cuts, ends))]


# ---------- key frames ----------
def key_frames(video, out, shots):
    from claude_real_video import core
    tmp = out / "frames"
    shutil.rmtree(tmp, ignore_errors=True)
    anchors = [s["last_frame"] for s in shots]
    if len(anchors) > 1200:  # the ffmpeg expression would exceed the Windows command limit
        anchors = None
    n, times = core.extract_frames(str(video), str(tmp), 0.30, 0.5, anchors=anchors, frame_width=960)
    # max_frames=0 turns off the tool's uniform thinning, which drops frames regardless of content
    kept, records = core.dedup_frames(str(tmp), 8, 4, 0, times=times or None)
    if not times:
        raise RuntimeError("frame timestamps are missing")
    rows = [{"file": r["name"], "t": round(r["t"], 3)} for r in records if r["kept"]]
    return {"extracted": n, "frames": rows}


def overview(out, shots, frames, gap=5.0):
    """One late frame per shot (graphics are fully built by then), plus one per `gap` seconds in long shots."""
    picks = []
    for s in shots:
        inside = [f for f in frames if s["start"] - 0.02 <= f["t"] < s["end"]]
        if not inside:
            continue
        chosen, last = [], s["start"]
        for f in inside[:-1]:
            if f["t"] - last >= gap and inside[-1]["t"] - f["t"] >= gap / 2:
                chosen.append(f)
                last = f["t"]
        # the very last frame may be fading out: take the latest one that still shows most of the detail
        tail = [f for f in inside if f["t"] > last or f is inside[-1]]
        detail = [float(np.asarray(Image.open(out / "frames" / f["file"]).convert("L").resize((160, 90))).std()) for f in tail]
        end = next(f for f, v in zip(tail[::-1], detail[::-1]) if v >= 0.7 * max(detail))
        picks += [(s["n"], f) for f in chosen + [end]]
    d = out / "sheets"
    shutil.rmtree(d, ignore_errors=True)
    d.mkdir()
    W, H, C, R = 384, 216, 5, 5
    font = ImageFont.load_default(17)
    for i in range(0, len(picks), C * R):
        sheet = Image.new("RGB", (W * C, H * R))
        dr = ImageDraw.Draw(sheet)
        for k, (n, f) in enumerate(picks[i:i + C * R]):
            x, y = k % C * W, k // C * H
            sheet.paste(Image.open(out / "frames" / f["file"]).convert("RGB").resize((W, H)), (x, y))
            dr.rectangle((x, y, x + 104, y + 20), fill=(200, 0, 0))
            dr.text((x + 3, y), f"{clock(f['t'])} #{n}", fill="white", font=font)
        sheet.save(d / f"{i // (C * R) + 1:02d}.jpg", quality=88)
    return len(picks)


# ---------- speech ----------
class Speech:
    def __init__(self):
        from faster_whisper import WhisperModel
        self.m = WhisperModel("turbo", device="cuda" if has_gpu() else "cpu", compute_type="auto")

    def run(self, video, lang, prompt):
        segs, _ = self.m.transcribe(str(video), language=lang, vad_filter=True, word_timestamps=True,
                                    vad_parameters={"min_silence_duration_ms": 500},
                                    condition_on_previous_text=False, hotwords=prompt or None)
        return [{"start": round(s.words[0].start if s.words else s.start, 2),
                 "end": round(s.words[-1].end if s.words else s.end, 2), "text": s.text.strip()}
                for s in segs if s.text.strip()]


# ---------- burned-in subtitles ----------
class Reader:
    def __init__(self):
        import onnxruntime as ort
        gpu = has_gpu()
        if gpu:
            ort.preload_dlls(directory="")
        from rapidocr import RapidOCR
        self.e = RapidOCR(params={"Det.limit_type": "max", "Det.limit_side_len": 1920, "Global.log_level": "error",
                                  "EngineConfig.onnxruntime.use_cuda": gpu})

    def read(self, img):
        r = self.e(np.ascontiguousarray(img))
        if r.boxes is None:
            return []
        return [(t, float(s), float(b[:, 0].min()), float(b[:, 1].min()), float(b[:, 0].max()), float(b[:, 1].max()))
                for b, t, s in zip(np.asarray(r.boxes), r.txts, r.scores)]


def locate(video, info, reader):
    """Find the subtitle line: centred text recurring at one height in the lower part of the picture."""
    W, H = 1920, 1080
    n = 90
    top = int(H * 0.6)
    found = []
    for img in raw_frames(video, f"fps={n / info['duration']:.6f},scale={W}:{H},crop={W}:{H - top}:0:{top}", W, H - top, 3):
        for t, s, x0, y0, x1, y1 in reader.read(img):
            if s >= 0.9 and len(t) >= 2 and abs((x0 + x1) / 2 - W / 2) <= 20:
                found.append(((y0 + y1) / 2 + top, y1 - y0, t))
    if not found:
        return None
    best = max((c for c, _, _ in found), key=lambda c: len({t for y, _, t in found if abs(y - c) <= 8}))
    line = [f for f in found if abs(f[0] - best) <= 8]
    if len({t for *_, t in line}) < n * 0.15:
        return None
    return {"y": float(np.median([f[0] for f in line])), "h": float(np.median([f[1] for f in line])),
            "hits": len(line), "samples": n}


def pick(boxes, cx, cy, h):
    """The subtitle on this strip: a centred box, else centred neighbours joined (spaces split a line)."""
    row = sorted((b for b in boxes if b[1] >= 0.8 and abs((b[3] + b[5]) / 2 - cy) <= 0.3 * h
                  and 0.65 * h <= b[5] - b[3] <= 1.45 * h), key=lambda b: b[2])
    one = [b for b in row if abs((b[2] + b[4]) / 2 - cx) <= 16]
    if one:
        return max(one, key=lambda b: b[1])[0]
    for i in range(len(row)):
        for j in range(len(row) - 1, i, -1):
            part = row[i:j + 1]
            if (abs((part[0][2] + part[-1][4]) / 2 - cx) <= 16
                    and all(b[2] - a[4] < 1.6 * h for a, b in zip(part, part[1:]))):
                return " ".join(b[0] for b in part)
    return ""


def read_subs(video, loc, reader, fps=3):
    W, half = 1600, int(max(50, loc["h"] * 1.2))
    y = int(min(max(0, loc["y"] - half), 1080 - 2 * half))
    cy, band = loc["y"] - y, int(loc["h"] * 0.6)
    texts, last_mask, last, calls = [], None, "", 0
    for img in raw_frames(video, f"fps={fps},scale=1920:1080,crop={W}:{2 * half}:160:{y}", W, 2 * half, 3):
        mask = img[max(0, int(cy) - band):int(cy) + band].min(axis=2) > 190
        same = last_mask is not None and (mask ^ last_mask).sum() <= 150  # absolute: a bright background must not hide a text change
        if not same:
            last, last_mask, calls = pick(reader.read(img), W / 2, cy, loc["h"]), mask, calls + 1
        texts.append(last)
    return texts, calls


def read_ending(video, info, reader, seconds=30):
    """Every line of text on screen near the end: credits, cited sources, links."""
    start = max(0, info["duration"] - seconds)
    seen = {}
    for i, img in enumerate(raw_frames(video, f"trim=start={start:.2f},setpts=PTS-STARTPTS,fps=2,scale=1920:1080", 1920, 1080, 3)):
        for t, s, x0, y0, x1, y1 in sorted(reader.read(img), key=lambda b: (round(b[3] / 14), b[2])):
            k = norm(t)
            if s >= 0.8 and len(k) >= 2 and (k not in seen or s > seen[k]["score"]):
                first = seen[k]["t"] if k in seen else round(start + i / 2, 1)
                seen[k] = {"t": first, "y": round(y0), "x": round(x0), "text": t, "score": round(s, 3)}
    return sorted(seen.values(), key=lambda r: (r["t"], r["y"], r["x"]))


@functools.lru_cache(1)
def simplifier():
    import opencc
    return opencc.OpenCC("t2s")


@functools.lru_cache(100_000)
def norm(s):
    """For comparing only: no punctuation, and traditional = simplified."""
    return simplifier().convert(re.sub(r"[\W_]", "", s).lower())


def like(a, b):
    return difflib.SequenceMatcher(None, norm(a), norm(b), autojunk=False).ratio()


def cues_from(texts, fps=3):
    runs = []
    for i, t in enumerate(texts):
        if t and runs and runs[-1]["b"] == i and norm(runs[-1]["seen"][-1]) == norm(t):
            runs[-1]["seen"].append(t)
            runs[-1]["b"] = i + 1
        elif t:
            runs.append({"a": i, "b": i + 1, "seen": [t]})
    out = []
    for r in runs:
        p = out[-1] if out else None
        if p and r["a"] - p["b"] <= 1:
            x, y = p["seen"][-1], r["seen"][-1]
            brief = min(len(p["seen"]), len(r["seen"])) == 1
            # equal length and nearly equal = one misread character; a brief odd reading = a fade
            if like(x, y) >= (0.6 if brief else 0.9) and (brief or len(norm(x)) == len(norm(y))):
                p["seen"] += r["seen"]
                p["b"] = r["b"]
                continue
        out.append(r)
    return [{"start": round(c["a"] / fps, 2), "end": round(c["b"] / fps, 2),
             "text": Counter(c["seen"]).most_common(1)[0][0]} for c in out]


def covered(a, b):
    """Share of a's characters that also occur, in order, in b."""
    a, b = norm(a), norm(b)
    if not a:
        return 1.0
    return sum(m.size for m in difflib.SequenceMatcher(None, a, b, autojunk=False).get_matching_blocks()) / len(a)


def longest_gap(a, b):
    """Longest run of a's characters that b is missing."""
    a, b = norm(a), norm(b)
    pos = gap = 0
    for m in difflib.SequenceMatcher(None, a, b, autojunk=False).get_matching_blocks():
        gap, pos = max(gap, m.a - pos), m.a + m.size
    return gap


def join_repeats(cues):
    """A busy background can split one subtitle into two readings. Join them; keep the one without stray text."""
    out = []
    for c in cues:
        p = out[-1] if out else None
        if p and c["start"] - p["end"] < 1:
            x, y = norm(p["text"]), norm(c["text"])
            short, long = sorted((x, y), key=len)
            same = len(short) >= 6 and re.findall(r"\d+", x) == re.findall(r"\d+", y) and like(x, y) >= 0.9
            stray = len(short) >= 8 and short in long and len(short) >= 0.6 * len(long)
            if x == y and len(x) >= 4 or same or stray:
                text = c["text"] if len(y) < len(x) and stray else p["text"]
                out[-1] = {**p, "end": c["end"], "text": text}
                continue
        out.append(c)
    return out


def merge(cues, segs):
    """Subtitles first. Speech confirms them, exposes foreign on-screen text and fills missing lines."""
    rows = []
    for c in cues:
        said = "".join(s["text"] for s in segs if s["end"] > c["start"] - 1.2 and s["start"] < c["end"] + 1.2)
        ok = covered(c["text"], said) >= (0.34 if len(norm(c["text"])) > 3 else 0.3)
        rows.append({**c, "kind": "sub" if ok else "screen"})
    for s in segs:
        shown = "".join(r["text"] for r in rows if r["kind"] != "speech" and r["end"] > s["start"] - 1.2 and r["start"] < s["end"] + 1.2)
        if covered(s["text"], shown) < 0.3 or longest_gap(s["text"], shown) >= 5:
            rows.append({**s, "kind": "speech"})
    return sorted(rows, key=lambda r: r["start"])


def official(folder, lang):
    """The uploader's own subtitle track in the spoken language, if one was downloaded."""
    files = sorted(folder.glob(f"*.{lang}*.vtt"), key=lambda p: ("Hans" not in p.name, p.name))
    if not files:
        return None
    sec = lambda t: sum(float(x) * 60 ** i for i, x in enumerate(reversed(t.split(":"))))
    cues = []
    for block in files[0].read_text(encoding="utf-8").split("\n\n"):
        if "-->" in block:
            head, *text = block[block.rfind("\n", 0, block.index("-->")) + 1:].split("\n")
            a, b = head.split("-->")
            text = re.sub(r"<[^>]+>", "", " ".join(t.strip() for t in text)).strip()
            if text:
                cues.append({"start": sec(a.strip()), "end": sec(b.split()[0]), "text": text})
    return cues


# ---------- driver ----------
def run_jobs(a, ids):
    """N full workers, plus N helpers that prepare the CPU steps ahead of them."""
    base = [sys.executable, __file__, "--root", str(a.root), "--lang", a.lang, "--prompt", a.prompt]
    procs = [subprocess.Popen(base + extra + ["--", *ids]) for extra in [[]] * a.jobs + [["--prepare"]] * a.jobs]
    sys.exit(max(p.wait() for p in procs))


def turns(root, ids, prepare, redo, failed):
    """Hand out videos one by one. A lock file per video lets several workers share one list."""
    left = list(dict.fromkeys(ids))
    ready = lambda v: (root / "parsed" / v / "frames.json").exists()
    finished = ready if prepare else (lambda v: (root / "parsed" / v / "summary.json").exists() and not redo)
    while left:
        left = [v for v in left if not finished(v)]
        # full workers take prepared videos first and leave the CPU steps to the helpers
        for vid in sorted(left, key=lambda v: not prepare and not ready(v)):
            if not (root / "videos" / vid / f"{vid}.mp4").exists():
                left.remove(vid)
                failed.append(vid)
                print(f"MISSING {vid}", flush=True)
                break
            out = root / "parsed" / vid
            out.mkdir(parents=True, exist_ok=True)
            lock = FileLock(out / "working.lock")  # the system frees it if a worker is killed
            try:
                lock.acquire(blocking=False)
            except Timeout:
                continue
            try:
                left.remove(vid)
                if not finished(vid):
                    yield vid
            finally:
                lock.release()
            break
        else:
            if left:
                time.sleep(3)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", required=True, type=Path)
    ap.add_argument("--lang", default="zh")
    ap.add_argument("--prompt", default="")
    ap.add_argument("--prepare", action="store_true", help="only do the CPU steps (shots, key frames); run beside a full worker")
    ap.add_argument("--redo", action="store_true", help="rebuild script, sheets and summary of videos already finished")
    ap.add_argument("--jobs", type=int, default=1, help="videos to work on at once; each needs about 4 GB of GPU memory")
    ap.add_argument("ids", nargs="*", help="default: every video in ROOT/videos")
    a = ap.parse_args()
    if a.redo and a.jobs > 1:
        ap.error("--redo works with one job only")
    sys.stdout.reconfigure(encoding="utf-8")
    a.root = a.root.resolve()
    os.environ.setdefault("HF_HOME", str(a.root / "hf-cache"))
    a.ids = a.ids or sorted(p.stem for p in (a.root / "videos").glob("*/*.mp4") if p.stem == p.parent.name)
    if not a.ids:
        sys.exit(f"no videos in {a.root / 'videos'}")
    if a.jobs > 1:
        run_jobs(a, a.ids)
    add_gpu_dlls()
    if not a.prepare:
        print("device:", "GPU" if has_gpu() else "CPU (much slower)", flush=True)
    speech = reader = None
    failed = []
    for vid in turns(a.root, a.ids, a.prepare, a.redo, failed):
        video, out = a.root / "videos" / vid / f"{vid}.mp4", a.root / "parsed" / vid
        took, t0 = {}, time.time()

        def stage(name, fn):
            p = out / f"{name}.json"
            if not p.exists():
                t = time.time()
                save(p, fn())
                took[name] = round(time.time() - t, 1)
            return load(p)

        try:
            info = stage("info", lambda: probe(video))
            shots = stage("shots", lambda: find_shots(video, info))
            kf = stage("frames", lambda: key_frames(video, out, shots))
            if a.prepare:
                print(f"prepared {vid} {took}", flush=True)
                continue
            if not (out / "speech.json").exists():
                speech = speech or Speech()
            segs = stage("speech", lambda: speech.run(video, a.lang, a.prompt))
            if not (out / "subs.json").exists() or not (out / "ending.json").exists():
                reader = reader or Reader()

            def subs():
                loc = locate(video, info, reader)
                if not loc:
                    return {"line": None, "cues": []}
                texts, calls = read_subs(video, loc, reader)
                return {"line": loc, "ocr_calls": calls, "strips": len(texts), "cues": cues_from(texts)}

            sub = stage("subs", subs)
            ending = stage("ending", lambda: read_ending(video, info, reader))
            (out / "ending.txt").write_text("\n".join(f"{clock(r['t'])} {r['text']}" for r in ending) + "\n", encoding="utf-8")
            cc = official(video.parent, a.lang)
            rows = merge(cc or join_repeats(sub["cues"]), segs)
            if cc:  # the uploader's track is authoritative, so nothing in it is foreign text
                rows = [{**r, "kind": "sub"} if r["kind"] == "screen" else r for r in rows]
            tag = {"sub": "", "screen": "〔畫面文字〕", "speech": "〔僅語音〕"}
            (out / "script.txt").write_text("\n".join(f"{clock(r['start'])} {tag[r['kind']]}{r['text']}" for r in rows) + "\n",
                                            encoding="utf-8")
            picks = overview(out, shots, kf["frames"])
            kinds = Counter(r["kind"] for r in rows)
            summary = {"id": vid, "duration": round(info["duration"]), "shots": len(shots), "extracted": kf["extracted"],
                       "frames": len(kf["frames"]), "overview": picks, "source": "official" if cc else "screen" if sub["cues"] else "speech", "line": sub["line"], "rows": dict(kinds),
                       "took": took, "total_s": round(time.time() - t0, 1)}
            save(out / "summary.json", summary)
            print(json.dumps(summary, ensure_ascii=False), flush=True)
        except Exception:
            failed.append(vid)
            print(f"FAILED {vid}\n{traceback.format_exc()}", flush=True)
    if failed:
        sys.exit("failed: " + " ".join(failed))


if __name__ == "__main__":
    main()
