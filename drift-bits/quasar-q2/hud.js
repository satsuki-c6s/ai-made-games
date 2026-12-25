// hud.js - HUD の描画 (純粋関数・DOM の game 本体に依存しない・node のテストから読める)
//
// 回 10 の崩れの原因と対策:
//   回 10 の drawMapDots が k.color を読んでいたが、当時の Kart は色をインスタンスに
//   保存しておらず undefined だった → undefined.toString() で TypeError → frame ループが
//   止まり no-frames になった。対策:
//   1) kart.js で Kart が this.color を持つようにした (根本対策)
//   2) このファイルは値が欠けていても投げない (fallback・有限数チェック)
//   3) main.js の updateHud 呼び出しを try/catch で包み、HUD のバグでゲームが止まらない

// ---- 地図 (150×150・余白 12px) ----
export const MAP_SIZE = 150;
export const MAP_PAD = 12;

// コースのサンプル (x/z) を canvas 座標に写す変換を作る。
// x→右・z→下 (北が上にならない向き・コースの形はそのまま読める)。
// 全サンプルが [pad, size-pad] に収まる。
export function computeMapTransform(course, size = MAP_SIZE, pad = MAP_PAD) {
  if (!course || !Array.isArray(course.samples) || course.samples.length === 0) return null;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of course.samples) {
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) continue;
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  if (!Number.isFinite(minX)) return null; // 有効なサンプルがない
  const spanX = Math.max(1e-6, maxX - minX);
  const spanZ = Math.max(1e-6, maxZ - minZ);
  const s = Math.min((size - 2 * pad) / spanX, (size - 2 * pad) / spanZ);
  const ox = (size - spanX * s) / 2;
  const oz = (size - spanZ * s) / 2;
  return {
    toX: (x) => ox + ((Number.isFinite(x) ? x : 0) - minX) * s,
    toZ: (z) => oz + ((Number.isFinite(z) ? z : 0) - minZ) * s,
    minX, maxX, minZ, maxZ, scale: s, size, pad,
  };
}

// コースの輪 + スタート門の印。起動時に 1 回だけ描いて cache する (毎フレームは下地 + 点だけ)。
export function drawMapBase(g, tr, course) {
  if (!g || !tr || !course || !Array.isArray(course.samples)) return;
  const pts = course.samples.filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.z));
  if (pts.length < 2) return;
  // 暗い下書き (道が読みやすいように太い)
  g.beginPath();
  g.moveTo(tr.toX(pts[0].x), tr.toZ(pts[0].z));
  for (let i = 1; i < pts.length; i++) g.lineTo(tr.toX(pts[i].x), tr.toZ(pts[i].z));
  g.closePath();
  g.lineWidth = 5;
  g.strokeStyle = 'rgba(24,48,66,0.85)';
  g.stroke();
  // 主線 (岩灰明)
  g.lineWidth = 2.5;
  g.strokeStyle = '#9b968f';
  g.stroke();
  // スタート門の印 (麦金の点・sample 0)
  const s0 = pts[0];
  g.beginPath();
  g.arc(tr.toX(s0.x), tr.toZ(s0.z), 4, 0, Math.PI * 2);
  g.fillStyle = '#E8C15A';
  g.fill();
}

const DOT_FALLBACK = 0x9b968f; // 色が欠けていても投げない (岩灰明)

function dotHex(k) {
  const c = (k && typeof k.color === 'number' && Number.isFinite(k.color)) ? k.color : DOT_FALLBACK;
  return '#' + c.toString(16).padStart(6, '0');
}

// 8 台の点: ボットは各自の色 (半径 3.2)・自分の点は朱赤のふち (半径 5.5・最後に描くので
// 重なる時でも見える)。pos が壊れている kart は黙ってスキップする。
export function drawMapDots(g, tr, karts, playerIndex = 0) {
  if (!g || !tr || !Array.isArray(karts)) return;
  const list = karts.filter((k) => k && k.pos && Number.isFinite(k.pos.x) && Number.isFinite(k.pos.z));
  // ボットを先に
  for (const k of list) {
    if (k.isPlayer) continue;
    g.beginPath();
    g.arc(tr.toX(k.pos.x), tr.toZ(k.pos.z), 3.2, 0, Math.PI * 2);
    g.fillStyle = dotHex(k);
    g.fill();
  }
  // 自分の点を最後に (大きく・白ふち)
  const p = list[playerIndex] || karts[playerIndex];
  if (p && p.pos && Number.isFinite(p.pos.x) && Number.isFinite(p.pos.z)) {
    g.beginPath();
    g.arc(tr.toX(p.pos.x), tr.toZ(p.pos.z), 6.8, 0, Math.PI * 2);
    g.fillStyle = '#ffffff';
    g.fill();
    g.beginPath();
    g.arc(tr.toX(p.pos.x), tr.toZ(p.pos.z), 5.5, 0, Math.PI * 2);
    g.fillStyle = dotHex(p);
    g.fill();
  }
}

// ---- 速さの針ゲージ ----
export const GAUGE_START = Math.PI * 0.75; // 135° (左下)
export const GAUGE_SWEEP = Math.PI * 1.5;  // 270° の弧

// speed (m/s) → 針の角度 (rad)。終止は呼び出し側の maxSpeed (下りは maxSpeed×1.15 まで)。
export function speedGaugeAngle(speed, maxSpeed) {
  const m = Math.max(1e-6, Number.isFinite(maxSpeed) ? Math.abs(maxSpeed) : 1);
  const v = Number.isFinite(speed) ? Math.max(0, speed) : 0;
  const t = Math.min(1, v / m);
  return GAUGE_START + t * GAUGE_SWEEP;
}

export function drawSpeedGauge(g, size, speed, maxSpeed) {
  if (!g || !Number.isFinite(size) || size <= 0) return;
  const cx = size / 2, cy = size / 2, r = size * 0.40;
  g.clearRect(0, 0, size, size);
  // 弧の地 (暗い)
  g.beginPath();
  g.arc(cx, cy, r, GAUGE_START, GAUGE_START + GAUGE_SWEEP);
  g.lineWidth = size * 0.09;
  g.strokeStyle = 'rgba(24,48,66,0.85)';
  g.lineCap = 'round';
  g.stroke();
  // 麦金→朱赤のグラデーション弧 (speed まで)
  const a = speedGaugeAngle(speed, maxSpeed);
  if (a > GAUGE_START + 1e-4) {
    const grad = g.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    grad.addColorStop(0, '#E8C15A');
    grad.addColorStop(1, '#D95B43');
    g.beginPath();
    g.arc(cx, cy, r, GAUGE_START, a);
    g.lineWidth = size * 0.09;
    g.strokeStyle = grad;
    g.stroke();
  }
  // 目盛り 5 本
  g.lineWidth = 2;
  g.strokeStyle = '#8FD0EA';
  for (let i = 0; i <= 4; i++) {
    const t = i / 4;
    const ang = GAUGE_START + t * GAUGE_SWEEP;
    const c1 = Math.cos(ang), s1 = Math.sin(ang);
    g.beginPath();
    g.moveTo(cx + c1 * (r - size * 0.10), cy + s1 * (r - size * 0.10));
    g.lineTo(cx + c1 * (r - size * 0.16), cy + s1 * (r - size * 0.16));
    g.stroke();
  }
  // 針 (朱赤)
  const na = speedGaugeAngle(speed, maxSpeed);
  g.beginPath();
  g.moveTo(cx - Math.cos(na) * size * 0.06, cy - Math.sin(na) * size * 0.06);
  g.lineTo(cx + Math.cos(na) * (r - size * 0.06), cy + Math.sin(na) * (r - size * 0.06));
  g.lineWidth = size * 0.045;
  g.strokeStyle = '#D95B43';
  g.stroke();
  // 中央の数字 (km/h)
  const kmh = Math.round((Number.isFinite(speed) ? speed : 0) * 3.6);
  g.fillStyle = '#ffffff';
  g.font = `700 ${Math.round(size * 0.20)}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(kmh), cx, cy - size * 0.02);
  g.font = `${Math.round(size * 0.10)}px system-ui, sans-serif`;
  g.fillStyle = 'rgba(255,255,255,0.75)';
  g.fillText('km/h', cx, cy + size * 0.13);
}

// ---- 最後の周の知らせ ----
// 最終周 (lap >= laps・周回が 2 以上) に入った時だけ true を返す。
// shown は呼び出し側 (main) が持つ: 1 度 true を返したら以降 false。
export function finalLapFlash(lap, laps, shown) {
  return !shown && Number.isFinite(lap) && Number.isFinite(laps) && laps >= 2 && lap >= laps;
}

// ---- 画面の知らせ (I32) ----
// 道具を拾った・使った・当たった・抜いた・抜かれた・ゴール を短い文で出す。
// ToastFeed は DOM を触らない (node のテストからそのまま読める)。
// main が version を見て DOM を作り直す (要素は item ごとに 1 回だけ作り、
// 寿命の終わりに .out を付けてフェードアウトしてから消す)。
export const TOAST_MAX = 4; // 同時に出す数 (重ならないように 4 まで)

export class ToastFeed {
  constructor(max = TOAST_MAX) {
    this.max = Math.max(1, Number.isFinite(max) ? Math.floor(max) : TOAST_MAX);
    this.items = [];
    this.version = 0; // 中身が動くたびに進む (main が再描画の合図に使う)
  }

  // kind: 'good' | 'info' | 'bad' (色は ART の色組みのまま)・big はゴールなどの大きな文。
  // 同じ文がまだ出ている間はまとめて (count を増やして寿命をリセット)。
  push(kind, text, dur = 2.2, big = false) {
    if (typeof text !== 'string' || text.length === 0) return null;
    const d = Number.isFinite(dur) ? Math.min(6, Math.max(0.5, dur)) : 2.2;
    for (const it of this.items) {
      if (it.text === text && !it.out) {
        it.count += 1;
        it.t = Math.max(it.t, d);
        it.out = false;
        this.version += 1;
        return it;
      }
    }
    const item = { kind: kind || 'info', text, count: 1, t: d, dur: d, out: false, big: !!big };
    this.items.push(item);
    while (this.items.length > this.max) this.items.shift(); // 多い時は古い方から消す
    this.version += 1;
    return item;
  }

  update(dt) {
    const d = Number.isFinite(dt) ? Math.max(0, dt) : 0;
    let changed = false;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.t -= d;
      if (it.t <= 0) { this.items.splice(i, 1); changed = true; continue; }
      // 寿命の終わり (残り 0.45 秒以下・全体に短い時はその 35%) からフェードアウト
      if (!it.out && it.t < Math.min(0.45, it.dur * 0.35)) { it.out = true; changed = true; }
    }
    if (changed) this.version += 1;
  }

  clear() {
    if (this.items.length > 0) { this.items.length = 0; this.version += 1; }
  }
}