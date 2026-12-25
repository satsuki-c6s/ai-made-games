// 始めと終わりの画面 (A10・RULES 7・ART)。絵の表示だけで sim の数には触らない。
// 始めの画面の後ろ: タイヤを追いかける大勢の人 (MOTION 8 の走りと ART のなだれ)。
// カメラも群れと一緒に進むので、人は誰も切り替わらずに画面に居続ける (点検で確認)。
// 道の上有る祭り門 (柱 2 本 + つり下がる旗の輪) を通って走る (ART の祭りらしさ)。
// 終わりの画面の文 (秒・順位・記録) もここで組み立てる (game.js は 400 目のため)。
import * as THREE from 'three';
import { createClingRing } from './clingring.js';
import { createTitleFlags } from './titleflag.js';
import { reportText, winnerText } from './endreport.js';
import { crowdSurge } from './gamemotion.js';

const RUN_V = 7.2; // タイヤとなじみの速さ (RULES 4: なだらか 7.2)
const CAM_BACK = 14; // md = tire.d - 14。カメラは tire の後ろ 21.5 (群れが大きい)
const CAM_H = 4.4; // 見下ろしすぎない高さ (祭り門と空の帯が画面に入る)
const GATE_D0 = 22, GATE_STEP = 50, GATE_X = 7.6; // 道の上の祭り門 (四周目: 最初の門を
// 始めの画面の真ん中に近い所へ。真ん中の帯は開けてあるので門と tire が見える)
const FLAG = [0xf2d13e, 0xffffff, 0xe88fb4, 0x7ab0e0]; // 柵の旗と同じ 4 色 (ART)
// 五周目の足し物 (始めの画面だけ)。門の提灯・道の側の屋台・舞う花びら。
// 群れは横 -7.3 まで (lane ±6.6 + tire.x 0.4)、柵は ±12 なので屋台は ±9.6。
const LANT_X = 5.4;  // 提灯の吊り所 (門柱 ±7.6 の内・旗の輪より外)
const STALL_X = 9.6; // 屋台 (群れの外・柵の内)
const STALL_D0 = 47; // 門 (22 から 50 ごと) の間にある所から
const PET_N = 80;    // 舞う花びらのプール (毎コマ新しい物を作らない)
// 六周目: 取りつの見せ場 (ART の「タイヤに手が届く瞬間」)。9 秒ごとに、tire の
// 一番近い走者 1 人が飛びつく (dive 0.45) → しがみつく (cling) → 輪が満ちる →
// 振り落とされて後ろへ (stagger) → 遅れて群れへ戻る (run)。案内札の 2・3 の
// 手順を動きだけで教える。gap 6 の人 (0・9・18・27) を回して使う。
const SHOW_GAP = [0, 9, 18, 27];
const DIVE_T = 0.45, GRAB_T = 0.15, CLING_T = 2.2, THROW_T = 0.8, BACK_T = 3.4;
const SHOW_NEXT = 9; // 見せ場おわりの次までの秒 (通常走りの間 2 秒)
// 十三周目: 見せ場のカメラの寄る (プッシュイン)。ART の一番大事 (タイヤに手が
// 届く瞬間) は基本の位置 (tire の後ろ 21.5) では tire が一点の絵だった。
// dive..throw の間だけ tire の後ろ 14 まで寄せて上 6.5 へ上げ、画角を 40 度へ
// 絞る (tire と輪が画面で約 2 倍)。群れ (高さ 1.2 まで) はカメラの下を過ぎるの
// でめりこまない。back/none では元の位置へ戻る (遊びのカメラは 50 のまま)。
const PUSH_D = 14, PUSH_H = 6.5, PUSH_FOV = 40;
const FOV0 = 50; // 遊びのカメラ (RULES 1) の画角。hide() でここへ戻す
// 七周目: 遊び方の 3 枚の札 (index.html の #step-1..3) を見せ場と同期して光らせる。
// 「後ろで起きている事」と「案内の 1・2・3」が同じ時につながり、5 秒で分かる
const GUIDE_MAP = { none: 1, dive: 2, grab: 2, cling: 3, throw: 3, back: 1 };
let guideLast = -1;
function syncGuide(phase) {
  const g = GUIDE_MAP[phase] || 1;
  if (g === guideLast) return;
  guideLast = g;
  for (let i = 1; i <= 3; i++) {
    const el = document.getElementById('step-' + i);
    if (el) el.className = 'card' + (i === g ? ' lit' : '');
  }
}

// 祭り門 1 基ぶんを n 門分つくる (InstancedMesh 3 個: 柱・横木・旗。静止物なので
// 毎コマ更新しない)。四周目: 柱の上に横木を足す — 遠くからでも門の枠が読める
function makeGates(scene, gy) {
  const n = Math.floor((1400 - GATE_D0) / GATE_STEP) + 1;
  const poles = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.09, 0.12, 5.6, 6),
    new THREE.MeshLambertMaterial({ color: 0x8a5a34 }), n * 2);
  const beam = new THREE.InstancedMesh(
    new THREE.BoxGeometry(2 * GATE_X + 0.6, 0.32, 0.34),
    new THREE.MeshLambertMaterial({ color: 0x8a5a34 }), n);
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.BufferAttribute(
    new Float32Array([0, 0, 0, 0.62, 0.1, 0, 0.06, -0.34, 0]), 3));
  tri.computeVertexNormals();
  const NF = 13; // 門ごとの旗の数
  const flags = new THREE.InstancedMesh(tri,
    new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }), n * NF);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1), c = new THREE.Color();
  let fi = 0;
  for (let g = 0; g < n; g++) {
    const d = GATE_D0 + g * GATE_STEP;
    const y0 = gy(d);
    for (let k = 0; k < 2; k++) { // 柱は道の外 x = ±7.6 (柵 ±12 の内側)
      p.set(k ? GATE_X : -GATE_X, y0 + 2.8, -d);
      q.setFromEuler(e.set(0, 0, 0));
      m.compose(p, q, s);
      poles.setMatrixAt(g * 2 + k, m);
    }
    p.set(0, y0 + 5.45, -d); // 横木 (柱の上。旗の輪もここから吊る)
    q.setFromEuler(e.set(0, 0, 0));
    m.compose(p, q, s);
    beam.setMatrixAt(g, m);
    for (let i = 0; i < NF; i++) { // つり下がる旗の輪 (真ん中へ 1.2 沈む)
      const t = (i + 0.5) / NF;
      p.set(-GATE_X + 2 * GATE_X * t, y0 + 5.3 - 1.2 * Math.sin(Math.PI * t), -d);
      q.setFromEuler(e.set(0, 0, 0));
      m.compose(p, q, s);
      flags.setMatrixAt(fi, m);
      flags.setColorAt(fi, c.setHex(FLAG[(g + i) % 4]));
      fi++;
    }
  }
  poles.frustumCulled = flags.frustumCulled = beam.frustumCulled = false;
  scene.add(poles, beam, flags);
  // 五周目: 門柱の内側に提灯を 1 門 2 個 (横木から吊る。暖かい紙色と桃のくり返し)。
  // 静止物なので行列は 1 回だけ (RULES 11)
  const lant = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.24, 8, 6),
    new THREE.MeshLambertMaterial({ color: 0xffffff }), n * 2);
  const lantCap = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.07, 0.1, 0.1, 6),
    new THREE.MeshLambertMaterial({ color: 0x6a4222 }), n * 2);
  const sb = new THREE.Vector3(1, 0.82, 1), sc = new THREE.Vector3(1, 1, 1);
  for (let g = 0; g < n; g++) {
    const y0 = gy(GATE_D0 + g * GATE_STEP);
    for (let k = 0; k < 2; k++) {
      const i = g * 2 + k;
      p.set(k ? LANT_X : -LANT_X, y0 + 5.0, -(GATE_D0 + g * GATE_STEP));
      m.compose(p, q.setFromEuler(e.set(0, 0, 0)), sb);
      lant.setMatrixAt(i, m);
      lant.setColorAt(i, c.setHex(k ? 0xe88fb4 : 0xf6e7c8));
      p.y = y0 + 5.24; // 帽は横木の下 (5.29) にくっつける
      m.compose(p, q, sc);
      lantCap.setMatrixAt(i, m);
    }
  }
  lant.frustumCulled = lantCap.frustumCulled = false;
  scene.add(lant, lantCap);
  // 七周目: 旗のゆれ (風)。位置はそのまま・吊る紐 (local x) のまわりに回すだけ。
  // 毎コマの行列の作り直しに渡す表 (位置と位相)。毎コマ新しい物を作らない
  const fpos = new Float32Array(n * NF * 3), fph = new Float32Array(n * NF);
  for (let g = 0; g < n; g++) {
    for (let i = 0; i < NF; i++) {
      const k = g * NF + i, t = (i + 0.5) / NF;
      fpos[k * 3] = -GATE_X + 2 * GATE_X * t;
      fpos[k * 3 + 1] = gy(GATE_D0 + g * GATE_STEP) + 5.3 - 1.2 * Math.sin(Math.PI * t);
      fpos[k * 3 + 2] = -(GATE_D0 + g * GATE_STEP);
      fph[k] = k * 0.53;
    }
  }
  return { poles, beam, flags, lant, lantCap, fpos, fph };
}

// 道の側の屋台 (五周目): 木の胴 + 旗の色のかさ。門の間 (47 から 50 ごと) に
// 左右交互。静止物なので 1 回だけ
function makeStalls(scene, gy) {
  const n = Math.floor((1400 - STALL_D0) / GATE_STEP) + 1;
  const body = new THREE.InstancedMesh(
    new THREE.BoxGeometry(2.3, 1.7, 1.5),
    new THREE.MeshLambertMaterial({ color: 0x8a5a34 }), n);
  const awn = new THREE.InstancedMesh(
    new THREE.BoxGeometry(2.8, 0.14, 1.9),
    new THREE.MeshLambertMaterial({ color: 0xffffff }), n);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1), c = new THREE.Color();
  for (let g = 0; g < n; g++) {
    const d = STALL_D0 + g * GATE_STEP;
    const x = (g % 2 ? 1 : -1) * STALL_X;
    const y0 = gy(d);
    q.setFromEuler(e.set(0, 0, 0));
    p.set(x, y0 + 0.85, -d);
    m.compose(p, q, s);
    body.setMatrixAt(g, m);
    p.y = y0 + 1.77; // 胴の上 (1.7) にのせる
    m.compose(p, q, s);
    awn.setMatrixAt(g, m);
    awn.setColorAt(g, c.setHex(FLAG[g % 4]));
  }
  body.frustumCulled = awn.frustumCulled = false;
  scene.add(body, awn);
  return { body, awn };
}

// 舞う花びら (五周目): 始めの画面だけの上から舞い下がる紙片のプール。
// 地面に着いたらカメラの前の高い所へ出し直す (毎コマ新しい物を作らない)
function makePetals(scene) {
  const mesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.15, 0.1),
    new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }), PET_N);
  mesh.frustumCulled = false;
  const st = [];
  const c = new THREE.Color();
  const PC = [0xffffff, 0xf2d13e, 0xe88fb4, 0xf6e7c8];
  for (let i = 0; i < PET_N; i++) {
    st.push({ x: 0, y: 0, d: 0, fall: 0, ph: 0, rx: 0, ry: 0, drx: 0, dry: 0 });
    mesh.setColorAt(i, c.setHex(PC[i % 4]));
  }
  scene.add(mesh);
  return { mesh, st, seeded: false };
}

function spawnPetal(s, gy, camD) {
  s.x = -8 + Math.random() * 16;
  s.d = camD + 3 + Math.random() * 27;
  s.y = gy(s.d) + 2.5 + Math.random() * 4; // 始めの画面の空の帯に入る高さ (五周目)
  s.fall = 0.5 + Math.random() * 0.5;
  s.ph = Math.random() * 6.28;
  s.rx = Math.random() * 3;
  s.ry = Math.random() * 3;
  s.drx = 1 + Math.random() * 2;
  s.dry = 1 + Math.random() * 2;
}

export function createTitleDemo(env, scene) {
  const N = env.crowd.length;
  const gap = [], lane = [], st = [], jumpNext = [], jumpEnd = [];
  for (let i = 0; i < N; i++) {
    gap.push(6 + ((i * 7) % 9));           // タイヤの後ろ 6..14 (一番近い人はカメラの
                                          // 前 7.5 m。足もとが画面の下から出ない間隔)
    lane.push(((i * 5) % 13 - 6) * 1.1);  // 横 -6.6..6.6 (群れが広がる)
    st.push('run');
    jumpNext.push(2.0 + ((i * 0.618) % 1) * 4.5); // ときどく跳ぶ (なだれの勢い)
    jumpEnd.push(0);
  }
  const gate = scene ? makeGates(scene, env.groundY) : null;
  const stalls = scene ? makeStalls(scene, env.groundY) : null;
  const petals = scene ? makePetals(scene) : null;
  const ring = scene ? createClingRing(scene) : null; // 見せ場のしがみつきの輪
  const flags = scene ? createTitleFlags(env, scene) : null; // 手旗 (十周目)
  const show = { phase: 'none', t: 0, id: -1, k: 0, next: 6 };
  const push = { k: 0 }; // 十三周目: 0=基本の位置・1=寄った位置
  let prevPhase = 'none';
  let camRef = null; // hide() が画角を戻すための参照 (最初のコマで控える)
  const tire = { x: 0, d: 10, a: 0, v: RUN_V, hop: 0 }; // tireFx に渡す見せかけの tire
  const fake = { st: 'run', vd: RUN_V, vx: 0, id: 0, d: 0, x: 0 }; // personTrail に渡す
  // 花びらの行列の作り直し用 (毎コマ新しい物を作らない。RULES 11)
  const pm = new THREE.Matrix4(), pq = new THREE.Quaternion(), pe = new THREE.Euler();
  const pp = new THREE.Vector3(), ps = new THREE.Vector3(1, 1, 1);
  let t = 0;

  function update(dt, camera, gy, sun) {
    t += dt;
    camRef = camera;
    tire.d += RUN_V * dt;
    if (tire.d > 1400) tire.d = 10; // 地面と景色の表 (D_MAX 2000) の内に収める (4 分超)
    tire.x = Math.sin(t * 0.45) * 1.6;
    tire.a = Math.cos(t * 0.45) * 0.22;
    env.tireFx.update(tire, dt, camera); // 回り・土ぼこり・旗 (tirefx.js がそのまま描く)
    // 見せ場の進め方 (六周目)。phase: none → dive → grab → cling → throw → back
    show.next -= dt;
    if (show.phase === 'none' && show.next <= 0) {
      show.phase = 'dive'; show.t = 0; show.id = SHOW_GAP[show.k++ % SHOW_GAP.length];
    }
    if (show.phase !== 'none') show.t += dt;
    for (let i = 0; i < N; i++) {
      const showing = i === show.id && show.phase !== 'none';
      if (!showing) {
        if (st[i] === 'run' && t > jumpNext[i]) { st[i] = 'jump'; jumpEnd[i] = t + 0.6; }
        else if (st[i] === 'jump' && t > jumpEnd[i]) { st[i] = 'run'; jumpNext[i] = t + 3 + (i % 6) * 1.2; }
      }
      let stNow = st[i], d = tire.d - gap[i], x = lane[i] + tire.x * 0.4;
      if (showing) {
        const k = show.phase === 'dive' ? Math.min(1, show.t / DIVE_T)
          : show.phase === 'grab' ? Math.min(1, show.t / GRAB_T)
          : show.phase === 'throw' ? Math.min(1, show.t / THROW_T)
          : show.phase === 'back' ? Math.min(1, show.t / BACK_T) : 0;
        if (show.phase === 'dive') {
          stNow = 'dive'; d = tire.d - (6 - 4.5 * k); x = lane[i] + (tire.x - lane[i]) * k;
          if (k >= 1) { show.phase = 'grab'; show.t = 0; }
        } else if (show.phase === 'grab') {
          stNow = 'cling'; d = tire.d - (1.5 - 0.8 * k); x = tire.x;
          if (k >= 1) { show.phase = 'cling'; show.t = 0; }
        } else if (show.phase === 'cling') {
          stNow = 'cling'; d = tire.d - 0.7; x = tire.x;
          if (ring) ring.update(tire.x, gy(tire.d) + 2.1, -tire.d,
            Math.min(1, show.t / CLING_T), show.id + 1, camera.quaternion);
          if (show.t >= CLING_T) { show.phase = 'throw'; show.t = 0; if (ring) ring.hide(); }
        } else if (show.phase === 'throw') {
          stNow = 'stagger'; d = tire.d - (0.7 + 1.9 * k); x = tire.x + (lane[i] - tire.x) * 0.3 * k;
          if (k >= 1) { show.phase = 'back'; show.t = 0; }
        } else { // back: tire より 1 m/s 遅れて走って群れへ戻る (足の位相は自分の進んだ距離)
          // 横は throw おわりの所から連続的に (跳ね飛ばしで横に飛び出さない)
          const x0 = tire.x + (lane[i] - tire.x) * 0.3;
          stNow = 'run'; d = tire.d - (2.6 + 3.4 * k);
          x = x0 + (lane[i] + tire.x * 0.4 - x0) * k;
          if (k >= 1) { show.phase = 'none'; show.next = SHOW_NEXT; }
        }
      }
      const c = env.crowd[i], wv = crowdSurge(t, d, (c.gait.surgeP - 0.5) * 0.9); // なだれの波 (十三周目): 始めの画面の群れも同じ脈
      c.motion.update({ st: stNow, dist: d, tell: 0, dx: 0, vx: 0, pulled: 0, grab: 0, wave: wv, pitch: Math.atan(env.rate(d)) }, dt); // pitch: 十四周目 (A03) 始めの画面の群れも坂に沿って傾く
      c.parts.person.position.set(x, gy(d), -d);
      c.parts.person.rotation.y = Math.PI; // 前 (+z) を d が進む方 (-z) へ
      fake.st = stNow; fake.d = d; fake.x = x; fake.id = i;
      env.crowdFx.personTrail(fake, gy, dt, c, wv); // 走る足もとの土ぼこり (ART・波のてっぺんで多く)
    }
    // 歓声 (十三周目): 見せ場が cling に入ったコマの次に、走っている人は
    // 一緒に上がる (一声の歓声。波にしない)。跳んでいる人はそのまま
    if (show.phase === 'cling' && prevPhase !== 'cling') {
      for (let i = 0; i < N; i++) if (i !== show.id && st[i] === 'run') jumpNext[i] = t - 1;
    }
    prevPhase = show.phase;
    env.crowdFx.update(dt, camera, gy);
    if (flags) flags.update(t); // 群れの手旗 (十周目)
    // 旗のゆれ (七周目): 吊る紐のまわりに回すだけ (位置は変らない)
    if (gate && gate.flags.visible) {
      const F = gate.flags;
      for (let i = 0; i < F.count; i++) {
        pp.set(gate.fpos[i * 3], gate.fpos[i * 3 + 1], gate.fpos[i * 3 + 2]);
        pm.compose(pp, pq.setFromEuler(pe.set(Math.sin(t * 2.6 + gate.fph[i]) * 0.3, 0, 0)), ps);
        F.setMatrixAt(i, pm);
      }
      F.instanceMatrix.needsUpdate = true;
    }
    syncGuide(show.phase);
    // 花びら (五周目): 舞い下ろして地面に着いたら出し直す
    if (petals) {
      const camD = -camera.position.z;
      if (!petals.seeded) { petals.seeded = true; for (const s of petals.st) spawnPetal(s, gy, camD); }
      for (let i = 0; i < PET_N; i++) {
        const s = petals.st[i];
        s.y -= s.fall * dt;
        s.x += Math.sin(t * 1.3 + s.ph) * 0.6 * dt;
        s.rx += s.drx * dt;
        s.ry += s.dry * dt;
        if (s.y < gy(s.d) + 0.06) spawnPetal(s, gy, camD);
        pm.compose(pp.set(s.x, s.y, -s.d), pq.setFromEuler(pe.set(s.rx, s.ry, 0)), ps);
        petals.mesh.setMatrixAt(i, pm);
      }
      petals.mesh.instanceMatrix.needsUpdate = true;
    }
    // カメラ (RULES 1 の形: 先を見る)。群れの少し後ろから、tire を見る。
    // 十三周目: 見せ場 (dive..throw) は push.k で tire へ寄せて上げる
    const pushOn = show.phase === 'dive' || show.phase === 'grab' ||
      show.phase === 'cling' || show.phase === 'throw';
    push.k += pushOn ? dt / 0.8 : -dt / 1.2;
    push.k = Math.max(0, Math.min(1, push.k));
    const ke = push.k * push.k * (3 - 2 * push.k); // なめらかに (每コマ新しい物は作らない)
    const D = CAM_BACK + 7.5 + (PUSH_D - CAM_BACK - 7.5) * ke; // tire の後ろの距離
    const H = CAM_H + (PUSH_H - CAM_H) * ke;
    const md = tire.d - D;
    camera.position.set(0, gy(md) + H, -md);
    camera.lookAt(tire.x * 0.8, gy(tire.d) + 0.7, -tire.d);
    const fov = FOV0 + (PUSH_FOV - FOV0) * ke;
    if (Math.abs(camera.fov - fov) > 1e-6) {
      camera.fov = fov;
      if (camera.updateProjectionMatrix) camera.updateProjectionMatrix();
    }
    sun.position.set(18, gy(md) + 26, -md + 14);
    sun.target.position.set(0, gy(md), -md);
  }

  // 遊び始めたら門と屋台と花びらは隠す (遊びの画面と絵を変えない。RULES 11)
  function hide() {
    if (gate) {
      gate.poles.visible = gate.beam.visible = gate.flags.visible = false;
      gate.lant.visible = gate.lantCap.visible = false;
    }
    if (stalls) { stalls.body.visible = stalls.awn.visible = false; }
    if (petals) petals.mesh.visible = false;
    if (flags) flags.hide();
    if (ring) ring.hide();
    show.phase = 'none'; show.next = 6;
    push.k = 0; prevPhase = 'none';
    if (camRef) {
      camRef.fov = FOV0;
      if (camRef.updateProjectionMatrix) camRef.updateProjectionMatrix();
    }
    syncGuide('none'); // 案内の札も始めへ (七周目。遊びの中で光ったままにしない)
  }
  return { update, hide, tire, gate, stalls, petals, ring, flags, show };
}

// 終わりの画面の文 (RULES 7: かかった秒と順位。記録は閉じても残る物と並べる)
export function endText(S, screen, rec) {
  const title = screen === 'win' ? '勝ち!' : '負け…';
  const rank = `${S.rank} 位`;
  const sec = `${S.time.toFixed(1)} 秒`;
  const parts = [];
  if (rec.best) parts.push(`一番早い ${rec.best.toFixed(1)} 秒`);
  parts.push(`連勝 ${S.streak}`);
  // 四周目: 新記録でなければ-best との差を見せる («もう 1 回» の引っ掛け)。
  // 新記録 (best === S.time) や記録なしの時は RULES 4 の次のタイヤの知らせ
  let note = '';
  if (screen === 'win') {
    if (rec.best && rec.best < S.time - 0.05) {
      note = `best より ${(S.time - rec.best).toFixed(1)} 秒遅い!`;
    } else {
      note = '次のタイヤは少し速くなる!';
    }
  }
  return { title, rank, sec, rec: parts.join(' ・ '), note };
}

// 終わりの画面の埋め (五周目): 順位と秒と記録の札 + 上位 3 位のメダル色 +
// 勝ちの時だけ花の紙片。game.js は 400 目のためここ (DOM は index.html の札)
// 終わりの記録の並べ方 (六周目): 直近 5 回の { 秒, 順位, 勝ち } を閉じても残す
// (RULES 7 の「閉じても残る」を強い形で)。localStorage が無い環境では空。
function loadHist() {
  try {
    const h = JSON.parse(localStorage.getItem('tireFest.hist') || '[]');
    return Array.isArray(h) ? h : [];
  } catch (e) { return []; }
}
function pushHist(S, screen) {
  try {
    const h = loadHist();
    const e = { t: S.time, r: S.rank, w: screen === 'win' ? 1 : 0 };
    const last = h[0];
    if (last && Math.abs(last.t - e.t) < 1e-6 && last.r === e.r) return h; // 同じ終わりの二重保存
    h.unshift(e);
    localStorage.setItem('tireFest.hist', JSON.stringify(h.slice(0, 5)));
    return h.slice(0, 5);
  } catch (e) { return []; }
}
function histText(h) {
  return h.map((e) => `${e.t.toFixed(1)} 秒 ${e.r} 位${e.w ? '勝ち' : '負け'}`).join(' ・ ');
}

export function fillEnd(S, screen, newBest, best) {
  const e = endText(S, screen, { best });
  const $ = (id) => document.getElementById(id);
  $('end-title').textContent = e.title;
  const rk = $('end-rank');
  rk.textContent = `順位 ${e.rank}`;
  rk.className = 'tag' + (screen === 'win' && S.rank <= 3 ? ' medal' + S.rank : '');
  $('end-sec').textContent = e.sec;
  $('end-rec').textContent = e.rec;
  $('end-note').textContent = e.note;
  $('end-report').textContent = reportText(S); // 集計の札 (十周目)
  const wtxt = winnerText(S, screen);
  $('end-winner').textContent = wtxt;
  $('end-winner').style.display = wtxt ? 'inline-block' : 'none';
  $('end-new').style.display = newBest ? 'inline-block' : 'none';
  $('end-confetti').style.display = screen === 'win' ? 'block' : 'none';
  // 七周目: 30 人の順位のはしご (自分の位を濃い緑のふちで光らせる。上位 3 は
  // メダル色)。終わりの 1 回だけ作る (毎コマの物ではない)
  const strip = $('end-rankstrip');
  if (strip) {
    let s = '';
    for (let i = 1; i <= 30; i++) {
      const cls = (i <= 3 ? ' m' + i : '') + (i === S.rank ? ' me' : '');
      s += '<i class="dot' + cls + '"></i>';
    }
    strip.innerHTML = s;
  }
  // 六周目: 直近の記録の札 (無い時は隠す)
  const h = pushHist(S, screen);
  const ht = $('end-hist');
  ht.textContent = h.length ? `ここ 5 回: ${histText(h)}` : '';
  ht.style.display = h.length ? 'inline-block' : 'none';
  return e;
}