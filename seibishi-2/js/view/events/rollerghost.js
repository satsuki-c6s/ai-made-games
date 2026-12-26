// ぺたんこになった敵の絵 (086): 地ならし機が通った時 (js/view/events/roller.js が呼ぶ)。
// sim は e.flat = true・hp = 0 を同じ刻みで付けるので、killSweep がその場で消す。
// 絵は「無くなった敵」を覚えておく所から見る: 機械のまわりの敵を 1 コマごとに覚え、
// 無くなった物で e.flat = true の物をここに立てる (sim は変えない)。
//   0 〜 0.25 秒: ぺたんこ (高さ 0.12 倍・横 1.5 倍)。
//   0.25 〜 0.55 秒: 「ぽよんっ」と元に戻る (過ぎ越して)。
//   0.55 〜 1.0 秒: にっこり (目が 2 つと口。少しはねる)。痛そうにしない。
//   1.0 〜 1.3 秒: しぼんで消える。
// 物は build の時に取り分配的に用意する (8 体まで。毎コマ新しい物を作らない)。
import * as THREE from 'three';
import { piece, join, toon } from '../kit.js';
import { kindColorHex } from '../colors.js';

const N = 8;          // 同時のぺたんこ (8 体まで)
const FLAT_T = 0.25;  // ぺたんこのまま待つ秒
const BOING_T = 0.3;  // ぽよんっで戻る秒
const SMILE_T = 0.45; // にっこりの秒
const GONE_T = 0.3;   // しぼんで消える秒
const TOTAL = FLAT_T + BOING_T + SMILE_T + GONE_T;
const C_DARK = 0x2a2230;

const _c = new THREE.Color();

// ぽよんっ: 過ぎ越して戻る (easeOutBack)。
function backOut(p) {
  const c1 = 1.70158, c3 = c1 + 1, q = p - 1;
  return 1 + c3 * q * q * q + c1 * q * q;
}

function mkGhost(scene) {
  const grp = new THREE.Group();
  grp.visible = false;
  // 体: 敵の色のやわらかい玉 (toon の写し。色は spawned 時に変える)。
  const mat = toon().clone();
  mat.vertexColors = false;
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 14, 10), mat);
  body.castShadow = true;
  grp.add(body);
  // にっこり: 上の目の 2 つと、前に (+z) ぽっこりの口。
  const eyeGeo = new THREE.SphereGeometry(0.06, 8, 6);
  const mouthGeo = new THREE.TorusGeometry(0.13, 0.03, 6, 10, Math.PI);
  mouthGeo.rotateX(-Math.PI / 2);
  mouthGeo.rotateY(Math.PI);
  const face = new THREE.Mesh(join([
    piece(eyeGeo, C_DARK, { at: [-0.15, 0.94, 0.08], line: false }),
    piece(eyeGeo, C_DARK, { at: [0.15, 0.94, 0.08], line: false }),
    piece(mouthGeo, C_DARK, { at: [0, 0.92, 0.26], line: false }),
  ]), toon());
  face.visible = false;
  grp.add(face);
  scene.add(grp);
  return { grp, mat, face, on: false, t0: 0 };
}

export function buildRollerGhost(scene) {
  const ghosts = [];
  for (let i = 0; i < N; i++) ghosts.push(mkGhost(scene));
  return { ghosts, seen: new Map() };
}

export function syncRollerGhost(R, sim, now) {
  // 機械のまわりの敵を覚えておく (はば 5.6・長さ 4.4 + 2.5 メートルの margin)。
  const ro = sim.roller;
  if (ro != null) {
    const hx = (ro.dx !== 0 ? 2.2 : 2.8) + 2.5;
    const hz = (ro.dx !== 0 ? 2.8 : 2.2) + 2.5;
    const es = sim.enemies;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (Math.abs(e.x - ro.x) <= hx && Math.abs(e.z - ro.z) <= hz) R.seen.set(e.id, e);
    }
    // 無くなった敵: flat 付きならぺたんこを立てる。
    for (const id of R.seen.keys()) {
      const e = R.seen.get(id);
      if (sim.enemies.indexOf(e) < 0) {
        R.seen.delete(id);
        if (e.flat === true) spawn(R, e.x, e.z, e.kind, now);
      }
    }
  } else if (R.seen.size > 0) {
    R.seen.clear();
  }
  // ぺたんこの動き。
  for (let i = 0; i < R.ghosts.length; i++) {
    const g = R.ghosts[i];
    if (!g.on) continue;
    const age = now - g.t0;
    if (age >= TOTAL) { g.on = false; g.grp.visible = false; continue; }
    let sy, sxz, hop = 0, k = 1;
    if (age < FLAT_T) {
      sy = 0.12; sxz = 1.5;                        // ぺたんこ
    } else if (age < FLAT_T + BOING_T) {
      const e = backOut((age - FLAT_T) / BOING_T); // ぽよんっ
      sy = 0.12 + 0.88 * e;
      sxz = 1.5 - 0.5 * e;
    } else if (age < FLAT_T + BOING_T + SMILE_T) {
      sy = 1; sxz = 1;                             // にっこり
      hop = 0.1 * Math.sin(Math.PI * (age - FLAT_T - BOING_T) / SMILE_T);
    } else {
      k = 1 - (age - FLAT_T - BOING_T - SMILE_T) / GONE_T;  // しぼんで消える
      sy = k; sxz = k;
    }
    g.grp.visible = true;
    g.grp.position.y = hop;
    g.grp.scale.set(sxz, sy, sxz);
    g.face.visible = age >= FLAT_T + BOING_T;
  }
}

function spawn(R, x, z, kind, now) {
  for (let i = 0; i < R.ghosts.length; i++) {
    const g = R.ghosts[i];
    if (g.on) continue;
    g.on = true; g.t0 = now;
    g.grp.position.set(x, 0, z);
    _c.set(kindColorHex(kind));
    g.mat.color.copy(_c);
    return;
  }
}
