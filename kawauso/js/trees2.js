import * as THREE from 'three';
import { height, pathDist, slopeAt } from './ground.js';
import { rnd, V3, taperTube, paint, merge, blob, bigTreeVariant } from './trees.js';
import { palmVariant } from './palm.js';
import { plantTufts } from './grass.js';
import { addSolid } from './solid.js';

// ---- tree 3: low bush — many stems from the ground, small blobs, blossoms ----
// exported so place-forest.js can reuse the exact island-bush shape
export function bushVariant() {
  const wood = [], can = [], tips = [];
  const nb = 5 + Math.floor(rnd() * 3); // 5..7 stems
  for (let k = 0; k < nb; k++) {
    const a = (k / nb) * Math.PI * 2 + rnd() * 0.6;
    const rr = 0.3 + rnd() * 0.35, hh = 0.45 + rnd() * 0.4;
    const tip = V3(Math.cos(a) * rr, hh, Math.sin(a) * rr);
    tips.push(tip);
    wood.push(paint(taperTube([
      V3(0, -0.1, 0), V3(tip.x * 0.45, hh * 0.55, tip.z * 0.45), tip,
    ], [0.035, 0.024, 0.01], 5),
    (col, _x, y) => col.setHex(0x6a4f33).multiplyScalar(0.8 + y)));
  }
  const g1 = new THREE.Color(0x58b04a), g2 = new THREE.Color(0x2e7a30);
  const spots = tips.concat([V3(0, 0.75 + rnd() * 0.2, 0)]);
  for (const tip of spots) {
    const r = 0.2 + rnd() * 0.18;
    const g = blob(r, rnd() * 20, 0.9);
    g.translate(tip.x, tip.y + r * 0.4, tip.z);
    const jit = rnd();
    paint(g, (col, x, y) => {
      col.copy(g2).lerp(g1, Math.min(1, Math.max(0, (y - tip.y) / (r * 2) + 0.4)));
      col.offsetHSL((jit - 0.5) * 0.05, 0, Math.sin(x * 9 + y * 7) * 0.04);
    });
    can.push(g);
  }
  // white or pink blossoms scattered on the blobs
  const fc = rnd() < 0.5 ? new THREE.Color(0xffffff) : new THREE.Color(0xffb0c4);
  const nFl = 7 + Math.floor(rnd() * 4);
  for (let i = 0; i < nFl; i++) {
    const tip = spots[Math.floor(rnd() * spots.length)];
    const a = rnd() * Math.PI * 2, e = rnd() * 0.9;
    const fl = new THREE.SphereGeometry(0.045 + rnd() * 0.02, 6, 5);
    fl.translate(tip.x + Math.cos(a) * 0.26, tip.y + 0.1 + e * 0.2, tip.z + Math.sin(a) * 0.26);
    paint(fl, c => c.copy(fc));
    can.push(fl);
  }
  return { trunk: merge(wood), canopy: merge(can) };
}
// ---- placement: heroes visible from the title camera, others scattered ----
export function createTrees(scene) {
  const barkM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  const leafM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  const frondM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
  // big-tree canopy is thin leaves -> both faces must be visible; a weak
  // self-glow in leaf green keeps the undersides readable dark green in shade
  const bigLeafM = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.9, side: THREE.DoubleSide,
    emissive: 0x4f9c3f, emissiveIntensity: 0.2 });

  const bigV = [0, 1, 2, 3].map(bigTreeVariant);
  const bushV = [0, 1, 2].map(bushVariant);
  // trunks stay clear of the (now narrow) trail; canopies may overhang it
  const spotOk = (x, z, minH) =>
    height(x, z) > minH && pathDist(x, z) > 1.7 && slopeAt(x, z) < 0.6;
  // heroes: big tree right of the otter & clear of the tower line, palm deeper
  const spots = [
    ['big', -0.5, 2.5, 1.12], ['palm', -3.5, 5.5, 1.1],
    ['big', -19, 9], ['big', -13, -12], ['big', 9, 9], ['big', 21, -20], ['big', -22, -6],
    ['big', 4, -22], ['big', 12, -1], ['palm', 6, 17], ['palm', 13, 7], ['palm', 1, -7],
    ['palm', -5, -16], ['palm', 19, -2], ['bush', -6, 9], ['bush', -12, 3], ['bush', 2, 8],
    ['bush', 7, 3], ['bush', -2, -4], ['bush', 11, -8], ['bush', -15, 8], ['bush', 5, 13],
  ];
  const list = [];
  for (const [type, x, z, s0] of spots) {
    if (!spotOk(x, z, type === 'bush' ? 0.7 : 0.8)) continue;
    if (list.some(p => Math.hypot(p.x - x, p.z - z) < 2.4)) continue;
    list.push({ type, x, z, s: s0 || 0.85 + rnd() * 0.4, ry: rnd() * Math.PI * 2 });
  }

  // trunks block the otter (solid.js list); bushes stay walk-through.
  // no rnd() calls here, so every placement above is unchanged
  for (const tr of list)
    if (tr.type !== 'bush')
      addSolid(tr.x, tr.z, (tr.type === 'big' ? 0.36 : 0.31) * tr.s + 0.35);

  const count = t => list.filter(p => p.type === t).length;
  const im = (geo, mat, n) => {
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, n));
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  const defs = {
    big:  { t: im(bigV[0].trunk, barkM, count('big')), c: im(bigV[0].canopy, bigLeafM, count('big')), vs: bigV, sink: 0.12, amp: 0.022 },
    bush: { t: im(bushV[0].trunk, barkM, count('bush')), c: im(bushV[0].canopy, leafM, count('bush')), vs: bushV, sink: 0.05, amp: 0.05 },
  };

  // per-instance transforms; canopy/crown instances also sway in the wind
  const dummy = new THREE.Object3D();
  const sway = [];
  const tint = new THREE.Color();
  const counters = { big: 0, bush: 0 };
  const heroBig = new THREE.Vector3(), heroPalm = new THREE.Vector3();
  let heroPalmR = 3.2; // world bounding radius of the hero palm, for look.view(6)
  for (const tr of list) {
    if (tr.type === 'palm') {
      // one mesh pair per palm: its own frond count, poses and nut cluster
      const v = palmVariant();
      const sy = tr.s * (0.92 + rnd() * 0.16);
      const tm = new THREE.Mesh(v.trunk, barkM);
      tm.position.set(tr.x, height(tr.x, tr.z) - 0.15, tr.z);
      tm.rotation.y = tr.ry;
      tm.scale.set(tr.s, sy, tr.s);
      tm.castShadow = tm.receiveShadow = true;
      const cm = new THREE.Mesh(v.crown, frondM);
      const baseY = height(tr.x, tr.z) - 0.15;
      const c = Math.cos(tr.ry), sn = Math.sin(tr.ry);
      cm.position.set(
        tr.x + (v.top.x * c + v.top.z * sn) * tr.s,
        baseY + v.top.y * sy,
        tr.z + (-v.top.x * sn + v.top.z * c) * tr.s);
      cm.rotation.y = tr.ry;
      cm.scale.set(tr.s, sy, tr.s);
      cm.castShadow = cm.receiveShadow = true;
      scene.add(tm, cm);
      v.crown.computeBoundingSphere();
      const R = tr.s * (v.top.y * 0.55 + v.crown.boundingSphere.radius * 0.95 + 0.3);
      if (tr.x === -3.5 && tr.z === 5.5) { heroPalm.set(tr.x, baseY, tr.z); heroPalmR = R; }
      sway.push({ mesh: cm, q: cm.quaternion.clone(), ph: rnd() * 6, amp: 0.05 });
      continue;
    }
    const d = defs[tr.type];
    const i = counters[tr.type]++;
    const baseY = height(tr.x, tr.z) - d.sink;
    dummy.position.set(tr.x, baseY, tr.z);
    dummy.rotation.set(0, tr.ry, 0);
    dummy.scale.set(tr.s, tr.s * (0.92 + rnd() * 0.16), tr.s);
    dummy.updateMatrix();
    d.t.setMatrixAt(i, dummy.matrix);
    tint.setHSL((rnd() - 0.5) * 0.04, 1, 0.92 + rnd() * 0.12);
    dummy.updateMatrix();
    d.c.setMatrixAt(i, dummy.matrix);
    d.c.setColorAt(i, tint);
    sway.push({ m: d.c, i, pos: dummy.position.clone(), q: dummy.quaternion.clone(),
                s: dummy.scale.clone(), ph: rnd() * 6, amp: d.amp });
    if (tr.type === 'big' && tr.x === -0.5 && tr.z === 2.5) heroBig.set(tr.x, baseY, tr.z);
  }

  // fallen leaves around each trunk base; the old green cones are gone —
  // real grass tufts from grass.js now hug the trunks instead
  const leafGeo = new THREE.CircleGeometry(0.09, 6);
  leafGeo.rotateX(-Math.PI / 2);
  const leaves = new THREE.InstancedMesh(leafGeo,
    new THREE.MeshStandardMaterial({ roughness: 1 }), list.length * 4);
  leaves.receiveShadow = true;
  const cC = new THREE.Color(0xa8842e), cD = new THREE.Color(0x6a5228);
  let ln = 0;
  for (const tr of list) {
    const h = height(tr.x, tr.z);
    for (let k = 0; k < 4; k++, ln++) {
      const a = rnd() * Math.PI * 2, r = (0.4 + rnd() * 0.8) * tr.s;
      dummy.position.set(tr.x + Math.cos(a) * r, h + 0.02, tr.z + Math.sin(a) * r);
      dummy.rotation.set(0, rnd() * Math.PI, 0);
      dummy.scale.setScalar(0.7 + rnd() * 0.8);
      dummy.updateMatrix();
      leaves.setMatrixAt(ln, dummy.matrix);
      leaves.setColorAt(ln, tint.copy(cC).lerp(cD, rnd()));
    }
  }
  leaves.count = ln;
  scene.add(leaves);
  plantTufts(scene, list.map(tr => ({ x: tr.x, z: tr.z, r: 0.55 * tr.s + 0.3, n: 7 })));
  // wind: slow sway of canopies / crowns about their pivot
  const sq = new THREE.Quaternion(), eu = new THREE.Euler();
  function update(t) {
    for (const s of sway) {
      eu.set(Math.cos(t * 0.7 + s.ph * 1.3) * s.amp * 0.6, 0, Math.sin(t * 0.9 + s.ph) * s.amp);
      sq.setFromEuler(eu).multiply(s.q);
      if (s.mesh) { s.mesh.quaternion.copy(sq); continue; } // palm crown: own mesh
      dummy.position.copy(s.pos);
      dummy.quaternion.copy(sq);
      dummy.scale.copy(s.s);
      dummy.updateMatrix();
      s.m.setMatrixAt(s.i, dummy.matrix);
    }
    for (const key of ['big', 'bush']) defs[key].c.instanceMatrix.needsUpdate = true;
  }
  return { update, heroBig, heroPalm, heroPalmR };
}