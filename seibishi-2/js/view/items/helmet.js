// 鉄かぶとの絵 (051h): S.guard (残りの回数) が 1 以上の間、主人公が銀のかぶとを
//   かぶる絵と、まわりを回る盾の絵。計算 (js/sim/) は変えない。
//   かぶと: 主人公のヘルメットの上に重ねる (頭と一緒に動く・向きも同じ)。
//     半球 半径 0.47 (#d5dbe3) + つば (円柱 半径 0.66 高さ 0.06・#aeb8c6・
//     主人公のヘルメットの つばより 0.04 上) +
//     前から後ろへまたぐ橙の帯 (半分の輪 半径 0.48 太さ 0.05・#ff8a2a) +
//     上の円すい (r 0.09 高 0.22・#ff8a2a) + ふちの線。
//     取った時、上 1.5 から 0.25 秒で落ちてきて、ぽんと 0.1 秒 1.15 倍。
//     074a: 主人公が当たった後 (sim.inv > 0) も、鉄かぶとは消えない
//     (主人公も消さずに白く光る様になった。js/view/player.js の 074a)。
//   盾: 残りの数だけ。主人公のまわり 半径 1.15・高さ 0.95・1 秒に半周・同じ間隔。
//     051j: 横を向いても見える様に 1.5 倍 (はば 0.50 高さ 0.62)・表をいつも外へ向け、
//     上を主人公の方へ 35 度たおす (ななめ上のカメラから表が見える)。
//     1 つ = 盾の形 (上がまっすぐ・下がとがる・厚さ 0.06)・#e9eef5・
//     まん中に橙の線 (はば 0.10)・ふちの線。
//   防いだ時 (guard が 1 減った): 盾 1 つが 0.25 秒で 1.6 倍になって消える・
//     白と銀の十字の星 8 個が外へ飛ぶ (0.35 秒)・かぶとが 0.2 秒 1.3 → 1 倍・
//     主人公のまわりに銀色の輪 (半径 0.8 → 2.6・0.3 秒)。
//   0 になった時: かぶとが上へ 1.2 はねて、くるっと回って消える (0.4 秒)。
// 毎コマ新しい物を作らない。InstancedMesh は build のとき 1 回だけ作る。
import * as THREE from 'three';
import { piece, join, shell, toon, lineMat } from '../kit.js';

const C_SILVER = 0xd5dbe3;
const C_BRIM = 0xaeb8c6;  // 051j: つばの見えやすい銀
const C_SHIELD = 0xe9eef5;   // 051j: 盾の銀
const C_ORANGE = 0xff8a2a;
const D2 = Math.PI / 180;
const HEAD_Y = 1.50;      // 主人公の頭の world y (headG 1.20 × 絵の 1.25 倍)
const DROP_H = 1.5;       // 取った時の落下の高さ
const SHIELD_R = 1.15;    // 盾が回る半径
const SHIELD_Y = 0.95;    // 盾の高さ (051j)
const SHIELD_TILT = -35 * D2;   // 051j: 上を主人公の方へ 35 度たおす
const MAX_SHIELDS = 3;    // S.guard の最大
const STAR_N = 8;         // 十字の星の個数

// 使い回しの一時変数 (毎コマ新品を作らない)。
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

export function buildHelmet(scene) {
  const B = {};

  // 銀のかぶと (つば・帯・円すいを 1 つの geometry に。ふちの線付き)。
  //   原点 = 主人公の headG の所。帯は前で後ろへまたぐ (半分の輪を Y 中心に 90 度)。
  const helmGeo = join([
    piece(new THREE.SphereGeometry(0.47, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2),
      C_SILVER, { at: [0, 0.14, 0] }),
    // つば (051j): 半径 0.66・主人公のヘルメットの つば (world y 1.65) より 0.04 上。
    piece(new THREE.CylinderGeometry(0.66, 0.66, 0.06, 22), C_BRIM, { at: [0, 0.19, 0] }),
    piece(new THREE.TorusGeometry(0.48, 0.05, 8, 20, Math.PI), C_ORANGE,
      { at: [0, 0.14, 0], rot: [0, Math.PI / 2, 0] }),
    piece(new THREE.ConeGeometry(0.09, 0.22, 10), C_ORANGE, { at: [0, 0.70, 0] }),
  ]);
  B.group = new THREE.Group();
  B.helm = new THREE.Mesh(helmGeo, toon());
  B.helm.castShadow = true;
  B.helmLine = new THREE.Mesh(shell(helmGeo, 0.02), lineMat());
  B.group.add(B.helm, B.helmLine);
  B.group.visible = false;
  scene.add(B.group);

  // 盾 1 つの形 (上がまっすぐ・下がとがる。厚さ 0.06 の押し出し)。
  // 051j: 1.5 倍 (はば 0.50・高さ 0.62)。
  const shape = new THREE.Shape();
  shape.moveTo(-0.25, 0.31);
  shape.lineTo(0.25, 0.31);
  shape.lineTo(0.25, -0.045);
  shape.lineTo(0, -0.31);
  shape.lineTo(-0.25, -0.045);
  shape.closePath();
  const shGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.06, bevelEnabled: false });
  shGeo.translate(0, 0, -0.03);
  const shBodyGeo = piece(shGeo, C_SHIELD);
  const shLineGeo = shell(shGeo, 0.015);
  const shOrangeGeo = piece(new THREE.BoxGeometry(0.10, 0.45, 0.075), C_ORANGE,
    { at: [0, 0.03, 0] });

  // 盾は多くても 3 個 (S.guard の最大)。geometry は共用、mesh だけ 3 組。
  B.shields = [];
  for (let i = 0; i < MAX_SHIELDS; i++) {
    const body = new THREE.Mesh(shBodyGeo, toon());
    body.castShadow = true;
    // 051j: YXZ 順で「たおす → 向ける」の順に回す (ローカル X でたおす為)。
    body.rotation.order = 'YXZ';
    const line = new THREE.Mesh(shLineGeo, lineMat());
    const om = new THREE.Mesh(shOrangeGeo, toon());
    body.visible = line.visible = om.visible = false;
    scene.add(body, line, om);
    B.shields.push({ body, line, om });
  }

  // 白と銀の十字の星 8 個 (防いだ時外へ飛ぶ)。
  const crossGeo = join([
    piece(new THREE.BoxGeometry(0.05, 0.18, 0.05), 0xffffff),
    piece(new THREE.BoxGeometry(0.18, 0.05, 0.05), 0xffffff),
  ]);
  B.stars = new THREE.InstancedMesh(crossGeo,
    new THREE.MeshBasicMaterial({ color: 0xffffff }), STAR_N);
  B.stars.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  B.stars.count = 0;
  B.stars.frustumCulled = false;
  const cW = new THREE.Color(0xffffff);
  const cS = new THREE.Color(C_SILVER);
  for (let i = 0; i < STAR_N; i++) B.stars.setColorAt(i, i % 2 === 0 ? cW : cS);
  scene.add(B.stars);

  // 主人公のまわりの銀色の輪 (防いだ時 半径 0.8 → 2.6)。
  const ringGeo = new THREE.TorusGeometry(1, 0.05, 8, 40);
  ringGeo.rotateX(Math.PI / 2);
  B.ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({
    color: C_SILVER, transparent: true, opacity: 0, depthWrite: false,
  }));
  B.ring.visible = false;
  B.ring.frustumCulled = false;
  scene.add(B.ring);

  // 動きの記録 (毎コマの目印。毎コマ新品を作らない)。
  B.prev = -1;        // 前に見た S.guard (-1 = まだ見ていない)
  B.dropAt = -9;      // 取った刻み (落下 0.25 秒 + ぽん 0.1 秒)
  B.pulseAt = -9;     // 防いだ刻み (かぶと 1.3 → 1 倍・0.2 秒)
  B.ringAt = -9;      // 防いだ刻み (銀の輪・0.3 秒)
  B.starAt = -9;      // 防いだ刻み (星・0.35 秒)
  B.popAt = -9;       // 防いだ刻み (消える盾・0.25 秒)
  B.popI = -1;        // 消える盾の番号
  B.outAt = -9;       // 0 になった刻み (かぶとがはねて消える・0.4 秒)
  B.live = 0;         // 回っている盾の数 (= S.guard)
  return B;
}

// sim の state を描くだけ。計算はしない。
export function syncHelmet(B, sim, now) {
  const g = sim.guard || 0;

  // guard の替わりを見る (増えた = 取った・減った = 防いだ・0 になった = 消える)。
  if (B.prev < 0) {
    if (g > 0) B.dropAt = now;
  } else if (g > B.prev) {
    B.dropAt = now; B.outAt = -9;
  } else if (g < B.prev) {
    if (g > 0) {
      B.popAt = now; B.popI = g;
      B.starAt = now; B.pulseAt = now; B.ringAt = now;
    } else {
      B.outAt = now; B.popAt = -9; B.starAt = -9; B.ringAt = -9;
    }
  }
  B.prev = g;
  B.live = g;

  const px = sim.player.x, pz = sim.player.z;
  const py = (sim.stage === 'port' ? sim.player.vY : 0) || 0;
  const yaw = Math.atan2(sim.face.x, sim.face.z);

  // かぶと (主人公のヘルメットの上に重ねる・向きも同じ)。
  const outAge = now - B.outAt;
  const dropAge = now - B.dropAt;
  const pulseAge = now - B.pulseAt;
  let yOff = 0, scale = 1, spin = 0, shown = g > 0;
  if (dropAge >= 0 && dropAge < 0.25) {
    // 取った時: 上 1.5 から 0.25 秒で落ちてくる。
    yOff = DROP_H * (1 - dropAge / 0.25);
  } else if (dropAge >= 0.25 && dropAge < 0.35) {
    scale = 1.15;   // ぽん
  }
  if (pulseAge >= 0 && pulseAge < 0.2) {
    scale = 1.3 - 0.3 * (pulseAge / 0.2);   // 防いだ時 1.3 → 1 倍 (0.2 秒)
  }
  if (g === 0 && outAge >= 0 && outAge < 0.4) {
    // 0 になった時: 上へ 1.2 はねて、くるっと回って消える。
    shown = true;
    yOff = 1.2 * (outAge / 0.4);
    spin = outAge * 12;
    scale = Math.max(0.001, 1 - outAge / 0.4);
  }
  // 074a: 主人公が当たった後も消らない (主人公は消さず白く光る。blink は無し)。
  B.group.visible = shown;
  if (shown) {
    B.group.position.set(px, HEAD_Y + py + yOff, pz);
    B.group.rotation.set(0, yaw + spin, 0);
    B.group.scale.setScalar(scale);
  }

  // 回る盾 (残りの数だけ・1 秒に半周・同じ間隔 = 3 つの槽)。
  const popAge = now - B.popAt;
  const base = now * Math.PI;   // 1 秒に半周
  for (let i = 0; i < MAX_SHIELDS; i++) {
    const sh = B.shields[i];
    let vis = i < g, sc = 1;
    if (i === B.popI && popAge >= 0 && popAge < 0.25) {
      vis = true;
      sc = 1 + 0.6 * (popAge / 0.25);   // 0.25 秒で 1.6 倍になって消える
    }
    sh.body.visible = sh.line.visible = sh.om.visible = vis;
    if (!vis) continue;
    const a = base + i * (Math.PI * 2 / 3);
    const x = px + Math.cos(a) * SHIELD_R;
    const z = pz + Math.sin(a) * SHIELD_R;
    const ry = Math.PI / 2 - a;   // 盾の前 (+z) をいつも外へ向ける
    // 051j: 上を主人公の方へ 35 度たおす (ななめ上のカメラから表が見える)。
    sh.body.position.set(x, SHIELD_Y, z);
    sh.body.rotation.set(SHIELD_TILT, ry, 0);
    sh.body.scale.setScalar(sc);
    sh.line.position.copy(sh.body.position);
    sh.line.rotation.copy(sh.body.rotation);
    sh.line.scale.copy(sh.body.scale);
    sh.om.position.copy(sh.body.position);
    sh.om.rotation.copy(sh.body.rotation);
    sh.om.scale.copy(sh.body.scale);
  }

  // 十字の星 8 個 (防いだ時 外へ飛ぶ・0.35 秒)。
  const starAge = now - B.starAt;
  if (starAge >= 0 && starAge < 0.35) {
    const k = starAge / 0.35;
    const r = 0.6 + 1.6 * k;
    const ss = Math.max(0.001, 1 - k);
    for (let i = 0; i < STAR_N; i++) {
      const a = i * (Math.PI * 2 / STAR_N) + 0.4;
      _q.setFromEuler(_e.set(0, now * 8 + i, 0));
      _p.set(px + Math.cos(a) * r, SHIELD_Y + 0.2 + k * 0.5, pz + Math.sin(a) * r);
      _s.set(ss, ss, ss);
      _m.compose(_p, _q, _s);
      B.stars.setMatrixAt(i, _m);
    }
    B.stars.count = STAR_N;
    B.stars.instanceMatrix.needsUpdate = true;
  } else {
    B.stars.count = 0;
  }

  // 銀色の輪 (防いだ時 半径 0.8 → 2.6・0.3 秒)。
  const ringAge = now - B.ringAt;
  if (ringAge >= 0 && ringAge < 0.3) {
    const k = ringAge / 0.3;
    const r = 0.8 + 1.8 * k;
    B.ring.visible = true;
    B.ring.position.set(px, 0.12 + py, pz);
    B.ring.scale.set(r, 1, r);
    B.ring.material.opacity = 0.9 * (1 - k);
  } else {
    B.ring.visible = false;
  }
}