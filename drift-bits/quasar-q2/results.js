// results.js - 結果の画面 (I24)
// 純粋関数だけにしてある (DOM の game 本体に依存しない・node のテストから読める)。
// 色は NOTES.md の 5 色組み (朱赤・空青・麦金・草緑・岩灰 とその明度変化) のみ。

// 乗り手の気分の言葉 (行の最後に小さく出す)
export const MOOD_LABEL = {
  joy: 'やった!',
  ok: '及第!',
  sad: 'がっかり…',
  wait: '…まだ走行业中',
};

// 順位に合わせた気分:
//   1〜3 位 = 喜ぶ (joy)・真ん中 = 及第 (ok)・下から 2 台 = がっかり (sad)
//   ゴールしていない (表示時点) = wait
export function moodForRank(rank, racers = 8, finished = true) {
  const n = Math.max(1, Math.round(racers));
  const r = Math.max(1, Math.round(rank));
  if (!finished) return 'wait';
  if (r <= 3) return 'joy';
  if (r > n - 2) return 'sad';
  return 'ok';
}

// 結果の行を作る (order は順位順の Kart 配列・先頭が 1 位)
// fmtTime: ms を表示用の文字にする関数 (main.js の fmtTime を渡す)
export function buildResultRows(order, raceTime, fmtTime) {
  if (!Array.isArray(order)) return [];
  const fmt = typeof fmtTime === 'function' ? fmtTime : (ms) => String(ms);
  const racers = order.length;
  return order.map((k, i) => {
    const rank = i + 1;
    const finished = !!(k && k.finished);
    const color = k && Number.isFinite(k.color) ? k.color : 0x6e6a66; // 岩灰の守り
    return {
      rank,
      colorHex: '#' + color.toString(16).padStart(6, '0'),
      hat: (k && k.hat) || 'cone',
      name: k && k.isPlayer ? 'あなた' : 'カート ' + (((k && k.index) || 0) + 1),
      isPlayer: !!(k && k.isPlayer),
      finished,
      timeText: finished ? fmt(k.finishTime) : fmt(raceTime) + ' (走行业中)',
      mood: moodForRank(rank, racers, finished),
    };
  });
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// 乗り手の顔 (結果の行の小さな絵・44×44 程度)
// 帽子の形は 8 台の見分け (NOTES.md) の 2D 版:
//   cone=尖り帽・brim=広いつば・round=丸帽・flat=平らな帽子・
//   flag=旗・tuft= twin とげ・ring=輪っか・visor= つば
// 気分の絵: joy=にっこり + 朱赤のほっぺ・ok=点の目と小的な笑み・
//   sad=困った眉 + 下向きの口 + 薄空青の汗・wait=点の目と一直線の口
export function drawRiderFace(ctx, w, h, opts) {
  if (!ctx || !opts) return;
  const { colorHex, hat, mood } = opts;
  ctx.clearRect(0, 0, w, h);
  const cx = w / 2;
  const headY = h * 0.56;
  const r = w * 0.3;
  const ink = '#2e2a26'; // 暗い岩灰の目と口
  const hatMat = '#3a4a56'; // 帽子 (8 台とも暗い青緑系・従来どおり)

  // 肩 (カート色の作業服)
  ctx.fillStyle = colorHex || '#6E6A66';
  roundRect(ctx, cx - w * 0.34, h * 0.8, w * 0.68, h * 0.2, w * 0.09);
  ctx.fill();

  // 頭 (麦色の球)
  ctx.fillStyle = '#F4DE9A';
  ctx.beginPath();
  ctx.arc(cx, headY, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(46, 42, 38, 0.45)';
  ctx.lineWidth = Math.max(1, w * 0.028);
  ctx.stroke();

  // 目と口
  const eyeY = headY - r * 0.12;
  const eyeDX = r * 0.38;
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.lineWidth = Math.max(1.2, w * 0.045);
  ctx.lineCap = 'round';
  if (mood === 'joy') {
    // 閉じたにこりの目 (^ ^)
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(cx + sx * eyeDX, eyeY + r * 0.12, r * 0.22, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }
    // 開いた笑み
    ctx.beginPath();
    ctx.arc(cx, headY + r * 0.22, r * 0.32, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
    // 朱赤のほっぺ
    ctx.fillStyle = 'rgba(217, 91, 67, 0.35)';
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(cx + sx * r * 0.62, headY + r * 0.3, r * 0.16, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (mood === 'sad') {
    // 点の目 + 困った眉 (内側が上がる) + 下向きの口
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(cx + sx * eyeDX, eyeY, r * 0.09, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx + sx * (eyeDX + r * 0.2), eyeY - r * 0.3);
      ctx.lineTo(cx + sx * (eyeDX - r * 0.2), eyeY - r * 0.44);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(cx, headY + r * 0.66, r * 0.3, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    // 薄空青の汗
    ctx.fillStyle = '#8FD0EA';
    ctx.beginPath();
    ctx.ellipse(cx + r * 0.98, headY - r * 0.15, r * 0.12, r * 0.18, 0.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (mood === 'wait') {
    // 点の目 + 一直線の口 (まだ走っている・集中)
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(cx + sx * eyeDX, eyeY, r * 0.09, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.2, headY + r * 0.36);
    ctx.lineTo(cx + r * 0.2, headY + r * 0.36);
    ctx.stroke();
  } else {
    // ok: 点の目と小的な笑み
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(cx + sx * eyeDX, eyeY, r * 0.09, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(cx, headY + r * 0.24, r * 0.24, Math.PI * 0.2, Math.PI * 0.8);
    ctx.stroke();
  }

  // 帽子 (気分の絵の上にのる・8 台の見分けの 2D 版)
  const hy = headY - r * 0.72;
  ctx.fillStyle = hatMat;
  if (hat === 'cone') {
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.55, hy);
    ctx.lineTo(cx, hy - r * 0.95);
    ctx.lineTo(cx + r * 0.55, hy);
    ctx.closePath();
    ctx.fill();
  } else if (hat === 'brim') {
    ctx.beginPath();
    ctx.ellipse(cx, hy, r * 0.78, r * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, hy, r * 0.34, Math.PI, 0);
    ctx.fill();
  } else if (hat === 'round') {
    ctx.beginPath();
    ctx.arc(cx, hy, r * 0.42, Math.PI, 0);
    ctx.fill();
  } else if (hat === 'flat') {
    roundRect(ctx, cx - r * 0.5, hy - r * 0.16, r * 1.0, r * 0.3, r * 0.08);
    ctx.fill();
  } else if (hat === 'flag') {
    ctx.beginPath();
    ctx.arc(cx, hy, r * 0.38, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = hatMat;
    ctx.lineWidth = Math.max(1, w * 0.03);
    ctx.beginPath();
    ctx.moveTo(cx + r * 0.25, hy - r * 0.1);
    ctx.lineTo(cx + r * 0.45, hy - r * 0.8);
    ctx.stroke();
    ctx.fillStyle = '#D95B43'; // 旗の差し色
    ctx.beginPath();
    ctx.moveTo(cx + r * 0.45, hy - r * 0.8);
    ctx.lineTo(cx + r * 0.85, hy - r * 0.6);
    ctx.lineTo(cx + r * 0.45, hy - r * 0.42);
    ctx.closePath();
    ctx.fill();
  } else if (hat === 'tuft') {
    ctx.beginPath();
    ctx.arc(cx, hy, r * 0.36, Math.PI, 0);
    ctx.fill();
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + sx * r * 0.08, hy - r * 0.1);
      ctx.lineTo(cx + sx * r * 0.26, hy - r * 0.62);
      ctx.lineTo(cx + sx * r * 0.42, hy - r * 0.1);
      ctx.closePath();
      ctx.fill();
    }
  } else if (hat === 'ring') {
    ctx.beginPath();
    ctx.arc(cx, hy, r * 0.38, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = hatMat;
    ctx.lineWidth = Math.max(1.5, w * 0.05);
    ctx.beginPath();
    ctx.ellipse(cx, hy + r * 0.04, r * 0.52, r * 0.16, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (hat === 'visor') {
    ctx.beginPath();
    ctx.arc(cx, hy, r * 0.38, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(cx - r * 0.52, hy + r * 0.02, r * 1.04, r * 0.12);
  }
}