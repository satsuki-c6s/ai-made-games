import * as THREE from 'three';

// A chunky, cute otter: ~2.2 heads tall, built from overlapping round shapes.
// Origin is at the feet, facing +z.
const FUR = 0x8a5a34, CREAM = 0xf6e6c8, DARK = 0x33241a;
const EYE = 0x17120e, SCARF = 0xf2c437;

export function createOtter() {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);

  // round 30: weak self-coloured glow (emissive) on the lit materials so the
  // fur/cream/scarf stay readable in tree + cliff shadow (~60-70% of the
  // sunlit value instead of ~51%, fur no longer reads black). Shadows are
  // still received — stepping into shade still darkens the otter. Base colors
  // trimmed 8% so the sunlit look barely moves. The eye/nose black (eyeM)
  // and the dark material (nose/mouth/whiskers) are untouched, as are the
  // white glints.
  const glow = (color, roughness, k = 0.10) => {
    const m = new THREE.MeshStandardMaterial({
      color, roughness, emissive: color, emissiveIntensity: k });
    m.color.multiplyScalar(0.92);
    return m;
  };
  const fur = glow(FUR, 0.92);
  const cream = glow(CREAM, 0.95);
  const dark = new THREE.MeshStandardMaterial({ color: DARK, roughness: 0.7 });
  const scarfM = glow(SCARF, 0.85);
  const eyeM = new THREE.MeshStandardMaterial({ color: EYE, roughness: 0.3 });
  const whiteM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });

  const SPH = new THREE.SphereGeometry(1, 20, 16);
  function add(parent, geo, m, x, y, z, sx = 1, sy = 1, sz = 1) {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    o.scale.set(sx, sy, sz);
    o.castShadow = true;
    parent.add(o);
    return o;
  }

  // ---- body: teardrop, full at the bottom ----
  add(body, SPH, fur, 0, 0.66, 0, 0.47, 0.47, 0.43);
  add(body, SPH, fur, 0, 1.02, -0.02, 0.40, 0.34, 0.36);
  add(body, SPH, cream, 0, 0.62, 0.33, 0.26, 0.34, 0.14); // belly

  // ---- head ----
  const head = new THREE.Group();
  head.position.set(0, 1.45, 0.03);
  body.add(head);
  add(head, SPH, fur, 0, 0, 0, 0.52, 0.40, 0.45); // wider than tall, flat on top
  add(head, SPH, cream, 0, -0.13, 0.34, 0.30, 0.20, 0.20);       // muzzle
  add(head, SPH, cream, -0.27, -0.08, 0.22, 0.16, 0.13, 0.14);   // cheeks
  add(head, SPH, cream, 0.27, -0.08, 0.22, 0.16, 0.13, 0.14);
  add(head, SPH, cream, 0, -0.30, 0.14, 0.18, 0.12, 0.18);       // throat
  const nose = add(head, new THREE.ConeGeometry(0.075, 0.10, 12), dark, 0, -0.04, 0.52);
  nose.rotation.x = Math.PI; // small rounded-triangle nose, tip down
  add(head, SPH, dark, 0, 0.0, 0.50, 0.06, 0.045, 0.05);         // soften nose top

  // eyes: big black with two white glints each; group scales for blinking
  const eyes = [];
  for (const s of [-1, 1]) {
    const eg = new THREE.Group();
    eg.position.set(0.19 * s, 0.06, 0.38);
    head.add(eg);
    add(eg, SPH, eyeM, 0, 0, 0.03, 0.088, 0.095, 0.07);
    add(eg, SPH, whiteM, 0.032 * s, 0.038, 0.085, 0.030, 0.030, 0.02);
    add(eg, SPH, whiteM, -0.028 * s, -0.026, 0.09, 0.015, 0.015, 0.012);
    eyes.push(eg);
  }
  // tiny smiling mouth
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.014, 8, 16, Math.PI), dark);
  mouth.position.set(0, -0.17, 0.54);
  mouth.rotation.z = Math.PI;
  head.add(mouth);
  // small round ears (half the old size), set low on the SIDES of the head,
  // just above eye level — not on top
  add(head, SPH, fur, -0.49, 0.13, -0.02, 0.06, 0.06, 0.04);
  add(head, SPH, fur, 0.49, 0.13, -0.02, 0.06, 0.06, 0.04);
  // whiskers: 3 thin ones per side, fanned out
  const wGeo = new THREE.CylinderGeometry(0.006, 0.003, 0.34, 4);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const p = new THREE.Group();
      p.position.set(0.30 * s, -0.08, 0.30);
      p.rotation.y = s * (i - 1) * 0.30;
      p.rotation.z = s * (0.06 - i * 0.09);
      head.add(p);
      const w = new THREE.Mesh(wGeo, dark);
      w.rotation.z = Math.PI / 2;
      w.position.x = 0.18 * s;
      p.add(w);
    }
  }

  // ---- round 36: dizzy eyes — crossed dark bars ("> <"), shown by
  // setPose('dizzy') while the normal eyes hide (the crab-hit stun) ----
  const dizzyM = new THREE.MeshStandardMaterial({ color: 0x17120e, roughness: 0.3 });
  const dizzy = new THREE.Group();
  for (const s of [-1, 1]) {
    for (const r of [Math.PI / 4, -Math.PI / 4]) {
      const bar = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.13, 3, 8), dizzyM);
      bar.rotation.z = r;
      bar.position.set(0.19 * s, 0.06, 0.47);
      dizzy.add(bar);
    }
  }
  dizzy.visible = false;
  head.add(dizzy);

  // ---- yellow scarf: around the NECK, with knot and two short ends ----
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.095, 10, 24), scarfM);
  scarf.position.set(0, 1.08, 0.0);
  scarf.rotation.x = Math.PI / 2;
  scarf.castShadow = true;
  body.add(scarf);
  add(body, SPH, scarfM, 0.15, 1.00, 0.28, 0.09, 0.085, 0.08); // knot
  const end1 = add(body, new THREE.CapsuleGeometry(0.055, 0.16, 4, 8), scarfM, 0.22, 0.86, 0.30);
  end1.rotation.z = -0.35;
  const end2 = add(body, new THREE.CapsuleGeometry(0.05, 0.14, 4, 8), scarfM, 0.07, 0.84, 0.33);
  end2.rotation.z = 0.3;

  // ---- short rounded limbs on pivot groups ----
  // Paw bottom sits 0.38 below the pivot: feet rest at y=0 on flat ground.
  function limb(px, py, pz, r, len, name) {
    const p = new THREE.Group();
    p.position.set(px, py, pz);
    body.add(p);
    const cap = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 12), fur);
    cap.position.y = -len / 2 - r * 0.2;
    cap.castShadow = true;
    p.add(cap);
    const paw = add(p, SPH, fur, 0, -len - r * 0.5, 0.015, r * 1.2, r, r * 1.3); // round paw
    if (name) paw.name = name;
    return p;
  }
  const armL = limb(-0.40, 1.04, 0.09, 0.115, 0.16);
  const armR = limb(0.40, 1.04, 0.09, 0.115, 0.16);
  const LEG_Y = 0.38; // original pivot height; feet re-planted from here
  const legL = limb(-0.21, LEG_Y, 0.02, 0.10, 0.23, 'footL');
  const legR = limb(0.21, LEG_Y, 0.02, 0.10, 0.23, 'footR');
  const pawL = legL.children[1], pawR = legR.children[1];

  // ---- soft round contact shadow under the feet (stays on the ground) ----
  const blob = (() => {
    const N = 64, data = new Uint8Array(N * N * 4);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const dx = (i + 0.5) / N * 2 - 1, dy = (j + 0.5) / N * 2 - 1;
      const a = Math.max(0, 1 - Math.hypot(dx, dy));
      const k = (j * N + i) * 4;
      data[k] = 30; data[k + 1] = 22; data[k + 2] = 14; // dark warm brown
      data[k + 3] = Math.round(255 * a * a * (1.4 - 0.4 * a)); // soft edge
    }
    const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
    tex.needsUpdate = true;
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.34 }));
    m.renderOrder = 2;
    m.name = 'blobShadow';
    g.add(m);
    return m;
  })();

  // ---- tail: one continuous tapered tube, flat, tip curving up ----
  const tail = new THREE.Group();
  tail.position.set(0, 0.52, -0.26);
  body.add(tail);
  // tail ~70% of body height; root inside the rump, base thick, tip curves up
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.00, -0.04, 0.24),
    new THREE.Vector3(0.02, -0.10, -0.12),
    new THREE.Vector3(0.05, -0.08, -0.50),
    new THREE.Vector3(0.07, 0.06, -0.86),
    new THREE.Vector3(0.06, 0.30, -1.10),
  ]);
  {
    const SEG = 26, RAD = 12;
    const pos = [], idx = [];
    const P = new THREE.Vector3(), Tn = new THREE.Vector3();
    const side = new THREE.Vector3(), up2 = new THREE.Vector3();
    const UP = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i <= SEG; i++) {
      const t = i / SEG;
      tailCurve.getPoint(t, P);
      tailCurve.getTangent(t, Tn);
      side.crossVectors(Tn, UP).normalize();
      up2.crossVectors(side, Tn).normalize();
      const r = 0.23 - 0.19 * t; // base ~half body width, thinning to tip
      for (let j = 0; j <= RAD; j++) {
        const a = (j / RAD) * Math.PI * 2;
        const cx = Math.cos(a) * r, cy = Math.sin(a) * r * 0.75; // a bit flat
        pos.push(P.x + side.x * cx + up2.x * cy,
                 P.y + side.y * cx + up2.y * cy,
                 P.z + side.z * cx + up2.z * cy);
      }
    }
    for (let i = 0; i < SEG; i++) for (let j = 0; j < RAD; j++) {
      const a = i * (RAD + 1) + j, b = a + RAD + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const tm = new THREE.Mesh(geo, fur);
    tm.castShadow = true;
    tm.name = 'tailMesh';
    tail.add(tm);
    const end = tailCurve.getPoint(1);
    add(tail, SPH, fur, end.x, end.y, end.z, 0.045, 0.04, 0.045); // rounded tip
  }

  // ---- poses: [lean, stretch, armLx, armRx, armLz, armRz, legLx, legRx, headX] ----
  const P = {
    // arms hang naturally at the sides, paws level with the belly — clear of the scarf
    stand: [0.05, 0.00, 0.02, 0.02, -0.06, 0.06, 0, 0, 0.02],
    wave: [0.05, 0.00, -2.50, 0.02, -0.45, 0.06, 0, 0, 0.05], // far arm (L) raised up-forward; near arm (R) hangs like stand
    walk: [0.16, 0.00, 0, 0, 0.14, -0.14, 0, 0, 0.06],
    // round 24: the victory V — arms open up-and-out from beside the head,
    // paws above the head top, clear of face and head (z signs flipped: the
    // old inward tilt hid the paws behind the head)
    jump: [-0.12, 0.13, -2.9, -2.9, -0.62, 0.62, 0.55, 0.55, -0.18],
    grab: [0.34, -0.03, -1.55, -1.55, 0.06, -0.06, -0.12, -0.12, 0.12],
  };
  const tmpP = new THREE.Vector3();
  let pose = 'stand';
  let jumpK = 0; // round 24: 0..1 blend into the jump's raised-arm shape
  let walkPhase = 0;
  let blinkT = 2.5;
  let blink = 0;
  const cur = [...P.stand];

  function update(t, dt, env) {
    const k = 1 - Math.exp(-dt * 10);
    const tg = P[pose] || P.stand;
    for (let i = 0; i < cur.length; i++) cur[i] += (tg[i] - cur[i]) * k;

    let swing = 0, bob = 0, sway = 0;
    if (pose === 'walk') {
      // gait speed comes from the ground distance moved, so the planted paw
      // travels back exactly as fast as the body moves forward and never slides:
      // 0.342 m = 0.38 pivot-to-paw x 0.9 swing amplitude
      walkPhase += (env && env.moveDist > 1e-5) ? env.moveDist / 0.342 : dt * 6;
      swing = Math.sin(walkPhase) * 0.9;
      bob = Math.abs(Math.sin(walkPhase)) * 0.05;
      sway = Math.sin(walkPhase) * 0.10;
    }
    const breathe = pose === 'stand' ? 1 + 0.02 * Math.sin(t * 1.7) : 1;

    // jump shaping: stretch while rising, squash for 0.15 s after landing
    let sqX = 1, sqY = 1, sqZ = 1;
    if (env) {
      if (env.landT > 0) {
        const s = Math.min(1, env.landT / 0.15);
        sqY = 1 - 0.16 * s; sqX = sqZ = 1 + 0.10 * s;
      } else if (env.airborne) {
        const r = Math.max(-1, Math.min(1, (env.airVy || 0) / 8.5));
        sqY = 1 + 0.12 * r; sqX = sqZ = 1 - 0.07 * r;
      }
    }

    body.position.y = bob;
    body.rotation.x = cur[0];
    body.rotation.z = sway;
    body.scale.set((1 - cur[1] * 0.5) * sqX, (1 + cur[1]) * breathe * sqY, (1 - cur[1] * 0.5) * sqZ);
    head.rotation.x = cur[8] + (pose === 'stand' ? 0.02 * Math.sin(t * 1.1) : 0);
    head.rotation.z = 0.03 * Math.sin(t * 0.7);
    const aSwing = swing * 0.6; // arms swing smaller, opposite to the legs
    armL.rotation.x = cur[2] - aSwing;
    armR.rotation.x = cur[3] + aSwing;
    armL.rotation.z = cur[4];
    armR.rotation.z = cur[5];
    // round 24: for the jump the arm pivots move up beside the head and the
    // arms stretch, so the V reads from the front with paws above the head
    jumpK += ((pose === 'jump' ? 1 : 0) - jumpK) * k;
    const armAsc = 1 + 0.70 * jumpK;
    armL.position.set(-0.40 - 0.12 * jumpK, 1.04 + 0.44 * jumpK, 0.09 - 0.03 * jumpK);
    armR.position.set(0.40 + 0.12 * jumpK, 1.04 + 0.44 * jumpK, 0.09 - 0.03 * jumpK);
    armL.scale.setScalar(armAsc); armR.scale.setScalar(armAsc);
    if (pose === 'wave') armL.rotation.z += Math.sin(t * 5.0) * 0.22;
    legL.rotation.x = cur[6] + swing;
    legR.rotation.x = cur[7] - swing;
    if (env && env.airborne && (env.airVy || 0) < -1.5) {
      // falling: open the limbs wide (arms out, legs trailing)
      const w = Math.min(1, -env.airVy / 8.5) * 0.3;
      armL.rotation.z -= w; armR.rotation.z += w;
      legL.rotation.x += w * 0.5; legR.rotation.x += w * 0.5;
    }
    if (pose === 'walk') { // tail lags behind the body while walking
      tail.rotation.y = 0.30 * Math.sin(walkPhase - 0.9);
      tail.rotation.x = 0.10 * Math.sin(walkPhase - 1.2) - 0.04;
    } else { // slow side-to-side sway while standing
      tail.rotation.y = 0.25 * Math.sin(t * 0.9);
      tail.rotation.x = 0.05 * Math.sin(t * 0.7);
    }

    // occasional blink
    blinkT -= dt;
    if (blinkT <= 0) { blink = 0.14; blinkT = 2.2 + Math.random() * 3.2; }
    if (blink > 0) blink -= dt;
    const es = blink > 0 ? 0.15 : 1;
    for (const e of eyes) e.scale.y += (es - e.scale.y) * Math.min(1, dt * 25);

    // ---- ground contact: blob shadow, slope tilt, feet planted per foot ----
    // env.ground(worldX, worldZ) -> terrain height; env.airborne = jumping.
    if (env && env.ground) {
      const gp = env.ground;
      const hC = gp(g.position.x, g.position.z);
      const alt = Math.max(0, g.position.y - hC);
      blob.position.y = hC + 0.02 - g.position.y;
      const bs = Math.max(0.35, 1 - alt * 0.22);
      blob.scale.set(bs, bs, 1);
      blob.material.opacity = 0.34 * bs * bs;
      if (!env.airborne && pose !== 'jump') {
        // lean the body a third of the way along the slope
        const e = 0.9;
        const gx = (gp(g.position.x + e, g.position.z) - gp(g.position.x - e, g.position.z)) / (2 * e);
        const gz = (gp(g.position.x, g.position.z + e) - gp(g.position.x, g.position.z - e)) / (2 * e);
        body.rotation.x = cur[0] - Math.atan(gz) * 0.33;
        body.rotation.z = sway + Math.atan(gx) * 0.33;
        // plant feet unconditionally; pivots recomputed from the original height
        const bsy = body.scale.y;
        for (const [leg, paw] of [[legL, pawL], [legR, pawR]]) {
          leg.position.y = LEG_Y; // reset before measuring (never accumulate)
          if (pose === 'walk') {
            // the forward-swinging leg lifts ~0.12 (swing arc + pivot lift);
            // the other leg keeps walking the ground below
            const th = -leg.rotation.x; // >0 while swinging forward
            if (th > 0.02) {
              // the forward paw is planted from the ground UNDER it (and under
              // the four points around the paw disc), then lifted by the swing
              // amount from there — never from the body height alone, or it
              // floats over uphills. Stand/other-leg planting is untouched.
              g.updateMatrixWorld(true);
              paw.getWorldPosition(tmpP);
              const o = 0.12;
              let hTop = gp(tmpP.x, tmpP.z);
              hTop = Math.max(hTop, gp(tmpP.x + o, tmpP.z), gp(tmpP.x - o, tmpP.z),
                              gp(tmpP.x, tmpP.z + o), gp(tmpP.x, tmpP.z - o));
              const arc = 0.38 * (1 - Math.cos(th)); // paw rise from the swing alone
              const lift = Math.max(0, 0.12 * Math.min(1, th / 0.9) - arc);
              leg.position.y = LEG_Y + (hTop + 0.005 + lift - (tmpP.y - 0.1 * bsy)) / bsy;
              continue;
            }
          }
          g.updateMatrixWorld(true);
          paw.getWorldPosition(tmpP);
          const h = gp(tmpP.x, tmpP.z); // ground right under the actual paw
          leg.position.y = LEG_Y + (h + 0.005 - (tmpP.y - 0.1 * bsy)) / bsy;
        }
      }
    }
  }

  // round 25: every otter shape RECEIVES shadows too (before, only castShadow
  // was set, so tree/tower shadows never darkened the body). With the existing
  // sun (2.3) + hemi (1.0) mix this lands the shadowed fur at ~55-70% of the
  // sunlit value, and the sunlit look is untouched.
  g.traverse(o => { if (o.isMesh) o.receiveShadow = true; });

  function setPose(name) {
    // round 36: 'dizzy' — the > < crossed bars over hidden eyes
    const dz = name === 'dizzy';
    dizzy.visible = dz;
    for (const e of eyes) e.visible = !dz;
    if (dz) return;
    if (name === null || name === 'auto') pose = 'stand';
    else if (P[name]) pose = name;
  }

  return { group: g, head, update, setPose };
}