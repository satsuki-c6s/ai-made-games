import * as THREE from 'three';
import { height, pathDist, slopeAt } from './ground.js';
import { makeWindMaterial } from './wind.js';
import { onFordPath } from './ford.js'; // round 43: hide tufts on the ford + trail extensions

let seed = 991;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---- ground tones (same palette as createGround) for root blending ----
const C_DRY = new THREE.Color(0xe8d5a8), C_G1 = new THREE.Color(0x86c95e),
  C_G2 = new THREE.Color(0x4f9a45), C_PATH = new THREE.Color(0xd9b273),
  C_ROCK = new THREE.Color(0x8f8a7c);
export function groundTint(x, z, out) {
  out = out || new THREE.Color();
  const h = height(x, z);
  out.copy(C_DRY).lerp(C_G1, ss(0.55, 1.1, h));
  out.lerp(C_G2, ss(2.0, 6.5, h) * 0.8);
  out.lerp(C_ROCK, ss(0.55, 1.05, slopeAt(x, z)) * 0.85);
  out.lerp(C_PATH, (1 - ss(0.4, 1.15, pathDist(x, z))) * 0.65); // same trail, new width
  return out;
}

// ---- one blade: wide at the root, narrow tip, 4 curved segments, tip droops ----
function addBlade(P, C, H, I, o) {
  const S = 5, ds = o.len / (S - 1);
  const a0 = 0.12 + o.lean * 0.1, a1 = 1.5 + o.lean * 0.6; // past horizontal -> droop
  const ca = Math.cos(o.ang), sa = Math.sin(o.ang);
  const base = P.length / 3;
  let x = 0, y = 0;
  for (let i = 0; i < S; i++) {
    const t = i / (S - 1);
    if (i > 0) {
      const th = a0 + (a1 - a0) * Math.pow((i - 0.5) / (S - 1), 0.85);
      y += Math.cos(th) * ds; x += Math.sin(th) * ds;
    }
    const w = (o.wBase * Math.pow(1 - t, 0.75) + 0.004) * 0.5;
    const c = o.colA.clone().lerp(o.colB, t);
    for (const s of [-1, 1]) {
      const z = s * w;
      P.push(x * ca + z * sa, y, -x * sa + z * ca);
      C.push(c.r, c.g, c.b); H.push(t);
    }
    if (i < S - 1) { const a = base + 2 * i; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
}

// ---- one tuft variant: 9..16 thin blades gathered at one root point ----
// exported so place-forest.js can reuse the exact island-grass shape
export function tuftGeometry(nBlades, hMax) {
  const P = [], C = [], H = [], I = [];
  const root = new THREE.Color(0x2f6a2b), tip = new THREE.Color(0xaad44f);
  for (let k = 0; k < nBlades; k++) {
    addBlade(P, C, H, I, {
      ang: (k / nBlades) * Math.PI * 2 + rnd() * 0.7,
      len: hMax * (0.7 + rnd() * 0.35),
      lean: rnd(),
      wBase: 0.034 + rnd() * 0.02,
      colA: root.clone().offsetHSL((rnd() - 0.5) * 0.03, 0, (rnd() - 0.5) * 0.05),
      colB: tip.clone().offsetHSL((rnd() - 0.5) * 0.04, (rnd() - 0.5) * 0.1, (rnd() - 0.5) * 0.08),
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setAttribute('aH', new THREE.Float32BufferAttribute(H, 1));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}

// spots that get extra grass hugging them (tree/bush roots, rock cluster, tower, hero)
const ANCHORS = [
  [-0.5, 2.5], [-3.5, 5.5], [-19, 9], [-13, -12], [9, 9], [21, -20], [-22, -6],
  [4, -22], [12, -1], [6, 17], [13, 7], [1, -7], [-5, -16], [19, -2],
  [-6, 9], [-12, 3], [2, 8], [7, 3], [-2, -4], [11, -8], [-15, 8], [5, 13],
  [-11.5, 8.5], [16, -13], [-9, 8],
];

// shared builder: one InstancedMesh per tuft variant, wind sway + root tint
function buildTufts(scene, spots, specs) {
  const variants = specs.map(([n, h]) => tuftGeometry(n, h));
  // real top of each tuft shape, so instance scales can target knee height 0.25..0.5
  const tops = variants.map(g => {
    const p = g.attributes.position; let m = 0.01;
    for (let i = 0; i < p.count; i++) m = Math.max(m, p.getY(i));
    return m;
  });
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color(), gtc = new THREE.Color();
  variants.forEach((geo, vi) => {
    const list = spots.filter(s => s.vi === vi);
    if (!list.length) return;
    const mat = makeWindMaterial(
      { vertexColors: true, roughness: 1, side: THREE.DoubleSide }, 0.055);
    const inst = new THREE.InstancedMesh(geo, mat, list.length);
    inst.name = 'grass';
    inst.castShadow = false; // grass needs no shadow
    inst.frustumCulled = false;
    const phase = new Float32Array(list.length);
    const base = new Float32Array(list.length * 3);
    list.forEach((s, i) => {
      const ht = 0.27 + rnd() * 0.17;           // tuft height 0.27..0.44, x jitter below
      const sc = ht / tops[vi] * (0.9 + rnd() * 0.2);
      dummy.position.set(s.x, s.h - 0.05, s.z); // root buried a bit: no float on slopes
      dummy.rotation.set((rnd() - 0.5) * 0.3, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.3);
      dummy.scale.set(sc, ht / tops[vi], sc);
      // round 43: tufts on the ford / its trail extensions are hidden with a
      // zero scale — every rnd() draw above still runs, so no other spot moves
      if (onFordPath(s.x, s.z)) dummy.scale.set(0, 0, 0);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      tint.setRGB(0.85 + rnd() * 0.3, 0.85 + rnd() * 0.3, 0.8 + rnd() * 0.25);
      inst.setColorAt(i, tint);
      groundTint(s.x, s.z, gtc).multiplyScalar(0.8);
      base[i * 3] = gtc.r; base[i * 3 + 1] = gtc.g; base[i * 3 + 2] = gtc.b;
      phase[i] = rnd() * Math.PI * 2; // neighbours sway out of step
    });
    geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
    geo.setAttribute('aBase', new THREE.InstancedBufferAttribute(base, 3));
    scene.add(inst);
  });
}

// tuft patches for other modules (rock feet, tree bases). centers: [{x,z,r,n}]
// n tufts scattered around the point; never on the trail, never in the sea.
export function plantTufts(scene, centers) {
  const spots = [];
  for (const c of centers) {
    for (let k = 0; k < c.n; k++) {
      const a = rnd() * Math.PI * 2, r = c.r * (0.5 + rnd() * 0.8);
      const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
      const h = height(x, z);
      if (h < 0.45 || pathDist(x, z) < 0.9) continue;
      spots.push({ x, z, h, vi: Math.floor(rnd() * 3) });
    }
  }
  if (spots.length) buildTufts(scene, spots, [[10, 0.42], [13, 0.5], [15, 0.38]]);
}

export function createGrass(scene) {
  // 1) scattered spots: patchy density, denser near anchors & path edges,
  //    never on the trail itself (narrow exclusion, so grass reaches the rim)
  const spots = [];
  for (let tries = 0; tries < 40000 && spots.length < 1150; tries++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 27;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const h = height(x, z);
    if (h < 1.0 || h > 7.5) continue;
    const pd = pathDist(x, z);
    if (pd < 0.95 || slopeAt(x, z) > 0.85) continue;
    let p = 0.1 + 0.65 * (0.5 + 0.5 * Math.sin(x * 0.33 + 2.1) * Math.sin(z * 0.29 - 1.2));
    if (pd < 2.2) p += 0.4;
    for (const [ax, az] of ANCHORS) {
      const d = Math.hypot(x - ax, z - az);
      if (d < 4) p += 0.55 * (1 - d / 4);
    }
    if (rnd() > Math.min(1, p)) continue;
    spots.push({ x, z, h, vi: Math.floor(rnd() * 4) });
  }

  // 2) grouped instanced tufts (4 variants)
  buildTufts(scene, spots, [[9, 0.44], [12, 0.5], [14, 0.36], [16, 0.46]]);
}