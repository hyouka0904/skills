// Core: registry, drawing helpers, media, nesting. Every frame is a pure function of time.
// Coordinates are always 1920 x 1080; the renderer scales to the output size.
var MK = { W: 1920, H: 1080, motions: {}, order: [], styles: {}, missing: [], assets: null };
(() => {
  const { W, H } = MK, TAU = Math.PI * 2;
  const clamp = x => Math.max(0, Math.min(1, x)), mix = (a, b, p) => a + (b - a) * p;
  // Cubic bezier as a table, so thousands of moving pieces stay cheap
  const bez = (x1, y1, x2, y2) => { const L = new Float64Array(1025); let u = 0; for (let i = 0; i <= 1024; i++) { let lo = u, hi = 1; for (let k = 0; k < 24; k++) { const m = (lo + hi) / 2; 3 * (1 - m) ** 2 * m * x1 + 3 * (1 - m) * m * m * x2 + m ** 3 < i / 1024 ? lo = m : hi = m } u = lo; L[i] = 3 * (1 - u) ** 2 * u * y1 + 3 * (1 - u) * u * u * y2 + u ** 3 } L[1024] = 1; return x => { x = clamp(x) * 1024; const i = Math.min(1023, x | 0); return L[i] + (L[i + 1] - L[i]) * (x - i) } };
  // main: things arrive fast and settle slowly. cam: camera moves and pushes, slow - fast - long settle
  const EASE = {
    main: bez(.153, 0, .41, 1), cam: bez(.6, 0, .15, 1), soft: bez(.35, 0, .25, 1),
    line: x => x, in: x => x * x * x, out: x => 1 - (1 - x) ** 3, io: x => x < .5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2,
    pop: x => 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2,
  };
  const rnd = n => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5; return x - Math.floor(x) };
  Object.assign(MK, { clamp, mix, EASE, rnd });

  // m: {name, group, desc, params:{key:[default, meaning]}, dur:(p)=>seconds, draw:(e,p)=>void, transition?:{params used between clips}}
  MK.def = m => {
    m.params = { start: [m.start ?? .4, '幾秒後開始'], sec: [m.sec ?? .6, '每個動作幾秒'], ...(m.step != null ? { step: [m.step, '一個接一個的間隔秒數'] } : {}), ...(/MK\.when\(/.test(m.draw) ? { times: [[], '每一項各自出現的秒數，取代 start 和 step'] } : {}), ...m.params };
    MK.motions[m.name] = m; MK.order.push(m.name);
  };
  // Defaults double as the demo. Once a project brings its own content, demo words, marks and extras it did not set become blank
  const DEMO = new Set('sub word text title source credit stamp tag unit answer left label result back points marks mark labels axes range pick'.split(' ')), OPTION = new Set('start sec step times mode from dir side shape order link frame font color'.split(' '));
  MK.blank = (m, k) => { const d = m.params[k][0]; return m.blank && k in m.blank ? m.blank[k] : !DEMO.has(k) || typeof d === 'number' || typeof d === 'boolean' ? undefined : Array.isArray(d) ? k === 'axes' ? ['', ''] : [] : typeof d === 'string' ? '' : undefined };
  MK.params = (m, given = {}) => { const o = {}, own = Object.keys(given).some(k => m.params[k] && !OPTION.has(k) && typeof m.params[k][0] !== 'number' && typeof m.params[k][0] !== 'boolean'); for (const k in m.params) o[k] = given[k] ?? (own ? MK.blank(m, k) : undefined) ?? m.params[k][0]; const l = o.times; if (l?.length) { o.start = l[0]; if (l.length > 1) o.step = (l.at(-1) - l[0]) / (l.length - 1) } return o };
  // When item i begins. With times, start and step above follow them, so lengths and leftovers still add up
  MK.when = (p, i, lead = 0) => p.times?.[i] ?? (p.times?.length ? p.times.at(-1) + (i - p.times.length + 1) * p.step : p.start + lead + i * p.step);
  MK.style = s => {
    if (s && s.card && s.feel) return s;
    if (s && typeof s === 'object') return { ...MK.style(s.base), ...s };
    return MK.styles[s] || MK.styles.dark;
  };
  MK.nodeDur = n => n.duration ?? (n.motion ? +MK.motions[n.motion].dur(MK.params(MK.motions[n.motion], n.params)).toFixed(3) : n.source && n.source.n ? n.source.n / n.source.fps : 3);

  // Expand a film: {transition} items freeze the last frame of the clip before and the first frame of the clip after.
  MK.clips = proj => {
    const src = proj.clips || [proj], out = [];
    src.forEach((n, i) => {
      if (!n.transition) return out.push({ ...n, duration: MK.nodeDur(n) });
      const m = MK.motions[n.transition], prev = src[i - 1], next = src[i + 1], sec = n.sec ?? .8;
      const hold = (x, at) => x ? { ...x, at } : '#000000';
      out.push({ motion: n.transition, style: n.style, duration: sec,
        params: { ...(m.transition || {}), ...n.params, start: 0, sec, a: hold(prev, prev && MK.nodeDur(prev)), b: hold(next, 0) } });
    });
    let t = 0; out.forEach(n => { n.t0 = t; t += n.duration }); out.total = t;
    return out;
  };

  const hex = c => { const m = /^#(..)(..)(..)/.exec(c.length === 4 ? '#' + [...c.slice(1)].map(x => x + x).join('') : c); return m ? m.slice(1).map(x => parseInt(x, 16)) : [128, 128, 128] };
  MK.inkOn = c => { const [r, g, b] = hex(c); return r * .299 + g * .587 + b * .114 > 145 ? '#14181c' : '#ffffff' };

  // Built-in demo pictures. samples.js holds the images; the line drawing is drawn here
  const pics = {}; MK.ready = Promise.resolve();
  MK.loadSamples = () => typeof Image === 'undefined' ? null : MK.ready = Promise.all(Object.entries(MK.samples || {}).map(async ([k, [, , url]]) => { const im = new Image(); im.src = url; await im.decode(); pics[k] = im }));
  MK.parts = [
    { name: '外殼', en: 'Case', d: 'M440 250H1480V810H440ZM500 810V840H580V810M1340 810V840H1420V810' },
    { name: '爐腔', en: 'Cavity', d: 'M500 310H1130V430M1130 560V750H500V310' },
    { name: '轉盤', en: 'Turntable', d: 'M590 716H1040M790 716V750M840 716V750M620 704H1010V716H620Z' },
    { name: '食物', en: 'Food', d: 'M640 604H990L962 700H668ZM640 604C700 570 760 596 815 580S930 566 990 604' },
    { name: '波導', en: 'Waveguide', d: 'M1130 430H1180V370H1390V452M1130 560H1180V500H1250V452' },
    { name: '磁控管', en: 'Magnetron', d: 'M1290 452V424H1330V452M1262 452H1358V478H1262ZM1230 478H1390V486H1230ZM1230 506H1390V514H1230ZM1230 534H1390V542H1230ZM1230 562H1390V570H1230ZM1230 590H1390V598H1230ZM1230 618H1390V626H1230ZM1276 486V618M1344 486V618M1262 626H1358V650H1262Z' },
    { name: '變壓器', en: 'Transformer', d: 'M1240 690H1380V770H1240ZM1274 708H1346V752H1274Z' },
  ];
  function lineArt(c, only, col, lw) { c.strokeStyle = col; c.lineWidth = lw; c.lineJoin = 'round'; MK.parts.forEach((p, i) => only == null || only === i ? c.stroke(new Path2D(p.d)) : 0) }
  function scene(c, k) { // full-frame demo pictures 0 to 3, drawn in 1920 x 1080
    const [a, b, key, w] = [['#4a4a49', '#1d1d1d', 'oven', 1130], ['#2c2c2c', '#0d0d0d', 'cut', 1240], ['#3b332c', '#120f0d', 'tray', 1560], ['#8d8a83', '#5d5a55', 'page', 760]][((k % 4) + 4) % 4];
    const g = c.createRadialGradient(960, 470, 80, 960, 560, 1150); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.fillRect(0, 0, W, H);
    const im = pics[key]; if (!im) return; const h = w * im.height / im.width, y = key === 'page' ? 90 : (H - h) / 2;
    c.save(); if (key !== 'page') { c.save(); c.translate(960, y + h - 6); c.scale(1, .1); const q = c.createRadialGradient(0, 0, 0, 0, 0, w * .56); q.addColorStop(0, 'rgba(0,0,0,.75)'); q.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = q; c.fillRect(-w, -w, w * 2, w * 2); c.restore() } else { c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 50; c.shadowOffsetY = 20 } c.drawImage(im, 960 - w / 2, y, w, h); c.restore();
  }

  const tmp = () => { const o = document.createElement('canvas'); o.width = W; o.height = H; return o };
  const edgeCache = new Map();

  MK.env = (c, S, t, d, depth, exact) => { // exact: a page change must end on time
    const k = S.feel === 'heavy' && !exact ? 1.25 : 1, main = S.feel === 'soft' ? EASE.soft : EASE.main;
    const e = { c, S, t, d, W, H, clamp, mix, rnd, EASE, depth };
    e.P = (a, s, f) => { const x = clamp((t - a) / Math.max(.001, s * (f === EASE.line ? 1 : k))); return (f || main)(x) };
    e.io = (a, s) => e.P(a, s, EASE.cam);
    e.lin = (a, s) => e.P(a, s, EASE.line);
    e.at = (x, y, z, r, f) => { const [a, b] = Array.isArray(z) ? z : [z, z]; if (!a || !b) return; c.save(); c.translate(x, y); if (r) c.rotate(r); c.scale(a, b); f(); c.restore() };
    e.alpha = (a, f) => { if (a <= 0) return; c.save(); c.globalAlpha *= clamp(a); f(); c.restore() };
    e.clip = (x, y, w, h, f, r = 0) => { if (w <= 0 || h <= 0) return; c.save(); c.beginPath(); c.roundRect(x, y, w, h, r); c.clip(); f(); c.restore() };
    e.clipCircle = (x, y, r, f) => { if (r <= 0) return; c.save(); c.beginPath(); c.arc(x, y, r, 0, TAU); c.clip(); f(); c.restore() };
    e.rect = (x, y, w, h, col, a = 1, r = 0, lw = 0) => { if (w <= 0 || h <= 0) return; e.alpha(a, () => { c.beginPath(); c.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)); if (lw) { c.strokeStyle = col; c.lineWidth = lw; c.stroke() } else { c.fillStyle = col; c.fill() } }) };
    e.circle = (x, y, r, col, a = 1, lw = 0, p = 1) => { if (r <= 0 || p <= 0) return; e.alpha(a, () => { c.beginPath(); c.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + TAU * p); if (lw) { c.strokeStyle = col; c.lineWidth = lw; c.stroke() } else { c.fillStyle = col; c.fill() } }) };
    e.line = (pts, p, col, lw = 6, o = {}) => { // draws the first p of a polyline, returns its tip
      p = clamp(p); if (!p || pts.length < 2) return null;
      const seg = pts.slice(1).map((q, i) => Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1])); let left = seg.reduce((a, b) => a + b, 0) * p, tip = pts[0], ang = 0;
      c.save(); c.strokeStyle = col; c.lineWidth = lw; c.lineJoin = 'round'; c.lineCap = o.cap || 'butt'; if (o.dash) c.setLineDash(o.dash); c.beginPath(); c.moveTo(...pts[0]);
      for (let i = 0; i < seg.length && left > 0; i++) { const q = seg[i] ? Math.min(1, left / seg[i]) : 1, a = pts[i], b = pts[i + 1]; tip = [mix(a[0], b[0], q), mix(a[1], b[1], q)]; if (seg[i]) ang = Math.atan2(b[1] - a[1], b[0] - a[0]); c.lineTo(...tip); left -= seg[i] }
      c.stroke();
      if (o.arrow) { c.setLineDash([]); c.translate(...tip); c.rotate(ang); c.fillStyle = col; c.beginPath(); const z = lw * 3.2; c.moveTo(z * .7, 0); c.lineTo(-z * .6, -z * .6); c.lineTo(-z * .6, z * .6); c.fill() }
      c.restore(); return tip;
    };
    e.font = (z, w, o = {}) => { const f = o.font || 'text'; return `${o.italic ? 'italic ' : ''}${f === 'num' ? 'condensed ' : ''}${w || (f === 'serif' ? 900 : f === 'num' ? 700 : S.weight)} ${z}px ${f === 'num' ? S.num : f === 'serif' ? S.serif : S.font}` };
    e.measure = (s, z, w, o = {}) => { c.save(); c.letterSpacing = (o.sp || 0) * z + 'px'; c.font = e.font(z, w, o); const m = c.measureText(String(s)).width - (o.sp || 0) * z; c.restore(); return m };
    // text: shrinks to fit o.max; o.wrap = width to break lines at; o.font = text / serif / num; o.sp = letter spacing in ems
    e.text = (s, x, y, o = {}) => {
      s = String(s ?? ''); const a = clamp(o.alpha ?? 1); if (!s || !a) return 0;
      let z = o.size || 48, lines = s.split('\n');
      if (o.wrap) lines = lines.flatMap(l => { const r = []; let cur = ''; for (const w of l.match(/[\x21-\x7e]+\s?|[\s\S]/gu) || ['']) { if (cur && e.measure(cur + w, z, o.weight, o) > o.wrap) { r.push(cur); cur = w } else cur += w } r.push(cur); return r });
      if (o.max) { const m = Math.max(...lines.map(l => e.measure(l, z, o.weight, o))); if (m > o.max) z *= o.max / m }
      c.save(); c.globalAlpha *= a; c.letterSpacing = (o.sp || 0) * z + 'px'; if (o.sp && (o.align || 'center') === 'center') x += o.sp * z / 2; c.font = e.font(z, o.weight, o); c.textAlign = o.align || 'center'; c.textBaseline = 'middle';
      const lh = z * (o.lh || 1.35), y0 = y - (lines.length - 1) * lh / 2 * (o.top ? 0 : 1);
      lines.forEach((l, i) => { if (o.stroke) { c.strokeStyle = o.stroke; c.lineWidth = o.lw || 4; c.lineJoin = 'round'; c.strokeText(l, x, y0 + i * lh) } if (o.color !== 'none') { c.fillStyle = o.color || S.fg; c.fillText(l, x, y0 + i * lh) } });
      c.restore(); return lines.length * lh;
    };
    // fit: the size text ends up with when it must stay within max
    e.fit = (s, z, max, o = {}) => { const m = Math.max(...String(s).split('\n').map(l => e.measure(l, z, o.weight, o))); return max && m > max ? z * max / m : z };
    // slide: text comes out from behind an edge. from = the side it starts at
    e.slide = (s, x, y, p, o = {}) => {
      if (p <= 0 || s == null || s === '') return; const z = e.fit(s, o.size || 48, o.max, o), n = String(s).split('\n').length, w = Math.max(...String(s).split('\n').map(l => e.measure(l, z, o.weight, o))) + z * .24, h = z * (o.lh || 1.35) * n, al = o.align || 'center', x0 = al === 'left' ? x - z * .12 : al === 'right' ? x - w + z * .12 : x - w / 2, f = o.from || 'bottom', q = 1 - p;
      if (q <= 0) return e.text(s, x, y, { ...o, max: 0, size: z });
      e.clip(x0, y - h / 2, w, h, () => e.text(s, x + (f === 'left' ? -w : f === 'right' ? w : 0) * q, y + (f === 'top' ? -h : f === 'bottom' ? h : 0) * q, { ...o, max: 0, size: z }));
    };
    // tag: text in a filled box that slides out from the o.align side. o.r rounds it, 99 makes a capsule. Returns the box
    e.tag = (s, x, y, o = {}) => {
      const col = o.bg || S.accent, z = e.fit(s, o.size || 40, (o.max || 1e9) - (o.size || 40)), w = e.measure(s, z, o.weight, o) + z * 1.1, h = z * 1.62, p = o.p ?? 1, al = o.align || 'center', x0 = al === 'left' ? x : al === 'right' ? x - w : x - w / 2, r = Math.min(h / 2, o.r ?? S.round ?? 0), off = al === 'left' ? -w * (1 - p) : al === 'right' ? w * (1 - p) : 0;
      if (p > 0) e.clip(al === 'center' ? x0 + w * (1 - p) / 2 : x0, y - h / 2, al === 'center' ? w * p : w, h, () => { e.rect(x0 + off, y - h / 2, w, h, col, 1, r); e.text(s, x0 + off + w / 2, y + z * .03, { ...o, align: 'center', size: z, max: 0, color: o.color || MK.inkOn(col) }) });
      return { x: x0, y: y - h / 2, w, h };
    };
    // callout: dot, thin line, then the name slides out from the end of the line. t0 = second it starts
    e.callout = (t0, pts, text, o = {}) => {
      const a = e.P(t0, .3), l = e.io(t0 + .1, o.sec || .6), q = e.P(t0 + (o.sec || .6) * .75, .7), col = o.color || S.fg, z = o.size || 46, rt = o.align ? o.align === 'left' : pts.at(-1)[0] >= pts[0][0]; if (!a) return; let [x, y] = pts.at(-1);
      const room = Math.max(e.measure(text, z, 0, { sp: .06 }), o.sub ? e.measure(o.sub, z * .5, 500) : 0) + (o.tag ? z * 1.2 : 0) + 40, x1 = rt ? Math.min(x, W - room) : Math.max(x, room); if (x1 !== x) { pts = pts.map(([a, b], i) => i && Math.abs(b - y) < 2 ? [Math.min(Math.max(a, Math.min(pts[0][0], x1)), Math.max(pts[0][0], x1)), b] : [a, b]); x = x1; pts[pts.length - 1] = [x, y] }
      e.alpha(o.alpha ?? 1, () => { e.circle(...pts[0], 10 * a, S.bg, .55); e.line(pts, l, S.bg, 6, { alpha: .55 }); e.circle(...pts[0], 7 * a, col); e.line(pts, l, col, 2.5); const X = x + (rt ? 16 : -16), al = rt ? 'left' : 'right';
        if (o.tag) e.tag(text, X, y, { p: q, align: al, size: z, r: o.r ?? 99, bg: o.tag }); else { e.slide(text, X, y - (o.sub ? z * .24 : 0), q, { size: z, align: al, from: al, color: o.ink || S.fg, sp: .06, max: o.max, stroke: S.bg, lw: z * .16 }); e.slide(o.sub, X, y + z * .58, e.P(t0 + (o.sec || .6), .6), { size: z * .5, align: al, from: al, color: S.dim, weight: 500, stroke: S.bg, lw: z * .12 }) } });
    };
    // term: the name opens from its middle and pushes a pair of brackets outwards
    e.term = (text, x, y, t0, o = {}) => {
      const q = e.P(t0, o.sec || 1), z = e.fit(text, o.size || 190, o.max || W * .74, { ...o, sp: o.sp ?? .1 }), sp = o.sp ?? .1, ch = [...String(text)], ws = ch.map(k => e.measure(k, z, o.weight || 900, o)), tot = ws.reduce((a, b) => a + b + sp * z, -sp * z), half = (tot / 2 + z * .1) * q, col = o.color || S.fg, bc = o.edge || S.accent; if (!q) return 0;
      let px = -tot / 2; e.clip(x - half, y - z * .8, half * 2, z * 1.6, () => ch.forEach((k, i) => { e.text(k, x + (px + ws[i] / 2) * (.35 + .65 * q), y, { ...o, size: z, max: 0, weight: o.weight || 900, color: col }); px += ws[i] + sp * z }));
      if (o.brackets !== false) [-1, 1].forEach(d => { const X = x + d * (half + z * .16), h = z * .56, k = z * .13; e.line([[X - d * k, y - h], [X, y - h], [X, y + h], [X - d * k, y + h]], 1, bc, Math.max(3, z * .055)) });
      if (o.top) e.text(o.top, x, y - z * .86, { size: z * .22, sp: .3, weight: 500, alpha: e.P(t0 + .5, .6), color: col }); if (o.sub) e.slide(o.sub, x, y + z * .88, e.P(t0 + .45, .8), { size: z * .23, from: 'top', color: o.subcolor || S.dim, weight: 500, sp: .06, max: W * .8 }); return tot;
    };
    // ghost: huge, very dark words behind the subject
    e.ghost = (s, o = {}) => { if (!s) return; const z = e.fit(s, o.size || 420, o.max || 0, { font: 'num', sp: o.sp ?? .04, italic: o.italic }), col = o.color || S.ghost || S.dim; e.text(s, o.x ?? W / 2, o.y ?? H / 2, { size: z, font: o.font || 'num', italic: o.italic, sp: o.sp ?? .04, align: o.align, alpha: o.alpha ?? 1, color: o.line ? 'none' : col, stroke: o.line ? col : null, lw: 3 }) };
    // smear: average of n drawings, for motion blur. f(j) gets 0 to 1
    e.smear = (n, f) => { if (n < 2) return f(.5, e); const sum = document.createElement('canvas'); sum.width = W; sum.height = H; const g = sum.getContext('2d', { colorType: 'float16', pixelFormat: 'float16' }) || sum.getContext('2d'); g.globalCompositeOperation = 'lighter'; for (let j = 0; j < n; j++) { const o = e.layer(k => f((j + .5) / n, k)); g.globalAlpha = Math.min(1, 1.012 / n); g.drawImage(o, 0, 0) } c.drawImage(sum, 0, 0) };
    e.sheetOf = tmp;
    e.shade = (f, blur = 40, dy = 14, a = .5) => { c.save(); c.shadowColor = `rgba(0,0,0,${a})`; c.shadowBlur = blur; c.shadowOffsetY = dy; f(); c.restore() };
    e.vignette = (a = .5) => { const g = c.createRadialGradient(W / 2, H / 2, H * .45, W / 2, H / 2, W * .62); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${a})`); c.fillStyle = g; c.fillRect(0, 0, W, H) };
    e.drift = (t0, amt = .03, len = 8) => 1 + amt * clamp((t - t0) / len); // pictures never stand completely still
    e.bg = () => { c.fillStyle = S.bg; c.fillRect(0, 0, W, H); if (S.glow) { const g = c.createRadialGradient(W / 2, H * .46, 0, W / 2, H * .5, W * .62); g.addColorStop(0, S.glow); g.addColorStop(1, S.bg); c.fillStyle = g; c.fillRect(0, 0, W, H) } if (S.grid) { c.save(); c.strokeStyle = S.grid; c.lineWidth = 1.5; c.setLineDash([10, 9]); c.beginPath(); for (let x = 24; x <= W; x += 72) { c.moveTo(x, 0); c.lineTo(x, H) } for (let y = 36; y <= H; y += 72) { c.moveTo(0, y); c.lineTo(W, y) } c.stroke(); c.restore() } };
    // media: any source drawn into a box. See references/project.md for the forms a source can take
    e.media = (src, x, y, w, h, o = {}) => {
      if (w <= .5 || h <= .5) return;
      if (src && src.src !== undefined && !src.asset) { o = { ...src, ...o }; src = src.src }
      const time = o.at ?? (o.t ?? t) + (o.from || 0);
      c.save(); c.globalAlpha *= clamp(o.alpha ?? 1); c.beginPath(); c.roundRect(x, y, w, h, o.r || 0); if (o.fit !== 'free') c.clip(); if (o.gray || o.bright != null && o.bright !== 1) c.filter = `grayscale(${o.gray || 0}) brightness(${o.bright ?? 1})`;
      const box = (iw, ih, f) => { let z = o.fit === 'contain' ? Math.min(w / iw, h / ih) : Math.max(w / iw, h / ih), zx = z, zy = z; if (o.fit === 'fill') { zx = w / iw; zy = h / ih } const [fx, fy] = o.focus || [.5, .5]; c.translate(x + (w - iw * zx) * fx, y + (h - ih * zy) * fy); c.scale(zx, zy); f() };
      if (src == null || src === '') box(W, H, () => scene(c, o.k || 0));
      else if (typeof src === 'number') box(W, H, () => scene(c, src));
      else if (typeof src === 'string') {
        const m = /^sample:(\d+|line|part\d+|\w+)$/.exec(src), k = m && m[1];
        if (k && /^\d/.test(k)) box(W, H, () => scene(c, +k));
        else if (k === 'line' || /^part/.test(k || '')) { o = { fit: 'contain', ...o }; box(W, H, () => lineArt(c, k === 'line' ? null : +k.slice(4), o.color || S.fg, o.lw || 3)) }
        else if (k) { const im = pics[k]; if (im) { o = { fit: 'contain', ...o }; box(im.width, im.height, () => c.drawImage(im, 0, 0)) } }
        else if (src === 'none') {} else if (src[0] === '#') { c.fillStyle = src; c.fillRect(x, y, w, h) }
        else { e.rect(x, y, w, h, S.card, 1, 0); e.text(src, x + w / 2, y + h / 2, { size: Math.min(h * .4, 90), max: w * .86, color: S.ink }) }
      } else if (src.asset != null) {
        const im = MK.assets && MK.assets(src, Math.max(0, time), o.loop);
        if (im) { box(im.naturalWidth || im.width, im.naturalHeight || im.height, () => { c.drawImage(im, 0, 0); if (src.track) { const z = (im.naturalWidth || im.width) / W; c.scale(z, z); track3d(e, src.track, Math.max(0, time)) } }) }
        else e.rect(x, y, w, h, S.dim, .3);
      } else if (src.motion || src.clips || src.source != null) box(W, H, () => MK.drawNode(c, src, time, S, { depth: depth + 1 }));
      else if (src.text != null) { if (src.bg !== 'none') e.rect(x, y, w, h, src.bg || S.card); e.text(src.text, x + w / 2, y + h / 2, { size: src.size || Math.min(h * .3, 190), max: w * .86, color: src.color || MK.inkOn(src.bg || S.card) }) }
      c.restore();
    };
    e.page = (src, o = {}) => src == null || src === 'bg' ? e.bg() : e.media(src, 0, 0, W, H, o);
    e.frame = (src, x, y, w, h, o = {}) => { // media in the frame of the style
      if (w <= 1 || h <= 1) return; const u = Math.min(1, w / 700);
      if (o.shadow !== false && S.frame !== 'line') { c.save(); c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 46 * u; c.shadowOffsetY = 18 * u; c.fillStyle = '#000'; c.fillRect(x, y, w, h); c.restore() }
      if (S.frame === 'film') { const b = 52 * u; e.rect(x - b, y - 20 * u, w + 2 * b, h + 40 * u, '#080605'); for (let i = 10 * u; i < h; i += 48 * u) { e.rect(x - b * .72, y + i, 24 * u, 26 * u, '#cdbb95', 1, 5 * u); e.rect(x + w + b * .28, y + i, 24 * u, 26 * u, '#cdbb95', 1, 5 * u) } }
      if (S.frame === 'photo') e.rect(x - 16 * u, y - 16 * u, w + 32 * u, h + 32 * u, S.card);
      e.media(src, x, y, w, h, o);
      if (S.frame === 'plain') e.rect(x, y, w, h, o.edge || S.card, 1, 0, 3 * u + 1);
      if (o.offset) e.rect(x - o.offset * u, y - o.offset * u, w, h, S.accent, 1, 0, 3);
      if (S.frame === 'line') e.rect(x - 10 * u, y - 10 * u, w + 20 * u, h + 20 * u, o.edge || S.accent, 1, 0, 4 * u + 1);
    };
    e.thing = (it, x, y, w, h, o = {}) => { // an item: text alone becomes a card, media goes in a frame
      const im = it && typeof it === 'object' && 'image' in it ? it.image : it;
      if (typeof im === 'string' && !/^(#|sample:|none)/.test(im)) { e.rect(x, y, w, h, S.card, 1, 8); e.text(im, x + w / 2, y + h / 2, { size: h * .32, max: w * .86, color: S.ink }) } else e.frame(im, x, y, w, h, o);
    };
    e.grid = (n, x, y, w, h, gap = 40, asp = 16 / 9) => { let best; for (let cols = 1; cols <= n; cols++) { const rows = Math.ceil(n / cols), cw = Math.min((w - gap * (cols - 1)) / cols, ((h - gap * (rows - 1)) / rows) * asp); if (!best || cw > best.cw) best = { cols, rows, cw } } const { cols, rows, cw } = best, ch = cw / asp, x0 = x + (w - cols * cw - (cols - 1) * gap) / 2, y0 = y + (h - rows * ch - (rows - 1) * gap) / 2; return Array.from({ length: n }, (_, i) => { const r = Math.floor(i / cols), inRow = r === rows - 1 ? n - r * cols : cols; return { x: x0 + (i % cols) * (cw + gap) + (cols - inRow) * (cw + gap) / 2, y: y0 + r * (ch + gap), w: cw, h: ch } }) };
    e.sheet = (x, y, w, h, n = 14, seed = 0) => { e.rect(x, y, w, h, S.card); for (let i = 0; i < n; i++) e.rect(x + w * .09, y + h * (.07 + i * .87 / n), w * (.82 - .4 * (rnd(i + seed) > .8 ? 1 : 0) - .08 * rnd(i * 3 + seed)), h * .012 + 2, S.ink, .5) };
    e.edges = (src, key) => { // turns a picture into line art, once
      if (edgeCache.has(key)) return edgeCache.get(key);
      const o = tmp(), g = o.getContext('2d', { willReadFrequently: true }), miss = MK.missing.length; MK.env(g, S, 0, 1, depth + 1).media(src, 0, 0, W, H, { at: 0 });
      if (MK.missing.length > miss) return o;
      let im; try { im = g.getImageData(0, 0, W, H) } catch { return o }
      const a = im.data, L = new Float32Array(W * H); for (let i = 0; i < L.length; i++) L[i] = a[i * 4] * .3 + a[i * 4 + 1] * .59 + a[i * 4 + 2] * .11;
      const [r, gg, b] = hex(S.fg), n = 3; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, x0 = Math.max(0, x - n), x1 = Math.min(W - 1, x + n), y0 = Math.max(0, y - n), y1 = Math.min(H - 1, y + n); const m = Math.hypot(L[y * W + x1] - L[y * W + x0], L[y1 * W + x] - L[y0 * W + x]); a[i * 4] = r; a[i * 4 + 1] = gg; a[i * 4 + 2] = b; a[i * 4 + 3] = m < 14 ? 0 : Math.min(255, m * 5) }
      g.putImageData(im, 0, 0); edgeCache.set(key, o); return o;
    };
    e.layer = f => { const o = tmp(), g = o.getContext('2d'); f(MK.env(g, S, t, d, depth)); return o };
    return e;
  };

  function track3d(e, tr, time) { // name labels that follow parts of a 3D scene
    const f = Math.min(tr.frames.length - 1, Math.floor(time * tr.fps + 1e-6));
    tr.labels.forEach((l, i) => {
      const pt = tr.frames[f][i]; if (!pt || !pt[2]) return; const p = MK.clamp((time - l.at) / .45), out = l.until == null ? 1 : 1 - MK.clamp((time - l.until) / .3); if (!p || !out) return;
      const x = pt[0] * W, y = pt[1] * H, side = l.dy ?? (i % 2 ? 260 : -260), tx = Math.max(230, Math.min(W - 230, x + (l.dx ?? (x < W / 2 ? -180 : 180)))), ty = Math.max(70, Math.min(H - 70, y + side)), k = MK.env(e.c, e.S, time, 1, e.depth);
      k.callout(l.at, [[x, y], [x + (tx - x) * .5, ty], [tx, ty]], l.text, { sub: l.sub, size: l.size || 46, alpha: out });
    });
  }

  MK.drawNode = (c, node, t, style, o = {}) => {
    const depth = o.depth || 0, S = MK.style(node.style || style); if (depth > 6) return;
    if (node.clips) { const l = MK.clips(node), n = l.findLast(x => t >= x.t0) || l[0]; return MK.drawNode(c, n, t - n.t0, S, o) }
    const m = MK.motions[node.motion]; if (node.motion && !m) throw Error('unknown motion ' + node.motion);
    const d = MK.nodeDur(node), tt = node.at ?? t * (node.speed || 1) + (node.from || 0), e = MK.env(c, S, tt, d, depth, m && m.transition);
    c.save(); c.beginPath(); c.rect(0, 0, W, H); c.clip();
    if (!(o.transparent || node.bg === 'none')) { node.bg == null ? e.bg() : e.media(node.bg, 0, 0, W, H); if (node.shade) e.rect(0, 0, W, H, '#000', node.shade) }
    if (m) m.draw(e, MK.params(m, node.params)); else if (node.source != null) e.media(node.source, 0, 0, W, H, { fit: node.fit || 'contain' });
    (node.over || []).forEach(n => MK.drawNode(c, { bg: 'none', ...n }, tt, S, { depth: depth + 1 }));
    const f = Math.max(node.fadeIn ? 1 - clamp(tt / node.fadeIn) : 0, node.fadeOut ? clamp((tt - d + node.fadeOut) / node.fadeOut) : 0); if (f) { if (o.transparent) { c.globalCompositeOperation = 'destination-out' } e.rect(0, 0, W, H, '#000', f); c.globalCompositeOperation = 'source-over' }
    if (!depth && !o.transparent) post(e);
    c.restore();
  };
  function post(e) {
    const { S, t, c } = e;
    if (S.post === 'grain') { const f = Math.floor(t * 12); e.rect(0, 0, W, H, '#000', .03 + .06 * rnd(f)); for (let i = 0; i < 90; i++) e.rect(rnd(f * 91 + i) * W, rnd(f * 57 + i * 3) * H, 3 + 3 * rnd(i), 3, '#fff0d2', .16); const x = rnd(f + 3) * W; e.line([[x, 0], [x + 12, H]], 1, 'rgba(255,240,210,.12)', 2); const g = c.createRadialGradient(W / 2, H / 2, H * .55, W / 2, H / 2, W * .62); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.55)'); c.fillStyle = g; c.fillRect(0, 0, W, H) }
    if (S.post === 'scan') { c.fillStyle = 'rgba(0,0,0,.16)'; for (let y = 0; y < H; y += 6) c.fillRect(0, y, W, 2) }
  }
})();
