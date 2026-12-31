// ford.js — round 43: the shallow crossing (浅瀬) over the narrow river at
// the west end of the trail that ends at (34,14). The ford is the strip
// within 2.0 of the line (34,14) -> (24,13): inside it the riverbed is
// lifted to -0.22, the otter may wade (the height <= 0.12 rule only blocks
// outside), four flat stones stand in the water, and the trail colour runs
// on across to (21,11). Pure maths — ground.js imports this file, so this
// file must NEVER import ground.js (that would be a cycle). No rnd() draws.
import * as THREE from 'three';

export const FORD_A = { x: 34, z: 14 }; // east end, at the trail's end
export const FORD_B = { x: 24, z: 13 }; // west end, past the river
export const FORD_R = 2.0;              // inside this radius of the line = ford
export const FORD_FADE = 3.5;           // bed lift fades back to normal here
const BED = -0.22;                      // the lifted riverbed height

const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// distance from (x,z) to the ford line segment
export function fordDist(x, z) {
  const ax = FORD_A.x, az = FORD_A.z, dx = FORD_B.x - ax, dz = FORD_B.z - az;
  const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - (ax + dx * t), z - (az + dz * t));
}

// THE one function everything else uses: is (x,z) inside the ford?
export function inFord(x, z) { return fordDist(x, z) <= FORD_R; }

// blend weight: 1 inside the ford, 0 at FORD_FADE, smooth between — used by
// ground.js for the bed lift, the pale sand, and the water tint
export function fordFade(x, z) { return 1 - ss(FORD_R, FORD_FADE, fordDist(x, z)); }

// riverbed: inside the ford, ground below BED is lifted up to BED only;
// between 2.0 and 3.5 the lift fades back to the original height; never
// lowers anything, and ground at or above BED is untouched.
export function fordBed(x, z, h) {
  const f = fordFade(x, z);
  if (f <= 0) return h;
  return h + (Math.max(h, BED) - h) * f;
}

// ---- trail-colour extensions (colour only — pathDist() stays untouched) --
// round 44: the dry-bank trails now run unbroken to the water's edge, and the
// west trail continues past (20,11), tapering away by (16,9). Start/end
// points at h = 0.12 are the crossings along the ford line.
const DIRT = [
  [34, 14, 30.75, 13.67], // east bank: trail end -> east waterline
  [28.07, 13.41, 24, 13], // west waterline -> (24,13)
  [24, 13, 16, 9],        // -> (20,11) full width, then narrows out
];
function segDist(x, z, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - (ax + dx * t), z - (az + dz * t));
}
export function fordDirtDist(x, z) {
  let d = Infinity;
  for (const [ax, az, bx, bz] of DIRT) d = Math.min(d, segDist(x, z, ax, az, bx, bz));
  return d;
}

// round 44: width scale of the dirt extensions — 1 everywhere except the tail
// past (20,11), where it eases smoothly to 0 at (16,9) (the trail narrows out)
export function fordDirtWidth(x, z) {
  const dx = 16 - 20, dz = 9 - 11; // taper direction (20,11) -> (16,9)
  const t = ((x - 20) * dx + (z - 11) * dz) / (dx * dx + dz * dz);
  return t <= 0 ? 1 : 1 - ss(0, 1, t);
}

// one-stop check for the flora modules: is (x,z) on the ford itself or on
// one of the two trail-colour extensions? used to hide grass/flowers/bushes
// there after placement (zero-scale instances — no rnd() draws are skipped)
export function onFordPath(x, z) {
  return fordDist(x, z) <= FORD_R || fordDirtDist(x, z) < 1.35;
}

// ---- four flat stepping stones -------------------------------------------
// Along the line at t = 0.375/0.445/0.515/0.585, alternating 0.8 to the
// left of the line; diameters 0.8/0.7/0.9/0.76; every top face at
// y = +0.08, just above the water. No physics — bodies pass through.
export const FORD_STONES = [
  { t: 0.375, side: 1, r: 0.40 },
  { t: 0.445, side: -1, r: 0.35 },
  { t: 0.515, side: 1, r: 0.45 },
  { t: 0.585, side: -1, r: 0.38 },
].map(s => {
  const dx = FORD_B.x - FORD_A.x, dz = FORD_B.z - FORD_A.z, L = Math.hypot(dx, dz);
  return {
    x: FORD_A.x + dx * s.t + (-dz / L) * s.side * 0.8,
    z: FORD_A.z + dz * s.t + (dx / L) * s.side * 0.8,
    r: s.r, top: 0.08,
  };
});

// foot-height helper for the footY() spots in main.js: the stone top when
// (x,z) stands on a stone and the top is not more than 0.35 above the feet,
// -Infinity otherwise — a 0 here would clamp the ford bed (-0.22) up to the
// waterline inside Math.max(...).
export function stoneTop(x, z, y) {
  for (const s of FORD_STONES)
    if (Math.hypot(x - s.x, z - s.z) < s.r * 0.95 && s.top <= y + 0.35) return s.top;
  return -Infinity;
}

// build the four stones (visual only, no collider — the body never stops)
export function createFord(scene) {
  const mat = new THREE.MeshStandardMaterial({ color: 0x918b7d, roughness: 0.95, flatShading: true });
  const group = new THREE.Group();
  group.name = 'ford-stones';
  FORD_STONES.forEach((s, i) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(s.r, 14, 8), mat);
    m.position.set(s.x, s.top - s.r * 0.45, s.z); // squashed: top lands at +0.08
    m.scale.set(1, 0.45, 1);
    m.rotation.y = i * 1.7; // fixed per stone, no rnd()
    m.castShadow = m.receiveShadow = true;
    group.add(m);
  });
  scene.add(group);
  return { stones: FORD_STONES };
}