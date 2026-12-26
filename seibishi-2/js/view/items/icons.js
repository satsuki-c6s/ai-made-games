// 中身の絵 (051c): アイテムの箱の上に浮べる、中身の形の絵。
// itemParts(id) = kit.js の piece を並べた表。座標はまん中が (0,0,0)・単位メートル・
//   y が上。角度は度で書いて、ここでラジアンに直す。表に無い id は pump の形。
// js/view/crates.js が build のときだけ join して束 (Batch) にする。毎コマでは作らない。
// 小さい物 (稲妻・みぞ・ねじの輪・細い柱) はふちに入れない (line: false)。
import * as THREE from 'three';
import { piece } from '../kit.js';

const D2R = Math.PI / 180;

// 押し出しポンプ: 青い球 3 つ。
function pumpParts() {
  return [
    piece(new THREE.SphereGeometry(0.20, 12, 8), 0x35a8f0, { at: [0, 0.04, 0] }),
    piece(new THREE.SphereGeometry(0.14, 10, 7), 0x6cc4ff, { at: [-0.25, -0.06, 0] }),
    piece(new THREE.SphereGeometry(0.14, 10, 7), 0x6cc4ff, { at: [0.25, -0.06, 0] }),
  ];
}

// 予備電池: 黄色い円柱 + 上の銀のふちと端子 + 稲妻 (前と裏にも)。
function batteryParts() {
  const parts = [
    piece(new THREE.CylinderGeometry(0.18, 0.18, 0.46, 16), 0xffe14d, { at: [0, -0.04, 0] }),
    piece(new THREE.CylinderGeometry(0.185, 0.185, 0.10, 16), 0xd5dbe3, { at: [0, 0.24, 0] }),
    piece(new THREE.CylinderGeometry(0.07, 0.07, 0.08, 12), 0xd5dbe3, { at: [0, 0.33, 0] }),
  ];
  for (let k = 0; k < 2; k++) {
    const z = k === 0 ? 0.18 : -0.18;
    parts.push(piece(new THREE.BoxGeometry(0.09, 0.22, 0.03), 0x2a2230,
      { at: [-0.03, 0.04, z], rot: [0, 0, -28 * D2R], line: false }));
    parts.push(piece(new THREE.BoxGeometry(0.09, 0.22, 0.03), 0x2a2230,
      { at: [0.03, -0.12, z], rot: [0, 0, -28 * D2R], line: false }));
  }
  return parts;
}

// 吸い寄せ缶: 下向きの半分の輪 + 両側の赤い柱と銀のふち。
function magcanParts() {
  const parts = [
    piece(new THREE.TorusGeometry(0.20, 0.09, 8, 14, Math.PI), 0xff5a4d,
      { at: [0, -0.04, 0], rot: [0, 0, 180 * D2R] }),
  ];
  for (let i = 0; i < 2; i++) {
    const x = i === 0 ? -0.20 : 0.20;
    parts.push(piece(new THREE.CylinderGeometry(0.09, 0.09, 0.18, 12), 0xff5a4d, { at: [x, 0.05, 0] }));
    parts.push(piece(new THREE.CylinderGeometry(0.095, 0.095, 0.10, 12), 0xe9edf2, { at: [x, 0.19, 0] }));
  }
  return parts;
}

// 金のねじ: 六角の頭 + みぞ + 太い軸 + 下向きの先 + ねじの輪 3 つ (横向き)。
function goldscrewParts() {
  const parts = [
    piece(new THREE.CylinderGeometry(0.24, 0.24, 0.14, 6), 0xffc93c, { at: [0, 0.22, 0] }),
    piece(new THREE.BoxGeometry(0.30, 0.03, 0.06), 0xa86a00, { at: [0, 0.30, 0], line: false }),
    piece(new THREE.BoxGeometry(0.06, 0.03, 0.30), 0xa86a00, { at: [0, 0.30, 0], line: false }),
    piece(new THREE.CylinderGeometry(0.11, 0.09, 0.36, 14), 0xffb21a, { at: [0, -0.03, 0] }),
    piece(new THREE.ConeGeometry(0.09, 0.14, 14), 0xffb21a,
      { at: [0, -0.28, 0], rot: [180 * D2R, 0, 0] }),
  ];
  const RY = [0.08, -0.03, -0.14];
  for (let i = 0; i < 3; i++) {
    parts.push(piece(new THREE.TorusGeometry(0.115, 0.02, 8, 14), 0xd98a00,
      { at: [0, RY[i], 0], rot: [90 * D2R, 0, 0], line: false }));
  }
  return parts;
}

// 非常ベル: 朱色の半球 2 つ + 銀の土台と柱 + 黄色い球。
function bellParts() {
  return [
    piece(new THREE.SphereGeometry(0.19, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0xff5a4d,
      { at: [-0.18, -0.02, 0] }),
    piece(new THREE.SphereGeometry(0.19, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0xff5a4d,
      { at: [0.18, -0.02, 0] }),
    piece(new THREE.BoxGeometry(0.70, 0.07, 0.22), 0xd5dbe3, { at: [0, -0.07, 0] }),
    piece(new THREE.CylinderGeometry(0.025, 0.025, 0.22, 8), 0xd5dbe3,
      { at: [0, 0.10, 0], line: false }),
    piece(new THREE.SphereGeometry(0.075, 10, 7), 0xffd02e, { at: [0, 0.24, 0] }),
  ];
}

// 鉄かぶと: 銀の半球 + つば + 前から後ろへまたぐ橙の輪 + てっぺんのとげ。
function helmetParts() {
  return [
    piece(new THREE.SphereGeometry(0.28, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), 0xd5dbe3,
      { at: [0, -0.06, 0] }),
    piece(new THREE.CylinderGeometry(0.35, 0.35, 0.05, 20), 0xb7c0cc, { at: [0, -0.08, 0] }),
    piece(new THREE.TorusGeometry(0.285, 0.035, 8, 14, Math.PI), 0xff8a2a,
      { at: [0, -0.06, 0], rot: [0, 90 * D2R, 0] }),
    piece(new THREE.ConeGeometry(0.06, 0.14, 12), 0xff8a2a, { at: [0, 0.28, 0] }),
  ];
}

// フォークリフト (053b): 上から見た黄色い車 (車体 + つめ 2 本)。
function liftParts() {
  return [
    // 車体 (黄)。
    piece(new THREE.BoxGeometry(0.44, 0.16, 0.46), 0xffb21a, { at: [0, 0, -0.10] }),
    // 横の帯 (クリーム) と 座席 (濃い色)。
    piece(new THREE.BoxGeometry(0.46, 0.10, 0.12), 0xfff3d6, { at: [0, 0.04, -0.10], line: false }),
    piece(new THREE.BoxGeometry(0.20, 0.14, 0.16), 0x2a2230, { at: [0, 0.06, -0.24], line: false }),
    // つめの台 (黄) と つめ 2 本 (銀)。
    piece(new THREE.BoxGeometry(0.46, 0.12, 0.08), 0xffd02e, { at: [0, 0, 0.17] }),
    piece(new THREE.BoxGeometry(0.07, 0.06, 0.30), 0xd5dbe3, { at: [-0.13, -0.02, 0.36] }),
    piece(new THREE.BoxGeometry(0.07, 0.06, 0.30), 0xd5dbe3, { at: [0.13, -0.02, 0.36] }),
  ];
}

// id → 部品の表。表に無い id は pump の形。
const MAKERS = {
  pump: pumpParts, battery: batteryParts, magcan: magcanParts,
  goldscrew: goldscrewParts, bell: bellParts, helmet: helmetParts, lift: liftParts,
};

export const ICON_IDS = ['pump', 'battery', 'magcan', 'goldscrew', 'bell', 'helmet', 'lift'];

export function itemParts(id) {
  const make = MAKERS[id] || pumpParts;
  return make();
}