// sitex.js — 建築現場マップ (maps/site.js) 専用の 模様 (G24 の 4 マップ目)。
// surfacetex.js (港の コンクリ・金属・床) / ruinstex.js (遺跡の 石) /
// parktex.js (公園の 芝・石畳・樹皮) とは 違う "現場の 面" の 模様を 作る:
//   rustTexture     = 鉄の さび (継ぎ目・ボルト・さびの 斑と 垂れ)
//   plywoodTexture  = 合板の 木目 (縦の 筋・節・ネジ穴・縁の 層)
//   stripeTexture   = 黄と紺の 縞 (安全の 印。仮囲い・バリケード)
//   concreteTexture = コンクリの 打ちっぱなし (型板の 継ぎ目・あけっこの 穴・染み)
//   dirtTexture     = 現場の 土 (砂利の 斑・車線・小石)
// 色は 呼び出し側 (maps/site.js) が マップの パレット (鉄骨の灰 ほか) を
// 引数で 渡す。この file に 色リテラルは 持たない (ruinstex / parktex と 同じ 決まり)。
// 返り値は { color, rough } の 素の canvas (テクスチャ化は 呼び出し側の 決まり)。
import { makePair, gray, noiseSpeckle, noiseSpeckleGray, shade, hexStr, rgba } from './texkit.js';

// ---- 鉄の さび ----
// 読み方の 順序: 1) 鉄の 地 (青みのある 灰。明暗の 斑)
//               2) 板の 継ぎ目 (縦横の 暗い 線 + ボルトの 点)
//               3) さびの 斑 (彩度の 低い 暗い 色。縁が ぼろぼろ)
//               4) さびの 垂れ (斑から 下へ 流れる 筋)
// roughness: 塗膜の 地 ~0.36 (gray 92) / さび ~0.63 (gray 160) / 継ぎ目 ~0.51
export function rustTexture(base, size = 512){
  const [cc, ctx, rc, rctx] = makePair(size);
  ctx.fillStyle = hexStr(shade(base, 1, 1));
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = gray(92);
  rctx.fillRect(0, 0, size, size);

  // 1) 地の 斑 (大きな 円。端を 超えても Repeat で 続くように 8 方面に 描く)
  for (let i = 0; i < 18; i++){
    const x = Math.random() * size, y = Math.random() * size;
    const r = 25 + Math.random() * 70;
    ctx.globalAlpha = 0.08 + Math.random() * 0.08;
    ctx.fillStyle = hexStr(shade(base, Math.random() < 0.5 ? 0.8 : 1.2, 0.95));
    for (const [ox, oy] of [[0,0],[size,0],[-size,0],[0,size],[0,-size],[size,size],[-size,-size],[size,-size],[-size,size]]){
      ctx.beginPath();
      ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // 2) 板の 継ぎ目 (縦 2 本 + 横 2 本) と ボルト。
  const seams = [size * 0.25, size * 0.75];
  ctx.lineWidth = 2;
  for (const s of seams){
    for (const [x1, y1, x2, y2] of [[s, 0, s, size], [0, s, size, s]]){
      ctx.strokeStyle = hexStr(shade(base, 0.55, 0.9));
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.strokeStyle = hexStr(shade(base, 1.3, 0.8));
      ctx.beginPath(); ctx.moveTo(x1 + 2, y1 + 2); ctx.lineTo(x2 + 2, y2 + 2); ctx.stroke();
      rctx.strokeStyle = gray(130);
      rctx.beginPath(); rctx.moveTo(x1, y1); rctx.lineTo(x2, y2); rctx.stroke();
    }
  }
  // ボルト (継ぎ目の 沿に 並ぶ 点。滑らか = rough が 低い)
  for (const s of seams){
    for (let i = 0; i < 8; i++){
      const t = (i + 0.5) * size / 8;
      for (const [bx, by] of [[s - 6, t], [s + 6, t], [t, s - 6], [t, s + 6]]){
        ctx.fillStyle = hexStr(shade(base, 0.7, 0.9));
        ctx.beginPath(); ctx.arc(bx, by, 2.4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = hexStr(shade(base, 1.25, 0.8));
        ctx.beginPath(); ctx.arc(bx - 0.7, by - 0.7, 1.2, 0, Math.PI * 2); ctx.fill();
        rctx.fillStyle = gray(56); // ボルトは 滑らか (塗膜が 乗る)
        rctx.beginPath(); rctx.arc(bx, by, 2.4, 0, Math.PI * 2); rctx.fill();
      }
    }
  }

  // 3) さびの 斑 (特徴を 先に 作り、色と rough の 両方に 同じ 形で 描く)
  const rust = [];
  for (let i = 0; i < 14; i++){
    rust.push({
      x: Math.random() * size, y: Math.random() * size,
      r: 8 + Math.random() * 26,
      l: 0.5 + Math.random() * 0.25, // 明度 (さびは 地より 暗い)
    });
  }
  for (const p of rust){
    const col = hexStr(shade(base, p.l, 0.55)); // 彩度を 落とす (さびは 地色に 近い)
    // ぼろぼろの 縁 (半径の 違う 円を 重ねる)
    for (let k = 0; k < 4; k++){
      const rr = p.r * (0.55 + Math.random() * 0.5);
      const ox = (Math.random() - 0.5) * p.r * 0.7;
      const oy = (Math.random() - 0.5) * p.r * 0.7;
      ctx.globalAlpha = 0.30 + Math.random() * 0.25;
      ctx.fillStyle = col;
      for (const [dx, dy] of [[0,0],[size,0],[-size,0],[0,size],[0,-size]]){
        ctx.beginPath();
        ctx.ellipse(p.x + ox + dx, p.y + oy + dy, rr, rr * (0.6 + Math.random() * 0.5), Math.random() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
      rctx.globalAlpha = 0.55;
      rctx.fillStyle = gray(160); // さびは 粗い
      for (const [dx, dy] of [[0,0],[size,0],[-size,0],[0,size],[0,-size]]){
        rctx.beginPath();
        rctx.ellipse(p.x + ox + dx, p.y + oy + dy, rr, rr * 0.8, 0, 0, Math.PI * 2);
        rctx.fill();
      }
    }
    // 4) さびの 垂れ (斑から 下へ)
    const dripH = p.r * (1.2 + Math.random() * 2.2);
    const g = ctx.createLinearGradient(0, p.y, 0, p.y + dripH);
    g.addColorStop(0, rgba(shade(base, p.l * 0.9, 0.5), 0.4));
    g.addColorStop(1, rgba(shade(base, p.l * 0.9, 0.5), 0));
    ctx.fillStyle = g;
    ctx.fillRect(p.x - p.r * 0.25, p.y, p.r * 0.5, dripH);
  }
  ctx.globalAlpha = 1;
  rctx.globalAlpha = 1;

  // 粒 (擦り傷と 粒).
  noiseSpeckle(ctx, size, 260, [hexStr(shade(base, 0.6, 0.8)), hexStr(shade(base, 1.35, 0.7))], 0.12, 0.3, 1, 2);
  noiseSpeckleGray(rctx, size, 260, 100, 200, 0.12, 0.3, 1, 2);
  return { color: cc, rough: rc };
}

// ---- 合板の 木目 ----
// 読み方の 順序: 1) 合板の 地 (縦の 筋。幅と 明暗が ばらばら)
//               2) 節 (渦の 小さい 楕円)
//               3) ネジ穴 (四つの 隅の 点)
//               4) 縁の 層 (一枚を 側から 見せると 層が 見えるので 端に 細い 帯)
// roughness: 地 ~0.78 (gray 200) / 節 ~0.85
export function plywoodTexture(base, size = 512){
  const [cc, ctx, rc, rctx] = makePair(size);
  ctx.fillStyle = hexStr(shade(base, 1, 1));
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = gray(200);
  rctx.fillRect(0, 0, size, size);

  // 1) 縦の 筋 (x 方向に 並ぶ 帯)。
  let x = 0;
  while (x < size){
    const w = 10 + Math.random() * 30;
    const l = 0.82 + Math.random() * 0.4;
    ctx.globalAlpha = 0.35 + Math.random() * 0.3;
    ctx.fillStyle = hexStr(shade(base, l, 0.95));
    ctx.fillRect(x, 0, w, size);
    // 筋の 縁 (細い 暗い 線 = 木目の 境い)
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = hexStr(shade(base, 0.6, 0.9));
    ctx.fillRect(x, 0, 1.5, size);
    x += w;
  }
  ctx.globalAlpha = 1;

  // 木目の 細かい 筋 (横に 走らない — 縦の 板の 筋を 細く 重ねる)。
  for (let i = 0; i < 900; i++){
    const gx = Math.random() * size, gy = Math.random() * size;
    const h = 8 + Math.random() * 26;
    ctx.globalAlpha = 0.08 + Math.random() * 0.10;
    ctx.fillStyle = Math.random() < 0.5 ? hexStr(shade(base, 0.7, 0.9)) : hexStr(shade(base, 1.25, 0.85));
    ctx.fillRect(gx, gy, 1, h);
  }
  ctx.globalAlpha = 1;

  // 2) 節 (渦。中心が 暗い 小さい 楕円 3〜5 個)。
  for (let i = 0; i < 4; i++){
    const kx = 30 + Math.random() * (size - 60), ky = 30 + Math.random() * (size - 60);
    const kr = 5 + Math.random() * 7;
    for (let k = 3; k >= 1; k--){
      ctx.globalAlpha = 0.30;
      ctx.fillStyle = hexStr(shade(base, 0.55 + k * 0.12, 0.9));
      ctx.beginPath();
      ctx.ellipse(kx, ky, kr * k * 0.5, kr * k * 0.35, Math.random() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    rctx.globalAlpha = 0.4;
    rctx.fillStyle = gray(216); // 節は やや 粗い
    rctx.beginPath();
    rctx.ellipse(kx, ky, kr * 1.2, kr * 0.9, 0, 0, Math.PI * 2);
    rctx.fill();
  }
  ctx.globalAlpha = 1;
  rctx.globalAlpha = 1;

  // 3) ネジ穴 (四つの 隅 + 中央の 点)。
  for (const [nx, ny] of [[24, 24], [size - 24, 24], [24, size - 24], [size - 24, size - 24], [size / 2, size / 2]]){
    ctx.fillStyle = hexStr(shade(base, 0.45, 0.9));
    ctx.beginPath(); ctx.arc(nx, ny, 2.6, 0, Math.PI * 2); ctx.fill();
    rctx.fillStyle = gray(240);
    rctx.beginPath(); rctx.arc(nx, ny, 2.6, 0, Math.PI * 2); rctx.fill();
  }

  // 4) 縁の 層 (上下の 端に 細い 暗い 帯 = 合板の 側面の 読み)。
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = hexStr(shade(base, 0.65, 0.9));
  ctx.fillRect(0, 0, size, 5);
  ctx.fillRect(0, size - 5, size, 5);
  ctx.globalAlpha = 1;

  // 粒 (汚れと 傷)。
  noiseSpeckle(ctx, size, 200, [hexStr(shade(base, 0.55, 0.8)), hexStr(shade(base, 1.3, 0.7))], 0.10, 0.25, 1, 2);
  noiseSpeckleGray(rctx, size, 200, 180, 235, 0.10, 0.25, 1, 2);
  return { color: cc, rough: rc };
}

// ---- 黄と紺の 縞 (安全の 印) ----
// 読み方の 順序: 1) 地 (黄)
//               2) 斜めの 紺の 帯 (45°。幅と 間隔は 均一 — 印の 読み)
//               3) 摩耗と 汚れ (縞が 擦れて 薄く、土が かかる)
// roughness: 地 ~0.6 (gray 150。塗膜の 読み) / 摩耗所 ~0.75
export function stripeTexture(yellow, navy, size = 512){
  const [cc, ctx, rc, rctx] = makePair(size);
  ctx.fillStyle = hexStr(shade(yellow, 1, 1));
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = gray(150);
  rctx.fillRect(0, 0, size, size);

  // 2) 斜めの 紺の 帯 (45°。端またぎ対策で 両方向に 描く)。
  const bandW = size / 7;
  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.rotate(Math.PI / 4);
  ctx.translate(-size, -size);
  for (let i = 0; i < 12; i++){
    const bx = i * bandW * 2;
    ctx.fillStyle = hexStr(shade(navy, 1, 1));
    ctx.fillRect(bx, 0, bandW, size * 2.9);
    // 帯の 縁 (かすかな 擦れ)
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = hexStr(shade(navy, 1.4, 0.8));
    ctx.fillRect(bx, 0, 2, size * 2.9);
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  // 3) 摩耗と 汚れ (縞の 上を 横切りに 擦れ、土の 粒)。
  for (let i = 0; i < 12; i++){
    const y = Math.random() * size;
    ctx.globalAlpha = 0.10 + Math.random() * 0.10;
    ctx.fillStyle = hexStr(shade(yellow, 0.75, 0.6)); // 擦れて 土が かかる
    ctx.fillRect(0, y, size, 4 + Math.random() * 10);
    rctx.globalAlpha = 0.4;
    rctx.fillStyle = gray(190); // 摩耗は 粗い
    rctx.fillRect(0, y, size, 4 + Math.random() * 10);
  }
  ctx.globalAlpha = 1;
  rctx.globalAlpha = 1;
  noiseSpeckle(ctx, size, 240, [hexStr(shade(navy, 0.7, 0.8)), hexStr(shade(yellow, 0.6, 0.7))], 0.10, 0.28, 1, 2);
  noiseSpeckleGray(rctx, size, 240, 140, 210, 0.10, 0.28, 1, 2);
  return { color: cc, rough: rc };
}

// ---- コンクリの 打ちっぱなし ----
// 読み方の 順序: 1) コンクリの 地 (明暗の 斑)
//               2) 型板の 継ぎ目 (大きな パネルの 境い = 縦横の 線)
//               3) あけっこの 穴 (継ぎ目の 交わりに 近い 丸い 凹み)
//               4) 染みと 打ち込みの 筋 (上から 下に 流れる しみ)
// roughness: 地 ~0.92 (gray 235) / あけっこは 詰められて 滑らか ~0.7 / 継ぎ目 ~1.0
export function concreteTexture(base, size = 512){
  const [cc, ctx, rc, rctx] = makePair(size);
  ctx.fillStyle = hexStr(shade(base, 1, 1));
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = gray(235);
  rctx.fillRect(0, 0, size, size);

  // 1) 地の 斑。
  for (let i = 0; i < 20; i++){
    const x = Math.random() * size, y = Math.random() * size;
    const r = 30 + Math.random() * 80;
    ctx.globalAlpha = 0.07 + Math.random() * 0.08;
    ctx.fillStyle = hexStr(shade(base, Math.random() < 0.5 ? 0.85 : 1.15, 0.95));
    for (const [ox, oy] of [[0,0],[size,0],[-size,0],[0,size],[0,-size],[size,size],[-size,-size],[size,-size],[-size,size]]){
      ctx.beginPath();
      ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // 2) 型板の 継ぎ目 (2×2 の パネル。縦横の 暗い 線 + 明るい 縁)。
  const seams = [size / 2];
  ctx.lineWidth = 2.5;
  for (const s of seams){
    for (const [x1, y1, x2, y2] of [[s, 0, s, size], [0, s, size, s]]){
      ctx.strokeStyle = hexStr(shade(base, 0.6, 0.9));
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.strokeStyle = hexStr(shade(base, 1.25, 0.8));
      ctx.beginPath(); ctx.moveTo(x1 + 2.5, y1 + 2.5); ctx.lineTo(x2 + 2.5, y2 + 2.5); ctx.stroke();
      rctx.strokeStyle = gray(250); // 継ぎ目は 粗い
      rctx.beginPath(); rctx.moveTo(x1, y1); rctx.lineTo(x2, y2); rctx.stroke();
    }
  }

  // 3) あけっこの 穴 (パネルごとに 4 つ。丸い 凹み = 暗い 縁 + 明るい 中心)。
  for (const px of [size * 0.25, size * 0.75]){
    for (const py of [size * 0.25, size * 0.75]){
      ctx.fillStyle = hexStr(shade(base, 0.55, 0.9));
      ctx.beginPath(); ctx.arc(px, py, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = hexStr(shade(base, 0.8, 0.9));
      ctx.beginPath(); ctx.arc(px - 1, py - 1, 4, 0, Math.PI * 2); ctx.fill();
      rctx.fillStyle = gray(180); // あけっこは 詰められて 滑らか
      rctx.beginPath(); rctx.arc(px, py, 6, 0, Math.PI * 2); rctx.fill();
    }
  }

  // 4) 染みと 打ち込みの 筋 (上から 下へ)。
  for (let i = 0; i < 10; i++){
    const x = Math.random() * size;
    const w = 6 + Math.random() * 18;
    const h = size * (0.3 + Math.random() * 0.6);
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, rgba(shade(base, 0.7, 0.85), 0.25));
    g.addColorStop(1, rgba(shade(base, 0.7, 0.85), 0));
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, w, h);
    rctx.globalAlpha = 0.3;
    rctx.fillStyle = gray(245);
    rctx.fillRect(x, 0, w, h * 0.6);
    rctx.globalAlpha = 1;
  }

  // 粒 (砂と 小石)。
  noiseSpeckle(ctx, size, 300, [hexStr(shade(base, 0.55, 0.8)), hexStr(shade(base, 1.3, 0.6))], 0.12, 0.3, 1, 2);
  noiseSpeckleGray(rctx, size, 300, 210, 250, 0.12, 0.3, 1, 2);
  return { color: cc, rough: rc };
}

// ---- 現場の 土 (砂利) ----
// 読み方の 順序: 1) 土の 地 (明暗の 大きな 斑)
//               2) 砂利の 粒 (大小の 点。明暗 2 種)
//               3) 車線の 帯 (通られた 所が 締まって 滑らか)
//               4) 掘り跡の 筋 (浅い 弧の 線)
// roughness: 地 ~0.96 (gray 245) / 車線 ~0.8 (締まって 滑らか)
export function dirtTexture(base, size = 512){
  const [cc, ctx, rc, rctx] = makePair(size);
  ctx.fillStyle = hexStr(shade(base, 1, 1));
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = gray(245);
  rctx.fillRect(0, 0, size, size);

  // 1) 大きな 斑。
  for (let i = 0; i < 24; i++){
    const x = Math.random() * size, y = Math.random() * size;
    const r = 25 + Math.random() * 85;
    ctx.globalAlpha = 0.09 + Math.random() * 0.09;
    ctx.fillStyle = hexStr(shade(base, Math.random() < 0.5 ? 0.78 : 1.2, 0.95));
    for (const [ox, oy] of [[0,0],[size,0],[-size,0],[0,size],[0,-size],[size,size],[-size,-size],[size,-size],[-size,size]]){
      ctx.beginPath();
      ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // 2) 砂利の 粒 (大小。明るい 粒と 暗い 粒)。
  for (let i = 0; i < 1400; i++){
    const x = Math.random() * size, y = Math.random() * size;
    const s = 1 + Math.random() * 2.6;
    ctx.globalAlpha = 0.20 + Math.random() * 0.25;
    ctx.fillStyle = Math.random() < 0.5 ? hexStr(shade(base, 0.6, 0.8)) : hexStr(shade(base, 1.35, 0.7));
    ctx.fillRect(x, y, s, s * (0.6 + Math.random() * 0.8));
  }
  ctx.globalAlpha = 1;

  // 3) 車線の 帯 (縦に 2 本。締まって 滑らか — 夕日に 細く 光る)。
  for (const cx of [size * 0.3, size * 0.7]){
    const w = size * 0.12;
    ctx.globalAlpha = 0.12;
    ctx.fillStyle = hexStr(shade(base, 0.72, 0.9));
    ctx.fillRect(cx - w / 2, 0, w, size);
    rctx.globalAlpha = 0.5;
    rctx.fillStyle = gray(204); // 車線は 粗さが 下がる
    ctx.fillRect(cx - w / 2, 0, w, size);
  }
  ctx.globalAlpha = 1;
  rctx.globalAlpha = 1;

  // 4) 掘り跡の 筋 (浅い 弧)。
  for (let i = 0; i < 14; i++){
    const x = Math.random() * size, y = Math.random() * size;
    const r = 14 + Math.random() * 30;
    ctx.globalAlpha = 0.12 + Math.random() * 0.10;
    ctx.strokeStyle = hexStr(shade(base, 0.62, 0.9));
    ctx.lineWidth = 1.5 + Math.random() * 2;
    ctx.beginPath();
    ctx.arc(x, y, r, Math.random() * Math.PI, Math.random() * Math.PI + 1.2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // 粒 (小石の 光る 粒と 埃)。
  noiseSpeckle(ctx, size, 260, [hexStr(shade(base, 0.5, 0.8)), hexStr(shade(base, 1.4, 0.6))], 0.15, 0.3, 1, 2);
  noiseSpeckleGray(rctx, size, 260, 220, 252, 0.15, 0.3, 1, 2);
  return { color: cc, rough: rc };
}