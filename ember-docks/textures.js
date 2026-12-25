// textures.js — canvas で模様を作る (外部画像なし)
import * as THREE from 'three';

export const PALETTE = {
  navy:     0x1B2430,
  bluegrey: 0x3E5C76,
  sand:     0xC9C2B0,
  orange:   0xF2A541,
  redorange:0xE4572E,
};

function hex(n){ return '#' + n.toString(16).padStart(6, '0'); }

// ---- パレットの明暗・彩度変化 (ART: 「5 色の明るさを変えた色はよい」) ----
// 色相は変えない。明度 (lMult) と彩度 (sMult) だけ動かす。
// sRGB の HSL で計算するので、lMult は "見かけの明さ" の倍率になる。
const _hslTmp = { h: 0, s: 0, l: 0 };
export function tone(name, lMult = 1, sMult = 1){
  const c = new THREE.Color(PALETTE[name]);
  c.getHSL(_hslTmp, THREE.SRGBColorSpace);
  return new THREE.Color().setHSL(
    _hslTmp.h,
    Math.min(1, Math.max(0, _hslTmp.s * sMult)),
    Math.min(1, Math.max(0, _hslTmp.l * lMult)),
    THREE.SRGBColorSpace);
}
// tone() の '#rrggbb' 文字列版 (canvas / CSS 用)
export function toneHex(name, lMult = 1, sMult = 1){
  return '#' + tone(name, lMult, sMult).getHexString(THREE.SRGBColorSpace);
}
// 光る物 (emissive / additiv) 用の色。linear の成分を直接掛けるので、
// 輝度 (0.2126R+0.7152G+0.0722B) が threshold を超えるまで明るくできる。
// tone() は sRGB の明度だけ動かすため、輝度の低い赤橙では bloom の閾値に届かない。
//   橙の linear 輝度 ~0.462 / 赤橙 ~0.235 (bloom threshold 0.82)
export function glowColor(name, mult = 1){
  return new THREE.Color(PALETTE[name]).multiplyScalar(mult);
}

function makeCanvas(size){
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d')];
}

function noiseSpeckle(ctx, size, count, colors, minA, maxA, minS, maxS){
  for (let i = 0; i < count; i++){
    ctx.fillStyle = colors[(Math.random() * colors.length) | 0];
    ctx.globalAlpha = minA + Math.random() * (maxA - minA);
    const s = minS + Math.random() * (maxS - minS);
    ctx.fillRect(Math.random() * size, Math.random() * size, s, s);
  }
  ctx.globalAlpha = 1;
}

// ---- roughness map (グレースケール) の補助 ----
// roughnessMap は G チャンネルを読むのでグレースケールでよい。
// 重要: roughnessMap は sRGB にしない (NoColorSpace のまま)。
// sRGB として読むとグレースケールが補正されて roughness の値が狂う。
function gray(v){
  const g = Math.max(0, Math.min(255, Math.round(v)));
  return `rgb(${g},${g},${g})`;
}

// 色用と roughness 用の 2 枚を同時に作る (特徴を揃えて描くため)
function makePair(size){
  const [cc, cctx] = makeCanvas(size);
  const [rc, rctx] = makeCanvas(size);
  return [cc, cctx, rc, rctx];
}

// ひびの経路を先に作って両マップに同じ形で描く (色: 暗い線 / rough: 明るい線=粗い)
function makeCracks(size, n, step){
  const out = [];
  for (let i = 0; i < n; i++){
    const pts = [[Math.random()*size, Math.random()*size]];
    for (let s = 0; s < 6; s++){
      const [x, y] = pts[pts.length - 1];
      pts.push([x + (Math.random()-0.5)*step, y + (Math.random()-0.5)*step]);
    }
    out.push(pts);
  }
  return out;
}
function crackPath(ctx, pts, style, width){
  ctx.strokeStyle = style;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.stroke();
}

function noiseSpeckleGray(ctx, size, count, lo, hi, minA, maxA, minS, maxS){
  for (let i = 0; i < count; i++){
    ctx.fillStyle = gray(lo + Math.random() * (hi - lo));
    ctx.globalAlpha = minA + Math.random() * (maxA - minA);
    const s = minS + Math.random() * (maxS - minS);
    ctx.fillRect(Math.random() * size, Math.random() * size, s, s);
  }
  ctx.globalAlpha = 1;
}

function finish(canvas, repeatX = 1, repeatY = 1){
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// コンクリの壁 — しみ・ひび・汚れ (砂色ベース) + roughness map
// 返り値: { color, rough } の 2 canvas。染み・ひび・汚れは両マップの同じ位置に描く。
export function concreteTexture(base = PALETTE.sand, size = 512){
  const [cc, ctx, rc, rctx] = makePair(size);
  ctx.fillStyle = hex(base);
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = gray(236); // 地: roughness ~0.93
  rctx.fillRect(0, 0, size, size);
  // 大きな染み (湿った所は色は暗く・roughness は滑らか)
  for (let i = 0; i < 14; i++){
    const x = Math.random()*size, y = Math.random()*size;
    const r = 40 + Math.random()*120;
    let g = ctx.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(0, 'rgba(62,92,118,0.10)');
    g.addColorStop(1, 'rgba(62,92,118,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    g = rctx.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(0, gray(204));
    g.addColorStop(1, gray(236));
    rctx.fillStyle = g;
    rctx.fillRect(0, 0, size, size);
  }
  // 型枠のtie穴 (回 47 / I05 2 周目): 打設後の型枠を外した後の丸いくぼみ。
  // 3x3 の格子。中心が暗い (くぼみ)・縁が粗い (型枠を取った面の読み)。
  // 染み・ひびと同じ "特徴を先に作って両マップに同じ形で描く" 形。
  const tieN = 3;
  for (let iy = 0; iy < tieN; iy++){
    for (let ix = 0; ix < tieN; ix++){
      const x = (ix + 0.5) * size / tieN, y = (iy + 0.5) * size / tieN;
      let g = ctx.createRadialGradient(x, y, 0.5, x, y, 7);
      g.addColorStop(0, 'rgba(27,36,48,0.5)');
      g.addColorStop(0.6, 'rgba(27,36,48,0.22)');
      g.addColorStop(1, 'rgba(27,36,48,0)');
      ctx.fillStyle = g; ctx.fillRect(x - 8, y - 8, 16, 16);
      g = rctx.createRadialGradient(x, y, 0.5, x, y, 7);
      g.addColorStop(0, gray(255));
      g.addColorStop(1, gray(236));
      rctx.fillStyle = g; rctx.fillRect(x - 8, y - 8, 16, 16);
    }
  }
  // 垂れの染み (回 47): 上端から雨流しで下来的な縦の筋。色は暗く・roughness も上がる。
  // 外壁は repeat.y=1 なのでキャンバスの上端 = 壁の上端 → "上から垂れる" がそのまま読める。
  for (let i = 0; i < 10; i++){
    const x = Math.random()*size, w = 3 + Math.random()*10;
    const len = size * (0.3 + Math.random()*0.7);
    let g = ctx.createLinearGradient(0, 0, 0, len);
    g.addColorStop(0, 'rgba(27,36,48,0.16)');
    g.addColorStop(0.7, 'rgba(27,36,48,0.07)');
    g.addColorStop(1, 'rgba(27,36,48,0)');
    ctx.fillStyle = g; ctx.fillRect(x - w/2, 0, w, len);
    g = rctx.createLinearGradient(0, 0, 0, len);
    g.addColorStop(0, gray(248));
    g.addColorStop(1, gray(236));
    rctx.fillStyle = g; rctx.fillRect(x - w/2, 0, w, len);
  }
  // 補修痕 (回 47): 違うコンクリで継いだ矩形。明暗どちらもある (打設の時期が違う読み)。
  for (let i = 0; i < 3; i++){
    const w = 60 + Math.random()*120, h = 40 + Math.random()*80;
    const x = Math.random()*(size - w), y = Math.random()*(size - h);
    const lighter = Math.random() < 0.5;
    ctx.fillStyle = lighter ? 'rgba(201,194,176,0.10)' : 'rgba(62,92,118,0.10)';
    ctx.fillRect(x, y, w, h);
    rctx.fillStyle = gray(lighter ? 228 : 244);
    rctx.fillRect(x, y, w, h);
  }
  // 打ち継ぎの線 (回 47): 1 回ごとに打った床/壁の継ぎ目。横の薄い線 2 本。
  for (const yy of [size*0.33, size*0.66]){
    ctx.strokeStyle = 'rgba(27,36,48,0.12)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(size, yy); ctx.stroke();
    rctx.strokeStyle = gray(246);
    rctx.lineWidth = 1.5;
    rctx.beginPath(); rctx.moveTo(0, yy); rctx.lineTo(size, yy); rctx.stroke();
  }
  // 細かな粒
  // 粒は 5 色のうち紺・青灰・砂色の明Variation のみ (白は使わない)
  noiseSpeckle(ctx, size, 2600, ['#1B2430', '#3E5C76', toneHex('sand', 1.15, 0.9)], 0.02, 0.07, 1, 2.4);
  noiseSpeckleGray(rctx, size, 2200, 208, 255, 0.03, 0.10, 1, 2.4);
  // ひび (同じ経路を両マップに)
  const cracks = makeCracks(size, 7, 70);
  for (const pts of cracks){
    crackPath(ctx, pts, 'rgba(27,36,48,0.35)', 0.6 + Math.random());
    crackPath(rctx, pts, gray(252), 1.2); // ひびは粗い
  }
  // 下端の汚れ (roughness も上がる)
  let grad = ctx.createLinearGradient(0, size*0.7, 0, size);
  grad.addColorStop(0, 'rgba(27,36,48,0)');
  grad.addColorStop(1, 'rgba(27,36,48,0.22)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  grad = rctx.createLinearGradient(0, size*0.7, 0, size);
  grad.addColorStop(0, gray(236));
  grad.addColorStop(1, gray(255));
  rctx.fillStyle = grad;
  rctx.fillRect(0, 0, size, size);
  return { color: cc, rough: rc };
}

// 金属のコンテナ — 縦の波形・板の継ぎ目・ボルト・さび (青灰ベース)
// + roughness map + metalness map (回 47 / I05 2 周目)。
// 返り値: { color, rough, metal }。塗膜は滑らか (rough 低)・金属度が高い、
// さびは粗い (rough 高)・金属度が低い (さびは金属ではない)。
// metalness map は "さびている所だけ金属でなくなる" を模様として書くもの:
// material.metalness 1.0 × map (塗膜 217/255 ≈ 0.85 = 従来値 / さび 64/255 ≈ 0.25)。
export function metalTexture(base = PALETTE.bluegrey, size = 512){
  const [cc, ctx, rc, rctx] = makePair(size);
  const [mc, mctx] = makeCanvas(size);
  ctx.fillStyle = hex(base);
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = gray(148); // 塗膜: roughness ~0.36 (material.roughness 0.62 と掛けて)
  rctx.fillRect(0, 0, size, size);
  mctx.fillStyle = gray(217); // 塗膜: metalness ~0.85 (material.metalness 1.0 と掛けて)
  mctx.fillRect(0, 0, size, size);
  // 縦の波形 (コンテナの側板)。縁が暗く中央が明るい帯
  const ribs = 8, rw = size / ribs;
  for (let i = 0; i < ribs; i++){
    const x0 = i * rw;
    const g = ctx.createLinearGradient(x0, 0, x0 + rw, 0);
    g.addColorStop(0, 'rgba(27,36,48,0.12)');
    g.addColorStop(0.5, 'rgba(201,194,176,0.08)');
    g.addColorStop(1, 'rgba(27,36,48,0.12)');
    ctx.fillStyle = g;
    ctx.fillRect(x0, 0, rw, size);
  }
  // 板の継ぎ目 (2x2 のパネル)
  ctx.strokeStyle = 'rgba(27,36,48,0.55)';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, size-4, size-4);
  ctx.beginPath();
  ctx.moveTo(size/2, 0); ctx.lineTo(size/2, size);
  ctx.moveTo(0, size/2); ctx.lineTo(size, size/2);
  ctx.stroke();
  // 継ぎ目のハイライト
  ctx.strokeStyle = 'rgba(201,194,176,0.15)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(size/2+2, 0); ctx.lineTo(size/2+2, size);
  ctx.moveTo(0, size/2+2); ctx.lineTo(size, size/2+2);
  ctx.stroke();
  // 継ぎ目は roughness も上がる (塗膜が剥がれた縁)
  rctx.strokeStyle = gray(210);
  rctx.lineWidth = 3;
  rctx.strokeRect(2, 2, size-4, size-4);
  rctx.beginPath();
  rctx.moveTo(size/2, 0); rctx.lineTo(size/2, size);
  rctx.moveTo(0, size/2); rctx.lineTo(size, size/2);
  rctx.stroke();
  // ボルト (金属の出し物: 塗膜より滑らか)
  const bolts = [[24,24],[size-24,24],[24,size-24],[size-24,size-24],
                 [size/2-24,24],[size/2+24,24],[24,size/2-24],[24,size/2+24]];
  for (const [bx, by] of bolts){
    ctx.fillStyle = 'rgba(27,36,48,0.7)';
    ctx.beginPath(); ctx.arc(bx, by, 5, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = 'rgba(201,194,176,0.35)';
    ctx.beginPath(); ctx.arc(bx-1.4, by-1.4, 2.2, 0, Math.PI*2); ctx.fill();
    rctx.fillStyle = gray(92);
    rctx.beginPath(); rctx.arc(bx, by, 5, 0, Math.PI*2); rctx.fill();
  }
  // コーナーキャスティング (回 47): コンテナの 4 隅の金具。暗い箱 + 吊り穴の丸。
  // 面ごとに UV 0..1 なので "面の 4 隅" に出る = どの面から見てもCorner金具の読みになる。
  const cs = size * 0.10;
  for (const [cx0, cy0] of [[0,0],[size-cs,0],[0,size-cs],[size-cs,size-cs]]){
    ctx.fillStyle = 'rgba(27,36,48,0.55)';
    ctx.fillRect(cx0, cy0, cs, cs);
    ctx.fillStyle = 'rgba(201,194,176,0.18)'; // 上縁のハイライト (金具の面)
    ctx.fillRect(cx0, cy0, cs, 2);
    ctx.fillStyle = 'rgba(27,36,48,0.8)';
    ctx.beginPath();
    ctx.arc(cx0 + cs/2, cy0 + cs/2, cs*0.22, 0, Math.PI*2);
    ctx.fill();
    rctx.fillStyle = gray(200); // 金具は塗膜より粗い (鋳物)
    rctx.fillRect(cx0, cy0, cs, cs);
    mctx.fillStyle = gray(225); // 金具は金属のまま (塗膜よりわずかに高い)
    mctx.fillRect(cx0, cy0, cs, cs);
  }
  // さび (橙茶の染み)。さびは粗い → roughness map では白附近、
  // かつ金属度が高い → metalness map では暗い (さびは金属ではない)。
  const rustSpots = [];
  for (let i = 0; i < 10; i++){
    const x = Math.random()*size, y = Math.random()*size, r = 8 + Math.random()*36;
    rustSpots.push([x, y, r]);
    let g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, 'rgba(160,84,40,0.30)');
    g.addColorStop(1, 'rgba(160,84,40,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x-r, y-r, r*2, r*2);
    g = rctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, gray(255));
    g.addColorStop(1, gray(148));
    rctx.fillStyle = g;
    rctx.fillRect(x-r, y-r, r*2, r*2);
    g = mctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, gray(64));
    g.addColorStop(1, gray(217));
    mctx.fillStyle = g;
    mctx.fillRect(x-r, y-r, r*2, r*2);
  }
  // さびの垂れ (回 47): さびの染みと継ぎ目の下から縦に流れる筋。
  // "染み" だけでなく "下へ垂れる" で老朽の読みになる。3 マップ全部に同じ形で。
  for (const [x, y, r] of rustSpots){
    if (Math.random() < 0.5) continue;
    const w = 2 + Math.random()*4, len = 20 + Math.random()*70;
    let g = ctx.createLinearGradient(0, y, 0, y + len);
    g.addColorStop(0, 'rgba(160,84,40,0.22)');
    g.addColorStop(1, 'rgba(160,84,40,0)');
    ctx.fillStyle = g; ctx.fillRect(x - w/2, y, w, len);
    g = rctx.createLinearGradient(0, y, 0, y + len);
    g.addColorStop(0, gray(250));
    g.addColorStop(1, gray(148));
    rctx.fillStyle = g; rctx.fillRect(x - w/2, y, w, len);
    g = mctx.createLinearGradient(0, y, 0, y + len);
    g.addColorStop(0, gray(80));
    g.addColorStop(1, gray(217));
    mctx.fillStyle = g; mctx.fillRect(x - w/2, y, w, len);
  }
  // 下端の風化 (回 47): 地面に近い所はさび・汚れが乗る帯。rough 高 / metal 低。
  let g = ctx.createLinearGradient(0, size*0.86, 0, size);
  g.addColorStop(0, 'rgba(160,84,40,0)');
  g.addColorStop(1, 'rgba(160,84,40,0.20)');
  ctx.fillStyle = g; ctx.fillRect(0, size*0.86, size, size*0.14);
  g = rctx.createLinearGradient(0, size*0.86, 0, size);
  g.addColorStop(0, gray(148));
  g.addColorStop(1, gray(250));
  rctx.fillStyle = g; rctx.fillRect(0, size*0.86, size, size*0.14);
  g = mctx.createLinearGradient(0, size*0.86, 0, size);
  g.addColorStop(0, gray(217));
  g.addColorStop(1, gray(90));
  mctx.fillStyle = g; mctx.fillRect(0, size*0.86, size, size*0.14);
  // 擦り傷 (回 47): 塗膜が剥げて地金が出た細い線。色は砂色の明Variation、
  // rough は中 (地金は粗い)、metal は塗膜より高い (地金は金属)。
  for (let i = 0; i < 6; i++){
    const x = Math.random()*size, y = Math.random()*size;
    const a = Math.random()*Math.PI, len = 20 + Math.random()*60;
    const x2 = x + Math.cos(a)*len, y2 = y + Math.sin(a)*len;
    ctx.strokeStyle = 'rgba(201,194,176,0.30)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x2, y2); ctx.stroke();
    rctx.strokeStyle = gray(170);
    rctx.lineWidth = 1;
    rctx.beginPath(); rctx.moveTo(x, y); rctx.lineTo(x2, y2); rctx.stroke();
    mctx.strokeStyle = gray(235);
    mctx.lineWidth = 1;
    mctx.beginPath(); mctx.moveTo(x, y); mctx.lineTo(x2, y2); mctx.stroke();
  }
  noiseSpeckle(ctx, size, 1500, ['#1B2430', '#C9C2B0'], 0.02, 0.06, 1, 2);
  noiseSpeckleGray(rctx, size, 1200, 120, 235, 0.03, 0.08, 1, 2);
  return { color: cc, rough: rc, metal: mc };
}

// 床 — タイルの目地・ひび・油染み (コンクリ) + roughness map
// 油染みは "濡れて滑らか" (roughness 低)、目地は粗い。
export function floorTexture(size = 512){
  const [cc, ctx, rc, rctx] = makePair(size);
  // 砂色の暗い版。彩度は砂色そのもの (sMult 0.95) に近づける —
  // 前の版 (0.45) は彩度が低すぎて夕日下で "灰色の地面" に見えた (I04 2 周目)
  ctx.fillStyle = toneHex('sand', 0.66, 0.95);
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = gray(240); // 地: roughness ~0.94
  rctx.fillRect(0, 0, size, size);
  noiseSpeckle(ctx, size, 3200, ['#1B2430', '#3E5C76', '#C9C2B0'], 0.03, 0.09, 1, 2.6);
  noiseSpeckleGray(rctx, size, 2600, 214, 255, 0.03, 0.10, 1, 2.6);
  // タイルの目地 (4x4)
  ctx.strokeStyle = 'rgba(27,36,48,0.4)';
  ctx.lineWidth = 2;
  rctx.strokeStyle = gray(255);
  for (let i = 0; i <= 4; i++){
    const p = i * size / 4;
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(size, p); ctx.stroke();
    rctx.beginPath(); rctx.moveTo(p, 0); rctx.lineTo(p, size); rctx.stroke();
    rctx.beginPath(); rctx.moveTo(0, p); rctx.lineTo(size, p); rctx.stroke();
  }
  // タイルごとの明暗 (回 47 / I05 2 周目): 打設時期の違うタイルの読み。
  // 4x4 の各マスを砂色の明Variation で薄く塗る (彩度は砂色のまま)。
  for (let ty = 0; ty < 4; ty++){
    for (let tx = 0; tx < 4; tx++){
      const l = 0.66 * (0.90 + Math.random() * 0.20);
      ctx.globalAlpha = 0.30;
      ctx.fillStyle = toneHex('sand', l, 0.95);
      ctx.fillRect(tx * size/4, ty * size/4, size/4, size/4);
    }
  }
  ctx.globalAlpha = 1;
  // 目地の交わりの汚れ (回 47): 4 点の十字路に小さな染み。rough も上がる。
  for (let ty = 0; ty <= 4; ty++){
    for (let tx = 0; tx <= 4; tx++){
      const x = tx * size/4, y = ty * size/4;
      const r = 6 + Math.random()*8;
      let g = ctx.createRadialGradient(x, y, 1, x, y, r);
      g.addColorStop(0, 'rgba(27,36,48,0.20)');
      g.addColorStop(1, 'rgba(27,36,48,0)');
      ctx.fillStyle = g; ctx.fillRect(x-r, y-r, r*2, r*2);
      g = rctx.createRadialGradient(x, y, 1, x, y, r);
      g.addColorStop(0, gray(252));
      g.addColorStop(1, gray(240));
      rctx.fillStyle = g; rctx.fillRect(x-r, y-r, r*2, r*2);
    }
  }
  // 摩れた白線 (回 47): 荷役の表示だった塗料が摩けて残った線。
  // 縦の 1 本を "途切れ途切れ" に描く (摩け具合)。塗膜は粗い (rough 高)。
  {
    const x0 = size * 0.22, w = size * 0.045;
    let y = 0;
    while (y < size){
      const seg = 30 + Math.random()*70;
      const gap = 8 + Math.random()*30;
      ctx.fillStyle = 'rgba(201,194,176,0.30)';
      ctx.fillRect(x0, y, w, Math.min(seg, size - y));
      rctx.fillStyle = gray(252);
      rctx.fillRect(x0, y, w, Math.min(seg, size - y));
      y += seg + gap;
    }
  }
  // ひびけ (同じ経路を両マップに)
  const cracks = makeCracks(size, 5, 60);
  for (const pts of cracks){
    crackPath(ctx, pts, 'rgba(27,36,48,0.3)', 0.8);
    crackPath(rctx, pts, gray(252), 1.0);
  }
  // 油染み (色: 暗い / rough: 滑らか=濡れたように見える)
  for (let i = 0; i < 6; i++){
    const x = Math.random()*size, y = Math.random()*size, r = 20 + Math.random()*60;
    let g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, 'rgba(27,36,48,0.28)');
    g.addColorStop(1, 'rgba(27,36,48,0)');
    ctx.fillStyle = g; ctx.fillRect(x-r, y-r, r*2, r*2);
    g = rctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, gray(115));
    g.addColorStop(1, gray(240));
    rctx.fillStyle = g; rctx.fillRect(x-r, y-r, r*2, r*2);
  }
  return { color: cc, rough: rc };
}

// 道路の白線 (中央の通りに敷く) + roughness map
// 白線 (塗膜) は粗く、車線真ん中のタイヤの擦れ帯は滑らか (磨かれて光る)。
export function roadTexture(size = 512){
  const [cc, ctx, rc, rctx] = makePair(size);
  ctx.fillStyle = toneHex('sand', 0.58, 0.85); // 道路も砂色の彩度そのもの (I04 2 周目)
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = gray(246);
  rctx.fillRect(0, 0, size, size);
  noiseSpeckle(ctx, size, 2800, ['#1B2430', '#3E5C76'], 0.03, 0.08, 1, 2.4);
  noiseSpeckleGray(rctx, size, 2200, 220, 255, 0.03, 0.09, 1, 2.4);
  // タイヤの擦れ帯 (進行方向=キャンバスの縦。repeat.y で道路に沿って並ぶ)
  for (const [x0, w] of [[size*0.18, size*0.14], [size*0.68, size*0.14]]){
    const g = ctx.createLinearGradient(x0, 0, x0+w, 0);
    g.addColorStop(0, 'rgba(27,36,48,0)');
    g.addColorStop(0.5, 'rgba(27,36,48,0.10)');
    g.addColorStop(1, 'rgba(27,36,48,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x0, 0, w, size);
    const rg = rctx.createLinearGradient(x0, 0, x0+w, 0);
    rg.addColorStop(0, gray(246));
    rg.addColorStop(0.5, gray(186)); // 磨かれて滑らか
    rg.addColorStop(1, gray(246));
    rctx.fillStyle = rg;
    rctx.fillRect(x0, 0, w, size);
  }
  // 横断する白線 (はみ出すので中央に)
  ctx.fillStyle = 'rgba(201,194,176,0.75)';
  ctx.fillRect(size*0.44, 0, size*0.12, size*0.5);
  rctx.fillStyle = gray(252); // 塗膜は粗い
  rctx.fillRect(size*0.44, 0, size*0.12, size*0.5);
  // 擦れ
  noiseSpeckle(ctx, size, 900, [toneHex('sand', 0.58, 0.85)], 0.15, 0.4, 2, 6);
  return { color: cc, rough: rc };
}

// 銃口の光のテクスチャ (回 9): 星型の放射状の明かり。
// additiv の面に map として使う。中心が明るく (bloom の閾値を超える)、
// 端は透明にフェードする。角のある四角ではなく "閃光" の形にするため
// 6本のスパイク (細長い三角) と中心の核を描く。
export function flashTexture(size = 128){
  const [c, ctx] = makeCanvas(size);
  ctx.clearRect(0, 0, size, size);
  const cx = size / 2;
  ctx.globalCompositeOperation = 'lighter';
  // 6本のスパイク (長いのと短いのを交互に)
  for (let i = 0; i < 6; i++){
    const a = (i / 6) * Math.PI * 2;
    const len = size * (i % 2 === 0 ? 0.5 : 0.34);
    const w = size * 0.055;
    ctx.save();
    ctx.translate(cx, cx);
    ctx.rotate(a);
    const g = ctx.createLinearGradient(0, 0, len, 0);
    g.addColorStop(0, 'rgba(255,214,150,0.85)');
    g.addColorStop(0.5, 'rgba(242,165,65,0.35)');
    g.addColorStop(1, 'rgba(242,165,65,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, -w);
    ctx.lineTo(len, 0);
    ctx.lineTo(0, w);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  // 中心の核 (丸い放射)
  const core = ctx.createRadialGradient(cx, cx, 1, cx, cx, size * 0.3);
  core.addColorStop(0, 'rgba(255,236,200,1)');
  core.addColorStop(0.35, 'rgba(242,165,65,0.75)');
  core.addColorStop(1, 'rgba(242,165,65,0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, size, size);
  ctx.globalCompositeOperation = 'source-over';
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 火花の粒テクスチャ (回 53 / I11 2 周目): 明るい核を持つ丸い光の点。
// PointsMaterial の map は gl_PointCoord 経由で粒ごとの色 (vertexColors) に掛かる。
// map なしの Points は "四角い点" になるため、放射状の減衰で "火花" の形にする。
// 中心はほぼ白 (暖色) → 橙 → 透明。additiv なので端の alpha がそのまま溶ける。
export function sparkTexture(size = 32){
  const [c, ctx] = makeCanvas(size);
  ctx.clearRect(0, 0, size, size);
  const cx = size / 2;
  const g = ctx.createRadialGradient(cx, cx, 0.5, cx, cx, cx);
  g.addColorStop(0, 'rgba(255,244,222,1)');
  g.addColorStop(0.25, 'rgba(255,214,150,0.9)');
  g.addColorStop(0.6, 'rgba(242,165,65,0.35)');
  g.addColorStop(1, 'rgba(242,165,65,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 粒のやわらかいテクスチャ (回 36 / I34): 土ぼこり・銃口の煙・浮遊ちり用。
// シェーダは alpha だけを読む (色は粒ごとの aColor attribute が持つ) ので白で描く。
// 正円だと "粒" でなく "点" に見えるので、小さな塊を数個重ねて輪郭をばらす。
export function dustTexture(size = 64){
  const [c, ctx] = makeCanvas(size);
  ctx.clearRect(0, 0, size, size);
  const blob = (x, y, r, a) => {
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,' + a + ')');
    g.addColorStop(0.55, 'rgba(255,255,255,' + (a * 0.55).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  };
  blob(size / 2, size / 2, size * 0.48, 0.85);
  for (let i = 0; i < 4; i++){
    const a = Math.random() * Math.PI * 2;
    const d = size * (0.10 + Math.random() * 0.16);
    blob(size / 2 + Math.cos(a) * d, size / 2 + Math.sin(a) * d,
      size * (0.16 + Math.random() * 0.14), 0.5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 弾痕デカールのテクスチャ
// 回 53 (I11 2 周目): 穴のまわりに "焼けの輪" と "ひび" を追加した。
// "撃たれた穴" は 焼け (外) → ひび (中) → 穴 (中心) の 3 層で読める。
// 描画順が重要: 焼け → ひび → 穴 (穴がひびの内側端を覆う) → はねた粒。
export function bulletHoleTexture(size = 64){
  const [c, ctx] = makeCanvas(size);
  ctx.clearRect(0, 0, size, size);
  // 焼けの輪 (最外周): ずれた放射グラデーション 3 枚 (不規則な煤)
  for (let i = 0; i < 3; i++){
    const a = Math.random() * Math.PI * 2;
    const d = size * (0.03 + Math.random() * 0.05);
    const x = size/2 + Math.cos(a) * d;
    const y = size/2 + Math.sin(a) * d;
    const g = ctx.createRadialGradient(x, y, size * 0.16, x, y, size * 0.5);
    g.addColorStop(0, 'rgba(27,36,48,0.34)');
    g.addColorStop(0.65, 'rgba(27,36,48,0.16)');
    g.addColorStop(1, 'rgba(27,36,48,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  // ひび: 穴の外側へ放射する暗い細線 (内側端は後から描く穴が覆う)
  ctx.strokeStyle = 'rgba(10,12,16,0.5)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 5; i++){
    const a = Math.random() * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(size/2 + Math.cos(a) * size * 0.08, size/2 + Math.sin(a) * size * 0.08);
    let x = size/2 + Math.cos(a) * size * 0.14;
    let y = size/2 + Math.sin(a) * size * 0.14;
    ctx.lineTo(x, y);
    for (let s = 0; s < 2; s++){
      x += Math.cos(a + (Math.random() - 0.5) * 0.9) * size * 0.11;
      y += Math.sin(a + (Math.random() - 0.5) * 0.9) * size * 0.11;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // 穴そのもの (中心)
  const g = ctx.createRadialGradient(size/2, size/2, 1, size/2, size/2, size * 0.3);
  g.addColorStop(0, 'rgba(10,12,16,0.95)');
  g.addColorStop(0.55, 'rgba(27,36,48,0.85)');
  g.addColorStop(1, 'rgba(27,36,48,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  // はねた粒
  ctx.fillStyle = 'rgba(201,194,176,0.5)';
  for (let i = 0; i < 8; i++){
    const a = Math.random()*Math.PI*2, r = size*0.28 + Math.random()*size*0.2;
    ctx.fillRect(size/2 + Math.cos(a)*r, size/2 + Math.sin(a)*r, 1.6, 1.6);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 空のグラデーション (上: 深い紺 → 地平線: 橙) + 雲の帯 + 夕日の光
// 注意: 球の uv では "赤道 (地平線) = キャンバスの中央の行" になる。
// 橙の帯は中央 (size*0.5) に置くこと。ずらすと地平線より下/上に見えてしまう。
// sun: { u, elDeg } — 太陽が空にある位置 (u = 方位・球の uv、elDeg = 高度の度)。
//   回 25: world.js が平行光の位置と同じ定数から計算して渡すので、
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

  // 夕日の光 (world.js の sun と同じ方位・高度。回 25 から引数で受け取る)
  const sx = sunU * size, sy = ((90 - sun.elDeg) / 180) * size;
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
