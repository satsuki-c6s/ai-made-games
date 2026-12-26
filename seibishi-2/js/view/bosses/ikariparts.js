// 大いかりの形と小道具 (043): build のときだけ作る geometry と色・くさりの道具。
// js/view/bosses/ikari.js (動き) と ikariheal.js (直った時の絵) が使う。
// 体は半径 1 で作り (Group に e.r = 2.2 を掛ける。前は +z)。いかりは実寸 (掛けない)。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { piece, join } from '../kit.js';
import { mergeGeoms } from '../geom.js';

export const D = Math.PI / 180;
export const TAU = Math.PI * 2;
export const EYE_X = -44 * D;      // 白目の上むきの傾き
export const GOLDEN = 2.399963;    // 紙ふぶき・水しぶきの散り方 (番号から決まる)
export const CONF_N = 90;
export const LEG_N = 6;
export const CHAIN_N = 14;         // くさりの玉
export const LINE_N = 15;          // たるんだ線の点
export const TRAIL_N = 16;         // ふりの尾の帯
export const TIP_D = 6.3;          // いかりの先までの距離 (sim の IKARI と同じ)

// 色 (頼みの表)。
export const C_THIGH = 0x2f7f8f;
export const C_SHIN = 0x3fa7b5;
export const C_FOOT = 0xffd9a0;
export const C_HULL = 0x1fa3b8;
export const C_BAND = 0xfff3d6;
export const C_FLOAT = 0xe8604c;
export const C_HEAD = 0xffc21f;
export const C_WHITE = 0xffffff;
export const C_PUPIL = 0x2a2230;
export const C_LID = 0xc98a00;
export const C_WINCH = 0x6b5a7a;
export const C_ARM = 0xff9f1c;
export const C_IRON = 0xdfe7ef;
export const C_TIP = 0xff3b30;
export const C_CHAIN = 0xaab4c2;
export const C_CHEEK = 0xffc9d2;   // うすい桃色のほっぺ
export const C_SPLASH = 0x9adcf0;  // 水しぶき・汗のしずく (水色)
export const C_DUST = 0x9a8468;    // 土けむり
export const C_CRACK = 0x5a3a22;   // 床のひび (濃い茶。黒ではない)
export const C_GREEN = 0x7ad46b;   // 「ここは安全」のうすい緑の点線

// 使い回しの一時変数 (毎コマ新品を作らない)。
export const _m = new THREE.Matrix4();
export const _q = new THREE.Quaternion();
export const _e = new THREE.Euler();
export const _p = new THREE.Vector3();
export const _s = new THREE.Vector3();
export const _c = new THREE.Color();
const _va = new THREE.Vector3();
const _vb = new THREE.Vector3();
const _vt = new THREE.Vector3();
const _vt2 = new THREE.Vector3();
const _zAxis = new THREE.Vector3(0, 0, 1);

// --- 足 (もも → すね → 吸盤の足先)。6 本は同じ形を置き換える。 ---
export function thighGeo() {
  return piece(new RoundedBoxGeometry(0.24, 0.24, 0.85, 2, 0.08), C_THIGH);
}
export function shinGeo() {
  return piece(new RoundedBoxGeometry(0.20, 0.95, 0.20, 2, 0.07), C_SHIN);
}
export function footGeo() {
  return piece(new THREE.CylinderGeometry(0.22, 0.25, 0.14, 12), C_FOOT);
}

// --- 体 ---
// 船のような胴 (球を横に広げた形。上は平ら)。
export function hullGeo() {
  return piece(new THREE.SphereGeometry(1, 20, 14), C_HULL,
    { at: [0, 1.05, 0], scale: [1.05, 0.62, 1.15] });
}
// 胴の帯 (20 角の円柱) + 赤い丸い浮き輪 4 つ。
export function bandGeo() {
  const parts = [
    piece(new THREE.CylinderGeometry(1.08, 1.08, 0.16, 20), C_BAND, { at: [0, 0.92, 0] }),
  ];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.4;
    parts.push(piece(new THREE.TorusGeometry(0.17, 0.075, 8, 14), C_FLOAT,
      { at: [Math.sin(a) * 1.10, 0.92, Math.cos(a) * 1.10], rot: [0, a, 0] }));
  }
  return join(parts);
}
// 運転席の頭 (丸い箱。丸み 0.25)。
export function headGeo() {
  return piece(new RoundedBoxGeometry(0.95, 0.62, 0.80, 2, 0.25), C_HEAD,
    { at: [0, 1.68, 0.10] });
}
// 白目 2 つ (ふちの線は付けない)。
export function whiteGeo() {
  const parts = [];
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? -1 : 1;
    parts.push(piece(new THREE.SphereGeometry(1, 14, 10), C_WHITE,
      { at: [s * 0.24, 1.92, 0.42], rot: [EYE_X, 0, 0], scale: [0.27, 0.30, 0.12] }));
  }
  return join(parts);
}
// ひとみ 2 つ (ふちの線は付けない)。原点は目のまん中 (ぐるぐる回す時に使う)。
export function pupilGeo() {
  const parts = [];
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? -1 : 1;
    parts.push(piece(new THREE.SphereGeometry(1, 12, 8), C_PUPIL,
      { at: [s * 0.21, 0, 0], rot: [EYE_X, 0, 0], scale: [0.13, 0.15, 0.07] }));
  }
  return join(parts);
}
// まぶた 2 つ (コロと同じ作り: 球の上の方だけ。まん中が低い。ふちの線は付けない)。
export function lidGeo() {
  const parts = [];
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? -1 : 1;
    parts.push(piece(
      new THREE.SphereGeometry(1, 16, 8, 0, TAU, 0, Math.PI * 0.40), C_LID,
      { at: [s * 0.24, 1.92, 0.42], rot: [EYE_X, 0, s * 16 * D], scale: [0.30, 0.31, 0.17] }));
  }
  return join(parts);
}
// 巻き上げ機 (横向きの円柱。黒いくさりが巻いてある)。
export function winchGeo() {
  const parts = [
    piece(new THREE.CylinderGeometry(0.26, 0.26, 0.7, 14), C_WINCH,
      { at: [0, 1.55, -0.62], rot: [0, 0, Math.PI / 2] }),
  ];
  for (let i = 0; i < 5; i++) {
    parts.push(piece(new THREE.TorusGeometry(0.27, 0.035, 6, 14), C_PUPIL,
      { at: [-0.24 + i * 0.12, 1.55, -0.62], rot: [0, Math.PI / 2, 0] }));
  }
  return join(parts);
}
// 腕 (くさりの出る所)。肩を原点に、前 (+z) へ 1.2・先に輪。上は group が回す。
export function armGeo() {
  return join([
    piece(new RoundedBoxGeometry(0.26, 0.26, 1.2, 2, 0.09), C_ARM, { at: [0, 0, 0.6] }),
    piece(new THREE.TorusGeometry(0.13, 0.045, 6, 12), C_ARM, { at: [0, 0, 1.28] }),
  ]);
}
// 直った時の顔: にっこりの弧 ⌒ 2 つ (太さは白目の半径の 0.28 倍) + うすい桃色のほっぺ。
// 目とほっぺなので、ふちの線は付けない。
export function happyArcGeo() {
  const parts = [];
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? -1 : 1;
    parts.push(piece(new THREE.TorusGeometry(0.16, 0.27 * 0.28, 6, 14, Math.PI), C_PUPIL,
      { at: [s * 0.24, 1.94, 0.56], rot: [EYE_X, 0, 0] }));
  }
  return join(parts);
}
export function cheekGeo() {
  const parts = [];
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? -1 : 1;
    parts.push(piece(new THREE.SphereGeometry(1, 10, 8), C_CHEEK,
      { at: [s * 0.46, 1.72, 0.44], scale: [0.14, 0.10, 0.06] }));
  }
  return join(parts);
}

// --- いかり (実寸。原点は下のつめのはし。前は +z) ---
// 太い棒 (0.32 角・高さ 2.0)・下に左右へ反った 2 本のつめ (先は三角)・上に横棒と輪。
// つめの先だけ赤。ふちの線は 0.09 (ikari.js が付ける)。
export function anchorGeo() {
  const parts = [
    piece(new THREE.BoxGeometry(0.32, 2.0, 0.32), C_IRON, { at: [0, 1.2, 0] }),
    piece(new THREE.CylinderGeometry(0.09, 0.09, 0.95, 8), C_IRON,
      { at: [0, 1.9, 0], rot: [0, 0, Math.PI / 2] }),
    piece(new THREE.TorusGeometry(0.17, 0.055, 6, 14), C_IRON, { at: [0, 2.28, 0] }),
  ];
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? -1 : 1;
    // つめ: 棒の下から外へ下りながら反る 2 区間 + 三角の先 (赤)。
    parts.push(piece(new THREE.BoxGeometry(0.20, 0.62, 0.20), C_IRON,
      { at: [s * 0.32, 0.05, 0], rot: [0, 0, -s * 2.36] }));
    parts.push(piece(new THREE.BoxGeometry(0.18, 0.50, 0.18), C_IRON,
      { at: [s * 0.70, -0.35, 0], rot: [0, 0, -s * 2.50] }));
    parts.push(piece(new THREE.ConeGeometry(0.15, 0.40, 4), C_TIP,
      { at: [s * 0.92, -0.62, 0], rot: [0, 0, -s * 2.50] }));
  }
  return join(parts);
}

// --- くさり ---
// くさりの玉 1 個の形 (銀の輪。InstancedMesh で 14 個置く)。
export function linkGeo() {
  return new THREE.TorusGeometry(0.16, 0.05, 6, 12);
}
// たるんだ線の 1 点を置く (A から B へ。 sag だけたわむ)。
function chainPoint(ax, ay, az, bx, by, bz, sag, u, out) {
  out.set(
    ax + (bx - ax) * u,
    ay + (by - ay) * u - sag * 4 * u * (1 - u),
    az + (bz - az) * u);
}
// くさりを 1 回更新する: 腕の先 (b.armTip の world) からいかりの輪 (ax, ay+2.35, az) へ。
// 玉 14 個 (InstancedMesh) とたるんだ線 (Line)。いかりの見え無い時は何もしない。
export function updateChain(b, ax, ay, az) {
  if (!b.anchorG.visible) {
    b.chainIM.visible = false;
    b.chainLine.visible = false;
    return;
  }
  b.armTip.getWorldPosition(_va);
  _vb.set(ax, ay + 2.35, az);
  const dist = _va.distanceTo(_vb);
  const sag = Math.min(1.3, Math.max(0.15, dist * 0.16));
  for (let i = 0; i < CHAIN_N; i++) {
    const u = (i + 0.5) / CHAIN_N;
    chainPoint(_va.x, _va.y, _va.z, _vb.x, _vb.y, _vb.z, sag, u, _vt);
    chainPoint(_va.x, _va.y, _va.z, _vb.x, _vb.y, _vb.z, sag,
      Math.min(1, u + 0.03), _vt2);
    _vt2.sub(_vt);
    if (_vt2.lengthSq() < 1e-8) _vt2.set(0, 0, 1);
    _q.setFromUnitVectors(_zAxis, _vt2.normalize());
    _m.compose(_vt, _q, _s.set(1, 1, 1));
    b.chainIM.setMatrixAt(i, _m);
  }
  b.chainIM.instanceMatrix.needsUpdate = true;
  b.chainIM.visible = true;
  const pa = b.chainLine.geometry.attributes.position;
  for (let i = 0; i < LINE_N; i++) {
    chainPoint(_va.x, _va.y, _va.z, _vb.x, _vb.y, _vb.z, sag,
      i / (LINE_N - 1), _vt);
    pa.setXYZ(i, _vt.x, _vt.y, _vt.z);
  }
  pa.needsUpdate = true;
  b.chainLine.visible = true;
}

// --- 床の物 ---
// tell の回る向きの矢印 (平らにした三角。先は +z に焼き込む)。
export function arrowGeo() {
  const g = new THREE.ConeGeometry(0.26, 0.7, 4);
  g.rotateX(Math.PI / 2);
  return g;
}
// slam の床のひび (濃い茶の星形。8 本の長いひび + 8 本の短いひび)。
export function crackGeo() {
  const list = [];
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Matrix4().makeRotationY((i / 8) * TAU);
    list.push({ g: new THREE.BoxGeometry(2.6, 0.03, 0.16), m });
    const m2 = new THREE.Matrix4()
      .makeRotationY((i / 8) * TAU + Math.PI / 8)
      .multiply(new THREE.Matrix4().makeTranslation(0.7, 0, 0));
    list.push({ g: new THREE.BoxGeometry(1.3, 0.03, 0.11), m: m2 });
  }
  return mergeGeoms(list);
}
// 「きらっ」の星 (先の 4 つの細い星。lastparts と同じ)。
export function starGeo() {
  return mergeGeoms([
    { g: new THREE.BoxGeometry(1, 0.12, 0.03) },
    { g: new THREE.BoxGeometry(1, 0.12, 0.03), m: new THREE.Matrix4().makeRotationZ(Math.PI / 2) },
  ]);
}

// --- 床の物と水色のしずく (build のときだけ scene に置く。ikari.js が使う) ---
// tell の当たる輪 (赤 35% + 白いふち)・回る向きの矢印 8 本・安全の点線の丸・
// swing の尾 (白から水色へうすくなる帯)・slam のひびと白い輪と土けむり・
// 出てくる時の水しぶき 14 個・stuck の汗のしずく 3 つ。
export function buildFloor(scene) {
  const im = (geo, mat, n) => {
    const m = new THREE.InstancedMesh(geo, mat, n);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false;
    m.visible = false;
    scene.add(m);
    return m;
  };
  const ringRed = new THREE.Mesh(new THREE.RingGeometry(1, 1.52, 48),
    new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.35, side: THREE.DoubleSide }));
  ringRed.name = 'ikRing';
  ringRed.rotation.x = -Math.PI / 2;
  ringRed.visible = false;
  scene.add(ringRed);
  const ringEdge = new THREE.Mesh(new THREE.RingGeometry(1.52, 1.60, 48),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
  ringEdge.name = 'ikRing';
  ringEdge.rotation.x = -Math.PI / 2;
  ringEdge.visible = false;
  scene.add(ringEdge);
  const arrows = im(arrowGeo(),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }), 8);
  // 「ここは安全」: 輪の内と外のうすい緑の点線の丸。
  const dp = [];
  for (let c = 0; c < 2; c++) {
    const rr = c === 0 ? 4.4 : 8.2;
    const N = 60;
    for (let i = 0; i < N; i++) {
      const a0 = (i / N) * TAU, a1 = a0 + (TAU / N) * 0.5;
      dp.push(Math.cos(a0) * rr, 0.03, Math.sin(a0) * rr,
        Math.cos(a1) * rr, 0.03, Math.sin(a1) * rr);
    }
  }
  const safeDashes = new THREE.LineSegments(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ color: C_GREEN, transparent: true, opacity: 0.7 }));
  safeDashes.geometry.setAttribute('position', new THREE.Float32BufferAttribute(dp, 3));
  safeDashes.visible = false;
  scene.add(safeDashes);
  // swing の尾 (白から水色へうすくなる太い帯。頂点色は build で一度だけ)
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position',
    new THREE.BufferAttribute(new Float32Array(TRAIL_N * 2 * 3), 3));
  trailGeo.setAttribute('color',
    new THREE.BufferAttribute(new Float32Array(TRAIL_N * 2 * 3), 3));
  const tc = trailGeo.attributes.color;
  for (let i = 0; i < TRAIL_N; i++) {
    _c.setHex(0xffffff).lerp(new THREE.Color(C_SPLASH), i / (TRAIL_N - 1));
    tc.setXYZ(i * 2, _c.r, _c.g, _c.b);
    tc.setXYZ(i * 2 + 1, _c.r, _c.g, _c.b);
  }
  const ti = [];
  for (let i = 0; i < TRAIL_N - 1; i++) {
    const a = i * 2;
    ti.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  trailGeo.setIndex(ti);
  const trail = new THREE.Mesh(trailGeo, new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, opacity: 0.55,
    side: THREE.DoubleSide, depthWrite: false }));
  trail.name = 'ikTrail';
  trail.frustumCulled = false;
  trail.visible = false;
  scene.add(trail);
  // slam: 床のひび (濃い茶の星形)・白い輪・土けむり 8 個。
  const crack = new THREE.Mesh(crackGeo(),
    new THREE.MeshBasicMaterial({ color: C_CRACK, transparent: true, opacity: 0.9 }));
  crack.name = 'ikCrack';
  crack.visible = false;
  scene.add(crack);
  const slamRing = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.0, 32),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
  slamRing.name = 'ikRing';
  slamRing.rotation.x = -Math.PI / 2;
  slamRing.visible = false;
  scene.add(slamRing);
  const dustIM = im(new THREE.SphereGeometry(1, 8, 6),
    new THREE.MeshBasicMaterial({ color: C_DUST, transparent: true, opacity: 0.5, depthWrite: false }), 8);
  // 水しぶきと汗のしずく (水色)。
  const dropMat = () => new THREE.MeshBasicMaterial({
    color: C_SPLASH, transparent: true, opacity: 0.8, depthWrite: false });
  const splashIM = im(new THREE.SphereGeometry(1, 8, 6), dropMat(), 14);
  const sweatIM = im(new THREE.SphereGeometry(1, 8, 6), dropMat(), 3);
  return { ringRed, ringEdge, arrows, safeDashes, trail, crack, slamRing, dustIM, splashIM, sweatIM };
}