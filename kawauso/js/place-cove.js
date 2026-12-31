import * as THREE from 'three';
import { height, pathDist, slopeAt } from './ground.js';
import { palmVariant } from './palm.js';
import { makeWindMaterial } from './wind.js';
import { groundTint } from './grass.js';
import { addSolid, solidList } from './solid.js';
import { rockGeo } from './rocks.js';
import { sweep, gridGeo } from './beach.js';
// Round 13 shell cove: centre (-30,80), reach 22, sea west (-48,85).
// Own draw: seed 6907 (field uses 7411). >34 from origin, >=1.4 off trail.
const CX = -30, CZ = 80, R = 22, SEA = { x: -48, z: 85 };
let seed = 6907;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const rr = (a, b) => a + rnd() * (b - a);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const dC = (x, z) => Math.hypot(x - CX, z - CZ);
const tri = (g, n) => (g.index ? g.index.count : g.attributes.position.count) / 3 * n;
// cupped fan shell: radiating ribs; colFn(r,a)->Color sets the band pattern
function fanGeo(NR, NA, ribF, curl, colFn) {
  const P = [], C = [], I = [];
  for (let i = 0; i <= NR; i++) for (let j = 0; j <= NA; j++) {
    const a = (j / NA - 0.5) * 2.3, r = i / NR, rad = r * (1 + 0.06 * Math.cos(a * ribF));
    P.push(Math.sin(a) * rad, curl * r * r, Math.cos(a) * rad);
    const c = colFn(r, a); C.push(c.r, c.g, c.b);
  }
  for (let i = 0; i < NR; i++) for (let j = 0; j < NA; j++) {
    const a = i * (NA + 1) + j, b = a + NA + 1; I.push(a, b, a + 1, a + 1, b, b + 1);
  }
  return gridGeo(P, C, I);
}
// placeable: in the reach, in the height band, off trail, >34 from origin
function ok(x, z, hMin, hMax) {
  return Math.hypot(x, z) > 34 && dC(x, z) <= R && pathDist(x, z) >= 1.4
    && height(x, z) >= hMin && height(x, z) <= hMax;
}
function sample(tries, hMin, hMax, test) {
  for (let i = 0; i < tries; i++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * R, x = CX + Math.cos(a) * r, z = CZ + Math.sin(a) * r;
    if (ok(x, z, hMin, hMax) && (!test || test(x, z))) return { x, z, h: height(x, z) };
  }
  return null;
}
export function createCove(scene) {
  let tris = 0;
  const dummy = new THREE.Object3D();
  const inst = (geo, mat, n, name, shadow) => {
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, n));
    m.name = name; m.frustumCulled = false; m.castShadow = m.receiveShadow = !!shadow; scene.add(m); tris += tri(geo, n); return m;
  };
  // 1) round-13 big-scallop geometry (look kept).  Round 15: the five bigs move
  //    to the trail end and a giant fan shell joins — both are placed at the END
  //    of this file (so they can dodge the frozen rocks/palms via solidList).
  const bands = [new THREE.Color(0xf7f2e8), new THREE.Color(0xecd7a4), new THREE.Color(0xe9aebc)];
  const bigGeo = fanGeo(7, 18, 9, 0.34, (r, a) => {
    const sh = (0.84 + 0.16 * Math.cos(a * 9)) * (0.8 + 0.2 * r), c = bands[Math.min(2, Math.floor(r * 3))];
    return c.clone().multiplyScalar(sh);
  });
  // the giant: 11 radial ribs alternating white/pink; baked upright so width is
  // exactly 3.2 and height exactly 2.8, base 0.35 below the sand line
  const cW2 = new THREE.Color(0xfaf6ee), cP2 = new THREE.Color(0xe98fa6);
  const giantGeo = fanGeo(9, 26, 11, 0.55, (r, a) => {
    const rib = Math.floor((a / 2.3 + 0.5) * 11);
    return (rib % 2 === 0 ? cW2 : cP2).clone().multiplyScalar((0.86 + 0.14 * Math.cos(a * 11)) * (0.82 + 0.18 * r));
  });
  const GW = 3.2 / 1.935;
  giantGeo.scale(GW, GW, GW);
  giantGeo.rotateX(-1.15);
  giantGeo.computeBoundingBox();
  {
    const bb = giantGeo.boundingBox, ht = bb.max.y - bb.min.y;
    giantGeo.scale(1, 2.8 / ht, 1);
    giantGeo.computeBoundingBox();
    giantGeo.translate(0, -0.35 - giantGeo.boundingBox.min.y, 0); // sink the base
  }
  seed = 389685359; // frozen round-13 stream position (old big loop) — sections
  // 2..5 below keep their exact old layouts; the round-15 shells draw from rnd2
  // 2) four driftwoods at the wave-washed edge: length 1.8..3, girth 0.2
  const spots = [];
  for (let t = 0; t < 4000 && spots.length < 4; t++) {
    const p = sample(1, 0.04, 0.15, (x, z) => spots.every(s => Math.hypot(s[0] - x, s[1] - z) >= 4));
    if (p) spots.push([p.x, p.z]);
  }
  const P = [], C = [], I = [], woodA = new THREE.Color(0xb3a189), woodB = new THREE.Color(0x8a7a64);
  spots.forEach(([x, z], k) => {
    const len = rr(1.8, 3), yaw = rnd() * 6.28, pts = [], cy = Math.cos(yaw), sy = Math.sin(yaw);
    for (let i = 0; i <= 4; i++) { // follows the sand: ends sink, middle arches
      const t = i / 4, u = (t - 0.5) * len, lat = Math.sin(t * Math.PI * (1.3 + k * 0.4) + k * 2) * 0.16;
      const px = x + u * cy + lat * sy, pz = z - u * sy + lat * cy;
      pts.push(V3(px, height(px, pz) - 0.04 + 0.1 * Math.sin(Math.PI * t), pz));
    }
    sweep(P, C, I, new THREE.CatmullRomCurve3(pts), t => 0.1 * (0.35 + 0.65 * Math.pow(Math.sin(Math.PI * t), 0.6)), 14, 7,
      t => woodA.clone().lerp(woodB, 0.3 + 0.3 * Math.sin(t * 9 + k * 3)));
  });
  if (P.length) {
    const m = new THREE.Mesh(gridGeo(P, C, I), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
    m.name = 'cove-drift'; m.castShadow = m.receiveShadow = true; scene.add(m); tris += I.length / 3; }
  // 3) three rock clusters — the island's rockGeo shapes/colours, heights 0.4..1.4; over 0.6 joins the solids.
  const rockV = [0, 1, 2, 3, 4, 5].map(v => {
    const g = rockGeo(v), p = g.attributes.position; let lo = 1e9, hi = -1e9;
    for (let i = 0; i < p.count; i++) { lo = Math.min(lo, p.getY(i)); hi = Math.max(hi, p.getY(i)); }
    return { g, ht: hi - lo };
  });
  const rocks = [], centres = [];
  for (let n = 0; n < 3; n++) {
    const c = sample(900, 0.15, 1.6, (x, z) => centres.every(q => Math.hypot(q.x - x, q.z - z) >= 6) && slopeAt(x, z) < 0.8);
    if (!c) continue;
    centres.push(c);
    const put = (x, z, hgt) => {
      if (!ok(x, z, 0.05, 2.5)) return;
      const v = Math.floor(rnd() * 6), sy = hgt / rockV[v].ht, sx = sy * rr(0.9, 1.15), sz = sy * rr(0.9, 1.15);
      rocks.push({ v, x, z, y: height(x, z) - 0.3 * hgt, sy, sx, sz, rx: rr(-0.12, 0.12), ry: rnd() * 6.28, rz: rr(-0.12, 0.12), ht: hgt });
      if (hgt > 0.6) addSolid(x, z, Math.max(sx, sz) * 1.1);
    };
    put(c.x, c.z, rr(0.9, 1.4));
    const nS = 2 + Math.floor(rnd() * 2);
    for (let k = 0; k < nS; k++) { const a = rnd() * 6.28, d = rr(1.3, 2.6); put(c.x + Math.cos(a) * d, c.z + Math.sin(a) * d, rr(0.4, 0.9)); }
  }
  const rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  rockV.forEach((rv, v) => {
    const list = rocks.filter(r => r.v === v); if (!list.length) return;
    const m = inst(rv.g, rockMat, list.length, 'cove-rock', true);
    list.forEach((r, i) => {
      dummy.position.set(r.x, r.y, r.z); dummy.rotation.set(r.rx, r.ry, r.rz); dummy.scale.set(r.sx, r.sy, r.sz);
      dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
    });
  });
  // 4) five palms leaning towards the sea, at the sand/grass rim, 6..8 tall
  const palmV = [palmVariant(), palmVariant(), palmVariant()];
  const barkM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  const frondM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
  const palms = [];
  for (let i = 0; i < 5; i++) {
    const p = sample(900, 0.35, 1.0, (x, z) => {
      if (palms.some(q => Math.hypot(q.x - x, q.z - z) < 2.5)) return false;
      for (let d = 0; d < 6; d++) { const b = d / 6 * Math.PI * 2; // rim: sand next door
        if (height(x + Math.cos(b) * 1.6, z + Math.sin(b) * 1.6) < 0.3) return true; }
      return false;
    });
    if (!p) break;
    const v = palmV[i % 3], H = rr(6, 8), s = H / v.top.y;
    const dx = SEA.x - p.x, dz = SEA.z - p.z, L = Math.hypot(dx, dz), tilt = rr(0.26, 0.4);
    const q = new THREE.Quaternion().setFromAxisAngle(V3(dz / L, 0, -dx / L), tilt);
    const m = new THREE.Matrix4().makeTranslation(p.x, p.h - 0.15, p.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(q))
      .multiply(new THREE.Matrix4().makeRotationY(rnd() * 6.28));
    palms.push({ ...p, v, s, ht: H, m, cm: m.clone().multiply(new THREE.Matrix4().makeTranslation(v.top.x, v.top.y, v.top.z)) });
    addSolid(p.x, p.z, 0.32 * s + 0.35); // trunk + 0.35 blocks the otter
  }
  palmV.forEach(v => {
    const list = palms.filter(p => p.v === v); if (!list.length) return;
    const tm = inst(v.trunk, barkM, list.length, 'cove-palm-trunk', true), cm = inst(v.crown, frondM, list.length, 'cove-palm-crown', true);
    list.forEach((p, i) => { tm.setMatrixAt(i, p.m); cm.setMatrixAt(i, p.cm); });
  });
  // 5) ten little clusters — beach shapes/sizes: scallop 0.15..0.2, spiral 0.15..0.2, star 0.18, pebble 0.05..0.11 — plus 40 tufts.
  const scallop = fanGeo(5, 12, 8, 0.3, (r, a) => {
    const sh = (0.86 + 0.14 * Math.cos(a * 8)) * (0.78 + 0.22 * r);
    return new THREE.Color(sh, sh, sh * 0.98);
  });
  const spiral = (() => {
    const pts = [];
    for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(V3(-0.5 + t, 0.12, 0.1 * t * t)); } // lying cone axis
    const P = [], C = [], I = [], cW = new THREE.Color(0xf7f2e8), cP = new THREE.Color(0xf0c4b4);
    sweep(P, C, I, new THREE.CatmullRomCurve3(pts), t => 0.006 + 0.16 * Math.pow(1 - t, 1.35), 26, 8,
      t => cW.clone().lerp(cP, Math.pow(0.5 + 0.5 * Math.sin(t * 34 + 0.9), 5)));
    return gridGeo(P, C, I);
  })();
  const star = (() => {
    const s = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2 - Math.PI / 2, r = i % 2 === 0 ? 0.14 : 0.055; // 5-point, 0.18 across
      i === 0 ? s.moveTo(Math.cos(a) * r, Math.sin(a) * r) : s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: false }); g.rotateX(-Math.PI / 2); return g;
  })();
  const PAL = [0xf2ecdc, 0xecc9b4, 0xe9d9ae];
  const items = { scallop: [], spiral: [], pebble: [], star: [] }, centres2 = [];
  for (let n = 0; n < 10; n++) {
    const c = sample(500, 0.04, 0.95, (x, z) => centres2.every(q => Math.hypot(q[0] - x, q[1] - z) >= 2.2));
    if (!c) continue;
    centres2.push([c.x, c.z]);
    const np = 3 + Math.floor(rnd() * 2), placed = [];
    for (let k = 0; k < np * 5 && placed.length < np; k++) {
      const kind = k === 0 ? 'scallop' : k === 1 ? (rnd() < 0.5 ? 'spiral' : 'pebble')
        : k === 2 ? (rnd() < 0.5 ? 'star' : 'pebble') : rnd() < 0.18 ? 'star' : 'pebble';
      const r = kind === 'star' ? 0.18 : kind === 'pebble' ? 0.05 + rnd() * 0.06 : 0.15 + rnd() * 0.05;
      let x, z, okp = false;
      for (let t = 0; t < 30 && !okp; t++) {
        const a = rnd() * Math.PI * 2, rad = 0.12 + rnd() * 0.38;
        x = c.x + Math.cos(a) * rad; z = c.z + Math.sin(a) * rad;
        okp = placed.every(p => Math.hypot(p.x - x, p.z - z) > r + p.r + 0.05);
      }
      if (!okp || !ok(x, z, 0.04, 0.95)) continue;
      placed.push({ x, z, r }); // keeps pieces apart inside the cluster
      const sc = kind === 'spiral' ? [2 * r, 2 * r, 2 * r] : kind === 'star' ? [r / 0.14, r / 0.14, r / 0.14]
        : kind === 'pebble' ? [r, 0.7 * r, 0.85 * r] : [r, r, r];
      items[kind].push({ x, z, sc, sink: kind === 'pebble' ? 0.25 * r : kind === 'star' ? 0.006 : 0.015,
        ci: kind === 'spiral' ? 0 : Math.floor(rnd() * 3), ry: rnd() * 6.28 });
    }
  }
  // round-18: the giant fan shell is pinned to (-31.5, 84.5) (see below) —
  // push any little shells that sit on its patch radially out to 2.3 so the
  // 3.2-wide giant has clear sand. Count unchanged -> rnd stream stays frozen.
  const GX = -31.5, GZ = 84.5;
  for (const kind of Object.keys(items)) for (const it of items[kind]) {
    const dx = it.x - GX, dz = it.z - GZ, d = Math.hypot(dx, dz);
    if (d < 2.3) {
      const ux = d > 1e-6 ? dx / d : 1, uz = d > 1e-6 ? dz / d : 0;
      it.x = GX + ux * 2.3; it.z = GZ + uz * 2.3;
    }
  }
  const col = new THREE.Color();
  const feed = (kind, geo, opts) => {
    const list = items[kind]; if (!list.length) return;
    const m = inst(geo, new THREE.MeshStandardMaterial(opts), list.length, 'cove-' + kind, false);
    list.forEach((it, i) => {
      dummy.position.set(it.x, height(it.x, it.z) - it.sink, it.z); dummy.rotation.set((rnd() - 0.5) * 0.2, it.ry, (rnd() - 0.5) * 0.2);
      dummy.scale.set(it.sc[0], it.sc[1], it.sc[2]); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
      col.setHex(PAL[it.ci]).offsetHSL(0, (rnd() - 0.5) * 0.05, (rnd() - 0.5) * 0.06); m.setColorAt(i, col); // beach palette
    });
  };
  feed('scallop', scallop, { vertexColors: true, roughness: 0.55, side: THREE.DoubleSide });
  feed('spiral', spiral, { vertexColors: true, roughness: 0.6, side: THREE.DoubleSide });
  feed('pebble', new THREE.SphereGeometry(1, 10, 8), { roughness: 0.9 }); feed('star', star, { roughness: 0.7 });
  // beach grass: the beach's own thin 3..4-blade tufts, 40 of them
  const tuft = (nB, hMax) => {
    const P = [], C = [], H = [], I = [], root = new THREE.Color(0x77935a), tip = new THREE.Color(0xc6d69b);
    for (let k = 0; k < nB; k++) {
      const ang = k / nB * Math.PI * 2 + rnd() * 0.8, len = hMax * (0.7 + rnd() * 0.35), lean = rnd();
      const ca = Math.cos(ang), sa = Math.sin(ang), b0 = P.length / 3, S = 4, ds = len / (S - 1); let x = 0, y = 0;
      for (let i = 0; i < S; i++) {
        const t = i / (S - 1);
        if (i > 0) { const th = 0.15 + lean * 0.1 + (1.2 + lean * 0.5) * Math.pow((i - 0.5) / (S - 1), 0.85);
          y += Math.cos(th) * ds; x += Math.sin(th) * ds; }
        const w = (0.018 * (1 - t) + 0.003) * 0.5, c = root.clone().lerp(tip, t).offsetHSL((rnd() - 0.5) * 0.03, 0, (rnd() - 0.5) * 0.05);
        for (const s of [-1, 1]) { P.push(x * ca + s * w * sa, y, -x * sa + s * w * ca); C.push(c.r, c.g, c.b); H.push(t); }
        if (i < S - 1) { const a = b0 + 2 * i; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      }
    }
    const g = gridGeo(P, C, I); g.setAttribute('aH', new THREE.Float32BufferAttribute(H, 1)); return g;
  };
  const gSpots = [];
  for (let i = 0; i < 40; i++) { // sand nearby = the beach/grass rim
    const p = sample(400, 0.3, 1.0, (x, z) => {
      for (let d = 0; d < 6; d++) { const b = d / 6 * Math.PI * 2;
        if (height(x + Math.cos(b) * 1.5, z + Math.sin(b) * 1.5) < 0.4) return true; }
      return false; }); if (p) gSpots.push(p);
  }
  // round-18: beach grass on the giant's patch moves out with the shells
  for (const s of gSpots) {
    const dx = s.x - GX, dz = s.z - GZ, d = Math.hypot(dx, dz);
    if (d < 2.3) {
      const ux = d > 1e-6 ? dx / d : 1, uz = d > 1e-6 ? dz / d : 0;
      s.x = GX + ux * 2.3; s.z = GZ + uz * 2.3; s.h = height(s.x, s.z);
    }
  }
  const gtc = new THREE.Color(), tint = new THREE.Color();
  [tuft(4, 0.42), tuft(3, 0.34)].forEach((geo, vi) => {
    const list = gSpots.filter((_, i) => i % 2 === vi); if (!list.length) return;
    const m = inst(geo, makeWindMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }, 0.05),
      list.length, 'cove-beachgrass', false);
    const phase = new Float32Array(list.length), base = new Float32Array(list.length * 3);
    list.forEach((s, i) => {
      dummy.position.set(s.x, s.h - 0.04, s.z); dummy.rotation.set((rnd() - 0.5) * 0.25, rnd() * 6.28, (rnd() - 0.5) * 0.25);
      dummy.scale.setScalar(0.85 + rnd() * 0.3); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
      tint.setRGB(0.9 + rnd() * 0.2, 0.9 + rnd() * 0.2, 0.85 + rnd() * 0.2); m.setColorAt(i, tint);
      groundTint(s.x, s.z, gtc).multiplyScalar(0.85);
      base[i * 3] = gtc.r; base[i * 3 + 1] = gtc.g; base[i * 3 + 2] = gtc.b; phase[i] = rnd() * 6.28;
    });
    geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1)); geo.setAttribute('aBase', new THREE.InstancedBufferAttribute(base, 3));
  });
  // 15-round placement: five big scallops within 10 of the trail end (-27,79)
  // and one giant fan shell half-buried near (-33,78), yawed towards the trail.
  // Own stream (rnd2) after everything above → frozen layout untouched; they
  // dodge every solid placed so far and join solid.js at radius = half width.
  let s2 = 5150;
  const rnd2 = () => ((s2 = (s2 * 16807) % 2147483647) / 2147483647);
  const rr2 = (a, b) => a + rnd2() * (b - a);
  const TRAIL = { x: -27, z: 79 };
  const clearOf = (x, z, r) => solidList().every(s => Math.hypot(s.x - x, s.z - z) >= s.r + r + 0.5);
  const bigs = [];
  for (let i = 0; i < 5; i++) {
    let p = null;
    for (let t = 0; t < 1200 && !p; t++) {
      const a = rnd2() * Math.PI * 2, r = Math.sqrt(rnd2()) * 9.5;
      const x = TRAIL.x + Math.cos(a) * r, z = TRAIL.z + Math.sin(a) * r;
      if (!ok(x, z, 0.06, 0.8) || !clearOf(x, z, 0.5)) continue;
      if (Math.hypot(x + 33, z - 78) < 3.4) continue; // keep the giant's patch clear
      if (bigs.every(b => Math.hypot(b.x - x, b.z - z) >= 2.5)) p = { x, z, h: height(x, z) };
    }
    if (!p) break;
    const span = rr2(0.7, 1.0);
    dummy.position.set(p.x, p.h - 0.2 * span, p.z); // hinge buried in sand
    dummy.rotation.set(-rr2(0.85, 1.25), rnd2() * 6.28, rr2(-0.2, 0.2));
    dummy.scale.setScalar(span / 1.92); // unit fan is ~1.92 wide
    dummy.updateMatrix(); bigs.push({ ...p, span, m: dummy.matrix.clone() });
    addSolid(p.x, p.z, span / 2);
  }
  const bigM = inst(bigGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }), bigs.length, 'cove-bigshell', false);
  bigs.forEach((b, i) => bigM.setMatrixAt(i, b.m));
  // round-18: the lottery above quietly found nothing (conditions too strict)
  // and the giant was missing island-wide. No more chance: pinned to
  // (-31.5, 84.5), sand east of the cove; small shells/grass moved aside,
  // solid radius 1.6 below as before.
  const g0 = { x: -31.5, z: 84.5, h: height(-31.5, 84.5) };
  if (g0) {
    dummy.position.set(g0.x, g0.h, g0.z);
    dummy.rotation.set(0, Math.atan2(TRAIL.x - g0.x, TRAIL.z - g0.z) + rr2(-0.25, 0.25), 0); // face the trail
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    const gm = inst(giantGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide }), 1, 'cove-giantshell', true);
    gm.setMatrixAt(0, dummy.matrix);
    addSolid(g0.x, g0.z, 1.6); // half of the 3.2 width
  }
  // real sizes per kind, checked against the otter's 1.3
  const rng = list => { let lo = Infinity, hi = -Infinity;
    for (const v of list) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    return list.length ? { min: +lo.toFixed(2), max: +hi.toFixed(2), n: list.length } : { min: 0, max: 0, n: 0 }; };
  const stats = {
    bigshell: rng(bigs.map(b => b.span)), drift: { min: 1.8, max: 3, n: spots.length }, rock: rng(rocks.map(r => r.ht)),
    palm: rng(palms.map(p => p.ht)), minishell: { min: 0.05, max: 0.2, n: Object.values(items).reduce((a, l) => a + l.length, 0) },
    beachgrass: { min: 0.24, max: 0.48, n: gSpots.length } };
  return { stats, bigs, rocks, palms, triCount: Math.round(tris) };
}