#!/usr/bin/env node
// Keep one film in one folder that Git can hold, and make the same film again from it. Needs Node 22+ and ffmpeg. No npm packages.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process'; import { createHash } from 'node:crypto'; import { fileURLToPath } from 'node:url'; import { Readable } from 'node:stream'; import { pipeline } from 'node:stream/promises';

const USAGE = `film.mjs init NAME                make an empty film folder in ./films/NAME
film.mjs add FILE --source TEXT --license TEXT [--name NAME] [--from S] [--to S]
                                  copy a file into assets/ and note where it came from; video is cut and made 1080p
film.mjs check                    can this folder go on GitHub, and is anything missing?
film.mjs env record               write environment.json from the tools in use now
film.mjs env check                compare this computer with environment.json (exit code 3 = different)
film.mjs env setup [--yes]        list what must be downloaded; --yes downloads it
film.mjs build [--continue]       make the film. Stops with exit code 3 when the environment differs, unless --continue
film.mjs expect                   save the finished film's pictures as the ones to compare with
film.mjs verify [--video FILE]    compare the finished film with those pictures
Every command except init works on the current folder, or on --dir FOLDER.`;
const WIN = process.platform === 'win32', HERE = path.dirname(fileURLToPath(import.meta.url)), PLATFORM = `${process.platform}-${process.arch}`;
const TOOLS = process.env.VIDEOBUILD_TOOLS || path.join(os.homedir(), '.cache', 'videobuild');
const MB = 1e6, FILE_LIMIT = 50 * MB, TOTAL_NOTICE = 300 * MB, DIFFERENT = 3;
const VIDEO = /\.(mp4|mov|webm|mkv|avi|m4v)$/i, MEDIA = /\.(png|jpe?g|webp|gif|svg|bmp|mp4|mov|webm|mkv|avi|m4v|wav|mp3|m4a|3d\.json)$/i;

const argv = process.argv.slice(2), opt = {}, pos = [], FLAGS = ['yes', 'continue'];
while (argv.length) { const a = argv.shift(); if (a.startsWith('--')) { const k = a.slice(2); opt[k] = FLAGS.includes(k) ? true : argv.shift() ?? '' } else pos.push(a) }
const DIR = path.resolve(opt.dir || '.'), at = (...p) => path.join(DIR, ...p);

const die = (m, code = 1) => { console.error('ERROR: ' + m); process.exit(code) };
const slash = p => p.split(path.sep).join('/');
const readJson = f => { try { return JSON.parse(fs.readFileSync(at(f), 'utf8').replace(/^\uFEFF/, '')) } catch (e) { die(`${f}: ${e.code === 'ENOENT' ? 'not found in ' + DIR : e.message}`) } };
const writeJson = (f, v) => { fs.mkdirSync(path.dirname(at(f)), { recursive: true }); fs.writeFileSync(at(f), JSON.stringify(v, null, 2) + '\n') };
const run = (bin, args, o = {}) => spawnSync(bin, args, { encoding: 'utf8', windowsHide: true, maxBuffer: 1 << 28, ...o });
const need = (bin, args, what, o) => { const r = run(bin, args, o); if (r.status !== 0) die(`${what} failed\n${String(r.stderr || r.error?.message || '').split('\n').slice(-12).join('\n')}`); return r.stdout };

// Git may change line ends of text files, so they do not count.
function sha(file) {
  let b = fs.readFileSync(file);
  if (!b.subarray(0, 8000).includes(0)) b = Buffer.from(b.toString('latin1').replaceAll('\r\n', '\n'), 'latin1');
  return createHash('sha256').update(b).digest('hex');
}
function walk(dir, base = dir) { return fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(dir, e.name), base) : [slash(path.relative(base, path.join(dir, e.name)))]).sort() : [] }
const shaTree = dir => { const h = createHash('sha256'); for (const f of walk(dir)) if (/^(engine|scripts)\//.test(f)) h.update(f + '\0' + sha(path.join(dir, f)) + '\n'); return h.digest('hex') };
const glob = p => new RegExp('^' + p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*') + '$');

// ---------- tools ----------
const which = n => { const r = run(WIN ? 'where' : 'which', [n]); return r.status === 0 ? r.stdout.split(/\r?\n/)[0].trim() : null };
const programs = ['ProgramFiles', 'ProgramFiles(x86)', 'LOCALAPPDATA'].map(k => process.env[k]).filter(Boolean);
const exe = n => WIN ? n + '.exe' : n;
const TOOL = {
  chrome: {
    find: () => [process.env.CHROME, ...programs.map(p => `${p}/Google/Chrome/Application/chrome.exe`), which('google-chrome'), which('chromium'), which('chrome'), '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'],
    version: f => (WIN ? run('powershell', ['-NoProfile', '-Command', `(Get-Item -LiteralPath '${f.replaceAll("'", "''")}').VersionInfo.ProductVersion`]).stdout : run(f, ['--version']).stdout)?.match(/\d+(\.\d+){3}/)?.[0],
    url: v => { const p = { 'win32-x64': 'win64', 'linux-x64': 'linux64', 'darwin-arm64': 'mac-arm64', 'darwin-x64': 'mac-x64' }[PLATFORM]; return p && `https://storage.googleapis.com/chrome-for-testing-public/${v}/${p}/chrome-${p}.zip` },
    file: /(^|\/)(chrome\.exe|chrome|Google Chrome for Testing)$/,
  },
  blender: {
    find: () => [process.env.BLENDER, ...programs.flatMap(p => { const d = p + '/Blender Foundation'; return fs.existsSync(d) ? fs.readdirSync(d).sort().reverse().map(x => `${d}/${x}/blender.exe`) : [] }), which('blender'), '/Applications/Blender.app/Contents/MacOS/Blender'],
    version: f => run(f, ['--version']).stdout?.match(/Blender (\d+(\.\d+)+)/)?.[1],
    url: v => { const p = { 'win32-x64': 'windows-x64.zip', 'linux-x64': 'linux-x64.tar.xz' }[PLATFORM]; return p && `https://download.blender.org/release/Blender${v.split('.').slice(0, 2).join('.')}/blender-${v}-${p}` },
    file: /(^|\/)blender(\.exe)?$/,
  },
  ffmpeg: {
    find: () => [which('ffmpeg')],
    version: f => run(f, ['-version']).stdout?.match(/^ffmpeg version (\S+)/)?.[1],
    url: v => PLATFORM === 'win32-x64' && /^[\d.]+-full_build-www\.gyan\.dev$/.test(v) && `https://github.com/GyanD/codexffmpeg/releases/download/${v.split('-')[0]}/ffmpeg-${v.split('-')[0]}-full_build.zip`,
    file: /(^|\/)bin\/ffmpeg(\.exe)?$/,
  },
};
const toolDir = (name, version) => path.join(TOOLS, `${name}-${version}`);
// The downloaded copy of the wanted version, else an installed one with that version, else any installed one.
function findTool(name, wanted) {
  const t = TOOL[name], got = wanted && walk(toolDir(name, wanted)).find(f => t.file.test(f)), all = [got && path.join(toolDir(name, wanted), got), ...t.find()].filter(f => f && fs.existsSync(f));
  let first = null;
  for (const f of new Set(all)) { const version = t.version(f); if (!version) continue; first ??= { file: f, version }; if (!wanted || version === wanted) return { file: f, version } }
  return first;
}
const installedKit = path.join(HERE, '..', '..', 'motionkit');
const kitDir = commit => path.join(TOOLS, `motionkit-${commit.slice(0, 12)}`, 'skills', 'motionkit');
function findKit(want) { const all = [installedKit, want?.commit && kitDir(want.commit)].filter(d => d && fs.existsSync(path.join(d, 'scripts', 'motion.mjs'))).map(dir => ({ dir, hash: shaTree(dir) })); return all.find(k => k.hash === want?.hash) || all[0] }
function fontFile(name) {
  const dirs = WIN ? [path.join(process.env.WINDIR || 'C:/Windows', 'Fonts'), path.join(process.env.LOCALAPPDATA || '', 'Microsoft/Windows/Fonts')] : [path.join(os.homedir(), '.fonts'), path.join(os.homedir(), '.local/share/fonts'), path.join(os.homedir(), 'Library/Fonts'), '/Library/Fonts'];
  const f = dirs.map(d => path.join(d, name)).find(f => fs.existsSync(f)); if (f || WIN) return f;
  return (run('fc-list', [':', 'file']).stdout || '').split('\n').map(l => l.replace(/:\s*$/, '').trim()).find(l => path.basename(l) === name);
}
const gpu = () => { const r = run('nvidia-smi', ['--query-gpu=name,driver_version', '--format=csv,noheader']); const [name, driver] = r.status === 0 ? r.stdout.split('\n')[0].split(',').map(x => x.trim()) : []; return { name: name || 'none', driver: driver || '' } };

// ---------- build.json ----------
function loadBuild() {
  const b = readJson('build.json'); if (!Array.isArray(b.steps) || !b.steps.length) die('build.json: needs "steps"'); if (!b.output) die('build.json: needs "output"');
  const made = [], ids = new Set();
  for (const s of b.steps) {
    if (!s.id || ids.has(s.id) || !Array.isArray(s.run) || !s.out?.length) die(`build.json: step "${s.id}" needs its own id, "run" and "out"`); ids.add(s.id); s.in ??= [];
    for (const o of s.out) if (!/^(\.cache|out)\//.test(o) || o.includes('..')) die(`build.json: step "${s.id}" may only write to .cache/ or out/, not ${o}`);
    s.needs = s.in.flatMap(i => made.filter(m => m.out === i || glob(m.out).test(i) || glob(i).test(m.out)).map(m => m.id)); made.push(...s.out.map(out => ({ out, id: s.id })));
    s.files = s.in.filter(i => !/^(\.cache|out)\//.test(i)); for (const i of s.in) if (!s.files.includes(i) && !made.some(m => m.id !== s.id && (m.out === i || glob(m.out).test(i) || glob(i).test(m.out)))) die(`build.json: step "${s.id}" uses ${i}, but no earlier step makes it`);
  }
  b.uses = [...new Set(['ffmpeg', ...b.steps.flatMap(s => s.run.join(' ').match(/\{(\w+)\}/g) || []).map(x => x.slice(1, -1))])]; if (b.uses.includes('motion')) b.uses.push('chrome');
  const known = ['ffmpeg', 'ffprobe', 'chrome', 'blender', 'node', 'motion']; for (const u of b.uses) if (!known.includes(u)) die(`build.json: unknown tool {${u}}. Known: ${known.join(', ')}`);
  return b;
}
const expand = p => p.includes('*') ? walk(at(path.posix.dirname(p))).map(f => path.posix.join(path.posix.dirname(p), f)).filter(f => glob(p).test(f)) : fs.existsSync(at(p)) ? [p] : [];

// ---------- environment ----------
const toolsUsed = b => Object.keys(TOOL).filter(n => b.uses.includes(n));
function record() {
  const b = loadBuild(), old = fs.existsSync(at('environment.json')) ? readJson('environment.json') : {}, env = { recorded: new Date().toISOString().slice(0, 10), tools: {}, fonts: [], system: { platform: PLATFORM, os: `${os.type()} ${os.release()}` } };
  for (const n of toolsUsed(b)) { const t = findTool(n, opt[n] || old.tools?.[n]?.version); if (!t) die(`${n} not found`); if (opt[n] && t.version !== opt[n]) die(`${n} ${opt[n]} is not on this computer (found ${t.version})`); const url = TOOL[n].url(t.version) || null; env.tools[n] = { version: t.version, ...(url && { download: { [PLATFORM]: { url, ...(old.tools?.[n]?.download?.[PLATFORM]?.url === url && old.tools[n].download[PLATFORM]) } } }) } }
  env.tools.node = { version: process.versions.node };
  if (b.uses.includes('motion')) {
    const k = findKit(old.motionkit); if (!k) die('motionkit not found next to videobuild');
    const repo = run('git', ['-C', k.dir, 'rev-parse', '--show-toplevel']), sync = path.join(os.homedir(), '.claude', 'skillsync', 'repo'), src = [k.dir, path.join(sync, 'skills', 'motionkit')].find(d => fs.existsSync(d) && shaTree(d) === k.hash && run('git', ['-C', d, 'rev-parse', 'HEAD']).status === 0 && !run('git', ['-C', d, 'status', '--porcelain', '--', '.']).stdout.trim());
    const commit = old.motionkit?.hash === k.hash ? old.motionkit.commit : src && run('git', ['-C', src, 'log', '-1', '--format=%H', '--', '.']).stdout.trim();
    if (!commit) die('cannot tell which commit motionkit is: commit its changes first' + (repo.status ? ', or run skillsync' : ''));
    env.motionkit = { repo: old.motionkit?.repo || 'https://github.com/hyouka0904/skills.git', commit, hash: k.hash };
  }
  for (const name of b.fonts || []) { const f = fontFile(name); if (!f) die(`font ${name} is not installed`); env.fonts.push({ file: name, sha256: sha(f) }) }
  if (b.uses.includes('blender')) env.system.gpu = gpu();
  writeJson('environment.json', env); console.log('OK environment.json\n' + describe(env));
}
const describe = e => [...Object.entries(e.tools).map(([n, t]) => `  ${n} ${t.version}`), e.motionkit && `  motionkit ${e.motionkit.commit.slice(0, 12)}`, ...e.fonts.map(f => `  font ${f.file}`), `  ${e.system.platform}${e.system.gpu ? ', ' + e.system.gpu.name : ''}`].filter(Boolean).join('\n');

// Returns what is different, plus the tools to run.
function compare() {
  const env = readJson('environment.json'), b = loadBuild(), diffs = [], notes = [], use = { node: process.execPath };
  const add = (what, want, got, effect, fix) => diffs.push({ what, want, got: got || 'not found', effect, fix });
  for (const n of toolsUsed(b)) {
    const want = env.tools?.[n]?.version, t = findTool(n, want); if (!want) { add(n, 'nothing recorded', t?.version, 'cannot tell whether the film will be the same', 'env record'); }
    else if (t?.version !== want) add(n, want, t?.version, { chrome: 'letters and lines may be drawn slightly differently', blender: 'the 3D pictures may look different', ffmpeg: 'colours or compression may differ slightly' }[n], env.tools[n].download?.[PLATFORM] || TOOL[n].url(want) ? 'env setup' : null);
    use[n] = t?.file;
  }
  const major = v => String(v || '').split('.')[0]; if (major(env.tools?.node?.version) !== major(process.versions.node)) add('node', env.tools?.node?.version || 'nothing recorded', process.versions.node, 'usually none', null);
  if (b.uses.includes('motion')) { const k = findKit(env.motionkit); if (k?.hash !== env.motionkit?.hash) add('motionkit', env.motionkit?.commit?.slice(0, 12) || 'nothing recorded', k && 'another version', 'animations may move or look different', env.motionkit?.commit ? 'env setup' : null); use.motion = k && path.join(k.dir, 'scripts', 'motion.mjs') }
  for (const name of b.fonts || []) if (!env.fonts?.some(f => f.file === name)) add('font ' + name, 'nothing recorded', fontFile(name) && 'one that was not compared', 'cannot tell whether the letters will be the same', 'env record');
  for (const f of env.fonts || []) { const file = fontFile(f.file); if (!file) add('font ' + f.file, 'installed', '', 'another font is used, so letters change shape and width', null); else if (sha(file) !== f.sha256) add('font ' + f.file, 'the recorded version', 'another version', 'letters may change slightly', null) }
  const s = env.system || {}; if (s.platform !== PLATFORM) add('system', s.platform, PLATFORM, 'text and 3D pictures may differ slightly', null);
  if (b.uses.includes('blender') && s.gpu) { const g = gpu(); if (g.name !== s.gpu.name) add('graphics card', s.gpu.name, g.name === 'none' ? '' : g.name, g.name === 'none' ? '3D is made on the processor: much slower, with slightly different grain' : '3D pictures may have slightly different grain', null); else if (g.driver !== s.gpu.driver) notes.push(`graphics driver is ${g.driver}, was ${s.gpu.driver}`) }
  if (use.ffmpeg) use.ffprobe = path.join(path.dirname(use.ffmpeg), exe('ffprobe'));
  return { env, b, diffs, notes, use };
}
const show = d => d.map(x => `  - ${x.what}: needs ${x.want}, this computer has ${x.got}. Effect: ${x.effect}. ${x.fix ? `"${x.fix}" can fix it.` : 'Cannot be fixed automatically.'}`).join('\n');

async function setup() {
  const { env, diffs } = compare(), jobs = [], left = diffs.filter(d => d.fix !== 'env setup');
  for (const d of diffs) if (d.fix === 'env setup') {
    if (d.what === 'motionkit') { jobs.push({ what: `motionkit ${env.motionkit.commit.slice(0, 12)}`, from: env.motionkit.repo, size: 'small', go: () => getKit(env.motionkit) }); continue }
    const rec = env.tools[d.what].download?.[PLATFORM] || { url: TOOL[d.what].url(d.want) }; let bytes = rec.bytes;
    try { const r = await fetch(rec.url, { method: 'HEAD' }); if (!r.ok) throw Error('HTTP ' + r.status); bytes = +r.headers.get('content-length') || bytes } catch (e) { left.push({ ...d, got: `${d.got}; its download is gone (${e.message})`, fix: null }); continue }
    jobs.push({ what: `${d.what} ${d.want}`, from: rec.url, size: bytes ? (bytes / MB).toFixed(0) + ' MB' : 'unknown size', go: () => getTool(d.what, d.want, rec, env) });
  }
  if (jobs.length) console.log(`${opt.yes ? 'Downloading' : 'To download'} into ${TOOLS} (nothing is installed):\n` + jobs.map(j => `  - ${j.what}, ${j.size}, from ${j.from}`).join('\n'));
  if (jobs.length && !opt.yes) { if (left.length) console.log('Will stay different:\n' + show(left)); console.log('Ask the user, then run "env setup --yes".'); process.exit(DIFFERENT) }
  for (const j of jobs) { await j.go(); console.log('OK ' + j.what) }
  finish(compare());
}
function finish({ diffs, notes }) { for (const n of notes) console.log('Note: ' + n); if (!diffs.length) return console.log('OK the environment matches'); console.log('ENVIRONMENT DIFFERS\n' + show(diffs)); process.exit(DIFFERENT) }
function getKit(k) {
  const dir = path.join(TOOLS, `motionkit-${k.commit.slice(0, 12)}`), part = dir + '.part'; if (!/^[0-9a-f]{40}$/.test(k.commit)) die('environment.json: bad motionkit commit');
  fs.rmSync(part, { recursive: true, force: true }); fs.mkdirSync(part, { recursive: true });
  need('git', ['init', '-q', part], 'git'); need('git', ['-C', part, 'fetch', '-q', '--depth', '1', '--', k.repo, k.commit], 'getting motionkit'); need('git', ['-C', part, 'checkout', '-q', 'FETCH_HEAD', '--', 'skills/motionkit'], 'getting motionkit');
  if (shaTree(path.join(part, 'skills', 'motionkit')) !== k.hash) die('motionkit was downloaded but its files are not the recorded ones'); fs.rmSync(dir, { recursive: true, force: true }); fs.renameSync(part, dir);
}
async function getTool(name, version, rec, env) {
  const dir = toolDir(name, version), part = dir + '.part', zip = path.join(part, path.basename(new URL(rec.url).pathname)); fs.rmSync(part, { recursive: true, force: true }); fs.mkdirSync(path.join(part, 'x'), { recursive: true });
  const r = await fetch(rec.url); if (!r.ok) die(`${rec.url}: HTTP ${r.status}`); await pipeline(Readable.fromWeb(r.body), fs.createWriteStream(zip));
  const h = createHash('sha256'); await pipeline(fs.createReadStream(zip), h); const got = h.digest('hex'); if (rec.sha256 && rec.sha256 !== got) die(`${name}: the downloaded file is not the recorded one (sha256 differs)`);
  // Windows' own tar opens zip files; the tar of Git Bash does not
  const [bin, args] = WIN ? [path.join(process.env.SystemRoot || 'C:/Windows', 'System32', 'tar.exe'), ['-xf', zip, '-C', path.join(part, 'x')]] : /\.zip$/.test(zip) ? ['unzip', ['-q', zip, '-d', path.join(part, 'x')]] : ['tar', ['-xf', zip, '-C', path.join(part, 'x')]];
  need(bin, args, 'unpacking ' + name);
  // Chrome's sandbox must be able to read its own folder, or every page hangs. Read access for sandboxed programs, this folder only
  if (WIN && name === 'chrome') need('icacls', [path.join(part, 'x'), '/grant', '*S-1-15-2-1:(OI)(CI)(RX)', '*S-1-15-2-2:(OI)(CI)(RX)', '/T', '/Q'], 'letting the Chrome sandbox read its folder');
  fs.rmSync(dir, { recursive: true, force: true }); fs.renameSync(path.join(part, 'x'), dir); const bytes = fs.statSync(zip).size; fs.rmSync(part, { recursive: true, force: true });
  if (!rec.sha256) { (env.tools[name].download ??= {})[PLATFORM] = { url: rec.url, bytes, sha256: got }; writeJson('environment.json', env) }
}

// ---------- making the film ----------
function beQuiet() {
  const n = 4, all = os.cpus().length; try { os.setPriority(0, os.constants.priority.PRIORITY_BELOW_NORMAL) } catch {}
  if (WIN && n < all && all < 63) run('powershell', ['-NoProfile', '-Command', `(Get-Process -Id ${process.pid}).ProcessorAffinity=${((1n << BigInt(n)) - 1n) << BigInt(all - n)}`]);
}
function build() {
  const { b, diffs, notes, use, env } = compare(); for (const n of notes) console.log('Note: ' + n);
  if (diffs.length) { console.log('ENVIRONMENT DIFFERS: the film may not be the same.\n' + show(diffs)); if (!opt.continue) { console.log('Try "env setup" first. To go on anyway, ask the user, then add --continue.'); process.exit(DIFFERENT) } }
  for (const u of b.uses) if (!use[u]) die(`${u} is not on this computer, so the film cannot be made at all`);
  beQuiet(); const PATHKEY = Object.keys(process.env).find(k => k.toUpperCase() === 'PATH') || 'PATH', childEnv = { ...process.env, [PATHKEY]: path.dirname(use.ffmpeg) + path.delimiter + process.env[PATHKEY], ...(use.chrome && { CHROME: use.chrome }), ...(use.blender && { BLENDER: use.blender }) };
  const stateFile = '.cache/state.json', state = fs.existsSync(at(stateFile)) ? readJson(stateFile) : {}, keys = {}, report = { environmentDiffers: diffs, steps: [] }, ident = JSON.stringify([env.motionkit, use, Object.fromEntries(toolsUsed(b).map(n => [n, findTool(n, env.tools?.[n]?.version)?.version]))]);
  for (const s of b.steps) {
    const files = s.files.flatMap(p => { const f = expand(p); if (!f.length) die(`step "${s.id}" needs ${p}, which is missing`); return f });
    const key = keys[s.id] = createHash('sha256').update(JSON.stringify([s.run, ident, files.map(f => [f, sha(at(f))]), s.needs.map(n => keys[n])])).digest('hex'), have = () => s.out.every(o => expand(o).length);
    if (state[s.id]?.key === key && state[s.id].done && have()) { console.log(`same  ${s.id}`); report.steps.push({ id: s.id, seconds: 0 }); continue }
    // A step that was cut off may go on with what it already made
    if (state[s.id]?.key !== key) for (const o of s.out) for (const f of expand(o)) fs.rmSync(at(f), { force: true });
    for (const o of s.out) fs.mkdirSync(path.dirname(at(o)), { recursive: true }); state[s.id] = { key, done: false }; writeJson(stateFile, state);
    const cmd = s.run.map(a => a.replace(/\{(\w+)\}/g, (_, n) => use[n])); if (s.run[0] === '{motion}') cmd.unshift(use.node);
    console.log(`make  ${s.id}`); const t = Date.now(), log = at('.cache', 'log', s.id + '.txt'); fs.mkdirSync(path.dirname(log), { recursive: true }); const fd = fs.openSync(log, 'w');
    const r = spawnSync(cmd[0], cmd.slice(1), { cwd: DIR, env: childEnv, stdio: ['ignore', fd, fd], windowsHide: true }); fs.closeSync(fd);
    if (r.status !== 0 || !have()) die(`step "${s.id}" failed. ${r.error?.message || ''}\n${fs.readFileSync(log, 'utf8').split('\n').slice(-15).join('\n')}`);
    const seconds = Math.round((Date.now() - t) / 1000); state[s.id].done = true; writeJson(stateFile, state); report.steps.push({ id: s.id, seconds }); console.log(`      ${seconds}s`);
  }
  if (!fs.existsSync(at(b.output))) die(`no step made ${b.output}`); report.output = b.output; writeJson('out/report.json', report);
  console.log(`OK ${at(b.output)}` + (diffs.length ? '\nMade in a DIFFERENT environment: say so, and run "verify".' : ''));
}

// ---------- comparing ----------
const SW = 960, SH = 540, TW = 64, TH = 36, EVERY = 5, BLOCK = 12;
const probe = f => { const j = JSON.parse(need(probeBin(), ['-v', 'error', '-select_streams', 'v:0', '-count_packets', '-show_entries', 'stream=width,height,r_frame_rate,nb_read_packets', '-of', 'json', f], 'reading ' + f)).streams[0], [a, b] = j.r_frame_rate.split('/').map(Number); return { width: j.width, height: j.height, fps: +(a / b).toFixed(3), frames: +j.nb_read_packets } };
let ff; const ffBin = () => (ff ??= findTool('ffmpeg', fs.existsSync(at('environment.json')) && readJson('environment.json').tools?.ffmpeg?.version)?.file) || die('ffmpeg not found'), probeBin = () => path.join(path.dirname(ffBin()), exe('ffprobe'));
// One picture every 2 seconds, and a tiny grey copy of every 5th frame for what happens in between
function pictures(video, dir, info) {
  fs.mkdirSync(dir, { recursive: true }); const step = Math.round(info.fps * 2), first = Math.min(Math.round(info.fps), info.frames >> 1);
  need(ffBin(), ['-v', 'error', '-y', '-threads', '4', '-i', video, '-filter_complex', `[0:v]split[a][b];[a]select='not(mod(n-${first}\\,${step}))*gte(n\\,${first})',scale=${SW}:${SH}:flags=area,format=yuvj444p[p];[b]select='not(mod(n\\,${EVERY}))',scale=${TW}:${TH}:flags=area,format=gray[g]`, '-map', '[p]', '-fps_mode', 'passthrough', '-q:v', '3', path.join(dir, '%03d.jpg'), '-map', '[g]', '-fps_mode', 'passthrough', '-f', 'rawvideo', path.join(dir, 'small.raw')], 'reading the video');
  return { step, first, shots: fs.readdirSync(dir).filter(f => /^\d+\.jpg$/.test(f)).sort() };
}
const pixels = f => run(ffBin(), ['-v', 'error', '-i', f, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { encoding: 'buffer' }).stdout;
// The largest average change inside any one small square: a changed letter counts, spread-out grain does not
function worst(a, b, w, h, ch, z) {
  if (a.length !== b.length) return { d: 255, x: 0, y: 0 }; const cols = Math.ceil(w / z), rows = Math.ceil(h / z), sum = new Float64Array(cols * rows), n = new Float64Array(cols * rows);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = (y / z | 0) * cols + (x / z | 0); for (let q = 0; q < ch; q++, i++) { sum[k] += Math.abs(a[i] - b[i]); n[k]++ } }
  let m = 0, at = 0; for (let k = 0; k < sum.length; k++) if (sum[k] / n[k] > m) { m = sum[k] / n[k]; at = k } return { d: m, x: at % cols * z / w, y: (at / cols | 0) * z / h };
}
function expect() {
  const video = opt.video ? path.resolve(opt.video) : at(loadBuild().output); if (!fs.existsSync(video)) die(`${video} not found: run build first`);
  const info = probe(video), dir = at('expected'), limits = fs.existsSync(at('expected/expected.json')) ? readJson('expected/expected.json').limits : { picture: 14, between: 8 }; for (const f of walk(dir)) if (/^(\d+\.jpg|small\.raw|small\.gz)$/.test(f)) fs.rmSync(path.join(dir, f));
  const p = pictures(video, dir, info); fs.writeFileSync(path.join(dir, 'small.gz'), zlib.gzipSync(fs.readFileSync(path.join(dir, 'small.raw')), { level: 9 })); fs.rmSync(path.join(dir, 'small.raw'));
  writeJson('expected/expected.json', { ...info, first: p.first, step: p.step, pictures: p.shots.length, limits }); console.log(`OK expected/: ${p.shots.length} pictures, ${(walk(dir).reduce((s, f) => s + fs.statSync(path.join(dir, f)).size, 0) / MB).toFixed(1)} MB`);
}
function verify() {
  const e = readJson('expected/expected.json'), video = opt.video ? path.resolve(opt.video) : at(loadBuild().output); if (!fs.existsSync(video)) die(`${video} not found: run build first`);
  const info = probe(video), bad = [], sec = f => (f / e.fps).toFixed(2) + 's'; for (const k of ['width', 'height', 'fps', 'frames']) if (info[k] !== e[k]) bad.push(`${k} is ${info[k]}, expected ${e[k]}`);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'film-')); let top = { d: 0 }, topS = { d: 0 };
  try {
    const p = pictures(video, tmp, info); if (p.shots.length !== e.pictures) bad.push(`${p.shots.length} pictures, expected ${e.pictures}`);
    for (let i = 0; i < Math.min(p.shots.length, e.pictures); i++) { const f = p.shots[i], w = worst(pixels(at('expected', f)), pixels(path.join(tmp, f)), SW, SH, 3, BLOCK), n = e.first + i * e.step; if (w.d > top.d) top = { ...w, n }; if (w.d > e.limits.picture) bad.push(`${sec(n)}: picture differs by ${w.d.toFixed(1)} (limit ${e.limits.picture}) near ${Math.round(w.x * 100)}% across, ${Math.round(w.y * 100)}% down`) }
    const a = zlib.gunzipSync(fs.readFileSync(at('expected/small.gz'))), c = fs.readFileSync(path.join(tmp, 'small.raw')), z = TW * TH; let from = null, last = 0, peak = 0; const close = () => { if (from != null) bad.push(`${sec(from)}-${sec(last)}: moving part differs by up to ${peak.toFixed(1)} (limit ${e.limits.between})`); from = null; peak = 0 };
    for (let i = 0; i < Math.min(a.length, c.length) / z; i++) { const w = worst(a.subarray(i * z, (i + 1) * z), c.subarray(i * z, (i + 1) * z), TW, TH, 1, 1), n = i * EVERY; if (w.d > topS.d) topS = { ...w, n }; if (w.d > e.limits.between) { from ??= n; last = n; peak = Math.max(peak, w.d) } else close() } close();
  } finally { fs.rmSync(tmp, { recursive: true, force: true }) }
  console.log(`Largest difference: pictures ${top.d.toFixed(1)}${top.n != null ? ' at ' + sec(top.n) : ''} (limit ${e.limits.picture}), in between ${topS.d.toFixed(1)}${topS.n != null ? ' at ' + sec(topS.n) : ''} (limit ${e.limits.between})`);
  if (bad.length) die('NOT THE SAME FILM\n  ' + bad.slice(0, 40).join('\n  ')); console.log(`OK same film: ${e.frames} frames, ${e.width}x${e.height}, ${sec(e.frames)}`);
}

// ---------- folder ----------
function init() {
  const name = pos[1]; if (!/^[a-z0-9][a-z0-9_-]*$/.test(name || '')) die('give a short English name: small letters, numbers, - and _'); const dir = path.resolve(opt.dir || '.', 'films', name); if (fs.existsSync(dir)) die(`${dir} already exists`);
  const put = (f, s) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), s) }, js = v => JSON.stringify(v, null, 2) + '\n';
  put('.gitignore', '/.cache/\n/out/\n!/assets/**\n'); put('.gitattributes', 'assets/** -text\nexpected/** -text\n'); put('script.md', `# ${name}\n`); put('sources.md', '# Sources\n'); put('assets.json', '{}\n'); fs.mkdirSync(path.join(dir, 'assets'));
  put('film.json', js({ style: 'dark', clips: [] })); put('build.json', js({ output: 'out/film.mp4', fonts: [], steps: [{ id: 'film', run: ['{motion}', 'render', 'film.json', '-o', 'out/film.mp4'], in: ['film.json'], out: ['out/film.mp4'] }] })); console.log('OK ' + dir);
}
function add() {
  const src = pos[1]; if (!src || !fs.existsSync(src)) die('give a file that exists'); if (!opt.source?.trim() || !opt.license?.trim()) die('--source and --license are required: where is it from, and why may it be used?');
  const video = VIDEO.test(src), name = opt.name || path.basename(src).replace(/\s+/g, '_').replace(VIDEO, '.mp4'), out = at('assets', name); if (path.basename(name) !== name) die('--name must be a plain file name'); if (fs.existsSync(out)) die(`assets/${name} already exists`);
  fs.mkdirSync(at('assets'), { recursive: true }); const note = { source: opt.source, license: opt.license };
  if (video) {
    if (!/\.mp4$/i.test(name)) die('a video asset must be named .mp4'); const from = +(opt.from || 0), to = opt.to ? +opt.to : null; if (!(from >= 0) || (to != null && !(to > from))) die('--from and --to are seconds, --to after --from');
    need(ffBin(), ['-v', 'error', '-y', '-ss', String(from), ...(to != null ? ['-t', String(to - from)] : []), '-i', src, '-vf', "scale='min(1920,iw)':'min(1080,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2,format=yuv420p", '-an', '-map_metadata', '-1', '-c:v', 'libx264', '-crf', '16', '-preset', 'slow', '-threads', '4', '-movflags', '+faststart', out], 'converting the video');
    note.changed = `cut ${from}s to ${to ?? 'the end'}${to != null ? 's' : ''}, at most 1080p, no sound`; note.original = { file: path.basename(src), sha256: sha(src) };
  } else fs.copyFileSync(src, out);
  const size = fs.statSync(out).size; if (size > FILE_LIMIT) { fs.rmSync(out); die(`${name} would be ${(size / MB).toFixed(0)} MB; the limit is ${FILE_LIMIT / MB} MB. ${video ? 'Use a shorter part (--from, --to).' : 'Make it smaller first.'}`) }
  const list = readJson('assets.json'); list[name] = { ...note, sha256: sha(out) }; writeJson('assets.json', list); console.log(`OK assets/${name}, ${(size / MB).toFixed(1)} MB`);
}
const SECRET = /-----BEGIN [A-Z ]*PRIVATE KEY-----|\bgh[pousr]_[A-Za-z0-9]{30,}|\bgithub_pat_\w{30,}|\bsk-[A-Za-z0-9_-]{24,}|\bAKIA[A-Z0-9]{16}\b|\bAIza[\w-]{35}\b|\b(password|passwd|api_?key|secret|access_?token)["']?\s*[:=]\s*["'][^"'\s]{8,}["']/i;
const LOCAL = /(?<![A-Za-z])[A-Za-z]:[\\/]+(Users|Program Files|Windows|Documents|Desktop|temp|tmp)\b|(?<![\w.])\/(Users|home)\/[\w.-]+\//i, BROWSER = /(^|\/)(Cookies|Login Data[^/]*|Web Data|Account Web Data[^/]*|Local State|History|Crashpad|leveldb|[^/]*\.pma)(\/|$)/i;
function check() {
  const bad = [], notes = [], b = loadBuild(), git = run('git', ['-C', DIR, 'ls-files', '-co', '--exclude-standard', '-z', '--', '.']); if (git.status !== 0) die('this folder is not in a Git repository');
  const files = [...new Set(git.stdout.split('\0').filter(Boolean))].filter(f => fs.existsSync(at(f))), set = new Set(files), committed = new Set(run('git', ['-C', DIR, 'ls-files', '-z', '--', '.']).stdout.split('\0')); let total = 0;
  for (const f of ['script.md', 'sources.md', 'film.json', 'build.json', 'environment.json', 'assets.json', 'expected/expected.json']) if (!set.has(f)) bad.push(`${f}: ${fs.existsSync(at(f)) ? 'Git ignores it' : 'missing'}`);
  for (const f of files) {
    const size = fs.statSync(at(f)).size; total += size; if (size > FILE_LIMIT) { bad.push(`${f}: ${(size / MB).toFixed(0)} MB, the limit is ${FILE_LIMIT / MB} MB`); continue }
    if (BROWSER.test(f)) bad.push(`${f}: looks like private browser data`); if (/^(out|\.cache)\//.test(f)) bad.push(`${f}: made by the build, must not be uploaded`);
    const buf = fs.readFileSync(at(f)); if (buf.subarray(0, 8000).includes(0)) continue; const s = buf.toString('utf8'), line = re => s.slice(0, re.exec(s)?.index).split('\n').length;
    if (SECRET.test(s)) bad.push(`${f}:${line(SECRET)}: looks like a password or key`); if (LOCAL.test(s)) bad.push(`${f}:${line(LOCAL)}: a path that only exists on one computer`);
  }
  const list = readJson('assets.json');
  for (const f of walk(at('assets'))) { const e = list[f]; if (!set.has('assets/' + f)) bad.push(`assets/${f}: Git ignores it`); if (!e) bad.push(`assets/${f}: not in assets.json (source and licence unknown)`); else { if (!e.source?.trim()) bad.push(`assets/${f}: no source`); if (!e.license?.trim()) bad.push(`assets/${f}: no licence`); if (e.sha256 !== sha(at('assets', f))) bad.push(`assets/${f}: changed since it was added`) } }
  for (const f in list) if (!fs.existsSync(at('assets', f))) bad.push(`assets/${f}: in assets.json but missing`);
  for (const s of b.steps) {
    for (const p of s.files) { const f = expand(p); if (!f.length) bad.push(`${p}: step "${s.id}" needs it, but it is missing`); for (const x of f) if (!set.has(x)) bad.push(`${x}: step "${s.id}" needs it, but Git ignores it`) }
    if (s.run[0] === '{motion}') for (const p of s.files.filter(p => /\.json$/i.test(p) && s.run.includes(p) && fs.existsSync(at(p)))) { const look = v => { if (typeof v === 'string') { if (MEDIA.test(v) && !v.includes('\n') && !/^(\w+:)?sample:/.test(v)) { const f = path.posix.join(path.posix.dirname(p), slash(v)); if (!s.in.some(i => i === f || glob(i).test(f))) bad.push(`${p}: uses ${v}, which is not in "in" of step "${s.id}"`) } } else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (!['note', 'say', 'text'].includes(k)) look(x) }; look(readJson(p)) }
  }
  if (total > TOTAL_NOTICE) notes.push(`the folder is ${(total / MB).toFixed(0)} MB; more than ${TOTAL_NOTICE / MB} MB makes the repository slow`); const fresh = files.filter(f => !committed.has(f)).length; if (fresh) notes.push(`${fresh} file(s) are not in Git yet`);
  for (const n of notes) console.log('Note: ' + n); if (bad.length) die('not ready for GitHub\n  ' + bad.join('\n  ')); console.log(`OK ready for GitHub: ${files.length} files, ${(total / MB).toFixed(1)} MB`);
}

const [cmd, sub] = pos, go = { init, add, check, build, expect, verify, env: { record, check: () => finish(compare()), setup }[sub] }[cmd];
if (!go) { console.log(USAGE); process.exit(cmd ? 1 : 0) } await go();
