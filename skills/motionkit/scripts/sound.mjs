// Sound for motion.mjs: narration timing, built-in sound effects, mixing and subtitles.
import fs from 'node:fs'; import path from 'node:path'; import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const RATE = 48000, TAU = Math.PI * 2, HERE = path.dirname(fileURLToPath(import.meta.url));

// Every effect is computed here, so there is nothing to license. f(t, noise) gives the wave at t seconds.
const seeded = s => () => (s = (s * 16807) % 2147483647) / 1073741823.5 - 1;
const ring = (t, list) => list.reduce((a, [f, g, d]) => a + g * Math.sin(TAU * f * t) * Math.exp(-t * d), 0);
const sweep = (t, a, b, sec) => Math.sin(TAU * (a * t + (b - a) * t * t / (2 * sec)));
const swish = (sec, lo, hi) => { let y1 = 0, y2 = 0; return (t, n) => { const u = t / sec, f = lo + (hi - lo) * Math.sin(Math.PI * u), k = 1 - Math.exp(-TAU * f / RATE); y1 += k * (n - y1); y2 += k * .35 * (y1 - y2); return (y1 - y2) * Math.sin(Math.PI * u) ** 2 } };
export const SOUNDS = {
  whoosh: ['快速掃過，換頁、鏡頭移動', .55, () => swish(.55, 250, 3200)],
  pop: ['小東西冒出來', .14, () => t => sweep(t, 340, 900, .14) * Math.exp(-t * 34)],
  tick: ['輕輕一聲，線拉到、數字跳', .06, () => (t, n) => (ring(t, [[2400, .7, 90], [4100, .3, 130]]) + n * .25 * Math.exp(-t * 300))],
  thud: ['重物落地、大字砸下', .6, () => (t, n) => Math.sin(TAU * (48 * t + 5 * (1 - Math.exp(-t * 26)))) * Math.exp(-t * 8) + n * .3 * Math.exp(-t * 90)],
  clank: ['金屬撞在一起、卡住', .8, () => (t, n) => ring(t, [[412, .5, 9], [1087, .45, 12], [1733, .3, 15], [2911, .22, 22], [90, .7, 18]]) + n * .5 * Math.exp(-t * 110)],
  snap: ['繩子繃斷', .5, () => (t, n) => n * Math.exp(-t * 60) + .6 * sweep(t, 900, 130, .5) * Math.exp(-t * 14)],
  screech: ['金屬摩擦、煞車', 1.1, () => (t, n) => { const u = t / 1.1, f = 1500 - 700 * u; return (Math.sin(TAU * f * t + 2.2 * Math.sin(TAU * 63 * t)) * .5 + n * .35) * Math.min(1, t * 25) * (1 - u) ** 1.4 }],
  alarm: ['警告，兩聲', .7, () => t => { const k = t % .35; return k < .22 ? Math.tanh(2 * Math.sin(TAU * 740 * t)) * Math.min(1, k * 90, (.22 - k) * 90) * .6 : 0 }],
  rise: ['越來越高，揭曉前', 1.4, () => (t, n) => (sweep(t, 110, 620, 1.4) * .6 + n * .15) * (t / 1.4) ** 2 * Math.min(1, (1.4 - t) * 30)],
  ding: ['答對、答案出現', 1.2, () => t => ring(t, [[1046, .6, 4], [2093, .25, 6], [3140, .1, 9]]) * Math.min(1, t * 400)],
};
const effect = name => { const [, sec, make] = SOUNDS[name], f = make(), n = seeded(name.length * 7919 + 13), o = new Float32Array(Math.round(sec * RATE)); let m = 0; for (let i = 0; i < o.length; i++) { const t = i / RATE; o[i] = f(t, n()) * Math.min(1, (sec - t) * 200); m = Math.max(m, Math.abs(o[i])) } return o.map(x => x / m) };
const read = f => { const r = spawnSync('ffmpeg', ['-v', 'error', '-i', f, '-f', 'f32le', '-ac', '1', '-ar', String(RATE), '-'], { maxBuffer: 1 << 30, windowsHide: true }); if (r.status !== 0) throw Error(`cannot read sound ${f}: ${r.stderr}`); const b = r.stdout; return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length & ~3))) };
const wav = (f, x) => { const b = Buffer.alloc(44 + x.length * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(x.length * 2, 40); x.forEach((v, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), 44 + i * 2)); fs.writeFileSync(f, b) };

export const sentences = s => (Array.isArray(s) ? s : [s]).flatMap(x => String(x).match(/[^。！？!?\n]+[。！？!?]*/g) || []).map(x => x.trim()).filter(Boolean);

// Reads the narration of a project, then turns "@words" and "@2" into seconds. Returns problems found.
export function prepare(project, dir, die) {
  const clips = project.clips || [project], say = clips.filter(c => c.say != null), errs = [];
  if (say.length) {
    if (typeof project.voice !== 'string') die('"say" needs "voice": the file with the recording of the narration'); const rec = path.resolve(dir, project.voice); if (!fs.existsSync(rec)) die('voice: file not found: ' + rec);
    const lines = say.map(c => sentences(c.say)); lines.forEach((l, i) => { if (!l.length) die(`say is empty in spoken clip ${i + 1}`) });
    const cache = path.join(dir, '.motion-cache', 'voice'), plain = path.join(cache, 'recording.wav'); fs.mkdirSync(cache, { recursive: true }); wav(plain, read(rec)); // any format, phones record m4a
    const job = JSON.stringify({ cache, recording: plain, clips: lines });
    let r; for (const py of [process.env.PYTHON, 'python3', 'python'].filter(Boolean)) { r = spawnSync(py, [path.join(HERE, 'voice.py'), 'run'], { input: job, encoding: 'utf8', maxBuffer: 1 << 28, windowsHide: true, env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' } }); if (!r.error) break }
    if (r.error || r.status !== 0) die('voice: ' + (r.error?.message || r.stderr.split('\n').filter(x => x && !/resampler|sample_rate/.test(x)).slice(-4).join('\n')));
    JSON.parse(r.stdout).forEach((x, i) => { const c = say[i], lead = c.lead ?? .3; c.spoken = { ...x, lead }; c.duration ??= +(lead + x.sec + (c.tail ?? .6)).toFixed(2); if (c.duration < lead + x.sec) errs.push(`clip "${lines[i][0]}": duration ${c.duration}s is shorter than its narration, ${(lead + x.sec).toFixed(2)}s`) });
  }
  const cue = (s, c, at) => {
    const m = /^@(.+?)\s*([+-]\s*[\d.]+)?$/.exec(s), sp = c.spoken; if (!sp) { errs.push(`${at}: "${s}" needs "say" in the same clip`); return 0 }
    const n = /^\d+$/.test(m[1]) && +m[1], i = n ? (n <= sp.lens.length ? sp.lens.slice(0, n - 1).reduce((a, b) => a + b, 0) : -1) : sp.text.indexOf(m[1]);
    if (i < 0) { errs.push(`${at}: "${m[1]}" is not in the narration: ${sp.text}`); return 0 }
    return +Math.max(0, sp.lead + sp.times[i] + (m[2] ? +m[2].replace(/\s/g, '') : 0)).toFixed(3);
  };
  const walk = (o, c, at) => { for (const k in o) { const v = o[k], p = `${at}.${k}`; if (['start', 'at', 'times'].includes(k) && typeof v === 'string' && v[0] === '@') o[k] = cue(v, c, p); else if (k === 'times' && Array.isArray(v)) o[k] = v.map((x, i) => typeof x === 'string' ? cue(x, c, `${p}[${i}]`) : x); else if (k !== 'spoken' && v && typeof v === 'object') walk(v, c, p) } };
  clips.forEach((c, i) => walk(c === project ? { params: c.params, over: c.over, sfx: c.sfx } : c, c, `clips[${i}]`));
  clips.forEach((c, i) => (c.sfx || []).forEach((s, j) => { if (!SOUNDS[s.sound] && !fs.existsSync(path.resolve(dir, String(s.sound)))) errs.push(`clips[${i}].sfx[${j}]: no sound "${s.sound}". Built in: ${Object.keys(SOUNDS).join(', ')}, or a file`) }));
  return errs;
}

// Mixes everything into one track. Returns null when the project is silent.
export function mix(project, clips, dir, folder) {
  const src = project.clips || [project]; if (!src.some(c => c.spoken || c.sfx?.length)) return null;
  const len = Math.ceil(clips.total * RATE), voice = new Float32Array(len), sfx = new Float32Array(len), add = (to, x, at, g) => { const o = Math.round(at * RATE); for (let i = 0; i < x.length && o + i < len; i++) if (o + i >= 0) to[o + i] += x[i] * g }, kept = new Map();
  src.forEach((c, i) => {
    const t0 = clips[i].t0; if (c.spoken) add(voice, read(c.spoken.file), t0 + c.spoken.lead, 1);
    for (const s of c.sfx || []) { if (!kept.has(s.sound)) kept.set(s.sound, SOUNDS[s.sound] ? effect(s.sound) : read(path.resolve(dir, s.sound))); add(sfx, kept.get(s.sound), t0 + (s.at ?? 0), 10 ** ((-14 + (s.gain ?? 0)) / 20)) }
  });
  let e = 0, n = 0; for (const v of voice) if (Math.abs(v) > .01) { e += v * v; n++ } const g = n ? 10 ** (-17 / 20) / Math.sqrt(e / n) : 1;
  const soft = v => { const a = Math.abs(v); return a < .7 ? v : Math.sign(v) * (.7 + .2 * Math.tanh((a - .7) / .2)) };
  for (let i = 0; i < len; i++) voice[i] = soft(voice[i] * g);
  fs.mkdirSync(folder, { recursive: true }); const all = path.join(folder, 'mix.wav'); wav(path.join(folder, 'voice.wav'), voice); wav(path.join(folder, 'sfx.wav'), sfx); wav(all, voice.map((v, i) => soft(v + sfx[i]))); return all;
}

export function subtitles(project, clips) {
  const out = [], tc = t => { const m = Math.round(t * 1000), p = (n, k = 2) => String(n).padStart(k, '0'); return `${p(m / 3600000 | 0)}:${p((m / 60000 | 0) % 60)}:${p((m / 1000 | 0) % 60)},${p(m % 1000, 3)}` };
  (project.clips || [project]).forEach((c, i) => { const s = c.spoken; if (!s) return; const t0 = clips[i].t0 + s.lead; for (const m of s.text.matchAll(/[^，。！？；：,!?;\n]+[，。！？；：,!?;\n]*/g)) out.push({ a: t0 + s.times[m.index], text: m[0].replace(/[，。；：,;\s]+$/, ''), end: t0 + s.sec }) });
  return out.map((x, i) => `${i + 1}\n${tc(x.a)} --> ${tc(Math.min(x.end, out[i + 1] ? out[i + 1].a - .02 : 1e9))}\n${x.text}\n`).join('\n');
}
