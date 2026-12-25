// 土の道の texture (A07 十一周目・ART: 模様は canvas で作る)。
// 環境の grassTexture と同じuvの取り方 (ribbon の uv: u = (x+48)/96*16・v = d/4)
// に合わせて、道の 6.4 m ぶん (u 7.4667..8.5333) を 1 枚の canvas に入れる。
// repeat/offset でその切り出しをする (env.js の path material が使う)。
// canvas 256x256 = 横 6.4 m (40 px/m) ・縦 4 m (64 px/m。v = d/4 で 4 mごと)。
// 描く物: 土の地 (#cfae7a)・斑・2 本の車輪の轍と踏みならした筋・足あと・
// ふちの草はみ・真ん中の明るい踏み。明るさは ART の 130〜190 の内 (地はその
// ままの #cfae7a。斑と轍は +-10 以内)。
import * as THREE from 'three';

export function makeRoadTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#cfae7a';
  g.fillRect(0, 0, 256, 256);
  // 種つきの乱数 (表示は毎回おなじ。sim の外なので LCG で足りる)
  let s = 7;
  const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  // 斑 (乾いた土と湿った土)
  const SPOT = ['#b8946a', '#dfc094', '#c49a66'];
  for (let i = 0; i < 220; i++) {
    g.globalAlpha = 0.18;
    g.fillStyle = SPOT[i % 3];
    const x = rnd() * 256, y = rnd() * 256, r = 3 + rnd() * 12;
    g.beginPath(); g.ellipse(x, y, r, r * 0.6, rnd() * 3, 0, 7); g.fill();
  }
  // 真ん中の踏みならした筋 (30 人の足あとが濃い所。pathWear と同じ考え方)
  g.globalAlpha = 0.10;
  g.fillStyle = '#e8d0a4';
  g.fillRect(104, 0, 48, 256);
  // 車輪の轍 2 本 (x = ±1.1 m → px 84 / 172)。肩は明るい、中は濃い
  g.globalAlpha = 0.12;
  g.fillStyle = '#dfc094';
  g.fillRect(68, 0, 32, 256); g.fillRect(156, 0, 32, 256);
  g.globalAlpha = 0.22;
  g.fillStyle = '#b8946a';
  g.fillRect(74, 0, 20, 256); g.fillRect(162, 0, 20, 256);
  g.globalAlpha = 0.15;
  g.fillStyle = '#a8865c';
  g.fillRect(81, 0, 6, 256); g.fillRect(169, 0, 6, 256);
  // 足あと (轍のそばに交互に。小さい楕円)
  g.globalAlpha = 0.15;
  g.fillStyle = '#a8865c';
  for (let i = 0; i < 40; i++) {
    const x = (i % 2 ? 96 : 152) + (rnd() - 0.5) * 10;
    const y = rnd() * 256;
    g.beginPath(); g.ellipse(x, y, 2.5, 4.5, 0, 0, 7); g.fill();
  }
  // ふちの草はみ (道の輪郭を草とつなげる。ground の草の色)
  g.globalAlpha = 0.22;
  g.fillStyle = '#8cc152';
  g.fillRect(0, 0, 9, 256); g.fillRect(247, 0, 9, 256);
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  // ribbon の uv (u = (x+48)/6・v = d/4) から道の 6.4 m ぶんを切り出す:
  // u 7.4667..8.5333 → 0..1。v はそのまま (4 m ごとにくり返し)
  t.repeat.set(0.9375, 1);
  t.offset.set(-7, 0);
  return t;
}