// ruinstex.js — 遺跡マップ (maps/ruins.js) 専用の 模様 (G24 2 周目 / 回 86)。
// surfacetex.js の コンクリ (港の 打設面) と は 違う "石" の 模様を 作る:
//   stoneTexture  = 積んだ 石の 壁・柱 (継ぎ目・ひび・欠け・苔)
//   sandTexture   = 砂地 (風の さざなみ・吹きだまり・乾いた ひび・小石)
//   pavingTexture = 通り道の 石敷き ( slab の 目地・目地に 生える 苔)
//   glowRuneTexture = 光る石の 模様 (emissiveMap 用。黒 = 光らない、
//                     白い 線 = 光る。色は material の emissive が 掛ける)
// 色は 呼び出し側 (maps/ruins.js) が マップの パレット (砂岩 / 古い石 / 苔の緑) を
// 引数で 渡す。この file に 色リテラルは 持たない (black の emissiveMap の 地だけ)。
// 返り値は { color, rough } の 素の canvas (テクスチャ化は 呼び出し側の 決まり、
// surfacetex.js と 同じ)。
import { makePair, gray, noiseSpeckle, noiseSpeckleGray, makeCracks, crackPath,
         shade, hexStr, rgba } from './texkit.js';

// ---- 積んだ 石 (壁・柱・基壇) ----
// 読み方の 順序: 1) 段ごとの 石の 明暗 (打った 時期の 違う 石)
//               2) 継ぎ目 (暗い 線 + 上の 縁の ハイライト)
//               3) ひび (分岐する 細い 線)
//               4) 欠け (石の 角の かけら。暗い 面 + 内側の 明るい 面)
//               5) 苔 (根元と 継ぎ目に 集まる 緑の 斑点)
// roughness: 地 ~0.93 / 継ぎ目・苔・欠けは 粗い (埃が 溜まる)
export function stoneTexture(base, moss, size = 512){
  const [cc, ctx, rc, rctx] = makePair(size);
  ctx.fillStyle = hexStr(shade(base, 1, 1));
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = gray(238);
  rctx.fillRect(0, 0, size, size);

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
      // 継ぎ目の 下からの 苔の 筋 (水が 溜まる 継ぎ目から 苔が 始まる 読み)
      if (Math.random() < 0.5){
        const w = 6 + Math.random() * 18;
        const gx = x + 4 + Math.random() * (colW - w - 8);
        ctx.fillStyle = rgba(mossDark, 0.16 + Math.random() * 0.12);
        ctx.fillRect(gx, r * rowH + 2, w, 4 + Math.random() * 8);
        rctx.fillStyle = gray(250);
        rctx.fillRect(gx, r * rowH + 2, w, 4 + Math.random() * 8);
      }
    }
  }

  // 3) ひび (分岐する 細い 線。経路を 先に作って 両マップに 同じ形で)
  const cracks = makeCracks(size, 6, 55);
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
  }
  for (const pts of branches){
    crackPath(ctx, pts, rgba(dark, 0.30), 0.5 + Math.random() * 0.6);
    crackPath(rctx, pts, gray(250), 0.9);
  }

  // 4) 欠け (石の 角が かけた 面)。暗い 三角 + 内側の 明るい 面 (中の 石の 読み)。
  //    rough は 上げない (中の 面は 擦れて 滑らか) — 継ぎ目と 違う 読み。
  for (let i = 0; i < 9; i++){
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
  }

  // 5) 苔の 斑点 (根元 = キャンバスの 下側と 継ぎ目に 集まる)。
  //    斑点は 楕円の 集まり (一輪の 円だと "描いた 点" に見える)。
  for (let i = 0; i < 11; i++){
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
  }

  // 細かな 粒 (石の 地色と 苔の 明Variation のみ)
  noiseSpeckle(ctx, size, 2200,
    [hexStr(shade(base, 0.7)), hexStr(shade(base, 1.25)), hexStr(mossDark)],
    0.02, 0.07, 1, 2.4);
  noiseSpeckleGray(rctx, size, 1800, 210, 255, 0.03, 0.10, 1, 2.4);
  return { color: cc, rough: rc };
}

// ---- 砂地 ----
// 読み方の 順序: 1) 風の さざなみ (横に 引いた 波形の 明暗の 帯)
//               2) 吹きだまり (滑らかで 明るい 砂の 山。rough が 低い)
//               3) 乾いた ひび (細く 淡い)
//               4) 小石と 粒
export function sandTexture(base, size = 512){
  const [cc, ctx, rc, rctx] = makePair(size);
  ctx.fillStyle = hexStr(shade(base, 1, 1));
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = gray(242);
  rctx.fillRect(0, 0, size, size);

  const light = shade(base, 1.18, 0.85);
  const dark  = shade(base, 0.82, 1.0);
  const deep  = shade(base, 0.6, 0.95);

  // 1) 風の さざなみ。横の 波形の 線 (明 + 影の 2 本)。
  for (let i = 0; i < 26; i++){
    const y0 = Math.random() * size;
    const amp = 4 + Math.random() * 10;
    const wl = 60 + Math.random() * 90;
    const phase = Math.random() * Math.PI * 2;
    for (const [dy, col, a] of [[0, light, 0.10], [3, dark, 0.10]]){
      ctx.strokeStyle = rgba(col, a);
      ctx.lineWidth = 1.5 + Math.random() * 1.5;
      ctx.beginPath();
      for (let x = 0; x <= size; x += 8){
        const y = y0 + dy + Math.sin(x / wl * Math.PI * 2 + phase) * amp;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }

  // 2) 吹きだまり (滑らかで 明るい 斑)。rough は 下げる (砂は 磨かれて 滑らか)。
  for (let i = 0; i < 9; i++){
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
  }

  // 3) 乾いた ひび (細く 淡い。砂の surface が 割れた 読み)
  const cracks = makeCracks(size, 5, 80);
  for (const pts of cracks){
    crackPath(ctx, pts, rgba(deep, 0.16), 0.7);
    crackPath(rctx, pts, gray(248), 1.0);
  }

  // 4) 小石 (暗い 粒と 明るい 粒の 両方)
  for (let i = 0; i < 140; i++){
    const x = Math.random() * size, y = Math.random() * size;
    const s = 1 + Math.random() * 1.8;
    ctx.fillStyle = rgba(Math.random() < 0.6 ? deep : light, 0.25 + Math.random() * 0.25);
    ctx.fillRect(x, y, s, s);
    rctx.fillStyle = gray(250);
    rctx.fillRect(x, y, s, s);
  }

  // 細かな 粒
  noiseSpeckle(ctx, size, 2600,
    [hexStr(deep), hexStr(light), hexStr(shade(base, 1.05, 0.9))],
    0.02, 0.07, 1, 2.4);
  noiseSpeckleGray(rctx, size, 2200, 216, 255, 0.03, 0.10, 1, 2.4);
  return { color: cc, rough: rc };
}

// ---- 通り道の 石敷き ----
// slab の 格子 (3x3)。目地に 苔が 入る (断続の 緑の 線)。
// slab ごとに 明暗が 違う (違う 石を 敷いた 読み)。
export function pavingTexture(base, moss, size = 512){
  const [cc, ctx, rc, rctx] = makePair(size);
  ctx.fillStyle = hexStr(shade(base, 1.05, 0.95));
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = gray(240);
  rctx.fillRect(0, 0, size, size);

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
          p += seg + 4 + Math.random() * 18;
        }
      }
    }
  }
  // slab を 横切る ひび (1 枚の 石に 入る 長さ)
  const cracks = makeCracks(size, 4, 60);
  for (const pts of cracks){
    crackPath(ctx, pts, rgba(dark, 0.32), 0.7);
    crackPath(rctx, pts, gray(250), 1.0);
  }
  // slab の 角の 欠け
  for (let i = 0; i < 6; i++){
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
  }
  noiseSpeckle(ctx, size, 2000,
    [hexStr(shade(base, 0.7)), hexStr(shade(base, 1.25)), hexStr(shade(moss, 0.8))],
    0.02, 0.07, 1, 2.4);
  noiseSpeckleGray(rctx, size, 1600, 212, 255, 0.03, 0.10, 1, 2.4);
  return { color: cc, rough: rc };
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