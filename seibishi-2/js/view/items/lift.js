// フォークリフトの車体の絵 (053a): S.ride (052) がある間だけ見える。
//   車体: 前は +z・まん中の下が原点。黄色い本体 + 横の帯 + 後ろのおもり +
//     座席と背もたれ + ハンドル (前へ 40 度) + 屋根のわく (柱 4 本と上は
//     わくだけ。板を張らないので上から主人公の頭が見える) + 前の柱 2 本 +
//     つめの台 (黄と黒のななめのしま) + つめ 2 本 (先を細く) +
//     車輪 4 つ (回る。まん中に黄の丸) + 上の回る灯り。
//   ふち: 主人公と同じ二重 (内 #2a2230 の 0.05 + 外 白の 0.09。味方の印)。
//   乗っている時: 進む向きへ向く。走ると 0.03 の細かいゆれ・曲がると外へ 7 度。
//     車輪が回り、後ろの轮胎から丸い土けむりと床に薄いタイヤのあと (0.8 秒で消える)。
//     残り 2 秒で灯りがゆっくり点滅 (1 秒に 2 回)。
//     速さの線: 画面の左右のふちに白い細い線がゆっくり流れる (濃さ 25%)。
//   取った時: 上 5 メートルから 0.25 秒で「どすん」と降りてくる・床に白い輪。
//     主人公も一緒に降りてくる (player.js の pOff)。
//   終わる時: 車体が 0.3 秒で「ぽん」小さくなって消え、主人公がぴょんと降りる。
// 毎コマ新しい物を作らない。InstancedMesh は build のとき 1 回だけ作る。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { piece, join, shell, toon, lineMat } from '../kit.js';
import { LAYERS, useLayer } from '../layers.js';

const C_BODY = 0xffb21a;    // 車体 (黄)
const C_BAND = 0xfff3d6;    // 横の帯と屋根のわく (クリーム)
const C_WEIGHT = 0x4a4458;  // 後ろのおもりと前の柱 (濃い紫灰)
const C_SEAT = 0x7b3f2a;    // 座席 (茶)
const C_DARK = 0x2a2230;    // ハンドル・しま・車輪
const C_YELLOW = 0xffd02e;  // つめの台と車輪の丸 (黄)
const C_FORK = 0xd5dbe3;    // つめ (銀)
const C_BEACON = 0xff8a1f;  // 回る灯り (橙)
const C_BEACON_OFF = 0x8a4a12;   // 灯りの暗い方
const C_DUST = 0x6f695e;    // 土けむり (主人公の足もとと同じ色)
const C_DUSTFADE = 0xb7b0a4;     // 土けむり・タイヤのあとが薄くなる色
const D2 = Math.PI / 180;
const DROP_H = 5;           // 取った時の落下の高さ
const DROP_T = 0.25;        // 落下の秒
const END_T = 0.3;          // 終わって小さくなる秒
const HOP_T = 0.35;         // 主人公が降りる時の「ぴょん」の秒
const HOP_H = 0.35;         // ぴょんの高さ
const WHEEL_R = 0.31;       // 車輪の半径 (回る速さの計算)
const TILT = 7 * D2;        // 曲がると外へかたむく角
const WIG = 0.03;           // 走っている時の細かいゆれ
const DUST_N = 10;          // 土けむりの粒
const MARK_N = 14;          // タイヤのあとの数
const MARK_T = 0.8;         // タイヤのあとが消える秒
const DUST_T = 0.45;        // 土けむりの粒の寿命
// 車輪 4 つの場所 (まん中の下を原点。前は +z)。後ろ 2 つ (添え字 2・3) から土けむり。
const WHEELS = [
  [-0.64, 0.31, 0.50], [0.64, 0.31, 0.50],
  [-0.64, 0.31, -0.62], [0.64, 0.31, -0.62],
];

// 外側の白いふち (主人公と同じ。味方の印)。共用材料は変えない。
const whiteLine = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide });

// 使い回しの一時変数 (毎コマ新品を作らない)。
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const colBeacon = new THREE.Color(C_BEACON);
const colBeaconOff = new THREE.Color(C_BEACON_OFF);
const colDust = new THREE.Color(C_DUST);
const colMark = new THREE.Color(C_DARK);
const colFade = new THREE.Color(C_DUSTFADE);

export function buildLift(group) {
  const B = {};
  B.group = new THREE.Group();
  B.group.rotation.order = 'YXZ';
  B.group.visible = false;
  group.add(B.group);

  // 静かな車体 (全部を 1 つの geometry に。ふちは内 0.05 + 外 0.09 の 2 枚)。
  const parts = [
    // 車体と横の帯。
    piece(new RoundedBoxGeometry(1.25, 0.55, 1.50, 2, 0.08), C_BODY, { at: [0, 0.55, -0.10] }),
    piece(new THREE.BoxGeometry(1.27, 0.12, 1.52), C_BAND, { at: [0, 0.50, -0.10] }),
    // 後ろのおもり。
    piece(new RoundedBoxGeometry(1.20, 0.52, 0.45, 2, 0.07), C_WEIGHT, { at: [0, 0.74, -0.82] }),
    // 座席と背もたれ。
    piece(new RoundedBoxGeometry(0.60, 0.14, 0.50, 1, 0.05), C_SEAT, { at: [0, 0.90, -0.28] }),
    piece(new RoundedBoxGeometry(0.60, 0.46, 0.12, 1, 0.05), C_SEAT, { at: [0, 1.12, -0.52] }),
    // ハンドル (輪 半径 0.17・太さ 0.035。手前へ 40 度)。
    piece(new THREE.TorusGeometry(0.17, 0.035, 8, 20), C_DARK,
      { at: [0, 1.12, 0.22], rot: [-40 * D2, 0, 0] }),
    // 屋根のわく: 柱 4 本 (半径 0.04・高さ 1.25) と上の四角いわく (太さ 0.08)。
    piece(new THREE.CylinderGeometry(0.04, 0.04, 1.25, 8), C_BAND, { at: [-0.54, 1.45, 0.40] }),
    piece(new THREE.CylinderGeometry(0.04, 0.04, 1.25, 8), C_BAND, { at: [0.54, 1.45, 0.40] }),
    piece(new THREE.CylinderGeometry(0.04, 0.04, 1.25, 8), C_BAND, { at: [-0.54, 1.45, -0.62] }),
    piece(new THREE.CylinderGeometry(0.04, 0.04, 1.25, 8), C_BAND, { at: [0.54, 1.45, -0.62] }),
    piece(new THREE.BoxGeometry(1.16, 0.08, 0.08), C_BAND, { at: [0, 2.08, 0.40] }),
    piece(new THREE.BoxGeometry(1.16, 0.08, 0.08), C_BAND, { at: [0, 2.08, -0.62] }),
    piece(new THREE.BoxGeometry(0.08, 0.08, 1.02), C_BAND, { at: [-0.54, 2.08, -0.11] }),
    piece(new THREE.BoxGeometry(0.08, 0.08, 1.02), C_BAND, { at: [0.54, 2.08, -0.11] }),
    // 前の柱 2 本 (マスト)。
    piece(new THREE.BoxGeometry(0.11, 1.70, 0.13), C_WEIGHT, { at: [-0.38, 0.95, 0.80] }),
    piece(new THREE.BoxGeometry(0.11, 1.70, 0.13), C_WEIGHT, { at: [0.38, 0.95, 0.80] }),
    // つめの台 (黄)。黒のななめのしまは下の for で足す。
    piece(new THREE.BoxGeometry(1.30, 0.36, 0.10), C_YELLOW, { at: [0, 0.36, 0.92] }),
    // つめ 2 本 (先を細く。台の前端 z 0.92 から 2.12 まで)。
    piece(new THREE.BoxGeometry(0.17, 0.08, 1.02), C_FORK, { at: [-0.30, 0.14, 1.43] }),
    piece(new THREE.BoxGeometry(0.17, 0.08, 1.02), C_FORK, { at: [0.30, 0.14, 1.43] }),
    piece(new THREE.BoxGeometry(0.12, 0.05, 0.18), C_FORK, { at: [-0.30, 0.135, 2.03] }),
    piece(new THREE.BoxGeometry(0.12, 0.05, 0.18), C_FORK, { at: [0.30, 0.135, 2.03] }),
  ];
  for (let i = 0; i < 5; i++) {
    parts.push(piece(new THREE.BoxGeometry(0.09, 0.30, 0.02), C_DARK,
      { at: [-0.52 + i * 0.26, 0.36, 0.975], rot: [0, 0, Math.PI / 4] }));
  }
  const bodyGeo = join(parts);
  const body = new THREE.Mesh(bodyGeo, toon());
  body.castShadow = true;
  body.add(new THREE.Mesh(shell(bodyGeo, 0.05), lineMat()));
  body.add(new THREE.Mesh(shell(bodyGeo, 0.09), whiteLine));
  B.group.add(body);

  // 回る灯り (専用の材料。残り 2 秒で色を点滅させる。共用材料は変えない)。
  B.beaconMat = new THREE.MeshBasicMaterial({ color: C_BEACON });
  B.beacon = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), B.beaconMat);
  B.beacon.position.set(0, 2.20, -0.62);
  B.group.add(B.beacon);

  // 車輪 4 つ (同じ形なので InstancedMesh。横向きの円柱 + 黄の丸。回る)。
  const wheelGeo = join([
    piece(new THREE.CylinderGeometry(WHEEL_R, WHEEL_R, 0.24, 16).rotateZ(Math.PI / 2), C_DARK),
    piece(new THREE.CylinderGeometry(0.12, 0.12, 0.26, 10).rotateZ(Math.PI / 2), C_YELLOW),
  ]);
  B.wheels = new THREE.InstancedMesh(wheelGeo, toon(), 4);
  B.wheelLine = new THREE.InstancedMesh(shell(wheelGeo, 0.05), lineMat(), 4);
  B.wheelWhite = new THREE.InstancedMesh(shell(wheelGeo, 0.09), whiteLine, 4);
  for (const im of [B.wheels, B.wheelLine, B.wheelWhite]) {
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.frustumCulled = false;
    for (let i = 0; i < 4; i++) {
      _q.setFromEuler(_e.set(0, 0, 0));
      _p.set(WHEELS[i][0], WHEELS[i][1], WHEELS[i][2]);
      _s.set(1, 1, 1);
      im.setMatrixAt(i, _m.compose(_p, _q, _s));
    }
  }
  B.wheels.castShadow = true;
  B.group.add(B.wheels, B.wheelLine, B.wheelWhite);

  // 足もとの物 (車体について回らない為、group 直下。layers.js の段を使う)。
  // 土けむりの粒 (後ろの轮胎から。0.45 秒で広って色で消える)。
  B.dust = new THREE.InstancedMesh(
    new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xffffff }), DUST_N);
  B.dust.position.y = LAYERS.stain.y;
  useLayer(B.dust, 'stain');
  B.dust.frustumCulled = false;
  // 床に薄いタイヤのあと (0.8 秒で消える)。
  B.marks = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.22, 0.6).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xffffff }), MARK_N);
  B.marks.position.y = LAYERS.stain.y;
  useLayer(B.marks, 'stain');
  B.marks.frustumCulled = false;
  const zeroM = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < DUST_N; i++) { B.dust.setMatrixAt(i, zeroM); B.dust.setColorAt(i, colDust); }
  for (let i = 0; i < MARK_N; i++) { B.marks.setMatrixAt(i, zeroM); B.marks.setColorAt(i, colMark); }
  group.add(B.dust, B.marks);
  // 取った時に降りてきた所の床に白い輪。
  B.ring = new THREE.Mesh(
    new THREE.RingGeometry(0.8, 1.0, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 }));
  B.ring.position.y = LAYERS.ring.y;
  useLayer(B.ring, 'ring');
  B.ring.frustumCulled = false;
  B.ring.visible = false;
  group.add(B.ring);

  // 速さの線 (乗っている間だけ。画面の左右のふち。濃さ 25%・まん中はかからない)。
  B.lines = null;
  B.lineEls = [];
  if (typeof document !== 'undefined' && document.body) {
    const wrap = document.createElement('div');
    wrap.style.cssText = 'position:fixed;left:0;top:0;right:0;bottom:0;' +
      'pointer-events:none;z-index:30;opacity:0;';
    for (let i = 0; i < 2; i++) {
      const el = document.createElement('div');
      el.style.cssText = 'position:absolute;top:0;bottom:0;width:14%;opacity:0.25;' +
        'background:repeating-linear-gradient(180deg,' +
        'rgba(255,255,255,0) 0px,rgba(255,255,255,0) 64px,' +
        'rgba(255,255,255,0.9) 64px,rgba(255,255,255,0.9) 68px,' +
        'rgba(255,255,255,0) 68px,rgba(255,255,255,0) 132px);' +
        (i === 0 ? 'left:0;' : 'right:0;');
      wrap.appendChild(el);
      B.lineEls.push(el);
    }
    document.body.appendChild(wrap);
    B.lines = wrap;
  }

  // 動きの記録 (毎コマの目印。毎コマ新品を作らない)。
  B.player = null;        // view.js が置く (主人公。降りるときの高さを足す)
  B.wasRiding = false;
  B.dropAt = -9;          // 取った刻み
  B.endAt = -9;           // 終わった刻み
  B.lastNow = 0; B.lastPx = 0; B.lastPz = 0;
  B.yaw = 0; B.prevYaw = 0; B.roll = 0; B.spin = 0;
  B.dustT = 0; B.markT = 0;
  B.dustPool = [];
  for (let i = 0; i < DUST_N; i++) B.dustPool.push({ t: 0, x: 0, z: 0 });
  B.dustNext = 0; B.dustOn = false;
  B.markPool = [];
  for (let i = 0; i < MARK_N; i++) B.markPool.push({ t: 0, x: 0, z: 0, yaw: 0 });
  B.markNext = 0; B.markOn = false;
  B.ringX = 0; B.ringZ = 0;
  B.m4 = new THREE.Matrix4();
  B.col = new THREE.Color();
  return B;
}

// sim の state を描くだけ。計算はしない (view.js の sync から呼ぶ)。
export function syncLift(L, sim, now) {
  const ride = sim.ride;
  const riding = !!ride;
  const dt = Math.min(0.1, Math.max(0, now - L.lastNow));
  L.lastNow = now;
  const px = sim.player.x, pz = sim.player.z;
  const moved = Math.hypot(px - L.lastPx, pz - L.lastPz);
  L.lastPx = px; L.lastPz = pz;

  // 乗った刻み / 終わった刻みを見る。
  if (riding && !L.wasRiding) {
    L.dropAt = now; L.endAt = -9;
    L.ringX = px; L.ringZ = pz;
    L.yaw = L.prevYaw = Math.atan2(ride.x, ride.z);
    L.roll = 0;
  }
  if (!riding && L.wasRiding) L.endAt = now;
  L.wasRiding = riding;

  const dropAge = now - L.dropAt;
  const endAge = now - L.endAt;
  let y = 0, scale = 1, shown = false, pOff = 0;   // pOff: 主人公に足す高さ

  if (riding) {
    shown = true;
    // 進む向きへ向く。曲がると外へ 7 度かたむく (曲がりの速さから)。
    const yaw = Math.atan2(ride.x, ride.z);
    let dy = yaw - L.prevYaw;
    if (dy > Math.PI) dy -= Math.PI * 2;
    if (dy < -Math.PI) dy += Math.PI * 2;
    L.prevYaw = yaw; L.yaw = yaw;
    const rate = dt > 0 ? dy / dt : 0;
    const target = Math.sign(rate) * Math.min(1, Math.abs(rate) / 2) * TILT;
    L.roll += (target - L.roll) * Math.min(1, dt * 10);
    // 取った時: 上 5 メートルから 0.25 秒で降りてくる。走ると細かいゆれ。
    if (dropAge < DROP_T) y = DROP_H * (1 - dropAge / DROP_T);
    else y = Math.sin(now * 23) * WIG;
    pOff = y;   // 主人公も一緒に降りてくる (座席から離れない)。
    // 車輪が回る (進んだ距離 ÷ 半径)。
    L.spin += moved / WHEEL_R;
    // 後ろの 2 つの轮胎から土けむりとタイヤのあと。
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    L.dustT -= dt; L.markT -= dt;
    if (L.dustT <= 0) {
      L.dustT = 0.14;
      L.dustOn = true;
      for (let s = 0; s < 2; s++) {
        const lx = s ? 0.64 : -0.64, lz = -0.62;
        const d = L.dustPool[L.dustNext % DUST_N]; L.dustNext++;
        d.t = DUST_T;
        d.x = px + lx * cosY + lz * sinY;
        d.z = pz - lx * sinY + lz * cosY;
      }
    }
    if (L.markT <= 0) {
      L.markT = 0.09;
      L.markOn = true;
      for (let s = 0; s < 2; s++) {
        const lx = s ? 0.64 : -0.64, lz = -0.62;
        const m = L.markPool[L.markNext % MARK_N]; L.markNext++;
        m.t = MARK_T; m.yaw = yaw;
        m.x = px + lx * cosY + lz * sinY;
        m.z = pz - lx * sinY + lz * cosY;
      }
    }
    // 残り 2 秒で灯りがゆっくり点滅 (1 秒に 2 回)。
    if (ride.t <= 2) {
      const k = 0.5 + 0.5 * Math.sin(now * Math.PI * 4);
      L.beaconMat.color.copy(colBeaconOff).lerp(colBeacon, k);
    } else {
      L.beaconMat.color.copy(colBeacon);
    }
  } else if (endAge >= 0 && endAge < END_T) {
    // 終わる時: 「ぽん」一小さくなって 0.3 秒で消える。主人公はぴょんと降りる。
    shown = true;
    scale = endAge < 0.08
      ? 1 + endAge * 2.5
      : Math.max(0.001, (1 - (endAge - 0.08) / (END_T - 0.08)) * 1.2);
    if (endAge < HOP_T) pOff = HOP_H * Math.sin(Math.PI * endAge / HOP_T);
  }

  // 車体。
  L.group.visible = shown;
  if (shown) {
    L.group.position.set(px, y, pz);
    L.group.rotation.set(0, L.yaw, L.roll);
    L.group.scale.setScalar(scale);
    // 車輪の回り (体の向きは group が持つ。ここは軸の回りだけ)。
    for (let i = 0; i < 4; i++) {
      _q.setFromEuler(_e.set(L.spin, 0, 0));
      _p.set(WHEELS[i][0], WHEELS[i][1], WHEELS[i][2]);
      _s.set(1, 1, 1);
      _m.compose(_p, _q, _s);
      L.wheels.setMatrixAt(i, _m);
      L.wheelLine.setMatrixAt(i, _m);
      L.wheelWhite.setMatrixAt(i, _m);
    }
    L.wheels.instanceMatrix.needsUpdate = true;
    L.wheelLine.instanceMatrix.needsUpdate = true;
    L.wheelWhite.instanceMatrix.needsUpdate = true;
  }
  // 主人公の高さ (落ちる時と降りる時。player.js は座席の高さまでしか置かない)。
  if (L.player != null && pOff !== 0) L.player.group.position.y += pOff;

  // 土けむりの粒 (0.45 秒で広って色で消える)。
  if (L.dustOn) {
    let any = false;
    for (let i = 0; i < DUST_N; i++) {
      const d = L.dustPool[i];
      if (d.t > 0) {
        any = true;
        d.t = Math.max(0, d.t - dt);
        const u = 1 - d.t / DUST_T;
        const r = 0.14 + u * 0.34;
        L.m4.makeScale(r, 1, r).setPosition(d.x, 0, d.z);
        L.col.copy(colDust).lerp(colFade, u);
        L.dust.setColorAt(i, L.col);
      } else {
        L.m4.makeScale(0, 0, 0);
      }
      L.dust.setMatrixAt(i, L.m4);
    }
    L.dust.instanceMatrix.needsUpdate = true;
    if (L.dust.instanceColor) L.dust.instanceColor.needsUpdate = true;
    L.dustOn = any;
  }
  // タイヤのあと (0.8 秒で薄くなる)。
  if (L.markOn) {
    let any = false;
    for (let i = 0; i < MARK_N; i++) {
      const m = L.markPool[i];
      if (m.t > 0) {
        any = true;
        m.t = Math.max(0, m.t - dt);
        const u = 1 - m.t / MARK_T;
        _q.setFromEuler(_e.set(0, m.yaw, 0));
        _p.set(m.x, 0, m.z);
        _s.set(1, 1, 1);
        L.marks.setMatrixAt(i, _m.compose(_p, _q, _s));
        L.col.copy(colMark).lerp(colFade, u);
        L.marks.setColorAt(i, L.col);
      } else {
        L.m4.makeScale(0, 0, 0);
        L.marks.setMatrixAt(i, L.m4);
      }
    }
    L.marks.instanceMatrix.needsUpdate = true;
    if (L.marks.instanceColor) L.marks.instanceColor.needsUpdate = true;
    L.markOn = any;
  }

  // 取った時に降りてきた所の床に白い輪 (着地の 0.4 秒)。
  const ringAge = dropAge - DROP_T;
  if (ringAge >= 0 && ringAge < 0.4) {
    const u = ringAge / 0.4;
    L.ring.visible = true;
    L.ring.position.set(L.ringX, LAYERS.ring.y, L.ringZ);
    const r = 0.6 + u * 2.2;
    L.ring.scale.set(r, 1, r);
    L.ring.material.opacity = 0.9 * (1 - u);
  } else if (L.ring.visible) {
    L.ring.visible = false;
  }

  // 速さの線 (乗っている間だけ。ゆっくり流れる)。
  if (L.lines != null) {
    L.lines.style.opacity = riding ? '1' : '0';
    if (riding) {
      const bp = ((now * 260) % 132).toFixed(1) + 'px';
      L.lineEls[0].style.backgroundPosition = '0 ' + bp;
      L.lineEls[1].style.backgroundPosition = '0 ' + bp;
    }
  }
}
