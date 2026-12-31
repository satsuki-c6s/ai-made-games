import * as THREE from 'three';
import { height, pathDist, slopeAt } from './ground.js';
import { makeWindMaterial } from './wind.js';
import { groundTint } from './grass.js';
import { onFordPath } from './ford.js'; // round 43: hide flowers on the ford + trail extensions

let seed = 4242;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

const STEM_LEN = 0.5, BEND = 0.35;
const COLORS = [0xffffff, 0xffa7c4, 0xffd94a, 0xc9aef0]; // white / pink / yellow / light purple

// append a (pre-transformed) geometry into shared arrays
function appendGeo(P, C, H, I, g, col, ah) {
  const pos = g.attributes.position, idx = g.index;
  const off = P.length / 3;
  for (let i = 0; i < pos.count; i++) {
    P.push(pos.getX(i), pos.getY(i), pos.getZ(i));
    C.push(col.r, col.g, col.b); H.push(ah);
  }
  if (idx) for (let i = 0; i < idx.count; i++) I.push(idx.getX(i) + off);
  else for (let i = 0; i < pos.count; i++) I.push(i + off);
}
function finish(P, C, H, I) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setAttribute('aH', new THREE.Float32BufferAttribute(H, 1));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}

// thin slightly-bent stem with two small leaves; returns { geo, topX, topY }
// (stem/head/center exported so place-forest.js reuses the island flowers)
export function stemGeometry() {
  const P = [], C = [], H = [], I = [];
  const g1 = new THREE.Color(0x3f8a38), g2 = new THREE.Color(0x6fbf4a);
  const S = 5, ds = STEM_LEN / (S - 1);
  const rows = [];
  let x = 0, y = 0;
  for (let i = 0; i < S; i++) {
    const t = i / (S - 1);
    if (i > 0) { const th = BEND * t; y += Math.cos(th) * ds; x += Math.sin(th) * ds; }
    rows.push([x, y]);
    const w = (0.026 * (1 - t) + 0.011) * 0.5; // firm enough to read at distance
    const c = g1.clone().lerp(g2, t);
    P.push(x, y, -w, x, y, w); C.push(c.r, c.g, c.b, c.r, c.g, c.b); H.push(t, t);
    // link row i-1 -> row i once row i exists (i > 0). The old `i < S - 1`
    // also fired at i=0 with a = -2 (points that do not exist) and skipped
    // the last link, so the top of the stem was never drawn.
    if (i > 0) { const a = P.length / 3 - 4; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  for (const [ri, side] of [[1, 1], [3, -1]]) { // two leaves on the stem
    const t = ri / (S - 1), [lx, ly] = rows[ri];
    const lf = new THREE.CircleGeometry(0.03, 6);
    lf.rotateX(-Math.PI / 2); lf.scale(1.9, 1, 1);
    lf.rotateZ(side * -0.35); // tip angled slightly down
    lf.rotateY(side * 0.9);
    lf.translate(lx + side * 0.055, ly, 0);
    appendGeo(P, C, H, I, lf, g2, t);
  }
  return { geo: finish(P, C, H, I), topX: rows[S - 1][0], topY: rows[S - 1][1] };
}

// open flower head: 5 or 6 rounded thin petals radiating from the origin
export function headGeometry(nPetals) {
  const P = [], C = [], H = [], I = [];
  const white = new THREE.Color(0xffffff);
  for (let k = 0; k < nPetals; k++) {
    const g = new THREE.CircleGeometry(0.042, 7);
    g.rotateX(-Math.PI / 2); g.scale(1.7, 1, 1); g.translate(0.062, 0, 0);
    g.rotateZ(0.35); // petal tips lift open
    g.rotateY((k / nPetals) * Math.PI * 2);
    appendGeo(P, C, H, I, g, white, 1);
  }
  return finish(P, C, H, I);
}
export function centerGeometry() {
  const g = new THREE.SphereGeometry(0.028, 7, 5);
  g.scale(1, 0.65, 1); g.translate(0, 0.012, 0);
  return { geo: g, col: new THREE.Color(0xf2c024) };
}

const HERO = { x: -9, z: 8 }; // old view(10) aim — bare beach, grows no flowers

export function createFlowers(scene) {
  // 1) clusters of 3..7 same-colour flowers; one guaranteed near the hero spot
  const flowers = []; // { x, y, z, ry, s, ci, variant, phase }
  const clusterAt = (cx, cz, loose) => {
    const h = height(cx, cz);
    if (h < (loose ? 1.0 : 1.15) || h > 6.5) return false;
    if (pathDist(cx, cz) < 0.95 || slopeAt(cx, cz) > (loose ? 0.9 : 0.7)) return false;
    const ci = Math.floor(rnd() * COLORS.length);
    const n = 3 + Math.floor(rnd() * 5); // 3..7
    for (let k = 0; k < n; k++) {
      const a = rnd() * Math.PI * 2, r = k === 0 ? rnd() * 0.12 : 0.15 + rnd() * 0.42;
      const fx = cx + Math.cos(a) * r, fz = cz + Math.sin(a) * r;
      flowers.push({
        x: fx, z: fz, y: height(fx, fz) - 0.03,
        ry: rnd() * Math.PI * 2, s: 0.9 + rnd() * 0.4,
        ci, variant: rnd() < 0.5 ? 0 : 1, phase: rnd() * Math.PI * 2,
      });
    }
    return true;
  };
  let clusters = 1;
  const placed = []; // centres of the clusters that actually took root
  if (clusterAt(HERO.x, HERO.z, true)) placed.push({ x: HERO.x, z: HERO.z });
  for (let tries = 0; tries < 6000 && clusters < 56; tries++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 26;
    const cx = Math.cos(a) * r, cz = Math.sin(a) * r;
    if (clusterAt(cx, cz, false)) { placed.push({ x: cx, z: cz }); clusters++; }
  }

  // 2) grouped instanced meshes: stems, petals (5 & 6 petal variants), centers
  const dummy = new THREE.Object3D();
  const stem = stemGeometry(), heads = [headGeometry(5), headGeometry(6)];
  const center = centerGeometry();
  const mat = (params, amp) => makeWindMaterial(params, amp);
  const stemMat = mat({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }, 0.04);
  const petMats = heads.map(() => mat({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }, 0.04));
  const cenMat = mat({ roughness: 0.7 }, 0.04);

  const lists = [[], []];
  flowers.forEach(f => lists[f.variant].push(f));
  const petMeshes = lists.map((list, vi) => {
    const m = new THREE.InstancedMesh(heads[vi], petMats[vi], Math.max(1, list.length));
    m.name = 'petal' + (vi + 5);
    m.frustumCulled = false;
    return m;
  });
  const stemMesh = new THREE.InstancedMesh(stem.geo, stemMat, flowers.length);
  const cenMesh = new THREE.InstancedMesh(center.geo, cenMat, flowers.length);
  stemMesh.name = 'stem'; cenMesh.name = 'flower-center';
  stemMesh.frustumCulled = cenMesh.frustumCulled = false;

  // Head sits ON the stem tip: petal rosette & center are pre-translated to
  // the stem's own last-row point (topX, topY) and sunk 0.005 into it, so the
  // join can never open — tip-to-centre gap 0.007 < 0.01 (checked in tools).
  // Stem, petals and center share one wind amp (0.04) and
  // one phase per flower, and the head's aH = 1 = the stem tip's aH, so wind
  // displaces tip and head by the exact same amount — they sway as one piece.
  for (const g of heads) g.translate(stem.topX, stem.topY - 0.005, 0);
  center.geo.translate(stem.topX, stem.topY - 0.005, 0);

  const tint = new THREE.Color(), gtc = new THREE.Color();
  const feed = (mesh, list, withColor) => {
    const phase = new Float32Array(list.length), base = new Float32Array(list.length * 3);
    list.forEach((f, i) => {
      dummy.position.set(f.x, f.y, f.z);
      dummy.rotation.set(0, f.ry, 0);
      dummy.scale.setScalar(f.s);
      // round 43: flowers on the ford / its trail extensions get a zero scale —
      // the draws above still run, so no other flower moves
      if (onFordPath(f.x, f.z)) dummy.scale.setScalar(0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      if (withColor) {
        tint.setHex(COLORS[f.ci]).offsetHSL(0, (rnd() - 0.5) * 0.08, (rnd() - 0.5) * 0.1);
        mesh.setColorAt(i, tint);
      }
      groundTint(f.x, f.z, gtc).multiplyScalar(0.8);
      base[i * 3] = gtc.r; base[i * 3 + 1] = gtc.g; base[i * 3 + 2] = gtc.b;
      phase[i] = f.phase; // each flower sways on its own clock
    });
    mesh.count = list.length;
    mesh.geometry.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
    mesh.geometry.setAttribute('aBase', new THREE.InstancedBufferAttribute(base, 3));
    scene.add(mesh);
  };
  feed(stemMesh, flowers, false);
  feed(cenMesh, flowers, false);
  lists.forEach((list, vi) => feed(petMeshes[vi], list, true));

  // view(10) aims at the placed cluster nearest HERO. Recording `placed`
  // adds no rnd() calls, so every other flower keeps its spot.
  let hero = null;
  for (const c of placed)
    if (!hero || Math.hypot(c.x - HERO.x, c.z - HERO.z) < Math.hypot(hero.x - HERO.x, hero.z - HERO.z))
      hero = c;
  hero = hero || HERO;
  // aim at the visual centre of that cluster's actual flowers
  let hx = 0, hz = 0, hn = 0;
  for (const f of flowers)
    if (Math.hypot(f.x - hero.x, f.z - hero.z) < 0.9) { hx += f.x; hz += f.z; hn++; }
  if (hn) hero = { x: hx / hn, z: hz / hn };
  return { heroFlora: { x: hero.x, y: height(hero.x, hero.z), z: hero.z } };
}