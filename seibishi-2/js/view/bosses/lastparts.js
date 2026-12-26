// 大かまどの形と煙 (025): build のときだけ作る geometry と色・煙のかたまりのまわりの小道具。
// js/view/bosses/last.js (動き) と js/view/bosses/lastheal.js (直った時の絵) が使う。
// 半径 1・前は +z。丸い箱は RoundedBoxGeometry。頂点色付き (js/view/kit.js の piece/join)。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { piece, join } from '../kit.js';
import { mergeGeoms } from '../geom.js';

export const D = Math.PI / 180;
export const TAU = Math.PI * 2;
export const EYE_X = -46 * D;      // 目が上むきの傾き (白目・ひとみ・まぶた)
export const GOLDEN = 2.399963;    // 紙ふぶきの散り方 (番号から決まる。毎コマ同じ)

export const C_FIRE = 0xffb52e;        // 口の火 (明るさがゆらぐ)
export const C_FIRE_CALM = 0xffe08a;  // 直った時のやさしい黄色

// 使い回しの一時変数 (毎コマ新品を作らない)。
export const _m = new THREE.Matrix4();
export const _q = new THREE.Quaternion();
export const _e = new THREE.Euler();
export const _p = new THREE.Vector3();
export const _s = new THREE.Vector3();
export const _c = new THREE.Color();

export const FOOT_XZ = [[-0.62, 0.45], [0.62, 0.45], [-0.62, -0.50], [0.62, -0.50]];
export const CHIM_XY = [[-0.698, 2.62, -0.42], [0.698, 2.62, -0.42]];  // 煙突の口 (局所)
export const SMOKE_N = 8;
export const CONF_N = 90;
export const PUFF_T = [0.45, 0.85, 1.25];   // 直った時の「ぽっぽっぽっ」

// 煙突から煙 1 個を置く (slot は回す。big は呼びコロの時の大きな煙)。
export function putSmoke(b, e, now, big) {
  const i = b.smokeI = (b.smokeI + 1) % SMOKE_N;
  const mx = CHIM_XY[b.smokeI % 2][0], my = CHIM_XY[b.smokeI % 2][1], mz = CHIM_XY[b.smokeI % 2][2];
  const cs = Math.cos(b.root.rotation.y), sn = Math.sin(b.root.rotation.y);
  const r = e ? e.r : b.lastR;
  b.smkT0[i] = now;
  b.smkX[i] = (e ? e.x : b.lastX) + (mx * cs + mz * sn) * r;
  b.smkY[i] = my * r;
  b.smkZ[i] = (e ? e.z : b.lastZ) + (-mx * sn + mz * cs) * r;
  b.smkBig[i] = big ? 1 : 0;
}

// 煙のかたまりを 1 個更新する (0.3 → 0.7 に広がり、0.9 秒でしぼんで消える)。
export function smokeTick(b, now) {
  for (let i = 0; i < SMOKE_N; i++) {
    const age = now - b.smkT0[i];
    if (b.smkT0[i] > 0 && age >= 0 && age < 0.9) {
      const grow = 0.3 + 0.4 * Math.min(1, age / 0.45);
      const shrink = 1 - Math.max(0, (age - 0.55) / 0.35);
      const s = grow * shrink * (b.smkBig[i] ? 2.2 : 1);
      _p.set(b.smkX[i], b.smkY[i] + age * 0.9, b.smkZ[i]);
      _m.compose(_p, _q.identity(), _s.set(s, s, s));
    } else {
      _m.compose(_p.set(0, -10, 0), _q.identity(), _s.set(0, 0, 0));
    }
    b.smokeIM.setMatrixAt(i, _m);
  }
  b.smokeIM.instanceMatrix.needsUpdate = true;
}
const C_FOOT = 0x5b2a3a;
const C_BODY = 0xe8604c;
const C_BAND = 0x8f2f3a;
const C_RIVET = 0xffd9a0;
const C_MOUTH = 0x5b2a3a;
const C_TOOTH = 0xffe9c2;
const C_WHITE = 0xffffff;
const C_PUPIL = 0x2a2230;
const C_LID = 0xb8321f;
const C_LIDTOP = 0x8f2f3a;
const C_CHIM = 0x6b5a7a;
const C_CHIMBAND = 0xffd02e;
const C_ARM = 0x6b5a7a;
const C_FIST = 0xb8321f;

// 足の 1 本 (丸い箱。4 本は InstancedMesh で置く)。
export function footGeo() {
  return piece(new RoundedBoxGeometry(0.46, 0.42, 0.56, 2, 0.12), C_FOOT);
}

// 炉の体: 朱色の玉 + 腹の帯 + びょう 12 個 (当たった時と体力が半分より下の時だけ色が動く)。
export function bodyGeo() {
  const parts = [
    piece(new THREE.SphereGeometry(1, 22, 16), C_BODY,
      { at: [0, 1.22, 0], scale: [1.0, 1.02, 0.98] }),
    piece(new THREE.CylinderGeometry(1.02, 1.02, 0.15, 22), C_BAND, { at: [0, 0.78, 0] }),
  ];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    parts.push(piece(new THREE.SphereGeometry(0.07, 8, 6), C_RIVET,
      { at: [Math.sin(a) * 1.02, 0.78, Math.cos(a) * 1.02] }));
  }
  return join(parts);
}

// 白目 2 つ (普通の顔と直った顔で共用する)。
function whiteParts() {
  const parts = [];
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? -1 : 1;
    parts.push(piece(new THREE.SphereGeometry(1, 14, 10), C_WHITE,
      { at: [s * 0.36, 1.92, 0.58], rot: [EYE_X, 0, 0], scale: [0.32, 0.32, 0.14] }));
  }
  return parts;
}

// 顔の静かな部品: 口のわく・歯 4 本・白目 2・ひとみ 2 (まぶたは別に動く)。
export function faceGeo() {
  const parts = [
    piece(new RoundedBoxGeometry(1.12, 0.62, 0.30, 2, 0.14), C_MOUTH, { at: [0, 0.98, 0.88] }),
  ];
  for (let i = 0; i < 4; i++) {
    const x = i % 2 ? 0.38 : 0.13;
    parts.push(piece(new THREE.BoxGeometry(0.09, 0.44, 0.08), C_TOOTH,
      { at: [i < 2 ? -x : x, 0.98, 1.08] }));
  }
  parts.push(...whiteParts());
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? -1 : 1;
    parts.push(piece(new THREE.SphereGeometry(1, 12, 8), C_PUPIL,
      { at: [s * 0.32, 1.98, 0.67], rot: [EYE_X, 0, 0], scale: [0.15, 0.17, 0.08] }));
  }
  return join(parts);
}

// 直った時の顔 (025b): 白目 2 つは残して、ひとみの代わりににっこり弧 ⌒ 2 つ、
// 口はにっこり (両はしが上がる ⌣)。弧の太さは白目の半径の 0.28 倍 (0.32 × 0.28 ≈ 0.09)。
// 弧は白目の前の上の面に、白目と同じ向き (EYE_X) で置く (上から見てよく見える)。
// last.js が直って 0.35 秒の時に geometry を差し替え、hide() で戻す。
export function happyFaceGeo() {
  const parts = whiteParts();
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? -1 : 1;
    parts.push(piece(new THREE.TorusGeometry(0.17, 0.32 * 0.28, 6, 14, Math.PI), C_PUPIL,
      { at: [s * 0.36, 1.96, 0.74], rot: [EYE_X, 0, 0] }));
  }
  // にっこりの口: 円の下半分 (⌣。両はしが上がる)。口の火 (z 0.98〜1.08) の前に置く。
  parts.push(piece(new THREE.TorusGeometry(0.42, 0.10, 6, 16, Math.PI), C_MOUTH,
    { at: [0, 1.14, 1.08], rot: [0, 0, Math.PI] }));
  return join(parts);
}

// まぶた 2 つ (コロと同じ作り: 球の上の方だけ)。まん中が低くなるよう z に ±16 度
// (x の符号と同じ符号。内側 = まん中側が下がり、怒った目になる)。1 つの mesh で動く。
export function lidGeo() {
  const parts = [];
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? -1 : 1;
    parts.push(piece(
      new THREE.SphereGeometry(1, 16, 8, 0, TAU, 0, Math.PI * 0.40), C_LID,
      { at: [s * 0.36, 1.92, 0.58], rot: [EYE_X, 0, s * 16 * D], scale: [0.36, 0.36, 0.20] }));
  }
  return join(parts);
}

// 頭のふた (ひもは pivot が後ろのふち。last.js が rotation.x で開ける)。
export function headLidGeo() {
  return piece(new THREE.CylinderGeometry(0.52, 0.52, 0.16, 18), C_LIDTOP);
}

// 煙突 2 本 (外へ 12 度。口に黄色い帯)。
export function chimneyGeo() {
  const parts = [];
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? -1 : 1;
    const rot = [0, 0, -s * 12 * D];
    parts.push(piece(new THREE.CylinderGeometry(0.22, 0.18, 0.75, 12), C_CHIM,
      { at: [s * 0.62, 2.20, -0.42], rot }));
    parts.push(piece(new THREE.CylinderGeometry(0.235, 0.235, 0.09, 12), C_CHIMBAND,
      { at: [s * 0.62 + s * 0.078, 2.20 + 0.367, -0.42], rot }));
  }
  return join(parts);
}

// 腕 1 本 (side = ±1): 肩 (±1.05, 1.25, 0.15) から外へ下り、こぶし (±1.42, 0.95, 0.40)。
// 肩の位置を原点にした局所座標で作る (腕の group がここから振れる)。
export function armGeo(side) {
  const s = side;
  // 肩 → こぶしの向き (0.37, -0.30, 0.25) へ円柱の軸 (+y) を向ける Euler (XYZ)。
  const rot = [140.2 * D, 0, -s * 43.5 * D];
  return join([
    piece(new THREE.CylinderGeometry(0.13, 0.13, 0.55, 10), C_ARM,
      { at: [s * 0.185, -0.15, 0.125], rot }),
    piece(new THREE.SphereGeometry(0.40, 12, 10), C_FIST,
      { at: [s * 0.37, -0.30, 0.25] }),
  ]);
}

// 「きらっ」の星 (midparts と同じ: 先の 4 つの細い星)。
export function starGeo() {
  return mergeGeoms([
    { g: new THREE.BoxGeometry(1, 0.12, 0.03) },
    { g: new THREE.BoxGeometry(1, 0.12, 0.03), m: new THREE.Matrix4().makeRotationZ(Math.PI / 2) },
  ]);
}