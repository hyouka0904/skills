// node --test skills/videobuild/tests/     needs Chrome, ffmpeg and Git. Makes one small film in a temporary folder.
import test, { before, after } from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawn, spawnSync } from 'node:child_process';

const FILM = path.join(import.meta.dirname, '..', 'scripts', 'film.mjs'), ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'film-test-'));
const BASE = path.join(ROOT, 'films', 'demo'), sh = (bin, args, cwd) => spawnSync(bin, args, { cwd, encoding: 'utf8', windowsHide: true });
const film = (dir, ...a) => new Promise(ok => { const p = spawn(process.execPath, [FILM, ...a], { cwd: dir, windowsHide: true, env: { ...process.env, VIDEOBUILD_TOOLS: path.join(ROOT, 'tools') } }); let out = ''; p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d); p.on('close', code => ok({ code, out })) });
const edit = (dir, f, fn) => { const p = path.join(dir, f), v = JSON.parse(fs.readFileSync(p, 'utf8')); fn(v); fs.writeFileSync(p, JSON.stringify(v, null, 2)) };
let n = 0; const copy = () => { const d = path.join(ROOT, 'films', 'copy' + ++n); fs.cpSync(BASE, d, { recursive: true }); return d };
const git = (dir, ...a) => { const r = sh('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'core.autocrlf=false', ...a], dir); assert.equal(r.status, 0, r.stderr); return r };
const ASS = text => `[Script Info]\nPlayResX: 640\nPlayResY: 360\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, Alignment, MarginV\nStyle: D,Arial,26,&H00FFFFFF,2,20\n[Events]\nFormat: Layer, Start, End, Style, Text\nDialogue: 0,0:00:00.00,0:00:03.00,D,${text}\n`;

before(async () => {
  git(ROOT, 'init', '-q'); let r = await film(ROOT, 'init', 'demo'); assert.equal(r.code, 0, r.out);
  sh('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=640x360:d=1', '-frames:v', '1', path.join(ROOT, 'pic.png')]); sh('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=2560x1440:r=30:d=4', '-c:v', 'libx264', '-preset', 'ultrafast', path.join(ROOT, 'big.mp4')]);
  r = await film(BASE, 'add', path.join(ROOT, 'pic.png'), '--source', 'made by ffmpeg', '--license', 'own work'); assert.equal(r.code, 0, r.out);
  edit(BASE, 'film.json', p => Object.assign(p, { size: [640, 360], clips: [{ page: 1, motion: '大字登場', duration: 1.5, params: { text: 'Hello', sub: '' } }, { page: 2, motion: '拉線標註', duration: 1.5, params: { image: 'assets/pic.png', points: [{ at: [.4, .5], to: [.7, .3], text: 'Part A' }] } }] }));
  fs.writeFileSync(path.join(BASE, 'subs.ass'), ASS('line one'));
  edit(BASE, 'build.json', b => { b.output = 'out/film.mp4'; b.steps = [{ id: 'picture', run: ['{motion}', 'render', 'film.json', '-o', '.cache/picture.mp4'], in: ['film.json', 'assets/pic.png'], out: ['.cache/picture.mp4'] }, { id: 'subtitles', run: ['{ffmpeg}', '-v', 'error', '-y', '-i', '.cache/picture.mp4', '-vf', 'ass=subs.ass', '-c:v', 'libx264', '-crf', '17', 'out/film.mp4'], in: ['subs.ass', '.cache/picture.mp4'], out: ['out/film.mp4'] }] });
  for (const a of [['env', 'record'], ['build'], ['expect']]) { r = await film(BASE, ...a); assert.equal(r.code, 0, r.out) }
  git(ROOT, 'add', 'films/demo'); git(ROOT, 'commit', '-qm', 'demo');
});
after(() => fs.rmSync(ROOT, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));

test('a good folder may go on GitHub, without the made files', async () => {
  const r = await film(BASE, 'check'); assert.equal(r.code, 0, r.out); assert.doesNotMatch(r.out, /not in Git yet/); assert.doesNotMatch(git(ROOT, 'ls-files').stdout, /\.cache|out\//);
});

test('check names every kind of problem', async () => {
  const cases = {
    'assets/huge.bin': [d => fs.writeFileSync(path.join(d, 'assets/huge.bin'), Buffer.alloc(51e6)), /assets\/huge\.bin: 51 MB, the limit/],
    'no licence': [d => edit(d, 'assets.json', a => { a['pic.png'].license = '' }), /assets\/pic\.png: no licence/],
    'unknown source': [d => fs.writeFileSync(path.join(d, 'assets/x.txt'), 'x'), /assets\/x\.txt: not in assets\.json/],
    'changed asset': [d => fs.appendFileSync(path.join(d, 'assets/pic.png'), 'x'), /assets\/pic\.png: changed since/],
    'missing asset': [d => fs.rmSync(path.join(d, 'assets/pic.png')), /assets\/pic\.png: in assets\.json but missing/],
    'local path': [d => fs.writeFileSync(path.join(d, 'a.py'), 'x=1\nS="C:/Users/me/x.py"\n'), /a\.py:2: a path that only exists/],
    'password': [d => fs.writeFileSync(path.join(d, 'b.js'), 'const password = "' + 'hunter2hunter2"'), /b\.js:1: looks like a password/],
    'browser data': [d => { fs.mkdirSync(path.join(d, 'p/Default'), { recursive: true }); fs.writeFileSync(path.join(d, 'p/Default/Account Web Data'), 'x') }, /Account Web Data: looks like private browser data/],
    'ignored by Git': [d => fs.appendFileSync(path.join(d, '.gitignore'), 'subs.ass\n'), /subs\.ass: step "subtitles" needs it, but Git ignores it/],
    'undeclared picture': [d => edit(d, 'film.json', p => { p.clips[1].params.image = 'assets/other.png' }), /film\.json: uses assets\/other\.png, which is not in "in"/],
  };
  await Promise.all(Object.entries(cases).map(async ([name, [spoil, want]]) => { const d = copy(); spoil(d); const r = await film(d, 'check'); assert.equal(r.code, 1, name + '\n' + r.out); assert.match(r.out, want, name); fs.rmSync(d, { recursive: true, force: true }) }));
});

test('line ends changed by Git do not count as a change', async () => {
  const d = copy(); fs.writeFileSync(path.join(d, 'assets/t.txt'), 'a\nb\n'); let r = await film(d, 'add', path.join(d, 'subs.ass'), '--source', 's', '--license', 'own', '--name', 's.ass'); assert.equal(r.code, 0, r.out); fs.rmSync(path.join(d, 'assets/t.txt'));
  const f = path.join(d, 'assets/s.ass'); fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replaceAll('\n', '\r\n')); r = await film(d, 'check'); assert.equal(r.code, 0, r.out);
});

test('add needs a source, and makes video short, 1080p and silent', async () => {
  const d = copy(); let r = await film(d, 'add', path.join(ROOT, 'big.mp4')); assert.equal(r.code, 1); assert.match(r.out, /--source and --license are required/);
  r = await film(d, 'add', path.join(ROOT, 'big.mp4'), '--source', 'own camera', '--license', 'own work', '--from', '1', '--to', '2.5'); assert.equal(r.code, 0, r.out);
  const j = JSON.parse(sh('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height,nb_frames', '-of', 'json', path.join(d, 'assets/big.mp4')]).stdout); assert.deepEqual(j.streams.map(s => [s.codec_type, s.width, s.height, +s.nb_frames]), [['video', 1920, 1080, 45]]);
  r = await film(d, 'check'); assert.equal(r.code, 0, r.out);
});

test('the same environment goes straight on, and finished steps are not made again', async () => {
  const r = await film(copy(), 'env', 'check'); assert.equal(r.code, 0, r.out); const d = copy(); const s = await film(d, 'build'); assert.equal(s.code, 0, s.out); assert.match(s.out, /same {2}picture/); assert.match(s.out, /same {2}subtitles/);
});

test('a different environment stops, says what differs, and only goes on with --continue', async () => {
  const d = copy(); fs.rmSync(path.join(d, '.cache'), { recursive: true }); fs.rmSync(path.join(d, 'out'), { recursive: true });
  edit(d, 'environment.json', e => { e.tools.ffmpeg.version = '0.1'; delete e.tools.ffmpeg.download; e.fonts.push({ file: 'NoSuchFont.ttf', sha256: 'x' }); e.system.platform = 'other-cpu' });
  for (const c of [['build'], ['env', 'check'], ['env', 'setup']]) { const r = await film(d, ...c); assert.equal(r.code, 3, r.out); for (const x of [/ffmpeg: needs 0\.1/, /font NoSuchFont\.ttf: needs installed, this computer has not found/, /system: needs other-cpu/]) assert.match(r.out, x) }
  assert.ok(!fs.existsSync(path.join(d, 'out/film.mp4')));
  const r = await film(d, 'build', '--continue'); assert.equal(r.code, 0, r.out); assert.match(r.out, /DIFFERENT environment/); assert.equal(JSON.parse(fs.readFileSync(path.join(d, 'out/report.json'), 'utf8')).environmentDiffers.length, 3);
});

test('no graphics card and an old Chrome are reported; a download is only listed', async () => {
  const d = copy(); edit(d, 'build.json', b => { b.steps[0].in.push('film.json'); b.steps.push({ id: 'x', run: ['{blender}'], in: [], out: ['.cache/x'] }) });
  edit(d, 'environment.json', e => { e.tools.chrome = { version: '120.0.6099.109' }; e.tools.blender = { version: '1.0' }; e.system.gpu = { name: 'Imaginary GPU', driver: '1' } });
  let r = await film(d, 'env', 'check'); assert.equal(r.code, 3); assert.match(r.out, /graphics card: needs Imaginary GPU/); assert.match(r.out, /chrome: needs 120\.0\.6099\.109.*"env setup" can fix it/);
  if (process.platform === 'win32') { r = await film(d, 'env', 'setup'); assert.equal(r.code, 3); assert.match(r.out, /To download[^]*chrome 120\.0\.6099\.109, \d+ MB, from https:\/\/storage\.googleapis\.com/); assert.ok(!fs.existsSync(path.join(ROOT, 'tools', 'chrome-120.0.6099.109'))) }
});

test('made twice from nothing, it is the same film', async () => {
  const d = path.join(ROOT, 'clone'); git(ROOT, 'clone', '-q', '.', d); const f = path.join(d, 'films', 'demo'); let r = await film(f, 'build'); assert.equal(r.code, 0, r.out); r = await film(f, 'verify'); assert.equal(r.code, 0, r.out);
});

test('verify finds a changed letter, a moved label and a missing frame', async () => {
  const change = async (name, fn, want, skipped) => { const d = copy(); fn(d); let r = await film(d, 'build'); assert.equal(r.code, 0, name + r.out); if (skipped) assert.match(r.out, skipped, name); r = await film(d, 'verify'); assert.equal(r.code, 1, name + '\n' + r.out); assert.match(r.out, want, name) };
  await change('subtitle letter', d => fs.writeFileSync(path.join(d, 'subs.ass'), ASS('line ona')), /\d\.\d\ds: picture differs/, /same {2}picture\nmake {2}subtitles/);
  await Promise.all([change('title letter', d => edit(d, 'film.json', p => { p.clips[0].params.text = 'Hallo' }), /1\.00s: picture differs/), change('label', d => edit(d, 'film.json', p => { p.clips[1].params.points[0].to[0] = .74 }), /differs/), change('frame', d => edit(d, 'film.json', p => { p.clips[1].duration = 1.5 - 1 / 30 }), /frames is 89, expected 90/)]);
});
