import * as THREE from 'three';

function makeCanvas(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d')];
}

function toTexture(c, repeat = 1) {
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// 砂 (sand)
export function sandTexture() {
  const [c, ctx] = makeCanvas(256);
  ctx.fillStyle = '#d9c49a';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    const r = Math.random();
    ctx.fillStyle = r < 0.5 ? '#c8b184' : (r < 0.8 ? '#e8d8b0' : '#b8a276');
    ctx.globalAlpha = 0.25 + Math.random() * 0.45;
    const s = 1 + Math.random() * 2.4;
    ctx.beginPath();
    ctx.arc(Math.random() * 256, Math.random() * 256, s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  return toTexture(c, 2);
}

// 木 (wood)
export function woodTexture() {
  const [c, ctx] = makeCanvas(256);
  ctx.fillStyle = '#6b4a2e';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 70; i++) {
    const y = Math.random() * 256;
    ctx.strokeStyle = Math.random() < 0.5 ? '#54381f' : '#7d5a38';
    ctx.globalAlpha = 0.18 + Math.random() * 0.3;
    ctx.lineWidth = 1 + Math.random() * 3;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= 256; x += 16) {
      ctx.lineTo(x, y + Math.sin((x + i * 37) * 0.05) * 3);
    }
    ctx.stroke();
  }
  // 節 (knots)
  for (let i = 0; i < 5; i++) {
    const x = Math.random() * 256, y = Math.random() * 256;
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = '#3f2a18';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y, 5 + Math.random() * 6, 3 + Math.random() * 4, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  return toTexture(c, 1);
}

// 珊瑚 (coral)
export function coralTexture() {
  const [c, ctx] = makeCanvas(128);
  ctx.fillStyle = '#ff7f6e';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 46; i++) {
    const x = Math.random() * 128, y = Math.random() * 128, r = 4 + Math.random() * 12;
    ctx.fillStyle = Math.random() < 0.5 ? '#ff6f5e' : '#ffa08a';
    ctx.globalAlpha = 0.3 + Math.random() * 0.4;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  return toTexture(c, 1);
}

// 岩 (rock)
export function rockTexture() {
  const [c, ctx] = makeCanvas(128);
  ctx.fillStyle = '#6a6f78';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) {
    const r = Math.random();
    ctx.fillStyle = r < 0.5 ? '#565b64' : '#7d828b';
    ctx.globalAlpha = 0.2 + Math.random() * 0.4;
    ctx.beginPath();
    ctx.arc(Math.random() * 128, Math.random() * 128, 1 + Math.random() * 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  return toTexture(c, 1);
}

// 光の粒 (glow sprite) — 白の放射グラデーション
export function glowTexture() {
  const [c, ctx] = makeCanvas(128);
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  g.addColorStop(0.6, 'rgba(255,255,255,0.14)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 霧の板 (fog sheet) — とても柔らかい放射グラデーション
export function fogTexture() {
  const [c, ctx] = makeCanvas(256);
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(255,255,255,0.6)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.28)');
  g.addColorStop(0.8, 'rgba(255,255,255,0.07)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 泡 (foam) — 柔らかい白の塊
export function foamTexture() {
  const [c, ctx] = makeCanvas(64);
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.4)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
