// 金のゴツの粒と effect (084a): きらきら・汗の粒・直った時の金のねじの噴水と紙ふぶき。
// js/view/events/kin.js が build の時に作り、毎コマ syncKinFx を呼ぶ。
// きらきら: 黄と白の 4 つ角の星。1 秒 8 個 (hello の間 084b は 2 倍の 16 個)、
//   体のまわりを上へ上がって消える (寿命 0.7 秒)。
// 汗の粒: 逃げる時 (st !== 'bye')、頭の两边的に 2 粒。上下にゆれる。
// 噴水: 直った時 (S.event.perfect)。金のねじ 36 本が高さ 3 まで上がって散る (1.8 秒)。
// 紙ふぶき: 一緒に 40 かけら (昼の明るい色)。ゆらゆら落ちて 2.2 秒で消える。
// 乱数は index からの決定的な式だけ (毎コマ同じ。Math.random は使わない)。
import * as THREE from 'three';
import { piece, join, toon } from '../kit.js';

const SPK_MAX = 16;     // きらきら同時の上限 (1 秒 8 個 × 寿命 0.7 秒 + 余白)
const SPK_LIFE = 0.7;
const SCREW_N = 36;     // 噴水の金のねじ
const CONF_N = 40;      // 紙ふぶきのかけら
const CONF_COLORS = [0xffc21a, 0xfff0a8, 0xff8a1f, 0x7ec8ff, 0x9be56e, 0xff9db4];

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

// 決定的な 0〜1 の数 (i 番目の粒の形だけを決める)。
function rnd(i, k) {
  let t = Math.imul(i * 31 + k + 7, 2654435761) >>> 0;
  t = (t ^ (t >>> 13)) >>> 0;
  t = Math.imul(t, 0x5bd1e995) >>> 0;
  t = (t ^ (t >>> 15)) >>> 0;
  return (t % 1000) / 1000;
}

// 4 つ角の星 (黄と白。instanceColor で変える為、頂点色は白)。
function starGeo() {
  const sh = new THREE.Shape();
  const N = 4, ro = 1, ri = 0.36;
  for (let i = 0; i < N * 2; i++) {
    const a = (i / (N * 2)) * Math.PI * 2 + Math.PI / 4;
    const r = i % 2 === 0 ? ro : ri;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) sh.moveTo(x, y); else sh.lineTo(x, y);
  }
  sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.18, bevelEnabled: false });
  g.center();
  return whiteGeo(g);
}

// 頂点色を全部白にする (instanceColor の掛け算に任せる為)。
function whiteGeo(g) {
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  col.fill(1);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

// 金のねじ 1 本 (噴水用。頭 + 軸。金色を焼き込む)。
function screwGeo() {
  return join([
    piece(new THREE.CylinderGeometry(0.10, 0.10, 0.07, 6), 0xffc21a,
      { at: [0, 0.10, 0] }),
    piece(new THREE.CylinderGeometry(0.045, 0.045, 0.20, 6), 0xffd34d,
      { at: [0, -0.03, 0] }),
  ]);
}

function mkIM(scene, geo, max, colored) {
  const im = new THREE.InstancedMesh(geo, toon(), max);
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  im.count = 0;
  im.frustumCulled = false;
  im.visible = false;
  if (colored) {
    _c.setRGB(1, 1, 1);
    for (let i = 0; i < max; i++) im.setColorAt(i, _c);
  }
  scene.add(im);
  return im;
}

export function buildKinFx(scene) {
  return {
    star: mkIM(scene, starGeo(), SPK_MAX, true),
    sweat: mkIM(scene, whiteGeo(new THREE.SphereGeometry(1, 8, 6)), 2, false),
    screw: mkIM(scene, screwGeo(), SCREW_N, false),
    conf: mkIM(scene, whiteGeo(new THREE.BoxGeometry(0.14, 0.03, 0.09)), CONF_N, true),
    t0: 0,              // 金のゴツが出た時刻 (きらきの 1 秒 8 個の基準)
    spawned: 0,         // きらきらを出した数
    parts: [],          // きらきらの粒 { t0, ang, rad, y0, rise, col }
    fountain: null,     // 噴水 { x, z, t0 } (null なら無し)
    confetti: null,     // 紙ふぶき { x, z, t0 }
    sweatCol: new THREE.Color(0xbfe8ff),
  };
}

// 直った時: 噴水と紙ふぶきを 1 回出す (kin.js が perfect を見た時に呼ぶ)。
export function startFountain(F, x, z, now) {
  F.fountain = { x, z, t0: now };
  F.confetti = { x, z, t0: now };
}

// 汗の粒 2 つを置く (頭の两边。主人公から遠ざかる側)。
function putSweat(F, e, now, px, pz) {
  const s = e.r;
  const yaw = Math.atan2(e.x - px, e.z - pz);
  let n = 0;
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? -1 : 1;
    const bob = Math.sin(now * 6 + i * 2.1) * 0.10 * s;
    _p.set(
      e.x + Math.cos(yaw) * side * 0.55 * s - Math.sin(yaw) * 0.15 * s,
      2.62 * s + bob,
      e.z - Math.sin(yaw) * side * 0.55 * s - Math.cos(yaw) * 0.15 * s);
    _q.identity();
    _s.set(0.11 * s, 0.15 * s, 0.11 * s);
    _m.compose(_p, _q, _s);
    F.sweat.setMatrixAt(n, _m);
    F.sweat.setColorAt(n, F.sweatCol);
    n++;
  }
  F.sweat.count = n;
  F.sweat.instanceMatrix.needsUpdate = true;
  if (F.sweat.instanceColor != null) F.sweat.instanceColor.needsUpdate = true;
  F.sweat.visible = true;
}

export function syncKinFx(F, e, now, player) {
  const px = player != null ? player.x : 0;
  const pz = player != null ? player.z : 0;
  // --- きらきら (1 秒 8 個。hello の間は 2 倍。体のまわりを上へ上がって消える) ---
  if (e != null && e.st !== 'bye') {
    const rate = e.st === 'hello' ? 16 : 8;   // 084b: hello は 2 倍
    const want = Math.floor((now - F.t0) * rate);
    while (F.spawned < want && F.parts.length < SPK_MAX) {
      F.spawned++;
      const i = F.spawned;
      F.parts.push({
        t0: now,
        ang: rnd(i, 1) * Math.PI * 2,
        rad: 1.1 + rnd(i, 2) * 1.1,
        y0: 0.5 + rnd(i, 3) * 2.4,
        rise: 0.5 + rnd(i, 4) * 0.5,
        col: i % 2 === 0 ? 0xffe36a : 0xffffff,
      });
    }
  }
  let sn = 0;
  for (let i = F.parts.length - 1; i >= 0; i--) {
    const pt = F.parts[i];
    const u = (now - pt.t0) / SPK_LIFE;
    if (u >= 1) { F.parts.splice(i, 1); continue; }
    // (粒は e が居る間だけ描く。居なくなっても寿命までは残して消す)
    if (e == null) continue;
    const k = Math.sin(Math.PI * u);           // 0 → 1 → 0
    const a = pt.ang + u * 1.2;
    _p.set(
      e.x + Math.cos(a) * pt.rad,
      pt.y0 * e.r + pt.rise * u,
      e.z + Math.sin(a) * pt.rad);
    _e.set(0, a + now * 3, 0);
    _q.setFromEuler(_e);
    const sz = 0.16 * e.r * k;
    _s.set(sz, sz, sz);
    _m.compose(_p, _q, _s);
    F.star.setMatrixAt(sn, _m);
    _c.setHex(pt.col);
    F.star.setColorAt(sn, _c);
    sn++;
  }
  F.star.count = sn;
  F.star.instanceMatrix.needsUpdate = true;
  if (F.star.instanceColor != null) F.star.instanceColor.needsUpdate = true;
  F.star.visible = sn > 0;

  // --- 汗の粒 (逃げる時だけ 2 つ) ---
  if (e != null && e.st !== 'bye') {
    putSweat(F, e, now, px, pz);
  } else {
    F.sweat.count = 0;
    F.sweat.visible = false;
  }

  // --- 噴水: 金のねじ 36 本が高さ 3 まで上がって散る (1.8 秒) ---
  let fn = 0;
  if (F.fountain != null) {
    const t = now - F.fountain.t0;
    if (t >= 1.8) {
      F.fountain = null;
    } else {
      for (let i = 0; i < SCREW_N; i++) {
        const a = rnd(i, 11) * Math.PI * 2;
        const vy = 6.6 + rnd(i, 12) * 1.1;      // 高さ 3 まで (v²/2g ≈ 2.2〜3.0 + 初期)
        const vh = 0.4 + rnd(i, 13) * 1.8;
        const y = vy * t - 4.9 * t * t + 0.4;
        if (y < 0.05 && t > 0.4) continue;      // 落ちた所は消す
        const d = vh * Math.min(t, 1.2);
        _p.set(F.fountain.x + Math.cos(a) * d, Math.max(0.05, y), F.fountain.z + Math.sin(a) * d);
        _e.set(t * 6 + i, a, t * 4);
        _q.setFromEuler(_e);
        const k = t > 1.3 ? Math.max(0, 1 - (t - 1.3) / 0.5) : 1;
        const sz = 0.9 * k;
        _s.set(sz, sz, sz);
        _m.compose(_p, _q, _s);
        F.screw.setMatrixAt(fn, _m);
        fn++;
      }
    }
  }
  F.screw.count = fn;
  F.screw.instanceMatrix.needsUpdate = true;
  F.screw.visible = fn > 0;

  // --- 紙ふぶき: 40 かけらがゆらゆら落ちて 2.2 秒で消える ---
  let cn = 0;
  if (F.confetti != null) {
    const t = now - F.confetti.t0;
    if (t >= 2.2) {
      F.confetti = null;
    } else {
      for (let i = 0; i < CONF_N; i++) {
        const a = rnd(i, 21) * Math.PI * 2;
        const d = 0.3 + rnd(i, 22) * 2.2;
        const y0 = 2.2 + rnd(i, 23) * 1.6;
        const y = y0 - (1.2 + rnd(i, 24) * 0.8) * t;
        if (y < 0.03) continue;
        const sway = Math.sin(t * 5 + i) * 0.25;
        _p.set(F.confetti.x + Math.cos(a) * d + sway, y,
          F.confetti.z + Math.sin(a) * d + Math.cos(t * 4 + i) * 0.2);
        _e.set(t * 7 + i, a + t * 3, Math.sin(t * 6 + i) * 0.8);
        _q.setFromEuler(_e);
        const k = t > 1.7 ? Math.max(0, 1 - (t - 1.7) / 0.5) : 1;
        _s.set(k, k, k);
        _m.compose(_p, _q, _s);
        F.conf.setMatrixAt(cn, _m);
        _c.setHex(CONF_COLORS[i % CONF_COLORS.length]);
        F.conf.setColorAt(cn, _c);
        cn++;
      }
    }
  }
  F.conf.count = cn;
  F.conf.instanceMatrix.needsUpdate = true;
  if (F.conf.instanceColor != null) F.conf.instanceColor.needsUpdate = true;
  F.conf.visible = cn > 0;
}
