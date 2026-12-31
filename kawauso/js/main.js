import * as THREE from 'three';
import { createGround, height, TOWER_POS } from './ground.js';
import { createSkyAndSea } from './sea.js';
import { createOtter } from './otter.js';
import { createTower } from './tower.js';
import { createFlora } from './flora.js';
import { createForest } from './place-forest.js';
import { createCove } from './place-cove.js';
import { createField } from './place-field.js';
import { createRockTerrace } from './place-rocks.js';
import { createFalls } from './place-falls.js';
import { createTrampolines } from './tramp.js';
import { createBlocks } from './block.js';
import { createSteps } from './step.js';
import { createTrail } from './trail.js';
import { createSeesaw } from './seesaw.js';
import { createBells } from './bell.js';
import { createCrabs } from './crab-ai.js';
import { resolveSolid, solidList } from './solid.js';
import { inFord, stoneTop, createFord } from './ford.js';

// round 43: inside the ford the otter may wade — height <= 0.12 only blocks
// outside the crossing; the sea and every other river stay out as before
const canWalk = (x, z) => height(x, z) > 0.12 || inFord(x, z);

// round 43: highest surface under the feet — terrain (which may dip to the
// ford bed at -0.22), a crate top, a step top, a plank top, or a ford stone.
// seesaw.groundY returns 0 for "no plank here"; that 0 would clamp the feet
// up to the waterline inside the ford, so the plank term is skipped there
// (no plank crosses the ford). stoneTop returns -Infinity off a stone.
function footY(x, z, y) {
  let h = height(x, z);
  const bg = blocks.groundY(x, z, y); if (bg > h) h = bg;
  const sg = steps.groundY(x, z, y); if (sg > h) h = sg;
  const st = stoneTop(x, z, y);      if (st > h) h = st;
  if (!inFord(x, z)) { const sw = seesaw.groundY(x, z, y); if (sw > h) h = sw; }
  return h;
}

// ---- renderer / scene / camera ----
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.getElementById('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
  58, window.innerWidth / window.innerHeight, 0.1, 900);

// ---- world ----
const ground = createGround();
scene.add(ground.mesh);
const sky = createSkyAndSea(scene, ground.heightTexture);
const tower = createTower(scene);
const flora = createFlora(scene);
const forest = createForest(scene); // palm forest at (0,58); registers trunk solids
const cove = createCove(scene);    // shell cove at (-30,80); after flora/forest so no existing random draw shifts
const field = createField(scene);  // meadow everywhere else; after the cove for the same reason
const rockTerrace = createRockTerrace(scene); // rock terrace at (58,62); own seed 8209, after field for the same reason
const falls = createFalls(scene, ground.heightTexture); // pond + waterfall at (66,6); own seed 9103, same reason
const trampSys = createTrampolines(scene); // round 18: three trampolines (beach / clearing / terrace)
const blocks = createBlocks(scene);        // round 19: three carryable crates at the clearing rim
const steps = createSteps(scene);          // round 20: three tall rock steps + gold shells
const trail = createTrail(scene);          // round 33: prints + glow dots, trail -> tramp 3 -> mid step
const seesaw = createSeesaw(scene, steps.list); // round 39: seesaw + crane at (50,22); its step joins steps.list
createFord(scene);                  // round 43: the ford's four flat stones (visual only, no rnd() draws)
// round 28: the crates' Rapier world — ground trimesh, trunk cylinders, step
// pillars, trampoline cylinders. Loaded once at start; fixed 1/120 s steps
// run inside updatePlay's substep loop, so any draw rate gives the same result.
await blocks.initPhysics({ steps: steps.list, tramps: trampSys.list, solids: solidList(),
                           seesaw: seesaw.phys() }); // round 41: base + plank bodies
const bells = createBells(scene);          // round 22: three bells + tower door + goal
const crabs = createCrabs(scene, () => blocks.state(), () => pos); // round 34: four crabs at their nests; round 35: otter pos for leg culling
const otter = createOtter();
scene.add(otter.group);

// ---- round 21: trees right in front of the play camera don't draw ----
// Trunks and fronds closer than 3.0 are discarded per-fragment inside the
// tree materials (the meshes themselves stay, and their shadows are kept).
// Only the normal play camera culls — the title frame and the look views are
// untouched (uCull stays 0 there).
const treeCullUni = { uCam: { value: new THREE.Vector3() }, uCull: { value: 0 } };
{
  const mats = new Set();
  scene.traverse(o => {
    if (o.isMesh && /-trunk$|-crown$|-canopy$/.test(o.name || '')) mats.add(o.material);
  });
  mats.forEach(m => {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uCam = treeCullUni.uCam;
      sh.uniforms.uCull = treeCullUni.uCull;
      sh.vertexShader = 'varying vec3 vTreeW;\n' + sh.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 tw = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          tw = instanceMatrix * tw;
        #endif
        vTreeW = ( modelMatrix * tw ).xyz;`);
      sh.fragmentShader =
        'uniform vec3 uCam;\nuniform float uCull;\nvarying vec3 vTreeW;\n' +
        sh.fragmentShader.replace('#include <dithering_fragment>',
          '#include <dithering_fragment>\n if (uCull > 0.5 && distance(vTreeW, uCam) < 3.0) discard;');
    };
    m.customProgramCacheKey = () => 'treecull';
    m.needsUpdate = true;
  });
}

const CX0 = 0, CZ0 = 58;  // forest centre (clearing), for view 11
const SPAWN = { x: -8, z: 14 };
const pos = otter.group.position;
pos.set(SPAWN.x, height(SPAWN.x, SPAWN.z), SPAWN.z);
let yaw = -1.0; // body angled so the long tail shows; head turns back to camera
otter.group.rotation.y = yaw;

// ---- title camera setup (otter left-front, tower back-right) ----
const TITLE_POS = new THREE.Vector3(-7.29, 0, 19.98);
TITLE_POS.y = height(-7.29, 19.98) + 2.3;
// look point raised by 0.5 so the tower roof AND flag sit clear of the top
// edge (flag top ~ndc y 0.82; the otter stays well inside the frame)
const TITLE_LOOK = new THREE.Vector3(-5.51, height(-8, 14) + 2.0, 10.14);
// high aerial: the WHOLE widened island in frame — looked at from the old
// direction, pulled back to ~170 from the new land's middle (~x 22, z 36);
// verified in tools/landcheck: every land point inside the frame even at 1:1
const OVER_POS = new THREE.Vector3(100.8, 102.5, 146.4);
const OVER_LOOK = new THREE.Vector3(22, 0, 36);

// lookout views 11..14: from 16 away from the spot, on the far side from the
// tower, 7 above the ground there, looking back at the spot
const LOOKOUTS = {
  12: [-30, 80], // inlet
  13: [52, 62],  // rock steps
  14: [66, 6],   // pool
};

let phase = 'title';       // title | toPlay | play
let view = 4;              // 4 = normal; 1..3, 10..14 override (text hidden)
let poseOverride = null;
let vy = 0, grounded = true, moving = false;
let fallApex = 0, fromTramp = false, camPull = 0; // trampoline bounce state
let camLift = 0;         // round 21: extra camera height over slopes, smoothed
let camEdge = 0;         // round 24: rim/slope-foot lift, smoothed over 0.3 s
let avSm = null;         // round 30: smoothed camera spot when a tower/rock pulls it in
let camDt = 1 / 60;      // round 30: last frame dt, for the 0.2 s avoidance ease
let camDist = 6.5;       // round 22: chase distance — pulls in to 3.5 below slopes
let carryCamT = 0;       // round 31: 0..1 carry-camera ease, 0.35 s in, 0.5 s back
let camOffR = 3.4, camOffU = 0.8; // round 32: eased carry offset (right / up)
let towerLookT = 0;      // round 22: ring cutscene — camera looks at the tower
let goal = false, goalT = 0, goalTime = 0, playT0 = 0; // round 22: the goal
const goalCam = new THREE.Vector3(); // round 23: front-of-door goal camera spot
let camYaw = yaw;          // where the CAMERA looks — its own number, not the body yaw
let speedMag = 0, moveDist = 0;
let landT = 0, jumpBuf = 0, coyoteUntil = -1, prevSpace = false, physAcc = 0;
let mouseSpin = 0, dragging = false, prevF = false;
let stun = null;   // round 36: the hit bounce-flight {t, sx, sz, x, z, sy, dx, dz}
let dizzyT = 0;    // round 36: > < eyes + shells circling the head (1.2 s)
let invulnT = 0;   // round 36: after a hit no crab lands one; body blinks (1.5 s)
const keys = {};
const clock = new THREE.Clock();

// run / jump tuning: 6 m/s reached within 0.15 s; jump 1.8 high under g = 20
const RUN_SPEED = 6, GRAV = 20, JUMP_V = Math.sqrt(2 * GRAV * 1.8);
const CAM_BACK = 6.5, CAM_TAN = Math.tan(THREE.MathUtils.degToRad(18));

// round 22 fix 9: camera solve for a given back distance — position plus the
// lift needed so the camera→FEET line clears the terrain (the whole body
// stays visible; judging the head line alone let the body hide in hills)
function solveCam(back) {
  const out = new THREE.Vector3(
    pos.x - Math.sin(camYaw) * back, 0, pos.z - Math.cos(camYaw) * back);
  out.y = pos.y + 1.3 + back * CAM_TAN;
  out.y = Math.max(out.y, height(out.x, out.z) + 0.6);
  const camLook = new THREE.Vector3(pos.x, pos.y + 1.3, pos.z);
  steps.camAvoid(out, camLook);
  bigAvoid(out, camLook); // round 30: tower / big rocks between camera and otter
  const fy = pos.y + 0.15;
  let need = Math.max(0, height(out.x, out.z) + 0.6 - out.y);
  for (let i = 1; i <= 24; i++) {
    const t = i / 25;
    const g = height(out.x + (pos.x - out.x) * t, out.z + (pos.z - out.z) * t);
    const lineY = out.y + (fy - out.y) * t;
    if (g > lineY - 0.15) need = Math.max(need, (g + 0.15 - lineY) / (1 - t));
  }
  return { out, need };
}

const smooth = t => t * t * (3 - 2 * t);
function lerpAngle(a, b, k) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}

const tmpV = new THREE.Vector3();
const camTmpA = new THREE.Vector3(), camTmpB = new THREE.Vector3(); // round 31
const headW = new THREE.Vector3();
otter.head.getWorldPosition(headW);

function playCam(out, look) {
  const fx = Math.sin(camYaw), fz = Math.cos(camYaw);
  const back = CAM_BACK + camPull * 1.8; // a 11.5 bounce eases the camera back
  out.set(pos.x - fx * back, 0, pos.z - fz * back);
  look.set(pos.x, pos.y + 1.3, pos.z);
  out.y = look.y + back * CAM_TAN;                       // 18° down onto the otter
  out.y = Math.max(out.y, height(out.x, out.z) + 0.6);   // never below ground + 0.6
  steps.camAvoid(out, look);                             // a step in between: move the camera in
  bigAvoid(out, look);                                   // round 30: tower / big rocks too
}

// round 31: is a camera spot inside a trunk, a rock or the tower? (solidList
// radii already carry trunk radius + 0.35; the tower is an r 2.4 cylinder)
function camBlocked(x, z, y) {
  for (const s of solidList()) {
    if (Math.hypot(x - s.x, z - s.z) < s.r + 0.3 && y < height(s.x, s.z) + 4.5) return true;
  }
  return Math.hypot(x - TOWER_POS.x, z - TOWER_POS.z) < 2.7 &&
         y < height(TOWER_POS.x, TOWER_POS.z) + 8;
}

// round 30: the tower (a r 2.4 cylinder) and the big rocks (solidList entries
// with r > 0.8 — terrace/cliff rocks etc.) can swallow the play camera when
// the otter stands right beside them (the screen goes one flat colour). When
// the otter→camera segment passes through one, the camera moves in to 0.3 in
// front of it; it never comes closer than 2.2 to the otter, and where that
// clamp would bite it lifts instead. Flat open ground crosses nothing, so its
// look is unchanged. The pulled-in spot eases over ~0.2 s (avSm / camDt).
function blockAt(lx, ly, lz, dx, dy, dz, cx, cz, r, y0, y1) {
  // entry parameter (0..1) of the segment inside a vertical cylinder, or -1
  const px = lx - cx, pz = lz - cz;
  const a = dx * dx + dz * dz;
  let t0 = 0, t1 = 1;
  if (a > 1e-12) {
    const b = 2 * (px * dx + pz * dz), c = px * px + pz * pz - r * r;
    const disc = b * b - 4 * a * c;
    if (disc < 0) return -1;
    const sq = Math.sqrt(disc);
    let ta = (-b - sq) / (2 * a), tb = (-b + sq) / (2 * a);
    if (ta > tb) { const t = ta; ta = tb; tb = t; }
    t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
    if (t0 > t1) return -1;
  } else if (px * px + pz * pz > r * r) return -1;
  if (Math.abs(dy) > 1e-9) {
    let ta = (y0 - ly) / dy, tb = (y1 - ly) / dy;
    if (ta > tb) { const t = ta; ta = tb; tb = t; }
    t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
    if (t0 > t1) return -1;
  } else if (ly < y0 || ly > y1) return -1;
  return (t0 <= 0 || t0 >= 1) ? -1 : t0;
}

function bigAvoid(out, look) {
  const dx = out.x - look.x, dy = out.y - look.y, dz = out.z - look.z;
  const len = Math.hypot(dx, dy, dz) || 1e-6;
  const lenH = Math.hypot(dx, dz) || 1e-6;
  const bs = []; // blockers between: the tower + every solid with r > 0.8
  { // the tower: r 2.4 cylinder, base skirt to flag
    const gy = height(TOWER_POS.x, TOWER_POS.z) - 0.25;
    bs.push({ x: TOWER_POS.x, z: TOWER_POS.z, r: 2.4, y0: gy, y1: gy + 7.7 });
  }
  for (const s of solidList()) {
    if (s.r <= 0.8) continue;
    const gy = height(s.x, s.z);
    bs.push({ x: s.x, z: s.z, r: s.r, y0: gy - 1, y1: gy + 3.5 });
  }
  let best = -1;
  for (const b of bs) {
    const t = blockAt(look.x, look.y, look.z, dx, dy, dz, b.x, b.z, b.r, b.y0, b.y1);
    if (t >= 0 && (best < 0 || t < best)) best = t;
  }
  if (best < 0) { // no blocker: ease any previous pull back out
    if (avSm) {
      avSm.lerp(out, 1 - Math.exp(-camDt / 0.2));
      if (avSm.distanceTo(out) < 0.02) avSm = null; else out.copy(avSm);
    }
    return;
  }
  // pull in to 0.3 in front of the blocker; the horizontal distance to the
  // otter never drops below 2.2 (kMin). When the pull would break that, the
  // camera stays at 2.2 and lifts until the otter→camera line clears (≤ 8).
  const kPull = best - 0.3 / len;
  const kMin = 2.2 / lenH;
  const k = Math.max(kPull, kMin);
  const p = new THREE.Vector3(look.x + dx * k, look.y + dy * k, look.z + dz * k);
  if (kPull < kMin) {
    let lift = 8;
    for (let l = 0.5; l <= 8 + 1e-9; l += 0.5) {
      const dyL = dy * k + l;
      let hit = false;
      for (const b of bs) {
        if (blockAt(look.x, look.y, look.z, dx, dyL, dz, b.x, b.z, b.r, b.y0, b.y1) >= 0) { hit = true; break; }
      }
      if (!hit) { lift = l; break; }
    }
    p.y = look.y + dy * k + lift;
  }
  p.y = Math.max(p.y, height(p.x, p.z) + 0.6);
  if (!avSm) avSm = p.clone();
  else avSm.lerp(p, 1 - Math.exp(-camDt / 0.2));
  out.copy(avSm);
}

// round 24: on a high rim or the foot of a slope the ground ends up right
// under the camera (< 1.6 below it) and the bottom of the frame fills with
// rock/dirt. Lift the camera (at most 5) until every terrain point in the
// cone right in front of it (≤1.5 m out, ±0.75 m across) projects under the
// bottom-quarter line (the −0.5 NDC boundary, 15.5° below the view axis).
// Flat ground never triggers (clearance is ~3.4 there), so its look is
// unchanged. Verified with tools/edgecam24.mjs (200 spots × 4 orientations).
const EDGE_BND = Math.atan(0.5 * Math.tan(THREE.MathUtils.degToRad(29)));
function edgeLift(out) {
  if (out.y - height(out.x, out.z) >= 1.6) return 0;
  const fx = Math.sin(camYaw), fz = Math.cos(camYaw);
  const lookY = pos.y + 1.3;
  const D = Math.hypot(pos.x - out.x, pos.z - out.z);
  let lift = 0;
  for (let it = 0; it < 5; it++) {
    const bnd = Math.atan2(out.y + lift - lookY, D) + EDGE_BND;
    let need = 0;
    for (const d of [0.5, 0.75, 1, 1.25, 1.5]) {
      for (const side of [-0.75, -0.375, 0, 0.375, 0.75]) {
        const g = height(out.x + fx * d - fz * side, out.z + fz * d + fx * side);
        need = Math.max(need, g + d * Math.tan(bnd) - out.y);
      }
    }
    lift = Math.min(Math.max(0, Math.max(lift, need)), 5); // lift at most 5
  }
  return lift;
}

function applyCamera(t, dt) {
  camDt = dt; // round 30: bigAvoid eases over 0.2 s with this
  if (phase !== 'play') { camLift = 0; camEdge = 0; }
  treeCullUni.uCam.value.copy(camera.position);
  treeCullUni.uCull.value = (phase !== 'title' && view === 4) ? 1 : 0;
  if (view === 1 || (phase === 'title' && view === 4)) {
    camera.position.copy(TITLE_POS);
    camera.position.x += Math.sin(t * 0.25) * 0.15;
    camera.position.y += Math.sin(t * 0.4) * 0.08;
    camera.lookAt(TITLE_LOOK);
  } else if (view === 2) {
    otter.head.getWorldPosition(tmpV);
    camera.position.set(
      tmpV.x + Math.sin(yaw) * 1.9 + Math.cos(yaw) * 0.7,
      tmpV.y + 0.3,
      tmpV.z + Math.cos(yaw) * 1.9 - Math.sin(yaw) * 0.7);
    camera.lookAt(tmpV);
  } else if (view === 3) {
    camera.position.copy(OVER_POS);
    camera.lookAt(OVER_LOOK);
  } else if (view === 11) {
    // forest: from the clearing rim (tower side), a little above otter eye
    // height (1.3), looking toward the tower
    const dx = TOWER_POS.x - CX0, dz = TOWER_POS.z - CZ0;
    const L11 = Math.hypot(dx, dz);
    const cx = CX0 + (dx / L11) * 5, cz = CZ0 + (dz / L11) * 5;
    camera.position.set(cx, height(cx, cz) + 1.5, cz);
    camera.lookAt(TOWER_POS.x, height(TOWER_POS.x, TOWER_POS.z) + 4, TOWER_POS.z);
  } else if (view === 14) {
    // pond + waterfall from the southwest: whole fall in frame
    camera.position.set(56.1, height(56.1, 18.5) + 5.6, 18.5);
    camera.lookAt(66.4, 3.4, 2.8);
  } else if (LOOKOUTS[view]) {
    const [sx, sz] = LOOKOUTS[view];
    const dx = sx - TOWER_POS.x, dz = sz - TOWER_POS.z;
    const L = Math.hypot(dx, dz) || 1;
    const cx = sx + (dx / L) * 16, cz = sz + (dz / L) * 16;
    camera.position.set(cx, height(cx, cz) + 7, cz);
    camera.lookAt(sx, height(sx, sz), sz);
  } else if (view === 10) {
    // flora inspection: one flower cluster sits centred in the frame with
    // several large tufts around it (tuned in tools/survey7c: cluster ~5%
    // off centre, ~60% of frame height, 9 big central tufts)
    const F = flora.heroFlora;
    const cx = F.x + 0.55, cz = F.z + 0.90;
    camera.position.set(cx, height(cx, cz) + 0.50, cz);
    camera.lookAt(F.x, F.y + 0.30, F.z);
  } else if (view === 7 || view === 8) {
    // rock inspection: 7 = big rock cluster up close, 8 = sea rock up close
    const R = view === 7 ? flora.heroCluster : flora.heroSea;
    if (view === 7) {
      camera.position.set(R.x + 3.2, R.y + 1.8, R.z + 4.2);
      camera.lookAt(R.x, R.y + 0.3, R.z);
    } else {
      camera.position.set(R.x + 2.3, R.y + 1.4, R.z + 2.7);
      camera.lookAt(R.x, R.y + 0.1, R.z);
    }
  } else if (view === 5 || view === 6 || view === 9) {
    // tree inspection: 5 = big tree root-to-top, 6 = palm, 9 = up close at trunk/leaves
    const B = view === 6 ? flora.heroPalm : flora.heroBig;
    if (view === 5) {
      camera.position.set(B.x + 3.3, B.y + 2.7, B.z + 4.3);
      camera.lookAt(B.x, B.y + 2.7, B.z);
    } else if (view === 6) {
      // palm inspection: frame the whole tree, root to frond tips
      const R = flora.heroPalmR || 3.2;
      const vF = THREE.MathUtils.degToRad(camera.fov) * 0.5;
      const hF = Math.atan(Math.tan(vF) * camera.aspect);
      const d = (R * 1.25) / Math.sin(Math.min(vF, hF));
      camera.position.set(B.x + d * 0.5, B.y + R * 0.5, B.z + d * 0.8);
      camera.lookAt(B.x, B.y + R * 0.45, B.z);
    } else {
      camera.position.set(B.x + 1.2, B.y + 1.1, B.z + 1.7);
      camera.lookAt(B.x - 0.2, B.y + 3.4, B.z - 0.2);
    }
  } else if (phase === 'toPlay') {
    const k = smooth(Math.min(1, (t - toPlayT0) / 2.0));
    const look = new THREE.Vector3();
    playCam(tmpV, look);
    const cp = camera.position;
    cp.set(
      TITLE_POS.x + (tmpV.x - TITLE_POS.x) * k,
      TITLE_POS.y + (tmpV.y - TITLE_POS.y) * k,
      TITLE_POS.z + (tmpV.z - TITLE_POS.z) * k);
    camera.lookAt(
      TITLE_LOOK.x + (pos.x - TITLE_LOOK.x) * k,
      TITLE_LOOK.y + (pos.y + 1.3 - TITLE_LOOK.y) * k,
      TITLE_LOOK.z + (pos.z - TITLE_LOOK.z) * k);
    cp.y = Math.max(cp.y, height(cp.x, cp.z) + 0.8); // never under the sand
    if (k >= 1) phase = 'play';
  } else if (towerLookT > 0 && phase === 'play') {
    // round 23: a bell was rung — show the tower from right beside it (the
    // bell may be far away and the forest hides it): 9 out from the door
    // face, 2.5 above the door top, looking at the tower's middle. The
    // windows/door face the beach side, which is the clear side (checked
    // with tools/towercam23.mjs — no trunk or crown between).
    const dx = bells.doorFront.x - TOWER_POS.x, dz = bells.doorFront.z - TOWER_POS.z;
    const L = Math.hypot(dx, dz) || 1;
    const cx = TOWER_POS.x + dx / L * 9, cz = TOWER_POS.z + dz / L * 9;
    const baseY = height(TOWER_POS.x, TOWER_POS.z) - 0.25;
    tmpV.set(cx, Math.max(baseY + 1.4 + 2.5, height(cx, cz) + 0.6), cz);
    camera.position.copy(tmpV);
    camera.lookAt(TOWER_POS.x, baseY + 4.0, TOWER_POS.z); // the tower's middle
  } else if (goal && phase === 'play') {
    // round 23: the goal — camera swings round to the front of the door
    // (round 24: 7.5 out, height 1.2): the otter's face (turned to camera),
    // the open door and the tower all in frame; the goal texts sit above it
    camera.position.lerp(goalCam, 1 - Math.exp(-3.0 * dt));
    camera.position.y = Math.max(camera.position.y,
      height(camera.position.x, camera.position.z) + 0.4);
    const lk = otter.head.getWorldPosition(new THREE.Vector3());
    camera.lookAt(lk.x, lk.y, lk.z); // round 24: level with the head — the feet
    // stay above the bottom text (tools/goalcam24.mjs)
  } else {
    const lk = otter.head.getWorldPosition(new THREE.Vector3());
    // round 22 fix 9: the camera→FEET line must clear the terrain; lifting
    // alone is not always enough, so below steep ground the camera moves in
    // from 6.5 to 3.5. Both ease over ~0.25 s.
    const camTarget = solveCam(6.5).need > 2.0 ? 3.5 : 6.5;
    camDist += (camTarget - camDist) * (1 - Math.exp(-dt / 0.25));
    const s = solveCam(camDist);
    camLift += (s.need - camLift) * (1 - Math.exp(-dt / 0.25));
    camEdge += (edgeLift(s.out) - camEdge) * (1 - Math.exp(-dt / 0.3)); // round 24
    tmpV.copy(s.out);
    tmpV.y += camLift + camEdge;
    // round 31 (moved here from playCam — playCam only runs for the 2 s
    // title→play swing, so the carry camera never showed while playing):
    // while carrying, ease over 0.35 s to 3.4 right / 0.8 up from the spot
    // (round 32: 2.6 → 3.4), looking at the midpoint of the otter and the
    // placing spot (+0.8 up). Right blocked? left; both blocked? up 2.5.
    // The side/up values themselves ease over 0.35 s (round 32), so a
    // blocked-side switch never flings the camera across. camYaw untouched.
    let lookPt = lk;
    if (carryCamT > 0) {
      const e = smooth(carryCamT);
      const fx = Math.sin(camYaw), fz = Math.cos(camYaw);
      const rx = -fz, rz = fx;                     // screen right, as movement uses
      let offR = 3.4, offU = 0.8;
      if (camBlocked(tmpV.x + rx * offR, tmpV.z + rz * offR, tmpV.y + offU)) {
        offR = -3.4;
        if (camBlocked(tmpV.x + rx * offR, tmpV.z + rz * offR, tmpV.y + offU)) {
          offR = 0; offU = 2.5;
        }
      }
      const kSide = Math.min(1, dt / 0.35);       // 0.35 s side/up ease
      camOffR += (offR - camOffR) * kSide;
      camOffU += (offU - camOffU) * kSide;
      camTmpA.set(tmpV.x + rx * camOffR, tmpV.y + camOffU, tmpV.z + rz * camOffR);
      tmpV.lerp(camTmpA, e);
      const g = blocks.ghostState();
      if (g) {
        camTmpB.set((pos.x + g.x) / 2, (pos.y + g.y) / 2 + 0.8, (pos.z + g.z) / 2);
        lookPt = lk.lerp(camTmpB, e);
      }
      // after the shift the usual rules still hold: no trees / rocks / tower /
      // high steps in between, and never below the ground
      steps.camAvoid(tmpV, lookPt);
      bigAvoid(tmpV, lookPt);
      tmpV.y = Math.max(tmpV.y, height(tmpV.x, tmpV.z) + 0.6);
    }
    // frame-rate independent chase, no cap (round 32): the old 0.25-per-1/60 s
    // cap applied to the whole camera and made the return from the tower look
    // or a fresh start take ~4 s; the plain 1 − exp(−7 dt) chase is back.
    // Slowness while carrying comes only from the eased offset below.
    camTmpB.copy(tmpV).sub(camera.position).multiplyScalar(1 - Math.exp(-7 * dt));
    camera.position.add(camTmpB);
    camera.position.y = Math.max(camera.position.y,
      height(camera.position.x, camera.position.z) + 0.6);
    camera.lookAt(lookPt);
  }
}

let toPlayT0 = 0, toPlayYaw0 = 0, toPlayYaw1 = 0;
function startPlay() {
  if (phase !== 'title') return;
  phase = 'toPlay';
  toPlayT0 = clock.getElapsedTime();
  toPlayYaw0 = yaw;
  // over the next 2 s the otter turns down the trail toward the tower and
  // the camera swings round behind it — path and tower flag join the frame
  toPlayYaw1 = Math.atan2(TOWER_POS.x - pos.x, TOWER_POS.z - pos.z);
  document.body.classList.add('playing');
}

function updateToPlay(t) {
  const k = smooth(Math.min(1, (t - toPlayT0) / 2.0));
  yaw = lerpAngle(toPlayYaw0, toPlayYaw1, k);
  camYaw = yaw;
  pos.y = height(pos.x, pos.z);
  otter.group.rotation.y = yaw;
  if (k >= 1) { phase = 'play'; coyoteUntil = -1; jumpBuf = 0; playT0 = t; }
}

// ---- input ----
window.addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code === 'Enter') { if (goal) location.reload(); else startPlay(); }
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code))
    e.preventDefault();
});
window.addEventListener('keyup', e => { keys[e.code] = false; });

// hold left/right mouse button and drag to spin the camera
window.addEventListener('mousedown', e => { if (e.button === 0 || e.button === 2) dragging = true; });
window.addEventListener('mouseup', e => { if (e.button === 0 || e.button === 2) dragging = false; });
window.addEventListener('mousemove', e => {
  if (dragging && phase === 'play') mouseSpin += (e.movementX || 0) * 0.005;
});
window.addEventListener('contextmenu', e => e.preventDefault());

function updatePlay(dt) {
  towerLookT = Math.max(0, towerLookT - dt);
  const frozen = towerLookT > 0 || goalT > 0; // cutscene / goal hop: no input
  const f = frozen ? 0 : (keys.ArrowUp || keys.KeyW ? 1 : 0) - (keys.ArrowDown || keys.KeyS ? 1 : 0);
  const s = frozen ? 0 : (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0);
  moving = f !== 0 || s !== 0;
  const carry = blocks.held();             // carrying: slower, lower jump
  const runSpeed = carry ? 4 : RUN_SPEED;

  // camera spin: Q/E and mouse drag; it trails the body only while driving
  // forward — holding down/back never swings it round
  if (keys.KeyQ) camYaw += 2.0 * dt;
  if (keys.KeyE) camYaw -= 2.0 * dt;
  camYaw += mouseSpin; mouseSpin = 0;

  // movement comes from the CAMERA: up = screen-far, down = screen-near,
  // left/right = screen left/right; holding a key walks straight ahead
  const fx = Math.sin(camYaw), fz = Math.cos(camYaw);
  const rx = -fz, rz = fx; // screen right = forward x up
  if (stun) { speedMag = 0; moveDist = 0; }   // round 36: no control in flight
  else if (moving) {
    const mx = fx * f + rx * s, mz = fz * f + rz * s;
    const len = Math.hypot(mx, mz) || 1;
    const desired = Math.atan2(mx / len, mz / len);
    yaw = lerpAngle(yaw, desired, 1 - Math.exp(-10 * dt));
    speedMag = Math.min(runSpeed, speedMag + (runSpeed / 0.15) * dt);
    const ox = pos.x, oz = pos.z;
    const nx = pos.x + (mx / len) * speedMag * dt;
    const nz = pos.z + (mz / len) * speedMag * dt;
    if (canWalk(nx, nz)) { pos.x = nx; pos.z = nz; }               // the sea stays out; the ford may be waded
    else if (canWalk(nx, pos.z)) pos.x = nx;
    else if (canWalk(pos.x, nz)) pos.z = nz;
    resolveSolid(pos, 0.3);                                       // trunks push us out
    trampSys.blockRims(pos, 0.3);                                 // tramp rims are solid from the side
    blocks.blockSides(pos, 0.3);                                  // crate sides too; tops are rideable
    steps.blockSides(pos, 0.3);                                   // step pillars: vertical sides, flat rideable tops
    moveDist = Math.hypot(pos.x - ox, pos.z - oz); // the gait reads this, so paws don't slide
    if (f > 0) camYaw = lerpAngle(camYaw, yaw, 1 - Math.exp(-2.2 * dt));
  } else {
    speedMag = Math.max(0, speedMag - (runSpeed / 0.15) * dt);
    moveDist = 0;
  }

  // goal: the scripted three hops replace physics for 2.4 s
  if (goalT > 0) {
    goalT = Math.max(0, goalT - dt);
    const gp = 2.4 - goalT;
    // round 23: three hops with both hands up, facing the goal camera
    const hop = Math.max(0, Math.sin(Math.min(1, (gp % 0.8) / 0.8) * Math.PI)) * 0.75;
    pos.y = height(pos.x, pos.z) + hop;
    vy = 0; grounded = true; speedMag = 0; moveDist = 0;
    otter.group.rotation.y = yaw;
    otter.setPose('jump');
    for (const m of shells4) m.visible = false; // round 36: nothing after the goal
    return;
  }
  if (!goal && bells.doorOpen() >= 1 &&
      Math.hypot(pos.x - bells.doorFront.x, pos.z - bells.doorFront.z) < 1.5) {
    goal = true; goalTime = Math.max(0, clock.elapsedTime - playT0);
    goalT = 2.4;
    // round 23: camera spot in front of the door; the otter turns to face it
    // and hops three times with hands up. Round 24: 7.5 out and height 1.2
    // (a little lower, a little further) — the feet clear the "Enter で
    // はじめから" text (checked with tools/goalcam24.mjs: ≥22% up from the
    // bottom everywhere around doorFront)
    const dx = bells.doorFront.x - TOWER_POS.x, dz = bells.doorFront.z - TOWER_POS.z;
    const L = Math.hypot(dx, dz) || 1;
    goalCam.set(bells.doorFront.x + dx / L * 7.5, 0, bells.doorFront.z + dz / L * 7.5);
    goalCam.y = height(goalCam.x, goalCam.z) + 1.2;
    yaw = Math.atan2(goalCam.x - pos.x, goalCam.z - pos.z);
    otter.group.rotation.y = yaw;
    bells.celebrate(pos, camera.position); bells.showGoal(goalTime);
  }

  // jump: buffer 0.12 s before landing, coyote 0.12 s after leaving ground
  const space = !!keys.Space && !frozen && !stun; // round 36: none in flight
  if (space && !prevSpace) jumpBuf = 0.12;
  prevSpace = space;
  jumpBuf = Math.max(0, jumpBuf - dt);
  const tNow = clock.elapsedTime;
  if (jumpBuf > 0 && (grounded || tNow < coyoteUntil)) {
    vy = carry ? Math.sqrt(2 * GRAV * 1.0) : JUMP_V; // carrying: jump 1.0 high
    grounded = false; jumpBuf = 0; coyoteUntil = -1;
    fallApex = pos.y; fromTramp = false;
  }

  // vertical motion in fixed 1/120 s steps: same jump height at any draw rate
  // round 36: the bounce-flight stops at water, trees, rocks, crates, tower
  const flightBlocked = (x, z) => {
    if (!canWalk(x, z)) return true; // round 43: the ford no longer stops a bounce
    for (const s of solidList())
      if (Math.hypot(x - s.x, z - s.z) < s.r + 0.35) return true;
    if (Math.hypot(x - TOWER_POS.x, z - TOWER_POS.z) < 2.75) return true;
    for (const b of blocks.state())
      if (!b.held && Math.hypot(x - b.x, z - b.z) < 1.1) return true;
    return false;
  };
  physAcc += dt;
  const H = 1 / 120;
  while (physAcc >= H) {
    physAcc -= H;
    const crabOn = !frozen && !goal; // round 36: title/tower/goal freeze all
    if (crabOn) {                    // round 41: the crane cycle runs here
      seesaw.tick(H);
      blocks.setPlank(seesaw.angle());
      if (seesaw.consumeHit()) {
        blocks.wake();               // crates on the plank ride the tip / fly
        if (!stun && grounded) {
          if (Math.hypot(pos.x - 53.9, pos.z - 22) <= 2.2) {
            // launch: straight up to 7.5 above the ground at the ride end;
            // normal air control applies (same as a jump)
            const up = Math.max(1, height(pos.x, pos.z) + 7.5 - pos.y);
            vy = Math.sqrt(2 * GRAV * up);
            grounded = false; fallApex = pos.y; fromTramp = false;
          } else if (Math.hypot(pos.x - 46.0, pos.z - 22) <= 0.9) {
            // under the rock: the crab-hit bounce, 3 m sideways — no shell
            // dropped, no reset to the start
            let dx = pos.x - 46.0, dz = pos.z - 22;
            const L = Math.hypot(dx, dz);
            if (L < 1e-3) { dx = Math.sin(yaw); dz = Math.cos(yaw); }
            else { dx /= L; dz /= L; }
            stun = { t: 0, sx: pos.x, sz: pos.z, x: pos.x, z: pos.z,
                     sy: pos.y, dx, dz, dist: 3 };
            grounded = false; vy = 0; speedMag = 0; moveDist = 0;
            dizzyT = 1.2; invulnT = 1.5;
          }
        }
      }
    }
    if (stun) {
      // scripted bounce: 4 m away over 0.5 s, an arc 1.0 high (no gravity)
      if (!frozen) {
        stun.t += H;
        const u = Math.min(1, stun.t / 0.5);
        const nx = stun.sx + stun.dx * (stun.dist || 4) * u,
              nz = stun.sz + stun.dz * (stun.dist || 4) * u;
        if (!flightBlocked(nx, nz)) { stun.x = nx; stun.z = nz; }
        pos.x = stun.x; pos.z = stun.z;
        pos.y = Math.max(height(pos.x, pos.z),
          stun.sy + (u < 1 ? 4 * u * (1 - u) : 0));
        if (u >= 1) {
          grounded = true; vy = 0; stun = null;
          landT = 0.15; spawnDust(pos.x, pos.y, pos.z);
        }
      }
    } else if (!grounded) {
      vy -= GRAV * H;
      pos.y += vy * H;
      if (pos.y > fallApex) fallApex = pos.y; // top of the fall so far
      if (vy <= 0) {
        const tr = trampSys.contact(pos); // cloth under the feet? (no Space needed)
        if (tr) {
          // 11.5 only when the fall started >7.5 above the cloth AND the otter
          // did not come straight off this trampoline — chained bounces (7.0)
          // never grow past 7.0, so they never trip the big bounce
          const big = fallApex - tr.y > 7.5 && !fromTramp;
          pos.y = tr.y;
          vy = Math.sqrt(2 * GRAV * (big ? 11.5 : 7.0));
          fromTramp = true;
          trampSys.bounce(tr, big);
          if (big) camPull = 1;
          continue;
        }
      }
      const h = footY(pos.x, pos.z, pos.y); // rounds 41+43: ford-aware foot height
      if (pos.y <= h && vy <= 0) {
        pos.y = h; vy = 0; grounded = true; fromTramp = false;
        landT = 0.15; spawnDust(pos.x, h, pos.z);
      }
    } else {
      const gY = footY(pos.x, pos.z, pos.y); // rounds 41+43: ford-aware foot height
      if (gY < pos.y - 0.3) { grounded = false; vy = 0; } // walked off a crate/step: fall
      else pos.y = gY;
    }
    blocks.step(H, pos, yaw); // crate carry / fall / recall + ghost, same step
    blocks.rimSlide(H, pos); // round 25: slide off a crate rim, then fall
    steps.rimSlide(H, pos);  // round 25: same rule on the tall step edges
    crabs.step(H, crabOn, !!stun); // round 34/37: crabs walk; no push in flight
    crabs.setInvuln(invulnT > 0 || !!stun); // round 36: strikes miss for 1.5 s
    for (const ev of crabs.drain()) {       // round 36: hit / flip events
      if (!crabOn) continue;
      if (ev.type === 'flip') {
        if (!stun) { // the otter bounces up to 3.0 above the crab
          vy = Math.sqrt(2 * GRAV * 3.0); grounded = false;
          fallApex = pos.y; fromTramp = false;
        }
      } else if (!stun && invulnT <= 0) {
        let dx = pos.x - ev.x, dz = pos.z - ev.z;
        const L = Math.hypot(dx, dz);
        if (L < 1e-3) { dx = Math.sin(yaw); dz = Math.cos(yaw); }
        else { dx /= L; dz /= L; }
        stun = { t: 0, sx: pos.x, sz: pos.z, x: pos.x, z: pos.z,
                 sy: pos.y, dx, dz };
        grounded = false; vy = 0; speedMag = 0; moveDist = 0;
        dizzyT = 1.2; invulnT = 1.5;
      }
    }
    dizzyT = Math.max(0, dizzyT - H);
    invulnT = Math.max(0, invulnT - H);
  }
  landT = Math.max(0, landT - dt);
  otter.group.rotation.y = yaw;

  const grabKey = !!(keys.KeyF || keys.KeyG);
  if (grabKey && !prevF && !frozen && !stun) { // F taps: crate first, then bells
    if (blocks.held()) blocks.place(pos, yaw);
    else {
      const b = bells.nearBell(pos);
      // round 23: 2.2 s at the tower, but 4 s for the third bell — the
      // window pops first, then the door opens on camera
      if (b) { if (bells.ring(b)) towerLookT = bells.rungCount() >= 3 ? 4.0 : 2.2; }
      else blocks.grab(pos);
    }
  }
  prevF = grabKey;
  // carrying reads as both hands up, over the head
  const auto = towerLookT > 0 ? 'stand'
    : blocks.held() ? 'jump' : !grounded ? 'jump' : grabKey ? 'grab'
    : moving && phase === 'play' ? 'walk' : 'stand';
  otter.setPose(poseOverride || (dizzyT > 0 ? 'dizzy' : auto));
  // round 37: the 0.5 s bounce-flight is fully visible; the 1 s after it,
  // the body blinks — hidden 0.1 s out of every 0.4 s; shells circle
  otter.group.visible = invulnT > 0 && !poseOverride && !stun
    ? ((1.0 - invulnT) % 0.4) >= 0.1 : true;
  updateShells(clock.elapsedTime);
}

// ---- landing dust: a few small puffs at the feet ----
const dustGeo = new THREE.SphereGeometry(1, 6, 5);
const dust = [];
for (let i = 0; i < 10; i++) {
  const m = new THREE.Mesh(dustGeo, new THREE.MeshBasicMaterial({
    color: 0xd9c69c, transparent: true, opacity: 0, depthWrite: false }));
  m.visible = false; m.renderOrder = 3;
  scene.add(m);
  dust.push({ m, life: 0, max: 1, vx: 0, vy: 0, vz: 0 });
}
function spawnDust(x, y, z) {
  let n = 0;
  for (const p of dust) {
    if (p.life > 0 || n >= 7) continue;
    const a = Math.random() * Math.PI * 2, sp = 0.6 + Math.random() * 0.8;
    p.life = p.max = 0.45 + Math.random() * 0.15;
    p.m.visible = true;
    p.m.position.set(x + Math.cos(a) * 0.12, y + 0.05, z + Math.sin(a) * 0.12);
    p.m.scale.setScalar(0.05 + Math.random() * 0.04);
    p.m.material.opacity = 0.4;
    p.vx = Math.cos(a) * sp; p.vz = Math.sin(a) * sp; p.vy = 0.5 + Math.random() * 0.4;
    n++;
  }
}
function updateDust(dt) {
  for (const p of dust) {
    if (p.life <= 0) continue;
    p.life -= dt;
    if (p.life <= 0) { p.m.visible = false; continue; }
    p.m.position.x += p.vx * dt; p.m.position.z += p.vz * dt;
    p.m.position.y += p.vy * dt; p.vy -= 1.2 * dt;
    p.m.scale.setScalar(p.m.scale.x + dt * 0.25);
    p.m.material.opacity = 0.4 * p.life / p.max;
  }
}

// ---- round 36: four small shells circling the otter's head while dizzy ----
const shells4 = [];
{
  const sg = new THREE.SphereGeometry(1, 10, 8);
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({
      color: i % 2 ? 0xf0b4c4 : 0xf6e7c6, roughness: 0.5 }));
    m.scale.set(0.09, 0.06, 0.09);
    m.castShadow = true;
    m.visible = false;
    scene.add(m);
    shells4.push(m);
  }
}
function updateShells(t) {
  const on = dizzyT > 0 && phase === 'play';
  for (const m of shells4) m.visible = false;
  if (!on) return;
  otter.head.getWorldPosition(tmpV);
  for (let i = 0; i < 4; i++) {
    const a = t * 5 + i * Math.PI / 2;
    shells4[i].visible = true;
    shells4[i].position.set(tmpV.x + Math.cos(a) * 0.55,
      tmpV.y + 0.15 + Math.sin(a * 2 + i) * 0.08,
      tmpV.z + Math.sin(a) * 0.55);
    shells4[i].rotation.y = a * 2;
  }
}

function updateText() {
  const show = phase === 'title' && (view === 4 || view === null);
  document.body.classList.toggle('hideText', !show);
}

// ---- inspector API ----
const look = {
  pose(name) { poseOverride = (name && ['stand', 'walk', 'jump', 'grab'].includes(name)) ? name : null; },
  view(n) { view = n; updateText(); },
  // round 29: put crate #i at rest at (x, y = bottom height, z); yaw in rad
  box(i, x, y, z, yaw) { blocks.lookBox(i, x, y, z, yaw); },
  // stand the otter on the ground at (x, z), facing yaw
  put(x, z, y) {
    pos.x = x; pos.z = z;
    yaw = y; camYaw = y;
    pos.y = height(x, z);
    vy = 0; grounded = true;
    speedMag = 0; moveDist = 0; jumpBuf = 0; coyoteUntil = -1;
    otter.group.rotation.y = yaw;
  },
};
window.__game = {
  renderer, scene, camera,
  otter: otter.group,   // the whole otter
  ground: ground.mesh,  // the ground surface
  getState() {
    return {
      phase: phase === 'title' ? 'title' : 'play',
      players: [{ x: pos.x, y: pos.y, z: pos.z, grounded,
        stun: dizzyT > 0 }], // round 36: true while bounced / eyes spinning
      tramps: trampSys.list, // [{x, y, z, r}] — y is the cloth top, r the rim radius
      blocks: blocks.state(), // [{x, y, z, held}] — y is the crate bottom
      ghost: blocks.ghostState(), // {x, y (bottom), z, yaw deg, ok} or null
      steps: steps.state(),   // [{x, y, z, half, kind}] — y is the flat top
      gold: steps.gold(),     // shells collected so far
      seesaw: seesaw.state(), // round 39: {x, z, angle, weightY, phase}
      bells: bells.state(),   // [{x, y, z, rung}]
      crabs: crabs.state(),   // round 34: [{x, y, z, yaw, mode}]
      door: bells.doorOpen(), // 0 = closed, 1 = open
      goal,
      time: goal ? goalTime : (phase === 'play' ? Math.max(0, clock.elapsedTime - playT0) : 0),
    };
  },
  look,
};

// ---- resize + main loop ----
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  sky.update(t, dt);
  tower.update(t);
  flora.update(t);
  if (phase === 'play') updatePlay(dt);
  else {
    if (phase === 'toPlay') updateToPlay(t);
    otter.setPose(poseOverride || 'stand'); // no waving on the title screen
  }
  // feet and shadow follow the ground — and a crate top when riding one
  otter.update(t, dt, { ground: (x, z) => footY(x, z, pos.y), // rounds 41+43: ford-aware foot height
    airborne: phase === 'play' && !grounded, airVy: vy, landT, moveDist });
  // shadow camera follows the otter once play starts; on the title screen it
  // stays at the origin, exactly as before
  if (phase !== 'title') sky.followShadow(pos.x, pos.z);
  // on the title screen the head turns back toward the camera
  const headTarget = phase === 'title'
    ? Math.atan2(TITLE_POS.x - pos.x, TITLE_POS.z - pos.z) - yaw : 0;
  otter.head.rotation.y += (headTarget - otter.head.rotation.y) * Math.min(1, dt * 6);
  updateDust(dt);
  field.update(pos.x, pos.z); // meadow grass: full <35, shrinks 35..45, gone >45
  falls.update(t, dt, pos, phase === 'play' && moveDist > 0.0001);
  trampSys.update(dt);        // cloth dip/wobble + 11.5 star burst
  steps.update(dt, pos, phase === 'play'); // gold shells: spin, flash, counter
  trail.update(dt, t, pos, phase === 'play'); // glow dots: bob, pop, 4 s return
  seesaw.update(dt, t, pos, phase === 'play'); // round 39: its glow dots (static seesaw)
  blocks.hintText(pos, phase === 'play'); // "F で もつ" / "F で おく" near crates
  bells.update(dt, t);      // swing / rings / sparks / windows / door / confetti
  bells.hintText(pos, phase === 'play' && !goal); // "かねを 3 つ ならそう (いま ◯つ)"
  camPull *= Math.exp(-2.2 * dt); // the pulled-back camera eases home
  carryCamT = phase === 'play' && blocks.held()   // round 31: 0.35 s in, 0.5 s back
    ? Math.min(1, carryCamT + dt / 0.35) : Math.max(0, carryCamT - dt / 0.5);
  applyCamera(t, dt);
  updateText();
  renderer.render(scene, camera);
});