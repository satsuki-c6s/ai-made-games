// 風車谷ドリフト杯 — HUD の描き物 (第 10 回の仕事・第 11 回に作り直し)
// three に依存しない純 canvas 2D。main.js が状態を渡して呼ぶ。
// 色は ART.md の 5 色の組み (+ 紙色) だけを使う。

export const HUD_COLORS = {
  tachibana: '#e8622d', // 橘
  shio: '#2d7de8',      // 汐
  wakaba: '#3fae5a',    // 若葉
  himawari: '#f2c230',  // 陽向
  tetsuzumi: '#3a3f4a', // 鉄墨
  paper: '#f4efe4',     // 紙色
  awashio: '#7fb2ef',   // 淡汐 (つむじの螺旋)
  sunahima: '#d8b45a',  // 砂陽 (干し草)
  darkInk: '#232838',   // 墨の暗色 (地図の下地)
};

// ---- 道具の絵 (70 px 前後の canvas に描く) ----
// name: ITEM_NAMES の 1 つまたは null (無し)。size: 一辺の px。
export function drawItemIcon(ctx, name, size) {
  const s = size;
  ctx.clearRect(0, 0, s, s);
  ctx.save();
  ctx.translate(s / 2, s / 2);
  const u = s / 70; // 70 px 基準の設計をそのまま使えるように
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (!name) {
    // 無し: — の筋
    ctx.strokeStyle = 'rgba(244,239,228,0.45)';
    ctx.lineWidth = 4 * u;
    ctx.beginPath();
    ctx.moveTo(-14 * u, 0);
    ctx.lineTo(14 * u, 0);
    ctx.stroke();
    ctx.restore();
    return;
  }

  switch (name) {
    case '追い風の帆': {
      // 鉄墨の柱 + 陽向の曲面の帆 + 橘の縁
      ctx.strokeStyle = HUD_COLORS.tetsuzumi;
      ctx.lineWidth = 4 * u;
      ctx.beginPath();
      ctx.moveTo(-10 * u, 22 * u);
      ctx.lineTo(-10 * u, -22 * u);
      ctx.stroke();
      ctx.fillStyle = HUD_COLORS.himawari;
      ctx.beginPath();
      ctx.moveTo(-8 * u, -20 * u);
      ctx.quadraticCurveTo(20 * u, -12 * u, 14 * u, 16 * u);
      ctx.quadraticCurveTo(2 * u, 6 * u, -8 * u, 12 * u);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = HUD_COLORS.tachibana;
      ctx.lineWidth = 2.5 * u;
      ctx.stroke();
      break;
    }
    case 'つむじ風の種': {
      // 淡汐の螺旋
      ctx.strokeStyle = HUD_COLORS.awashio;
      ctx.lineWidth = 3.5 * u;
      ctx.beginPath();
      for (let a = 0; a < Math.PI * 5; a += 0.15) {
        const r = (2 + a * 2.1) * u;
        const x = Math.cos(a) * r, y = Math.sin(a) * r * 0.9;
        if (a === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      break;
    }
    case '綿毛の群れ': {
      // 紙色の房 (丸い綿毛 5 個 + 軸)
      ctx.strokeStyle = 'rgba(244,239,228,0.7)';
      ctx.lineWidth = 1.6 * u;
      const puffs = [[-12, 6], [0, -10], [12, 4], [-4, 12], [8, -14]];
      for (const [px, py] of puffs) {
        ctx.beginPath();
        ctx.moveTo(0, 20 * u);
        ctx.lineTo(px * u, py * u);
        ctx.stroke();
      }
      ctx.fillStyle = HUD_COLORS.paper;
      for (const [px, py] of puffs) {
        ctx.beginPath();
        ctx.arc(px * u, py * u, 5.5 * u, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case '風見の盾': {
      // 鉄墨の柱 + 陽向の矢じり + 汐の尾 (風見)
      ctx.strokeStyle = HUD_COLORS.tetsuzumi;
      ctx.lineWidth = 4 * u;
      ctx.beginPath();
      ctx.moveTo(0, 24 * u);
      ctx.lineTo(0, -18 * u);
      ctx.stroke();
      ctx.fillStyle = HUD_COLORS.himawari;
      ctx.beginPath();
      ctx.moveTo(0, -26 * u);
      ctx.lineTo(7 * u, -14 * u);
      ctx.lineTo(-7 * u, -14 * u);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = HUD_COLORS.shio;
      ctx.lineWidth = 3 * u;
      ctx.beginPath();
      ctx.moveTo(0, -8 * u);
      ctx.quadraticCurveTo(12 * u, -6 * u, 16 * u, 2 * u);
      ctx.moveTo(0, -2 * u);
      ctx.quadraticCurveTo(10 * u, 0, 13 * u, 8 * u);
      ctx.stroke();
      break;
    }
    case '干し草の壁': {
      // 砂陽の束 (縦の茎) + 鉄墨の紐 2 本
      ctx.strokeStyle = HUD_COLORS.sunahima;
      ctx.lineWidth = 3 * u;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 7 * u, -18 * u + Math.abs(i) * 2 * u);
        ctx.lineTo(i * 7 * u, 18 * u - Math.abs(i) * 2 * u);
        ctx.stroke();
      }
      ctx.strokeStyle = HUD_COLORS.tetsuzumi;
      ctx.lineWidth = 2.5 * u;
      ctx.beginPath();
      ctx.moveTo(-18 * u, -7 * u);
      ctx.lineTo(18 * u, -7 * u);
      ctx.moveTo(-18 * u, 7 * u);
      ctx.lineTo(18 * u, 7 * u);
      ctx.stroke();
      break;
    }
    case '突風の輪': {
      // 汐の楕円 (2 重)
      ctx.strokeStyle = HUD_COLORS.shio;
      ctx.lineWidth = 4 * u;
      ctx.beginPath();
      ctx.ellipse(0, 4 * u, 20 * u, 11 * u, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(127,178,239,0.8)';
      ctx.lineWidth = 2.5 * u;
      ctx.beginPath();
      ctx.ellipse(0, 0, 13 * u, 7 * u, 0, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    default: {
      // 名前が分からない場合の保険: — の筋
      ctx.strokeStyle = 'rgba(244,239,228,0.45)';
      ctx.lineWidth = 4 * u;
      ctx.beginPath();
      ctx.moveTo(-14 * u, 0);
      ctx.lineTo(14 * u, 0);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// ---- 速さの針ゲージ (半円・最大 140 km/h) ----
// w × h の canvas に描く。110 km/h を超えると値の弧と針が橘になる。
export function drawGauge(ctx, kmh, w, h) {
  ctx.clearRect(0, 0, w, h);
  const cx = w / 2, cy = h - 12;
  const R = Math.min(w / 2 - 10, h - 26);
  const MAX = 140;
  const a0 = Math.PI, a1 = Math.PI * 2; // 左 → 上 → 右 の半円
  const hot = kmh > 110;

  // 目盛 (20 km/h ごと)
  ctx.strokeStyle = 'rgba(244,239,228,0.55)';
  for (let v = 0; v <= MAX; v += 20) {
    const a = a0 + (a1 - a0) * (v / MAX);
    const r0 = R - (v % 40 === 0 ? 9 : 6);
    ctx.lineWidth = v % 40 === 0 ? 2.4 : 1.4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
    ctx.stroke();
  }

  // 弧の地 (暗い) と値の弧 (陽向・110 を超えると橘)
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(35,40,56,0.8)';
  ctx.beginPath();
  ctx.arc(cx, cy, R - 3.5, a0, a1);
  ctx.stroke();
  const frac = Math.max(0, Math.min(1, kmh / MAX));
  if (frac > 0.005) {
    ctx.strokeStyle = hot ? HUD_COLORS.tachibana : HUD_COLORS.himawari;
    ctx.beginPath();
    ctx.arc(cx, cy, R - 3.5, a0, a0 + (a1 - a0) * frac);
    ctx.stroke();
  }

  // 針 (紙色・加速中は橘)
  const na = a0 + (a1 - a0) * frac;
  ctx.strokeStyle = hot ? HUD_COLORS.tachibana : HUD_COLORS.paper;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(na) * (R - 8), cy + Math.sin(na) * (R - 8));
  ctx.stroke();
  // 枢
  ctx.fillStyle = HUD_COLORS.tetsuzumi;
  ctx.beginPath();
  ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(244,239,228,0.6)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

// ---- 小さな地図 ----
// samples: track.samples ({x,z} を使う)・racers: {pos, def.color, isPlayer, heading}
// startT: スタート門の位置 (samples の何番目か・既定 0)。size: 一辺の px。
export function drawMinimap(ctx, samples, racers, size, startIdx = 0) {
  const S = size;
  ctx.clearRect(0, 0, S, S);

  // 範囲を決めて余白 12 px あけて収める (点はみ出さない)
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of samples) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  const pad = 12;
  const spanX = Math.max(1e-6, maxX - minX), spanZ = Math.max(1e-6, maxZ - minZ);
  const scale = Math.min((S - pad * 2) / spanX, (S - pad * 2) / spanZ);
  const ox = (S - spanX * scale) / 2 - minX * scale;
  const oz = (S - spanZ * scale) / 2 - minZ * scale;
  const px = (x) => x * scale + ox;
  const pz = (z) => z * scale + oz;

  // コースの線: 鉄墨の暗い下地 + 紙色の上線 (道が読める太さ)
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < samples.length; i++) {
    const x = px(samples[i].x), y = pz(samples[i].z);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.strokeStyle = 'rgba(35,40,56,0.9)';
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(244,239,228,0.9)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // スタート門 (陽向の小さな四角)
  if (startIdx >= 0 && startIdx < samples.length) {
    const sp = samples[startIdx];
    ctx.fillStyle = HUD_COLORS.himawari;
    ctx.fillRect(px(sp.x) - 3, pz(sp.z) - 3, 6, 6);
  }

  // カート 8 台: ボットは車体色の点 (暗い縁)・自分は紙色の大きな点 + 橘の縁 + 鼻先の目印
  for (const r of racers) {
    const x = px(r.pos.x), y = pz(r.pos.z);
    if (r.isPlayer) {
      // 鼻先の向き (進行方向の短い目印)
      const hx = Math.sin(r.heading || 0), hz = Math.cos(r.heading || 0);
      ctx.strokeStyle = HUD_COLORS.tachibana;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + hx * 9, y + hz * 9);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = HUD_COLORS.paper;
      ctx.fill();
      ctx.strokeStyle = HUD_COLORS.tachibana;
      ctx.lineWidth = 2;
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(x, y, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = '#' + r.def.color.toString(16).padStart(6, '0');
      ctx.fill();
      ctx.strokeStyle = 'rgba(35,40,56,0.9)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }
}
