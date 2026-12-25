// icons.js — HUD の絵 (回21・canvas 2D でその場で描く。外の画像は無い)
//
// 回20 の教訓: このファイルは **pure module** にする。
//   - top-level で document / window を触らない (node でも import できる)
//   - import しない (依存なし = link 失敗が起きない)
//   - 新しい canvas API (roundRect など) は使わない (手書きの path だけ)
//   - 描画は drawIcon() に全部閉じ、失敗したら false を返すだけ
//     (main.js 側でも try/catch するので、絵が壊れてもゲームは止まらない)

const OUT = '#4a3a2a'; // 濃い茶の縁取り (ART: 大きく丸い字・濃い縁取り)

// ---------- 手書きの path 部品 (96×96 grid) ----------
function poly(g, pts) {
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.closePath();
}
function fillStroke(g, fill) {
  g.fillStyle = fill;
  g.fill();
  g.strokeStyle = OUT;
  g.lineWidth = 5;
  g.lineJoin = 'round';
  g.stroke();
}
// 角丸の四角 (roundRect は使わない・手書き)
function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.lineTo(x + w - r, y);
  g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r);
  g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + r, y + h);
  g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r);
  g.quadraticCurveTo(x, y, x + r, y);
  g.closePath();
}
function circle(g, x, y, r) {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.closePath();
}

// ---------- 絵の一覧 ----------
// 面の目標の絵 (STAGES の goal.kind と対応) と帯の絵 (TIERS と同じ順)。
export const GOAL_ICON = {
  car: 'car',           // 面1 車
  warehouse: 'warehouse', // 面2 倉庫 (回117 まで の 目標)
  crane: 'crane',       // 面2 起重機 (回117: 目標を 大きな起重機 に 変えた)
  train: 'train',       // 面3 列車 (回118 まで の 目標)
  ferris: 'ferris',     // 面3 観覧車 (回118: 目標を 大きな観覧車 に 変えた)
  ryokan: 'ryokan',     // 面4 宿 (回120 まで の 目標)
  tou: 'tou',           // 面4 湯の塔 (回120: 目標を 湯の塔 に 変えた)
  tower: 'tower',       // 面5 とう
};
// 帯の絵 (rules.js の TIERS と同じ順): こもの=コーン / まちの道具=街灯 /
// くるまと き=車 / いえと みせ=家 / とう=とう
export const BAND_ICON = ['cone', 'streetlamp', 'car', 'house', 'tower'];
// 帯 -1 (まだ何も落とせない) の絵: 穴そのもの
export const BAND_NONE_ICON = 'hole';
// 買い物の行の絵 (回58): 始めの大きさ=穴 / 速さ=ブーツ / 時間=とけい
export const SHOP_ICON = { size: 'hole', speed: 'boots', time: 'clock' };

// ---------- 描画 (全部 96×96 grid・濃い茶の縁取り + 明るい色) ----------
const DRAW = {
  // 車: 車体 + 客室 + 窓 + 車輪
  car(g) {
    rr(g, 24, 26, 48, 26, 8); fillStroke(g, '#e05545');
    rr(g, 30, 32, 36, 15, 4); fillStroke(g, '#bfe6f5');
    rr(g, 10, 46, 76, 22, 8); fillStroke(g, '#e05545');
    circle(g, 30, 72, 9); fillStroke(g, '#3a3a3a');
    circle(g, 66, 72, 9); fillStroke(g, '#3a3a3a');
  },
  // 倉庫: 広い納屋 + 青 Gray の roof + 大きい戸
  warehouse(g) {
    poly(g, [[8, 46], [48, 14], [88, 46]]); fillStroke(g, '#7a8ca0');
    rr(g, 14, 44, 68, 38, 4); fillStroke(g, '#d8cdb8');
    rr(g, 38, 56, 20, 26, 3); fillStroke(g, '#8a6a4a');
    rr(g, 20, 52, 12, 12, 3); fillStroke(g, '#bfe6f5');
    rr(g, 64, 52, 12, 12, 3); fillStroke(g, '#bfe6f5');
  },
  // 列車: 機関車 (客室 + 窓 + 車輪 3 つ)
  train(g) {
    rr(g, 54, 22, 32, 30, 7); fillStroke(g, '#4a90d0');
    rr(g, 60, 28, 20, 13, 3); fillStroke(g, '#bfe6f5');
    rr(g, 8, 40, 62, 26, 8); fillStroke(g, '#4a90d0');
    rr(g, 14, 46, 12, 12, 3); fillStroke(g, '#bfe6f5');
    rr(g, 32, 46, 12, 12, 3); fillStroke(g, '#bfe6f5');
    circle(g, 22, 72, 8); fillStroke(g, '#3a3a3a');
    circle(g, 44, 72, 8); fillStroke(g, '#3a3a3a');
    circle(g, 68, 72, 8); fillStroke(g, '#3a3a3a');
  },
  // 宿: 雪の roof + 橙の灯ろう (面4 の組み: 青い影と橙の灯)
  ryokan(g) {
    poly(g, [[10, 48], [48, 16], [86, 48]]); fillStroke(g, '#eef2f6');
    rr(g, 16, 46, 64, 34, 4); fillStroke(g, '#c8a06a');
    rr(g, 40, 58, 16, 22, 3); fillStroke(g, '#6a4a30');
    circle(g, 68, 62, 6); fillStroke(g, '#ff9a3c');
  },
  // とう: 高くとがった塔 + とんがり屋根 + 窓
  tower(g) {
    poly(g, [[38, 22], [58, 22], [64, 84], [32, 84]]); fillStroke(g, '#e0b060');
    poly(g, [[32, 24], [48, 6], [64, 24]]); fillStroke(g, '#c05040');
    rr(g, 42, 32, 12, 10, 3); fillStroke(g, '#bfe6f5');
    rr(g, 42, 50, 12, 10, 3); fillStroke(g, '#bfe6f5');
    rr(g, 42, 68, 12, 10, 3); fillStroke(g, '#bfe6f5');
  },
  // 起重機 (回104・面2 の一番大きかった物の絵): マスト + ジブ + 釣り合い + 吊り荷
  crane(g) {
    rr(g, 42, 16, 12, 62, 3); fillStroke(g, '#e8a03c'); // マスト
    poly(g, [[48, 8], [88, 26], [48, 30]]); fillStroke(g, '#e8a03c'); // ジブ (右へ)
    rr(g, 12, 22, 34, 10, 3); fillStroke(g, '#e8a03c'); // 釣り合い側 (左)
    rr(g, 14, 18, 12, 18, 2); fillStroke(g, '#8a6a4a'); // 釣り合いの重り
    g.beginPath(); // 吊り綱
    g.moveTo(78, 27); g.lineTo(78, 52);
    g.strokeStyle = OUT; g.lineWidth = 4; g.stroke();
    rr(g, 71, 52, 14, 11, 3); fillStroke(g, '#bfe6f5'); // 吊り荷
    rr(g, 28, 78, 40, 10, 4); fillStroke(g, '#6a7a8a'); // 土台
  },
  // 観覧車 (回104・面3 の一番大きかった物の絵): 大輪 + はえ + ごんどう + A脚
  ferris(g) {
    g.beginPath(); // A脚 (輪の下から)
    g.moveTo(48, 42); g.lineTo(28, 86);
    g.moveTo(48, 42); g.lineTo(68, 86);
    g.strokeStyle = OUT; g.lineWidth = 6; g.lineCap = 'round'; g.stroke();
    circle(g, 48, 40, 30); fillStroke(g, '#f0a0b8');
    circle(g, 48, 40, 21);
    g.strokeStyle = OUT; g.lineWidth = 3; g.stroke();
    g.beginPath(); // はえ (直径 3 本 = 6 方面)
    g.moveTo(48, 10); g.lineTo(48, 70);
    g.moveTo(22, 25); g.lineTo(74, 55);
    g.moveTo(74, 25); g.lineTo(22, 55);
    g.strokeStyle = OUT; g.lineWidth = 3; g.stroke();
    circle(g, 48, 10, 6); fillStroke(g, '#ffd76a'); // ごんどう
    circle(g, 22, 55, 6); fillStroke(g, '#ffd76a');
    circle(g, 74, 55, 6); fillStroke(g, '#ffd76a');
    circle(g, 48, 40, 6); fillStroke(g, '#e05545'); // 中心のはぶ
  },
  // 湯の塔 (回104・面4 の一番大きかった物の絵): 背の高い建物 + 雪の roof + 橙の灯
  tou(g) {
    poly(g, [[28, 26], [48, 6], [68, 26]]); fillStroke(g, '#eef2f6'); // 雪の roof
    rr(g, 32, 24, 32, 58, 4); fillStroke(g, '#c8a06a'); // からだ
    rr(g, 40, 32, 16, 12, 3); fillStroke(g, '#ff9a3c'); // 橙の灯の窓
    rr(g, 40, 50, 16, 12, 3); fillStroke(g, '#bfe6f5');
    circle(g, 48, 72, 5); fillStroke(g, '#ff9a3c'); // 入口の灯
  },
  // コーン (こもの帯): とんがり + 白い帯 + 台
  cone(g) {
    poly(g, [[48, 12], [22, 78], [74, 78]]); fillStroke(g, '#e8703a');
    // 白い帯 (三角の途中で挟む。縁取りは後でかけ直す)
    poly(g, [[37.5, 40], [58.5, 40], [63, 52], [33, 52]]);
    g.fillStyle = '#f5f0e0'; g.fill();
    poly(g, [[48, 12], [22, 78], [74, 78]]);
    g.strokeStyle = OUT; g.lineWidth = 5; g.lineJoin = 'round'; g.stroke();
    rr(g, 14, 76, 68, 10, 4); fillStroke(g, '#e8703a');
  },
  // 街灯 (まちの道具帯): 柱 + 温かい黄のひょう (白く光らせない)
  streetlamp(g) {
    circle(g, 48, 24, 15);
    g.fillStyle = 'rgba(255, 233, 160, 0.35)'; g.fill();
    rr(g, 44, 26, 8, 56, 3); fillStroke(g, '#6a7a8a');
    circle(g, 48, 24, 10); fillStroke(g, '#ffe9a0');
    rr(g, 36, 80, 24, 8, 3); fillStroke(g, '#6a7a8a');
  },
  // 家 (いえと みせ帯): れんがの roof + 煙突 + 戸と窓
  house(g) {
    rr(g, 58, 22, 10, 18, 2); fillStroke(g, '#b06a4a'); // 煙突 (roof の下)
    poly(g, [[12, 48], [48, 16], [84, 48]]); fillStroke(g, '#d98a66');
    rr(g, 18, 46, 60, 34, 4); fillStroke(g, '#f0e0c0');
    rr(g, 40, 58, 16, 22, 3); fillStroke(g, '#8a5a3a');
    rr(g, 24, 54, 12, 12, 3); fillStroke(g, '#bfe6f5');
  },
  // コイン (回56・HUD の札): 金の丸 + ぽっかりの穴 + てんかいの弧
  coin(g) {
    circle(g, 48, 48, 34); fillStroke(g, '#ffd76a');
    circle(g, 48, 48, 26);
    g.strokeStyle = '#e0a83a'; g.lineWidth = 4; g.stroke();
    circle(g, 48, 48, 10); fillStroke(g, '#241610'); // ぽっかりの穴 (暗い)
    g.beginPath();
    g.arc(48, 48, 30, Math.PI * 1.1, Math.PI * 1.6);
    g.strokeStyle = '#fff3c0'; g.lineWidth = 5; g.lineCap = 'round'; g.stroke();
  },
  // とけい (買い物の「時間」・回58): 丸い面 + 目盛り 4 つ + 針
  clock(g) {
    circle(g, 48, 50, 32); fillStroke(g, '#f5f0e0');
    g.strokeStyle = OUT; g.lineWidth = 4; g.lineCap = 'round';
    g.beginPath(); // 12 / 3 / 6 / 9 の目盛り
    g.moveTo(48, 24); g.lineTo(48, 30);
    g.moveTo(74, 50); g.lineTo(68, 50);
    g.moveTo(48, 76); g.lineTo(48, 70);
    g.moveTo(22, 50); g.lineTo(28, 50);
    g.stroke();
    g.beginPath(); // 針 (10:10 ごろ)
    g.moveTo(48, 50); g.lineTo(48, 34);
    g.moveTo(48, 50); g.lineTo(60, 56);
    g.lineWidth = 5; g.stroke();
    circle(g, 48, 50, 4); g.fillStyle = OUT; g.fill();
  },
  // ブーツ (買い物の「速さ」・回58): 右向きのくつ + 走りの線
  boots(g) {
    g.beginPath(); // 走りの線 (うしろの 2 本)
    g.moveTo(6, 32); g.lineTo(24, 32);
    g.moveTo(2, 48); g.lineTo(22, 48);
    g.strokeStyle = '#bfe6f5'; g.lineWidth = 6; g.lineCap = 'round'; g.stroke();
    rr(g, 30, 12, 24, 40, 6); fillStroke(g, '#e05545'); // くつのくび
    rr(g, 30, 42, 46, 22, 8); fillStroke(g, '#e05545'); // 先っぽ
    rr(g, 26, 62, 56, 10, 4); fillStroke(g, '#f5f0e0'); // ソール
    g.beginPath(); // くつひも
    g.moveTo(34, 22); g.lineTo(50, 26);
    g.moveTo(34, 34); g.lineTo(50, 38);
    g.strokeStyle = '#f5f0e0'; g.lineWidth = 4; g.lineCap = 'round'; g.stroke();
  },
  // 穴そのもの (帯 -1): 明るい縁 + 暗い穴 + 縁の光の弧
  hole(g) {
    circle(g, 48, 48, 34); fillStroke(g, '#fbf3dc');
    circle(g, 48, 48, 24); fillStroke(g, '#241610');
    circle(g, 48, 50, 14);
    g.fillStyle = '#120a06'; g.fill();
    g.beginPath();
    g.arc(48, 48, 29, Math.PI * 1.15, Math.PI * 1.85);
    g.strokeStyle = '#fff3b0'; g.lineWidth = 4; g.lineCap = 'round'; g.stroke();
  },
};

// 全部の絵の種類 (テストが対応表と照合する)
export const ICON_KINDS = Object.keys(DRAW);

// canvas に kind の絵を描く。成功したら true。
// canvas が無い・2D context が取れない・種類の無い時は false を返すだけ
// (投げない — main.js の HUD を壊さない)。
export function drawIcon(canvas, kind) {
  if (!canvas || typeof canvas.getContext !== 'function') return false;
  let g = null;
  try { g = canvas.getContext('2d'); } catch (e) { g = null; }
  if (!g) return false;
  const fn = DRAW[kind];
  if (!fn) return false;
  const s = canvas.width || 96;
  g.save();
  try {
    g.clearRect(0, 0, s, s);
    fn(g);
  } finally {
    g.restore();
  }
  return true;
}