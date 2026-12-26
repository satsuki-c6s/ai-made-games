// 空気ボンベの絵 (061): 庭の赤いボンベ (S.tanks・js/sim/tanks.js) の描画だけ。
// 遊びの計算 (js/sim/) は変えない。毎コマ新しい物を作らない。
//   体: カプセル + 帯 2 本 + 圧力計 + 口がね (InstancedMesh 1 束 + ふちの線 0.08)。
//   ハンドル: 口がねの横の小さな輪。ready の時 2 秒に 1 回少し回る。
//   台: 円柱。はじけた後 (gone) は台だけが残り、1 秒で小さくなって消える。
//   床: 緑の点線の丸 (半径 0.95・濃さ 55%・ゆっくり回る)。「さわると良い事がある物」の印。
//   hiss: 体が 1 → 1.35 倍に、ふるえながら丸くふくらむ。床に緑の円 (半径 3.6) が
//         内側から満ちていく。はじける所その物は js/view/blast.js の safe の絵が描く。
//   drop: 上 8 メートルから小さな白い落下傘で降り、「とん」と着く (0.15 秒つぶれて戻る)。
//   画面の外: 主人公から 9 メートルより遠い時は何も出さない (矢印は付けない)。
import * as THREE from 'three';
import { piece, join, toon, Batch } from './kit.js';
import { LAYERS, useLayer } from './layers.js';

const N = 6;                 // ボンベの本数
const VIS_D = 9;             // この距さより遠い所では何も出さない
const HISS_T = 1.0;          // 「シーッ」の秒 (絵のふくらみも同じ)
const DROP_T = 0.6;          // 降りてくる秒
const DROP_H = 8;            // 降りてくる高さ (メートル)
const SQUASH_T = 0.15;       // 着いた時つぶれて戻る秒
const GONE_SHRINK_T = 1.0;   // 台が小さくなって消える秒
const BLAST_R = 3.6;         // はじける広さ (床の緑の円の半径)
const C_BODY = 0xff4d3d, C_BAND = 0xfff3d6, C_BASE = 0x4a4458;
const C_VALVE = 0xffd02e, C_NEEDLE = 0xff4d3d;

// 使い回しの一時変数 (毎コマ新品を作らない)。
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

// 体の形 (カプセル・帯 2 本・口がね・圧力計と赤い針)。まん中は地面 (原点)。
function bodyGeo() {
  const parts = [];
  parts.push(piece(new THREE.CapsuleGeometry(0.42, 0.85, 6, 14), C_BODY, { at: [0, 0.95, 0] }));
  for (let i = 0; i < 2; i++) {
    const g = new THREE.TorusGeometry(0.44, 0.06, 8, 22);
    g.rotateX(Math.PI / 2);
    parts.push(piece(g, C_BAND, { at: [0, i === 0 ? 0.70 : 1.25, 0], line: false }));
  }
  parts.push(piece(new THREE.CylinderGeometry(0.14, 0.14, 0.22, 12), C_VALVE, { at: [0, 1.90, 0] }));
  // 圧力計 (白い面・前の上を向く)。
  const gg = new THREE.CylinderGeometry(0.20, 0.20, 0.07, 16);
  gg.rotateX(Math.PI / 2 - 0.35);
  parts.push(piece(gg, 0xffffff, { at: [0, 1.30, 0.42], line: false }));
  // 赤い針。
  parts.push(piece(new THREE.BoxGeometry(0.03, 0.15, 0.02), C_NEEDLE,
    { at: [0, 1.33, 0.47], rot: [-0.35, 0, 0.5], line: false }));
  return join(parts);
}

// ハンドル (口がねの横の小さな輪。面は +Z を向く。Z のまわりに回る)。
function handleGeo() {
  const parts = [];
  parts.push(piece(new THREE.TorusGeometry(0.20, 0.035, 8, 20), C_VALVE));
  parts.push(piece(new THREE.CylinderGeometry(0.05, 0.05, 0.10, 8), C_VALVE, { rot: [Math.PI / 2, 0, 0] }));
  parts.push(piece(new THREE.BoxGeometry(0.40, 0.045, 0.03), C_VALVE, { line: false }));
  parts.push(piece(new THREE.BoxGeometry(0.045, 0.40, 0.03), C_VALVE, { line: false }));
  return join(parts);
}

// 台 (円柱 半径 0.50・高さ 0.16)。
function baseGeo() {
  return join([piece(new THREE.CylinderGeometry(0.50, 0.50, 0.16, 16), C_BASE, { at: [0, 0.08, 0] })]);
}

// 2 点をつないだ細い棒 (落下傘のひも)。頂点色入りの geometry を返す。
function rodGeo(a, b, r, color) {
  const va = new THREE.Vector3(a[0], a[1], a[2]);
  const vb = new THREE.Vector3(b[0], b[1], b[2]);
  const dir = new THREE.Vector3().subVectors(vb, va);
  const len = dir.length();
  let g = new THREE.CylinderGeometry(r, r, len, 5);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  g.applyQuaternion(q);
  g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  if (g.index) g = g.toNonIndexed();
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  const c = new THREE.Color(color);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

// 小さな白い落下傘 (つり革の先は原点。体の上におく)。
function chuteGeo() {
  const parts = [];
  const canopy = new THREE.SphereGeometry(0.62, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  canopy.scale(1, 0.72, 1);
  parts.push(piece(canopy, 0xffffff, { at: [0, 1.55, 0] }));
  const anchors = [[0.40, 0.40], [-0.40, 0.40], [0.40, -0.40], [-0.40, -0.40]];
  for (let i = 0; i < anchors.length; i++) {
    const a = anchors[i];
    parts.push(rodGeo([a[0], 1.52, a[1]], [0, 0.10, 0], 0.015, 0xfff3d6));
  }
  return join(parts);
}

// 前の絵: 白い丸 (半径 0.24) に緑の手の形 (さわれる印)。
function decalTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.beginPath(); g.arc(64, 64, 58, 0, Math.PI * 2); g.fill();
  g.lineWidth = 6; g.strokeStyle = '#2a2230'; g.stroke();
  // 緑の手 (掌と 4 本の指と親指。丸い線の端)。
  g.strokeStyle = '#27c46b'; g.lineCap = 'round'; g.lineWidth = 11;
  g.beginPath(); g.moveTo(50, 66); g.lineTo(50, 42); g.stroke();
  g.beginPath(); g.moveTo(62, 66); g.lineTo(62, 36); g.stroke();
  g.beginPath(); g.moveTo(74, 66); g.lineTo(74, 38); g.stroke();
  g.beginPath(); g.moveTo(86, 66); g.lineTo(86, 46); g.stroke();
  g.lineWidth = 10;
  g.beginPath(); g.moveTo(48, 84); g.lineTo(36, 74); g.stroke();
  g.fillStyle = '#27c46b';
  g.beginPath(); g.arc(66, 78, 21, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 足もとの緑の点線の丸 (半径 0.95)。
function dashTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.strokeStyle = '#27c46b'; g.lineWidth = 14; g.setLineDash([20, 16]);
  g.beginPath(); g.arc(128, 128, 112, 0, Math.PI * 2); g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// はじける広さの緑の円 (内側から満ちる。半径は plane の 0.9375 倍)。
function fillTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(39, 196, 107, 0.40)';
  g.beginPath(); g.arc(128, 128, 120, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(39, 196, 107, 0.90)'; g.lineWidth = 10;
  g.beginPath(); g.arc(128, 128, 120, 0, Math.PI * 2); g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function mkIM(scene, geo, mat, max, layer) {
  const im = new THREE.InstancedMesh(geo, mat, max);
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  im.count = 0;
  im.frustumCulled = false;
  im.castShadow = false;
  if (layer != null) useLayer(im, layer);
  scene.add(im);
  return im;
}

export function buildTanks(scene) {
  const basic = (o) => new THREE.MeshBasicMaterial(Object.assign({ transparent: true, depthWrite: false }, o));
  const decalGeo = new THREE.PlaneGeometry(0.52, 0.52);
  const markGeo = new THREE.PlaneGeometry(2.17, 2.17);
  markGeo.rotateX(-Math.PI / 2);
  const fillGeo = new THREE.PlaneGeometry(1, 1);
  fillGeo.rotateX(-Math.PI / 2);
  const T = {
    body: new Batch(scene, bodyGeo(), { max: N, line: 0.08 }),
    handle: mkIM(scene, handleGeo(), toon(), N, null),
    base: mkIM(scene, baseGeo(), toon(), N, null),
    decal: mkIM(scene, decalGeo, basic({ map: decalTexture() }), N, null),
    puff: mkIM(scene, new THREE.SphereGeometry(1, 8, 6), basic({ color: 0xffffff }), 12, null),
    mark: mkIM(scene, markGeo, basic({ map: dashTexture(), opacity: 0.55 }), N, 'ally'),
    fill: mkIM(scene, fillGeo, basic({ map: fillTexture() }), N, 'ally'),
    chute: mkIM(scene, chuteGeo(), toon(), N, null),
    // 前の st と、ひょっとした・着いた・はじけた時刻 (絵の動きの目印)。
    prev: [], hissAt: new Array(N).fill(-9), landAt: new Array(N).fill(-9), goneAt: new Array(N).fill(-9),
  };
  return T;
}

function putIM(im, n) {
  im.count = n;
  im.visible = n > 0;
  if (n > 0) im.instanceMatrix.needsUpdate = true;
}

export function syncTanks(T, sim, now) {
  const ts = sim.tanks;
  T.body.begin();
  let nH = 0, nB = 0, nD = 0, nP = 0, nM = 0, nF = 0, nC = 0;
  if (ts != null) {
    const px = sim.player.x, pz = sim.player.z;
    for (let i = 0; i < ts.length && i < N; i++) {
      const k = ts[i];
      // 画面の外: 主人公から 9 メートルより遠い時は何も出さない。
      if (Math.hypot(px - k.x, pz - k.z) > VIS_D) continue;
      if (T.prev[i] !== k.st) {
        if (k.st === 'hiss') T.hissAt[i] = now;
        if (k.st === 'gone') T.goneAt[i] = now;
        if (k.st === 'ready' && T.prev[i] === 'drop') T.landAt[i] = now;
        T.prev[i] = k.st;
      }
      // 体の大きさ (hiss で 1 → 1.35 倍・ふるえ) と着地のつぶれ。
      let s = 1, yOff = 0, roll = 0, dxj = 0, sx = 1, sy = 1;
      if (k.st === 'hiss') {
        const p = Math.min(1, Math.max(0, (now - T.hissAt[i]) / HISS_T));
        s = 1 + 0.35 * p;
        roll = Math.sin(now * 31 + i * 7) * 0.06 * p;
        dxj = Math.sin(now * 47 + i * 3) * 0.03 * p;
      }
      const lu = (now - T.landAt[i]) / SQUASH_T;
      if (lu >= 0 && lu < 1) {
        const q = Math.sin(Math.PI * lu);
        sy = 1 - 0.25 * q;
        sx = 1 + 0.14 * q;
      }
      if (k.st === 'drop') yOff = DROP_H * Math.max(0, k.t) / DROP_T;
      const gone = k.st === 'gone';
      // 体 (カプセル・帯・口がね・圧力計) と ハンドル と 前の絵。
      if (!gone) {
        T.body.put(k.x + dxj, yOff, k.z, 0, 0, roll, sx * s, sy * s, s, 0, 1);
        // ハンドル: ready の時 2 秒に 1 回少し回る。
        let ang = 0;
        if (k.st === 'ready') {
          const ph = (now + i * 0.37) % 2;
          if (ph < 0.5) ang = 0.7 * Math.sin(Math.PI * ph / 0.5);
        }
        _e.set(0, 0, ang); _q.setFromEuler(_e);
        _m.compose(_p.set(k.x + dxj, 2.06 * s + yOff, k.z), _q, _s.set(s, s, s));
        T.handle.setMatrixAt(nH++, _m);
        // 前の絵 (白い丸と緑の手)。
        _q.identity();
        _m.compose(_p.set(k.x + dxj, 0.98 * s + yOff, 0.43 * s), _q, _s.set(s, s, s));
        T.decal.setMatrixAt(nD++, _m);
      }
      // 台。gone の間は 1 秒で小さくなって消える。
      let bs = 1;
      if (gone) bs = Math.max(0, 1 - (now - T.goneAt[i]) / GONE_SHRINK_T);
      if (bs > 0) {
        _q.identity();
        _m.compose(_p.set(k.x, yOff, k.z), _q, _s.set(bs, bs, bs));
        T.base.setMatrixAt(nB++, _m);
      }
      // 足もとの緑の点線の丸 (ゆっくり回る)。
      if (k.st === 'ready' || k.st === 'hiss') {
        _e.set(0, now * 0.5 + i * 1.1, 0); _q.setFromEuler(_e);
        _m.compose(_p.set(k.x, LAYERS.ally.y + 0.001, k.z), _q, _s.set(1, 1, 1));
        T.mark.setMatrixAt(nM++, _m);
      }
      // はじける広さの緑の円 (内側から満ちていく)。
      if (k.st === 'hiss') {
        const p = Math.min(1, Math.max(0, (now - T.hissAt[i]) / HISS_T));
        const sc = 2 * BLAST_R / 0.9375 * p;
        if (sc > 0.05) {
          _q.identity();
          _m.compose(_p.set(k.x, LAYERS.ally.y + 0.002, k.z), _q, _s.set(sc, 1, sc));
          T.fill.setMatrixAt(nF++, _m);
        }
      }
      // 白い空気の「ぽふ」(ready の時 2 秒に 1 つ)。
      if (k.st === 'ready' && nP < 12) {
        const ph = (now + i * 0.53) % 2;
        if (ph < 0.7) {
          const u = ph / 0.7;
          const sc = 0.05 + 0.15 * Math.sin(Math.PI * u);
          _q.identity();
          _m.compose(_p.set(k.x + 0.12 * u, 2.15 + yOff + 0.85 * u, k.z), _q, _s.set(sc, sc, sc));
          T.puff.setMatrixAt(nP++, _m);
        }
      }
      // 落下傘 (drop の間だけ)。
      if (k.st === 'drop') {
        _q.identity();
        _m.compose(_p.set(k.x, yOff + 2.15, k.z), _q, _s.set(1, 1, 1));
        T.chute.setMatrixAt(nC++, _m);
      }
    }
  }
  T.body.end();
  putIM(T.handle, nH); putIM(T.base, nB); putIM(T.decal, nD); putIM(T.puff, nP);
  putIM(T.mark, nM); putIM(T.fill, nF); putIM(T.chute, nC);
}