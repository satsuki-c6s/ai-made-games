// round 36: crabs chase the otter and wave their claws. Modes: idle/walk (as
// before), notice (otter within 7 and level within 1.5 — 0.4 s stop, eyes
// stretch up, orange "!" overhead, short high beep), chase (5.0 m/s, body
// stays sideways, fast gait; dodges trees/rocks/crates, never water or
// slopes > 30°), windup (at 1.4: stop, front faces the otter, big claw lifts
// high over 0.7 s, body reddens; if the otter gets past 2.2 the swing simply
// misses), strike (0.25 s down; lands within 1.6 ahead / ±60° / level 1.5),
// happy (1.5 s waving the claws side to side, then home), home (1.8 m/s back
// to the nest with a "?" for 1 s; no re-notice until arrival; triggered by
// >14 from the nest, otter >11 away, otter >1.2 higher for 2 s, after a hit,
// or 2 misses), flip (otter falling on top: rolls over, legs flutter 6 s,
// then gets up and goes home). step() runs in main.js's 1/120 s substeps;
// active=false freezes (title/tower/goal). drain() hands main.js
// {type:'hit'|'flip'} events; setInvuln() makes strikes not land (the
// otter's post-hit grace). The smile never changes — red is shell only.
import * as THREE from 'three';
import { createCrab } from './crab.js';
import { height, slopeAt } from './ground.js';
import { solidList } from './solid.js';
import { TRAMP_SPOTS } from './tramp.js';

export const CRAB_NESTS = [
  { x: -20, z: 61.5 },   // meadow, west
  { x: 1.5, z: 80.5 },   // meadow, north
  { x: -34.5, z: 74 },   // cove sand (shell inlet)
  { x: 71.5, z: 74.5 },  // rock terrace plateau
];

const WALK = 1.2, CHASE = 5.0, HOME_SPD = 1.8;
const UP = new THREE.Vector3(0, 1, 0);
const qYaw = new THREE.Quaternion(), qTilt = new THREE.Quaternion();
const nrm = new THREE.Vector3();

// round 36: the two sounds, built the way bell.js builds "kaan" —
// notice = one short high blip, hit = a "pokossu" (low thud, pitch drops)
let AC = null;
function beep(f0, f1, dur, vol) {
  if (typeof window === 'undefined') return;
  AC = AC || new (window.AudioContext || window.webkitAudioContext)();
  const t0 = AC.currentTime;
  const o = AC.createOscillator(), g = AC.createGain();
  o.frequency.setValueAtTime(f0, t0);
  o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(AC.destination);
  o.start(t0); o.stop(t0 + dur + 0.02);
}

export function createCrabs(scene, getCrates, getOtter) {
  const crabs = CRAB_NESTS.map((n, i) => {
    const c = createCrab();
    scene.add(c.group);
    const cr = {
      c, home: n, x: n.x, z: n.z, dir: i * 1.9 + 0.7,
      side: i % 2 ? 1 : -1, side0: i % 2 ? 1 : -1, // body faces 90° to heading
      mode: 'idle', t: 1 + (i % 2) * 0.5, shake: -1, phase: i * 1.3,
      red: 0, miss: 0, highT: 0, mt: 0, flipT: 0, clawK: 0, eyeK: 0, rest: 0,
      shake2: 0, poseFlip: 0,
    };
    orient(cr);
    c.group.updateMatrixWorld(true);
    c.groundLegs();
    return cr;
  });

  // round 35: the steps (step.js keeps its SPOTS private — mirrored here)
  const STEP_SPOTS = [
    { x: -10.0, z: 58.6, half: 1.8 }, { x: 40.9, z: 66.6, half: 1.8 },
    { x: 68.9, z: 88.0, half: 2.0 },
  ];
  const TAN30 = Math.tan(30 * Math.PI / 180);

  // is (x, z) a place a crab may not be? water, slopes over 30°, trees, rocks,
  // crates, and 1.2 m around the trampolines and the steps
  function bad(x, z, crates) {
    if (height(x, z) <= 0.2) return true;              // sea / pond water
    if (slopeAt(x, z) > TAN30) return true;            // too steep to walk
    for (const s of solidList())
      if (Math.hypot(x - s.x, z - s.z) < s.r + 0.75) return true;
    for (const b of crates)
      if (Math.hypot(x - b.x, z - b.z) < 1.5) return true;
    for (const t of TRAMP_SPOTS)
      if (Math.hypot(x - t.x, z - t.z) < 1.6 + 1.2) return true;  // dia 3.2 + 1.2
    for (const s of STEP_SPOTS)
      if (Math.hypot(x - s.x, z - s.z) < s.half + 1.2) return true;
    return false;
  }

  // body yaw = heading ± 90° (sideways; side 0 faces the heading), tilted to
  // the ground normal
  function orient(cr) {
    const yaw = cr.dir + cr.side * Math.PI / 2, e = 0.5;
    nrm.set(
      -(height(cr.x + e, cr.z) - height(cr.x - e, cr.z)) / (2 * e), 1,
      -(height(cr.x, cr.z + e) - height(cr.x, cr.z - e)) / (2 * e)).normalize();
    qYaw.setFromAxisAngle(UP, yaw);
    qTilt.setFromUnitVectors(UP, nrm);
    cr.c.group.quaternion.copy(qTilt).multiply(qYaw);
    cr.c.group.position.set(cr.x, height(cr.x, cr.z), cr.z);
  }

  function newHeading(cr, crates) {
    for (let k = 0; k < 12; k++) {
      const a = Math.random() * Math.PI * 2;
      const tx = cr.x + Math.sin(a) * 2, tz = cr.z + Math.cos(a) * 2;
      if (bad(tx, tz, crates)) continue;
      if (Math.hypot(tx - cr.home.x, tz - cr.home.z) > 4.5) continue;
      cr.dir = a;
      return true;
    }
    return false;
  }

  // move toward (tx, tz) at spd, straight first then angled offsets; the body
  // stays sideways (dir is the travel direction, side is untouched)
  function steer(cr, tx, tz, spd, dt, crates) {
    const want = Math.atan2(tx - cr.x, tz - cr.z);
    for (const off of [0, 0.6, -0.6, 1.2, -1.2, 2.0, -2.0, Math.PI]) {
      const a = want + off;
      const nx = cr.x + Math.sin(a) * spd * dt;
      const nz = cr.z + Math.cos(a) * spd * dt;
      if (bad(nx, nz, crates)) continue;
      cr.x = nx; cr.z = nz; cr.dir = a;
      cr.phase += spd * dt * (Math.PI * 2 / 0.68);
      return true;
    }
    return false;
  }

  function toHome(cr) {
    cr.mode = 'home'; cr.t = 0; cr.mt = 1; cr.highT = 0;
    cr.side = 0; cr.clawK = 0; cr.eyeK = 0; cr.shake = -1;
  }

  // strike resolution: 1.6 ahead, ±60° of the facing, level within 1.5
  function resolveStrike(cr, op, dO) {
    let hit = false;
    // round 38: high ground is safe — if the otter's feet are 0.9+ above the
    // crab's ground, the claws pass underneath and it counts as a miss
    const dy = op ? op.y - height(cr.x, cr.z) : 0;
    if (op && dO <= 1.6 && dy >= -1.5 && dy < 0.9) {
      let da = (Math.atan2(op.x - cr.x, op.z - cr.z) - cr.dir) % (Math.PI * 2);
      if (da > Math.PI) da -= Math.PI * 2;
      if (da < -Math.PI) da += Math.PI * 2;
      hit = Math.abs(da) <= Math.PI / 3;
    }
    cr.clawK = 0;
    if (hit && !invuln) {
      events.push({ type: 'hit', x: cr.x, z: cr.z });
      beep(160, 55, 0.18, 0.5);           // pokossu
      cr.mode = 'happy'; cr.t = 1.5; cr.miss = 0; cr.shake2 = 0;
    } else {
      cr.miss++;
      cr.mode = 'chase'; cr.side = cr.side0;
      if (cr.miss >= 2) toHome(cr);
    }
  }

  const events = [];
  let invuln = false;
  const drain = () => { const e = events.slice(); events.length = 0; return e; };
  const setInvuln = v => { invuln = v; };
  let lastY = null;   // the otter's y last step (flip = falling onto a crab)

  // one fixed 1/120 s step; active = false freezes everything;
  // fly = the otter is in a bounce-flight (never pushed)
  function step(dt, active, fly) {
    const crates = getCrates ? getCrates() : [];
    const op = getOtter ? getOtter() : null;
    for (const cr of crabs) {
      let moving = false;
      const gy = height(cr.x, cr.z);
      if (active) {
        cr.t -= dt;
        if (cr.rest > 0) cr.rest -= dt;  // round 38: post-home rest timer
        const dO = op ? Math.hypot(op.x - cr.x, op.z - cr.z) : 1e9;
        // give up and go home — chase / notice only
        if (cr.mode === 'chase' || cr.mode === 'notice') {
          const dHome = Math.hypot(cr.x - cr.home.x, cr.z - cr.home.z);
          cr.highT = op && op.y - gy > 1.2 ? cr.highT + dt : 0;
          if (dHome > 14 || dO > 11 || cr.highT > 2) toHome(cr);
        }
        // notice: the otter is close and level — from idle/walk only
        if ((cr.mode === 'idle' || cr.mode === 'walk') && cr.rest <= 0 && op &&
            dO < 7 && Math.abs(op.y - gy) < 1.5) {
          cr.mode = 'notice'; cr.t = 0.5; cr.shake = -1;
          beep(1500, 1900, 0.09, 0.1);    // the short high blip
        }
        if (cr.mode === 'notice') {
          // round 37: 0.5 s signal — eyes stretch, "!" shows, and the big
          // claw rises to half its windup height; it lowers when the chase starts
          cr.eyeK = Math.min(0.8, cr.eyeK + dt * 4);   // eyes stretch up
          cr.clawK = Math.min(1.3, cr.clawK + dt * 2.6);
          if (cr.t <= 0) { cr.mode = 'chase'; cr.eyeK = 0; cr.clawK = 0; }
        } else if (cr.mode === 'walk') {
          moving = true;
          const nx = cr.x + Math.sin(cr.dir) * WALK * dt;
          const nz = cr.z + Math.cos(cr.dir) * WALK * dt;
          if (bad(nx, nz, crates) || Math.hypot(nx - cr.home.x, nz - cr.home.z) > 5) {
            cr.mode = 'idle'; cr.t = 1 + Math.random(); cr.shake = 0;
          } else {
            cr.x = nx; cr.z = nz;
            cr.phase += WALK * dt * (Math.PI * 2 / 0.68);
          }
          if (cr.t <= 0) { cr.mode = 'idle'; cr.t = 1 + Math.random(); cr.shake = 0; }
        } else if (cr.mode === 'idle') {
          if (cr.shake >= 0) {           // the big claw waves twice
            cr.shake += dt;
            cr.clawK = cr.shake < 0.9
              ? Math.abs(Math.sin(cr.shake * Math.PI / 0.45)) * 0.55 : 0;
            if (cr.shake >= 0.9) { cr.shake = -1; cr.clawK = 0; }
          }
          if (cr.t <= 0) {
            cr.mode = 'walk'; cr.t = 2 + Math.random() * 2;
            if (!newHeading(cr, crates)) { cr.mode = 'idle'; cr.t = 1; }
          }
        } else if (cr.mode === 'chase') {
          moving = true;
          if (op && dO <= 1.4) {
            cr.mode = 'windup'; cr.t = 0.7;
            cr.dir = Math.atan2(op.x - cr.x, op.z - cr.z);
            cr.side = 0;                 // the front faces the otter now
          } else if (op) steer(cr, op.x, op.z, CHASE, dt, crates);
        } else if (cr.mode === 'windup') {
          const u = 1 - Math.max(0, cr.t) / 0.7;   // claw up over 0.7 s
          cr.clawK = 2.6 * u; cr.red = 0.85 * u; cr.eyeK = 0.5 * u;
          if (cr.t <= 0) { cr.mode = 'strike'; cr.t = 0.25; }
        } else if (cr.mode === 'strike') {
          const u = 1 - Math.max(0, cr.t) / 0.25;  // down in 0.25 s
          cr.clawK = 2.6 - 3.2 * u;
          if (cr.t <= 0) resolveStrike(cr, op, dO);
        } else if (cr.mode === 'happy') {
          cr.clawK = 1.1; cr.shake2 += dt;  // wave left and right, 1.5 s
          if (cr.t <= 0) toHome(cr);
        } else if (cr.mode === 'home') {
          moving = true;
          cr.mt = Math.max(0, cr.mt - dt); // the "?" shows for 1 s
          if (Math.hypot(cr.x - cr.home.x, cr.z - cr.home.z) < 1.2) {
            cr.mode = 'idle'; cr.t = 1; cr.miss = 0; cr.red = 0;
            cr.side = cr.side0;          // sideways again at the nest
            // round 38: after arriving, 3 s of rest — normal walking, but the
            // crab does not notice the otter during that time
            cr.rest = 3; cr.mode = 'walk'; cr.t = 2 + Math.random() * 2;
            if (!newHeading(cr, crates)) { cr.mode = 'idle'; cr.t = 1; }
          } else steer(cr, cr.home.x, cr.home.z, HOME_SPD, dt, crates);
        } else if (cr.mode === 'flip') {
          // round 37: roll 0 -> 180° (belly up) in 0.4 s, flutter the six
          // legs in the air for 6 s, then roll the remaining 180° back up
          cr.flipT -= dt;
          if (cr.flipT > 6.4) cr.poseFlip = Math.min(1, (6.8 - cr.flipT) / 0.4) * Math.PI;
          else if (cr.flipT > 0.4) {
            cr.poseFlip = Math.PI;       // belly up, legs flutter 6 s
            cr.phase += 10 * dt;
          } else cr.poseFlip = cr.flipT / 0.4 * Math.PI;  // roll back up
          if (cr.flipT <= 0) { cr.poseFlip = 0; toHome(cr); }
        }
        // flip trigger: the otter falling onto the crab from above
        if (op && cr.mode !== 'flip' &&
            Math.hypot(op.x - cr.x, op.z - cr.z) < 0.95 &&
            op.y - gy > 0.05 && op.y - gy < 1.3 &&
            lastY !== null && op.y < lastY - 0.008) {
          cr.mode = 'flip'; cr.flipT = 6.8; cr.side = 0;
          cr.clawK = 0; cr.eyeK = 0; cr.red = 0.5;
          events.push({ type: 'flip', x: cr.x, z: cr.z });
        }
      }
      // round 37: separation — when both are on the ground the otter and the
      // crab stay 1.05 apart; the OTTER is pushed sideways, and never into
      // water/trees/rocks (bad). No push while flying or being stomped.
      if (active && op && !fly && cr.mode !== 'flip' &&
          Math.abs(op.y - gy) < 0.45) {
        let px = op.x - cr.x, pz = op.z - cr.z;
        const d = Math.hypot(px, pz);
        if (d < 1.05) {
          if (d < 1e-3) { px = 1; pz = 0; } else { px /= d; pz /= d; }
          const tx = op.x + px * (1.05 - d), tz = op.z + pz * (1.05 - d);
          if (!bad(tx, tz, crates)) { op.x = tx; op.z = tz; }
        }
      }
      // one pose per step; the red cools down outside windup/strike/flip
      cr.c.setPose({
        eye: cr.eyeK, claw: cr.clawK, red: cr.red, flip: cr.poseFlip,
        mark: cr.mode === 'notice' ? 1 : (cr.mode === 'home' && cr.mt > 0 ? 2 : 0),
        shake: cr.mode === 'happy' ? Math.sin(cr.shake2 * 16) : 0,
      });
      // round 37: after the claw comes down the redness is gone in 0.5 s
      if (cr.mode !== 'windup' && cr.mode !== 'strike' && cr.mode !== 'flip')
        cr.red = Math.max(0, cr.red - dt * 1.7);
      orient(cr);
      cr.c.group.updateMatrixWorld(true);
      // crabs farther than 45 from the otter skip the leg math
      if (!op || Math.hypot(cr.x - op.x, cr.z - op.z) <= 45) {
        cr.c.groundLegs(cr.phase, moving, cr.side, cr.mode === 'flip' ? 1 : 0);
      }
    }
    lastY = op ? op.y : null;
  }

  function state() {
    return crabs.map(cr => ({
      x: cr.x, y: height(cr.x, cr.z), z: cr.z,
      yaw: cr.dir + cr.side * Math.PI / 2, mode: cr.mode,
    }));
  }

  return { step, state, drain, setInvuln };
}
