import * as THREE from 'three';

let seed = 91;
export const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
export const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

// ---- geometry helpers ----

// tapered tube along a polyline; radial-gon rings, no caps (ends get buried/hidden)
export function taperTube(pts, radii, radial = 7) {
  const pos = [], idx = [];
  const n = pts.length;
  const normal = V3(0, 0, 1);
  const t = new THREE.Vector3(), b = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    t.subVectors(pts[Math.min(i + 1, n - 1)], pts[Math.max(i - 1, 0)]).normalize();
    normal.addScaledVector(t, -normal.dot(t)).normalize();
    b.crossVectors(t, normal);
    for (let j = 0; j < radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const ca = Math.cos(a) * radii[i], sa = Math.sin(a) * radii[i];
      pos.push(
        pts[i].x + normal.x * ca + b.x * sa,
        pts[i].y + normal.y * ca + b.y * sa,
        pts[i].z + normal.z * ca + b.z * sa);
    }
  }
  for (let i = 0; i < n - 1; i++)
    for (let j = 0; j < radial; j++) {
      const a = i * radial + j, c = i * radial + (j + 1) % radial;
      idx.push(a, c, a + radial, c, c + radial, a + radial);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// per-vertex color via callback (col, x, y, z)
export function paint(geo, fn) {
  const p = geo.attributes.position;
  const arr = new Float32Array(p.count * 3);
  const col = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    fn(col, p.getX(i), p.getY(i), p.getZ(i));
    arr[i * 3] = col.r; arr[i * 3 + 1] = col.g; arr[i * 3 + 2] = col.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

export function merge(list) {
  const gs = list.map(g => (g.index ? g.toNonIndexed() : g));
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color']) {
    let total = 0;
    for (const g of gs) total += g.attributes[name].count;
    const arr = new Float32Array(total * 3);
    let o = 0;
    for (const g of gs) { arr.set(g.attributes[name].array, o); o += g.attributes[name].count * 3; }
    out.setAttribute(name, new THREE.BufferAttribute(arr, 3));
  }
  return out;
}

// lumpy leaf blob: displaced icosphere, squashed a little
export function blob(r, off, squash = 0.85) {
  const g = new THREE.IcosahedronGeometry(r, 2);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const d = v.clone().normalize();
    const n1 = Math.sin(d.x * 4.1 + off) * Math.sin(d.y * 5.3 + off * 2) * Math.sin(d.z * 4.7 + off);
    const n2 = Math.sin(d.x * 9.3 + off * 3) * Math.sin(d.y * 8.1 + off) * Math.sin(d.z * 9.7);
    v.multiplyScalar(1 + n1 * 0.17 + n2 * 0.07);
    v.y *= squash;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

const C_DARKBARK = new THREE.Color(0x4a3322);
const C_LIGHTBARK = new THREE.Color(0x9a744a);
const C_LEAFTOP = new THREE.Color(0xb0d84f); // bright yellow-green on top
const C_LEAFMID = new THREE.Color(0x4f9c3f); // green at the sides
const C_LEAFBOT = new THREE.Color(0x2a5f49); // darker, slightly blue below
const SUN = V3(0.45, 0.8, 0.35).normalize();

// smooth lumpy canopy core: fine sphere, gentle lumps, smooth normals (no flat faces)
const lump = (d, off) => 1
  + Math.sin(d.x * 4.1 + off) * Math.sin(d.y * 5.3 + off * 2) * Math.sin(d.z * 4.7 + off) * 0.15
  + Math.sin(d.x * 9.3 + off * 3) * Math.sin(d.y * 8.1 + off) * Math.sin(d.z * 9.7) * 0.06;
function core(r, off, squash = 0.85) {
  const g = new THREE.SphereGeometry(r, 30, 22);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    v.multiplyScalar(lump(v.clone().normalize(), off));
    v.y *= squash;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals(); // indexed sphere -> smooth, like the rocks
  return g;
}

// one leaf: thin pointed-oval plane, long axis +x, 6-tri fan (drawn DoubleSide)
function leafGeometry() {
  const L = 0.5, W = 0.17;
  const pos = [0, 0, 0, L, 0, 0, L * 0.45, 0, W, -L * 0.2, 0, W * 0.7,
               -L, 0, 0, -L * 0.2, 0, -W * 0.7, L * 0.45, 0, -W];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 6, 0, 6, 1]);
  g.computeVertexNormals();
  return g;
}

// place one leaf: flat color + transform baked in (canopy stays one merged mesh)
function leafAt(base, m, col) {
  const g = base.clone();
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = col.r; arr[i * 3 + 1] = col.g; arr[i * 3 + 2] = col.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  g.applyMatrix4(m);
  return g;
}

// ---- tree 1: big round-leaf tree — flared root base, bark stripes, lumpy canopy ----
export function bigTreeVariant() {
  const H = 4.4 + rnd() * 1.2;
  const lx = (rnd() - 0.5) * 1.6, lz = (rnd() - 0.5) * 1.2; // lean at the top
  const sway = rnd() * 6;
  const trunkPt = f => V3(
    lx * f * f + Math.sin(f * 3 + sway) * 0.14 * f,
    -0.35 + (H + 0.35) * f,
    lz * f * f + Math.cos(f * 2.4 + sway) * 0.12 * f);
  const trunkR = f => 0.30 * Math.pow(1 - f, 1.15) + 0.055;

  // canopy blob centers first — branches point into them
  const blobs = [{ x: lx * 0.9, y: H * 1.02, z: lz * 0.9, r: 1.05 + rnd() * 0.25 }];
  const nb = 7 + Math.floor(rnd() * 4); // 7..10 blobs total, sizes vary, overlapping
  for (let i = 1; i < nb; i++) {
    const a = rnd() * Math.PI * 2, rr = 0.6 + rnd() * 0.8;
    blobs.push({
      x: lx + Math.cos(a) * rr, y: H * (0.72 + rnd() * 0.32), z: lz + Math.sin(a) * rr,
      r: 0.55 + rnd() * 0.5,
    });
  }

  const wood = [];
  // trunk: 7 rings up the curve
  const tp = [];
  for (let i = 0; i <= 6; i++) tp.push(trunkPt(i / 6));
  wood.push(taperTube(tp, tp.map((_, i) => trunkR(i / 6)), 9));
  // roots: 3..4 thick roots reaching out of the ground
  const nr = 3 + Math.floor(rnd() * 2);
  const a0 = rnd() * Math.PI * 2;
  for (let k = 0; k < nr; k++) {
    const a = a0 + (k / nr) * Math.PI * 2 + (rnd() - 0.5) * 0.5;
    const R = 0.9 + rnd() * 0.35;
    wood.push(taperTube([
      V3(Math.cos(a) * 0.08, 0.4, Math.sin(a) * 0.08),
      V3(Math.cos(a) * 0.32, 0.22, Math.sin(a) * 0.32),
      V3(Math.cos(a) * R * 0.7, 0.02, Math.sin(a) * R * 0.7),
      V3(Math.cos(a) * R, -0.32, Math.sin(a) * R),
    ], [0.12, 0.09, 0.06, 0.03], 6));
  }
  // branches: 3, from mid-trunk into the first side blobs
  for (let k = 1; k <= 3; k++) {
    const bl = blobs[k];
    const f = 0.5 + k * 0.08;
    const st = trunkPt(f);
    wood.push(taperTube([
      st,
      V3((st.x + bl.x) / 2 + (rnd() - 0.5) * 0.2, (st.y + bl.y) / 2 + 0.15, (st.z + bl.z) / 2),
      V3(bl.x, bl.y - bl.r * 0.3, bl.z),
    ], [0.07, 0.045, 0.02], 6));
  }
  for (const g of wood) paint(g, (col, x, y, z) => {
    const stripe = 0.5 + 0.5 * Math.sin(Math.atan2(z, x) * 9 + y * 1.4 + sway);
    col.copy(C_DARKBARK).lerp(C_LIGHTBARK, stripe * 0.85);
    if (y < 0.35) col.multiplyScalar(0.75 + y); // shaded near the ground
  });
  const trunk = merge(wood);

  // canopy: smooth cores + 150..300 small leaves each; gradient over whole tree
  let yMin = 1e9, yMax = -1e9;
  for (const bl of blobs) { yMin = Math.min(yMin, bl.y - bl.r); yMax = Math.max(yMax, bl.y + bl.r); }
  const grad = (col, x, y, z) => {
    let f = Math.min(1, Math.max(0, (y - yMin) / (yMax - yMin)));
    f = f * f * (3 - 2 * f); // smoothstep
    if (f < 0.5) col.copy(C_LEAFBOT).lerp(C_LEAFMID, f * 2);
    else col.copy(C_LEAFMID).lerp(C_LEAFTOP, (f - 0.5) * 2);
    col.offsetHSL(0, 0, Math.sin(x * 7 + y * 5 + z * 6) * 0.03);
  };
  const can = [], leafBase = leafGeometry();
  const m4 = new THREE.Matrix4(), rm = new THREE.Matrix4(), col = new THREE.Color();
  const xd = V3(0, 0, 0), yd = V3(0, 0, 0), zd = V3(0, 0, 0), d = V3(0, 0, 0), up = V3(0, 1, 0);
  for (const bl of blobs) {
    const off = rnd() * 20;
    const cg = core(bl.r, off);
    cg.translate(bl.x, bl.y, bl.z);
    can.push(paint(cg, (c2, x, y, z) => grad(c2, x, y, z)));
    const n = Math.round(150 + bl.r * 115); // 150..300 leaves per blob
    for (let k = 0; k < n; k++) {
      // fibonacci-sphere directions + jitter: even, fluffy, lumpy edges
      const yy = 1 - 2 * (k + 0.5) / n, rad = Math.sqrt(Math.max(0, 1 - yy * yy));
      const a = k * 2.399963 + rnd() * 0.6;
      d.set(Math.cos(a) * rad, yy + (rnd() - 0.5) * 0.2, Math.sin(a) * rad).normalize();
      const rr = bl.r * lump(d, off) * 0.97;
      const px = bl.x + d.x * rr, py = bl.y + d.y * rr * 0.85, pz = bl.z + d.z * rr;
      // long axis points outward and a bit down, scattered per leaf
      xd.copy(d); xd.y -= 0.5 + rnd() * 0.35;
      xd.x += (rnd() - 0.5) * 0.55; xd.y += (rnd() - 0.5) * 0.3; xd.z += (rnd() - 0.5) * 0.55;
      xd.normalize();
      yd.copy(up).addScaledVector(xd, -up.dot(xd));
      if (yd.lengthSq() < 0.01) yd.set(1, 0, 0).addScaledVector(xd, -xd.x);
      yd.normalize(); zd.crossVectors(xd, yd);
      m4.makeBasis(xd, yd, zd);
      m4.premultiply(rm.makeRotationAxis(xd, rnd() * Math.PI * 2)); // random roll
      m4.scale(V3(0.24 + rnd() * 0.12, 1, 0.9 + rnd() * 0.25));
      m4.setPosition(px, py, pz);
      grad(col, px, py, pz);
      // shade by outward direction from the blob center (no per-leaf flicker);
      // floor keeps the darkest leaves a readable dark green
      col.multiplyScalar((0.6 + 0.4 * Math.max(0, d.dot(SUN) * 0.65 + 0.35)) * (0.93 + rnd() * 0.14));
      can.push(leafAt(leafBase, m4, col));
    }
  }
  return { trunk, canopy: merge(can), top: V3(lx, H, lz) };
}

