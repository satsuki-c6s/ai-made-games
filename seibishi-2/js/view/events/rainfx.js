// 部品の雨の着地の絵 (084): 落ちた時の白い輪と、小さな星 5 つ。
// js/view/events/rain.js が着地を検知して R.queue に積み、ここで動かす。
// 輪: 0.35 秒で r の 0.35 倍 → 1.7 倍へ広がる (毎コマ新品を作らない。InstancedMesh)。
// 星: 0.5 秒、外へ飛び而上がって落ちて、しぼんで消える。大きい物は少し遠くへ。
// 遊びの計算 (js/sim/) は変えない。絵だけ。
import * as THREE from 'three';
import { LAYERS, useLayer } from '../layers.js';

const RING_LIFE = 0.35;   // 白い輪の命 (秒)
const STAR_LIFE = 0.5;    // 星の命 (秒)
const STARS = 5;          // 1 回あたりの星の数
const RING_MAX = 10;      // 同時の白い輪
const STAR_MAX = 50;      // 同時の星 (10 回分)

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

// 小さな星の形 (5 つの角。作ったら寝かせて、上を向く)。
function starGeo() {
  const sh = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 === 0 ? 0.5 : 0.22;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) sh.moveTo(x, y); else sh.lineTo(x, y);
  }
  sh.closePath();
  const g = new THREE.ShapeGeometry(sh);
  g.rotateX(-Math.PI / 2);   // 寝かせて上を向く
  return g;
}

export function buildRainFx(scene) {
  const ring = new THREE.InstancedMesh(
    new THREE.RingGeometry(0.8, 1, 24).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false }),
    RING_MAX);
  ring.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  ring.count = 0;
  ring.frustumCulled = false;
  useLayer(ring, 'ring');
  ring.position.y = LAYERS.ring.y + 0.004;
  ring.visible = false;   // 何も描かない時は隠す (draw call を足さない)
  scene.add(ring);
  const star = new THREE.InstancedMesh(
    starGeo(),
    new THREE.MeshBasicMaterial({ color: 0xffc21f, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide }),
    STAR_MAX);
  star.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  star.count = 0;
  star.frustumCulled = false;
  useLayer(star, 'ring');
  star.visible = false;   // 何も描かない時は隠す
  scene.add(star);
  return { ring, star };
}

// list: [{ x, z, r, big, t0 }] (着けた時刻 now から数える)。命が尽きた物を取り除く。
export function syncRainFx(F, list, now) {
  for (let i = list.length - 1; i >= 0; i--) {
    if (now - list[i].t0 > STAR_LIFE) list.splice(i, 1);
  }
  let rn = 0, sn = 0;
  for (let i = 0; i < list.length; i++) {
    const f = list[i];
    const age = now - f.t0;
    // 白い輪: 広がる (うすくはできない為、命尽きた所では消す)。
    if (age < RING_LIFE && rn < RING_MAX) {
      const p = age / RING_LIFE;
      const s = f.r * (0.35 + 1.35 * p);
      _p.set(f.x, 0, f.z); _q.identity(); _s.set(s, 1, s);
      _m.compose(_p, _q, _s);
      F.ring.setMatrixAt(rn++, _m);
    }
    // 星 5 つ: 外へ飛び、而上がって落ちて、しぼむ。
    for (let k = 0; k < STARS && sn < STAR_MAX; k++) {
      const a = (k / STARS) * Math.PI * 2 + f.x * 1.7 + f.z * 0.9;
      const sp = 2.6 + (f.big ? 1.2 : 0);
      const dist = sp * age;
      const y = Math.max(0.06, 0.25 + 2.4 * age - 3.2 * age * age);
      const s = 0.5 * (1 - age / STAR_LIFE) * (f.big ? 1.4 : 1);
      if (s <= 0.01) continue;
      _p.set(f.x + Math.cos(a) * dist, y, f.z + Math.sin(a) * dist);
      _e.set(0, now * 6 + k * 1.3, 0, 'YXZ');
      _q.setFromEuler(_e);
      _s.set(s, s, s);
      _m.compose(_p, _q, _s);
      F.star.setMatrixAt(sn++, _m);
    }
  }
  F.ring.count = rn;
  F.ring.instanceMatrix.needsUpdate = true;
  F.star.count = sn;
  F.star.instanceMatrix.needsUpdate = true;
}
