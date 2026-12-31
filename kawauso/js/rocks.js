import * as THREE from 'three';
import { height, pathDist, TOWER_POS } from './ground.js';
import { plantTufts } from './grass.js';

// ---- rocks: rounded, heavy, bumpy. 6 land shapes + 3 sea shapes, instanced ----

let seed = 23;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// Waterline info for the sea rocks { x, z, r, ph }. sea.js reads this and
// draws thin foam hugging each rock in its shader (no plates in this file).
export const seaRockData = [];
const clamp01 = t => Math.min(1, Math.max(0, t));
const smooth01 = t => { t = clamp01(t); return t * t * (3 - 2 * t); };

const PAL = [0x8f8a7c, 0x7b8089, 0xa5947a]; // warm gray / blue-gray / sand
const MOSS = new THREE.Color(0x61803c);
const WET = new THREE.Color(0x39424a);

// One rock shape: sphere -> two levels of lumps (big swell + fine bumps),
// slightly flat top, 2..3 side crack grooves, smooth normals, baked color:
// light on top, dark below and in the cracks, patchy moss on gentle up-faces
// (land rocks only — sea rocks stay bare stone, no grass growing on them),
// and (sea rocks only) a dark wet band near the waterline.
export function rockGeo(v, wetBelow) {
  const g = new THREE.SphereGeometry(1, 40, 24); // indexed -> smooth normals
  const p = g.attributes.position;
  const o = v * 3.71 + 1.13;
  const cracks = [];
  const nc = 2 + (v % 2); // 2 or 3 groove lines
  for (let k = 0; k < nc; k++) cracks.push({
    y: -0.2 + rnd() * 0.8, w: 0.05 + rnd() * 0.05,
    m: 2 + Math.floor(rnd() * 3), ph: rnd() * 6.28, a: 0.6 + rnd() * 0.5,
  });
  const crack = new Float32Array(p.count);
  const d = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    d.fromBufferAttribute(p, i).normalize();
    // level 1: big smooth swells, level 2: fine bumps
    const n1 = Math.sin(d.x * 2.1 + o) * Math.sin(d.y * 1.7 + o * 2.1) * Math.sin(d.z * 2.3 + o * 0.7)
             + 0.5 * Math.sin(d.x * 3.4 - o) * Math.sin(d.z * 2.9 + o * 1.3);
    const n2 = Math.sin(d.x * 6.7 + o * 3) * Math.sin(d.y * 7.9 + o) * Math.sin(d.z * 6.1 - o)
             + 0.5 * Math.sin(d.y * 11.3 + o * 2) * Math.sin(d.x * 12.7 - o);
    let f = 1 + n1 * 0.14 + n2 * 0.05;
    // horizontal crack grooves: pulled in, and darkened in the color pass
    let ca = 0;
    const th = Math.atan2(d.z, d.x);
    for (const c of cracks) {
      const band = Math.exp(-((d.y - c.y) * (d.y - c.y)) / (2 * c.w * c.w));
      ca += c.a * band * (0.55 + 0.45 * Math.sin(th * c.m + c.ph + d.y * 4));
    }
    f -= 0.11 * Math.min(1.4, ca);
    crack[i] = ca;
    let y = d.y * f * 0.88;                   // a little squashed
    if (y > 0.3) y = 0.3 + (y - 0.3) * 0.55; // flat-ish top
    p.setXYZ(i, d.x * f, y, d.z * f);
  }
  g.computeVertexNormals();
  // bake the color
  const base = new THREE.Color(PAL[v % 3]);
  const nrm = g.attributes.normal;
  const cols = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    c.copy(base).multiplyScalar(0.72 + 0.38 * smooth01((y + 1) / 2)); // light top / dark bottom
    c.multiplyScalar(1 - Math.min(0.45, crack[i] * 0.55));            // dark cracks
    const ny = nrm.getY(i);
    if (wetBelow === undefined && ny > 0.4 && y > 0) { // moss: patchy, on gentle
      // up-facing tops of LAND rocks only; sea rocks get no green at all
      const patch = Math.sin(x * 4.9 + o * 2) * Math.sin(z * 4.1 + o)
                  + 0.6 * Math.sin(x * 9.3 - o) * Math.sin(z * 8.7 + o);
      const m = smooth01((ny - 0.4) / 0.35) * smooth01(patch * 0.8 + 0.35);
      c.lerp(MOSS, Math.min(0.8, m * 0.85));
    }
    if (wetBelow !== undefined && y < wetBelow) // sea rocks: wet, dark band below
      c.lerp(WET, smooth01((wetBelow - y) / 0.5) * 0.8);
    cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return g;
}

export function createRocks(scene) {
  const dummy = new THREE.Object3D();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });

  // 5 clusters; the first is the title-screen hero (left of the otter, not
  // covering the otter or the tower). Others are searched for on dry land.
  const clusters = [{ x: -11.5, z: 8.5, hero: true }];
  let guard = 0;
  while (clusters.length < 5 && guard++ < 500) {
    const a = rnd() * Math.PI * 2, r = 9 + rnd() * 17;
    const x = Math.cos(a) * r, z = Math.sin(a) * r, h = height(x, z);
    if (h < 1.1 || h > 7 || pathDist(x, z) < 2.2) continue;
    if (Math.hypot(x + 8, z - 14) < 4.5) continue; // keep clear of the otter
    if (clusters.some(c => Math.hypot(c.x - x, c.z - z) < 9)) continue;
    clusters.push({ x, z });
  }

  const spots = []; // { v, x, y, z, rx, ry, rz, sx, sy, sz }
  const put = (v, x, z, s, sink, tx = 0, tz = 0) => {
    spots.push({
      v, x, z, y: height(x, z) - s * sink,
      rx: (rnd() - 0.5) * 0.25 + tx, ry: rnd() * Math.PI * 2,
      rz: (rnd() - 0.5) * 0.25 + tz,
      sx: s * (0.85 + rnd() * 0.3), sy: s * (0.8 + rnd() * 0.35),
      sz: s * (0.85 + rnd() * 0.3),
    });
  };

  const tufts = []; // cluster bases for grass
  for (const cl of clusters) {
    const s0 = 1.5 + rnd() * 0.7; // the big rock
    put(Math.floor(rnd() * 6), cl.x, cl.z, s0, 0.34);
    tufts.push({ x: cl.x, z: cl.z, r: s0 });
    const nm = 2 + Math.floor(rnd() * 2); // 2..3 medium, leaning on the big one
    for (let k = 0; k < nm; k++) {
      const a = rnd() * Math.PI * 2, dist = s0 * (0.95 + rnd() * 0.55);
      put(Math.floor(rnd() * 6), cl.x + Math.cos(a) * dist, cl.z + Math.sin(a) * dist,
        s0 * (0.4 + rnd() * 0.3), 0.32, -Math.sin(a) * 0.3, Math.cos(a) * 0.3);
    }
    const ns = 4 + Math.floor(rnd() * 3); // 4..6 small
    for (let k = 0; k < ns; k++) {
      const a = rnd() * Math.PI * 2, dist = s0 * (0.8 + rnd() * 1.2);
      put(Math.floor(rnd() * 6), cl.x + Math.cos(a) * dist, cl.z + Math.sin(a) * dist,
        s0 * (0.16 + rnd() * 0.18), 0.35);
    }
    const np = 8 + Math.floor(rnd() * 8); // 8..15 pebbles at the feet
    for (let k = 0; k < np; k++) {
      const a = rnd() * Math.PI * 2, dist = s0 * (1.2 + rnd() * 1.6);
      put(Math.floor(rnd() * 6), cl.x + Math.cos(a) * dist, cl.z + Math.sin(a) * dist,
        0.07 + rnd() * 0.15, 0.45);
    }
  }
  // a few lone rocks elsewhere on the island
  let lone = 0; guard = 0;
  while (lone < 8 && guard++ < 300) {
    const a = rnd() * Math.PI * 2, r = 8 + rnd() * 22;
    const x = Math.cos(a) * r, z = Math.sin(a) * r, h = height(x, z);
    if (h < 0.6 || h > 7.5 || pathDist(x, z) < 1.6) continue; // keep the trail clear
    put(Math.floor(rnd() * 6), x, z, 0.3 + rnd() * 0.6, 0.32);
    lone++;
  }

  // tower stretch: a big rock used to overhang the trail before the tower.
  // Push any big rock there outward until its edge keeps 0.4 of clearance
  // from the trail's outer edge (the trail colouring reaches ~1.4 from the
  // path centre). Positions only — no rnd() calls, so nothing downstream moves.
  const TRAIL_EDGE = 1.4, EDGE_GAP = 0.4;
  for (const s of spots) {
    const ext = Math.max(s.sx, s.sz) * 1.25; // lumpiest reach of rockGeo
    if (ext < 1.0) continue; // only the big rocks
    if (Math.hypot(s.x - TOWER_POS.x, s.z - TOWER_POS.z) > 16) continue;
    const ox = s.x, oz = s.z;
    for (let it = 0; it < 10; it++) {
      const e = 0.05;
      const gx = pathDist(s.x + e, s.z) - pathDist(s.x - e, s.z);
      const gz = pathDist(s.x, s.z + e) - pathDist(s.x, s.z - e);
      const gl = Math.hypot(gx, gz);
      const need = TRAIL_EDGE + EDGE_GAP + 0.02 + ext - pathDist(s.x, s.z);
      if (need <= 0 || gl < 1e-6) break;
      s.x += (gx / gl) * need; s.z += (gz / gl) * need;
    }
    s.y += height(s.x, s.z) - height(ox, oz); // keep the same sink
  }

  // batch-draw: one InstancedMesh per land shape
  for (let v = 0; v < 6; v++) {
    const list = spots.filter(s => s.v === v);
    const im = new THREE.InstancedMesh(rockGeo(v), mat, Math.max(1, list.length));
    im.castShadow = im.receiveShadow = true;
    list.forEach((s, i) => {
      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.set(s.rx, s.ry, s.rz);
      dummy.scale.set(s.sx, s.sy, s.sz);
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
      const t = 0.92 + rnd() * 0.16; // subtle per-rock brightness jitter
      im.setColorAt(i, new THREE.Color(t, t, t * (0.98 + rnd() * 0.04)));
    });
    im.count = list.length;
    scene.add(im);
  }

  // sea rocks: 3 heads in the shallow water; foam is drawn by the sea shader
  const seaSpots = []; guard = 0;
  while (seaSpots.length < 3 && guard++ < 800) {
    const a = rnd() * Math.PI * 2, r = 8 + rnd() * 22;
    const x = Math.cos(a) * r, z = Math.sin(a) * r, h = height(x, z);
    if (h < -0.85 || h > 0.15) continue;
    if (seaSpots.some(s => Math.hypot(s.x - x, s.z - z) < 6)) continue;
    seaSpots.push({ x, z });
  }
  const heroSea = new THREE.Vector3(0, 0, 0);
  seaSpots.forEach((sp, i) => {
    const s = 0.9 + rnd() * 0.7, sy = s * 0.9;
    const y = -sy * 0.25; // waterline sits just above the middle -> head + wet base
    dummy.position.set(sp.x, y, sp.z);
    dummy.rotation.set(0, rnd() * 6.28, 0);
    dummy.scale.set(s, sy, s);
    dummy.updateMatrix();
    const im = new THREE.InstancedMesh(rockGeo(6 + (i % 3), 0.28), mat, 1);
    im.castShadow = im.receiveShadow = true;
    im.setMatrixAt(0, dummy.matrix);
    scene.add(im);
    // the old foam ring drew 46 rnd() jitters here; keep consuming the same
    // amount so the grass planted below lands exactly as before
    for (let k = 0; k < 46; k++) rnd();
    seaRockData.push({ x: sp.x, z: sp.z, r: s * 1.02, ph: 0.13 + i * 0.37 });
    if (i === 0) heroSea.set(sp.x, y + sy * 0.6, sp.z);
  });

  // grass at each land cluster's feet: real tufts from grass.js (the old green
  // cones are gone). Sea rocks deliberately get nothing.
  plantTufts(scene, tufts.map(tf => ({ x: tf.x, z: tf.z, r: tf.r * 1.15, n: 12 })));

  const hc = clusters[0];
  return {
    heroCluster: new THREE.Vector3(hc.x, height(hc.x, hc.z) + 1.1, hc.z),
    heroSea,
  };
}
