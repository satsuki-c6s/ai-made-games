// Canvas textures (no external assets)
import * as THREE from 'three';

export function makeSkyTexture() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 512;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#2E2348');
  grad.addColorStop(0.20, '#46345A');
  grad.addColorStop(0.38, '#6E4260');
  grad.addColorStop(0.55, '#A85456');
  grad.addColorStop(0.72, '#D96F4A');
  grad.addColorStop(0.86, '#F29A4C');
  grad.addColorStop(1.0, '#F7C26A');
  g.fillStyle = grad;
  g.fillRect(0, 0, 1024, 512);
  // subtle horizontal haze bands
  for (let i = 0; i < 6; i++) {
    const y = 280 + i * 38;
    g.fillStyle = `rgba(242,178,90,${0.06 + i * 0.025})`;
    g.fillRect(0, y, 1024, 9);
  }
  // stars in the upper sky
  for (let i = 0; i < 90; i++) {
    const x = Math.random() * 1024;
    const y = Math.random() * 210;
    const r = Math.random() * 1.4 + 0.4;
    const a = 0.35 + Math.random() * 0.55;
    g.fillStyle = `rgba(255,240,210,${a})`;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}


export function makeGroundTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#4A3A58');
  grad.addColorStop(0.12, '#332A44');
  grad.addColorStop(0.5, '#241F38');
  grad.addColorStop(1.0, '#17131F');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 256);
  // warm rim light along the top edge (catches the dusk sun)
  g.fillStyle = 'rgba(242,163,90,0.5)';
  g.fillRect(0, 0, 64, 4);
  g.fillStyle = 'rgba(242,163,90,0.18)';
  g.fillRect(0, 4, 64, 10);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeWoodTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#6B4A2F';
  g.fillRect(0, 0, 256, 256);
  // plank lines
  for (let i = 0; i < 4; i++) {
    const y = i * 64;
    g.fillStyle = '#5A3D26';
    g.fillRect(0, y, 256, 3);
    // grain
    for (let j = 0; j < 14; j++) {
      const gy = y + 6 + Math.random() * 54;
      g.strokeStyle = `rgba(40,26,16,${0.12 + Math.random() * 0.15})`;
      g.lineWidth = 1 + Math.random() * 1.5;
      g.beginPath();
      g.moveTo(0, gy);
      g.bezierCurveTo(80, gy + (Math.random() - 0.5) * 8, 170, gy + (Math.random() - 0.5) * 8, 256, gy);
      g.stroke();
    }
    // knots
    if (Math.random() < 0.8) {
      const kx = 20 + Math.random() * 216;
      const ky = y + 16 + Math.random() * 32;
      g.fillStyle = 'rgba(40,26,16,0.35)';
      g.beginPath(); g.ellipse(kx, ky, 5, 3, 0, 0, Math.PI * 2); g.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeStoneTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#4A4258';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 260; i++) {
    const x = Math.random() * 256, y = Math.random() * 256;
    const r = 1 + Math.random() * 4;
    g.fillStyle = Math.random() < 0.5 ? `rgba(30,26,40,${0.15 + Math.random() * 0.2})` : `rgba(120,110,140,${0.1 + Math.random() * 0.15})`;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  // cracks
  g.strokeStyle = 'rgba(24,20,34,0.5)';
  g.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    g.beginPath();
    let x = Math.random() * 256, y = Math.random() * 256;
    g.moveTo(x, y);
    for (let j = 0; j < 4; j++) {
      x += (Math.random() - 0.5) * 70; y += (Math.random() - 0.5) * 70;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeMountainTexture(color, seed) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 256;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 1024, 256);
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(0, 256);
  let x = 0;
  let y = 140;
  let rng = seed;
  const rand = () => { rng = (rng * 16807) % 2147483647; return rng / 2147483647; };
  while (x < 1024) {
    const w = 60 + rand() * 120;
    const peak = 30 + rand() * 120;
    g.lineTo(x + w * 0.5, peak);
    g.lineTo(x + w, 140 + rand() * 60);
    x += w;
  }
  g.lineTo(1024, 256);
  g.closePath();
  g.fill();
  // snow-ish highlight on peaks
  g.fillStyle = 'rgba(242,178,90,0.26)';
  g.beginPath();
  g.moveTo(0, 256);
  x = 0;
  rng = seed;
  while (x < 1024) {
    const w = 60 + rand() * 120;
    const peak = 30 + rand() * 120;
    g.lineTo(x + w * 0.5, peak + 8);
    g.lineTo(x + w, 150 + rand() * 50);
    x += w;
  }
  g.lineTo(1024, 256);
  g.closePath();
  g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeCloudTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 128);
  const blobs = [
    [70, 80, 45], [120, 65, 55], [175, 75, 42], [100, 90, 40], [150, 92, 35],
  ];
  for (const [bx, by, br] of blobs) {
    const grad = g.createRadialGradient(bx, by, 4, bx, by, br);
    grad.addColorStop(0, 'rgba(242,216,192,0.95)');
    grad.addColorStop(0.6, 'rgba(242,216,192,0.55)');
    grad.addColorStop(1, 'rgba(242,216,192,0)');
    g.fillStyle = grad;
    g.beginPath(); g.arc(bx, by, br, 0, Math.PI * 2); g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeFuzzTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(128, 128, 10, 128, 128, 128);
  grad.addColorStop(0, '#5A4A6E');
  grad.addColorStop(0.55, '#453A5E');
  grad.addColorStop(1, '#2E2640');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  // fuzz strokes
  for (let i = 0; i < 420; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 20 + Math.random() * 105;
    const x = 128 + Math.cos(a) * r;
    const y = 128 + Math.sin(a) * r;
    const len = 4 + Math.random() * 10;
    g.strokeStyle = Math.random() < 0.75 ? `rgba(120,100,150,${0.2 + Math.random() * 0.3})` : `rgba(232,194,90,${0.25 + Math.random() * 0.3})`;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a + 0.3) * len, y + Math.sin(a + 0.3) * len);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeGlowTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,230,160,0.8)');
  grad.addColorStop(1, 'rgba(255,200,90,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeDustTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  grad.addColorStop(0, 'rgba(190,160,130,0.9)');
  grad.addColorStop(1, 'rgba(190,160,130,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeWhipRangeTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 128);
  // soft fan: bright near the player (left), fading outward (right)
  const grad = g.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0.0, 'rgba(232,194,90,0.85)');
  grad.addColorStop(0.45, 'rgba(232,194,90,0.38)');
  grad.addColorStop(1.0, 'rgba(232,194,90,0)');
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(0, 64);
  g.quadraticCurveTo(120, 14, 256, 30);
  g.lineTo(256, 98);
  g.quadraticCurveTo(120, 114, 0, 64);
  g.closePath();
  g.fill();
  // bright core line along the top edge of the fan
  g.strokeStyle = 'rgba(242,217,138,0.9)';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(2, 64);
  g.quadraticCurveTo(120, 22, 252, 44);
  g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
