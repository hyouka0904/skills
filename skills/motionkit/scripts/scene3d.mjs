// Runs Blender on a .3d.json scene and returns its frames and label positions. Results are cached.
import fs from 'node:fs'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { createHash } from 'node:crypto'; import { fileURLToPath } from 'node:url';
const PY = path.join(path.dirname(fileURLToPath(import.meta.url)), 'scene3d.py');
export async function render3d(file, { fps, w, h, blender, cache, style, die, draft }) {
  if (draft) { fps = 6; w = 960; h = 540 }
  let sc; try { sc = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) } catch (x) { die(`${file}: ${x.message}`) }
  const dir = path.dirname(file), stamp = [], fix = o => { for (const k of ['model', 'image', 'blend']) if (typeof o[k] === 'string') { o[k] = path.resolve(dir, o[k]); if (!fs.existsSync(o[k])) die(`${file}: file not found: ${o[k]}`); stamp.push(fs.statSync(o[k]).mtimeMs) } }; fix(sc); (sc.objects || []).forEach(fix);
  const job = { scene: sc, fps, w, h, colors: { bg: style.bg, fg: style.fg, dim: style.dim, card: style.card, accent: style.accent, warn: style.warn } };
  const key = createHash('sha1').update(JSON.stringify(job) + stamp + fs.readFileSync(PY)).digest('hex').slice(0, 10), name = path.basename(file).replace(/\.3d\.json$/i, ''), out = path.join(cache, `${name}-${key}`), ok = path.join(out, 'track.json');
  if (!fs.existsSync(ok)) {
    fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, 'job.json'), JSON.stringify(job)); console.log(`Blender: ${name}${draft ? ' (draft)' : ''} ...`); const t0 = Date.now();
    const p = spawn(blender, ['-b', '--factory-startup', '--python-exit-code', '1', '-P', PY, '--', out], { windowsHide: true }); let log = ''; const add = d => { log += d; for (const l of String(d).split('\n')) if (l.startsWith('NOTE ')) console.log('  ' + l.trim()) }; p.stdout.on('data', add); p.stderr.on('data', add);
    const code = await new Promise(r => { p.on('close', r); p.on('error', x => { log += x; r(1) }) }); fs.writeFileSync(path.join(out, 'blender.log'), log);
    if (code || !fs.existsSync(ok)) die(`Blender failed on ${file}\n${(log.match(/SCENE ERROR:.*/) || [log.split('\n').slice(-15).join('\n')])[0]}`); console.log(`  done in ${((Date.now() - t0) / 1000).toFixed(0)}s, editable copy: ${path.join(out, 'scene.blend')}`);
  }
  const track = JSON.parse(fs.readFileSync(ok, 'utf8')), names = fs.readdirSync(out).filter(f => /^f_\d+\.png$/.test(f)).sort(); return { frames: out, names, n: names.length, track, fps };
}
