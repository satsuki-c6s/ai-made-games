// round 34: the crab — shape only. Width 1.4, height 0.9: a round glossy
// orange shell with a cream belly, two stalked cute eyes, one BIG claw (0.55
// wide) on the left and one small (0.25) on the right, three bent legs per
// side whose shins reach the ground exactly, a little pink spiral-shell hat
// and a small smile. setPose() exposes the parts the chase round will drive:
// eye (stalk stretch), claw (big-claw lift), red (shell reddening), flip
// (rollover angle). This round only `claw` is used.
// round 35 (shape pass from the photo): real pincer claws (two crescent
// fingers, 35° open), a dark-brown smile line + pink cheeks on the face,
// darker-orange tapered legs angled 0.25 out from the knee, a planted-foot
// gait (no sliding, 0.34 per step, 0.12 lift), and a bigger hat on top.
import * as THREE from 'three';
import { height } from './ground.js';

const ORANGE = 0xe8642c, DEEP_RED = 0xc22a10, CREAM = 0xf6e7c6;
const PINK = 0xf0b4c4, DARK = 0x3a1c0c;
const UP = new THREE.Vector3(0, 1, 0);
const tmpV = new THREE.Vector3();
// round 37: how high the body rides when flipped belly-up — the eye tops
// (local y 1.205) just touch the ground, nothing sinks (plus the leg drop)
const FLIP_LIFT = 1.38;
// round 37: the visible leg length is 70 % of before, so the whole body
// rides 0.16 lower (the feet still reach the ground exactly)
const LEG_DROP = 0.16;

function limb(a, b, r, mat) { // a cylinder between two local points
  const d = new THREE.Vector3().subVectors(b, a);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 8), mat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(UP, d.normalize());
  return m;
}

export function createCrab() {
  const group = new THREE.Group();  // world placement: x/z + ground tilt
  const body = new THREE.Group();   // everything rides on this; flip turns this
  group.add(body);

  const shellM = new THREE.MeshStandardMaterial({ color: ORANGE, roughness: 0.3, metalness: 0.08 });
  const creamM = new THREE.MeshStandardMaterial({ color: CREAM, roughness: 0.55 });
  const darkM = new THREE.MeshStandardMaterial({ color: DARK, roughness: 0.4 });
  const whiteM = new THREE.MeshStandardMaterial({ color: 0xfefefe, roughness: 0.2 });
  const blackM = new THREE.MeshStandardMaterial({ color: 0x14100c, roughness: 0.3 });
  const pinkM = new THREE.MeshStandardMaterial({ color: PINK, roughness: 0.45 });
  const cOr = new THREE.Color(ORANGE), cRed = new THREE.Color(DEEP_RED);

  // --- body: width exactly 1.4 (x), top exactly 0.9 (y) ---
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 16), shellM);
  torso.scale.set(1.4, 0.84, 1.0);
  torso.position.y = 0.48;
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 12), creamM);
  belly.scale.set(1.42, 0.5, 1.02); // peeks out below/around as the cream belly
  belly.position.y = 0.3;
  body.add(torso, belly);

  // --- smile (round 35): a dark-brown laughing line, 0.36 wide, 0.035 thick,
  // on the orange face below the eyes, 0.02 in front of the body surface,
  // with a light-pink round cheek (dia 0.12) at each end ---
  const arc = Math.PI * 0.75;
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.0175, 8, 20, arc), darkM);
  mouth.rotation.z = -Math.PI / 2 - arc / 2; // arc centred on the bottom = smile
  mouth.position.set(0, 0.4, 0.511);        // torso surface z at y=0.4 + 0.02
  body.add(mouth);
  for (const s of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), pinkM);
    cheek.position.set(s * 0.166, 0.331, 0.475); // smile ends, just off the shell
    body.add(cheek);
  }

  // --- eyes: two stalks, big white ball + black pupil at the top ---
  const eyes = [];
  for (const s of [-1, 1]) {
    const stalk = new THREE.Group();
    stalk.position.set(s * 0.16, 0.82, 0.28);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.2, 8), shellM);
    rod.position.y = 0.1;
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.125, 16, 12), whiteM);
    ball.position.y = 0.26;
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 8), blackM);
    pupil.position.set(0, 0.27, 0.085);
    stalk.add(rod, ball, pupil);
    body.add(stalk);
    eyes.push(stalk);
  }

  // --- spiral shell hat: three shrinking pink rings + a tip ---
  const hat = new THREE.Group();
  // round 35: 1.6× bigger, centred on top of the head (a little back) so it
  // no longer hides behind the eyes and reads from the front too
  hat.scale.setScalar(1.6);
  hat.position.set(0, 0.86, -0.06);
  hat.rotation.z = 0.3;
  for (const [r, y] of [[0.13, 0], [0.09, 0.06], [0.055, 0.11]]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.42, 8, 18), pinkM);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = y;
    hat.add(ring);
  }
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.09, 10), pinkM);
  tip.position.y = 0.16;
  hat.add(tip);
  body.add(hat);

  // --- round 36: head marks, setPose({mark}) — 1 = "!", 2 = "?". Fat
  // orange shapes built from a thin round column and balls (no letter art).
  // "!" = ball + capsule column above; "?" = 270° torus arc + ball below.
  const markM = new THREE.MeshStandardMaterial({
    color: 0xffa63e, roughness: 0.35, emissive: 0xffa63e, emissiveIntensity: 0.3 });
  const bang = new THREE.Group();
  const bRod = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.26, 4, 10), markM);
  bRod.position.y = 0.26;
  const bBall = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), markM);
  bang.add(bRod, bBall);
  const qm = new THREE.Group();
  const qArc = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.07, 8, 18, Math.PI * 1.5), markM);
  qArc.rotation.z = -Math.PI / 4;   // the gap opens at the bottom
  qArc.position.y = 0.16;
  const qBall = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), markM);
  qBall.position.set(0.095, 0.02, 0);
  qm.add(qArc, qBall);
  bang.visible = qm.visible = false;
  const markG = new THREE.Group();
  markG.position.set(0, 1.5, 0);   // clear of the (stretching) eyes and hat
  markG.add(bang, qm);
  body.add(markG);

  // --- claws (round 35): arm from the shoulder to the wrist, and a real
  // pincer — two crescent fingers (fat at the wrist, tapering to a point)
  // hinged 35° open so the gap between them is clearly visible.
  // Big claw: 0.55 wide × 0.6 long; small: 0.25 wide × 0.3 long. ---
  const OPEN = 35 * Math.PI / 180;
  // round 37: one smooth pincer finger — a single connected tube swept along
  // the same crescent centreline, fat 0.15 at the wrist tapering to 0.03 at
  // the tip (no rows of beads any more). Same size, hinge and place as before.
  function pincerGeo(pts, r0, r1, segs, radial) {
    const curve = new THREE.CatmullRomCurve3(pts);
    const fr = curve.computeFrenetFrames(segs, false);
    const pos = [], nor = [], uv = [], idx = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs, c = curve.getPoint(t), r = r0 + (r1 - r0) * t;
      const N = fr.normals[i], B = fr.binormals[i];
      for (let j = 0; j <= radial; j++) {
        const a = (j / radial) * Math.PI * 2;
        const nx = -Math.cos(a) * N.x + Math.sin(a) * B.x;
        const ny = -Math.cos(a) * N.y + Math.sin(a) * B.y;
        const nz = -Math.cos(a) * N.z + Math.sin(a) * B.z;
        pos.push(c.x + r * nx, c.y + r * ny, c.z + r * nz);
        nor.push(nx, ny, nz);
        uv.push(t, j / radial);
      }
    }
    for (let i = 0; i < segs; i++) for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j, b = a + radial + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setIndex(idx);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    return geo;
  }
  const capGeo = new THREE.SphereGeometry(1, 10, 8);
  function claw(sx, w, len) {
    const shoulder = new THREE.Vector3(sx * 0.38, 0.4, 0.4);
    const wrist = new THREE.Vector3(sx * (len > 0.4 ? 0.52 : 0.44), 0.36, len > 0.4 ? 0.74 : 0.64);
    body.add(limb(shoulder, wrist, len > 0.4 ? 0.07 : 0.05, shellM));
    const g = new THREE.Group(); // pivot: setPose('claw') lifts this
    g.position.copy(wrist);
    const ds = len / 12, r0 = 0.15, r1 = 0.03, kx = w / (2 * r0);
    for (const s of [-1, 1]) {          // s=-1 upper finger, s=+1 lower
      const f = new THREE.Group();
      f.rotation.x = s * OPEN / 2;      // hinge: 35° between the two fingers
      const pts = [];                   // the old crescent centreline
      let py = 0, pz = 0;
      for (let k = 0; k < 12; k++) {
        pts.push(new THREE.Vector3(0, py, pz));
        const th = -s * (0.55 - 1.5 * k / 11); // start out, curve in: crescent
        pz += Math.cos(th) * ds;
        py += Math.sin(th) * ds;
      }
      const tube = new THREE.Mesh(pincerGeo(pts, r0, r1, 36, 12), shellM);
      tube.scale.x = kx;                // same width stretch as the old beads
      f.add(tube);
      for (const [p, r] of [[pts[0], r0], [pts[11], r1]]) { // round caps
        const cap = new THREE.Mesh(capGeo, shellM);
        cap.position.copy(p);
        cap.scale.set(r * kx, r, r);
        f.add(cap);
      }
      g.add(f);
    }
    body.add(g);
    return g;
  }
  const bigClaw = claw(-1, 0.55, 0.6);   // left: the big one
  const smallClaw = claw(1, 0.25, 0.3);  // right: the small one

  // --- legs (round 35): 3 per side; upper leg out+up to the knee, then the
  // shin angles 0.25 further OUT and tapers to a point at the foot. Colour:
  // a little darker orange than the body (the old black sticks are gone).
  // Shins are unit-height cylinders hung from the knee, so groundLegs()
  // still sets each length exactly (feet never sink or float). ---
  const legM = new THREE.MeshStandardMaterial({ color: 0xc2521f, roughness: 0.45 });
  const DOWN = new THREE.Vector3(0, -1, 0);
  const tmpD = new THREE.Vector3();
  const legs = [];
  for (const s of [-1, 1]) {
    for (const zi of [-0.3, 0, 0.3]) {
      const root = new THREE.Vector3(s * 0.55, 0.42, zi * 0.8);
      const knee = new THREE.Vector3(s * 0.82, 0.56, zi * 1.45);
      body.add(limb(root, knee, 0.063, shellM));   // round 37: 1.4× thicker
      const joint = new THREE.Mesh(new THREE.SphereGeometry(0.077, 10, 8), shellM);
      joint.position.copy(knee);
      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.049, 0.014, 1, 8), legM);
      shin.geometry.translate(0, -0.5, 0); // origin at the top: hangs from the knee
      shin.position.copy(knee);
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), legM);
      body.add(joint, shin, foot);
      legs.push({ s, knee, fx: knee.x + s * 0.25, fz: knee.z, shin, foot });
    }
  }

  // Planted-foot gait (round 35): a foot on the ground stays at the SAME
  // world spot — it slides back through the body frame by exactly how much
  // the body advances, so it never skates. The swing foot lifts 0.12 and
  // reaches forward. One step = 0.34 (A = 0.17 each way); neighbouring legs
  // are half a step out of phase. group must be placed + updateMatrixWorld()
  // first; phase advances at WALK*2π/0.68 in crab-ai.js.
  const TAU = Math.PI * 2, A = 0.17, LIFT = 0.12;
  const lead = new THREE.Vector3();
  // air > 0 (round 37, flipped on the back): the feet flutter in the air
  // above the knees instead of touching the ground
  function groundLegs(phase = 0, moving = false, sideSign = 1, air = 0) {
    for (let i = 0; i < legs.length; i++) {
      const L = legs[i];
      if (air > 0) {
        L.plant = null; L.prevC = -1;
        tmpV.copy(L.knee);
        body.localToWorld(tmpV);
        const w = phase * 1.6 + i * 2.09;
        tmpV.y += 0.34 + 0.13 * Math.sin(w);
        tmpV.x += 0.10 * Math.sin(w * 0.9 + 1.3);
        tmpV.z += 0.10 * Math.cos(w * 0.8);
        body.worldToLocal(tmpV);
        tmpD.subVectors(tmpV, L.knee);
        L.shin.scale.y = Math.max(0.04, tmpD.length());
        L.shin.quaternion.setFromUnitVectors(DOWN, tmpD.normalize());
        L.shin.position.copy(L.knee);
        L.foot.position.copy(tmpV);
        continue;
      }
      let c = ((phase + i * Math.PI) / TAU) % 1; if (c < 0) c += 1;
      // home (rest spot) and the plant-ahead point, both on the ground
      tmpV.set(L.fx, 0, L.fz);
      body.localToWorld(tmpV);
      const hy = height(tmpV.x, tmpV.z) + 0.02;
      lead.set(L.fx - sideSign * A, 0, L.fz);   // travel is local -x*sideSign
      body.localToWorld(lead);
      const ly = height(lead.x, lead.z) + 0.02;
      if (!moving) { L.plant = null; L.prevC = -1; }
      let wx, wy, wz;
      if (!moving) {
        wx = tmpV.x; wy = hy; wz = tmpV.z;
      } else {
        if (c < L.prevC || !L.plant) {          // stance just started: plant
          L.plant = { x: lead.x, y: ly, z: lead.z };
        }
        if (c < 0.5) {                          // stance: foot glued to the spot
          wx = L.plant.x; wy = L.plant.y; wz = L.plant.z;
        } else {                                // swing: lift 0.12, reach forward
          const u = (c - 0.5) * 2, k = Math.sin(Math.PI * u);
          wx = L.plant.x + (lead.x - L.plant.x) * u;
          wz = L.plant.z + (lead.z - L.plant.z) * u;
          wy = L.plant.y + (ly - L.plant.y) * u + LIFT * k;
        }
        L.prevC = c;
      }
      tmpV.set(wx, wy, wz);
      body.worldToLocal(tmpV);
      tmpD.subVectors(tmpV, L.knee);
      L.shin.scale.y = Math.max(0.04, tmpD.length());
      L.shin.quaternion.setFromUnitVectors(DOWN, tmpD.normalize());
      L.shin.position.copy(L.knee);
      L.foot.position.copy(tmpV);
    }
  }

  // values: { eye, claw, red, flip, shake, mark } — defaults 0.
  // round 36: shake swings both claws side to side (happy waving);
  // mark shows the "!" (1) or "?" (2) above the head.
  function setPose(v) {
    const p = Object.assign({ eye: 0, claw: 0, red: 0, flip: 0, shake: 0, mark: 0 }, v);
    eyes[0].scale.y = eyes[1].scale.y = 1 + Math.max(0, p.eye);
    bigClaw.rotation.x = -p.claw;          // the big claw lifts up
    smallClaw.rotation.x = -p.claw * 0.4;
    bigClaw.rotation.y = p.shake * 0.6;   // round 36: wave left-right
    smallClaw.rotation.y = -p.shake * 0.4;
    shellM.color.copy(cOr).lerp(cRed, Math.min(1, Math.max(0, p.red)));
    body.rotation.z = p.flip;             // rollover (flip mode)
    // round 37: flipped = belly up, resting on the hat and the eye tops
    // (nothing sinks into the ground); the lift follows the roll
    body.position.y = Math.sin(Math.min(Math.PI, Math.max(0, p.flip)) / 2) * FLIP_LIFT - LEG_DROP;
    bang.visible = p.mark === 1;
    qm.visible = p.mark === 2;
  }

  group.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  setPose({});
  return { group, setPose, groundLegs };
}