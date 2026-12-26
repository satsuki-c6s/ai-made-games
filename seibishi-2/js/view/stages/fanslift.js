// 発電所の屋上 (069): 風で空へ飛ぶロボ (S.lifts) と落下傘の絵だけ。
// 計算 (js/sim/stages/okujo.js) は変えない。S.lifts = [{ kind, id, x, z, r, t }] (2.0 秒で消える)。
//   風に乗って、くるくる回りながら 1.0 秒で高さ 11 まで上がる。
//   にっこり顔 (js/view/fixed.js の happyGeo) になって、
//   色とりどりの落下傘 (赤・黄・水色・紫と白のしま。半径 0.9) が「ぽんっ」と開き、
//   外の方へゆっくり流れて、小さくなって消える (2.0 秒まで)。60 体まで (InstancedMesh)。
// 音の「ぽんっ」は js/audio-fan.js (js/soundframe.js が鳴らす)。毎コマ新しい物を作らない。
import * as THREE from 'three';
import { Batch } from '../kit.js';
import { FIXED } from '../kinds/index.js';

const TAU = Math.PI * 2;
const LIFT_MAX = 60;        // 飛べるロボの上限 (sim と同じ)
const RISE_T = 1.0;         // 高さ 11 まで上がる秒
const RISE_H = 11;          // 上がる高さ
const LIFE_T = 2.0;         // 消えるまでの秒 (sim と同じ)
// 落下傘 4 色 (赤・黄・水色・紫と白のしま)。
const CHUTE_COLORS = [0xff5a4d, 0xffc21f, 0x7ec8ff, 0x9b6dd6];

// 使い回しの一時変数 (毎コマ新品を作らない)。
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

// 落下傘 1 つの形: 半球 (半径 0.9) に 16 まいのしま (色と白) を頂点色で焼き込む。
function canopyGeo(color) {
  const g = new THREE.SphereGeometry(0.9, 16, 8, 0, TAU, 0, Math.PI / 2);
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  const cw = new THREE.Color(0xffffff);
  const cc = new THREE.Color(color);
  const seg = 17;                       // thetaSegments + 1
  for (let i = 0; i < n; i++) {
    const c = i % seg % 2 === 0 ? cw : cc;
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

export function buildLifts(group) {
  const L = {
    group,
    byKind: {},            // kind → Batch (にっこりの体。見た時だけ作り、二度と作らない)
    batches: [],
    canopies: [],          // 4 色の落下傘 (InstancedMesh)
    ccount: [0, 0, 0, 0],
  };
  for (let i = 0; i < CHUTE_COLORS.length; i++) {
    const im = new THREE.InstancedMesh(canopyGeo(CHUTE_COLORS[i]),
      new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), LIFT_MAX);
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.count = 0;
    im.frustumCulled = false;
    im.visible = false;
    group.add(im);
    L.canopies.push(im);
  }
  return L;
}

// にっこりの体 (happyGeo) の束。その種が飛んだ時だけ 1 回作る。
function batchFor(L, kind) {
  let b = L.byKind[kind];
  if (b != null) return b;
  for (let i = 0; i < FIXED.length; i++) {
    const f = FIXED[i];
    if (f.mod.id !== kind || typeof f.mod.happyGeo !== 'function') continue;
    b = new Batch(L.group, f.mod.happyGeo(), { max: LIFT_MAX, line: 0.05 });
    L.byKind[kind] = b;
    L.batches.push(b);
    return b;
  }
  return null;
}

export function syncLifts(L, sim, now) {
  for (let i = 0; i < L.batches.length; i++) L.batches[i].begin();
  for (let i = 0; i < 4; i++) L.ccount[i] = 0;
  const ls = sim.lifts;
  if (ls != null) {
    const n = Math.min(LIFT_MAX, ls.length);
    for (let i = 0; i < n; i++) {
      const l = ls[i];
      if (l.t < 0 || l.t > LIFE_T) continue;
      // 外の方へ流れる向き (場のまん中から外)。まん中は東。
      let ux = l.x, uz = l.z;
      const d = Math.hypot(ux, uz);
      if (d > 1e-6) { ux /= d; uz /= d; } else { ux = 1; uz = 0; }
      let y, drift, spin, s;
      if (l.t < RISE_T) {
        // 風に乗って上がる: 1.0 秒で高さ 11 (ゆっくり上がる感じ)。くるくる回り。
        const u = l.t / RISE_T;
        y = RISE_H * (1 - (1 - u) * (1 - u));
        drift = 0.5 * u;
        spin = l.t * 13;
        s = 1;
      } else {
        // 落下傘が開いてから: ゆっくり外へ流れて、小さくなって消える。
        const u2 = (l.t - RISE_T) / (LIFE_T - RISE_T);
        y = RISE_H + 1.1 * u2;
        drift = 0.5 + 1.6 * u2;
        spin = RISE_T * 13 + u2 * 2.5;
        s = 1 - 0.72 * u2;
      }
      const x = l.x + ux * drift, z = l.z + uz * drift;
      const b = batchFor(L, l.kind);
      if (b != null) {
        b.put(x, y, z, spin, Math.sin(l.t * 5) * 0.18, 0, l.r * s, l.r * s, l.r * s, 0, 1);
      }
      // 落下傘: t = 1.0 で「ぽんっ」と開いて (少しはねて) 体の上についてくる。
      if (l.t >= RISE_T) {
        const pop = Math.min(1, (l.t - RISE_T) / 0.15);
        const cs = (1 + 0.3 * Math.sin(pop * Math.PI)) * s;
        const ci = (((l.id % 4) + 4) % 4);
        const im = L.canopies[ci];
        _e.set(0, spin * 0.3, 0); _q.setFromEuler(_e);
        _p.set(x, y + (1.6 * l.r + 0.5) * s + 0.9 * cs, z);
        _s.set(cs, cs, cs);
        _m.compose(_p, _q, _s);
        im.setMatrixAt(L.ccount[ci], _m);
        L.ccount[ci]++;
      }
    }
  }
  for (let i = 0; i < L.batches.length; i++) L.batches[i].end();
  for (let i = 0; i < 4; i++) {
    const im = L.canopies[i];
    im.count = L.ccount[i];
    im.visible = L.ccount[i] > 0;
    im.instanceMatrix.needsUpdate = true;
  }
}
