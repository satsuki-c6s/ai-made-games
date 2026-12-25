// 工具の絵 (ART): 回るスパナ・手伝いドローン。電撃は js/view/den.js・
// 磁石と鉄骨は js/view/tools2.js (A06 3 周目で den を分けた。400 行の決まり)。
// 毎コマ新しい物を作らない。銀/白の物には濃いふちを付ける(明るい床の上で溶けないように)。
// 段が上がるほど見た目もはっきり強くなる (ART・A06/A07): スパナは大きさと跡と弧の濃さと
// 頭の上下の振り (A06 5 周目)・
// 電撃は js/view/den.js・
// ドローンは本体の大きさと羽の回り方の速さと帯のさきのはじけの大きさ。
import * as THREE from 'three';
import { TOOLS } from '../sim/data.js';
import { mergeGeoms, tf } from './geom.js';
import { buildDen, syncDen } from './den.js';

const MAX_SPANA = 6;      // 5 段での本数
const MAX_BEAMS = 3;      // 5 段での光の数

// 開き口スパナのかたち (ART「銀色の大きなスパナに濃い紺のふち」)。
// 長軸 +x・頭(開き口)は +x 側・床に伏せる (厚みは y)。柄 + 頭の bar + 歯 2 本。
function spanaParts(sx, sz, th) {
  return [
    { g: new THREE.BoxGeometry(0.66, th, 0.15), m: tf(-0.12, 0, 0) },      // 柄
    { g: new THREE.BoxGeometry(0.12, th, 0.36), m: tf(0.27, 0, 0) },       // 頭の bar
    // A06 3 周目: 開き口を広く(歯のすきま 0.16 → 0.23)。上から「開き口」が読める。
    // A06 6 周目: すきまをさらに広く (±0.17 → ±0.19)・歯を長く (0.26 → 0.30)。
    { g: new THREE.BoxGeometry(0.3, th, 0.11), m: tf(0.46, 0, 0.19) },    // 歯 (上)
    { g: new THREE.BoxGeometry(0.3, th, 0.11), m: tf(0.46, 0, -0.19) },   // 歯 (下)
  ].map(({ g, m }) => ({ g, m: m.scale(new THREE.Vector3(sx, 1, sz)) }));
}

export function buildTools(scene) {
  // 回るスパナ: 銀色の本体 + 少し大きい濃い紺のふち (少し下)。形は combine して 1 個ずつ。
  const spanaBody = new THREE.InstancedMesh(
    mergeGeoms(spanaParts(1, 1, 0.1)),
    new THREE.MeshLambertMaterial({ color: 0xc8ccd4 }),
    MAX_SPANA
  );
  // A06 5 周目: ふちをさらに太く(1.42/1.54 → 1.5/1.64)。上から見た縁がはっきり出る。
  // A06 6 周目: 開き口のすきまに紺のくぼみを足した(ふち側だけ。上から開き口が
  // 暗いすじとして読める。本体側だと銀で埋まる為、combine に加えるのはふちだけ)。
  const rimNotch = new THREE.BoxGeometry(0.27, 0.08, 0.27);
  const spanaRim = new THREE.InstancedMesh(
    mergeGeoms(spanaParts(1.5, 1.64, 0.08).concat([{ g: rimNotch, m: tf(0.465, 0, 0).scale(new THREE.Vector3(1.5, 1, 1.64)) }])),
    new THREE.MeshLambertMaterial({ color: 0x1d2a52 }),
    MAX_SPANA
  );
  for (const im of [spanaBody, spanaRim]) {
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.count = 0;
    im.frustumCulled = false;
    scene.add(im);
  }
  // 通った後のうすい紺の跡の輪(単位の輪を輪の半径に広げる)。
  const trail = new THREE.Mesh(
    new THREE.RingGeometry(0.88, 1.02, 48),
    new THREE.MeshBasicMaterial({ color: 0x1d2a52, transparent: true, opacity: 0.35 })
  );
  trail.rotation.x = -Math.PI / 2;
  trail.position.y = 0.04;
  trail.visible = false;
  trail.frustumCulled = false;
  scene.add(trail);
  // A06 2 周目: 回りの向きを示す紺の弧(通った跡の輪の内側を回る先頭についていく)。
  // 段が上がるほど濃くなる。rotation.y = -spanaAngle で先頭のスパナの後跟着せる。
  const arcGeo = new THREE.RingGeometry(0.72, 1.02, 24, 1, 0, 1.5);
  arcGeo.rotateX(-Math.PI / 2);
  const arc = new THREE.Mesh(
    arcGeo,
    new THREE.MeshBasicMaterial({ color: 0x1d2a52, transparent: true, opacity: 0.4 })
  );
  arc.position.y = 0.05;
  arc.visible = false;
  arc.frustumCulled = false;
  scene.add(arc);
  // A06 3 周目: 2 本目の弧(内側のうすい弧)。先頭の弧の後跟着せ(0.8 ラジアン後ろ)。
  // 「回っている」動きが二重になり、段が上がるほど濃くなる。
  const arc2Geo = new THREE.RingGeometry(0.42, 0.7, 24, 1, 0, 1.5);
  arc2Geo.rotateX(-Math.PI / 2);
  const arc2 = new THREE.Mesh(
    arc2Geo,
    new THREE.MeshBasicMaterial({ color: 0x1d2a52, transparent: true, opacity: 0.2 })
  );
  arc2.position.y = 0.045;
  arc2.visible = false;
  arc2.frustumCulled = false;
  scene.add(arc2);

  // 電撃 (A06 3 周目: js/view/den.js に分けた。作り込みはそちら)。
  const den = buildDen(scene);

  // 手伝いドローン (ART「肩の上に浮く、丸い小さな機械」): 白いしんに濃い橙(#c84a00)のふち。
  // 本体の輪郭(BackSide の濃い面)・頭の羽 2 枚(combine・速く回る)・下の溶接のさきつき。
  const drone = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 12, 10),
    new THREE.MeshLambertMaterial({ color: 0xf6f6f2 })
  );
  const bodyRim = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0x7a2e00, side: THREE.BackSide })
  );
  bodyRim.scale.setScalar(1.12);
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.17, 0.045, 8, 20),
    new THREE.MeshLambertMaterial({ color: 0xc84a00 })
  );
  rim.rotation.x = Math.PI / 2;
  const rotor = new THREE.Mesh(
    mergeGeoms([
      { g: new THREE.BoxGeometry(0.42, 0.015, 0.05), m: tf(0, 0, 0) },
      { g: new THREE.BoxGeometry(0.05, 0.015, 0.42), m: tf(0, 0, 0) },
    ]),
    new THREE.MeshLambertMaterial({ color: 0x3b434e })
  );
  rotor.position.y = 0.21;
  // A07 4 周目: 羽のゆらぎの円盤 (半透明の濃い灰。上からでも「回っている」が読める)。
  const rotorBlur = new THREE.Mesh(
    new THREE.CircleGeometry(0.23, 20),
    new THREE.MeshBasicMaterial({ color: 0x3b434e, transparent: true, opacity: 0.16, depthWrite: false })
  );
  rotorBlur.rotation.x = -Math.PI / 2;
  rotorBlur.position.y = 0.21;
  const tip = new THREE.Mesh(
    new THREE.ConeGeometry(0.05, 0.1, 8),
    new THREE.MeshLambertMaterial({ color: 0xc84a00 })
  );
  tip.rotation.x = Math.PI;          // 下を向く
  tip.position.y = -0.18;
  // A07 2 周目: さきのふち (BackSide) と 羽の hub と 上の合図の明かり (点滅 1 秒 2 回)。
  // 上からのカメラでいちばん見える所に置く。
  const tipRim = new THREE.Mesh(
    new THREE.ConeGeometry(0.075, 0.14, 8),
    new THREE.MeshBasicMaterial({ color: 0x7a2e00, side: THREE.BackSide })
  );
  tipRim.rotation.x = Math.PI;
  tipRim.position.y = -0.18;
  // A07 3 周目: hub と横の pod 2 個 (暗い鋼) を combine (draw call +0)。
  const hub = new THREE.Mesh(
    mergeGeoms([
      { g: new THREE.CylinderGeometry(0.035, 0.045, 0.07, 8), m: tf(0, 0.22, 0) },
      { g: new THREE.BoxGeometry(0.07, 0.06, 0.16), m: tf(0.17, 0.05, 0) },
      { g: new THREE.BoxGeometry(0.07, 0.06, 0.16), m: tf(-0.17, 0.05, 0) },
    ]),
    new THREE.MeshLambertMaterial({ color: 0x3b434e })
  );
  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.05, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xff8c1a })
  );
  beacon.position.y = 0.28;
  const glow = new THREE.Mesh(       // 帯が出ている間、さきについて光る
    new THREE.SphereGeometry(0.07, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  glow.position.y = -0.26;
  glow.visible = false;
  // A07 3 周目: 足もとの浮きの影 (上からのカメラで「浮いている」が読める。ART「明るい物は
  // 濃い影を付ける」)。drone は傾くので group の外に置く。
  const hover = new THREE.Mesh(
    new THREE.CircleGeometry(1, 24),
    new THREE.MeshBasicMaterial({ color: 0x26221c, transparent: true, opacity: 0.22 })
  );
  hover.rotation.x = -Math.PI / 2;
  hover.position.y = 0.02;
  hover.visible = false;
  hover.frustumCulled = false;
  scene.add(hover);
  drone.add(bodyRim, body, rim, rotor, rotorBlur, hub, beacon, tipRim, tip, glow);
  drone.visible = false;
  scene.add(drone);

  // 溶接の帯: 白に濃い橙のふち + 帯のさきの溶接の火のようなはじけ。3 本分を事前確保。
  const beamGeo = new THREE.PlaneGeometry(1, 1);
  beamGeo.rotateX(-Math.PI / 2);   // 床に伏せる(+x が帯の向き)
  // A07 2 周目: さきの火を 8 本の星に (電撃のはじけと同じ作り。上から読める)。
  const sparkGeo = mergeGeoms([
    { g: new THREE.OctahedronGeometry(1), m: null },
    { g: new THREE.OctahedronGeometry(1), m: new THREE.Matrix4().makeRotationY(Math.PI / 4) },
  ]);
  const tilt = { x: 0, z: 0, yaw: 0 };   // 溶接の向きへの傾きと向き (しなやかに)
  const beams = [];
  for (let i = 0; i < MAX_BEAMS; i++) {
    const g = new THREE.Group();
    const edge = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: 0xc84a00 }));
    const core = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const sparkRim = new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ color: 0xc84a00 }));
    const spark = new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }));
    g.add(edge, core, sparkRim, spark);
    g.visible = false;
    scene.add(g);
    beams.push({ g, edge, core, sparkRim, spark });
  }

  return {
    spanaBody, spanaRim, trail, arc, arc2, den, drone, beams, hover,
    rotor, rotorBlur, glow, beacon, tilt,
    // 使い回しの作業用(毎コマ新品を作らない)
    m: new THREE.Matrix4(), q: new THREE.Quaternion(), q2: new THREE.Quaternion(),
    eul: new THREE.Euler(), pos: new THREE.Vector3(), scl: new THREE.Vector3(),
    zax: new THREE.Vector3(0, 0, 1),
  };
}

export function syncTools(t, sim, now) {
  const px = sim.player.x, pz = sim.player.z;

  // --- 回るスパナ(段が上がるほど大きい。跡は段ごとに濃く) ---
  const slv = sim.tools.spana;
  if (slv > 0) {
    const n = TOOLS.spana.count[slv - 1];
    const ring = TOOLS.spana.ring[slv - 1];
    const ss = 1.08 + 0.13 * (slv - 1);   // A06 5 周目: 1 段 1.08 → 5 段 1.6
    t.trail.visible = true;
    t.trail.position.set(px, 0.04, pz);
    t.trail.scale.set(ring, ring, 1);
    t.trail.material.opacity = 0.26 + 0.08 * slv;
    // 回りの弧: 先頭のスパナの後跟着せ(rotation.y = -spanaAngle)。段ごとに濃く。
    t.arc.visible = true;
    t.arc.position.set(px, 0.05, pz);
    t.arc.scale.set(ring, 1, ring);
    t.arc.rotation.y = -sim.spanaAngle;
    t.arc.material.opacity = 0.32 + 0.1 * slv;
    // 2 本目の弧: 先頭の弧の後跟着せ。段が上がるほど濃く。
    t.arc2.visible = true;
    t.arc2.position.set(px, 0.045, pz);
    t.arc2.scale.set(ring, 1, ring);
    t.arc2.rotation.y = -sim.spanaAngle - 0.8;
    t.arc2.material.opacity = 0.16 + 0.07 * slv;
    for (let i = 0; i < n; i++) {
      const a = sim.spanaAngle + (i * Math.PI * 2) / n;
      const hx = px + Math.cos(a) * ring, hz = pz + Math.sin(a) * ring;
      t.eul.set(0, -a - Math.PI / 2, 0);   // 長軸を接線向きへ(頭は進む先)
      t.q.setFromEuler(t.eul);
      // A06 5 周目: 頭を上下に振る(長軸のまわりに傾ける。「振り回す」が読める)。
      // 段ごとに速く・大きく振る。q = qY(向き) × qZ(傾き) で局部軸の傾き。
      const tilt = Math.sin(now * (10 + 2 * slv) + i * 1.7) * (0.3 + 0.06 * slv);
      t.q2.setFromAxisAngle(t.zax, tilt);
      t.q.multiply(t.q2);
      t.pos.set(hx, 0.55, hz);
      t.scl.set(ss, 1, ss);
      t.m.compose(t.pos, t.q, t.scl);
      t.spanaBody.setMatrixAt(i, t.m);
      t.pos.y = 0.5;
      t.m.compose(t.pos, t.q, t.scl);
      t.spanaRim.setMatrixAt(i, t.m);
    }
    t.spanaBody.count = t.spanaRim.count = n;
    t.spanaBody.instanceMatrix.needsUpdate = true;
    t.spanaRim.instanceMatrix.needsUpdate = true;
  } else {
    t.spanaBody.count = t.spanaRim.count = 0;
    t.trail.visible = false;
    t.arc.visible = false;
    t.arc2.visible = false;
  }

  // --- 電撃(0.12 秒で消える。js/view/den.js。sim の denFx が無ければ何も出さない) ---
  syncDen(t.den, sim);

  // --- 手伝いドローン(本体は肩の上に浮く。段が上がるほど大きく・羽は速く回る) ---
  const drv = sim.tools.drone;
  if (drv > 0) {
    const ds = 0.9 + 0.11 * (drv - 1);   // 1 段 0.9 → 5 段 1.34
    t.drone.visible = true;
    t.drone.scale.setScalar(ds);
    // A07 3 周目: 溶接の反動。帯が出ている間、帯の向きと逆へ少し引かれる。
    const ang = sim.droneFx && sim.droneFx.angles && sim.droneFx.angles[0];
    const fade = sim.droneFx ? Math.max(0, sim.droneFx.t) / 0.15 : 0;
    const ox = ang != null ? -Math.cos(ang) * 0.12 * fade : 0;
    const oz = ang != null ? -Math.sin(ang) * 0.12 * fade : 0;
    const bob = Math.sin(now * 6) * (0.04 + 0.012 * drv);
    t.drone.position.set(px + 0.42 + ox, 1.5 + bob, pz - 0.05 + oz);
    t.rotor.rotation.y = now * (14 + 4 * drv);
    // A07 3 周目: 羽は段ごとに長い (1 段 1.0 → 5 段 1.2)。
    t.rotor.scale.set(1 + 0.05 * (drv - 1), 1, 1 + 0.05 * (drv - 1));
    // A07 4 周目: 羽が速いほどゆらぎの円盤が濃い (段ごとに速く回るのか読める)。
    t.rotorBlur.material.opacity = 0.12 + 0.02 * drv;
    t.rotorBlur.scale.setScalar(1 + 0.05 * (drv - 1));
    t.glow.visible = !!sim.droneFx;
    t.glow.scale.setScalar(0.8 + 0.15 * drv);
    // A07 3 周目: 足もとの浮きの影 (上下にゆれると少し小さくなる)。
    t.hover.visible = true;
    const hs = (0.26 + 0.02 * drv) * ds * (1 - 0.5 * bob);
    t.hover.scale.set(hs, hs, 1);
    t.hover.position.set(px + 0.42 + ox, 0.02, pz - 0.05 + oz);
    // A07 2 周目: 溶接の帯の向きへ体を傾ける (しなやかに)。合図の明かりは 1 秒 2 回。
    let tx = 0, tz = 0;
    if (ang != null) {
      tz = -Math.cos(ang) * (0.22 + 0.08 * fade);
      tx = Math.sin(ang) * (0.22 + 0.08 * fade);
    }
    t.tilt.x += (tx - t.tilt.x) * 0.25;
    t.tilt.z += (tz - t.tilt.z) * 0.25;
    t.drone.rotation.x = t.tilt.x;
    t.drone.rotation.z = t.tilt.z;
    // A07 4 周目: 体を帯の向きへ向ける (pod が光の先を向く。最短弧で回す)。
    if (ang != null) {
      const ty = -ang;
      let dy = (ty - t.tilt.yaw) % (Math.PI * 2);
      if (dy > Math.PI) dy -= Math.PI * 2;
      if (dy < -Math.PI) dy += Math.PI * 2;
      t.tilt.yaw += dy * 0.15;
    }
    t.drone.rotation.y = t.tilt.yaw;
    t.beacon.scale.setScalar(0.85 + 0.1 * drv + 0.18 * Math.max(0, Math.sin(now * Math.PI * 4)));
  } else {
    t.drone.visible = false;
    t.glow.visible = false;
    t.hover.visible = false;
    t.tilt.x = 0;
    t.tilt.z = 0;
    t.tilt.yaw = 0;
    t.drone.rotation.x = 0;
    t.drone.rotation.y = 0;
    t.drone.rotation.z = 0;
  }
  // 溶接の帯(0.15 秒)。さきに溶接の火のはじけ(段が上がるほど大きい)。
  const bfx = sim.droneFx;
  for (let i = 0; i < MAX_BEAMS; i++) {
    const b = t.beams[i];
    if (bfx && bfx.angles && i < bfx.angles.length) {
      const a = bfx.angles[i];
      b.g.visible = true;
      b.g.position.set(px, 0, pz);
      b.g.rotation.y = -a;
      b.edge.scale.set(bfx.len, 1, bfx.width + 0.3);
      b.edge.position.set(bfx.len / 2, 0.05, 0);
      b.core.scale.set(bfx.len, 1, bfx.width);
      b.core.position.set(bfx.len / 2, 0.07, 0);
      const fade = Math.max(0, bfx.t) / 0.15;          // 消える前に少し小さくなる
      const ss = (0.1 + 0.025 * drv) * (0.6 + 0.4 * fade);
      b.sparkRim.position.set(bfx.len, 0.3, 0);
      b.sparkRim.scale.setScalar(ss * 1.7);
      b.spark.position.set(bfx.len, 0.3, 0);
      b.spark.scale.setScalar(ss * 1.05);
      // A07 3 周目: 星の火は回る (溶接の火の飛沫が読める)。芯とふちと逆向き。
      b.spark.rotation.y = now * 5 + i * 1.3;
      b.sparkRim.rotation.y = -now * 3.5 + i * 0.7;
    } else {
      b.g.visible = false;
    }
  }
}