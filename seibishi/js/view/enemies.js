// 敵 4 種の絵 (ART「敵」の表): コロ・ハネ・ゴツ・ドン。上から見ても形だけで見分ける。
// 1 種類ごとに InstancedMesh を 2〜4 個まで使う。毎コマ新しい物を作らない。
// A04 3 周目: さびの模様を頂点色に焼き込み (rustify)、形と動きを一段良くした。
//   コロ: 玉+大きな 1 つ目+車輪+帯 2 本 (4)。横の帯が回り「転っている」が読める。
//   ハネ: 平たい円盤+縁の輪+4 枚のパドル型の羽根+目 (4)。少し浮いて飛ぶ。
//   ゴツ: 箱 3 つ積んだ体+足 2 本 (足裏の板つき)+目 (3)。どしどし歩く。
//   ドン: 低い体+前にとがった鼻先+後ろの排気の管 2 本+目 (4)。ふるえて突っこむ。
// A04 6 周目 (上から形だけで見分ける): コロの帯を太く・ハネの円盤の真ん中に
//   暗い鋼の hub・ゴツの一番上の箱を暗い鋼 (2 色で 3 段が読める)・ドンの tell
//   は管が独立にふるえる。さびは rustify の明るい擦れ斑と併せて上から読ませる。
// 赤く光る目は全部の種に付ける。さびの模様は頂点色 (rustify) と体の色のゆらぎ。
import * as THREE from 'three';
import { mergeGeoms, tf, rustify } from './geom.js';

const MAX = 200;
const C_RUST = new THREE.Color(0x8a3f2a);       // さびた赤茶 (ART)
const C_RUST_DARK = new THREE.Color(0x5c291a);  // さびの濃い模様
const C_STEEL = new THREE.Color(0x3b434e);      // 暗い鋼 (ART。ゴツの一番上の箱)
const C_WHITE = new THREE.Color(0xffffff);      // 当たった 0.08 秒の白光り (RULES 10)

// A14 2 周目: ゴツの箱の寸法とさびの濃さは毎コマ (ゴツ 1 体ごとに) 新品の配列
// だった。モジュール定数にして毎コマの新品を作らない (200 体 × 60 = 12,000 個/秒)。
const BW = [1.5, 1.25, 0.85], BH = [0.7, 0.6, 0.5], BD = [1.15, 1.0, 0.8];
const BY = [0.97, 1.62, 2.17];
const SHADE = [0.5, 0.25, 0.0];
const BOX_YAW = [0, 0.16, -0.12];   // ゴツの箱ごとの傾き (A04 3 周目。上から段が見える)

// id ごとのさびの濃さ (決定的。毎コマ同じ模様)。
function rust(e, out) {
  const h = (((e.id * 2654435761) >>> 0) % 997) / 997;
  return out.copy(C_RUST).lerp(C_RUST_DARK, h * 0.6);
}

// id ごとのばらつき (A13): 同じ種類でも 大きさと 動きのテンポを少しずつずらす。
// s = 大きさ・w = テンポ・y = 向きのずれ・a = 動きの振幅のばらつき。
// 5 周目: 範囲を 一段 広げた (s 0.84〜1.16・w 0.8〜1.2・y ±0.12 ラジアン)。
// 決定的で毎コマ同じ。
// A14: 毎コマ新品の {s,w,…} を返すと 200 体 × 60 = 12,000 個/秒 になる。
//      使い回しの V に書き込んで返す (値は毎コマ同じなので変えなくてよい)。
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

function makeIM(geo, mat, scene, count) {
  const im = new THREE.InstancedMesh(geo, mat, count || MAX);
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  im.count = 0;
  im.frustumCulled = false;
  scene.add(im);
  return im;
}

// 白光りつかない体の InstancedMesh 用 (instanceColor を先に作る)。
// A04 3 周目: 頂点色のさび (rustify) と掛け算になる様に vertexColors を立てる。
function makeBodyIM(geo, scene) {
  const im = makeIM(geo, new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true }), scene);
  const c = new THREE.Color(0x8a3f2a);
  for (let i = 0; i < im.instanceMatrix.count; i++) im.setColorAt(i, c);
  im.castShadow = true;
  return im;
}

export function buildEnemies(scene) {
  const steel = new THREE.MeshLambertMaterial({ color: 0x3b434e });
  const redEye = new THREE.MeshBasicMaterial({ color: 0xff2a1a });   // 目だけが赤く光る
  // A14 4 周目: 4 種の目は同じ geometry・同じ material の InstancedMesh が 4 個だった。
  // 1 つにまとめて使う (draw call −3)。目は影を落とさない為、影の側は変らない。
  const eyeIM = makeIM(new THREE.SphereGeometry(1, 8, 6), redEye, scene);

  // --- コロ (4 個) ---
  const koroBody = makeBodyIM(rustify(new THREE.SphereGeometry(1, 12, 10), 11), scene);
  const wheelGeo = new THREE.CylinderGeometry(1, 1, 0.5, 10);
  wheelGeo.rotateZ(Math.PI / 2);
  const koroWheel = makeIM(wheelGeo, steel, scene);
  // 帯 2 本 (A04 3 周目): 横の帯 (軸が向き・転がり軸のまわりに sweep して回る) と
  // 縦の帯 (軸が転がり軸・その場で回るだけなので固定に見える)。2 本で
  // 「転がっている機械の玉」が上から読める (丸い玉だけでは回しても見えない為)。
  const bandA = new THREE.TorusGeometry(1, 0.24, 8, 20);   // 6 周目: 太く (上から読める)
  const bandB = new THREE.TorusGeometry(1, 0.24, 8, 20);
  bandB.rotateY(Math.PI / 2);                 // 軸 Z → 軸 X (横向きの帯)
  const koroBand = makeIM(mergeGeoms([{ g: bandA }, { g: bandB }]), steel, scene);

  // --- ハネ (4 個。羽根だけ 4 枚分) ---
  const haneDisc = makeBodyIM(rustify(new THREE.CylinderGeometry(1, 1, 0.22, 12), 23), scene);
  // 縁の輪 (A04 3 周目): 円盤のふちに巻く暗い鋼の輪。上からでも「円盤」が読める。
  // 6 周目: 真ん中に暗い鋼の hub を combine (円盤が機械の円盤に読める。+0 draw call)。
  const rimGeo = new THREE.TorusGeometry(1, 0.1, 8, 20);
  rimGeo.rotateX(Math.PI / 2);                // 軸 Y (円盤に合わせる)
  const haneRim = makeIM(mergeGeoms([
    { g: rimGeo },
    { g: new THREE.CylinderGeometry(0.3, 0.34, 0.2, 10), m: tf(0, 0.06, 0) },
  ]), steel, scene);
  // 羽根はパドル型 (先ほど広い) に combine。上からでも 4 枚の回りが読める。
  const bladeGeo = mergeGeoms([
    { g: new THREE.BoxGeometry(1, 0.06, 0.26) },
    { g: new THREE.BoxGeometry(0.42, 0.075, 0.44), m: tf(0.6, 0, 0) },
  ]);
  const haneBlade = makeIM(bladeGeo, steel, scene, MAX * 4);

  // --- ゴツ (3 個。箱は 3 つ分・足は 2 本分) ---
  const gotsuBoxes = makeBodyIM(rustify(new THREE.BoxGeometry(1, 1, 1, 2, 2, 2), 37), scene);
  // 足に足裏の板を combine (A04 3 周目): 足を上げた時に足裏が上がり、「どしどし
  // 歩く」が上から読める。板は体の下にあるので影は本体の影と重なる (影は増やさない)。
  const legGeo = mergeGeoms([
    { g: new THREE.BoxGeometry(0.3, 0.62, 0.3) },
    { g: new THREE.BoxGeometry(0.46, 0.13, 0.5), m: tf(0, -0.245, 0.05) },
  ]);
  const gotsuLegs = makeIM(legGeo, steel, scene);

  // --- ドン (4 個。管は 2 本分) ---
  const donBody = makeBodyIM(rustify(new THREE.BoxGeometry(1, 1, 1, 2, 2, 2), 53), scene);
  // 鼻先にとがったコーンに ram plate (前の広い板) を combine (A04 3 周目)。
  const noseCone = new THREE.ConeGeometry(0.5, 0.9, 10);
  noseCone.rotateX(Math.PI / 2);              // +z (前) を向ける
  const noseGeo = mergeGeoms([
    { g: noseCone },
    { g: new THREE.BoxGeometry(1.05, 1.05, 0.14), m: tf(0, 0, -0.52) },
  ]);
  const donNose = makeIM(noseGeo, steel, scene);
  // 排気の管に上のキャップを combine (A04 3 周目。管が「機械の管」に読める)。
  const pipeGeo = mergeGeoms([
    { g: new THREE.CylinderGeometry(0.13, 0.16, 0.55, 8) },
    { g: new THREE.CylinderGeometry(0.2, 0.2, 0.09, 8), m: tf(0, 0.31, 0) },
  ]);
  const donPipe = makeIM(pipeGeo, steel, scene);

  // ドンが突っこむ前に足もとに出す向きの赤い線 (RULES 4。床に伏せた半透明の帯)。
  const lineGeo = new THREE.PlaneGeometry(1, 1);
  lineGeo.rotateX(-Math.PI / 2);   // +x が線の向き
  const line = new THREE.Mesh(lineGeo, new THREE.MeshBasicMaterial({
    color: 0xc02020, transparent: true, opacity: 0.5,
  }));
  line.position.y = 0.05;
  line.visible = false;
  line.frustumCulled = false;
  scene.add(line);

  const out = {
    koroBody, koroWheel, koroBand,
    haneDisc, haneRim, haneBlade,
    gotsuBoxes, gotsuLegs,
    donBody, donNose, donPipe,
    eyeIM,
    line,
  };
  // A14 2 周目: sync の for...of に渡す配列は毎コマ新品だった。ここで一度だけ作り、
  // out に持たせる (needsUpdate を回すだけの物)。値は同じなので絵は変わらない。
  out._all = [koroBody, koroWheel, koroBand, haneDisc, haneRim, haneBlade,
    gotsuBoxes, gotsuLegs, donBody, donNose, donPipe, eyeIM];
  out._col = [koroBody, haneDisc, gotsuBoxes, donBody];
  return out;
}

// 使い回しの一時変数 (毎コマ新品を作らない)。
const m = new THREE.Matrix4();
const q = new THREE.Quaternion();
const qa = new THREE.Quaternion();
const qb = new THREE.Quaternion();
const eul = new THREE.Euler();
const pos = new THREE.Vector3();
const scl = new THREE.Vector3();
const axv = new THREE.Vector3();
const fwdv = new THREE.Vector3();
const col = new THREE.Color();
const colB = new THREE.Color();
const XAX = new THREE.Vector3(1, 0, 0);
const YAX = new THREE.Vector3(0, 1, 0);
const ZAX = new THREE.Vector3(0, 0, 1);

// sim の state を描くだけ。計算はしない。大物 2 種は view/bosses.js が持つ。
export function syncEnemies(E, sim, now) {
  const px = sim.player.x, pz = sim.player.z;
  let nk = 0, nh = 0, ng = 0, nd = 0, ne = 0;
  let tellDon = null;

  // A14 4 周目: for...of は毎コマ新品のイテレータを作る。索引ループにする (順も同じ)。
  const es = sim.enemies;
  for (let ei = 0; ei < es.length; ei++) {
    const e = es[ei];
    if (nk + nh + ng + nd >= MAX) break;
    if (e.kind === 'mid' || e.kind === 'last') continue;
    const dirx = px - e.x, dirz = pz - e.z;
    const d = Math.hypot(dirx, dirz) || 1;
    const fx = dirx / d, fz = dirz / d;          // 主人公へ forward
    const white = e.hitT > 0;                    // 当たった 0.08 秒は白っぽく
    // A01 2 周目: 当たった 0.08 秒は体も少し膨らむ (白光りとはみで手ごたえ。絵だけ)。
    const pop = white ? 1 + 0.18 * (e.hitT / 0.08) : 1;
    vary(e);                                    // 大きさとテンポのばらつき (A13)。使い回しの V に入る

    if (e.kind === 'koro') {
      // 玉の体・大きな 1 つ目・下の車輪・暗い鋼の帯。帯と車輪は「転がり軸」
      // (向きに垂直な横軸) のまわりに回すので、上から帯の筋が回って見える。
      const ax = fz, az = -fx;                       // 転がり軸 (横・向きに垂直)
      const roll = now * 4.5 * V.w + e.id * 1.3;    // 転がり (速さ 2.2 / 半径 0.45 ごと)
      const wob = Math.sin(now * 8 * V.w + e.id * 1.7) * (0.045 + 0.05 * V.a); // 左右のゆれ (軸方向)
      const wx = e.x + ax * wob, wz = e.z + az * wob;
      pos.set(wx, e.r * 1.35 * V.s, wz);
      scl.set(e.r * V.s * pop, e.r * V.s * pop, e.r * V.s * pop);
      q.identity();
      m.compose(pos, q, scl);
      E.koroBody.setMatrixAt(nk, m);
      pos.set(wx + fx * e.r * 0.72 * V.s, e.r * 1.5 * V.s, wz + fz * e.r * 0.72 * V.s);
      scl.set(e.r * 0.34 * V.s, e.r * 0.34 * V.s, e.r * 0.34 * V.s);
      m.compose(pos, q, scl);
      E.eyeIM.setMatrixAt(ne++, m);
      // 車輪: 軸 (geometry は X 方向) を転がり軸へ立てる。
      qa.setFromUnitVectors(XAX, axv.set(ax, 0, az));
      pos.set(wx, e.r * 0.35 * V.s, wz);
      scl.set(e.r * 0.4 * V.s, e.r * 0.4 * V.s, e.r * 0.4 * V.s);
      m.compose(pos, qa, scl);
      E.koroWheel.setMatrixAt(nk, m);
      // 帯: torus の軸 (Z) を向きへ向けてから、転がり軸のまわりへ sweep させる。
      // 横の帯は回って見え、縦の帯 (同じ geometry の 2 本目) はその場で回るだけ
      // なので固定に見える。位置と大きさは玉の体と同じ (玉の中心に巻く)。
      qb.setFromUnitVectors(ZAX, fwdv.set(fx, 0, fz));
      qa.setFromAxisAngle(axv.set(ax, 0, az), roll);
      q.multiplyQuaternions(qa, qb);
      pos.set(wx, e.r * 1.35 * V.s, wz);
      scl.set(e.r * V.s * pop, e.r * V.s * pop, e.r * V.s * pop);
      m.compose(pos, q, scl);
      E.koroBand.setMatrixAt(nk, m);
      E.koroBody.setColorAt(nk, white ? C_WHITE : rust(e, col));
      nk++;

    } else if (e.kind === 'hane') {
      // 平たい円盤が少し浮いて飛ぶ。4 枚の羽根が回り、小さくはばたく。
      const yaw = Math.atan2(fx, fz);
      const hover = e.r * 1.2 * V.s + 0.3 + Math.sin(now * 3 * V.w + e.id * 2.3) * (0.07 + 0.07 * V.a);
      pos.set(e.x, hover, e.z);
      scl.set(e.r * 1.25 * V.s * pop, e.r * V.s * pop, e.r * 1.25 * V.s * pop);
      eul.set(0.16, yaw, 0, 'YXZ');                 // 飛ぶ向きへ前にかがむ (A04 2 周目)
      q.setFromEuler(eul);
      m.compose(pos, q, scl);
      E.haneDisc.setMatrixAt(nh, m);
      E.haneDisc.setColorAt(nh, white ? C_WHITE : rust(e, col));
      // 縁の輪 (A04 3 周目): 円盤と同じ傾き・同じ位置でふちに巻く。
      pos.set(e.x, hover, e.z);
      scl.set(e.r * 1.32 * V.s, e.r * V.s * pop, e.r * 1.32 * V.s);
      m.compose(pos, q, scl);
      E.haneRim.setMatrixAt(nh, m);
      // 羽根はパドル型で大きく (上からでも 4 枚の回りが読める様に)。
      const spin = now * 14 * V.w + e.id;
      for (let i = 0; i < 4; i++) {
        const a = spin + i * Math.PI / 2;
        pos.set(e.x + Math.cos(a) * e.r * 1.1 * V.s, hover + 0.05, e.z + Math.sin(a) * e.r * 1.1 * V.s);
        eul.set(0, -a, 0.6 * Math.sin(now * 14 * V.w + i * 1.7 + e.id));   // はばたき (深く)
        q.setFromEuler(eul);
        scl.set(e.r * 1.4 * V.s, e.r * V.s, e.r * 1.4 * V.s);
        m.compose(pos, q, scl);
        E.haneBlade.setMatrixAt(nh * 4 + i, m);
      }
      pos.set(e.x + fx * e.r * 0.55 * V.s, hover + e.r * 0.4 * V.s, e.z + fz * e.r * 0.55 * V.s);
      scl.set(e.r * 0.33 * V.s, e.r * 0.33 * V.s, e.r * 0.33 * V.s);
      q.identity();
      m.compose(pos, q, scl);
      E.eyeIM.setMatrixAt(ne++, m);
      nh++;

    } else if (e.kind === 'gotsu') {
      // 四角い箱を 3 つ積んだ体。足 2本が交互に步き、1 歩ごとに体が少し沈む。
      const u = (e.r / 0.8) * V.s;
      const yaw = Math.atan2(fx, fz) + V.y;     // 5 周目: 向きのずれ (群れが 一直線で 見えない)
      const rx = fz, rz = -fx;                   // 右向き
      const phase = now * 5 * V.w + e.id * 1.3;
      const stp = Math.sin(phase);
      const sink = Math.max(0, stp) * (0.11 + 0.07 * V.a) * u; // 1 歩ごとの沈み (重く。A04 3 周目)
      const sway = yaw + stp * 0.06;               // 歩みで体が少し揺れる (A04 2 周目)
      for (let s = 0; s < 2; s++) {
        const side = s === 0 ? -1 : 1;
        const sw = Math.sin(phase + (s === 0 ? 0 : Math.PI));
        pos.set(
          e.x + rx * side * 0.38 * u + fx * sw * 0.3 * u,
          0.31 * u + Math.max(0, sw) * 0.12 * u,
          e.z + rz * side * 0.38 * u + fz * sw * 0.3 * u);
        eul.set(0, yaw, 0);
        q.setFromEuler(eul);
        scl.set(u, u, u);
        m.compose(pos, q, scl);
        E.gotsuLegs.setMatrixAt(ng * 2 + s, m);
      }
      // 下の箱・真ん中・上 (ART: 四角い箱を 3 つ積んだ体)。寸法は上のモジュール定数 (A14 2 周目)。
      const ub = u * pop;                       // 箱だけ当たった時少し膨らむ
      // さびの模様: 箱ごとに濃さを変げ (下ほど濃い)。箱ごとに少し傾げて
      // (BOX_YAW) 上からでも 3 段の積みが読める。歩みで少し前にかがむ (重さ)。
      rust(e, colB);
      for (let b = 0; b < 3; b++) {
        pos.set(e.x, (BY[b] - 0.09) * u - sink, e.z);
        eul.set(0.04, sway + BOX_YAW[b], stp * 0.04, 'YXZ');
        q.setFromEuler(eul);
        scl.set(BW[b] * ub, BH[b] * ub, BD[b] * ub);
        m.compose(pos, q, scl);
        E.gotsuBoxes.setMatrixAt(ng * 3 + b, m);
        col.copy(colB).lerp(C_RUST_DARK, SHADE[b]);
        if (b === 2) col.copy(C_STEEL);       // 6 周目: 上の箱は暗い鋼 (2 色で段が読める)
        E.gotsuBoxes.setColorAt(ng * 3 + b, white ? C_WHITE : col);
      }
      pos.set(e.x + fx * 0.5 * u, 2.15 * u - sink, e.z + fz * 0.5 * u);
      scl.set(0.27 * u, 0.27 * u, 0.27 * u);
      q.identity();
      m.compose(pos, q, scl);
      E.eyeIM.setMatrixAt(ne++, m);
      ng++;

    } else {                                    // don
      // 前にとがった鼻先・低い体・後ろの排気の管 2 本。
      // tell の間はその場でふるえ (絵だけ。sim の位置は動かない)、dash は前にかがむ。
      const u = (e.r / 0.6) * V.s;
      const telling = e.st === 'tell', dashing = e.st === 'dash';
      const vx = (telling || dashing) ? e.vx : fx;
      const vz = (telling || dashing) ? e.vz : fz;
      const yaw = Math.atan2(vx, vz) + V.y * 0.6;   // 5 周目: 向きのずれ (半分だけ)
      const fwx = Math.sin(yaw), fwz = Math.cos(yaw);
      const rx = fwz, rz = -fwx;
      const jit = telling ? 0.06 + 0.04 * V.a : 0;
      const jx = Math.sin(now * 45 * V.w + e.id) * jit;
      const jz = Math.cos(now * 41 * V.w + e.id * 2) * jit;
      const jy = telling ? Math.sin(now * 55 * V.w + e.id * 3.1) * 0.035 : 0;  // 縦にもふるえる
      const stretch = dashing ? 1.7 : 1.35;       // 突っ込みは体が伸びる (A04 2 周目)
      const lean = dashing ? 0.18 : 0;            // dash は前にかがむ (管も同じ傾き)
      eul.set(lean, yaw, 0, 'YXZ');
      q.setFromEuler(eul);
      pos.set(e.x + jx, 0.5 * u + jy, e.z + jz);
      scl.set(1.0 * u * pop, 0.55 * u * pop, stretch * u * pop);
      m.compose(pos, q, scl);
      E.donBody.setMatrixAt(nd, m);
      E.donBody.setColorAt(nd, white ? C_WHITE : rust(e, col));
      const noseF = dashing ? 1.2 : 0.95;         // 突っ込みは鼻先も前へ
      pos.set(e.x + jx + fwx * noseF * u, 0.5 * u + jy, e.z + jz + fwz * noseF * u);
      scl.set(0.85 * u, 0.85 * u, 1.0 * u);
      m.compose(pos, q, scl);
      E.donNose.setMatrixAt(nd, m);
      const pj = telling ? 0.05 : 0;          // 6 周目: 管は独立にふるえる (がたがた)
      const pjx = Math.sin(now * 47 * V.w + e.id * 1.7) * pj;
      const pjz = Math.cos(now * 43 * V.w + e.id * 2.6) * pj;
      for (let s = 0; s < 2; s++) {
        const side = s === 0 ? -1 : 1;
        pos.set(
          e.x + jx + pjx + rx * side * 0.32 * u - fwx * 0.62 * u, 0.95 * u,
          e.z + jz + pjz + rz * side * 0.32 * u - fwz * 0.62 * u);
        eul.set(lean, yaw, 0, 'YXZ');              // dash は管も傾く (A04 3 周目)
        q.setFromEuler(eul);
        scl.set(u, u, u);
        m.compose(pos, q, scl);
        E.donPipe.setMatrixAt(nd * 2 + s, m);
      }
      pos.set(e.x + jx + fwx * 0.62 * u, 0.72 * u, e.z + jz + fwz * 0.62 * u);
      scl.set(0.26 * u, 0.26 * u, 0.26 * u);
      q.identity();
      m.compose(pos, q, scl);
      E.eyeIM.setMatrixAt(ne++, m);
      if (telling && !tellDon) tellDon = e;
      nd++;
    }
  }

  E.koroBody.count = E.koroWheel.count = E.koroBand.count = nk;
  E.haneDisc.count = E.haneRim.count = nh;
  E.haneBlade.count = nh * 4;
  E.gotsuBoxes.count = ng * 3;
  E.gotsuLegs.count = ng * 2;
  E.donBody.count = E.donNose.count = nd;
  E.donPipe.count = nd * 2;
  E.eyeIM.count = ne;
  // A14 5 周目: 索引ループ (毎コマ新品のイテレータを作らない)。
  for (let i = 0; i < E._all.length; i++) E._all[i].instanceMatrix.needsUpdate = true;
  for (let i = 0; i < E._col.length; i++) {
    const im = E._col[i];
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
  }

  // ドンが突っこむ前に足もとに出す向きの赤い線 (突っ込み距離 9 × 0.6 = 5.4 まで)。
  if (tellDon) {
    const len = 5.4;
    E.line.visible = true;
    E.line.position.set(tellDon.x + tellDon.vx * len * 0.5, 0.05, tellDon.z + tellDon.vz * len * 0.5);
    E.line.rotation.y = Math.atan2(-tellDon.vz, tellDon.vx);
    E.line.scale.set(len, 1, 1.4);
  } else {
    E.line.visible = false;
  }
}
