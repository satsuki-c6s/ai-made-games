// モグの絵 (059)。絵本のような姿: 鼻の先にぐるぐるの大きなドリルが付いた、
// ずんぐりした茶色のロボ (黄色いヘルメット・シャベルの手・金の頭のねじ)。
// 半径 1 の大きさで作り (前は +z)、描く時に e.r を掛ける (koro.js と同じ)。
// 状態ごとの絵 (sim の e.st を見る。計算は変えない):
//   dig  … 体は描かない。床にももり上がった土のすじ (0.12 秒に 1 つ・0.9 秒で沈む)。
//           先头のかたまりは少し大きく、金のねじの頭だけが土の上に出てすいすい動く。
//   rise … まん中の土が 0 → 0.8 の高さにふくらんで小さくふるえる (円の印は
//           js/view/marks.js が描く)。土のつぶが上へはねる。低い「ごごご」の音は
//           js/soundframe.js が鳴らす (絵は here)。
//   up   … 0.2 秒でくるくる回りながら 2.2 メートル飛び上がって着地 (土のつぶ 12 個)。
//           その後はひとみが円を描く (1 秒に 2 周)・ふらふら歩く。頭の上に黄色い星 2 つ。
//   down … ドリルを下へ向けて回りながら床へ沈む (土のつぶ 6 個)。
// 直った絵 (js/view/fixed.js) はにっこりの体 (happyGeo) と fall もここが出す。
import * as THREE from 'three';
import { piece, join, lineParts, Batch } from '../kit.js';
import { putBolt, BOLT_SPIN } from './bolt.js';
import { hitFlash } from './flash.js';

const D = Math.PI / 180;
const EYE_X = -46 * D;      // 目が上むきの傾き (白目・ひとみ)
const UP_T = 3.0;           // up の秒 (js/sim/kinds/mogu.js と同じ数)
const RISE_T = 0.8;         // rise の秒
const DOWN_T = 0.5;         // down の秒
const JUMP_T = 0.2;         // 飛び上がりの秒
const JUMP_H = 2.2;         // 飛び上がり高さ (メートル)
const GOLDEN = 2.399963;    // つぶの角度 (金の角)

// 使い回しの一時変数 (ドリルの行列用。毎コマ新品を作らない)。
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _qz = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const ZAX = new THREE.Vector3(0, 0, 1);

function frac(x) { return x - Math.floor(x); }

// ドリルのらせんの線 (輪 4 つ・先へ細く)。軸は +z (ドリルと同じ向き)。
class Helix extends THREE.Curve {
  getPoint(t, target = new THREE.Vector3()) {
    const a = t * 4 * Math.PI * 2;
    const r = 0.36 * (1 - 0.72 * t) + 0.05;
    return target.set(Math.cos(a) * r, Math.sin(a) * r, t * 0.95);
  }
}

// 体の parts (半径 1。前は +z)。happy: にっこり目 (弧 ⌒ とほっぺ。ひとみ没有し、
// 白目は残す)。頭のねじはここに入れない (js/view/kinds/bolt.js が描く)。
function bodyParts(happy) {
  const parts = [
    // 体: 卵の形 (球 半径 0.95・たて 1.05 倍)。ふちの元になる大きい部品。
    piece(new THREE.SphereGeometry(0.95, 14, 10), 0xa86b45,
      { at: [0, 1.05, 0], scale: [1, 1.05, 1] }),
    // おなか (平たい球)。
    piece(new THREE.SphereGeometry(1, 10, 8), 0xf3d3a8,
      { at: [0, 0.95, 0.80], scale: [0.62, 0.66, 0.20], line: false }),
    // 手 2 つ: 大きなシャベルの手 (丸い箱 + 先にぎざぎざ 3 つ)。
    piece(new THREE.BoxGeometry(0.62, 0.16, 0.70), 0xffb84d,
      { at: [-1.02, 0.85, 0.35], line: false }),
    piece(new THREE.BoxGeometry(0.62, 0.16, 0.70), 0xffb84d,
      { at: [1.02, 0.85, 0.35], line: false }),
    // 足 2 つ (丸い箱)。
    piece(new THREE.BoxGeometry(0.40, 0.24, 0.56), 0x5d3a26,
      { at: [-0.42, 0.12, 0.10], line: false }),
    piece(new THREE.BoxGeometry(0.40, 0.24, 0.56), 0x5d3a26,
      { at: [0.42, 0.12, 0.10], line: false }),
    // 白目 2 つ。
    piece(new THREE.SphereGeometry(1, 8, 6), 0xffffff,
      { at: [-0.34, 1.75, 0.55], rot: [EYE_X, 0, 0], scale: [0.27, 0.29, 0.13], line: false }),
    piece(new THREE.SphereGeometry(1, 8, 6), 0xffffff,
      { at: [0.34, 1.75, 0.55], rot: [EYE_X, 0, 0], scale: [0.27, 0.29, 0.13], line: false }),
    // ヘルメット (半球 半径 0.72・黄) と前の小さな灯り (白い丸)。
    piece(new THREE.SphereGeometry(0.72, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0xffd02e,
      { at: [0, 1.62, -0.15] }),
    piece(new THREE.SphereGeometry(0.10, 8, 6), 0xffffff,
      { at: [0, 1.74, 0.48], line: false }),
  ];
  // ぎざぎざ 3 つ (手の先。左右それぞれ)。
  for (let i = 0; i < 3; i++) {
    const dx = (i - 1) * 0.20;
    parts.push(piece(new THREE.BoxGeometry(0.10, 0.12, 0.14), 0xffb84d,
      { at: [-1.02 + dx, 0.85, 0.76], line: false }));
    parts.push(piece(new THREE.BoxGeometry(0.10, 0.12, 0.14), 0xffb84d,
      { at: [1.02 + dx, 0.85, 0.76], line: false }));
  }
  if (happy) {
    // にっこり目: 白目の上に下向きの弧 (⌒) と、うすい桃色のほっぺ 2 つ。
    parts.push(piece(new THREE.TorusGeometry(0.16, 0.05, 6, 12, Math.PI), 0x2a2230,
      { at: [-0.34, 1.78, 0.66], rot: [EYE_X, 0, 0], line: false }));
    parts.push(piece(new THREE.TorusGeometry(0.16, 0.05, 6, 12, Math.PI), 0x2a2230,
      { at: [0.34, 1.78, 0.66], rot: [EYE_X, 0, 0], line: false }));
    parts.push(piece(new THREE.SphereGeometry(1, 8, 6), 0xffb3c4,
      { at: [-0.60, 1.50, 0.52], scale: [0.13, 0.13, 0.06], line: false }));
    parts.push(piece(new THREE.SphereGeometry(1, 8, 6), 0xffb3c4,
      { at: [0.60, 1.50, 0.52], scale: [0.13, 0.13, 0.06], line: false }));
  }
  return parts;
}

// ドリル (円すい 半径 0.36・長さ 0.95 + らせんの線)。軸は +z・付け根が原点。
// 向きと回りは draw の placeDrill が matrix で決める (down では下を向いて回る)。
function drillGeo() {
  const cone = new THREE.ConeGeometry(0.36, 0.95, 12);
  cone.rotateX(Math.PI / 2);          // 先を +z へ
  cone.translate(0, 0, 0.475);        // 付け根を原点に
  return join([
    piece(cone, 0xd5dbe3, { line: false }),
    piece(new THREE.TubeGeometry(new Helix(), 40, 0.028, 5), 0x8f98a8, { line: false }),
  ]);
}

// ひとみ 2 つ (球 半径 0.11)。ぐるぐる円を描く為、体とは別の束で置く。
function pupilGeo() {
  return join([
    piece(new THREE.SphereGeometry(0.11, 8, 6), 0x2a2230,
      { at: [-0.32, 1.82, 0.65], line: false }),
    piece(new THREE.SphereGeometry(0.11, 8, 6), 0x2a2230,
      { at: [0.32, 1.82, 0.65], line: false }),
  ]);
}

// 土のかたまり (丸い球。半径 1 で作り、scale で 0.28〜0.40 程度に)。
function dirtGeo(color) {
  return piece(new THREE.SphereGeometry(1, 8, 6), color, { line: false });
}

// 黄色い星 (先が 4 つの細い棒 2 本を十字に。up の頭の上)。
function starGeo() {
  return join([
    piece(new THREE.BoxGeometry(0.55, 0.09, 0.03), 0xffd02e, { line: false }),
    piece(new THREE.BoxGeometry(0.55, 0.09, 0.03), 0xffd02e,
      { rot: [0, 0, Math.PI / 2], line: false }),
  ]);
}

// にっこりした体 (海に浮かぶ時。頭のねじとドリルは無い)。
function happyGeo() {
  return join(bodyParts(true));
}

// ドリルを 1 個置く。pitch は体の前 (+z) からの傾き (負が上向き)。spin は自分の軸。
function placeDrill(b, x, y, z, yaw, pitch, s, spin) {
  _e.set(pitch, yaw, 0, 'YXZ');
  _q.setFromEuler(_e);
  _qz.setFromAxisAngle(ZAX, spin);
  _q.multiply(_qz);
  _p.set(x, y, z);
  _s.set(s, s, s);
  _m.compose(_p, _q, _s);
  b.drill.putM(_m, 0, 1);
}

// 土のつぶを n 個、円の外へはねさせる (解析的。毎コマ同じ式)。
//   loop が true の時は粒ごとに位相をずらしてくり返す (rise の間)。
//   false の時は t = 0 → 1 の 1 回だけ (着地のつぶ等)。
function putGrains(b, e, t, loop, n, spread, hmax) {
  for (let i = 0; i < n; i++) {
    const f1 = frac(i * 0.371 + e.id * 0.618);
    const f2 = frac(i * 0.733 + e.id * 0.317);
    const u = loop ? frac(t + i * 0.173 + f2) : t;
    if (!loop && (u <= 0 || u >= 1)) continue;
    const ang = i * GOLDEN + e.id * 0.7;
    const rad = spread * (0.35 + 0.65 * f1) * (loop ? 1 : u);
    const h = hmax * (0.5 + 0.5 * f2);
    const y = 4 * h * u * (1 - u);
    const k = loop ? 1 : 1 - u * 0.5;
    const sz = (0.07 + 0.06 * f1) * k;
    (i % 2 === 0 ? b.dirtA : b.dirtB).put(
      e.x + Math.cos(ang) * rad, y, e.z + Math.sin(ang) * rad,
      0, 0, 0, sz, sz * 0.8, sz, 0, 1);
  }
}

// dig の土のすじを描く (そのコマに最初に dig を見た 1 体だけが呼ぶ)。
function drawTrail(b) {
  const now = b.now;
  let w = 0;
  for (let i = 0; i < b.trail.length; i++) {
    const c = b.trail[i];
    const u = (now - c.b) / 0.9;
    if (u >= 1) continue;
    const k = 1 - 0.35 * u;
    (c.alt === 0 ? b.dirtA : b.dirtB).put(c.x, -0.55 * c.sz * u, c.z, 0, 0, 0,
      c.sz * k, c.sz * 0.5 * k, c.sz * k, 0, 1);
    b.trail[w++] = c;
  }
  b.trail.length = w;
}

export default {
  id: 'mogu',
  happyGeo,

  build(scene) {
    // 体 1 束 (ふちの線は体とヘルメット)・ひとみ・ドリル・土 2 色・星。
    // 土は 50 体 × (すじ 8 + つぶ 12) を超えないよう 300 ずつ。
    return {
      body: new Batch(scene, join(bodyParts(false)),
        { lineGeo: lineParts(bodyParts(false)), max: 50 }),
      pupils: new Batch(scene, pupilGeo(), { max: 100, shadow: false }),
      drill: new Batch(scene, drillGeo(), { max: 50, shadow: false }),
      dirtA: new Batch(scene, dirtGeo(0xb98a5c), { max: 300, line: 0, shadow: false }),
      dirtB: new Batch(scene, dirtGeo(0x8a5a3b), { max: 300, line: 0, shadow: false }),
      stars: new Batch(scene, starGeo(), { max: 100, line: 0, shadow: false }),
      trail: [],            // dig の土のすじ (view 側の覚え。S には書かない)
      digT: new Map(),      // id ごとの前のかたまりの時刻
      now: 0, drewTrail: false,
    };
  },

  begin(b) {
    b.body.begin(); b.pupils.begin(); b.drill.begin();
    b.dirtA.begin(); b.dirtB.begin(); b.stars.begin();
    b.drewTrail = false;
  },

  draw(b, e, now, sim) {
    const hit = e.hitT > 0;
    const s = e.r * (hit ? 1.15 : 1);
    const flash = hit && e.hitT > 0.03 && hitFlash(e, now) ? 1 : 0;
    const tint = 0.94 + 0.12 * frac(e.id * 0.618);
    const yaw = Math.atan2(sim.player.x - e.x, sim.player.z - e.z);
    const st = e.st;

    if (st === 'dig' || st == null || st === 'walk') {
      // 地中: 体は描かない。土のすじと、土の上出现的ねじの頭だけ。
      let t = b.digT.get(e.id);
      if (t == null) {
        t = { t: now - 0.12, n: 0 };
        b.digT.set(e.id, t);
        if (b.digT.size > 400) b.digT.clear();
      }
      if (now - t.t >= 0.12) {
        t.t = now; t.n++;
        b.trail.push({
          x: e.x, z: e.z, b: now,
          sz: 0.28 + 0.12 * ((e.id * 7 + t.n * 13) % 5) / 4,
          alt: (e.id + t.n) % 2,
        });
      }
      if (!b.drewTrail) { b.drewTrail = true; b.now = now; drawTrail(b); }
      // 先头のかたまり (少し大きい) と金のねじの頭。
      b.dirtA.put(e.x, 0, e.z, 0, 0, 0, 0.40, 0.20, 0.40, 0, 1);
      putBolt(b.bolt, e.x, 0.10, e.z, yaw, 0, 0, 0.55 * e.r, now * BOLT_SPIN);
      return;
    }

    if (st === 'rise') {
      // ももり上がり: まん中の土が 0 → 0.8 へ ふくらんで小さくふるえる。
      const u = 1 - Math.max(0, e.stT) / RISE_T;
      const tremble = 0.04 * Math.sin(now * 57 + e.id * 3) * u;
      const rx = 1.0 * (0.3 + 0.7 * u);
      b.dirtA.put(e.x, 0, e.z, 0, 0, 0, rx, 0.8 * u + tremble, rx, 0, 1);
      putGrains(b, e, now * 1.3 + e.id * 0.61, true, 8, 0.9, 0.55);
      return;
    }

    // up か down。
    let y = 0, spin = 0, wobble = 0, bob = 0;
    if (st === 'up') {
      const elapsed = UP_T - e.stT;
      if (elapsed < JUMP_T) {
        // 0.2 秒でくるくる回りながら 2.2 メートルへ。
        const u = elapsed / JUMP_T;
        y = JUMP_H * 4 * u * (1 - u);
        spin = u * Math.PI * 2;
      } else {
        // ふらふら歩く (向きはゆれ・足もとは小さにはねる)。
        wobble = Math.sin(now * 3.1 + e.id) * 0.14;
        bob = Math.abs(Math.sin(now * 6.2 + e.id * 1.7)) * 0.06 * s;
      }
      if (elapsed < 0.55) putGrains(b, e, elapsed / 0.55, false, 12, 1.4, 0.6);
    } else {
      // down: 床へ沈む。
      const u = 1 - Math.max(0, e.stT) / DOWN_T;
      y = -2.6 * s * u;
      const elapsed = DOWN_T - e.stT;
      if (elapsed < 0.4) putGrains(b, e, elapsed / 0.4, false, 6, 1.0, 0.45);
    }

    // 体 (ドリルは体と一緒に動く。向きは yaw + spin + wobble)。
    const bodyYaw = yaw + spin + wobble;
    b.body.put(e.x, y + bob, e.z, bodyYaw, 0, 0, s, s, s, flash, tint);

    // ひとみ: up の間は円を描く (1 秒に 2 周)。目の傾き (-46 度) の面の上で。
    if (st === 'up') {
      const a = now * Math.PI * 4 + e.id * 1.3;
      const ox = Math.cos(a) * 0.06;
      const oy = Math.sin(a) * 0.06;
      // 目の傾き (-46 度) の面上で円を描く (奥行きは小さい為 y だけ直す)。
      b.pupils.put(e.x + ox * s, y + bob + oy * 0.70 * s, e.z,
        bodyYaw, 0, 0, s, s, s, flash, tint);
    } else {
      b.pupils.put(e.x, y + bob, e.z, bodyYaw, 0, 0, s, s, s, flash, tint);
    }

    // ドリル: up は先が前へ 25 度上・down は下を向いてぐるぐる。
    const fx = Math.sin(bodyYaw), fz = Math.cos(bodyYaw);
    if (st === 'down') {
      placeDrill(b, e.x + fx * 0.55 * s, y + bob + 1.10 * s, e.z + fz * 0.55 * s,
        bodyYaw, 90 * D, s, now * 30);
    } else {
      placeDrill(b, e.x + fx * 0.95 * s, y + bob + 1.35 * s, e.z + fz * 0.95 * s,
        bodyYaw, -25 * D, s, 0);
    }

    // 頭の上に黄色い星 2 つ (着地した後だけ)。
    if (st === 'up' && e.stT <= UP_T - JUMP_T) {
      for (let i = 0; i < 2; i++) {
        const ang = now * 2.6 + i * Math.PI + e.id;
        b.stars.put(e.x + Math.cos(ang) * 0.5 * s,
          y + bob + 2.75 * s + Math.sin(now * 3 + i * 2) * 0.08,
          e.z + Math.sin(ang) * 0.5 * s,
          ang * 2, 0.5, 0, s, s, s, 0, 1);
      }
    }
  },

  // 059: 海へ落ちている間の絵 (js/view/stages/portwave.js の syncPortFalls が呼ぶ)。
  fall(b, x, y, z, yaw, pitch, roll, r, now) {
    b.body.put(x, y, z, yaw, pitch, roll, r, r, r, 0, 1);
    b.pupils.put(x, y, z, yaw, pitch, roll, r, r, r, 0, 1);
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    placeDrill(b, x + fx * 0.95 * r, y + 1.35 * r, z + fz * 0.95 * r,
      yaw, pitch - 25 * D, r, now * 8);
  },

  end(b) {
    b.body.end(); b.pupils.end(); b.drill.end();
    b.dirtA.end(); b.dirtB.end(); b.stars.end();
  },
};
