// アイテムの札の絵 (051d): itemIcon(id, px) = 小さな絵の dataURL。
// 地の色は丸、絵は白と濃い色 #2a2230 の単純な形。px は 26 と 44 で使う。
// (id, px) ごとの絵は 1 回だけ作って cache にためておく (毎コマ作らない)。
// 表に無い id は pump の絵。js/effectbar.js (44px の札) と
// js/view/cratesui.js (画面の外の 26px の丸い印) が使う。
// 遊びの計算 (js/sim/) は変えない。DOM の絵だけ。

// id → 丸の地色 (cratesui.js の印の丸の色もここから取る)。
export const ITEM_COLORS = {
  pump: '#35a8f0', battery: '#ffd02e', magcan: '#c86bff',
  goldscrew: '#ffb21a', bell: '#ff5a4d', helmet: '#8fb7d9',
  lift: '#ffb21a',   // 053b: フォークリフト (箱の帯の色)
};

const DARK = '#2a2230';
const WHITE = '#ffffff';
const cache = new Map();

// 丸 1 つ (white)。x, y, r は直径の割合。
function dot(g, x, y, r, px, color) {
  g.fillStyle = color;
  g.beginPath(); g.arc(x * px, y * px, r * px, 0, Math.PI * 2); g.fill();
}

// 角丸の四角 (battery の体と端子)。
function roundRect(g, x, y, w, h, r, px, fill, stroke, lw) {
  g.beginPath();
  g.moveTo((x + r) * px, y * px);
  g.arcTo((x + w) * px, y * px, (x + w) * px, (y + h) * px, r * px);
  g.arcTo((x + w) * px, (y + h) * px, x * px, (y + h) * px, r * px);
  g.arcTo(x * px, (y + h) * px, x * px, y * px, r * px);
  g.arcTo(x * px, y * px, (x + w) * px, y * px, r * px);
  g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw * px; g.stroke(); }
}

// id ごとの絵 (px は直径)。座標は全部 0〜1 (直径の割合) のまんま。
function drawArt(g, id, px) {
  switch (id) {
    case 'battery': {
      // たての角丸の四角 0.30×0.50 (白・ふち #2a2230) + 上の小さな四角 + 稲妻。
      roundRect(g, 0.35, 0.28, 0.30, 0.50, 0.06, px, WHITE, DARK, 0.045);
      g.fillStyle = DARK;
      g.fillRect(0.44 * px, 0.19 * px, 0.12 * px, 0.09 * px);
      // まん中の稲妻 (#2a2230)。
      g.beginPath();
      g.moveTo(0.545 * px, 0.36 * px);
      g.lineTo(0.445 * px, 0.55 * px);
      g.lineTo(0.500 * px, 0.55 * px);
      g.lineTo(0.460 * px, 0.70 * px);
      g.lineTo(0.570 * px, 0.49 * px);
      g.lineTo(0.510 * px, 0.49 * px);
      g.lineTo(0.560 * px, 0.36 * px);
      g.closePath();
      g.fillStyle = DARK; g.fill();
      break;
    }
    case 'magcan': {
      // U の字の太い線 (白・太さ 0.16)。両方の先だけ #ff5a4d。
      g.strokeStyle = WHITE; g.lineWidth = 0.16 * px; g.lineCap = 'butt';
      g.beginPath();
      g.moveTo(0.32 * px, 0.26 * px);
      g.lineTo(0.32 * px, 0.52 * px);
      g.arc(0.5 * px, 0.52 * px, 0.18 * px, Math.PI, 0, true);
      g.lineTo(0.68 * px, 0.26 * px);
      g.stroke();
      // 両方の先 (赤い短い線)。
      g.strokeStyle = '#ff5a4d';
      g.beginPath();
      g.moveTo(0.32 * px, 0.26 * px); g.lineTo(0.32 * px, 0.40 * px);
      g.moveTo(0.68 * px, 0.26 * px); g.lineTo(0.68 * px, 0.40 * px);
      g.stroke();
      break;
    }
    case 'goldscrew': {
      // 白い六角の頭 (はば 0.46) + 下に細い軸 + 頭に + のみぞ。
      const cx = 0.5 * px, cy = 0.37 * px, r = 0.23 * px;
      g.fillStyle = WHITE;
      g.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i;
        const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.closePath(); g.fill();
      // 細い軸。
      g.fillRect(0.44 * px, 0.56 * px, 0.12 * px, 0.24 * px);
      // + のみぞ (#2a2230)。
      g.strokeStyle = DARK; g.lineWidth = 0.05 * px; g.lineCap = 'butt';
      g.beginPath();
      g.moveTo(0.39 * px, 0.37 * px); g.lineTo(0.61 * px, 0.37 * px);
      g.moveTo(0.50 * px, 0.26 * px); g.lineTo(0.50 * px, 0.48 * px);
      g.stroke();
      break;
    }
    case 'bell': {
      // 白いベル (つりがねの形 0.46) + 下に小さな丸。
      g.fillStyle = WHITE;
      g.beginPath();
      g.moveTo(0.27 * px, 0.62 * px);
      g.bezierCurveTo(0.27 * px, 0.26 * px, 0.73 * px, 0.26 * px, 0.73 * px, 0.62 * px);
      g.lineTo(0.76 * px, 0.66 * px);
      g.lineTo(0.24 * px, 0.66 * px);
      g.closePath(); g.fill();
      dot(g, 0.5, 0.74, 0.055, px, WHITE);
      break;
    }
    case 'helmet': {
      // 白い半円のかぶと (はば 0.56) + つば + まん中の橙の線 #ff8a2a。
      g.fillStyle = WHITE;
      g.beginPath();
      g.arc(0.5 * px, 0.54 * px, 0.28 * px, Math.PI, 0);
      g.closePath(); g.fill();
      // つば (かぶとより少し広い横の板)。
      roundRect(g, 0.18, 0.54, 0.64, 0.07, 0.03, px, WHITE, null, 0);
      // まん中の橙の線。
      g.fillStyle = '#ff8a2a';
      g.fillRect(0.47 * px, 0.28 * px, 0.06 * px, 0.26 * px);
      break;
    }
    case 'lift': {
      // 053b: 上から見た車 (白い車体 + 濃い座席 + つめ 2 本)。
      roundRect(g, 0.34, 0.18, 0.32, 0.46, 0.06, px, WHITE, null, 0);
      g.fillStyle = DARK;
      g.fillRect(0.42 * px, 0.24 * px, 0.16 * px, 0.12 * px);   // 座席
      g.fillRect(0.38 * px, 0.64 * px, 0.07 * px, 0.18 * px);   // つめ
      g.fillRect(0.55 * px, 0.64 * px, 0.07 * px, 0.18 * px);   // つめ
      break;
    }
    default: {
      // pump: 白い水玉 3 つ (直径 0.34・0.22・0.22)。
      dot(g, 0.50, 0.32, 0.17, px, WHITE);
      dot(g, 0.28, 0.66, 0.11, px, WHITE);
      dot(g, 0.72, 0.66, 0.11, px, WHITE);
      break;
    }
  }
}

// id の小さな絵の dataURL (px 正方形)。1 回だけ作ってためておく。
export function itemIcon(id, px) {
  const key = id + '|' + px;
  const hit = cache.get(key);
  if (hit != null) return hit;
  const c = document.createElement('canvas');
  c.width = px; c.height = px;
  const g = c.getContext('2d');
  // 地の色は丸。
  g.fillStyle = ITEM_COLORS[id] || ITEM_COLORS.pump;
  g.beginPath(); g.arc(px / 2, px / 2, px / 2, 0, Math.PI * 2); g.fill();
  drawArt(g, ITEM_COLORS[id] != null ? id : 'pump', px);
  const url = c.toDataURL();
  cache.set(key, url);
  return url;
}