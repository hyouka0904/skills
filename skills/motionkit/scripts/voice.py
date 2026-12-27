#!/usr/bin/env python3
"""Line a recording up with its script for motion.mjs, and report when every character is spoken.

voice.py setup   install into a private folder and download the speech recognition model (about 200 MB)
voice.py run     used by motion.mjs: a job on stdin, timings on stdout
"""
import difflib, hashlib, json, os, re, subprocess, sys, tarfile, urllib.request
from pathlib import Path

HOME = Path(os.environ.get("MOTIONKIT_VOICE") or Path.home() / ".cache" / "motionkit-voice")
PY = HOME / "venv" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
BASE = "https://github.com/k2-fsa/sherpa-onnx/releases/download/"
ASR = HOME / "sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17"


def setup():
    HOME.mkdir(parents=True, exist_ok=True)
    if not PY.exists():
        subprocess.run([sys.executable, "-m", "venv", str(HOME / "venv")], check=True)
    subprocess.run([str(PY), "-m", "pip", "install", "-q", "sherpa-onnx", "numpy", "soundfile", "opencc"], check=True)
    if not (ASR / "tokens.txt").exists():
        tmp = HOME / (ASR.name + ".tar.bz2")
        print("downloading", ASR.name, flush=True)
        urllib.request.urlretrieve(f"{BASE}asr-models/{ASR.name}.tar.bz2", tmp)
        with tarfile.open(tmp) as t:
            t.extractall(HOME, filter="data")
        tmp.unlink()
    print("OK", HOME)


def engines():
    import opencc, sherpa_onnx as so
    simple = opencc.OpenCC("t2s").convert
    asr = so.OfflineRecognizer.from_sense_voice(model=str(ASR / "model.int8.onnx"), tokens=str(ASR / "tokens.txt"), language="auto", num_threads=4)
    return simple, asr


def loud(x, sr, hop=.01):
    """True for every 10 ms that has sound in it."""
    import numpy as np
    n = int(sr * hop)
    e = np.sqrt((x[:len(x) // n * n].reshape(-1, n) ** 2).mean(1) + 1e-12)
    return e > max(np.percentile(e, 95) * .06, 1e-4)


def pieces(x, sr, most=20):
    """Cut at pauses, so the recogniser never gets more than about 20 seconds."""
    on, out, a, last = loud(x, sr), [], 0, None
    for i, v in enumerate(on):
        if not v and i and not on[i - 1]:
            last = i
        if (i - a) * .01 > most and last and last > a:
            out.append((a, last)); a = last
    out.append((a, len(on)))
    return [(int(p * sr * .01), int(q * sr * .01)) for p, q in out]


def heard(asr, x, sr):
    """[(character, second)] as the recogniser hears it."""
    out = []
    for a, b in pieces(x, sr):
        s = asr.create_stream(); s.accept_waveform(sr, x[a:b]); asr.decode_stream(s)
        for tok, t in zip(s.result.tokens, s.result.timestamps):
            for ch in tok.strip("▁ @").lower():
                if ch.isalnum():
                    out.append((ch, a / sr + t))
    return out


def align(simple, text, hear, t0, t1):
    """The second at which every character of text starts. Characters the recogniser got wrong are spread between their neighbours."""
    plain = "".join(simple(c)[:1] or c for c in text).lower()
    idx = [i for i, c in enumerate(plain) if c.isalnum()]
    m = difflib.SequenceMatcher(None, [plain[i] for i in idx], [c for c, _ in hear], autojunk=False)
    known = {idx[b.a + k]: hear[b.b + k][1] for b in m.get_matching_blocks() for k in range(b.size)}
    pts = [(-1, t0)] + sorted(known.items()) + [(len(text), t1)]
    times = [t0] * len(text)
    for (i, a), (j, b) in zip(pts, pts[1:]):
        for k in range(max(i, 0), min(j, len(text))):
            times[k] = a if k == i else a + (b - a) * (k - i) / (j - i)
    return times, len(known) / max(1, len(idx))


def run():
    import numpy as np, soundfile as sf
    job = json.load(sys.stdin); cache = Path(job["cache"]); cache.mkdir(parents=True, exist_ok=True)
    simple, asr = engines(); out = []
    x, sr = sf.read(job["recording"], dtype="float32", always_2d=True); x = x.mean(1)
    text = "".join("".join(c) for c in job["clips"]); hear = heard(asr, x, sr)
    if not hear:
        sys.exit("no speech found in the recording")
    on = loud(x, sr); times, ok = align(simple, text, hear, hear[0][1], len(on) * .01)
    if ok < .6:
        sys.exit(f"the recording does not match the script: only {ok:.0%} of the characters were found")
    quiet = lambda a, b: next(((i + .5) * .01 for i in sorted(range(int(a * 100), max(int(a * 100) + 1, min(int(b * 100), len(on)))), key=lambda i: -gap(on, i))), a)
    n, firsts = 0, []
    for c in job["clips"]:
        firsts.append(n); n += len("".join(c))
    # cut between clips in the longest pause around the change
    cuts = [0.0] + [quiet(max(0, times[f] - .9), times[f] + .1) for f in firsts[1:]] + [len(x) / sr]
    for f, c, a, b in zip(firsts, job["clips"], cuts, cuts[1:]):
        y = x[int(a * sr):int(b * sr)]; act = np.flatnonzero(loud(y, sr)); s = max(0, act[0] * .01 - .05) if len(act) else 0; e = act[-1] * .01 + .15 if len(act) else len(y) / sr
        y = y[int(s * sr):int(e * sr)]; key = hashlib.sha1(y.tobytes()).hexdigest()[:16]; p = cache / f"{key}.wav"; sf.write(p, y, sr)
        t = [max(0, v - a - s) for v in times[f:f + len("".join(c))]]
        out.append(pack(c, t, len(y) / sr, p))
    json.dump(out, sys.stdout, ensure_ascii=False)


def gap(on, i):
    """How long the silence around moment i is."""
    if on[i]:
        return 0
    a = b = i
    while a > 0 and not on[a - 1]: a -= 1
    while b < len(on) - 1 and not on[b + 1]: b += 1
    return b - a + 1 - abs((a + b) / 2 - i) * .01


def pack(sentences, times, sec, path):
    return {"file": str(path), "sec": round(sec, 3), "text": "".join(sentences), "times": [round(t, 3) for t in times], "lens": [len(s) for s in sentences]}


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd == "setup":
        setup()
    elif cmd == "run":
        if not PY.exists() or not (ASR / "tokens.txt").exists():
            sys.exit("lining up a recording is not set up. Run: python voice.py setup")
        if Path(sys.prefix).resolve() != (HOME / "venv").resolve():
            sys.exit(subprocess.run([str(PY), __file__, *sys.argv[1:]]).returncode)
        run()
    else:
        print(__doc__)
