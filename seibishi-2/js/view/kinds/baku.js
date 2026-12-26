// バクの絵 (039)。絵本のような姿: 空気を入れすぎて ぱんぱんの、ずんぐりした
// 空気のタンクのロボット。圧力計が頭の上に付いていて、針がふるえる。
// 半径 1 の大きさで作り (前は +z)、描く時に e.r を掛ける。koro.js と同じ作り方。
// 動き: よちよちと左右に大きくかたむく (0.18)。fuse (0.9 秒) は
//   体が 1 → 1.5 倍にふくらみ (横の方へ多く)、色が黄 → だいだい #ff7a1f へ
//   なめらかに変わる (点滅させない)。頭のねじが 5 倍速く回り、
//   体のつなぎ目から白い空気のすじが 3 本出る。赤い円の印は syncMarks が描く。
import * as THREE from 'three';
import { piece, join, Batch } from '../kit.js';
import { putBolt, boltLift, BOLT_SPIN } from './bolt.js';
import { hitFlash } from './flash.js';

const D = Math.PI / 180;
const EYE_X = -40 * D;          // 白目の傾き (x に -40 度)
const C_BODY = 0xffd02e;        // 体 (黄)
const C_FUSE = 0xff7a1f;        // fuse の体 (だいだい)
const C_DARK = 0x5a4a63;        // しま・ひとみ (039a: 黒っぽく見えないやわらかい紫)
const C_FEET = 0x4a4058;        // 足 (039a: #3a3140 より暗くしない)
const C_CHEEK = 0xff9f5a;       // ほっぺ
const C_FRAME = 0x6b5a7a;       // 圧力計のわく
const C_NEEDLE = 0xff3b30;      // 圧力計の針
const C_LID = 0xd9a400;         // まぶた (こまり顔)
const FUSE_T = 0.9;             // fuse の長さ (sim と同じ)

// 体の色 (黄 → だいだい)。fuse の u (0〜1) でなめらかに合成する。
const _cy = new THREE.Color(C_BODY);
const _co = new THREE.Color(C_FUSE);
const _cb = new THREE.Color();

// 体の parts (半径 1。前は +z)。happy: にっこり目 (021a と同じ作り。
// ひとみ・まぶた没有し、白目の上に下向きの弧 ⌒)。
function bodyParts(happy) {
  const parts = [
    // 体: カプセル (半径 0.86・まん中の長さ 0.75)。
    piece(new THREE.CapsuleGeometry(0.86, 0.75, 4, 12), C_BODY, { at: [0, 1.30, 0] }),
  ];
  // しま: 体のまわりの斜めの帯 5 本 (幅 0.24・体の下半分)。
  //   [高さ, 帯の輪の半径, 傾き]。半径は体の面の半径 + 0.02 ほど。
  const bands = [
    [0.52, 0.78, -0.30], [0.74, 0.86, 0.26], [0.96, 0.88, -0.24],
    [1.18, 0.88, 0.30], [1.36, 0.87, -0.26],
  ];
  for (let i = 0; i < bands.length; i++) {
    parts.push(piece(new THREE.TorusGeometry(bands[i][1], 0.12, 4, 18), C_DARK,
      { at: [0, bands[i][0], 0], rot: [Math.PI / 2, bands[i][2], 0], line: false }));
  }
  // 白目 2 つ (球 0.32, 0.36, 0.14・x に -40 度)。
  for (let sgn = -1; sgn <= 1; sgn += 2) {
    parts.push(piece(new THREE.SphereGeometry(1, 8, 6), 0xffffff,
      { at: [sgn * 0.34, 1.78, 0.66], rot: [EYE_X, 0, 0], scale: [0.32, 0.36, 0.14], line: false }));
  }
  if (happy) {
    // にっこり目: 白目の上に下向きの弧 (⌒)。
    for (let sgn = -1; sgn <= 1; sgn += 2) {
      parts.push(piece(new THREE.TorusGeometry(0.20, 0.07, 6, 12, Math.PI), C_DARK,
        { at: [sgn * 0.34, 1.80, 0.80], rot: [EYE_X, 0, 0] }));
    }
  } else {
    // ひとみ 2 つ。
    for (let sgn = -1; sgn <= 1; sgn += 2) {
      parts.push(piece(new THREE.SphereGeometry(1, 8, 5), C_DARK,
        { at: [sgn * 0.30, 1.84, 0.76], rot: [EYE_X, 0, 0], scale: [0.15, 0.17, 0.08], line: false }));
    }
    // まぶた 2 つ (koro と同じ作り。外が下がる = こまり顔)。
    for (let sgn = -1; sgn <= 1; sgn += 2) {
      parts.push(piece(new THREE.SphereGeometry(1, 8, 4, 0, Math.PI * 2, 0, Math.PI * 0.40), C_LID,
        { at: [sgn * 0.34, 1.78, 0.66], rot: [EYE_X, 0, sgn * 0.30], scale: [0.35, 0.36, 0.20], line: false }));
    }
  }
  // ほっぺ 2 つ (空気をためて、ぷくっとふくらんだ顔に見せる)。
  for (let sgn = -1; sgn <= 1; sgn += 2) {
    parts.push(piece(new THREE.SphereGeometry(1, 10, 8), C_CHEEK,
      { at: [sgn * 0.62, 1.46, 0.62], scale: [0.20, 0.16, 0.08], line: false }));
  }
  // 圧力計 (円柱 半径 0.34・厚さ 0.10・上を向く・前へ 30 度)。
  //   わく + 白い面。針は別々の束 (ふるわせる為)。
  parts.push(piece(new THREE.CylinderGeometry(0.34, 0.34, 0.10, 16), C_FRAME,
    { at: [0, 2.42, 0.25], rot: [30 * D, 0, 0] }));
  parts.push(piece(new THREE.CylinderGeometry(0.28, 0.28, 0.11, 16), 0xffffff,
    { at: [0, 2.42, 0.25], rot: [30 * D, 0, 0], line: false }));
  return parts;
}

// 足 2 つ (丸い箱 0.42, 0.28, 0.60)。左右の束はここから 2 体分置く。
function footGeo() {
  return piece(new THREE.SphereGeometry(1, 10, 8), C_FEET, { scale: [0.21, 0.14, 0.30] });
}

// 圧力計の針 (赤い細い板。軸のまわりに回す為、原点は針の付け根)。
function needleGeo() {
  return join([
    piece(new THREE.BoxGeometry(0.22, 0.025, 0.05), C_NEEDLE, { at: [0.09, 0, 0], line: false }),
    piece(new THREE.CylinderGeometry(0.045, 0.045, 0.05, 8), C_NEEDLE, { line: false }),
  ]);
}

// 空気のすじ (fuse の時、体のつなぎ目から出る白いすじ)。先が +z の細い板。
function streakGeo() {
  return piece(new THREE.BoxGeometry(0.07, 0.07, 1), 0xffffff, { at: [0, 0, 0.5], line: false });
}

// にっこりした体 (021a と同じ流儀): 足も一緒に小さくなるよう 1 つの形にする。
function happyGeo() {
  const parts = bodyParts(true);
  parts.push(piece(new THREE.SphereGeometry(1, 10, 8), C_FEET,
    { at: [-0.42, 0.14, 0.05], scale: [0.21, 0.14, 0.30] }));
  parts.push(piece(new THREE.SphereGeometry(1, 10, 8), C_FEET,
    { at: [0.42, 0.14, 0.05], scale: [0.21, 0.14, 0.30] }));
  // 針 (静か上を向いたまま)。
  parts.push(piece(new THREE.BoxGeometry(0.22, 0.025, 0.05), C_NEEDLE,
    { at: [0, 2.50, 0.30], rot: [30 * D, 0, 0], line: false }));
  return join(parts);
}

// 使い回しの一時変数 (毎コマ新品を作らない)。
const _m = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const ZAX = new THREE.Vector3(0, 0, 1);

// fuse の空気のすじ 3 本 (体の面の向きと、面の上の場所)。
const SEAMS = [
  { dir: [-1, 0.18, 0.1], at: [-0.80, 1.10, 0.10] },
  { dir: [1, 0.30, -0.1], at: [0.80, 1.30, -0.10] },
  { dir: [0.1, -0.15, -1], at: [0.10, 0.70, -0.80] },
];

export default {
  id: 'baku',
  happyGeo,

  build(scene) {
    // 体 (色が変わる束。ふちの線は体だけの形から)・その他の部品・足・針・空気のすじ。
    const shellGeo = join([bodyParts(false)[0]]);
    const partGeo = join(bodyParts(false).slice(1));
    return {
      shell: new Batch(scene, shellGeo, { max: 80, line: 0.07 }),
      parts: new Batch(scene, partGeo, { max: 80, line: 0, shadow: false }),
      feet: new Batch(scene, footGeo(), { max: 160, line: 0, shadow: false }),
      needle: new Batch(scene, needleGeo(), { max: 80, line: 0, shadow: false }),
      streak: new Batch(scene, streakGeo(), { max: 160, line: 0, shadow: false }),
    };
  },

  begin(b) { b.shell.begin(); b.parts.begin(); b.feet.begin(); b.needle.begin(); b.streak.begin(); },

  draw(b, e, now, sim) {
    const hit = e.hitT > 0;
    const s = e.r * (hit ? 1.15 : 1);
    const flash = hit && e.hitT > 0.03 && hitFlash(e, now) ? 1 : 0;
    const fuse = e.st === 'fuse';
    // fuse のう (0 → 1)。体は横の方へ多く 1 → 1.5 倍、色は黄 → だいだい。
    let u = 0;
    if (fuse) {
      u = 1 - e.stT / FUSE_T;
      if (u < 0) u = 0; else if (u > 1) u = 1;
    }
    const yaw = Math.atan2(sim.player.x - e.x, sim.player.z - e.z);
    const fx = Math.sin(yaw), fz = Math.cos(yaw);   // 前 (+z の向き)
    const p = now * 9 + e.id * 1.7;
    const sp = Math.sin(p);
    // よちよち: 左右に大きくかたむく (fuse の間はおさえて、ふるわせる)。
    const roll = sp * (fuse ? 0.10 : 0.18);
    const bob = Math.abs(sp) * 0.10 * s;
    const sy = s * (1 + 0.30 * u);
    const sxz = s * (1 + 0.50 * u);

    // 体 (色が yellow → orange)。
    _cb.lerpColors(_cy, _co, u);
    b.shell.put(e.x, bob, e.z, yaw, 0, roll, sxz, sy, sxz, flash, 1, u > 0 ? _cb : null);
    // その他の部品 (しま・目・ほっぺ・圧力計のわくと面)。
    b.parts.put(e.x, bob, e.z, yaw, 0, roll, sxz, sy, sxz, flash, 1);

    // 頭のねじ (0, 2.50, −0.35)・大きさ 0.75。fuse は 5 倍速く回る。
    const lift = boltLift(now, e, 0.75 * s);
    putBolt(b.bolt, e.x - 0.35 * fx * sxz, bob + 2.50 * sy + lift, e.z - 0.35 * fz * sxz,
      yaw, -0.20, roll, 0.75 * s, now * BOLT_SPIN * (fuse ? 5 : 1));

    // 足 2 つ: よちよち (かたむいた側と逆の足を少し上げる)。
    for (let i = 0; i < 2; i++) {
      const sgn = i === 0 ? -1 : 1;
      const lift2 = Math.max(0, sgn * sp) * 0.10 * s;
      b.feet.put(e.x + fz * sgn * 0.42 * s, 0.14 * s + lift2, e.z - fx * sgn * 0.42 * s,
        yaw, 0, 0, s, s, s, flash, 1);
    }

    // 圧力計の針: ふるわせる (fuse は激しく)。針の面は体の前へ 30 度。
    const spin = fuse ? Math.sin(now * 40 + e.id * 1.3) * 1.2
      : Math.sin(now * 22 + e.id * 1.3) * 0.55;
    // 針 = 体の行列 × (面の場所) × (前へ 30 度) × (面のまわりの回り) × (面の上へ 0.07)。
    _e.set(0, yaw, roll, 'YXZ');
    _q.setFromEuler(_e);
    _m.compose(_p.set(e.x, bob, e.z), _q, _s.set(sxz, sy, sxz));
    _m2.makeTranslation(0, 2.42, 0.25);
    _m.multiply(_m2);
    _m2.makeRotationX(30 * D);
    _m.multiply(_m2);                       // 圧力計の傾き (前へ 30 度)
    _m2.makeRotationY(spin);
    _m.multiply(_m2);                      // 針の回り (面の normal のまわり)
    _m2.makeTranslation(0, 0.07, 0);
    _m.multiply(_m2);                      // 針の面の上へ
    b.needle.putM(_m, flash, 1);

    // fuse の空気のすじ 3 本 (体のつなぎ目から外へ。長さがふるえる)。
    if (fuse) {
      for (let i = 0; i < 3; i++) {
        const sm = SEAMS[i];
        const L = (0.45 + 0.25 * Math.sin(now * 25 + i * 2.1)) * s;
        // 面の向きを yaw で回す (x 成分と z 成分を入れ替える)。
        const dx = sm.dir[0] * fz + sm.dir[2] * fx;
        const dy = sm.dir[1];
        const dz = -sm.dir[0] * fx + sm.dir[2] * fz;
        const ax = e.x + (sm.at[0] * sxz), ay = bob + sm.at[1] * sy, az = e.z + (sm.at[2] * sxz);
        _p.set(ax + dx * L * 0.5, ay + dy * L * 0.5, az + dz * L * 0.5);
        _q.setFromUnitVectors(ZAX, _s.set(dx, dy, dz).normalize());
        _m.compose(_p, _q, _s.set(s, s, L));
        b.streak.putM(_m, 0, 1);
      }
    }
  },

  // 051l: 海へ落ちている間の絵 (js/view/stages/portwave.js の syncPortFalls が呼ぶ)。
  //   丸い体 (shell) と足 2 つが、くるくる回りながら落ちる。
  //   導火線の火 (streak)・メーターの針 (needle)・その他の部品は描かない。
  fall(b, x, y, z, yaw, pitch, roll, r, now) {
    b.shell.put(x, y, z, yaw, pitch, roll, r, r, r, 0, 1);
    // 足: 体の回りと一緒に、体のまわりで回る (put と同じ Euler 'YXZ')。
    _e.set(pitch, yaw, roll, 'YXZ');
    _q.setFromEuler(_e);
    for (let i = 0; i < 2; i++) {
      const sgn = i === 0 ? -1 : 1;
      _p.set(sgn * 0.42 * r, 0.14 * r, 0).applyQuaternion(_q);
      _p.x += x; _p.y += y; _p.z += z;
      _m.compose(_p, _q, _s.set(r, r, r));
      b.feet.putM(_m, 0, 1);
    }
  },

  end(b) { b.shell.end(); b.parts.end(); b.feet.end(); b.needle.end(); b.streak.end(); },
};