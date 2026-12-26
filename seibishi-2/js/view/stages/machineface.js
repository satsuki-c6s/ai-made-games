// じどう修理機の顔 (064a): 南の面 (z の大きい方) に向ける部品と動き。
// カメラはいつも南 (z の大きい方)・ななめ上 55 度から見ます。見えるのは「上の面」と
// 「南の面」だけです。なので、目・ほっぺ・数の板は南を向きます。
// robot: 横の入口から入る → 南の面の大きな丸い窓 (洗たく機のような) の中でくるくる回る →
// にっこりして屋根から飛び出す (回りは machine.js の rollBatch)。
// ここの物は回さない face の組 (場所 = 機械のまん中・rotation 0) に入れます。
// s = 入口の向き (m 0 は -1・m 1 は +1)。場所は機械のまん中からの (x, y, z)。
import * as THREE from 'three';
import { piece, join, shell, lineMat } from '../kit.js';
import { C_CHEEK, eyeGeo, eyeHappyGeo } from './machineparts.js';

const D = Math.PI / 180;
const C_ORANGE = 0xff8a1f;   // ひさし
const C_WHITE = 0xfff6e4;    // 窓の輪・煙突・ひさしのふちの白い線
const C_GLASS = 0xc9eefc;    // 窓のガラス
const C_POST = 0xc9c2d4;     // 数の板の柱
const C_DARK = 0x2a2230;     // 数の板のふち

// 数の板 (2.8 × 0.85・厚さ 0.12。カメラの方へ 40 度かたむける)。2 台で共用。
// ふちは濃い箱 (厚さ 0.10・少し大きい) がうしろから縁を見せる (faceStaticGeo)。
const plateG = new THREE.BoxGeometry(2.8, 0.85, 0.12);
plateG.rotateX(-40 * D);

// 窓の光 (ガラスの左上に、白い弓の形)。
const glintG = new THREE.TorusGeometry(0.38, 0.08, 6, 12, 1.3);
glintG.rotateZ(1.9);

// 顔の静的な物: ひさし (橙 + ふちの白い線)・ほっぺ・煙突・柱・数の板のふち。
// 1 つの geometry (頂点色)。
function faceStaticGeo(s) {
  const box = new THREE.BoxGeometry(1, 1, 1);
  const cheek = new THREE.CircleGeometry(0.27, 14);
  const post = new THREE.CylinderGeometry(0.07, 0.07, 0.55, 8);
  return join([
    piece(box, C_ORANGE, { at: [s * 2.4, 2.25, 0], scale: [1.0, 0.24, 4.2] }),
    piece(box, C_WHITE, { at: [s * 2.4, 2.25, 0], scale: [1.08, 0.16, 4.28] }),
    piece(cheek, C_CHEEK, { at: [-1.45, 2.0, 2.43], line: false }),
    piece(cheek, C_CHEEK, { at: [1.45, 2.0, 2.43], line: false }),
    piece(new THREE.CylinderGeometry(0.16, 0.16, 1.0, 10), C_WHITE, { at: [s * -1.4, 3.2, -1.6] }),
    piece(post, C_POST, { at: [-0.9, 3.3, -0.55] }),
    piece(post, C_POST, { at: [0.9, 3.3, -0.55] }),
    piece(box, C_DARK, { at: [0, 3.75, -0.7], rot: [-40 * D, 0, 0], scale: [2.88, 0.93, 0.10] }),
  ]);
}

// 1 台分の顔を作る。parent = 場所の group。plate = makePlate() の物。
export function buildFace(parent, s, plate) {
  const face = new THREE.Group();
  const stat = new THREE.Mesh(faceStaticGeo(s),
    new THREE.MeshLambertMaterial({ vertexColors: true }));
  stat.castShadow = true;
  stat.receiveShadow = true;
  face.add(stat);
  // ひさしのふちの濃い線 (0.08)。
  const awnG = new THREE.BoxGeometry(1.0, 0.24, 4.2);
  awnG.translate(s * 2.4, 2.25, 0);
  face.add(new THREE.Mesh(shell(awnG, 0.08), lineMat()));
  // 丸い窓 (洗たく機のような): ガラス + 左上の光 + 太い輪 (くるくるの時にふくらむ)。
  const glass = new THREE.Mesh(new THREE.CircleGeometry(0.95, 24),
    new THREE.MeshBasicMaterial({ color: C_GLASS, transparent: true, opacity: 0.5, depthWrite: false }));
  glass.position.set(0, 1.25, 2.43);
  face.add(glass);
  const glint = new THREE.Mesh(glintG,
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, depthWrite: false }));
  glint.position.set(-0.28, 1.53, 2.47);
  face.add(glint);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.15, 10, 28),
    new THREE.MeshLambertMaterial({ color: C_WHITE }));
  ring.position.set(0, 1.25, 2.43);
  face.add(ring);
  // 目 (通常 / うれしい ⌒)。敵が近づくと ⌒ にする (machine.js が切り替える)。
  // 通常目はふちの線付き (子に入れると、目といっしょに隠れる)。
  const eg = eyeGeo(s);
  const eyeN = new THREE.Mesh(eg, new THREE.MeshLambertMaterial({ vertexColors: true }));
  eyeN.add(new THREE.Mesh(shell(eg, 0.08), lineMat()));
  const eyeH = new THREE.Mesh(eyeHappyGeo(), new THREE.MeshLambertMaterial({ vertexColors: true }));
  eyeH.visible = false;
  face.add(eyeN);
  face.add(eyeH);
  // 数の板 («直した N»)。カメラの方へ 40 度かたむける。
  const pm = new THREE.Mesh(plateG, new THREE.MeshBasicMaterial({ map: plate.tex }));
  pm.position.set(0, 3.75, -0.7);
  face.add(pm);
  parent.add(face);
  return { face, ring, eyeN, eyeH };
}

// 顔の毎コマ: 目の切り替えと、くるくるの時の輪のふくらみ (rollU = 0〜1 の間だけ)。
export function syncFace(F, happy, rollU) {
  F.eyeN.visible = !happy;
  F.eyeH.visible = happy;
  F.ring.scale.setScalar(rollU >= 0 && rollU < 1 ? 1 + 0.08 * Math.sin(Math.PI * rollU) : 1);
}