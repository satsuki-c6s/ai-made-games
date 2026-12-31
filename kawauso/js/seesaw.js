// seesaw.js — round 39: seesaw + wooden crane at (50, 22), tall step at
// (54, 27) with the third gold shell, markers to it. STATIC this round
// (motion next round; phase stays 'rise'). The step is pushed onto step.js's
// list so ride/block/camera/shell-counting work unchanged.
import * as THREE from 'three';
import { height } from './ground.js';
import { footGeo } from './beach.js';
import { tuftGeometry } from './grass.js';
import { stemGeometry, headGeometry, centerGeometry } from './flowers.js';
import { blockRock } from './place-rocks.js';
import { merge } from './trees.js';

const SEAT = { x: 50, z: 22 };   // plank middle; rock side = -x, ride side = +x
const BASE = { x: 42.5, z: 22 }; // crane log base, outside the rock-side end
const STEP = { x: 54, z: 27, half: 1.8, kind: 'high', rise: 6.8 };
const PLANK = { len: 8, wid: 1.8, th: 0.18 };

export function createSeesaw(scene, stepList) {
  const g0 = height(SEAT.x, SEAT.z), gb = height(BASE.x, BASE.z);
  const pivotY = g0 + 0.8 + PLANK.th / 2; // plank balanced on the 0.8 fulcrum
  const ang = -Math.asin((pivotY - g0) / (PLANK.len / 2)); // ride end on ground
  const woodM = new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 0.9 });
  const lightM = new THREE.MeshStandardMaterial({ color: 0xd2a35c, roughness: 0.8 });
  const darkM = new THREE.MeshStandardMaterial({ color: 0x6f4526, roughness: 0.95 });
  const ropeM = new THREE.MeshStandardMaterial({ color: 0xf2dd7f, roughness: 0.7 });
  const seamM = new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 0.9 }); // plank seams
  const printM = new THREE.MeshStandardMaterial({ color: 0x5d4428, roughness: 1, side: THREE.DoubleSide }); // dark brown, trail.js
  const rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  const tuftMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  function put(m, x, y, z, name = '', shadow = true) { // place + name + shadow + add
    m.position.set(x, y, z); if (name) m.name = name;
    m.castShadow = m.receiveShadow = shadow; scene.add(m); return m;
  }
  function strut(a, b, r, mat, shadow = true) { // cylinder between two points
    const d = new THREE.Vector3().subVectors(b, a), L = d.length();
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 10), mat);
    m.position.copy(a).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    m.castShadow = m.receiveShadow = shadow; scene.add(m); return m;
  }
  // 1. plank on a triangular fulcrum; ride end (+x) rests on the ground
  const plankG = new THREE.Group();
  plankG.position.set(SEAT.x, pivotY, SEAT.z); plankG.rotation.z = ang;
  const plank = new THREE.Mesh(new THREE.BoxGeometry(PLANK.len, PLANK.th, PLANK.wid), lightM);
  plank.name = 'seesaw-plank'; plank.castShadow = plank.receiveShadow = true; plankG.add(plank);
  for (const lz of [-0.3, 0.3]) { // two thin seams: reads as 3 boards side by side
    const seam = new THREE.Mesh(new THREE.BoxGeometry(PLANK.len, 0.012, 0.04), seamM);
    seam.position.set(0, PLANK.th / 2 + 0.004, lz); plankG.add(seam);
  }
  // the mark: aqua disc (1.1 across) 1.1 in from the ride end + two prints
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.55, 28),
    new THREE.MeshStandardMaterial({ color: 0x7fe8e0, emissive: 0x1d6a66, roughness: 0.4 }));
  disc.name = 'seesaw-mark'; disc.rotation.x = -Math.PI / 2;
  disc.position.set(PLANK.len / 2 - 1.1, PLANK.th / 2 + 0.006, 0); plankG.add(disc);
  for (const [fx, fz, ry] of [[2.7, -0.32, -Math.PI / 2 - 0.16], [3.1, 0.3, -Math.PI / 2 + 0.1]]) {
    const f = new THREE.Mesh(footGeo(), printM);
    f.name = 'seesaw-print'; f.rotation.y = ry; // toes (local +z) point at the plank middle (-x)
    f.position.set(fx, PLANK.th / 2 + 0.03, fz); plankG.add(f); // floated above the disc: no flicker
  }
  scene.add(plankG);
  const tri = new THREE.Shape([new THREE.Vector2(-0.85, 0), new THREE.Vector2(0.85, 0), new THREE.Vector2(0, 0.8)]);
  put(new THREE.Mesh(new THREE.ExtrudeGeometry(tri, { depth: 1.3, bevelEnabled: false }), lightM), SEAT.x, g0 - 0.02, SEAT.z - 0.65, 'seesaw-fulcrum');
  // 2. crane: TWO logs crossed on the ground + short stakes, ONE slanted beam,
  // side winch, pale rope (no right angle)
  const log = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 2.0, 12), lightM);
  log.rotation.x = Math.PI / 2; put(log, BASE.x, gb + 0.42, BASE.z, 'crane-base');
  const log2 = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 2.0, 12), lightM);
  log2.rotation.z = Math.PI / 2; put(log2, BASE.x, gb + 0.42, BASE.z, 'crane-base2'); // crossed on top
  for (const [sx, sz] of [[0.3, -0.9], [-0.3, 0.9], [-0.9, 0.25], [0.9, -0.25]]) { // 4 short stakes
    put(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.7, 8), darkM),
      BASE.x + sx, gb + 0.02, BASE.z + sz, 'crane-stake');
  }
  const tip = new THREE.Vector3(46.1, g0 + 7.4, BASE.z); // beam tip: x 46.1, 7.4 above ground
  const beam = strut(new THREE.Vector3(BASE.x, gb + 0.7, BASE.z), tip, 0.17, lightM);
  beam.name = 'crane-beam';
  // winch: ONE group on the -z side of the log base, 1.4 across, flat face
  // looking -z; 4 dark spokes + a crank handle so it reads as turnable
  // (rotate winchG.rotation.z later to spin the whole winch)
  const winchG = new THREE.Group();
  winchG.name = 'crane-winch';
  winchG.position.set(BASE.x, gb + 0.75, BASE.z - 1.15);
  const addW = (mesh, x, y, z) => { mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; winchG.add(mesh); return mesh; };
  const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.12, 24), lightM);
  wheel.rotation.x = Math.PI / 2; addW(wheel, 0, 0, 0); // axis along z: faces point ±z
  addW(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.2, 12), darkM).rotateX(Math.PI / 2), 0, 0, 0);
  for (let k = 0; k < 4; k++) { // 4 spokes, dark on the light wheel, -z face
    const a = Math.PI / 4 + k * Math.PI / 2;
    const sp = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.09, 0.05), darkM);
    sp.rotation.z = a; addW(sp, Math.cos(a) * 0.36, Math.sin(a) * 0.36, -0.08);
  }
  const crank = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.28, 8), darkM);
  crank.rotation.x = Math.PI / 2; addW(crank, 0.45, 0, -0.19);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.22, 8), woodM);
  grip.rotation.x = Math.PI / 2; addW(grip, 0.45, 0, -0.36);
  scene.add(winchG);
  // 3. rock: grey, 1.3 across, cross-roped, held with its centre at 5.0
  const rockC = new THREE.Vector3(46.0, g0 + 5.0, BASE.z); // rock centre stays at x 46.0
  const rock = new THREE.Mesh(new THREE.SphereGeometry(0.65, 18, 14),
    new THREE.MeshStandardMaterial({ color: 0x8d8d8d, roughness: 1 }));
  rock.name = 'crane-rock'; rock.scale.y = 0.92; rock.position.copy(rockC);
  rock.castShadow = rock.receiveShadow = true; scene.add(rock);
  // pulley at the beam tip, 0.5 across; the rope runs over it and down to the
  // rock — visible from the rock top up to the pulley
  const pulley = new THREE.Group();
  pulley.name = 'crane-pulley'; pulley.position.copy(tip);
  const pw = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.08, 18), darkM);
  pw.rotation.x = Math.PI / 2; pw.castShadow = pw.receiveShadow = true; pulley.add(pw);
  const pax = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 10), woodM);
  pax.rotation.x = Math.PI / 2; pulley.add(pax);
  scene.add(pulley);
  strut(new THREE.Vector3(BASE.x, gb + 1.4, BASE.z - 1.15), tip, 0.035, ropeM, false); // winch -> pulley
  const ropeRock = strut(tip, new THREE.Vector3(46.0, rockC.y + 0.55, BASE.z), 0.035, ropeM, false); // pulley -> rock top
  const ropeRockLen = ropeRock.geometry.parameters.height;
  const wraps = [];
  for (const ry of [0, Math.PI / 2]) { // two wraps at right angles = the cross
    const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.035, 8, 26), ropeM);
    wrap.rotation.y = ry; wrap.position.copy(rockC); scene.add(wrap); wraps.push(wrap);
  }
  // 4. tall step at (54, 27): the step.js look, rideable, no climbing
  let sd = 5309; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  const rr = (a, b) => a + rnd() * (b - a);
  let base = height(STEP.x, STEP.z);
  for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; base = Math.max(base, height(STEP.x + Math.cos(a) * 4, STEP.z + Math.sin(a) * 4)); }
  const topY = height(STEP.x, STEP.z) + STEP.rise;
  const bottom = Math.min(base, height(STEP.x, STEP.z)) - 1, H = topY - bottom;
  const flatTop = g => { const p = g.attributes.position; // flat rideable cap
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.42) p.setY(i, 0.42);
    g.computeVertexNormals(); return g; };
  const FR = [0.34, 0.60, 0.84, 1.0], TH = [0.03, -0.14, 0.18, 0], COFF = [[0.06, -0.05], [-0.07, 0.06], [0.05, 0.07], [0, 0]];
  const rockV = [0, 1, 2, 3].map(v => blockRock(v)), capV = [0, 1, 2, 3].map(v => flatTop(blockRock(v)));
  FR.forEach((f, j) => { // 4 courses; the cap's flat top sits exactly at topY
    const th = j === 3 ? 0 : TH[j] + rr(-0.03, 0.03);
    const aMax = (STEP.half + 0.28 - Math.abs(COFF[j][0]) - 0.01) / (Math.cos(th) + Math.abs(Math.sin(th)) + 0.05);
    const a = Math.min(STEP.half + [0.26, 0.16, 0.08, 0][j], aMax);
    const yt = bottom + f * H, yb = j === 0 ? bottom : bottom + FR[j - 1] * H - 0.3;
    const sy = (yt - yb) / ((j === 3 ? 0.42 : 0.44) + 0.5);
    const m = new THREE.Mesh(j === 3 ? capV[1] : rockV[j], rockMat);
    m.name = 'step-course'; m.position.set(STEP.x + COFF[j][0], yb + 0.5 * sy, STEP.z + COFF[j][1]);
    m.rotation.y = th; m.scale.set(2 * a, sy, 2 * a);
    m.castShadow = m.receiveShadow = true; scene.add(m);
  });
  const droop = (() => { // 5 blades arcing over and trailing down the edges
    const parts = [], cB = new THREE.Color(0x5f8f3e), cT = new THREE.Color(0x3c5f2a);
    for (let b = 0; b < 5; b++) {
      const g = new THREE.PlaneGeometry(0.06, 0.7, 1, 4);
      const p = g.attributes.position, cols = [];
      for (let i = 0; i < p.count; i++) {
        const t = (0.35 - p.getY(i)) / 0.7;
        p.setXYZ(i, p.getX(i) * (1 - 0.6 * t), 0.08 - t * 0.65, t * t * 0.45);
        const c = cB.clone().lerp(cT, t); cols.push(c.r, c.g, c.b);
      }
      g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
      g.rotateY(b * 1.25); parts.push(g);
    }
    return merge(parts);
  })();
  [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dz]) => {
    const d = new THREE.Mesh(droop, tuftMat);
    d.name = 'step-droop';
    d.position.set(STEP.x + dx * (STEP.half + 0.02), topY - 0.10, STEP.z + dz * (STEP.half + 0.02));
    scene.add(d);
  });
  put(new THREE.Mesh(new THREE.BoxGeometry(STEP.half * 2 + 0.06, 0.09, STEP.half * 2 + 0.06),
    new THREE.MeshStandardMaterial({ color: 0xffe14a, emissive: 0x7a6000, roughness: 0.35 })),
    STEP.x, topY - 0.14, STEP.z);
  // grass + flowers on top; rocks + tufts at the foot (clear of the plank)
  const tuftGeo = tuftGeometry(6, 0.4);
  const stem = stemGeometry(), head = headGeometry(5), center = centerGeometry();
  head.translate(stem.topX, stem.topY - 0.005, 0); center.geo.translate(stem.topX, stem.topY - 0.005, 0);
  const petalM = new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xffd94a, roughness: 0.9, side: THREE.DoubleSide });
  const centerM = new THREE.MeshStandardMaterial({ color: center.col, roughness: 0.8 });
  for (const [ox, oz] of [[-0.55, -0.45], [0.5, 0.35], [-0.1, 0.75]]) {
    const t = new THREE.Mesh(tuftGeo, tuftMat);
    t.name = 'step-tuft'; t.position.set(STEP.x + ox, topY - 0.02, STEP.z + oz);
    t.rotation.y = ox * 3 + oz; t.scale.setScalar(0.9); scene.add(t);
    const f = new THREE.Group();
    f.add(new THREE.Mesh(stem.geo, tuftMat), new THREE.Mesh(head, petalM), new THREE.Mesh(center.geo, centerM));
    f.position.set(STEP.x - ox * 1.4, topY - 0.02, STEP.z - oz * 1.4);
    f.rotation.y = oz * 2; f.scale.setScalar(0.9); scene.add(f);
  }
  for (let k = 0; k < 6; k++) {
    const a = k / 6 * Math.PI * 2 + 0.4, r = STEP.half + rr(0.4, 0.8);
    const x = STEP.x + Math.cos(a) * r, z = STEP.z + Math.sin(a) * r, sy = rr(0.9, 1.3);
    const m = new THREE.Mesh(rockV[k % 4], rockMat);
    m.name = 'step-foot-rock'; m.position.set(x, height(x, z) - 0.35 + 0.5 * sy, z);
    m.rotation.y = rnd() * 6.28; m.scale.set(sy * 1.2, sy, sy * 1.2);
    m.castShadow = m.receiveShadow = true; scene.add(m);
    const t2 = new THREE.Mesh(tuftGeo, tuftMat);
    t2.name = 'step-tuft'; t2.position.set(x + 0.55, height(x + 0.55, z) - 0.03, z);
    t2.scale.setScalar(0.9); scene.add(t2);
  }
  // the gold shell on top — step.js's update spins it and counts it
  const shellGeo = (() => {
    const g = new THREE.SphereGeometry(0.3, 16, 10); g.scale(1, 0.6, 1);
    const p = g.attributes.position, cols = new Float32Array(p.count * 3), c = new THREE.Color();
    const gold = new THREE.Color(0xf5c542), pale = new THREE.Color(0xffeaa8);
    for (let i = 0; i < p.count; i++) {
      c.copy(Math.sin(Math.atan2(p.getZ(i), p.getX(i)) * 6) > 0 ? gold : pale);
      cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3)); return g;
  })();
  const shell = new THREE.Mesh(shellGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.55, transparent: true }));
  shell.position.set(STEP.x, topY + 0.17, STEP.z); shell.castShadow = true; scene.add(shell);
  stepList.push({ ...STEP, base, topY, bottom, shell, got: false, flash: -1 });
  // 5. six glow dots: ride end -> step top, one mountain arc (trail.js look)
  const dotGeo = new THREE.SphereGeometry(0.09, 10, 8), dots = [];
  const y0 = g0 + 0.45, y1 = topY + 0.5;
  for (let i = 0; i < 6; i++) {
    const t = i / 5, m = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({ color: 0x9feaff, transparent: true, opacity: 0.95, depthWrite: false }));
    m.position.set(53.9 + (STEP.x - 53.9) * t, y0 + (y1 - y0) * t + Math.sin(Math.PI * t) * 1.2,
      SEAT.z + (STEP.z - SEAT.z) * t);
    m.renderOrder = 3; scene.add(m);
    dots.push({ m, y: m.position.y, ph: i * 0.9, hide: 0 });
  }
  // ---- round 41: the motion. One cycle, run in 1/120 s ticks from main.js:
  // rise (4 s, constant speed, plank height -> ground + 5.0; winch + pulley
  // turn, the rope shortens) -> shake (1 s, small sway with the rope, wood
  // creaks) -> fall (downward force 20; winch spins fast the other way, the
  // rope pays out) -> hit (0.4 s on the plank; the plank tips over in 0.12 s
  // so the rock side touches the ground) -> rise again. The plank eases back
  // over 1 s once the rock starts rising. Frozen = no ticks (title/tower/goal).
  const RISE_T = 4, SHAKE_T = 1, HIT_T = 0.4, FALL_A = 20;
  const yTop = g0 + 5.0, yLow = g0 + 0.6;  // rock centre: raised / on the tip
  const ang1 = -ang;                      // tipped: rock-side end on the ground
  let phase = 'rise', phT = 0, rockY = yTop, rockX = 46.0, rockVY = 0;
  let vRise = (yTop - yLow) / RISE_T, started = false, hitPending = false;
  let pAng = ang, pState = 'rest', pT = 0, pFrom = ang;
  let winchSpin = 0, pulleySpin = 0, creaked = false;
  function creak() {                      // small wood creak: two tones down
    if (typeof window === 'undefined') return;
    try {
      const AC = window.__otterAC || (window.__otterAC =
        new (window.AudioContext || window.webkitAudioContext)());
      const t0 = AC.currentTime;
      const o = AC.createOscillator(), g = AC.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(185, t0);
      o.frequency.exponentialRampToValueAtTime(118, t0 + 0.16);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.045, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.18);
      o.connect(g); g.connect(AC.destination);
      o.start(t0); o.stop(t0 + 0.2);
    } catch (e) { /* no audio before the first tap */ }
  }
  const _d = new THREE.Vector3(), _b = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  function setStrut(mesh, len0, a, b) {  // re-span a strut between a and b
    _d.subVectors(b, a); const L = _d.length();
    mesh.position.copy(a).addScaledVector(_d, 0.5);
    mesh.quaternion.setFromUnitVectors(UP, _d.normalize());
    mesh.scale.y = L / len0;
  }
  function poseRock() {                  // rock + wraps + rope follow it
    rock.position.set(rockX, rockY, BASE.z);
    for (const w of wraps) w.position.set(rockX, rockY, BASE.z);
    _b.set(rockX, rockY + 0.55, BASE.z);
    setStrut(ropeRock, ropeRockLen, tip, _b);
  }
  function tick(H) {
    if (!started) { started = true; rockY = yLow; rockX = 46.0; phT = 0; }
    phT += H;
    if (phase === 'rise') {
      rockY += vRise * H;
      winchSpin += 2.0 * H; pulleySpin -= vRise / 0.25 * H;
      if (rockY >= yTop) { rockY = yTop; phase = 'shake'; phT = 0; creak(); creaked = false; }
    } else if (phase === 'shake') {
      rockX = 46.0 + Math.sin(phT * 10) * 0.08 * Math.exp(-0.8 * phT);
      if (!creaked && phT > 0.5) { creak(); creaked = true; }
      if (phT >= SHAKE_T) { phase = 'fall'; phT = 0; rockVY = 0; }
    } else if (phase === 'fall') {
      rockVY -= FALL_A * H; rockY += rockVY * H;
      winchSpin -= 8.0 * H; pulleySpin -= rockVY / 0.25 * H;
      if (rockY <= yLow) {
        rockY = yLow; hitPending = true;
        phase = 'hit'; phT = 0; pState = 'tilt'; pT = 0;
      }
    } else {                            // hit: rest on the tip, plank tips under
      if (phT >= HIT_T) {
        phase = 'rise'; phT = 0; vRise = (yTop - yLow) / RISE_T;
        pState = 'back'; pT = 0; pFrom = pAng;
      }
    }
    if (pState === 'tilt') {            // 0.12 s over to the rock side
      pT += H; const k = Math.min(1, pT / 0.12);
      pAng = ang + (ang1 - ang) * k;
      if (k >= 1) pState = 'tipped';
    } else if (pState === 'back') {     // 1 s back while the rock rises
      pT += H; const k = Math.min(1, pT / 1);
      pAng = pFrom + (ang - pFrom) * k;
      if (k >= 1) { pState = 'rest'; pAng = ang; }
    }
    plankG.rotation.z = pAng;
    winchG.rotation.z = winchSpin;
    pw.rotation.y = pulleySpin;
    poseRock();
  }
  function consumeHit() { const h = hitPending; hitPending = false; return h; }
  const angle = () => pAng;
  // the plank under the feet: its tilted surface at (x, z). Too high above
  // the feet and it is not ground — the otter walks/ducks under it; the
  // plank never blocks the body from the side.
  function groundY(x, z, y) {
    if (Math.abs(z - SEAT.z) > PLANK.wid / 2) return 0;
    const lx = (x - SEAT.x) / Math.cos(pAng);
    if (Math.abs(lx) > PLANK.len / 2) return 0;
    const sy = pivotY + (x - SEAT.x) * Math.tan(pAng) + (PLANK.th / 2) / Math.cos(pAng);
    return sy > y + 0.35 ? 0 : sy;
  }
  function phys() {                     // for block.js: base + plank bodies
    return { x: SEAT.x, z: SEAT.z, pivotY, len: PLANK.len, wid: PLANK.wid,
             th: PLANK.th, ang0: ang, ang1, gy: g0, bx: BASE.x, bz: BASE.z, bgy: gb };
  }
  // dots bob and pop like trail.js's (gone 4 s, then they ease back)
  function update(dt, t, pos, active) {
    for (const d of dots) {
      if (d.hide > 0) { d.hide -= dt;
        if (d.hide <= 0) { d.m.visible = true; d.m.scale.setScalar(0.2); d.m.material.opacity = 0; }
        continue; }
      if (d.m.scale.x < 1) { const s = Math.min(1, d.m.scale.x + dt * 3);
        d.m.scale.setScalar(s); d.m.material.opacity = 0.95 * s; }
      d.m.position.y = d.y + Math.sin(t * 1.1 + d.ph) * 0.07;
      if (active && pos) {
        const dx = pos.x - d.m.position.x, dy = pos.y + 0.6 - d.m.position.y, dz = pos.z - d.m.position.z;
        if (dx * dx + dy * dy + dz * dz < 0.3) { d.hide = 4; d.m.visible = false; }
      }
    }
  }
  // round 41: the real motion — angle = plank rotation.z now, weightY = the
  // rock centre now, phase cycles, t = seconds in this phase
  function state() {
    return { x: SEAT.x, z: SEAT.z, angle: +pAng.toFixed(4),
             weightY: +rockY.toFixed(2), phase, t: +phT.toFixed(2) };
  }
  return { update, state, tick, consumeHit, angle, groundY, phys };
}
