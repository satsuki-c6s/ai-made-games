// js/title.js — タイトル画面の題字とコースの選び方の絵 (第 16 回)
// three 非依存の純 canvas 2D。import 時の副作用なし (node のスモークテストのため)。
// 色は ART の 5 色の組み (橘・汐・若葉・陽向・鉄墨) と紙色 #f4efe4 だけを使う。

// コースの選び方に表示する 3 本 (名前と小さな形)。
// preview は「作っている途中のコース」の見取り図用の点の列 (x, z)。
// course 0 は本物 (track.js のサンプル) を描くので preview は null。
export const COURSES = [
  {
    name: '風車谷・果樹の丘',
    desc: 'ゆらゆらの丘と果樹園の道',
    playable: true,
    preview: null,
  },
  {
    name: '川沿いの崖',
    desc: '川沿いに延びる細い道と崖',
    playable: false,
    preview: [
      [0, 0], [46, -14], [86, -4], [104, 22], [92, 44], [60, 40],
      [38, 54], [8, 48], [-12, 26],
    ],
  },
  {
    name: '風車の尾根',
    desc: '風車がならぶ尾根のくねった道',
    playable: false,
    preview: [
      [0, 10], [30, -6], [58, 4], [74, -10], [64, -26], [36, -24],
      [22, -38], [44, -48], [70, -44], [86, -28], [80, -6], [92, 8],
      [70, 20], [40, 16], [16, 26],
    ],
  },
];

const FONT = '"Hiragino Sans", "Yu Gothic", "Noto Sans JP", sans-serif';

// ---- 題字 「風車谷ドリフト杯」 ----
// 重ね順: 柔らかい影 → 鉄墨の太い縁取り → 紙色の細い縁取り → 明暗のグラデの面。
// 下に橘の「ドリフトの筋」 (うねる 2 本の線) を引いて、タイトルであることを示す。
export function drawTitleLogo(cv) {
  const g = cv.getContext('2d');
  const W = cv.width, H = cv.height;
  g.clearRect(0, 0, W, H);

  const text = '風車谷ドリフト杯';
  const fs = Math.round(H * 0.44);
  g.font = `bold ${fs}px ${FONT}`;
  const spacing = Math.round(fs * 0.07);
  const chars = [...text];
  const widths = chars.map((ch) => g.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0) + spacing * (chars.length - 1);
  let x = (W - total) / 2;
  const baseY = Math.round(H * 0.56);
  const xs = [];
  for (let i = 0; i < chars.length; i++) {
    xs.push([chars[i], x]);
    x += widths[i] + spacing;
  }
  const drawAll = (fn) => { for (const [ch, cx] of xs) fn(ch, cx); };

  // 1) 柔らかい影 (下に落として遠ざける)
  g.save();
  g.shadowColor = 'rgba(20, 30, 50, 0.55)';
  g.shadowBlur = Math.round(fs * 0.18);
  g.shadowOffsetY = Math.round(fs * 0.09);
  g.fillStyle = 'rgba(30, 38, 58, 0.9)';
  drawAll((ch, cx) => g.fillText(ch, cx, baseY));
  g.restore();

  // 2) 縁取り: 鉄墨の太い線 → その上に紙色の細い線 (二重の縁)
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.strokeStyle = '#3a3f4a';
  g.lineWidth = Math.round(fs * 0.16);
  drawAll((ch, cx) => g.strokeText(ch, cx, baseY));
  g.strokeStyle = 'rgba(244, 239, 228, 0.92)';
  g.lineWidth = Math.round(fs * 0.05);
  drawAll((ch, cx) => g.strokeText(ch, cx, baseY));

  // 3) 面: 紙色 → 陽向の明暗グラデ (影や縁取りと合わせて付加色は使わない)
  const grad = g.createLinearGradient(0, baseY - fs, 0, baseY + fs * 0.18);
  grad.addColorStop(0, '#f8f4ea');
  grad.addColorStop(0.62, '#f4efe4');
  grad.addColorStop(1, '#f2c230');
  g.fillStyle = grad;
  drawAll((ch, cx) => g.fillText(ch, cx, baseY));

  // 4) 橘のドリフトの筋: 題字の下をうねって抜ける 2 本の線
  g.lineCap = 'round';
  g.strokeStyle = '#e8622d';
  g.lineWidth = Math.round(fs * 0.085);
  g.beginPath();
  g.moveTo(W * 0.16, H * 0.80);
  g.bezierCurveTo(W * 0.36, H * 0.92, W * 0.60, H * 0.70, W * 0.84, H * 0.84);
  g.stroke();
  g.strokeStyle = 'rgba(232, 98, 45, 0.45)';
  g.lineWidth = Math.round(fs * 0.035);
  g.beginPath();
  g.moveTo(W * 0.20, H * 0.90);
  g.bezierCurveTo(W * 0.40, H * 0.99, W * 0.62, H * 0.80, W * 0.80, H * 0.92);
  g.stroke();
}

// ---- コースの小さな形 (選び方のカードの絵) ----
// idx 0 は本物の track.samples (x/z 平面)、それ以外は COURSES[idx].preview の点。
// 閉じた輪をなめらかにたどり: 鉄墨の下地 → 紙色 (または薄紙色) の上線 → 陽向の門の印。
function traceClosed(g, pts) {
  const n = pts.length;
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  g.beginPath();
  let m = mid(pts[n - 1], pts[0]);
  g.moveTo(m[0], m[1]);
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n];
    const mm = mid(p, q);
    g.quadraticCurveTo(p[0], p[1], mm[0], mm[1]);
  }
  g.closePath();
}

export function drawCourseThumb(cv, idx, samples) {
  const g = cv.getContext('2d');
  const W = cv.width, H = cv.height;
  g.clearRect(0, 0, W, H);

  let pts;
  if (idx === 0 && samples && samples.length > 8) {
    pts = [];
    for (let i = 0; i < samples.length; i += 6) pts.push([samples[i].x, samples[i].z]);
  } else {
    pts = COURSES[idx].preview.map(([x, z]) => [x, z]);
  }

  // 枠 (余白 12 px) に収める
  const pad = 12;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, z] of pts) {
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  const dx = Math.max(1e-6, maxX - minX), dz = Math.max(1e-6, maxZ - minZ);
  const s = Math.min((W - pad * 2) / dx, (H - pad * 2) / dz);
  const ox = (W - dx * s) / 2 - minX * s, oz = (H - dz * s) / 2 - minZ * s;
  const tp = pts.map(([x, z]) => [x * s + ox, z * s + oz]);

  const locked = !COURSES[idx].playable;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  // 下地 (暗い縁) → 上線
  g.strokeStyle = 'rgba(35, 40, 56, 0.9)';
  g.lineWidth = 8;
  traceClosed(g, tp);
  g.stroke();
  g.strokeStyle = locked ? 'rgba(244, 239, 228, 0.45)' : '#f4efe4';
  g.lineWidth = 4;
  traceClosed(g, tp);
  g.stroke();
  // スタートとゴールの門 (陽向の小さな四角)
  g.fillStyle = '#f2c230';
  g.fillRect(tp[0][0] - 4, tp[0][1] - 4, 8, 8);
}