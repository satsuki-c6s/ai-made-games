// 発電所の屋上 (069): 送風口の絵だけ (計算は js/sim/stages/okujo.js。ほかの場所は変えない)。
// 送風口 9 つ: 濃い灰青 #55657a の丸い穴 (ふちの内に濃い輪 #46566c でへこんだ見せ) +
//   丸い羽根 5 枚 (白とうす水色。角度の方へずらす) + まん中の橙 #ff8a1f +
//   まるい格子 #9fb4c6 (細い輪 3 本 + 放射の棒 8 本) +
//   黄 #ffd02e と濃い #4a4458 のしまの輪 (はば 0.5。12 本ずつくっきり)。
//   idle: 羽根がゆっくり (1 秒に 0.3 回)。
//   warn (1.2 秒): 羽根が 1 秒に 4 回へ。円の中に js/view/marks.js の circle と
//     同じ形の赤い印 (主人公にも当たる)。格子のすき間から白い細い風のすじちょろちょろ。
//   blow (1.6 秒): 白と水色 #bfeaff の風の柱 (高さ 9・半径 3.4 → 上で 4.2)。
//     リボンの帯 6 本がらせんに上がる (濃さ 50%・上へ行くほどうすい・後ろも見える)。
//     木の葉・紙・小さなねじ 14 個がくるくる上がる。まわりの床へ白い輪が広がる。
// 空へ飛ぶロボ (S.lifts) は fanslift.js、主人公のはね (S.hop) は js/view/fanhop.js。
// 毎コマ新しい物を作らない。
import * as THREE from 'three';
import { piece, join, toon } from '../kit.js';
import { buildLifts, syncLifts } from './fanslift.js';

const FAN_R = 3.6;          // 送風口の半径 (sim と同じ)
const WARN_T = 1.2;         // warn の秒 (sim と同じ)
const BLOW_T = 1.6;         // blow の秒 (sim と同じ)
const MAX = 9;              // 送風口の上限 (sim の S.fans と同じ)
const TAU = Math.PI * 2;

const C_HOLE = 0x55657a;    // 丸い穴 (濃い灰青)
const C_RIM = 0x46566c;     // 穴のふちの濃い輪 (へこんだ見せ)
const C_GRID = 0x9fb4c6;    // まるい格子
const C_HUB = 0xff8a1f;     // まん中の丸 (橙)
const C_YELLOW = 0xffd02e;  // しまの輪 (黄)
const C_DARK = 0x4a4458;    // しまの輪 (濃い)
const C_BLUE = 0xbfeaff;    // 風の水色
const C_LEAF = 0x7ec856;    // 木の葉
const C_SCREW = 0x9aa7b5;   // 小さなねじ

// 使い回しの一時変数 (毎コマ新品を作らない)。
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const _cb = new THREE.Color(0xffffff);
const _ct = new THREE.Color(C_BLUE);

// --- 形 (build のときだけ作る) ---

// 羽根 5 枚 + まん中の丸 (1 つの geometry)。扇風機のような丸くて大きい羽根。
// 1 枚ごとに角度の方へ 1.85 ずらす (まん中からずれて回らない)。先は半径 3.17 < 穴 3.6。
function bladeGeo() {
  const parts = [];
  for (let i = 0; i < 5; i++) {
    const a = (i * TAU) / 5;
    parts.push(piece(new THREE.CylinderGeometry(1, 1, 0.07, 22), i % 2 ? 0xffffff : 0xe3f4fc,
      { at: [Math.cos(a) * 1.85, 0, -Math.sin(a) * 1.85], rot: [0, a, 0.10], scale: [1.32, 1, 0.66] }));
  }
  // まん中の丸: 半径 0.62・橙・厚さ 0.20 (羽根より上)。
  parts.push(piece(new THREE.CylinderGeometry(0.62, 0.62, 0.20, 24), C_HUB, { at: [0, 0.10, 0] }));
  return join(parts);
}

// まるい格子 (#9fb4c6): 細い輪 3 本 (半径 1.2・2.2・3.2・はば 0.07) + 放射の棒 8 本 (はば 0.08)。
function gridGeo() {
  const parts = [];
  for (const r of [1.2, 2.2, 3.2]) {
    parts.push(piece(new THREE.RingGeometry(r - 0.035, r + 0.035, 48, 1).rotateX(-Math.PI / 2), C_GRID));
  }
  for (let k = 0; k < 8; k++) {
    const a = (k * TAU) / 8;
    parts.push(piece(new THREE.BoxGeometry(3.5, 0.05, 0.08), C_GRID,
      { at: [Math.cos(a) * 1.75, 0, -Math.sin(a) * 1.75], rot: [0, a, 0] }));
  }
  return join(parts);
}

// しまの輪 (はば 0.5): 黄と濃い が 12 本ずつ。toNonIndexed で 1 つのしま (3 つの四角 =
// 頂点 18 個) ごとに同じ色を入れて、頂点色の混ざり (ぼやけ) をなくす。
function ringGeo() {
  const g = new THREE.RingGeometry(FAN_R, FAN_R + 0.5, 72, 1).toNonIndexed();
  g.rotateX(-Math.PI / 2);
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  const cy = new THREE.Color(C_YELLOW);
  const cd = new THREE.Color(C_DARK);
  for (let i = 0; i < n; i++) {
    const stripe = Math.floor(i / 18);   // 1 つのしま = 18 頂点
    const c = stripe % 2 === 0 ? cy : cd;
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

// warn の赤い印 (js/view/marks.js の circle と同じ形):
//   ふち = 白いふち → 濃い赤の細い線 → 赤 35% の中。中身 = 濃い赤 60% (u 掛けで広がる)。
function warnTex(fill) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  if (!fill) {
    g.fillStyle = '#c81e1e';
    g.beginPath(); g.arc(64, 64, 57, 0, Math.PI * 2); g.fill();
    g.clearRect(0, 0, 128, 128);
    g.save();
    g.beginPath(); g.arc(64, 64, 55, 0, Math.PI * 2); g.clip();
    g.clearRect(0, 0, 128, 128);
    g.fillStyle = 'rgba(255, 59, 48, 0.35)';
    g.beginPath(); g.arc(64, 64, 55, 0, Math.PI * 2); g.fill();
    g.restore();
  } else {
    g.fillStyle = 'rgba(200, 30, 30, 0.6)';
    g.beginPath(); g.arc(64, 64, 55, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 風の柱: 半径 3.4 → 上で 4.2・高さ 9 の筒。白 → 水色、上へ行くほどうすい (頂点色に alpha)。
function columnGeo() {
  const g = new THREE.CylinderGeometry(4.2, 3.4, 9, 20, 8, true);
  g.translate(0, 4.5, 0);
  const pos = g.attributes.position;
  const n = pos.count;
  const col = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const t = pos.getY(i) / 9;
    _c.copy(_cb).lerp(_ct, t);
    col[i * 4] = _c.r; col[i * 4 + 1] = _c.g; col[i * 4 + 2] = _c.b;
    col[i * 4 + 3] = 0.5 - 0.38 * t;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  return g;
}

// リボンの帯 6 本: らせんに上がる (濃さ 50% → 上へ行くほどうすい・上へ thinner)。
function ribbonGeo() {
  const STEPS = 22;
  const pos = [], col = [], idx = [];
  for (let k = 0; k < 6; k++) {
    const ph = (k * TAU) / 6;
    const base = pos.length / 3;
    for (let s = 0; s <= STEPS; s++) {
      const t = s / STEPS;
      const ang = ph + t * TAU * 1.8;
      const rad = 3.1 + t * 1.0 + 0.25 * Math.sin(t * 7 + ph);
      const y = t * 9;
      const w = 0.55 * (1 - t) + 0.1;
      const cx = rad * Math.cos(ang), cz = rad * Math.sin(ang);
      pos.push(cx, y - w / 2, cz, cx, y + w / 2, cz);
      _c.copy(_cb).lerp(_ct, t);
      const a = 0.5 * (1 - t) + 0.04;
      for (let v = 0; v < 2; v++) col.push(_c.r, _c.g, _c.b, a);
      if (s < STEPS) {
        const i0 = base + s * 2;
        idx.push(i0, i0 + 1, i0 + 2, i0 + 1, i0 + 3, i0 + 2);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// 床の白い輪 (リング 1 枚。大きさは instance で変える)。
function floorRingGeo() {
  const g = new THREE.RingGeometry(0.88, 1.0, 32, 1);
  g.rotateX(-Math.PI / 2);
  return g;
}

function mkIM(group, geo, mat, max) {
  const im = new THREE.InstancedMesh(geo, mat, max);
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  im.count = 0;
  im.frustumCulled = false;
  im.visible = false;
  group.add(im);
  return im;
}

export function buildFans(group) {
  const F = {
    group,
    holeIM: mkIM(group, new THREE.CircleGeometry(FAN_R, 36).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: C_HOLE }), MAX),
    rimIM: mkIM(group, new THREE.RingGeometry(3.0, FAN_R, 36, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: C_RIM }), MAX),
    bladeIM: mkIM(group, bladeGeo(), toon(), MAX),
    gridIM: mkIM(group, gridGeo(), toon(), MAX),
    ringIM: mkIM(group, ringGeo(), toon(), MAX),
    warnIM: mkIM(group, new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: warnTex(false), transparent: true, depthWrite: false }), MAX),
    warnFillIM: mkIM(group, new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: warnTex(true), transparent: true, depthWrite: false }), MAX),
    streakIM: mkIM(group, new THREE.BoxGeometry(0.06, 1, 0.06).translate(0, 0.5, 0),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false }), MAX * 4),
    colIM: mkIM(group, columnGeo(),
      new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }), MAX),
    ribIM: mkIM(group, ribbonGeo(),
      new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }), MAX),
    debIM: mkIM(group, new THREE.BoxGeometry(0.22, 0.04, 0.16),
      new THREE.MeshBasicMaterial({ color: 0xffffff }), MAX * 14),
    fringIM: mkIM(group, floorRingGeo(),
      new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), MAX * 2),
    lifts: buildLifts(group),
    spin: new Float32Array(MAX),     // 羽根の回り (revolution)
    colYaw: new Float32Array(MAX),   // 風の柱の回り
    ribYaw: new Float32Array(MAX),   // リボンの回り
    lastNow: -1,
  };
  // 赤い印と床の輪は床の段にのせる (js/view/layers.js)。
  F.warnIM.renderOrder = F.warnFillIM.renderOrder = 4;
  F.fringIM.renderOrder = 6;
  // かけら 14 個の色 (木の葉・紙・小さなねじ) は build のときだけdecide する。
  for (let i = 0; i < MAX; i++) {
    for (let k = 0; k < 14; k++) {
      const m = k % 3;
      _c.set(m === 0 ? C_LEAF : m === 1 ? 0xffffff : C_SCREW);
      F.debIM.setColorAt(i * 14 + k, _c);
    }
  }
  if (F.debIM.instanceColor != null) F.debIM.instanceColor.needsUpdate = true;
  return F;
}

// 1 体を床に置く (static 物用)。
function putFlat(im, i, x, y, z, s) {
  _e.set(0, 0, 0); _q.setFromEuler(_e);
  _p.set(x, y, z); _s.set(s, 1, s);
  _m.compose(_p, _q, _s);
  im.setMatrixAt(i, _m);
}

export function syncFans(F, sim, now) {
  if (F.lastNow < 0) F.lastNow = now;
  let dt = now - F.lastNow;
  F.lastNow = now;
  if (dt < 0) dt = 0; else if (dt > 0.1) dt = 0.1;

  const fans = sim.fans;
  if (fans == null || fans.length === 0) {
    F.holeIM.visible = F.rimIM.visible = F.bladeIM.visible = F.gridIM.visible = F.ringIM.visible = false;
    F.warnIM.visible = F.warnFillIM.visible = F.streakIM.visible = false;
    F.colIM.visible = F.ribIM.visible = F.debIM.visible = F.fringIM.visible = false;
    syncLifts(F.lifts, sim, now);
    return;
  }

  let nWarn = 0, nWarnF = 0, nStreak = 0;
  let nCol = 0, nRib = 0, nDeb = 0, nRing = 0;
  const nf = Math.min(MAX, fans.length);
  for (let i = 0; i < nf; i++) {
    const f = fans[i];
    // 羽根の回り: idle 0.3 回/秒 → warn は 1.2 秒で 4 回/秒へ → blow は 4 回/秒。
    let spd = 0.3;
    if (f.st === 'warn') spd = 0.3 + 3.7 * Math.min(1, Math.max(0, f.t) / WARN_T);
    else if (f.st === 'blow') spd = 4;
    F.spin[i] += spd * dt;

    // 穴・格子・しまの輪 (動かない。羽根だけ回る)。は同じ fan の番地を使う。
    putFlat(F.holeIM, i, f.x, 0.012, f.z, 1);
    putFlat(F.rimIM, i, f.x, 0.016, f.z, 1);   // 穴のふちの濃い輪 (へこんだ見せ)
    putFlat(F.gridIM, i, f.x, 0.17, f.z, 1);   // 羽根 (0.05) より 0.12 上
    putFlat(F.ringIM, i, f.x, 0.02, f.z, 1);
    _e.set(0, F.spin[i] * TAU, 0); _q.setFromEuler(_e);
    _p.set(f.x, 0.05, f.z); _s.set(1, 1, 1);
    _m.compose(_p, _q, _s);
    F.bladeIM.setMatrixAt(i, _m);

    if (f.st === 'warn') {
      // 赤い印 (marks.js の circle と同じ形。うすい円は u 掛けで広がる)。
      const u = Math.min(1, Math.max(0, f.t / WARN_T));
      const d = 2 * FAN_R;
      putFlat(F.warnIM, nWarn, f.x, 0.045, f.z, d); nWarn++;
      const df = d * u;
      if (df > 0.07) { putFlat(F.warnFillIM, nWarnF, f.x, 0.05, f.z, df); nWarnF++; }
      // 格子のすき間からちょろちょろ出る白い風のすじ (4 本)。
      for (let k = 0; k < 4; k++) {
        const g = Math.sin(now * 4.5 + i * 1.9 + k * 2.6);
        if (g <= 0.1) continue;
        const a = (k * Math.PI) / 2 + i * 0.7;
        const rad = 1.0 + (k % 2) * 1.4;
        _e.set(0, a, 0); _q.setFromEuler(_e);
        _p.set(f.x + rad * Math.cos(a), 0.12, f.z + rad * Math.sin(a));
        const len = 0.35 + 0.55 * g;
        _s.set(1, len, 1);
        _m.compose(_p, _q, _s);
        F.streakIM.setMatrixAt(nStreak, _m); nStreak++;
      }
    }

    if (f.st === 'blow') {
      const u = Math.min(1, Math.max(0, f.t / BLOW_T));
      // 風の柱とリボン: 始め 0.25 秒で pop、終わりの 0.24 秒でしぼむ。
      const s = Math.min(1, f.t / 0.25) * (u > 0.85 ? (1 - u) / 0.15 : 1);
      if (s > 0.01) {
        F.colYaw[i] += dt * 2.2;
        _e.set(0, F.colYaw[i], 0); _q.setFromEuler(_e);
        _p.set(f.x, 0.05, f.z); _s.set(s, s, s);
        _m.compose(_p, _q, _s);
        F.colIM.setMatrixAt(nCol, _m); nCol++;
        F.ribYaw[i] -= dt * 1.6;
        _e.set(0, F.ribYaw[i], 0); _q.setFromEuler(_e);
        _m.compose(_p, _q, _s);
        F.ribIM.setMatrixAt(nRib, _m); nRib++;
      }
      // 木の葉・紙・小さなねじ 14 個 (くるくる上がる)。
      for (let k = 0; k < 14; k++) {
        const ph = i * 14 + k;
        const p = (u * 1.15 + ph * 0.618) % 1;
        const y = 0.2 + p * 9.2;
        const ang = ph * 2.4 + p * 7;
        const rad = 0.8 + p * 2.8 + 0.3 * Math.sin(ph * 3.1 + p * 9);
        const sc = 0.8 + 0.5 * Math.sin(ph * 1.7);
        _e.set(p * 9, ang + p * 25, p * 6); _q.setFromEuler(_e);
        _p.set(f.x + rad * Math.cos(ang), y, f.z + rad * Math.sin(ang));
        _s.set(sc, sc, sc);
        _m.compose(_p, _q, _s);
        F.debIM.setMatrixAt(nDeb, _m); nDeb++;
      }
      // まわりの床へ広がる白い輪 2 つ。
      for (let k = 0; k < 2; k++) {
        const ru = (u * 1.3 + k * 0.5) % 1;
        const sc = FAN_R * 0.9 + ru * 4.5;
        putFlat(F.fringIM, nRing, f.x, 0.06, f.z, sc); nRing++;
        _c.setRGB(1, 1, 1).multiplyScalar((1 - ru) * 0.85);
        F.fringIM.setColorAt(nRing - 1, _c);
      }
    }
  }

  F.holeIM.count = F.rimIM.count = F.gridIM.count = F.ringIM.count = nf;
  F.holeIM.visible = F.rimIM.visible = F.gridIM.visible = F.ringIM.visible = nf > 0;
  F.bladeIM.count = nf; F.bladeIM.visible = nf > 0;
  F.warnIM.count = nWarn; F.warnIM.visible = nWarn > 0;
  F.warnFillIM.count = nWarnF; F.warnFillIM.visible = nWarnF > 0;
  F.streakIM.count = nStreak; F.streakIM.visible = nStreak > 0;
  F.colIM.count = nCol; F.colIM.visible = nCol > 0;
  F.ribIM.count = nRib; F.ribIM.visible = nRib > 0;
  F.debIM.count = nDeb; F.debIM.visible = nDeb > 0;
  F.fringIM.count = nRing; F.fringIM.visible = nRing > 0;
  F.holeIM.instanceMatrix.needsUpdate = true;
  F.rimIM.instanceMatrix.needsUpdate = true;
  F.bladeIM.instanceMatrix.needsUpdate = true;
  F.gridIM.instanceMatrix.needsUpdate = true;
  F.ringIM.instanceMatrix.needsUpdate = true;
  F.warnIM.instanceMatrix.needsUpdate = true;
  F.warnFillIM.instanceMatrix.needsUpdate = true;
  F.streakIM.instanceMatrix.needsUpdate = true;
  F.colIM.instanceMatrix.needsUpdate = true;
  F.ribIM.instanceMatrix.needsUpdate = true;
  F.debIM.instanceMatrix.needsUpdate = true;
  F.fringIM.instanceMatrix.needsUpdate = true;
  if (nRing > 0 && F.fringIM.instanceColor != null) F.fringIM.instanceColor.needsUpdate = true;

  syncLifts(F.lifts, sim, now);
}
