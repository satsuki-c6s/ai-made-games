import * as THREE from 'three';
import { newLand } from './land.js';
import { fordBed, fordFade, fordDirtDist, fordDirtWidth } from './ford.js';

export const SEA_LEVEL = 0;
export const TOWER_POS = { x: 16, z: -13 };

function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// round-15: pale-green meadow isles on the rock terrace tops [x, z, radius];
// colour-only patches in the ground shading, edges fade over 1.5 m
const GREEN_ISLES = [
  [53.8, 61.8, 2.2], [57.2, 63.2, 1.9], [59.6, 60.6, 1.7], [55.6, 59.6, 1.6],
  [66.0, 61.5, 2.4], [69.0, 63.5, 2.0], [72.5, 60.8, 2.2], [75.0, 63.0, 1.8],
];

function bump(x, z, cx, cz, r, a) {
  const dx = x - cx, dz = z - cz;
  return a * Math.exp(-(dx * dx + dz * dz) / (2 * r * r));
}

// ---- path: beach -> tower (single source of truth for the dirt trail) ----
// ground colour, grass, flowers, rocks, trees and the stones below all read
// this one curve via pathDist(). Half the old width, 2..3 gentle bends.
const PATH_CTRL = [
  [-8, 13], [-4.2, 11.2], [-0.6, 10.4], [2.4, 8.2],
  [3.4, 4.6], [2.9, 1.2], [5.8, -1.4], [9.8, -2.6],
  [11.6, -6.2], [14, -9.4], [16, -13],
];
function sampleCurve(ctrl, n) {
  const curve = new THREE.CatmullRomCurve3(
    ctrl.map(([x, z]) => new THREE.Vector3(x, 0, z)));
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const p = curve.getPoint(i / n);
    pts.push([p.x, p.z]);
  }
  return pts;
}
const PATH_PTS = sampleCurve(PATH_CTRL, 90);

// ---- the widened island's new trails: four smooth lines leaving the old
// path's end area. The old curve and everything read from it near the origin
// (r < 27) stay EXACTLY as before, so grass/flowers/rocks don't move; from
// r 27 to 34 the new lines' dirt fades in smoothly (blend weight w).
const NEW_PATH_CTRL = [
  // ｱ: north from the old trail's head into the forest
  [[-8, 27], [-5, 36], [1, 46], [0, 58]],
  // ｲ: east-west across the north forest
  [[0, 58], [12, 60], [24, 56], [36, 58], [45, 60], [52, 57], [57, 55], [61, 54]],
  // ｳ: down the east side, back toward the middle
  [[36, 58], [44, 46], [56, 36], [62, 24], [56, 10], [44, 14], [34, 14]],
  // ｴ: north-west inlet branch
  [[0, 58], [-10, 64], [-20, 72], [-27, 79]],
];
const NEW_PATH_PTS = NEW_PATH_CTRL.map(c => sampleCurve(c, 50));

function segDist(pts, x, z) {
  let best = 1e9;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const dx = bx - ax, dz = bz - az;
    const L2 = dx * dx + dz * dz;
    let t = L2 > 0 ? ((x - ax) * dx + (z - az) * dz) / L2 : 0;
    t = Math.max(0, Math.min(1, t));
    const px = ax + dx * t - x, pz = az + dz * t - z;
    const d2 = px * px + pz * pz;
    if (d2 < best) best = d2;
  }
  return Math.sqrt(best);
}

export function pathDist(x, z) {
  const d0 = segDist(PATH_PTS, x, z);
  const r = Math.hypot(x, z);
  if (r <= 27) return d0;            // untouched: old island keeps old values
  let best = d0;
  for (const pts of NEW_PATH_PTS) {
    const d = segDist(pts, x, z);
    if (d < best) best = d;
  }
  const w = smoothstep(27, 34, r);   // new trails fade in over r 27..34
  return d0 + (best - d0) * w;
}

// ---- the old island height (inside r ~27 of the origin this IS the height) ----
function oldHeight(x, z) {
  const d = Math.hypot(x, z * 0.95);
  let h = 3.0 * (1 - smoothstep(18.7, 35.7, d)); // island body
  h += bump(x, z, 16, -13, 9, 6.0);   // tower hill (high, back right)
  h += bump(x, z, -12, -4, 10, 3.2);  // left grass hill
  h += bump(x, z, 6, 2, 8, 2.0);      // middle rise
  h += bump(x, z, -2, -20, 9, 1.4);   // back rise
  h -= bump(x, z, -7, 15, 8, 3.1);    // wide soft beach, front left
  h -= bump(x, z, -13, -14, 7, 6.0);  // back-left cove: beach + sea + foam
  h -= bump(x, z, -16, -6, 8, 4.5);   // ...and a soft lowering of the left
                                      // hill's west side, plus a gentle saddle
                                      // so the title camera sees over to water
  h -= bump(x, z, -11, 2, 6, 2.5);
  h *= 1 - smoothstep(26, 40, d);     // round the rim off
  h -= 3.0 * smoothstep(27, 45, d);   // sink under the sea
  return h;
}

// ---- THE height function. Everything (ground, path, otter feet, foam) uses
// this. Near the origin (r < 27) it is exactly the old island; from r 27 to 35
// it blends over to the taller of old vs the new wide land (land.js). ----
export function height(x, z) {
  const old = oldHeight(x, z);
  const k = smoothstep(27, 35, Math.hypot(x, z));
  // round 43: the ford's lifted riverbed — a no-op everywhere but the crossing
  return fordBed(x, z, old + k * (Math.max(old, newLand(x, z)) - old));
}

export function slopeAt(x, z) {
  const e = 0.9;
  const sx = (height(x + e, z) - height(x - e, z)) / (2 * e);
  const sz = (height(x, z + e) - height(x, z - e)) / (2 * e);
  return Math.hypot(sx, sz);
}

// One flat stepping stone: a squashed, slightly wobbled sphere -> rounded
// corners, fine lumps on the top face, patchy gray/sand like the island
// rocks (same palette), and a darker rim & underside.
function stoneGeo() {
  const g = new THREE.SphereGeometry(1, 20, 12);
  const p = g.attributes.position;
  const cGray = new THREE.Color(0x8f8a7c), cSand = new THREE.Color(0xa5947a);
  const cDark = new THREE.Color(0x514c44);
  const cols = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const ang = Math.atan2(z, x);
    const wob = 1 + 0.06 * Math.sin(ang * 3 + 1.7) + 0.04 * Math.sin(ang * 5 - 0.6);
    let yy = y * 0.24; // flat: a squashed sphere, rounded all round
    if (y > 0) yy += y * 0.022 * (Math.sin(x * 7.3 + z * 5.1) * 0.6
                                 + Math.sin(x * 13.1 - z * 9.7) * 0.4); // fine lumps
    p.setXYZ(i, x * wob, yy, z * wob);
    const rad = Math.hypot(x * wob, z * wob);
    c.copy(cGray).lerp(cSand, (0.5 + 0.5 * Math.sin(x * 3.7 + z * 2.9 + 1.3)) * 0.65);
    const edge = Math.min(1, smoothstep(0.5, 1.05, rad)
                            + (y < 0 ? smoothstep(0, -1, y) * 0.5 : 0));
    c.lerp(cDark, edge * 0.7); // dark rim and underside
    cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  g.computeVertexNormals();
  return g;
}

function hash(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

// plate bounds: the old 110x110 square, extended east and south. The cell
// size stays 110/150 = 0.7333, so every old grid point keeps its exact place.
const STEP = 110 / 150;
const SEG_X = 213, SEG_Z = 229;
const SIZE_X = SEG_X * STEP;          // 156.2   (x: -55 .. 101.2)
const SIZE_Z = SEG_Z * STEP;          // 167.93  (z: -55 .. 112.93)
export const GROUND_BOUNDS = { minX: -55, minZ: -55, sizeX: SIZE_X, sizeZ: SIZE_Z };

export function createGround() {
  const geo = new THREE.PlaneGeometry(SIZE_X, SIZE_Z, SEG_X, SEG_Z);
  geo.rotateX(-Math.PI / 2);
  geo.translate(-55 + SIZE_X / 2, 0, -55 + SIZE_Z / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  const cWet = new THREE.Color(0xc9b086), cDry = new THREE.Color(0xe8d5a8);
  const cWetDeep = new THREE.Color(0x9d8560); // darker sand the waves keep wet
  const cUnder = new THREE.Color(0x8d7d63);
  const cG1 = new THREE.Color(0x86c95e), cG2 = new THREE.Color(0x4f9a45);
  const cPathLight = new THREE.Color(0xd9b273), cRock = new THREE.Color(0x8f8a7c);
  const cSandRock = new THREE.Color(0xa5947a); // gray/sand mottle for new land
  const cIsle = new THREE.Color(0x9db872);     // round-15: pale meadow green
  const cFordSand = new THREE.Color(0xd9cba6); // round-43: pale washed ford sand
  const c = new THREE.Color(), cDirt = new THREE.Color(), cRockMix = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = height(x, z);
    pos.setY(i, h);
    const slope = slopeAt(x, z);
    const n = hash(x * 0.7, z * 0.7);

    if (h < 0.15) {
      c.copy(cWet).lerp(cDry, smoothstep(-0.1, 0.3, h));
      c.lerp(cUnder, smoothstep(0.0, -2.0, h));
    } else {
      c.copy(cDry).lerp(cG1, smoothstep(0.55, 1.1, h));
      c.lerp(cG2, smoothstep(2.0, 6.5, h) * 0.8);
    }
    c.lerp(cRock, smoothstep(0.55, 1.05, slope) * 0.85);

    // trail: light trodden earth in the middle, grass creeping into a bumpy rim
    // round 43: pdc also covers the colour-only trail extensions across the
    // ford; pathDist() itself (used by all placement logic) is untouched.
    // round 44: the dry-bank extensions run unbroken to the water's edge and
    // the west tail narrows out over (20,11) -> (16,9).
    const pd = pathDist(x, z);
    const fd = fordDirtDist(x, z);
    const pdc = Math.min(pd, fd);
    if (pdc < 1.35) {
      const wob = 0.13 * Math.sin(x * 2.3 + 1.7) * Math.sin(z * 2.9 - 0.6)
                + 0.06 * Math.sin(x * 5.1 - z * 4.3 + 2.2);
      const pdw = pdc + wob;
      const ext = fd < pd; // is this pixel on a ford dirt extension?
      // round 44: on the dry banks the dirt runs right down to the water's
      // edge — full colour above h=0.3, gone by h=0.15 where the pale ford
      // sand takes over. The old trails keep the wet-sand rule (0.15..0.8).
      const land = ext ? smoothstep(0.15, 0.3, h) : smoothstep(0.15, 0.8, h);
      // round 44: width scale — tapers the west tail to nothing by (16,9)
      const ws = ext ? Math.max(0.02, fordDirtWidth(x, z)) : 1;
      const core = (1 - smoothstep(0.4 * ws, 0.85 * ws, pdw)) * land;
      const rim = (1 - smoothstep(0.6 * ws, 1.25 * ws, pdw)) * land * (0.35 + 0.65 * n);
      if (core > 0 || rim > 0) {
        const n2 = hash(x * 1.9 + 7.3, z * 2.6 - 3.1); // faint mottle in the dirt
        cDirt.copy(cPathLight).multiplyScalar(1 + (n2 - 0.5) * 0.13);
        c.lerp(cDirt, core);
        c.lerp(cG1, rim * (1 - core) * 0.55);
      }
    }
    // round 43: the ford bed reads as pale washed sand under the shallow water
    const fk = fordFade(x, z);

    // round-8 beach tones: wetter darker sand hugging the waterline, and
    // faint wind ripples on the dry sand — soft bands, never sharp lines.
    // (colour only; the height function above is untouched)
    // round 43: the dark waterline band is softened inside the ford so the
    // lifted bed stays readable as pale sand through the shallow water
    c.lerp(cWetDeep, (1 - smoothstep(0.05, 0.45, h)) * 0.55 * (1 - fk * 0.8));
    // round 44: the pale ford sand only reads under the water — it fades out
    // between h=0.15 and 0.35 so the dry banks keep their trail colours
    const fkSand = fk * (1 - smoothstep(0.15, 0.35, h));
    if (fkSand > 0) c.lerp(cFordSand, fkSand * 0.5);
    const ripple = Math.sin((x * 0.82 + z * 0.57) * 1.35
                 + 2.2 * Math.sin(z * 0.43 - x * 0.21)
                 + 1.3 * Math.sin(x * 0.17 + 2.0));
    const sandK = smoothstep(0.2, 0.45, h) * (1 - smoothstep(0.9, 1.35, h))
                * (1 - smoothstep(0.35, 0.6, slope)) * smoothstep(0.8, 1.3, pd);

    // the widened ground: rock (gray/sand mottle) on steep slopes and high tops
    if (x > 55 || z > 55) {
      const rockK = Math.max(smoothstep(0.62, 0.7, slope), smoothstep(3.8, 4.2, h));
      if (rockK > 0) {
        const mottle = 0.5 + 0.5 * Math.sin(x * 3.7 + z * 2.9 + 1.3 + n * 2.0);
        cRockMix.copy(cRock).lerp(cSandRock, mottle * 0.7);
        c.lerp(cRockMix, rockK);
      }
    }

    // round-15: pale-green meadow isles melt into the rock terrace tops —
    // 8 soft spots, 1.5 m feathered edges (the old paper discs are gone),
    // faded out on steep ground so no green runs down the cliff faces.
    // Colour only; the height formula above is untouched.
    if (x > 48 && z > 58) {
      let gk = 0;
      for (let i = 0; i < GREEN_ISLES.length; i++) {
        const q = GREEN_ISLES[i];
        gk = Math.max(gk, 1 - smoothstep(q[2], q[2] + 1.5, Math.hypot(x - q[0], z - q[1])));
      }
      if (gk > 0) c.lerp(cIsle, gk * 0.85 * (1 - smoothstep(0.45, 0.62, slope)));
    }

    const v = 1 + (n - 0.5) * 0.1 + ripple * 0.05 * sandK;
    colors[i * 3] = c.r * v;
    colors[i * 3 + 1] = c.g * v;
    colors[i * 3 + 2] = c.b * v;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;

  // height texture over the whole (widened) plate, encoded h*21+85 into 0..255
  // so the sea can find the shoreline with plain byte filtering. Sample
  // spacing 0.81/0.81 m — finer than the old 110/128 = 0.86 m.
  const N_X = 192, N_Z = 208;
  const data = new Uint8Array(N_X * N_Z);
  for (let j = 0; j < N_Z; j++) {
    for (let i = 0; i < N_X; i++) {
      const h = height(-55 + ((i + 0.5) * SIZE_X) / N_X,
                       -55 + ((j + 0.5) * SIZE_Z) / N_Z);
      data[j * N_X + i] = Math.max(0, Math.min(255, Math.round(h * 21 + 85)));
    }
  }
  const tex = new THREE.DataTexture(data, N_X, N_Z, THREE.RedFormat, THREE.UnsignedByteType);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;

  // flat stepping stones half-sunk along the trail + small pebbles at its
  // edges. Both are placed from the same PATH_PTS curve; every top stays
  // <= height + 0.03 so nothing ever blocks the otter's feet. The stones are
  // rock-coloured (gray/sand, dark rim) rounded flat stones, sunk a little.
  let sseed = 77;
  const srnd = () => ((sseed = (sseed * 16807) % 2147483647) / 2147483647);
  const pebbleMat = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  const stoneMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  // sparse stepping stones on the NEW trails — same squashed-sphere shape and
  // sinking as the old ones, placed from their own seed so the 15 old stones
  // and their random sequence stay exactly as they were.
  const newStones = [];
  {
    let s2 = 424242;
    const rnd2 = () => ((s2 = (s2 * 16807) % 2147483647) / 2147483647);
    for (const pts of NEW_PATH_PTS) {
      for (let k = 3; k < pts.length - 3; k += 4) {
        if (rnd2() < 0.55) continue; // sparse: keep a little under half
        const [ax, az] = pts[k], [bx, bz] = pts[k + 1];
        let dx = bx - ax, dz = bz - az;
        const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
        const side = (rnd2() < 0.5 ? -1 : 1) * (0.04 + rnd2() * 0.2);
        const x = ax - dz * side, z = az + dx * side;
        if (height(x, z) < 0.3) continue; // no stones in the water
        newStones.push([x, z, rnd2()]);
      }
    }
  }
  const stones = new THREE.InstancedMesh(stoneGeo(), stoneMat, 15 + newStones.length);
  const pebbles = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), pebbleMat, 16);
  const d2 = new THREE.Object3D(), sc = new THREE.Color();
  const along = (i, side) => {
    const [ax, az] = PATH_PTS[i], [bx, bz] = PATH_PTS[Math.min(i + 1, PATH_PTS.length - 1)];
    let dx = bx - ax, dz = bz - az;
    const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
    return [ax - dz * side, az + dx * side];
  };
  for (let k = 0; k < 15; k++) {
    const side = (k % 2 ? 1 : -1) * (0.04 + srnd() * 0.2);
    const [x, z] = along(4 + k * 6, side);
    const r = 0.16 + srnd() * 0.1;
    d2.position.set(x, height(x, z) - r * 0.04, z); // sunk a little; top <= h + 0.11r
    d2.rotation.set((srnd() - 0.5) * 0.1, srnd() * 3.1, (srnd() - 0.5) * 0.1);
    d2.scale.set(r * 1.05, r * 0.55, r * 0.9);
    d2.updateMatrix();
    stones.setMatrixAt(k, d2.matrix);
    const t = 0.9 + srnd() * 0.2;
    stones.setColorAt(k, sc.setRGB(t, t, t * 0.97));
  }
  for (let k = 0; k < newStones.length; k++) {
    const [x, z, rv] = newStones[k];
    const r = 0.16 + rv * 0.1;
    d2.position.set(x, height(x, z) - r * 0.04, z); // same sink as the old ones
    d2.rotation.set((rv - 0.5) * 0.1, rv * 3.1, (0.5 - rv) * 0.1);
    d2.scale.set(r * 1.05, r * 0.55, r * 0.9);
    d2.updateMatrix();
    stones.setMatrixAt(15 + k, d2.matrix);
    const t = 0.9 + rv * 0.2;
    stones.setColorAt(15 + k, sc.setRGB(t, t, t * 0.97));
  }
  for (let k = 0; k < 16; k++) {
    const side = (srnd() < 0.5 ? -1 : 1) * (0.7 + srnd() * 0.32);
    const [x, z] = along(3 + Math.floor(srnd() * 84), side);
    const r = 0.02 + srnd() * 0.02;
    d2.position.set(x, height(x, z) - r * 0.3, z); // top = h + 0.7r <= h + 0.028
    d2.rotation.set(srnd() * 3, srnd() * 3, srnd() * 3);
    d2.scale.setScalar(r);
    d2.updateMatrix();
    pebbles.setMatrixAt(k, d2.matrix);
    const t = 0.85 + srnd() * 0.25;
    pebbles.setColorAt(k, sc.setRGB(t, t * 0.98, t * 0.94));
  }
  stones.castShadow = stones.receiveShadow = true;
  pebbles.castShadow = true;
  mesh.add(stones, pebbles);

  return { mesh, heightTexture: tex };
}