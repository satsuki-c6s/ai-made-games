// block-phys.js — round 28: the Rapier world that makes the crates behave
// like real objects. Gravity 20, fixed 1/120 s steps (the same substeps
// main.js already runs), so the result is the same at any draw rate. Only
// the crates live here — the otter keeps its own motion and stays out of
// Rapier. Sharp 1.4 m cuboids (no rounded edges: rounding would shift the
// stays/falls boundary), friction 0.5 on box and ground, restitution 0,
// CCD on fast boxes, sleeping for crates at rest.
import RAPIER from 'rapier';
import { height, GROUND_BOUNDS } from './ground.js';

export const S = 1.4, HALF = 0.7;         // crate size / half size
export const GRAV = 20;                   // downward force
export const STEP = 1 / 120;              // fixed tick
export const FRICTION = 0.5;              // crates and ground alike

// world + one init (safe to call twice — RAPIER.init is idempotent)
export async function createPhysWorld() {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: -GRAV, z: 0 });
  world.timestep = STEP;
  return world;
}

// ---- static things --------------------------------------------------------
// The island ground: triangles from height() sampled every 0.5, passed to
// ColliderDesc.trimesh as a point list + a triangle-index list.
export function addGroundTrimesh(world) {
  const nx = Math.round(GROUND_BOUNDS.sizeX / 0.5);
  const nz = Math.round(GROUND_BOUNDS.sizeZ / 0.5);
  const verts = new Float32Array((nx + 1) * (nz + 1) * 3);
  let p = 0;
  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) {
      const x = GROUND_BOUNDS.minX + i * 0.5;
      const z = GROUND_BOUNDS.minZ + j * 0.5;
      verts[p++] = x; verts[p++] = height(x, z); verts[p++] = z;
    }
  }
  const idx = new Uint32Array(nx * nz * 6);
  let q = 0;
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
      idx[q++] = a; idx[q++] = c; idx[q++] = d;   // upward-facing winding
      idx[q++] = a; idx[q++] = d; idx[q++] = b;
    }
  }
  world.createCollider(
    RAPIER.ColliderDesc.trimesh(verts, idx).setFriction(FRICTION));
}

// trunks (fixed cylinders, height 6), step pillars (fixed boxes with the
// top face at topY), trampolines (fixed cylinders, height 0.5, top = cloth)
export function addStaticProps(world, props = {}) {
  addGroundTrimesh(world);
  for (const s of props.solids || []) {
    if (s.otterOnly) continue;                   // otter-only rings: crates pass
    const r = Math.max(0.15, s.r - 0.35);        // solids bake trunk + 0.35
    world.createCollider(RAPIER.ColliderDesc.cylinder(3, r)
      .setTranslation(s.x, height(s.x, s.z) + 2.5, s.z)
      .setFriction(FRICTION));
  }
  for (const st of props.steps || []) {
    const hy = Math.max(0.2, (st.topY - st.bottom) / 2);
    world.createCollider(RAPIER.ColliderDesc.cuboid(st.half, hy, st.half)
      .setTranslation(st.x, st.topY - hy, st.z)
      .setFriction(FRICTION));
  }
  for (const t of props.tramps || []) {
    world.createCollider(RAPIER.ColliderDesc.cylinder(0.25, t.r)
      .setTranslation(t.x, t.y - 0.25, t.z)
      .setFriction(FRICTION));
  }
}

// round 41: the seesaw. The base stays put — the triangular fulcrum under
// the pivot and the two crossed logs of the crane base. The plank is a
// KINEMATIC body: the game sets its angle every 1/120 tick, so a crate
// riding the plank gets carried and flung by the motion itself.
export function addSeesawBase(world, ss) {
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.85, 0.4, 0.65)
    .setTranslation(ss.x, ss.gy + 0.38, ss.z).setFriction(FRICTION));
  const qZ = { x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }; // axis -> z
  const qX = { x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 }; // axis -> x
  for (const q of [qZ, qX])
    world.createCollider(RAPIER.ColliderDesc.cylinder(1.0, 0.44)
      .setTranslation(ss.bx, ss.bgy + 0.42, ss.bz)
      .setRotation(q).setFriction(FRICTION));
}

export function addPlankBody(world, ss) {
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()
    .setTranslation(ss.x, ss.pivotY, ss.z));
  world.createCollider(RAPIER.ColliderDesc.cuboid(ss.len / 2, ss.th / 2, ss.wid / 2)
    .setFriction(FRICTION).setRestitution(0), body);
  // round 42: only the FIRST call places (teleports) the plank — the initial
  // pose. Every call after that only REPORTS the rotation the plank will have
  // over the next 1/120 s (setNextKinematicRotation), so the body has a real
  // kinematic velocity: a crate riding the tip gets pushed and flung instead
  // of the plank teleporting through it (the old setTranslation reset the
  // velocity to 0 every tick, so the box sank under the plank and into the
  // ground). The pivot does not move, so no translation report is needed.
  let placed = false;
  return {
    set(angleZ) {
      const q = { x: 0, y: 0, z: Math.sin(angleZ / 2), w: Math.cos(angleZ / 2) };
      if (!placed) {
        body.setTranslation({ x: ss.x, y: ss.pivotY, z: ss.z }, true);
        body.setRotation(q, true);
        placed = true;
      } else {
        body.setNextKinematicRotation(q);
      }
    },
  };
}

// round 42: when the plank starts moving (angle changed), wake the crates
// that rest on it so they ride the tip instead of staying asleep while the
// plank slides out from under them. "On it": within the plank's rotated
// rectangle (+ half a crate) and within 1.6 of its centre line.
export function wakePlankRiders(bodies, ss, angleZ) {
  const c = Math.cos(angleZ), s = Math.sin(angleZ);
  for (const b of bodies) {
    if (!b || !b.isSleeping()) continue;
    const t = b.translation();
    const dx = t.x - ss.x, dy = t.y - ss.pivotY;
    const along = dx * c + dy * s, norm = -dx * s + dy * c;
    if (Math.abs(along) <= ss.len / 2 + HALF + 0.1 &&
        Math.abs(t.z - ss.z) <= ss.wid / 2 + HALF &&
        norm >= -1.5 && norm <= 1.6) b.wakeUp();
  }
}

// flat slab for the headless checks (tools/), not used in the game
export function addFlatGround(world, y = 0) {
  world.createCollider(RAPIER.ColliderDesc.cuboid(80, 0.5, 80)
    .setTranslation(0, y - 0.5, 0).setFriction(FRICTION));
}

// ---- crates ---------------------------------------------------------------
// yBottom = the height of the bottom face's middle. Returns the body.
export function spawnBox(world, x, yBottom, z, yaw = 0) {
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
    .setTranslation(x, yBottom + HALF, z)
    .setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })
    .setCcdEnabled(true)                 // no tunnelling when fast
    .setAngularDamping(0.3));            // spin wobble damper
  world.createCollider(RAPIER.ColliderDesc.cuboid(HALF, HALF, HALF)
    .setFriction(FRICTION).setRestitution(0), body);
  return body;
}

export function removeBox(world, body) {
  if (body) world.removeRigidBody(body);
}

export function stepWorld(world) {
  world.timestep = STEP;
  world.step();
}

// everything the game needs to know about one crate: the bottom-face middle,
// yaw (rad), tilt off vertical (deg) and whether Rapier is resting it
export function boxInfo(body) {
  const t = body.translation(), r = body.rotation();
  const upX = 2 * (r.x * r.y - r.z * r.w);
  const upY = 1 - 2 * (r.x * r.x + r.z * r.z);
  const upZ = 2 * (r.y * r.z + r.w * r.x);
  const yaw = Math.atan2(2 * (r.w * r.y + r.x * r.z),
                         1 - 2 * (r.y * r.y + r.x * r.x));
  const tilt = Math.acos(Math.max(-1, Math.min(1, upY))) * 180 / Math.PI;
  return {
    x: t.x - HALF * upX, y: t.y - HALF * upY, z: t.z - HALF * upZ, // bottom mid
    cx: t.x, cy: t.y, cz: t.z,
    upX, upY, upZ, yaw, tilt,
    sleep: body.isSleeping(),
  };
}

// highest surface straight down from the sky at (x, z), or null
export function surfaceY(world, x, z) {
  const hit = world.castRay(
    new RAPIER.Ray({ x, y: 80, z }, { x: 0, y: -1, z: 0 }), 100, true);
  return hit ? 80 - hit.timeOfImpact : null;
}

// Rapier's automatic sleep never fires on the faceted terrain mesh (the
// solver keeps a resting crate in a tiny limit cycle). The guardian sleeps
// ALL crates TOGETHER on the same tick: only when every awake crate is slow
// (same speed lines as before) and none has moved its middle by 0.05 for
// 0.5 s. Sleeping crates count as at rest. One moving crate -> nobody
// sleeps. (Sleeping one crate of a stack alone broke the box/ground contact
// and the bottom crate sank — round 29.)
export function sleepGuard(bodies, st, H) {
  let anyAwake = false;
  for (const b of bodies) {
    if (!b || b.isSleeping()) continue;   // asleep = at rest
    anyAwake = true;
    const lv = b.linvel(), av = b.angvel();
    if (Math.hypot(lv.x, lv.y, lv.z) >= 0.3 ||
        Math.hypot(av.x, av.y, av.z) >= 0.45) { st.t = 0; return false; }
  }
  if (!st.t) {                            // start the 0.5 s clock
    st.t = H;
    st.ps = bodies.map(b => (!b || b.isSleeping()) ? null
      : { x: b.translation().x, z: b.translation().z });
    return false;
  }
  st.t += H;
  if (st.t < 0.5) return false;
  for (let i = 0; i < bodies.length; i++) {   // did any drift too far?
    const b = bodies[i], p = st.ps[i];
    if (!b || b.isSleeping() || !p) continue;
    const t = b.translation();
    if (Math.hypot(t.x - p.x, t.z - p.z) >= 0.05) { st.t = 0; return false; }
  }
  for (const b of bodies) if (b && !b.isSleeping()) b.sleep();
  st.t = 0;
  return true;
}

// when a crate leaves the world (grabbed / recalled), wake the rest so a
// crate that lost its support starts falling again
export function wakeAll(bodies) {
  for (const b of bodies) if (b) b.wakeUp();
}

// the highest thing under the whole 1.4 footprint: centre + 4 inner corners
export function placeTop(world, x, z) {
  let top = -99;
  for (const [ox, oz] of [[0, 0], [0.65, 0.65], [0.65, -0.65], [-0.65, 0.65], [-0.65, -0.65]]) {
    const y = surfaceY(world, x + ox, z + oz);
    if (y !== null && y > top) top = y;
  }
  return top;
}
