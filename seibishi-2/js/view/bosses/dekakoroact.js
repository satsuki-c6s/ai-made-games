// でかコロの絵の動きのまとめ (074): 土けむり・のけられた敵の絵・床の白い筋・
// 分かれた時の紙ふぶきと輪 (js/view/bosses/dekakoro.js の draw から呼ぶ)。
// 毎コマ新しい物を作らない (一時変数はここで使い回す)。
import * as THREE from 'three';
import { GOLDEN, TAU } from './dekakoroparts.js';

const DUST_N = 24;      // 土けむりの枠 (roll 10 杯/秒・aim・着地)
const PIN_N = 6;        // のけられた敵の絵 (高く飛んで着く)
const CONF_S = 12;      // 分かれた時の赤い紙ふぶき

export { DUST_N, PIN_N, CONF_S };

// 使い回しの一時変数 (毎コマ新品を作らない)。
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

// 紙ふぶきの束 (InstancedMesh。色は i 番目で回す)。build のときだけ使う。
export function mkConf(scene, n, palette) {
  const im = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.16, 0.11),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true }),
    n);
  im.count = 0;
  im.frustumCulled = false;
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) im.setColorAt(i, c.set(palette[i % palette.length]));
  im.instanceColor.needsUpdate = true;
  scene.add(im);
  return im;
}

// 土けむりを 1 杯予約 (枠は round-robin)。sz は大きさ。
export function putDust(b, x, y, z, sz, now) {
  const d = b.dust[b.dustI];
  d.x = x; d.y = y; d.z = z; d.t0 = now; d.life = 0.6; d.sz = sz;
  b.dustI = (b.dustI + 1) % DUST_N;
}

// 土けむりの更新 (上がって 広がって しぼむ)。
export function dustTick(b, now) {
  let n = 0;
  for (let i = 0; i < DUST_N; i++) {
    const d = b.dust[i];
    if (d.t0 < 0) continue;
    const u = (now - d.t0) / d.life;
    if (u >= 1) { d.t0 = -1; continue; }
    const sc = d.sz * (0.6 + u * 1.1);
    _p.set(d.x, d.y + u * 0.5, d.z);
    _q.identity();
    _m.compose(_p, _q, _s.set(sc, sc, sc));
    b.dustIM.setMatrixAt(n, _m);
    n++;
  }
  b.dustIM.count = n;
  b.dustIM.instanceMatrix.needsUpdate = true;
}

// のけられた敵の絵を 1 体予約 (枠が空いている所から)。
export function spawnPin(b, en, e, now) {
  for (let i = 0; i < PIN_N; i++) {
    const p = b.pins[i];
    if (p.on) continue;
    p.on = true; p.t0 = now; p.puffed = false;
    p.x = en.x; p.z = en.z;
    let dx = en.x - e.x, dz = en.z - e.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.01) { dx = e.dx; dz = e.dz; } else { dx /= d; dz /= d; }
    p.dx = dx; p.dz = dz;
    p.mesh.visible = true;
    return;
  }
}

// のけられた敵の絵の更新: 高さ 4 まで上がり ぼんぼりと回り、0.18 秒で ぽん と着いて つぶれる。
export function pinTick(b, now, r) {
  for (let i = 0; i < PIN_N; i++) {
    const p = b.pins[i];
    if (!p.on) continue;
    const u = now - p.t0;
    if (u < 1.0) {
      const h = 4 * 4 * u * (1 - u);          // 高さ 4 まで上がる山なり
      p.mesh.visible = true;
      p.mesh.position.set(p.x + p.dx * u * 2.0, 0.25 * r + h, p.z + p.dz * u * 2.0);
      p.mesh.rotation.z = u * TAU;           // ぼんぼりと回る
      p.mesh.rotation.x = u * TAU;
      p.mesh.scale.set(0.16, 0.24, 0.16);
    } else if (u < 1.18) {
      const v = (u - 1.0) / 0.18;             // ぽん と着いて つぶれる
      const sn = Math.sin(Math.PI * v);
      p.mesh.position.set(p.x + p.dx * 2.0, 0.12, p.z + p.dz * 2.0);
      p.mesh.scale.set(0.16 * (1 + 0.5 * sn), 0.24 * (1 - 0.6 * sn), 0.16 * (1 + 0.5 * sn));
      if (!p.puffed) {
        p.puffed = true;
        putDust(b, p.mesh.position.x, 0.1, p.mesh.position.z, 0.3, now);
      }
    } else {
      p.on = false;
      p.mesh.visible = false;
    }
  }
}

// 床の白い筋 2 本: roll の間は後ろに、終わってから 0.4 秒でしぼむ。
export function streakTick(b, st, e, now, r) {
  if (st === 'roll') {
    b.streakT = -1;
    b.streakMat.opacity = 0.7;
    const px = e.x - e.dx * 1.6 * r * 0.6, pz = e.z - e.dz * 1.6 * r * 0.6;
    for (let i = 0; i < 2; i++) {
      const s = b.streaks[i];
      s.visible = true;
      s.position.set(px + e.dz * (i === 0 ? -0.5 : 0.5) * r, 0.02,
        pz - e.dx * (i === 0 ? -0.5 : 0.5) * r);
      s.rotation.y = Math.atan2(e.dx, e.dz);
      s.scale.set(r, r, r);
    }
    return;
  }
  if (b.streakT < 0 && b.streaks[0].visible) b.streakT = now;
  if (b.streakT >= 0) {
    const u = (now - b.streakT) / 0.4;
    if (u < 1) {
      b.streakMat.opacity = 0.7 * (1 - u);
    } else {
      b.streakT = -1;
      b.streakMat.opacity = 0.7;
      b.streaks[0].visible = false;
      b.streaks[1].visible = false;
    }
  } else {
    b.streaks[0].visible = false;
    b.streaks[1].visible = false;
  }
}

// 分かれた時 (shrinkT の始めから 0.5 秒): 赤い紙ふぶきと白い輪。
export function shrinkFx(b, e, now, r) {
  if (b.shrinkFxT < 0) return;
  const tt = now - b.shrinkFxT;
  if (tt < 0.5) {
    const u = tt / 0.5;
    b.confShrink.count = CONF_S;
    b.confShrink.material.opacity = 1 - u;
    for (let i = 0; i < CONF_S; i++) {
      const a = i * GOLDEN;
      const spd = 2.5 + (i % 4) * 0.6;
      const vy = 3.5 + (i % 5) * 0.5;
      _p.set(e.x + Math.cos(a) * spd * tt, 1.2 * r + vy * tt - 4.9 * tt * tt,
        e.z + Math.sin(a) * spd * tt);
      _e.set(tt * (2 + i % 3), tt * 3, a);
      _q.setFromEuler(_e);
      _m.compose(_p, _q, _s.set(1, 1, 1));
      b.confShrink.setMatrixAt(i, _m);
    }
    b.confShrink.instanceMatrix.needsUpdate = true;
    b.ring.visible = true;
    b.ring.position.set(e.x, 0.03, e.z);
    const rs = r * (1 + 2.5 * u);
    b.ring.scale.set(rs, rs, rs);
    b.ring.material.opacity = 0.85 * (1 - u);
  } else {
    b.shrinkFxT = -1;
    b.confShrink.count = 0;
    b.ring.visible = false;
  }
}