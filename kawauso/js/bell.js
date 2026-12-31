// bell.js — round 22: three golden bells, the tower door (three seals), the
// lit windows and the goal. F within 1.8: swing 5x easing out, two gold rings,
// ten sparks, WebAudio "kaan" (2 s). First ring lights a window; three open
// the door inward. Spots probed with tools/bellprobe*.mjs: walkable, slope <
// 0.15, 1.5-3.5 beside the trail, clear of solids/tramps/crates/steps; bell 3
// sits 1.55 from the water on the dry side (the trail never comes within 4).
import * as THREE from 'three';
import { height, TOWER_POS } from './ground.js';
import { TRAMP_SPOTS } from './tramp.js';
import { tuftGeometry } from './grass.js';
import { stemGeometry, headGeometry, centerGeometry } from './flowers.js';

// round 33: bell 2 moved from the terrace shelf (55.75, 58.5) onto the MID
// step top (40.9, 66.6, 3.6 across). It sits 0.8 to the BACK (away from the
// trail below, on the trampoline-3 side) so the posts and stone stay on the
// flat top and the otter can stand in front; it faces the trail so the bell
// and the orange cloth are visible from below. y = the step top, same formula
// as step.js's mid entry (above: trampoline 3, rise 6.3, cloth + 0.4).
const MID = { x: 40.9, z: 66.6 };
const BACK = (() => { // unit vector away from trampoline 3 (the approach side)
  const t = TRAMP_SPOTS[2];
  const dx = MID.x - t.x, dz = MID.z - t.z, L = Math.hypot(dx, dz);
  return [dx / L, dz / L];
})();
const SPOTS = [
  { x: 3.0, z: 55.5, cloth: 0x3fa34d },   // 1: forest clearing rim, green cloth
  // 2: on the mid step top, 0.8 back from the middle, facing the trail
  { x: MID.x + BACK[0] * 0.8, z: MID.z + BACK[1] * 0.8, cloth: 0xe8862e,
    onStep: true, face: Math.atan2(-BACK[0], -BACK[1]) },
  { x: 55.5, z: 6.5, cloth: 0x3fb8c9 },  // 3: falls pond edge, aqua cloth
];

export function createBells(scene) {
  const wood = new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 0.9 });
  const bellGeo = new THREE.SphereGeometry(0.3, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.6);
  const bells = SPOTS.map((sp, i) => {
    const g = new THREE.Group();
    const t3 = TRAMP_SPOTS[2];
    const y = sp.onStep ? height(t3.x, t3.z) + 0.4 + 6.3 : height(sp.x, sp.z);
    g.position.set(sp.x, y, sp.z);
    g.rotation.y = sp.face !== undefined ? sp.face : i * 0.9 + 0.4;
    scene.add(g);
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 2.4, 8), wood);
      post.position.set(s * 0.85, 1.2, 0); post.castShadow = true; g.add(post);
    }
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.1, 8), wood);
    beam.rotation.z = Math.PI / 2; beam.position.y = 2.33; beam.castShadow = true; g.add(beam);
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.55),
      new THREE.MeshStandardMaterial({ color: sp.cloth, side: THREE.DoubleSide, roughness: 0.9 }));
    cloth.position.set(0.45, 2.03, 0.07); g.add(cloth);
    const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.82, 0.1, 14),
      new THREE.MeshStandardMaterial({ color: 0x9a9a92, roughness: 0.95 }));
    stone.position.y = 0.05; stone.receiveShadow = true; g.add(stone);
    const pivot = new THREE.Group(); pivot.position.y = 2.26; g.add(pivot);
    const mat = new THREE.MeshStandardMaterial({ color: 0xd9a520, metalness: 0.55, roughness: 0.35 });
    const bell = new THREE.Mesh(bellGeo, mat);
    bell.scale.set(1, 1.25, 1); bell.position.y = -0.3; bell.castShadow = true; pivot.add(bell);
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.4, 6), wood);
    rope.position.y = -0.78; pivot.add(rope);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xd8382e, roughness: 0.5 }));
    ball.position.y = -1.0; pivot.add(ball);
    return { x: sp.x, y, z: sp.z, rung: false, swing: -1, mat, pivot };
  });

  // round 33: bell 2's old shelf (55.75, 58.5) — the flat stone left with the
  // bell; the bare spot gets a little dressing instead: 6 grass tufts and one
  // cluster of 3 flowers (same shapes as the step tops).
  {
    const tuftMat = new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 1, side: THREE.DoubleSide });
    const tGeo = tuftGeometry(6, 0.4);
    const stem = stemGeometry(), head = headGeometry(5), center = centerGeometry();
    head.translate(stem.topX, stem.topY - 0.005, 0);
    center.geo.translate(stem.topX, stem.topY - 0.005, 0);
    const petalM = new THREE.MeshStandardMaterial({
      vertexColors: true, color: 0xffd94a, roughness: 0.9, side: THREE.DoubleSide });
    const centerM = new THREE.MeshStandardMaterial({ color: center.col, roughness: 0.8 });
    const ox = 55.75, oz = 58.5;
    for (let k = 0; k < 6; k++) {
      const a = k / 6 * Math.PI * 2 + 0.4, r = 0.5 + (k % 3) * 0.28;
      const x = ox + Math.cos(a) * r, z = oz + Math.sin(a) * r;
      const t = new THREE.Mesh(tGeo, tuftMat);
      t.position.set(x, height(x, z) - 0.03, z);
      t.rotation.y = a; t.scale.setScalar(0.8 + (k % 3) * 0.15);
      scene.add(t);
    }
    for (let k = 0; k < 3; k++) {
      const a = k / 3 * Math.PI * 2 + 0.9;
      const x = ox + 1.15 + Math.cos(a) * 0.16, z = oz + 0.5 + Math.sin(a) * 0.16;
      const f = new THREE.Group();
      f.add(new THREE.Mesh(stem.geo, tuftMat),
        new THREE.Mesh(head, petalM), new THREE.Mesh(center.geo, centerM));
      f.position.set(x, height(x, z) - 0.02, z);
      f.rotation.y = a * 1.7; f.scale.setScalar(0.9);
      scene.add(f);
    }
  }

  // ---- effects: 2 spread rings + 10 sparks per bell, 60 confetti ----
  const fx = [];
  const ringGeo = new THREE.TorusGeometry(1, 0.035, 8, 40);
  const sparkGeo = new THREE.SphereGeometry(0.055, 6, 5);
  const confGeo = new THREE.PlaneGeometry(0.09, 0.13);
  // round 23: goal confetti — yellow / sky blue / peach / yellow-green
  const CONF_COLORS = [0xf5d33f, 0x8fd8f2, 0xf7a8c4, 0xb5e059];
  function puff(kind, n) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(kind === 'ring' ? ringGeo : kind === 'spark' ? sparkGeo : confGeo,
        new THREE.MeshBasicMaterial({
          color: kind === 'conf' ? CONF_COLORS[(Math.random() * 4) | 0] : 0xffd76a,
          transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
      m.visible = false; m.renderOrder = 4; scene.add(m);
      fx.push({ m, kind, life: 0, max: 1, vx: 0, vy: 0, vz: 0, rx: 0 });
    }
  }
  puff('ring', 6); puff('spark', 30); puff('conf', 90);
  function emit(kind, at, n) {
    let c = 0;
    for (const p of fx) {
      if (p.kind !== kind || p.life > 0 || c >= n) continue;
      const a = Math.random() * Math.PI * 2;
      p.life = p.max = kind === 'ring' ? 0.9 : kind === 'spark' ? 1.2 : 3.4;
      p.m.visible = true;
      // round 23: confetti spreads wide around the camera→otter midpoint so
      // it fills the whole screen during the goal
      p.m.position.set(
        at.x + (kind === 'ring' ? 0 : kind === 'conf' ? (Math.random() - 0.5) * 9 : Math.cos(a) * 0.3),
        at.y + (kind === 'ring' ? 1.5 : kind === 'conf' ? Math.random() * 3.5 : 0.2),
        at.z + (kind === 'ring' ? 0 : kind === 'conf' ? (Math.random() - 0.5) * 9 : Math.sin(a) * 0.3));
      p.m.scale.setScalar(kind === 'ring' ? 0.3 : 1);
      p.m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
      p.vx = kind === 'spark' ? Math.cos(a) * 1.2 : (Math.random() - 0.5) * 3;
      p.vz = kind === 'spark' ? Math.sin(a) * 1.2 : (Math.random() - 0.5) * 3;
      p.vy = kind === 'spark' ? 2 + Math.random() * 1.5 : kind === 'conf' ? 3 + Math.random() * 2.5 : 0;
      p.rx = (Math.random() - 0.5) * 8;
      c++;
    }
  }
  // ---- "kaan": two seconds, built in WebAudio ----
  let AC = null;
  function kaan() {
    if (typeof window === 'undefined') return;
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const t0 = AC.currentTime, out = AC.createGain();
    out.gain.setValueAtTime(0.0001, t0);
    out.gain.exponentialRampToValueAtTime(0.4, t0 + 0.015);
    out.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.0);
    out.connect(AC.destination);
    for (const [f, a] of [[660, 1], [1318, 0.45], [1975, 0.22], [2630, 0.1]]) {
      const o = AC.createOscillator(), og = AC.createGain();
      o.frequency.value = f * (1 + (Math.random() - 0.5) * 0.004); og.gain.value = a;
      o.connect(og); og.connect(out); o.start(t0); o.stop(t0 + 2.05);
    }
  }
  // ---- tower windows (light up one per first ring) + door ----
  const faceA = Math.atan2(-8 - TOWER_POS.x, 14 - TOWER_POS.z);
  const baseY = height(TOWER_POS.x, TOWER_POS.z) - 0.25;
  const dirX = Math.sin(faceA), dirZ = Math.cos(faceA);
  // round 24: real tower windows — arched glass (w 0.5, h 0.8) in a wood
  // frame with a cross muntin and a small stone sill below, set like a spiral
  // staircase on the door face: low-left, mid-right, high-left (every pair
  // >1.2 apart). Unlit = dark blue-grey glass. The first ring lights one: it
  // stays dark for the cutscene's first 0.5 s, then pops bright warm yellow
  // (scale 1.4× → 1×) with a faint halo on the wall around it.
  const wallR = (y) => { // tower lathe profile (tower.js), radius at height y
    const P = [[0.6, 1.62], [1.7, 1.45], [3.1, 1.32], [4.3, 1.26], [4.85, 1.32]];
    for (let i = 1; i < P.length; i++)
      if (y <= P[i][0]) {
        const t = (y - P[i - 1][0]) / (P[i][0] - P[i - 1][0]);
        return P[i - 1][1] + (P[i][1] - P[i - 1][1]) * t;
      }
    return 1.32;
  };
  const archGeo = (w, h) => { // arch: base at y=0, round top, radius w/2
    const r = w / 2, s = new THREE.Shape();
    s.moveTo(-r, 0); s.lineTo(-r, h - r);
    s.absarc(0, h - r, r, Math.PI, 0, true);
    s.lineTo(r, 0); s.closePath();
    return new THREE.ShapeGeometry(s, 20);
  };
  const winWood = new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 0.9 });
  const winStone = new THREE.MeshStandardMaterial({ color: 0x9a9a92, roughness: 0.95 });
  const frameGeo = archGeo(0.62, 0.92), glassGeo = archGeo(0.5, 0.8);
  const haloGeo = new THREE.CircleGeometry(0.78, 26);
  // round 25: the low-left window used to sit at faceA - 0.5, where its sill
  // overlapped the door's stone arch. Moved further left so the widest part
  // (the 0.7 sill) clears the arch/jamb outer edge (0.8 from the door line)
  // by 0.3: lateral = 1.47*sin(a - faceA) = -1.45 -> a = faceA - 1.4055,
  // used 1.4065 so the gap is 0.3002 (never a hair under).
  const wins = [[faceA - 1.4065, 1.7], [faceA + 0.55, 2.9], [faceA - 0.45, 4.1]]
    .map(([a, y]) => {
      const R = wallR(y) + 0.02;
      const grp = new THREE.Group();
      grp.position.set(TOWER_POS.x + Math.sin(a) * R, baseY + y,
        TOWER_POS.z + Math.cos(a) * R);
      grp.rotation.y = a; scene.add(grp);
      const frame = new THREE.Mesh(frameGeo, winWood);
      frame.position.z = 0.015; grp.add(frame);
      const mesh = new THREE.Mesh(glassGeo, new THREE.MeshBasicMaterial({
        color: 0x4e5d6b, transparent: true, opacity: 0.95 }));
      mesh.position.set(0, 0.06, 0.045); grp.add(mesh);
      const mv = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.72, 0.03), winWood);
      mv.position.set(0, 0.42, 0.06); grp.add(mv);
      const mh = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.03), winWood);
      mh.position.set(0, 0.42, 0.06); grp.add(mh);
      const sill = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.09, 0.16), winStone);
      sill.position.set(0, 0.0, 0.05); grp.add(sill);
      const halo = new THREE.Mesh(haloGeo, new THREE.MeshBasicMaterial({
        color: 0xfff0a8, transparent: true, opacity: 0, depthWrite: false,
        blending: THREE.AdditiveBlending }));
      halo.position.set(0, 0.45, 0.005); halo.visible = false; grp.add(halo);
      return { mesh, halo, lit: false, on: false, lt: 0, pop: 0 };
    });
  // round 24: a real arched wooden door (w 1.2, h 1.9) standing on the
  // ground: stone frame, five vertical planks (3 + 2 over the seam strip),
  // two black iron bands, round handles, three round seals in the middle
  // (each turns gold with its bell), one low stone step in front. It opens
  // as two leaves splitting inward; behind them a dark backing and a warm
  // yellow glow.
  const dg = new THREE.Group();
  dg.position.set(TOWER_POS.x + dirX * 1.58, baseY, TOWER_POS.z + dirZ * 1.58);
  dg.rotation.y = faceA; scene.add(dg);
  const doorShape = (w, h) => {
    const r = w / 2, s = new THREE.Shape();
    s.moveTo(-r, 0); s.lineTo(-r, h - r);
    s.absarc(0, h - r, r, Math.PI, 0, true);
    s.lineTo(r, 0); s.closePath();
    return s;
  };
  const doorWood = new THREE.MeshStandardMaterial({ color: 0x7a4a28, roughness: 0.85 });
  const grooveM = new THREE.MeshStandardMaterial({ color: 0x54331c, roughness: 0.9 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x4a4a52, metalness: 0.6, roughness: 0.5 });
  const leafGeo = new THREE.ExtrudeGeometry(doorShape(0.59, 1.9),
    { depth: 0.07, bevelEnabled: false });
  const leafL = new THREE.Group(); leafL.position.set(-0.6, 0, 0); dg.add(leafL);
  const leafR = new THREE.Group(); leafR.position.set(0.6, 0, 0); dg.add(leafR);
  const panelL = new THREE.Mesh(leafGeo, doorWood);
  panelL.position.set(0.295, 0, -0.035); panelL.castShadow = true; leafL.add(panelL);
  const panelR = new THREE.Mesh(leafGeo, doorWood);
  panelR.position.set(-0.295, 0, -0.035); panelR.castShadow = true; leafR.add(panelR);
  // plank grooves: 3 planks on the left leaf, 2 on the right — five total
  for (const gx of [0.197, 0.394]) {
    const gr = new THREE.Mesh(new THREE.BoxGeometry(0.02, 1.5, 0.02), grooveM);
    gr.position.set(gx, 0.75, 0.045); leafL.add(gr);
  }
  const grR = new THREE.Mesh(new THREE.BoxGeometry(0.02, 1.5, 0.02), grooveM);
  grR.position.set(-0.295, 0.75, 0.045); leafR.add(grR);
  // two black iron bands + round handles
  for (const [leaf, sx] of [[leafL, 1], [leafR, -1]]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.09, 0.11), iron);
    band.position.set(sx * 0.295, 0.55, 0.01); leaf.add(band);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), iron);
    knob.position.set(sx * 0.52, 0.95, 0.06); leaf.add(knob);
  }
  // round 25: the middle strip over the seam is gone — once the doors open
  // it (and the seals on it) hung in mid-air. The three seals now ride on the
  // leaves themselves (left / right / left), on each panel's front face, clear
  // of the planks' grooves and handles, so they swing open with the doors.
  const sealHosts = [leafL, leafR, leafL];
  const sealXs = [0.295, -0.14, 0.295];
  const sealsArr = [1.25, 0.95, 0.65].map((sy, i) => {
    const seal = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.05, 12),
      new THREE.MeshStandardMaterial({ color: 0x77685a, metalness: 0.4, roughness: 0.5 }));
    seal.rotation.x = Math.PI / 2;
    seal.position.set(sealXs[i], sy, 0.06); // proud of the panel front (z 0.035)
    sealHosts[i].add(seal);
    return seal;
  });
  // stone frame: jambs + a round arch over the top, and one low step
  for (const sx of [-1, 1]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.9, 0.34), winStone);
    jamb.position.set(sx * 0.7, 0.95, 0.02); jamb.castShadow = true; dg.add(jamb);
  }
  const arch = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.1, 8, 20, Math.PI), winStone);
  arch.position.set(0, 1.9, 0.02); arch.castShadow = true; dg.add(arch);
  const stepStone = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.18, 0.5), winStone);
  stepStone.position.set(0, 0.0, 0.45); stepStone.receiveShadow = true; dg.add(stepStone);
  // inside: dark backing (so the open door never shows through) + warm glow
  const backing = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.95),
    new THREE.MeshBasicMaterial({ color: 0x241a12 }));
  backing.position.set(0, 0.95, -0.12); dg.add(backing);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.85),
    new THREE.MeshBasicMaterial({ color: 0xffd76a, transparent: true, opacity: 0 }));
  glow.position.set(0, 0.95, -0.1); dg.add(glow);
  const doorFront = { x: TOWER_POS.x + dirX * 2.6, z: TOWER_POS.z + dirZ * 2.6 };
  // ---- HUD: corner icons, bottom hint, goal overlay ----
  const hud = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (hud) {
    hud.width = 240; hud.height = 76;
    // round 23: 24 px from the top-right corner (the きんの かい counter moved
    // below it in step.js so the two never overlap)
    hud.style.cssText = 'position:fixed;top:24px;right:24px;pointer-events:none;z-index:5;display:none;';
    document.body.appendChild(hud);
  }
  const SH = '-3px -3px 0 #4a3826,3px -3px 0 #4a3826,-3px 3px 0 #4a3826,3px 3px 0 #4a3826,0 6px 14px rgba(40,30,10,.35)';
  const FONT = '"Arial Rounded MT Bold","Hiragino Maru Gothic ProN",sans-serif';
  const mkDiv = (css) => {
    const d = typeof document !== 'undefined' ? document.createElement('div') : null;
    if (d) { d.style.cssText = css; document.body.appendChild(d); }
    return d;
  };
  function drawHud() {
    if (!hud) return;
    hud.style.display = 'block';
    const c = hud.getContext('2d');
    c.clearRect(0, 0, 240, 76);
    bells.forEach((b, i) => {
      const x = 42 + i * 78, y = 40, gold = b.rung;
      // round 23: no box — rung = gold, not yet = faint see-through white
      c.fillStyle = gold ? '#f2c230' : 'rgba(255,255,255,0.45)';
      c.beginPath(); c.moveTo(x - 16, y + 8);
      c.quadraticCurveTo(x - 16, y - 18, x, y - 20);
      c.quadraticCurveTo(x + 16, y - 18, x + 16, y + 8);
      c.closePath(); c.fill(); c.fillRect(x - 20, y + 8, 40, 5);
      c.beginPath(); c.arc(x, y + 18, 4, 0, 7); c.fill();
    });
  }
  const hint = mkDiv(`position:fixed;bottom:13%;left:0;right:0;text-align:center;pointer-events:none;` +
    `display:none;z-index:5;letter-spacing:.08em;color:#fff;font:800 32px ${FONT};text-shadow:${SH};`);
  // round 23: three separate goal texts — ゴール! at 18% from the top, the
  // time at 30%, "Enter で はじめから" 10% up from the bottom (clear of the
  // otter's face, which the goal camera keeps in the lower half)
  const GT_SH = '-4px -4px 0 #4a3826,4px -4px 0 #4a3826,-4px 4px 0 #4a3826,4px 4px 0 #4a3826,0 8px 18px rgba(40,30,10,.4)';
  const goalTitle = mkDiv(`position:fixed;top:18%;left:0;right:0;text-align:center;pointer-events:none;` +
    `display:none;z-index:6;color:#ffd94a;letter-spacing:.1em;font:800 64px ${FONT};text-shadow:${GT_SH};`);
  const goalTime = mkDiv(`position:fixed;top:30%;left:0;right:0;text-align:center;pointer-events:none;` +
    `display:none;z-index:6;color:#fff;letter-spacing:.1em;font:800 34px ${FONT};text-shadow:${GT_SH};`);
  const goalEnter = mkDiv(`position:fixed;bottom:10%;left:0;right:0;text-align:center;pointer-events:none;` +
    `display:none;z-index:6;color:#fff;letter-spacing:.08em;font:800 24px ${FONT};text-shadow:${GT_SH};`);
  function showGoal(timeSec) {
    if (!goalTime) return;
    const m = Math.floor(timeSec / 60), s = Math.floor(timeSec % 60);
    goalTitle.textContent = 'ゴール!';
    goalTime.textContent = `${m} ぷん ${s} びょう`;
    goalEnter.textContent = 'Enter で はじめから';
    for (const d of [goalTitle, goalTime, goalEnter]) d.style.display = 'block';
  }
  let doorT = -1;   // -1 closed, 0..1.5 opening
  let doorHold = 0; // round 23: the third bell waits for the window pop first
  function rungCount() { return bells.reduce((n, b) => n + (b.rung ? 1 : 0), 0); }
  function nearBell(pos) {
    let best = null, bd = 1.8;
    for (const b of bells) {
      // round 33: out of reach — more than 1.5 below/above the bell (e.g.
      // standing on the ground under the mid step), F does not ring it
      if (Math.abs(pos.y - b.y) > 1.5) continue;
      const d = Math.hypot(pos.x - b.x, pos.z - b.z);
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }
  // returns true when this ring is the bell's FIRST (lights a window / camera)
  function ring(b) {
    b.swing = 0;
    emit('ring', b, 2); emit('spark', b, 10); kaan();
    if (b.rung) return false;
    b.rung = true;
    const n = rungCount();
    const w = wins[n - 1];
    if (w && !w.lit) { w.lit = true; w.lt = 0; } // lights 0.5 s into the cutscene
    const seal = sealsArr[n - 1]; // round 24: one more seal turns gold
    if (seal) { seal.material.color.setHex(0xd9a520); seal.material.emissive.setHex(0x6b4a10); }
    drawHud();
    if (n === 3) doorHold = 1.2; // window first, then the door opens on camera
    return true;
  }
  function update(dt, t) {
    for (const b of bells) {
      if (b.swing >= 0) {
        b.swing += dt;
        const ang = 0.5 * Math.sin(b.swing * Math.PI * 2 * 2.1) * Math.exp(-b.swing * 1.9);
        b.pivot.rotation.z = Math.abs(ang) < 0.004 && b.swing > 2.2 ? 0 : ang;
        if (b.swing > 2.6) b.swing = -1;
      }
      const target = b.rung ? 0.5 : 0;
      b.mat.emissive.setHex(0x8a6010);
      b.mat.emissiveIntensity += (target - b.mat.emissiveIntensity) * Math.min(1, dt * 5);
    }
    for (const p of fx) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) { p.m.visible = false; continue; }
      const k = p.life / p.max;
      if (p.kind === 'ring') {
        p.m.scale.setScalar(0.3 + (1 - k) * 2.4);
        p.m.material.opacity = k * 0.9;
      } else {
        p.m.position.x += p.vx * dt; p.m.position.z += p.vz * dt;
        p.m.position.y += p.vy * dt;
        p.vy -= (p.kind === 'spark' ? 3 : 4.5) * dt;
        p.m.rotation.x += p.rx * dt; p.m.rotation.y += p.rx * 0.7 * dt;
        p.m.material.opacity = Math.min(1, k * 2);
      }
    }
    wins.forEach((w, i) => {
      if (!w.lit) return;
      w.lt += dt;
      if (w.lt < 0.5) return; // cutscene opens on the dark window
      if (!w.on) {
        w.on = true; w.pop = 0; w.halo.visible = true;
        w.mesh.material.color.setHex(0xffd76a);
      }
      w.pop += dt;
      const s = 1 + 0.4 * Math.max(0, 1 - w.pop / 0.35); // 1.4× pop, eases back
      w.mesh.scale.set(s, s, 1); w.halo.scale.set(s, s, 1);
      w.mesh.material.opacity = 0.92 + Math.sin(t * 3 + i) * 0.08;
      w.halo.material.opacity = 0.24 + Math.sin(t * 3 + i) * 0.07;
    });
    if (doorHold > 0) { doorHold -= dt; if (doorHold <= 0) doorT = 0; }
    if (doorT >= 0 && doorT < 1.5) {
      doorT = Math.min(1.5, doorT + dt);
      const p = doorT / 1.5, s = p * p * (3 - 2 * p);
      // round 24: splits into two leaves, both swinging inward
      leafL.rotation.y = s * 1.9; leafR.rotation.y = -s * 1.9;
      glow.material.opacity = s * (0.7 + Math.sin(t * 9) * 0.12);
    }
  }
  function hintText(pos, active) {
    if (!hint) return;
    const show = active && doorT < 0 &&
      Math.hypot(pos.x - doorFront.x, pos.z - doorFront.z) < 7;
    hint.style.display = show ? 'block' : 'none';
    if (show) hint.textContent = `かねを 3 つ ならそう (いま ${rungCount()} つ)`;
  }
  return {
    list: bells, doorFront, ring, nearBell, update, hintText, showGoal, rungCount,
    doorOpen: () => (doorT < 0 ? 0 : doorT / 1.5),
    // round 23: confetti centred between the camera and the otter, so it
    // fills the screen around the goal framing
    celebrate: (p, cam) => {
      const at = cam ? { x: (cam.x + p.x) / 2, y: p.y, z: (cam.z + p.z) / 2 } : p;
      emit('conf', at, 90);
    },
    state: () => bells.map(b => ({ x: b.x, y: b.y, z: b.z, rung: b.rung })),
  };
}