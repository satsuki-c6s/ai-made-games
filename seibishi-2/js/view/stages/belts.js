// 動く床 (064): 部品倉庫のベルト 2 本の絵だけ。計算 (物を運ぶ) は js/sim/stages/soko.js。
// 帯: 濃い灰紫 #6b6478・はば 4・床より 0.06 高い。
// 模様: 1 メートルおきの横線 #7f7890 + 進む向きの大きな黄色い矢印 #ffd02e (くの字・
//   4 メートルおき・濃さ 90%)。texture の offset を本当の速さ (1 秒 3.2 メートル) で動かす。
// 両わきに白と水色の細い枠 (高さ 0.14)。5 メートルおきに回るローラーの頭 (灰の丸)。
// 上に乗っているねじと箱は、計算の場所のまま描く (sim が運ぶ為、一緒に動くの見える)。
// 毎コマ新しい物を作らない。
import * as THREE from 'three';
import { piece, join } from '../kit.js';

// js/sim/stages/soko.js の BELTS と同じ 2 本。
const BELTS = [
  { z: -9, w: 4, dir: 1, speed: 3.2, x0: -30, x1: 26 },    // 上: 右へ
  { z: 9, w: 4, dir: -1, speed: 3.2, x0: 30, x1: -26 },    // 下: 左へ
];
const TILE = 4;            // 模様の 1 まわり (メートル)
const C_BAND = 0x6b6478;   // 帯 (濃い灰紫)
const C_RAIL = 0xffffff;   // 枠 (白)
const C_RAIL2 = 0x9fd8ee;  // 枠の上 (水色)
const C_ROLL = 0x8d8798;   // ローラー (灰)
const C_DOT = 0x55505f;    // ローラーの点 (回りが分かる)

// 模様: 1 まわり = 4 メートル × 4 メートル。横線 (1 メートルごと) と
// くの字の矢印 (進む向き +x。濃さ 90%)。線はまわりでも途切れない様に、はしにも引く。
function beltTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.strokeStyle = '#7f7890';
  g.lineWidth = 7;
  for (let k = 0; k <= 4; k++) {
    const x = k * 64;
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke();
  }
  g.globalAlpha = 0.9;
  g.strokeStyle = '#ffd02e';
  g.lineWidth = 24;
  g.beginPath();
  g.moveTo(92, 44); g.lineTo(180, 128); g.lineTo(92, 212);
  g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function buildBelts(group) {
  const box = new THREE.BoxGeometry(1, 1, 1);
  const pieces = [];
  const planes = [];
  const rollPos = [];   // [x, z, x, z, ...]
  const rollW = [];     // 回りの速さ (rad/s。面の速さ = 床の速さ)
  for (let i = 0; i < BELTS.length; i++) {
    const b = BELTS[i];
    const lo = Math.min(b.x0, b.x1), hi = Math.max(b.x0, b.x1);
    const len = hi - lo, cx = (lo + hi) / 2;
    // 帯 (床より 0.06 高い)。
    pieces.push(piece(box, C_BAND, { at: [cx, 0.03, b.z], scale: [len, 0.06, b.w] }));
    // 枠: 白 (した 0.09) + 水色 (した 0.05)。はば 0.16・高さは 0.14。
    for (const s of [-1, 1]) {
      const z = b.z + s * (b.w / 2 + 0.1);
      pieces.push(piece(box, C_RAIL, { at: [cx, 0.045, z], scale: [len, 0.09, 0.16] }));
      pieces.push(piece(box, C_RAIL2, { at: [cx, 0.115, z], scale: [len, 0.05, 0.16] }));
      for (let x = lo + 2.5; x <= hi; x += 5) {
        rollPos.push(x, z);
        rollW.push((b.dir * b.speed) / 0.13);
      }
    }
    // 模様 の plane (offset を動かして流す)。 repeat は向きに合わせて反転する。
    const tex = beltTexture();
    tex.repeat.set((len / TILE) * b.dir, 1);
    const pg = new THREE.PlaneGeometry(len, b.w);
    pg.rotateX(-Math.PI / 2);
    const pm = new THREE.Mesh(pg,
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    pm.position.set(cx, 0.065, b.z);
    pm.renderOrder = 1;
    group.add(pm);
    planes.push(pm);
  }
  const mesh = new THREE.Mesh(join(pieces), new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.receiveShadow = true;
  group.add(mesh);
  // ローラーの頭: 灰の丸 + 小さい濃い点 (回りが分かる)。InstancedMesh。
  const cyl = new THREE.CylinderGeometry(0.13, 0.13, 0.2, 10);
  cyl.rotateX(Math.PI / 2);            // 軸を z へ
  const dot = new THREE.BoxGeometry(0.055, 0.055, 0.22);
  dot.translate(0.075, 0.075, 0);
  const rgeo = join([piece(cyl, C_ROLL, {}), piece(dot, C_DOT, {})]);
  const im = new THREE.InstancedMesh(rgeo,
    new THREE.MeshLambertMaterial({ vertexColors: true }), rollW.length);
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  im.frustumCulled = false;
  group.add(im);
  return { planes, rollers: im, rollPos, rollW };
}

// 使い回しの一時変数 (毎コマ新品を作らない)。
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s1 = new THREE.Vector3(1, 1, 1);

export function syncBelts(T, sim, now) {
  // 模様を本当の速さで流す (進む向きは repeat の符号で決まる為、offset は同じ式で良い)。
  for (let i = 0; i < T.planes.length; i++) {
    T.planes[i].material.map.offset.x = (-(BELTS[i].speed * now) / TILE) % 1;
  }
  // ローラーの回り (面の速さ = 床の速さ)。
  const im = T.rollers;
  for (let i = 0; i < T.rollW.length; i++) {
    _e.set(0, 0, T.rollW[i] * now);
    _q.setFromEuler(_e);
    _p.set(T.rollPos[i * 2], 0.13, T.rollPos[i * 2 + 1]);
    _m.compose(_p, _q, _s1);
    im.setMatrixAt(i, _m);
  }
  im.instanceMatrix.needsUpdate = true;
}
