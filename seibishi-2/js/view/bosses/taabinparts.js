// 大タービンの形と風 (071): build のときだけ作る geometry と色・
// 風の線・雲・尾と土けむり・紙ふぶきのまわりの小道具。
// js/view/bosses/taabin.js (動き) と js/view/bosses/taabinheal.js (直った時の絵) が使う。
// 半径 1・前は +z。丸い箱は RoundedBoxGeometry。頂点色付き (js/view/kit.js の piece/join)。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { piece, join } from '../kit.js';
import { mergeGeoms } from '../geom.js';

export const D = Math.PI / 180;
export const TAU = Math.PI * 2;
export const EYE_X = -40 * D;      // 目が上むきの傾き (白目・ひとみ・まぶた)
export const GOLDEN = 2.399963;    // 散り方 (番号から決まる。毎コマ同じ)

export const C_FOOT = 0x3a3140;    // 足 3 本
export const C_BODY = 0x8a5cf0;    // 体 (紫。当たった時 1.15 倍)
export const C_BAND = 0xffd02e;    // 体の帯
export const C_FRAME = 0xfff3d6;   // 上の枠
export const C_BLADE = 0x5fd0f0;   // 羽根 (水色と白を 1 枚おき)
export const C_WHITE = 0xffffff;
export const C_HUB = 0xff8a1f;     // 羽根のまん中
export const C_PUPIL = 0x2a2230;   // ひとみ・口
export const C_LID = 0x5a34b8;     // まぶた
export const C_PLATE = 0xc8b4ff;   // 口中のうすい横の板
export const C_CHEEK = 0xff9fd0;   // ほっぺ
export const C_DUST = 0x9a8a7a;    // こまの土けむり

// 使い回しの一時変数 (毎コマ新品を作らない)。
export const _m = new THREE.Matrix4();
export const _q = new THREE.Quaternion();
export const _e = new THREE.Euler();
export const _p = new THREE.Vector3();
export const _s = new THREE.Vector3();
export const _c = new THREE.Color();
export const _v = new THREE.Vector3();
export const _xa = new THREE.Vector3(1, 0, 0);   // 風の線の向き (setFromUnitVectors の元)

export const LEG_N = 3;
export const BLADE_N = 6;
export const WIND_N = 24;          // 吸う時の風の線
export const RING_N = 3;           // ふき飛ばす時の白い風の輪
export const CLOUD_N = 10;         // ふき飛ばす時の丸い雲
export const TRAIL_N = 16;         // こまの紫と白の風の尾
export const DUST_N = 10;          // こまの土けむり
export const PETAL_N = 24;         // 直った時に舞い上がる色の紙
export const CONF_N = 90;          // 「きらっ」の紙ふぶき
export const CONF_COLORS = [0x5fd0f0, 0xffffff, 0xffd02e, 0xff9fd0, 0x8a5cf0, 0xff8a1f];

// 足の場所 (半径 0.72 の円の上・120 度ずつ。前は +z)。
export const FOOT_XZ = [];
for (let i = 0; i < LEG_N; i++) {
  const a = (i / LEG_N) * TAU;
  FOOT_XZ.push([Math.sin(a) * 0.72, Math.cos(a) * 0.72]);
}

// 足 1 本 (太い丸い箱 0.34 × 0.34 × 0.62。3 本は InstancedMesh で置く)。
export function footGeo() {
  return piece(new RoundedBoxGeometry(0.34, 0.34, 0.62, 2, 0.12), C_FOOT);
}

// 体: 平たい丸 (球 半径 1.0・たて 0.62 倍) + 帯 (輪 半径 1.02・はば 0.16)。
export function bodyGeo() {
  return join([
    piece(new THREE.SphereGeometry(1, 22, 16), C_BODY,
      { at: [0, 0.95, 0], scale: [1.0, 0.62, 1.0] }),
    piece(new THREE.TorusGeometry(1.02, 0.08, 8, 26), C_BAND,
      { at: [0, 0.90, 0], rot: [Math.PI / 2, 0, 0] }),
  ]);
}

// 上の枠 (太い輪 半径 0.72・太さ 0.11。目より後ろ)。
export function frameGeo() {
  return piece(new THREE.TorusGeometry(0.72, 0.055, 8, 26), C_FRAME,
    { at: [0, 1.46, -0.16], rot: [Math.PI / 2, 0, 0] });
}

// 羽根 1 枚 (ねじれた板 0.62 × 0.06 × 0.28。外が丸い)。
// 長い軸 (x) のまわりに u 比例でねじり、外はし (|u| = 1) ほど z をしぼめて丸くする。
export function bladeGeo(color) {
  const g = new THREE.BoxGeometry(0.62, 0.06, 0.28, 6, 1, 2);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const u = x / 0.31;                       // -1〜1
    const zz = z * (1 - 0.35 * u * u);        // 外が丸い
    const a = u * 0.5;                        // ねじり
    const c = Math.cos(a), s = Math.sin(a);
    pos.setY(i, y * c - zz * s);
    pos.setZ(i, y * s + zz * c);
  }
  g.computeVertexNormals();
  return piece(g, color);
}

// 羽根のまん中 (半球 半径 0.24)。
export function hubGeo() {
  return piece(new THREE.SphereGeometry(0.24, 14, 8, 0, TAU, 0, Math.PI / 2), C_HUB,
    { at: [0, 1.60, -0.16] });
}

// 白目 2 つ (球 (0.27, 0.30, 0.12)・x に -40 度)。
export function whiteGeo() {
  const parts = [];
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? -1 : 1;
    parts.push(piece(new THREE.SphereGeometry(1, 14, 10), C_WHITE,
      { at: [s * 0.32, 1.12, 0.86], rot: [EYE_X, 0, 0], scale: [0.27, 0.30, 0.12] }));
  }
  return join(parts);
}

// ひとみ 2 つ (コロと同じ作り。白目と同じ場所・同じ向きの、少し小さい球)。
// まん中 (0, 1.12, 0.86) を原点にした局所座標で作る (こまの時に group がぐるぐる回す為)。
export function pupilGeo() {
  const parts = [];
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? -1 : 1;
    parts.push(piece(new THREE.SphereGeometry(1, 12, 8), C_PUPIL,
      { at: [s * 0.32, 0.055, 0.085], scale: [0.13, 0.15, 0.07] }));
  }
  return join(parts);
}

// まぶた 2 つ (球の上の方だけ。まん中が低くなるよう z に ±16 度。1 つの mesh で動く)。
export function lidGeo() {
  const parts = [];
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? -1 : 1;
    parts.push(piece(
      new THREE.SphereGeometry(1, 16, 8, 0, TAU, 0, Math.PI * 0.40), C_LID,
      { at: [s * 0.32, 1.12, 0.86], rot: [EYE_X, 0, s * 16 * D], scale: [0.30, 0.33, 0.17] }));
  }
  return join(parts);
}

// 口 (よこ長の丸い口 はば 0.7 + 中にうすい横の板 3 枚)。
// 口の中 (0, 0, 0) を原点にした局所座標で作る (吸う時に mesh が 1.6 倍に開く為)。
export function mouthGeo() {
  const parts = [
    piece(new THREE.SphereGeometry(1, 16, 12), C_PUPIL, { scale: [0.35, 0.17, 0.10] }),
  ];
  for (let i = 0; i < 3; i++) {
    parts.push(piece(new THREE.BoxGeometry(0.44, 0.035, 0.05), C_PLATE,
      { at: [0, (i - 1) * 0.075, 0.075] }));
  }
  return join(parts);
}

// ほっぺ (平たい丸 2 つ)。
export function cheekGeo() {
  const parts = [];
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? -1 : 1;
    parts.push(piece(new THREE.SphereGeometry(1, 12, 8), C_CHEEK,
      { at: [s * 0.66, 0.86, 0.72], scale: [0.15, 0.15, 0.06] }));
  }
  return join(parts);
}

// 直った時にっこりの弧 ⌒ 2 つ (太さは白目の半径の 0.28 倍。0.27 × 0.28 ≈ 0.076)。
export function happyGeo() {
  const parts = [];
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? -1 : 1;
    parts.push(piece(new THREE.TorusGeometry(0.15, 0.27 * 0.28, 6, 14, Math.PI), C_PUPIL,
      { at: [s * 0.32, 1.14, 0.90], rot: [EYE_X, 0, 0] }));
  }
  return join(parts);
}

// 「きらっ」の星 (lastparts と同じ: 先の 4 つの細い星)。
export function starGeo() {
  return mergeGeoms([
    { g: new THREE.BoxGeometry(1, 0.12, 0.03) },
    { g: new THREE.BoxGeometry(1, 0.12, 0.03), m: new THREE.Matrix4().makeRotationZ(Math.PI / 2) },
  ]);
}

// 吸う時の床のうずの輪 (半径 2.4 → 5.8 の 2 回巻きの管。うすい水色)。
export function suckSpiralGeo() {
  const pts = [];
  for (let i = 0; i <= 40; i++) {
    const u = i / 40;
    const a = u * TAU * 2;
    const rad = 2.4 + 3.4 * u;
    pts.push(new THREE.Vector3(Math.cos(a) * rad, 0, Math.sin(a) * rad));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.07, 5, false);
}

// 吸う: 白と水色の風の線 24 本がうずを巻いて口へ流れる
// (半径 15 → 2・濃さ 45% は材料側。mx/my/mz は口の world の位置)。
export function windTick(b, ex, ez, mx, my, mz, now) {
  for (let i = 0; i < WIND_N; i++) {
    const u = (now * 0.5 + i / WIND_N) % 1;
    const rad = 15 - 13 * u;
    const a = i * GOLDEN + u * TAU * 1.6;
    _p.set(ex + Math.cos(a) * rad, 3.0 - 1.3 * u, ez + Math.sin(a) * rad);
    _v.set(mx - _p.x, my - _p.y, mz - _p.z);
    if (_v.lengthSq() > 1e-9) _q.setFromUnitVectors(_xa, _v.normalize());
    _m.compose(_p, _q, _s.set(1.1, 1, 1));
    b.windIM.setMatrixAt(i, _m);
  }
  b.windIM.instanceMatrix.needsUpdate = true;
}

// ふき飛ばす: 円の外へ白い風の輪 3 本と丸い雲 10 が一気に広がる (u 0〜1。0.8 秒)。
export function blowTick(b, ex, ez, r, u) {
  for (let k = 0; k < RING_N; k++) {
    const ring = b.rings[k];
    const uk = (u - k * 0.14) / 0.72;
    if (uk <= 0 || uk >= 1) { ring.visible = false; continue; }
    ring.visible = true;
    const s = r * (1.2 + 6.5 * uk);
    ring.position.set(ex, 1.1 * r, ez);
    ring.scale.set(s, s, s);
    ring.material.opacity = 0.75 * (1 - uk);
  }
  for (let i = 0; i < CLOUD_N; i++) {
    const a = i * GOLDEN;
    const dist = r * (1.2 + 6.0 * u);
    _p.set(ex + Math.cos(a) * dist,
      (0.5 + 0.35 * (i % 3)) * r + u * 0.6,
      ez + Math.sin(a) * dist);
    const s = r * (0.25 + 0.30 * u) * (1 - 0.3 * u);
    _m.compose(_p, _q.identity(), _s.set(s, s, s));
    b.cloudIM.setMatrixAt(i, _m);
  }
  b.cloudIM.material.opacity = 0.55 * (1 - u);
  b.cloudIM.instanceMatrix.needsUpdate = true;
}

// こまの紫と白の風の尾 1 個を置く (slot は回す)。
export function putTrail(b, x, y, z, now, purple) {
  const i = b.trailI = (b.trailI + 1) % TRAIL_N;
  b.trlT0[i] = now;
  b.trlX[i] = x; b.trlY[i] = y; b.trlZ[i] = z;
  b.trailIM.setColorAt(i, _c.setHex(purple ? C_BODY : C_WHITE));
  if (b.trailIM.instanceColor != null) b.trailIM.instanceColor.needsUpdate = true;
}
export function trailTick(b, now) {
  for (let i = 0; i < TRAIL_N; i++) {
    const age = now - b.trlT0[i];
    if (b.trlT0[i] > 0 && age >= 0 && age < 0.5) {
      const k = 1 - age / 0.5;
      const s = 0.30 * (0.5 + 0.5 * k);
      _p.set(b.trlX[i], b.trlY[i] + age * 0.8, b.trlZ[i]);
      _m.compose(_p, _q.identity(), _s.set(s, s, s));
    } else {
      _m.compose(_p.set(0, -10, 0), _q.identity(), _s.set(0, 0, 0));
    }
    b.trailIM.setMatrixAt(i, _m);
  }
  b.trailIM.instanceMatrix.needsUpdate = true;
}

// こまの土けむり 1 個を置く (slot は回す)。
export function putDust(b, x, y, z, now) {
  const i = b.dustI = (b.dustI + 1) % DUST_N;
  b.dusT0[i] = now;
  b.dusX[i] = x; b.dusY[i] = y; b.dusZ[i] = z;
}
export function dustTick(b, now) {
  for (let i = 0; i < DUST_N; i++) {
    const age = now - b.dusT0[i];
    if (b.dusT0[i] > 0 && age >= 0 && age < 0.7) {
      const grow = 0.25 + 0.45 * Math.min(1, age / 0.3);
      const shrink = 1 - Math.max(0, (age - 0.4) / 0.3);
      const s = grow * shrink;
      _p.set(b.dusX[i], b.dusY[i] + age * 0.7, b.dusZ[i]);
      _m.compose(_p, _q.identity(), _s.set(s, s, s));
    } else {
      _m.compose(_p.set(0, -10, 0), _q.identity(), _s.set(0, 0, 0));
    }
    b.dustIM.setMatrixAt(i, _m);
  }
  b.dustIM.instanceMatrix.needsUpdate = true;
}

// 直った時 (0.35〜1.85 秒): 花びらのように色の紙が舞い上がる。
export function petalTick(b, d, t) {
  const on = t >= 0.35 && t < 1.85;
  b.petalIM.count = on ? PETAL_N : 0;
  if (!on) return;
  for (let i = 0; i < PETAL_N; i++) {
    const pt = t - 0.35 - (i % 8) * 0.13;
    if (pt <= 0 || pt >= 1.5) {
      _m.compose(_p.set(0, -10, 0), _q.identity(), _s.set(0, 0, 0));
      b.petalIM.setMatrixAt(i, _m);
      continue;
    }
    const a = i * GOLDEN + pt * 2.5;
    const rad = d.r * (0.6 + 0.12 * (i % 4)) + pt * 0.8;
    _p.set(d.x + Math.cos(a) * rad,
      d.r * (1.5 + 0.1 * (i % 3)) + pt * 1.9,
      d.z + Math.sin(a) * rad);
    _e.set(pt * 4, a, pt * 3);
    _q.setFromEuler(_e);
    const s = d.r * 0.5;
    _m.compose(_p, _q, _s.set(s, s, s));
    b.petalIM.setMatrixAt(i, _m);
  }
  b.petalIM.instanceMatrix.needsUpdate = true;
}