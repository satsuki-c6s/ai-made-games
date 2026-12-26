// ビスの絵 (057)。絵本のような姿: 茶色い、口の大きな、ずんぐりしたロボ。
// 銃や大砲の形にはしない — まるい口から、ぷっとびょうを飛ばす。
// 半径 1 の大きさで作り (前は +z)、描く時に e.r を掛ける。koro.js と同じ作り方。
// 動き: 歩きは 3 本の足で、くるくる少し回りながら (足が順番に上がる)。
//   aim: 体を後ろへそらし、口が 1 → 1.35 倍にふくらむ (息をすう)。
//   飛ばした瞬間 (rest の最初 0.2 秒): 前へ 20 度かたむいて、口が 0.7 倍に
//   すぼまり、白い丸い息 3 つ。赤い帯は js/view/marks.js が描く。
// 直った絵 (js/view/fixed.js) はにっこりの体 (happyGeo。海に浮かぶ時に
// js/view/stages/portwave.js の HAPPY でも使う) と fall もここが出す。
import * as THREE from 'three';
import { piece, join, lineParts, Batch } from '../kit.js';
import { putBolt, boltLift, BOLT_SPIN } from './bolt.js';
import { hitFlash } from './flash.js';

const D = Math.PI / 180;
const EYE_X = -46 * D;        // 白目の傾き (x に -46 度)
const C_BODY = 0xc07a45;      // 樽の体
const C_DARK = 0x6e4326;      // 足・口の外の輪
const C_HOOP = 0xfff3d6;      // 樽の輪
const C_MOUTH = 0x2a2230;     // 口の中・ひとみ
const C_LID = 0x8a5230;       // まぶた・背中の箱
const C_SILVER = 0xd5dbe3;    // びょうの頭 (背中の箱の上)
const AIM_T = 0.8;            // aim の長さ (sim と同じ)
const REST_T = 2.2;           // rest の全体 (sim と同じ)
const MOUTH_AT = [0, 1.20, 0.86];
const MOUTH_ROT = [-25 * D, 0, 0];   // 口は上へ 25 度

// id ごとのばらつき (mini.js と同じ)。決定的で毎コマ同じ。
const V = { s: 1, w: 1, a: 0 };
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
  V.s = 0.88 + 0.24 * a;
  V.w = 0.85 + 0.3 * b;
  V.a = c;
  return V;
}

// 樽の体 (円柱 半径 0.82・高さ 1.25、まん中が 1.12 倍ふくらむ。Lathe で作る)。
function barrelGeo() {
  const pts = [new THREE.Vector2(0.001, -0.625)];
  const N = 12;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    pts.push(new THREE.Vector2(0.82 * (1 + 0.12 * Math.sin(Math.PI * t)),
      -0.625 + 1.25 * t));
  }
  pts.push(new THREE.Vector2(0.001, 0.625));
  return new THREE.LatheGeometry(pts, 14);
}

// 体の parts (半径 1。前は +z)。happy: にっこり目 (弧 ⌒。ひとみ・まぶたなし)。
function bodyParts(happy) {
  const parts = [
    // 体: 樽 (ふちの元になる大きい部品)。
    piece(barrelGeo(), C_BODY, { at: [0, 1.15, 0] }),
    // 樽の輪 2 本 (半径 0.86・太さ 0.08)。
    piece(new THREE.TorusGeometry(0.86, 0.08, 6, 18), C_HOOP,
      { at: [0, 0.75, 0], rot: [Math.PI / 2, 0, 0], line: false }),
    piece(new THREE.TorusGeometry(0.86, 0.08, 6, 18), C_HOOP,
      { at: [0, 1.55, 0], rot: [Math.PI / 2, 0, 0], line: false }),
  ];
  // 白目 2 つ。
  for (let sgn = -1; sgn <= 1; sgn += 2) {
    parts.push(piece(new THREE.SphereGeometry(1, 8, 6), 0xffffff,
      { at: [sgn * 0.36, 1.86, 0.52], rot: [EYE_X, 0, 0],
        scale: [0.30, 0.32, 0.14], line: false }));
  }
  if (happy) {
    // にっこり目: 白目の上に下向きの弧 (⌒)。
    for (let sgn = -1; sgn <= 1; sgn += 2) {
      parts.push(piece(new THREE.TorusGeometry(0.20, 0.07, 6, 12, Math.PI), C_MOUTH,
        { at: [sgn * 0.36, 1.88, 0.60], rot: [EYE_X, 0, 0], line: false }));
    }
  } else {
    // ひとみ 2 つとまぶた (koro と同じ作り)。
    for (let sgn = -1; sgn <= 1; sgn += 2) {
      parts.push(piece(new THREE.SphereGeometry(1, 8, 5), C_MOUTH,
        { at: [sgn * 0.33, 1.93, 0.62], rot: [EYE_X, 0, 0],
          scale: [0.13, 0.15, 0.08], line: false }));
      parts.push(piece(new THREE.SphereGeometry(1, 8, 4, 0, Math.PI * 2, 0, Math.PI * 0.40), C_LID,
        { at: [sgn * 0.36, 1.86, 0.52], rot: [EYE_X, 0, 0],
          scale: [0.36, 0.38, 0.22], line: false }));
    }
  }
  // 口 (まるい口)。通常是別の束 (ふくらみの动画のため)。happy はここに焼き込む。
  parts.push(piece(new THREE.TorusGeometry(0.40, 0.13, 8, 18), C_DARK,
    { at: MOUTH_AT, rot: MOUTH_ROT, line: false }));
  parts.push(piece(new THREE.CircleGeometry(0.34, 16), C_MOUTH,
    { at: [0, 1.149, 0.751], rot: MOUTH_ROT, line: false }));
  // 背中の箱 (丸い箱) と、びょうの頭 (銀の丸) 6 つ。
  parts.push(piece(new THREE.BoxGeometry(0.70, 0.70, 0.40), C_LID,
    { at: [0, 1.30, -0.80] }));
  for (let i = 0; i < 6; i++) {
    parts.push(piece(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 8), C_SILVER,
      { at: [i % 2 === 0 ? -0.18 : 0.18, 1.12 + Math.floor(i / 2) * 0.18, -1.01],
        rot: [Math.PI / 2, 0, 0], line: false }));
  }
  return parts;
}

// 口の束の geometry (原点中心・前は +z。动画の為に別々の束)。
function mouthGeo() {
  return join([
    piece(new THREE.TorusGeometry(0.40, 0.13, 8, 18), C_DARK),
    piece(new THREE.CircleGeometry(0.34, 16), C_MOUTH, { at: [0, 0, -0.12], line: false }),
  ]);
}

// 足 1 本 (円すい台 0.16 → 0.22・高さ 0.5。付け根が原点・下へ垂れる)。
function legGeo() {
  return piece(new THREE.CylinderGeometry(0.16, 0.22, 0.5, 10), C_DARK,
    { at: [0, -0.25, 0] });
}

// 足 3 本の付け根と傾き (120 度ずつ・半径 0.55 の円の上・外へ 20 度ひらく)。
const LEGS = [];
for (let i = 0; i < 3; i++) {
  const a = (i / 3) * Math.PI * 2;
  const axis = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a));
  LEGS.push({
    ox: Math.sin(a) * 0.55, oz: Math.cos(a) * 0.55,
    q: new THREE.Quaternion().setFromAxisAngle(axis, -20 * D),
  });
}

// 白い丸い息 (飛ばした瞬間、口の前へ 3 つ)。
function puffGeo() {
  return piece(new THREE.SphereGeometry(1, 8, 6), 0xffffff);
}

// にっこりした体 (足 3 本と口も一緒に。頭のねじは無い)。
function happyGeo() {
  const parts = bodyParts(true);
  for (let i = 0; i < 3; i++) {
    const L = LEGS[i];
    const g = new THREE.CylinderGeometry(0.16, 0.22, 0.5, 10);
    g.translate(0, -0.25, 0);
    const m = new THREE.Matrix4().makeRotationFromQuaternion(L.q);
    m.setPosition(L.ox, 0.5, L.oz);
    g.applyMatrix4(m);
    parts.push(piece(g, C_DARK));
  }
  return join(parts);
}

// 使い回しの一時変数 (毎コマ新品を作らない)。
const _m = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _qy = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

export default {
  id: 'bis',
  happyGeo,

  build(scene) {
    return {
      body: new Batch(scene, join(bodyParts(false)),
        { lineGeo: lineParts(bodyParts(false)), max: 40 }),
      mouth: new Batch(scene, mouthGeo(), { max: 40, line: 0, shadow: false }),
      legs: new Batch(scene, legGeo(), { max: 120, line: 0, shadow: false }),
      puff: new Batch(scene, puffGeo(), { max: 120, line: 0, shadow: false }),
    };
  },

  begin(b) { b.body.begin(); b.mouth.begin(); b.legs.begin(); b.puff.begin(); },

  draw(b, e, now, sim) {
    vary(e);
    const hit = e.hitT > 0;
    const s = e.r * V.s * (hit ? 1.15 : 1);
    const flash = hit && e.hitT > 0.03 && hitFlash(e, now) ? 1 : 0;
    const tint = 0.94 + 0.12 * V.a;
    const st = e.st;
    const walking = st == null || st === 'walk';
    // 向き: 歩きは主人公の方。aim/rest は固定された向き (e.ax/az)。
    let yaw;
    if (!walking && e.ax != null) yaw = Math.atan2(e.ax, e.az);
    else yaw = Math.atan2(sim.player.x - e.x, sim.player.z - e.z);
    const p = now * 9 * V.w + e.id * 1.7;
    const sp = Math.sin(p);
    // 歩き: くるくる少し回りながら・足もとが少し上下する。
    let bob = 0;
    const roll = sp * 0.07;
    if (walking) {
      yaw += Math.sin(now * 2.5 + e.id * 1.3) * 0.10;
      bob = Math.abs(sp) * 0.08 * s;
    }
    // aim: 体を後ろへそらし、口が 1 → 1.35 倍。rest の最初: 前へ 20 度・口 0.7 倍・息 3 つ。
    let pitch = 0, ms = 1, fired = -1;
    const jp = e.jetT > 0 ? -0.52 * Math.min(1, e.jetT / 0.12) : 0;
    if (st === 'aim') {
      let u = 1 - e.stT / AIM_T;
      if (u < 0) u = 0; else if (u > 1) u = 1;
      pitch = -0.30 * u;
      ms = 1 + 0.35 * u;
    } else if (st === 'rest') {
      const T = REST_T - e.stT;
      if (T < 0.2) {
        const k = 1 - T / 0.2;
        pitch = 0.35 * k;
        ms = 0.7 + 0.3 * (1 - k);
      }
      if (T < 0.3) fired = T / 0.3;
    }
    pitch += jp;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);

    // 体と部品 (樽・輪・目・背中の箱)。
    b.body.put(e.x, bob, e.z, yaw, pitch, roll, s, s, s, flash, tint);

    // 口: 体の行列 × (0, 1.20, 0.86) × 上へ 25 度 × ふくらみ。
    _e.set(pitch, yaw, roll, 'YXZ');
    _q.setFromEuler(_e);
    _m.compose(_p.set(e.x, bob, e.z), _q, _s.set(s, s, s));
    _m2.makeTranslation(0, 1.20, 0.86);
    _m.multiply(_m2);
    _m2.makeRotationX(-25 * D);
    _m.multiply(_m2);
    _m2.makeScale(ms, ms, ms);
    _m.multiply(_m2);
    b.mouth.putM(_m, flash, tint);

    // 足 3 本 (歩きは 120 度ずつ順番に上げる)。
    _e.set(0, yaw, 0);
    _qy.setFromEuler(_e);
    for (let i = 0; i < 3; i++) {
      const L = LEGS[i];
      const lift = walking ? Math.max(0, Math.sin(p + i * 2.0944)) * 0.14 : 0;
      _m.makeTranslation(e.x, bob, e.z);
      _m2.makeRotationFromQuaternion(_qy);
      _m.multiply(_m2);
      _m2.makeTranslation(L.ox * s, (0.5 + lift) * s, L.oz * s);
      _m.multiply(_m2);
      _m2.makeRotationFromQuaternion(L.q);
      _m.multiply(_m2);
      _m2.makeScale(s, s, s);
      _m.multiply(_m2);
      b.legs.putM(_m, flash, tint);
    }

    // 飛ばした瞬間: 白い丸い息 3 つ (口の前へ・前上方へ広がって消える)。
    if (fired >= 0) {
      const u = fired;
      for (let k = 0; k < 3; k++) {
        const dist = (0.30 + 0.24 * k + 0.55 * u) * s;
        const rise = (0.12 + 0.10 * k + 0.40 * u) * s;
        const size = (0.11 + 0.045 * k) * s * (1 + 1.2 * u) * (1 - u * u * 0.85);
        _m.makeTranslation(e.x + fx * dist, bob + 1.20 * s + rise, e.z + fz * dist);
        _m2.makeScale(size, size, size);
        _m.multiply(_m2);
        b.puff.putM(_m, 0, 1);
      }
    }

    // 頭のねじ (0, 2.10, −0.10)・大きさ 0.80。
    const lift = boltLift(now, e, 0.80 * s);
    putBolt(b.bolt, e.x - 0.10 * fx * s, bob + 2.10 * s + lift, e.z - 0.10 * fz * s,
      yaw, pitch - 10 * D, roll, 0.80 * s, now * BOLT_SPIN);
  },

  // 057: 海へ落ちている間の絵 (js/view/stages/portwave.js の syncPortFalls が呼ぶ)。
  //   体と足 3 本と口が、くるくる回りながら落ちる。息は描かない。
  fall(b, x, y, z, yaw, pitch, roll, r, now) {
    b.body.put(x, y, z, yaw, pitch, roll, r, r, r, 0, 1);
    _e.set(pitch, yaw, roll, 'YXZ');
    _q.setFromEuler(_e);
    for (let i = 0; i < 3; i++) {
      const L = LEGS[i];
      _p.set(L.ox * r, 0.5 * r, L.oz * r).applyQuaternion(_q);
      _p.x += x; _p.y += y; _p.z += z;
      _q2.copy(_q).multiply(_m2.makeRotationFromQuaternion(L.q));
      _m.compose(_p, _q2, _s.set(r, r, r));
      b.legs.putM(_m, 0, 1);
    }
    _m.makeTranslation(x, y, z);
    _m2.makeRotationFromQuaternion(_q);
    _m.multiply(_m2);
    _m2.makeScale(r, r, r);
    _m.multiply(_m2);
    _m2.makeTranslation(0, 1.20, 0.86);
    _m.multiply(_m2);
    _m2.makeRotationX(-25 * D);
    _m.multiply(_m2);
    b.mouth.putM(_m, 0, 1);
  },

  end(b) { b.body.end(); b.mouth.end(); b.legs.end(); b.puff.end(); },
};