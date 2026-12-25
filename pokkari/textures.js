// textures.js — 面の模様 (回26 つくり・回61 で 2 周目・回95 で 3 周目・回129 で 4 周目)
// 木目・厚紙・れんが・石畳・ガラスの模様を canvas 2D でその場で描く (外の画像は無い)。
// 模様は全部 白黒の明度 (白 ≈ 地色): 色は material の color / 頂点色が持つので、
// 色違いは色を変えるだけで作れる (ART: 1 種 3 色以上の色違い)。
//
// 回61 (2 周目) の変更:
//   - 木目: 板の継ぎ目 (暗い線 + 明るい沿線)・うねりの強い筋・こぶの輪と
//     中心・木口方面的な細かいささくれ。
//   - 厚紙: 段ボールの波形 (ライナー 2 本の間の波)・テープの帯・
//     小包の印刷マーク (絵だけ・文字なし)・繊維のぶつぶつ。
//   - れんが: 6 行 × 3 列・れんが 1 枚ごとの濃淡を広く・目地の影と沿線の
//     ハイライト・かけら (角のけげれ)。
//   - 石畳: 6×6 の石・石ごとの濃淡・隙間を埋める小石・上面的なぶつぶつ。
//   - ガラス: 斜めの光の筋 (従来) + 枠の十字 (むねん)・四隅の暗さ・
//     小さな反射の三角。
//
// 回95 (3 周目) の変更 — 前より一段良く:
//   - 木目: 板ごとの 突っ切り継ぎ目 (縦の合い + 打ちっぱなしの 2 本の釘)・
//     明るい 晩材の筋 (濃筋と 薄筋が 交互)・風雨の スジ (灰色の 縦の 筋)・
//     ささくれを 増やす。
//   - 厚紙: 波形の 2 枚目 (半期ずらし → 段が 深い 読みに)・ライナーのしたの
//     影の帯・すりへり (斜めの 薄い 傷)・上向きの 矢印マーク (絵だけ)・
//     四隅の 擦れ (明るい 丸)。
//   - れんが: 焼きすぎの 濃い れんが と 砂利の 薄い れんが が 混じる・
//     濃淡の ぶつぶつを 2 色 (暗い粒 + 明るい粒) に・目地の 砂の粒。
//   - 石畳: 石ごとの ひび (短い 暗い线)・大きい石と 小さい石の 2 種 (一部の
//      Cell は 小石 2 個)・隙間の 小石を 増やす。
//   - ガラス: 縦の 明暗の 勾配 (上が 明るい)・細かい 筋を 1 本 足す・
//     小さな 気泡 (丸)・枠の 四隅の ねじの点。
//
// 回129 (4 周目) の変更 — 前より一段良く:
//   - 木目: 釘の 錆の スジ・板の 下端の べベルの 暗い線・木片 (短い 明るい
//     横筋 — 柾目の 効き)・風雨の 割れ (短い 縦の ひび 3 本)。
//   - 厚紙: 縦の 折り目 (箱の 折りじわ — 暗い線 + 明るい 沿線)・印鑑の
//     二重丸マーク (絵だけ)・繊維の 立ち毛 (短い ストローク)・右ふちの
//     影の帯 (箱の 影の側)。
//   - れんが: 白華 (表面の うすい 白い 斑 — 遅い 楕円の パッチ)・れんが
//     上端の 焼きの 帯 (窯の ムラ)・小さい 孔 (暗い点 2 つ)。
//   - 石畳: 石の つきあたりの 暗い 輪 (継ぎ目側が 暗く — 石が 浮いて見える)・
//     擦れて 明るい 石 (一部は 上のハイライトが 明るい)・隙間の コケの
//     斑 (暗い点の 集まり)。
//   - ガラス: 空の 反射の 帯 (上部の 横の 明るい 帯 2 本)・大きな 筋の
//     キラリ (小さい 明るい点 3 つ)・枠の 内側の 影の 線 (ガラスの 奥行き)。
//
// 安全装置 (icons.js / logo.js と同じ形):
//   - import しない・top-level で document / window を触らない → node でも import できる
//   - 各 draw 関数は 失敗時に false を返すだけ (投げない)
//   - canvas が無い・context が取れない・途中で失敗しても false
//   - グラデーションが 作れない環境 (test の mock) では うすい 四角の 代理で
//     同じ 感じを 出す (回61 の ガラス と 同じ 工夫)。
//
// drawXxx(canvas, seed): seed は同じ値なら同じ模様 (決定論的)。
// town.js が canvas を つくって draw を呼び、THREE.CanvasTexture に包む。

export const TEX_KINDS = ['wood', 'cardboard', 'brick', 'cobble', 'glass'];

// 決定論的な乱数 (mulberry32) — 同じ seed なら同じ模様
function rng(seed) {
  let a = (seed >>> 0) || 1;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function ctx2d(canvas) {
  if (!canvas || typeof canvas.getContext !== 'function') return null;
  try { return canvas.getContext('2d'); } catch (e) { return null; }
}

function shade(v) {
  const c = Math.max(0, Math.min(255, Math.round(v)));
  return 'rgb(' + c + ',' + c + ',' + c + ')';
}

// ---------- 木目 (縦の筋とこぶ・板の継ぎ目) ----------
// 縦 (v 方向) に筋が走る: 柱・幹・すのこ板の側面で縦の木目になる。
// 回61: 板ごとの帯に 継ぎ目 (暗い線 + したの明るい沿線) を足す。
// 回95: 突っ切り継ぎ目と釘・晩材の薄筋・風雨の スジ・ささくれ増量。
export function drawWood(canvas, seed) {
  const g = ctx2d(canvas);
  if (!g) return false;
  try {
    const w = canvas.width || 0, h = canvas.height || 0;
    if (w < 8 || h < 8) return false;
    const r = rng(seed);
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, w, h);
    // 明度の帯 (板ごとのわずかな濃淡) と 継ぎ目
    const planks = 5;
    for (let i = 0; i < planks; i++) {
      const y0 = (i / planks) * h;
      g.globalAlpha = 0.5;
      g.fillStyle = shade(226 + r() * 28);
      g.fillRect(0, y0, w, h / planks + 1);
      g.globalAlpha = 1;
      // 継ぎ目: 板の境の暗い線 + そのしたの明るい沿線 (回61)
      g.fillStyle = 'rgba(84,56,30,0.30)';
      g.fillRect(0, y0, w, 1.2);
      g.fillStyle = 'rgba(255,255,255,0.35)';
      g.fillRect(0, y0 + 1.2, w, 1.0);
      // 突っ切り継ぎ目 (回95): 板の真ん中の 縦の合い + 打ちっぱなしの 2 本の釘
      const jx = w * (0.18 + r() * 0.64);
      g.fillStyle = 'rgba(84,56,30,0.20)';
      g.fillRect(jx, y0 + 2.5, 1.2, h / planks - 4);
      g.fillStyle = 'rgba(255,255,255,0.22)';
      g.fillRect(jx + 1.2, y0 + 2.5, 0.9, h / planks - 4);
      g.fillStyle = 'rgba(70,46,24,0.32)';
      g.beginPath(); g.arc(jx - 3.5, y0 + h / planks * 0.30, 1.1, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(jx + 4.5, y0 + h / planks * 0.72, 1.1, 0, Math.PI * 2); g.fill();
      // 釘の 錆の スジ (回129): 釘の したに うすい 縦の スジ (古い 鉄の 錆)
      g.fillStyle = 'rgba(96,60,28,0.08)';
      g.fillRect(jx - 4, y0 + h / planks * 0.30 + 1.5, 1.2, 5 + r() * 5);
      g.fillRect(jx + 4, y0 + h / planks * 0.72 + 1.5, 1.2, 4 + r() * 4);
      // 板の 下端の べベル (回129): 板の 下端に うすい 暗い線 (板が 浮いて 見える)
      g.fillStyle = 'rgba(70,46,24,0.12)';
      g.fillRect(0, y0 + h / planks - 1.4, w, 1.4);
    }
    // 木目の筋 (縦のうねる線。2 重のサインで ゆらぎを足す)
    // 回95: 濃筋のほかに 明るい 晩材の 薄筋を 3 割ほど 混ぜる (濃淡が 交互に 読める)
    for (let i = 0; i < 46; i++) {
      const x0 = r() * w;
      const amp = 0.8 + r() * 3.2;
      const phase = r() * 6.28;
      const freq = 0.03 + r() * 0.03;
      const light = r() < 0.3;
      g.strokeStyle = light
        ? 'rgba(255,250,238,' + (0.10 + r() * 0.10).toFixed(3) + ')'
        : 'rgba(70,45,22,' + (0.05 + r() * 0.11).toFixed(3) + ')';
      g.lineWidth = light ? 0.5 + r() * 0.8 : 0.5 + r() * 1.4;
      g.beginPath();
      for (let y = 0; y <= h; y += 4) {
        const x = x0 + Math.sin(y * freq + phase) * amp
          + Math.sin(y * 0.11 + phase * 2) * amp * 0.3;
        if (y === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
    }
    // 風雨の スジ (回95): 灰色の 薄い 縦の 筋 (古い 木の 風合い)
    for (let i = 0; i < 6; i++) {
      g.fillStyle = 'rgba(148,148,142,' + (0.04 + r() * 0.05).toFixed(3) + ')';
      g.fillRect(r() * w, 0, 2 + r() * 5, h);
    }
    // 木片 (回129): 短い 明るい 横の 筋 (柾目の 効き — 板に 光が 差す 感じ)
    for (let i = 0; i < 16; i++) {
      g.fillStyle = 'rgba(255,248,230,' + (0.08 + r() * 0.08).toFixed(3) + ')';
      g.fillRect(r() * w, r() * h, 3 + r() * 6, 1);
    }
    // 風雨の 割れ (回129): 板の 端の 短い 縦の ひび (2〜3 本)
    for (let i = 0; i < 3; i++) {
      const x = r() * w, y = r() * h, len = 6 + r() * 9;
      g.fillStyle = 'rgba(60,38,18,' + (0.10 + r() * 0.08).toFixed(3) + ')';
      g.fillRect(x, y, 1, len);
      g.fillStyle = 'rgba(255,250,240,0.10)';
      g.fillRect(x + 1, y, 0.7, len);
    }
    // こぶ (輪のリング 3〜4 個 + 暗い中心 +上下のささくれ)
    const knots = 2 + Math.floor(r() * 2);
    for (let k = 0; k < knots; k++) {
      const x = r() * w, y = r() * h, rr = 2 + r() * 3;
      for (let ring = 4; ring >= 1; ring--) {
        g.strokeStyle = 'rgba(80,50,24,' + (0.06 + ring * 0.05).toFixed(3) + ')';
        g.lineWidth = 1;
        g.beginPath();
        g.ellipse(x, y, rr * ring * 0.65, rr * ring, 0, 0, Math.PI * 2);
        g.stroke();
      }
      // 中心 (濃い点)
      g.fillStyle = 'rgba(64,40,18,0.35)';
      g.beginPath();
      g.ellipse(x, y, rr * 0.4, rr * 0.55, 0, 0, Math.PI * 2);
      g.fill();
      // こぶの上下を 横切る 短い筋 (木が回って通る 感じ)
      for (let s = 0; s < 3; s++) {
        const yy = y + (s - 1) * rr * 2.4;
        g.strokeStyle = 'rgba(76,48,22,0.10)';
        g.lineWidth = 0.8;
        g.beginPath();
        g.moveTo(x - rr * 3, yy);
        g.quadraticCurveTo(x, yy + (s - 1) * -rr * 0.8, x + rr * 3, yy);
        g.stroke();
      }
    }
    // ささくれ (細かい 縦の ぶつぶつ。回95: 120 → 140)
    for (let i = 0; i < 140; i++) {
      g.fillStyle = 'rgba(90,60,32,' + (0.03 + r() * 0.05).toFixed(3) + ')';
      g.fillRect(r() * w, r() * h, 1, 1 + r() * 2);
    }
    return true;
  } catch (e) { return false; }
}

// ---------- 厚紙 (段ボールの波形と繊維・テープ) ----------
// 横 (u 方向) の 段ボールの波形と繊維のぶつぶつ。箱・植木鉢の縁・家の壁に。
// 回61: ライナー 2 本の間の 波形・テープの帯・印刷マーク (絵だけ) を足す。
// 回95: 波形の 2 枚目・ライナーの影・すりへり・上向きの 矢印・四隅の 擦れ。
export function drawCardboard(canvas, seed) {
  const g = ctx2d(canvas);
  if (!g) return false;
  try {
    const w = canvas.width || 0, h = canvas.height || 0;
    if (w < 8 || h < 8) return false;
    const r = rng(seed);
    g.fillStyle = shade(250);
    g.fillRect(0, 0, w, h);
    // 段ボールの段: 波形のライン (ライナー 2 本の間を 波が 走る)
    for (let y = 3; y < h; y += 12) {
      // ライナー (まっすぐな 2 本) と そのしたの 影の帯 (回95: 段が 深いに 読める)
      g.fillStyle = 'rgba(96,64,32,0.10)';
      g.fillRect(0, y, w, 1.4);
      g.fillStyle = 'rgba(96,64,32,0.04)';
      g.fillRect(0, y + 1.4, w, 2.2);
      g.fillStyle = 'rgba(96,64,32,0.05)';
      g.fillRect(0, y + 8, w, 1.2);
      // 波形 (ライナーの間の 波)
      g.strokeStyle = 'rgba(96,64,32,0.08)';
      g.lineWidth = 1;
      g.beginPath();
      for (let x = 0; x <= w; x += 3) {
        const yy = y + 4 + Math.sin(x * 0.35 + r() * 0.02) * 1.6;
        if (x === 0) g.moveTo(x, yy); else g.lineTo(x, yy);
      }
      g.stroke();
      // 波形の 2 枚目 (回95: 半期ずらし → 段の 奥行きが 二重に 読める)
      g.strokeStyle = 'rgba(96,64,32,0.05)';
      g.beginPath();
      for (let x = 0; x <= w; x += 3) {
        const yy = y + 4 + Math.sin(x * 0.35 + 1.6) * 1.6;
        if (x === 0) g.moveTo(x, yy); else g.lineTo(x, yy);
      }
      g.stroke();
    }
    // 繊維のぶつぶつ
    for (let i = 0; i < 420; i++) {
      g.fillStyle = 'rgba(120,88,48,' + (0.04 + r() * 0.08).toFixed(3) + ')';
      g.fillRect(r() * w, r() * h, 1 + r() * 2.5, 1 + r() * 1.5);
    }
    // すりへり (回95): 斜めの 薄い 傷 (動かした 紙の 擦れ)
    for (let i = 0; i < 8; i++) {
      g.save();
      g.translate(r() * w, r() * h);
      g.rotate(-0.6 + r() * 1.2);
      g.fillStyle = 'rgba(255,252,244,' + (0.05 + r() * 0.07).toFixed(3) + ')';
      g.fillRect(0, 0, 10 + r() * 26, 1.6);
      g.restore();
    }
    // テープの帯 (縦の 半透明の 明るい帯)
    g.fillStyle = 'rgba(255,255,255,0.22)';
    g.fillRect(w * 0.44, 0, w * 0.12, h);
    g.fillStyle = 'rgba(120,96,64,0.08)';
    g.fillRect(w * 0.44, 0, 1.2, h);
    g.fillRect(w * 0.56 - 1.2, 0, 1.2, h);
    // 印刷マーク (小包の 絵: 四角と 線と 丸。文字は 書かない)
    g.strokeStyle = 'rgba(90,70,50,0.20)';
    g.lineWidth = 1.5;
    g.strokeRect(w * 0.10, h * 0.58, w * 0.20, h * 0.13);
    g.beginPath();
    g.moveTo(w * 0.62, h * 0.18); g.lineTo(w * 0.86, h * 0.18);
    g.moveTo(w * 0.62, h * 0.26); g.lineTo(w * 0.80, h * 0.26);
    g.stroke();
    g.beginPath();
    g.arc(w * 0.74, h * 0.66, w * 0.05, 0, Math.PI * 2);
    g.stroke();
    // 上向きの 矢印 (回95: 「上」の 絵マーク — 文字は 書かない)
    g.strokeStyle = 'rgba(90,70,50,0.22)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(w * 0.30, h * 0.32); g.lineTo(w * 0.30, h * 0.14);
    g.moveTo(w * 0.26, h * 0.20); g.lineTo(w * 0.30, h * 0.13); g.lineTo(w * 0.34, h * 0.20);
    g.stroke();
    // 縦の 折り目 (回129): 箱の 折りじわ (暗い線 + 明るい 沿線)
    const fx = w * 0.22;
    g.fillStyle = 'rgba(96,64,32,0.14)';
    g.fillRect(fx, 0, 1.2, h);
    g.fillStyle = 'rgba(255,252,244,0.16)';
    g.fillRect(fx + 1.2, 0, 1.0, h);
    // 印鑑の マーク (回129): 二重丸 (絵だけ・文字は 書かない)
    g.strokeStyle = 'rgba(120,80,60,0.16)';
    g.lineWidth = 1.2;
    g.beginPath(); g.arc(w * 0.86, h * 0.30, w * 0.055, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(w * 0.86, h * 0.30, w * 0.040, 0, Math.PI * 2); g.stroke();
    // 繊維の 立ち毛 (回129): random の 向き の 短い ストローク (繊維が 立つ)
    g.lineWidth = 0.8;
    for (let i = 0; i < 30; i++) {
      const x = r() * w, y = r() * h, a = r() * Math.PI, l = 3 + r() * 4;
      g.strokeStyle = 'rgba(110,80,44,' + (0.05 + r() * 0.05).toFixed(3) + ')';
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      g.stroke();
    }
    // 右ふちの 影の帯 (回129): 箱の 影の側 (うすい 縦の 帯)
    g.fillStyle = 'rgba(88,58,28,0.06)';
    g.fillRect(w - 4, 0, 4, h);
    // 上下のふちの暗さ (厚紙の断面の感じ)
    g.fillStyle = 'rgba(88,58,28,0.10)';
    g.fillRect(0, 0, w, 3);
    g.fillRect(0, h - 3, w, 3);
    // 四隅の 擦れ (回95): 明るい 丸 (角が 擦れて 白く なった 感じ)
    g.fillStyle = 'rgba(255,250,240,0.10)';
    g.beginPath(); g.arc(0, 0, w * 0.10, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(w, h, w * 0.09, 0, Math.PI * 2); g.fill();
    return true;
  } catch (e) { return false; }
}

// ---------- れんが (行ずれの積み方・6 行) ----------
// 6 行 × 3 列のれんが + 明るい目地 + れんがごとの濃淡。広場 (pal.plaza の色で染まる) に。
// 回61: 行を 4→6 に・濃淡の幅を広げる・目地の影と 沿線のハイライト・かけら。
// 回95: 焼きすぎの 濃いやつと 砂利の 薄いやつが 混じる・2 色の 粒・目地の 砂。
export function drawBrick(canvas, seed) {
  const g = ctx2d(canvas);
  if (!g) return false;
  try {
    const w = canvas.width || 0, h = canvas.height || 0;
    if (w < 8 || h < 8) return false;
    const r = rng(seed);
    // 目地 (地より明るい)
    g.fillStyle = shade(238);
    g.fillRect(0, 0, w, h);
    const rows = 6, cols = 3;
    const bh = h / rows, bw = w / cols;
    const gap = Math.max(1.5, w * 0.008);
    for (let row = 0; row < rows; row++) {
      const off = (row % 2) * (bw / 2); // 行ずらし (れんがの積み方)
      for (let col = -1; col <= cols; col++) {
        const x = col * bw + off + gap / 2;
        const y = row * bh + gap / 2;
        // れんが 1 枚ごとの濃淡 (色違いはここで明度に出る。幅を 広げる)
        // 回95: 1 割が 焼きすぎの 濃い れんが・1 割が 砂利の 薄い れんが
        const roll = r();
        let base;
        if (roll < 0.10) base = 148 + r() * 22;        // 焼きすぎ (濃い)
        else if (roll < 0.20) base = 212 + r() * 30;   // 砂利 (薄い)
        else base = 168 + r() * 72;
        g.fillStyle = shade(base);
        g.fillRect(x, y, bw - gap, bh - gap);
        // れんが 上端の 焼きの帯 (回129): 上が やや 明るい (窯の ムラ)
        g.fillStyle = 'rgba(255,240,220,0.07)';
        g.fillRect(x, y, bw - gap, (bh - gap) * 0.25);
        // 小さい 孔 (回129): 表面の 暗い点 2 つ (れんがの 質感)
        for (let i = 0; i < 2; i++) {
          g.fillStyle = 'rgba(50,26,14,' + (0.08 + r() * 0.06).toFixed(3) + ')';
          g.fillRect(x + r() * (bw - gap), y + r() * (bh - gap), 1.2, 1.2);
        }
        // 目地の影 (れんがの下の 暗い線) と 沿線のハイライト (回61)
        g.fillStyle = 'rgba(60,32,18,0.16)';
        g.fillRect(x, y + bh - gap - 1.2, bw - gap, 1.2);
        g.fillStyle = 'rgba(255,255,255,0.22)';
        g.fillRect(x, y, bw - gap, 1.0);
        // いぶつのぶつぶつ (回95: 暗い粒 + 明るい粒の 2 色)
        for (let i = 0; i < 6; i++) {
          g.fillStyle = 'rgba(60,30,16,' + (0.04 + r() * 0.08).toFixed(3) + ')';
          g.fillRect(x + r() * (bw - gap), y + r() * (bh - gap), 1.5, 1.5);
        }
        for (let i = 0; i < 3; i++) {
          g.fillStyle = 'rgba(255,250,240,' + (0.05 + r() * 0.07).toFixed(3) + ')';
          g.fillRect(x + r() * (bw - gap), y + r() * (bh - gap), 1.2, 1.2);
        }
        // かけら (角の けげれ: 目地色の 小さい 三すむし) — 一部のだだけ
        if (r() < 0.3) {
          g.fillStyle = shade(236);
          const cx = r() < 0.5 ? x : x + bw - gap;
          const cy = r() < 0.5 ? y : y + bh - gap;
          g.beginPath();
          g.moveTo(cx, cy);
          g.lineTo(cx + (r() < 0.5 ? 4 : -4), cy);
          g.lineTo(cx, cy + (r() < 0.5 ? 3 : -3));
          g.closePath();
          g.fill();
        }
      }
    }
    // 白華 (回129): れんが 表面の うすい 白い 斑 (遅い 楕円の パッチ 3 個)
    for (let i = 0; i < 3; i++) {
      g.fillStyle = 'rgba(255,252,246,' + (0.05 + r() * 0.04).toFixed(3) + ')';
      g.beginPath();
      g.ellipse(r() * w, r() * h, 10 + r() * 14, 6 + r() * 8, r() * 3.14, 0, Math.PI * 2);
      g.fill();
    }
    // 目地の 砂の粒 (回95): 目地色の 上に 細かい 粒を 散らす
    for (let i = 0; i < 50; i++) {
      g.fillStyle = r() < 0.5 ? 'rgba(120,110,100,0.10)' : 'rgba(255,255,255,0.12)';
      g.fillRect(r() * w, r() * h, 1, 1);
    }
    return true;
  } catch (e) { return false; }
}

// ---------- 石畳 (まんだらの石・6×6) ----------
// 6×6 の石 + 暗い継ぎ目 + 隙間の小石。道 (pal.road の色で染まる) と歩道に。
// 回61: 5×5→6×6・石ごとの濃淡・上の側のぶつぶつ・隙間を埋める小石。
// 回95: 石の ひび・大きい石と 小さい石の 2 種・小石の 増量。
export function drawCobble(canvas, seed) {
  const g = ctx2d(canvas);
  if (!g) return false;
  try {
    const w = canvas.width || 0, h = canvas.height || 0;
    if (w < 8 || h < 8) return false;
    const r = rng(seed);
    // 継ぎ目 (暗い地) — 回47: 道が黒く沈むので少し明るく (石はそのまま目立つ)
    g.fillStyle = shade(116);
    g.fillRect(0, 0, w, h);
    const n = 6;
    const cw = w / n, ch = h / n;
    for (let iy = 0; iy < n; iy++) {
      for (let ix = 0; ix < n; ix++) {
        const cx = (ix + 0.5) * cw + (r() - 0.5) * cw * 0.16;
        const cy = (iy + 0.5) * ch + (r() - 0.5) * ch * 0.16;
        // 回95: 4 割の Cell は 小さい石 2 個 (大きい石と 小さい石の 2 種に)
        if (r() < 0.4) {
          for (let s = 0; s < 2; s++) {
            const sx = cx + (s === 0 ? -1 : 1) * cw * 0.20 + (r() - 0.5) * cw * 0.1;
            const sy = cy + (r() - 0.5) * ch * 0.3;
            const rx = cw * 0.24 * (0.85 + r() * 0.25);
            const ry = ch * 0.24 * (0.85 + r() * 0.25);
            g.fillStyle = shade(158 + r() * 84);
            g.beginPath();
            g.ellipse(sx, sy, rx, ry, (r() - 0.5) * 0.5, 0, Math.PI * 2);
            g.fill();
            g.fillStyle = 'rgba(255,255,255,0.26)';
            g.beginPath();
            g.ellipse(sx - rx * 0.25, sy - ry * 0.30, rx * 0.45, ry * 0.35, 0, 0, Math.PI * 2);
            g.fill();
            g.fillStyle = 'rgba(30,26,22,0.16)';
            g.beginPath();
            g.ellipse(sx + rx * 0.15, sy + ry * 0.35, rx * 0.5, ry * 0.3, 0, 0, Math.PI * 2);
            g.fill();
          }
          continue;
        }
        const rx = cw * 0.40 * (0.82 + r() * 0.30);
        const ry = ch * 0.40 * (0.82 + r() * 0.30);
        // 石 (明度に変化。幅を 広げる)
        g.fillStyle = shade(158 + r() * 84);
        g.beginPath();
        g.ellipse(cx, cy, rx, ry, (r() - 0.5) * 0.5, 0, Math.PI * 2);
        g.fill();
        // つきあたりの 暗い輪 (回129): 継ぎ目側が 暗い (石が 浮いて 見える)
        g.strokeStyle = 'rgba(24,20,16,0.12)';
        g.lineWidth = 2;
        g.beginPath();
        g.ellipse(cx, cy, rx * 1.06, ry * 1.06, 0, 0, Math.PI * 2);
        g.stroke();
        // 上の側のハイライト (石の丸み)
        g.fillStyle = 'rgba(255,255,255,0.30)';
        g.beginPath();
        g.ellipse(cx - rx * 0.25, cy - ry * 0.30, rx * 0.45, ry * 0.35, 0, 0, Math.PI * 2);
        g.fill();
        // 擦れて 明るい 石 (回129): 2 割 5 の石は 上のハイライトが やや 明るい
        // (人の足で 擦れて 平滑に なった 石)
        if (r() < 0.25) {
          g.fillStyle = 'rgba(255,255,255,0.16)';
          g.beginPath();
          g.ellipse(cx - rx * 0.1, cy - ry * 0.15, rx * 0.6, ry * 0.45, 0, 0, Math.PI * 2);
          g.fill();
        }
        // 下の側の影
        g.fillStyle = 'rgba(30,26,22,0.18)';
        g.beginPath();
        g.ellipse(cx + rx * 0.15, cy + ry * 0.35, rx * 0.5, ry * 0.3, 0, 0, Math.PI * 2);
        g.fill();
        // ひび (回95): 石の 上の 暗い 線が 3 割の石に 入る
        if (r() < 0.3) {
          g.strokeStyle = 'rgba(40,36,30,0.22)';
          g.lineWidth = 0.9;
          const a0 = r() * Math.PI * 2;
          const x1 = cx + Math.cos(a0) * rx * 0.7;
          const y1 = cy + Math.sin(a0) * ry * 0.7;
          const x2 = cx + Math.cos(a0 + 2.2) * rx * 0.5;
          const y2 = cy + Math.sin(a0 + 2.2) * ry * 0.5;
          g.beginPath();
          g.moveTo(x1, y1);
          g.lineTo((x1 + x2) / 2 + (r() - 0.5) * 3, (y1 + y2) / 2 + (r() - 0.5) * 3);
          g.lineTo(x2, y2);
          g.stroke();
        }
        // 上面的なぶつぶつ (石の 表面)
        for (let i = 0; i < 4; i++) {
          g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.14)' : 'rgba(40,36,30,0.12)';
          g.fillRect(cx + (r() - 0.5) * rx * 1.2, cy + (r() - 0.5) * ry * 1.2, 1.4, 1.4);
        }
      }
    }
    // 隙間を埋める小石 (石の間の 継ぎ目に 入る 小さい 粒。回95: 40 → 64)
    for (let i = 0; i < 64; i++) {
      const x = r() * w, y = r() * h;
      g.fillStyle = shade(140 + r() * 70);
      g.beginPath();
      g.ellipse(x, y, 1 + r() * 2, 1 + r() * 1.5, r() * 3.14, 0, Math.PI * 2);
      g.fill();
    }
    // コケの 斑 (回129): 継ぎ目に 入る 暗い点の 集まり (12 か所)
    for (let i = 0; i < 12; i++) {
      const x = r() * w, y = r() * h;
      g.fillStyle = 'rgba(44,48,38,' + (0.10 + r() * 0.08).toFixed(3) + ')';
      g.beginPath();
      g.ellipse(x, y, 1.5 + r() * 2.5, 1.2 + r() * 1.8, r() * 3.14, 0, Math.PI * 2);
      g.fill();
    }
    return true;
  } catch (e) { return false; }
}

// ---------- ガラス (斜めの光の筋と枠の十字) ----------
// 明るい地 + 斜めの白い筋 + 枠の十字 (むねん) + 四隅の暗さ。
// 車の客室・家の窓に。回61: 十字の むねん・四隅の 陰・反射の 三角を 足す。
// 回95: 縦の 明暗の 勾配・細かい 筋・小さな 気泡・四隅の ねじの点。
export function drawGlass(canvas, seed) {
  const g = ctx2d(canvas);
  if (!g) return false;
  try {
    const w = canvas.width || 0, h = canvas.height || 0;
    if (w < 8 || h < 8) return false;
    const r = rng(seed);
    g.fillStyle = shade(236);
    g.fillRect(0, 0, w, h);
    // 縦の 明暗の 勾配 (回95: 上が 明るく 下が うすい 青灰 — 奥行きが 出やすい)。
    // createLinearGradient が 使えない環境 (test の mock) では うすい 二色の 代理。
    let lg = null;
    try { lg = g.createLinearGradient(0, 0, 0, h); } catch (e) { lg = null; }
    if (lg && typeof lg.addColorStop === 'function') {
      lg.addColorStop(0, 'rgba(255,255,255,0.10)');
      lg.addColorStop(1, 'rgba(96,116,132,0.10)');
      g.fillStyle = lg;
    } else {
      g.fillStyle = 'rgba(255,255,255,0.05)';
    }
    g.fillRect(0, 0, w, h);
    // 斜めの光の筋 (太い 1 本 + 細い 3 本。回95: 1 本 増える)
    const streak = (x0, band, alpha) => {
      const slant = h * 0.55; // 斜めの傾き
      g.fillStyle = 'rgba(255,255,255,' + alpha + ')';
      g.beginPath();
      g.moveTo(x0, 0);
      g.lineTo(x0 + band, 0);
      g.lineTo(x0 + band - slant, h);
      g.lineTo(x0 - slant, h);
      g.closePath();
      g.fill();
    };
    // 空の 反射の帯 (回129): 上部に 横の 明るい帯 2 本 (空が 映って 見える)
    g.fillStyle = 'rgba(255,255,255,0.10)';
    g.fillRect(0, h * 0.12, w, h * 0.09);
    g.fillStyle = 'rgba(255,255,255,0.06)';
    g.fillRect(0, h * 0.24, w, h * 0.04);
    const bigX = w * (0.15 + r() * 0.1);
    streak(bigX, w * 0.16, '0.85');
    streak(w * (0.55 + r() * 0.1), w * 0.07, '0.7');
    streak(w * (0.75 + r() * 0.1), w * 0.04, '0.6');
    streak(w * (0.35 + r() * 0.1), w * 0.025, '0.5');
    // キラリ (回129): 大きな 筋の 上に 小さい 明るい点 3 つ
    for (let i = 0; i < 3; i++) {
      const yy = h * (0.2 + i * 0.28);
      const xx = bigX + w * 0.08 - h * 0.55 * (yy / h) + (r() - 0.5) * 3;
      g.fillStyle = 'rgba(255,255,255,0.7)';
      g.beginPath();
      g.arc(xx, yy, 1.1, 0, Math.PI * 2);
      g.fill();
    }
    // 気泡 (回95): ガラスの 中の 小さな 丸が 8 個ほど
    for (let i = 0; i < 8; i++) {
      const bx = r() * w, by = r() * h, br = 0.8 + r() * 1.6;
      g.strokeStyle = 'rgba(120,140,156,' + (0.10 + r() * 0.10).toFixed(3) + ')';
      g.lineWidth = 0.8;
      g.beginPath();
      g.arc(bx, by, br, 0, Math.PI * 2);
      g.stroke();
    }
    // 四隅の暗さ (ガラスの 奥行き)。createRadialGradient が 使えない環境
    // (test の mock) では うすい 四角の 代理で 同じ 感じを 出す。
    const corner = (x, y) => {
      let grad = null;
      try { grad = g.createRadialGradient(x, y, 0, x, y, w * 0.4); } catch (e) { grad = null; }
      if (grad && typeof grad.addColorStop === 'function') {
        grad.addColorStop(0, 'rgba(96,116,132,0.16)');
        grad.addColorStop(1, 'rgba(96,116,132,0)');
        g.fillStyle = grad;
      } else {
        g.fillStyle = 'rgba(96,116,132,0.08)';
      }
      g.fillRect(0, 0, w, h);
    };
    corner(0, 0); corner(w, h);
    // 反射の小さな三角 (左上の キラリ)
    g.fillStyle = 'rgba(255,255,255,0.55)';
    g.beginPath();
    g.moveTo(w * 0.08, h * 0.10);
    g.lineTo(w * 0.20, h * 0.06);
    g.lineTo(w * 0.12, h * 0.20);
    g.closePath();
    g.fill();
    // 枠の十字 (むねん: 縦 1 本と 横 1 本。窓を 4 分割する)
    const bar = Math.max(2, w * 0.022);
    g.fillStyle = 'rgba(96,116,132,0.30)';
    g.fillRect(w / 2 - bar / 2, 0, bar, h);
    g.fillRect(0, h / 2 - bar / 2, w, bar);
    // 枠の 内側の影 (回129): 枠の 内側に うすい 暗い線 (ガラスの 奥行き)
    g.strokeStyle = 'rgba(70,88,102,0.18)';
    g.lineWidth = 1;
    const ib = bar + 1.5;
    g.strokeRect(ib, ib, w - ib * 2, h - ib * 2);
    // 枠の 四隅の ねじの点 (回95: 枠を 留める 小さい点)
    g.fillStyle = 'rgba(96,116,132,0.35)';
    const sd = Math.max(1.5, w * 0.014);
    [[0.06, 0.06], [0.94, 0.06], [0.06, 0.94], [0.94, 0.94]].forEach((p) => {
      g.beginPath();
      g.arc(w * p[0], h * p[1], sd, 0, Math.PI * 2);
      g.fill();
    });
    // うすいふち (窓枠の感じ)
    g.strokeStyle = 'rgba(96,116,132,0.35)';
    g.lineWidth = Math.max(2, w * 0.02);
    g.strokeRect(g.lineWidth / 2, g.lineWidth / 2, w - g.lineWidth, h - g.lineWidth);
    return true;
  } catch (e) { return false; }
}