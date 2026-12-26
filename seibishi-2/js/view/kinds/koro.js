// コロの絵 (006・009c・041・041a)。絵本のような姿: 朱色の玉ににらむ目が 1 つ・頭の上に回る金色のねじ。
// 半径 1 の大きさで作り (前は +z)、描く時に e.r を掛ける。
// 動き: はねて左右にかたむきながら走る (p = now × 11 × V.w + e.id × 1.7)。
// 041: e.march のある敵 (大行進) は、はね方を now と行の番号だけでそろえる
//   (行ごとに少しずれて、波のように見える)。向きは進む方・足を大きく上げる。
// 041a: おまつりの行列のかたち。
//   帽子は横に広い「しまの丸いつば」 (半径 0.62・厚さ 0.10)。上の面はまん中から
//   外へ 12 に分けて赤と白を交互に (頂点色)。上から見るとねじのまわりに赤白の輪。
//   旗の布はカメラの方へ 50 度たおして (上から面が見える)、1 行目は全部の列が
//   持つ (黄色い布)。5 行ごとに両はしの 2 体も持つ (水色の布)。歩きに 8 度ゆれる。
//   1 行目のまん中の 2 体は太鼓を持つ (足音に合わせて 0.06 はねる)。
// 041b: 旗の布は PlaneGeometry(1.0, 0.66) を rotateX(-0.9) で寝かせて棒の先 (高さ 1.7)
//   に置く (両面を描く)。行進の向き (dir 1 / -1) に関わらず布の面はいつもカメラの方
//   (手前の上) を向く — 体と一緒に回さない (行列に yaw を入れない)。
//   帽子のつばは半径 0.78 (体の大きさ × 0.78)・白 #fffaf0・外のはしにうすい黄のふち。
// 041c: 旗を頭の上へ高く上げる。棒の高さ 3.4 (前は 1.7 で頭のねじ 2.1 にかくれていた)、
//   布は 1.15 × 0.78・まん中の高さ 3.05。棒は体の右ではなく体のまん中のすぐ後ろ
//   (後ろへ 0.35) に立て、布は棒の右へ出す。1 行目の旗と 5 行ごとの両はしの
//   水色の旗が、頭の上に並んで見える。
import * as THREE from 'three';
import { piece, join, lineParts, toon, Batch } from '../kit.js';
import { putBolt, boltLift, BOLT_SPIN } from './bolt.js';
import { hitFlash } from './flash.js';

// 使い回しの一時変数 (帽子と旗の行列用。毎コマ新品を作らない)。
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

// id ごとのばらつき (kinds の vary と同じ: 大きさと動きのテンポ)。
// 5 周目: s 0.84〜1.16・w 0.8〜1.2・y ±0.12 ラジアン。決定的で毎コマ同じ。
// A14: 毎コマ新品を返さず、使い回しの V に書き込んで返す。
const V = { s: 1, w: 1, y: 0, a: 0 };
function vary(e) {
  let t = (Math.imul(e.id + 1, 2654435761) >>> 0);
  t = (t ^ (t >>> 13)) >>> 0;
  const a = (t % 997) / 997;
  t = (Math.imul(t ^ 0x9e3779b9, 668265263) >>> 0);
  t = (t ^ (t >>> 16)) >>> 0;
  const b = (t % 997) / 997;
  t = (Math.imul(t ^ 0x85ebca6b, 27987961) >>> 0);
  t = (t ^ (t >>> 15)) >>> 0;
  const c = (t % 997) / 997;
  V.s = 0.84 + 0.32 * a;
  V.w = 0.8 + 0.4 * b;
  V.y = (a - 0.5) * 0.24;
  V.a = c;
  return V;
}

const D = Math.PI / 180;
const EYE_X = -46 * D;      // 目が上むきの傾き (白目・ひとみ・まぶた)

// 体の parts (半径 1。前は +z)。happy: にっこり目 (021a。ひとみ・光・まぶた没有し、
// 白目の上に下向きの弧 ⌒ と、うすい桃色のほっぺ 2 つ)。
// 027: 小さい部品 (白目・ひとみ・光・まぶた・びょう) は分け方を荒くし、
// ふちの元には入れないように line: false を付けた。体と腹の帯だけが残る。
function bodyParts(happy) {
  const parts = [
    // 体: 朱色の玉 (縦だけ少し平たい)。ふちの元になる大きい部品。
    piece(new THREE.SphereGeometry(1, 12, 8), 0xf2553d,
      { at: [0, 1.18, 0], scale: [1, 0.94, 1] }),
    // 腹の帯 (小さい帯なのでふちの元には入れない)。
    piece(new THREE.CylinderGeometry(1.02, 1.02, 0.2, 10), 0xb8321f,
      { at: [0, 0.86, 0], line: false }),
    // 白目 (大きな 1 つ)。
    piece(new THREE.SphereGeometry(1, 8, 6), 0xffffff,
      { at: [0, 1.80, 0.60], rot: [EYE_X, 0, 0], scale: [0.60, 0.60, 0.20], line: false }),
  ];
  if (happy) {
    // にっこり目: 白目の上に下向きの弧 (⌒)。
    parts.push(piece(new THREE.TorusGeometry(0.32, 0.10, 6, 14, Math.PI), 0x2a2230,
      { at: [0, 1.83, 0.85], rot: [-46 * D, 0, 0] }));
    // ほっぺ: 目の外側の下に、うすい桃色の平たい玉 (目の R の 0.55 倍)。
    parts.push(piece(new THREE.SphereGeometry(1, 10, 8), 0xffb3c4,
      { at: [-0.66, 1.46, 0.60], scale: [0.33, 0.33, 0.11] }));
    parts.push(piece(new THREE.SphereGeometry(1, 10, 8), 0xffb3c4,
      { at: [0.66, 1.46, 0.60], scale: [0.33, 0.33, 0.11] }));
  } else {
    // ひとみ。
    parts.push(piece(new THREE.SphereGeometry(1, 8, 5), 0x2a2230,
      { at: [0, 1.90, 0.74], rot: [EYE_X, 0, 0], scale: [0.30, 0.32, 0.12], line: false }));
    // 光 (白いつぶ)。
    parts.push(piece(new THREE.SphereGeometry(1, 5, 4), 0xffffff,
      { at: [-0.13, 2.05, 0.74], scale: 0.09, line: false }));
    // まぶた (球の上の方だけ。白目と同じ場所・同じ向きに重ねて、
    // 白目の上の 3 分の 1 をおおい、にらんでいる目に見せる)。
    parts.push(piece(new THREE.SphereGeometry(1, 8, 4, 0, Math.PI * 2, 0, Math.PI * 0.40), 0xb8321f,
      { at: [0, 1.80, 0.60], rot: [EYE_X, 0, 0], scale: [0.68, 0.68, 0.34], line: false }));
  }
  // 腹の帯のびょう 6 つ (半径 0.09 の球。帯の上を同じ間で)。
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    parts.push(piece(new THREE.SphereGeometry(0.09, 4, 3), 0xffd9a0,
      { at: [Math.sin(a) * 1.02, 0.86, Math.cos(a) * 1.02], line: false }));
  }
  return parts;
}

// 体の束の geometry。ふちの元は体 (line: false を除いた大きい部品) だけ。
function bodyGeo() {
  return join(bodyParts(false));
}
function bodyLineGeo() {
  return lineParts(bodyParts(false));
}

// 足の束の geometry (箱 1 つ。左右の束はここから 2 体分置く)。
function legGeo() {
  return piece(new THREE.BoxGeometry(0.46, 0.30, 0.66), 0x5b2a3a);
}

// 帽子 (041a → 041b): 横に広い「しまの丸いつば」 (半径 0.78 = 体の大きさ × 0.78・
// 厚さ 0.10)。高さは頭のねじの付け根。上の面をまん中から外へ 12 に分けて
// (同じはば)、赤 #ff5a4a を 6 つ・白 #fffaf0 を 6 つ交互に (ピザの切り方)。
// つばの外のはしに、うすい黄 #ffe9a8 の細いふち (1 本の torus)。
// 頂点色なので material は toon のまま 1 つ。黄色い玉は無い。
// つくった物の下 (つば) が y = 0 の所にあり、頭のねじのすぐ下にかぶる。
const HAT_R = 0.78, HAT_T = 0.10;
const HAT_RED = 0xff5a4a, HAT_WHITE = 0xfffaf0;
function hatGeo() {
  const parts = [];
  // 側面 (厚さ 0.10 の薄い円柱の壁。上と下は開ける)。
  parts.push(piece(new THREE.CylinderGeometry(HAT_R, HAT_R, HAT_T, 24, 1, true), HAT_RED,
    { at: [0, HAT_T / 2, 0], line: false }));
  // 上の面: 12 切れ (同じはば。赤 6・白 6 交互)。丸い面を X 軸のまわりに -90 度回して上むきにする。
  for (let i = 0; i < 12; i++) {
    parts.push(piece(new THREE.CircleGeometry(HAT_R, 3, (i / 12) * Math.PI * 2, Math.PI * 2 / 12),
      i % 2 === 0 ? HAT_RED : HAT_WHITE,
      { at: [0, HAT_T, 0], rot: [-Math.PI / 2, 0, 0], line: false }));
  }
  // つばの外のはし: うすい黄 #ffe9a8 の細いふち (横に寝かした torus)。
  parts.push(piece(new THREE.TorusGeometry(HAT_R, 0.014, 6, 28), 0xffe9a8,
    { at: [0, HAT_T, 0], rot: [-Math.PI / 2, 0, 0], line: false }));
  return join(parts);
}

// 旗 (041a → 041b → 041c): 棒の高さ 3.4・太さ 0.07 (041c: 前は 1.7 で、頭のねじ
//   2.1 より低くてとなりのコロの頭にかくれていた)。布は PlaneGeometry(1.15, 0.78) を
//   rotateX(-0.9) で寝かせて (面が上とカメラの方を向く) 棒の右へ出す。布のまん中の
//   高さは 3.05 (頭のねじ 2.1 よりずっと上)。
//   上から見て黄色い四角とまん中の白い歯車がはっきり見える (material は DoubleSide)。
//   赤いふち (薄い板) は布のうしろ。布の色は引数で受け取る
//   (1 行目は黄色 #ffd02e・5 行ごと両はしは水色 #45b8e0)。
//   041b: 布の面は体と一緒に回らない (draw の行列に yaw を入れない)。
//   行進の向きが dir 1 でも -1 でも、布の面はいつもカメラの方 (手前の上) を向く。
// 棒的下 (y = 0) に作り、持つ手の所に置く。
const FLAG_TILT = -0.9;   // 布の傾き (ラジアン。rotateX に焼き込む。X 軸のまわり)
const CLOTH_X = 0.625;   // 布の中心 (棒の右へ出す。左のはしは棒のすぐ右)
const CLOTH_Y = 3.05;    // 布の中心の高さ (041c: 頭のねじ 2.1 より上へ)
// 布の面上の部品を置くための一時変数と道具 (build のときだけ使う)。
const _ftm = new THREE.Matrix4().makeRotationX(FLAG_TILT);
const _ftq = new THREE.Quaternion().setFromEuler(new THREE.Euler(FLAG_TILT, 0, 0));
const _fe = new THREE.Euler();
const _fq = new THREE.Quaternion();
const _fv = new THREE.Vector3();
// clothPiece: 布の面の上の部品。(du, dv, dw) は布の面の座標 (布の中心の相対)。
// rot は布の面の枠での回り。位置と回きの両方に布の傾き (-0.9 ラジアン) を掛ける。
function clothPiece(geo, color, du, dv, dw, rot) {
  _fv.set(du, dv, dw).applyMatrix4(_ftm);
  _fq.setFromEuler(_fe.set(rot[0], rot[1], rot[2], 'XYZ'));
  _fq.premultiply(_ftq);
  _fe.setFromQuaternion(_fq, 'XYZ');
  return piece(geo, color, {
    at: [CLOTH_X + _fv.x, CLOTH_Y + _fv.y, _fv.z],
    rot: [_fe.x, _fe.y, _fe.z], line: false,
  });
}
function flagGeo(cloth) {
  const parts = [];
  // 棒 (高さ 3.4・太さ 0.07 = 半径 0.035)。
  parts.push(piece(new THREE.CylinderGeometry(0.035, 0.035, 3.4, 6), 0xdad4c8,
    { at: [0, 1.7, 0], line: false }));
  // 赤いふち (布の少し大きい薄い板を、布のうしろに重ねる)。
  parts.push(clothPiece(new THREE.BoxGeometry(1.25, 0.88, 0.024), 0xe8452c,
    0, 0, -0.02, [0, 0, 0]));
  // 布 (1.15 × 0.78): PlaneGeometry を rotateX(-0.9) で寝かせて、棒の右 (高さ 3.05) に置く。
  const clothGeo = new THREE.PlaneGeometry(1.15, 0.78);
  clothGeo.rotateX(FLAG_TILT);
  parts.push(piece(clothGeo, cloth, { at: [CLOTH_X, CLOTH_Y, 0], line: false }));
  // まん中の白い歯車: 丸い台と 6 つの歯。
  parts.push(clothPiece(new THREE.CylinderGeometry(0.15, 0.15, 0.024, 12), 0xffffff,
    0, 0, 0.024, [Math.PI / 2, 0, 0]));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    parts.push(clothPiece(new THREE.BoxGeometry(0.10, 0.06, 0.02), 0xffffff,
      Math.cos(a) * 0.19, Math.sin(a) * 0.19, 0.024, [0, 0, a]));
  }
  return join(parts);
}

// 小さな太鼓 (041a): 1 行目のまん中の 2 体がおなかの前に持つ。
// 円柱 (半径 0.32)・赤と白・上の面はクリーム色。足音に合わせて 0.06 はねる。
function drumGeo() {
  return join([
    piece(new THREE.CylinderGeometry(0.32, 0.32, 0.34, 14), 0xe8452c,
      { at: [0, 0.17, 0], line: false }),
    piece(new THREE.CylinderGeometry(0.335, 0.335, 0.10, 14), 0xffffff,
      { at: [0, 0.17, 0], line: false }),
    piece(new THREE.CylinderGeometry(0.32, 0.32, 0.03, 14), 0xfff6df,
      { at: [0, 0.355, 0], line: false }),
  ]);
}

// にっこりした体 (021a): 足も同じ形に一緒に小さくなるよう 1 つの形にする。
function happyGeo() {
  const parts = bodyParts(true);
  parts.push(piece(new THREE.BoxGeometry(0.46, 0.30, 0.66), 0x5b2a30,
    { at: [-0.46, 0.15, 0] }));
  parts.push(piece(new THREE.BoxGeometry(0.46, 0.30, 0.66), 0x5b2a30,
    { at: [0.46, 0.15, 0] }));
  return join(parts);
}

export default {
  id: 'koro',
  happyGeo,

  build(scene) {
    // 041: 大行進で 264 体 + 普通の敵も同時に出现するので、束の上限を 300 に上げる
    //   (足は 1 体 2 本なので 600)。帽子は 1 つの InstancedMesh。
    // 041a: 旗は布の色ごとに 1 つ (黄色い布・水色の布)。太鼓も 1 つの InstancedMesh。
    //   描き call は帽子 + 旗 2 + 太鼓 = 4 (前は 2)。+2 の増え。
    // 027: 影は体の束だけが落とす (足は落とさない)。ふちの線は体だけの形から。
    // 041b: 旗の材料は DoubleSide (布は plane なので、うしろから見ても面が出る)。
    const flagMat = toon().clone();
    flagMat.side = THREE.DoubleSide;
    const hat = new THREE.InstancedMesh(hatGeo(), toon(), 300);
    const flagY = new THREE.InstancedMesh(flagGeo(0xffd02e), flagMat, 64);
    const flagB = new THREE.InstancedMesh(flagGeo(0x45b8e0), flagMat, 64);
    const drum = new THREE.InstancedMesh(drumGeo(), toon(), 8);
    for (const m of [hat, flagY, flagB, drum]) m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    hat.count = 0; hat.frustumCulled = false; hat.visible = false;
    flagY.count = 0; flagY.frustumCulled = false; flagY.visible = false;
    flagB.count = 0; flagB.frustumCulled = false; flagB.visible = false;
    drum.count = 0; drum.frustumCulled = false; drum.visible = false;
    scene.add(hat); scene.add(flagY); scene.add(flagB); scene.add(drum);
    return {
      body: new Batch(scene, bodyGeo(), { lineGeo: bodyLineGeo(), max: 300 }),
      legs: new Batch(scene, legGeo(), { max: 600, shadow: false }),
      hat, flagY, flagB, drum, hatN: 0, flagYN: 0, flagBN: 0, drumN: 0, marchCols: 0,
    };
  },

  begin(b) { b.body.begin(); b.legs.begin(); b.hatN = 0; b.flagYN = 0; b.flagBN = 0; b.drumN = 0; },

  draw(b, e, now, sim) {
    vary(e);
    const hit = e.hitT > 0;
    const s = e.r * V.s * (hit ? 1.15 : 1);   // 当たった時は 1.15 倍膨らむ
    // 029c: 体の白光りは 当たってから 0.05 秒だけ (hitT 0.08 → 0.03)。
    //   続けて当たっても 1 秒に 4 回まで (hitFlash)。
    const flash = hit && e.hitT > 0.03 && hitFlash(e, now) ? 1 : 0;
    const tint = 0.94 + 0.12 * V.a;           // 色のばらつき 0.94〜1.06
    const jp = e.jetT > 0 ? -0.52 * Math.min(1, e.jetT / 0.12) : 0;   // 037: 押されたら後ろへ 30 度
    // 041: 行進の敵は主人公を追わない。向きは進む方 (dir = 1 で +z へ)。
    const m = e.march;
    const yaw = m != null ? (m.dir > 0 ? 0 : Math.PI)
      : Math.atan2(sim.player.x - e.x, sim.player.z - e.z);
    const fx = Math.sin(yaw), fz = Math.cos(yaw);   // 前 (+z の向き)
    // 041: 行進のはね方は now と行の番号だけで決める (行ごとに 0.55 ずれて波的样子)。
    const p = m != null ? now * 11 + m.row * 0.55 : now * 11 * V.w + e.id * 1.7;
    const sp = Math.sin(p), cp = Math.cos(p);

    // 体: はねて (|sin p|)、左右にかたむき (roll)、前にかがむ (pitch 0.12)。
    const bob = Math.abs(sp) * 0.22 * e.r;
    b.body.put(e.x, bob, e.z,
      yaw, 0.12 + jp, sp * 0.17, s, s, s, flash, tint);

    // ねじ: 頭の上 (0, 2.10, −0.28)・後ろへ 16 度・大きさ 0.95 (はねとかたむきと一緒に動く)。
    const lift = boltLift(now, e, 0.95 * s);
    putBolt(b.bolt, e.x - 0.28 * fx * s, bob + 2.10 * s + lift, e.z - 0.28 * fz * s,
      yaw, 0.12 + jp - 16 * D, sp * 0.17, 0.95 * s, now * BOLT_SPIN);

    // 足: 左が sin p・右が -sin p で前後に、上に持ち上がる。
    // 041: 行進の時は前后と上げを大きくする (まっすぐ行進する姿)。
    const swing = m != null ? 0.55 : 0.42;
    const liftUp = m != null ? 0.55 : 0.24;
    for (let i = 0; i < 2; i++) {
      const dir = i === 0 ? sp : -sp;
      const lift = i === 0 ? Math.max(0, cp) : Math.max(0, -cp);
      const side = i === 0 ? -0.46 : 0.46;
      b.legs.put(
        e.x + fz * side * s + fx * dir * swing * e.r,
        0.16 * s + lift * liftUp * e.r,
        e.z - fx * side * s + fz * dir * swing * e.r,
        yaw, 0, 0, s, s, s, flash, tint);
    }

    // 041a: 帽子・旗・太鼓 (はねと一緒に動く)。
    if (m != null) {
      // 列の数を控えておく (はたの両はしと太鼓に要る。出来事は行進より先に終わる事が
      // ある為、 event が無い時でも控えた数で続ける)。
      const ev = sim.event;
      if (ev != null && ev.id === 'march' && ev.cols > 0) b.marchCols = ev.cols;
      const cols = b.marchCols;
      // 帽子: 頭のねじのすぐ下 (はねと一緒に動く)。
      _e.set(-0.10, yaw, 0);
      _q.setFromEuler(_e);
      _p.set(e.x + fx * 0.10 * s, bob + 1.98 * s, e.z + fz * 0.10 * s);
      _s.set(s, s, s);
      _m.compose(_p, _q, _s);
      if (b.hatN < 300) { b.hat.setMatrixAt(b.hatN, _m); b.hatN++; }
      // 旗: 1 行目は全部の列が持つ (黄色い布)。5 行ごとに両はしの 2 体も持つ
      //   (水色の布)。歩きに合わせて左右に 8 度ゆれる。
      const isRow0 = m.row === 0;
      const isEdge = cols > 0 && m.row > 0 && m.row % 5 === 0 &&
        (m.col === 0 || m.col === cols - 1);
      if (isRow0 || isEdge) {
        // 041b: 布の面は体と一緒に回さない (yaw を入れない)。dir が 1 でも -1 でも
        //   布の面はいつもカメラの方 (手前の上) を向く。歩きに合わせて 8 度だけゆれる。
        // 041c: 棒は体の右ではなく、体のまん中のすぐ後ろ (進む方の後ろへ 0.35) に立てる。
        _e.set(0, 0, 8 * D * sp);
        _q.setFromEuler(_e);
        _p.set(e.x - fx * 0.35 * s, 0.55 * s, e.z - fz * 0.35 * s);
        _s.set(s, s, s);
        _m.compose(_p, _q, _s);
        if (isRow0) {
          if (b.flagYN < 64) { b.flagY.setMatrixAt(b.flagYN, _m); b.flagYN++; }
        } else if (b.flagBN < 64) { b.flagB.setMatrixAt(b.flagBN, _m); b.flagBN++; }
      }
      // 太鼓: 1 行目のまん中の 2 体がおなかの前に持つ。足音 (0.24 秒ごと) に合わせて
      //   0.06 はねる。
      if (isRow0 && cols > 0 && b.drumN < 8 &&
        (m.col === cols / 2 - 1 || m.col === cols / 2)) {
        const hop = 0.06 * Math.abs(Math.sin(now * Math.PI / 0.24));
        _e.set(0, yaw, 0);
        _q.setFromEuler(_e);
        _p.set(e.x + fx * 0.95 * s, bob + 0.72 * s + hop, e.z + fz * 0.95 * s);
        _s.set(s, s, s);
        _m.compose(_p, _q, _s);
        b.drum.setMatrixAt(b.drumN, _m);
        b.drumN++;
      }
    }
  },

  end(b) {
    b.body.end(); b.legs.end();
    b.hat.count = b.hatN;
    b.hat.visible = b.hatN > 0;
    b.hat.instanceMatrix.needsUpdate = true;
    b.flagY.count = b.flagYN;
    b.flagY.visible = b.flagYN > 0;
    b.flagY.instanceMatrix.needsUpdate = true;
    b.flagB.count = b.flagBN;
    b.flagB.visible = b.flagBN > 0;
    b.flagB.instanceMatrix.needsUpdate = true;
    b.drum.count = b.drumN;
    b.drum.visible = b.drumN > 0;
    b.drum.instanceMatrix.needsUpdate = true;
  },
};