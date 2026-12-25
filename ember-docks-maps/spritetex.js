// spritetex.js — 小さなスプライトの模様: 銃口の閃光 / 火花 / 粒 / 弾痕。
// textures.js から 役割ごとに 切り出した (回 55 / I37 コード整理)。動きは 変えない。
import * as THREE from 'three';
import { makeCanvas } from './texkit.js';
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

