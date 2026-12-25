// 5 色と canvas 模様 (外部画像は使わない)
// 回 19: 質感の回。珊瑚・砂・木の舟・錆びた鉄・貝殻の模様を canvas で描き、
// 各々に bumpMap (白黒の凹凸) を併せて材质ごとに roughness / metalness を変える。
// 描画は fillRect と fillStyle 中心 (node テストの最小 canvas スタブでも動く)。
import * as THREE from 'three';

export const COLORS = {
  yoiro: 0x0e1a33,    // 宵色: 夜空・沖
  tsukige: 0xa8c6e8,  // 月影: 月光・つや
  hotarubi: 0xffb45e, // 蛍火: 灯り・弾
  kiri: 0xb48ce0,     // 霧蘇: くらげ・霧
  sango: 0xff8a6b,    // 珊瑚: 島・アクセント
};

function canvasTexture(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// bumpMap 用: 白黒の凹凸。colorSpace を立てない (リニアのまま)
function grayTexture(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// --- 木の舟 (回 19: 木目じま + 板の継ぎ目 + 木節。bump は継ぎ目をくぼませる) ---
function woodDraw(ctx, s, bump) {
  ctx.fillStyle = bump ? '#8c8c8c' : '#7a4f2c';
  ctx.fillRect(0, 0, s, s);
  for (let y = 0; y < s; y += 8) {
    if (bump) {
      // 板面はやや高い・継ぎ目はくぼむ
      ctx.fillStyle = '#9a9a9a';
      ctx.fillRect(0, y, s, 6);
      ctx.fillStyle = '#3c3c3c';
      ctx.fillRect(0, y + 6, s, 2);
    } else {
      ctx.fillStyle = y % 16 === 0 ? '#6b4526' : '#835633';
      ctx.fillRect(0, y, s, 6);
      ctx.fillStyle = 'rgba(40,24,12,0.55)';
      ctx.fillRect(0, y + 6, s, 2);
    }
  }
  // 木目の筋 (細い横じま)
  for (let i = 0; i < 46; i++) {
    const x = (i * 37) % s, y = (i * 53) % s;
    const len = 6 + ((i * 13) % 14);
    ctx.fillStyle = bump ? 'rgba(90,90,90,0.5)' : 'rgba(52,32,16,0.35)';
    ctx.fillRect(x, y, len, 1);
  }
  // 木節 (小さいだまった形で。fillRect だけなので最小スタブでも動く)
  for (let i = 0; i < 5; i++) {
    const x = (i * 53) % s, y = (i * 71) % s;
    if (bump) {
      ctx.fillStyle = 'rgba(60,60,60,0.7)';
      ctx.fillRect(x - 2, y - 1, 4, 2);
    } else {
      ctx.fillStyle = 'rgba(48,28,14,0.45)';
      ctx.fillRect(x - 3, y - 1, 6, 3);
      ctx.fillStyle = 'rgba(48,28,14,0.6)';
      ctx.fillRect(x - 2, y - 2, 4, 4);
      ctx.fillStyle = 'rgba(30,18,8,0.7)';
      ctx.fillRect(x - 1, y - 1, 2, 2);
    }
  }
}

export function woodTexture() {
  return canvasTexture(128, (ctx, s) => woodDraw(ctx, s, false));
}
export function woodBumpTexture() {
  return grayTexture(128, (ctx, s) => woodDraw(ctx, s, true));
}

// --- 砂 (回 19: 波紋の筋 + 貝殻のかけら。bump は波紋くぼみ + 砂粒) ---
function sandDraw(ctx, s, bump) {
  ctx.fillStyle = bump ? '#8c8c8c' : '#c9b18a';
  ctx.fillRect(0, 0, s, s);
  // 砂粒
  for (let i = 0; i < 900; i++) {
    if (bump) {
      const v = 0.75 + Math.random() * 0.5;
      const g = (128 * v) | 0;
      ctx.fillStyle = `rgba(${g},${g},${g},0.5)`;
    } else {
      const v = 0.75 + Math.random() * 0.5;
      ctx.fillStyle = `rgba(${(180 * v) | 0},${(158 * v) | 0},${(120 * v) | 0},0.5)`;
    }
    ctx.fillRect(Math.random() * s, Math.random() * s, 2, 2);
  }
  // 波紋の筋 (5 本のゆらめくじま: くぼみ + 上の縁が明るい)
  for (let b = 0; b < 5; b++) {
    const y0 = (b + 0.5) * s / 5;
    for (let x = 0; x < s; x += 4) {
      const y = y0 + Math.sin(x * 0.25 + b * 2.1) * 3;
      if (bump) {
        ctx.fillStyle = 'rgba(70,70,70,0.55)';
        ctx.fillRect(x, y, 4, 2);
        ctx.fillStyle = 'rgba(190,190,190,0.5)';
        ctx.fillRect(x, y - 2, 4, 1);
      } else {
        ctx.fillStyle = 'rgba(150,124,88,0.35)';
        ctx.fillRect(x, y, 4, 2);
        ctx.fillStyle = 'rgba(240,224,190,0.30)';
        ctx.fillRect(x, y - 2, 4, 1);
      }
    }
  }
  // 貝殻のかけら (明るい小片)
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = bump ? 'rgba(220,220,220,0.6)' : 'rgba(248,240,222,0.55)';
    ctx.fillRect(Math.random() * s, Math.random() * s, 1 + (Math.random() * 2 | 0), 1);
  }
}

export function sandTexture() {
  return canvasTexture(128, (ctx, s) => sandDraw(ctx, s, false));
}
export function sandBumpTexture() {
  return grayTexture(128, (ctx, s) => sandDraw(ctx, s, true));
}

// --- 珊瑚 (回 19 の新し物): 縦の成長じま + 多孔の穴 + 先の明るい部分 ---
function coralDraw(ctx, s, bump) {
  ctx.fillStyle = bump ? '#8c8c8c' : '#e8967c';
  ctx.fillRect(0, 0, s, s);
  // 縦の成長じま (枝の方向)
  for (let x = 0; x < s; x += 8) {
    if (bump) {
      ctx.fillStyle = x % 16 === 0 ? 'rgba(110,110,110,0.5)' : 'rgba(180,180,180,0.4)';
    } else {
      ctx.fillStyle = x % 16 === 0 ? 'rgba(190,90,64,0.35)' : 'rgba(255,190,160,0.25)';
    }
    ctx.fillRect(x, 0, 3, s);
  }
  // 多孔の穴 (さんごの孔)
  for (let i = 0; i < 320; i++) {
    ctx.fillStyle = bump ? 'rgba(56,56,56,0.55)' : 'rgba(120,50,36,0.5)';
    ctx.fillRect(Math.random() * s, Math.random() * s, 1 + (Math.random() * 2 | 0), 1);
  }
  // 枝の先 (上寄り) が明るい
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = bump ? 'rgba(210,210,210,0.45)' : 'rgba(255,214,190,0.35)';
    ctx.fillRect(Math.random() * s, Math.random() * s * 0.4, 2, 1);
  }
}

export function coralTexture() {
  return canvasTexture(64, (ctx, s) => coralDraw(ctx, s, false));
}
export function coralBumpTexture() {
  return grayTexture(64, (ctx, s) => coralDraw(ctx, s, true));
}

export function weaveTexture() {
  return canvasTexture(64, (ctx, s) => {
    ctx.fillStyle = '#b98d52';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 6) {
      ctx.fillStyle = y % 12 === 0 ? '#8a6234' : '#caa066';
      ctx.fillRect(0, y, s, 4);
    }
    ctx.fillStyle = 'rgba(70,45,20,0.35)';
    for (let x = 0; x < s; x += 8) ctx.fillRect(x, 0, 2, s);
  });
}

export function lighthouseTexture() {
  return canvasTexture(64, (ctx, s) => {
    ctx.fillStyle = '#2e4a52';
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = '#c9b18a';
    ctx.fillRect(0, s * 0.25, s, s * 0.18);
    ctx.fillRect(0, s * 0.65, s, s * 0.18);
  });
}

// --- 錆びた鉄 (浮標の砲台): さびの斑 + 锈じみ + 回 19: 錆の皮と食み (pitting) ---
function rustDraw(ctx, s, bump) {
  ctx.fillStyle = bump ? '#8c8c8c' : '#7a4a30';
  ctx.fillRect(0, 0, s, s);
  // さびの斑
  for (let i = 0; i < 500; i++) {
    const v = Math.random();
    if (bump) {
      ctx.fillStyle = v < 0.4 ? 'rgba(110,110,110,0.6)' : v < 0.75 ? 'rgba(150,150,150,0.6)' : 'rgba(90,90,90,0.5)';
    } else {
      ctx.fillStyle = v < 0.4 ? 'rgba(140,84,48,0.6)' : v < 0.75 ? 'rgba(88,48,30,0.6)' : 'rgba(172,112,62,0.5)';
    }
    ctx.fillRect(Math.random() * s, Math.random() * s, 2 + (Math.random() * 3 | 0), 2);
  }
  // 錆の皮 (はがけそうな明るい橙の斑)
  for (let i = 0; i < 26; i++) {
    const x = Math.random() * s, y = Math.random() * s;
    ctx.fillStyle = bump ? 'rgba(205,205,205,0.5)' : 'rgba(196,120,66,0.5)';
    ctx.fillRect(x, y, 3 + (Math.random() * 4 | 0), 2 + (Math.random() * 3 | 0));
  }
  // 食み (錆の孔・ dark な小的な点)
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = bump ? 'rgba(40,40,40,0.6)' : 'rgba(46,26,16,0.6)';
    ctx.fillRect(Math.random() * s, Math.random() * s, 1 + (Math.random() * 2 | 0), 1 + (Math.random() * 2 | 0));
  }
  // 锈じみ (したたる筋)
  ctx.fillStyle = bump ? 'rgba(58,58,58,0.45)' : 'rgba(58,32,20,0.45)';
  for (let i = 0; i < 8; i++) ctx.fillRect((i * 9 + 3) % s, 0, 2, s);
}

export function rustTexture() {
  return canvasTexture(64, (ctx, s) => rustDraw(ctx, s, false));
}
export function rustBumpTexture() {
  return grayTexture(64, (ctx, s) => rustDraw(ctx, s, true));
}

// --- 渦殻の貝殻: 巻きのすじ + 回 19: 細かい放射のすじ (bump) ---
function shellDraw(ctx, s, bump) {
  ctx.fillStyle = bump ? '#8c8c8c' : '#d9c6a8';
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 6; i++) {
    if (bump) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(160,160,160,0.4)' : 'rgba(110,110,110,0.35)';
    } else {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(150,110,150,0.35)' : 'rgba(120,90,120,0.25)';
    }
    ctx.fillRect(0, (i * s / 6) | 0, s, (s / 14) | 0);
  }
  // 細かい放射のすじ (縦の細い線)
  for (let x = 0; x < s; x += 3) {
    if (bump) {
      ctx.fillStyle = x % 6 === 0 ? 'rgba(170,170,170,0.4)' : 'rgba(100,100,100,0.4)';
    } else {
      ctx.fillStyle = 'rgba(120,90,120,0.12)';
    }
    ctx.fillRect(x, 0, 1, s);
  }
  for (let i = 0; i < 200; i++) {
    ctx.fillStyle = bump ? 'rgba(230,230,230,0.12)' : 'rgba(255,255,255,0.12)';
    ctx.fillRect(Math.random() * s, Math.random() * s, 1, 1);
  }
}

export function shellTexture() {
  return canvasTexture(64, (ctx, s) => shellDraw(ctx, s, false));
}
export function shellBumpTexture() {
  return grayTexture(64, (ctx, s) => shellDraw(ctx, s, true));
}

// 大霧貝の殻 (回 15): 放射の扇模様 + 年の成長線 + 殻頂が明るい
// (縦じま = 球の経線 = 上から見ると中心から放射する骨格。渦殻の shellTexture とは別物)
// 回 19: bump も同じ模様から (成長線はくぼみ・扇の骨は隆起)
function clamDraw(ctx, s, bump) {
  ctx.fillStyle = bump ? '#8c8c8c' : '#e6d7ba';
  ctx.fillRect(0, 0, s, s);
  // 放射の扇模様 (縦の帯)
  const bands = 22;
  for (let i = 0; i < bands; i++) {
    if (bump) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(170,170,170,0.4)' : 'rgba(110,110,110,0.3)';
    } else {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(150,112,178,0.38)' : 'rgba(112,84,138,0.22)';
    }
    ctx.fillRect((i * s / bands) | 0, 0, Math.ceil(s / bands) + 1, s);
  }
  // 同心の成長線 (横の帯 = 緯線)
  for (let y = 6; y < s; y += 12) {
    if (bump) {
      ctx.fillStyle = 'rgba(50,50,50,0.5)';
      ctx.fillRect(0, y, s, 2);
      ctx.fillStyle = 'rgba(200,200,200,0.4)';
      ctx.fillRect(0, y + 2, s, 1);
    } else {
      ctx.fillStyle = 'rgba(92,64,104,0.30)';
      ctx.fillRect(0, y, s, 2);
      ctx.fillStyle = 'rgba(255,244,220,0.20)';
      ctx.fillRect(0, y + 2, s, 1);
    }
  }
  // 殻の頂 (上) が明るい
  for (let y = 0; y < 18; y++) {
    const a = 0.30 * (1 - y / 18);
    ctx.fillStyle = bump ? `rgba(230,230,230,${a.toFixed(3)})` : `rgba(255,240,214,${a.toFixed(3)})`;
    ctx.fillRect(0, y, s, 1);
  }
  // 斑点
  for (let i = 0; i < 240; i++) {
    if (bump) {
      ctx.fillStyle = Math.random() < 0.5 ? 'rgba(210,210,210,0.14)' : 'rgba(70,70,70,0.16)';
    } else {
      ctx.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.14)' : 'rgba(80,56,96,0.16)';
    }
    ctx.fillRect(Math.random() * s, Math.random() * s, 1 + (Math.random() * 2 | 0), 1);
  }
}

export function clamTexture() {
  return canvasTexture(128, (ctx, s) => clamDraw(ctx, s, false));
}
export function clamBumpTexture() {
  return grayTexture(128, (ctx, s) => clamDraw(ctx, s, true));
}

// 霧の板: 中心が白く外周は透明 (BasicMaterial の map に使う)
let _fogTex = null;
export function fogTexture() {
  if (_fogTex) return _fogTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  _fogTex = new THREE.CanvasTexture(c);
  _fogTex.colorSpace = THREE.SRGBColorSpace;
  return _fogTex;
}