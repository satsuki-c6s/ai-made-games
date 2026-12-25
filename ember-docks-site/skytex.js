// skytex.js — 空のグラデーション (上: 深い紺 → 地平線: 橙) + 雲の帯 + 夕日の光。
// textures.js から 役割ごとに 切り出した (回 55 / I37 コード整理)。動きは 変えない。
import { makeCanvas, toneHex } from './texkit.js';
// 空のグラデーション (上: 深い紺 → 地平線: 橙) + 雲の帯 + 夕日の光
// 注意: 球の uv では "赤道 (地平線) = キャンバスの中央の行" になる。
// 橙の帯は中央 (size*0.5) に置くこと。ずらすと地平線より下/上に見えてしまう。
// sun: { u, elDeg } — 太陽が空にある位置 (u = 方位・球の uv、elDeg = 高度の度)。
//   回 25: maps/harbor.js が平行光の位置と同じ定数から計算して渡すので、
//   "空の太陽" と "影の向き" が必ず一致する (以前は sun.target のズレで
//   空 18.4° / 影 14.8° にずれていた)。
export function skyTexture(size = 512, sun = { u: 0.906, elDeg: 18.4 }){
  const [c, ctx] = makeCanvas(size);
  const horizon = size * 0.5;
  const g = ctx.createLinearGradient(0, 0, 0, size);
  // 回 44 (I02 2 周目): 画面に出るのは "高度 0-40°" = キャンバスの行 0.28-0.50。
  //   紺を 0.30 まで保ち (画面上端が "深い紺" として読める)、橙の帯を
  //   地平線 (0.50) のすぐ上に寄せて "地平線の近くが橙" にする。
  //   青灰の帯 (0.44) は紺と橙の "間" として細く残す。
  g.addColorStop(0.00, '#0a0f16'); // 天頂 (紺より暗い)
  g.addColorStop(0.30, '#1B2430'); // 深い紺 (0.30 まで保つ)
  g.addColorStop(0.44, '#3E5C76'); // 青灰
  g.addColorStop(0.485, '#8a5c3a'); // 地平に近づく橙がかり
  g.addColorStop(0.50, '#F2A541'); // 地平線 = 橙
  g.addColorStop(0.545, '#b5763c'); // 地平線より下の橙の帯
  g.addColorStop(0.78, '#55617a'); // 地平線の下は霧色に溶かす
  g.addColorStop(1.00, '#3E5C76');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // 雲の帯 (回 25): 横に引き伸ばした細長い楕円。高いものは紺 (夕空に沈む)、
  // 地平に近いものは下の縁が夕日に照って橙になる。太陽の方位 (u) に近いほど暖かい。
  // 夕日の光 (lighter) の "前に" 描くので、光が雲を "照らす" 順になる。
  const sunU = ((sun.u % 1) + 1) % 1;
  const dU = (a, b) => { const d = Math.abs(a - b) % 1; return Math.min(d, 1 - d); };
  // 太陽の "空の位置" (px)。回 41 (I23 2 周目) から地平の暖色帯と共用する
  // ので、雲より先に計算する。
  const sx = sunU * size, sy = ((90 - sun.elDeg) / 180) * size;

  // 回 41 (I23 2 周目): 夕方の "横向きの" 暖色帯。
  //   縦のグラデーションの橙の帯は "地平線全体に均一" なので、夕方の
  //   方位が地平線では読めない。太陽の方位 (sx) を中心にした 横に wide・
  //   縦に lowな 楕円の光を 地平に 重ねて、地平が "夕方の側が 明るく
  //   反対側へ 向かうほど 暗い" のを 読ませる (空の太陽・影と同じ 方位)。
  //   雲より "前に" lighter で 描くので、雲は 帯の 前で 剪影になる。
  {
    ctx.globalCompositeOperation = 'lighter';
    for (const ox of [0, -size, size]){ // 端またぎ対策
      ctx.save();
      ctx.translate(sx + ox, horizon);
      ctx.scale(2.8, 1); // 横に 引き伸ばす (縦は 1)
      const band = ctx.createRadialGradient(0, 0, size * 0.02, 0, 0, size * 0.34);
      band.addColorStop(0, 'rgba(242,165,65,0.16)');
      band.addColorStop(0.5, 'rgba(242,165,65,0.07)');
      band.addColorStop(1, 'rgba(242,165,65,0)');
      ctx.fillStyle = band;
      ctx.fillRect(-size, -size, size * 2, size * 2);
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  // 回 41: 高い 巻雲 (行 0.10..0.30 の 細長い 筋)。
  //   本体の 雲は "低い 厚い 帯" なので、高い 所に thinな 筋を 足して
  //   空に 奥行きを 出す。体は 青灰の 明るい版 (最後の 光を 受ける)、
  //   太陽の 方位に 近いものだけ 暖色を 寄せる。
  const cirrus = [];
  for (let i = 0; i < 7; i++){
    cirrus.push({
      u: Math.random(),
      row: 0.10 + Math.random() * 0.20,             // 本体の 雲より 高い
      w: size * (0.22 + Math.random() * 0.30),      // 横に 長い
      h: size * (0.003 + Math.random() * 0.005),    // 縦は 薄い
    });
  }
  for (const cl of cirrus){
    const y = cl.row * size;
    const warm = Math.max(0, 1 - dU(cl.u, sunU) / 0.34);
    for (const ox of [0, -size, size]){
      const x = cl.u * size + ox;
      ctx.fillStyle = toneHex('bluegrey', 1.5, 0.8);
      ctx.globalAlpha = 0.08 + 0.06 * warm;
      ctx.beginPath();
      ctx.ellipse(x, y, cl.w / 2, cl.h / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      if (warm > 0.2){
        ctx.fillStyle = toneHex('orange', 1.1, 1.0);
        ctx.globalAlpha = 0.10 * warm;
        ctx.beginPath();
        ctx.ellipse(x, y + cl.h * 0.6, cl.w * 0.4, cl.h * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.globalAlpha = 1;

  const clouds = [];
  for (let i = 0; i < 18; i++){
    clouds.push({
      u: Math.random(),
      row: 0.14 + Math.random() * 0.38,             // 地平線より上 (0.14..0.52)
      w: size * (0.10 + Math.random() * 0.30),      // 横の長さ
      h: size * (0.006 + Math.random() * 0.016),    // 縦の厚さ
    });
  }
  for (const cl of clouds){
    const y = cl.row * size;
    // 暖かさ = 太陽方位に近い × 地平に近い
    const warm = Math.max(0, 1 - dU(cl.u, sunU) / 0.30)
               * Math.max(0, 1 - Math.abs(cl.row - 0.5) / 0.24);
    // 端またぎ対策 (sun の光と同じく ±size ぶん描く)
    for (const ox of [0, -size, size]){
      const x = cl.u * size + ox;
      // 体 (紺・半透明)
      ctx.fillStyle = toneHex('navy', 1.35, 1.0);
      ctx.globalAlpha = 0.14 + 0.10 * (1 - warm);
      ctx.beginPath();
      ctx.ellipse(x, y, cl.w / 2, cl.h / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      // 夕日に照る下の縁 (地平近く & 太陽方位の近くだけ)
      if (warm > 0.05){
        ctx.fillStyle = toneHex('orange', 1.05, 1.0);
        ctx.globalAlpha = 0.32 * warm;
        ctx.beginPath();
        ctx.ellipse(x, y + cl.h * 0.45, cl.w * 0.44, cl.h * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.globalAlpha = 1;

  // 夕日の光 (maps/harbor.js の sun と同じ方位・高度。回 25 から引数で受け取る。
  // sx / sy は 回 41 から 地平の 暖色帯の 所で 計算している)
  ctx.globalCompositeOperation = 'lighter';
  for (const ox of [0, -size, size]){ // 端またぎ対策
    const halo = ctx.createRadialGradient(sx+ox, sy, 4, sx+ox, sy, size*0.5);
    halo.addColorStop(0, 'rgba(255,196,120,0.55)');
    halo.addColorStop(0.25, 'rgba(242,165,65,0.22)');
    halo.addColorStop(1, 'rgba(242,165,65,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, size, size);
    const core = ctx.createRadialGradient(sx+ox, sy, 2, sx+ox, sy, size*0.09);
    core.addColorStop(0, 'rgba(255,232,190,0.9)');
    core.addColorStop(1, 'rgba(255,196,120,0)');
    ctx.fillStyle = core;
    ctx.fillRect(0, 0, size, size);
  }
  ctx.globalCompositeOperation = 'source-over';
  // 星 (上の暗いところだけ)。夕日の光の附近には描かない (光に消える所なので)
  ctx.fillStyle = 'rgba(201,194,176,0.8)';
  for (let i = 0; i < 90; i++){
    const y = Math.random() * size * 0.34;
    const u = Math.random();
    if (dU(u, sunU) < 0.14) continue;
    ctx.globalAlpha = 0.15 + Math.random() * 0.5 * (1 - y/(size*0.34));
    ctx.fillRect(u * size, y, 1.4, 1.4);
  }
  ctx.globalAlpha = 1;
  return c;
}

// ---- 日が沈んだ直後の空 (maps/site.js 用。G24 の 建築現場) ----
// 港の skyTexture (夕方の 紺橙) と 遺跡の daySkyTexture (昼の 青) の 間、
// "太陽は 沈んだ すぐ後" の 空: 天頂から 地平まで 夕闇の紺 (#2A3550 の 系統)
// が 主で、地平の すぐ上だけ "沈んだ太陽の 名残" の 淡い 暖色帯が 残る。
// 星は 既に出ている (夕闇が 深い)。太陽の 円は 描かない (沈んだ 後なので)。
// sun: { u, elDeg } — skyTexture と 同じ 規約 (maps/site.js の sunSkyParams から)。
//   elDeg は 0 以下 (沈んだ 後) でも よい: 光の 帯は 地平に 寄せる。
export function duskSkyTexture(size = 512, sun = { u: 0.9, elDeg: 2 }){
  const [c, ctx] = makeCanvas(size);
  const horizon = size * 0.5;
  const g = ctx.createLinearGradient(0, 0, 0, size);
  // 球の uv では "赤道 (地平線) = キャンバスの中央の行" (他の空と 同じ 決まり)。
  g.addColorStop(0.00, '#0c1019'); // 天頂 (紺より 一段 暗い)
  g.addColorStop(0.30, '#1B2430'); // 深い紺
  g.addColorStop(0.42, '#2A3550'); // 夕闇の紺 (ART の 現場パレット)
  g.addColorStop(0.475, '#3E5C76'); // 紺と暖色帯の "間" の 青灰 (細く)
  g.addColorStop(0.50, '#8a5c3a'); // 地平線 = 沈んだ太陽の 名残 (橙がかり・淡い)
  g.addColorStop(0.545, '#5d4a44'); // 地平線より下 (暖色が 消えていく)
  g.addColorStop(0.78, '#33405c'); // 地平線の下は 霧色に 溶かす
  g.addColorStop(1.00, '#2A3550');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const sunU = ((sun.u % 1) + 1) % 1;
  const dU = (a, b) => { const d = Math.abs(a - b) % 1; return Math.min(d, 1 - d); };
  const sx = sunU * size, sy = ((90 - sun.elDeg) / 180) * size;

  // 沈んだ太陽の 名残 (地平の 暖色帯)。太陽の 方位に 近いほど 暖かく 明るい。
  // skyTexture の "横向きの 暖色帯" と 同じ 画法 (横に 引き伸ばした radial)。
  {
    ctx.globalCompositeOperation = 'lighter';
    for (const ox of [0, -size, size]){
      ctx.save();
      ctx.translate(sx + ox, horizon);
      ctx.scale(2.4, 1);
      const band = ctx.createRadialGradient(0, 0, size * 0.02, 0, 0, size * 0.30);
      band.addColorStop(0, 'rgba(242,165,65,0.13)');
      band.addColorStop(0.5, 'rgba(242,165,65,0.05)');
      band.addColorStop(1, 'rgba(242,165,65,0)');
      ctx.fillStyle = band;
      ctx.fillRect(-size, -size, size * 2, size * 2);
      ctx.restore();
    }
    // 地平の すぐ上に 很小的な 残光 (太陽は 沈んだ すぐ後 なので 一点だけ)
    const rem = ctx.createRadialGradient(sx, horizon - size * 0.015, 1, sx, horizon - size * 0.015, size * 0.07);
    rem.addColorStop(0, 'rgba(255,214,150,0.30)');
    rem.addColorStop(1, 'rgba(255,214,150,0)');
    ctx.fillStyle = rem;
    ctx.fillRect(sx - size * 0.1, horizon - size * 0.12, size * 0.2, size * 0.2);
    // 回 32: 高い 散乱帯 (大気に 散った 光 — 残光の 上へ ごく 淡く 広がる)。
    //   "沈んだ すぐ後" が 地平の 一点だけでなく 上へ 薄く 光が 差す 読み。
    //   横に 引き伸ばし・縦は 低く (地平の 帯と 同じ 画法の 一段 上)。
    for (const ox of [0, -size, size]){
      ctx.save();
      ctx.translate(sx + ox, horizon - size * 0.09);
      ctx.scale(2.2, 0.75);
      const hi = ctx.createRadialGradient(0, 0, size * 0.02, 0, 0, size * 0.22);
      hi.addColorStop(0, 'rgba(242,165,65,0.05)');
      hi.addColorStop(0.6, 'rgba(242,165,65,0.02)');
      hi.addColorStop(1, 'rgba(242,165,65,0)');
      ctx.fillStyle = hi;
      ctx.fillRect(-size, -size, size * 2, size * 2);
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  // 薄い 雲 (最後の 光を 受ける 下縁だけ 暖色。本数は 少なめ — 空は 紺が 主)。
  const clouds = [];
  for (let i = 0; i < 10; i++){
    clouds.push({
      u: Math.random(),
      row: 0.16 + Math.random() * 0.34,
      w: size * (0.10 + Math.random() * 0.26),
      h: size * (0.005 + Math.random() * 0.012),
    });
  }
  for (const cl of clouds){
    const y = cl.row * size;
    const warm = Math.max(0, 1 - dU(cl.u, sunU) / 0.26)
               * Math.max(0, 1 - Math.abs(cl.row - 0.5) / 0.20);
    for (const ox of [0, -size, size]){
      const x = cl.u * size + ox;
      // 体 (紺の 明るい版。夕闇に 沈む)
      ctx.fillStyle = '#3E5C76';
      ctx.globalAlpha = 0.12 + 0.08 * (1 - warm);
      ctx.beginPath();
      ctx.ellipse(x, y, cl.w / 2, cl.h / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      // 下の縁 (沈んだ太陽の 方でだけ 残光を 受ける)
      if (warm > 0.05){
        ctx.fillStyle = '#F2A541';
        ctx.globalAlpha = 0.22 * warm;
        ctx.beginPath();
        ctx.ellipse(x, y + cl.h * 0.45, cl.w * 0.42, cl.h * 0.40, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.globalAlpha = 1;

  // 星 (夕闇が 深いので 港より 多く。残光の 附近には 描かない)
  ctx.fillStyle = 'rgba(201,194,176,0.8)';
  for (let i = 0; i < 130; i++){
    const y = Math.random() * size * 0.40;
    const u = Math.random();
    if (dU(u, sunU) < 0.12) continue;
    ctx.globalAlpha = 0.15 + Math.random() * 0.55 * (1 - y / (size * 0.40));
    ctx.fillRect(u * size, y, 1.4, 1.4);
  }
  ctx.globalAlpha = 1;

  // 回 32: 明るい 星 の 数点 (2px・高い 所だけ)。空の "深さ" を 足す。
  //   乱数は 局所 LCG (Math.random の stream を 動かさない — sitex の 回 31 と
  //   同じ 決まり。雲・小さい 星の 上の 既存の 消費を 不変に 保つ)。
  {
    let s = 0x5A32 >>> 0; // 4 桁の seed (6 桁の hex リテラルは palette-check が "色" と 読む)
    const rng = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    ctx.fillStyle = 'rgba(201,194,176,0.9)';
    for (let i = 0; i < 14; i++){
      const y = rng() * size * 0.30;
      const u = rng();
      if (dU(u, sunU) < 0.14) continue;
      ctx.globalAlpha = 0.45 + rng() * 0.45 * (1 - y / (size * 0.30));
      ctx.fillRect(u * size, y, 2, 2);
    }
    ctx.globalAlpha = 1;
  }
  return c;
}

// ---- 昼の空 (maps/ruins.js 用。回 61 / G24 2 周目) ----
// 港の skyTexture (夕方の紺橙) と は 逆の "昼" のグラデーション:
//   天頂 = 空の青の 暗い版 → 地平線 = 砂岩の 明るい版 (砂の 跳ね)。
// 星は 描かない (昼の空)。太陽の 光は 白寄りの 暖色 (高度が高い 午後)。
// sun: { u, elDeg } — skyTexture と 同じ 規約 (maps/ruins.js の sunSkyParams から)。
export function daySkyTexture(size = 512, sun = { u: 0.906, elDeg: 43.3 }){
  const [c, ctx] = makeCanvas(size);
  const horizon = size * 0.5;
  const g = ctx.createLinearGradient(0, 0, 0, size);
  // 球の uv では "赤道 (地平線) = キャンバスの中央の行" (skyTexture と 同じ 決まり)。
  // 回 86: "青から地平線の近くの淡い色へ" を はっきりさせた。
  // 従来は 0.30 ですでに 青が 薄くなり、画面上 (高度 0-40° = 行 0.28-0.50)
  // が ほぼ 淡い色だけになっていた。青を 0.28 まで 保ち、地平の 直上だけ
  // 淡い色に 寄せる (青の 帯が "空" として 読める)。
  //   回 26: 青を 0.32 まで 保ち 天頂を 一段 深めた (画面上が "青空" として
  //   読める)。地平の 直上だけ 淡い色に 寄せる 段は そのまま (青 → 淡い グラデ)。
  g.addColorStop(0.00, '#17324C'); // 天頂 (空の青の 暗い版・一段 深い)
  g.addColorStop(0.32, '#2E5278'); // 空の青 (0.32 まで 保つ)
  g.addColorStop(0.42, '#7FA7C9'); // 空の青 (ART の 遺跡パレット)
  g.addColorStop(0.475, '#B9CAD9'); // 地平に近づく 淡い青
  g.addColorStop(0.50, '#D8C3A0'); // 地平線 = 砂岩 (砂の 跳ね)
  g.addColorStop(0.545, '#C9B896'); // 地平線より下の 砂の帯
  g.addColorStop(0.78, '#A8B8C8'); // 地平線の下は 霧色に溶かす
  g.addColorStop(1.00, '#8FA6BC');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // 地平の 附近の 淡い 帯 (回 86): 地平に 近づくほど 空が "薄い" のを
  // グラデーションの 先に 重ねて 強調する (砂の 跳ねの 淡い 色)。
  //   回 26: 帯を 0.36 から 広げ 端を 0.34 まで (地平の すぐ上が "霞んだ
  //   淡い色" として 読める 幅に)。青と 砂岩の 間に 自然な 段を 作る。
  {
    const haze = ctx.createLinearGradient(0, size * 0.36, 0, size * 0.50);
    haze.addColorStop(0, 'rgba(216,195,160,0)');
    haze.addColorStop(1, 'rgba(216,195,160,0.34)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, size * 0.36, size, size * 0.14);
  }

  // 太陽の "空の位置" (px)。skyTexture と 同じ 式。
  const sunU = ((sun.u % 1) + 1) % 1;
  const dU = (a, b) => { const d = Math.abs(a - b) % 1; return Math.min(d, 1 - d); };
  const sx = sunU * size, sy = ((90 - sun.elDeg) / 180) * size;

  // 昼の 太陽の光 (白寄りの 暖色。夕方の 橙の帯の 代わりに 淡く)。
  ctx.globalCompositeOperation = 'lighter';
  for (const ox of [0, -size, size]){ // 端またぎ対策
    const halo = ctx.createRadialGradient(sx+ox, sy, 4, sx+ox, sy, size*0.42);
    halo.addColorStop(0, 'rgba(255,244,224,0.40)');
    halo.addColorStop(0.3, 'rgba(245,235,215,0.14)');
    halo.addColorStop(1, 'rgba(245,235,215,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(-size, 0, size*3, size);
    const core = ctx.createRadialGradient(sx+ox, sy, 2, sx+ox, sy, size*0.07);
    core.addColorStop(0, 'rgba(255,250,240,0.85)');
    core.addColorStop(1, 'rgba(255,250,240,0)');
    ctx.fillStyle = core;
    ctx.fillRect(-size, 0, size*3, size);
  }
  ctx.globalCompositeOperation = 'source-over';

  // 太陽側の 地平の 淡い 暖色 (回 26): 昼の 版の 横向き 帯 (skyTexture の
  //   暖色帯の 昼の 置き換え)。ごく 淡く (0.07) — 夕方の 橙の 帯とは 違い
  //   "太陽の 方だけ 地平が 明るい" のを 読む 程度。
  {
    ctx.globalCompositeOperation = 'lighter';
    for (const ox of [0, -size, size]){ // 端またぎ対策
      ctx.save();
      ctx.translate(sx + ox, horizon);
      ctx.scale(2.6, 1);
      const band = ctx.createRadialGradient(0, 0, size * 0.02, 0, 0, size * 0.26);
      band.addColorStop(0, 'rgba(242,165,65,0.07)');
      band.addColorStop(0.6, 'rgba(216,195,160,0.04)');
      band.addColorStop(1, 'rgba(216,195,160,0)');
      ctx.fillStyle = band;
      ctx.fillRect(-size, -size, size * 2, size * 2);
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  // 雲 (昼は 白い 厚い 帯)。影の縁だけ 空の青を 寄せる。
  // 回 86: 従来は 16 本で 不透明度 .55-.80 と 高すぎ、画面上が "白い 筋が
  // 走る" 空になっていた。本数を 10 に 絞り、薄く (空の 青が 主役)。
  // 回 26: さらに 薄く (.26 + .20) — 青と 地平の 淡い色の グラデーションを
  //   主役として 読ませる。
  const clouds = [];
  for (let i = 0; i < 10; i++){
    clouds.push({
      u: Math.random(),
      row: 0.20 + Math.random() * 0.26,             // 地平線より上 (高く)
      w: size * (0.10 + Math.random() * 0.28),
      h: size * (0.008 + Math.random() * 0.016),
    });
  }
  for (const cl of clouds){
    const y = cl.row * size;
    const warm = Math.max(0, 1 - dU(cl.u, sunU) / 0.30);
    for (const ox of [0, -size, size]){
      const x = cl.u * size + ox;
      // 体 (白。太陽の 方に 近いほど 暖く)
      ctx.fillStyle = warm > 0.5 ? '#F5F2EA' : '#E8EDF2';
      ctx.globalAlpha = 0.26 + 0.20 * warm;
      ctx.beginPath();
      ctx.ellipse(x, y, cl.w / 2, cl.h / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      // 下の縁 (空の青の 影)
      ctx.fillStyle = '#7FA7C9';
      ctx.globalAlpha = 0.20;
      ctx.beginPath();
      ctx.ellipse(x, y + cl.h * 0.55, cl.w * 0.42, cl.h * 0.30, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  return c;
}
