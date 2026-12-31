import * as THREE from 'three';
import { height, pathDist, slopeAt } from './ground.js';
import { V3, taperTube, paint, merge, blob } from './trees.js';
import { bushVariant } from './trees2.js';
import { palmVariant } from './palm.js';
import { tuftGeometry, groundTint } from './grass.js';
import { stemGeometry, headGeometry, centerGeometry } from './flowers.js';
import { makeWindMaterial } from './wind.js';
import { addSolid, solidList } from './solid.js';
import { pondR } from './place-falls.js'; // round-17: keep the meadow out of the pond
import { onFordPath } from './ford.js'; // round 43: hide meadow grass/flowers/bushes on the ford + trail extensions
// Round 13 meadow: every grassy spot that is NOT forest, shell cove, rock
// ledge or rock mountain. Own draw: seed 7411 (cove uses 6907).
// >34 from origin, >=1.4 off trail. Nothing pre-existing is touched.
// Tri budget: big trees + pebble rocks are low-poly builds from the same
// parts/palette as the island's (25k/tree hero canopy would blow the budget).
const EX = [[0, 58, 28], [-30, 80, 24], [52, 62, 12], [71, -10, 9], [83, 8, 9]];
let seed = 7411; // own draw, like the cove's 6907 — never touches the island's seeds
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const rr = (a, b) => a + rnd() * (b - a);
const tri = (g, n) => (g.index ? g.index.count : g.attributes.position.count) / 3 * n;
const inPlace = (x, z) => EX.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) <= r);
// meadow ground: dry grassland, gentle, off trail, outside the named places
function ok(x, z, hMin, hMax) {
  const h = height(x, z);
  // round-17: nothing (low trees / grass / flowers / rocks / palms) inside the
  // pond water at (66,6) or within 0.8 of its edge — pondR is the water border.
  return Math.hypot(x, z) > 34 && !inPlace(x, z) && pathDist(x, z) >= 1.4
    && slopeAt(x, z) < 0.7 && h >= hMin && h <= hMax
    && Math.hypot(x - 66, z - 6) > pondR(x, z) + 0.8;
}
// jittered-grid candidates over the whole meadow bbox (x -54..100, z -54..112)
function gridPoints(step, jitter) {
  const pts = [];
  for (let gx = -54; gx <= 100; gx += step) for (let gz = -54; gz <= 112; gz += step) {
    const x = gx + rr(-jitter, jitter), z = gz + rr(-jitter, jitter);
    if (ok(x, z, 0.6, 7.5)) pts.push({ x, z, h: height(x, z) });
  }
  return pts;
}
// k-center greedy: pick the points that spread out most, so the quota list
// covers every standable spot (the 12 m rule) instead of clumping
function spread(pts, n) {
  let s = Math.floor(rnd() * pts.length);
  const order = [pts[s]], used = new Set([s]);
  const d = pts.map((p, i) => (i === s ? -1 : Math.hypot(p.x - pts[s].x, p.z - pts[s].z)));
  while (order.length < Math.min(n, pts.length)) {
    let bi = -1;
    for (let i = 0; i < pts.length; i++) if (!used.has(i) && (bi < 0 || d[i] > d[bi])) bi = i;
    used.add(bi); order.push(pts[bi]);
    for (let i = 0; i < pts.length; i++) if (!used.has(i)) d[i] = Math.min(d[i], Math.hypot(pts[bi].x - pts[i].x, pts[bi].z - pts[i].z));
  }
  return order;
}
// meadow big tree: island tree's own parts (taperTube/blob/paint/merge) and
// bark/leaf palette. One shared geometry per variant, 7 instances.
// Round 15: the crown was a small ball on a stick — now 9..12 lumpy blobs
// spread 4.5..6 across (like the old island's big trees), tree 6..8 tall.
function fieldTree() {
  const H = rr(4.9, 6.1), lean = rr(-0.3, 0.3), la = rnd() * 6.28;
  const lx = Math.cos(la) * lean, lz = Math.sin(la) * lean, top = V3(lx, H, lz);
  const tp = [];
  for (let i = 0; i <= 6; i++) { const t = i / 6; tp.push(V3(lx * t * t, H * t, lz * t * t)); }
  const trunk = taperTube(tp, tp.map((_, i) => (0.34 - 0.2 * i / 6) * (i === 0 ? 1.5 : 1)), 8);
  paint(trunk, (col, x, y) => col.setHex(0x4a3322).lerp(new THREE.Color(0x9a744a), 0.25 + 0.2 * Math.sin(y * 3 + x * 2)));
  const can = [], nB = 9 + Math.floor(rnd() * 4), R = rr(2.5, 2.9);
  for (let i = 0; i < nB; i++) {
    const a = i / nB * 6.28 + rnd() * 0.8;
    const br = rr(0.85, 1.2);
    // half the blobs ride the rim (0.82..1) so the spread always fills 4.5..6,
    // the rest tuck inward for the lumpy, fluffy silhouette
    const r = i === 0 ? 0 : Math.max(0, R - br * 1.1) * (i % 2 ? rr(0.45, 0.75) : rr(0.82, 1));
    const bl = blob(br, rnd() * 20, 0.85);
    bl.translate(top.x + Math.cos(a) * r, top.y + (i === 0 ? rr(-0.4, 0.15) : rr(-0.55, 0.6)), top.z + Math.sin(a) * r);
    paint(bl, (col, _x, y) => col.setHex(0x2a5f49)
      .lerp(new THREE.Color(0x4f9c3f), Math.min(1, Math.max(0, (y - top.y + 1.6) / 2.4)))
      .lerp(new THREE.Color(0xb0d84f), Math.min(1, Math.max(0, (y - top.y) / 1.2 + 0.3))));
    can.push(bl);
  }
  // measure the built crown, then scale it in plan so the spread always lands
  // in 4.5..6 no matter how the blobs drew (blobs go ≤15% elliptical — fine)
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const g of can) { const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      x0 = Math.min(x0, p.getX(i)); x1 = Math.max(x1, p.getX(i));
      z0 = Math.min(z0, p.getZ(i)); z1 = Math.max(z1, p.getZ(i));
    } }
  const s = rr(2.4, 2.85) / (Math.max(x1 - x0, z1 - z0) / 2);
  if (Math.abs(s - 1) > 0.005) for (const g of can) g.scale(s, 1, s);
  return { trunk, canopy: merge(can), top: V3(lx, H + 1.4, lz), ht: H + 1.9 };
}
// meadow pebble rock: displaced icosphere, rocks.js-style light-top/dark-foot
function pebbleGeo(v) {
  const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, cols = [];
  const lo = new THREE.Color(0x6f6a5e), hi = new THREE.Color(0xa9a396), moss = new THREE.Color(0x5d7a4a), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const d = V3().fromBufferAttribute(p, i).normalize();
    const n = 1 + 0.22 * Math.sin(d.x * 3.1 + v) * Math.sin(d.y * 4.3 + v * 2) * Math.sin(d.z * 3.7 + v);
    p.setXYZ(i, d.x * n, d.y * n * 0.8, d.z * n);
    c.copy(lo).lerp(hi, Math.min(1, Math.max(0, d.y * 0.5 + 0.5)));
    if (d.y > 0.55 && Math.sin(d.x * 7 + v) * Math.sin(d.z * 6 - v) > 0.2) c.lerp(moss, 0.5);
    cols.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  g.computeVertexNormals();
  return g;
}
export function createField(scene) {
  let tris = 0;
  const dummy = new THREE.Object3D(), tint = new THREE.Color(), gtc = new THREE.Color();
  const inst = (geo, mat, n, name, shadow) => {
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, n));
    m.name = name; m.frustumCulled = false; m.castShadow = m.receiveShadow = !!shadow; scene.add(m); tris += tri(geo, n); return m;
  };
  const barkM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  const leafM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  const frondM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
  // stratified anchor spread: 15 giants (8 palms + 7 bigs) -> 26 bushes ->
  // 24 rocks -> 40 flower clusters, all counted for the 12 m coverage rule
  const order = spread(gridPoints(3, 1.2), 150), taken = order.slice(0, 105);
  const giants = order.slice(0, 15), bushes = order.slice(15, 41), rockSpots = order.slice(41, 65), flowerC = order.slice(65, 105);
  const palmV = [palmVariant(), palmVariant(), palmVariant()];
  const bigV = [fieldTree(), fieldTree(), fieldTree(), fieldTree()];
  // round-15 freeze: the four new canopies draw a different number of randoms
  // than the old ones; pin the stream back to its old value so every palm,
  // bush, rock, flower and grass placement stays exactly where it was.
  seed = 2112740486;
  const palms = [], bigs = [], nPalm = 8;
  giants.forEach((p, i) => (i < nPalm ? palms : bigs).push({ ...p, v: i < nPalm ? palmV[i % 3] : bigV[i % 4] }));
  palms.forEach(p => { p.H = rr(5, 7.5); p.s = p.H / p.v.top.y;
    p.m = new THREE.Matrix4().makeTranslation(p.x, p.h - 0.15, p.z).multiply(new THREE.Matrix4().makeRotationY(rnd() * 6.28));
    p.cm = p.m.clone().multiply(new THREE.Matrix4().makeTranslation(p.v.top.x, p.v.top.y, p.v.top.z));
    addSolid(p.x, p.z, 0.32 * p.s + 0.35); });
  // round-15 fix: the canopy blobs are already built at the trunk-top height
  // inside fieldTree(), so the crown gets ONE lift (the trunk's own matrix),
  // not two — before it floated a whole tree-height above the bare trunk.
  bigs.forEach(p => { p.m = new THREE.Matrix4().makeTranslation(p.x, p.h - 0.12, p.z);
    p.cm = p.m.clone();
    addSolid(p.x, p.z, 0.5); });
  const pair = (list, shapes, names) => shapes.forEach(v => {
    const items = list.filter(p => p.v === v); if (!items.length) return;
    const tm = inst(v.trunk, barkM, items.length, names[0], true);
    const cm = inst(v.canopy || v.crown, palmV.includes(v) ? frondM : leafM, items.length, names[1], true);
    items.forEach((p, i) => { tm.setMatrixAt(i, p.m); cm.setMatrixAt(i, p.cm); });
  });
  pair(palms, palmV, ['field-palm-trunk', 'field-palm-crown']);
  pair(bigs, bigV, ['field-big-trunk', 'field-big-canopy']);
  // 26 low bushes — the island's own bushVariant
  const bushV = [bushVariant(), bushVariant(), bushVariant()];
  const bushAll = bushes.map((p, i) => ({ ...p, v: bushV[i % 3], s: rr(0.8, 1.25) }));
  // round 40: no bush within 3.5 of the seesaw's ride end (53.9, 22) — measured
  // to the canopy edge (bushVariant reaches ~1.0..1.05, so use 1.1); filtered
  // AFTER the rr() draws so every other placement keeps its old random stream
  const bushList = bushAll.filter(b => Math.hypot(b.x - 53.9, b.z - 22) >= 3.5 + 1.1);
  bushV.forEach(v => {
    const items = bushList.filter(b => b.v === v); if (!items.length) return;
    const tm = inst(v.trunk, barkM, items.length, 'field-bush-trunk', true);
    const cm = inst(v.canopy, leafM, items.length, 'field-bush-canopy', true);
    items.forEach((b, i) => {
      const ry = rnd() * 6.28; // round 43: draw kept even when hidden, so no other bush moves
      const M = onFordPath(b.x, b.z)
        ? new THREE.Matrix4().makeScale(0, 0, 0) // hidden: on the ford / trail extension
        : new THREE.Matrix4().makeTranslation(b.x, b.h - 0.06, b.z).multiply(new THREE.Matrix4().makeRotationY(ry));
      tm.setMatrixAt(i, M); cm.setMatrixAt(i, M);
    });
  });
  // 24 small rocks 0.2..0.7 high (low-poly pebbles, below the solid line)
  const rockV = [0, 1, 2].map(pebbleGeo);
  const rocks = rockSpots.map((p, i) => { const hgt = rr(0.2, 0.7), sy = hgt / 1.7;
    return { v: i % 3, x: p.x, z: p.z, y: p.h - 0.3 * hgt, sy, sx: sy * rr(0.9, 1.15), sz: sy * rr(0.9, 1.15),
      rx: rr(-0.12, 0.12), ry: rnd() * 6.28, rz: rr(-0.12, 0.12), ht: hgt }; });
  rockV.forEach((rv, v) => {
    const list = rocks.filter(r => r.v === v); if (!list.length) return;
    const m = inst(rv, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), list.length, 'field-rock', true);
    list.forEach((r, i) => {
      dummy.position.set(r.x, r.y, r.z); dummy.rotation.set(r.rx, r.ry, r.rz); dummy.scale.set(r.sx, r.sy, r.sz);
      dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
    });
  });
  // 40 flower clusters — the island's own stems/petals/centres, 3..5 each
  const FCOL = [0xffffff, 0xffa7c4, 0xffd94a, 0xc9aef0];
  const stem = stemGeometry(), heads = [headGeometry(5), headGeometry(6)], center = centerGeometry();
  for (const g of heads) g.translate(stem.topX, stem.topY - 0.005, 0);
  center.geo.translate(stem.topX, stem.topY - 0.005, 0);
  const flowerSpots = [];
  flowerC.forEach(c => {
    const ci = Math.floor(rnd() * 4), n = 3 + Math.floor(rnd() * 3);
    for (let k = 0; k < n; k++) {
      const a = rnd() * 6.28, r = k === 0 ? rnd() * 0.12 : 0.15 + rnd() * 0.42;
      const fx = c.x + Math.cos(a) * r, fz = c.z + Math.sin(a) * r;
      if (!ok(fx, fz, 0.6, 6.5)) continue;
      const s = rr(0.9, 1.3);
      flowerSpots.push({ x: fx, z: fz, y: height(fx, fz) - 0.03, ry: rnd() * 6.28, s, ht: stem.topY * s, ci, vi: rnd() < 0.5 ? 0 : 1, phase: rnd() * 6.28 });
    }
  });
  const wind = (params, amp) => makeWindMaterial(params, amp);
  const stemM = wind({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }, 0.04);
  const petM = wind({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }, 0.04);
  const cenM = wind({ roughness: 0.7 }, 0.04);
  const feedFlowers = (mesh, list, withColor) => {
    if (!list.length) { mesh.count = 0; return; }
    const phase = new Float32Array(list.length), base = new Float32Array(list.length * 3);
    list.forEach((f, i) => {
      dummy.position.set(f.x, f.y, f.z); dummy.rotation.set(0, f.ry, 0); dummy.scale.setScalar(f.s);
      if (onFordPath(f.x, f.z)) dummy.scale.setScalar(0); // round 43: hidden on the ford / trail extensions
      dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
      if (withColor) { tint.setHex(FCOL[f.ci]).offsetHSL(0, (rnd() - 0.5) * 0.08, (rnd() - 0.5) * 0.1); mesh.setColorAt(i, tint); }
      groundTint(f.x, f.z, gtc).multiplyScalar(0.8);
      base[i * 3] = gtc.r; base[i * 3 + 1] = gtc.g; base[i * 3 + 2] = gtc.b; phase[i] = f.phase;
    });
    mesh.count = list.length;
    mesh.geometry.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
    mesh.geometry.setAttribute('aBase', new THREE.InstancedBufferAttribute(base, 3));
  };
  const stemMesh = inst(stem.geo, stemM, flowerSpots.length, 'field-stem', false);
  const cenMesh = inst(center.geo, cenM, flowerSpots.length, 'field-flower-center', false);
  const petLists = [flowerSpots.filter(f => f.vi === 0), flowerSpots.filter(f => f.vi === 1)];
  const petMeshes = petLists.map((list, vi) => inst(heads[vi], petM, list.length, `field-petal${vi + 5}`, false));
  feedFlowers(stemMesh, flowerSpots, false); feedFlowers(cenMesh, flowerSpots, false);
  petMeshes.forEach((m, vi) => feedFlowers(m, petLists[vi], true));
  // 700 grass tufts, island shape; solid patches and open patches
  const grass = [];
  for (let tries = 0; tries < 60000 && grass.length < 700; tries++) {
    const x = rr(-54, 100), z = rr(-54, 112);
    if (!ok(x, z, 0.6, 7.5)) continue;
    let p = 0.25 + 0.6 * (0.5 + 0.5 * Math.sin(x * 0.21 + 1.3) * Math.sin(z * 0.17 - 0.7)); // solid/open patches
    if (taken.some(t => Math.hypot(t.x - x, t.z - z) < 1.2)) p *= 0.3; // thin right at the roots
    if (rnd() > p) continue;
    grass.push({ x, z, h: height(x, z), vi: Math.floor(rnd() * 4) });
  }
  const specs = [[9, 0.44], [12, 0.5], [14, 0.36], [16, 0.46]]; // the island's tuft specs
  const variants = specs.map(([n, h]) => tuftGeometry(n, h));
  const tops = variants.map(g => { const p = g.attributes.position; let m = 0.01;
    for (let i = 0; i < p.count; i++) m = Math.max(m, p.getY(i)); return m; });
  const grassMeshes = [];
  variants.forEach((geo, vi) => {
    const list = grass.filter(s => s.vi === vi); if (!list.length) return;
    const m = inst(geo, wind({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }, 0.055), list.length, 'field-grass', false);
    const phase = new Float32Array(list.length), base = new Float32Array(list.length * 3);
    list.forEach((s, i) => {
      const ht = rr(0.27, 0.44), sy = ht / tops[vi], sc = sy * rr(0.9, 1.1);
      s.pos = V3(s.x, s.h - 0.05, s.z); s.rot = [(rnd() - 0.5) * 0.3, rnd() * 6.28, (rnd() - 0.5) * 0.3]; s.sc = [sc, sy, sc];
      if (onFordPath(s.x, s.z)) s.sc = [0, 0, 0]; // round 43: hidden on the ford / trail extensions (draws kept)
      dummy.position.copy(s.pos); dummy.rotation.set(...s.rot); dummy.scale.set(...s.sc);
      dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
      tint.setRGB(0.85 + rnd() * 0.3, 0.85 + rnd() * 0.3, 0.8 + rnd() * 0.25); m.setColorAt(i, tint);
      groundTint(s.x, s.z, gtc).multiplyScalar(0.8);
      base[i * 3] = gtc.r; base[i * 3 + 1] = gtc.g; base[i * 3 + 2] = gtc.b; phase[i] = rnd() * 6.28;
    });
    geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
    geo.setAttribute('aBase', new THREE.InstancedBufferAttribute(base, 3));
    grassMeshes.push({ m, list });
  });
  // round-15 fix: the bald gap between cove and forest — around (-24,72),
  // radius 12: 130 grass tufts, 7 flower clusters, 6 low bushes, 6 small rocks.
  // Last in the file, so no existing draw moves; fresh geometry instances carry
  // their own aPhase/aBase; clearance: dry (h >= 0.35), off trail (>= 1.2), and
  // out of every solid footprint (+0.4).
  const GAP = { x: -24, z: 72, r: 12 };
  const gapOk = (x, z) => Math.hypot(x - GAP.x, z - GAP.z) <= GAP.r
    && height(x, z) >= 0.35 && pathDist(x, z) >= 1.2
    && solidList().every(s => Math.hypot(x - s.x, z - s.z) >= s.r + 0.4);
  const gapTaken = [];
  const gapSpot = (minD) => {
    for (let t = 0; t < 400; t++) {
      const a = rnd() * 6.28, r = Math.sqrt(rnd()) * GAP.r;
      const x = GAP.x + Math.cos(a) * r, z = GAP.z + Math.sin(a) * r;
      if (!gapOk(x, z)) continue;
      if (gapTaken.some(o => Math.hypot(o.x - x, o.z - z) < minD)) continue;
      return { x, z, h: height(x, z) };
    }
    return null;
  };
  // 6 small rocks (below the solid line, like the meadow's pebbles)
  const gapRocks = [];
  for (let n = 0; n < 6; n++) { const p = gapSpot(2); if (p) { gapTaken.push(p); gapRocks.push(p); } }
  const gapRockList = gapRocks.map((p, i) => { const hgt = rr(0.2, 0.5), sy = hgt / 1.7;
    return { v: i % 3, x: p.x, z: p.z, y: p.h - 0.3 * hgt, sy, sx: sy * rr(0.9, 1.15), sz: sy * rr(0.9, 1.15),
      rx: rr(-0.12, 0.12), ry: rnd() * 6.28, rz: rr(-0.12, 0.12), ht: hgt }; });
  rockV.forEach((rv, v) => {
    const list = gapRockList.filter(r => r.v === v); if (!list.length) return;
    const m = inst(rv, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), list.length, 'field-gap-rock', true);
    list.forEach((r, i) => {
      dummy.position.set(r.x, r.y, r.z); dummy.rotation.set(r.rx, r.ry, r.rz); dummy.scale.set(r.sx, r.sy, r.sz);
      dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
    });
  });
  // 6 low bushes — the meadow's own bushVariant, kept low (0.5..0.8)
  const gapBushes = [];
  for (let n = 0; n < 6; n++) { const p = gapSpot(3); if (p) { gapTaken.push(p); gapBushes.push({ ...p, v: bushV[gapBushes.length % 3], s: rr(0.5, 0.8) }); } }
  bushV.forEach(v => {
    const items = gapBushes.filter(b => b.v === v); if (!items.length) return;
    const tm = inst(v.trunk, barkM, items.length, 'field-gap-bush-trunk', true);
    const cm = inst(v.canopy, leafM, items.length, 'field-gap-bush-canopy', true);
    items.forEach((b, i) => {
      const M = new THREE.Matrix4().makeTranslation(b.x, b.h - 0.06, b.z).multiply(new THREE.Matrix4().makeRotationY(rnd() * 6.28));
      tm.setMatrixAt(i, M); cm.setMatrixAt(i, M);
    });
  });
  // 7 flower clusters — fresh stem/head/center instances (own aPhase/aBase)
  const gapFlowerC = [];
  for (let n = 0; n < 7; n++) { const p = gapSpot(2.5); if (p) { gapTaken.push(p); gapFlowerC.push(p); } }
  const gStem = stemGeometry(), gHeads = [headGeometry(5), headGeometry(6)], gCenter = centerGeometry();
  for (const g of gHeads) g.translate(gStem.topX, gStem.topY - 0.005, 0);
  gCenter.geo.translate(gStem.topX, gStem.topY - 0.005, 0);
  const gapSpots = [];
  gapFlowerC.forEach(c => {
    const ci = Math.floor(rnd() * 4), n = 3 + Math.floor(rnd() * 3);
    for (let k = 0; k < n; k++) {
      const a = rnd() * 6.28, r = k === 0 ? rnd() * 0.12 : 0.15 + rnd() * 0.42;
      const fx = c.x + Math.cos(a) * r, fz = c.z + Math.sin(a) * r;
      if (!gapOk(fx, fz)) continue;
      const s = rr(0.9, 1.3);
      gapSpots.push({ x: fx, z: fz, y: height(fx, fz) - 0.03, ry: rnd() * 6.28, s, ht: gStem.topY * s, ci, vi: rnd() < 0.5 ? 0 : 1, phase: rnd() * 6.28 });
    }
  });
  const gStemM = wind({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }, 0.04);
  const gPetM = wind({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }, 0.04);
  const gCenM = wind({ roughness: 0.7 }, 0.04);
  feedFlowers(inst(gStem.geo, gStemM, gapSpots.length, 'field-gap-stem', false), gapSpots, false);
  feedFlowers(inst(gCenter.geo, gCenM, gapSpots.length, 'field-gap-flower-center', false), gapSpots, false);
  [0, 1].forEach(vi => {
    const list = gapSpots.filter(f => f.vi === vi);
    feedFlowers(inst(gHeads[vi], gPetM, list.length, 'field-gap-petal' + (vi + 5), false), list, true);
  });
  // 130 grass tufts — fresh tuft instances, own aPhase/aBase, static (no distance rule)
  const gapGrass = [];
  for (let t = 0; t < 4000 && gapGrass.length < 130; t++) {
    const p = gapSpot(0.55); if (!p) continue;
    gapTaken.push(p); gapGrass.push({ ...p, vi: Math.floor(rnd() * 2) });
  }
  const gapTufts = [[9, 0.44], [12, 0.5]].map(([n, h]) => tuftGeometry(n, h));
  const gapTop = gapTufts.map(g => { const p = g.attributes.position; let m = 0.01;
    for (let i = 0; i < p.count; i++) m = Math.max(m, p.getY(i)); return m; });
  gapTufts.forEach((geo, vi) => {
    const list = gapGrass.filter(s => s.vi === vi); if (!list.length) return;
    const m = inst(geo, wind({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }, 0.055), list.length, 'field-gap-grass', false);
    const phase = new Float32Array(list.length), base = new Float32Array(list.length * 3);
    list.forEach((s, i) => {
      const ht = rr(0.27, 0.44), sy = ht / gapTop[vi], sc = sy * rr(0.9, 1.1);
      dummy.position.set(s.x, s.h - 0.05, s.z);
      dummy.rotation.set((rnd() - 0.5) * 0.3, rnd() * 6.28, (rnd() - 0.5) * 0.3);
      dummy.scale.set(sc, sy, sc); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
      tint.setRGB(0.85 + rnd() * 0.3, 0.85 + rnd() * 0.3, 0.8 + rnd() * 0.25); m.setColorAt(i, tint);
      groundTint(s.x, s.z, gtc).multiplyScalar(0.8);
      base[i * 3] = gtc.r; base[i * 3 + 1] = gtc.g; base[i * 3 + 2] = gtc.b; phase[i] = rnd() * 6.28;
    });
    geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
    geo.setAttribute('aBase', new THREE.InstancedBufferAttribute(base, 3));
  });
  // ⑦ distance draw rule: full inside 35, shrinking 35..45, gone past 45
  const mat4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), eu = new THREE.Euler(), sv = new THREE.Vector3();
  function update(ox, oz) {
    for (const { m, list } of grassMeshes) {
      for (let i = 0; i < list.length; i++) {
        const s = list[i], d = Math.hypot(s.x - ox, s.z - oz), f = d <= 35 ? 1 : d >= 45 ? 0 : (45 - d) / 10;
        if (f === s.f) continue; s.f = f;
        if (f === 0) { mat4.makeScale(0, 0, 0); mat4.setPosition(s.pos); }
        else { eu.set(...s.rot); qt.setFromEuler(eu); sv.set(s.sc[0] * f, s.sc[1] * f, s.sc[2] * f); mat4.compose(s.pos, qt, sv); }
        m.setMatrixAt(i, mat4);
      }
      m.instanceMatrix.needsUpdate = true;
    }
  }
  // sizes per kind vs the otter's 1.3 + the 12 m coverage of non-grass things
  const rng = list => { let lo = Infinity, hi = -Infinity;
    for (const v of list) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    return list.length ? { min: +lo.toFixed(2), max: +hi.toFixed(2), n: list.length } : { min: 0, max: 0, n: 0 }; };
  let worst = 0; // every standable meadow spot must be within 12 of something non-grass
  for (let x = -54; x <= 100; x += 1) for (let z = -54; z <= 112; z += 1) {
    if (!ok(x, z, 0.6, 7.5)) continue;
    let d = 1e9; for (const t of taken) d = Math.min(d, Math.hypot(t.x - x, t.z - z));
    worst = Math.max(worst, d);
  }
  const stats = {
    palm: rng(palms.map(p => p.H)), bigtree: rng(bigs.map(p => p.v.ht)), bush: { min: 0.6, max: 1.1, n: bushes.length },
    rock: rng(rocks.map(r => r.ht)), flowerClusters: flowerC.length, flower: rng(flowerSpots.map(f => f.ht)),
    grass: { min: 0.24, max: 0.48, n: grass.length }, coverageWorst: +worst.toFixed(2),
  };
  return { update, stats, triCount: Math.round(tris), anchors: taken };
}