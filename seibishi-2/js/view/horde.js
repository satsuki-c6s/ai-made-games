// 大群の土けむり (A13)。主人公の近い所を歩く敵の足もとに、
// 灰色の土けむりが立ちのぼって消える。描画だけで sim には触れない。
// 5 周目: かたまりを 大きく・長寿・横へ流し、中に 濃い芯 の InstancedMesh を
// 1 個重ねた (床 160〜190 との差 60 以上 が 一眼で読める)。draw call +2。
// 毎コマ新しい物を作らない (pool から 使い回す)。
import * as THREE from 'three';
import { isBoss } from '../sim/kinds/roles.js';   // 043b: 大物の見分けは 1 か所から
import { dustRate } from '../lightmode.js';   // 094c: 軽い表示 «入» の時 土けむりは半分

const MAX_PUFFS = 48;      // 同時の かたまり の上限
const DUR = 0.85;          // 1 こ のかたまりの寿命 (秒)
const NEAR = 9;            // この距離以内の敵だけ けむり を出す
const MAX_SPAWN = 4;       // 1 コマに出す上限 (大群でも負けない様に)

export function buildHorde(scene) {
  const geo = new THREE.SphereGeometry(1, 8, 6);
  const mat = new THREE.MeshBasicMaterial({
    color: 0x9a9284, transparent: true, opacity: 0.38,
  });
  const im = new THREE.InstancedMesh(geo, mat, MAX_PUFFS);
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  im.count = 0;
  im.frustumCulled = false;
  scene.add(im);
  // 濃い芯 (A13 5 周目): 同じ pool の位置の 55% の大きさ。うすいうわぎに
  // 濃い中心 が乗って「足もとから 立ちのぼる 土」が読める。
  const mat2 = new THREE.MeshBasicMaterial({
    color: 0x6f695e, transparent: true, opacity: 0.34,
  });
  const im2 = new THREE.InstancedMesh(geo, mat2, MAX_PUFFS);
  im2.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  im2.count = 0;
  im2.frustumCulled = false;
  scene.add(im2);
  // A14: かたまりの {x,z,born,s,vx,vz} は pool から 使い回す (毎コマ新品を作らない)。
  return { im, im2, puffs: [], pool: [], last: null };
}

// 使い回しの一時変数 (毎コマ新品を作らない)。
const m = new THREE.Matrix4();
const q = new THREE.Quaternion();
const pos = new THREE.Vector3();
const scl = new THREE.Vector3();

// sim の state を描くだけ。かたまりの選び方は view の Math.random (計算に影響しない物)。
export function syncHorde(h, sim, now) {
  const dt = h.last == null ? 1 / 60 : Math.min(0.1, now - h.last);
  h.last = now;

  // 寿命の尽きた物を取り除く (swap-pop)。物自体は pool へ戻して使い回す (A14)。
  for (let i = h.puffs.length - 1; i >= 0; i--) {
    if (now - h.puffs[i].born > DUR) {
      h.pool.push(h.puffs[i]);
      h.puffs[i] = h.puffs[h.puffs.length - 1];
      h.puffs.pop();
    }
  }

  // 近い所を動く敵の足もとに けむり を出す (tell の止まっている敵は出さない)。
  const px = sim.player.x, pz = sim.player.z;
  let spawned = 0;
  // A14 4 周目: 索引ループ (毎コマ新品のイテレータを作らない)。順は従来と同じ。
  const es = sim.enemies;
  for (let ei = 0; ei < es.length; ei++) {
    const e = es[ei];
    if (spawned >= MAX_SPAWN || h.puffs.length >= MAX_PUFFS) break;
    if (isBoss(e.kind) || e.st === 'tell') continue;
    const dx = e.x - px, dz = e.z - pz;
    const d2 = dx * dx + dz * dz;
    if (d2 > NEAR * NEAR) continue;
    const rate = 0.8 + (1 - Math.sqrt(d2) / NEAR) * 1.8;   // 近いほど多く
    // 094c: 軽い表示 «入» の時は確率が半分 (dustRate)。
    if (Math.random() < rate * dt * dustRate()) {
      const p = h.pool.length ? h.pool.pop() : { x: 0, z: 0, born: 0, s: 0, vx: 0, vz: 0 };
      p.x = e.x + (Math.random() - 0.5) * 0.5;
      p.z = e.z + (Math.random() - 0.5) * 0.5;
      p.born = now;
      p.s = 0.4 + Math.random() * 0.25 + e.r * 0.3;        // 5 周目: 大きく
      p.vx = (Math.random() - 0.5) * 0.5;                 // 横へ 流れる (風)
      p.vz = (Math.random() - 0.5) * 0.5;
      h.puffs.push(p);
      spawned++;
    }
  }

  // 描く: 出てから少し広がる → しぼんで消える (うしろ 30%)。横へずつかつ升る。
  q.identity();
  for (let i = 0; i < h.puffs.length; i++) {
    const p = h.puffs[i];
    const a = (now - p.born) / DUR;
    const grow = Math.min(1, a * 6);
    const shrink = a > 0.7 ? Math.max(0, (1 - a) / 0.3) : 1;
    const s = p.s * (0.45 + 1.0 * a) * grow * shrink;
    const wx = p.x + p.vx * a, wz = p.z + p.vz * a;
    pos.set(wx, 0.16 + a * 0.3, wz);
    scl.set(s, s * 0.55, s);
    m.compose(pos, q, scl);
    h.im.setMatrixAt(i, m);
    // 芯: うわぎの 55%・少し低い所 (足もとの 濃さが 読める)。
    pos.set(wx, 0.12 + a * 0.22, wz);
    scl.set(s * 0.55, s * 0.4, s * 0.55);
    m.compose(pos, q, scl);
    h.im2.setMatrixAt(i, m);
  }
  h.im.count = h.puffs.length;
  h.im2.count = h.puffs.length;
  h.im.instanceMatrix.needsUpdate = true;
  h.im2.instanceMatrix.needsUpdate = true;
}