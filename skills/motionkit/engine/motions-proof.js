// Showing evidence: footage, documents, long pages, windows.
{
const G = '放證據';
MK.def({ name: '影片裝進老電視', group: G, desc: '滿版影片退進一台老電視裡播', sec: .9, start: .8,
  params: { source: ['sample:1', '影片或圖片'], frame: ['tv', 'tv 老電視 / phone 手機 / screen 螢幕 / plain 風格的框'], credit: ['', '出處，一定要寫'], text: ['', '旁邊的說明'], full: [true, '開頭是不是滿版'] },
  dur: p => p.start + p.sec + 3,
  draw(e, p) {
    const { W, H, S, mix, c } = e, q = p.full ? e.io(p.start, p.sec) : 1, ph = p.frame === 'phone', w1 = ph ? 480 : 1080, h1 = ph ? 860 : p.frame === 'tv' ? 640 : 608, x1 = p.text ? 160 : (W - w1 - (p.frame === 'tv' ? 200 : 0)) / 2, y1 = (H - h1) / 2 - 20, x = mix(0, x1, q), y = mix(0, y1, q), w = mix(W, w1, q), h = mix(H, h1, q);
    if (q > .01) { if (p.frame === 'tv') { e.rect(x - 60, y - 60, w + 290, h + 120, '#5d4a38', 1, 50); e.rect(x - 60, y - 60, w + 290, h + 120, '#2b2118', 1, 50, 10); e.rect(x - 24, y - 24, w + 48, h + 48, '#15110d', 1, 60); [[.16, 48], [.38, 48]].forEach(([k, r], i) => e.at(x + w + 130, y + h * k, 1, .6 + i * 1.4, () => { e.circle(0, 0, r, '#cbb48a'); e.rect(-6, -r, 12, r, '#2b2118') })); for (let i = 0; i < 7; i++) e.rect(x + w + 80, y + h * .58 + i * 32, 100, 14, '#2b2118', 1, 6) } if (ph) { e.rect(x - 26, y - 26, w + 52, h + 52, '#1b1e22', 1, 64); e.rect(x - 26, y - 26, w + 52, h + 52, '#7b848d', 1, 64, 5) } if (p.frame === 'screen') { e.rect(x - 24, y - 24, w + 48, h + 48, '#15181b', 1, 18); e.rect(W * 0 + x + w / 2 - 70, y + h + 24, 140, 90, '#15181b'); e.rect(x + w / 2 - 200, y + h + 108, 400, 20, '#15181b', 1, 10) } }
    p.frame === 'plain' && q > .01 ? e.frame(p.source, x, y, w, h) : e.media(p.source, x, y, w, h, { r: p.frame === 'tv' ? 46 * q : ph ? 40 * q : 0 });
    if (p.frame === 'tv') e.clip(x, y, w, h, () => { for (let i = 0; i < h; i += 8) e.rect(x, y + i, w, 2, '#000', .22 * q); const b = (e.t * .22 % 1) * (h + 200) - 200; e.rect(x, y + b, w, 160, '#fff', .05 * q); const g = c.createRadialGradient(x + w / 2, y + h / 2, h * .4, x + w / 2, y + h / 2, w * .72); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${.6 * q})`); c.fillStyle = g; c.fillRect(x, y, w, h) }, 46 * q);
    if (p.credit) e.text('來源：' + p.credit, 40, H - 36, { size: 32, align: 'left', color: q > .5 ? S.dim : '#fff', max: W - 80, alpha: p.full ? 1 : e.P(.3, .4) }); if (p.text) { const tx = x1 + w1 + (p.frame === 'tv' ? 270 : 90); e.text(p.text, tx, H / 2, { size: 64, align: 'left', wrap: W - tx - 60, alpha: e.P(p.start + p.sec, .5) }) }
  } });

MK.def({ name: '畫線翻譯', group: G, desc: '文件上螢光筆掃過，旁邊拉出中文', sec: 1,
  params: { image: ['', '文件截圖；空白用 lines 排成一頁'], lines: [['Annual Report 2019', 'The company has reported', 'a net loss for three', 'consecutive years, and', 'expects this to continue.'], '沒有截圖時的原文，一行一條'], marks: [[2, 3, 4], '用 lines 時：標第幾行；用截圖時：[[左, 上, 寬, 高], …] 0 到 1'], text: ['公司連續三年虧損', '翻譯'], source: ['', '出處'], zoom: [1.12, '標的時候推近多少'] },
  dur: p => p.start + p.marks.length * p.sec + 3,
  draw(e, p) {
    const { W, H, S, c } = e, q0 = e.io(0, p.start + p.sec * p.marks.length), end = p.start + p.sec * p.marks.length, w = p.image ? W : 1180, x0 = p.image ? 0 : 110; let boxes;
    const z = 1 + (p.zoom - 1) * q0; if (p.image) boxes = p.marks.map(m => [m[0] * W, m[1] * H, m[2] * W, m[3] * H]); else { const lh = Math.min(130, (H - 260) / p.lines.length), sz = lh * .52, y0 = H / 2 - (p.lines.length - 1) * lh / 2; boxes = p.marks.map(k => [x0 + 90, y0 + (k - 1) * lh - lh * .36, Math.min(w - 160, e.measure(p.lines[k - 1] || '', sz, 500) + 24), lh * .72]) }
    const f = boxes[0] || [W / 2, H / 2, 0, 0]; e.at(f[0], f[1], z, 0, () => e.at(-f[0], -f[1], 1, 0, () => {
      if (p.image) e.media(p.image, 0, 0, W, H, { fit: 'cover' }); else { c.save(); c.shadowColor = 'rgba(0,0,0,.4)'; c.shadowBlur = 40; e.rect(x0, -80, w, H + 160, S.card); c.restore(); const lh = Math.min(130, (H - 260) / p.lines.length), y0 = H / 2 - (p.lines.length - 1) * lh / 2; p.lines.forEach((l, i) => e.text(l, x0 + 102, y0 + i * lh, { size: lh * .52, weight: 500, align: 'left', color: S.ink, max: w - 184 })) }
      boxes.forEach((b, i) => { const q = e.P(p.start + i * p.sec, p.sec * .9, e.EASE.line); c.save(); c.globalCompositeOperation = MK.inkOn(S.card) === '#ffffff' && !p.image ? 'screen' : 'multiply'; e.rect(b[0] - 8, b[1], (b[2] + 16) * q, b[3], S.accent, .55); c.restore() });
    })); const r = e.P(end + .1, .5), last = boxes.at(-1) || f; if (r) { const y = Math.min(H - 150, Math.max(160, (p.image ? f[1] + (last[1] + last[3] - f[1]) * z + 110 : f[1] + (last[1] + last[3] / 2 - f[1]) * z))); e.tag(p.text, W - 70, y, { align: 'right', size: 78, p: r, max: 1300 }) } if (p.source) e.text('來源：' + p.source, W - 40, H - 36, { size: 32, align: 'right', color: p.image ? '#fff' : S.dim, stroke: p.image ? 'rgba(0,0,0,.6)' : null, lw: 6, max: 900 });
  } });

MK.def({ name: '長頁快捲後停住', group: G, desc: '長文件或網頁快速往上捲，停在重點', sec: 1.3,
  params: { image: ['', '很長的截圖（直的）；空白用示範頁'], stop: [.732, '停在整頁的哪裡，0 到 1'], mark: [[.08, .06, .8], '塗亮：[左, 高, 寬]，寬高照頁寬算；空清單就不塗'], text: ['重點就在這一段', '說明'], width: [.56, '頁面寬度佔畫面多少'], ratio: [5, '示範頁長是寬的幾倍'] },
  dur: p => p.start + p.sec + 3,
  draw(e, p) {
    const { W, H, S, mix } = e, im = p.image && p.image.asset != null && MK.assets && MK.assets(p.image, 0), w = W * p.width, h = im ? (im.naturalHeight || im.height) / (im.naturalWidth || im.width) * w : w * p.ratio, x = p.text ? 110 : (W - w) / 2, pos = u => { const q = e.EASE.io(e.clamp((u - p.start) / p.sec)); return mix(60, H * .42 - p.stop * h, q) }, y = pos(e.t), v = Math.abs(y - pos(e.t - 1 / 60)), n = v > 20 ? 6 : 1;
    const pageAt = yy => { if (p.image) return e.media(p.image, x, yy, w, h, { fit: 'fill' }); e.rect(x, yy, w, h, S.card); const gap = 58; for (let i = 0; i * gap < h - 120; i++) { const Y = yy + 60 + i * gap; if (Y < -80 || Y > H + 80) continue; i % 11 === 0 ? e.rect(x + w * .08, Y - 8, w * .4, 34, S.ink, .9) : i % 11 === 6 || i % 11 === 7 || i % 11 === 8 ? i % 11 === 6 && e.media((i / 11 | 0) % 4, x + w * .08, Y, w * .84, gap * 2.7) : e.rect(x + w * .08, Y, w * (.84 - .3 * (e.rnd(i) > .7 ? 1 : 0)), 12, S.ink, .45) } };
    for (let j = 0; j < n; j++) e.alpha(1 / (j + 1), () => pageAt(y + (j / n - .5) * v * (y < pos(0) ? 1 : 0))); const s = p.start + p.sec + .15; if (p.mark.length) { const [a, b, d] = p.mark, q = e.P(s, .7, e.EASE.line); e.c.save(); e.c.globalCompositeOperation = MK.inkOn(S.card) === '#ffffff' ? 'screen' : 'multiply'; e.rect(x + a * w, H * .42, d * w * q, b * w, S.accent, .55); e.c.restore() } if (p.text) e.text(p.text, x + w + 80, H * .45, { size: 78, align: 'left', wrap: W - x - w - 140, alpha: e.P(s + .5, .4) });
  } });

MK.def({ name: '小窗彈出', group: G, desc: '網頁、對話或通知一個個彈出來，疊在畫面上', sec: .4, step: .9,
  params: { items: [[{ title: '新聞', image: 'sample:1' }, { title: '群組', text: '真的假的？' }, { title: '公告', text: '今日起停止服務' }], 'title，加上 image 或 text；也可以自己給 at [左右, 上下] 和 w 寬度'], image: ['sample:0', '底圖'], shade: [.45, '底圖變暗多少'] },
  dur: p => p.start + p.items.length * p.step + 1.6,
  draw(e, p) {
    const { W, H, S, c } = e; e.media(p.image, 0, 0, W, H); e.rect(0, 0, W, H, '#000', p.shade); const spots = [[.3, .36], [.68, .34], [.5, .66], [.24, .7], [.77, .7], [.5, .28]];
    p.items.forEach((it, i) => { const s = p.start + i * p.step, q = e.P(s, p.sec, e.EASE.pop); if (e.t < s) return; const [x, y] = it.at || spots[i % 6], w = (it.w || (p.items.length > 4 ? .3 : .37)) * W, bar = 56, h = it.image !== undefined ? w * 9 / 16 + bar : bar + Math.max(180, w * .3); e.at(x * W, y * H, q, 0, () => { c.save(); c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 40; c.shadowOffsetY = 16; e.rect(-w / 2, -h / 2, w, h, S.card, 1, 14); c.restore(); e.clip(-w / 2, -h / 2, w, h, () => { e.rect(-w / 2, -h / 2, w, bar, S.dim); [0, 1, 2].forEach(k => e.circle(-w / 2 + 34 + k * 34, -h / 2 + bar / 2, 10, k ? S.card : S.warn)); e.text(it.title, 40, -h / 2 + bar / 2 + 2, { size: 32, color: MK.inkOn(S.dim), max: w - 260 }); if (it.image !== undefined) e.media(it.image, -w / 2, -h / 2 + bar, w, h - bar, { k: i }); else e.text(it.text, 0, bar / 2, { size: 58, wrap: w * .86, color: S.ink }) }, 14) }) });
  } });
}
