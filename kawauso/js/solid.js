// The one list of round colliders: trunks now, rocks etc. from later rounds.
// Radii are pre-baked as (trunk radius + 0.35). main.js pushes the otter
// (a circle of radius `pr`) out of any solid it steps into. `otterOnly`
// marks the invisible rings that stop ONLY the otter (the deep-pond seal):
// boxes ignore them, resolveSolid still honours them.
const solids = [];

export function addSolid(x, z, r, otterOnly = false) {
  solids.push({ x, z, r, otterOnly });
}
export function solidList() { return solids; }

// push a position out of every solid it overlaps; returns true if pushed
export function resolveSolid(p, pr = 0.3) {
  let hit = false;
  for (const s of solids) {
    const dx = p.x - s.x, dz = p.z - s.z;
    const min = s.r + pr;
    const d2 = dx * dx + dz * dz;
    if (d2 >= min * min) continue;
    const d = Math.sqrt(d2);
    const ux = d > 1e-4 ? dx / d : 1, uz = d > 1e-4 ? dz / d : 0; // dead-centre: pick +x
    p.x = s.x + ux * min;
    p.z = s.z + uz * min;
    hit = true;
  }
  return hit;
}