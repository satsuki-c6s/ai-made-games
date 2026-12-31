// land.js - the SHAPE of the wide land, nothing else (trees/rocks/etc come later).
// Deliberately does NOT import ground.js: ground.js imports this one, and a
// cycle here would make height() call itself. smoothstep/bump are copied from
// ground.js so the maths stays identical.

function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function bump(x, z, cx, cz, r, a) {
  const dx = x - cx, dz = z - cz;
  return a * Math.exp(-(dx * dx + dz * dz) / (2 * r * r));
}

// round land pads (cx, cz, inner, outer); strength 1-smoothstep(inner, outer, dist)
const LANDS = [
  [2, 46, 14, 30], [-6, 66, 14, 30], [-32, 72, 12, 28], [-20, 92, 8, 22],
  [18, 82, 12, 28], [36, 60, 14, 30], [62, 64, 18, 38], [70, 34, 14, 32],
  [66, 6, 16, 32], [46, 20, 10, 26],
];
// hills added on the land: m * height * bump  (negative = hollow)
const HILLS = [
  [-8, 52, 9, 1.1], [10, 64, 8, 1.0], [24, 84, 9, 1.4], [30, 52, 12, 1.0],
  [-28, 82, 11, -1.2], [71, -10, 10, 7.6], [83, 8, 9, 7.6],
];
// hollows pulled down (x, z, r, depth)
const PITS = [
  [-48, 85, 8, 6], [66, 6, 6, 3.2],
];

// new land height at (x, z): pads blended with m = 1 - prod(1 - strength),
// base -3 + 5m, plus hills, plus the two-step rock terrace east of x = 40,
// minus the hollows.
export function newLand(x, z) {
  let keep = 1;
  for (const [cx, cz, r0, r1] of LANDS) {
    const d = Math.hypot(x - cx, z - cz);
    keep *= 1 - (1 - smoothstep(r0, r1, d));
  }
  const m = 1 - keep;
  let h = -3 + 5 * m;

  for (const [cx, cz, r, a] of HILLS) h += m * bump(x, z, cx, cz, r, a);

  // rock terrace: steps up to the east, v = how far from the z = 62 line
  const u = x - 40, v = Math.abs(z - 62);
  const w = 9 - 6 * smoothstep(58, 66, z); // slope length shortens to the south
  h += m * (1 - smoothstep(13, 21, v)) * (1 - smoothstep(36, 46, u))
     * (3 * smoothstep(6, 6 + w, u) + 4 * smoothstep(20, 20 + w, u));

  for (const [cx, cz, r, a] of PITS) h -= bump(x, z, cx, cz, r, a);
  return h;
}