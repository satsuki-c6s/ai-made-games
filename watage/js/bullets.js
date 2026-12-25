// 弾 (光る種) の InstancedMesh。units.js から分けた (600 行の決まり・回 42)。
// 動きは経った時間で計算する (RULES)。粒はプールして使い回す (I15)。
import * as THREE from 'three';
import { glowTexture, streakTexture } from './fx.js';

const MAX_BULLET = 1000;   // 「1,000 発飛んでも白く飛ばず」の量 (ART「弾」)
const GLOW_OP = 0.34;      // 弾のその場の光の基準 opacity (3 周目: 明るい野でも見える量)
const TRAIL_OP = 0.28;     // 光る筋 (しっぽが引く帯) の基準 opacity (3 周目)
const TRAIL_LEN = 3.0;     // 筋の長さ (進む方向 z・3 周目で長く)
const TRAIL_W = 0.62;      // 筋の幅 (3 周目で少し太く)
const DENS_N = 90;         // ここまで弾が飛んでいれば全輝度・超えると薄くする
                           // (1,000 発でも白く飛ばず・敵が見える量)

export function createBullets(scene) {
  // 頭 (3 周目・回 90): 0.07 だとのっぺらの点にしか見えないので少し大きく。
  // opaque の小さい球のままなので白くならない量 (光は下の additive の側)。
  const mesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.09, 6, 5),
    new THREE.MeshBasicMaterial({ color: 0xffe97a }),
    MAX_BULLET
  );
  mesh.frustumCulled = false;
  mesh.count = 0;
  scene.add(mesh);

  // 光る筋の後ろの光: やわらかい黄の光の plane (additive・小さく薄く)。
  // depthWrite は false なので敵や兵を隠さない。1,000 発でも白くならない量。
  const glowMesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.6, 0.6),
    new THREE.MeshBasicMaterial({
      map: glowTexture(), color: 0xffe97a, transparent: true, opacity: 0.3,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }),
    MAX_BULLET
  );
  glowMesh.frustumCulled = false;
  glowMesh.count = 0;
  glowMesh.renderOrder = 4;
  scene.add(glowMesh);

  // 光る筋 (2 周目・回 56): 横に寝たしっぽが引く帯。追いかけるカメラから
  // 見ても「進む方向的な筋」が読める (z に伸ばした球は後ろからだと点に見える)。
  // additive + 薄く + depthWrite false なので敵や兵を隠さない。
  const trailGeo = new THREE.PlaneGeometry(1, 1);
  trailGeo.rotateX(-Math.PI / 2);
  const trailMesh = new THREE.InstancedMesh(
    trailGeo,
    new THREE.MeshBasicMaterial({
      map: streakTexture(), color: 0xffe97a, transparent: true, opacity: TRAIL_OP,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }),
    MAX_BULLET
  );
  trailMesh.frustumCulled = false;
  trailMesh.count = 0;
  trailMesh.renderOrder = 3;
  scene.add(trailMesh);

  const dummy = new THREE.Object3D();
  const pool = [];
  for (let i = 0; i < MAX_BULLET; i++) pool.push({ alive: false, x: 0, y: 0, z: 0 });

  function fire(x, y, z, vx = 0) {
    for (const b of pool) {
      if (!b.alive) { b.alive = true; b.x = x; b.y = y; b.z = z; b.vx = vx; return; }
    }
  }

  // bossTarget: { x, z, r, dmg, onHit() } があれば大ボスにも当たる。
  // giantTargets: [{ x, z, r, damage(n) }] があれば巨人にも当たる。
  // power: 店で買った弾の強さ (巨人 1 発あたりのダメージに足る)。いらない時は 0。
  function update(dt, enemies, squadZ, bossTarget, giantTargets, power = 0) {
    let kills = 0;
    for (const b of pool) {
      if (!b.alive) continue;
      b.z -= 45 * dt;
      b.x += (b.vx || 0) * dt;
      if (b.z < squadZ - 95) { b.alive = false; continue; }
      if (bossTarget) {
        const dx = b.x - bossTarget.x, dz = b.z - bossTarget.z;
        const r = bossTarget.r + 0.3;
        if (dx * dx + dz * dz < r * r) {
          // 当たった位置も渡す: 大ボスの被弾の光り (回 56)
          bossTarget.onHit(bossTarget.dmg || 1, b.x, b.z);
          b.alive = false;
          continue;
        }
      }
      if (giantTargets) {
        let hitGiant = false;
        for (const g of giantTargets) {
          const dx = b.x - g.x, dz = b.z - g.z;
          const r = g.r + 0.3;
          if (dx * dx + dz * dz < r * r) {
            g.damage(1 + power);
            hitGiant = true;
            break;
          }
        }
        if (hitGiant) { b.alive = false; continue; }
      }
      // 当たりは升目から (近くの升目だけ調べる。全一覧の舐めさは無くす)
      const hit = enemies.nearestIn(b.x, b.z, 0.55);
      if (hit) {
        enemies.kill(hit);
        b.alive = false;
        kills++;
      }
    }
    let n = 0;
    for (const b of pool) {
      if (!b.alive) continue;
      // 進む方向 (z) に伸ばした光る筋 + その場に薄い光 + しっぽが引く帯
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 4.5);
      dummy.updateMatrix();
      mesh.setMatrixAt(n, dummy.matrix);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      glowMesh.setMatrixAt(n, dummy.matrix);
      // 帯は頭の少し後ろからしっぽ側 (カメラ側 +z) へ引く
      dummy.position.set(b.x, b.y, b.z + TRAIL_LEN * 0.5 - 0.15);
      dummy.scale.set(TRAIL_W, 1, TRAIL_LEN);
      dummy.updateMatrix();
      trailMesh.setMatrixAt(n, dummy.matrix);
      n++;
    }
    mesh.count = n;
    glowMesh.count = n;
    trailMesh.count = n;
    // 飛んでいる弾が多いほど光と筋を薄く: 1,000 発でも白く飛ばず、
    // 敵が見える量 (ART「弾」)。少ない時は基準の輝度そのもの。
    const dens = Math.min(1, DENS_N / Math.max(1, n));
    glowMesh.material.opacity = GLOW_OP * (0.35 + 0.65 * dens);
    trailMesh.material.opacity = TRAIL_OP * (0.3 + 0.7 * dens);
    mesh.instanceMatrix.needsUpdate = true;
    glowMesh.instanceMatrix.needsUpdate = true;
    trailMesh.instanceMatrix.needsUpdate = true;
    return kills;
  }

  function clear() {
    for (const b of pool) b.alive = false;
    mesh.count = 0;
    glowMesh.count = 0;
    trailMesh.count = 0;
  }

  // 今飛んでいる弾の数 (面の片付けの検査用・I29)
  function count() {
    let n = 0;
    for (const b of pool) if (b.alive) n++;
    return n;
  }

  return { fire, update, clear, count };
}