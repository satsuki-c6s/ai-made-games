// 巨人の足元の埃 (4 周目・回 110): 重い歩みの手応え。足の着地 (onStep と
// 同じコマ) に土の小さい粒がぱっと跳ねてしごれる。fx.js の粒子の仲間だが
// fx.js が 600 行の決まりに乗らなくなったため独立した module にした。
// additive ではなく半透明の Lambert なので、野や道の上に「土の粒」として乗る。
import * as THREE from 'three';

const MAX_DUST = 60;   // 巨人は同時に数体だけ・1 歩 6 粒で十分

export function createDust(scene) {
  const mesh = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(0.16, 0),
    new THREE.MeshLambertMaterial({ color: 0xc9a878, transparent: true, opacity: 0.9, depthWrite: false }),
    MAX_DUST
  );
  mesh.frustumCulled = false;
  mesh.count = 0;   // 最初の update まで原点に重なるのを防ぐ
  scene.add(mesh);

  const pool = [];
  for (let i = 0; i < MAX_DUST; i++) {
    pool.push({ alive: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, age: 0, life: 1, size: 1 });
  }
  const dummy = new THREE.Object3D();

  function take() {
    for (const p of pool) if (!p.alive) return p;
    return pool[0];   // 埋まっていたら一番古いを差し替え
  }

  function dust(x, z, n) {
    for (let i = 0; i < n; i++) {
      const p = take();
      p.alive = true;
      p.x = x + (Math.random() - 0.5) * 1.4;
      p.y = 0.12;
      p.z = z + (Math.random() - 0.5) * 0.9;
      const a = Math.random() * 6.283;
      const sp = 0.7 + Math.random() * 1.1;
      p.vx = Math.cos(a) * sp;
      p.vz = Math.sin(a) * sp;
      p.vy = 1.1 + Math.random() * 1.3;
      p.rx = Math.random() * 6.283; p.ry = Math.random() * 6.283; p.rz = Math.random() * 6.283;
      p.age = 0;
      p.life = 0.45 + Math.random() * 0.3;
      p.size = 0.7 + Math.random() * 0.9;
    }
  }

  // 放物線で跳ねて、最後の 30% でしごれて消える (fx の散る粒と同じ決まり)
  function update(dt) {
    let n = 0;
    for (const p of pool) {
      if (!p.alive) continue;
      p.age += dt;
      if (p.age >= p.life) { p.alive = false; continue; }
      p.vy -= 6.0 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.05) { p.y = 0.05; p.vy = 0; p.vx *= 0.8; p.vz *= 0.8; }
      const k = p.age / p.life;
      const s = (k < 0.7 ? 1 : (1 - k) / 0.3) * p.size;
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.rx + p.age * 4, p.ry, p.rz + p.age * 3);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      mesh.setMatrixAt(n++, dummy.matrix);
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
  }

  function clear() {
    for (const p of pool) p.alive = false;
    mesh.count = 0;
  }

  function count() {
    let n = 0;
    for (const p of pool) if (p.alive) n++;
    return n;
  }

  return { dust, update, clear, count };
}