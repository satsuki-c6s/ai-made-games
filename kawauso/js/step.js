// step.js — round 20: three tall rock steps you can stand on, plus the gold
// shell on each top. Angular pillars with STRAIGHT vertical sides (no climbing),
// a perfectly flat top with grass + flowers, and a thin bright-yellow line
// around the top edge — the "you may stand here" mark. Routes up: the low step
// with one crate, the mid step with a normal trampoline bounce (7.0 > 6.3),
// the high step with a big bounce on trampoline 4 (11.5 > 10.2). Touching a
// shell makes it flash away and counts up at the top right. Physics shares
// main.js's 1/120 s substeps; this file owns look + contacts.
// round 33: the mid top holds bell 2 instead — two shells (low + high),
// counter "きんの かい ◯/2".
import * as THREE from 'three';
import { height } from './ground.js';
import { TRAMP_SPOTS } from './tramp.js';
import { tuftGeometry } from './grass.js';
import { stemGeometry, headGeometry, centerGeometry } from './flowers.js';
import { blockRock } from './place-rocks.js';
import { merge } from './trees.js';

// Fixed centres (probed with tools/stepprobe.mjs, verified by stepcheck.mjs):
// off the trails, clear of trunks/rocks/trampolines and of each other.
// `above` indexes TRAMP_SPOTS: top = that cloth + `rise`. Low: top = the
// highest soil around it (ring r 4) + rise.
const SPOTS = [
  { x: -10.0, z: 58.6, half: 1.8, kind: 'low', above: -1, rise: 2.9 },
  { x: 40.9, z: 66.6, half: 1.8, kind: 'mid', above: 2, rise: 6.3 },
  { x: 68.9, z: 88.0, half: 2.0, kind: 'high', above: 3, rise: 10.2 },
];
const YELLOW = 0xffe14a;

function baseY(x, z) { // highest soil around a spot (16-sample ring, r = 4)
  let h = height(x, z);
  for (let k = 0; k < 16; k++) {
    const a = k / 16 * Math.PI * 2;
    h = Math.max(h, height(x + Math.cos(a) * 4, z + Math.sin(a) * 4));
  }
  return h;
}

// round 21: the smooth box pillar is now a stack of the SAME angular cliff
// rocks as the terrace (blockRock from place-rocks.js): 4 courses bottom to
// top, each turned / sized / offset a little, crack grass on the seams, small
// rocks + tufts around the foot, drooping grass over the top edge. The top
// course gets a dead-flat top exactly at topY (the rideable surface, height
// and side blocking are unchanged). No course reaches further than 0.3
// beyond the top face.
function flatTop(g) { // squash everything above y 0.42 onto one flat plane
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.42) p.setY(i, 0.42);
  g.computeVertexNormals();
  return g;
}

// hanging grass for the top edge: 5 blades that arc over and trail down
function droopGeo(v) {
  const parts = [], cBase = new THREE.Color(0x5f8f3e), cTip = new THREE.Color(0x3c5f2a);
  for (let b = 0; b < 5; b++) {
    const g = new THREE.PlaneGeometry(0.06, 0.7, 1, 4);
    const p = g.attributes.position, cols = [];
    for (let i = 0; i < p.count; i++) {
      const t = (0.35 - p.getY(i)) / 0.7; // 0 at the root .. 1 at the tip
      p.setXYZ(i, p.getX(i) * (1 - 0.6 * t), 0.08 - t * 0.65, t * t * 0.45);
      const c = cBase.clone().lerp(cTip, t); cols.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    g.rotateY(b * 1.25 + v * 0.7);
    parts.push(g);
  }
  return merge(parts);
}

// gold shell: squashed sphere with radiating gold/pale stripes, 0.6 across
function shellGeo() {
  const g = new THREE.SphereGeometry(0.3, 16, 10);
  g.scale(1, 0.6, 1);
  const p = g.attributes.position, cols = new Float32Array(p.count * 3), c = new THREE.Color();
  const gold = new THREE.Color(0xf5c542), pale = new THREE.Color(0xffeaa8);
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i));
    c.copy(Math.sin(a * 6) > 0 ? gold : pale);
    cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return g;
}

export function createSteps(scene) {
  const rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  const lineMat = new THREE.MeshStandardMaterial({
    color: YELLOW, emissive: 0x7a6000, roughness: 0.35 });
  const tuftMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  const stem = stemGeometry(), head = headGeometry(5), center = centerGeometry();
  head.translate(stem.topX, stem.topY - 0.005, 0);
  center.geo.translate(stem.topX, stem.topY - 0.005, 0);
  const petalM = [0, 1].map(w => new THREE.MeshStandardMaterial({
    vertexColors: true, color: w ? 0xffffff : 0xffd94a, roughness: 0.9, side: THREE.DoubleSide }));
  const centerM = new THREE.MeshStandardMaterial({ color: center.col, roughness: 0.8 });
  const tuftGeo = tuftGeometry(6, 0.4);
  const shellGeoShared = shellGeo();
  const OFF = [[-0.55, -0.45], [0.5, 0.35], [-0.1, 0.75]];   // dressing offsets (× half/1.8)
  const rockV = [0, 1, 2, 3].map(v => blockRock(v));         // bumpy courses
  const capV = [0, 1, 2, 3].map(v => flatTop(blockRock(v))); // flat-topped cap
  const droopV = [0, 1].map(droopGeo);                       // edge grass, shared
  // course layout: turn / offset / top-fraction per course (top course aligned)
  const TH = [0.03, -0.14, 0.18, 0], FR = [0.34, 0.60, 0.84, 1.0];
  const COFF = [[0.06, -0.05], [-0.07, 0.06], [0.05, 0.07], [0, 0]];

  const steps = SPOTS.map((s, i) => {
    const base = baseY(s.x, s.z);
    const topY = s.above < 0 ? base + s.rise
      : height(TRAMP_SPOTS[s.above].x, TRAMP_SPOTS[s.above].z) + 0.4 + s.rise;
    const bottom = Math.min(base, height(s.x, s.z)) - 1, w = s.half * 2;
    // local deterministic stream — layout only, nothing else reads it
    let sd = 4103 + i * 977;
    const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    const rr = (a, b) => a + rnd() * (b - a);
    const H = topY - bottom, LIM = s.half + 0.28;
    // 4 courses of cliff rock, bottom to top, each turned / sized / offset;
    // the cap course (last) has its flat top exactly at topY
    const aArr = [];
    FR.forEach((f, j) => {
      const th = j === 3 ? 0 : TH[j] + rr(-0.03, 0.03);
      const aMax = (LIM - Math.abs(COFF[j][0]) - 0.01) /
        (Math.cos(th) + Math.abs(Math.sin(th)) + 0.05);
      const a = Math.min(s.half + [0.26, 0.16, 0.08, 0][j], aMax);
      aArr.push(a);
      const yt = bottom + f * H;
      const yb = j === 0 ? bottom : bottom + FR[j - 1] * H - 0.3;
      const sy = (yt - yb) / ((j === 3 ? 0.42 : 0.44) + 0.5);
      const m = new THREE.Mesh(j === 3 ? capV[(i + j) % 4] : rockV[(i + j) % 4], rockMat);
      m.name = 'step-course';
      m.position.set(s.x + COFF[j][0], yb + 0.5 * sy, s.z + COFF[j][1]);
      m.rotation.set(0, th, 0); // turn per course; no tilt (keeps the cap level)
      m.scale.set(2 * a, sy, 2 * a);
      m.castShadow = m.receiveShadow = true;
      scene.add(m);
    });
    // grass in the cracks between courses: a tuft wedged into each seam
    for (let j = 1; j < 4; j++) {
      const r = aArr[j - 1] + 0.12;
      for (let k = 0; k < 2; k++) {
        const ang = i * 2.1 + j * 1.3 + k * Math.PI + rr(-0.4, 0.4);
        const t = new THREE.Mesh(tuftGeo, tuftMat);
        t.name = 'step-tuft';
        t.position.set(s.x + COFF[j - 1][0] + Math.cos(ang) * r,
          bottom + FR[j - 1] * H - 0.05, s.z + COFF[j - 1][1] + Math.sin(ang) * r);
        t.rotation.y = ang; t.scale.setScalar(0.6 + 0.12 * k);
        scene.add(t);
      }
    }
    // six small rocks and twelve tufts around the foot
    for (let k = 0; k < 6; k++) {
      const ang = i * 1.7 + (k / 6) * Math.PI * 2 + rr(-0.25, 0.25);
      const r = s.half + rr(0.45, 0.85);
      const x = s.x + Math.cos(ang) * r, z = s.z + Math.sin(ang) * r;
      const gh = height(x, z), sy = rr(0.9, 1.4);
      const m = new THREE.Mesh(rockV[(i + k) % 4], rockMat);
      m.name = 'step-foot-rock';
      m.position.set(x, gh - 0.35 + 0.5 * sy, z);
      m.rotation.set(rr(-0.08, 0.08), rnd() * 6.28, rr(-0.08, 0.08));
      m.scale.set(sy * rr(1.0, 1.5), sy, sy * rr(1.0, 1.5));
      m.castShadow = m.receiveShadow = true;
      scene.add(m);
    }
    for (let k = 0; k < 12; k++) {
      const ang = i * 0.9 + (k / 12) * Math.PI * 2 + rr(-0.2, 0.2);
      const r = s.half + rr(0.35, 0.8);
      const x = s.x + Math.cos(ang) * r, z = s.z + Math.sin(ang) * r;
      const t = new THREE.Mesh(tuftGeo, tuftMat);
      t.name = 'step-tuft';
      t.position.set(x, height(x, z) - 0.03, z);
      t.rotation.y = ang; t.scale.setScalar(rr(0.7, 1.1));
      scene.add(t);
    }
    // thin bright-yellow line around the top edge: the stand-here mark
    const line = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.09, w + 0.06), lineMat);
    line.position.set(s.x, topY - 0.14, s.z);
    scene.add(line);
    // grass trailing over the four top edges
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dz], q) => {
      const d = new THREE.Mesh(droopV[(i + q) % 2], tuftMat);
      d.name = 'step-droop';
      d.position.set(s.x + dx * (s.half + 0.02), topY - 0.10, s.z + dz * (s.half + 0.02));
      scene.add(d);
    });
    // a little grass and flowers on the flat top
    const k = s.half / 1.8;
    OFF.forEach(([ox, oz], j) => {
      const t = new THREE.Mesh(tuftGeo, tuftMat);
      t.name = 'step-tuft';
      t.position.set(s.x + ox * k, topY - 0.02, s.z + oz * k);
      t.rotation.y = j * 2.1 + i; t.scale.setScalar(0.8 + 0.15 * j);
      scene.add(t);
      const f = new THREE.Group();
      const st = new THREE.Mesh(stem.geo, tuftMat);
      const hd = new THREE.Mesh(head, petalM[(i + j) % 2]);
      const ct = new THREE.Mesh(center.geo, centerM);
      f.add(st, hd, ct);
      f.position.set(s.x - ox * k * 1.4, topY - 0.02, s.z - oz * k * 1.4);
      f.rotation.y = j * 1.7 + i * 0.8; f.scale.setScalar(0.9);
      scene.add(f);
    });
    // the gold shell, slowly spinning on the top — round 33: the MID step
    // has none (bell 2 lives up there now); only low + high keep a shell
    let shell = null;
    if (s.kind !== 'mid') {
      shell = new THREE.Mesh(shellGeoShared, new THREE.MeshStandardMaterial({
        vertexColors: true, roughness: 0.3, metalness: 0.55, transparent: true }));
      shell.position.set(s.x, topY + 0.17, s.z);
      shell.castShadow = true;
      scene.add(shell);
    }
    return { ...s, base, topY, bottom, shell, got: false, flash: -1 };
  });

  let gold = 0;
  // round 39: counted on demand — seesaw.js pushes a fourth step (with shell)
  // onto `list` after creation, so the total becomes 3
  const shellTotal = () => steps.filter(s => s.shell).length;
  // top-right counter, shown from the first shell onwards
  const ui = typeof document !== 'undefined' ? document.createElement('div') : null;
  if (ui) {
    // round 23: sits below the corner bell icons (top:24px + 76px tall) so
    // the two never overlap
    ui.style.cssText = 'position:fixed;top:112px;right:28px;display:none;pointer-events:none;' +
      'z-index:5;letter-spacing:.08em;color:#ffd94a;' +
      'font:800 30px "Arial Rounded MT Bold","Hiragino Maru Gothic ProN",sans-serif;' +
      'text-shadow:-2px -2px 0 #4a3826,2px -2px 0 #4a3826,-2px 2px 0 #4a3826,' +
      '2px 2px 0 #4a3826,0 5px 12px rgba(40,30,10,.35);';
    document.body.appendChild(ui);
  }

  // highest surface the otter stands on: ground, or a step top under the feet.
  // round 25: same rim rule as the crates — rideable only while the body
  // centre is over the flat top (half from the middle); past the edge the
  // otter slides off (rimSlide) and falls.
  function groundY(x, z, y) {
    let h = height(x, z);
    for (const s of steps) {
      if (Math.abs(x - s.x) > s.half || Math.abs(z - s.z) > s.half) continue;
      if (s.topY <= y + 0.35 && s.topY > h) h = s.topY;
    }
    return h;
  }

  // round 25: sliding off the top edge — ease outward at 3 m/s from the
  // nearest point of the top rect, so corners never catch (same as block.js)
  function rimSlide(H, pos) {
    for (const s of steps) {
      if (pos.y < s.topY - 0.4 || pos.y > s.topY + 0.6) continue;
      const cx = Math.min(Math.max(pos.x, s.x - s.half), s.x + s.half);
      const cz = Math.min(Math.max(pos.z, s.z - s.half), s.z + s.half);
      const ox = pos.x - cx, oz = pos.z - cz;
      const len = Math.hypot(ox, oz);
      // only near THIS step's rim (a far step at a similar height must not
      // shove the otter), and only while the centre is past the top face
      if (len <= 1e-6 || len > 0.6) continue;
      pos.x += ox / len * 3.0 * H;
      pos.z += oz / len * 3.0 * H;
    }
  }

  // sides are dead vertical: from outside the otter stops, no climbing;
  // at/above the top edge it can land and ride
  function blockSides(pos, pr = 0.3) {
    for (const s of steps) {
      if (pos.y >= s.topY - 0.2 || pos.y + 1.3 <= s.bottom) continue;
      const dx = pos.x - s.x, dz = pos.z - s.z;
      const ox = s.half + pr - Math.abs(dx), oz = s.half + pr - Math.abs(dz);
      if (ox <= 0 || oz <= 0) continue;
      if (ox < oz) pos.x = s.x + (dx >= 0 ? 1 : -1) * (s.half + pr);
      else pos.z = s.z + (dz >= 0 ? 1 : -1) * (s.half + pr);
    }
  }

  // when a step sits between camera and otter, the camera moves in front of
  // the rock (segment from `from` to `to` clipped against each step's box)
  function camAvoid(from, to) {
    const d = [to.x - from.x, to.y - from.y, to.z - from.z];
    for (const s of steps) {
      const lo = [s.x - s.half - 0.25, s.bottom, s.z - s.half - 0.25];
      const hi = [s.x + s.half + 0.25, s.topY + 0.15, s.z + s.half + 0.25];
      const o = [from.x, from.y, from.z];
      let t0 = 0, t1 = 1, miss = false;
      for (let a = 0; a < 3; a++) {
        if (Math.abs(d[a]) < 1e-9) { if (o[a] < lo[a] || o[a] > hi[a]) { miss = true; break; } continue; }
        let ta = (lo[a] - o[a]) / d[a], tb = (hi[a] - o[a]) / d[a];
        if (ta > tb) { const t = ta; ta = tb; tb = t; }
        t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
        if (t0 > t1) { miss = true; break; }
      }
      if (miss || t0 <= 0 || t0 >= t1 || t0 >= 1) continue;
      const k = Math.max(0.1, t0 - 0.06); // stop just short of the rock
      from.set(o[0] + d[0] * k, o[1] + d[1] * k, o[2] + d[2] * k);
      d[0] = to.x - from.x; d[1] = to.y - from.y; d[2] = to.z - from.z;
      o[0] = from.x; o[1] = from.y; o[2] = from.z;
    }
  }

  // shells spin; standing on a step and touching one: flash away + counter
  function update(dt, pos, playing) {
    for (const s of steps) {
      if (!s.shell) continue; // round 33: the mid step has no shell
      s.shell.rotation.y += dt * 0.9;
      if (s.flash >= 0) {
        s.flash += dt;
        const k = s.flash / 0.3;
        if (k >= 1) { s.shell.visible = false; s.flash = -1; }
        else {
          s.shell.scale.setScalar(1 + k * 1.6);
          s.shell.material.opacity = 1 - k;
          s.shell.rotation.y += dt * 14; // a quick glittering spin as it goes
        }
      } else if (playing && !s.got && pos &&
          Math.abs(pos.x - s.x) < 0.9 && Math.abs(pos.z - s.z) < 0.9 &&
          Math.abs(pos.y - s.topY) < 0.6) {
        s.got = true; gold++; s.flash = 0;
        if (ui) { ui.style.display = 'block'; ui.textContent = `きんの かい ${gold}/${shellTotal()}`; }
      }
    }
  }

  function state() {
    return steps.map(s => ({ x: s.x, y: +s.topY.toFixed(2), z: s.z, half: s.half, kind: s.kind }));
  }
  return { list: steps, groundY, rimSlide, blockSides, camAvoid, update, state, gold: () => gold };
}