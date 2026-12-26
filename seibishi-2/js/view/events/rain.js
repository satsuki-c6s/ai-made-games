// 部品の雨の絵 (084): 空から、大きくてつやのある部品がくるくる回りながら落ちる。
// S.drops2 = [{ x, z, r, big, t }] (js/sim/events/rain.js)。計算は変えない。絵だけ。
//   t が 0.9 → 0 の間に高さ 16 → 0 (だんだん速く: h = 16 × (t/0.9)²)。
//   床に、だんだん濃く大きくなる丸い影。
//   落ちた時: 1 回はずむ (高さ 0.8)・白い輪と星 5 つ (js/view/events/rainfx.js)・
//   大きい物だけ画面が 0.05 ゆれる (kick)。その後 0.3 秒で小さくなって消える。
// 4 種を順に: ナット (銀 #dfe8f2)・歯車 (黄 #ffd02e)・ばね (橙 #ff8a1f)・
//   ボルト (水色 #6fd0f0)。大きさは r の 0.7 倍。ふちの線つき (Batch の shell)。
import * as THREE from 'three';
import { Batch } from '../kit.js';
import { mergeGeoms } from '../geom.js';
import { LAYERS, useLayer } from '../layers.js';
import { buildRainFx, syncRainFx } from './rainfx.js';

const FALL_T = 0.9;    // 落ち始めるから着くまで (秒)
const H0 = 16;         // 始まりの高さ
const SHRINK = 0.3;    // 着地してから小さくなって消えるまで (秒)
const BOUNCE = 0.8;    // 着地ずみの高さ
const MAX = 30;        // 同時の部品 (sim の MAX と同じ)

// 数は 16 進の number (mergeGeoms は Color.setHex を使う為。'#rrggbb' の文字列だと
// NaN になり頂点色が 0 = 真っ黒になる。084 の点検で落ちた所)。
const COLORS = [0xdfe8f2, 0xffd02e, 0xff8a1f, 0x6fd0f0];

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

// ナット: 六角 + 真ん中の穴 (extrude)。
function nutGeo() {
  const sh = new THREE.Shape();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const x = Math.cos(a), y = Math.sin(a);
    if (i === 0) sh.moveTo(x, y); else sh.lineTo(x, y);
  }
  sh.closePath();
  const hole = new THREE.Path();
  hole.absarc(0, 0, 0.42, 0, Math.PI * 2, true);
  sh.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.55, bevelEnabled: false });
  g.center();
  g.rotateX(-Math.PI / 2);   // 寝かせて、穴を上に向ける
  return g;
}

// 歯車: 丸い体 + 歯 8 本。
function gearGeo() {
  const list = [{ g: new THREE.CylinderGeometry(0.72, 0.72, 0.4, 20) }];
  const tooth = new THREE.BoxGeometry(0.34, 0.4, 0.3);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const m = new THREE.Matrix4().makeRotationY(a).multiply(
      new THREE.Matrix4().makeTranslation(0.85, 0, 0));
    list.push({ g: tooth, m });
  }
  return mergeGeoms(list);
}

// ばね: 4 巻きのらせん (tube)。
function springGeo() {
  class Helix extends THREE.Curve {
    getPoint(t, target = new THREE.Vector3()) {
      const a = t * Math.PI * 2 * 4;
      return target.set(Math.cos(a) * 0.55, t * 1.6 - 0.8, Math.sin(a) * 0.55);
    }
  }
  return new THREE.TubeGeometry(new Helix(), 72, 0.11, 6, false);
}

// ボルト: 六角の頭 + 細い軸。
function boltGeo() {
  const head = new THREE.CylinderGeometry(0.62, 0.62, 0.34, 6);
  const shaft = new THREE.CylinderGeometry(0.3, 0.3, 0.95, 10);
  return mergeGeoms([
    { g: head, m: new THREE.Matrix4().makeTranslation(0, 0.45, 0) },
    { g: shaft, m: new THREE.Matrix4().makeTranslation(0, -0.15, 0) },
  ]);
}

// 影の模様 (128×128): 真ん中が白くて、ふちへ行くほど transparent。
function shadowTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 8, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildRain(scene) {
  // 4 種 1 つずつの Batch (体 + ふちの線)。頂点色に色を焼き込む。
  const geos = [nutGeo(), gearGeo(), springGeo(), boltGeo()];
  const batches = geos.map((g, i) =>
    new Batch(scene, mergeGeoms([{ g, c: COLORS[i] }]), { max: MAX, line: 0.07 }));
  for (const b of batches) {
    b.body.visible = false;   // 初回は隠す (sync が何も無ければ隠したまま)
    if (b.lineIM != null) b.lineIM.visible = false;
  }
  // 丸い影 (床の汚れ段)。濃さは instanceColor の灰で变える。
  const tex = shadowTexture();
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false,
  });
  if (tex != null) mat.map = tex;
  const shadow = new THREE.InstancedMesh(
    new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), mat, MAX);
  shadow.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  shadow.count = 0;
  shadow.frustumCulled = false;
  _c.setRGB(0.4, 0.4, 0.4);
  for (let i = 0; i < MAX; i++) shadow.setColorAt(i, _c);
  useLayer(shadow, 'stain');
  shadow.position.y = LAYERS.stain.y + 0.002;
  shadow.visible = false;   // 何も描かない時は隠す (draw call を足さない)
  scene.add(shadow);
  return {
    batches, shadow, fx: buildRainFx(scene),
    state: new Map(),   // 'x,z' → { type, phase, landed } (着地の検知と種の順)
    seq: 0,             // 種を順に配えるための数え
    queue: [],          // 着地 { x, z, r, big, t0 } (rainfx.js へ)
  };
}

// 何も描かない時は全部隠す (InstancedMesh は count が 0 でも draw call が入る為)。
function setVisible(R, on) {
  for (const b of R.batches) {
    b.body.visible = on;
    if (b.lineIM != null) b.lineIM.visible = on;
  }
  R.shadow.visible = on;
  R.fx.ring.visible = on;
  R.fx.star.visible = on;
}

export function syncRain(R, sim, now, kick) {
  const ds = sim.drops2;
  const seen = new Set();
  for (let i = 0; i < R.batches.length; i++) R.batches[i].begin();
  let sn = 0;
  if (ds != null) {
    for (let i = 0; i < ds.length; i++) {
      const d = ds[i];
      const key = d.x.toFixed(1) + ',' + d.z.toFixed(1);
      seen.add(key);
      let st = R.state.get(key);
      if (st == null) {
        // 4 種を順に (出てきた順)。回りの位相は場所から決定的に。
        st = { type: R.seq++ % 4, phase: (d.x * 7.3 + d.z * 3.1) % 6.283, landed: false };
        R.state.set(key, st);
      }
      const sc0 = d.r * 0.7;              // 大きさは r の 0.7 倍
      const yaw = st.phase + now * (3.5 + st.type);   // くるくる回りながら
      let y, sc = sc0, shS, dark;
      if (d.t > 0) {
        // 落ちている: 高さはだんだん速く (h = 16 × (t/0.9)²)。
        const p = d.t / FALL_T;           // 1 → 0
        y = H0 * p * p + 0.25 * sc;
        shS = sc0 * (0.55 + 0.65 * (1 - p));        // 影はだんだん大きい
        dark = 0.62 - 0.47 * (1 - p);               // だんだん濃い
      } else {
        // 着地済み: 1 回はずんで (高さ 0.8)、0.3 秒でしぼんで消える。
        const age = -d.t;
        if (!st.landed) {
          st.landed = true;
          R.queue.push({ x: d.x, z: d.z, r: d.r, big: d.big, t0: now });
          if (d.big && kick != null) kick(0.05);    // 大きい物だけ画面がゆれる
        }
        const k = Math.max(0, 1 - age / SHRINK);    // 1 → 0
        y = (age < SHRINK ? BOUNCE * Math.sin(Math.PI * age / SHRINK) : 0) + 0.25 * sc;
        sc = sc0 * k;
        shS = sc0 * 1.2 * (0.35 + 0.65 * k);
        dark = 0.15 + 0.35 * k;
      }
      if (sc > 0.01) {
        const roll = 0.25 * Math.sin(now * 2.2 + st.phase);
        R.batches[st.type].put(d.x, y, d.z, yaw, 0.3, roll, sc, sc, sc, 0, 1, null);
      }
      if (sn < MAX && shS > 0.01) {
        _p.set(d.x, 0, d.z); _q.identity(); _s.set(shS, 1, shS);
        _m.compose(_p, _q, _s);
        R.shadow.setMatrixAt(sn, _m);
        _c.setRGB(dark, dark, dark);
        R.shadow.setColorAt(sn, _c);
        sn++;
      }
    }
  }
  // 無くなった部品 (出来事の終わりなど) の覚えを消す。
  for (const k of R.state.keys()) if (!seen.has(k)) R.state.delete(k);
  for (let i = 0; i < R.batches.length; i++) R.batches[i].end();
  R.shadow.count = sn;
  R.shadow.instanceMatrix.needsUpdate = true;
  if (R.shadow.instanceColor != null) R.shadow.instanceColor.needsUpdate = true;
  syncRainFx(R.fx, R.queue, now);
  // 描く物が 1 つも無ければ全部隠す。
  let drawn = sn;
  for (let i = 0; i < R.batches.length; i++) drawn += R.batches[i].body.count;
  drawn += R.fx.ring.count + R.fx.star.count;
  setVisible(R, drawn > 0);
}
