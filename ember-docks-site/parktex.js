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
import { makeTriple, makeCanvas, gray, noiseSpeckle, noiseSpeckleGray, shade, hexStr, rgba } from './texkit.js';

// 局所の LCG (signRng と 同じ 流儀)。新しい 模様 (大きな 斑・苔) は
// Math.random を 消費しない — botnav-check は マップを 読む 前に
// Math.random を シード付き LCG に 差し替えるので、大域的な ストリームを
// 動かすと ボットの 検査結果が ずれる (回 92 の 教訓)。
function texRng(seed){
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// ---- 芝 ----
// 読み方の 順序: 1) 大きな 斑 (刈り方と 日当たりの 違い。shade の 明度だけ動かす)
//               2) 草の 先 (短い 縦の 筋。明暗 2 種)
//               3) はげた 土の 出来 (歩かれた 所。少し 暗く 彩度の 低い 斑)
//               4) 小石と 落ち葉の 粒 (ごく少数)
// roughness: 地 ~0.96 / 土のはげれは ~0.9 (少し 締まる)
// bump (回 28): 草の 先は 隆起 / 溝は くぼみ / はげた 土は くぼむ。
//   repeat 12×12 の 継ぎ目が 読めない ように、キャンバス比 0.25 以上の
//   大きな 斑を 6 枚 足す (回 25 の 砂の 斑と 同じ 決まり)。
export function grassTexture(base, size = 512){
  const [cc, ctx, rc, rctx, bc, bctx] = makeTriple(size);
  ctx.fillStyle = hexStr(shade(base, 1, 1));
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = gray(245);
  rctx.fillRect(0, 0, size, size);

  const dark  = shade(base, 0.72, 0.95);  // 斑の 暗い 側
  const light = shade(base, 1.18, 0.9);   // 斑の 明るい 側
  const dirt  = shade(base, 0.62, 0.55);  // はげた 土 (彩度を 落とす)

  // 0) 大きな 斑 (局所 LCG。repeat の 繰り返しが 読めない 大きさ)。
  //    色と bump の 両方に 同じ 形で 描く (特徴の リストを 先に 作らない
  //    方式 — ここは 両マップに 同じ ループで 描くので ずれない)。
  const bigRng = texRng(0x6A51);
  const WRAP9 = [[0,0],[size,0],[-size,0],[0,size],[0,-size],[size,size],[-size,-size],[size,-size],[-size,size]];
  for (let i = 0; i < 6; i++){
    const x = bigRng() * size, y = bigRng() * size;
    const r = size * (0.25 + bigRng() * 0.15);
    const darkSide = bigRng() < 0.5;
    const a = 0.05 + bigRng() * 0.04;
    ctx.globalAlpha = a;
    ctx.fillStyle = hexStr(darkSide ? dark : light);
    bctx.globalAlpha = a * 0.8;
    bctx.fillStyle = gray(darkSide ? 118 : 138);
    for (const [ox, oy] of WRAP9){
      ctx.beginPath(); ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2); ctx.fill();
      bctx.beginPath(); bctx.arc(x + ox, y + oy, r, 0, Math.PI * 2); bctx.fill();
    }
  }
  ctx.globalAlpha = 1; bctx.globalAlpha = 1;

  // 1) 小さな 斑 (半径の 違う 円を 何枚か。端を 超えても Repeat で 続くように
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

  // 2) 草の 先 (短い 縦の 筋)。位置は bump にも 同じ 形で 使うので 覚えておく。
  const blades = [];
  for (let i = 0; i < 2600; i++){
    const x = Math.random() * size, y = Math.random() * size;
    const h = 3 + Math.random() * 5;
    const li = Math.random() < 0.5 ? 0 : 1;
    ctx.globalAlpha = 0.16 + Math.random() * 0.16;
    ctx.fillStyle = li === 0 ? hexStr(dark) : hexStr(light);
    ctx.fillRect(x, y, 1, h);
    blades.push({ x, y, h, li });
  }
  ctx.globalAlpha = 1;

  // 3) はげた 土の 出来 (少数の 塊)。位置と 形は bump にも 使う。
  const dirtPatches = [];
  for (let i = 0; i < 7; i++){
    const x = Math.random() * size, y = Math.random() * size;
    const r = 8 + Math.random() * 20;
    const rot = Math.random() * Math.PI;
    dirtPatches.push({ x, y, r, rot });
    ctx.globalAlpha = 0.20 + Math.random() * 0.12;
    ctx.fillStyle = hexStr(dirt);
    for (const [ox, oy] of [[0,0],[size,0],[-size,0],[0,size],[0,-size]]){
      ctx.beginPath();
      ctx.ellipse(x + ox, y + oy, r, r * 0.7, rot, 0, Math.PI * 2);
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

  // 5) bump: 地 128 / 草の 先は 隆起 (150) と 溝 (104) / 土のはげれは くぼみ。
  bctx.fillStyle = gray(128);
  bctx.fillRect(0, 0, size, size);
  for (const b of blades){
    bctx.globalAlpha = 0.5;
    bctx.fillStyle = gray(b.li === 0 ? 104 : 150);
    bctx.fillRect(b.x, b.y, 1, b.h);
  }
  bctx.globalAlpha = 0.5;
  bctx.fillStyle = gray(96);
  for (const d of dirtPatches){
    for (const [ox, oy] of [[0,0],[size,0],[-size,0],[0,size],[0,-size]]){
      bctx.beginPath();
      bctx.ellipse(d.x + ox, d.y + oy, d.r, d.r * 0.7, d.rot, 0, Math.PI * 2);
      bctx.fill();
    }
  }
  bctx.globalAlpha = 1;
  return { color: cc, rough: rc, bump: bc };
}

// ---- 石畳 ----
// 読み方の 順序: 1) 石の 地 (丸い 石を 段ごとに 敷く。行ごとに ずらす)
//               2) 継ぎ目 (暗い 線。埃が 溜まるので rough も 上げる)
//               3) 石ごとの 明暗 (打った 時期の 違う 石)
//               4) 摩耗 (通られた 所が 明るく 滑らかに)
// roughness: 石の 表面 ~0.72 / 継ぎ目 ~0.95
// bump (回 28): 石の 中央は 隆起 / 継ぎ目は くぼみ / 苔は ごく 淡い 隆起。
// opts.moss (回 28): 継ぎ目に 能力及ばす 苔の 色 (呼び出し側が パレットから
//   渡す。なしでも 動く)。
export function cobbleTexture(base, size = 512, opts = {}){
  const [cc, ctx, rc, rctx, bc, bctx] = makeTriple(size);
  ctx.fillStyle = hexStr(shade(base, 0.55, 0.8)); // 継ぎ目の 地 (暗い)
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = gray(242);
  rctx.fillRect(0, 0, size, size);

  const rows = 6, rowH = size / rows;
  const cols = 8, colW = size / cols;
  const stones = []; // bump にも 同じ 形で 描く (x, y, 明暗)
  for (let r = 0; r < rows; r++){
    const off = (r % 2) * colW / 2;
    for (let c = -1; c <= cols; c++){
      const x = off + c * colW, y = r * rowH;
      stones.push({ x, y });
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
  // 摩耗の 筋 (通られた 所が 明るく)。y は bump にも 使う。
  const wears = [];
  for (let i = 0; i < 10; i++){
    const y = Math.random() * size;
    const h = 6 + Math.random() * 14;
    wears.push({ y, h });
    ctx.globalAlpha = 0.08 + Math.random() * 0.08;
    ctx.fillStyle = hexStr(shade(base, 1.25, 0.7));
    ctx.fillRect(0, y, size, h);
  }
  ctx.globalAlpha = 1;
  // 粒 (埃と 小石)。
  noiseSpeckle(ctx, size, 300, [hexStr(shade(base, 0.5, 0.8)), hexStr(shade(base, 1.3, 0.6))], 0.15, 0.3, 1, 2);
  noiseSpeckleGray(rctx, size, 300, 190, 240, 0.15, 0.3, 1, 2);

  // 苔 (回 28。局所 LCG。石の 縁 = 継ぎ目の 近くに 能力及ばす)。
  const mossSpots = [];
  if (opts.moss){
    const mRng = texRng(0x4D05);
    for (const s of stones){
      if (mRng() >= 0.16) continue;
      const n = 2 + ((mRng() * 3) | 0);
      for (let k = 0; k < n; k++){
        const a = mRng() * Math.PI * 2;
        const rr = colW * (0.36 + mRng() * 0.14);
        const mx = s.x + colW / 2 + Math.cos(a) * rr;
        const my = s.y + rowH / 2 + Math.sin(a) * rr * 0.8;
        const mr = 1.5 + mRng() * 2.5;
        mossSpots.push({ x: mx, y: my, r: mr });
        ctx.globalAlpha = 0.22 + mRng() * 0.16;
        ctx.fillStyle = hexStr(opts.moss);
        ctx.beginPath(); ctx.arc(mx, my, mr, 0, Math.PI * 2); ctx.fill();
        rctx.globalAlpha = 0.3;
        rctx.fillStyle = gray(250); // 苔は 粗い
        rctx.beginPath(); rctx.arc(mx, my, mr, 0, Math.PI * 2); rctx.fill();
      }
    }
    ctx.globalAlpha = 1; rctx.globalAlpha = 1;
  }

  // bump: 継ぎ目の 地は くぼみ (96) / 石は 中央が 隆起 / 摩耗は なめらか /
  //   苔は ごく 淡い 隆起。
  bctx.fillStyle = gray(96);
  bctx.fillRect(0, 0, size, size);
  for (const s of stones){
    const g = bctx.createRadialGradient(
      s.x + colW/2, s.y + rowH/2, 1,
      s.x + colW/2, s.y + rowH/2, colW * 0.62);
    g.addColorStop(0, gray(152));
    g.addColorStop(1, gray(126));
    bctx.fillStyle = g;
    bctx.beginPath();
    const rx = 5, rw = colW - 5, rh = rowH - 5;
    bctx.moveTo(s.x + 2.5 + rx, s.y + 2.5);
    bctx.arcTo(s.x + 2.5 + rw, s.y + 2.5, s.x + 2.5 + rw, s.y + 2.5 + rh, rx);
    bctx.arcTo(s.x + 2.5 + rw, s.y + 2.5 + rh, s.x + 2.5, s.y + 2.5 + rh, rx);
    bctx.arcTo(s.x + 2.5, s.y + 2.5 + rh, s.x + 2.5, s.y + 2.5, rx);
    bctx.arcTo(s.x + 2.5, s.y + 2.5, s.x + 2.5 + rw, s.y + 2.5, rx);
    bctx.fill();
  }
  bctx.globalAlpha = 0.35;
  bctx.fillStyle = gray(142);
  for (const w of wears) bctx.fillRect(0, w.y, size, w.h);
  bctx.globalAlpha = 0.4;
  bctx.fillStyle = gray(140);
  for (const m of mossSpots){
    bctx.beginPath(); bctx.arc(m.x, m.y, m.r, 0, Math.PI * 2); bctx.fill();
  }
  bctx.globalAlpha = 1;
  return { color: cc, rough: rc, bump: bc };
}

// ---- 樹皮 ----
// 読み方の 順序: 1) 縦の 樹皮の 筋 (明暗の 帯。幅と 暗さが ばらばら)
//               2) はがれ (横に 短い 明るい 傷)
//               3) 根元の 暗さ (下の 方へ 暗く)
// roughness: 地 ~0.92 (粗い)
// bump (回 28): 溝は くぼみ / 樹皮の 稜と はがれは 隆起。
export function barkTexture(base, size = 512){
  const [cc, ctx, rc, rctx, bc, bctx] = makeTriple(size);
  ctx.fillStyle = hexStr(shade(base, 0.9, 1));
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = gray(235);
  rctx.fillRect(0, 0, size, size);

  // 1) 縦の 筋 (x 方向に 並ぶ 帯。円柱の uv は 横が 周方向なので 縦の 帯になる)。
  //    溝の 位置は bump にも 使うので 覚えておく。
  const grooves = [];
  let x = 0;
  while (x < size){
    const w = 6 + Math.random() * 22;
    const l = 0.62 + Math.random() * 0.55;
    grooves.push(x);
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

  // 2) はがれ (横に 短い 明るい 傷)。位置は bump にも 使う。
  const peels = [];
  for (let i = 0; i < 90; i++){
    const sx = Math.random() * size, sy = Math.random() * size;
    const w = 4 + Math.random() * 14, h = 2 + Math.random() * 4;
    peels.push({ sx, sy, w, h });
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

  // 4) bump: 地 128 / 溝は くぼみ (84) と 稜の 隆起 (152) / はがれは 隆起 /
  //    根元は くぼむ。
  bctx.fillStyle = gray(128);
  bctx.fillRect(0, 0, size, size);
  for (const gx of grooves){
    bctx.fillStyle = gray(84);
    bctx.fillRect(gx, 0, 2, size);
    bctx.fillStyle = gray(152);
    bctx.fillRect(gx + 2, 0, 1, size);
  }
  bctx.globalAlpha = 0.5;
  bctx.fillStyle = gray(162);
  for (const p of peels) bctx.fillRect(p.sx, p.sy, p.w, p.h);
  bctx.globalAlpha = 1;
  // 根元の くぼみ (グラデの 代わりに 3 段の 帯 — bump は 概算でよい)
  bctx.fillStyle = gray(104);
  bctx.globalAlpha = 0.25;
  bctx.fillRect(0, size * 0.85, size, size * 0.15);
  bctx.globalAlpha = 0.15;
  bctx.fillRect(0, size * 0.70, size, size * 0.15);
  bctx.globalAlpha = 0.08;
  bctx.fillRect(0, size * 0.55, size, size * 0.15);
  bctx.globalAlpha = 1;
  return { color: cc, rough: rc, bump: bc };
}
// ---- 水面の ノーマル模様 (回 29 / M07 一段上げ) ----
// 噴水の 水面の normalMap。頂点の 揺れと 別に、映り込みの テカリを
// 時間で 流す ための "細かい 波の 法線" を 1 枚 作る。
// 決まり:
//   - 乱数なし (整数の 波数を使う サインの 重ね)。タイルが 継ぎ目なく
//     並ぶ (kx, ky が 整数 → size で 周期) ので repeat しても 裂けない。
//   - Math.random を 消費しない (botnav-check の 大域的な ストリームを
//     動かさない — 回 92 の 教訓)。決定的な 式だけ。
//   - node の canvas スタブで 動くよう fillRect の .cell 単位で 描く
//     (createImageData / putImageData は スタブに 無い)。
// 返り値は { color } の 素の canvas (テクスチャ化は 呼び出し側。色空間は
//   NoColorSpace — 法線は 色の 模様ではない)。
export function waterNormalTexture(size = 256){
  const [cc, ctx] = makeCanvas(size);
  // 波の 重ね (整数の 波数 = タイル可能)。a は 振幅の 比。
  const waves = [
    { kx:  3, ky:  1, a: 1.00, p: 0.0 },
    { kx: -2, ky:  4, a: 0.70, p: 1.3 },
    { kx:  5, ky: -3, a: 0.50, p: 2.1 },
    { kx:  1, ky:  7, a: 0.35, p: 4.0 },
    { kx: -6, ky: -5, a: 0.25, p: 0.7 },
  ];
  const TAU = Math.PI * 2;
  // 高さの grid (cell 単位。wrap するので 1 本 余分に 計算する)
  const cell = 2;
  const n = size / cell; // 128 (size 256)
  const hs = new Float32Array((n + 1) * (n + 1));
  for (let j = 0; j <= n; j++){
    for (let i = 0; i <= n; i++){
      let v = 0;
      for (const w of waves){
        v += w.a * Math.sin(TAU * (w.kx * i + w.ky * j) / n + w.p);
      }
      hs[j * (n + 1) + i] = v;
    }
  }
  // 中心差分 → 法線 → RGB エンコード (tangent space: r=x, g=y, b=z)。
  //   強さ 90/255 くらい まで 寄せる (水面は 穏やかな 波)。
  const S = 90;
  // 地 (cell が 正確に 敷き詰まるので 見えない が、念の为了)。色リテラルを
  //   避けるため gray() の グレースケール (palette-check の 系統検査が 通る)。
  ctx.fillStyle = gray(128);
  ctx.fillRect(0, 0, size, size);
  for (let j = 0; j < n; j++){
    for (let i = 0; i < n; i++){
      const hL = hs[j * (n + 1) + ((i - 1 + n) % n)];
      const hR = hs[j * (n + 1) + ((i + 1) % n)];
      const hD = hs[((j - 1 + n) % n) * (n + 1) + i];
      const hU = hs[((j + 1) % n) * (n + 1) + i];
      // 法線 ∝ (-dh/dx, -dh/dy, 1) を 正規化して 0..1 に 写す
      let nx = -(hR - hL) * 0.5, ny = -(hU - hD) * 0.5, nz = 1;
      const inv = 1 / Math.hypot(nx, ny, nz);
      nx *= inv; ny *= inv; nz *= inv;
      const r = Math.round((nx * 0.5 + 0.5) * 255);
      const g = Math.round((ny * 0.5 + 0.5) * 255);
      const b = Math.round((nz * 0.5 + 0.5) * 255);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(i * cell, j * cell, cell, cell);
    }
  }
  return { color: cc };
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

// ---- 浅い 池 (回 30 / M08) ----
// 放射の 深さ: 真ん中が 深い水 (暗) → 浅い 所 (明) → 縁の 泥の 帯 → 外は 暗く。
//   水面の 円盤が color map として 使う (円盤の uv は [0,1]² に 収まるので
//   放射の 模様が 中心に 揃う)。深さは 色だけで 表す (水面は 平ら = 0 三角形)。
// 泥の 帯と 水面の 明暗は 局所 LCG (texRng) — Math.random を 消費しない
//   (botnav / coveruse は build 前に Math.random を シードする)。
// 色は 呼び出し側 (maps/park.js) が 渡す (水と 泥)。色リテラルは 持たない。
export function pondTexture(water, mud, size = 256){
  const [cc, ctx] = makeCanvas(size);
  const c = size / 2;
  const rnd = texRng(0x504D);
  // 地 (円盤の 外は 見えないが、念の为了)
  ctx.fillStyle = hexStr(shade(mud, 0.8, 0.9));
  ctx.fillRect(0, 0, size, size);
  // 深さの グラデーション (中心 深 → 浅 → 泥の 帯)
  const g = ctx.createRadialGradient(c, c, 0, c, c, c);
  g.addColorStop(0.00, hexStr(shade(water, 0.70, 0.9)));  // 真ん中 (深い)
  g.addColorStop(0.50, hexStr(shade(water, 0.92, 1.0)));  // 中間
  g.addColorStop(0.78, hexStr(shade(water, 1.14, 0.8)));  // 浅い 所 (明るい)
  g.addColorStop(0.88, hexStr(shade(mud, 1.0, 1.0)));     // 泥の 帯
  g.addColorStop(1.00, hexStr(shade(mud, 0.75, 0.9)));    // 帯の 外 (暗く 溶ける)
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  // 泥の 帯の むら (暗と 明の 斑 — "踏まれた 縁" の 読み)
  for (let i = 0; i < 26; i++){
    const a = rnd() * Math.PI * 2;
    const r = c * (0.82 + rnd() * 0.14);
    const x = c + Math.cos(a) * r, y = c + Math.sin(a) * r;
    const s = c * (0.05 + rnd() * 0.08);
    ctx.fillStyle = rgba(rnd() < 0.5 ? shade(mud, 0.72, 1) : shade(mud, 1.3, 0.85), 0.5);
    ctx.beginPath();
    ctx.arc(x, y, s, 0, Math.PI * 2);
    ctx.fill();
  }
  // 水面の 淡い 明暗 (空の 映り込みの むら。深い 側だけ)
  for (let i = 0; i < 9; i++){
    const a = rnd() * Math.PI * 2;
    const r = c * (0.1 + rnd() * 0.5);
    const x = c + Math.cos(a) * r, y = c + Math.sin(a) * r;
    const s = c * (0.08 + rnd() * 0.12);
    ctx.fillStyle = rgba(rnd() < 0.5 ? shade(water, 1.25, 0.7) : shade(water, 0.8, 1.05), 0.35);
    ctx.beginPath();
    ctx.arc(x, y, s, 0, Math.PI * 2);
    ctx.fill();
  }
  return { color: cc };
}
