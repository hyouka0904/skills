// Page changes. All take a (the page before) and b (the page after).
{
const AB = (a = 'sample:0', b = 'sample:2') => ({ a: [a, '換之前的畫面'], b: [b, '換之後的畫面'] });
const pageDur = p => p.start + p.sec + 1.4, T0 = { start: 1, sec: .8 };
const page = m => MK.def({ group: '換頁', dur: pageDur, transition: {}, ...T0, ...m });

page({ name: '從下升起蓋住', desc: '新的一頁或卡片從下面升上來，舊的變暗',
  params: { ...AB(), card: [0, '0 是整頁蓋住；0.5 到 0.8 是升起一張這麼大的卡片'], dim: [.6, '舊頁變暗多少'], dir: ['up', 'up / down / left / right，往哪邊推進'] },
  draw(e, p) {
    const { W, H, S } = e, q = e.P(p.start, p.sec); e.page(p.a); e.rect(0, 0, W, H, '#000', p.dim * q); if (!q) return;
    const [dx, dy] = { up: [0, 1], down: [0, -1], left: [1, 0], right: [-1, 0] }[p.dir] || [0, 1];
    e.at(dx * (W + 90) * (1 - q), dy * (H + 90) * (1 - q), 1, 0, () => { if (p.card) { const w = W * p.card, h = H * p.card; e.frame(p.b, (W - w) / 2, (H - h) / 2, w, h, { at: 0, ...(e.t > p.start + p.sec ? { at: e.t - p.start - p.sec } : {}) }) } else { e.c.save(); e.c.shadowColor = 'rgba(0,0,0,.6)'; e.c.shadowBlur = 60 * (1 - q); e.rect(0, 0, W, H, S.bg); e.c.restore(); e.page(p.b, { at: Math.max(0, e.t - p.start - p.sec) }) } });
  } });

page({ name: '穿進去', desc: '推近畫面裡一個小東西，裡面就是下一頁', sec: 1.1,
  params: { ...AB(), spot: [[.5, .5, .06], '穿進哪裡：[左右, 上下, 大小]，都是 0 到 1'], shape: ['circle', 'circle 圓 / rect 方'] },
  draw(e, p) {
    const { W, H, S, mix } = e, q = e.io(p.start, p.sec), [sx, sy, sr] = p.spot, x = sx * W, y = sy * H, r0 = sr * W, far = Math.hypot(W, H) / 2 + 20, Z = (far / r0) ** q, r = r0 * Z, m = Math.min(1, q * 1.6), cx = mix(x, W / 2, m), cy = mix(y, H / 2, m);
    e.at(cx, cy, Z, 0, () => e.at(-x, -y, 1, 0, () => e.page(p.a)));
    if (!q) return e.circle(x, y, r0 * (1 + .06 * Math.sin(e.t * 5)), S.accent, e.P(p.start - .6, .3) * .9, 8);
    const bt = Math.max(0, e.t - p.start - p.sec), z = Math.max(.02, r / far), inner = () => e.at(cx, cy, mix(z, 1, q ** 3), 0, () => e.at(-W / 2, -H / 2, 1, 0, () => e.page(p.b, { at: bt })));
    e.alpha(Math.min(1, q * 8), () => { p.shape === 'rect' ? e.clip(cx - r, cy - r * .6, r * 2, r * 1.2, inner) : e.clipCircle(cx, cy, r, inner); if (q < 1) p.shape === 'rect' ? e.rect(cx - r, cy - r * .6, r * 2, r * 1.2, S.accent, 1, 0, 8) : e.circle(cx, cy, r, S.accent, 1, 8) });
  } });

page({ name: '縮出來', desc: '滿版畫面縮成一個框，露出外面的版面', transition: { gone: true },
  params: { a: ['sample:0', '會縮小的畫面'], b: ['bg', '外面的版面，bg 是風格的底'], box: [[.2, .12, .6, .6], '縮到哪裡：[左, 上, 寬, 高]，0 到 1'], text: ['', '框下面的字'], gone: [false, '縮到最後要不要消失'] },
  draw(e, p) {
    const { W, H, mix } = e, q = e.io(p.start, p.sec), [x, y, w, h] = p.box; e.page(p.b, { at: Math.max(0, e.t - p.start - p.sec) });
    if (!q) return e.page(p.a);
    const z = p.gone ? 1 - e.clamp(q * 2 - 1) ** 2 : 1, bw = mix(W, w * W, q) * z, bh = mix(H, h * H, q) * z, cx = mix(W / 2, (x + w / 2) * W, q), cy = mix(H / 2, (y + h / 2) * H, q);
    if (z > .01) e.frame(p.a, cx - bw / 2, cy - bh / 2, bw, bh); if (!p.gone) e.text(p.text, cx, (y + h) * H + 100, { size: 64, max: W * .8, alpha: e.P(p.start + p.sec * .8, .4) });
  } });

page({ name: '整排推過去', desc: '一頁頁往旁邊甩過去，停在下一頁', sec: .55, step: 1.2, dur: p => p.start + (p.pages.length ? p.pages.length - 1 : 1) * p.step + .8,
  params: { a: ['', '只推一次時的前一頁'], b: ['', '只推一次時的後一頁'], pages: [['sample:0', 'sample:1', 'sample:2', 'sample:3'], '一整排的畫面；有填 a 和 b 就不用'], dir: ['left', 'left / right / up / down'], size: [1, '1 是整頁；小於 1 像一排卡片'] },
  draw(e, p) {
    const { W, H } = e, l = p.a || p.b ? [p.a, p.b] : p.pages, at = u => { let s = 0; for (let i = 0; i < l.length - 1; i++) s += e.EASE.io(e.clamp((u - p.start - i * p.step) / p.sec)); return s };
    const o = at(e.t), v = o - at(e.t - 1 / 60), v0 = p.dir === 'up' || p.dir === 'down', s = p.dir === 'right' || p.dir === 'down' ? -1 : 1, w = W * p.size, h = H * p.size, gap = p.size < 1 ? 90 : 0, n = v > .012 ? 6 : 1;
    if (p.size < 1) e.bg();
    for (let j = 0; j < n; j++) e.alpha(1 / (j + 1), () => l.forEach((m, i) => { const k = (i - o + v * j / n * 1.2) * s; if (Math.abs(k) >= (p.size < 1 ? 2 : 1)) return; const x = (W - w) / 2 + (v0 ? 0 : k * (w + gap)), y = (H - h) / 2 + (v0 ? k * (h + gap) : 0), op = { at: Math.max(0, e.t - (i ? p.start + (i - 1) * p.step + p.sec : 0)), k: i }; if (p.a || p.b) op.at = i ? Math.max(0, e.t - p.start - p.sec) : e.t; p.size < 1 ? e.frame(m, x, y, w, h, { ...op, shadow: false }) : e.media(m, x, y, w, h, op) }));
  } });

page({ name: '章節字卡', desc: '整頁換成一張字卡，停一下再往下講', sec: 2.4, dur: p => p.start + p.sec + 1,
  params: { ...AB(), text: ['為什麼會這樣？', '大字'], sub: ['', '小字'], no: ['', '章節編號，例如 01'], color: ['', '字卡底色，空白用風格的底'] },
  draw(e, p) {
    const { W, H, S } = e, f = Math.min(.3, p.sec * .2), s = p.start, z = p.start + p.sec, ink = p.color ? MK.inkOn(p.color) : S.fg; e.t < s + p.sec / 2 ? e.page(p.a) : e.page(p.b, { at: Math.max(0, e.t - z) });
    const up = e.P(s, f), out = e.P(z - f, f); e.clip(0, H * (1 - up), W, H * (up - out), () => {
      if (p.color) e.rect(0, 0, W, H, p.color); else e.bg(); const q = e.P(s + f * .6, .5);
      e.text(p.no, W / 2, H * .27, { size: 70, color: p.color ? ink : S.accent, alpha: q }); e.text(p.text, W / 2, H * .5 + 50 * (1 - q), { size: 170, max: W * .84, color: ink, alpha: q });
      e.rect(W / 2 - 160 * q, H * .66, 320 * q, 8, p.color ? ink : S.accent); e.text(p.sub, W / 2, H * .75, { size: 54, max: W * .8, color: ink, alpha: e.P(s + f + .15, .4) * .8 });
    });
  } });

page({ name: '資料變講解圖', desc: '照片換成線稿，背景退掉，開始講解', sec: 1.1, dur: p => p.start + p.sec + (p.text ? 2 : 1.4),
  params: { a: ['sample:3', '照片或影片'], b: ['', '線稿；空白就自動從 a 描出來'], text: ['', '指著某處的名字'], spot: [[.52, .42], '名字指著哪裡，0 到 1'] },
  draw(e, p) {
    const { W, H, S } = e, q = e.io(p.start, p.sec), x = W * q; e.bg();
    if (q > 0) e.clip(0, 0, x, H, () => p.b ? e.page(p.b, { at: Math.max(0, e.t - p.start - p.sec) }) : e.c.drawImage(e.edges(p.a, JSON.stringify(p.a) + S.fg), 0, 0));
    e.clip(x, 0, W - x, H, () => e.page(p.a, { at: Math.min(e.t, p.start) })); if (q > 0 && q < 1) { e.rect(x - 5, 0, 10, H, S.accent); e.rect(x - 60, 0, 120, H, S.accent, .15) }
    const r = e.P(p.start + p.sec + .2, .5); if (p.text && r) { const [a, b] = [p.spot[0] * W, p.spot[1] * H], rt = a < W * .6; e.circle(a, b, 12, S.accent); e.line([[a, b], [a + (rt ? 220 : -220), b - 150]], r, S.accent, 6); e.tag(p.text, a + (rt ? 220 : -220), b - 150, { align: rt ? 'left' : 'right', p: e.clamp(r * 2 - 1), size: 52 }) }
  } });

page({ name: '主題物撲鏡頭', desc: '主題的東西飛向鏡頭遮滿畫面，再露出下一頁', sec: 1.8,
  params: { ...AB(), image: ['', '飛過來的東西，最好是透明背景的圖；空白用鈔票形狀'], count: [46, '數量'], size: [150, '大小'] },
  draw(e, p) {
    const { W, H, S, rnd } = e, x = e.clamp((e.t - p.start) / p.sec), half = .55, u0 = Math.min(1, x / half), q = e.clamp((x - half) / (1 - half));
    x < half ? e.page(p.a) : e.page(p.b, { at: Math.max(0, e.t - p.start - p.sec) }); if (!x || x >= 1) return;
    for (let i = 0; i < p.count; i++) { const v = e.clamp(u0 * 1.5 - rnd(i) * .5), z = v * v * 6.5 * (1 + q); if (z < .02) continue; const a = i * 2.4 + rnd(i), r = (.12 + .88 * Math.sqrt(i / p.count)) * 820, k = v + q * q * 5; e.at(W / 2 + Math.cos(a) * r * k, H / 2 + Math.sin(a) * r * .6 * k, z, a + v * 2 + q, () => { const w = p.size, h = w * .5; if (p.image) e.media(p.image, -w / 2, -w / 2, w, w, { fit: 'contain' }); else { e.rect(-w / 2, -h / 2, w, h, S.card); e.rect(-w / 2 + 8, -h / 2 + 8, w - 16, h - 16, S.accent, 1, 0, 3); e.circle(0, 0, h * .24, S.accent, 1, 4) } }) }
  } });

page({ name: '底色換掉', desc: '整個底色換掉，告訴觀眾進入另一段', sec: .7,
  params: { ...AB({ text: '輕鬆的部分' }, { text: '難的部分', bg: '#c8452f' }), color: ['', '掃過去的色條，空白用重點色'], dir: ['up', 'up / down / left / right'] },
  draw(e, p) {
    const { W, H, S } = e, col = p.color || S.accent, q = e.io(p.start, p.sec * .8), r = e.io(p.start + p.sec * .2, p.sec * .8), box = k => ({ up: [0, H * (1 - k), W, H * k], down: [0, 0, W, H * k], left: [W * (1 - k), 0, W * k, H], right: [0, 0, W * k, H] })[p.dir];
    e.page(p.a); e.rect(...box(q), col); e.clip(...box(r), () => e.page(p.b, { at: Math.max(0, e.t - p.start - p.sec) }));
  } });

page({ name: '碎成粒子', desc: '畫面從一邊碎掉飄散，露出後面', sec: 2.6,
  params: { a: ['sample:2', '會碎掉的畫面'], b: ['#000000', '後面的畫面'], cell: [30, '碎片大小'] },
  draw(e, p) {
    const { W, H, c, rnd } = e, x = e.clamp((e.t - p.start) / p.sec), n = p.cell; if (!x) return e.page(p.a); e.page(p.b, { at: Math.max(0, e.t - p.start - p.sec) }); if (x >= 1) return;
    const src = e.layer(g => g.page(p.a, { at: p.start })), k = x * 1.7;
    for (let j = 0; j * n < H; j++) for (let i = 0; i * n < W; i++) { const u = e.clamp((k - (1 - i * n / W) * .7 - j * n / H * .15 - rnd(i * 31 + j) * .2) / .6); if (u >= 1) continue; if (!u) { c.globalAlpha = 1; c.drawImage(src, i * n, j * n, n, n, i * n, j * n, n + .5, n + .5); continue } const z = n * (1 - u) * .75; c.globalAlpha = 1 - u; c.drawImage(src, i * n, j * n, n, n, i * n - u * 420 * rnd(i + j * 5) + n / 2 - z / 2, j * n + (rnd(i * 3 + j) - .6) * 380 * u + n / 2 - z / 2, z, z) } c.globalAlpha = 1;
  } });

page({ name: '掉格、雜訊換場', desc: '畫面錯位破碎幾格，換成下一張', sec: .5,
  params: { ...AB(), power: [1, '錯位多大'], color: ['', '雜訊條的顏色'] },
  draw(e, p) {
    const { W, H, S, rnd } = e, x = (e.t - p.start) / p.sec; if (x < 0) return e.page(p.a); if (x >= 1) return e.page(p.b, { at: e.t - p.start - p.sec });
    const f = Math.floor(e.t * 15), n = 12, h = H / n; e.rect(0, 0, W, H, '#000');
    for (let i = 0; i < n; i++) { const r = rnd(f * 7 + i); if (r < .1) continue; e.clip(0, i * h, W, h + 1, () => e.at((r - .5) * 420 * p.power * (rnd(f + i * 5) > .4 ? 1 : .1), 0, 1, 0, () => e.page(rnd(f * 3 + i) > x ? p.a : p.b, { at: rnd(f * 3 + i) > x ? p.start : 0 }))) }
    for (let i = 0; i < 5; i++) e.rect(rnd(f + i * 9) * W * .8, rnd(f * 5 + i) * H, 200 + 700 * rnd(f + i), 6 + 22 * rnd(i + f * 2), i % 2 ? p.color || S.accent : S.fg, .85);
  } });

page({ name: '閃白換場', desc: '越來越亮到全白，退出來就是下一頁', sec: .9,
  params: { ...AB(), color: ['#ffffff', '閃光的顏色；#000000 是壓黑'] },
  draw(e, p) { const x = e.clamp((e.t - p.start) / p.sec), m = .45; x < m ? e.page(p.a) : e.page(p.b, { at: Math.max(0, e.t - p.start - p.sec) }); if (x > 0 && x < 1) e.rect(0, 0, e.W, e.H, p.color, x < m ? (x / m) ** 2 : 1 - e.EASE.io((x - m) / (1 - m))) } });
}
