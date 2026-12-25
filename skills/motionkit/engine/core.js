// Core: registry, drawing helpers, media, nesting. Every frame is a pure function of time.
// Coordinates are always 1920 x 1080; the renderer scales to the output size.
var MK = { W: 1920, H: 1080, motions: {}, order: [], styles: {}, missing: [], assets: null };
(() => {
  const { W, H } = MK, TAU = Math.PI * 2;
  const clamp = x => Math.max(0, Math.min(1, x)), mix = (a, b, p) => a + (b - a) * p;
  const EASE = {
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
  // With times, start and step follow them, so lengths and leftovers still add up
  MK.params = (m, given = {}) => { const o = {}; for (const k in m.params) o[k] = given[k] ?? m.params[k][0]; const l = o.times; if (l?.length) { o.start = l[0]; if (l.length > 1) o.step = (l.at(-1) - l[0]) / (l.length - 1) } return o };
  MK.when = (p, i) => p.times?.[i] ?? (p.times?.length ? p.times.at(-1) + (i - p.times.length + 1) * p.step : p.start + i * p.step); // when item i begins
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

  const PAL = [['#a6cfdc', '#2c7288', '#123f50'], ['#d3e3e8', '#d6b06a', '#87622f'], ['#8bb9d4', '#e6edf0', '#3b6170'], ['#bcdcc8', '#458a6b', '#1f4f3d']];
  function sample(c, k) { // built-in stand-in pictures, drawn in a 480 x 270 box
    k = ((k % 4) + 4) % 4; const q = PAL[k], poly = (...p) => { c.beginPath(); p.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x, y)); c.fill() };
    c.fillStyle = q[0]; c.fillRect(0, 0, 480, 270); c.fillStyle = q[1];
    if (k === 0) { c.beginPath(); c.arc(360, 70, 30, 0, 7); c.fill(); poly([0, 270], [150, 80], [300, 270]); c.fillStyle = q[2]; poly([150, 270], [310, 130], [480, 270]) }
    if (k === 1) { c.beginPath(); c.ellipse(240, 260, 330, 90, 0, 0, 7); c.fill(); c.fillStyle = q[2]; c.fillRect(200, 70, 14, 120); poly([222, 75], [312, 165], [222, 165]) }
    if (k === 2) [[30, 120], [100, 60], [180, 150], [250, 40], [330, 100], [410, 140]].forEach(([a, b], i) => { c.fillStyle = q[i % 2 + 1]; c.fillRect(a, b, 60, 230) });
    if (k === 3) { c.fillRect(0, 170, 480, 100); c.fillStyle = q[2]; ship(c) }
  }
  function ship(c) { c.beginPath(); c.moveTo(110, 165); c.lineTo(370, 165); c.lineTo(330, 218); c.lineTo(155, 218); c.closePath(); c.rect(210, 100, 66, 65); c.rect(290, 122, 34, 43); c.fill() }

  const tmp = () => { const o = document.createElement('canvas'); o.width = W; o.height = H; return o };
  const edgeCache = new Map();

  MK.env = (c, S, t, d, depth, exact) => { // exact: a page change must end on time
    const k = S.feel === 'heavy' && !exact ? 1.25 : 1, main = S.feel === 'soft' ? EASE.io : EASE.out;
    const e = { c, S, t, d, W, H, clamp, mix, rnd, EASE, depth };
    e.P = (a, s, f) => { const x = clamp((t - a) / Math.max(.001, s * (f === EASE.line ? 1 : k))); return (f || main)(x) };
    e.io = (a, s) => e.P(a, s, EASE.io);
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
    e.font = (z, w) => `${w || S.weight} ${z}px ${S.font}`;
    e.measure = (s, z, w) => { c.save(); c.font = e.font(z, w); const m = c.measureText(String(s)).width; c.restore(); return m };
    // text: shrinks to fit o.max; o.wrap = width to break lines at
    e.text = (s, x, y, o = {}) => {
      s = String(s ?? ''); const a = clamp(o.alpha ?? 1); if (!s || !a) return 0;
      let z = o.size || 48, lines = s.split('\n');
      if (o.wrap) lines = lines.flatMap(l => { const r = []; let cur = ''; for (const w of l.match(/[\x21-\x7e]+\s?|[\s\S]/gu) || ['']) { if (cur && e.measure(cur + w, z, o.weight) > o.wrap) { r.push(cur); cur = w } else cur += w } r.push(cur); return r });
      if (o.max) { const m = Math.max(...lines.map(l => e.measure(l, z, o.weight))); if (m > o.max) z *= o.max / m }
      c.save(); c.globalAlpha *= a; c.font = e.font(z, o.weight); c.textAlign = o.align || 'center'; c.textBaseline = 'middle';
      const lh = z * (o.lh || 1.35), y0 = y - (lines.length - 1) * lh / 2 * (o.top ? 0 : 1);
      lines.forEach((l, i) => { if (o.stroke) { c.strokeStyle = o.stroke; c.lineWidth = o.lw || 4; c.lineJoin = 'round'; c.strokeText(l, x, y0 + i * lh) } if (o.color !== 'none') { c.fillStyle = o.color || S.fg; c.fillText(l, x, y0 + i * lh) } });
      c.restore(); return lines.length * lh;
    };
    // tag: text in a filled box; p opens it from o.align side. Returns the box
    e.tag = (s, x, y, o = {}) => {
      const col = o.bg || S.accent, z = o.size || 40, w = Math.min(o.max || 1e9, e.measure(s, z) + z * 1.1), h = z * 1.7, p = o.p ?? 1;
      const x0 = o.align === 'left' ? x : o.align === 'right' ? x - w : x - w / 2;
      e.clip(o.align === 'right' ? x0 + w * (1 - p) : o.align === 'left' ? x0 : x0 + w * (1 - p) / 2, y - h / 2, w * p, h, () => { e.rect(x0, y - h / 2, w, h, col); e.text(s, x0 + w / 2, y + z * .04, { size: z, color: o.color || MK.inkOn(col), max: w - z * .5 }) });
      return { x: x0, y: y - h / 2, w, h };
    };
    e.bg = () => { c.fillStyle = S.bg; c.fillRect(0, 0, W, H); if (S.grid) { c.strokeStyle = S.grid; c.lineWidth = 2; c.beginPath(); for (let x = 0; x <= W; x += 96) { c.moveTo(x, 0); c.lineTo(x, H) } for (let y = 12; y <= H; y += 96) { c.moveTo(0, y); c.lineTo(W, y) } c.stroke() } };
    // media: any source drawn into a box. See references/project.md for the forms a source can take
    e.media = (src, x, y, w, h, o = {}) => {
      if (w <= .5 || h <= .5) return;
      if (src && src.src !== undefined && !src.asset) { o = { ...src, ...o }; src = src.src }
      const time = o.at ?? (o.t ?? t) + (o.from || 0);
      c.save(); c.globalAlpha *= clamp(o.alpha ?? 1); c.beginPath(); c.roundRect(x, y, w, h, o.r || 0); c.clip();
      const box = (iw, ih, f) => { let z = o.fit === 'contain' ? Math.min(w / iw, h / ih) : Math.max(w / iw, h / ih), zx = z, zy = z; if (o.fit === 'fill') { zx = w / iw; zy = h / ih } const [fx, fy] = o.focus || [.5, .5]; c.translate(x + (w - iw * zx) * fx, y + (h - ih * zy) * fy); c.scale(zx, zy); f() };
      if (src == null || src === '') box(480, 270, () => sample(c, o.k || 0));
      else if (typeof src === 'number') box(480, 270, () => sample(c, src));
      else if (typeof src === 'string') {
        const m = /^sample:(\d+)/.exec(src);
        if (m) box(480, 270, () => sample(c, +m[1])); else if (src === 'ship') box(480, 270, () => { c.fillStyle = o.color || S.accent; ship(c) });
        else if (src === 'shipline') box(480, 270, () => { c.strokeStyle = o.color || S.fg; c.lineWidth = 3; const f = c.fill; c.fill = c.stroke; ship(c); c.fill = f });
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
      if (o.shadow !== false && S.frame !== 'line') { c.save(); c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = 40 * u; c.shadowOffsetY = 14 * u; c.fillStyle = '#000'; c.fillRect(x, y, w, h); c.restore() }
      if (S.frame === 'film') { const b = 52 * u; e.rect(x - b, y - 20 * u, w + 2 * b, h + 40 * u, '#080605'); for (let i = 10 * u; i < h; i += 48 * u) { e.rect(x - b * .72, y + i, 24 * u, 26 * u, '#cdbb95', 1, 5 * u); e.rect(x + w + b * .28, y + i, 24 * u, 26 * u, '#cdbb95', 1, 5 * u) } }
      if (S.frame === 'photo') e.rect(x - 16 * u, y - 16 * u, w + 32 * u, h + 32 * u, S.card);
      e.media(src, x, y, w, h, o);
      if (S.frame === 'plain') e.rect(x, y, w, h, o.edge || S.card, 1, 0, 6 * u + 1);
      if (S.frame === 'line') e.rect(x - 10 * u, y - 10 * u, w + 20 * u, h + 20 * u, o.edge || S.accent, 1, 0, 4 * u + 1);
    };
    e.thing = (it, x, y, w, h, o = {}) => { // an item: text alone becomes a card, media goes in a frame
      const im = it && typeof it === 'object' && 'image' in it ? it.image : it;
      if (typeof im === 'string' && !/^(#|sample:|ship|none)/.test(im)) { e.rect(x, y, w, h, S.card, 1, 8); e.text(im, x + w / 2, y + h / 2, { size: h * .32, max: w * .86, color: S.ink }) } else e.frame(im, x, y, w, h, o);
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
      const x = pt[0] * W, y = pt[1] * H, side = l.dy ?? (i % 2 ? 260 : -260), tx = Math.max(170, Math.min(W - 170, x + (l.dx ?? 0))), ty = Math.max(70, Math.min(H - 70, y + side));
      e.alpha(out, () => { e.circle(x, y, 11, e.S.accent); e.line([[x, y], [tx, ty]], p * 1.6, e.S.accent, 5); e.tag(l.text, tx, ty, { p: MK.clamp(p * 2 - 1), size: l.size || 40 }) });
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
