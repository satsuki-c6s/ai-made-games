// 工具の絵 (ART・026): 回るスパナ・手伝いドローン。電撃は js/view/den.js・
// 磁石と鉄骨は js/view/tools2.js。
// 026: 工具の絵を明るい色とはっきりした形にそろえた (遊びの計算は変えない)。
//   スパナ: 明るい銀 #eef3f8 + 青のにぎる所 #2f7fe0 + 濃いふち 0.06 (kit の Batch)。
//           1 本ずつ自分の軸で 1 秒 1.5 回。通った後はうすい白の帯 + 青の尾。
//   ドローン: 白い丸い体 + 緑の帯 + 大きな黒い目 + 外の白いふち (主人公と同じ味方の印)。
//   帯 (026a): 1 本 = 4 枚 (光の面+両わきの細い線 / 芯 / 芯のまわり / 根もとの白い丸)。
//           始めは太く 0.18 秒で細くなって消える。帯の下の敵・ねじ・床がすけて見える。
// 毎コマ新しい物を作らない。js/view/kit.js (piece・join・toon・shell・Batch) を使う。
// 029b: スパナの輪・尾と光の帯を layers.js の ally 段 (床 0.02) にそろえた。
import * as THREE from 'three';
import { TOOLS } from '../sim/tools/index.js';
import { inBand } from '../sim/tools/common.js';
import { piece, join, shell, toon, lineMat, Batch } from './kit.js';
import { beamFaceGeo, beamCoreGeo } from './beams.js';
import { LAYERS, useLayer } from './layers.js';
import { buildDen, syncDen } from './den.js';

const MAX_SPANA = 6;      // 5 段での本数
const MAX_BEAMS = 3;      // 5 段での光の数
const MAX_GLOWS = 48;     // 緑の丸い光 (帯の先 + 当たった敵)
const TAU = Math.PI * 2;
const BEAM_T = 0.18;      // 帯が細くなって消える時間 (sim の目印は 0.15 秒)

const C_SILVER = 0xeef3f8;   // スパナの本体 (明るい銀)
const C_GRIP = 0x2f7fe0;     // スパナのにぎる所 (青)
const C_TAIL = 0x7cc4ff;     // スパナの尾 (進む側・青)
const C_BODY = 0xf7fafc;     // ドローンの体 (白)
const C_BAND = 0x27c46b;     // ドローンの帯 (緑)
const C_BLADE = 0xeef3f8;    // ドローンの羽根 (うすい白)
const C_BEAM = 0x35e08a;     // 光の帯の面 (緑)
const C_HALO = 0xb8ffd8;     // 芯のまわり (うすい緑)

// 外の白いふち (主人公と同じ。kit の lineMat の濃い線の外側に重ねる)。
const whiteLine = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide });

// 開き口スパナのかたち (026): 角を丸く・厚さ 0.18・今の 1.25 倍。
// 長軸 +x・頭 (開き口) は +x 側・床に伏せる (厚みは y)。にぎる所 (長さの半分) は青。
function spanaGeo() {
  const s = new THREE.Shape();
  // しっぽ (丸い): 中心 (-0.40, 0)・半径 0.08。上の面から左へ回って下の面へ。
  s.absarc(-0.40, 0, 0.08, Math.PI / 2, Math.PI * 1.5, false);
  s.lineTo(0.18, -0.08);                                 // にぎる所の下
  s.quadraticCurveTo(0.30, -0.10, 0.30, -0.22);         // 頭へ広まる (丸い)
  s.lineTo(0.54, -0.22);
  s.quadraticCurveTo(0.60, -0.22, 0.60, -0.15);         // 歯のさき (丸い)
  s.lineTo(0.60, -0.09);
  s.lineTo(0.36, -0.09);                                // 歯の内側 (下)
  s.lineTo(0.36, 0.09);                                 // 開き口の奥
  s.lineTo(0.60, 0.09);                                 // 歯の内側 (上)
  s.lineTo(0.60, 0.15);
  s.quadraticCurveTo(0.60, 0.22, 0.54, 0.22);           // 歯のさき (丸い)
  s.lineTo(0.30, 0.22);
  s.quadraticCurveTo(0.30, 0.10, 0.18, 0.08);           // にぎる所へ戻る (丸い)
  s.lineTo(-0.40, 0.08);
  s.closePath();
  // 厚さ 0.18 (べベル 0.02 + 深さ 0.14)。伏せて長さ・幅を 1.25 倍 (厚さは 0.18 のまま)。
  const g = new THREE.ExtrudeGeometry(s, {
    depth: 0.14, bevelEnabled: true, bevelThickness: 0.02,
    bevelSize: 0.02, bevelSegments: 1, curveSegments: 5,
  });
  g.translate(0, 0, -0.07);
  g.rotateX(-Math.PI / 2);
  g.scale(1.25, 1, 1.25);
  // 頂点色: にぎる所 (長さの半分より後ろ) は青・残りは明るい銀。
  g.computeBoundingBox();
  const mid = (g.boundingBox.min.x + g.boundingBox.max.x) / 2;
  const p = g.attributes.position;
  const col = new Float32Array(p.count * 3);
  const silver = new THREE.Color(C_SILVER);
  const grip = new THREE.Color(C_GRIP);
  for (let i = 0; i < p.count; i++) {
    const c = p.getX(i) < mid ? grip : silver;
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

// 通った後の尾: 40 度の弧 (先頭のスパナの後跟着せ)。うすく (濃さ 1 → 0) 減衰。
function tailGeo() {
  const span = TAU / 9;   // 40 度
  const g = new THREE.RingGeometry(0.78, 1.22, 12, 1, 0, span);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  const col = new Float32Array(p.count * 4);
  const c = new THREE.Color(C_TAIL);
  for (let i = 0; i < p.count; i++) {
    const th = Math.atan2(-p.getZ(i), p.getX(i));   // 0..span
    col[i * 4] = c.r; col[i * 4 + 1] = c.g; col[i * 4 + 2] = c.b;
    col[i * 4 + 3] = 1 - th / span;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  return g;
}

// ドローンの体: 白い丸 (半径 0.34) + 緑の帯 + 下の小さな筒 (頂点色・1 つの geometry)。
function droneGeo() {
  return join([
    piece(new THREE.SphereGeometry(0.34, 16, 12), C_BODY),
    piece(new THREE.TorusGeometry(0.345, 0.055, 8, 24), C_BAND, { rot: [Math.PI / 2, 0, 0] }),
    piece(new THREE.CylinderGeometry(0.07, 0.09, 0.14, 10), 0x8a93a0, { at: [0, -0.40, 0] }),
  ]);
}

// 大きな黒い目 1 つ + 白い光 (撃つ向き +x 側)。
function eyeGeo() {
  return join([
    piece(new THREE.SphereGeometry(0.13, 12, 10), 0x1c1a24, { at: [0.26, 0.05, 0] }),
    piece(new THREE.SphereGeometry(0.05, 8, 6), 0xffffff, { at: [0.31, 0.15, 0.04] }),
  ]);
}

// 上の回る羽根 2 枚 (うすい白) と hub。
function rotorGeo() {
  return join([
    piece(new THREE.BoxGeometry(1.05, 0.02, 0.1), C_BLADE),
    piece(new THREE.CylinderGeometry(0.05, 0.06, 0.09, 8), 0x8a93a0, { at: [0, 0.02, 0] }),
  ]);
}

export function buildTools(scene) {
  // --- 回るスパナ: kit の Batch (toon の本体 + 濃いふちの線 0.06)。 ---
  const spanaBatch = new Batch(scene, spanaGeo(), { max: MAX_SPANA, line: 0.06, shadow: false });
  // 通った後の輪: うすい白 (濃さ 14%) の太い帯。dark な紺の輪はやめた (026)。
  // 029b: ally 段 (床 0.02)。主人公の足もとの輪 (ring 段) より下。
  const bandGeo = new THREE.RingGeometry(0.78, 1.22, 48);
  bandGeo.rotateX(-Math.PI / 2);
  const band = new THREE.Mesh(bandGeo, new THREE.MeshBasicMaterial({
    color: 0xffffff, transparent: true, opacity: 0.14, depthWrite: false,
  }));
  band.position.y = LAYERS.ally.y;
  useLayer(band, 'ally');
  band.visible = false;
  band.frustumCulled = false;
  scene.add(band);
  // 進む側だけの青の尾 (40 度・だんだんうすく)。先頭のスパナの後跟着せ。
  // 029b: 同じ ally 段の中で 0.005 上 (輪より上)。
  const tail = new THREE.Mesh(tailGeo(), new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false,
  }));
  tail.position.y = LAYERS.ally.y + 0.005;
  useLayer(tail, 'ally');
  tail.visible = false;
  tail.frustumCulled = false;
  scene.add(tail);

  // --- 手伝いドローン: 白い丸い体 + 緑の帯 + 黒い目。ふち = 濃い線 + 外の白い線。 ---
  const drone = new THREE.Group();
  const dGeo = droneGeo();
  const body = new THREE.Mesh(dGeo, toon());
  const rimDark = new THREE.Mesh(shell(dGeo, 0.045), lineMat());
  const rimWhite = new THREE.Mesh(shell(dGeo, 0.10), whiteLine);
  const eye = new THREE.Mesh(eyeGeo(), toon());
  const rotor = new THREE.Mesh(rotorGeo(), toon());
  rotor.position.y = 0.44;
  drone.add(rimDark, rimWhite, body, eye, rotor);
  drone.visible = false;
  scene.add(drone);
  // 足もとの浮きの影 (上からのカメラで「浮いている」が読める)。
  const hover = new THREE.Mesh(
    new THREE.CircleGeometry(1, 24),
    new THREE.MeshBasicMaterial({ color: 0x26221c, transparent: true, opacity: 0.22 })
  );
  hover.rotation.x = -Math.PI / 2;
  hover.position.y = 0.02;
  hover.visible = false;
  hover.frustumCulled = false;
  scene.add(hover);

  // --- 光の帯 (026a): 1 本 = 4 枚 (面+線 / 芯 / 芯のまわり / 根もとの白い丸)。 ---
  // 段ごとに geometry を build 時に焼く (最後の 1.2 メートルの三角のとがり)。
  // draw call: InstancedMesh 4 つ (面+線・芯・芯のまわり・根) + 緑の光 glowIM。
  const faceGeoms = [], coreGeoms = [];
  for (let lv = 1; lv <= 5; lv++) {
    faceGeoms.push(beamFaceGeo(TOOLS.drone.len[lv - 1], TOOLS.drone.width[lv - 1]));
    coreGeoms.push(beamCoreGeo(TOOLS.drone.len[lv - 1]));
  }
  const beamFaceIM = new THREE.InstancedMesh(faceGeoms[0], new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  }), MAX_BEAMS);
  const beamCoreIM = new THREE.InstancedMesh(coreGeoms[0], new THREE.MeshBasicMaterial({
    color: 0xffffff, transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide,
  }), MAX_BEAMS);
  const beamHaloIM = new THREE.InstancedMesh(coreGeoms[0], new THREE.MeshBasicMaterial({
    color: C_HALO, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide,
  }), MAX_BEAMS);
  const rootGeo = new THREE.CircleGeometry(1, 20);
  rootGeo.rotateX(-Math.PI / 2);
  const beamRootIM = new THREE.InstancedMesh(rootGeo, new THREE.MeshBasicMaterial({
    color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false,
  }), 1);
  const beamIMs = [beamFaceIM, beamCoreIM, beamHaloIM, beamRootIM];
  for (let i = 0; i < beamIMs.length; i++) {
    beamIMs[i].instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    beamIMs[i].count = 0;
    beamIMs[i].frustumCulled = false;
    useLayer(beamIMs[i], 'ally');   // 029b: 光の帯は ally 段 (面の高さは beams.js で焼く)
    scene.add(beamIMs[i]);
  }
  // 緑の丸い光: 帯の先と当たった敵 (InstancedMesh・draw call 1)。
  const glowIM = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.12, 10, 8),
    new THREE.MeshBasicMaterial({ color: C_BEAM }),
    MAX_GLOWS
  );
  glowIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  glowIM.count = 0;
  glowIM.frustumCulled = false;
  scene.add(glowIM);

  // 電撃 (js/view/den.js)。
  const den = buildDen(scene);

  return {
    spana: {
      batch: spanaBatch, band, tail,
      // 使い回しの作業用 (毎コマ新品を作らない)。
      m: new THREE.Matrix4(), q: new THREE.Quaternion(), q2: new THREE.Quaternion(),
      eul: new THREE.Euler(), pos: new THREE.Vector3(), scl: new THREE.Vector3(1, 1, 1),
      xax: new THREE.Vector3(1, 0, 0),
    },
    den,
    drone: {
      group: drone, rotor, hover, glowIM,
      beams: { face: beamFaceIM, core: beamCoreIM, halo: beamHaloIM, root: beamRootIM },
      faceGeoms, coreGeoms,
      beamFx: null, beamT0: -9, yaw: 0,
      m: new THREE.Matrix4(), q: new THREE.Quaternion(),
      eul: new THREE.Euler(), pos: new THREE.Vector3(), scl: new THREE.Vector3(),
    },
  };
}

// 回るスパナ (026): 明るい銀 + 青のにぎる所。1 本ずつ自分の軸で 1 秒 1.5 回。
function syncSpana(t, sim, now) {
  const slv = sim.tools.spana;
  const px = sim.player.x, pz = sim.player.z;
  if (slv > 0) {
    const n = TOOLS.spana.count[slv - 1];
    const ring = TOOLS.spana.ring[slv - 1];
    const ss = 1.08 + 0.13 * (slv - 1);   // 段ごとに大きい (従来どおり) × 本体 1.25 倍
    t.band.visible = true;
    t.band.position.set(px, LAYERS.ally.y, pz);
    t.band.scale.set(ring, 1, ring);
    t.tail.visible = true;
    t.tail.position.set(px, LAYERS.ally.y + 0.005, pz);
    t.tail.scale.set(ring, 1, ring);
    t.tail.rotation.y = -sim.spanaAngle;   // 先頭のスパナの後跟着せ
    const spin = now * Math.PI * 3;        // 自分の軸で 1 秒 1.5 回
    t.batch.begin();
    for (let i = 0; i < n; i++) {
      const a = sim.spanaAngle + (i * TAU) / n;
      const hx = px + Math.cos(a) * ring, hz = pz + Math.sin(a) * ring;
      t.eul.set(0, -a - Math.PI / 2, 0);   // 長軸を接線向きへ (頭は進む先)
      t.q.setFromEuler(t.eul);
      t.q2.setFromAxisAngle(t.xax, spin + i * 1.3);
      t.q.multiply(t.q2);
      t.pos.set(hx, 0.55, hz);
      t.scl.set(ss, 1, ss);
      t.m.compose(t.pos, t.q, t.scl);
      t.batch.putM(t.m, 0, 1);
    }
    t.batch.end();
  } else {
    t.batch.begin();
    t.batch.end();
    t.band.visible = false;
    t.tail.visible = false;
  }
}

// 手伝いドローン (026): 主人公の右上 (1.0, 1.9, 0.3) に浮く・ゆっくり上下。
// 撃つ時は撃つ向きを向いて 0.12 秒ぐっと下がる。帯は白 + 緑 (0.18 秒で細くなる)。
function syncDrone(t, sim, now) {
  const drv = sim.tools.drone;
  const px = sim.player.x, pz = sim.player.z;
  const d = t;
  const fx = sim.droneFx;
  if (drv > 0) {
    const ds = 0.9 + 0.11 * (drv - 1);   // 1 段 0.9 → 5 段 1.34
    d.group.visible = true;
    d.group.scale.setScalar(ds);
    const bob = Math.sin(now * 2.2) * 0.07;   // ゆっくり上下
    let y = 1.9 + bob;
    if (fx) {
      // 撃つ向きを向く (最短弧で回す)。
      const ang = fx.angles && fx.angles[0];
      if (ang != null) {
        const ty = -ang;
        let dy = (ty - d.yaw) % TAU;
        if (dy > Math.PI) dy -= TAU;
        if (dy < -Math.PI) dy += TAU;
        d.yaw += dy * 0.15;
      }
      // 0.12 秒ぐっと下がる (下行ってまた上がる)。
      const age = 0.15 - Math.max(0, fx.t);
      if (age < 0.12) {
        const k = 1 - Math.abs(age / 0.06 - 1);
        y -= 0.3 * k;
      }
    }
    d.group.position.set(px + 1.0, y, pz + 0.3);
    d.group.rotation.y = d.yaw;
    d.rotor.rotation.y = now * (14 + 4 * drv);
    // 足もとの浮きの影。
    d.hover.visible = true;
    const hs = 0.34 * ds * (1 - 0.4 * bob);
    d.hover.scale.set(hs, hs, 1);
    d.hover.position.set(px + 1.0, 0.02, pz + 0.3);
  } else {
    d.group.visible = false;
    d.hover.visible = false;
    d.yaw = 0;
    d.group.rotation.y = 0;
  }
  // 光の帯 (026a): 1 本 4 枚。始めは太く、0.18 秒で細くなって消える。
  // sim の目印は 0.15 秒なので、絵は 0.18 秒まで locally 測る (beamFx が最後の物)。
  if (fx && fx.t > 0 && fx !== d.beamFx) { d.beamFx = fx; d.beamT0 = now; }
  let k = 0;
  let bfx = d.beamFx;
  if (bfx) {
    k = 1 - (now - d.beamT0) / BEAM_T;
    if (k <= 0 || drv <= 0) { bfx = null; d.beamFx = null; k = 0; }
  }
  let gn = 0;
  const B = d.beams;
  B.face.count = 0; B.core.count = 0; B.halo.count = 0; B.root.count = 0;
  if (bfx) {
    const lv = Math.max(1, Math.min(5, drv));
    const L = TOOLS.drone.len[lv - 1], W = TOOLS.drone.width[lv - 1];
    B.face.geometry = d.faceGeoms[lv - 1];
    B.core.geometry = d.coreGeoms[lv - 1];
    B.halo.geometry = d.coreGeoms[lv - 1];
    B.face.material.opacity = 0.95 * k;   // 面の頂点色 (0.34/0.95) と掛けて 0.34 × k
    const sx = bfx.len / L;
    let bn = 0;
    for (let i = 0; i < MAX_BEAMS && i < bfx.angles.length; i++) {
      const a = bfx.angles[i];
      d.eul.set(0, -a, 0);
      d.q.setFromEuler(d.eul);
      d.pos.set(px, 0, pz);
      // 光の面 + 両わきの細い線 (はば = 当たるはば × 1.0。y は geometry 焼き込み)。
      d.scl.set(sx, 1, bfx.width / W);
      d.m.compose(d.pos, d.q, d.scl);
      B.face.setMatrixAt(bn, d.m);
      // 芯 (白・はば 0.30 × k) と芯のまわり (うすい緑・0.52 × k)。
      d.scl.set(sx, 1, bfx.width * 0.30 * k);
      d.m.compose(d.pos, d.q, d.scl);
      B.core.setMatrixAt(bn, d.m);
      d.scl.set(sx, 1, bfx.width * 0.52 * k);
      d.m.compose(d.pos, d.q, d.scl);
      B.halo.setMatrixAt(bn, d.m);
      bn++;
      // 帯の先の緑の丸い光。
      if (gn < MAX_GLOWS) {
        d.m.makeTranslation(px + Math.cos(a) * bfx.len, 0.3, pz + Math.sin(a) * bfx.len);
        d.glowIM.setMatrixAt(gn++, d.m);
      }
      // 当たった敵 (帯の中) の緑の丸い光。
      const es = sim.enemies || [];
      const ca = Math.cos(a), sa = Math.sin(a);
      for (let j = 0; j < es.length && gn < MAX_GLOWS; j++) {
        const e = es[j];
        if (e.hp > 0 && inBand(e, px, pz, ca, sa, bfx.len, bfx.width)) {
          d.m.makeTranslation(e.x, 0.35, e.z);
          d.glowIM.setMatrixAt(gn++, d.m);
        }
      }
    }
    // 帯の根もと (ドローンの前) の白い丸 (半径 0.45 × k)。
    // 029b: ally 段の面より 0.005 下 (従来どおり面より少し下)。
    d.q.identity();
    d.pos.set(px, LAYERS.ally.y - 0.005, pz);
    const rr = 0.45 * k;
    d.scl.set(rr, 1, rr);
    d.m.compose(d.pos, d.q, d.scl);
    B.root.setMatrixAt(0, d.m);
    B.root.count = 1;
    B.face.count = B.core.count = B.halo.count = bn;
  }
  B.face.instanceMatrix.needsUpdate = true;
  B.core.instanceMatrix.needsUpdate = true;
  B.halo.instanceMatrix.needsUpdate = true;
  B.root.instanceMatrix.needsUpdate = true;
  d.glowIM.count = gn;
  d.glowIM.instanceMatrix.needsUpdate = true;
}

export function syncTools(t, sim, now) {
  syncSpana(t.spana, sim, now);
  syncDen(t.den, sim);
  syncDrone(t.drone, sim, now);
}