// 部品倉庫の棚 (063): S.racks の場所に 8 つ。InstancedMesh。
// 高さ 3.0 の 2 段の棚: 柱 (0.16 角・橙)・棚板 (厚さ 0.12・クリーム)・
// 横の補強 (ななめの細い棒)。上には角丸の箱 (0.9〜1.5 メートル・色とりどり・
// ねじと歯車の白い絵) と、ところどころに大きな歯車・ばね・巻いたホース。
// 足もとに濃い影 (濃さ 22%)。
// 主人公が棚の後ろ (z が棚より小さく・間が 4 メートルより近い) に来たら、
// その棚の濃さを 1 → 0.45 に、0.2 秒でうすくする (syncRacks)。
// 乱数は種つき (開いても同じ物)。毎コマ新しい物を作らない。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { piece, join } from '../kit.js';

const POST = 0xff8a1f;    // 柱 (橙)
const BOARD = 0xfff3d6;   // 棚板 (クリーム)
const BRACE = 0xd9721a;   // 補強 (橙の濃いめ)
// 箱の色: 赤・青・黄・紫・水色・白 (緑は使わない)。
const BOX_COLORS = [0xff5a4a, 0x3f8fe0, 0xffc83a, 0x9a6cf0, 0x5fc4e0, 0xffffff];
// 棚ごとの おもちゃ (歯車・ばね・ホース)。無い棚は null。
const DECO = ['gear', 'spring', null, 'hose', 'spring', 'gear', null, 'hose'];

function lcg(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// 使い回しの一時変数 (毎コマ新品を作らない)。
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

// InstancedMesh の 1 番を置く (位置・回り・大きさ・色)。
function put(im, i, x, y, z, rx, ry, rz, sx, sy, sz, color) {
  _e.set(rx, ry, rz, 'XYZ');
  _q.setFromEuler(_e);
  _p.set(x, y, z);
  _s.set(sx, sy, sz);
  _m.compose(_p, _q, _s);
  im.setMatrixAt(i, _m);
  _c.set(color);
  im.setColorAt(i, _c);
}

// 箱の白い絵: 歯車とねじ (build のときだけ 1 枚作る)。
function decalTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  // 歯車 (左)。
  g.save();
  g.translate(64, 64);
  for (let k = 0; k < 8; k++) {
    g.save();
    g.rotate((k * Math.PI) / 4);
    g.fillRect(-9, -44, 18, 20);
    g.restore();
  }
  g.beginPath(); g.arc(0, 0, 30, 0, 7); g.fill();
  g.globalCompositeOperation = 'destination-out';
  g.beginPath(); g.arc(0, 0, 12, 0, 7); g.fill();
  g.restore();
  // ねじ (右): 丸い頭 + 十字 + 軸ととがった先。
  g.save();
  g.translate(192, 64);
  g.beginPath(); g.arc(0, -26, 22, 0, 7); g.fill();
  g.globalCompositeOperation = 'destination-out';
  g.fillRect(-4, -42, 8, 32);
  g.fillRect(-16, -30, 32, 8);
  g.globalCompositeOperation = 'source-over';
  g.fillRect(-9, -6, 18, 44);
  g.beginPath(); g.moveTo(-9, 38); g.lineTo(9, 38); g.lineTo(0, 52); g.closePath(); g.fill();
  g.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 足もとの影: 濃い中心 → 透明の丸いグラデーション (1 枚 shared)。
function shadowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 8, 64, 64, 64);
  gr.addColorStop(0, 'rgba(60,45,25,0.95)');
  gr.addColorStop(1, 'rgba(60,45,25,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

// おもちゃの形 (build のときだけ)。
function gearGeo(teeth, r0, r1, hole, depth) {
  const shape = new THREE.Shape();
  const pts = [];
  for (let k = 0; k < teeth; k++) {
    const a = (k / teeth) * Math.PI * 2;
    const w = (Math.PI * 2) / teeth;
    pts.push([a + w * 0.1, r0], [a + w * 0.24, r1], [a + w * 0.44, r1], [a + w * 0.58, r0]);
  }
  for (let n = 0; n < pts.length; n++) {
    const x = Math.cos(pts[n][0]) * pts[n][1];
    const y = Math.sin(pts[n][0]) * pts[n][1];
    if (n === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
  }
  shape.closePath();
  const hp = new THREE.Path();
  hp.absarc(0, 0, hole, 0, Math.PI * 2, true);
  shape.holes.push(hp);
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  g.translate(0, 0, -depth / 2);
  return g;
}

// ばね: 立ちのぼるらせん (TubeGeometry)。
class HelixCurve extends THREE.Curve {
  getPoint(t, target = new THREE.Vector3()) {
    const a = t * 5 * Math.PI * 2;
    return target.set(Math.cos(a) * 0.28, t * 0.85, Math.sin(a) * 0.28);
  }
}

// 棚の上のおもちゃ 1 種 (x, y, z は棚板の上)。
function decoPieces(kind, x, y, z) {
  if (kind === 'gear') {
    return [piece(gearGeo(9, 0.5, 0.72, 0.2, 0.22), 0xffc83a, { at: [x, y + 0.72, z] })];
  }
  if (kind === 'spring') {
    return [piece(new THREE.TubeGeometry(new HelixCurve(), 64, 0.07, 6), 0x3f8fe0, { at: [x, y, z] })];
  }
  // 巻いたホース 2 巻。
  return [
    piece(new THREE.TorusGeometry(0.45, 0.11, 8, 20), 0x9a8f80, { at: [x, y + 0.12, z], rot: [Math.PI / 2, 0, 0] }),
    piece(new THREE.TorusGeometry(0.3, 0.09, 8, 18), 0xe8604c, { at: [x + 0.12, y + 0.3, z], rot: [Math.PI / 2, 0, 0] }),
  ];
}

export function buildRacks(group, racks) {
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const crateGeo = new RoundedBoxGeometry(1, 1, 1, 2, 0.07);
  const decalGeo = new THREE.PlaneGeometry(0.9, 0.45);
  const shadowGeo = new THREE.PlaneGeometry(1, 1);
  const decalTex = decalTexture();
  const shadowTex = shadowTexture();
  const list = [];

  for (let i = 0; i < racks.length; i++) {
    const rk = racks[i];
    const rnd = lcg(9000 + i * 131);
    const w = rk.w, d = rk.d;

    // --- 枠: 柱 + 棚板 2 枚 + 補強 (ななめの細い棒)。1 つの InstancedMesh。 ---
    const nx = Math.max(2, Math.round(w / 2.5) + 1);
    const px0 = -w / 2 + 0.08, px1 = w / 2 - 0.08;
    const frameMat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true });
    const frame = new THREE.InstancedMesh(boxGeo, frameMat, nx * 2 + 2 + (nx - 1));
    let n = 0;
    for (let k = 0; k < nx; k++) {
      const x = px0 + (px1 - px0) * (k / (nx - 1));
      for (const zz of [d / 2 - 0.08, -(d / 2 - 0.08)]) {
        put(frame, n++, rk.x + x, 1.5, rk.z + zz, 0, 0, 0, 0.16, 3.0, 0.16, POST);
      }
    }
    for (const by of [1.0, 2.2]) {
      put(frame, n++, rk.x, by, rk.z, 0, 0, 0, w, 0.12, d, BOARD);
    }
    const zb = -(d / 2 - 0.08);   // 補強は奥の列に (ななめ)。
    for (let k = 0; k < nx - 1; k++) {
      const x0 = px0 + (px1 - px0) * (k / (nx - 1));
      const x1 = px0 + (px1 - px0) * ((k + 1) / (nx - 1));
      const len = Math.hypot(x1 - x0, 2.6);
      put(frame, n++, rk.x + (x0 + x1) / 2, 1.5, rk.z + zb,
        0, 0, Math.atan2(2.6, x1 - x0), len, 0.07, 0.07, BRACE);
    }
    group.add(frame);

    // --- 箱: 角丸・10〜14 個・2 段にばらばら。影は箱だけ落とす。 ---
    const nBoxes = 10 + Math.floor(rnd() * 5);
    const boxMat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true });
    const boxes = new THREE.InstancedMesh(crateGeo, boxMat, nBoxes);
    const boxData = [];
    for (let b = 0; b < nBoxes; b++) {
      const level = rnd() < 0.5 ? 0 : 1;
      const s = level ? 0.9 + rnd() * 0.3 : 1.0 + rnd() * 0.5;   // 上の段は小さい方
      const yBase = level ? 2.26 : 1.06;
      const x = -w / 2 + 0.25 + s / 2 + rnd() * Math.max(0, w - 0.5 - s);
      const z = (rnd() - 0.5) * Math.max(0, d - s * 0.8);
      const yaw = (rnd() - 0.5) * 0.3;
      const y = yBase + s / 2;
      put(boxes, b, rk.x + x, y, rk.z + z, 0, yaw, 0, s, s, s,
        BOX_COLORS[Math.floor(rnd() * BOX_COLORS.length)]);
      boxData.push([rk.x + x, y, rk.z + z, s]);
    }
    boxes.castShadow = true;
    group.add(boxes);

    // --- 箱の白い絵 (ねじと歯車): 手前の面 5 番目まで。 ---
    const nDec = Math.min(5, boxData.length);
    const decalMat = new THREE.MeshBasicMaterial({ map: decalTex, transparent: true, depthWrite: false });
    const decals = new THREE.InstancedMesh(decalGeo, decalMat, nDec);
    for (let b = 0; b < nDec; b++) {
      const [x, y, z, s] = boxData[(b * 3 + 1) % boxData.length];
      put(decals, b, x, y, z + s / 2 + 0.03, 0, 0, 0, 1, 1, 1, 0xffffff);
    }
    group.add(decals);

    // --- おもちゃ (ところどころ): 上の棚板の上。 ---
    let decoMat = null;
    const kind = DECO[i];
    if (kind) {
      const pieces = decoPieces(kind, rk.x + (rnd() - 0.5) * (w - 2.4), 2.32, rk.z + (rnd() - 0.5) * 0.4);
      decoMat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true });
      const deco = new THREE.Mesh(join(pieces), decoMat);
      group.add(deco);
    }

    // --- 足もとの影 (濃さ 22%)。 ---
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex, transparent: true, opacity: 0.22, depthWrite: false,
    });
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(rk.x, 0.012, rk.z);
    shadow.scale.set(w + 1.6, d + 1.6, 1);
    shadow.renderOrder = 1;
    group.add(shadow);

    // 濃くする材料の表 (うすく時の倍率つき)。
    const mats = [[frameMat, 1], [boxMat, 1], [decalMat, 1], [shadowMat, 0.22]];
    if (decoMat) mats.push([decoMat, 1]);
    list.push({ rk, op: 1, nBoxes, mats });
  }

  return { list, last: 0 };
}

// 主人公が棚の後ろに来たら、その棚を 0.2 秒で 1 → 0.45 へ (戻るときも同じ速さ)。
export function syncRacks(T, sim, now) {
  const dt = Math.min(0.1, Math.max(0, now - T.last));
  T.last = now;
  const step = dt * (0.55 / 0.2);   // 1 → 0.45 の 0.2 秒
  const p = sim.player;
  for (const r of T.list) {
    const rk = r.rk;
    const dx = Math.max(Math.abs(p.x - rk.x) - rk.w / 2, 0);
    const dz = Math.max(Math.abs(p.z - rk.z) - rk.d / 2, 0);
    const target = p.z < rk.z && Math.hypot(dx, dz) < 4 ? 0.45 : 1;
    if (r.op !== target) {
      r.op += Math.max(-step, Math.min(step, target - r.op));
      for (const [m, base] of r.mats) m.opacity = base * r.op;
    }
  }
}