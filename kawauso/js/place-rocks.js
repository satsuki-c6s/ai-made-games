// place-rocks.js - round 14: the rock terrace at (58, 62). Own seed 8209; no
// existing draw touched; nothing at z < 58. Angular block rocks (4 shapes,
// instanced); cliff colours light + warm under-light so shade never reads black.
import * as THREE from 'three';
import { height, slopeAt } from './ground.js';
import { V3, taperTube, paint, merge, blob } from './trees.js';
import { tuftGeometry } from './grass.js';
import { stemGeometry, headGeometry, centerGeometry } from './flowers.js';
import { addSolid, solidList } from './solid.js';

let seed = 8209;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const rr = (a, b) => a + rnd() * (b - a);
const tri = (g, n) => (g.index ? g.index.count : g.attributes.position.count) / 3 * n;
const GRAY = new THREE.Color(0x9b968b), SAND = new THREE.Color(0xc7b28a);
const MOSS = new THREE.Color(0x6c8a4a), UNDER = new THREE.Color(0x8a7a66);
const LOOK = { x: 70, z: 60, r: 3.2 }; // keep-clear disc at the viewpoint
const TWR = { x: 77, z: 66 };          // marker tower spot (east edge)
const put = (d, x, y, z, rx, ry, rz, sx, sy, sz) => {
  d.position.set(x, y, z); d.rotation.set(rx, ry, rz); d.scale.set(sx, sy, sz); d.updateMatrix();
};

// angular rock: jittered box (shared-position hash = welded, slightly round
// corners), grey/sand bands, mossy tops, light overall + warm under-bounce
// round-17: weak light-sand glow for shaded cliff faces + brighter sand rim lines
const SHADE = new THREE.Color(0xd9c9a4), LINE = new THREE.Color(0xd8c9a0);
export function blockRock(v) {
  const g = new THREE.BoxGeometry(1, 1, 1, 3, 3, 3);
  const p = g.attributes.position;
  const hash = (a, b, c) => { const s = Math.sin(a * 91.7 + b * 47.3 + c * 13.1 + v * 7.9) * 43758.545; return s - Math.floor(s); };
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (Math.abs(x) > 0.4 && Math.abs(z) > 0.4) { x *= 0.9; z *= 0.9; } // chamfered corners
    const kx = Math.round(x * 60), ky = Math.round(y * 60), kz = Math.round(z * 60), a = 0.05;
    x += (hash(kx, ky, kz) - 0.5) * a; y += (hash(ky, kz, kx) - 0.5) * a * 0.6; z += (hash(kz, kx, ky) - 0.5) * a;
    if (y > 0.3) y = 0.3 + (y - 0.3) * 0.7; // a little flat on top
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  const nrm = g.attributes.normal, cols = new Float32Array(p.count * 3), c = new THREE.Color();
  const f = 7 + v * 1.7, ph = v * 2.1;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const band = 0.5 + 0.5 * Math.sin(y * f + ph + 0.8 * Math.sin(x * 3 + z * 2));
    c.copy(GRAY).lerp(SAND, band * 0.8);
    c.multiplyScalar(0.92 + 0.14 * (y + 0.5));            // light top, never dark bottom
    c.lerp(UNDER, 0.35 * Math.max(0, -0.1 - y));          // warm under-light
    if (nrm.getY(i) > 0.55) {
      const patch = Math.sin(x * 5.1 + v) * Math.sin(z * 4.3 - v) + 0.5 * Math.sin(x * 9 - z * 7);
      c.lerp(MOSS, Math.min(0.75, Math.max(0, patch) * 0.8)); // moss on up-faces
    }
    // round-17: slightly brighter sand lines along the crack/edge rims of the box
    const ex = Math.abs(x) > 0.42, ez = Math.abs(z) > 0.42, ey = y > 0.4 || y < -0.44;
    if ((ex && ez) || (ex && ey) || (ey && ez)) c.lerp(LINE, 0.4);
    // round-17: shaded faces read like dark grey walls — lift them toward a weak
    // light-sand glow, up to ~1.7x, so they sit near the brown hills' brightness;
    // sunlit faces (sd >= 0) are untouched. Sun dir = (38,55,24)/71.03.
    const sd = nrm.getX(i) * 0.535 + nrm.getY(i) * 0.774 + nrm.getZ(i) * 0.338;
    if (sd < 0) {
      const sh = Math.min(1, -sd * 1.25);
      c.lerp(SHADE, sh * 0.32);
      c.multiplyScalar(1 + 0.7 * sh);
    }
    cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return g;
}

// hanging grass: 5 blades that arc over the cliff edge and trail down (+z)
function droopGeo(v) {
  const parts = [], cBase = new THREE.Color(0x5f8f3e), cTip = new THREE.Color(0x3c5f2a);
  for (let b = 0; b < 5; b++) {
    const g = new THREE.PlaneGeometry(0.06, 0.8, 1, 5);
    const p = g.attributes.position, cols = [];
    for (let i = 0; i < p.count; i++) {
      const t = (0.4 - p.getY(i)) / 0.8; // 0 at the root .. 1 at the tip
      p.setXYZ(i, p.getX(i) * (1 - 0.6 * t), 0.1 - t * 0.75, t * t * 0.5);
      const c = cBase.clone().lerp(cTip, t); cols.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    g.rotateY(b * 1.25 + v * 0.7);
    parts.push(g);
  }
  return merge(parts);
}

// low tree for the terrace top: short trunk + 1..4 blobs, ~2..3 tall
export function lowTree() {
  const H = rr(1.1, 1.7), tp = [];
  for (let i = 0; i <= 4; i++) tp.push(V3(rr(-0.06, 0.06) * i, H * i / 4, rr(-0.06, 0.06) * i));
  const trunk = taperTube(tp, tp.map((_, i) => 0.16 - 0.09 * i / 4), 7);
  paint(trunk, (col, x, y) => col.setHex(0x4a3322).lerp(new THREE.Color(0x8a6a44), 0.2 + 0.2 * Math.sin(y * 5 + x)));
  const can = [], nb = 3 + Math.floor(rnd() * 2);
  for (let i = 0; i < nb; i++) {
    const bl = blob(rr(0.45, 0.7), rnd() * 20, 0.85);
    bl.translate(rr(-0.35, 0.35), H + rr(-0.1, 0.35), rr(-0.35, 0.35));
    paint(bl, (col, _x, y) => col.setHex(0x35684a).lerp(new THREE.Color(0x7fae4f), Math.min(1, Math.max(0, (y - H + 0.6) / 1.2))));
    can.push(bl);
  }
  return { trunk, canopy: merge(can), ht: H + 1.05 };
}

// round-15: is (x,z) inside a solid.js footprint (high rocks, trunks...)?
// Low trees/grass/flowers must stay out — leaves were half-buried in the cliff.
function inRock(x, z, clear) {
  const list = solidList();
  for (let i = 0; i < list.length; i++) {
    const s = list[i];
    if (Math.hypot(x - s.x, z - s.z) < s.r + clear) return true;
  }
  return false;
}

// a spot on the terrace top: flat enough, on top (z > 58), clear of lookout/tower;
// rockClear >= 0 also keeps the spot out of every solid footprint by that margin
function topSpot(clear, rockClear = -1) {
  for (let t = 0; t < 400; t++) {
    const x = rr(45, 76), z = rr(58.9, 64.6); // 58.9 so a 0.6 flower ring stays off the z<58 trail
    if (slopeAt(x, z) > 0.35) continue;
    if (Math.hypot(x - LOOK.x, z - LOOK.z) < LOOK.r + clear) continue;
    if (Math.hypot(x - TWR.x, z - TWR.z) < 2.5 + clear) continue;
    if (rockClear >= 0 && inRock(x, z, rockClear)) continue;
    return { x, z, h: height(x, z) };
  }
  return null;
}

export function createRockTerrace(scene) {
  let tris = 0; const dummy = new THREE.Object3D(), tint = new THREE.Color();
  const inst = (geo, mat, n, name, shadow = true) => {
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, n));
    m.name = name; m.castShadow = m.receiveShadow = shadow; scene.add(m); tris += tri(geo, n); return m;
  };
  const stoneM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), rockV = [0, 1, 2, 3].map(blockRock);
  const rocks = [], cliffHt = [];
  // 1) cliff rows: two staggered columns down each steep riser (the x~48 and
  // x~62 faces, z 64..78); rocks overlap so no ground shows through, and the
  // tops sit ~0.2 below the plateau lip on the high side of each riser
  for (const [xr, up] of [[46.6, 50.2], [60.8, 64.2]]) {
    for (let col = 0; col < 2; col++) {
      for (let k = 0; k < 7; k++) {
        const z = 64.5 + k * 1.75 + col * 0.85 + rr(-0.15, 0.15);
        const x = xr + col * 0.7 + rr(-0.25, 0.25);
        const sx = rr(1.6, 2.9), sz = rr(1.6, 2.9), gh = height(x, z);
        const sy = Math.min(3.7, Math.max(2.0, height(up, z) - 0.2 - gh + 0.5));
        rocks.push({ v: Math.floor(rnd() * 4), x, z, y: gh - 0.5 + sy * 0.5, sx, sy, sz,
          rx: rr(-0.06, 0.06), ry: rnd() * 6.28, rz: rr(-0.06, 0.06), ht: sy - 0.5 });
        cliffHt.push(sy - 0.5);
      }
    }
  }
  // 7) marker tower near (77,66): 4 angular blocks, ~6 tall, thinner + leaning up
  let ty = height(TWR.x, TWR.z) - 0.3, lx = 0, lz = 0, towerTop = 0, TW = [[2.6, 2.3], [2.1, 1.9], [1.6, 1.6], [1.1, 1.3]];
  TW.forEach(([sx, sy], i) => {
    lx += 0.14; lz += 0.09;
    rocks.push({ v: i, x: TWR.x + lx + rr(-0.08, 0.08), z: TWR.z + lz + rr(-0.08, 0.08),
      y: ty + sy * 0.5, sx, sy, sz: sx * rr(0.75, 0.9), rx: rr(-0.05, 0.05), ry: rnd() * 6.28, rz: rr(-0.05, 0.05), ht: sy });
    towerTop = ty + sy * 0.95; ty += sy * 0.88;
  });
  // 3) small rocks on top, 0.2..0.6 high (below the solid line)
  const smallHt = [];
  for (let i = 0; i < 14; i++) {
    const s = topSpot(0.4); if (!s) continue;
    const ht = rr(0.2, 0.6), sy = ht + 0.35;
    rocks.push({ v: Math.floor(rnd() * 4), x: s.x, z: s.z, y: s.h - 0.35 + sy * 0.5,
      sx: sy * rr(1.1, 1.7), sy, sz: sy * rr(1.1, 1.7),
      rx: rr(-0.1, 0.1), ry: rnd() * 6.28, rz: rr(-0.1, 0.1), ht });
    smallHt.push(ht);
  }
  // 6) solids: every rock taller than 0.6 (fences deliberately not added)
  for (const r of rocks) if (r.ht > 0.6) addSolid(r.x, r.z, Math.max(r.sx, r.sz) * 0.42);
  rockV.forEach((geo, v) => {
    const list = rocks.filter(r => r.v === v); if (!list.length) return;
    const m = inst(geo, stoneM, list.length, 'terrace-rock');
    list.forEach((r, i) => { put(dummy, r.x, r.y, r.z, r.rx, r.ry, r.rz, r.sx, r.sy, r.sz); m.setMatrixAt(i, dummy.matrix); });
  });
  // 2) ledge grass: 60 tufts along the cliff top + a tuft on the tower head
  const tuftM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  const grassAll = [];
  for (let i = 0; i < 60; i++) { // along the two lips above the rock walls
    const x0 = (i % 2 === 0 ? 49.2 : 63.4) + rr(-0.5, 0.5), z = rr(64, 77);
    // round-15: step inward (no extra randoms — the stream is untouched)
    // until the tuft is clear of every high-rock footprint
    let x = x0, guard = 0;
    const inward = i % 2 === 0 ? 0.4 : -0.4;
    while (inRock(x, z, 0.1) && guard++ < 12) x += inward;
    grassAll.push({ x, z, y: height(x, z) - 0.04, vi: Math.floor(rnd() * 2), s: rr(0.85, 1.2), ry: rnd() * 6.28 });
  }
  grassAll.push({ x: TWR.x + lx + 0.2, z: TWR.z + lz, y: towerTop - 0.05, vi: 0, s: 0.7, ry: rnd() * 6.28 });
  // round-17: 60 more tufts right on the cliff-top lips (x~48.9 / 63.1). Dedicated
  // seed stream — the main rnd stream is untouched; appended after the existing
  // tufts so their instance order does not change.
  let tcv = 7311;
  const rndC = () => ((tcv = (tcv * 16807) % 2147483647) / 2147483647);
  const rrC = (a, b) => a + rndC() * (b - a);
  for (let i = 0; i < 60; i++) {
    const x0 = (i % 2 === 0 ? 48.9 : 63.1) + rrC(-0.25, 0.25), z = rrC(64, 77);
    let x = x0, guard = 0;
    const inward = i % 2 === 0 ? 0.35 : -0.35;
    while (inRock(x, z, 0.1) && guard++ < 12) x += inward;
    grassAll.push({ x, z, y: height(x, z) - 0.04, vi: Math.floor(rndC() * 2), s: rrC(0.85, 1.2), ry: rndC() * 6.28 });
  }
  [[8, 0.42], [10, 0.36]].forEach(([n, h], vi) => {
    const list = grassAll.filter(g => g.vi === vi); if (!list.length) return;
    const m = inst(tuftGeometry(n, h), tuftM, list.length, 'terrace-grass', false);
    list.forEach((g, i) => { put(dummy, g.x, g.y, g.z, 0, g.ry, 0, g.s, g.s, g.s); m.setMatrixAt(i, dummy.matrix); });
  });
  // 20 hanging grasses trailing over the edge
  const droopM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  [0, 1].forEach(v => {
    const m = inst(droopGeo(v), droopM, 10, 'terrace-droop', false);
    for (let i = 0; i < 10; i++) { // trailing over each lip, down the face (-x)
      const x = (i % 2 === 0 ? 48.8 : 63.0) + rr(-0.4, 0.4), z = rr(64, 77), s = rr(0.8, 1.2);
      put(dummy, x, height(x, z) + 0.05, z, 0, -Math.PI / 2 + rr(-0.35, 0.35), 0, s, s, s);
      m.setMatrixAt(i, dummy.matrix);
    }
  });
  // 3) round-15: the 16 pale-green circle discs are gone — they read as paper
  // with hard edges and poked out below the cliff. The terrace ground colour
  // now melts into pale green through ground.js (GREEN_ISLES there).
  // 3) eight low trees on top (solids registered)
  const treeV = [lowTree(), lowTree()], trees = [], treeHt = [];
  const barkM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  const leafM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  // 1.3 keeps the whole canopy (~1.2 * scale) out of the rock footprints
  for (let i = 0; i < 8; i++) { const s = topSpot(0.8, 1.3); if (s) trees.push({ ...s, v: i % 2, s: rr(0.9, 1.2), ry: rnd() * 6.28 }); }
  treeV.forEach((tv, v) => {
    const list = trees.filter(t => t.v === v); if (!list.length) return;
    const tm = inst(tv.trunk, barkM, list.length, 'terrace-tree-trunk');
    const cm = inst(tv.canopy, leafM, list.length, 'terrace-tree-canopy');
    list.forEach((t, i) => {
      put(dummy, t.x, t.h - 0.05, t.z, 0, t.ry, 0, t.s, t.s, t.s);
      tm.setMatrixAt(i, dummy.matrix); cm.setMatrixAt(i, dummy.matrix);
      addSolid(t.x, t.z, 0.3); treeHt.push(tv.ht * t.s);
    });
  });
  // 3) eight flower spots, yellow and white — the island's own flower parts
  const stem = stemGeometry(), head = headGeometry(5), center = centerGeometry();
  head.translate(stem.topX, stem.topY - 0.005, 0);
  center.geo.translate(stem.topX, stem.topY - 0.005, 0);
  const flowerM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
  const stems = [], centers = [], petals = []; let spots = 0;
  for (let i = 0; i < 8; i++) {
    const fs = topSpot(0.5, 0.25); if (!fs) continue; spots++;
    for (let k = 0; k < 4; k++) {
      const a = rnd() * 6.28, r = k === 0 ? rnd() * 0.15 : 0.2 + rnd() * 0.4;
      const x = fs.x + Math.cos(a) * r, z = fs.z + Math.sin(a) * r;
      const f = { x, z, y: height(x, z) - 0.03, ry: rnd() * 6.28, sc: rr(0.9, 1.25) };
      stems.push(f); centers.push(f); petals.push({ ...f, white: i % 2 === 0 });
    }
  }
  const putInst = (geo, mat, list, name, colorFn) => {
    const m = inst(geo, mat, list.length, name, false);
    list.forEach((f, i) => {
      put(dummy, f.x, f.y, f.z, 0, f.ry, 0, f.sc, f.sc, f.sc);
      m.setMatrixAt(i, dummy.matrix);
      if (colorFn) m.setColorAt(i, colorFn(tint, f));
    });
    return m;
  };
  putInst(stem.geo, flowerM, stems, 'terrace-stem');
  putInst(center.geo, flowerM, centers, 'terrace-flower-center'); putInst(head, flowerM, petals, 'terrace-petal', (c, f) => c.setHex(f.white ? 0xffffff : 0xffd94a));
  // 4) viewpoint at (70,60): r3 clear; low post-and-rope fence (0.6) on the north edge
  const posts = [];
  for (let i = 0; i < 6; i++) {
    const a = -0.95 + i * 0.38, x = LOOK.x + Math.sin(a) * 3, z = LOOK.z + Math.cos(a) * 3;
    posts.push({ x, z, y: height(x, z) + 0.28, top: height(x, z) + 0.58 });
  }
  const woodM = new THREE.MeshStandardMaterial({ color: 0x7a5a3a, roughness: 1 });
  const pmm = inst(new THREE.CylinderGeometry(0.055, 0.075, 0.62, 6), woodM, posts.length, 'lookout-post');
  posts.forEach((p, i) => { put(dummy, p.x, p.y, p.z, 0, 0, 0, 1, 1, 1); pmm.setMatrixAt(i, dummy.matrix); });
  const ropes = [], ropeC = new THREE.Color(0x9a7a52);
  for (let i = 0; i < 5; i++) {
    const a = posts[i], b = posts[i + 1], mid = V3((a.x + b.x) / 2, Math.min(a.top, b.top) - 0.1, (a.z + b.z) / 2);
    const tg = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V3(a.x, a.top, a.z), mid, V3(b.x, b.top, b.z)), 8, 0.018, 4);
    const rc = new Float32Array(tg.attributes.position.count * 3);
    for (let k = 0; k < rc.length; k += 3) { rc[k] = ropeC.r; rc[k + 1] = ropeC.g; rc[k + 2] = ropeC.b; }
    tg.setAttribute('color', new THREE.BufferAttribute(rc, 3)); ropes.push(tg);
  }
  const ropeM = new THREE.Mesh(merge(ropes), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
  ropeM.castShadow = true; scene.add(ropeM); tris += tri(ropes[0], 5);
  // sizes per kind vs the otter's 1.3
  const rng = l => l.length ? { min: +Math.min(...l).toFixed(2), max: +Math.max(...l).toFixed(2), n: l.length } : { min: 0, max: 0, n: 0 };
  const stats = {
    cliffRock: rng(cliffHt), towerRock: rng(TW.map(t => t[1])), towerHeight: +(towerTop - height(TWR.x, TWR.z)).toFixed(2),
    smallRock: rng(smallHt), tree: rng(treeHt), grass: { min: 0.3, max: 0.51, n: grassAll.length },
    droop: 20, flowerSpots: spots, fence: { h: 0.6, n: 6 }, triCount: Math.round(tris),
  };
  return { stats };
}