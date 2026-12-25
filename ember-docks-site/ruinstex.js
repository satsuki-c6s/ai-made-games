// ruinstex.js — 遺跡マップ (maps/ruins.js) 専用の 模様 (G24 2 周目 / 回 86)。
// surfacetex.js の コンクリ (港の 打設面) と は 違う "石" の 模様を 作る:
//   stoneTexture  = 積んだ 石の 壁・柱 (継ぎ目・ひび・欠け・苔)
//   sandTexture   = 砂地 (風の さざなみ・吹きだまり・乾いた ひび・小石)
//   pavingTexture = 通り道の 石敷き ( slab の 目地・目地に 生える 苔)
//   glowRuneTexture = 光る石の 模様 (emissiveMap 用。黒 = 光らない、
//                     白い 線 = 光る。色は material の emissive が 掛ける)
// 色は 呼び出し側 (maps/ruins.js) が マップの パレット (砂岩 / 古い石 / 苔の緑) を
// 引数で 渡す。この file に 色リテラルは 持たない (black の emissiveMap の 地だけ)。
// 返り値は { color, rough, bump } の 素の canvas (テクスチャ化は 呼び出し側の 決まり、
// surfacetex.js と 同じ)。bump は グレースケールの 高さ (暗い = くぼむ)。
// 回 98 (N14): ひび・欠け・苔・吹きだまりを 細かくし、bump map を 足した。
// 色と roughness と bump は "同じ 特徴の リストを 先に作って" 3 枚に 同じ形で
// 描く (ずれると "ひびなのに 隆起" になる — 回 6 の 教訓の 3 枚版)。
import { makeTriple, makePair, gray, noiseSpeckle, noiseSpeckleGray, makeCracks, crackPath,
         shade, hexStr, rgba } from './texkit.js';

// ---- 積んだ 石 (壁・柱・基壇) ----
// 読み方の 順序: 1) 段ごとの 石の 明暗 (打った 時期の 違う 石)
//               2) 継ぎ目 (暗い 線 + 上の 縁の ハイライト)
//               3) ひび (分岐する 細い 線)
//               4) 欠け (石の 角の かけら。暗い 面 + 内側の 明るい 面)
//               5) 苔 (根元と 継ぎ目に 集まる 緑の 斑点)
// roughness: 地 ~0.93 / 継ぎ目・苔・欠けは 粗い (埃が 溜まる)
// bump: 地 128 (平坦) / 継ぎ目・ひび・欠けは くぼむ (暗) / 上縁は 少し 隆起
// opts.streaks (回 25): 縦の 風化の 筋 (雨や 砂が 伝って 流れた 跡) を 足す。
//   柱の 専用に 使う (壁は 横の 継ぎ目が 主役なので 付けない)。
export function stoneTexture(base, moss, size = 512, opts = {}){
  const [cc, ctx, rc, rctx, bc, bctx] = makeTriple(size);
  ctx.fillStyle = hexStr(shade(base, 1, 1));
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = gray(238);
  rctx.fillRect(0, 0, size, size);
  bctx.fillStyle = gray(128);
  bctx.fillRect(0, 0, size, size);

  const dark  = shade(base, 0.45, 0.9);   // 継ぎ目・ひび
  const light = shade(base, 1.25, 0.8);   // 上の 縁の ハイライト
  const mossDark = shade(moss, 0.75, 0.9);
  const mossLight = shade(moss, 1.15, 0.9);

  // 1) 段 (course)。4 段。段ごとに 縦の 継ぎ目を ずらす (積み方の 読み)。
  const rows = 4, rowH = size / rows, cols = 3, colW = size / cols;
  for (let r = 0; r < rows; r++){
    const off = (r % 2) * colW / 2;
    for (let c = -1; c <= cols; c++){
      const x = off + c * colW;
      // 石ごとの 明暗 (打った 時期の 違う 石の 読み)
      const l = 0.90 + Math.random() * 0.20;
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = hexStr(shade(base, l, 1.0));
      ctx.fillRect(x + 2, r * rowH + 2, colW - 4, rowH - 4);
      ctx.globalAlpha = 1;
      // 上の 縁の ハイライト / 下の 縁の 影 (段差の 読み)
      ctx.fillStyle = rgba(light, 0.30);
      ctx.fillRect(x + 2, r * rowH + 2, colW - 4, 2);
      ctx.fillStyle = rgba(dark, 0.28);
      ctx.fillRect(x + 2, (r + 1) * rowH - 4, colW - 4, 2);
      // 2) 継ぎ目 (縦 + 横)。色は 暗く、rough は 上げる (埃)
      ctx.fillStyle = rgba(dark, 0.55);
      ctx.fillRect(x, r * rowH, 2, rowH);
      ctx.fillRect(x, r * rowH, colW, 2);
      rctx.fillStyle = gray(252);
      rctx.fillRect(x, r * rowH, 2, rowH);
      rctx.fillRect(x, r * rowH, colW, 2);
      // bump: 石ごとの 高さの ばらつき + 継ぎ目の 溝 (くぼむ) + 上縁の slight 隆起
      bctx.fillStyle = gray(122 + Math.round((l - 0.90) * 60));
      bctx.fillRect(x + 2, r * rowH + 2, colW - 4, rowH - 4);
      bctx.fillStyle = gray(62);
      bctx.fillRect(x, r * rowH, 2, rowH);
      bctx.fillRect(x, r * rowH, colW, 2);
      bctx.fillStyle = gray(166);
      bctx.fillRect(x + 2, r * rowH + 2, colW - 4, 1);
      // 継ぎ目の 下からの 苔の 筋 (水が 溜まる 継ぎ目から 苔が 始まる 読み)
      if (Math.random() < 0.5){
        const w = 6 + Math.random() * 18;
        const gx = x + 4 + Math.random() * (colW - w - 8);
        ctx.fillStyle = rgba(mossDark, 0.16 + Math.random() * 0.12);
        ctx.fillRect(gx, r * rowH + 2, w, 4 + Math.random() * 8);
        rctx.fillStyle = gray(250);
        rctx.fillRect(gx, r * rowH + 2, w, 4 + Math.random() * 8);
        bctx.fillStyle = gray(112); // 苔は 石より 少し 低い (柔らかな くぼみ)
        bctx.fillRect(gx, r * rowH + 2, w, 4 + Math.random() * 8);
      }
    }
  }

  // 3) ひび (分岐する 細い 線。経路を 先に作って 3 枚に 同じ形で)。
  //    回 98 (N14): 本数の ひび を 6 → 9 に 増やし、さらに "髪の毛の ように
  //    細い" ひび (短く 淡い) を 10 本 足した — 石の 細い 割れ方の 読み。
  const cracks = makeCracks(size, 9, 55);
  const branches = [];
  for (const pts of cracks){
    if (Math.random() < 0.7){
      const i0 = 1 + ((Math.random() * (pts.length - 2)) | 0);
      const [bx, by] = pts[i0];
      const a = Math.random() * Math.PI * 2;
      const bpts = [[bx, by]];
      for (let s = 0; s < 3; s++){
        const [x, y] = bpts[bpts.length - 1];
        bpts.push([x + Math.cos(a + (Math.random() - 0.5) * 1.2) * 26,
                   y + Math.sin(a + (Math.random() - 0.5) * 1.2) * 26]);
      }
      branches.push(bpts);
    }
  }
  for (const pts of cracks){
    crackPath(ctx, pts, rgba(dark, 0.40), 0.7 + Math.random() * 0.8);
    crackPath(rctx, pts, gray(252), 1.2);
    crackPath(bctx, pts, gray(56), 1.0); // ひびは くぼむ (深い 溝)
  }
  for (const pts of branches){
    crackPath(ctx, pts, rgba(dark, 0.30), 0.5 + Math.random() * 0.6);
    crackPath(rctx, pts, gray(250), 0.9);
    crackPath(bctx, pts, gray(72), 0.7);
  }
  const hairs = makeCracks(size, 10, 26);
  for (const pts of hairs){
    crackPath(ctx, pts, rgba(dark, 0.18), 0.4);
    crackPath(rctx, pts, gray(246), 0.6);
    crackPath(bctx, pts, gray(98), 0.5);
  }

  // 4) 欠け (石の 角が かけた 面)。暗い 三角 + 内側の 明るい 面 (中の 石の 読み)。
  //    rough は 上げない (中の 面は 擦れて 滑らか) — 継ぎ目と 違う 読み。
  //    回 98 (N14): 9 → 14 個 に 増やす (角の かけらが 所狭しと 欠けた 読み)。
  for (let i = 0; i < 14; i++){
    const r = (Math.random() * rows) | 0;
    const c = (Math.random() * (cols + 1)) | 0;
    const cx = (r % 2) * colW / 2 + c * colW;
    const cy = r * rowH;
    const s = 6 + Math.random() * 10;
    const flip = Math.random() < 0.5 ? 1 : -1;
    // 暗い かけら (欠けた 後の くぼみ)
    ctx.fillStyle = rgba(dark, 0.5);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + s * flip, cy);
    ctx.lineTo(cx, cy + s);
    ctx.closePath();
    ctx.fill();
    // 内側の 明るい 面 (中の 石)
    ctx.fillStyle = rgba(light, 0.4);
    ctx.beginPath();
    ctx.moveTo(cx + 1.5 * flip, cy + 1.5);
    ctx.lineTo(cx + (s - 2) * flip, cy + 1.5);
    ctx.lineTo(cx + 1.5 * flip, cy + (s - 2));
    ctx.closePath();
    ctx.fill();
    rctx.fillStyle = gray(210); // 中の 面は 滑らか
    rctx.beginPath();
    rctx.moveTo(cx, cy);
    rctx.lineTo(cx + s * flip, cy);
    rctx.lineTo(cx, cy + s);
    rctx.closePath();
    rctx.fill();
    // bump: くぼみ (暗) + 中の 面は 地より 少し 低い 段 (中の 石の 読み)
    bctx.fillStyle = gray(70);
    bctx.beginPath();
    bctx.moveTo(cx, cy);
    bctx.lineTo(cx + s * flip, cy);
    bctx.lineTo(cx, cy + s);
    bctx.closePath();
    bctx.fill();
    bctx.fillStyle = gray(116);
    bctx.beginPath();
    bctx.moveTo(cx + 1.5 * flip, cy + 1.5);
    bctx.lineTo(cx + (s - 2) * flip, cy + 1.5);
    bctx.lineTo(cx + 1.5 * flip, cy + (s - 2));
    bctx.closePath();
    bctx.fill();
  }

  // 4.5) 砂孔 (回 26): 風が 運んだ 砂で 石の 表面が 多孔質に 削れた 読み。
  //   很小的な 暗い 穴 (color) + 深い くぼみ (bump) + 粗い rough (埃が 入る)。
  //   継ぎ目の 近く (水と 砂が 溜まる所) に 集まり、ばらまきも 少し。
  for (let i = 0; i < 80; i++){
    let px, py;
    if (Math.random() < 0.5){
      const r = (Math.random() * rows) | 0;
      px = Math.random() * size;
      py = r * rowH + (Math.random() < 0.5
        ? 3 + Math.random() * 7 : rowH - 10 + Math.random() * 7);
    } else {
      px = Math.random() * size;
      py = Math.random() * size;
    }
    const pr = 1 + Math.random() * 2.6;
    ctx.fillStyle = rgba(dark, 0.10 + Math.random() * 0.12);
    ctx.beginPath();
    ctx.ellipse(px, py, pr, pr * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
    rctx.fillStyle = gray(252); // 穴は 粗い (埃)
    rctx.beginPath();
    rctx.ellipse(px, py, pr, pr * 0.8, 0, 0, Math.PI * 2);
    rctx.fill();
    bctx.fillStyle = gray(64 + Math.round(Math.random() * 20)); // 深い くぼみ
    bctx.beginPath();
    bctx.ellipse(px, py, pr, pr * 0.8, 0, 0, Math.PI * 2);
    bctx.fill();
  }

  // 4.6) 段の 上縁の 摩耗 (回 26): 風と 砂が 石の 上辺を 擦って 滑らかに
  //   削った 読み。明るい 摩耗面 (rough は 下げて 磨かれた 面) + bumpは
  //   ごく 淡い 隆起。断続の 短い 帯 (一筆の 線に 読めない)。
  for (let r = 0; r < rows; r++){
    const y = r * rowH + 2;
    let x = Math.random() * 24;
    while (x < size){
      const w = 8 + Math.random() * 26;
      const h = 1.5 + Math.random() * 1.5;
      ctx.fillStyle = rgba(light, 0.10 + Math.random() * 0.10);
      ctx.fillRect(x, y, w, h);
      rctx.fillStyle = gray(214 + Math.round(Math.random() * 20)); // 磨かれた 面
      rctx.fillRect(x, y, w, h);
      bctx.fillStyle = gray(150 + Math.round(Math.random() * 16));
      bctx.fillRect(x, y, w, h);
      x += w + 4 + Math.random() * 18;
    }
  }

  // 5) 苔の 斑点 (根元 = キャンバスの 下側と 継ぎ目に 集まる)。
  //    斑点は 楕円の 集まり (一輪の 円だと "描いた 点" に見える)。
  //    回 98 (N14): 11 → 14 集まり、集まりの 周りに 小さな 斑点も 散らす。
  for (let i = 0; i < 14; i++){
    const nearBottom = Math.random() < 0.7;
    const cx = Math.random() * size;
    const cy = nearBottom ? size * (0.62 + Math.random() * 0.36)
                          : Math.random() * size;
    const blobs = 5 + ((Math.random() * 5) | 0);
    for (let b = 0; b < blobs; b++){
      const bx = cx + (Math.random() - 0.5) * 46;
      const by = cy + (Math.random() - 0.5) * 22;
      const br = 3 + Math.random() * 9;
      const l = 0.8 + Math.random() * 0.4;
      ctx.fillStyle = rgba(shade(moss, l, 0.95), 0.20 + Math.random() * 0.22);
      ctx.beginPath();
      ctx.ellipse(bx, by, br, br * (0.5 + Math.random() * 0.4), 0, 0, Math.PI * 2);
      ctx.fill();
      rctx.fillStyle = gray(250); // 苔は 粗い
      rctx.beginPath();
      rctx.ellipse(bx, by, br, br * 0.6, 0, 0, Math.PI * 2);
      rctx.fill();
      bctx.fillStyle = gray(114); // 苔は 石より 少し 低い
      bctx.beginPath();
      bctx.ellipse(bx, by, br, br * 0.6, 0, 0, Math.PI * 2);
      bctx.fill();
    }
    // 小さな 斑点 (集まりの 周りに 散る。苔の "広がり" の 読み)
    for (let b = 0; b < 6; b++){
      const bx = cx + (Math.random() - 0.5) * 70;
      const by = cy + (Math.random() - 0.5) * 34;
      const br = 1.5 + Math.random() * 3.5;
      ctx.fillStyle = rgba(shade(moss, 0.9 + Math.random() * 0.3, 0.95),
                           0.14 + Math.random() * 0.14);
      ctx.beginPath();
      ctx.ellipse(bx, by, br, br * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 5.5) 縦の 風化の 筋 (opts.streaks。柱専用)。上から 流れた 染み:
  //   細い 縦の グラデーション (上は 濃く 下へ 向かって 消える)。
  //   rough は 上げる (染みは 埃が 溜まる) / bumpは ごく 淡い くぼみ。
  if (opts.streaks){
    for (let i = 0; i < 14; i++){
      const x0 = Math.random() * size;
      const y0 = Math.random() * size * 0.35;
      const len = size * (0.25 + Math.random() * 0.45);
      const w = 2 + Math.random() * 4;
      const g = ctx.createLinearGradient(0, y0, 0, y0 + len);
      g.addColorStop(0, rgba(dark, 0.16 + Math.random() * 0.10));
      g.addColorStop(0.7, rgba(dark, 0.07));
      g.addColorStop(1, rgba(dark, 0));
      ctx.fillStyle = g;
      ctx.fillRect(x0, y0, w, len);
      const gr = rctx.createLinearGradient(0, y0, 0, y0 + len);
      gr.addColorStop(0, gray(250));
      gr.addColorStop(1, gray(240));
      rctx.fillStyle = gr;
      rctx.fillRect(x0, y0, w, len);
      const gb = bctx.createLinearGradient(0, y0, 0, y0 + len);
      gb.addColorStop(0, gray(116));
      gb.addColorStop(1, gray(128));
      bctx.fillStyle = gb;
      bctx.fillRect(x0, y0, w, len);
    }
  }

  // 風化の 染み (大きな 淡い 暗い 斑)
  for (let i = 0; i < 6; i++){
    const x = Math.random() * size, y = Math.random() * size;
    const r = 40 + Math.random() * 110;
    const g = ctx.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(0, rgba(dark, 0.10));
    g.addColorStop(1, rgba(dark, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    // bump: 染みは ごく 淡い くぼみ (風化で 表面が 削れた 読み)
    const gb = bctx.createRadialGradient(x, y, 4, x, y, r);
    gb.addColorStop(0, gray(118));
    gb.addColorStop(1, gray(128));
    bctx.fillStyle = gb;
    bctx.fillRect(0, 0, size, size);
  }

  // 細かな 粒 (石の 地色と 苔の 明Variation のみ)
  noiseSpeckle(ctx, size, 2200,
    [hexStr(shade(base, 0.7)), hexStr(shade(base, 1.25)), hexStr(mossDark)],
    0.02, 0.07, 1, 2.4);
  noiseSpeckleGray(rctx, size, 1800, 210, 255, 0.03, 0.10, 1, 2.4);
  noiseSpeckleGray(bctx, size, 1800, 112, 148, 0.04, 0.12, 1, 2.2);
  return { color: cc, rough: rc, bump: bc };
}

// ---- 砂地 ----
// 読み方の 順序: 1) 風の さざなみ (横に 引いた 波形の 明暗の 帯)
//               2) 吹きだまり (滑らかで 明るい 砂の 山。rough が 低い)
//               3) 乾いた ひび (細く 淡い)
//               4) 小石と 粒
// bump: さざなみの 稜は 隆起 (明) /  trough は くぼむ (暗) /
//       吹きだまりは  dome (中心が 明るい 砂の 山)。
// 回 98 (N14): さざなみ 26 → 34 本・吹きだまり 9 → 13 + 小さいの 8 個。
export function sandTexture(base, size = 512){
  const [cc, ctx, rc, rctx, bc, bctx] = makeTriple(size);
  ctx.fillStyle = hexStr(shade(base, 1, 1));
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = gray(242);
  rctx.fillRect(0, 0, size, size);
  bctx.fillStyle = gray(128);
  bctx.fillRect(0, 0, size, size);

  const light = shade(base, 1.18, 0.85);
  const dark  = shade(base, 0.82, 1.0);
  const deep  = shade(base, 0.6, 0.95);

  // 1) 風の さざなみ。横の 波形の 線 (明 + 影の 2 本)。
  for (let i = 0; i < 34; i++){
    const y0 = Math.random() * size;
    const amp = 4 + Math.random() * 10;
    const wl = 60 + Math.random() * 90;
    const phase = Math.random() * Math.PI * 2;
    for (const [dy, col, a] of [[0, light, 0.10], [3, dark, 0.10]]){
      ctx.strokeStyle = rgba(col, a);
      ctx.lineWidth = 1.5 + Math.random() * 1.5;
      // bump: 上の 線 = 稜 (隆起) / 下の 線 = trough (くぼみ)
      bctx.strokeStyle = dy === 0 ? gray(162) : gray(98);
      bctx.lineWidth = 1.6;
      ctx.beginPath();
      bctx.beginPath();
      for (let x = 0; x <= size; x += 8){
        const y = y0 + dy + Math.sin(x / wl * Math.PI * 2 + phase) * amp;
        if (x === 0){ ctx.moveTo(x, y); bctx.moveTo(x, y); }
        else { ctx.lineTo(x, y); bctx.lineTo(x, y); }
      }
      ctx.stroke();
      bctx.stroke();
    }
  }

  // 2) 吹きだまり (滑らかで 明るい 斑)。rough は 下げる (砂は 磨かれて 滑らか)。
  for (let i = 0; i < 13; i++){
    const x = Math.random() * size, y = Math.random() * size;
    const r = 30 + Math.random() * 90;
    let g = ctx.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(0, rgba(light, 0.16));
    g.addColorStop(1, rgba(light, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    g = rctx.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(0, gray(226));
    g.addColorStop(1, gray(242));
    rctx.fillStyle = g;
    rctx.fillRect(0, 0, size, size);
    // bump: dome (中心が 隆起して 地になじむ)
    const gb = bctx.createRadialGradient(x, y, 4, x, y, r);
    gb.addColorStop(0, gray(170));
    gb.addColorStop(1, gray(128));
    bctx.fillStyle = gb;
    bctx.fillRect(0, 0, size, size);
  }
  // 小さい 吹きだまり (大きい のの 上に 重なる。砂の "重なり" の 読み)
  for (let i = 0; i < 8; i++){
    const x = Math.random() * size, y = Math.random() * size;
    const r = 12 + Math.random() * 26;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, rgba(light, 0.14));
    g.addColorStop(1, rgba(light, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    const gb = bctx.createRadialGradient(x, y, 2, x, y, r);
    gb.addColorStop(0, gray(156));
    gb.addColorStop(1, gray(128));
    bctx.fillStyle = gb;
    bctx.fillRect(0, 0, size, size);
  }

  // 2.4) 風の 筋 (回 26): 砂が 風で 流れて 残した 細長い 筋 (明と 暗が 交互)。
  //   さざなみの 帯より 細く 淡く、横に 引いた 揺れ線。端を 跨がない
  //   長さ (x0 + len <= size) に 収めて タイルの 継ぎ目に 途切れを 出さない。
  for (let i = 0; i < 22; i++){
    const len = size * (0.25 + Math.random() * 0.5);
    const x0 = Math.random() * (size - len);
    const y0 = 8 + Math.random() * (size - 16);
    const amp = 1 + Math.random() * 3;
    const wl = 90 + Math.random() * 140;
    const ph = Math.random() * Math.PI * 2;
    const col = Math.random() < 0.5 ? light : dark;
    ctx.strokeStyle = rgba(col, 0.05 + Math.random() * 0.05);
    ctx.lineWidth = 1 + Math.random() * 1.4;
    bctx.strokeStyle = col === light ? gray(140) : gray(118); // 淡い 隆起/くぼみ
    bctx.lineWidth = 1.2;
    ctx.beginPath();
    bctx.beginPath();
    for (let x = 0; x <= len; x += 10){
      const y = y0 + Math.sin(x / wl * Math.PI * 2 + ph) * amp;
      if (x === 0){ ctx.moveTo(x0 + x, y); bctx.moveTo(x0 + x, y); }
      else { ctx.lineTo(x0 + x, y); bctx.lineTo(x0 + x, y); }
    }
    ctx.stroke();
    bctx.stroke();
  }

  // 2.5) 大きな 色の むら (回 25)。遠くから 見ても "一様な 砂" に 読めない
  //   ような broaderな 斑: 暖色の 深い 斑と 明るい 斑を 交互に。半径は
  //   キャンバスの 1/4 以上 (repeat 10×10 の 間隔より 大きく 見せない)。
  //   rough は ほぼ 据え置き (砂の 磨かれ方は 斑で 変えない)。
  //   bumpは ごく 淡い 隆起/くぼみ (吹きだまりの 大きな 読み)。
  for (let i = 0; i < 6; i++){
    const x = Math.random() * size, y = Math.random() * size;
    const r = size * (0.22 + Math.random() * 0.18);
    const warm = i % 2 === 0;
    const col = warm ? dark : light;
    const a = warm ? 0.07 : 0.06;
    let g = ctx.createRadialGradient(x, y, r * 0.2, x, y, r);
    g.addColorStop(0, rgba(col, a));
    g.addColorStop(1, rgba(col, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    const gb = bctx.createRadialGradient(x, y, r * 0.2, x, y, r);
    if (warm){ // 深い 斑 = ごく 淡い くぼみ
      gb.addColorStop(0, gray(122));
      gb.addColorStop(1, gray(128));
    } else {   // 明るい 斑 = ごく 淡い 隆起
      gb.addColorStop(0, gray(136));
      gb.addColorStop(1, gray(128));
    }
    bctx.fillStyle = gb;
    bctx.fillRect(0, 0, size, size);
  }

  // 3) 乾いた ひび (細く 淡い。砂の surface が 割れた 読み)
  const cracks = makeCracks(size, 8, 80);
  for (const pts of cracks){
    crackPath(ctx, pts, rgba(deep, 0.16), 0.7);
    crackPath(rctx, pts, gray(248), 1.0);
    crackPath(bctx, pts, gray(104), 0.8); // ひびは くぼむ
  }

  // 4) 小石 (暗い 粒と 明るい 粒の 両方)
  //   回 26: 140 → 180 粒 (砂の 地が 単調に 読めない 粒の 密度)。
  for (let i = 0; i < 180; i++){
    const x = Math.random() * size, y = Math.random() * size;
    const s = 1 + Math.random() * 1.8;
    ctx.fillStyle = rgba(Math.random() < 0.6 ? deep : light, 0.25 + Math.random() * 0.25);
    ctx.fillRect(x, y, s, s);
    rctx.fillStyle = gray(250);
    rctx.fillRect(x, y, s, s);
    bctx.fillStyle = gray(160); // 小石は 地より 少し 高い
    bctx.fillRect(x, y, s, s);
  }

  // 4.5) 鉱物の 粒 (回 26): 暗い 鉱物の 粒 (小石より 一回り 大きく 濃く)。
  //   砂の "地金" の 読み。rough は 上げない (粒は 滑らか) / bumpは 淡い 隆起。
  for (let i = 0; i < 70; i++){
    const x = Math.random() * size, y = Math.random() * size;
    const s = 1.5 + Math.random() * 1.8;
    ctx.fillStyle = rgba(deep, 0.20 + Math.random() * 0.20);
    ctx.fillRect(x, y, s, s);
    rctx.fillStyle = gray(236);
    rctx.fillRect(x, y, s, s);
    bctx.fillStyle = gray(152);
    bctx.fillRect(x, y, s, s);
  }

  // 細かな 粒
  noiseSpeckle(ctx, size, 2600,
    [hexStr(deep), hexStr(light), hexStr(shade(base, 1.05, 0.9))],
    0.02, 0.07, 1, 2.4);
  noiseSpeckleGray(rctx, size, 2200, 216, 255, 0.03, 0.10, 1, 2.4);
  noiseSpeckleGray(bctx, size, 2200, 116, 146, 0.04, 0.12, 1, 2.2);
  return { color: cc, rough: rc, bump: bc };
}

// ---- 通り道の 石敷き ----
// slab の 格子 (3x3)。目地に 苔が 入る (断続の 緑の 線)。
// slab ごとに 明暗が 違う (違う 石を 敷いた 読み)。
// bump: 目地は 溝 (くぼむ) / slab の 上縁は 少し 隆起 / slab ごとに 高さの ばらつき。
export function pavingTexture(base, moss, size = 512){
  const [cc, ctx, rc, rctx, bc, bctx] = makeTriple(size);
  ctx.fillStyle = hexStr(shade(base, 1.05, 0.95));
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = gray(240);
  rctx.fillRect(0, 0, size, size);
  bctx.fillStyle = gray(134);
  bctx.fillRect(0, 0, size, size);

  const dark = shade(base, 0.45, 0.9);
  const light = shade(base, 1.25, 0.8);
  const n = 3, cell = size / n;
  for (let ty = 0; ty < n; ty++){
    for (let tx = 0; tx < n; tx++){
      const x = tx * cell, y = ty * cell;
      const l = 0.90 + Math.random() * 0.20;
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = hexStr(shade(base, l, 1.0));
      ctx.fillRect(x + 3, y + 3, cell - 6, cell - 6);
      ctx.globalAlpha = 1;
      // 上の 縁の ハイライト / 下の 縁の 影
      ctx.fillStyle = rgba(light, 0.26);
      ctx.fillRect(x + 3, y + 3, cell - 6, 2);
      ctx.fillStyle = rgba(dark, 0.24);
      ctx.fillRect(x + 3, y + cell - 5, cell - 6, 2);
      // 目地 (暗い 線 + rough 高)
      ctx.fillStyle = rgba(dark, 0.5);
      ctx.fillRect(x, y, cell, 3);
      ctx.fillRect(x, y, 3, cell);
      rctx.fillStyle = gray(252);
      rctx.fillRect(x, y, cell, 3);
      rctx.fillRect(x, y, 3, cell);
      // bump: slab ごとに 高さの ばらつき + 目地の 溝 (くぼむ) + 上縁の slight 隆起
      bctx.fillStyle = gray(126 + Math.round((l - 0.90) * 60));
      bctx.fillRect(x + 3, y + 3, cell - 6, cell - 6);
      bctx.fillStyle = gray(60);
      bctx.fillRect(x, y, cell, 3);
      bctx.fillRect(x, y, 3, cell);
      bctx.fillStyle = gray(170);
      bctx.fillRect(x + 3, y + 3, cell - 6, 1);
      // 目地に 入る 苔 (断続: 1 本の 線だと "描いた 線" に見えるので 途切れさせる)
      if (Math.random() < 0.7){
        let p = 4 + Math.random() * 20;
        while (p < cell - 8){
          const seg = 6 + Math.random() * 16;
          const horiz = Math.random() < 0.5;
          ctx.fillStyle = rgba(shade(moss, 0.85 + Math.random() * 0.3, 0.95),
                               0.22 + Math.random() * 0.18);
          if (horiz) ctx.fillRect(x + p, y + 1, Math.min(seg, cell - 4 - p), 2);
          else ctx.fillRect(x + 1, y + p, 2, Math.min(seg, cell - 4 - p));
          rctx.fillStyle = gray(250);
          if (horiz) rctx.fillRect(x + p, y + 1, Math.min(seg, cell - 4 - p), 2);
          else rctx.fillRect(x + 1, y + p, 2, Math.min(seg, cell - 4 - p));
          bctx.fillStyle = gray(150); // 苔は 目地より 少し 高い (草の 読み)
          if (horiz) bctx.fillRect(x + p, y + 1, Math.min(seg, cell - 4 - p), 2);
          else bctx.fillRect(x + 1, y + p, 2, Math.min(seg, cell - 4 - p));
          p += seg + 4 + Math.random() * 18;
        }
      }
    }
  }
  // slab を 横切る ひび (1 枚の 石に 入る 長さ)
  const cracks = makeCracks(size, 6, 60);
  for (const pts of cracks){
    crackPath(ctx, pts, rgba(dark, 0.32), 0.7);
    crackPath(rctx, pts, gray(250), 1.0);
    crackPath(bctx, pts, gray(80), 0.9); // ひびは くぼむ
  }
  // slab の 角の 欠け
  for (let i = 0; i < 8; i++){
    const tx = (Math.random() * n) | 0, ty = (Math.random() * n) | 0;
    const cx = tx * cell + (Math.random() < 0.5 ? 3 : cell - 3);
    const cy = ty * cell + (Math.random() < 0.5 ? 3 : cell - 3);
    const s = 5 + Math.random() * 8;
    const fx = cx < cell / 2 ? 1 : -1, fy = cy < cell / 2 ? 1 : -1;
    ctx.fillStyle = rgba(dark, 0.45);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + s * fx, cy);
    ctx.lineTo(cx, cy + s * fy);
    ctx.closePath();
    ctx.fill();
    rctx.fillStyle = gray(248);
    rctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + s * fx, cy);
    ctx.lineTo(cx, cy + s * fy);
    ctx.closePath();
    rctx.fill();
    bctx.fillStyle = gray(74); // 欠けは くぼむ
    bctx.beginPath();
    bctx.moveTo(cx, cy);
    bctx.lineTo(cx + s * fx, cy);
    bctx.lineTo(cx, cy + s * fy);
    bctx.closePath();
    bctx.fill();
  }
  noiseSpeckle(ctx, size, 2000,
    [hexStr(shade(base, 0.7)), hexStr(shade(base, 1.25)), hexStr(shade(moss, 0.8))],
    0.02, 0.07, 1, 2.4);
  noiseSpeckleGray(rctx, size, 1600, 212, 255, 0.03, 0.10, 1, 2.4);
  noiseSpeckleGray(bctx, size, 1600, 118, 150, 0.04, 0.12, 1, 2.2);
  return { color: cc, rough: rc, bump: bc };
}

// ---- 光る石の 模様 (emissiveMap 用) ----
// 黒い 地 = 光らない。白い 線 = 光る (material の emissive 色と emissiveIntensity が
// 掛かるので、ここは 白一択。色リテラルは 持たない)。
// 模様は "石に 刻まれた 纹" の 読み: 縦の zigzag の 線 + 短い 横の 刻み + 点。
export function glowRuneTexture(size = 256){
  const [c, ctx] = makePair(size);
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineCap = 'round';
  // 縦の zigzag の 纹 3 本
  for (let i = 0; i < 3; i++){
    const x0 = size * (0.25 + i * 0.25);
    ctx.lineWidth = 3 + Math.random() * 2;
    ctx.beginPath();
    let y = size * 0.12;
    let x = x0;
    ctx.moveTo(x, y);
    while (y < size * 0.88){
      y += size * (0.08 + Math.random() * 0.08);
      x = x0 + (Math.random() - 0.5) * size * 0.10;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
    // 横の 刻み
    ctx.lineWidth = 2;
    for (let k = 0; k < 4; k++){
      const yy = size * (0.2 + k * 0.18) + Math.random() * size * 0.04;
      const w = size * (0.05 + Math.random() * 0.06);
      ctx.beginPath();
      ctx.moveTo(x0 - w, yy);
      ctx.lineTo(x0 + w, yy);
      ctx.stroke();
    }
  }
  // 光る 点 (纹の 交わり)
  for (let i = 0; i < 10; i++){
    const x = size * (0.2 + Math.random() * 0.6);
    const y = size * (0.15 + Math.random() * 0.7);
    const r = 1.5 + Math.random() * 2.5;
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return c;
}