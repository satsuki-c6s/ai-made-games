// じどう修理機 (064 → 064a): 部品倉庫の動く床の先の、修理機 2 台の絵だけ。
// 計算 (S.fed・S.machineKills・入口ではね返す) は js/sim/stages/soko.js。
// 形と小道具 (歯車・口・落下傘・星・にっこりの体) は machineparts.js に、
// 顔 (丸い窓・目・ほっぺ・数の板・ひさし・煙突) は machineface.js に分けた。
// カメラは南 (z の大きい方)・ななめ上 55 度から見るので、顔は南の面に向ける。
// robot: 横の入口から入る → 南の面の大きな丸い窓 (洗たく機のような) の中でくるくる回る
// (0.5 秒・窓の輪がふくらむ) → にっこりして屋根から「ぽんっ」と飛び出す (落下傘付き)。
// 体: 角丸の箱・高さ 2.4・水色 #45c1e6 + 上の橙のふち + まるい屋根 (白・てっぺん y 3.2)。
// 入口の横の口・回るブラシは今の組 (m 1 は 180 度回す) のまま。
// 敵が入った時: 体が 1.06 倍にはずむ・しゃぼん玉 5 つ。同時に 12 まで。
// 主人公がはね返された時 (S.machPush): 入口の前に白と黄の星。ブラシが逆に回る (0.4 秒)。
// 毎コマ新しい物を作らない (飛び出しの束は種類ごとに 1 回だけ作り直す)。
import * as THREE from 'three';
import { piece, join, shell, lineMat, Batch } from '../kit.js';
import {
  C_MOUTH, HAPPY,
  brushTexture, gearGeo, starGeo, chuteGeo, mouthGeo,
  makePlate, drawPlate,
} from './machineparts.js';
import { buildFace, syncFace } from './machineface.js';

// js/sim/stages/soko.js の MACHINES と同じ 2 台。入口は場の方を向く。
const MACHINES = [
  { x: 28, z: -9 },   // m 0: 上の床の先 (入口 x = 26・-x 方面を向く)
  { x: -28, z: 9 },   // m 1: 下の床の先 (入口 x = -26・+x 方面を向く)
];
const C_BODY = 0x45c1e6;    // 体 (水色)
const C_ROOF = 0xfff6e4;    // 屋根 (白)
const C_ORANGE = 0xff8a1f;  // 体の上のふち (橙)
const TILT = -55 * Math.PI / 180;   // 歯車をカメラ (南・上 55 度) の方へかたむける角
const EYE_NEAR2 = 81;       // 敵が近づくと ⌒ にする距さの 2 乗 (9 メートル)
const FLY_MAX = 12;         // 同時に飛ぶロボの上限
const FLY_T = 1.0;          // 飛び出す秒
const BUB_MAX = 20;         // しゃぼん玉の上限

export function buildMachines(group) {
  const scene = group.parent || group;   // 飛び出しの束は場所の Group には入れない (影のため)
  const box = new THREE.BoxGeometry(1, 1, 1);
  const corner = new THREE.CylinderGeometry(0.4, 0.4, 2.4, 10);
  const mouthG = mouthGeo();
  const list = [];
  const plates = [];
  for (let i = 0; i < MACHINES.length; i++) {
    const m = MACHINES[i];
    const s = m.x > 0 ? -1 : 1;   // 入口の向き (m 0 は -1・m 1 は +1)
    const g = new THREE.Group();
    g.position.set(m.x, 0, m.z);
    if (m.x < 0) g.rotation.y = Math.PI;   // 入口 (local -x) を場の方へ
    // 体 (高さ 2.4。角丸: 2 枚の箱 + 角の丸 4 つ) + 上のふち + まるい屋根。1 つの geometry。
    const pieces = [
      piece(box, C_BODY, { at: [0, 1.2, 0], scale: [4.0, 2.4, 4.0] }),
      piece(box, C_BODY, { at: [0, 1.2, 0], scale: [3.2, 2.4, 4.8] }),
      piece(box, C_ORANGE, { at: [0, 2.35, 0], scale: [4.16, 0.3, 4.96] }),
    ];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      pieces.push(piece(corner, C_BODY, { at: [sx * 1.6, 1.2, sz * 2.0] }));
    }
    // まるい屋根 (半円柱・白。高さ 0.4 倍につぶす。てっぺん y 3.2)。
    const roof = new THREE.CylinderGeometry(2.0, 2.0, 4.8, 20, 1, false, -Math.PI / 2, Math.PI);
    roof.rotateX(-Math.PI / 2);
    pieces.push(piece(roof, C_ROOF, { at: [0, 2.4, 0], scale: [1, 0.4, 1] }));
    const bodyG = join(pieces);
    const body = new THREE.Mesh(bodyG, new THREE.MeshLambertMaterial({ vertexColors: true }));
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);
    // 体のふちの線 (0.09)。
    g.add(new THREE.Mesh(shell(bodyG, 0.09), lineMat()));
    // 口 (橙。ぱくっで scale.y を動かす)。今の組のまま。
    const mouth = new THREE.Mesh(mouthG, new THREE.MeshLambertMaterial({ color: C_MOUTH }));
    mouth.position.set(-1.98, 1.55, 0);
    g.add(mouth);
    // 顔 (南の面: 丸い窓・目・ほっぺ・数の板・ひさし・煙突)。回さない face の組。
    const plate = makePlate();
    plates.push(plate);
    const F = buildFace(group, s, plate);
    F.face.position.set(m.x, 0, m.z);   // 顔の組は機械の場所へ (無いと 2 台とも原点に重なる)
    group.add(g);
    list.push({ g, face: F.face, ring: F.ring, eyeN: F.eyeN, eyeH: F.eyeH, mouth, bounce: -9, chomp: -9 });
  }
  // ブラシ (口の両わき・黄と白のしま・いつも回る)。1 台 2 本 = InstancedMesh 4 個。
  const brushG = new THREE.CylinderGeometry(0.26, 0.26, 1.7, 12);
  const brushes = new THREE.InstancedMesh(brushG,
    new THREE.MeshLambertMaterial({ map: brushTexture() }), 4);
  brushes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  brushes.frustumCulled = false;
  group.add(brushes);
  const brushPos = [];
  for (let i = 0; i < MACHINES.length; i++) {
    const m = MACHINES[i];
    const lx = -2.15, s = m.x < 0 ? -1 : 1;   // 回り (PI) の分、z も反転する
    for (const lz of [-2.15, 2.15]) {
      brushPos.push(m.x + s * lx, 1.3, m.z + s * lz);
    }
  }
  // 頭の上の大きな歯車 (直径 1.7。カメラの方へ 55 度・ゆっくり回る)。2 台分を InstancedMesh で。
  const gearG = gearGeo();
  const gears = new THREE.InstancedMesh(gearG,
    new THREE.MeshLambertMaterial({ vertexColors: true }), 2);
  gears.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  gears.frustumCulled = false;
  group.add(gears);
  // 歯車のふちの線 (0.08)。
  const gearLine = new THREE.InstancedMesh(shell(gearG, 0.08), lineMat(), 2);
  gearLine.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  gearLine.frustumCulled = false;
  group.add(gearLine);
  // しゃぼん玉 (煙突の煙と、とびだした時の 5 つ)。
  const bubbles = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false }),
    BUB_MAX);
  bubbles.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  bubbles.frustumCulled = false;
  bubbles.count = 0;
  group.add(bubbles);
  // はね返された時の星 (白と黄)。
  const mkStars = (color) => {
    const im = new THREE.InstancedMesh(starGeo(),
      new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: THREE.DoubleSide }), 9);
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.frustumCulled = false;
    im.count = 0;
    group.add(im);
    return im;
  };
  const starY = mkStars(0xffd02e);
  const starW = mkStars(0xffffff);
  // 落下傘 (飛び出しのロボの上)。
  const chute = new THREE.InstancedMesh(chuteGeo(),
    new THREE.MeshLambertMaterial({ vertexColors: true }), FLY_MAX);
  chute.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  chute.frustumCulled = false;
  chute.count = 0;
  group.add(chute);
  return {
    machines: list, plates, counts: [0, 0],
    brushes, brushPos, brushA: 0, pushT: -9, prevPush: false, lastNow: 0,
    gears, gearLine, bubbles, bubList: [], nextSmoke: [0, 0],
    starW, starY, starList: [], chute,
    flies: [], flyOf: {}, flyList: [], scene,
    rollT: [-9, -9], rollKind: [null, null], rollOf: {}, rollList: [],
  };
}

// 飛び出しの束 (種類ごとに 1 回だけ作る)。
function flyBatch(T, kind) {
  let b = T.flyOf[kind];
  if (b == null) {
    const make = HAPPY[kind];
    if (make == null) return null;
    b = new Batch(T.scene, make(), { max: FLY_MAX, line: 0.05 });
    T.flyOf[kind] = b;
    T.flyList.push(b);
  }
  return b;
}

// 窓の中でくるくる回る束 (にっこりの絵をまん中に寄せる。種類ごとに 1 回だけ作る)。
function rollBatch(T, kind) {
  let b = T.rollOf[kind];
  if (b == null) {
    const make = HAPPY[kind];
    if (make == null) return null;
    const g = make();
    g.computeBoundingBox();
    const c = g.boundingBox.getCenter(new THREE.Vector3());
    g.translate(-c.x, -c.y, -c.z);
    b = new Batch(T.scene, g, { max: 2, line: 0.05, shadow: false });
    T.rollOf[kind] = b;
    T.rollList.push(b);
  }
  return b;
}

// しゃぼん玉 1 つ (毎コマ新品を作らない為、表に足す)。
function addBubble(T, x, y, z, vx, vy, vz, life, size, now) {
  if (T.bubList.length >= BUB_MAX) return;
  T.bubList.push({ t0: now, x, y, z, vx, vy, vz, life, size });
}

// はね返された時: 押し戻された入口の前に、白と黄の星。
function starBurst(T, sim, now) {
  const p = sim.player;
  for (let i = 0; i < MACHINES.length; i++) {
    const m = MACHINES[i];
    const ex = m.x > 0 ? m.x - 2.0 : m.x + 2.0;
    if (Math.hypot(p.x - ex, p.z - m.z) > 5) continue;
    const dirX = m.x > 0 ? -1 : 1;
    for (let k = 0; k < 3; k++) {
      T.starList.push({
        t0: now,
        x: ex + dirX * (0.7 + k * 0.5),
        y: 1.2 + (k % 2) * 0.7,
        z: m.z + (k - 1) * 0.8,
        a: k * 2.1,
      });
    }
    while (T.starList.length > 9) T.starList.shift();
  }
}

// 使い回しの一時変数 (毎コマ新品を作らない)。
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _qSpin = new THREE.Quaternion();
const ZAX = new THREE.Vector3(0, 0, 1);
const Q_TILT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), TILT);

export function syncMachines(T, sim, now) {
  const dt = Math.min(0.1, Math.max(0, now - T.lastNow));
  T.lastNow = now;

  // --- 敵が入った (S.fed の新しい項目): ぱくっ・はずみ・飛び出し予約・しゃぼん玉 5 つ・数 ---
  const fed = sim.fed;
  if (fed != null) {
    for (let i = 0; i < fed.length; i++) {
      const f = fed[i];
      if (T.seen != null && T.seen.has(f)) continue;
      if (T.seen == null) T.seen = new WeakSet();
      T.seen.add(f);
      const st = T.machines[f.m];
      if (st == null) continue;
      st.bounce = now;
      st.chomp = now;
      T.rollT[f.m] = now;          // 窓の中でくるくる回り始める (0.5 秒)
      T.rollKind[f.m] = f.kind;
      T.counts[f.m]++;
      if (T.flies.length < FLY_MAX) T.flies.push({ kind: f.kind, m: f.m, t0: now + 0.5 });
      const m = MACHINES[f.m];
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        addBubble(T, m.x, 3.4, m.z, Math.cos(a) * 0.7, 1.1 + 0.2 * (k % 2), Math.sin(a) * 0.7,
          1.4, 0.24, now);
      }
    }
  }
  // --- 数の板 (数が変わった時だけ描く) ---
  for (let i = 0; i < 2; i++) drawPlate(T.plates[i], T.counts[i]);

  // --- 主人公がはね返された: 星 + ブラシが逆 (0.4 秒) ---
  const push = !!sim.machPush;
  if (push && !T.prevPush) {
    T.pushT = now;
    starBurst(T, sim, now);
  }
  T.prevPush = push;

  // --- ブラシ (いつも回る。はね返された後 0.4 秒は逆) ---
  const rev = now - T.pushT < 0.4 ? -1 : 1;
  T.brushA += dt * 7 * rev;
  for (let i = 0; i < 4; i++) {
    _e.set(0, T.brushA, 0);
    _q.setFromEuler(_e);
    _p.set(T.brushPos[i * 3], T.brushPos[i * 3 + 1], T.brushPos[i * 3 + 2]);
    _s.set(1, 1, 1);
    T.brushes.setMatrixAt(i, _m.compose(_p, _q, _s));
  }
  T.brushes.instanceMatrix.needsUpdate = true;

  // --- 歯車 (カメラの方へ 55 度。ゆっくり回る) ---
  for (let i = 0; i < 2; i++) {
    const m = MACHINES[i];
    const s = m.x > 0 ? -1 : 1;
    _qSpin.setFromAxisAngle(ZAX, now * 0.8 * (i === 0 ? 1 : -1));
    _q.copy(Q_TILT).multiply(_qSpin);
    _p.set(m.x + s * -1.35, 3.45, m.z + 0.5);
    _s.set(1.08, 1.08, 1.08);
    const mm = _m.compose(_p, _q, _s);
    T.gears.setMatrixAt(i, mm);
    T.gearLine.setMatrixAt(i, mm);
  }
  T.gears.instanceMatrix.needsUpdate = true;
  T.gearLine.instanceMatrix.needsUpdate = true;

  // --- 目 (敵が近づくと ⌒)・体のはずみ・口のぱくっ ---
  const es = sim.enemies;
  for (let i = 0; i < T.machines.length; i++) {
    const st = T.machines[i];
    const m = MACHINES[i];
    let happy = false;
    if (es != null) {
      for (let j = 0; j < es.length; j++) {
        const dx = es[j].x - m.x, dz = es[j].z - m.z;
        if (dx * dx + dz * dz < EYE_NEAR2) { happy = true; break; }
      }
    }
    const ru = (now - T.rollT[i]) / 0.5;
    syncFace(st, happy, ru);
    let sc = 1;
    const ba = now - st.bounce;
    if (ba >= 0 && ba < 0.22) sc = 1 + 0.06 * Math.sin((Math.PI * ba) / 0.22);
    st.g.scale.setScalar(sc);
    st.face.scale.setScalar(sc);   // 顔の組にも同じだけはずませる
    const ca = now - st.chomp;
    st.mouth.scale.y = (ca >= 0 && ca < 0.12) ? 1 - 0.85 * Math.sin((Math.PI * ca) / 0.12) : 1;
  }

  // --- 煙突の煙 (0.7 秒ごと。白い丸い煙・しゃぼん玉) ---
  for (let i = 0; i < 2; i++) {
    if (now >= T.nextSmoke[i]) {
      T.nextSmoke[i] = now + 0.7;
      const m = MACHINES[i];
      const s = m.x > 0 ? -1 : 1;
      addBubble(T, m.x + s * -1.4, 3.8, m.z - 1.6, s * -0.12, 0.7, 0, 1.8, 0.2, now);
    }
  }
  // しゃぼん玉の動き。
  let nb = 0;
  for (let i = T.bubList.length - 1; i >= 0; i--) {
    const b = T.bubList[i];
    const age = now - b.t0;
    if (age >= b.life) { T.bubList.splice(i, 1); continue; }
    const u = age / b.life;
    const sz = b.size * (u < 0.2 ? u / 0.2 : 1 - 0.6 * (u - 0.2) / 0.8);
    _e.set(0, 0, 0); _q.set(0, 0, 0, 1);
    _p.set(b.x + b.vx * age, b.y + b.vy * age, b.z + b.vz * age + 0.08 * Math.sin(age * 5 + i));
    _s.set(sz, sz, sz);
    T.bubbles.setMatrixAt(nb++, _m.compose(_p, _q, _s));
  }
  T.bubbles.count = nb;
  T.bubbles.instanceMatrix.needsUpdate = true;

  // --- 星 (はね返されの白と黄。0.4 秒) ---
  let ns = 0;
  for (let i = T.starList.length - 1; i >= 0; i--) {
    const s0 = T.starList[i];
    const age = now - s0.t0;
    if (age >= 0.4) { T.starList.splice(i, 1); continue; }
    const f = Math.sin((Math.PI * age) / 0.4);
    _e.set(0, 0, s0.a + age * 4); _q.setFromEuler(_e);
    _p.set(s0.x, s0.y, s0.z);
    _s.set(0.55 * f, 0.55 * f, 1);
    T.starW.setMatrixAt(ns, _m.compose(_p, _q, _s));
    _s.set(0.75 * f, 0.75 * f, 1);
    T.starY.setMatrixAt(ns, _m.compose(_p, _q, _s));
    ns++;
  }
  T.starW.count = ns;
  T.starY.count = ns;
  T.starW.instanceMatrix.needsUpdate = true;
  T.starY.instanceMatrix.needsUpdate = true;

  // --- 飛び出しのロボ (窓の中で 0.5 秒くるくる → 屋根から「ぽんっ」。1.0 秒) ---
  for (let i = 0; i < T.flyList.length; i++) T.flyList[i].begin();
  for (let i = 0; i < T.rollList.length; i++) T.rollList[i].begin();
  // 窓の中でくるくる回る (新しい 1 体だけ描く)。
  for (let i = 0; i < 2; i++) {
    const ru = (now - T.rollT[i]) / 0.5;
    if (ru < 0 || ru >= 1) continue;
    const m = MACHINES[i];
    const b = rollBatch(T, T.rollKind[i]);
    if (b != null) {
      // 体のまん中で回る (足もと回しだと窓の外へはみ出す)。h = 足もとから体のまん中まで。
      const a = now * 14, h = 0.28;
      const x = m.x + Math.sin(a) * h;
      const y = 1.25 - Math.cos(a) * h;      // 1.25 = 窓のまん中の高さ
      const z = m.z + 2.60;                  // 窓のガラスのすぐ前
      b.put(x, y, z, 0, 0, a, 0.55, 0.55, 0.55, 0, 1);
    }
  }
  let nf = 0;
  for (let i = T.flies.length - 1; i >= 0; i--) {
    const f = T.flies[i];
    const u = (now - f.t0) / FLY_T;
    if (u < 0) continue;
    if (u >= 1) { T.flies.splice(i, 1); continue; }
    const m = MACHINES[f.m];
    const dirX = m.x > 0 ? -1 : 1;
    const x = m.x + dirX * (0.6 + 5.4 * u);
    const y = 3.4 + 2.8 * u - 2.2 * u * u + 0.2 * Math.sin(u * 9);
    const z = m.z + Math.sin(f.m * 2.1) * 0.6 * u;
    let sc = 0.55;
    if (u < 0.12) sc *= u / 0.12;
    if (u > 0.85) sc *= (1 - u) / 0.15;
    const roll = Math.sin((now - f.t0) * 16) * 0.35;   // 手を振る形
    const b = flyBatch(T, f.kind);
    if (b != null) b.put(x, y, z, 0, 0, roll, sc, sc, sc, 0, 1);
    if (nf < FLY_MAX) {
      _e.set(0.1 * Math.sin(u * 7), 0, 0.12 * Math.cos(u * 6));
      _q.setFromEuler(_e);
      _p.set(x, y + 1.05, z);
      _s.set(0.9, 0.9, 0.9);
      T.chute.setMatrixAt(nf++, _m.compose(_p, _q, _s));
    }
  }
  T.chute.count = nf;
  T.chute.instanceMatrix.needsUpdate = true;
  for (let i = 0; i < T.rollList.length; i++) T.rollList[i].end();
  for (let i = 0; i < T.flyList.length; i++) T.flyList[i].end();
}