// 転がる先のすじ (RULES 4: 0.8 秒先まで)。四周目 (round 46): まっすぐな面から
// 曲がる帯 (ribbon) にした。タイヤの向き a は 1 秒に 1.3 倍ずつ 0 へ戻る (RULES 4) ので、
// すじはその戻りに従って先へ曲がる: 岩で横に弾かれた tire のすじは、道の真ん中へ
// 曲がって進む。「どこへ転がるか」が読みやすくなる。
// geometry は作り放題で毎コマ position へ書くだけ (毎コマ新しい物を作らない)。
import * as THREE from 'three';
import { streakTexture } from './tiretex.js';

const N = 14; // 区切り (15 行 × 左右 2 点)
const ROWS = N + 1;

export function createStreak(scene, gy) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(ROWS * 2 * 3);
  const uv = new Float32Array(ROWS * 2 * 2);
  const idx = [];
  for (let k = 0; k < N; k++) {
    const a = k * 2;
    idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    map: streakTexture(), transparent: true, depthWrite: false, side: THREE.DoubleSide,
  }));
  mesh.frustumCulled = false;
  scene.add(mesh);
  let len = 0;
  // 十周目: すじに流れるリズム。先 (k=N) から手前 (tire) へ波が流れるので、
  // すじが「 tire が噛み進む道」として読める。速さに従って速く流れる。
  let ph = 0;

  // impact: 着地の衝撃 (tirefx が渡す 0..1)。着地のすぐ後は土を押し出して
  // すじが太く濃くなる (五周目)。0 の時は従来どおり。
  // dt: 十周目。波の進み (tirefx の 1 刻みから受け取る)
  function update(t, impact = 0, dt = 0) {
    len = Math.min(t.v * 0.8, 6);
    mesh.visible = len > 0.5;
    if (!mesh.visible) return;
    ph += dt * (2 + t.v * 0.55);
    const ds = len / N;
    // a の戻り (sim: a *= 1 - 1.3*dt。dt = ds/v) を距離ごとに混ぜる
    const decay = 1 - 1.3 * ds / Math.max(t.v, 0.001);
    let x = t.x + Math.sin(t.a) * 0.9, d = t.d + Math.cos(t.a) * 0.9;
    let a = t.a;
    for (let k = 0; k < ROWS; k++) {
      // 十周目: 波は先ほどまで (k/N の包み)。手前の行 (tire のそば) は太さ
      // 一定のままなので、着地の広がり (impact) の測り場は変らない
      const w = 0.31 * (1 - 0.72 * (k / N)) * (1 + 0.45 * impact) *
        (1 + 0.16 * Math.sin(k * 0.9 + ph) * (k / N));
      const px = Math.cos(a), pd = -Math.sin(a); // 進む向き (sin a, cos a) の垂直
      const y = gy(d) + 0.04, z = -d;
      const i0 = k * 2 * 3, i1 = (k * 2 + 1) * 3;
      pos[i0] = x + px * w; pos[i0 + 1] = y; pos[i0 + 2] = z + pd * w;
      pos[i1] = x - px * w; pos[i1 + 1] = y; pos[i1 + 2] = z - pd * w;
      const j0 = k * 2 * 2, j1 = (k * 2 + 1) * 2;
      uv[j0] = 0; uv[j0 + 1] = k / N; // v=0 が手前 (濃い)・v=1 が先 (うすい)
      uv[j1] = 1; uv[j1 + 1] = k / N;
      x += Math.sin(a) * ds; d += Math.cos(a) * ds;
      a *= decay;
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.uv.needsUpdate = true;
  }
  function reset() { mesh.visible = false; len = 0; ph = 0; }
  return { mesh, update, reset, get len() { return len; } };
}