// 港の大波と、海に落ちたロボ (034・034a・034b): 絵と音の所。計算 (js/sim/stages/port.js) は変えない。
//   034b: 水壁の形と材質は portwave3.js (後ろの端をなめらかに消す)。
//   大波 … 警告 2 秒 (海がうずたかく盛り上がる → 薄い水が桟橋の上を右から左へ流れる)、
//          そのあとは「本物の波」 (青い水壁 + 泡 + 飛沫 + 背後の水路) が S.wave.x まで進む。
//   落ちたロボ … 壊れない。頭が冷めて笑う。浮き輪で海へ流れて、そのまま帰って行く。
// buildPortWave(group, kinds) → W。毎コマの動きは portwave2.js の syncPortWave。
// kinds.extra に syncPortFalls と syncRiders を置く (落ちたロボの束・波に乗る持ち上げ)。
// 毎コマ新品の物は作らない (put の中と sync は alloc-test が検査する)。
import * as THREE from 'three';
import { useLayer } from '../layers.js';
import { piece, join, Batch } from '../kit.js';
import { putBolt } from '../kinds/bolt.js';
import koro from '../kinds/koro.js';
import hane from '../kinds/hane.js';
import gotsu from '../kinds/gotsu.js';
import don from '../kinds/don.js';
import baku from '../kinds/baku.js';
import bara from '../kinds/bara.js';
import mini from '../kinds/mini.js';
import bis from '../kinds/bis.js';
import tate from '../kinds/tate.js';   // 076: タテ (海に浮かぶにっこりの体)
import nao from '../kinds/nao.js';    // 078: ナオ (海に浮かぶにっこりの体)
import dekatate from '../bosses/dekatate.js';   // 080: でかタテ (にっこりの体)
import dekamogu from '../bosses/dekamogu.js';   // 082: でかモグ (にっこりの体)
import { waveGeo, waveWallMat } from './portwave3.js';

export const SEA_Y = -1.7;        // 海の面 (sea.js と同じ)
export const X_SEA = 22, X_L = -16, X0 = -20, X1 = 26;   // 桟橋の端・左端・波の前の通り道
export const FRONT_V = 26;        // 波の前の速さ (sim と同じ)
export const MOUND_T = 0.8;       // 警告のうち、海が盛る時間
export const FLOOD_T = 1.2;       // 警告のうち、薄い水が流れる時間 (0.8〜2.0 秒)
export const MOUND_H = 2.2, MOUND_R = 3;
export const FALL_T = 0.45, FALL_DX = 3;                 // 落ちる時間・右に動く距離
export const FLOAT_T = 1.6, FLOAT_DX = 4, FLOAT_SHRINK = 0.4;   // 流れる時間・距離・消える時間
export const RING_MAX = 60, DROP_MAX = 128, FLOW_N = 24, IMP_N = 64;
export const G_DROP = 30;         // 水滴の落下 (ゲーム用。2 メートルの高さを 0.7 秒で)

// 034a: 本物の波の物。
export const SLAB_N = 24;         // 水壁を z に切る数 (1 枚の押し出しを 24 分割)
export const CREST_N = 60;        // 頭の泡 (隙間なく詰め込む)
export const FOOT_N = 50;         // 前の足の泡
export const SPRAY_N = 40;        // 前へ飛び散る飛沫
export const TRAIL_L = 9;         // 波の背後に残る水路の長さ
export const TRAIL_FADE = 0.8;    // 波の通過後に消える時間
export const X_RISE = -15.5;      // 立ち上がる所 (コンテナの手前)
export const RISE_D = FRONT_V * 0.2;   // 0 → 1 になる距離 (0.2 秒)
export const SINK_D = FRONT_V * 0.25;  // 海に入る時に低くなる距離 (0.25 秒)
export const RIDE_T = 0.6;        // 押す力の続き (秒。sim の PUSH_T と同じ)
export const RIDE_LIFT = 1.1;     // 押された敵の持ち上げ (絵だけ)
export const RIDE_LIFT_P = 0.5;   // 主人公の持ち上げ (絵だけ)
export const RIDE_TILT = -0.349066;   // 前へ 20 度 (ラジアン。+x の向きへ前かがみ)

export const _m = new THREE.Matrix4();
export const _p = new THREE.Vector3();
export const _s = new THREE.Vector3();
export const _po = new THREE.Vector3();
export const _qi = new THREE.Quaternion();
export const _q = new THREE.Quaternion();
export const _qa = new THREE.Quaternion();
export const _c = new THREE.Color();
export const XAX = new THREE.Vector3(1, 0, 0);
export const ZAX = new THREE.Vector3(0, 0, 1);
export const ARROW_Z = [-12, 0, 12];
export const HAPPY = [[koro, 'koro'], [hane, 'hane'], [gotsu, 'gotsu'], [don, 'don'], [baku, 'baku'], [bara, 'bara'], [mini, 'mini'], [bis, 'bis'], [tate, 'tate'], [nao, 'nao'], [dekatate, 'dekatate'], [dekamogu, 'dekamogu']];

export function cl01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

// 水滴 1 滴を予約 (枠は DROP_MAX の円周で回す。毎コマ新品は作らない)。
export function spawnDrop(W, x, y, z, vy, spread, life, sz) {
  const d = W.drops[W.dropI];
  const j = W.dropI;
  W.dropI = (W.dropI + 1) % DROP_MAX;
  d.born = W.now;
  d.x = x; d.y = y; d.z = z;
  d.vx = (((j * 53) % 17) / 17 * 2 - 1) * spread;
  d.vz = (((j * 97) % 13) / 13 * 2 - 1) * spread * 0.7;
  d.vy = vy + ((j * 31) % 7) / 7 * 1.2;
  d.life = life; d.sz = sz;
}

// 床の矢印 (右向きの白い三角。canvas に 1 回だけ描く)。
function arrowTex() {
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 64;
  const c = cv.getContext('2d');
  c.fillStyle = '#ffffff';
  c.fillRect(8, 22, 72, 20);
  c.beginPath();
  c.moveTo(80, 6); c.lineTo(122, 32); c.lineTo(80, 58); c.closePath();
  c.fill();
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 浮き輪 (赤 #ff5a4d・外側 1.25×r・太さ 0.36×r・白いふきん 8 本)。
//   051l: col を渡すとその色 (バクはピンクの浮き輪)。
function ringGeo(col = 0xff5a4d) {
  const parts = [piece(new THREE.TorusGeometry(1.07, 0.18, 10, 26), col)];
  for (let i = 0; i < 8; i++) {
    parts.push(piece(new THREE.TorusGeometry(1.07, 0.19, 8, 3, 0.34), 0xffffff,
      { rot: [0, 0, i * Math.PI / 4] }));
  }
  return join(parts);
}

// 034a: 背後の水路 (青い水 + 6 本のうねる泡の筋)。front が w.x、うしろが w.x - 9。
const TRAIL_VERT = `
varying vec3 vW;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vW = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const TRAIL_FRAG = `
uniform float uNow;
uniform float uFade;
uniform vec3 uCol;
varying vec3 vW;
varying vec2 vUv;
void main() {
  if (vW.x < -15.9) discard;          // 桟橋より左には出さない
  float u = vUv.x;                    // 0 = うしろ (透明度 0)・1 = 波の前 (0.45)
  float z = vW.z;
  float line = 0.0;
  for (int j = 0; j < 6; j++) {
    float zj = -27.0 + float(j) * 10.8 + sin(vW.x * 0.9 + uNow * 4.0 + float(j) * 1.7) * 1.3;
    line = max(line, smoothstep(0.06, 0.02, abs(z - zj)));
  }
  vec3 col = mix(uCol, vec3(1.0), line);   // 青い水 → 泡の筋 (白)
  float a = uFade * u * (0.45 + line * 0.55);
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}`;

export function buildPortWave(group, kinds) {
  const W = {
    now: 0, lastNow: 0, ei: 0, dropI: 0, ringI: 0, impI: 0,
    wallUntil: -9, seen: new WeakSet(), list: [],
    drops: [], rings: [], impacts: new Array(IMP_N).fill(-9), happy: {},
    sinkT: -1, sunk: false, trailX: -999,
    ridx: { koro: [0, 0, 0, 0, 0], hane: [0, 0, 0, 0, 0], gotsu: [0, 0, 0, 0, 0], don: [0, 0, 0, 0, 0] },
    bo: 0,
  };
  for (let i = 0; i < DROP_MAX; i++) {
    W.drops.push({ born: -9, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0.5, sz: 0.12 });
  }
  for (let i = 0; i < RING_MAX; i++) W.rings.push({ born: -9, x: 0, z: 0 });

  // 034a: 本物の水壁 (1 枚を z に 24 分割。高さは sin でゆらす。青 → 白の頂点色)。
  // 034b: 形と材質は portwave3.js (後ろの端がなめらかに消える。uWave は毎コマの時刻)。
  W.uWave = { value: 0 };
  W.waveWall = new THREE.InstancedMesh(waveGeo(SLAB_N), waveWallMat(W.uWave), SLAB_N);
  W.waveWall.name = 'waveWall';
  W.waveWall.frustumCulled = false;
  group.add(W.waveWall);

  // 034a: 頭の泡 (60。z へ引きのばして隙間なく詰め込む)。
  W.crestFoam = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), CREST_N);
  W.crestFoam.frustumCulled = false;
  group.add(W.crestFoam);

  // 034a: 前の足の泡 (50)。
  W.footFoam = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), FOOT_N);
  W.footFoam.frustumCulled = false;
  group.add(W.footFoam);

  // 034a: 前へ飛び散る飛沫 (白と #bfeaff。放物線は式で決める)。
  W.spray = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 6, 5),
    new THREE.MeshBasicMaterial({ toneMapped: false }), SPRAY_N);
  W.spray.count = 0;
  W.spray.frustumCulled = false;
  for (let i = 0; i < SPRAY_N; i++) {
    _c.setHex(i % 2 === 0 ? 0xffffff : 0xbfeaff);
    W.spray.setColorAt(i, _c);
  }
  group.add(W.spray);

  // 034a: 背後の水路 (波の通過後 9 メートル。0.8 秒で消える)。
  const tgeo = new THREE.PlaneGeometry(TRAIL_L, 64);
  tgeo.rotateX(-Math.PI / 2);
  W.trailMat = new THREE.ShaderMaterial({
    uniforms: { uNow: { value: 0 }, uFade: { value: 0 }, uCol: { value: new THREE.Color(0x5cc4f2) } },
    vertexShader: TRAIL_VERT, fragmentShader: TRAIL_FRAG,
    transparent: true, depthWrite: false,
  });
  W.trail = new THREE.Mesh(tgeo, W.trailMat);
  W.trail.position.y = 0.01;
  W.trail.frustumCulled = false;
  useLayer(W.trail, 'stain');
  group.add(W.trail);

  // 水中を右へ流れる 24本の筋 (034a でもそのまま残す)。
  W.flow = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 0.03, 0.14),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false }),
    FLOW_N);
  W.flow.frustumCulled = false;
  W.flow.renderOrder = 2;   // 水路 (stain=1) より上に描く
  group.add(W.flow);

  // 警告の時に盛り上がる海 (半円柱・軸は z 方面)。上の白い泡のへり付き。
  const mgeo = new THREE.CylinderGeometry(1, 1, 62, 24, 1, false, 0, Math.PI);
  mgeo.rotateZ(Math.PI / 2);
  mgeo.rotateY(Math.PI / 2);
  W.mound = new THREE.Mesh(mgeo, new THREE.MeshBasicMaterial({ color: 0x7fd9dd }));
  W.mound.position.set(29, SEA_Y, 0);
  W.mound.frustumCulled = false;
  group.add(W.mound);
  W.crest = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.5, 62), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  W.crest.position.set(29, SEA_Y, 0);
  W.crest.frustumCulled = false;
  group.add(W.crest);

  // 警告の時に桟橋の縁を右へ流れる 3 本の大きい矢印。
  const ageo = new THREE.PlaneGeometry(2.6, 1.3);
  ageo.rotateX(-Math.PI / 2);
  W.arrows = new THREE.InstancedMesh(ageo,
    new THREE.MeshBasicMaterial({ map: arrowTex(), transparent: true, opacity: 0.55, depthWrite: false }), 3);
  W.arrows.frustumCulled = false;
  useLayer(W.arrows, 'ring');
  group.add(W.arrows);

  // 1 秒の間に 20 体より多く落ちた時の、桟橋の縁に立つ高さ 4 の飛沫の壁。
  W.wallMat = new THREE.MeshBasicMaterial({ color: 0xf4feff, transparent: true, opacity: 0, depthWrite: false });
  W.wall = new THREE.Mesh(new THREE.BoxGeometry(0.9, 4, 62), W.wallMat);
  W.wall.position.set(22.5, 2, 0);
  W.wall.visible = false;
  W.wall.frustumCulled = false;
  useLayer(W.wall, 'ring');
  group.add(W.wall);

  // 飛沫の粒 (放物線は式で決める。毎コマ新品は作らない)。
  W.dropsIM = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.5, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffffff }), DROP_MAX);
  W.dropsIM.count = 0;
  W.dropsIM.frustumCulled = false;
  group.add(W.dropsIM);

  // 落ちた所の白い輪 (0.3 → 1.6 に広がって消える。加算で水色へ溶かす)。
  const rgeo = new THREE.RingGeometry(0.78, 1.0, 24);
  rgeo.rotateX(-Math.PI / 2);
  W.ringIM = new THREE.InstancedMesh(rgeo, new THREE.MeshBasicMaterial({
    color: 0xffffff, transparent: true, opacity: 0.95,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }), RING_MAX);
  W.ringIM.count = 0;
  W.ringIM.frustumCulled = false;
  useLayer(W.ringIM, 'ring');
  group.add(W.ringIM);

  // 笑っている体 (js/view/fixed.js の happyGeo と同じ物) と浮き輪。種類ごとに 1 束。
  for (let i = 0; i < HAPPY.length; i++) {
    W.happy[HAPPY[i][1]] = new Batch(group, HAPPY[i][0].happyGeo(), { max: RING_MAX, line: 0.06 });
  }
  W.ringB = new Batch(group, ringGeo(), { max: RING_MAX, line: 0.05 });
  // 051l: バクはピンクの浮き輪 (#ff8fb0)。
  W.ringP = new Batch(group, ringGeo(0xff8fb0), { max: RING_MAX, line: 0.05 });

  // 034: 落ちたロボの体とねじを、敵の束の中へ (syncKinds が end の前に呼ぶ)。
  // 034a: 押された敵の持ち上げ (syncRiders) もここで動く。
  if (kinds != null) {
    kinds.extra = function (K, sim, now) {
      syncPortFalls(W, K, sim, now);
      syncRiders(W, K, sim);
    };
  }
  return W;
}

// 落ちたロボの体 (落下中) を敵の束へ描く。笑う体は syncPortWave の浮き輪の所。
//   051l: 種類ごとの絵の関数 mod.fall (js/view/kinds/*.js) があればそれを使い、
//   無ければ bundle.body で描く。束も body も無い時は何も描かない (誤りにしない)。
export function syncPortFalls(W, K, sim, now) {
  if (sim.stage !== 'port') return;
  const list = W.list;
  for (let i = 0; i < list.length; i++) {
    const en = list[i];
    const T = now - en.start;
    if (T >= FALL_T) continue;
    const u = T / FALL_T;
    const x = en.x + FALL_DX * u;
    const y = SEA_Y * u * u;
    const yaw = en.id * 1.7 + u * 9;
    const roll = Math.sin(u * 12 + en.id) * 0.6;
    const ent = K.byId[en.kind];
    if (ent != null) {
      const mod = ent.mod;
      const b = ent.bundle;
      if (b != null && mod != null && typeof mod.fall === 'function') {
        mod.fall(b, x, y, en.z, yaw, u * 2.5, roll, en.r, now);
      } else if (b != null && b.body != null) {
        b.body.put(x, y, en.z, yaw, u * 2.5, roll, en.r, en.r, en.r, 0, 1);
      }
      // 束も body も無い時は、何も描かずに先へ進む。
    }
    // 頭のねじが外れて、岸へ弧を描いて飛ぶ。
    if (T < 0.65) {
      const k = T < 0.5 ? 1 : (0.65 - T) / 0.15;
      const bx = en.x - 6 * T;
      const by = 2.1 * en.r + 7 * T - 9 * T * T;
      putBolt(K.bolt, bx, by, en.z + 0.4 * T, yaw, 0, roll, 0.9 * en.r * k, now * 12);
    }
  }
}

// 034a: 押された敵を波の上へ (絵だけ。シミュレーションは変えない)。
//   体 +1.1・前へ 20 度。主人公は +0.5 (portwave2.js の vY。player.js が読む)。
//   敵の束は syncKinds と同じ順で instance を数える ( kinds.extra は end の前)。
const RIDE_BUNDLE = ['body', 'legs', 'fists', 'wings', 'nose'];
const RIDE_PARTS = {
  koro: [1, 2, 0, 0, 0],
  hane: [1, 0, 0, 4, 0],
  gotsu: [1, 2, 2, 0, 0],
  don: [1, 0, 0, 0, 1],
};

// 体の行列から「持ち上げの回り (体の置き場所)」を取り出す。
function rideOrigin(bundle, i) {
  bundle.body.getMatrixAt(i, _m);
  _m.decompose(_po, _q, _s);
}

// 1 つの instance を持ち上げ + かたむける (ふち線も同じ行列で直す)。
function rideOne(bundle, i, lift) {
  if (i >= bundle.n) return;
  bundle.body.getMatrixAt(i, _m);
  _m.decompose(_p, _q, _s);
  _p.sub(_po).applyQuaternion(_qa).add(_po);
  _p.y += lift;
  _q.premultiply(_qa);
  _m.compose(_p, _q, _s);
  bundle.body.setMatrixAt(i, _m);
  if (bundle.lineIM != null) bundle.lineIM.setMatrixAt(i, _m);
}

function rideRun(bundle, base, count, lift) {
  for (let j = 0; j < count; j++) rideOne(bundle, base + j, lift);
}

export function syncRiders(W, K, sim) {
  if (sim.stage !== 'port') return;
  const es = sim.enemies;
  const n = es.length;
  if (n === 0) return;
  _qa.setFromAxisAngle(ZAX, RIDE_TILT);
  const ridx = W.ridx;
  ridx.koro[0] = 0; ridx.koro[1] = 0; ridx.koro[2] = 0; ridx.koro[3] = 0; ridx.koro[4] = 0;
  ridx.hane[0] = 0; ridx.hane[1] = 0; ridx.hane[2] = 0; ridx.hane[3] = 0; ridx.hane[4] = 0;
  ridx.gotsu[0] = 0; ridx.gotsu[1] = 0; ridx.gotsu[2] = 0; ridx.gotsu[3] = 0; ridx.gotsu[4] = 0;
  ridx.don[0] = 0; ridx.don[1] = 0; ridx.don[2] = 0; ridx.don[3] = 0; ridx.don[4] = 0;
  W.bo = 0;
  for (let i = 0; i < n; i++) {
    const e = es[i];
    const kind = e.kind;
    const parts = RIDE_PARTS[kind];
    if (parts == null) continue;                 // 大物などは持ち上げない
    const ent = K.byId[kind];
    if (ent == null) continue;
    // 051l: 束が無い (または body が無い) 時は持ち上げを飛ばして先へ進む。
    const b = ent.bundle;
    if (b == null || b.body == null) continue;
    let lift = 0;
    if (e.pushT > 0) {
      const pt = e.pushT;
      let r1 = (RIDE_T - pt) / 0.12;             // 0.12 秒で持ち上がる
      if (r1 > 1) r1 = 1;
      const r2 = pt / 0.18;                      // 終わりの 0.18 秒で下りる
      const ramp = r1 < r2 ? r1 : r2;
      if (ramp > 0) lift = RIDE_LIFT * ramp;
    }
    const cnt = ridx[kind];
    if (lift > 0) {
      rideOrigin(b.body, cnt[0]);
      for (let p = 0; p < 5; p++) {
        const c = parts[p];
        if (c === 0) continue;
        rideRun(b[RIDE_BUNDLE[p]], cnt[p], c, lift);
        cnt[p] += c;
      }
    } else {
      for (let p = 0; p < 5; p++) cnt[p] += parts[p];
    }
    // 頭のねじ (敵 1 体 1 個。共有の束なので known kinds だけを数える)。
    if (K.bolt != null) {
      if (lift > 0) rideOne(K.bolt, W.bo, lift);
      W.bo++;
    }
  }
}