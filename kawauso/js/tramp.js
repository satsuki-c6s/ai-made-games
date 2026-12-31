import * as THREE from 'three';
import { height } from './ground.js';

// Round 18 trampolines, round 21 restyle: diameter 3.2, height 0.5 — a fat
// pale-aqua/cream striped rim, a warm-yellow cloth with a dark-brown otter
// paw print in the middle (one big pad + five little toes), six light-wood
// legs. The big-bounce burst is water droplets (pale aqua), not stars.
// The rim stays LEVEL on slopes — each leg's length follows the ground under
// its foot. Sizes checked against the otter (1.3): rim 3.2 across, cloth
// 0.45 above the ground (below the otter's knees), print ~1.3 across
// (round 24: half the cloth diameter, was ~0.7).
// Physics numbers live in main.js (the 1/120 s substeps); this file owns the
// look, the dip/wobble, the rim blocking and the 11.5 droplet burst.
import { merge } from './trees.js';
const RIM_R = 1.6, CLOTH_R = 1.32, CONTACT_R = 1.25, TOP_Y = 0.5;
const CLOTH_Y = 0.40;                       // cloth rest height above ground
const AQUA = 0xa9d9e3, CREAM = 0xf6efdd;   // rim stripes
const CLOTH = 0xf6c445;                    // warm yellow cloth
const PAW = 0x5b3a24;                      // dark-brown otter paw print
const WOOD = 0xc99a63;                     // light wood legs
const DROP = 0x8fd4ee;                     // pale-aqua water droplets

// A = on the starting beach by the title camera — the title frame covers the
//     whole beach around the spawn, so this is the closest spot that stays
//     fully out of it (checked with the wobble at aspects 1.33..2.4); practice
//     only. B = the north rim of the forest clearing (0,58). C = the lowest
//     platform of the rock terrace, at the foot of the steps.
//     D = round 20, the beach south of the rock terrace: a running jump off
//     the 9-high plateau's south lip (z 76, x ~70) drops onto it, and the big
//     bounce from there reaches the high step at (68.9, 88).
export const TRAMP_SPOTS = [
  { x: -9.5, z: 19.5 }, { x: 0, z: 63.8 }, { x: 44, z: 62 }, { x: 70, z: 83 },
];

// otter paw print: one big pad + five small toes fanned above it, flat in XZ
function pawGeometry() {
  const parts = [];
  const disc = (r, x, z) => {
    const g = new THREE.CircleGeometry(r, 14);
    const n = g.attributes.position.count, col = new Float32Array(n * 3);
    const c = new THREE.Color(PAW);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.rotateX(-Math.PI / 2);
    g.translate(x, 0, z);
    parts.push(g);
  };
  disc(0.20, 0, 0.14);                              // the pad
  for (let i = 0; i < 5; i++) {                    // five toes, fanned "up"
    const a = -Math.PI / 2 + (i - 2) * 0.40;
    disc(0.085, Math.cos(a) * 0.34, 0.14 + Math.sin(a) * 0.34);
  }
  return merge(parts);
}

export function createTrampolines(scene) {
  // ---- one trampoline ----
  const rimMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
  const clothMat = new THREE.MeshStandardMaterial({ color: CLOTH, roughness: 0.85, side: THREE.DoubleSide });
  const pawMat = new THREE.MeshStandardMaterial({ color: PAW, roughness: 0.6 });
  const legMat = new THREE.MeshStandardMaterial({ color: WOOD, roughness: 0.55 });
  const legGeo = new THREE.CylinderGeometry(0.065, 0.075, 1, 10);

  function makeRim() {
    const g = new THREE.TorusGeometry(RIM_R - 0.18, 0.18, 10, 48);
    // fat pale-aqua/cream stripes: 12 + 12 around the ring, per tubular segment
    const pos = g.attributes.position, col = new Float32Array(pos.count * 3);
    const cr = new THREE.Color(AQUA), cw = new THREE.Color(CREAM), c = new THREE.Color();
    const per = 48 / 12; // tubular segments per stripe block
    for (let i = 0; i < pos.count; i++) {
      // TorusGeometry vertex order: (radial+1) rows of (tubular+1) vertices,
      // so the tubular segment is i % 49
      const seg = i % 49;
      c.copy(Math.floor(seg / per) % 2 === 0 ? cr : cw);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = new THREE.Mesh(g, rimMat);
    m.rotation.x = Math.PI / 2; m.position.y = TOP_Y - 0.18; // top edge at 0.5
    m.castShadow = m.receiveShadow = true;
    return m;
  }

  const pawGeo = pawGeometry();

  const tramps = TRAMP_SPOTS.map(spot => {
    const g = new THREE.Group();
    const baseY = height(spot.x, spot.z);
    g.position.set(spot.x, baseY, spot.z);
    g.add(makeRim());
    const cloth = new THREE.Mesh(new THREE.CircleGeometry(CLOTH_R, 40), clothMat);
    cloth.rotation.x = -Math.PI / 2; cloth.position.y = CLOTH_Y;
    cloth.receiveShadow = true;
    g.add(cloth);
    const paw = new THREE.Mesh(pawGeo, pawMat);
    // round 24: the print grows to ~half the cloth diameter (0.66 × 2 ≈ 1.3,
    // cloth 2.64 across) — still well inside the cloth edge
    paw.scale.setScalar(2.0);
    paw.position.y = CLOTH_Y + 0.006; paw.castShadow = true;
    g.add(paw);
    // six yellow legs; each one's length follows the ground under its foot,
    // so the rim stays level even on a slope
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
      const fx = Math.cos(a) * 1.30, fz = Math.sin(a) * 1.30;
      const gh = height(spot.x + fx, spot.z + fz) - baseY; // local ground
      const top = TOP_Y - 0.30;                            // rim underside
      const len = Math.max(0.08, top - gh);
      const leg = new THREE.Mesh(legGeo, legMat);
      leg.scale.y = len; leg.position.set(fx, gh + len / 2, fz);
      leg.castShadow = true;
      g.add(leg);
    }
    scene.add(g);
    return { x: spot.x, y: baseY + CLOTH_Y, z: spot.z, r: RIM_R, cloth, paw, dipT: -1 };
  });

  // ---- the 11.5 burst: 8 little water droplets fly out, spin and fade ----
  const burstGeo = new THREE.SphereGeometry(0.10, 10, 8);
  burstGeo.scale(1, 1.45, 1); // stretched into a droplet
  const burstMat = new THREE.MeshStandardMaterial({
    color: DROP, roughness: 0.25, transparent: true, opacity: 1 });
  const burst = [];
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(burstGeo, burstMat.clone());
    m.visible = false; m.renderOrder = 3;
    scene.add(m);
    burst.push({ m, life: 0, vx: 0, vy: 0, vz: 0, spin: 0 });
  }
  function spawnBurst(x, y, z) {
    burst.forEach((p, i) => {
      const a = i / 8 * Math.PI * 2;
      p.life = 0.9; p.m.visible = true;
      p.m.position.set(x + Math.cos(a) * 0.15, y + 0.1, z + Math.sin(a) * 0.15);
      p.m.scale.setScalar(1); p.m.material.opacity = 1;
      p.vx = Math.cos(a) * 3.2; p.vz = Math.sin(a) * 3.2; p.vy = 2.6 + (i % 2) * 0.7;
      p.spin = (i % 2 ? 1 : -1) * (7 + i);
    });
  }

  // contact: cloth under the feet while falling -> the trampoline object
  function contact(pos) {
    if (!pos) return null;
    for (const t of tramps) {
      const dx = pos.x - t.x, dz = pos.z - t.z;
      if (dx * dx + dz * dz > CONTACT_R * CONTACT_R) continue;
      if (pos.y <= t.y + 0.02 && pos.y >= t.y - 0.5) return t;
    }
    return null;
  }
  // the rim is solid from the side: below the cloth, push the otter out
  function blockRims(pos, pr = 0.3) {
    for (const t of tramps) {
      if (pos.y > t.y - 0.08) continue; // at/above cloth level: can land on top
      const dx = pos.x - t.x, dz = pos.z - t.z, min = t.r + pr;
      const d2 = dx * dx + dz * dz;
      if (d2 >= min * min || d2 < 1e-8) continue;
      const d = Math.sqrt(d2);
      pos.x = t.x + (dx / d) * min; pos.z = t.z + (dz / d) * min;
    }
  }
  function bounce(t, big) {
    t.dipT = 0;
    if (big) spawnBurst(t.x, t.y, t.z);
  }

  function update(dt) {
    for (const t of tramps) {
      if (t.dipT < 0) continue;
      t.dipT += dt;
      // dent to -0.35 at once, back to rest in 0.25 s with a slight wobble
      const k = t.dipT / 0.25;
      const off = k >= 1 ? 0 : -0.35 * (1 - k) * Math.cos(t.dipT * 26);
      t.cloth.position.y = CLOTH_Y + off;
      t.paw.position.y = CLOTH_Y + 0.006 + off;
      if (k >= 1) { t.dipT = -1; t.cloth.position.y = CLOTH_Y; t.paw.position.y = CLOTH_Y + 0.006; }
    }
    for (const p of burst) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) { p.m.visible = false; continue; }
      p.m.position.x += p.vx * dt; p.m.position.z += p.vz * dt;
      p.m.position.y += p.vy * dt; p.vy -= 9 * dt;
      p.m.rotation.x += p.spin * dt; p.m.rotation.y += p.spin * 0.7 * dt;
      p.m.scale.setScalar(Math.max(0.2, p.life / 0.9));
      p.m.material.opacity = Math.min(1, p.life / 0.45);
    }
  }

  const list = tramps.map(t => ({ x: t.x, y: t.y, z: t.z, r: t.r }));
  return { list, contact, blockRims, bounce, update };
}