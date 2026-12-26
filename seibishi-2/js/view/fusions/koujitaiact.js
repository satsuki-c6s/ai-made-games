// 空の工事隊の絵の動きのまとめ (090c): 着地 (土けむり 14 + 白い帯の輪 + ゆれ 0.05)
// と、土けむりの毎コマ。js/view/fusions/koujitai.js が呼ぶ (1 file 300 行の決まり)。
// 遊びの計算 (js/sim/) は変えない。絵だけ。毎コマ新しい物を作らない。
import { layerY } from '../layers.js';

const LEN = 9;           // 鉄骨の長さ (koujitai.js と同じ)
const WIDTH = 1.8;       // 鉄骨のはば (koujitai.js と同じ)
const DUST_N = 14;       // 着地の土けむり (個)
const DUST_T = 0.7;      // 土けむりの寿命 (秒)
const MAXJ = 4;          // 同時に動く鉄骨の上限 (koujitai.js と同じ)

// 種つきの小さい乱数 (kaminari.js と同じ流儀。絵の側だけ。sim は触らない)。
function hash(seed, i) {
  let t = (Math.imul(seed, 374761393) + Math.imul(i, 668265263)) | 0;
  t = (t ^ (t >>> 13)) | 0;
  t = Math.imul(t, 1274126177);
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
}

// 着地 (はなされた鉄骨が床についた所): 土けむり 14 + 白い帯の輪 + ゆれ 0.05。
export function landFx(V, j, slot, kick) {
  const cos = Math.cos(j.a), sin = Math.sin(j.a);
  for (let i = 0; i < DUST_N; i++) {
    const h1 = hash(j.seed, i), h2 = hash(j.seed, i + 100), h3 = hash(j.seed, i + 200);
    const s = (i + 0.5) / DUST_N;                 // 帯に沿った所
    const side = (h1 - 0.5) * WIDTH;
    j.dust.push({
      x: j.x - (cos * LEN) / 2 + cos * LEN * s - sin * side,
      y: 0.2,
      z: j.z - (sin * LEN) / 2 + sin * LEN * s + cos * side,
      vx: -sin * (h2 - 0.5) * 3 + (h3 - 0.5) * 1.2,
      vy: 1.6 + h2 * 1.8,
      vz: cos * (h2 - 0.5) * 3 + (h3 - 0.5) * 1.2,
      age: 0,
    });
  }
  const r = V.rings[slot];
  r.visible = true;
  r.position.set(j.x, layerY('ring', V.stage), j.z);
  r.rotation.y = -j.a;
  r.scale.setScalar(1);
  r.material.opacity = 0.9;
  if (kick != null) kick(0.05);                   // 画面が 0.05 だけゆれる
}

// 土けむりの毎コマ (寿命を過ぎた物は除き、進む + 重力 + 大きさと小ささ)。
export function dustTick(j, dt) {
  const es = j.dust;
  for (let i = es.length - 1; i >= 0; i--) {
    const p = es[i];
    p.age += dt;
    if (p.age >= DUST_T) { es.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    p.vy -= 2.5 * dt;
    if (p.y < 0.15) { p.y = 0.15; p.vy = 0; }
  }
}

// 土けむりの InstancedMesh への書き込み (全 job 分を 1 回で)。
export function dustDraw(V) {
  let n = 0;
  for (let slot = 0; slot < MAXJ; slot++) {
    const j = V.slots[slot];
    if (j == null) continue;
    for (let i = 0; i < j.dust.length; i++) {
      const p = j.dust[i];
      const u = p.age / DUST_T;
      const s = Math.max(0.001, (0.5 + u * 1.6) * (1 - u * u));
      V.pos.set(p.x, p.y, p.z);
      V.q.identity();
      V.scl.set(s, s * 0.8, s);
      V.m.compose(V.pos, V.q, V.scl);
      V.dust.setMatrixAt(n++, V.m);
    }
  }
  V.dust.count = n;
  V.dust.instanceMatrix.needsUpdate = true;
}