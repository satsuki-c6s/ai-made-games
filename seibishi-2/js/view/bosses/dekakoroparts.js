// でかコロの形 (074): build のときだけ作る geometry と色 (js/view/bosses/dekakoro.js が使う)。
// 半径 1・前は +z。丸い箱は RoundedBoxGeometry。頂点色付き (js/view/kit.js の piece/join)。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { piece, join } from '../kit.js';

export const D = Math.PI / 180;
export const TAU = Math.PI * 2;
export const GOLDEN = 2.399963;    // 紙ふぶきの散り方 (番号から決まる。毎コマ同じ)
export const EYE_X = -36 * D;      // 目が上むきの傾き (白目・ひとみ・まぶた・弧・ぐるぐる)

export const C_BODY = 0xff5236;    // 体 (朱)
export const C_BODY2 = 0xe03a24;   // 下の 3 分の 1 (濃い朱)
export const C_BAND = 0xfff3d6;    // 帯 (白)
export const C_STUD = 0xffd02e;    // 金のステュッド (黄)
export const C_WHITE = 0xffffff;
export const C_DARK = 0x2a2230;    // ひとみ・口・ぐるぐる
export const C_LID = 0xc22d1a;     // まぶた (おこり用の濃い朱)
export const C_CHEEK = 0xff9a8a;   // ほっぺ
export const C_FOOT = 0x3a3140;    // 足

const TH_BOT = Math.acos(-1 / 3);   // 下の 3 分の 1 の境 (球の y = −1/3)

// 体: 半径 1 の球 (縦 ×0.94) を (0, 0.94, 0) に。上の 2/3 が朱・下の 3 分の 1 が濃い朱。
export function bodyGeo() {
  return join([
    piece(new THREE.SphereGeometry(1, 12, 6, 0, TAU, 0, TH_BOT), C_BODY,
      { at: [0, 0.94, 0], scale: [1, 0.94, 1] }),
    piece(new THREE.SphereGeometry(1, 12, 3, 0, TAU, TH_BOT, Math.PI - TH_BOT), C_BODY2,
      { at: [0, 0.94, 0], scale: [1, 0.94, 1] }),
  ]);
}

// 帯: 体のまわりの白い輪 (半径 1.0・幅 0.18・厚み 0.05 → 円柱 1.05) + 金のステュッド 10 個。
export function bandGeo() {
  const parts = [
    piece(new THREE.CylinderGeometry(1.05, 1.05, 0.18, 16), C_BAND, { at: [0, 0.90, 0] }),
  ];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    parts.push(piece(new THREE.SphereGeometry(0.075, 4, 3), C_STUD,
      { at: [Math.sin(a) * 1.07, 0.90, Math.cos(a) * 1.07] }));
  }
  return join(parts);
}

// 白目 ×2 (0.30 × 0.34 × 0.12) を (±0.33, 1.22, 0.80) に。
export function eyeGeo() {
  const parts = [];
  for (let i = 0; i < 2; i++) {
    const sx = i === 0 ? -0.33 : 0.33;
    parts.push(piece(new THREE.SphereGeometry(1, 8, 6), C_WHITE,
      { at: [sx, 1.22, 0.80], rot: [EYE_X, 0, 0], scale: [0.30, 0.34, 0.12] }));
  }
  return join(parts);
}

// ひとみ ×2 (koro と同じ作り: 白目より少し上・前の小さな濃い球)。
export function pupilGeo() {
  const parts = [];
  for (let i = 0; i < 2; i++) {
    const sx = i === 0 ? -0.33 : 0.33;
    parts.push(piece(new THREE.SphereGeometry(1, 8, 6), C_DARK,
      { at: [sx * 1.06, 1.25, 0.87], rot: [EYE_X, 0, 0], scale: [0.15, 0.17, 0.06] }));
  }
  return join(parts);
}

// まぶた ×2 (koro と同じ作り: 目の上の球のふた)。まん中 (内側) が低い おこり顔。
// ねらう時 (aim) は dekakoro.js が丸ごと下げて 鋭い目 にする。
export function lidGeo() {
  const parts = [];
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? -1 : 1;
    parts.push(piece(new THREE.SphereGeometry(1, 8, 4, 0, TAU, 0, Math.PI * 0.40), C_LID,
      { at: [side * 0.33, 1.22, 0.80], rot: [EYE_X, 0, side * 0.14], scale: [0.34, 0.38, 0.16] }));
  }
  return join(parts);
}

// 口: への字の太い弧 (半径 0.26・厚み 0.06・∩ 形) + 小さな歯 2 本。
export function mouthGeo() {
  return join([
    piece(new THREE.TorusGeometry(0.26, 0.06, 6, 12, Math.PI), C_DARK, { at: [0, 0.66, 0.96] }),
    piece(new THREE.BoxGeometry(0.07, 0.09, 0.04), C_WHITE, { at: [-0.07, 0.86, 0.97] }),
    piece(new THREE.BoxGeometry(0.07, 0.09, 0.04), C_WHITE, { at: [0.07, 0.86, 0.97] }),
  ]);
}

// ほっぺ ×2 (平たい円) を (±0.62, 0.92, 0.74) に (外を向く)。
export function cheekGeo() {
  const parts = [];
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? -1 : 1;
    parts.push(piece(new THREE.SphereGeometry(1, 8, 6), C_CHEEK,
      { at: [side * 0.62, 0.92, 0.74], rot: [0, side * 0.70, 0], scale: [0.16, 0.13, 0.05] }));
  }
  return join(parts);
}

// 足の 1 つ (丸い箱 0.40 × 0.24 × 0.52)。2 つを (±0.40, 0.12, 0.10) に置く。
export function footGeo() {
  return piece(new RoundedBoxGeometry(0.40, 0.24, 0.52, 2, 0.08), C_FOOT);
}

// 腕の 1 本: 短い丸棒 (半径 0.15・長さ 0.40) + 丸い手 (0.20)。軸は肩。
// 2 本を (±0.98, 0.90, 0.20) に置く。
export function armGeo() {
  return join([
    piece(new THREE.CylinderGeometry(0.15, 0.15, 0.40, 10), C_BODY, { at: [0, -0.20, 0] }),
    piece(new THREE.SphereGeometry(0.10, 8, 6), C_BAND, { at: [0, -0.46, 0] }),
  ]);
}

// にっこりの弧 ⌒ ×2 (直った時: 太さ = 白目の半径 0.30 の 0.28 倍)。
export function arcGeo() {
  const parts = [];
  for (let i = 0; i < 2; i++) {
    const sx = i === 0 ? -0.33 : 0.33;
    parts.push(piece(new THREE.TorusGeometry(0.26, 0.084, 6, 12, Math.PI), C_DARK,
      { at: [sx, 1.10, 0.82], rot: [EYE_X, 0, 0] }));
  }
  return join(parts);
}

// ぐるぐるの目 ×2 の 1 つ分 (止まった時)。原点のまわりに作り、目で置く (回転は mesh 側)。
export function spiralGeo() {
  const pts = [];
  const N = 36;
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const a = u * 2.25 * TAU;
    const r = 0.02 + 0.14 * u;
    pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return piece(new THREE.TubeGeometry(curve, 32, 0.018, 5), C_DARK);
}

// のけられた敵の絵 (高く飛んで ぽん と着く。頂点 48 でふちはいらない)。
export function pinGeo() {
  return piece(new THREE.SphereGeometry(1, 4, 3), C_BAND);
}

// 「きらっ」の星 (十字の細い箱 2 つ)。
export function starGeo() {
  return join([
    piece(new THREE.BoxGeometry(0.55, 0.10, 0.02), C_WHITE),
    piece(new THREE.BoxGeometry(0.10, 0.55, 0.02), C_WHITE),
  ]);
}

// 海に浮ぶ 笑っている体 (js/view/stages/portwave.js の HAPPY):
// 体 + 帯 + にっこりの弧 ⌒ + ほっぺ + にっこりの口 ⌣。
export function happyGeo() {
  const parts = [
    piece(new THREE.SphereGeometry(1, 12, 6, 0, TAU, 0, TH_BOT), C_BODY,
      { at: [0, 0.94, 0], scale: [1, 0.94, 1] }),
    piece(new THREE.SphereGeometry(1, 12, 3, 0, TAU, TH_BOT, Math.PI - TH_BOT), C_BODY2,
      { at: [0, 0.94, 0], scale: [1, 0.94, 1] }),
    piece(new THREE.CylinderGeometry(1.05, 1.05, 0.18, 16), C_BAND, { at: [0, 0.90, 0] }),
    piece(new THREE.TorusGeometry(0.26, 0.084, 6, 12, Math.PI), C_DARK,
      { at: [-0.33, 1.10, 0.82], rot: [EYE_X, 0, 0] }),
    piece(new THREE.TorusGeometry(0.26, 0.084, 6, 12, Math.PI), C_DARK,
      { at: [0.33, 1.10, 0.82], rot: [EYE_X, 0, 0] }),
    piece(new THREE.SphereGeometry(1, 8, 6), C_CHEEK,
      { at: [-0.62, 0.92, 0.74], rot: [0, -0.70, 0], scale: [0.16, 0.13, 0.05] }),
    piece(new THREE.SphereGeometry(1, 8, 6), C_CHEEK,
      { at: [0.62, 0.92, 0.74], rot: [0, 0.70, 0], scale: [0.16, 0.13, 0.05] }),
    piece(new THREE.TorusGeometry(0.20, 0.05, 6, 12, Math.PI), C_DARK,
      { at: [0, 0.88, 0.97], rot: [0, 0, Math.PI] }),
  ];
  return join(parts);
}