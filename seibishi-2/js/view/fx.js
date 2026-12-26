// 倒した時の手ごたえの絵 (ART)。A016 で「明るく気持ちよく」書き直した。
// 021a: 普通の敵の部品 (歯車・ばね・板 = S.parts のうち big でない物) は描かない。
//   かわりに 敵の色の小さな玉 (半径 0.07) を 1 体につき 4 つ、横へ 1.2 メートル
//   飛ばして 0.3 秒で消す (最大 300)。大物の部品 (big) は従来どおり。
// はじける光 (S.pops): 星 (8 本・平たい板・床の上 r × 0.9・カメラの方へ向ける・
//   白 #fff8dc。021a: 大きさは今の 0.6 倍・濃さは 0.7 倍) と 敵の色の輪 (従来どおり)。
//   足し算の合成 (光として重なる。主人公と赤い予告は隠さない)。
//   光の濃さは simultaneous の数で抑える (30 超で 0.6 倍・60 超で 0.35 倍。100 体でも
//   画面が真っ白にならない)。
// 火花: 黄 #ffe14d と白の細長い四角。進む向きにのびる。
// 衝撃の輪 (killRings) と 当たった瞬間の星 (hitStar) は従来どおり。
// 043a: 星の大きさは 半径 0.9 の敵の時と同じ大きさまで (大きい敵でも大きくしない)。
//   大物は まん中ではなく 主人公に近い側の体の表面 (体の中心から主人公の方へ
//   r × 0.8・高さ 0.9) に出す。1 体につき 1 秒 5 回まで。大物のふちの色は
//   0x6a5a73 (普通の敵は 0x23272d のまま)。
// 029c: 衝撃の輪の濃い茶のふちはやめた。白 → うすい黄 #ffe98a → 透明の
//   細い輪 (太さは今の 0.45 倍・足し算の合成でしぼんで消える)。
// 毎コマ新しい物を作らない。InstancedMesh / Batch を事前確保して使い回す。
// 029b: 床の衝撃の輪を layers.js の stain 段 (床の 1 番下の段) にそろえた。
//   はじける光 (popRing) は足し算の合成の光 (床の物ではない) の為、従来どおり。
import * as THREE from 'three';
import { mergeGeoms } from './geom.js';
import { piece, join, Batch } from './kit.js';
import { kindColorHex } from './colors.js';
import { KINDS } from '../sim/kinds/index.js';   // 043a: 大物の目印 (KINDS[e.kind].boss)
import { LAYERS, useLayer } from './layers.js';

const MAX_PARTS = 400;   // RULES 12: 部品 400 個が同時に出て 60 fps
const MAX_SPARKS = 120;   // 022b: 同時に 120 まで (前は 300 で絵がうるさかった)
const MAX_POPS = 120;    // はじける光の上限 (sim と同じ)
const MAX_HITS = 64;
const MAX_RINGS = 24;
const MAX_BALLS = 300;   // 021a: 小さな玉の上限 (1 体につき 4 つ)

const PART_SZ = 1.3;     // A016: 部品は今の 1.3 倍
const C_WHITE = new THREE.Color(0xffffff);
const C_STAR = new THREE.Color(0xfff8dc);   // 星 (白に近いクリーム)
const C_RIM = new THREE.Color(0x23272d);      // 043a: 普通の敵の星のふち (従来どおり)
const C_BOSS_RIM = new THREE.Color(0x6a5a73); // 043a: 大物の星のふち
const UP = new THREE.Vector3(0, 1, 0);

// 043a: 大物の 当たった星 の 1 秒 5 回めの目印 (id → 最後に出した S.time)。
// 毎コマ新品を作らない為、build の外で 1 つだけ持つ。大物しか入らない為、
// 数は 1 回の遊びで大物のかずだけ (少ない)。新しい sim (時計が戻る) で 空にする。
const bossHitAt = new Map();
let bossHitNow = -1;

// 敵の色 (Color)。読み込み時に 1 回だけ作る (毎コマ新品を作らない)。
// 043c: KINDS の全部の kind から作る (大いかりも、これから増える種も入る)。
const KC = {};
const KC_UNKNOWN = new THREE.Color(kindColorHex('?'));
for (const k in KINDS) {
  KC[k] = new THREE.Color(kindColorHex(k));
}

// 使い回しの一時変数 (毎コマ新品を作らない)。
const dir = new THREE.Vector3();
const ZAX = new THREE.Vector3(0, 0, 1);
const colA = new THREE.Color();
const colB = new THREE.Color();

export function buildFx(scene) {
  // --- 部品: 3 形 × Batch (体 + ふちの線)。頂点色は白、instanceColor が敵の色 ---
  // 歯車: 平たい円柱に歯 6 枚。
  const gearPieces = [piece(new THREE.CylinderGeometry(0.17, 0.17, 0.07, 12), 0xffffff)];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    gearPieces.push(piece(new THREE.BoxGeometry(0.1, 0.07, 0.08), 0xffffff,
      { at: [Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2], rot: [0, -a, 0] }));
  }
  // ばね: 輪を 3 つ重ねた物。丸い板: 平たい円盤。
  const springPieces = [];
  for (let i = 0; i < 3; i++) {
    springPieces.push(piece(new THREE.TorusGeometry(0.13, 0.045, 6, 14), 0xffffff,
      { at: [0, (i - 1) * 0.075, 0], rot: [Math.PI / 2, 0, 0] }));
  }
  const gearGeo = join(gearPieces);
  const springGeo = join(springPieces);
  const plateGeo = piece(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 16), 0xffffff);
  const gearB = new Batch(scene, gearGeo, { max: MAX_PARTS, line: 0.03, shadow: false });
  const springB = new Batch(scene, springGeo, { max: MAX_PARTS, line: 0.03, shadow: false });
  const plateB = new Batch(scene, plateGeo, { max: MAX_PARTS, line: 0.03, shadow: false });

  // --- はじける光: 星 (8 本の先・平たい板) と 敵の色の輪。足し算の合成 ---
  const starList = [];
  for (let i = 0; i < 4; i++) {
    starList.push({
      g: new THREE.BoxGeometry(1, 0.16, 0.04),
      m: new THREE.Matrix4().makeRotationZ((i / 4) * Math.PI),
    });
  }
  const starGeo = mergeGeoms(starList);
  const popMat = new THREE.MeshBasicMaterial({
    color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const popStar = new THREE.InstancedMesh(starGeo, popMat, MAX_POPS);
  const popRingGeo = new THREE.RingGeometry(0.8, 1, 32);
  popRingGeo.rotateX(-Math.PI / 2);
  const popRing = new THREE.InstancedMesh(popRingGeo, popMat.clone(), MAX_POPS);

  // --- 小さな玉 (021a): 敵の色・半径 0.07。はじける光の代わりに飛ぶ ---
  const ballIM = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.07, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xffffff }), MAX_BALLS);

  // --- 火花: 黄の細長い四角 + 少し小さい白い芯 (進む向きにのびる) ---
  const sparkY = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.06, 0.06, 0.3),
    new THREE.MeshBasicMaterial({ color: 0xffe14d }), MAX_SPARKS);
  const sparkW = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.032, 0.032, 0.38),
    new THREE.MeshBasicMaterial({ color: 0xffffff }), MAX_SPARKS);

  // --- 衝撃の輪 (029c): 金色の芯 + 細い 白 → うすい黄 のふち (足し算で透明へ) ---
  const ringGeo = new THREE.RingGeometry(0.8, 1, 32);
  ringGeo.rotateX(-Math.PI / 2);
  const ringRimGeo = new THREE.RingGeometry(0.91, 1, 32);   // 029c: ふちは太さ 0.45 倍
  ringRimGeo.rotateX(-Math.PI / 2);
  const ringGold = new THREE.InstancedMesh(
    ringGeo, new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }), MAX_RINGS);
  const ringRim = new THREE.InstancedMesh(
    ringRimGeo, new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }), MAX_RINGS);
  useLayer(ringGold, 'stain');   // 029b: stain 段 (高さは sync で stain.y から)
  useLayer(ringRim, 'stain');
  // --- 当たった瞬間の「カチャ」の星 (従来どおり) ---
  const hitStarGeo = mergeGeoms([
    { g: new THREE.BoxGeometry(1, 0.03, 0.2) },
    { g: new THREE.BoxGeometry(0.2, 0.03, 1) },
  ]);
  const hitStar = new THREE.InstancedMesh(
    hitStarGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }), MAX_HITS);
  // 043a: ふちの色は instanceColor で 1 体ごとに選ぶ (大物 0x6a5a73・他 0x23272d)。
  const hitStarRim = new THREE.InstancedMesh(
    hitStarGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }), MAX_HITS);

  for (const im of [popStar, popRing, ballIM, sparkY, sparkW, ringGold, ringRim, hitStar, hitStarRim]) {
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.count = 0;
    im.frustumCulled = false;
    scene.add(im);
  }
  // instanceColor を先に作る (星と輪は白。sync で濃さと敵の色を掛ける)。
  for (let i = 0; i < MAX_POPS; i++) {
    popStar.setColorAt(i, C_WHITE);
    popRing.setColorAt(i, C_WHITE);
  }
  for (let i = 0; i < MAX_BALLS; i++) ballIM.setColorAt(i, C_WHITE);
  for (let i = 0; i < MAX_HITS; i++) hitStarRim.setColorAt(i, C_RIM);   // 043a
  for (let i = 0; i < MAX_RINGS; i++) ringGold.setColorAt(i, colA.setHex(0xffc21a));
  for (let i = 0; i < MAX_RINGS; i++) ringRim.setColorAt(i, colA.setHex(0xffffff));
  return {
    gearB, springB, plateB, popStar, popRing, ballIM, sparkY, sparkW, ringGold, ringRim,
    hitStar, hitStarRim,
    // 使い回しの作業用 (毎コマ新品を作らない)
    m: new THREE.Matrix4(), m2: new THREE.Matrix4(), q: new THREE.Quaternion(),
    eul: new THREE.Euler(), pos: new THREE.Vector3(), scl: new THREE.Vector3(),
  };
}

export function syncFx(f, sim, cam) {
  // --- 部品 (021a: 大物の部品 (big) だけ描く。普通の敵の部品は出さない) ---
  // 024: つかみクレーンの部品 (kind 'mid') は描かない (直った時の絵は js/view/bosses/mid.js)。
  const parts = sim.parts || [];
  f.gearB.begin(); f.springB.begin(); f.plateB.begin();
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (!p.big || p.kind === 'mid') continue;
    // 大物の部品 (p.big) は 3 倍。出たばかりの 0.1 秒は 1.55 倍から元に戻る (はじけ)。
    const pop = 1 + 0.55 * Math.min(1, Math.max(0, (p.t - 0.4) / 0.1));
    const shrink = Math.min(1, Math.max(0, p.t) / 0.12) * pop * (p.big ? 3.0 : 1) * PART_SZ;
    const b = p.k === 0 ? f.gearB : (p.k === 1 ? f.springB : f.plateB);
    if (b.n >= b.max) continue;
    b.put(p.x, p.y, p.z, p.rot, p.rot * 0.6, p.rot * 0.3, shrink, shrink, shrink, 0, 1);
    // 色: 敵の色 (lite は 白と半分の明るい色)。出たばかりの 0.08 秒は白の花火。
    colA.copy(KC[p.kind] != null ? KC[p.kind] : KC_UNKNOWN);
    if (p.lite) colA.lerp(C_WHITE, 0.5);
    const g = Math.min(1, Math.max(0, (p.t - 0.42) / 0.08));
    if (g > 0) colA.lerp(C_WHITE, g * 0.8);
    b.body.setColorAt(b.n - 1, colA);
  }
  f.gearB.end(); f.springB.end(); f.plateB.end();

  // --- はじける光 (0.22 秒。星と 敵の色の輪。many なら濃さを抑える) ---
  const pops = sim.pops || [];
  let dim = 1;
  if (pops.length > 60) dim = 0.35;
  else if (pops.length > 30) dim = 0.6;
  let nst = 0;
  for (let i = 0; i < pops.length; i++) {
    const q = pops[i];
    const u = 1 - Math.max(0, q.t) / q.t0;    // 0 (出た瞬間) → 1 (消える直前)
    const fade = (1 - u) * dim;               // 輪の濃さは従来どおり
    const sfade = fade * 0.7;                 // 星の濃さは 021a: 今の 0.7 倍
    // 星: 床の上 r × 0.9 の高さで カメラの方へ向ける。大きさ r × (1.2 + 1.6 × u) × 0.6。
    const s = q.r * (1.2 + 1.6 * u) * 0.6;
    f.pos.set(q.x, q.r * 0.9, q.z);
    if (cam != null) {
      f.m2.lookAt(cam.position, f.pos, UP);
      f.q.setFromRotationMatrix(f.m2);
    } else {
      f.eul.set(-Math.PI / 2, 0, 0);          // カメラが無い時 (点検) は床に伏せる
      f.q.setFromEuler(f.eul);
    }
    f.scl.set(s, s, 1);
    f.m.compose(f.pos, f.q, f.scl);
    f.popStar.setMatrixAt(nst, f.m);
    colA.copy(C_STAR).multiplyScalar(sfade);
    f.popStar.setColorAt(nst, colA);
    // 輪: 敵の色。床に伏せる。大きさ r × (0.8 + 2.0 × u)、太さは u と一緒に細く
    //   (足し算の合成なので 濃さが薄れるほど 細く見えます)。
    const rs = q.r * (0.8 + 2.0 * u);
    f.q.identity();
    f.pos.set(q.x, 0.05, q.z);
    f.scl.set(rs, 1, rs);
    f.m.compose(f.pos, f.q, f.scl);
    f.popRing.setMatrixAt(nst, f.m);
    colA.copy(KC[q.kind] != null ? KC[q.kind] : KC_UNKNOWN).multiplyScalar(fade);
    f.popRing.setColorAt(nst, colA);
    nst++;
  }
  f.popStar.count = f.popRing.count = nst;
  f.popStar.instanceMatrix.needsUpdate = true;
  f.popRing.instanceMatrix.needsUpdate = true;
  if (f.popStar.instanceColor) f.popStar.instanceColor.needsUpdate = true;
  if (f.popRing.instanceColor) f.popRing.instanceColor.needsUpdate = true;

  // --- 小さな玉 (021a: 部品のかわり。1 体につき 4 つ・横へ 1.2 メートル・0.3 秒で消す) ---
  let nb = 0;
  for (let i = 0; i < pops.length && nb < MAX_BALLS; i++) {
    const q = pops[i];
    const el = q.t0 - Math.max(0, q.t);       // 出たからの秒
    const u = el / 0.3;
    if (u > 1) continue;
    // 飛ぶ向きは 1 体ごとに決定的 (乱数は読まない)。
    const h = Math.sin(q.x * 127.1 + q.z * 311.7) * 43758.5453;
    const a0 = (h - Math.floor(h)) * Math.PI * 2;
    colA.copy(KC[q.kind] != null ? KC[q.kind] : KC_UNKNOWN);
    for (let j = 0; j < 4 && nb < MAX_BALLS; j++) {
      const a = a0 + j * Math.PI / 2;
      const d = 1.2 * u;
      f.pos.set(q.x + Math.cos(a) * d, 0.15, q.z + Math.sin(a) * d);
      const bs = 1 - u;
      f.q.identity();
      f.scl.set(bs, bs, bs);
      f.m.compose(f.pos, f.q, f.scl);
      f.ballIM.setMatrixAt(nb, f.m);
      f.ballIM.setColorAt(nb, colA);
      nb++;
    }
  }
  f.ballIM.count = nb;
  f.ballIM.instanceMatrix.needsUpdate = true;
  if (f.ballIM.instanceColor) f.ballIM.instanceColor.needsUpdate = true;

  // --- 火花 (022b: 5 つに 2 つだけ描き・長さは 0.6 倍。黄と白の細長い四角) ---
  const sparks = sim.sparks || [];
  let n = 0;
  for (let i = 0; i < sparks.length; i++) {
    if (i % 5 >= 2) continue;                 // 5 つに 2 つだけ描く
    const s = sparks[i];
    if (n >= MAX_SPARKS) break;
    const shrink = Math.min(1, Math.max(0, s.t) / 0.1) * (s.s || 1);
    // 速さの向きへ延ばす (速いほど長い。毎コマ決定的な絵)。
    dir.set(s.vx || 0, s.vy || 0, s.vz || 0);
    const spd = dir.length();
    if (spd > 1e-4) {
      dir.multiplyScalar(1 / spd);
      f.q.setFromUnitVectors(ZAX, dir);
    } else {
      f.q.identity();
    }
    const len = (1 + Math.min(1.8, spd * 0.28) * (0.7 + 0.3 * (s.s || 1))) * 0.6;   // 022b: 0.6 倍
    f.pos.set(s.x, s.y, s.z);
    f.scl.set(shrink, shrink, shrink * len);
    f.m.compose(f.pos, f.q, f.scl);
    f.sparkY.setMatrixAt(n, f.m);
    f.pos.y += 0.02; f.pos.z += 0.012;        // 白い芯を少しはみ出させる
    f.m.compose(f.pos, f.q, f.scl);
    f.sparkW.setMatrixAt(n, f.m);
    n++;
  }
  f.sparkY.count = f.sparkW.count = n;
  f.sparkY.instanceMatrix.needsUpdate = true;
  f.sparkW.instanceMatrix.needsUpdate = true;

  // --- 衝撃の輪 (まとめて倒した時。029c: 金色 → うすい黄・ふち 白 → うすい黄 で
  //   広がるにしたがってしぼみ、透明に減って消える) ---
  const rings = sim.killRings || [];
  let nrg = 0, nrm = 0;
  for (let i = 0; i < rings.length; i++) {
    const rg = rings[i];
    if (nrg >= MAX_RINGS / 2) break;
    const u = 1 - Math.max(0, rg.t) / rg.t0;    // 0 → 1
    const rMax = (rg.boss ? 4.4 : 1.5 + Math.min(1.5, rg.n * 0.09)) + (rg.echo ? 0.5 : 0);
    const r = 0.4 + (rMax - 0.4) * (1 - (1 - u) * (1 - u));   // 速く広がって減速
    f.q.identity();
    // 029b: stain 段 (金 0.015・ふち 0.0125・おくれの波 0.01。上の順は従来どおり)。
    f.pos.set(rg.x, LAYERS.stain.y + 0.005, rg.z);
    f.scl.set(r, 1, r);
    f.m.compose(f.pos, f.q, f.scl);
    f.ringGold.setMatrixAt(nrg, f.m);
    colA.setHex(0xffc21a).lerp(colB.setHex(0xffe98a), Math.min(1, u * u * 1.4))
      .multiplyScalar(1 - u * u);
    f.ringGold.setColorAt(nrg, colA);
    f.pos.y = LAYERS.stain.y + 0.0025;
    f.scl.set(r * 1.16, 1, r * 1.16);
    f.m.compose(f.pos, f.q, f.scl);
    f.ringRim.setMatrixAt(nrm, f.m);
    colA.setHex(0xffffff).lerp(colB.setHex(0xffe98a), Math.min(1, u * 1.8))
      .multiplyScalar(1 - u * u);
    f.ringRim.setColorAt(nrm, colA);
    nrm++;
    nrg++;
    // echo の 2 枚目の衝撃波 (0.1 秒おくれて主より远くへ。白 → うすい黄。最後の 25% でしぼむ)。
    if (rg.echo && nrm < MAX_RINGS) {
      const ue = (u * rg.t0 - 0.1) / (rg.t0 - 0.1);
      if (ue > 0) {
        const re = (0.4 + (rMax * 1.6 - 0.4) * (1 - (1 - ue) * (1 - ue)));
        const fade = ue > 0.75 ? (1 - ue) / 0.25 : 1;
        f.pos.set(rg.x, LAYERS.stain.y, rg.z);
        f.scl.set(re * fade, 1, re * fade);
        f.m.compose(f.pos, f.q, f.scl);
        f.ringRim.setMatrixAt(nrm, f.m);
        colA.setHex(0xffffff).lerp(colB.setHex(0xffe98a), Math.min(1, ue * 1.8))
          .multiplyScalar(1 - ue * ue);
        f.ringRim.setColorAt(nrm, colA);
        nrm++;
      }
    }
  }
  f.ringGold.count = nrg;
  f.ringRim.count = nrm;
  f.ringGold.instanceMatrix.needsUpdate = true;
  f.ringRim.instanceMatrix.needsUpdate = true;
  if (f.ringGold.instanceColor) f.ringGold.instanceColor.needsUpdate = true;
  if (f.ringRim.instanceColor) f.ringRim.instanceColor.needsUpdate = true;

  // --- 当たった瞬間の「カチャ」の星 (e.hitT 0.08 秒から決める。乱数は読まない) ---
  // 043a: 大きさは 半径 0.9 の敵の時と同じ大きさまで (大きい敵でも大きくしない)。
  //   大物は 主人公に近い側の体の表面 (中心から主人公の方へ r × 0.8・高さ 0.9) に
  //   出し、1 体につき 1 秒 5 回まで。ふちの色は 大物 0x6a5a73・他 0x23272d。
  const es = sim.enemies || [];
  const pl = sim.player || null;
  const now = sim.time || 0;
  if (now < bossHitNow) bossHitAt.clear();   // 043a: 新しい sim (時計が戻る) では 目印を空に
  bossHitNow = now;
  let nh = 0;
  for (let i = 0; i < es.length && nh < MAX_HITS; i++) {
    const e = es[i];
    if (e.hitT == null || e.hitT <= 0) continue;
    const K = KINDS[e.kind];
    const u = 1 - Math.max(0, e.hitT) / 0.08;    // 0 → 1
    const s = Math.min(e.r, 0.9) * (1.6 + 1.2 * u);
    f.eul.set(0, e.id * 1.7 + u * 0.9, 0);
    f.q.setFromEuler(f.eul);
    if (K && K.boss) {
      // 043a: 1 体につき 1 秒 5 回まで (0.2 秒の目印)。
      const last = bossHitAt.get(e.id);
      if (last != null && now - last < 0.2 - 1e-6) continue;
      bossHitAt.set(e.id, now);
      // 主人公に近い側の体の表面 (体の中心から主人公の方へ r × 0.8・高さ 0.9)。
      dir.set(pl ? pl.x - e.x : 0, 0, pl ? pl.z - e.z : 1);
      const dl = dir.length();
      if (dl > 1e-4) dir.multiplyScalar(1 / dl); else dir.set(0, 0, 1);
      f.pos.set(e.x + dir.x * e.r * 0.8, 0.9, e.z + dir.z * e.r * 0.8);
      f.scl.set(s, 1, s);
      f.m.compose(f.pos, f.q, f.scl);
      f.hitStar.setMatrixAt(nh, f.m);
      const rs = s * 1.35;
      f.pos.y -= 0.015;
      f.scl.set(rs, 1, rs);
      f.m.compose(f.pos, f.q, f.scl);
      f.hitStarRim.setMatrixAt(nh, f.m);
      f.hitStarRim.setColorAt(nh, C_BOSS_RIM);
      nh++;
      continue;
    }
    f.pos.set(e.x, e.r * 1.1, e.z);
    f.scl.set(s, 1, s);
    f.m.compose(f.pos, f.q, f.scl);
    f.hitStar.setMatrixAt(nh, f.m);
    const rs = s * 1.35;
    f.pos.y -= 0.015;
    f.scl.set(rs, 1, rs);
    f.m.compose(f.pos, f.q, f.scl);
    f.hitStarRim.setMatrixAt(nh, f.m);
    f.hitStarRim.setColorAt(nh, C_RIM);
    nh++;
  }
  f.hitStar.count = f.hitStarRim.count = nh;
  f.hitStar.instanceMatrix.needsUpdate = true;
  f.hitStarRim.instanceMatrix.needsUpdate = true;
  if (f.hitStarRim.instanceColor) f.hitStarRim.instanceColor.needsUpdate = true;
}