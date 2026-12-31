// place-falls.js - round 16: pond at (66,6) + waterfall on the north rock hill.
// Own seed 9103; nothing existing moves, ground untouched. Water level 2.7;
// border = h=2.7 contour where it exists, capped at 9 where the hollow opens,
// held back from the path; open edges droop down to meet the ground.
import * as THREE from 'three';
import { height, pathDist, GROUND_BOUNDS } from './ground.js';
import { blob } from './trees.js';
import { tuftGeometry } from './grass.js';
import { stemGeometry, headGeometry } from './flowers.js';
import { addSolid } from './solid.js';
import { blockRock, lowTree } from './place-rocks.js';
let seed = 9103;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const rr = (a, b) => a + rnd() * (b - a);
const tri = (g, n) => (g.index ? g.index.count : g.attributes.position.count) / 3 * n;
const CX = 66, CZ = 6, W = 2.7, CAP = 9;
const put = (d, x, y, z, rx, ry, rz, sx, sy, sz) => { d.position.set(x, y, z); d.rotation.set(rx, ry, rz); d.scale.set(sx, sy, sz); d.updateMatrix(); };
const ang2idx = a => Math.round((((a / (Math.PI * 2)) % 1 + 1) % 1) * 96) % 96;

// round-17: the border scan is hoisted to module scope (it draws no randoms,
// so no placement moves) and pondR is exported — place-field.js keeps its low
// trees / bushes / rocks / flowers / grass out of the water and 0.8 of its edge.
const NA = 96, R = [], rcA = [], rpA = [];
for (let i = 0; i < NA; i++) {
  const a = i / NA * Math.PI * 2, dx = Math.sin(a), dz = -Math.cos(a);
  let rc = -1, rp = -1, prev = height(CX, CZ);
  for (let r = 0.25; r <= 13; r += 0.05) {
    const x = CX + dx * r, z = CZ + dz * r, h = height(x, z);
    if (rc < 0 && prev < W && h >= W) rc = r;
    if (rp < 0 && pathDist(x, z) < 2.6) rp = r;
    prev = h;
  }
  rcA.push(rc); rpA.push(rp);
  let v = rc > 0 ? rc : CAP;
  if (rp > 0) v = Math.min(v, rp - 0.8);
  R.push(Math.max(1.2, v));
}
for (let p = 0; p < 2; p++) {
  const S = R.slice();
  for (let i = 0; i < NA; i++) {
    let v = (S[(i + NA - 1) % NA] + 2 * S[i] + S[(i + 1) % NA]) / 4;
    if (rcA[i] > 0 && v > rcA[i]) v = rcA[i];
    if (rpA[i] > 0) v = Math.min(v, rpA[i] - 0.8);
    R[i] = Math.max(1.2, v);
  }
}
export const pondR = (x, z) => {
  const f = ((Math.atan2(x - CX, -(z - CZ)) / (Math.PI * 2)) % 1 + 1) % 1 * NA;
  const i = Math.floor(f) % NA, k = f - Math.floor(f);
  return R[i] * (1 - k) + R[(i + 1) % NA] * k;
};

export function createFalls(scene, heightTex) {
  let tris = 0;
  const dummy = new THREE.Object3D(), tint = new THREE.Color();
  const inst = (geo, mat, n, name, shadow = true) => {
    const m = new THREE.InstancedMesh(geo, mat, n);
    m.name = name; m.castShadow = shadow; m.receiveShadow = true;
    scene.add(m); tris += tri(geo, n); return m;
  };
  // droop: where the ground stays low the water edge falls down to meet it
  const droop = R.map((r, i) => { const a = i / NA * Math.PI * 2; return Math.max(0, W - (height(CX + Math.sin(a) * r, CZ - Math.cos(a) * r) + 0.02)); });
  // water surface: polar grid, flat at 2.7, outer 1.7 m drooped to the ground
  const NJ = 10, verts = [CX, W, CZ], edgeA = [0], idx = [];
  for (let j = 1; j <= NJ; j++) for (let i = 0; i < NA; i++) {
    const a = i / NA * Math.PI * 2, r = R[i] * j / NJ;
    const f = Math.min(1, Math.max(0, (r - (R[i] - 1.7)) / 1.7)), s = f * f * (3 - 2 * f);
    verts.push(CX + Math.sin(a) * r, W - droop[i] * s, CZ - Math.cos(a) * r); edgeA.push(j / NJ);
  }
  for (let i = 0; i < NA; i++) idx.push(0, 1 + i, 1 + (i + 1) % NA);
  for (let j = 0; j < NJ - 1; j++) for (let i = 0; i < NA; i++) {
    const a = 1 + j * NA + i, b = 1 + j * NA + (i + 1) % NA;
    idx.push(a, a + NA, b, b, a + NA, b + NA);
  }
  const waterGeo = new THREE.BufferGeometry();
  waterGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  waterGeo.setAttribute('aEdge', new THREE.Float32BufferAttribute(edgeA, 1));
  waterGeo.setIndex(idx);
  const waterMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: {
      uT: { value: 0 }, uH: { value: heightTex },
      uHRect: { value: new THREE.Vector4(GROUND_BOUNDS.minX, GROUND_BOUNDS.minZ, GROUND_BOUNDS.sizeX, GROUND_BOUNDS.sizeZ) },
      shallowC: { value: new THREE.Color(0x9fd8c4) }, deepC: { value: new THREE.Color(0x4d9a7e) }, rimC: { value: new THREE.Color(0xd8f2e4) },
      uSunDir: { value: new THREE.Vector3(38, 55, 24).normalize() },
    },
    vertexShader: `uniform float uT;
      attribute float aEdge;
      varying vec3 vW;
      varying float vE;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float r = length(wp.xz - vec2(66.0, 6.0));
        wp.y += sin(r * 2.6 - uT * 0.9) * 0.016 + sin(wp.x * 1.7 + wp.z * 1.3 + uT * 0.5) * 0.010 + sin(wp.x * 0.8 - wp.z * 2.1 - uT * 0.4) * 0.008;
        vW = wp.xyz; vE = aEdge;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `uniform float uT;
      uniform sampler2D uH;
      uniform vec4 uHRect;
      uniform vec3 shallowC, deepC, rimC, uSunDir;
      varying vec3 vW;
      varying float vE;
      void main() {
        vec2 uv = (vW.xz - uHRect.xy) / uHRect.zw;
        float g = texture2D(uH, uv).r * (255.0 / 21.0) - (85.0 / 21.0), depth = 2.7 - g;
        vec3 col = mix(shallowC, deepC, smoothstep(0.08, 0.62, depth));
        float r = length(vW.xz - vec2(66.0, 6.0)), inv = 1.0 / max(r, 0.001);
        vec2 grad = vec2(vW.x - 66.0, vW.z - 6.0) * inv * cos(r * 2.6 - uT * 0.9) * 2.6 * 0.016;
        grad += vec2(1.7, 1.3) * cos(vW.x * 1.7 + vW.z * 1.3 + uT * 0.5) * 0.010 + vec2(0.8, -2.1) * cos(vW.x * 0.8 - vW.z * 2.1 - uT * 0.4) * 0.008;
        vec3 n = normalize(vec3(-grad.x * 6.0, 1.0, -grad.y * 6.0));
        col *= 0.92 + 0.30 * max(dot(n, uSunDir), 0.0);
        vec3 Hv = normalize(normalize(cameraPosition - vW) + uSunDir);
        col += vec3(1.0, 0.98, 0.9) * pow(max(dot(n, Hv), 0.0), 90.0) * 0.85;
        float shore = 1.0 - smoothstep(0.02, 0.16, depth);
        col = mix(col, rimC, shore * 0.45 + smoothstep(0.93, 0.995, vE) * 0.4);
        float a = max(mix(0.58, 0.9, smoothstep(0.05, 0.55, depth)), shore * 0.7);
        gl_FragColor = vec4(col, a);
      }`,
  });
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.renderOrder = 2; water.frustumCulled = false; scene.add(water); tris += tri(waterGeo, 1);
  // waterfall: lip on the north face (ground 7.66, 9 from the pond), two offset sheets leaping forward
  const lip = { x: 68.68, z: -2.59 }, land = { x: 66.45, z: 4.57 };
  const fx = land.x - lip.x, fz = land.z - lip.z, fl = Math.hypot(fx, fz);
  const fwd = { x: fx / fl, z: fz / fl }, lat = { x: fz / fl, z: -fx / fl };
  const bez = (p0, p1, p2, t) => { const u = 1 - t; return {
    x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x, y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
    z: u * u * p0.z + 2 * u * t * p1.z + t * t * p2.z }; };
  const ribbonGeo = (P0, P1, P2, w0, w1, ns) => {
    const pos = [], uvs = [], ix = [];
    for (let i = 0; i <= ns; i++) {
      const t = i / ns, p = bez(P0, P1, P2, t), w = (w0 + (w1 - w0) * t) / 2;
      pos.push(p.x - lat.x * w, p.y, p.z - lat.z * w, p.x + lat.x * w, p.y, p.z + lat.z * w); uvs.push(0, t, 1, t);
      if (i < ns) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(ix); return g;
  };
  const fallMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT: { value: 0 } },
    vertexShader: `varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uT;
      varying vec2 vUv;
      void main() {
        float s = sin(vUv.y * 30.0 - uT * 3.4 + sin(vUv.x * 9.0) * 0.9), s2 = sin(vUv.y * 13.0 - uT * 2.1 + 2.0);
        vec3 col = mix(vec3(0.70, 0.90, 0.94), vec3(1.0), 0.5 + 0.5 * s);
        col = mix(col, vec3(0.88, 0.97, 1.0), 0.35 * (0.5 + 0.5 * s2));
        float a = (0.52 + 0.26 * s) * (1.0 - pow(abs(vUv.x * 2.0 - 1.0), 2.5));
        a *= smoothstep(0.0, 0.06, vUv.y) * (1.0 - smoothstep(0.93, 1.0, vUv.y) * 0.55);
        gl_FragColor = vec4(col * 1.18, clamp(a, 0.0, 0.92));
      }`,
  });
  const A = { x: lip.x, y: 7.72, z: lip.z }, B = { x: A.x + fwd.x * 1.15, y: 7.94, z: A.z + fwd.z * 1.15 }, C = { x: land.x, y: 2.66, z: land.z };
  const A2 = { x: lip.x, y: 7.66, z: lip.z - 0.2 }, B2 = { x: A2.x + fwd.x * 1.35, y: 7.71, z: A2.z + fwd.z * 1.35 }, C2 = { x: land.x + 0.15, y: 2.62, z: land.z - 0.17 };
  [[ribbonGeo(A, B, C, 2.8, 3.2, 36), 0], [ribbonGeo(A2, B2, C2, 1.9, 2.3, 36), 1]].forEach(([g, sh]) => {
    const m = new THREE.Mesh(g, fallMat);
    m.renderOrder = 3; m.frustumCulled = false;
    if (sh) m.position.set(lat.x * 0.55, 0, lat.z * 0.55);
    scene.add(m); tris += tri(g, 1);
  });
  // below the falls: foam ring, 40 splashing droplets, 3 thin mist planes
  const foams = [];
  for (const [ri, ro, op] of [[0.25, 1.1, 0.42], [0.5, 1.8, 0.24]]) {
    const g = new THREE.RingGeometry(ri, ro, 26); g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide }));
    m.position.set(land.x, W + 0.02, land.z); m.renderOrder = 3; scene.add(m); tris += tri(g, 1);
    foams.push({ m, op, ph: rnd() * 6.28 });
  }
  const dropGeo = new THREE.SphereGeometry(1, 6, 5);
  const drops = new THREE.InstancedMesh(dropGeo, new THREE.MeshStandardMaterial({ color: 0xeaf7f4, transparent: true, opacity: 0.85, roughness: 0.3 }), 40);
  drops.name = 'falls-drops'; scene.add(drops); tris += tri(dropGeo, 40);
  const dropState = [];
  for (let i = 0; i < 40; i++) {
    dropState.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: -1, s: rr(0.025, 0.07), wait: rnd() * 1.5 });
    put(dummy, 0, -10, 0, 0, 0, 0, 0, 0, 0); drops.setMatrixAt(i, dummy.matrix);
  }
  const mistTex = (() => {
    const n = 32, d = new Uint8Array(n * n * 4);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const ux = (i - n / 2 + 0.5) / (n / 2), uz = (j - n / 2 + 0.5) / (n / 2);
      const f = Math.max(0, 1 - Math.sqrt(ux * ux + uz * uz)), k = (j * n + i) * 4;
      d[k] = d[k + 1] = d[k + 2] = 255; d[k + 3] = Math.round(f * f * 255);
    }
    const t = new THREE.DataTexture(d, n, n); t.needsUpdate = true; return t;
  })();
  const mists = [];
  for (let i = 0; i < 3; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: mistTex, transparent: true, opacity: 0.13, depthWrite: false }));
    sp.position.set(land.x + rr(-0.8, 0.8), W + rr(0.5, 1.2), land.z + rr(-0.6, 0.6));
    sp.scale.setScalar(rr(2.2, 3.2)); sp.renderOrder = 4; scene.add(sp);
    mists.push({ sp, ph: rnd() * 6.28, y0: sp.position.y });
  }
  // 14 wet rocks on both sides and above the falls (place-rocks shapes).
  // round-17: the vertex colours already carry the grey — the old dark material
  // colour darkened them twice. Material is now WHITE; the wet look comes only
  // from the sheen (roughness 0.45), so shaded faces read as bright as the
  // brown hills around them.
  const rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xffffff, roughness: 0.45, metalness: 0.05 });
  const along = (t, side, off) => ({ x: lip.x + (land.x - lip.x) * t + lat.x * side * off, z: lip.z + (land.z - lip.z) * t + lat.z * side * off });
  const rocks = [], rockHt = [];
  for (const t of [0.12, 0.32, 0.52, 0.72, 0.9]) for (const side of [-1, 1]) rocks.push({ ...along(t, side, rr(1.9, 2.8)), ht: rr(1.0, 2.2), v: Math.floor(rnd() * 4) });
  for (let i = 0; i < 4; i++) { const p = along(-rr(0.1, 0.22), i % 2 ? 1 : -1, rr(0.7, 2.0)); rocks.push({ x: p.x + rr(-0.3, 0.3), z: p.z, ht: rr(1.6, 2.6), v: Math.floor(rnd() * 4) }); }
  const placed = [];
  [0, 1, 2, 3].forEach(v => {
    const list = rocks.filter(r => r.v === v);
    if (!list.length) return;
    const m = inst(blockRock(v), rockMat, list.length, 'falls-rock');
    list.forEach((r, i) => {
      const gh = height(r.x, r.z), sy = r.ht + 0.5, sx = sy * rr(0.75, 1.15), sz = sy * rr(0.75, 1.15);
      put(dummy, r.x, gh - 0.45 + sy * 0.5, r.z, rr(-0.08, 0.08), rnd() * 6.28, rr(-0.08, 0.08), sx, sy, sz);
      m.setMatrixAt(i, dummy.matrix); addSolid(r.x, r.z, Math.max(sx, sz) * 0.42); rockHt.push(r.ht);
      placed.push({ x: r.x, z: r.z, s: Math.max(sx, sz) });
    });
  });
  // round-17: 34 angular rocks stepping down the pond-facing sides of the two
  // hills flanking the falls (place-rocks shapes, continuing the alignment of
  // the falls rocks above), each bottom 1/3 buried; 40 grass tufts and 6 low
  // trees fill the gaps. Dedicated seed stream - the main rnd stream is untouched.
  let sv = 5151;
  const rndS = () => ((sv = (sv * 16807) % 2147483647) / 2147483647);
  const rrS = (a, b) => a + rndS() * (b - a);
  const CL = [
    { x: 62.8, z: -3.8, n: 5, dx: -0.39, dz: 0.92 },
    { x: 61.8, z: -6.6, n: 5, dx: -0.39, dz: 0.92 },
    { x: 62.0, z: 0.6, n: 5, dx: -0.39, dz: 0.92 },
    { x: 72.6, z: -2.8, n: 5, dx: -0.15, dz: 0.99 },
    { x: 73.2, z: 0.2, n: 5, dx: -0.15, dz: 0.99 },
    { x: 72.4, z: 3.2, n: 5, dx: -0.15, dz: 0.99 },
    { x: 71.8, z: 5.8, n: 4, dx: -0.15, dz: 0.99 },
  ];
  const hillList = [];
  CL.forEach((c, ci) => {
    const s0 = rrS(2.4, 3.2);
    for (let k = 0; k < c.n; k++) {
      const s = Math.max(1.2, Math.min(3.2, s0 - k * 0.3));
      const t = (k - (c.n - 1) / 2) * 0.62;
      hillList.push({
        x: c.x + c.dx * t - c.dz * rrS(-0.28, 0.28),
        z: c.z + c.dz * t + c.dx * rrS(-0.28, 0.28),
        s, v: (ci + k) % 4,
      });
    }
  });
  [0, 1, 2, 3].forEach(v => {
    const list = hillList.filter(r => r.v === v);
    if (!list.length) return;
    const m = inst(blockRock(v), rockMat, list.length, 'falls-hill-rock');
    list.forEach((r, i) => {
      const gh = height(r.x, r.z);
      // the box is ~0.94 tall before scaling; sink the bottom third into the ground
      put(dummy, r.x, gh + 0.187 * r.s, r.z, rrS(-0.07, 0.07), rndS() * 6.28, rrS(-0.07, 0.07), r.s, r.s, r.s);
      m.setMatrixAt(i, dummy.matrix); addSolid(r.x, r.z, r.s * 0.42);
    });
  });
  // 40 grass tufts + 6 low trees in the gaps between the new rocks
  const allRocks = placed.concat(hillList.map(r => ({ x: r.x, z: r.z, s: r.s })));
  const tuftGeos = [tuftGeometry(9, 0.44), tuftGeometry(12, 0.5)];
  const tuftM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  const tuftList = [];
  for (let i = 0; i < 40; i++) {
    for (let tries = 0; tries < 60; tries++) {
      const c = CL[Math.floor(rndS() * CL.length)];
      const x = c.x + rrS(-2.4, 2.4), z = c.z + rrS(-2.4, 2.4), gh = height(x, z);
      if (gh < 2.9 || pathDist(x, z) < 2.6 || Math.hypot(x - CX, z - CZ) <= pondR(x, z) + 0.8) continue;
      if (!allRocks.every(r => Math.hypot(x - r.x, z - r.z) > r.s * 0.5 + 0.35)) continue;
      if (!tuftList.every(t => Math.hypot(x - t.x, z - t.z) > 0.45)) continue;
      tuftList.push({ x, z, v: i % 2, ry: rndS() * 6.28, s: rrS(0.8, 1.15) });
      break;
    }
  }
  [0, 1].forEach(v => {
    const list = tuftList.filter(t => t.v === v);
    if (!list.length) return;
    const m = inst(tuftGeos[v], tuftM, list.length, 'falls-hill-tuft', false);
    list.forEach((t, i) => {
      put(dummy, t.x, height(t.x, t.z) - 0.03, t.z, 0, t.ry, 0, t.s, t.s, t.s);
      m.setMatrixAt(i, dummy.matrix);
    });
  });
  const treeV = [lowTree(), lowTree()];
  const barkM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  const leafM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true });
  const treeList = [];
  for (let i = 0; i < 6; i++) {
    for (let tries = 0; tries < 80; tries++) {
      const c = CL[Math.floor(rndS() * CL.length)];
      const x = c.x + rrS(-2.6, 2.6), z = c.z + rrS(-2.6, 2.6), gh = height(x, z);
      if (gh < 3.05 || pathDist(x, z) < 2.6 || Math.hypot(x - CX, z - CZ) <= pondR(x, z) + 1.0) continue;
      if (!allRocks.every(r => Math.hypot(x - r.x, z - r.z) > r.s * 0.5 + 0.9)) continue;
      if (!treeList.every(t => Math.hypot(x - t.x, z - t.z) > 2.2)) continue;
      treeList.push({ x, z, v: i % 2, ry: rndS() * 6.28, s: rrS(0.85, 1.1) });
      break;
    }
  }
  [0, 1].forEach(v => {
    const list = treeList.filter(t => t.v === v);
    if (!list.length) return;
    const tm = inst(treeV[v].trunk, barkM, list.length, 'falls-hill-trunk');
    const cm = inst(treeV[v].canopy, leafM, list.length, 'falls-hill-canopy');
    list.forEach((t, i) => {
      put(dummy, t.x, height(t.x, t.z) - 0.05, t.z, 0, t.ry, 0, t.s, t.s, t.s);
      tm.setMatrixAt(i, dummy.matrix); cm.setMatrixAt(i, dummy.matrix);
      addSolid(t.x, t.z, 0.3);
    });
  });
  // lotus: 9 notched round leaves swaying just above the surface, 3 pale-pink flowers
  const padGeo = new THREE.CircleGeometry(1, 20, 0.45, Math.PI * 2 - 0.45); padGeo.rotateX(-Math.PI / 2);
  const pads = [];
  for (let i = 0; i < 9; i++) {
    const ang = (138 + i * 23 + rr(-5, 5)) * Math.PI / 180, r = rr(1.3, Math.max(1.4, R[ang2idx(ang)] - 1.0));
    pads.push({ x: CX + Math.sin(ang) * r, z: CZ - Math.cos(ang) * r, s: rr(0.4, 0.7), ph: rnd() * 6.28, ry: rnd() * 6.28 });
  }
  // round-17: the waves peak at W+0.034 (0.016+0.010+0.008). Every pad now sits
  // at W+0.105, so even at the low of its bob (0.014) and tilt (0.03 rad over a
  // 0.7 pad ~ 0.021) its lowest edge stays >= W+0.064 = highest water + 0.03.
  const padInst = inst(padGeo, new THREE.MeshStandardMaterial({ roughness: 0.75, side: THREE.DoubleSide }), 9, 'falls-pads', false);
  pads.forEach((p, i) => {
    put(dummy, p.x, W + 0.105, p.z, 0, p.ry, 0, p.s, p.s, p.s); padInst.setMatrixAt(i, dummy.matrix);
    padInst.setColorAt(i, tint.setHex(0x5f9c52).lerp(new THREE.Color(0x86b96a), rnd()));
  });
  padInst.instanceColor.needsUpdate = true;
  const stem = stemGeometry(), head = headGeometry(5);
  head.translate(stem.topX, stem.topY - 0.005, 0);
  const flowers = [];
  for (let i = 0; i < 3; i++) {
    const ang = (150 + i * 55 + rr(-8, 8)) * Math.PI / 180, r = R[ang2idx(ang)] + 0.3;
    const x = CX + Math.sin(ang) * r, z = CZ - Math.cos(ang) * r;
    flowers.push({ x, z, y: height(x, z) - 0.02, s: rr(0.5, 0.65), ry: rnd() * 6.28 });
  }
  const stemInst = inst(stem.geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), 3, 'falls-flower-stem', false);
  const headInst = inst(head, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), 3, 'falls-flower-head', false);
  flowers.forEach((f, i) => {
    put(dummy, f.x, f.y, f.z, 0, f.ry, 0, f.s, f.s, f.s);
    stemInst.setMatrixAt(i, dummy.matrix); headInst.setMatrixAt(i, dummy.matrix);
    headInst.setColorAt(i, tint.setHex(0xf2aec2));
  });
  headInst.instanceColor.needsUpdate = true;
  // pond edge: 16 round stones, 8 clumps of tall thin grass
  const stoneGeos = [0, 1, 2, 3].map(i => blob(0.3, i * 7.3 + 2.1, 0.6));
  const stoneBB = stoneGeos.map(g => { g.computeBoundingBox(); return g.boundingBox.max.y - g.boundingBox.min.y; });
  const stones = [], stoneHt = [];
  for (let i = 0; i < 16; i++) {
    const ang = (300 + i * 24) % 360 * Math.PI / 180, r = R[ang2idx(ang)] + rr(-0.15, 0.35);
    stones.push({ x: CX + Math.sin(ang) * r, z: CZ - Math.cos(ang) * r, s: rr(0.55, 1.35), ry: rnd() * 6.28, v: i % 4 });
  }
  const stoneM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
  stoneGeos.forEach((geo, v) => {
    const list = stones.filter(s => s.v === v), m = inst(geo, stoneM, list.length, 'falls-stone');
    list.forEach((s, i) => {
      put(dummy, s.x, height(s.x, s.z) + stoneBB[v] * s.s * 0.3, s.z, 0, s.ry, 0, s.s, s.s * 0.75, s.s);
      m.setMatrixAt(i, dummy.matrix);
      m.setColorAt(i, tint.setHex(0x9a958a).lerp(new THREE.Color(0x6f6a60), rnd()));
      stoneHt.push(stoneBB[v] * s.s * 0.75);
    });
  });
  const reedGeos = [tuftGeometry(6, 1.05), tuftGeometry(7, 0.85)], tufts = [], reedHt = [];
  for (let i = 0; i < 8; i++) {
    const ang = (35 + i * 45 + rr(-10, 10)) * Math.PI / 180, r = R[ang2idx(ang)] + rr(0.15, 0.5);
    tufts.push({ x: CX + Math.sin(ang) * r, z: CZ - Math.cos(ang) * r, v: i % 2, s: rr(0.9, 1.15), ry: rnd() * 6.28 });
  }
  const reedM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  reedGeos.forEach((geo, v) => {
    const list = tufts.filter(t => t.v === v), m = inst(geo, reedM, list.length, 'falls-reed', false);
    list.forEach((t, i) => {
      put(dummy, t.x, height(t.x, t.z) - 0.04, t.z, 0, t.ry, 0, t.s, t.s, t.s);
      m.setMatrixAt(i, dummy.matrix); reedHt.push((v ? 0.85 : 1.05) * t.s);
    });
  });
  // otter cannot enter where depth > 0.35 (h < 2.35) inside the pond
  let noEntry = 0;
  for (let i = 0; i < 30; i++) {
    const ang = i / 30 * Math.PI * 2, dx = Math.sin(ang), dz = -Math.cos(ang);
    const rMax = Math.min(R[ang2idx(ang)] - 0.2, 12);
    let sealed = false;
    for (let r = 0.5; r <= rMax && !sealed; r += 0.55) {
      const x = CX + dx * r, z = CZ + dz * r;
      if (height(x, z) < 2.35) { addSolid(x, z, 1.1, true); noEntry++; }   // otter-only: boxes sink
      else if (r > 1.6) { addSolid(x, z, 1.1, true); noEntry++; sealed = true; } // seal the deep edge
    }
  }
  // small rings where the otter walks through the shallows
  const ringGeo = new THREE.RingGeometry(0.5, 0.64, 20); ringGeo.rotateX(-Math.PI / 2);
  const rings = [];
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xf2fbf6, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    m.visible = false; m.renderOrder = 3; scene.add(m); rings.push({ m, life: 0 });
  }
  let rippleClock = 0;
  tris += tri(ringGeo, 6);
  const rng = l => ({ min: +Math.min(...l).toFixed(2), max: +Math.max(...l).toFixed(2), n: l.length });
  const stats = {
    water: { level: W, minR: +Math.min(...R).toFixed(2), maxR: +Math.max(...R).toFixed(2) },
    fall: { topGround: +height(lip.x, lip.z).toFixed(2), bottom: W, sheets: 2, width: [2.8, 3.2] },
    rock: rng(rockHt), pad: rng(pads.map(p => p.s)), flower: { n: 3 },
    stone: rng(stoneHt), reed: rng(reedHt), drops: { n: 40 }, mist: { n: 3 },
    noEntrySolids: noEntry, triCount: Math.round(tris),
  };
  return {
    stats, pondR,
    update(t, dt, pos, moving) {
      waterMat.uniforms.uT.value = t; fallMat.uniforms.uT.value = t;
      pads.forEach((p, i) => {
        put(dummy, p.x, W + 0.105 + Math.sin(t * 0.9 + p.ph) * 0.014, p.z, Math.sin(t * 0.7 + p.ph) * 0.03, p.ry + Math.sin(t * 0.4 + p.ph) * 0.06, 0, p.s, p.s, p.s);
        padInst.setMatrixAt(i, dummy.matrix);
      });
      padInst.instanceMatrix.needsUpdate = true;
      dropState.forEach((d, i) => {
        if (d.life <= 0) {
          d.wait -= dt;
          if (d.wait <= 0) {
            const a = rnd() * 6.28, sp = rr(0.4, 1.5);
            d.x = land.x + Math.cos(a) * rr(0.1, 0.6); d.z = land.z + Math.sin(a) * rr(0.1, 0.6);
            d.y = W + 0.05; d.vx = Math.cos(a) * sp; d.vz = Math.sin(a) * sp; d.vy = rr(1.2, 2.6);
            d.life = rr(0.5, 0.9);
          }
        } else {
          d.life -= dt; d.x += d.vx * dt; d.z += d.vz * dt; d.y += d.vy * dt; d.vy -= 9 * dt;
          if (d.life <= 0 || d.y < W - 0.05) { d.life = -1; d.wait = rnd() * 0.6; }
        }
        const s = d.life > 0 ? d.s * Math.min(1, d.life / 0.15) : 0;
        put(dummy, d.x, d.y, d.z, 0, 0, 0, s, s, s); drops.setMatrixAt(i, dummy.matrix);
      });
      drops.instanceMatrix.needsUpdate = true;
      foams.forEach(f => {
        const k = 1 + 0.12 * Math.sin(t * 1.3 + f.ph);
        f.m.scale.set(k, 1, k); f.m.material.opacity = f.op * (0.75 + 0.25 * Math.sin(t * 1.7 + f.ph));
      });
      mists.forEach(m => {
        m.sp.position.y = m.y0 + Math.sin(t * 0.35 + m.ph) * 0.25;
        m.sp.position.x += Math.sin(t * 0.2 + m.ph) * 0.0015;
        m.sp.material.opacity = 0.10 + 0.05 * (0.5 + 0.5 * Math.sin(t * 0.5 + m.ph));
      });
      rippleClock -= dt;
      if (moving && rippleClock <= 0) {
        const h = height(pos.x, pos.z), d = Math.hypot(pos.x - CX, pos.z - CZ);
        if (h < W - 0.02 && h > 2.3 && d < pondR(pos.x, pos.z) + 0.4) {
          const r = rings.find(r => r.life <= 0);
          if (r) { r.life = 0.9; r.m.visible = true; r.m.position.set(pos.x, W + 0.012, pos.z); r.m.scale.setScalar(0.5); rippleClock = 0.22; }
        }
      }
      rings.forEach(r => {
        if (r.life <= 0) return;
        r.life -= dt;
        if (r.life <= 0) { r.m.visible = false; return; }
        const k = 1 - r.life / 0.9;
        r.m.scale.setScalar(0.5 + k * 1.6); r.m.material.opacity = 0.5 * (1 - k);
      });
    },
  };
}