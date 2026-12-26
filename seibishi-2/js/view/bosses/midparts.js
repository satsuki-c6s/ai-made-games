// つかみクレーンの形 (024): build のときだけ作る geometry と色 (js/view/bosses/mid.js が使う)。
// 半径 1・前は +z。丸い箱は RoundedBoxGeometry。頂点色付き (js/view/kit.js の piece/join)。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { piece, join } from '../kit.js';
import { mergeGeoms } from '../geom.js';

export const D = Math.PI / 180;
export const TAU = Math.PI * 2;
export const EYE_X = -46 * D;      // 目が上むきの傾き (白目・ひとみ・まぶた・にっこり弧)
export const GOLDEN = 2.399963;    // 紙ふぶきの散り方 (番号から決まる。毎コマ同じ)

export const C_BEACON = 0xff5a3c;
const C_TRACK = 0x3a3140, C_WHEEL = 0xffd02e, C_BASE = 0x6b5a7a, C_BODY = 0xff9f1c;
const C_STRIPE = 0x2a2230, C_HEAD = 0xffb84d, C_CLAW = 0xdfe7ef;
const C_DARK = 0x2a2230, C_LID = 0xd9780a;

// 足 (動かない): キャタピラの丸い箱 2 つ + 丸 8 つ (軸 x)。
export function feetGeo() {
  const parts = [];
  for (let i = 0; i < 2; i++) {
    const sx = i === 0 ? -0.78 : 0.78;
    parts.push(piece(new RoundedBoxGeometry(0.55, 0.55, 2.0, 2, 0.24), C_TRACK,
      { at: [sx, 0.28, 0] }));
    for (let j = 0; j < 4; j++) {
      const z = [-0.66, -0.22, 0.22, 0.66][j];
      parts.push(piece(new THREE.CylinderGeometry(0.17, 0.17, 0.6, 10), C_WHEEL,
        { at: [sx, 0.28, z], rot: [0, 0, Math.PI / 2] }));
    }
  }
  return join(parts);
}

// 体 (上下にはねる): 台・胴・おもり (斜めの帯 3 本)・頭・大きな白目・肩の玉。
export function bodyGeo() {
  const parts = [
    piece(new THREE.CylinderGeometry(0.72, 0.72, 0.24, 14), C_BASE, { at: [0, 0.62, 0] }),
    piece(new RoundedBoxGeometry(1.45, 0.95, 1.35, 2, 0.22), C_BODY, { at: [0, 1.18, -0.08] }),
    piece(new RoundedBoxGeometry(1.30, 0.62, 0.42, 2, 0.08), C_WHEEL, { at: [0, 1.10, -0.90] }),
  ];
  for (let i = 0; i < 3; i++) {
    parts.push(piece(new THREE.BoxGeometry(0.10, 0.80, 0.46), C_STRIPE,
      { at: [(i - 1) * 0.40, 1.10, -0.90], rot: [0, 0, Math.PI / 4] }));
  }
  parts.push(piece(new THREE.SphereGeometry(1, 16, 12), C_HEAD,
    { at: [0, 1.88, 0.05], scale: [0.66, 0.58, 0.62] }));
  parts.push(piece(new THREE.SphereGeometry(1, 14, 10), 0xffffff,
    { at: [0, 2.16, 0.46], rot: [EYE_X, 0, 0], scale: [0.46, 0.46, 0.18] }));
  parts.push(piece(new THREE.SphereGeometry(0.30, 12, 10), C_BASE, { at: [-0.98, 1.55, 0.15] }));
  parts.push(piece(new THREE.SphereGeometry(0.30, 12, 10), C_BASE, { at: [0.98, 1.55, 0.15] }));
  return join(parts);
}

// 目の暗い部分 (ひとみ + まぶた)。直った時 (にっこり) はこれを消して arc を出す。
export function faceGeo() {
  return join([
    piece(new THREE.SphereGeometry(1, 12, 8), C_DARK,
      { at: [0, 2.25, 0.57], rot: [EYE_X, 0, 0], scale: [0.22, 0.24, 0.10] }),
    piece(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.40), C_LID,
      { at: [0, 2.16, 0.46], rot: [EYE_X, 0, 0], scale: [0.52, 0.52, 0.28] }),
  ]);
}

// にっこり目 (kinds の happy と同じ作り方): 白目の上の下向きの弧 ⌒。
// 弧の太さは目の半径の 0.28 倍 (025a: 0.46 × 0.28 ≈ 0.129。前は 0.09 でした)。
export function arcGeo() {
  return join([
    piece(new THREE.TorusGeometry(0.30, 0.46 * 0.28, 6, 14, Math.PI), C_DARK,
      { at: [0, 2.20, 0.62], rot: [EYE_X, 0, 0] }),
  ]);
}

// 腕の棒 (肩から前へ)。
export function rodGeo() {
  return join([
    piece(new RoundedBoxGeometry(0.30, 0.30, 1.35, 2, 0.10), C_BODY, { at: [0, 0, 0.75] }),
  ]);
}

// つめ 1 本。
export function clawGeo() {
  return join([
    piece(new RoundedBoxGeometry(0.17, 0.17, 0.62, 2, 0.06), C_CLAW),
  ]);
}

// 角 2 本 (黄色い回転灯。1 秒に 1.5 回明るくなる)。
export function beaconGeo() {
  return join([
    piece(new THREE.SphereGeometry(0.15, 10, 8), C_BEACON, { at: [-0.52, 2.30, -0.15] }),
    piece(new THREE.SphereGeometry(0.15, 10, 8), C_BEACON, { at: [0.52, 2.30, -0.15] }),
  ]);
}

// 「きらっ」の星 (fixed.js と同じ: 先の 4 つの細い星)。
export function starGeo() {
  return mergeGeoms([
    { g: new THREE.BoxGeometry(1, 0.12, 0.03) },
    { g: new THREE.BoxGeometry(1, 0.12, 0.03), m: new THREE.Matrix4().makeRotationZ(Math.PI / 2) },
  ]);
}
