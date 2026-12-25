// logo.js — タイトルのロゴ (回22・2 周目は回57・3 周目は回91・4 周目は回125・
// canvas 2D でその場で描く。外の画像は無い)
//
// icons.js と同じ形 (回20 の教訓): **pure module** にする。
//   - top-level で document / window を触らない (node でも import できる)
//   - import しない (依存なし = link 失敗が起きない)
//   - 新しい canvas API (roundRect など) は使わない (手書きの path だけ)
//   - 描画は drawLogo() に全部閉じ、失敗したら false を返すだけ (投げない)
//     (main.js 側でも try/catch するので、ロゴが壊れても DOM の題は残る)
//
// 形の決まり (ART: 大きく丸い字・濃い縁取り・白く光らせない):
//   回91 (3 周目): 題の 2 行を やわらかい 上り 弧 (アーチ) に 載せ、字ごとに
//   接線 へ 回す。厚み (押し出し) は 3 段 重ねて おもちゃの 札のように する。
//   回125 (4 周目): ロゴを **札と 紋 (エンブレム)** に しめる。
//   - 3 周目の 「字の うしろの 町と穴の 絵」は 外した: 後ろの 3D の 町と
//     二重になって 紙の 貼り物 に見え、実演の穴を 隠していた (回125 の
//     title.png で 確認)。後ろの 場面は 3D の 実演 (main.js の demo) が 担当。
//   - 代わりに 字の 上に 紋を 1 つ: 明るい縁の 穴と、その中に 落ちる コーン。
//     ロゴの 形そのもの (このゲームの 物語を 一文字の 印に 詰める)。
//     コーンは 上から 落ちて 縁に 触り (土の粉むれが 立つ)、暗い穴の 中へ
//     沈む。縁を 温かい黄の弧が 走る。
//   - 紋は 字より 先に 描く (字が 手前)。コーンが 1 行目の 字の うしろを
//     抜けて 穴へ 落ちる 重ねに なる (紋と 字の 奥行き)。
//   drawLogo(canvas) は 1 枚の静な絵 (t は SINK_POSE)。
//   drawLogo(canvas, t) は t 秒の姿勢 (main.js がタイトル中にゆっくり差し替える)。
//   サイクル 3.6 秒: コーンが 上から 落ちる → 縁に 触る → 沈む → 透明で 隠して 最初へ
//   (明滅ではなく 1 回の 沈み)。

const OUTLINE = '#4a6a3a'; // 濃い緑の縁取り (遊びの文字と同じ組み)
const EXTRUDE = '#3a5229'; // 字の厚み (もう少し濃い緑)
const FONT = '"Hiragino Maru Gothic ProN", "BIZ UDPGothic", "Yu Gothic", "Noto Sans JP", sans-serif';
const SINK_CYCLE = 3.6; // 沈み 1 回の長さ (秒)
const SINK_POSE = 1.15; // 1 枚の静な絵の姿勢 (コーンが縁の上がりはっきり見えるところ)

// ---------- 手書きの path 部品 ----------
function poly(g, pts) {
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.closePath();
}

// ---------- 一行の文字 (回91: 上り 弧 + 字ごとの 接線 回転 + 3 段の 厚み) ----------
// arch: 弧の 高さ (px・正で 中央が 上へ)。u は 一行の 左右 (-1..1)。
// fill は上から bottom への gradient (白く光らせない温かい黄)。
function drawArchLine(g, text, cx, baseline, size, bottom, arch) {
  g.font = '900 ' + size + 'px ' + FONT;
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  const chars = Array.from(text);
  const widths = chars.map((ch) => g.measureText(ch).width);
  const spacing = size * 0.05;
  let total = spacing * (chars.length - 1);
  for (const w of widths) total += w;
  let x = cx - total / 2;
  const n = chars.length;
  chars.forEach((ch, i) => {
    const w = widths[i];
    const u = n <= 1 ? 0 : (i / (n - 1)) * 2 - 1; // -1 (左) .. 1 (右)
    const yOff = -arch * (1 - u * u); // 中央が arch だけ 上
    // 弧の 接線の 傾き: dy/dx = 4・arch・u / 幅 (右ほど 下へ・左ほど 上へ)
    const rot = Math.atan2((4 * arch * u) / Math.max(1, total), 1) + Math.sin(i * 1.9 + 0.6) * 0.02;
    g.save();
    g.translate(x + w / 2, baseline + yOff);
    g.rotate(rot);
    g.lineJoin = 'round';
    // 厚み (押し出し): 同じ字を 下へ 3 段 ずらして 濃い緑で 積む (回91: 2 段→3 段)
    for (let s = 3; s >= 1; s--) {
      g.save();
      g.translate(size * 0.013 * s, size * 0.05 * s);
      g.strokeStyle = EXTRUDE;
      g.lineWidth = size * 0.15;
      g.strokeText(ch, -w / 2, 0);
      g.fillStyle = EXTRUDE;
      g.fillText(ch, -w / 2, 0);
      g.restore();
    }
    // やわらかい影 (画面上ではなく文字の下にだけ)
    g.save();
    g.translate(size * 0.02, size * 0.1);
    g.strokeStyle = 'rgba(40, 50, 30, 0.30)';
    g.lineWidth = size * 0.16;
    g.strokeText(ch, -w / 2, 0);
    g.restore();
    // 濃い縁取り + 明るい fill
    g.strokeStyle = OUTLINE;
    g.lineWidth = size * 0.14;
    g.strokeText(ch, -w / 2, 0);
    const grad = g.createLinearGradient(0, -size * 0.9, 0, size * 0.2);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(1, bottom);
    g.fillStyle = grad;
    g.fillText(ch, -w / 2, 0);
    g.restore();
    x += w + spacing;
  });
}

// ---------- 紋 (回125): 字の 上に 置く ロゴの 印 — 穴と 落ちる コーン ----------
// cx・cy: 穴の 中心。明るい縁・層のある 暗い穴・沈んでいく コーン・
// 縁に 触ると 立つ 土の粉むれ・走る 温かい黄の弧。3 周目の 家と きは
// 置かない (後ろの 3D の 実演が 町の 役を する)。
function drawEmblem(g, cx, cy, t) {
  const p = sinkPose(t);
  // 明るい縁 (回57 からの 組み)
  g.beginPath();
  g.ellipse(cx, cy, 118, 38, 0, 0, Math.PI * 2);
  g.fillStyle = '#fbf3dc';
  g.fill();
  g.strokeStyle = '#4a3a2a';
  g.lineWidth = 6;
  g.stroke();
  // コーン (沈んでいく。下端は後の暗い穴で覆う)
  drawCone(g, cx + 26, cy + p.dy, -0.45 + p.sink * 0.25, p.fade, 1.0);
  // 暗い穴 (コーンの下端を覆って「沈んでいく」感じにする。層を 2 段)
  g.beginPath();
  g.ellipse(cx, cy + 5, 96, 29, 0, 0, Math.PI * 2);
  g.fillStyle = '#241610';
  g.fill();
  g.beginPath();
  g.ellipse(cx, cy + 8, 62, 16, 0, 0, Math.PI * 2);
  g.fillStyle = '#120a06';
  g.fill();
  // 土の粉むれ (コーンが 縁に 触る ころ 立って 上へ 抜ける)
  if (p.ph > 0.45 && p.ph < 0.92) {
    const d = (p.ph - 0.45) / 0.47; // 0→1
    const a = 0.55 * Math.sin(Math.PI * Math.min(1, d)); // 立って 抜ける
    g.fillStyle = 'rgba(214, 192, 158, ' + a.toFixed(3) + ')';
    g.beginPath();
    g.arc(cx - 66, cy - 14 - d * 22, 10 + d * 7, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.arc(cx + 74, cy - 9 - d * 17, 8 + d * 6, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.arc(cx - 32, cy - 24 - d * 24, 6 + d * 5, 0, Math.PI * 2);
    g.fill();
  }
  // 縁の光の弧 (温かい黄・白く光らせない。沈みの 進みで 弧が 走る)
  const a0 = Math.PI * 1.05 + p.sink * 0.5;
  g.beginPath();
  g.ellipse(cx, cy, 102, 32, 0, a0, a0 + Math.PI * 0.9);
  g.strokeStyle = '#fff3b0';
  g.lineWidth = 5;
  g.lineCap = 'round';
  g.stroke();
}

// ---------- コーン (沈みの 姿勢は sinkPose から・sc は 大きさ。回125: 紋では 1.0) ----------
function drawCone(g, x, y, rot, alpha, sc) {
  const s = typeof sc === 'number' && sc > 0 ? sc : 1.4;
  g.save();
  g.globalAlpha = alpha;
  g.translate(x, y);
  g.rotate(rot);
  g.scale(s, s);
  g.lineJoin = 'round';
  poly(g, [[0, -56], [32, 36], [-32, 36]]);
  g.fillStyle = '#e8703a';
  g.fill();
  g.strokeStyle = '#4a3a2a';
  g.lineWidth = 5;
  g.stroke();
  poly(g, [[-14, -6], [14, -6], [20, 10], [-20, 10]]);
  g.fillStyle = '#f5f0e0';
  g.fill();
  poly(g, [[-42, 34], [42, 34], [36, 48], [-36, 48]]);
  g.fillStyle = '#e8703a';
  g.fill();
  g.stroke();
  g.restore();
}

// t (秒) から 沈みの 姿勢 を 作る:
//   ph 0→0.5: コーンが 上から 落ちる (加速・縁の 上へ)
//   ph 0.5→0.88: 縁を 通り 暗い穴の 中へ 沈む
//   ph 0.86→1: 透明で 隠して 最初へ (明滅ではなく 1 回の 沈み)
// 回125: 落ち始めを -88 に した (紋の 上に 収まる 高さ。3 周目は -130 で
// canvas の 上端を 切っていた)。沈みは -8 → +52 (縁のすぐ下から 穴の 中へ)。
function sinkPose(t) {
  const ph = (((t % SINK_CYCLE) + SINK_CYCLE) % SINK_CYCLE) / SINK_CYCLE;
  const fall = Math.min(1, ph / 0.5);
  const dyFall = -88 + fall * fall * 80; // -88 → -8 (縁のすぐ上)
  let dy = dyFall;
  let sink = 0;
  if (ph > 0.5) {
    sink = Math.min(1, (ph - 0.5) / 0.38);
    const e = sink * sink * (3 - 2 * sink); // smoothstep: ゆっくり 沈む
    dy = -8 + e * 60; // -8 → +52 (穴の 中へ)
  }
  const fade = ph > 0.86 ? Math.max(0, 1 - (ph - 0.86) / 0.14) : Math.min(1, ph / 0.08);
  return { ph, dy, sink, fade };
}

// canvas にロゴを描く。t (秒) を 渡せば 沈みの 姿勢 に なる (無ければ 静な絵)。
// 成功したら true。
// canvas が無い・2D context が取れない・描画中に失敗時は false を返すだけ
// (投げない — main.js のタイトルを壊さない)。
export function drawLogo(canvas, t) {
  if (!canvas || typeof canvas.getContext !== 'function') return false;
  let g = null;
  try { g = canvas.getContext('2d'); } catch (e) { g = null; }
  if (!g) return false;
  try {
    const W = canvas.width || 1200;
    const H = canvas.height || 480;
    const time = typeof t === 'number' && isFinite(t) ? t : SINK_POSE;
    g.clearRect(0, 0, W, H);
    // 1200×520 の 設計を canvas の 大きさに 合わせて 収める (一様な 縮小)
    const k = Math.min(W / 1200, H / 520);
    g.save();
    g.translate((W - 1200 * k) / 2, (H - 520 * k) / 2);
    g.scale(k, k);
    // 紋を うしろに・字を 手前に (コーンが 1 行目の 字の うしろを 抜けて 穴へ 落ちる)
    drawEmblem(g, 600, 150, time);
    drawArchLine(g, 'ぽっかり町', 600, 372, 148, '#ffe9a8', 22);
    drawArchLine(g, 'のおかたづけ', 600, 474, 82, '#ffd98a', 12);
    g.restore();
  } catch (e) {
    return false;
  }
  return true;
}