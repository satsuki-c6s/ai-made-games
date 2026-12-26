// ミニの絵 (055)。絵本のような姿: レモン色の玉 1 つだけの小さいロボット。
// 大きな目 1 つ (半径 0.52・まん丸に開いて、びっくりした顔。まぶたなし)。
// 半径 1 の大きさで作り (前は +z)、描く時に e.r を掛ける。
// 歩き: 1 秒に 3 回、ぴょんぴょんはねる (高さ 0.35)。
// バラからはじき出されている間 (jetT > 0) は、山なり (高さ 1.0 × e.r) に上がる。
// 直った絵 (js/view/fixed.js) はにっこりの体 (happyGeo。海に浮かぶ時に
// js/view/stages/portwave.js の HAPPY でも使う) と fall もここが出す。
// 色: レモン色 #d9f04a (ふちに近い所・帯は #9cc41c)。緑には寄せない。
import * as THREE from 'three';
import { piece, join, lineParts, Batch } from '../kit.js';
import { putBolt, boltLift, BOLT_SPIN } from './bolt.js';
import { hitFlash } from './flash.js';

const D = Math.PI / 180;
const CY = 1.02;         // 玉の中心の高さ (たて 0.94 倍。上のふちは 1.87)
const BR = 0.90;         // 玉の半径
const EYE_Y = -18 * D;   // 目の傾き (上むき)

// id ごとのばらつき (koro.js と同じ)。決定的で毎コマ同じ。
const V = { s: 1, w: 1, y: 0, a: 0 };
function vary(e) {
  let t = (Math.imul(e.id + 1, 2654435761) >>> 0);
  t = (t ^ (t >>> 13)) >>> 0;
  const a = (t % 997) / 997;
  t = (Math.imul(t ^ 0x9e3779b9, 668265263) >>> 0);
  t = (t ^ (t >>> 16)) >>> 0;
  const b = (t % 997) / 997;
  t = (Math.imul(t ^ 0x85ebca6b, 27987961) >>> 0);
  t = (t ^ (t >>> 15)) >>> 0;
  const c = (t % 997) / 997;
  V.s = 0.84 + 0.32 * a;
  V.w = 0.8 + 0.4 * b;
  V.y = (a - 0.5) * 0.24;
  V.a = c;
  return V;
}

// 体の parts (玉 + 下のふちの帯 + 目)。happy: にっこり目 (弧 ⌒ + ほっぺ)。
function bodyParts(happy) {
  const parts = [
    // 体: レモン色の玉 (縦だけ少し平たい)。ふちの元になる大きい部品。
    piece(new THREE.SphereGeometry(BR, 14, 10), 0xd9f04a,
      { at: [0, CY, 0], scale: [1, 0.94, 1] }),
    // 下のふちの帯 (小さい帯なのでふちの元には入れない)。
    piece(new THREE.CylinderGeometry(0.70, 0.70, 0.16, 12), 0x9cc41c,
      { at: [0, 0.50, 0], line: false }),
  ];
  if (happy) {
    // にっこり目: 白目の上に下向きの弧 (⌒) と、うすい桃色のほっぺ 2 つ。
    parts.push(piece(new THREE.SphereGeometry(1, 10, 8), 0xffffff,
      { at: [0, 1.27, 0.76], rot: [EYE_Y, 0, 0], scale: [0.52, 0.52, 0.18], line: false }));
    parts.push(piece(new THREE.TorusGeometry(0.30, 0.10, 6, 14, Math.PI), 0x2a2230,
      { at: [0, 1.30, 1.00], rot: [EYE_Y, 0, 0], line: false }));
    parts.push(piece(new THREE.SphereGeometry(1, 10, 8), 0xffb3c4,
      { at: [-0.62, 0.92, 0.62], scale: [0.26, 0.26, 0.09], line: false }));
    parts.push(piece(new THREE.SphereGeometry(1, 10, 8), 0xffb3c4,
      { at: [0.62, 0.92, 0.62], scale: [0.26, 0.26, 0.09], line: false }));
  } else {
    // 大きな目 1 つ (半径 0.52・まん丸に開いて、びっくりした顔。まぶたなし)。
    parts.push(piece(new THREE.SphereGeometry(1, 10, 8), 0xffffff,
      { at: [0, 1.27, 0.76], rot: [EYE_Y, 0, 0], scale: [0.52, 0.52, 0.18], line: false }));
    // ひとみ (小さく丸く。びっくり) と光。
    parts.push(piece(new THREE.SphereGeometry(1, 8, 6), 0x2a2230,
      { at: [0, 1.30, 0.90], rot: [EYE_Y, 0, 0], scale: [0.18, 0.20, 0.08], line: false }));
    parts.push(piece(new THREE.SphereGeometry(1, 5, 4), 0xffffff,
      { at: [-0.14, 1.44, 0.90], scale: 0.07, line: false }));
  }
  return parts;
}

// 足 2 つ (バラと同じ色)。
function footPiece(parts, x) {
  parts.push(piece(new THREE.BoxGeometry(0.34, 0.24, 0.48), 0x4a5a1a,
    { at: [x, 0.12, 0.04] }));
}
function feetGeo() {
  const parts = [];
  footPiece(parts, -0.38);
  footPiece(parts, 0.38);
  return join(parts);
}

// にっこりした体 (海に浮かぶ時。足も一緒に。頭のねじは無い)。
function happyGeo() {
  const parts = bodyParts(true);
  footPiece(parts, -0.38);
  footPiece(parts, 0.38);
  return join(parts);
}

export default {
  id: 'mini',
  happyGeo,

  build(scene) {
    // 体 1 束 + 足 1 束 (はじき出しで 260 体まで出す為、束の上限も 260)。
    return {
      body: new Batch(scene, join(bodyParts(false)),
        { lineGeo: lineParts(bodyParts(false)), max: 260 }),
      feet: new Batch(scene, feetGeo(), { max: 520, shadow: false }),
    };
  },

  begin(b) { b.body.begin(); b.feet.begin(); },

  draw(b, e, now, sim) {
    vary(e);
    const hit = e.hitT > 0;
    const s = e.r * V.s * (hit ? 1.15 : 1);
    const flash = hit && e.hitT > 0.03 && hitFlash(e, now) ? 1 : 0;
    const tint = 0.94 + 0.12 * V.a;
    const yaw = Math.atan2(sim.player.x - e.x, sim.player.z - e.z);
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    // ぴょんぴょん: 1 秒に 3 回、はねる (高さ 0.35)。
    const hop = Math.abs(Math.sin(now * Math.PI * 3 + e.id * 1.7)) * 0.35 * e.r;
    // バラからはじき出されている間 (jetT > 0): 山なり (高さ 1.0 × e.r)。
    let jet = 0;
    if (e.jetT > 0) {
      const u = 1 - e.jetT / 0.35;
      jet = 4 * u * (1 - u) * e.r;
    }
    const y = hop + jet;
    // 体と足: 一緒にはねる。
    b.body.put(e.x, y, e.z, yaw, 0, 0, s, s, s, flash, tint);
    b.feet.put(e.x, y, e.z, yaw, 0, 0, s, s, s, flash, tint);
    // 頭のねじ (0, 1.92, −0.08)・大きさ 0.60。
    const lift = boltLift(now, e, 0.60 * s);
    putBolt(b.bolt, e.x - 0.08 * fx * s, y + 1.92 * s + lift, e.z - 0.08 * fz * s,
      yaw, 0, 0, 0.60 * s, now * BOLT_SPIN);
  },

  // 055: 海へ落ちている間の絵 (js/view/stages/portwave.js の syncPortFalls が呼ぶ)。
  //   体と足が、くるくる回りながら落ちる。
  fall(b, x, y, z, yaw, pitch, roll, r, now) {
    b.body.put(x, y, z, yaw, pitch, roll, r, r, r, 0, 1);
    b.feet.put(x, y, z, yaw, pitch, roll, r, r, r, 0, 1);
  },

  end(b) { b.body.end(); b.feet.end(); },
};