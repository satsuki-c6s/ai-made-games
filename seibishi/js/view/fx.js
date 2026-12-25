// 倒した時の手ごたえの絵 (ART): 歯車・ばね・板の部品が飛び散って 0.5 秒で消える・小さな火花。
// 部品は暗い鋼とさび色 (明るい床の上でもよく見える濃さ)。火花は金色に濃い茶のふち。
// A01 2 周目: 部品は出た時少し膨らんで戻る・火花は飛んだ方向にすそのように伸びる・
// まとめて倒した時の衝撃の輪 (金色の芯に濃い茶のふち。広がるにしたがって濃い茶に減る)。
// A01 4 周目: 8 体以上のまとめ倒し (と大物) は echo の 2 枚目の衝撃波 (濃い茶。広がる
// 前後に最後 しぼむ)・主の輪は少し大きい・火花の芯はまとめ倒すほど白熱してすそのも長い。
// A01 5 周目: 部品を少し大きくして「少し大きい BackSide の濃いふち」を重ねる
//   (明るい床 160〜190の上でも 歯車・ばね・板 の形が一眼で読める。ART「差の数」)。
//   出たばかりの 0.08 秒は 基本色→白金花火 (instanceColor。材料は白なので掛け算で)
//   ・火花の芯とふちを少し大きく (上から見た時 火花が粒ではなく筋として読める)。
// A01 6 周目: 当たった瞬間 (e.hitT 0.08 秒) に 白い「カチャ」の星と 濃いふちの星を
//   体の真ん中に重ねる (白光りとはみ の前に 一眼で読める。大物は自分の白光り持有為 除く)。
// 毎コマ新しい物を作らない。InstancedMesh を事前確保して使い回す。
import * as THREE from 'three';
import { mergeGeoms } from './geom.js';

const MAX_PARTS = 400;   // RULES 12: 部品 400 個が同時に出て 60 fps
const MAX_SPARKS = 300;
// A01 6 周目: 当たっている間の星の上限 (0.08 秒の物。大群でも同一刻みで数十体まで)。
const MAX_HITS = 64;
// sim の killRings は 12 まで。echo (2 枚目の衝撃波) で 1 輪 2 インスタンスになる為 24。
// draw call は増えない (同じ InstancedMesh の中)。
const MAX_RINGS = 24;

// A01 5 周目: 部品の大きさ (1.22 倍) と 濃いふちのshell (1.32 倍)。ふちは BackSide の
// 濃い面 (主人公やスパナと同じ方式)。床 (160〜190) との差は 100 以上 (ART「差の数」)。
const PART_SZ = 1.22;
const RIM_MUL = 1.32;
const C_STEEL = new THREE.Color(0x3b434e);   // 暗い鋼 (従来どおりの部品色)
const C_RUST = new THREE.Color(0x8a3f2a);    // さび赤
const C_GLOW = new THREE.Color(0xfff6d8);    // 出たばかりの花火 (火花の芯と同じ言葉)

// 使い回しの一時変数 (毎コマ新品を作らない)。
const dir = new THREE.Vector3();
const ZAX = new THREE.Vector3(0, 0, 1);
const colA = new THREE.Color();
const colB = new THREE.Color();

export function buildFx(scene) {
  // 部品: 材料は白 + instanceColor で基本色 (A01 5 周目: 出た時だけ白金花火にする為)。
  // 歯車: 六角の薄い円盤。ばね: 輪。板: 薄い四角。
  const partMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const rimMat = new THREE.MeshBasicMaterial({ color: 0x23272d, side: THREE.BackSide });
  const gearGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.07, 6);
  const springGeo = new THREE.TorusGeometry(0.12, 0.05, 6, 12);
  const plateGeo = new THREE.BoxGeometry(0.24, 0.05, 0.17);
  const gear = new THREE.InstancedMesh(gearGeo, partMat, MAX_PARTS);
  const spring = new THREE.InstancedMesh(springGeo, partMat, MAX_PARTS);
  const plate = new THREE.InstancedMesh(plateGeo, partMat, MAX_PARTS);
  // 濃いふち (A01 5 周目): 部品と同じ geometry を少し大きい BackSide の濃い面で重ねる。
  const gearRim = new THREE.InstancedMesh(gearGeo, rimMat, MAX_PARTS);
  const springRim = new THREE.InstancedMesh(springGeo, rimMat, MAX_PARTS);
  const plateRim = new THREE.InstancedMesh(plateGeo, rimMat, MAX_PARTS);
  // 火花: 金色の芯に濃い茶のふち (明るい床の上で溶けないように)。A01 5 周目: 少し大きく。
  const sparkRim = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.135, 0.135, 0.135),
    new THREE.MeshBasicMaterial({ color: 0x4a2f08 }), MAX_SPARKS);
  // 芯は材料を白にして instanceColor で金色 (まとめ倒すほど白熱。A01 4 周目)。
  const sparkCore = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.085, 0.085, 0.085),
    new THREE.MeshBasicMaterial({ color: 0xffffff }), MAX_SPARKS);
  // 衝撃の輪 (まとめて倒した時): 金色の芯 + 少し大きい濃い茶のふち。床に伏せる。
  const ringGeo = new THREE.RingGeometry(0.8, 1, 32);
  ringGeo.rotateX(-Math.PI / 2);
  const ringGold = new THREE.InstancedMesh(
    ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }), MAX_RINGS);
  const ringRim = new THREE.InstancedMesh(
    ringGeo, new THREE.MeshBasicMaterial({ color: 0x4a2f08 }), MAX_RINGS);
  for (const im of [gear, spring, plate, gearRim, springRim, plateRim,
    sparkRim, sparkCore, ringGold, ringRim]) {
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.count = 0;
    im.frustumCulled = false;
    scene.add(im);
  }
  // 部品の instanceColor を先に作る (基本色。sync で花火時にだけ寄せる)。
  for (let i = 0; i < MAX_PARTS; i++) {
    gear.setColorAt(i, C_STEEL);
    spring.setColorAt(i, C_RUST);
    plate.setColorAt(i, C_STEEL);
  }
  // ringGold はinstanceColor で金色→濃い茶に変化させる (先に作り置いておく)。
  for (let i = 0; i < MAX_RINGS; i++) ringGold.setColorAt(i, colA.setHex(0xffc21a));
  // sparkCore の instanceColor も先に作る (金色。sync で白熱側に寄せる)。
  for (let i = 0; i < MAX_SPARKS; i++) sparkCore.setColorAt(i, colA.setHex(0xffc21a));
  // A01 6 周目: 当たった瞬間の「カチャ」の星 (床に伏せた 4 本の角。上から必ず見える)。
  // 芯は白・ふちは濃い面 (部品と同じ 0x23272d)。明るい床 (160〜190) との差 60 以上。
  const starGeo = mergeGeoms([
    { g: new THREE.BoxGeometry(1, 0.03, 0.2) },
    { g: new THREE.BoxGeometry(0.2, 0.03, 1) },
  ]);
  const hitStar = new THREE.InstancedMesh(
    starGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }), MAX_HITS);
  const hitStarRim = new THREE.InstancedMesh(
    starGeo, new THREE.MeshBasicMaterial({ color: 0x23272d }), MAX_HITS);
  for (const im of [hitStar, hitStarRim]) {
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.count = 0;
    im.frustumCulled = false;
    scene.add(im);
  }
  return {
    gear, spring, plate, gearRim, springRim, plateRim, sparkRim, sparkCore, ringGold, ringRim,
    hitStar, hitStarRim,
    // 使い回しの作業用 (毎コマ新品を作らない)
    m: new THREE.Matrix4(), q: new THREE.Quaternion(),
    eul: new THREE.Euler(), pos: new THREE.Vector3(), scl: new THREE.Vector3(),
  };
}

export function syncFx(f, sim) {
  // --- 部品 (0.5 秒で飛び散って消える。出た時少し膨らむ・最後の 0.12 秒でしぼむ) ---
  const parts = sim.parts || [];
  let ng = 0, ns = 0, np = 0;
  // A14 4 周目: for...of は毎コマ新品のイテレータを作る (部品 400・火花 300)。
  // 索引ループにする (順も同じ)。
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    // 大物の部品 (p.big) は 3 倍の大きい部品 (RULES 10「大きな部品 20 個」)。
    // A11 3 周目: 2.6 → 3 倍へ。出たばかりの 0.1 秒は 1.55 倍から元に戻る (倒した時のはずみ)。
    // A01 5 周目: 全体を PART_SZ 倍 (上から読める大きさ)。
    const pop = 1 + 0.55 * Math.min(1, Math.max(0, (p.t - 0.4) / 0.1));
    const shrink = Math.min(1, Math.max(0, p.t) / 0.12) * pop * (p.big ? 3.0 : 1) * PART_SZ;
    // 出たばかりの 0.08 秒の花火 (A01 5 周目): 基本色→白金。ふちは濃いままなので
    // 明るい床の上でも 溶けない (ART「差の数」)。
    const g = Math.min(1, Math.max(0, (p.t - 0.42) / 0.08));
    f.eul.set(p.rot, p.rot * 1.3, p.rot * 0.6);
    f.q.setFromEuler(f.eul);
    f.pos.set(p.x, p.y, p.z);
    f.scl.set(shrink, shrink, shrink);
    f.m.compose(f.pos, f.q, f.scl);
    let im, rim, base, idx;
    if (p.k === 0) { im = f.gear; rim = f.gearRim; base = C_STEEL; idx = ng; }
    else if (p.k === 1) { im = f.spring; rim = f.springRim; base = C_RUST; idx = ns; }
    else { im = f.plate; rim = f.plateRim; base = C_STEEL; idx = np; }
    if (idx < MAX_PARTS) {
      im.setMatrixAt(idx, f.m);
      // 濃いふち: 同じ向き・同じ位置で RIM_MUL 倍 (BackSide なので 部品のはみ出部分だけが見える)。
      const rs = shrink * RIM_MUL;
      f.scl.set(rs, rs, rs);
      f.m.compose(f.pos, f.q, f.scl);
      rim.setMatrixAt(idx, f.m);
      // 色: 花火の所だけ 白金へ。それ以外は基本色へ戻す (instanceColor は残る為)。
      if (g > 0) { colA.copy(base).lerp(C_GLOW, g * 0.8); im.setColorAt(idx, colA); }
      else im.setColorAt(idx, base);
      if (p.k === 0) ng++; else if (p.k === 1) ns++; else np++;
    }
  }
  f.gear.count = ng; f.spring.count = ns; f.plate.count = np;
  f.gearRim.count = ng; f.springRim.count = ns; f.plateRim.count = np;
  f.gear.instanceMatrix.needsUpdate = true;
  f.spring.instanceMatrix.needsUpdate = true;
  f.plate.instanceMatrix.needsUpdate = true;
  f.gearRim.instanceMatrix.needsUpdate = true;
  f.springRim.instanceMatrix.needsUpdate = true;
  f.plateRim.instanceMatrix.needsUpdate = true;
  if (f.gear.instanceColor) f.gear.instanceColor.needsUpdate = true;
  if (f.spring.instanceColor) f.spring.instanceColor.needsUpdate = true;
  if (f.plate.instanceColor) f.plate.instanceColor.needsUpdate = true;

  // --- 小さな火花 (飛んだ方向にすそのように伸びる。ふち -> 芯はカメラ側に少しずらす) ---
  const sparks = sim.sparks || [];
  let n = 0;
  for (let i = 0; i < sparks.length; i++) {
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
    // A01 4 周目: まとめ倒しの火花 (s が大きい) ほどすそのも長い (s=1 は従来どおり)。
    const len = 1 + Math.min(1.8, spd * 0.28) * (0.7 + 0.3 * (s.s || 1));
    f.pos.set(s.x, s.y, s.z);
    f.scl.set(shrink, shrink, shrink * len);
    f.m.compose(f.pos, f.q, f.scl);
    f.sparkRim.setMatrixAt(n, f.m);
    f.pos.y += 0.035; f.pos.z += 0.02;          // 芯をふちから少しはみ出させる
    f.m.compose(f.pos, f.q, f.scl);
    f.sparkCore.setMatrixAt(n, f.m);
    // A01 4 周目: まとめ倒すほど芯が白熱する (ふちは濃い茶のまま。床との差は保つ)。
    const heat = Math.min(1, Math.max(0, ((s.s || 1) - 1) / 0.9));
    colA.setHex(0xffc21a).lerp(colB.setHex(0xfff6d8), heat * 0.8);
    f.sparkCore.setColorAt(n, colA);
    n++;
  }
  f.sparkRim.count = f.sparkCore.count = n;
  f.sparkRim.instanceMatrix.needsUpdate = true;
  f.sparkCore.instanceMatrix.needsUpdate = true;
  if (f.sparkCore.instanceColor) f.sparkCore.instanceColor.needsUpdate = true;

  // --- 衝撃の輪 (まとめて倒した時。広がるにしたがって金色が濃い茶に減って消える) ---
  const rings = sim.killRings || [];
  // (部品側の ng/ns/np と被せない為、輪は nrg/nrm。F32 の TDZ と同じ種の事故)
  let nrg = 0, nrm = 0;
  for (let i = 0; i < rings.length; i++) {
    const rg = rings[i];
    if (nrg >= MAX_RINGS / 2) break;
    const u = 1 - Math.max(0, rg.t) / rg.t0;    // 0 → 1
    // A01 4 周目: echo の輪 (8 体以上・大物) は主の輪より少し大きい。
    const rMax = (rg.boss ? 4.4 : 1.5 + Math.min(1.5, rg.n * 0.09)) + (rg.echo ? 0.5 : 0);
    const r = 0.4 + (rMax - 0.4) * (1 - (1 - u) * (1 - u));   // 速く広がって減速
    f.q.identity();
    f.pos.set(rg.x, 0.04, rg.z);
    f.scl.set(r, 1, r);
    f.m.compose(f.pos, f.q, f.scl);
    f.ringGold.setMatrixAt(nrg, f.m);
    colA.setHex(0xffc21a).lerp(colB.setHex(0x4a2f08), Math.min(1, u * u * 1.4));
    f.ringGold.setColorAt(nrg, colA);
    f.pos.y = 0.03;
    f.scl.set(r * 1.16, 1, r * 1.16);
    f.m.compose(f.pos, f.q, f.scl);
    f.ringRim.setMatrixAt(nrm++, f.m);
    nrg++;
    // A01 4 周目: echo の 2 枚目の衝撃波 (0.1 秒おくれて主より远くへ。濃い茶。
    // 最後の 25% でしぼんで消える。per-instance の opacity は無い為の見せ方)。
    if (rg.echo && nrm < MAX_RINGS) {
      const ue = (u * rg.t0 - 0.1) / (rg.t0 - 0.1);
      if (ue > 0) {
        const re = (0.4 + (rMax * 1.6 - 0.4) * (1 - (1 - ue) * (1 - ue)));
        const fade = ue > 0.75 ? (1 - ue) / 0.25 : 1;
        f.pos.set(rg.x, 0.02, rg.z);
        f.scl.set(re * fade, 1, re * fade);
        f.m.compose(f.pos, f.q, f.scl);
        f.ringRim.setMatrixAt(nrm++, f.m);
      }
    }
  }
  f.ringGold.count = nrg;
  f.ringRim.count = nrm;
  f.ringGold.instanceMatrix.needsUpdate = true;
  f.ringRim.instanceMatrix.needsUpdate = true;
  if (f.ringGold.instanceColor) f.ringGold.instanceColor.needsUpdate = true;

  // --- 当たった瞬間の「カチャ」の星 (A01 6 周目。e.hitT 0.08 秒から決める。乱数は読まない) ---
  // 体が白くなる 0.08 秒の前に、体の真ん中に 白い星と 濃いふちの星 が一瞬出る。
  // 上から見た時 白光りとはみ と一緒に「当たった」が一眼で読める。
  const es = sim.enemies || [];
  let nh = 0;
  for (let i = 0; i < es.length && nh < MAX_HITS; i++) {
    const e = es[i];
    if (e.hitT == null || e.hitT <= 0) continue;
    if (e.kind === 'mid' || e.kind === 'last') continue;   // 大物は自分の白光り持有 (bosses.js)
    const u = 1 - Math.max(0, e.hitT) / 0.08;    // 0 (当たった瞬間) → 1 (消える直前)
    // 当たるほど大きく・消える前に少し回る (角度は e.id から。毎コマ同じ絵)。
    const s = e.r * (1.6 + 1.2 * u);
    f.eul.set(0, e.id * 1.7 + u * 0.9, 0);
    f.q.setFromEuler(f.eul);
    f.pos.set(e.x, e.r * 1.1, e.z);
    f.scl.set(s, 1, s);
    f.m.compose(f.pos, f.q, f.scl);
    f.hitStar.setMatrixAt(nh, f.m);
    // 濃いふち: 同じ星を少し大きい面でもう一枚 (床との差を保つ。BackSide ではない為
    // ふちも床に伏せ、芯より少しだけ下に置く)。
    const rs = s * 1.35;
    f.pos.y -= 0.015;
    f.scl.set(rs, 1, rs);
    f.m.compose(f.pos, f.q, f.scl);
    f.hitStarRim.setMatrixAt(nh, f.m);
    nh++;
  }
  f.hitStar.count = f.hitStarRim.count = nh;
  f.hitStar.instanceMatrix.needsUpdate = true;
  f.hitStarRim.instanceMatrix.needsUpdate = true;
}