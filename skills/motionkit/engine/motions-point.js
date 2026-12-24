// Pointing at things: labels, zooms, highlights, camera moves. x and y of points are 0 to 1 of the picture.
{
const G = '指出重點';
MK.def({ name: '拉線標註', group: G, desc: '從部位拉線出來，標上名字', sec: .5, step: .8,
  params: { image: ['shipline', '底圖；疊在自己的影片上時填 none'], fit: ['contain', 'contain 完整 / cover 滿版'], points: [[{ at: [.51, .4], to: [.3, .2], text: '駕駛艙' }, { at: [.64, .47], to: [.8, .24], text: '煙囪' }, { at: [.72, .66], to: [.84, .86], text: '船身' }, { at: [.36, .76], to: [.18, .88], text: '船底' }], '每個：at 部位、to 名字的位置、text'], size: [52, '字的大小'], focus: [false, '講到新的時，舊的變淡'] },
  dur: p => p.start + p.points.length * p.step + p.sec + 1.5,
  draw(e, p) {
    const { W, H, S } = e; e.media(p.image, 0, 0, W, H, { fit: p.fit });
    p.points.forEach((o, i) => { const s = p.start + i * p.step, q = e.P(s, p.sec); if (!q) return; const x = o.at[0] * W, y = o.at[1] * H, a = o.to[0] * W, b = o.to[1] * H, old = p.focus && i < p.points.length - 1 ? 1 - .7 * e.P(s + p.step, .3) : 1; e.alpha(old, () => { e.circle(x, y, 14 * Math.min(1, q * 2), S.accent); e.circle(x, y, 14 + 40 * q, S.accent, 1 - q, 5); e.line([[x, y], [a, b]], q * 1.5, S.accent, 6); e.tag(o.text, a, b, { p: e.clamp(q * 2.2 - 1.2), size: p.size, align: a > x + 60 ? 'left' : a < x - 60 ? 'right' : 'center' }) }) });
  } });

MK.def({ name: '局部放大圈', group: G, desc: '圈住一小塊，拉線到旁邊放大看', sec: .7,
  params: { image: ['sample:3', '底圖'], fit: ['cover', 'contain / cover'], spot: [[.6, .47, .07], '圈哪裡：[左右, 上下, 半徑]'], to: [[.24, .4, .19], '放大圈的位置和半徑'], detail: ['', '放大圈裡換成另一張圖；空白就放大原圖'], text: ['', '說明'] },
  dur: p => p.start + p.sec * 2 + 2,
  draw(e, p) {
    const { W, H, S } = e, base = () => e.media(p.image, 0, 0, W, H, { fit: p.fit }), [x, y, r] = [p.spot[0] * W, p.spot[1] * H, p.spot[2] * W], [X, Y, R] = [p.to[0] * W, p.to[1] * H, p.to[2] * W], a = e.P(p.start, .4), q = e.P(p.start + .4, p.sec); base(); e.rect(0, 0, W, H, '#000', .45 * q);
    if (q) e.clipCircle(x, y, r, base); e.circle(x, y, r, S.accent, 1, 8, a); if (!q) return; const an = Math.atan2(Y - y, X - x), rr = R * q, cx = e.mix(x, X, q), cy = e.mix(y, Y, q);
    e.line([[x + Math.cos(an) * r, y + Math.sin(an) * r], [cx - Math.cos(an) * rr, cy - Math.sin(an) * rr]], 1, S.accent, 6); e.circle(cx, cy, rr, S.bg);
    e.clipCircle(cx, cy, rr, () => p.detail ? e.media(p.detail, cx - rr, cy - rr, rr * 2, rr * 2) : e.at(cx, cy, rr / r, 0, () => e.at(-x, -y, 1, 0, base))); e.circle(cx, cy, rr, S.accent, 1, 10); e.text(p.text, X, Math.min(H - 60, Y + R + 80), { size: 60, max: Math.min(X, W - X) * 1.9, alpha: e.P(p.start + .4 + p.sec, .4), color: '#fff' });
  } });

MK.def({ name: '只亮一個', group: G, desc: '其他變暗，只亮要講的那一個', sec: .6, start: 1,
  params: { items: [['sample:0', 'sample:1', 'sample:2', 'sample:3', 'sample:1', 'sample:0', 'sample:3', 'sample:2'], '一排圖片'], pick: [6, '亮第幾個，從 1 開始'], image: ['', '改成在一張圖上亮一塊時填這張圖'], box: [[.4, .3, .2, .3], '亮哪一塊：[左, 上, 寬, 高]'], text: ['就是這個', '說明'] },
  dur: p => p.start + p.sec + 2,
  draw(e, p) {
    const { W, H, S } = e, q = e.P(p.start, p.sec), r = e.P(p.start + p.sec * .6, .4);
    if (p.image) { const im = () => e.media(p.image, 0, 0, W, H), [x, y, w, h] = [p.box[0] * W, p.box[1] * H, p.box[2] * W, p.box[3] * H]; im(); e.rect(0, 0, W, H, '#000', .72 * q); e.clip(x, y, w, h, im, 12); e.rect(x, y, w, h, S.accent, q, 12, 8); if (r) e.tag(p.text, x + w / 2, y + h + 70 > H - 40 ? y - 70 : y + h + 70, { size: 56, p: r }); return }
    const g = e.grid(p.items.length, 120, 110, W - 240, H - 260, 50), k = Math.min(p.items.length, Math.max(1, p.pick)) - 1; p.items.forEach((it, i) => i !== k && e.alpha(1 - .82 * q, () => e.thing(it, g[i].x, g[i].y, g[i].w, g[i].h, { k: i })));
    const o = g[k], z = 1 + .28 * q; e.at(o.x + o.w / 2, o.y + o.h / 2, z, 0, () => { e.thing(p.items[k], -o.w / 2, -o.h / 2, o.w, o.h, { k }); e.rect(-o.w / 2 - 8, -o.h / 2 - 8, o.w + 16, o.h + 16, S.accent, q, 4, 9) }); if (r) e.tag(p.text, o.x + o.w / 2, Math.min(H - 60, o.y + o.h / 2 + o.h * z / 2 + 60), { size: 54, p: r });
  } });

const pathLen = new Map(), measurePath = d => { if (!pathLen.has(d)) { const n = document.createElementNS('http://www.w3.org/2000/svg', 'path'); n.setAttribute('d', d); pathLen.set(d, [n.getTotalLength(), new Path2D(d)]) } return pathLen.get(d) };
MK.def({ name: '線條自己畫出來', group: G, desc: '流程、路線或輪廓，一筆一筆自己畫', sec: .6, step: 1.1,
  params: { nodes: [[{ at: [.2, .6], text: '買進' }, { at: [.5, .34], text: '整理' }, { at: [.8, .62], text: '賣出' }], '流程的圓：at 和 text'], paths: [[], '改畫自己的線：SVG path 字串清單'], view: [[1920, 1080], 'paths 用的畫布大小'], width: [10, '線的粗細'], image: ['none', '底圖'] },
  dur: p => p.start + (p.paths.length || p.nodes.length) * p.step + p.sec + 1,
  draw(e, p) {
    const { W, H, S, c } = e; e.media(p.image, 0, 0, W, H);
    if (p.paths.length) { const z = Math.min(W / p.view[0], H / p.view[1]); return e.at((W - p.view[0] * z) / 2, (H - p.view[1] * z) / 2, z, 0, () => p.paths.forEach((d, i) => { const q = e.io(p.start + i * p.step, Math.max(p.sec, p.step)); if (!q) return; const [len, P2] = measurePath(d); c.save(); c.strokeStyle = i === p.paths.length - 1 && i ? S.accent : S.fg; c.lineWidth = p.width / z; c.lineCap = c.lineJoin = 'round'; c.setLineDash([len * q, len + 10]); c.stroke(P2); c.restore() })) }
    const r = Math.min(150, W * .36 / p.nodes.length + 30); p.nodes.forEach((n, i) => { const s = p.start + i * p.step, x = n.at[0] * W, y = n.at[1] * H, last = i === p.nodes.length - 1, col = last ? S.accent : S.fg; e.circle(x, y, r, col, 1, p.width, e.P(s, p.sec)); e.text(n.text, x, y + 4, { size: 64, max: r * 1.7, color: col, alpha: e.P(s + p.sec * .5, .3) }); if (!last) { const m = p.nodes[i + 1], a = Math.atan2(m.at[1] * H - y, m.at[0] * W - x), D = Math.hypot(m.at[0] * W - x, m.at[1] * H - y); e.line([[x + Math.cos(a) * (r + 14), y + Math.sin(a) * (r + 14)], [x + Math.cos(a) * (D - r - 34), y + Math.sin(a) * (D - r - 34)]], e.P(s + p.sec, Math.max(.2, p.step - p.sec)), S.fg, p.width, { arrow: true }) } });
  } });

MK.def({ name: '東西沿箭頭流動', group: G, desc: '錢、水、電或資料沿著路線一直跑', sec: .8,
  params: { nodes: [[{ at: [.5, .2], text: '甲' }, { at: [.78, .76], text: '乙' }, { at: [.22, .76], text: '丙' }], '站點：at、text，也可以有 image'], links: [[[0, 1], [1, 2], [2, 0]], '從第幾個到第幾個，從 0 開始'], token: ['$', '流動的字或圖片檔'], speed: [.45, '每秒跑幾趟'], count: [2, '每條線上同時幾個'], image: ['none', '底圖'], hold: [4, '跑幾秒'] },
  dur: p => p.start + p.sec + p.hold,
  draw(e, p) {
    const { W, H, S } = e, q = e.P(p.start, p.sec), pt = i => [p.nodes[i].at[0] * W, p.nodes[i].at[1] * H], r = 112; e.media(p.image, 0, 0, W, H); const run = e.t - p.start - p.sec;
    p.links.forEach(([a, b], k) => { const A = pt(a), B = pt(b), an = Math.atan2(B[1] - A[1], B[0] - A[0]), s = [A[0] + Math.cos(an) * r, A[1] + Math.sin(an) * r], z = [B[0] - Math.cos(an) * (r + 24), B[1] - Math.sin(an) * (r + 24)]; e.line([s, z], q, S.dim, 8, { arrow: true }); if (run > 0) for (let j = 0; j < p.count; j++) { const u = run * p.speed - j / p.count; if (u < 0) continue; const f = u % 1, x = e.mix(s[0], z[0], f), y = e.mix(s[1], z[1], f), g = Math.min(1, f * 8, (1 - f) * 8); e.at(x, y, g, 0, () => { if (typeof p.token === 'object') return e.media(p.token, -50, -50, 100, 100, { fit: 'contain' }); e.circle(0, 0, 44, S.accent); e.text(p.token, 0, 3, { size: 50, max: 72, color: MK.inkOn(S.accent) }) }) } });
    p.nodes.forEach((n, i) => { const [x, y] = pt(i), z = e.P(p.start * .5 + i * .12, .4, e.EASE.pop); e.at(x, y, z, 0, () => { if (n.image) { e.clipCircle(0, 0, r - 6, () => e.media(n.image, -r, -r, r * 2, r * 2)); e.circle(0, 0, r - 6, S.fg, 1, 8); e.text(n.text, 0, r + 46, { size: 48 }) } else { e.circle(0, 0, r - 6, S.fg); e.text(n.text, 0, 4, { size: 76, max: r * 1.6, color: S.bg }) } }) });
  } });

MK.def({ name: '變紅警告', group: G, desc: '平常的顏色突然變紅，一閃一閃', sec: .25, start: 1.6,
  params: { image: ['sample:2', '畫面'], text: ['太近了', '警告的字'], spot: [[], '只圈一處：[左右, 上下, 半徑]，空白是整個畫面'], blink: [2, '每秒閃幾下'] },
  dur: p => p.start + 2.8,
  draw(e, p) {
    const { W, H, S, c } = e, q = e.P(p.start, p.sec), on = .5 + .5 * Math.cos((e.t - p.start) * Math.PI * 2 * p.blink); e.media(p.image, 0, 0, W, H); if (!q) return;
    if (p.spot.length) { const [x, y, r] = [p.spot[0] * W, p.spot[1] * H, p.spot[2] * W]; e.circle(x, y, r, S.warn, .35 * q * on); e.circle(x, y, r, S.warn, q, 10); e.circle(x, y, r * (1 + ((e.t - p.start) * p.blink / 2 % 1) * .5), S.warn, 1 - (e.t - p.start) * p.blink / 2 % 1, 6) } else { c.save(); c.globalCompositeOperation = 'multiply'; e.rect(0, 0, W, H, S.warn, .85 * q); c.restore(); e.rect(20, 20, W - 40, H - 40, S.warn, on, 0, 40) }
    if (p.text) e.at(W / 2, p.spot.length ? H * .88 : H / 2, 1 + .3 * (1 - q), 0, () => e.text(p.text, 0, 0, { size: p.spot.length ? 100 : 220, max: W * .84, color: '#fff', stroke: S.warn, lw: 26, alpha: q })), e.text(p.text, W / 2, p.spot.length ? H * .88 : H / 2, { size: p.spot.length ? 100 : 220, max: W * .84, color: '#fff', alpha: q });
  } });

MK.def({ name: '目錄點亮', group: G, desc: '回到目錄，點亮現在講的那一項', sec: .5, step: 1.2,
  params: { items: [[{ label: '造雪' }, { label: '裝備' }, { label: '技術' }, { label: '下山' }], 'label，也可以有 image'], now: [0, '只點亮第幾項；0 是一項項輪流亮'], done: [true, '講過的留下打勾'], title: ['', '標題'] },
  dur: p => p.start + (p.now ? 1 : p.items.length) * p.step + .8,
  draw(e, p) {
    const { W, H, S } = e, n = p.items.length, gap = (W - 160) / n, r = Math.min(gap * .34, 170), y = H * .47, cur = p.now ? (e.t >= p.start ? p.now - 1 : p.now - 2) : Math.min(n - 1, Math.floor((e.t - p.start) / p.step)), since = p.now ? e.t - p.start : e.t - p.start - cur * p.step; e.text(p.title, W / 2, H * .14, { size: 80, max: W * .8 });
    if (n > 1) e.line([[80 + gap / 2, y], [W - 80 - gap / 2, y]], 1, S.dim, 6);
    p.items.forEach((it, i) => { const x = 80 + gap * (i + .5), q = i === cur ? e.EASE.out(e.clamp(since / p.sec)) : 0, past = i < cur, R = r * (1 + .14 * q); e.circle(x, y, R + 12, S.bg); if (it.image) { e.clipCircle(x, y, R, () => e.media(it.image, x - R, y - R, R * 2, R * 2, { alpha: i === cur ? .35 + .65 * q : .35 })); e.circle(x, y, R, i === cur ? S.accent : S.dim, 1, 10) } else { e.circle(x, y, R, S.dim); e.circle(x, y, R * (q ? 1 : 0), S.accent, q); e.text(past && p.done ? '✓' : i + 1, x, y + 4, { size: R * .9, color: q ? MK.inkOn(S.accent) : S.bg }) } e.text(it.label ?? it, x, y + r + 100, { size: 60, max: gap * .9, color: i === cur ? S.fg : S.dim }); e.rect(x - gap * .3 * q, y + r + 146, gap * .6 * q, 8, S.accent) });
  } });

MK.def({ name: '從一群選一個放大', group: G, desc: '從一整面裡挑一個，放大變成主角', sec: .8, start: 1,
  params: { items: [['sample:0', 'sample:1', 'sample:2', 'sample:3'], '圖片；不夠會重複'], count: [24, '一整面有幾個'], pick: [10, '挑第幾個，從 1 開始'], b: ['', '放大後換成的畫面，空白就用挑到的圖'], text: ['', '說明'] },
  dur: p => p.start + p.sec * 1.5 + 2,
  draw(e, p) {
    const { W, H, S, mix } = e, g = e.grid(p.count, 40, 40, W - 80, H - 80, 24), k = Math.min(p.count, Math.max(1, p.pick)) - 1, it = i => p.items[i % p.items.length], a = e.P(p.start, .35), q = e.io(p.start + .45, p.sec);
    g.forEach((o, i) => i !== k && e.alpha(1 - .75 * a - .25 * q, () => e.thing(it(i), o.x, o.y, o.w, o.h, { k: i, shadow: false }))); const o = g[k], x = mix(o.x, 0, q), y = mix(o.y, 0, q), w = mix(o.w, W, q), h = mix(o.h, H, q);
    e.media(q > .5 && p.b ? p.b : it(k)?.image ?? it(k), x, y, w, h, { k }); if (q > 0 && p.b && q <= .5) e.media(p.b, x, y, w, h, { alpha: q * 2 }); e.rect(x, y, w, h, S.accent, a * (1 - q ** 6), 0, 12); const r = e.P(p.start + .6 + p.sec, .5); if (p.text && r) e.tag(p.text, 100, H - 130, { align: 'left', size: 76, p: r, max: W - 200 });
  } });

MK.def({ name: '大圖上走鏡頭', group: G, desc: '一張大圖講完，鏡頭在上面移動停靠', sec: 1.1, step: 2.2, start: 1.2,
  params: { image: ['', '一張大圖（地圖、結構圖）；空白就用 cards 排成一條路'], stops: [[[.25, .3, 2.6], [.7, .35, 2.6], [.5, .75, 2.2], [.5, .5, 1]], '用大圖時的停靠點：[左右, 上下, 放大倍數]'], cards: [[{ image: 'sample:0', label: '步驟一' }, { image: 'sample:1', label: '步驟二' }, { image: 'sample:2', label: '步驟三' }, { image: 'sample:3', label: '步驟四' }], '沒有大圖時的卡片'], out: [true, 'cards 最後要不要拉遠看全部'] },
  dur: p => p.start + ((p.image ? p.stops.length : p.cards.length + (p.out ? 1 : 0)) - 1) * p.step + p.sec + .8,
  draw(e, p) {
    const { W, H, S, mix } = e, cam = st => { let v = st[0]; for (let i = 1; i < st.length; i++) { const q = e.io(p.start + (i - 1) * p.step, p.sec); if (!q) break; const z = v[2] * (st[i][2] / v[2]) ** q; v = [mix(v[0], st[i][0], q), mix(v[1], st[i][1], q), z] } return v };
    if (p.image) { const [x, y, z] = cam(p.stops), lim = v => z <= 1 ? .5 : Math.max(.5 / z, Math.min(1 - .5 / z, v)); return e.at(W / 2, H / 2, z, 0, () => e.media(p.image, -lim(x) * W, -lim(y) * H, W, H)) }
    const pos = p.cards.map((_, i) => [i * 1500, i % 2 ? 420 : -420]), n = pos.length, w = 1000, h = 562, st = pos.map(q => [...q, 1.15]); if (p.out) st.push([(n - 1) * 750, 0, Math.min(1, W / ((n - 1) * 1500 + 1300), H / 1700)]); const [x, y, z] = cam(st);
    e.at(W / 2 - x * z, H / 2 - y * z, z, 0, () => { e.line(pos, 1, S.dim, 16, { dash: [40, 28] }); p.cards.forEach((it, i) => { e.frame(it.image ?? it, pos[i][0] - w / 2, pos[i][1] - h / 2 - 30, w, h, { k: i }); e.text(it.label, pos[i][0], pos[i][1] + h / 2 + 50, { size: 76, max: w }) }) });
  } });
}
