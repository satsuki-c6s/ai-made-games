// parktex.js — 公園マップ (maps/park.js) 専用の 模様 (G24 2 周目 / M07)。
// surfacetex.js (港の コンクリ・金属・床) / ruinstex.js (遺跡の 石) とは 違う
// "公園の 面" の 模様を 作る:
//   grassTexture  = 芝 (明暗の 斑・草の 先・はげた 土の 出来)
//   cobbleTexture = 石畳 (丸い 石の 継ぎ目・石ごとの 明暗・目地の 埃)
//   barkTexture   = 樹皮 (縦の 樹皮の 筋・はがれ・根元の 暗さ)
//   cityTexture   = 遠くの 街の 建物 (外壁 + 点き始めた 窓の emissive。G24 2 周目)
//   signTexture   = 案内の 看板 (架空の 文字の めすじ。M18 の 小物)
// 色は 呼び出し側 (maps/park.js) が マップの パレット (芝の緑 ほか) を
// 引数で 渡す。この file に 色リテラルは 持たない (ruinstex.js と 同じ 決まり)。
// 返り値は { color, rough } の 素の canvas (テクスチャ化は 呼び出し側の 決まり、
// surfacetex.js / ruinstex.js と 同じ)。
import { makePair, makeCanvas, gray, noiseSpeckle, noiseSpeckleGray, shade, hexStr, rgba } from './texkit.js';

// ---- 芝 ----
// 読み方の 順序: 1) 大きな 斑 (刈り方と 日当たりの 違い。shade の 明度だけ動かす)
//               2) 草の 先 (短い 縦の 筋。明暗 2 種)
//               3) はげた 土の 出来 (歩かれた 所。少し 暗く 彩度の 低い 斑)
//               4) 小石と 落ち葉の 粒 (ごく少数)
// roughness: 地 ~0.96 / 土のはげれは ~0.9 (少し 締まる)
export function grassTexture(base, size = 512){
  const [cc, ctx, rc, rctx] = makePair(size);
  ctx.fillStyle = hexStr(shade(base, 1, 1));
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = gray(245);
  rctx.fillRect(0, 0, size, size);

  const dark  = shade(base, 0.72, 0.95);  // 斑の 暗い 側
  const light = shade(base, 1.18, 0.9);   // 斑の 明るい 側
  const dirt  = shade(base, 0.62, 0.55);  // はげた 土 (彩度を 落とす)

  // 1) 大きな 斑 (半径の 違う 円を 何枚か。端を 超えても Repeat で 続くように
  //    8 方面に 描く — 継ぎ目に 筋が 出ないように)。
  for (let i = 0; i < 26; i++){
    const x = Math.random() * size, y = Math.random() * size;
    const r = 30 + Math.random() * 90;
    const col = Math.random() < 0.5 ? dark : light;
    ctx.globalAlpha = 0.10 + Math.random() * 0.10;
    ctx.fillStyle = hexStr(col);
    for (const [ox, oy] of [[0,0],[size,0],[-size,0],[0,size],[0,-size],[size,size],[-size,-size],[size,-size],[-size,size]]){
      ctx.beginPath();
      ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // 2) 草の 先 (短い 縦の 筋)。
  for (let i = 0; i < 2600; i++){
    const x = Math.random() * size, y = Math.random() * size;
    const h = 3 + Math.random() * 5;
    ctx.globalAlpha = 0.16 + Math.random() * 0.16;
    ctx.fillStyle = Math.random() < 0.5 ? hexStr(dark) : hexStr(light);
    ctx.fillRect(x, y, 1, h);
  }
  ctx.globalAlpha = 1;

  // 3) はげた 土の 出来 (少数の 塊)。
  for (let i = 0; i < 7; i++){
    const x = Math.random() * size, y = Math.random() * size;
    const r = 8 + Math.random() * 20;
    ctx.globalAlpha = 0.20 + Math.random() * 0.12;
    ctx.fillStyle = hexStr(dirt);
    for (const [ox, oy] of [[0,0],[size,0],[-size,0],[0,size],[0,-size]]){
      ctx.beginPath();
      ctx.ellipse(x + ox, y + oy, r, r * 0.7, Math.random() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    rctx.globalAlpha = 0.5;
    rctx.fillStyle = gray(230);
    for (const [ox, oy] of [[0,0],[size,0],[-size,0],[0,size],[0,-size]]){
      rctx.beginPath();
      rctx.ellipse(x + ox, y + oy, r, r * 0.7, 0, 0, Math.PI * 2);
      rctx.fill();
    }
    rctx.globalAlpha = 1;
  }

  // 4) 小石と 落ち葉の 粒。
  noiseSpeckle(ctx, size, 240, [hexStr(shade(base, 0.55, 0.7)), hexStr(shade(base, 1.3, 0.6))], 0.2, 0.4, 1, 2);
  noiseSpeckleGray(rctx, size, 240, 200, 250, 0.2, 0.4, 1, 2);
  return { color: cc, rough: rc };
}

// ---- 石畳 ----
// 読み方の 順序: 1) 石の 地 (丸い 石を 段ごとに 敷く。行ごとに ずらす)
//               2) 継ぎ目 (暗い 線。埃が 溜まるので rough も 上げる)
//               3) 石ごとの 明暗 (打った 時期の 違う 石)
//               4) 摩耗 (通られた 所が 明るく 滑らかに)
// roughness: 石の 表面 ~0.72 / 継ぎ目 ~0.95
export function cobbleTexture(base, size = 512){
  const [cc, ctx, rc, rctx] = makePair(size);
  ctx.fillStyle = hexStr(shade(base, 0.55, 0.8)); // 継ぎ目の 地 (暗い)
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = gray(242);
  rctx.fillRect(0, 0, size, size);

  const rows = 6, rowH = size / rows;
  const cols = 8, colW = size / cols;
  for (let r = 0; r < rows; r++){
    const off = (r % 2) * colW / 2;
    for (let c = -1; c <= cols; c++){
      const x = off + c * colW, y = r * rowH;
      // 石ごとの 明暗 (丸い 石の 中央が 明るく 縁が 暗い)
      const l = 0.88 + Math.random() * 0.26;
      const pad = 2.5; // 継ぎ目の 幅
      const g = ctx.createRadialGradient(
        x + colW/2, y + rowH/2, 1,
        x + colW/2, y + rowH/2, colW * 0.62);
      g.addColorStop(0, hexStr(shade(base, l * 1.12, 1.0)));
      g.addColorStop(1, hexStr(shade(base, l * 0.82, 1.0)));
      ctx.fillStyle = g;
      ctx.beginPath();
      // 丸みのある 石 (角を 丸めた 四角)
      const rx = 5, rw = colW - pad * 2, rh = rowH - pad * 2;
      ctx.moveTo(x + pad + rx, y + pad);
      ctx.arcTo(x + pad + rw, y + pad, x + pad + rw, y + pad + rh, rx);
      ctx.arcTo(x + pad + rw, y + pad + rh, x + pad, y + pad + rh, rx);
      ctx.arcTo(x + pad, y + pad + rh, x + pad, y + pad, rx);
      ctx.arcTo(x + pad, y + pad, x + pad + rw, y + pad, rx);
      ctx.fill();
      // rough: 石の 表面は 滑らか (歩かれて 磨かれた)、継ぎ目は 粗い
      rctx.fillStyle = gray(184);
      rctx.beginPath();
      rctx.moveTo(x + pad + rx, y + pad);
      rctx.arcTo(x + pad + rw, y + pad, x + pad + rw, y + pad + rh, rx);
      rctx.arcTo(x + pad + rw, y + pad + rh, x + pad, y + pad + rh, rx);
      rctx.arcTo(x + pad, y + pad + rh, x + pad, y + pad, rx);
      rctx.arcTo(x + pad, y + pad, x + pad + rw, y + pad, rx);
      rctx.fill();
    }
  }
  // 摩耗の 筋 (通られた 所が 明るく)。
  for (let i = 0; i < 10; i++){
    const y = Math.random() * size;
    ctx.globalAlpha = 0.08 + Math.random() * 0.08;
    ctx.fillStyle = hexStr(shade(base, 1.25, 0.7));
    ctx.fillRect(0, y, size, 6 + Math.random() * 14);
  }
  ctx.globalAlpha = 1;
  // 粒 (埃と 小石)。
  noiseSpeckle(ctx, size, 300, [hexStr(shade(base, 0.5, 0.8)), hexStr(shade(base, 1.3, 0.6))], 0.15, 0.3, 1, 2);
  noiseSpeckleGray(rctx, size, 300, 190, 240, 0.15, 0.3, 1, 2);
  return { color: cc, rough: rc };
}

// ---- 樹皮 ----
// 読み方の 順序: 1) 縦の 樹皮の 筋 (明暗の 帯。幅と 暗さが ばらばら)
//               2) はがれ (横に 短い 明るい 傷)
//               3) 根元の 暗さ (下の 方へ 暗く)
// roughness: 地 ~0.92 (粗い)
export function barkTexture(base, size = 512){
  const [cc, ctx, rc, rctx] = makePair(size);
  ctx.fillStyle = hexStr(shade(base, 0.9, 1));
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = gray(235);
  rctx.fillRect(0, 0, size, size);

  // 1) 縦の 筋 (x 方向に 並ぶ 帯。円柱の uv は 横が 周方向なので 縦の 帯になる)。
  let x = 0;
  while (x < size){
    const w = 6 + Math.random() * 22;
    const l = 0.62 + Math.random() * 0.55;
    ctx.globalAlpha = 0.5 + Math.random() * 0.3;
    ctx.fillStyle = hexStr(shade(base, l, 0.95));
    ctx.fillRect(x, 0, w, size);
    // 筋の 縁 (暗い 線 = 溝)
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = hexStr(shade(base, 0.45, 0.9));
    ctx.fillRect(x, 0, 2, size);
    rctx.globalAlpha = 0.4;
    rctx.fillStyle = gray(250);
    rctx.fillRect(x, 0, 2, size);
    x += w;
  }
  ctx.globalAlpha = 1;
  rctx.globalAlpha = 1;

  // 2) はがれ (横に 短い 明るい 傷)。
  for (let i = 0; i < 90; i++){
    const sx = Math.random() * size, sy = Math.random() * size;
    const w = 4 + Math.random() * 14, h = 2 + Math.random() * 4;
    ctx.globalAlpha = 0.20 + Math.random() * 0.18;
    ctx.fillStyle = hexStr(shade(base, 1.35, 0.7));
    ctx.fillRect(sx, sy, w, h);
  }
  ctx.globalAlpha = 1;

  // 3) 根元の 暗さ (v の 下 = 根元。グラデで 暗く)。
  const g = ctx.createLinearGradient(0, size, 0, size * 0.55);
  g.addColorStop(0, rgba(shade(base, 0.4, 0.9), 0.5));
  g.addColorStop(1, rgba(shade(base, 0.4, 0.9), 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, size * 0.55, size, size * 0.45);
  return { color: cc, rough: rc };
}
// ---- 遠くの 街の 建物 (窓。G24 2 周目: マップごとの 空と 遠景) ----
// 公園の 周りに 立つ 街の 建物の 面を 2 枚で 作る:
//   color   = 暗い 外壁 + 窓の 硝子 (点いていない 窓は 暗く、点いている 窓は
//             lit 色の 薄い 暖色。夕方の 街の "影" として 読ませる)
//   emissive = 黒地 + 点いている 窓だけ (白。材質の emissive 色が 色を 決める。
//             bloom の 閾値を 超える 強さは 材質側 emissiveIntensity で 出す)
// base = 外壁の 地 (呼び出し側が パレットから 暗く した 色を 渡す)、
// lit = 点いている 窓の 色 (街灯の 明かり ほか)。
// 窓の grid: 6 列 × 8 行。建物の 大きさで UVが 伸びるので gridは 細かく。
// 返り値は { color, emissive } の 素の canvas (テクスチャ化は 呼び出し側)。
export function cityTexture(base, lit, size = 256){
  const [cc, ctx] = makeCanvas(size);
  const [ec, ectx] = makeCanvas(size);
  // 外壁の 地 (暗い 面。上の 縁が 空に 近いほど 明るい 勾配)
  ctx.fillStyle = hexStr(shade(base, 1, 1));
  ctx.fillRect(0, 0, size, size);
  const g = ctx.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0, rgba(shade(base, 1.35, 0.9), 0.35));
  g.addColorStop(0.6, rgba(shade(base, 1, 1), 0));
  g.addColorStop(1, rgba(shade(base, 0.55, 0.9), 0.45));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  // emissive の 地 (黒。点いていない 窓は ここに 何も 描かない)
  ectx.fillStyle = gray(0);
  ectx.fillRect(0, 0, size, size);

  // 窓の grid (6 列 × 8 行)。行ごとに 段の 線 (暗い 横帯) を 入れる。
  const cols = 6, rows = 8;
  const cw = size / cols, ch = size / rows;
  const ww = cw * 0.52, wh = ch * 0.44;
  const glassDark = shade(base, 0.45, 0.6);   // 点いていない 窓 (暗い 硝子)
  const glassLit  = shade(lit, 0.85, 0.9);    // 点いている 窓 (color map 側)
  for (let r = 0; r < rows; r++){
    // 段の 線 (床の 境。外壁より 一段 暗く)
    ctx.fillStyle = rgba(shade(base, 0.6, 0.9), 0.5);
    ctx.fillRect(0, r * ch + ch - 2, size, 2);
    for (let c = 0; c < cols; c++){
      const x = c * cw + (cw - ww) / 2;
      const y = r * ch + (ch - wh) / 2 - ch * 0.06;
      const isLit = Math.random() < 0.42; // "点き始めた" 窓は 4 割ほど
      ctx.fillStyle = hexStr(isLit ? glassLit : glassDark);
      ctx.fillRect(x, y, ww, wh);
      if (isLit){
        // emissive map: 点いている 窓だけ 白く (色が 要るのは 材質の emissive)
        ectx.fillStyle = gray(255);
        ectx.fillRect(x, y, ww, wh);
      }
    }
  }
  // 外壁の しみ (縦の 淡い 筋。雨の 伝い)
  for (let i = 0; i < 24; i++){
    const x = Math.random() * size;
    ctx.fillStyle = rgba(shade(base, 0.7, 0.8), 0.10 + Math.random() * 0.10);
    ctx.fillRect(x, Math.random() * size * 0.4, 1 + Math.random() * 2, size * (0.2 + Math.random() * 0.4));
  }
  return { color: cc, emissive: ec };
}

// ---- 案内の 看板 (架空の 文字。M18 の 小物) ----
// 公園の 案内看板の 面を 1 枚 作る: 枠 + 上部の 帯 + 本文の 行。
// 文字は 架空 — 実際の 文字でなく、1 文字ごとに 2〜4 本の "めすじ"
// (縦線・横線・斜め線・点・弧) を 小さな grid に 並べる。
// base = 面の 地 / ink = めすじと 枠の 色 / accent = 上部の 帯の 色。
// 返り値は { color } の 素の canvas (テクスチャ化は 呼び出し側の 決まり)。
// 乱数は "局所の LCG" を 使う (Math.random を consumed しない)。
// 理由: botnav-check は マップを 読む 前に Math.random を シード付きの
// LCG に 差し替えるので、テクスチャが 大域的な 乱数ストリームを
// 消費すると ボットの 検査結果が ずれる (回 92 で "詰まり" の 新FAILが
// 起きた)。局所 LCG なら 看板の 見た目は 毎回同じで 大域の ストリームも
// 消費しない。
function signRng(seed){
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function signGlyph(ctx, cx, cy, s, color, rnd){
  ctx.fillStyle = hexStr(color);
  ctx.strokeStyle = hexStr(color);
  const lw = Math.max(1.5, s * 0.16);
  ctx.lineWidth = lw;
  const n = 2 + ((rnd() * 3) | 0); // 1 文字 2〜4 本
  for (let i = 0; i < n; i++){
    const kind = (rnd() * 5) | 0;
    const x = cx - s / 2, y = cy - s / 2;
    if (kind === 0){        // 縦線
      ctx.fillRect(x + s * (0.2 + rnd() * 0.55), y + s * 0.08, lw, s * 0.84);
    } else if (kind === 1){ // 横線
      ctx.fillRect(x + s * 0.08, y + s * (0.2 + rnd() * 0.55), s * 0.84, lw);
    } else if (kind === 2){ // 斜め線
      ctx.beginPath();
      ctx.moveTo(x + s * 0.12, y + s * (rnd() < 0.5 ? 0.12 : 0.88));
      ctx.lineTo(x + s * 0.88, y + s * (rnd() < 0.5 ? 0.12 : 0.88));
      ctx.stroke();
    } else if (kind === 3){ // 点
      ctx.fillRect(x + s * (0.3 + rnd() * 0.4), y + s * (0.3 + rnd() * 0.4),
        lw * 1.7, lw * 1.7);
    } else {                // 弧
      ctx.beginPath();
      const a0 = rnd() * Math.PI * 2;
      ctx.arc(cx, cy, s * (0.24 + rnd() * 0.16), a0, a0 + 1.4 + rnd() * 2.2);
      ctx.stroke();
    }
  }
}

export function signTexture(base, ink, accent, size = 256){
  const rnd = signRng(0x5EED); // 看板の 見た目は 固定 (大域的な 乱数ストリームを 消費しない)
  const [cc, ctx] = makeCanvas(size);
  // 面の 地 (石畳の 明るい 版。ごく仅かな 斑で 石の 読み)
  ctx.fillStyle = hexStr(shade(base, 1.06, 0.5));
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 220; i++){
    ctx.globalAlpha = 0.05 + rnd() * 0.06;
    ctx.fillStyle = hexStr(rnd() < 0.5
      ? shade(base, 0.85, 0.5) : shade(base, 1.22, 0.4));
    ctx.fillRect(rnd() * size, rnd() * size,
      2 + rnd() * 5, 2 + rnd() * 5);
  }
  ctx.globalAlpha = 1;
  // 枠 (暗い 縁)
  const bw = size * 0.05;
  ctx.strokeStyle = hexStr(shade(ink, 0.9, 0.8));
  ctx.lineWidth = bw;
  ctx.strokeRect(bw / 2, bw / 2, size - bw, size - bw);
  // 上部の 帯 (見出し。accent の 地に 大きい めすじ 3 つ)
  const bx = size * 0.10, by = size * 0.11, bwid = size * 0.80, bh = size * 0.18;
  ctx.fillStyle = hexStr(shade(accent, 0.92, 0.95));
  ctx.fillRect(bx, by, bwid, bh);
  for (let i = 0; i < 3; i++){
    signGlyph(ctx, bx + bwid * (i + 0.5) / 3, by + bh / 2, bh * 0.6,
      shade(ink, 0.5, 0.7), rnd);
  }
  // 本文の めすじ (4 行 × 6 文字。最後の 行は 短い — 実際の 案内の ように)
  const rows = 4, cols = 6;
  const gx0 = size * 0.13, gy0 = size * 0.40, gw = size * 0.74, gh = size * 0.40;
  const cw = gw / cols, ch = gh / rows;
  for (let r = 0; r < rows; r++){
    for (let c = 0; c < cols; c++){
      if (r === rows - 1 && c > 3) continue;
      signGlyph(ctx, gx0 + cw * (c + 0.5), gy0 + ch * (r + 0.5),
        Math.min(cw, ch) * 0.62, shade(ink, 1.0, 0.9), rnd);
    }
  }
  // 帯と 本文の 間と 下端の 区切り線
  ctx.fillStyle = hexStr(shade(ink, 0.8, 0.7));
  ctx.fillRect(gx0, gy0 - size * 0.035, gw, size * 0.012);
  ctx.fillRect(gx0, size * 0.86, gw, size * 0.012);
  // 下端の 小さな 記号 (噴水の 円と 方角の 矢印 — 地図の 代わり)
  ctx.strokeStyle = hexStr(shade(ink, 0.9, 0.8));
  ctx.lineWidth = size * 0.014;
  ctx.beginPath();
  ctx.arc(size * 0.22, size * 0.925, size * 0.035, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(size * 0.62, size * 0.925);
  ctx.lineTo(size * 0.78, size * 0.925);
  ctx.moveTo(size * 0.72, size * 0.90);
  ctx.lineTo(size * 0.78, size * 0.925);
  ctx.lineTo(size * 0.72, size * 0.95);
  ctx.stroke();
  return { color: cc };
}
