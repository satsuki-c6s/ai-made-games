// じどう修理機の形と小道具 (064 → 064a): build のときだけ作る geometry と色
// (js/view/stages/machine.js / machineface.js が使う)。にっこりの体 (HAPPY) と数の板 (makePlate) もここ。
// 064a: 顔は南の面 (z の大きい方) に向ける (カメラはいつも南・ななめ上 55 度から見ます)。
import * as THREE from 'three';
import { piece, join } from '../kit.js';
import { FIXED } from '../kinds/index.js';

export const C_MOUTH = 0xffb45a;   // 口の中 (明るい橙)
export const C_CHEEK = 0xff9fb0;   // ほっぺ
export const C_EYE = 0x2a2230;     // ひとみと ⌒ (濃い)
export const C_GEAR = 0xffd02e;    // 歯車 (黄)

// にっこりの体 (js/view/fixed.js と同じ happyGeo。種類ごとに 1 回だけ使う)。
export const HAPPY = {};
for (let i = 0; i < FIXED.length; i++) HAPPY[FIXED[i].mod.id] = FIXED[i].mod.happyGeo;

// ブラシのしま (黄と白のたてじま)。
export function brushTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 32;
  const g = c.getContext('2d');
  for (let k = 0; k < 8; k++) {
    g.fillStyle = k % 2 ? '#fff6e4' : '#ffd02e';
    g.fillRect(k * 8, 0, 8, 32);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

// 大きな歯車 (軸は z)。build のときだけ 1 つ作る。
export function gearGeo() {
  const parts = [];
  const cyl = new THREE.CylinderGeometry(0.55, 0.55, 0.16, 16);
  cyl.rotateX(Math.PI / 2);
  parts.push(piece(cyl, C_GEAR, {}));
  const tooth = new THREE.BoxGeometry(0.24, 0.24, 0.16);
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    parts.push(piece(tooth, C_GEAR, { at: [Math.cos(a) * 0.62, Math.sin(a) * 0.62, 0], rot: [0, 0, a] }));
  }
  return join(parts);
}

// 星 (先が 4 つ。js/view/fixed.js の「きらっ」と同じ形)。
export function starGeo() {
  return join([
    piece(new THREE.BoxGeometry(1, 0.16, 0.03), 0xffffff, {}),
    piece(new THREE.BoxGeometry(1, 0.16, 0.03), 0xffffff, { rot: [0, 0, Math.PI / 2] }),
  ]);
}

// 小さな落下傘 (橙の dome + ひも 4 本)。
export function chuteGeo() {
  const parts = [];
  parts.push(piece(new THREE.SphereGeometry(0.75, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0xff8a1f, {}));
  const str = new THREE.CylinderGeometry(0.015, 0.015, 0.95, 4);
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2 + Math.PI / 4;
    parts.push(piece(str, 0x8a6a4a, {
      at: [Math.cos(a) * 0.38, -0.48, Math.sin(a) * 0.38],
      rot: [Math.sin(a) * 0.42, 0, -Math.cos(a) * 0.42],
    }));
  }
  return join(parts);
}

// 大きな口 (角丸・はば 3.6・高さ 2.0)。出口は -x (場の方) へ向ける。
export function mouthGeo() {
  const w = 3.6, h = 2.0, r = 0.55;
  const s = new THREE.Shape();
  s.moveTo(-w / 2 + r, -h / 2);
  s.lineTo(w / 2 - r, -h / 2);
  s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  s.lineTo(w / 2, h / 2 - r);
  s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
  s.lineTo(-w / 2 + r, h / 2);
  s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
  s.lineTo(-w / 2, -h / 2 + r);
  s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.26, bevelEnabled: false });
  g.rotateY(-Math.PI / 2);
  return g;
}

// 目 (通常: 白い球 + ひとみ + 光の点。しあわせ: ⌒)。2 つ分を 1 つの geometry に。
// 064a: 南を向く。場所は機械のまん中から (±0.85, 3.0, 1.75)。s = 入口の向き
// (m 0 は -1・m 1 は +1)。ひとみを (s × 0.18, 0.50, 0.42) だけずらす (上と南を向く)。
export function eyeGeo(s) {
  const parts = [];
  const white = new THREE.SphereGeometry(0.58, 14, 10);
  const pupil = new THREE.SphereGeometry(0.30, 10, 8);
  const glint = new THREE.SphereGeometry(0.10, 8, 6);
  for (const sx of [-1, 1]) {
    const ex = sx * 0.85;
    parts.push(piece(white, 0xffffff, { at: [ex, 3.0, 1.75], line: false }));
    parts.push(piece(pupil, C_EYE, { at: [ex + s * 0.18, 3.50, 2.17], line: false }));
    parts.push(piece(glint, 0xffffff, { at: [ex + s * 0.18 - 0.12, 3.62, 2.39], line: false }));
  }
  return join(parts);
}
// しあわせの目: ⌒ (輪の半分)。同じ場所に、カメラ (南・上 55 度) の方へ 55 度かたむける。
export function eyeHappyGeo() {
  const parts = [];
  const arc = new THREE.TorusGeometry(0.42, 0.11, 8, 14, Math.PI);
  for (const sx of [-1, 1]) {
    parts.push(piece(arc, C_EYE,
      { at: [sx * 0.85, 3.0, 1.75], rot: [-55 * Math.PI / 180, 0, 0], line: false }));
  }
  return join(parts);
}

// 数の板 («直した N»)。白地に濃い字。数が変わった時だけ描く。
// 064a: 板は 2.8 × 0.85 なので、canvas も同じ形 (256 × 78)。字は板の高さの 6 割。
export function makePlate() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 78;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { g: c.getContext('2d'), tex, n: -1 };
}
export function drawPlate(p, n) {
  if (p.n === n) return;
  p.n = n;
  p.g.fillStyle = '#fff6e4';
  p.g.fillRect(0, 0, 256, 78);
  p.g.fillStyle = '#2a2230';
  p.g.font = 'bold 47px sans-serif';
  p.g.textAlign = 'center';
  p.g.textBaseline = 'middle';
  p.g.fillText('直した ' + n, 128, 41);
  p.tex.needsUpdate = true;
}
