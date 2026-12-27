#!/usr/bin/env node
// Render motion projects to video. Needs Node 22+, Chrome or Edge, and ffmpeg. No npm packages.
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import vm from 'node:vm';
import { spawn, spawnSync } from 'node:child_process'; import { fileURLToPath, pathToFileURL } from 'node:url'; import { createHash } from 'node:crypto';
import { SOUNDS, mix, prepare, subtitles } from './sound.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url)), ENGINE = path.join(HERE, '..', 'engine'), WIN = process.platform === 'win32';
const USAGE = `motion.mjs render FILE.json [-o OUT] [--sheet N] [--cores N]   make a video (or a picture of N moments)
motion.mjs list [NAME]                                       list motions, or the settings of one
motion.mjs check FILE.json                                   check a project without rendering
motion.mjs demo NAME                                         print a ready-to-edit project for a motion
motion.mjs sounds [-o DIR]                                    list the built-in sound effects, or save them as files
motion.mjs preview [-o OUT.html]                             make one page that plays every motion`;
const die = m => { console.error('ERROR: ' + m); process.exit(1) };
const argv = process.argv.slice(2), cmd = argv.shift(), opt = {}, pos = [];
while (argv.length) { const a = argv.shift(); if (a === '-o') opt.o = argv.shift(); else if (a.startsWith('--')) opt[a.slice(2)] = argv.shift() ?? ''; else pos.push(a) }

const page = fs.readFileSync(path.join(ENGINE, 'render.html'), 'utf8'), box = vm.createContext({ console });
for (const [, f] of page.matchAll(/<script src="([^"]+)"/g)) vm.runInContext(fs.readFileSync(path.join(ENGINE, f), 'utf8'), box, { filename: f });
const MK = box.MK;

function near(name, all) { const s = new Set(name); return all.map(n => [[...n].filter(x => s.has(x)).length, n]).sort((a, b) => b[0] - a[0]).filter(x => x[0] > 1).slice(0, 3).map(x => x[1]) }
const MEDIA = /\.(png|jpe?g|webp|gif|svg|bmp|mp4|mov|webm|mkv|avi|m4v|3d\.json)$/i, STILL = /\.(png|jpe?g|webp|gif|svg|bmp)$/i;

function load(file) {
  if (!file) die('give a project file\n' + USAGE);
  let raw; try { raw = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) } catch (x) { die(`${file}: ${x.message}`) }
  const dir = path.dirname(path.resolve(file)), errs = [], assets = [], seen = new Map();
  if (/\.3d\.json$/i.test(file)) raw = { style: raw.style, size: raw.size, fps: raw.fps, transparent: raw.transparent, bg: raw.bg, over: raw.over, duration: raw.duration, source: path.basename(file), out: raw.out };
  const walk = (v, at) => {
    if (typeof v === 'string' && MEDIA.test(v) && !/\n/.test(v)) {
      const f = path.resolve(dir, v); if (!fs.existsSync(f)) { errs.push(`${at}: file not found: ${f}`); return v }
      if (!seen.has(f)) { seen.set(f, { asset: String(assets.length), kind: STILL.test(f) ? 'image' : 'video' }); assets.push({ file: f, ref: seen.get(f) }); if (/\.3d\.json$/i.test(f)) try { const d = JSON.parse(fs.readFileSync(f, 'utf8')).duration; if (d) Object.assign(seen.get(f), { fps: 1, n: d }) } catch {} } return seen.get(f);
    }
    if (Array.isArray(v)) return v.map((x, i) => walk(x, `${at}[${i}]`));
    if (v && typeof v === 'object') {
      if (v.motion !== undefined || v.transition !== undefined) {
        const name = v.motion ?? v.transition, m = MK.motions[name];
        if (!m) errs.push(`${at}: no motion called "${name}". Close: ${near(String(name), MK.order).join(', ') || 'run "list"'}`);
        else { if (v.transition !== undefined && !m.transition) errs.push(`${at}: "${name}" cannot be used as a transition`); for (const k in v.params || {}) if (!m.params[k]) errs.push(`${at}.params: "${name}" has no setting "${k}". It has: ${Object.keys(m.params).join(', ')}`) }
        for (const k in v) if (!['motion', 'transition', 'params', 'sec', 'style', 'duration', 'bg', 'shade', 'over', 'at', 'from', 'speed', 'fadeIn', 'fadeOut', 'note', 'name', 'fps', 'size', 'out', 'transparent', 'fit', 'image', 'text', 'label', 'page', 'say', 'lead', 'tail', 'sfx'].includes(k)) errs.push(`${at}: unknown key "${k}"`);
      }
      if (typeof v.style === 'string' && !MK.styles[v.style]) errs.push(`${at}: no style "${v.style}". Styles: ${Object.keys(MK.styles).join(', ')}`);
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, ['out', 'note', 'say', 'sfx'].includes(k) || (k === 'voice' && !at) ? x : walk(x, at ? `${at}.${k}` : k)]));
    }
    return v;
  };
  const project = walk(raw, '');
  if (!project.clips && !project.motion && project.source == null) errs.push('needs "motion" or "clips"');
  if (errs.length) die('\n  ' + errs.join('\n  '));
  if (errs.push(...prepare(project, dir, die))) die('\n  ' + errs.join('\n  '));
  // A clip that only plays a video lasts as long as the video
  for (const c of project.clips || [project]) { const r = c.source?.src || c.source; if (r?.kind === 'video' && c.duration == null && !r.fps) { const d = probe(assets[+r.asset].file).sec; if (d) c.duration = Math.max(.1, (d - (c.from || c.source.from || 0)) / (c.speed || 1)) } }
  return { project, assets, dir };
}

function probe(file) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=height,color_space:format=duration', '-of', 'json', file], { encoding: 'utf8', windowsHide: true });
  try { const j = JSON.parse(r.stdout), v = j.streams[0], cs = v.color_space; return { sec: +j.format.duration || 0, matrix: cs && cs !== 'unknown' ? 'auto' : v.height >= 720 ? 'bt709' : 'bt601' } } catch { return { sec: 0, matrix: 'auto' } }
}

const find = (names, extra) => { for (const n of extra) if (n && fs.existsSync(n)) return n; for (const n of names) { const r = spawnSync(WIN ? 'where' : 'which', [n], { encoding: 'utf8' }); if (r.status === 0) return r.stdout.split(/\r?\n/)[0].trim() } };
const pf = ['ProgramFiles', 'ProgramFiles(x86)', 'LOCALAPPDATA'].map(k => process.env[k]).filter(Boolean);
const chromePath = () => find(['google-chrome', 'chromium', 'chrome', 'msedge'], [process.env.CHROME, ...pf.map(p => p + '/Google/Chrome/Application/chrome.exe'), ...pf.map(p => p + '/Microsoft/Edge/Application/msedge.exe'), '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']) || die('Chrome or Edge not found. Set CHROME to its path');
// Chrome refuses to start as root on Linux (containers, cloud sessions) unless its sandbox is off. It only opens our own local page.
const chromeFlags = process.platform === 'linux' && process.getuid() === 0 ? ['--no-sandbox'] : [];
export const blenderPath = () => { const dirs = pf.flatMap(p => { const d = p + '/Blender Foundation'; return fs.existsSync(d) ? fs.readdirSync(d).sort().reverse().map(x => `${d}/${x}/blender.exe`) : [] }); return find(['blender'], [process.env.BLENDER, ...dirs, '/Applications/Blender.app/Contents/MacOS/Blender']) || die('Blender not found. Set BLENDER to its path') };

// Low priority and few cores for this process; Chrome, ffmpeg and Blender inherit both.
function beQuiet() {
  const n = Math.max(1, +(opt.cores || 4)), all = os.cpus().length; try { os.setPriority(0, os.constants.priority.PRIORITY_BELOW_NORMAL) } catch {}
  if (WIN && n < all && all < 63) { const mask = ((1n << BigInt(n)) - 1n) << BigInt(all - n); spawnSync('powershell', ['-NoProfile', '-Command', `(Get-Process -Id ${process.pid}).ProcessorAffinity=${mask}`], { windowsHide: true }) }
}
const run = (bin, args, what) => { const r = spawnSync(bin, args, { encoding: 'utf8', maxBuffer: 1 << 28, windowsHide: true }); if (r.status !== 0) die(`${what} failed\n${(r.stderr || r.error?.message || '').split('\n').slice(-12).join('\n')}`); return r.stdout };

// Script pages: [{ page, t0, sec }]. A transition belongs to the page after it.
function pagesOf(clips) {
  if (!clips.some(c => c.page != null)) return [];
  const out = []; let wait = null;
  for (const c of clips) { const p = c.page, last = out.at(-1); if (p == null) { wait ??= c.t0; continue } if (last && last.page === p) last.sec = c.t0 + c.duration - last.t0; else { const t0 = wait ?? c.t0; if (last) last.sec = t0 - last.t0; if (out.some(x => x.page === p)) die(`page ${p} is in two separate places`); out.push({ page: p, t0, sec: c.t0 + c.duration - t0 }) } wait = null }
  if (wait != null) out.at(-1).sec = clips.total - out.at(-1).t0; return out;
}
const pageName = p => typeof p === 'number' ? String(p).padStart(2, '0') : String(p).replace(/[^\p{L}\p{N}_-]+/gu, '_');

async function render(file) {
  const { project, assets, dir } = load(file), fps = project.fps || 30, [w, h] = project.size || [1920, 1080];
  if (Math.abs(w / h - 16 / 9) > .01 || w % 2 || h % 2) die('size must be 16:9 with even numbers, e.g. [1920,1080] or [1280,720]');
  beQuiet(); const work = fs.mkdtempSync(path.join(os.tmpdir(), 'motionkit-')), t00 = Date.now(); let chrome, enc;
  const cleanup = () => { try { chrome?.kill() } catch {} for (let i = 0; i < 20; i++) try { fs.rmSync(work, { recursive: true, force: true }); return } catch { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 150) } };
  process.on('exit', cleanup);
  // 3D scenes first: they set the length when none is given
  for (const a of assets) if (/\.3d\.json$/i.test(a.file)) { const { render3d } = await import('./scene3d.mjs'); Object.assign(a, await render3d(a.file, { fps, w, h, blender: blenderPath(), cache: path.join(dir, '.motion-cache'), style: MK.style(project.style), die, draft: !!+opt.sheet })); Object.assign(a.ref, { fps: a.fps, n: a.n, track: a.track }); if (project.source === a.ref) project.duration ??= a.n / a.fps }
  const clips = MK.clips(project), total = clips.total, need = JSON.stringify(project).match(/"from":\s*([\d.]+)/g)?.map(x => +x.split(':')[1]) || [0];
  for (const a of assets) if (a.ref.kind === 'video' && !a.frames) {
    a.frames = path.join(work, 'v' + a.ref.asset); fs.mkdirSync(a.frames);
    run('ffmpeg', ['-v', 'error', '-i', a.file, '-t', String(total + Math.max(...need) + 1), '-vf', `fps=${fps},scale='min(1920,iw)':-2:in_color_matrix=${probe(a.file).matrix}:out_color_matrix=bt601:out_range=pc,format=yuvj444p`, '-q:v', '2', '-threads', '4', path.join(a.frames, '%06d.jpg')], 'reading ' + a.file);
    a.names = fs.readdirSync(a.frames).sort(); if (!a.names.length) die('no frames in ' + a.file); Object.assign(a.ref, { fps, n: a.names.length });
  }
  const N = +opt.sheet || 0, frames = Math.max(1, Math.round(total * fps)), times = N ? Array.from({ length: N }, (_, i) => total * (i + .5) / N) : Array.from({ length: frames }, (_, i) => i / fps), alpha = !!project.transparent;
  const base = path.basename(file).replace(/(\.3d)?\.json$/i, ''), out = path.resolve(opt.o || (project.out ? path.resolve(dir, project.out) : path.join(dir, base + (N ? '.png' : alpha ? '.mov' : '.mp4'))));
  if (!N && alpha !== /\.mov$/i.test(out)) die(alpha ? 'transparent output must end in .mov' : 'output must end in .mp4');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const cols = N ? +(opt.cols || Math.min(4, N)) : 0, part = out.replace(/(\.\w+)$/, '.part$1');
  const post = N ? ['-vf', `scale=640:-2,tile=${cols}x${Math.ceil(N / cols)}:padding=6:color=white`, '-frames:v', '1'] : alpha ? ['-c:v', 'prores_ks', '-profile:v', '4444', '-pix_fmt', 'yuva444p10le', '-alpha_bits', '8', '-vendor', 'apl0', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709'] : ['-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-crf', '16', '-preset', 'medium', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-movflags', '+faststart'];
  enc = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${w}x${h}`, '-r', String(fps), '-i', '-', ...post, '-threads', '4', part], { stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true });
  let encErr = '', done = 0, last = Date.now(); enc.stderr.on('data', d => encErr += d); enc.stdin.on('error', () => {}); const encEnd = new Promise(r => enc.on('close', r));
  const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.bmp': 'image/bmp' };
  await new Promise((ok, bad) => {
    const srv = http.createServer((q, s) => {
      const send = f => { s.setHeader('Content-Type', TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream'); fs.createReadStream(f).on('error', () => { s.statusCode = 404; s.end() }).pipe(s) };
      last = Date.now();
      if (q.url === '/job') { s.setHeader('Content-Type', 'application/json'); return s.end(JSON.stringify({ project, times, w, h, transparent: alpha })) }
      const am = /^\/asset\/(\d+)(?:\/(\d+))?$/.exec(q.url); if (am) { const a = assets[+am[1]]; return a ? send(am[2] ? path.join(a.frames, a.names[+am[2]]) : a.file) : (s.statusCode = 404, s.end()) }
      if (q.method === 'POST') { const b = []; q.on('data', d => b.push(d)); q.on('end', async () => { const d = Buffer.concat(b);
        if (q.url === '/error') { s.end(); srv.close(); return bad(Error(d.toString())) }
        if (q.url === '/done') { s.end(); srv.close(); return ok() }
        if (enc.exitCode != null) { s.statusCode = 500; s.end(); return bad(Error('ffmpeg stopped: ' + encErr)) }
        if (!enc.stdin.write(d)) await Promise.race([new Promise(r => enc.stdin.once('drain', r)), encEnd]); done++; if (!N && done % (fps * 5) === 0) console.log(`${done}/${times.length} frames`); s.end() }); return }
      const f = path.join(ENGINE, path.basename(q.url.split('?')[0])); fs.existsSync(f) && fs.statSync(f).isFile() ? send(f) : (s.statusCode = 404, s.end());
    });
    srv.listen(0, '127.0.0.1', () => { chrome = spawn(chromePath(), ['--headless=new', ...chromeFlags, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--mute-audio', '--force-color-profile=srgb', '--disable-background-timer-throttling', `--user-data-dir=${path.join(work, 'profile')}`, `http://127.0.0.1:${srv.address().port}/render.html`], { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
      let chromeErr = ''; chrome.stderr.on('data', d => chromeErr = (chromeErr + d).slice(-2000)); chrome.on('error', bad); chrome.on('close', code => { if (code) bad(Error(`Chrome stopped (exit code ${code}): ${chromeErr.trim()}`)) }) });
    const dog = setInterval(() => { if (Date.now() - last > 60000) { clearInterval(dog); bad(Error('no progress for 60 seconds')) } }, 5000); dog.unref();
  }).catch(x => { enc.kill(); die(x.message) });
  enc.stdin.end(); if (await encEnd) die('ffmpeg: ' + encErr);
  const track = N ? null : mix(project, clips, dir, out.replace(/\.\w+$/, '_audio')), sound = ['-ac', '2', ...(alpha ? ['-c:a', 'pcm_s16le'] : ['-c:a', 'aac', '-b:a', '192k'])];
  if (track) { const both = part.replace(/(\.\w+)$/, '2$1'); run('ffmpeg', ['-v', 'error', '-y', '-i', part, '-i', track, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', ...sound, '-t', String(frames / fps), '-movflags', '+faststart', both], 'adding sound'); fs.rmSync(part); fs.renameSync(both, part); const srt = subtitles(project, clips); if (srt) fs.writeFileSync(out.replace(/\.\w+$/, '.srt'), srt) }
  fs.renameSync(part, out);
  const pages = N ? [] : pagesOf(clips), folder = out.replace(/\.\w+$/, '_pages');
  if (pages.length) {
    fs.mkdirSync(folder, { recursive: true });
    for (const p of pages) { const a = Math.round(p.t0 * fps), b = Math.round((p.t0 + p.sec) * fps); run('ffmpeg', ['-v', 'error', '-y', '-ss', String(Math.max(0, (a - .25) / fps)), '-i', out, '-frames:v', String(b - a), ...(track ? ['-t', String((b - a) / fps), ...sound] : []), ...(alpha ? post : post.slice(2)), '-threads', '4', path.join(folder, pageName(p.page) + path.extname(out))], 'page ' + p.page) }
    console.log(`${pages.length} pages in ${folder}`);
  }
  console.log(`OK ${out}\n   ${N ? N + ' moments' : `${total.toFixed(2)}s, ${frames} frames, ${w}x${h}@${fps}${alpha ? ', transparent' : ''}`}, ${(fs.statSync(out).size / 1e6).toFixed(1)} MB, took ${((Date.now() - t00) / 1000).toFixed(0)}s`); process.exit(0);
}

if (cmd === 'render') await render(pos[0]);
else if (cmd === 'check') { const { project, assets } = load(pos[0]); const l = MK.clips(project); console.log(`OK ${l.length} clip(s), ${l.total.toFixed(2)}s, ${assets.length} file(s)`); l.forEach(n => console.log(`  ${n.t0.toFixed(2).padStart(6)}s  ${n.motion || 'source'}  ${n.duration.toFixed(2)}s`)); for (const p of pagesOf(l)) console.log(`  page ${p.page}: ${p.sec.toFixed(2)}s`) }
else if (cmd === 'list') { if (pos[0]) { const m = MK.motions[pos[0]] || die(`no motion "${pos[0]}". Close: ${near(pos[0], MK.order)}`); console.log(`${m.name} (${m.group}): ${m.desc}${m.transition ? '\nCan be used as a transition' : ''}`); for (const k in m.params) console.log(`  ${k} = ${JSON.stringify(m.params[k][0])}${MK.blank(m, k) === undefined ? '' : ' (demo only: blank once you set your own content)'}\n      ${m.params[k][1]}`) } else { let g; for (const n of MK.order) { const m = MK.motions[n]; if (m.group !== g) console.log('\n' + (g = m.group)); console.log(`  ${n}${m.transition ? ' *' : ''}  ${m.desc}`) } console.log('\n* can be used as a transition between clips') } }
else if (cmd === 'sounds') { for (const k in SOUNDS) console.log(`  ${k}  ${SOUNDS[k][0]}, ${SOUNDS[k][1]}s`); if (opt.o) { for (const k in SOUNDS) mix({ sfx: [{ sound: k, gain: 8 }] }, Object.assign([{ t0: 0 }], { total: SOUNDS[k][1] }), '.', path.join(opt.o, k)); for (const k in SOUNDS) { fs.renameSync(path.join(opt.o, k, 'mix.wav'), path.join(opt.o, k + '.wav')); fs.rmSync(path.join(opt.o, k), { recursive: true }) } console.log('OK ' + path.resolve(opt.o)) } }
else if (cmd === 'preview') {
  const out = path.resolve(opt.o || 'motionkit-preview.html'), html = fs.readFileSync(path.join(ENGINE, 'preview.html'), 'utf8').replace(/<script src="([^"]+)"><\/script>/g, (_, f) => `<script>\n${fs.readFileSync(path.join(ENGINE, f), 'utf8')}</script>`);
  fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, html); console.log('OK ' + out);
}
else if (cmd === 'demo') { const m = MK.motions[pos[0]] || die(`no motion "${pos[0]}"`); console.log(JSON.stringify({ style: 'dark', motion: m.name, params: MK.params(m) }, null, 2)) }
else { console.log(USAGE); process.exit(cmd ? 1 : 0) }
