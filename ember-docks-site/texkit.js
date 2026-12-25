// texkit.js — texture kit: パレット + 明暗・彩度 (tone/glow) + canvas の補助。
// textures.js から 役割ごとに 切り出した (回 55 / I37 コード整理)。動きは 変えない。
// 他モジュール (surfacetex / spritetex / skytex) も ここを 読む。textures.js は
// 公開 API の re-export 役 で、中身は ない。
import * as THREE from 'three';

export const PALETTE = {
  navy:     0x1B2430,
  bluegrey: 0x3E5C76,
  sand:     0xC9C2B0,
  orange:   0xF2A541,
  redorange:0xE4572E,
};

export function hex(n){ return '#' + n.toString(16).padStart(6, '0'); }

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

// ---- マップごとのパレット用 (回 86 / G24 2 周目) ----
// tone() は 港の PALETTE 固定。遺跡など "そのマップの 5 色" を 使う map は
// 任意の hex を 明度・彩度だけ動かしたい (色相は動かさない = ART の 決まり)。
// tone() と 同じ 規則の 汎用版 (maps/ruins.js の 局所 shade() の 置き換え)。
const _shadeHsl = { h: 0, s: 0, l: 0 };
export function shade(hex, lMult = 1, sMult = 1){
  const c = new THREE.Color(hex);
  c.getHSL(_shadeHsl, THREE.SRGBColorSpace);
  return new THREE.Color().setHSL(
    _shadeHsl.h,
    Math.min(1, Math.max(0, _shadeHsl.s * sMult)),
    Math.min(1, Math.max(0, _shadeHsl.l * lMult)),
    THREE.SRGBColorSpace);
}
// THREE.Color → '#rrggbb' (canvas の fillStyle 用。sRGB で読む)
export function hexStr(color){
  return '#' + color.getHexString(THREE.SRGBColorSpace);
}
// THREE.Color → 'rgba(r,g,b,a)' (canvas の 半透明の 塗り用。sRGB で読む)
export function rgba(color, alpha = 1){
  const s = color.getHexString(THREE.SRGBColorSpace);
  const r = parseInt(s.slice(0, 2), 16);
  const g = parseInt(s.slice(2, 4), 16);
  const b = parseInt(s.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}
// 光る物 (emissive / additiv) 用の色。linear の成分を直接掛けるので、
// 輝度 (0.2126R+0.7152G+0.0722B) が threshold を超えるまで明るくできる。
// tone() は sRGB の明度だけ動かすため、輝度の低い赤橙では bloom の閾値に届かない。
//   橙の linear 輝度 ~0.462 / 赤橙 ~0.235 (bloom threshold 0.82)
export function glowColor(name, mult = 1){
  return new THREE.Color(PALETTE[name]).multiplyScalar(mult);
}

export function makeCanvas(size){
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d')];
}

export function noiseSpeckle(ctx, size, count, colors, minA, maxA, minS, maxS){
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
export function gray(v){
  const g = Math.max(0, Math.min(255, Math.round(v)));
  return `rgb(${g},${g},${g})`;
}

// 色用と roughness 用の 2 枚を同時に作る (特徴を揃えて描くため)
export function makePair(size){
  const [cc, cctx] = makeCanvas(size);
  const [rc, rctx] = makeCanvas(size);
  return [cc, cctx, rc, rctx];
}

// 色 / roughness / bump の 3 枚を同時に作る (回 98 / N14)。
// bumpMap は グレースケールの "高さ" (暗い = くぼむ / 明るい = 隆起)。
// 継ぎ目・ひび・欠けは くぼむ (暗)、さざなみの 稜と 吹きだまりは 隆起 (明)。
// bumpMap も roughnessMap と 同様に NoColorSpace (sRGB に すると 高さが 狂う)。
export function makeTriple(size){
  const [cc, cctx, rc, rctx] = makePair(size);
  const [bc, bctx] = makeCanvas(size);
  return [cc, cctx, rc, rctx, bc, bctx];
}

// ひびの経路を先に作って両マップに同じ形で描く (色: 暗い線 / rough: 明るい線=粗い)
export function makeCracks(size, n, step){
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
export function crackPath(ctx, pts, style, width){
  ctx.strokeStyle = style;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.stroke();
}

export function noiseSpeckleGray(ctx, size, count, lo, hi, minA, maxA, minS, maxS){
  for (let i = 0; i < count; i++){
    ctx.fillStyle = gray(lo + Math.random() * (hi - lo));
    ctx.globalAlpha = minA + Math.random() * (maxA - minA);
    const s = minS + Math.random() * (maxS - minS);
    ctx.fillRect(Math.random() * size, Math.random() * size, s, s);
  }
  ctx.globalAlpha = 1;
}

export function finish(canvas, repeatX = 1, repeatY = 1){
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// コンクリの壁 — しみ・ひび・汚れ (砂色ベース) + roughness map
