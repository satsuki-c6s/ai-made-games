// thumbs.js — マップを選ぶ画面の "絵" (G24)。canvas 2D のみ (three も DOM 操作もしない)。
// 4 つのマップそれぞれの空気を小さな絵で出す:
//   harbor — 夕方の港 (コンテナ束とクレーンのシルエット)
//   ruins  — 昼下の砂の遺跡 (段々の基壇と柱)
//   park   — 夕暮れの公園 (噴水と街灯)
//   site   — 日が沈んだ直後の現場 (鉄骨の骨組みと投光器)
// まだ作っていないマップの絵も "その場所のしるし" を同じ画法で描く
// (薄くして "準備中" を重ねるのは CSS の仕事。main.js が配線する)。
// 色は ART の系統 (暖色帯 / 寒色帯) のみ — tools/palette-check.mjs が検査する。
export const THUMB_W = 240;
export const THUMB_H = 140;

// ---- 共通の画法 ----
function skyGradient(g, W, H, hz, stops){
  const sky = g.createLinearGradient(0, 0, 0, hz);
  for (const [p, c] of stops) sky.addColorStop(p, c);
  g.fillStyle = sky;
  g.fillRect(0, 0, W, hz);
}
function glow(g, x, y, r, color){
  const rad = g.createRadialGradient(x, y, 0, x, y, r);
  rad.addColorStop(0, color);
  rad.addColorStop(1, 'rgba(27,36,48,0)');
  g.fillStyle = rad;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}
function ground(g, W, H, hz, top, bottom){
  const gnd = g.createLinearGradient(0, hz, 0, H);
  gnd.addColorStop(0, top);
  gnd.addColorStop(1, bottom);
  g.fillStyle = gnd;
  g.fillRect(0, hz, W, H - hz);
}

// ---- 夕港 (harbor): 夕方の港の倉庫街 ----
function drawHarbor(g, W, H){
  const hz = Math.round(H * 0.72);
  skyGradient(g, W, H, hz, [
    [0, '#0d131c'], [0.45, '#1B2430'], [0.8, '#3E5C76'], [1, '#F2A541'],
  ]);
  glow(g, W * 0.7, hz * 0.98, W * 0.3, 'rgba(242,165,65,0.5)');
  ground(g, W, H, hz, '#1B2430', '#0d131c');
  // クレーン 2 本 (支柱 + つり枝)
  g.fillStyle = '#141b26';
  function crane(cx, top, jib){
    g.fillRect(cx, top, 3, hz - top);
    g.fillRect(cx - jib * 0.3, top, jib, 3);
    g.fillRect(cx + jib * 0.62, top, 2, (hz - top) * 0.45);
  }
  crane(W * 0.2, hz - 52, 40);
  crane(W * 0.74, hz - 58, 46);
  // コンテナ束 (青灰と砂色の小さな箱)
  const boxes = [
    [0.06, 18, 22, '#3E5C76'], [0.16, 26, 14, '#1B2430'], [0.30, 14, 26, '#3E5C76'],
    [0.42, 30, 12, '#C9C2B0'], [0.55, 20, 20, '#1B2430'], [0.66, 24, 16, '#3E5C76'],
    [0.84, 16, 24, '#C9C2B0'], [0.93, 22, 12, '#1B2430'],
  ];
  for (const [bx, bw, bh, c] of boxes){
    g.fillStyle = c;
    g.fillRect(bx * W, hz - bh, bw, bh);
  }
  // 地平線の照り返し
  const sheen = g.createLinearGradient(0, hz, 0, hz + H * 0.14);
  sheen.addColorStop(0, 'rgba(242,165,65,0.25)');
  sheen.addColorStop(1, 'rgba(242,165,65,0)');
  g.fillStyle = sheen;
  g.fillRect(0, hz, W, H * 0.14);
}

// ---- 砂の遺跡 (ruins): 昼下の古い神殿の跡 ----
function drawRuins(g, W, H){
  const hz = Math.round(H * 0.68);
  // 昼の空 (青 → 地平線で砂色に溶ける)
  skyGradient(g, W, H, hz, [
    [0, '#7FA7C9'], [0.7, '#A8C4DC'], [1, '#D8C3A0'],
  ]);
  glow(g, W * 0.32, hz * 0.3, W * 0.22, 'rgba(201,194,176,0.4)');
  // 砂地
  ground(g, W, H, hz, '#D8C3A0', '#8A7F72');
  // 段々の基坛 (古い石)
  g.fillStyle = '#8A7F72';
  g.fillRect(W * 0.18, hz - 10, W * 0.64, 10);
  g.fillRect(W * 0.24, hz - 20, W * 0.52, 10);
  g.fillRect(W * 0.30, hz - 30, W * 0.40, 10);
  // 柱 (砂岩。折れた物と立っている物が混じる)
  g.fillStyle = '#D8C3A0';
  const cols = [
    [0.33, 34], [0.41, 44], [0.49, 22], [0.57, 44], [0.65, 30],
  ];
  for (const [cx, chh] of cols){
    g.fillRect(cx * W, hz - 30 - chh, 9, chh);
    // 柱頭 (立っている柱だけ)
    if (chh > 40) g.fillRect(cx * W - 2, hz - 34 - chh, 13, 4);
  }
  // 倒れた梁 (斜めの石の棒)
  g.save();
  g.translate(W * 0.72, hz - 8);
  g.rotate(-0.28);
  g.fillStyle = '#8A7F72';
  g.fillRect(0, 0, 44, 7);
  g.restore();
  // 砂の吹きだまり (基壇の根元の砂色)
  g.fillStyle = 'rgba(216,195,160,0.75)';
  g.beginPath();
  g.ellipse(W * 0.5, hz + 6, W * 0.4, 9, 0, 0, Math.PI * 2);
  g.fill();
}

// ---- 街の公園 (park): 夕暮れの噴水と街灯 ----
function drawPark(g, W, H){
  const hz = Math.round(H * 0.66);
  skyGradient(g, W, H, hz, [
    [0, '#0d131c'], [0.5, '#1B2430'], [0.85, '#3E5C76'], [1, '#F2A541'],
  ]);
  glow(g, W * 0.26, hz * 0.99, W * 0.26, 'rgba(228,87,46,0.3)');
  // 芝 (夕暮れなので暗い青灰の地。ART の公園は低日の光)
  ground(g, W, H, hz, '#3E5C76', '#1B2430');
  // 石畳の道 (横断)
  g.fillStyle = 'rgba(185,178,165,0.5)';
  g.fillRect(0, hz + 14, W, 12);
  // 木 (暗いシルエット。つぼ型の crown)
  g.fillStyle = '#141b26';
  function tree(tx, s){
    g.fillRect(tx - 2 * s, hz - 16 * s, 4 * s, 16 * s);
    g.beginPath();
    g.ellipse(tx, hz - 22 * s, 12 * s, 10 * s, 0, 0, Math.PI * 2);
    g.fill();
  }
  tree(W * 0.1, 1.0); tree(W * 0.24, 0.8); tree(W * 0.88, 1.0); tree(W * 0.74, 0.75);
  // 噴水 (真ん中: 石の縁 + 水 + 水柱)
  const fx = W * 0.5, fy = hz + 18;
  g.fillStyle = '#B9B2A5';
  g.beginPath();
  g.ellipse(fx, fy, 34, 11, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#4FA3C7';
  g.beginPath();
  g.ellipse(fx, fy, 27, 8, 0, 0, Math.PI * 2);
  g.fill();
  // 水柱としぶき (橙の灯に照らされた水)
  g.strokeStyle = 'rgba(79,163,199,0.9)';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(fx, fy - 2);
  g.quadraticCurveTo(fx + 2, fy - 26, fx, fy - 30);
  g.stroke();
  glow(g, fx, fy - 30, 12, 'rgba(79,163,199,0.55)');
  // 街灯 2 本 (点き始めた橙の灯)
  for (const lx of [W * 0.34, W * 0.66]){
    g.fillStyle = '#141b26';
    g.fillRect(lx - 1, hz - 26, 2, 26);
    glow(g, lx, hz - 27, 10, 'rgba(242,165,65,0.8)');
    g.fillStyle = '#F2A541';
    g.fillRect(lx - 2, hz - 29, 4, 4);
  }
}

// ---- 建築現場 (site): 日が沈んだ直後の鉄骨と投光器 ----
function drawSite(g, W, H){
  const hz = Math.round(H * 0.74);
  // 夕闇の紺の空
  skyGradient(g, W, H, hz, [
    [0, '#0d131c'], [0.55, '#2A3550'], [1, '#3E5C76'],
  ]);
  ground(g, W, H, hz, '#2A3550', '#0d131c');
  // 建てかけのビルの骨組み (鉄骨の灰の格子)
  g.strokeStyle = '#5A6270';
  g.lineWidth = 2;
  const bx = W * 0.14, bw = W * 0.42, bh = 74;
  for (let i = 0; i <= 4; i++){
    const x = bx + (bw / 4) * i;
    g.beginPath(); g.moveTo(x, hz); g.lineTo(x, hz - bh); g.stroke();
  }
  for (let j = 0; j <= 3; j++){
    const y = hz - (bh / 3) * j;
    g.beginPath(); g.moveTo(bx, y); g.lineTo(bx + bw, y); g.stroke();
  }
  // タワークレーン (安全の黄のアクセント)
  const cx = W * 0.72;
  g.fillStyle = '#F2C230';
  g.fillRect(cx, hz - 84, 4, 84);
  g.fillRect(cx - 16, hz - 84, 62, 3);
  g.fillRect(cx + 40, hz - 84, 2, 26);
  // 資材の山 (合板)
  g.fillStyle = '#B98A55';
  g.fillRect(W * 0.6, hz - 12, 30, 12);
  g.fillRect(W * 0.64, hz - 22, 22, 10);
  // 投光器 2 本 (作業灯の強い光 = bloom のしるし)
  for (const [lx, ly] of [[W * 0.2, hz - 60], [W * 0.86, hz - 46]]){
    g.fillStyle = '#141b26';
    g.fillRect(lx - 1, ly, 2, hz - ly);
    glow(g, lx, ly, 16, 'rgba(255,241,201,0.75)');
    g.fillStyle = '#FFF1C9';
    g.fillRect(lx - 3, ly - 3, 6, 5);
  }
}

const PAINTERS = { harbor: drawHarbor, ruins: drawRuins, park: drawPark, site: drawSite };

// id に対応する絵を ctx に描く。未知の id は紺一色 (壊れない保険)。
export function drawThumb(ctx, id){
  if (!ctx) return;
  const paint = PAINTERS[id];
  if (paint){ paint(ctx, THUMB_W, THUMB_H); }
  else {
    ctx.fillStyle = '#1B2430';
    ctx.fillRect(0, 0, THUMB_W, THUMB_H);
  }
}
