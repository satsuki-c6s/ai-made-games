// block.js — round 28: carryable toy blocks with REAL motion. The look stays
// (planks, blue rim, handprint) but the corners are no longer rounded — the
// physics is a sharp 1.4 m cuboid (block-phys.js), so contacts read true.
// Carrying: the crate leaves the Rapier world; placing drops it back in 1.3
// ahead and Rapier decides whether it stays (centre of mass over the box
// below) or tips and rolls off. The otter's own motion stays out of Rapier.
import * as THREE from 'three';
import { height, pathDist } from './ground.js';
import { inFord } from './ford.js'; // round 43: crates in the ford are not "in the sea"
import { solidList } from './solid.js';
import { TRAMP_SPOTS } from './tramp.js';
import { pondR } from './place-falls.js';
import { createPhysWorld, addStaticProps, spawnBox, removeBox,
         stepWorld, placeTop, sleepGuard, wakeAll, addSeesawBase, addPlankBody,
         wakePlankRiders, S, HALF } from './block-phys.js';

const LIFT_T = 0.25, RECALL_T = 3;        // lift-overhead time, shrink time
const CARRY_DY = 1.9, REACH = 1.5;        // carried height, grab reach
const CX = 0, CZ = 58;                    // clearing centre
const STAND_TILT = 35;                    // deg: rideable top-face tilt

// ---- look: one canvas texture — planks + blue rim + white handprint ----
function crateTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const q = c.getContext('2d');
  q.fillStyle = '#e9c98e'; q.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4; i++) {                 // four light planks + seams
    q.fillStyle = i % 2 ? '#e2bd7e' : '#eecf96';
    q.fillRect(i * 64 + 2, 0, 60, 256);
    q.strokeStyle = 'rgba(120,84,40,0.5)'; q.lineWidth = 3;
    q.strokeRect(i * 64 + 2, -2, 60, 260);
    q.strokeStyle = 'rgba(150,110,60,0.35)'; q.lineWidth = 2;
    for (let g = 0; g < 3; g++) {               // grain
      const gx = i * 64 + 14 + g * 18;
      q.beginPath(); q.moveTo(gx, 0);
      q.bezierCurveTo(gx + 6, 80, gx - 6, 170, gx + 3, 256); q.stroke();
    }
  }
  q.strokeStyle = '#2f6fd8'; q.lineWidth = 20;  // blue rim on every face
  q.strokeRect(10, 10, 236, 236);
  q.fillStyle = '#ffffff'; q.strokeStyle = '#ffffff';
  q.lineCap = 'round'; q.lineWidth = 17;        // white handprint
  const finger = (x0, y0, x1, y1) => {
    q.beginPath(); q.moveTo(x0, y0); q.lineTo(x1, y1); q.stroke(); };
  q.beginPath(); q.ellipse(128, 146, 30, 33, 0, 0, 7); q.fill();   // palm
  finger(104, 128, 96, 84); finger(122, 122, 120, 74);
  finger(140, 124, 148, 78); finger(156, 132, 168, 92);            // fingers
  finger(102, 158, 74, 132);                                        // thumb
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// three spots on the clearing rim: dry, off the trails, clear of the
// trampoline, of tree trunks and of each other — deterministic, no draws
function findSpots() {
  const out = [];
  for (const r of [5.1, 4.6, 5.6, 4.2]) {
    for (let i = 0; i < 36 && out.length < 3; i++) {
      const a = i / 36 * Math.PI * 2 + 0.37;
      const x = CX + Math.cos(a) * r, z = CZ + Math.sin(a) * r;
      if (height(x, z) < 0.6 || pathDist(x, z) < 1.8) continue;
      if (TRAMP_SPOTS.some(t => Math.hypot(x - t.x, z - t.z) < 2.8)) continue;
      if (solidList().some(s => Math.hypot(x - s.x, z - s.z) < s.r + 1.1)) continue;
      if (out.some(p => Math.hypot(x - p.x, z - p.z) < 3.2)) continue;
      out.push({ x, z });
    }
    if (out.length >= 3) break;
  }
  return out;
}

export function createBlocks(scene) {
  const woodMat = new THREE.MeshStandardMaterial({ map: crateTexture(), roughness: 0.85 });
  const blocks = findSpots().map(s => {
    const g = new THREE.Mesh(new THREE.BoxGeometry(S, S, S), woodMat.clone());
    g.castShadow = g.receiveShadow = true;
    scene.add(g);
    return { g, hx: s.x, hz: s.z, x: s.x, y: height(s.x, s.z), z: s.z,
             cx: s.x, cy: height(s.x, s.z) + HALF, cz: s.z,
             yaw: 0, tilt: 0, sleep: false, upX: 0, upY: 1, upZ: 0,
             quat: new THREE.Quaternion(),
             state: 'idle', t: 0, sy: 0, body: null,
             tint: null, px: 0, pz: 0 };
  });
  let world = null, carrying = null;
  let plank = null;                   // round 41: kinematic seesaw plank body
  let ssProps = null, lastPlankA = 0; // round 42: seesaw dims + last angle
  let stepBoxes = [];                 // tall-step footprints (initPhysics)

  // ---- ghost: the preview of where F really puts the crate ----
  const GHOST_BLUE = 0x18c4ff, GHOST_ORANGE = 0xff7a00; // faces: stay / tip
  // round 32: the rim uses the same dark colour as the face (no whitening),
  // and the face gets a second depthTest-off copy at 0.28, so a ghost behind
  // the carried crate still reads as blue or orange, not a white line
  const ghostMat = new THREE.MeshBasicMaterial({ color: GHOST_BLUE,
    transparent: true, opacity: 0.55, depthWrite: false });
  const ghostMesh = new THREE.Mesh(new THREE.BoxGeometry(S, S, S), ghostMat);
  const ghostXMat = new THREE.MeshBasicMaterial({ color: GHOST_BLUE,
    transparent: true, opacity: 0.28, depthTest: false, depthWrite: false });
  const ghostXMesh = new THREE.Mesh(new THREE.BoxGeometry(S, S, S), ghostXMat);
  ghostXMesh.renderOrder = 11; ghostMesh.add(ghostXMesh);
  // the rim is 12 thin boxes (0.05 thick); a second set with depthTest off
  // at 0.9 stays visible through the otter / carried crate, in the same colour
  const rimMat = new THREE.MeshBasicMaterial({ color: GHOST_BLUE });
  const rimXMat = new THREE.MeshBasicMaterial({ color: GHOST_BLUE,
    transparent: true, opacity: 0.9, depthTest: false, depthWrite: false });
  {
    const edges = [];
    for (const a of [-HALF, HALF]) for (const b of [-HALF, HALF]) {
      edges.push([[S, 0.05, 0.05], 0, a, b],
                 [[0.05, S, 0.05], a, 0, b],
                 [[0.05, 0.05, S], a, b, 0]);
    }
    for (const [mat, order] of [[rimMat, 11], [rimXMat, 12]])
      for (const [d, px, py, pz] of edges) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(d[0], d[1], d[2]), mat);
        m.position.set(px, py, pz); m.renderOrder = order; ghostMesh.add(m);
      }
  }
  ghostMesh.renderOrder = 10; ghostMesh.visible = false;
  scene.add(ghostMesh);
  const ghostSpot = { x: 0, y: 0, z: 0, yaw: 0, ok: false };
  let ghostHas = false, ghostClock = 0;
  // the world-level rest clock: sleepGuard's state + wake-with-reset helper
  const rest = { t: 0, ps: [] };
  const worldBodies = () => blocks.map(o => o.body);
  function wakeWorld() {                 // every crate wakes, clock back to 0
    wakeAll(worldBodies());
    rest.t = 0; rest.ps = [];
  }

  // hint at the bottom of the screen, bigger than 28 px as asked
  const hint = typeof document !== 'undefined' ? document.createElement('div') : null;
  if (hint) {
    hint.style.cssText = 'position:fixed;bottom:6%;left:0;right:0;text-align:center;' +
      'pointer-events:none;display:none;z-index:5;letter-spacing:.08em;color:#fff;' +
      'font:800 34px "Arial Rounded MT Bold","Hiragino Maru Gothic ProN",sans-serif;' +
      'text-shadow:-3px -3px 0 #4a3826,3px -3px 0 #4a3826,-3px 3px 0 #4a3826,' +
      '3px 3px 0 #4a3826,0 6px 14px rgba(40,30,10,.35);';
    document.body.appendChild(hint);
  }

  // ---- physics world: built once, after steps/tramps/solids exist ----
  async function initPhysics(props) {
    world = await createPhysWorld();
    addStaticProps(world, props);
    if (props.seesaw) {               // round 41: base static, plank kinematic
      addSeesawBase(world, props.seesaw);
      plank = addPlankBody(world, props.seesaw);
      ssProps = props.seesaw;
      lastPlankA = props.seesaw.ang0;
      plank.set(props.seesaw.ang0);   // first call places the plank
    }
    stepBoxes = (props.steps || []).map(st => ({ x: st.x, z: st.z,
                                                 half: st.half, top: st.topY }));
    for (const b of blocks) b.body = spawnBox(world, b.x, b.y + 0.01, b.z, 0);
  }

  // crate-local x/z of a world point (yaw frame only)
  function local(b, x, z) {
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
    const dx = x - b.cx, dz = z - b.cz;
    return { lx: c * dx - s * dz, lz: s * dx + c * dz };
  }

  // a crate with another crate resting on it is not grabbable
  function topped(b) {
    for (const o of blocks) {
      if (o === b || !o.body) continue;
      if (o.y < b.y + 1.0 || o.y > b.y + S + 0.35) continue;
      const { lx, lz } = local(b, o.cx, o.cz);
      if (Math.abs(lx) < 1.35 && Math.abs(lz) < 1.35) return true;
    }
    return false;
  }

  // nearest grabbable crate: within REACH of its surface, top of its stack
  function nearBox(pos) {
    let best = null, bd = REACH;
    for (const b of blocks) {
      if (!b.body || topped(b)) continue;
      const { lx, lz } = local(b, pos.x, pos.z);
      const hx = Math.max(0, Math.abs(lx) - HALF), hz = Math.max(0, Math.abs(lz) - HALF);
      const vy = Math.max(0, b.y - (pos.y + 1.3), pos.y - (b.y + S));
      const d = Math.hypot(Math.hypot(hx, hz), vy);
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }

  // ---- the placing rules: geometry, stability, ghost ----
  function tintMat(b) {
    b.g.material.color.setHex(b.tint === 'stay' ? 0xa9d9ff
                            : b.tint === 'tip' ? 0xffb469 : 0xffffff);
  }

  // the crate's footprint square in world (x, z), CCW
  function sqPoly(cx, cz, yaw) {
    const c = Math.cos(yaw), s = Math.sin(yaw), h = HALF, pts = [];
    for (const [lx, lz] of [[-h, -h], [h, -h], [h, h], [-h, h]])
      pts.push([cx + c * lx + s * lz, cz - s * lx + c * lz]);
    return pts;
  }
  // Sutherland–Hodgman: clip a convex polygon by another convex polygon
  function clipPoly(sub, clip) {
    let out = sub;
    for (let i = 0; i < clip.length && out.length; i++) {
      const A = clip[i], B = clip[(i + 1) % clip.length];
      const ex = B[0] - A[0], ez = B[1] - A[1];
      const res = [];
      for (let j = 0; j < out.length; j++) {
        const P = out[j], Q = out[(j + 1) % out.length];
        const pi = ex * (P[1] - A[1]) - ez * (P[0] - A[0]) >= -1e-9;
        const qi = ex * (Q[1] - A[1]) - ez * (Q[0] - A[0]) >= -1e-9;
        if (pi) res.push(P);
        if (pi !== qi) {
          const dx = Q[0] - P[0], dz = Q[1] - P[1];
          const den = ex * dz - ez * dx;
          if (Math.abs(den) > 1e-12) {
            const t = (ez * (P[0] - A[0]) - ex * (P[1] - A[1])) / den;
            res.push([P[0] + dx * t, P[1] + dz * t]);
          }
        }
      }
      out = res;
    }
    return out;
  }
  function inPoly(x, z, poly) {
    let inn = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], zi = poly[i][1], xj = poly[j][0], zj = poly[j][1];
      if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi)
        inn = !inn;
    }
    return inn;
  }

  // ground slope at (x, z) in degrees
  function groundSlope(x, z) {
    const e = 0.5;
    const gx = (height(x + e, z) - height(x - e, z)) / (2 * e);
    const gz = (height(x, z + e) - height(x, z - e)) / (2 * e);
    return Math.atan(Math.hypot(gx, gz)) * 180 / Math.PI;
  }

  // the crate whose top face is at ~topY under (x, z), or null
  function crateUnder(x, z, topY) {
    let best = null, bd = 0.15;
    for (const b of blocks) {
      if (b === carrying || !b.body || b.tilt >= 24) continue;
      if (Math.hypot(b.cx - x, b.cz - z) > 1.6 * S) continue;
      const d = Math.abs(b.cy + HALF * b.upY - topY);
      if (d > bd) continue;
      bd = d; best = b;
    }
    return best;
  }

  // will a crate at (x, z) with bottom ty and this yaw STAY? (blue vs orange)
  function stableAt(x, z, ty, yaw) {
    if (height(x, z) < 0.12 && !inFord(x, z)) return false; // sea / off-island; the ford is wade-able (round 43)
    if (Math.hypot(x - 66, z - 6) < pondR(x, z) && ty < 2.6) return false;
    if (groundSlope(x, z) > 24) return false;              // steep ground
    const placed = sqPoly(x, z, yaw);
    const sup = crateUnder(x, z, ty);
    if (!sup) return true;                                 // plain ground
    // the placed box's middle must sit in the overlap with the box below
    const ov = clipPoly(placed, sqPoly(sup.cx, sup.cz, sup.yaw));
    if (!ov.length || !inPoly(x, z, ov)) return false;
    // the column of crates below, top first
    const col = [sup];
    while (true) {
      const c = col[col.length - 1];
      const below = crateUnder(c.cx, c.cz, c.cy + HALF * c.upY);
      if (!below || col.includes(below)) break;
      col.push(below);
    }
    // top down: everything above each crate (placed one included) must have
    // its weight middle inside that crate's overlap with its own support
    for (let i = 0; i < col.length; i++) {
      let mx = x, mz = z, n = 1;
      for (let j = 0; j < i; j++) { mx += col[j].cx; mz += col[j].cz; n++; }
      mx /= n; mz /= n;
      const c = col[i], foot = sqPoly(c.cx, c.cz, c.yaw);
      const low = i + 1 < col.length ? col[i + 1] : null;
      const reg = low ? clipPoly(foot, sqPoly(low.cx, low.cz, low.yaw)) : foot;
      if (!inPoly(mx, mz, reg)) return false;
    }
    return true;
  }

  // trees / rocks / tall steps: the footprint square hits one of them
  function blockedSpot(x, z, bottom) {
    for (const s of solidList()) {
      const dx = Math.abs(x - s.x) - HALF, dz = Math.abs(z - s.z) - HALF;
      if (dx <= 0 && dz <= 0) return true;
      if (Math.hypot(Math.max(0, dx), Math.max(0, dz)) < s.r) return true;
    }
    for (const st of stepBoxes) {
      if (st.top > bottom + 0.25 &&
          Math.abs(x - st.x) < st.half + HALF - 0.05 &&
          Math.abs(z - st.z) < st.half + HALF - 0.05) return true;
    }
    return false;
  }

  // where F would really put it: the spot ahead, or the nearest free ring
  // spot around it; null when there is nowhere to put it
  function solveSpot(pos, yaw) {
    if (!world) return null;
    const bx = pos.x + Math.sin(yaw) * 1.3, bz = pos.z + Math.cos(yaw) * 1.3;
    const offs = [[0, 0]];
    for (let r = 0.4; r <= 3.01; r += 0.4)
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * Math.PI * 2;
        offs.push([Math.cos(a) * r, Math.sin(a) * r]);
      }
    for (const [ox, oz] of offs) {
      const x = bx + ox, z = bz + oz;
      let ty = placeTop(world, x, z);
      if (ty < -50) ty = height(x, z);
      if (blockedSpot(x, z, ty)) continue;   // not red — just move nearer
      return { x, z, y: ty, yaw, ok: stableAt(x, z, ty, yaw) };
    }
    return null;
  }

  // once per 0.1 s while carrying: move/colour the ghost, or hide it
  function refreshGhost(pos, yaw) {
    const spot = solveSpot(pos, yaw);
    if (!spot) { ghostHas = false; ghostMesh.visible = false; return; }
    ghostHas = true;
    ghostSpot.x = spot.x; ghostSpot.y = spot.y; ghostSpot.z = spot.z;
    ghostSpot.yaw = spot.yaw; ghostSpot.ok = spot.ok;
    ghostMesh.visible = true;
    ghostMesh.position.set(spot.x, spot.y + 0.02 + HALF, spot.z);
    ghostMesh.rotation.set(0, spot.yaw, 0);
    const c = spot.ok ? GHOST_BLUE : GHOST_ORANGE;
    ghostMat.color.setHex(c); ghostXMat.color.setHex(c);
    rimMat.color.setHex(c); rimXMat.color.setHex(c);
  }

  function grab(pos) {
    if (!world || carrying) return false;
    const b = nearBox(pos);
    if (!b) return false;
    removeBox(world, b.body); b.body = null;    // out of the Rapier world
    wakeWorld();                                 // stacks above lose support
    carrying = b; b.state = 'lift'; b.t = 0; b.sy = b.y;
    if (b.tint) { b.tint = null; tintMat(b); }  // back to plain wood in hand
    return true;
  }

  // put it down exactly where the ghost says. No spot anywhere -> nothing
  // happens, the crate stays in hand. The colour follows the prediction:
  // blue = it should stay, orange = it should tip; Rapier still decides.
  function place(pos, yaw) {
    if (!world || !carrying) return false;
    const spot = solveSpot(pos, yaw);
    if (!spot) { refreshGhost(pos, yaw); return false; }
    const b = carrying;
    b.body = spawnBox(world, spot.x, spot.y + 0.02, spot.z, spot.yaw);
    b.state = 'idle';
    b.tint = spot.ok ? 'stay' : 'tip'; b.px = spot.x; b.pz = spot.z;
    tintMat(b);
    carrying = null; ghostMesh.visible = false; ghostHas = false;
    wakeWorld();                                 // fresh drop, fresh clock
    return true;
  }

  // sea / pond / off the island -> recall. NOT trails, NOT trampolines.
  function badSpot(b) {
    if (b.y < -6) return true;                        // out of the world
    if (height(b.x, b.z) < 0.12 && !inFord(b.x, b.z)) return true; // sea / off-island, but not the ford (round 43)
    if (Math.hypot(b.x - 66, b.z - 6) < pondR(b.x, b.z) && b.y < 2.6) return true;
    return false;
  }

  // sunk-guard: if the crate's middle went below the ground here (sea and
  // pond excepted), set it back on the ground + 0.02, stopped. Returns true
  // when it moved, so the caller can re-read the body.
  function lift(b) {
    const g = height(b.x, b.z);
    if (g < 0.12) return false;                            // sea / off-island
    if (Math.hypot(b.x - 66, b.z - 6) < pondR(b.x, b.z)) return false; // pond
    if (b.cy >= g) return false;
    b.body.setTranslation({ x: b.cx, y: g + 0.02 + HALF, z: b.cz }, true);
    b.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    b.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    return true;
  }

  function sync(b) {
    b.g.position.set(b.cx, b.cy, b.cz);
    b.g.quaternion.copy(b.quat);
    b.g.scale.setScalar(b.state === 'recall' ? Math.max(0.001, b.t / RECALL_T) : 1);
  }

  // one fixed 1/120 s step: carry anim, the ghost (every 0.1 s), the Rapier
  // world, recall — all here. yaw is the otter's facing (for the ghost).
  function step(H, pos, yaw = 0) {
    if (carrying) {
      const b = carrying;
      if (b.state === 'lift') {              // over the head in 0.25 s
        b.t += H;
        const k = Math.min(1, b.t / LIFT_T), e = k * k * (3 - 2 * k);
        b.y = b.sy + (pos.y + CARRY_DY - b.sy) * e;
        if (k >= 1) b.state = 'held';
      } else b.y = pos.y + CARRY_DY;
      b.x = pos.x; b.z = pos.z; b.cx = pos.x; b.cz = pos.z;
      b.cy = b.y + HALF;
      b.quat.identity();
      ghostClock += H;                        // the rules re-check every 0.1 s
      if (ghostClock >= 0.1) { ghostClock = 0; refreshGhost(pos, yaw); }
    } else if (ghostMesh.visible) {
      ghostMesh.visible = false; ghostHas = false;
    }
    if (world) stepWorld(world);
    if (world) sleepGuard(worldBodies(), rest, H);  // all crates sleep together
    for (const b of blocks) {
      if (b === carrying) { sync(b); continue; }
      if (b.body) {
        const i = boxOf(b);
        if (lift(i)) boxOf(b);              // never sit under the ground
        if (b.tint === 'stay' && (b.tilt > 24 ||
            Math.hypot(b.cx - b.px, b.cz - b.pz) > 0.6)) {
          b.tint = 'tip'; tintMat(b);       // it tipped: orange, as promised
        }
        if (b.state === 'idle' && badSpot(i)) {
          removeBox(world, b.body); b.body = null;
          wakeWorld();                      // it left the world: wake + reset
          b.state = 'recall'; b.t = RECALL_T;
          if (b.tint) { b.tint = null; tintMat(b); }
        }
      } else if (b.state === 'recall') {
        b.t -= H;
        if (b.t <= 0) {                     // gone: back to its own spot
          b.x = b.hx; b.z = b.hz; b.y = height(b.hx, b.hz);
          b.body = spawnBox(world, b.hx, b.y + 0.01, b.hz, 0);
          b.state = 'idle';
          wakeWorld();                      // back in the world: wake + reset
        }
      }
      sync(b);
    }
  }

  function boxOf(b) {
    const t = b.body.translation(), r = b.body.rotation();
    b.quat.set(r.x, r.y, r.z, r.w);
    const upX = 2 * (r.x * r.y - r.z * r.w);
    const upY = 1 - 2 * (r.x * r.x + r.z * r.z);
    const upZ = 2 * (r.y * r.z + r.w * r.x);
    b.yaw = Math.atan2(2 * (r.w * r.y + r.x * r.z), 1 - 2 * (r.y * r.y + r.x * r.x));
    b.tilt = Math.acos(Math.max(-1, Math.min(1, upY))) * 180 / Math.PI;
    b.sleep = b.body.isSleeping();
    b.x = t.x - HALF * upX; b.y = t.y - HALF * upY; b.z = t.z - HALF * upZ;
    b.cx = t.x; b.cy = t.y; b.cz = t.z;
    b.upX = upX; b.upY = upY; b.upZ = upZ;
    return b;
  }

  // ---- the otter and the crates (otter motion stays OUT of Rapier) ----
  // highest surface at (x,z) with the feet near y: the ground, or a crate
  // top whose tilt is under 35 deg — the foot height is the tilted face's
  // height AT THAT PLACE. Past the face the otter simply falls.
  function groundY(x, z, y) {
    let h = height(x, z);
    for (const b of blocks) {
      if (!b.body || b.tilt >= STAND_TILT) continue;
      const { lx, lz } = local(b, x, z);
      if (Math.abs(lx) > HALF || Math.abs(lz) > HALF) continue;
      const tx = b.cx + HALF * b.upX, ty = b.cy + HALF * b.upY, tz = b.cz + HALF * b.upZ;
      const py = ty - (b.upX * (x - tx) + b.upZ * (z - tz)) / b.upY;
      if (py <= y + 0.35 && py > h) h = py;
    }
    return h;
  }

  // horizontal shove out of a crate, in the crate's own yaw frame. A falling
  // or rolling crate that overlaps the body pushes the otter aside.
  function pushOut(b, pos, pr) {
    const { lx, lz } = local(b, pos.x, pos.z);
    const ox = HALF + pr - Math.abs(lx), oz = HALF + pr - Math.abs(lz);
    if (ox <= 0 || oz <= 0) return;
    let nlx = lx, nlz = lz;
    if (ox < oz) nlx = (lx >= 0 ? 1 : -1) * (HALF + pr);
    else nlz = (lz >= 0 ? 1 : -1) * (HALF + pr);
    // back to world: dx = c*lx + s*lz, dz = -s*lx + c*lz
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
    pos.x = b.cx + c * nlx + s * nlz;
    pos.z = b.cz - s * nlx + c * nlz;
  }

  // crate sides are solid from outside (the crate's own rectangle)
  function blockSides(pos, pr = 0.3) {
    for (const b of blocks) {
      if (!b.body) continue;
      const topHi = b.cy + HALF;
      if (pos.y >= topHi - 0.25 || pos.y + 1.3 <= b.cy - HALF) continue;
      pushOut(b, pos, pr);
    }
  }

  // only moving (awake) crates shove: a falling crate pushes the body aside
  function rimSlide(H, pos) {
    for (const b of blocks) {
      if (!b.body || b.sleep) continue;
      const topHi = b.cy + HALF;
      if (pos.y >= topHi - 0.25 || pos.y + 1.3 <= b.cy - HALF) continue;
      pushOut(b, pos, 0.3);
    }
  }

  function hintText(pos, active) {
    if (!hint) return;
    const txt = carrying ? 'F で おく' : active && nearBox(pos) ? 'F で もつ' : null;
    hint.style.display = txt ? 'block' : 'none';
    if (txt) hint.textContent = txt;
  }

  function state() {
    return blocks.map(b => ({ x: +b.x.toFixed(2), y: +b.y.toFixed(2),
                              z: +b.z.toFixed(2), held: b === carrying,
                              yaw: +(b.yaw * 180 / Math.PI).toFixed(1),
                              tilt: +b.tilt.toFixed(1), sleep: b.sleep }));
  }

  // inspector: put crate #i at (x, y = bottom height, z), yaw in RADIANS
  // (same as getState's physics yaw) — used by the headless checks
  function lookBox(i, x, y, z, yaw) {
    const b = blocks[i];
    if (!b || !world) return;
    if (carrying === b) carrying = null;
    removeBox(world, b.body); b.body = null;
    b.body = spawnBox(world, x, y, z, yaw);
    b.state = 'idle'; b.t = 0;
    wakeWorld();
  }

  // the ghost for window.__game.getState(): {x, y (bottom), z, yaw (deg),
  // ok} while carrying and a spot exists, else null
  function ghostState() {
    if (!carrying || !ghostHas) return null;
    return { x: +ghostSpot.x.toFixed(2), y: +(ghostSpot.y + 0.02).toFixed(2),
             z: +ghostSpot.z.toFixed(2),
             yaw: +(ghostSpot.yaw * 180 / Math.PI).toFixed(1),
             ok: ghostSpot.ok };
  }

  return { list: blocks, held: () => !!carrying, grab, place, step, initPhysics,
           groundY, rimSlide, blockSides, hintText, state, lookBox, ghostState,
           setPlank: a => {
             if (!plank) return;
             // round 42: the plank only reports its next 1/120 s rotation;
             // when the angle changes (it starts moving), wake the sleeping
             // crates resting on it so they ride instead of being passed through
             if (ssProps && a !== lastPlankA) wakePlankRiders(worldBodies(), ssProps, a);
             lastPlankA = a;
             plank.set(a);
           }, wake: wakeWorld };
}
