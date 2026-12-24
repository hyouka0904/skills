// Things arriving, multiplying and changing.
{
const G = '東西出場和變化', lab = i => typeof i === 'object' && i ? i.label || (i.image !== undefined ? '' : i.text) : '';
MK.def({ name: '主角登場', group: G, desc: '主角滑入、落下或浮出，停到定位，影子跟著出現', sec: .9,
  params: { image: ['ship', '主角的圖，最好透明背景'], from: ['left', 'left / right / top / bottom / fade / pop'], size: [.6, '佔畫面高度多少'], text: ['', '名字'], shadow: [true, '要不要影子'] },
  dur: p => p.start + p.sec + 1.8,
  draw(e, p) {
    const { W, H, S } = e, q = p.from === 'pop' ? e.P(p.start, p.sec, e.EASE.pop) : e.P(p.start, p.sec); if (e.t < p.start) return;
    const h = H * p.size, w = h * 16 / 9, cy = H * (p.text ? .45 : .5), [dx, dy] = { left: [-1, 0], right: [1, 0], top: [0, -1], bottom: [0, 1] }[p.from] || [0, 0];
    if (p.shadow) e.at(W / 2, cy + h * .33, [1, .1], 0, () => e.circle(0, 0, w * .32 * q, '#000', .45 * q));
    const float = Math.sin(Math.max(0, e.t - p.start - p.sec) * 1.6) * 6;
    e.alpha(p.from === 'fade' || p.from === 'pop' ? q * 2 : 1, () => e.at(W / 2 + dx * W * (1 - q), cy + dy * H * (1 - q) + float, p.from === 'pop' ? q : 1, 0, () => e.media(p.image, -w / 2, -h / 2, w, h, { fit: 'contain' })));
    const r = e.P(p.start + p.sec, .5); if (r) e.text(p.text, W / 2, H * .86 + 30 * (1 - r), { size: 84, max: W * .8, alpha: r });
  } });

MK.def({ name: '列舉很多', group: G, desc: '一個接一個冒出來，越來越密，排滿畫面', sec: .3, step: .4,
  params: { items: [['第一家倒了', '又一家', '還有這家', '欠錢不還', '押金沒退', '人去樓空', '已經上百家'], '文字或圖片清單'], mode: ['tape', 'tape 斜斜的長條 / grid 排整齊 / pile 隨意疊成一堆'], faster: [.82, '間隔每次乘多少，1 是一樣快'], repeat: [2, 'tape 上每條重複幾次文字'] },
  dur: p => { let s = 0; for (let i = 1; i < p.items.length; i++) s += Math.max(.07, p.step * p.faster ** (i - 1)); return p.start + s + p.sec + 1.5 },
  draw(e, p) {
    const { W, H, S, rnd } = e, n = p.items.length; let s = p.start; const cell = e.grid(n, 110, 90, W - 220, H - 180);
    p.items.forEach((it, i) => {
      if (i) s += Math.max(.07, p.step * p.faster ** (i - 1)); const q = e.P(s, p.sec); if (!q) return; const last = i === n - 1;
      if (p.mode === 'tape') { const y = H * (.5 + (((i * 5) % n) / Math.max(1, n - 1) - .5) * .84), col = last || i % 3 === 2 ? S.accent : S.card; e.at(W / 2 + (i % 2 ? 1 : -1) * W * 1.1 * (1 - q), y, 1, (rnd(i + 2) - .5) * .32, () => { e.c.shadowColor = 'rgba(0,0,0,.35)'; e.c.shadowBlur = 18; e.rect(-W * .7, -72, W * 1.4, 144, col); e.c.shadowBlur = 0; const tx = lab(it) || it; for (let k = 0; k < p.repeat; k++) e.text(tx, (k - (p.repeat - 1) / 2) * W / p.repeat, 4, { size: 88, max: W / p.repeat * .85, color: MK.inkOn(col) }) }) }
      else if (p.mode === 'pile') { const w = n > 8 ? 520 : 680, h = w * 9 / 16, a = i * 2.4, r = Math.sqrt(i / n); e.at(W / 2 + Math.cos(a) * r * W * .33, H / 2 + Math.sin(a) * r * H * .27, e.mix(1.5, 1, q), (rnd(i) - .5) * .3, () => e.alpha(q * 2, () => e.thing(it, -w / 2, -h / 2, w, h, { k: i }))) }
      else { const g = cell[i], cap = lab(it) && it.image !== undefined; e.at(g.x + g.w / 2, g.y + g.h / 2, .6 + .4 * q, 0, () => e.alpha(q * 1.5, () => { e.thing(it, -g.w / 2, -g.h / 2, g.w, g.h, { k: i }); if (cap) e.tag(lab(it), 0, g.h / 2 - 34, { size: Math.min(40, g.h * .14), max: g.w }) })) }
    });
  } });

MK.def({ name: '圓圖彈出', group: G, desc: '圓形小圖一個接一個冒出來，常當目錄', sec: .5, step: .4,
  params: { items: [[{ image: 'sample:0', label: '第一項' }, { image: 'sample:1', label: '第二項' }, { image: 'sample:2', label: '第三項' }, { image: 'sample:3', label: '第四項' }], '每個有 image 和 label'], title: ['', '上面的標題'] },
  dur: p => p.start + p.items.length * p.step + p.sec + 1.5,
  draw(e, p) {
    const { W, H, S } = e, n = p.items.length, gap = (W - 160) / n, r = Math.min(gap * .4, 230), y = H * (p.title ? .52 : .46); e.text(p.title, W / 2, H * .15, { size: 84, max: W * .8, alpha: e.P(p.start, .4) });
    p.items.forEach((it, i) => { const s = p.start + i * p.step, q = e.P(s, p.sec, e.EASE.pop), x = 80 + gap * (i + .5); if (e.t < s) return; e.at(x, y, q, 0, () => { e.clipCircle(0, 0, r, () => e.media(it.image ?? it, -r * 1.02, -r * 1.02, r * 2.04, r * 2.04, { k: i })); e.circle(0, 0, r, S.accent, 1, 10) }); e.text(lab(it), x, y + r + 80, { size: 54, max: gap * .92, alpha: e.P(s + p.sec * .6, .3) }) });
  } });

MK.def({ name: '拉開對比', group: G, desc: '一張往旁邊拉開，露出另一張並排比', sec: .8,
  params: { left: [{ image: 'sample:0', label: '之前' }, 'image 和 label'], right: [{ image: 'sample:2', label: '之後' }, 'image 和 label'], focus: ['', 'left 或 right：另一邊會變暗'], text: ['', '最後的結論'] , vs: ['', '中間的字，例如 VS'] },
  start: 1, dur: p => p.start + p.sec + (p.focus || p.text ? 3 : 1.6),
  draw(e, p) {
    const { W, H, S, mix } = e, q = e.io(p.start, p.sec), gap = 40 * q, w = 860, h = 620, y = p.text ? 130 : 180, lx = mix((W - w) / 2, (W - gap) / 2 - w, q), rx = lx + w * q + gap, f = e.P(p.start + p.sec + .6, .5), fade = s => p.focus && p.focus !== s ? 1 - .72 * f : 1;
    e.clip(rx, 0, W, H, () => e.alpha(fade("right"), () => e.frame(p.right.image ?? p.right, rx, y, w, h, { shadow: false })));
    const cover = () => e.alpha(1, () => { e.frame(p.left.image ?? p.left, lx, y, w, h, { shadow: false }); if (p.focus === 'right') e.rect(lx, y, w, h, S.bg, .72 * f) }); cover();
    if (q <= 0) return e.text(p.left.label, lx + w / 2, y + h + 80, { size: 64, max: w });
    e.text(p.left.label, lx + w / 2, y + h + 80, { size: 64, max: w, alpha: fade('left'), color: p.focus === 'left' ? S.accent : S.fg }); e.text(p.right.label, rx + w / 2, y + h + 80, { size: 64, max: w, alpha: (q * 2 - 1) * fade('right'), color: p.focus === 'left' ? S.fg : S.accent });
    if (p.vs) e.at(W / 2, y + h / 2, e.P(p.start + p.sec, .4, e.EASE.pop), 0, () => { e.circle(0, 0, 80, S.accent); e.text(p.vs, 0, 4, { size: 64, color: MK.inkOn(S.accent), max: 130 }) }); if (p.text) e.text(p.text, W / 2, H - 90, { size: 72, max: W * .86, color: S.accent, alpha: e.P(p.start + p.sec + 1, .5) });
  } });

MK.def({ name: '零件逐個加', group: G, desc: '從最基本的開始，一次裝上一個零件', sec: .6, step: 1.1,
  params: { parts: [[{ color: '#f2f5f7', box: [.22, .62, .56, .2], label: '船身' }, { color: '#66717c', box: [.4, .38, .18, .24], label: '船艙' }, { color: '#2fb6c3', box: [.62, .48, .1, .14], label: '貨櫃', from: 'right' }, { color: '#ff6b3d', box: [.47, .16, .035, .22], label: '煙囪' }], '每個零件：image 或 color、box [左,上,寬,高]（0 到 1）、label、from（top/left/right/bottom）'], base: ['', '一開始就在的底圖'] },
  dur: p => p.start + p.parts.length * p.step + 1.4,
  draw(e, p) {
    const { W, H, S } = e; if (p.base) e.media(p.base, 0, 0, W, H, { fit: 'contain' });
    p.parts.forEach((a, i) => { const s = p.start + i * p.step, q = e.P(s, p.sec); if (!q) return; const [x, y, w, h] = a.box || [0, 0, 1, 1], [dx, dy] = { top: [0, -.35], left: [-.35, 0], right: [.35, 0], bottom: [0, .35] }[a.from || (i ? 'top' : 'bottom')], X = (x + dx * (1 - q)) * W, Y = (y + dy * (1 - q)) * H;
      e.alpha(q * 1.6, () => { a.image !== undefined ? e.media(a.image, X, Y, w * W, h * H, { fit: a.fit || 'contain' }) : e.rect(X, Y, w * W, h * H, a.color || S.dim, 1, 10); const g = e.P(s + p.sec * .8, .5); if (g > 0 && g < 1) e.rect(X - 12 * g, Y - 12 * g, w * W + 24 * g, h * H + 24 * g, S.accent, 1 - g, 12, 6) });
      if (a.label) { const r = e.P(s + p.sec * .7, .35), now = i === p.parts.length - 1 ? 1 : 1 - e.P(s + p.step + p.sec * .5, .3); e.text(a.label, W / 2, H * .93, { size: 70, max: W * .8, alpha: r * now, color: S.accent }) } });
  } });

MK.def({ name: '長出外殼', group: G, desc: '外殼合上或打開，裡面和外面互相換', sec: 1, start: .8,
  params: { inside: ['', '裡面的圖，空白用示範圖'], outside: ['', '外殼的圖，會從中間切成左右兩半'], mode: ['off', 'off 打開外殼 / on 合上外殼 / both 先合上再打開'], glass: [0, '大於 0：外殼不移動，只變透明到這個程度，例如 0.2'], text: [['外面看到的', '裡面的原理'], '兩種狀態的說明'] },
  dur: p => p.start + p.sec * (p.mode === 'both' ? 2 : 1) + (p.mode === 'both' ? 3 : 1.8),
  draw(e, p) {
    const { W, H, S, c } = e, a = e.io(p.start, p.sec), b = e.io(p.start + p.sec + 1.4, p.sec), shut = p.mode === 'on' ? a : p.mode === 'both' ? a - b : 1 - a, cy = H * .46;
    const inner = () => { if (p.inside) return e.media(p.inside, 0, 0, W, H, { fit: 'contain' }); e.circle(W / 2, cy, 120, S.accent); for (let i = 0; i < 8; i++) e.at(W / 2, cy, 1, i * Math.PI / 4 + e.t, () => e.rect(120, -26, 60, 52, S.accent)); e.circle(W / 2, cy, 44, S.bg) };
    const outer = () => { if (p.outside) return e.media(p.outside, 0, 0, W, H, { fit: 'contain' }); e.circle(W / 2, cy, 330, S.card); e.rect(W / 2 - 330, cy - 22, 660, 44, S.dim); e.circle(W / 2, cy, 330, S.dim, 1, 12) };
    inner(); if (p.glass) e.alpha(e.mix(p.glass, 1, shut), outer); else if (shut > .001) [-1, 1].forEach(d => e.at(d * (1 - shut) * W * .62, 0, 1, 0, () => e.alpha(shut * 3, () => e.clip(d < 0 ? 0 : W / 2, 0, W / 2, H, outer))));
    const [o, i] = p.text || []; e.text(o, W / 2, H * .92, { size: 64, alpha: shut * 2 - 1, max: W * .8 }); e.text(i, W / 2, H * .92, { size: 64, alpha: 1 - shut * 2, color: S.accent, max: W * .8 });
  } });

MK.def({ name: '沿長軸拆開', group: G, desc: '各層沿著一條軸拉開，看到每一節', sec: .9, start: .8,
  params: { parts: [[{ label: '鏡頭', w: 1 }, { label: '感光', w: .6 }, { label: '放大', w: 1.5 }, { label: '螢幕', w: .5 }, { label: '目鏡', w: 1.1 }], '每節：label、w 寬度比例、image 或 color'], gap: [70, '拉開後的間隔'], close: [false, '最後要不要合回去'], height: [300, '高度'] },
  dur: p => p.start + p.sec + p.parts.length * .15 + 2 + (p.close ? p.sec + .6 : 0),
  draw(e, p) {
    const { W, H, S } = e, n = p.parts.length, z = e.d - p.sec - .5, q = e.io(p.start, p.sec) - (p.close ? e.io(z, p.sec) : 0), tw = p.parts.reduce((s, a) => s + (a.w || 1), 0), room = W * .84 - p.gap * (n - 1), u = Math.min(260, room / tw), cols = [S.card, S.accent, S.dim, S.warn, S.fg]; let x = (W - tw * u - p.gap * (n - 1) * q) / 2; const cy = H / 2, h = p.height;
    e.line([[x - 60 * q, cy], [W - x + 60 * q, cy]], q, S.dim, 4, { dash: [18, 14] });
    p.parts.forEach((a, i) => { const w = (a.w || 1) * u, up = i % 2 ? 1 : -1, r = e.clamp(q * 3 - 2) * e.P(p.start + p.sec * .7 + i * .15, .4); a.image !== undefined ? e.media(a.image, x, cy - h / 2, w, h, { fit: 'fill' }) : (e.rect(x, cy - h / 2, w, h, a.color || cols[i % 5], 1, 14), e.rect(x + w * .1, cy - h / 2 + 18, w * .12, h - 36, '#fff', .18, 8)); const y0 = cy + up * (h / 2 + 12), y1 = cy + up * (h / 2 + 110); e.line([[x + w / 2, y0], [x + w / 2, y1]], r, S.accent, 5); e.text(a.label, x + w / 2, y1 + up * 46, { size: 54, alpha: r, max: (w + p.gap) * 1.9 }); x += w + p.gap * q });
  } });

MK.def({ name: '講完縮到角落', group: G, desc: '講完的圖縮小排到旁邊，空出位置講下一個', sec: .6, step: 2,
  params: { items: [[{ image: 'sample:0', label: '第一種' }, { image: 'sample:1', label: '第二種' }, { image: 'sample:2', label: '第三種' }], 'image 和 label'], side: ['right', 'right / left'], last: [true, '最後一個也要縮過去嗎'] },
  dur: p => p.start + p.items.length * p.step + (p.last ? .8 : 0),
  draw(e, p) {
    const { W, H, mix } = e, n = p.items.length, sh = Math.min(250, (H - 120) / n - 40), sw = sh * 16 / 9, R = p.side !== 'left', sx = R ? W - sw - 80 : 80, bw = 1060, bh = bw * 9 / 16, bx = R ? 110 : W - bw - 110, by = (H - bh) / 2 - 40;
    p.items.forEach((it, i) => { const s = p.start + i * p.step, a = e.P(s, .4); if (!a) return; const q = i < n - 1 || p.last ? e.io(s + p.step - p.sec, p.sec) : 0, y = (H - n * sh - (n - 1) * 40) / 2 + i * (sh + 40); e.alpha(a, () => { e.frame(it.image ?? it, mix(bx, sx, q), mix(by + 40 * (1 - a), y, q), mix(bw, sw, q), mix(bh, sh, q), { k: i, t: e.t - s }); e.text(lab(it), bx + bw / 2, by + bh + 90, { size: 72, max: bw, alpha: 1 - q * 3 }); if (q) e.tag(lab(it) || String(i + 1), mix(bx, sx, q) + 10, y + sh - 26, { align: 'left', size: 32, max: sw, p: e.clamp(q * 3 - 2) }) }) });
  } });

MK.def({ name: '一個變無數個', group: G, desc: '先看一個，鏡頭退後發現有一大片', sec: 1.8, start: 1,
  params: { image: ['', '那一個東西，空白用人形'], rows: [13, '退到最後有幾排'], text: ['', '最後浮出的字，例如 1,400 萬'] },
  dur: p => p.start + p.sec + 2,
  draw(e, p) {
    const { W, H, S } = e, q = e.io(p.start, p.sec), u = 200, z = 3.4 * ((H / (p.rows * u)) / 3.4) ** q, nx = Math.min(60, Math.ceil(W / u / z / 2) + 1), ny = Math.min(40, Math.ceil(H / u / z / 2) + 1);
    e.at(W / 2, H / 2, z, 0, () => { for (let y = -ny; y <= ny; y++) for (let x = -nx; x <= nx; x++) e.at(x * u, y * u, 1, 0, () => { if (p.image) return e.media(p.image, -85, -85, 170, 170, { fit: 'contain', alpha: x || y ? .75 : 1 }); const col = x || y ? S.dim : S.accent; e.circle(0, -38, 32, col); e.rect(-52, 6, 104, 76, col, 1, 40) }) });
    const r = e.P(p.start + p.sec + .1, .5); if (p.text && r) { e.rect(0, 0, W, H, S.bg, .62 * r); e.text(p.text, W / 2, H / 2 + 40 * (1 - r), { size: 210, max: W * .86, alpha: r }) }
  } });

MK.def({ name: '手伸進來拿放', group: G, desc: '手伸進來，拿走舊的，放下新的', sec: .6, start: .6,
  params: { take: [{ image: '#2fb6c3', label: '舊的' }, '被拿走的東西；null 就不拿'], put: [{ image: '#ff6b3d', label: '新的' }, '放下的東西；null 就不放'], hand: ['', '手的照片（透明背景，手指朝右）；空白用畫的'], skin: ['#e0b08c', '畫的手的顏色'], size: [420, '東西的大小'] },
  dur: p => p.start + (p.take ? p.sec * 2 + .3 : 0) + (p.put ? p.sec * 2 + .4 : 0) + 1.2,
  draw(e, p) {
    const { W, H, S, c } = e, s = p.size, cx = W / 2, cy = H * .47, t1 = p.start, t2 = p.start + (p.take ? p.sec * 2 + .4 : 0), obj = (o, x) => { e.media(o.image ?? o, x - s / 2, cy - s * .32, s, s * .64, { fit: 'contain', r: 12 }); e.text(lab(o), x, cy + s * .32 + 60, { size: 60, max: s * 1.4 }) };
    const hand = (x, dir) => e.at(x, cy + s * .05, [dir, 1], 0, () => { if (p.hand) return e.media(p.hand, -900, -300, 960, 600, { fit: 'contain', focus: [1, .5] }); c.fillStyle = S.accent; c.fillRect(-1500, -120, 700, 240); c.fillStyle = p.skin; c.beginPath(); c.moveTo(-900, -88); c.lineTo(-420, -84); c.bezierCurveTo(-330, -150, -180, -165, -30, -118); c.quadraticCurveTo(30, -96, 6, -62); c.lineTo(-150, -56); c.lineTo(10, -28); c.quadraticCurveTo(44, 4, 4, 26); c.lineTo(-140, 24); c.lineTo(-20, 52); c.quadraticCurveTo(4, 84, -44, 94); c.lineTo(-330, 112); c.lineTo(-900, 100); c.fill(); c.strokeStyle = 'rgba(0,0,0,.18)'; c.lineWidth = 5; c.beginPath(); c.moveTo(-150, -56); c.lineTo(-260, -40); c.moveTo(-140, 24); c.lineTo(-250, 30); c.stroke() });
    if (p.take) { const i = e.io(t1, p.sec), o = e.io(t1 + p.sec + .15, p.sec), hx = e.mix(-700, cx - s * .3, i) - o * 1500; obj(p.take, cx - o * 1500); if (i && o < 1) hand(hx, 1) } if (p.put) { const i = e.io(t2, p.sec), o = e.io(t2 + p.sec + .15, p.sec); if (i) { obj(p.put, cx + (1 - i) * 1500); if (o < 1) hand(cx + s * .3 + (1 - i) * 1500 + o * 1500, -1) } }
  } });
}
