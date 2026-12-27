// Page changes. All take a (the page before) and b (the page after).
{
const AB = (a = 'sample:0', b = 'sample:1') => ({ a: [a, '換之前的畫面'], b: [b, '換之後的畫面'] });
const pageDur = p => p.start + p.sec + 1.6, T0 = { start: .8, sec: 1.1 };
const page = m => MK.def({ group: '換頁', dur: pageDur, transition: {}, ...T0, ...m });
const later = (e, p) => ({ at: Math.max(0, e.t - p.start - p.sec) });

page({ name: '從下升起蓋住', desc: '新的一頁或一份文件從下面升上來蓋住，停住後還會慢慢飄', transition: { card: 0, back: '' },
  params: { a: ['sample:0', '換之前的畫面'], b: ['sample:page', '換之後的畫面；文件就放整頁截圖'], card: [.62, '0 是整頁蓋住；大於 0 是一份這麼寬的文件（佔畫面寬度）'], back: ['sample:page3', '疊在後面、晚一點露出來的第二份，空白就沒有'], dim: [0, '舊畫面變暗多少'], dir: ['up', 'up / down / left / right，往哪邊推進'] },
  draw(e, p) {
    const { W, H, S } = e, q = e.P(p.start, p.sec), [dx, dy] = { up: [0, 1], down: [0, -1], left: [1, 0], right: [-1, 0] }[p.dir] || [0, 1]; e.page(p.a); e.rect(0, 0, W, H, '#000', p.dim * q); if (!q) return;
    if (!p.card) return e.at(dx * (W + 60) * (1 - q), dy * (H + 60) * (1 - q), 1, 0, () => { if (q < 1) e.shade(() => e.rect(0, 0, W, H, S.bg), 70, 0, .6); else e.bg(); e.page(p.b, later(e, p)) });
    const w = W * p.card, h = w * 1.417, drift = 70 * e.P(p.start + p.sec * .8, 5, e.EASE.line), sheet = (src, k, x, y, r) => { const z = 1 - k; e.at(x + dx * (W + w) * .8 * z - drift, y + dy * (H + 80) * z, 1, r, () => { e.shade(() => e.rect(0, 0, w, h, S.card), 46, 10, .55); e.media(src, 0, 0, w, h, { fit: 'cover', focus: [.5, 0] }) }) };
    const spread = e.P(p.start + p.sec * .75, p.sec), x = (W - w) / 2; if (p.back) sheet(p.back, e.P(p.start + .12, p.sec), x + w * .3 * spread, 70 + 26 * spread, 0); sheet(p.b, q, x - w * .16 * spread, 56, -.02 * spread);
  } });

page({ name: '穿進去', desc: '對準畫面裡一個小地方加速推進去，穿過後就是下一頁', sec: 1.5,
  params: { ...AB('sample:0', 'sample:2'), spot: [[.45, .52, .05], '穿進哪裡：[左右, 上下, 大小]，都是 0 到 1'], shape: ['circle', 'circle 圓 / rect 方'] },
  draw(e, p) {
    const { W, H, mix, EASE } = e, u = e.lin(p.start, p.sec), [sx, sy, sr] = p.spot, x = sx * W, y = sy * H, r0 = sr * W, far = Math.hypot(W, H) / 2 + 40, cut = .58, k = Math.min(1, u / cut), q = k ** 2.4, Zm = far / r0 * 1.15, at = v => Zm ** v;
    if (u < cut) { const m = EASE.cam(k), cx = mix(x, W / 2, m), cy = mix(y, H / 2, m), n = k > .55 ? 7 : 1; if (k > .7) e.c.filter = `blur(${((k - .7) * 34).toFixed(1)}px)`; e.smear(n, (j, g) => { const Z = at(Math.max(0, q - .07 * j * q)); g.at(cx, cy, Z, 0, () => g.at(-x, -y, 1, 0, () => { g.page(p.a); const hole = g.clamp(k * 2.4 - 1.1); if (hole) g.alpha(hole, () => p.shape === 'rect' ? g.rect(x - r0, y - r0 * .6, r0 * 2, r0 * 1.2, '#0a0a0a') : g.circle(x, y, r0, '#0a0a0a')) })) }); e.c.filter = 'none'; return e.rect(0, 0, W, H, '#fff', .16 * e.clamp(k * 5 - 4)) }
    const v = (u - cut) / (1 - cut), z = mix(.55, 1, EASE.main(v)) * e.drift(p.start + p.sec, .04); e.rect(0, 0, W, H, '#050505'); const r = far * mix(.16, 1.02, EASE.main(v)), inside = g => g.at(W / 2, H / 2, z, 0, () => g.at(-W / 2, -H / 2, 1, 0, () => g.page(p.b, later(e, p))));
    if (v >= 1) return inside(e); e.alpha(v * 3, () => p.shape === 'rect' ? e.clip(W / 2 - r, H / 2 - r * .6, r * 2, r * 1.2, () => inside(e)) : e.clipCircle(W / 2, H / 2, r, () => inside(e)));
    const g = e.c.createRadialGradient(W / 2, H / 2, r * .55, W / 2, H / 2, r); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${.95 * (1 - v)})`); e.c.fillStyle = g; e.c.fillRect(0, 0, W, H);
  } });

page({ name: '縮出來', desc: '滿版畫面縮成一個小窗，露出外面的版面，後面有錯開的細框', transition: { gone: true, line: false, dim: 0 },
  params: { a: ['sample:1', '會縮小的畫面'], b: ['bg', '外面的版面，bg 是風格的底'], box: [[.165, .12, .67, .67], '縮到哪裡：[左, 上, 寬, 高]，0 到 1'], text: ['剖開來看', '框下面的字'], word: ['CUTAWAY', '後面很暗的大字，空白就沒有'], line: [true, '要不要錯開的細框'], dim: [0, '外面的版面壓暗多少'], gone: [false, '縮到最後要不要消失'] },
  draw(e, p) {
    const { W, H, S, mix } = e, q = e.P(p.start, p.sec), [x, y, w, h] = p.box; e.page(p.b, later(e, p)); if (!p.gone) e.ghost(p.word, { size: 460, max: W * 1.05, y: H * .52, italic: true, x: W / 2 - 40 * e.lin(p.start, 6) }); e.rect(0, 0, W, H, '#000', p.dim * q); if (!q) return e.page(p.a);
    const z = (p.gone ? 1 - e.clamp(q * 2 - 1) ** 2 : 1) * (q < 1 ? 1 : e.drift(p.start + p.sec, .035)), bw = mix(W, w * W, q) * z, bh = mix(H, h * H, q) * z, cx = mix(W / 2, (x + w / 2) * W, q), cy = mix(H / 2, (y + h / 2) * H, q); if (z < .01) return;
    const o = 32 * e.P(p.start + p.sec * .5, .9); if (p.line && !p.gone) e.rect(cx - bw / 2 - o, cy - bh / 2 - o, bw, bh, S.accent, 1, 0, 3); e.frame(p.a, cx - bw / 2, cy - bh / 2, bw, bh); if (!p.gone) e.slide(p.text, cx, (y + h) * H + 110, e.P(p.start + p.sec * .7, .9), { size: 64, max: W * .8, from: 'top', sp: .08 });
  } });

page({ name: '整排推過去', desc: '一張張卡整排推過去，停一下再推下一張', sec: .7, step: 2, dur: p => p.start + (p.pages.length ? p.pages.length - 1 : 1) * p.step + 1.4, transition: { size: 1, word: '' },
  params: { a: ['', '只推一次時的前一頁'], b: ['', '只推一次時的後一頁'], pages: [[{ image: 'sample:oven', label: '外觀' }, { image: 'sample:cut', label: '剖面' }, { image: 'sample:tray', label: '食物' }], '一整排：圖，或 image 加 label；有填 a 和 b 就不用'], dir: ['left', 'left / right / up / down'], size: [.6, '1 是整頁；小於 1 是一張張白卡'], word: ['MICROWAVE', '後面空心的大字'] },
  draw(e, p) {
    const { W, H, S } = e, two = p.a || p.b, l = two ? [p.a, p.b] : p.pages, n = l.length, at = u => { let s = 0; for (let i = 0; i < n - 1; i++) s += e.EASE.cam(e.clamp((u - p.start - i * p.step) / p.sec)); return s }, o = at(e.t), v = o - at(e.t - 1 / 60), up = p.dir === 'up' || p.dir === 'down', s = p.dir === 'right' || p.dir === 'down' ? -1 : 1, card = p.size < 1, w = W * p.size, h = H * p.size, gap = card ? W * .3 : 0;
    if (card) { e.bg(); e.ghost(p.word, { size: 520, y: H * .5, x: W * .62 - o * 260, line: true }) }
    e.smear(v > .004 ? 8 : 1, (j, g) => l.forEach((m, i) => { const k = (i - o + v * (j - .5)) * s, x = (W - w) / 2 + (up ? 0 : k * (w + gap)), y = (H - h) / 2 - (card ? 30 : 0) + (up ? k * (h + gap) : 0); if (x > W + 60 || x < -w - 60 || y > H + 60 || y < -h - 60) return; const im = m && m.image !== undefined ? m.image : m, op = { at: two ? i ? Math.max(0, e.t - p.start - p.sec) : e.t : Math.max(0, e.t - (i ? p.start + (i - 1) * p.step + p.sec : 0)), k: i };
      if (!card) return g.media(im, x, y, w, h, op); g.rect(x + 22, y + 22, w, h, S.accent); g.rect(x, y, w, h, S.card); g.media(im, x + 50, y + 40, w - 100, h - 80, { ...op, fit: 'contain' }); if (m.label) g.tag(m.label, x + 40, y + h + 8, { align: 'left', size: 50, bg: S.ink, color: MK.inkOn(S.ink), p: e.P(i ? p.start + (i - 1) * p.step + p.sec * .8 : .1, .7) }) }));
  } });

page({ name: '章節字卡', desc: '整頁換成章節字卡：游標打字，上下細線往外伸，後面是大編號', sec: 3.4, dur: p => p.start + p.sec + 1,
  params: { ...AB(), text: ['為什麼會熱？', '大字'], sub: ['Why does it heat up?', '小字'], no: ['1', '章節編號'], color: ['', '字卡底色，空白用風格的底'] },
  draw(e, p) {
    const { W, H, S, c } = e, s = p.start, z = s + p.sec, up = e.P(s, .9), out = e.io(z - .7, .7); e.t < z - .7 ? e.page(p.a, { at: Math.min(e.t, s) }) : e.page(p.b, { at: Math.max(0, e.t - z) }); if (!up || out >= 1) return; const ink = p.color ? MK.inkOn(p.color) : S.fg, gh = p.color ? ink : S.ghost;
    e.at(0, H * (1 - up) - H * out, 1, 0, () => { p.color ? e.rect(0, 0, W, H, p.color) : e.bg(); if (p.no) for (let i = 0; i < 4; i++) e.text(p.no, W * (.16 + i * .235) - 50 * e.lin(s, p.sec), H * .5, { size: 860, font: 'num', color: gh, alpha: p.color ? .1 : .8 - i * .15 });
      const q = e.P(s + .5, 1.1), hw = W * .36 * q; [H * .3, H * .7].forEach(y => { e.line([[W / 2 - hw, y], [W / 2 + hw, y]], q ? 1 : 0, ink, 3); [-1, 1].forEach(d => q && e.line([[W / 2 + d * (hw - 22), y - 13], [W / 2 + d * hw, y], [W / 2 + d * (hw - 22), y + 13]], 1, ink, 3)) });
      const ch = [...p.text], k = Math.floor(e.clamp((e.t - s - .6) / Math.min(1.1, ch.length * .11)) * ch.length + .001), size = e.fit(p.text, 170, W * .68, { sp: .06 }), full = e.measure(p.text, size, 0, { sp: .06 }), x0 = W / 2 - full / 2, now = ch.slice(0, k).join(''), w = k ? e.measure(now, size, 0, { sp: .06 }) + size * .06 : 0; e.text(now, x0, H * .48, { size, align: 'left', sp: .06, color: ink }); if (k < ch.length || Math.floor(e.t * 2.5) % 2) e.rect(x0 + w + 8, H * .48 - size * .5, size * .5, size, S.accent, e.t > s + .5 ? 1 : 0);
      e.slide(p.sub, W / 2, H * .61, e.P(s + 1.5, .8), { size: 44, max: W * .7, weight: 500, color: ink, from: 'top', sp: .04 }) });
  } });

page({ name: '資料變講解圖', desc: '實物換成同位置的線稿，名詞落下，拉線開始講解', sec: .8, dur: p => p.start + p.sec + (p.text ? 3 : 1.6), transition: { text: '', points: [] },
  params: { a: ['sample:1', '照片或影片'], b: ['', '線稿；空白就自動從 a 描出來'], text: ['磁控管', '從上面落下的名詞'], sub: ['Magnetron', '名詞的英文'], points: [[{ at: [.775, .5], to: [.86, .3], text: '發出微波' }], '拉線標註：at 部位、to 名字、text、sub'] },
  draw(e, p) {
    const { W, H, S, c } = e, q = e.io(p.start, p.sec), z = e.drift(0, .05, 9); e.bg(); e.at(W / 2, H / 2 + (p.text ? 50 * e.P(p.start + p.sec * .7, 1) : 0), z, 0, () => e.at(-W / 2, -H / 2, 1, 0, () => { if (q > 0) e.alpha(q, () => p.b ? e.page(p.b, later(e, p)) : c.drawImage(e.edges(p.a, JSON.stringify(p.a) + S.fg), 0, 0)); if (q < 1) e.alpha(1 - q, () => e.page(p.a, { at: Math.min(e.t, p.start) }));
      p.points.forEach((o, i) => { const s = p.start + p.sec + .7 + i * .5, x = o.at[0] * W, y = o.at[1] * H, X = o.to[0] * W, Y = o.to[1] * H; e.callout(s, [[x, y], [x + (X - x) * .45, Y], [X, Y]], o.text, { sub: o.sub, color: S.accent }) }) }));
    const t0 = p.start + p.sec * .7, d = e.P(t0, 1); if (p.text && d) e.at(0, -H * .4 * (1 - d), 1, 0, () => { c.save(); c.shadowColor = S.bg; c.shadowBlur = 60; e.term(p.text, W / 2, H * .115, t0 - .5, { size: 124, sub: p.sub }); c.restore() });
  } });

page({ name: '主題物撲鏡頭', desc: '一大團主題的東西從旁邊湧入，整團放大撲到鏡頭前塞滿畫面，再往外散開露出下一頁', sec: 3.6,
  params: { ...AB('#141414', 'sample:1'), image: ['sample:page2', '湧過來的東西：一張小圖，最好透明背景'], count: [240, '數量'], size: [170, '大小'], from: ['left', 'left / right'] },
  draw(e, p) {
    const { W, H, rnd, EASE } = e, u = e.lin(p.start, p.sec); u < .6 ? e.page(p.a) : e.page(p.b, later(e, p)); if (!u || u >= 1) return; const S = p.from === 'right' ? -1 : 1, n = p.count;
    const put = (g, v) => { const k = EASE.cam(g.clamp((v - .3) / .36)), grow = 1 + .45 * k, big = 1 + 2.3 * k; for (let i = 0; i < n; i++) { const d = i / n, near = d ** 3, inn = EASE.main(g.clamp((v - rnd(i) * .1) / .32)), away = g.clamp((v - .6 - rnd(i + 9) * .06) / .34) ** 1.5, z = (.42 + near * 2.6) * big * (1 + away * .8), x0 = -W * (.25 + near) + (W * (1.25 + near) + rnd(i * 3) * W * .1) * (i * .61803 % 1 * .98 + .02) * inn, y0 = H * (i * .75488 % 1 * 1.3 - .15) + 70 * Math.sin(i + v * 4), ax = (x0 - W / 2) / W * 1.4, ay = (y0 - H / 2) / H * 1.4, push = d => d + Math.sign(d || 1) * .55, X = W / 2 + S * ((x0 - W / 2) * grow + push(ax) * away * W * 2.4), Y = H / 2 + (y0 - H / 2) * grow + push(ay) * away * H * 2.6; if (!inn || away > .97 || X < -1700 || X > W + 1700 || Y < -1700 || Y > H + 1700) continue; const w = p.size; g.at(X, Y, [z * (.35 + .65 * Math.abs(Math.cos(i + v * 7 * (rnd(i) + .4)))), z], i * 2 + v * 5 * (rnd(i + 3) - .5), () => { g.c.globalAlpha = 1; g.media(p.image, -w / 2, -w / 2, w, w, { fit: 'contain', bright: .55 + .5 * near + .2 * rnd(i) }) }) } };
    e.smear(9, (j, g) => put(g, u - .016 * j));
  } });

page({ name: '底色換掉', desc: '新底色像液體從上流下來蓋滿，進入另一段', sec: 1.7,
  params: { ...AB({ text: '看得到的', bg: '#1c1c1c' }, { text: '看不到的', bg: '#eeb422' }), color: ['', '液體的顏色；空白就用 b 的底色，或重點色'], dir: ['down', 'down 往下流 / up 往上湧'] },
  draw(e, p) {
    const { W, H, S, c, rnd } = e, col = p.color || (p.b && p.b.bg) || S.accent, u = e.lin(p.start, p.sec); e.page(p.a); if (!u) return;
    const front = lag => { const N = 13, P = []; for (let i = -1; i <= N; i++) { const v = .62 + .75 * rnd(i * 3 + 2), k = e.clamp(u * 1.25 - lag - rnd(i * 5) * .1); P.push([W * i / (N - 1), -60 + (H + 460) * (k * v + k ** 3 * (1.35 - v))]) } c.beginPath(); c.moveTo(-200, -200); c.lineTo(P[0][0], P[0][1]); for (let i = 1; i < P.length; i++) { const [a, b] = P[i - 1], [x, y] = P[i], m = (a + x) / 2; c.bezierCurveTo(m, b, m, y, x, y) } c.lineTo(W + 200, -200); c.closePath() }, flip = f => { c.save(); if (p.dir === 'up') { c.translate(0, H); c.scale(1, -1) } f(); c.restore() };
    if (u < 1) flip(() => { front(0); c.fillStyle = col; c.fill(); c.globalAlpha *= .07; front(.05); c.fillStyle = '#000'; c.fill(); front(.075); c.globalAlpha /= .07; c.fillStyle = col; c.fill() });
    const q = e.P(p.start + p.sec * .55, 1); if (u >= 1) return e.page(p.b, later(e, p)); if (!q) return; c.save(); flip(() => { front(.25); c.clip() }); if (p.dir === 'up') { c.restore(); return } e.at(0, p.b && p.b.bg ? -H * .5 * (1 - q) : 0, 1, 0, () => { if (!(p.b && p.b.bg)) e.bg(); e.page(p.b, { at: 0 }) }); c.restore();
  } });

const spots = new Map();
page({ name: '碎成粒子', desc: '東西褪成殘影，邊緣噴出上千個小點，慢慢浮著', sec: 3.4, dur: p => p.start + p.sec + .6, transition: { stay: 0 },
  params: { a: ['sample:0', '會散掉的畫面'], b: ['#1c1c1c', '後面的畫面'], count: [5200, '小點數量'], color: ['', '小點顏色，空白用重點色'], stay: [.22, '最後留多少殘影，0 是全部散掉'], way: [[-.5, -.35], '往哪邊飄：[左右, 上下]，-1 到 1'] },
  draw(e, p) {
    const { W, H, S, c, rnd, EASE } = e, T = e.t - p.start; if (T <= 0) return e.page(p.a); const f = EASE.cam(e.clamp(T / 1)), key = JSON.stringify(p.a), z = 1 + .06 * EASE.main(e.clamp(T / 2)); let P = spots.get(key);
    if (!P) { const o = e.layer(g => g.page(p.a, { at: p.start })); let a; try { a = o.getContext('2d').getImageData(0, 0, W, H).data } catch { a = null } const L = (x, y) => a ? a[(y * W + x) * 4] + a[(y * W + x) * 4 + 1] + a[(y * W + x) * 4 + 2] : 0; P = []; for (let i = 0; i < 260000 && P.length < 9000; i++) { const x = 8 + rnd(i * 2 + 1) * (W - 16) | 0, y = 8 + rnd(i * 2 + 7) * (H - 16) | 0, d = Math.abs(L(x, y) - L(x + 6, y)) + Math.abs(L(x, y) - L(x, y + 6)); if (d > 34) P.push([x, y]) } if (!P.length) for (let i = 0; i < 6000; i++) P.push([rnd(i) * W, rnd(i + .5) * H]); if (!MK.missing.length) spots.set(key, P) }
    e.page(p.b, later(e, p)); e.at(W / 2, H / 2, z, 0, () => e.at(-W / 2, -H / 2, 1, 0, () => { const left = e.mix(1, p.stay, f); if (left > 0) { c.save(); e.media(p.a, 0, 0, W, H, { at: p.start, alpha: left, gray: f * .7 }); c.restore() }
      const col = p.color || S.accent, end = p.stay ? 1 : 1 - e.clamp((T - p.sec + .8) / .8); for (let i = 0; i < p.count; i++) { const [x, y] = P[i % P.length], t0 = rnd(i * 3) * .9 * (.3 + .7 * y / H), k = T - t0; if (k <= 0) continue; const q = 1 - Math.exp(-k * 1.5), far = 60 + 620 * rnd(i * 7) ** 3, an = rnd(i * 11) * 6.28, X = x + (Math.cos(an) * .55 + p.way[0]) * far * q + 16 * Math.sin(k * 1.1 + i), Y = y + (Math.sin(an) * .4 + p.way[1]) * far * q + 12 * Math.cos(k * .9 + i * 2), s = 1.6 + 3.2 * rnd(i * 13); c.globalAlpha = Math.min(1, k * 5) * end * (.35 + .65 * rnd(i * 17)); c.fillStyle = i % 9 ? col : S.fg; c.fillRect(X, Y, s, s) } c.globalAlpha = 1 }));
  } });

page({ name: '掉格、雜訊換場', desc: '畫面錯位兩下，滿版白噪訊，再清出下一張', sec: 1.2,
  params: { ...AB(), power: [1, '錯位多大'], text: ['', '噪訊中縮進來的大字'], color: ['', '雜訊的顏色，空白是白'] },
  draw(e, p) {
    const { W, H, S, rnd, c } = e, x = (e.t - p.start) / p.sec; if (x < 0) return e.page(p.a); const f = Math.floor(e.t * 24), noise = (k, thin) => { for (let y = 0, i = 0; y < H; i++) { const h = thin * (3 + 9 * rnd(f * 31 + i)); let X = -rnd(f * 7 + i) * 300; while (X < W) { const j = X * .37 + i * 13 + f * 5, w = 24 + 260 * rnd(j) ** 2; if (rnd(j + 3) < k) { const g = 40 + 215 * rnd(j + 5) | 0; c.fillStyle = p.color || `rgb(${g},${g},${g})`; if (p.color) c.globalAlpha = g / 255; c.fillRect(X, y, w, h) } X += w } y += h } c.globalAlpha = 1 };
    if (x < .2) { const n = 9, h = H / n; e.rect(0, 0, W, H, '#000'); for (let i = 0; i < n; i++) e.clip(0, i * h, W, h + 1, () => e.at((rnd(f * 7 + i) - .5) * 360 * p.power * (rnd(f + i * 5) > .5 ? 1 : .08), 0, 1, 0, () => e.page(p.a, { at: p.start }))); noise(.12 + x, 1); return }
    if (x < .62) { e.rect(0, 0, W, H, '#0b0b0b'); noise(.92, 1); e.vignette(.85) } else { e.page(p.b, { at: Math.max(0, e.t - p.start - p.sec) }); const k = 1 - (x - .62) / .38; if (k > 0) { e.rect(0, 0, W, H, '#000', k * .55); noise(k * .6, .35 + k * .6) } }
    if (p.text && x > .35) { const q = e.P(p.start + p.sec * .35, .8); e.at(W / 2, H / 2, e.mix(5, 1, q), 0, () => e.text(p.text, 0, 0, { size: 230, max: W * .8, sp: .08, font: 'serif', stroke: '#000', lw: 14 })) }
  } });

page({ name: '閃白換場', desc: '光從一點爆開到全白，退掉就是下一頁', sec: 1.1,
  params: { ...AB('sample:1', 'sample:2'), at: [[.5, .5], '從哪裡爆開：[左右, 上下]'], mode: ['burst', 'burst 從一點爆開帶光芒 / wash 整面洗白'], color: ['#ffffff', '閃光的顏色；#000000 是壓黑'] },
  draw(e, p) {
    const { W, H, c } = e, x = e.lin(p.start, p.sec), up = e.clamp(x / .42), dn = e.clamp((x - .55) / .45), [r, g, b] = [1, 3, 5].map(i => parseInt(p.color.slice(i, i + 2), 16)), rgba = a => `rgba(${r},${g},${b},${a})`; x < .48 ? e.page(p.a, { at: Math.min(e.t, p.start + .2) }) : e.page(p.b, later(e, p)); if (!x || x >= 1) return;
    if (x >= .48) return e.rect(0, 0, W, H, p.color, 1 - e.EASE.cam(dn)); if (p.mode === 'wash') return e.rect(0, 0, W, H, p.color, up ** 1.4); const X = p.at[0] * W, Y = p.at[1] * H, R = 60 + 1500 * up ** 2.2;
    for (let i = 0; i < 7; i++) { const a = i * .9 + .35, L = R * (1.8 + (i % 3) * .5), k = .035 + .02 * (i % 2); c.beginPath(); c.moveTo(X, Y); c.lineTo(X + Math.cos(a - k) * L, Y + Math.sin(a - k) * L); c.lineTo(X + Math.cos(a + k) * L, Y + Math.sin(a + k) * L); const q = c.createRadialGradient(X, Y, 0, X, Y, L); q.addColorStop(0, rgba(.95)); q.addColorStop(1, rgba(0)); c.fillStyle = q; c.fill() }
    const q = c.createRadialGradient(X, Y, 0, X, Y, R * 1.25); q.addColorStop(0, rgba(1)); q.addColorStop(.55, rgba(1)); q.addColorStop(.75, rgba(.5)); q.addColorStop(1, rgba(0)); c.fillStyle = q; c.fillRect(0, 0, W, H); e.rect(0, 0, W, H, p.color, up ** 5);
  } });
}
