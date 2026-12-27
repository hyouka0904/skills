// Styles: colours, fonts, frame and feel. Motions never hard-code any of these.
// Each style is greys plus one accent. glow = lighter middle of the background, ghost = huge words behind things.
{
const text = '"Noto Sans TC","Microsoft JhengHei","PingFang TC",sans-serif', serif = '"Noto Serif TC","Songti TC","PMingLiU",serif', num = 'Bahnschrift,"DIN Condensed","Barlow Condensed","Arial Narrow","Noto Sans TC",sans-serif';
MK.styles = {
  dark: { name: '深色簡報', bg: '#141414', glow: '#262626', grid: '#222222', fg: '#f4f4f2', dim: '#8a8a88', ghost: '#2f2f2f', card: '#f4f4f1', ink: '#1b1b1b',
    accent: '#eeb422', warn: '#d8323c', panel: '#303030', frame: 'plain', feel: 'crisp', post: '', round: 0, font: text, serif, num, weight: 900 },
  paper: { name: '紙本圖解', bg: '#e9e4d8', glow: '#f5f1e8', grid: '', fg: '#26282b', dim: '#837e73', ghost: '#d8d1c2', card: '#ffffff', ink: '#26282b',
    accent: '#2f5bb0', warn: '#c8372c', panel: '#d9d3c5', frame: 'photo', feel: 'soft', post: '', round: 0, font: text, serif, num, weight: 900 },
  film: { name: '老電影', bg: '#15110d', glow: '#2b2219', grid: '', fg: '#efe3c8', dim: '#8d7f69', ghost: '#33291f', card: '#e8dcc0', ink: '#2b2118',
    accent: '#d9a441', warn: '#d5402b', panel: '#392e22', frame: 'film', feel: 'heavy', post: 'grain', round: 0, font: serif, serif, num, weight: 900 },
  terminal: { name: '終端機', bg: '#050a07', glow: '#0b1a11', grid: '#0d2415', fg: '#e4ffec', dim: '#5b8a70', ghost: '#0f2a1a', card: '#0f1f16', ink: '#dfffe8',
    accent: '#35e06a', warn: '#ff5a2a', panel: '#12281b', frame: 'line', feel: 'crisp', post: 'scan', round: 0, font: text, serif, num, weight: 900 },
};
}
