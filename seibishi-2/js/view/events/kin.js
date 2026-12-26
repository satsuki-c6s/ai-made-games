// 金のゴツの絵 (084a): 金色のゴツ 1 体 (e.gold) の絵だけ。
// ゴツの形のまま、体を金 #ffc21a・明るい所 #fff0a8・つやのすじ (1.5 秒ごとに斜めに流れる)。
// 頭に小さな冠 (3 つの山・#ff5a4a の玉)。まわりのきらきら・汗・直った時の噴水と紙ふぶきは
//   js/view/events/kinfx.js。画面の外の印は js/kinmark.js。計算 (js/sim/) は変えない。
// e.st === 'hello' (出てからの 1.2 秒): こちらを向いて両手を上げ、2 回とびはねる。
// e.st === 'bye' (終わりの 1.2 秒): こちらを向いて手を振って、ぴょんと消える。
// S.event.perfect (直した): 金のねじの噴水 (高さ 3) と紙ふぶきを 1 回出す (kinfx.js)。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { piece, join, Batch, toon } from '../kit.js';
import { hitFlash } from '../kinds/flash.js';
import { buildKinFx, syncKinFx, startFountain } from './kinfx.js';

// 色 (16 進の number。mergeGeoms / piece は Color.setHex を使う為。文字列だと真っ黒)。
const C_BODY = 0xffc21a;    // 体 (金)
const C_LIGHT = 0xfff0a8;   // 明るい所 (胸の板・冠・つやのすじ)
const C_HEAD = 0xffd34d;    // 頭 (少し明るい金)
const C_SHOULDER = 0xf0b400;
const C_FIST = 0xe8ac00;
const C_DARK = 0xcf9200;    // 腰と足 (濃い金)
const C_BALL = 0xff5a4a;    // 冠の玉
const C_PUPIL = 0x2a2230;
const C_BROW = 0xb57e00;
const D = Math.PI / 180;

// 体の束の geometry (ゴツの形のまま + 冠)。冠は頭の上に一緒に置く。
function bodyGeo() {
  const parts = [
    // 胴: 金の丸い箱。
    piece(new RoundedBoxGeometry(1.55, 1.10, 1.10, 2, 0.16), C_BODY, { at: [0, 1.40, 0] }),
    // 腰 (濃い金の丸い箱)。
    piece(new RoundedBoxGeometry(1.15, 0.45, 0.90, 2, 0.10), C_DARK, { at: [0, 0.75, 0] }),
    // 肩 2 つ (外が下がる傾き)。
    piece(new RoundedBoxGeometry(0.70, 0.62, 0.95, 2, 0.16), C_SHOULDER,
      { at: [-1.05, 1.80, 0], rot: [0, 0, 8 * D] }),
    piece(new RoundedBoxGeometry(0.70, 0.62, 0.95, 2, 0.16), C_SHOULDER,
      { at: [1.05, 1.80, 0], rot: [0, 0, -8 * D] }),
    // 胸の板 (明るい金)。
    piece(new RoundedBoxGeometry(0.95, 0.55, 0.16, 2, 0.06), C_LIGHT, { at: [0, 1.45, 0.56] }),
    // 頭 (明るい金の丸い箱)。
    piece(new RoundedBoxGeometry(1.00, 0.72, 0.90, 2, 0.16), C_HEAD, { at: [0, 2.25, 0.10] }),
    // 白目 2 つ。
    piece(new THREE.SphereGeometry(1, 12, 8), 0xffffff,
      { at: [-0.25, 2.58, 0.42], rot: [-46 * D, 0, 0], scale: [0.27, 0.27, 0.12] }),
    piece(new THREE.SphereGeometry(1, 12, 8), 0xffffff,
      { at: [0.25, 2.58, 0.42], rot: [-46 * D, 0, 0], scale: [0.27, 0.27, 0.12] }),
    // ひとみ 2 つ (少し上むき。ふりかえる目)。
    piece(new THREE.SphereGeometry(1, 10, 8), C_PUPIL,
      { at: [-0.23, 2.66, 0.50], rot: [-46 * D, 0, 0], scale: [0.14, 0.15, 0.08] }),
    piece(new THREE.SphereGeometry(1, 10, 8), C_PUPIL,
      { at: [0.23, 2.66, 0.50], rot: [-46 * D, 0, 0], scale: [0.14, 0.15, 0.08] }),
    // まゆ 2 つ (困った顔: 外側が低い)。
    piece(new THREE.BoxGeometry(0.52, 0.14, 0.24), C_BROW,
      { at: [-0.25, 2.74, 0.16], rot: [-46 * D, 0, -10 * D] }),
    piece(new THREE.BoxGeometry(0.52, 0.14, 0.24), C_BROW,
      { at: [0.25, 2.74, 0.16], rot: [-46 * D, 0, 10 * D] }),
    // 冠: 明るい金の輪 + 3 つの山 + #ff5a4a の玉 3 つ。
    piece(new THREE.CylinderGeometry(0.40, 0.44, 0.16, 12), C_LIGHT, { at: [0, 2.70, 0.10] }),
    piece(new THREE.ConeGeometry(0.11, 0.30, 4), C_LIGHT, { at: [-0.24, 2.90, 0.10] }),
    piece(new THREE.ConeGeometry(0.11, 0.30, 4), C_LIGHT, { at: [0, 2.94, 0.10] }),
    piece(new THREE.ConeGeometry(0.11, 0.30, 4), C_LIGHT, { at: [0.24, 2.90, 0.10] }),
    piece(new THREE.SphereGeometry(0.075, 8, 6), C_BALL, { at: [-0.24, 3.08, 0.10], line: false }),
    piece(new THREE.SphereGeometry(0.075, 8, 6), C_BALL, { at: [0, 3.13, 0.10], line: false }),
    piece(new THREE.SphereGeometry(0.075, 8, 6), C_BALL, { at: [0.24, 3.08, 0.10], line: false }),
  ];
  return join(parts);
}

function fistGeo() {
  return piece(new RoundedBoxGeometry(0.78, 0.78, 0.82, 2, 0.2), C_FIST);
}

function legGeo() {
  return piece(new RoundedBoxGeometry(0.58, 0.55, 0.80, 2, 0.1), C_DARK);
}

// つやのすじの形 (斜めの細い帯。体の前を流れる)。
function streakGeo() {
  return piece(new THREE.BoxGeometry(0.14, 1.5, 0.05), C_LIGHT);
}

export function buildKin(scene) {
  const body = new Batch(scene, bodyGeo(), { max: 2, line: 0.06 });
  const fists = new Batch(scene, fistGeo(), { max: 2, line: 0.06 });
  const legs = new Batch(scene, legGeo(), { max: 2, line: 0.06 });
  body.body.visible = fists.body.visible = legs.body.visible = false;
  // つやのすじ (1 本。体の前に置いて、1.5 秒ごとに斜めに流す)。
  const streak = new THREE.Mesh(streakGeo(), toon());
  streak.visible = false;
  streak.frustumCulled = false;
  scene.add(streak);
  // 体力の棒 (頭の上。濃い地の + 金の残りの棒)。主人公のほうを向く。
  const bar = new THREE.Group();
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.24, 0.05),
    new THREE.MeshBasicMaterial({ color: 0x2a2230 }));
  const fill = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.14, 0.07),
    new THREE.MeshBasicMaterial({ color: 0xffc21a }));
  bar.add(back); bar.add(fill);
  bar.visible = false;
  scene.add(bar);
  return {
    body, fists, legs, streak, bar, fill,
    fx: buildKinFx(scene),
    byeT0: null,     // 'bye' を見た時刻 (ぴょんの刻み用)
    helloT0: null,   // 'hello' を見た時刻 (2 回とびの刻み用)
    perfectDone: false,   // 直った時の噴水を既に出したか
    lastX: 0, lastZ: 0,   // 最後の場所 (噴水の出場所)
    had: false,           // いま描いているか (きらきの基準の時刻用)
  };
}

// 金のゴツ 1 体を探す (sim.enemies の gold)。
function findGold(sim) {
  const es = sim.enemies;
  for (let i = 0; i < es.length; i++) if (es[i].gold) return es[i];
  return null;
}

export function syncKin(K, sim, now, kick) {
  const e = findGold(sim);
  const ev = sim.event;
  // 出来事が替わったら覚えをリセット (やり直しと次の回のため)。
  if (ev == null || ev.id !== 'kin') {
    K.byeT0 = null;
    K.helloT0 = null;
    K.perfectDone = false;
  }
  if (e == null) {
    // いない: 全部隠す。直った直後 (perfect) なら噴水と紙ふぶき (kinfx.js)。
    K.body.body.visible = K.fists.body.visible = K.legs.body.visible = false;
    K.body.lineIM.visible = K.fists.lineIM.visible = K.legs.lineIM.visible = false;
    K.streak.visible = false;
    K.bar.visible = false;
    if (ev != null && ev.id === 'kin' && ev.perfect && !K.perfectDone) {
      K.perfectDone = true;
      startFountain(K.fx, K.lastX, K.lastZ, now);
    }
    K.had = false;
    syncKinFx(K.fx, null, now, sim.player);
    return;
  }
  if (!K.had) { K.had = true; K.fx.t0 = now; K.fx.spawned = 0; }
  K.lastX = e.x; K.lastZ = e.z;
  const p = sim.player;
  const s = e.r;
  const hit = e.hitT > 0;
  const bright = hit && hitFlash(e, now) ? 1.35 : 1;   // 当たった時 (白くならない)
  const sc = s * (hit ? 1.15 : 1);
  const bye = e.st === 'bye';
  const hello = e.st === 'hello';
  if (bye && K.byeT0 == null) K.byeT0 = now;
  if (!bye) K.byeT0 = null;
  if (hello && K.helloT0 == null) K.helloT0 = now;
  if (!hello) K.helloT0 = null;

  // 向き: 逃げる時は主人公から遠ざかる向き。時々うしろをふり返る (3.4 秒ごとに 0.7 秒)。
  //   hello / bye の時はこちらを向く。
  let yaw = Math.atan2(e.x - p.x, e.z - p.z);
  if (bye || hello) {
    yaw = Math.atan2(p.x - e.x, p.z - e.z);
  } else {
    const ph = (now + e.id * 0.37) % 3.4;
    if (ph < 0.7) yaw += Math.sin(Math.PI * ph / 0.7) * 2.2;
  }
  // 足ばたばた (逃げる時は速い。hello / bye の時は止まる)。
  const pp = now * (bye || hello ? 0 : 9.5) + e.id;
  const sp = Math.sin(pp), cp = Math.cos(pp);
  const bob = (bye || hello) ? 0 : Math.abs(sp) * 0.14 * s;
  // ぴょん (bye の最後 30%: 上がってしぼんで消える)。
  let jump = 0, shrink = 1;
  if (bye && K.byeT0 != null) {
    const u = (now - K.byeT0) / 1.2;
    if (u > 0.7) {
      const v = (u - 0.7) / 0.3;
      jump = Math.sin(Math.PI * Math.min(1, v)) * 0.9 * s;
      shrink = Math.max(0, 1 - v);
    }
  }
  // 084b: hello は 1.2 秒の間に 2 回とびはねる。
  if (hello && K.helloT0 != null) {
    const u = (now - K.helloT0) / 1.2;
    if (u >= 0 && u < 1) jump = Math.abs(Math.sin(Math.PI * u * 2)) * 0.45 * s;
  }
  const S2 = sc * shrink;

  K.body.body.visible = K.fists.body.visible = K.legs.body.visible = true;
  if (K.body.lineIM) K.body.lineIM.visible = true;
  if (K.fists.lineIM) K.fists.lineIM.visible = true;
  if (K.legs.lineIM) K.legs.lineIM.visible = true;
  K.body.begin(); K.fists.begin(); K.legs.begin();
  // 体: どしどし + 左右にかたむき (hello / bye は upright)。
  K.body.put(e.x, bob + jump, e.z, yaw, bye || hello ? 0 : 0.08, bye || hello ? 0 : sp * 0.10, S2, S2, S2, 0, bright);
  // こぶし 2 つ: 前後に振る。hello は両手を上げる。bye は右手を上げて Hand を振る。
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? -1 : 1;
    const dir = hello ? 0 : (i === 0 ? sp : -sp);
    const fwd = dir * 0.5 * s + 0.18 * S2;
    let fy = 0.95 * S2 + Math.abs(sp) * 0.15 * s;
    if (hello) fy = 1.75 * S2 + Math.sin(now * 10 + i * Math.PI) * 0.12 * S2;   // 両手を上げる
    else if (bye && i === 1) fy = 1.7 * S2 + Math.sin(now * 14) * 0.3 * S2;   // 手を振る
    K.fists.put(
      e.x + Math.cos(yaw) * side * 1.30 * S2 + Math.sin(yaw) * fwd,
      fy + jump,
      e.z - Math.sin(yaw) * side * 1.30 * S2 + Math.cos(yaw) * fwd,
      yaw, 0, 0, S2, S2, S2, 0, bright);
  }
  // 足: こぶしと逆の向きに前後、上に持ち上がる (hello / bye は立つ)。
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? -1 : 1;
    const dir = hello ? 0 : (i === 0 ? -sp : sp);
    const lift = hello ? 0 : (i === 0 ? Math.max(0, cp) : Math.max(0, -cp));
    const fwd = dir * 0.34 * s + 0.05 * S2;
    K.legs.put(
      e.x + Math.cos(yaw) * side * 0.42 * S2 + Math.sin(yaw) * fwd,
      0.28 * S2 + lift * 0.26 * s + jump,
      e.z - Math.sin(yaw) * side * 0.42 * S2 + Math.cos(yaw) * fwd,
      yaw, 0, 0, S2, S2, S2, 0, bright);
  }
  K.body.end(); K.fists.end(); K.legs.end();

  // つやのすじ: 1.5 秒ごとに、体の前を斜めに流れる (0.5 秒のすじ)。
  const cyc = now % 1.5;
  if (cyc < 0.5 && shrink > 0.5) {
    const u = cyc / 0.5;
    const ox = -0.7 + 1.4 * u, oy = 0.95 + 0.95 * u;
    K.streak.visible = true;
    K.streak.position.set(
      e.x + Math.cos(yaw) * ox * sc + Math.sin(yaw) * 0.62 * sc,
      bob + oy * sc,
      e.z - Math.sin(yaw) * ox * sc + Math.cos(yaw) * 0.62 * sc);
    K.streak.rotation.set(0, yaw, -30 * D, 'YXZ');
    K.streak.scale.set(sc, sc, sc);
  } else {
    K.streak.visible = false;
  }

  // 体力の棒 (頭の上。金の残りの棒)。bye のぴょんの所は隠す。
  const ratio = Math.max(0, Math.min(1, e.hp / e.max));
  K.bar.visible = shrink > 0.5;
  K.bar.position.set(e.x, 3.55 * s + jump, e.z);
  K.bar.rotation.y = Math.atan2(p.x - e.x, p.z - e.z);
  K.fill.scale.x = Math.max(0.001, ratio);
  K.fill.position.x = -(1 - ratio) * 0.89;

  // きらきら・汗・噴水・紙ふぶき (kinfx.js)。
  syncKinFx(K.fx, e, now, sim.player);
}
