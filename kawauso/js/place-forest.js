import * as THREE from 'three';
import { height, pathDist, slopeAt, TOWER_POS } from './ground.js';
import { taperTube, paint, merge, blob } from './trees.js';
import { palmVariant } from './palm.js';
import { tuftGeometry, groundTint } from './grass.js';
import { bushVariant } from './trees2.js';
import { stemGeometry, headGeometry, centerGeometry } from './flowers.js';
import { makeWindMaterial } from './wind.js';
import { addSolid } from './solid.js';
import { TRAMP_SPOTS } from './tramp.js';
// Palm forest: centre (0,58), reach 26, clearing r5. Own draw: seed 5801.
const CX = 0, CZ = 58, R = 26, CLEAR = 5;
let seed = 5801;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const rr = (a, b) => a + rnd() * (b - a);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const dC = (x, z) => Math.hypot(x - CX, z - CZ);
const tri = (g, n) => (g.index ? g.index.count : g.attributes.position.count) / 3 * n;
const topOf = g => { const p = g.attributes.position; let m = 0.01;
  for (let i = 0; i < p.count; i++) m = Math.max(m, p.getY(i)); return m; };
// distance from the tower(16,-13)->clearing sight line (big trees keep clear)
function towerLineDist(x, z) {
  const ax = TOWER_POS.x, az = TOWER_POS.z, dx = CX - ax, dz = CZ - az;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
}
// plantable: in the ring, out of the clearing & the trail, dry, >34 from origin
function ok(x, z) { const d = dC(x, z);
  return Math.hypot(x, z) > 34 && d <= R && d >= CLEAR && pathDist(x, z) >= 1.6 && height(x, z) >= 0.6; }
function sample(tries, test) {
  for (let i = 0; i < tries; i++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * R;
    const x = CX + Math.cos(a) * r, z = CZ + Math.sin(a) * r;
    if (ok(x, z) && (!test || test(x, z))) return { x, z, h: height(x, z) };
  }
  return null;
}
export function createForest(scene) {
  let tris = 0;
  const trees = []; // trunk footprints: tree spacing + solid list
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color(), gtc = new THREE.Color();
  const barkM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  const leafM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  const frondM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
  const inst = (geo, mat, n, name, shadow) => {
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, n));
    m.name = name; m.frustumCulled = false; m.castShadow = m.receiveShadow = !!shadow;
    scene.add(m); tris += tri(geo, n); return m;
  };
  // wind feeder: per-instance matrix + colour + root tint + phase
  const feed = (mesh, list, place, color) => {
    const phase = new Float32Array(list.length), base = new Float32Array(list.length * 3);
    list.forEach((it, i) => {
      place(dummy, it); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
      if (color) { color(dummy, it); mesh.setColorAt(i, tint); }
      groundTint(it.x, it.z, gtc).multiplyScalar(0.8);
      base[i * 3] = gtc.r; base[i * 3 + 1] = gtc.g; base[i * 3 + 2] = gtc.b;
      phase[i] = rnd() * Math.PI * 2;
    });
    mesh.geometry.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
    mesh.geometry.setAttribute('aBase', new THREE.InstancedBufferAttribute(base, 3));
  };
  // instanced trunk+top pairs per shape; shapes reused with size/lean/spin.
  // item: {x,z,h,s,ry,tx?,tz?,sink,v}; crown sits on v.top when the shape has it
  const pairs = (shapes, list, topMat, names) => shapes.forEach((v, si) => {
    const items = list.filter(p => p.v === v);
    if (!items.length) return;
    const tm = inst(v.trunk, barkM, items.length, names[0], true);
    const cm = inst(v.crown || v.canopy, topMat, items.length, names[1], true);
    const M = new THREE.Matrix4();
    const T = v.top ? new THREE.Matrix4().makeTranslation(v.top.x, v.top.y, v.top.z) : null;
    items.forEach((p, i) => {
      dummy.position.set(p.x, p.h - p.sink, p.z);
      dummy.rotation.set(p.tx || 0, p.ry, p.tz || 0); dummy.scale.setScalar(p.s); dummy.updateMatrix();
      tm.setMatrixAt(i, dummy.matrix);
      cm.setMatrixAt(i, T ? M.multiplyMatrices(dummy.matrix, T) : dummy.matrix);
    });
  });
  // 1) palms: 26, height 6..10, varied girth, each leaning its own way, 3 apart
  const palmV = [0, 1, 2].map(palmVariant);
  const palms = [];
  for (let i = 0; i < 26; i++) {
    const p = sample(4000, (x, z) => slopeAt(x, z) < 0.7 && trees.every(t => Math.hypot(t.x - x, t.z - z) >= 3));
    if (!p) break;
    const v = palmV[i % 3], s = rr(6, 10) / v.top.y;
    palms.push({ ...p, v, s, sink: 0.15, ry: rnd() * 6.28, tx: rr(-0.16, 0.16), tz: rr(-0.16, 0.16) });
    trees.push({ x: p.x, z: p.z, kind: 'palm' });
    addSolid(p.x, p.z, 0.32 * s + 0.35); // trunk + 0.35 blocks the otter
  }
  pairs(palmV, palms, frondM, ['forest-palm-trunk', 'forest-palm-crown']);
  // 2) big trees: 8, height 8..11, 6 apart, off the tower sight line.
  //    2 new low-poly shapes: bent trunk + roots + lumpy blob canopy.
  function bigVariant() {
    const H = rr(8.5, 10.5), lx = rr(-1.2, 1.2), lz = rr(-0.9, 0.9), wood = [], tp = [];
    for (let i = 0; i <= 7; i++) { const f = i / 7;
      tp.push(V3(lx * f * f + Math.sin(f * 3) * 0.2 * f, -0.35 + (H + 0.35) * f, lz * f * f)); }
    wood.push(taperTube(tp, tp.map((_, i) => 0.44 * Math.pow(1 - i / 7, 1.1) + 0.07), 8));
    for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2 + rnd();
      wood.push(taperTube([V3(Math.cos(a) * 0.1, 0.5, Math.sin(a) * 0.1),
        V3(Math.cos(a) * 0.45, 0.25, Math.sin(a) * 0.45), V3(Math.cos(a) * 1.15, -0.3, Math.sin(a) * 1.15)],
      [0.17, 0.1, 0.04], 6)); }
    for (const g of wood) paint(g, (col, x, y, z) =>
      col.setHex(0x5a4028).offsetHSL(0, 0, Math.sin(Math.atan2(z, x) * 7 + y) * 0.08));
    const can = [], nB = 5 + Math.floor(rnd() * 2);
    const c1 = new THREE.Color(0x2a5f49), c2 = new THREE.Color(0x4f9c3f), c3 = new THREE.Color(0xb0d84f);
    for (let k = 0; k < nB; k++) {
      const a = rnd() * 6.28, rad = k ? rr(0.7, 1.6) : 0, r = k ? rr(1.0, 1.5) : rr(1.4, 1.7);
      const g = blob(r, rnd() * 20, 0.85);
      g.translate(lx + Math.cos(a) * rad, H * (k ? rr(0.74, 0.9) : 0.97), lz + Math.sin(a) * rad);
      paint(g, (col, _x, y) => { const f = Math.min(1, Math.max(0, (y - H * 0.55) / (H * 0.5)));
        col.copy(c1).lerp(c2, Math.min(1, f * 2)).lerp(c3, Math.max(0, f * 2 - 1)); });
      can.push(g);
    }
    return { trunk: merge(wood), canopy: merge(can), H: H + 1.4 }; // H incl. canopy top
  }
  const bigV = [bigVariant(), bigVariant()];
  const bigs = [];
  for (let i = 0; i < 8; i++) {
    const p = sample(6000, (x, z) => slopeAt(x, z) < 0.7 && towerLineDist(x, z) >= 4 &&
      trees.every(t => Math.hypot(t.x - x, t.z - z) >= (t.kind === 'big' ? 6 : 3)));
    if (!p) break;
    const v = bigV[i % 2], s = rr(8, 11) / v.H;
    bigs.push({ ...p, v, s, sink: 0.12, ry: rnd() * 6.28, tx: rr(-0.05, 0.05), tz: rr(-0.05, 0.05) });
    trees.push({ x: p.x, z: p.z, kind: 'big' });
    addSolid(p.x, p.z, 0.5 * s + 0.35);
  }
  pairs(bigV, bigs, leafM, ['forest-big-trunk', 'forest-big-canopy']);
  // 3) undergrowth, all outside the clearing. Grass tufts (260): the island's
  //    exact tuft shapes, 4 variants, knee height like the island's.
  const tuftV = [[9, 0.44], [12, 0.5], [14, 0.36], [16, 0.46]].map(([n, h]) => tuftGeometry(n, h));
  const ttops = tuftV.map(topOf);
  const tufts = [];
  for (let i = 0; i < 260; i++) { const p = sample(300); if (p) tufts.push({ ...p, vi: Math.floor(rnd() * 4) }); }
  // round 19: keep the trampolines' surroundings clear (rim 1.6 + 0.6 = 2.2);
  // tufts that landed inside are pushed out radially — count and rnd draws
  // unchanged, so every other layout stays exactly as it was
  for (const t of tufts) for (const ts of TRAMP_SPOTS) {
    const dx = t.x - ts.x, dz = t.z - ts.z, d = Math.hypot(dx, dz);
    if (d < 2.3 && d > 1e-4) {
      t.x = ts.x + dx / d * 2.3; t.z = ts.z + dz / d * 2.3; t.h = height(t.x, t.z);
    }
  }
  tuftV.forEach((geo, vi) => {
    const list = tufts.filter(s => s.vi === vi);
    if (!list.length) return;
    const m = inst(geo, makeWindMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }, 0.055),
      list.length, 'forest-grass', false);
    feed(m, list, (d, s) => {
      const ht = rr(0.27, 0.44), sc = ht / ttops[vi];
      d.position.set(s.x, s.h - 0.05, s.z); d.rotation.set(0, rnd() * 6.28, 0);
      d.scale.set(sc * rr(0.9, 1.1), sc, sc * rr(0.9, 1.1));
    }, () => tint.setRGB(rr(0.85, 1.15), rr(0.85, 1.15), rr(0.8, 1.05)));
  });
  // ferns (60): 7..9 long fronds arching up then drooping outward, 0.5..0.8 tall
  function fernVariant(nLeaf) {
    const P = [], C = [], Hh = [], I = [];
    const c0 = new THREE.Color(0x1e4d2e), c1 = new THREE.Color(0x59a83f);
    for (let k = 0; k < nLeaf; k++) {
      const L = rr(0.8, 1.1), ang = (k / nLeaf) * Math.PI * 2 + rr(-0.25, 0.25);
      const ca = Math.cos(ang), sa = Math.sin(ang), S = 7, ds = L / (S - 1), b0 = P.length / 3;
      let x = 0, y = 0;
      for (let i = 0; i < S; i++) {
        const t = i / (S - 1);
        if (i) { const th = 0.35 + 2.4 * Math.pow((i - 0.5) / (S - 1), 0.9);
          y += Math.cos(th) * ds; x += Math.sin(th) * ds; }
        const w = 0.05 * (1 - t * 0.8) + 0.008, c = c0.clone().lerp(c1, t);
        for (const s of [-1, 1]) { P.push(x * ca + s * w * sa, y, -x * sa + s * w * ca); C.push(c.r, c.g, c.b); Hh.push(t); }
        if (i < S - 1) { const a = b0 + 2 * i; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    g.setAttribute('aH', new THREE.Float32BufferAttribute(Hh, 1));
    g.setIndex(I); g.computeVertexNormals(); return g;
  }
  const fernM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  const fernH = []; // world heights, for the size check
  [7, 8, 9].forEach(n => {
    const geo = fernVariant(n), top = topOf(geo), list = [];
    for (let i = 0; i < 20; i++) { const s = sample(300); if (s) list.push(s); }
    if (!list.length) return;
    const m = inst(geo, fernM, list.length, 'forest-fern', false);
    list.forEach((f, i) => {
      const ht = rr(0.5, 0.8); fernH.push(ht);
      dummy.position.set(f.x, f.h - 0.03, f.z); dummy.rotation.set(0, rnd() * 6.28, 0);
      dummy.scale.setScalar(ht / top); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
    });
  });
  // low bushes (14): the island's exact bush shape
  const bushV = [bushVariant(), bushVariant(), bushVariant()];
  const bushes = [];
  for (let i = 0; i < 14; i++) {
    const p = sample(800, (x, z) => trees.every(t => Math.hypot(t.x - x, t.z - z) >= 1.6));
    if (p) bushes.push({ ...p, v: bushV[i % 3], s: rr(0.9, 1.3), sink: 0.05, ry: rnd() * 6.28 });
  }
  pairs(bushV, bushes, leafM, ['forest-bush-trunk', 'forest-bush-canopy']);
  // flower clusters (12): the island's stems, heads and centres
  const stem = stemGeometry(), heads = [headGeometry(5), headGeometry(6)], cen = centerGeometry();
  for (const g of heads) g.translate(stem.topX, stem.topY - 0.005, 0);
  cen.geo.translate(stem.topX, stem.topY - 0.005, 0);
  const FLW = [0xffffff, 0xffa7c4, 0xffd94a, 0xc9aef0];
  const flw = [];
  for (let c = 0; c < 12; c++) {
    const p = sample(400);
    if (!p) continue;
    const ci = Math.floor(rnd() * 4), n = 4 + Math.floor(rnd() * 4);
    for (let k = 0; k < n; k++) {
      const a = rnd() * 6.28, r2 = k ? rr(0.15, 0.55) : rnd() * 0.12;
      const fx = p.x + Math.cos(a) * r2, fz = p.z + Math.sin(a) * r2;
      flw.push({ x: fx, z: fz, y: height(fx, fz) - 0.03, ry: rnd() * 6.28, s: rr(0.9, 1.3), ci, vi: rnd() < 0.5 ? 0 : 1 });
    }
  }
  const wmat = par => makeWindMaterial(par, 0.04);
  const feedFl = (mesh, list, withColor) => feed(mesh, list,
    (d, f) => { d.position.set(f.x, f.y, f.z); d.rotation.set(0, f.ry, 0); d.scale.setScalar(f.s); },
    withColor ? (d, f) => tint.setHex(FLW[f.ci]).offsetHSL(0, rr(-0.04, 0.04), rr(-0.1, 0.1)) : null);
  feedFl(inst(stem.geo, wmat({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }), flw.length, 'forest-flower-stem', false), flw, false);
  feedFl(inst(cen.geo, wmat({ roughness: 0.7 }), flw.length, 'forest-flower-center', false), flw, false);
  [0, 1].forEach(vi => {
    const list = flw.filter(f => f.vi === vi);
    if (!list.length) return;
    feedFl(inst(heads[vi], wmat({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }),
      list.length, 'forest-petal' + (vi + 5), false), list, true);
  });
  // 4) two fallen mossy trunks at the clearing rim, half sunk, length 4..5.
  //    Round 19: a log tip resting on the trampoline rim read as a fan handle,
  //    so the whole log now stays more than 3 clear of the rim (centre-line
  //    >= 4.9 from the trampoline centre). The rnd draws per log are the same
  //    three as before, so nothing downstream shifts; only the angle may pick
  //    one of the fixed candidate offsets below.
  const logM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  const TB = TRAMP_SPOTS[1]; // the clearing trampoline (0, 63.8)
  const segToTB = (ax, az, bx, bz) => { // distance from TB to the log's line
    const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
    let t = L2 > 0 ? ((TB.x - ax) * dx + (TB.z - az) * dz) / L2 : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(ax + dx * t - TB.x, az + dz * t - TB.z);
  };
  const logs = [];
  for (let k = 0; k < 2; k++) {
    const jr = rr(-0.3, 0.3), L = rr(4, 5), jd = rr(-0.4, 0.4);
    let place = null;
    for (const off of [0, 0.7, -0.7, 1.4, -1.4, 2.1, -2.1]) {
      const a = 2.2 + k * Math.PI + jr + off;
      const cx2 = CX + Math.cos(a) * (CLEAR + 0.9), cz2 = CZ + Math.sin(a) * (CLEAR + 0.9);
      if (height(cx2, cz2) < 0.6 || pathDist(cx2, cz2) < 1.6) continue;
      const dir = a + Math.PI / 2 + jd; // lying across the rim
      const ddx = Math.cos(dir), ddz = Math.sin(dir), hL = L / 2;
      if (segToTB(cx2 - ddx * hL, cz2 - ddz * hL, cx2 + ddx * hL, cz2 + ddz * hL) < 4.9) continue;
      place = { a, cx2, cz2, L, dir };
      break;
    }
    if (!place) continue;
    const { cx2, cz2, dir } = place;
    const dx = Math.cos(dir), dz = Math.sin(dir), h0 = height(cx2, cz2), pts = [];
    for (let i = 0; i <= 6; i++) { const t = (i / 6 - 0.5) * place.L;
      pts.push(V3(t, height(cx2 + dx * t, cz2 + dz * t) - h0, 0)); }
    const g = taperTube(pts, pts.map(() => 0.25), 8); // thickness 0.5
    paint(g, (col, x, y, z) => { const moss = Math.sin(x * 5.1 + z * 9.3) * Math.sin(y * 7.7 + x * 2.2);
      col.setHex(0x5a4028).lerp(new THREE.Color(0x4a7a34), moss > 0.25 ? 0.75 : 0.05); });
    const m = new THREE.Mesh(g, logM);
    m.name = 'forest-log'; m.rotation.y = -dir; m.castShadow = m.receiveShadow = true;
    m.position.set(cx2, h0 + 0.12, cz2); // sunk a little into the ground
    scene.add(m);
    logs.push({ x: cx2, z: cz2, len: place.L });
    tris += tri(g, 1);
  }
  // sizes: real heights per kind, checked against the otter's 1.3
  const rng = list => { let lo = Infinity, hi = -Infinity;
    for (const v of list) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    return list.length ? { min: +lo.toFixed(2), max: +hi.toFixed(2), n: list.length } : { min: 0, max: 0, n: 0 }; };
  const stats = {
    palm: rng(palms.map(p => p.v.top.y * p.s)), // spec 6..10
    big: rng(bigs.map(b => b.v.H * b.s)),       // spec 8..11
    fern: rng(fernH),                           // spec 0.5..0.8
    grass: { min: 0.27, max: 0.44, n: tufts.length },
    bush: { min: 0.9, max: 1.3, n: bushes.length },
    log: { min: 0.5, max: 0.5, n: logs.length },
  };
  return { stats, palms, bigs, bushes, logs, triCount: Math.round(tris) };
}