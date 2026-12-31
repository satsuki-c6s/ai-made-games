// trail.js — round 33: the way up to the mid step, marked without words.
// Six otter prints (the beach print shape, a little darker brown since they
// sit on grass) lead from the dirt trail to trampoline 3 at (44, 62); seven
// little glowing aqua dots (0.18 across) float along a mountain-shaped arc
// from the trampoline up to the mid step top, bobbing slowly. Touching a dot
// pops it away at once; it comes back 4 s later. Nothing here is solid.
import * as THREE from 'three';
import { height } from './ground.js';
import { footGeo } from './beach.js';
import { TRAMP_SPOTS } from './tramp.js';

// the print line: trail edge -> trampoline rim (probed against pathDist and
// the rim radius 1.6; the last print lands at the rim)
const PRINTS = [
  [46.66, 59.46], [46.25, 59.62], [46.08, 60.02],
  [45.67, 60.18], [45.50, 60.58], [45.09, 60.74],
];
// the arc ends over the mid step centre (step.js SPOTS[1])
const MID = { x: 40.9, z: 66.6 };
const MID_RISE = 6.3; // step.js mid: above trampoline 3, rise 6.3

export function createTrail(scene) {
  // ---- the prints: same geometry as the beach footprints, brown on grass --
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true, transparent: true, depthWrite: false,
    roughness: 1, side: THREE.DoubleSide });
  const mesh = new THREE.InstancedMesh(footGeo(), mat, PRINTS.length);
  mesh.name = 'trail-foot'; mesh.receiveShadow = true;
  const dummy = new THREE.Object3D(), M = new THREE.Matrix4();
  const brown = new THREE.Color(0x5d4428); // darker than the grass around it
  const t3 = TRAMP_SPOTS[2];
  PRINTS.forEach(([x, z], k) => {
    const h = height(x, z), e = 0.2;
    const n = new THREE.Vector3(-(height(x + e, z) - height(x - e, z)) / (2 * e), 1,
      -(height(x, z + e) - height(x, z - e)) / (2 * e)).normalize(); // hugs slope
    // walking direction: toward the trampoline; local +z is the print's front
    const dx = t3.x - x, dz = t3.z - z, L = Math.hypot(dx, dz);
    const hd = new THREE.Vector3(dx / L, 0, dz / L);
    const zA = hd.addScaledVector(n, -hd.dot(n)).normalize();
    M.makeBasis(new THREE.Vector3().crossVectors(n, zA), n, zA);
    dummy.quaternion.setFromRotationMatrix(M);
    dummy.position.set(x, h + 0.015, z);
    dummy.scale.setScalar(k % 2 ? 1.06 : 0.96); // a little L/R variety
    dummy.updateMatrix();
    mesh.setMatrixAt(k, dummy.matrix);
    mesh.setColorAt(k, brown);
  });
  scene.add(mesh);

  // ---- the floating dots: trampoline cloth -> mid step top, one arc -------
  const y0 = height(t3.x, t3.z) + 0.4 + 0.35;   // just above the cloth
  const y1 = height(t3.x, t3.z) + 0.4 + MID_RISE + 0.5; // above the step top
  const dotGeo = new THREE.SphereGeometry(0.09, 10, 8); // 0.18 across
  const dots = [];
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const x = t3.x + (MID.x - t3.x) * t;
    const z = t3.z + (MID.z - t3.z) * t;
    const y = y0 + (y1 - y0) * t + Math.sin(Math.PI * t) * 1.2; // mountain arc
    const m = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({
      color: 0x9feaff, transparent: true, opacity: 0.95, depthWrite: false }));
    m.position.set(x, y, z); m.renderOrder = 3;
    scene.add(m);
    dots.push({ m, y, ph: i * 0.9, hide: 0 });
  }

  // pos = the otter's feet; a touch (body centre within ~0.55) pops the dot
  function update(dt, t, pos, active) {
    for (const d of dots) {
      if (d.hide > 0) { // popped: gone 4 s, then it eases back
        d.hide -= dt;
        if (d.hide <= 0) { d.m.visible = true; d.m.scale.setScalar(0.2); d.m.material.opacity = 0; }
        continue;
      }
      if (d.m.scale.x < 1) {
        const s = Math.min(1, d.m.scale.x + dt * 3);
        d.m.scale.setScalar(s);
        d.m.material.opacity = 0.95 * s;
      }
      d.m.position.y = d.y + Math.sin(t * 1.1 + d.ph) * 0.07; // slow bob
      if (active && pos) {
        const dx = pos.x - d.m.position.x;
        const dy = pos.y + 0.6 - d.m.position.y;
        const dz = pos.z - d.m.position.z;
        if (dx * dx + dy * dy + dz * dz < 0.3) { d.hide = 4; d.m.visible = false; }
      }
    }
  }
  return { update };
}