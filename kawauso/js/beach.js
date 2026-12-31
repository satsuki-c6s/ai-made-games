import * as THREE from 'three';
import { height, pathDist, slopeAt } from './ground.js';
import { groundTint } from './grass.js';
import { makeWindMaterial } from './wind.js';
// Round-8 beach dressing: footprints, driftwood, shells & starfish, sparse beach grass.
// Sand colour (wet edge + wind ripples) lives in ground.js. Same kind drawn together.
let seed = 8107;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const OTTER = { x: -8, z: 14 }; // title-screen spawn (main.js)
// Title camera, kept in sync with main.js TITLE_POS / TITLE_LOOK: text, hint and
// otter must stay clear. RECTS are ndc keep-out zones (16:9).
const TCAM = new THREE.PerspectiveCamera(58, 16 / 9, 0.1, 900);
TCAM.position.set(-7.29, height(-7.29, 19.98) + 2.3, 19.98);
TCAM.lookAt(-5.51, height(-8, 14) + 2.0, 10.14); TCAM.updateMatrixWorld(true); // sync: main.js TITLE_LOOK (+0.5 lift)
const proj = (x, y, z) => new THREE.Vector3(x, y, z).project(TCAM);
const RECTS = [{ x0: -0.95, x1: -0.45, y0: 0.72, y1: 0.92 },  // title text
  { x0: -0.35, x1: 0.35, y0: -0.97, y1: -0.74 }];             // Enter hint
{ // otter screen box (body + tail + arm), with margin
  const p8 = [];
  for (const x of [-9.1, -6.7]) for (const y of [0.2, 2.4]) for (const z of [12.9, 15.1]) p8.push(proj(x, y, z));
  const ex = p8.map(p => p.x), ey = p8.map(p => p.y);
  RECTS.push({ x0: Math.min(...ex) - 0.05, x1: Math.max(...ex) + 0.05, y0: Math.min(...ey) - 0.05, y1: Math.max(...ey) + 0.05 });
}
const onScreen = (x, z, y) => {
  const p = proj(x, y === undefined ? height(x, z) + 0.05 : y, z);
  return RECTS.some(r => p.x > r.x0 && p.x < r.x1 && p.y > r.y0 && p.y < r.y1);
};
const free = (x, z, hMin, hMax) => { // placeable = beach band, off trail, clear of otter & text
  const h = height(x, z);
  if (h < hMin || h > hMax || pathDist(x, z) < 0.55) return false;
  if (Math.hypot(x - OTTER.x, z - OTTER.z) < 1.25) return false;
  return !onScreen(x, z);
};
// shared tube sweep (driftwood + spiral shells); pushes into shared arrays
// (exported so place-cove.js can reuse the exact beach shapes)
export function sweep(P, C, I, curve, rAt, SEG, RAD, colFn) {
  const b = P.length / 3, up = new THREE.Vector3(0, 1, 0), sd = new THREE.Vector3(), up2 = new THREE.Vector3();
  for (let i = 0; i <= SEG; i++) {
    const t = i / SEG, p = curve.getPoint(t), tn = curve.getTangent(t);
    sd.crossVectors(tn, up);
    if (sd.lengthSq() < 1e-6) sd.set(1, 0, 0); else sd.normalize();
    up2.crossVectors(sd, tn).normalize();
    const r = rAt(t), col = colFn(t);
    for (let j = 0; j <= RAD; j++) {
      const a = j / RAD * Math.PI * 2, ca = Math.cos(a) * r, sa = Math.sin(a) * r;
      P.push(p.x + sd.x * ca + up2.x * sa, p.y + sd.y * ca + up2.y * sa, p.z + sd.z * ca + up2.z * sa);
      C.push(col.r, col.g, col.b);
    }
    if (i < SEG) for (let j = 0; j < RAD; j++) {
      const q = b + i * (RAD + 1) + j, w = q + RAD + 1; I.push(q, w, q + 1, q + 1, w, w + 1);
    }
  }
}
export function gridGeo(P, C, I) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(I); g.computeVertexNormals();
  return g;
}
// height of the DRAWN ground-mesh surface: the 110/150 grid interpolates
// linearly inside each cell, so on slopes the drawn sand sits a few cm off
// height(). Cell split follows PlaneGeometry: diagonal from (x0,z1) to (x1,z0).
const GC = 110 / 150; // ground.js createGround: SIZE 110, SEG 150
function sandTop(x, z) {
  const fx = (x + 55) / GC, fz = (z + 55) / GC;
  const i = Math.floor(fx), j = Math.floor(fz);
  const u = fx - i, v = fz - j;
  const x0 = -55 + i * GC, z0 = -55 + j * GC;
  const h00 = height(x0, z0), h01 = height(x0, z0 + GC);
  const h10 = height(x0 + GC, z0), h11 = height(x0 + GC, z0 + GC);
  return u + v <= 1
    ? h00 * (1 - u - v) + h01 * v + h10 * u
    : h01 * (1 - u) + h11 * (u + v - 1) + h10 * (1 - v);
}
// one print: a tall oval pad + three small toes ahead of it (local +z =
// walking direction), flat on the sand; the rim's vertex alpha fades to 0 so
// the edge melts into the sand instead of reading as a pale board
// (round 33: exported — trail.js reuses the exact print for the terrace trail)
export function footGeo() {
  const P = [], C = [], N = [];
  const part = (cx, cz, rx, rz) => {
    const S = 16, b = P.length / 3;
    P.push(cx, 0, cz); C.push(1, 1, 1, 1); N.push(0, 1, 0);
    for (const [f, a] of [[0.62, 0.9], [1.0, 0.0]]) // inner ring, faded rim
      for (let j = 0; j <= S; j++) {
        const g = j / S * Math.PI * 2;
        P.push(cx + Math.cos(g) * rx * f, 0, cz + Math.sin(g) * rz * f);
        C.push(1, 1, 1, a); N.push(0, 1, 0);
      }
    const r1 = b + 1, r2 = b + 1 + S + 1;
    for (let j = 0; j < S; j++) { // centre fan, then the fade strip
      I.push(b, r1 + j + 1, r1 + j);            // centre -> inner ring
      I.push(r1 + j, r2 + j + 1, r2 + j);       // inner -> outer ring
      I.push(r1 + j, r1 + j + 1, r2 + j + 1);
    }
  };
  const I = [];
  part(0, -0.05, 0.07, 0.1);           // pad: one tall oval
  part(-0.055, 0.1, 0.028, 0.03);     // three small toes ahead
  part(0, 0.115, 0.028, 0.03);
  part(0.055, 0.1, 0.028, 0.03);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setIndex(I);
  return g;
}
// 1) footprints: from the otter's feet down the sand towards the sea, alternating L/R
function footprints(scene) {
  const CTRL = [[-8.55, 14.85], [-9.3, 15.7], [-10.2, 16.6], [-11.6, 18.4], [-13.0, 20.6], [-14.2, 23.2], [-15.0, 25.6]];
  const seg = []; let total = 0;
  for (let i = 0; i < CTRL.length - 1; i++) {
    const L = Math.hypot(CTRL[i + 1][0] - CTRL[i][0], CTRL[i + 1][1] - CTRL[i][1]); seg.push(L); total += L;
  }
  const pts = []; // candidates; drop any hitting text/otter on the title screen
  for (let k = 0; k < 26 && pts.length < 18; k++) {
    let s = (k + 0.5) / 26 * total, i = 0;
    while (s > seg[i]) { s -= seg[i]; i++; }
    const [ax, az] = CTRL[i]; let dx = CTRL[i + 1][0] - ax, dz = CTRL[i + 1][1] - az;
    const L = Math.hypot(dx, dz); dx /= L; dz /= L;
    const side = (k % 2 ? 1 : -1) * (0.08 + rnd() * 0.05);
    const x = ax + dx * s - dz * side, z = az + dz * s + dx * side;
    if (height(x, z) < 0.06 || onScreen(x, z) || Math.hypot(x - OTTER.x, z - OTTER.z) < 0.5) continue;
    pts.push([x, z, dx, dz]);
  }
  const mesh = new THREE.InstancedMesh(footGeo(), new THREE.MeshStandardMaterial({
    vertexColors: true, transparent: true, depthWrite: false,
    roughness: 1, side: THREE.DoubleSide }), pts.length);
  mesh.name = 'beach-foot'; mesh.receiveShadow = true;
  const dummy = new THREE.Object3D(), M = new THREE.Matrix4(), col = new THREE.Color(), gtc = new THREE.Color();
  pts.forEach(([x, z, dx, dz], k) => {
    const h = height(x, z), e = 0.2;
    const n = new THREE.Vector3(-(height(x + e, z) - height(x - e, z)) / (2 * e), 1,
      -(height(x, z + e) - height(x, z - e)) / (2 * e)).normalize(); // hugs the slope
    const hd = new THREE.Vector3(dx, 0, dz), zA = hd.addScaledVector(n, -hd.dot(n)).normalize();
    M.makeBasis(new THREE.Vector3().crossVectors(n, zA), n, zA);
    dummy.quaternion.setFromRotationMatrix(M);
    // a foot-shaped print ON the drawn triangles (+0.01): pad ~0.14 wide,
    // whole print ~0.3 long, clearly darker than the sand; rim alpha-faded.
    // (one rnd() per print, as in round 8 — the downstream seed stays put)
    const j = 0.94 + rnd() * 0.12;
    dummy.position.set(x, sandTop(x, z) + 0.01, z);
    dummy.scale.set(j, 1, j); dummy.updateMatrix();
    mesh.setMatrixAt(k, dummy.matrix);
    groundTint(x, z, gtc); mesh.setColorAt(k, col.copy(gtc).multiplyScalar(0.55));
  });
  scene.add(mesh);
}
// 2) driftwood: weathered branches at the waterline, merged into ONE mesh
function driftwood(scene) {
  const spots = [];
  for (let t = 0; t < 4000 && spots.length < 3; t++) {
    const a = (95 + rnd() * 60) * Math.PI / 180, r = 27 + rnd() * 5;
    const x = Math.cos(a) * r, z = Math.sin(a) * r, h = height(x, z);
    if (h < 0.04 || h > 0.15) continue; // wave-washed edge
    if (spots.some(s => Math.hypot(s[0] - x, s[1] - z) < 6)) continue;
    spots.push([x, z]);
  }
  const P = [], C = [], I = [], woodA = new THREE.Color(0xb3a189), woodB = new THREE.Color(0x8a7a64);
  spots.forEach(([x, z], k) => {
    const len = 1.2 + rnd() * 0.7, yaw = rnd() * Math.PI * 2;
    const cy = Math.cos(yaw), sy = Math.sin(yaw), pts = [];
    for (let i = 0; i <= 4; i++) { // follows the sand: ends sink, middle arches
      const t = i / 4, u = (t - 0.5) * len, lat = Math.sin(t * Math.PI * (1.3 + k * 0.4) + k * 2) * 0.14;
      const px = x + u * cy + lat * sy, pz = z - u * sy + lat * cy;
      pts.push(new THREE.Vector3(px, height(px, pz) - 0.03 + 0.09 * Math.sin(Math.PI * t), pz));
    }
    const r0 = 0.07 + rnd() * 0.03, curve = new THREE.CatmullRomCurve3(pts);
    const grain = t => woodA.clone().lerp(woodB, 0.3 + 0.3 * Math.sin(t * 9 + k * 3)).multiplyScalar(0.9 + 0.16 * Math.sin(t * 31 + k * 2));
    sweep(P, C, I, curve, t => r0 * (0.3 + 0.7 * Math.pow(Math.sin(Math.PI * t), 0.6)), 16, 7, grain);
    const bp = curve.getPoint(0.3 + rnd() * 0.35); // one short side branch
    const dir = new THREE.Vector3(rnd() - 0.5, 0.3, rnd() - 0.5).normalize();
    sweep(P, C, I, new THREE.CatmullRomCurve3([bp, bp.clone().addScaledVector(dir, 0.13), bp.clone().addScaledVector(dir, 0.26)]),
      t => r0 * 0.5 * (1 - 0.75 * t), 6, 6, grain);
  });
  const mesh = new THREE.Mesh(gridGeo(P, C, I), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  mesh.name = 'beach-drift'; mesh.castShadow = true; scene.add(mesh);
}
// 3) shells & starfish: 7 little clusters of scallops, spirals, pebbles, starfish
function shellsAndStars(scene) {
  const centers = [];
  for (let n = 0; n < 7; n++) for (let t = 0; t < 500; t++) {
    let x, z;
    if (rnd() < 0.55) { x = -12 + rnd() * 10; z = 14.6 + rnd() * 3.4; } // title beach
    else { const a = (95 + rnd() * 60) * Math.PI / 180, r = 27 + rnd() * 4.5; x = Math.cos(a) * r; z = Math.sin(a) * r; }
    if (!free(x, z, 0.04, 0.9) || centers.some(c => Math.hypot(c[0] - x, c[1] - z) < 2.2)) continue;
    centers.push([x, z]); break;
  }
  // scallop: cupped fan, radiating ribs baked into vertex colours
  const scallop = (() => {
    const P = [], C = [], I = [], NR = 5, NA = 12;
    for (let i = 0; i <= NR; i++) for (let j = 0; j <= NA; j++) {
      const a = (j / NA - 0.5) * 2.3, r = i / NR, rr = r * (1 + 0.06 * Math.cos(a * 8));
      P.push(Math.sin(a) * rr, 0.3 * r * r, Math.cos(a) * rr);
      const sh = (0.86 + 0.14 * Math.cos(a * 8)) * (0.78 + 0.22 * r); C.push(sh, sh, sh * 0.98);
    }
    for (let i = 0; i < NR; i++) for (let j = 0; j < NA; j++) {
      const a = i * (NA + 1) + j, b = a + NA + 1; I.push(a, b, a + 1, a + 1, b, b + 1);
    }
    return gridGeo(P, C, I);
  })();
  // shell: a slender cone lying on its side — fat open mouth at the back,
  // tapering to a sharp point; white with thin pale-pink stripes, no brown
  const spiral = (() => {
    const pts = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      pts.push(new THREE.Vector3(-0.5 + t, 0.12, 0.1 * t * t)); // horizontal axis, slight curve
    }
    const P = [], C = [], I = [], cW = new THREE.Color(0xf7f2e8), cP = new THREE.Color(0xf0c4b4);
    sweep(P, C, I, new THREE.CatmullRomCurve3(pts),
      t => 0.006 + 0.16 * Math.pow(1 - t, 1.35), 26, 8,
      t => cW.clone().lerp(cP, Math.pow(0.5 + 0.5 * Math.sin(t * 34 + 0.9), 5))); // thin pink stripes
    return gridGeo(P, C, I);
  })();
  const star = (() => { // five-armed starfish, lying flat
    const s = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2 - Math.PI / 2, r = i % 2 === 0 ? 0.14 : 0.055;
      i === 0 ? s.moveTo(Math.cos(a) * r, Math.sin(a) * r) : s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: false }); g.rotateX(-Math.PI / 2); return g;
  })();
  const PAL = [0xf2ecdc, 0xecc9b4, 0xe9d9ae]; // white / pale peach / pale yellow
  const items = { scallop: [], spiral: [], pebble: [], star: [] };
  centers.forEach(([cx, cz]) => {
    const n = 3 + Math.floor(rnd() * 2); // 3..4 pieces per cluster
    const placed = []; // {x, z, r} — pieces keep their distance inside the cluster
    for (let k = 0; k < n * 5 && placed.length < n; k++) {
      // kind mix: every cluster opens with a scallop; a starfish shows up in
      // most clusters (k=2: 50%, later pieces: 18%) so none goes without one
      const kind = k === 0 ? 'scallop' : k === 1 ? (rnd() < 0.5 ? 'spiral' : 'pebble')
        : k === 2 ? (rnd() < 0.5 ? 'star' : 'pebble')
        : rnd() < 0.18 ? 'star' : 'pebble';
      // visible radii: scallop & spiral 0.15..0.2, starfish 0.18, pebble 0.05..0.11
      const r = kind === 'star' ? 0.18
        : kind === 'pebble' ? 0.05 + rnd() * 0.06
        : 0.15 + rnd() * 0.05;
      let x, z, ok = false;
      for (let t = 0; t < 30 && !ok; t++) {
        const a = rnd() * Math.PI * 2, rr = 0.12 + rnd() * 0.38;
        x = cx + Math.cos(a) * rr; z = cz + Math.sin(a) * rr;
        ok = placed.every(p => Math.hypot(p.x - x, p.z - z) > r + p.r + 0.05);
      }
      if (!ok || !free(x, z, 0.04, 0.95)) continue;
      placed.push({ x, z, r });
      // per-kind scale: geometry extents differ (spiral ~0.5 wide, star 0.14 wide)
      const sc = kind === 'spiral' ? [2 * r, 2 * r, 2 * r]
        : kind === 'star' ? [r / 0.14, r / 0.14, r / 0.14]
        : kind === 'pebble' ? [r, 0.7 * r, 0.85 * r]
        : [r, r, r];
      const ciRoll = Math.floor(rnd() * 3); // drawn for every piece: the seed stream stays put
      items[kind].push({ x, z, sc, sink: kind === 'pebble' ? 0.25 * r : kind === 'star' ? 0.006 : 0.015,
        ci: kind === 'spiral' ? 0 : ciRoll, // shells keep the clean white base
        ry: rnd() * Math.PI * 2 });
    }
  });
  const dummy = new THREE.Object3D(), col = new THREE.Color();
  const feed = (kind, geo, opts) => {
    const list = items[kind]; if (!list.length) return;
    const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial(opts), list.length);
    m.name = 'beach-' + kind;
    list.forEach((it, i) => {
      dummy.position.set(it.x, height(it.x, it.z) - it.sink, it.z);
      dummy.rotation.set((rnd() - 0.5) * 0.2, it.ry, (rnd() - 0.5) * 0.2);
      dummy.scale.set(it.sc[0], it.sc[1], it.sc[2]); dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      col.setHex(PAL[it.ci]).offsetHSL(0, (rnd() - 0.5) * 0.05, (rnd() - 0.5) * 0.06); m.setColorAt(i, col);
    });
    scene.add(m);
  };
  feed('scallop', scallop, { vertexColors: true, roughness: 0.55, side: THREE.DoubleSide });
  feed('spiral', spiral, { vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }); // open mouth
  feed('pebble', new THREE.SphereGeometry(1, 10, 8), { roughness: 0.9 }); // round, no corners
  feed('star', star, { roughness: 0.7 });
}
// 4) beach grass: thin sparse tufts right at the sand/grass edge
function beachGrass(scene) {
  const spots = [];
  for (let t = 0; t < 30000 && spots.length < 32; t++) {
    const a = (60 + rnd() * 120) * Math.PI / 180, r = 10 + rnd() * 18;
    const x = Math.cos(a) * r, z = Math.sin(a) * r, h = height(x, z);
    if (h < 0.45 || h > 1.0 || slopeAt(x, z) > 0.7) continue;
    if (pathDist(x, z) < 0.9 || Math.hypot(x - OTTER.x, z - OTTER.z) < 1.3 || onScreen(x, z)) continue;
    let edge = false; // must touch real grass: higher ground next door
    for (let d = 0; d < 6; d++) { const b = d / 6 * Math.PI * 2;
      if (height(x + Math.cos(b) * 1.4, z + Math.sin(b) * 1.4) > 1.02) { edge = true; break; } }
    if (!edge) continue;
    spots.push({ x, z, h, vi: rnd() < 0.5 ? 0 : 1 });
  }
  // one tuft = 3..4 thin blades (island grass has 9..16 wide ones)
  const tuft = (nB, hMax) => {
    const P = [], C = [], H = [], I = [], root = new THREE.Color(0x77935a), tip = new THREE.Color(0xc6d69b);
    for (let k = 0; k < nB; k++) {
      const ang = k / nB * Math.PI * 2 + rnd() * 0.8, len = hMax * (0.7 + rnd() * 0.35), lean = rnd();
      const ca = Math.cos(ang), sa = Math.sin(ang), b0 = P.length / 3, S = 4, ds = len / (S - 1);
      let x = 0, y = 0;
      for (let i = 0; i < S; i++) {
        const t = i / (S - 1);
        if (i > 0) { const th = 0.15 + lean * 0.1 + (1.2 + lean * 0.5) * Math.pow((i - 0.5) / (S - 1), 0.85);
          y += Math.cos(th) * ds; x += Math.sin(th) * ds; }
        const w = (0.018 * (1 - t) + 0.003) * 0.5;
        const c = root.clone().lerp(tip, t).offsetHSL((rnd() - 0.5) * 0.03, 0, (rnd() - 0.5) * 0.05);
        for (const s of [-1, 1]) { P.push(x * ca + s * w * sa, y, -x * sa + s * w * ca); C.push(c.r, c.g, c.b); H.push(t); }
        if (i < S - 1) { const a = b0 + 2 * i; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      }
    }
    const g = gridGeo(P, C, I); g.setAttribute('aH', new THREE.Float32BufferAttribute(H, 1)); return g;
  };
  const dummy = new THREE.Object3D(), tint = new THREE.Color(), gtc = new THREE.Color();
  [tuft(4, 0.42), tuft(3, 0.34)].forEach((geo, vi) => {
    const list = spots.filter(s => s.vi === vi); if (!list.length) return;
    const inst = new THREE.InstancedMesh(geo, makeWindMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }, 0.05), list.length);
    inst.name = 'beach-grass'; inst.frustumCulled = false;
    const phase = new Float32Array(list.length), base = new Float32Array(list.length * 3);
    list.forEach((s, i) => {
      dummy.position.set(s.x, s.h - 0.04, s.z); // roots buried: no float on slopes
      dummy.rotation.set((rnd() - 0.5) * 0.25, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.25);
      dummy.scale.setScalar(0.85 + rnd() * 0.3); dummy.updateMatrix(); inst.setMatrixAt(i, dummy.matrix);
      tint.setRGB(0.9 + rnd() * 0.2, 0.9 + rnd() * 0.2, 0.85 + rnd() * 0.2); inst.setColorAt(i, tint);
      groundTint(s.x, s.z, gtc).multiplyScalar(0.85);
      base[i * 3] = gtc.r; base[i * 3 + 1] = gtc.g; base[i * 3 + 2] = gtc.b; phase[i] = rnd() * Math.PI * 2;
    });
    geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
    geo.setAttribute('aBase', new THREE.InstancedBufferAttribute(base, 3)); scene.add(inst);
  });
}
export function createBeach(scene) { footprints(scene); driftwood(scene); shellsAndStars(scene); beachGrass(scene); }