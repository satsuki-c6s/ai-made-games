// ねじ・修理箱の絵と同期 (010 で js/view.js から分けた。飛ぶねじは 022b で js/view/shots.js へ)。
// 014: 地面のねじを「きらきらした床の宝物」に (25 度かたむけ・3 秒に 1回 0.15 秒のきらり)。
//   022b: 敵の頭のねじと見分けられる様に 平たく・暗い金 にし直した。
// 吸付いて飛ぶねじは 1.3 倍の明るい金 (#ffe27a)。
// 修理箱は白い角丸箱 + 緑の帯 #27c46b と上の面の大きなハート + 上にうすい緑の光の柱。
// 白い 4 つ角の星の饰りは js/view/screwbonus.js (017a)。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeoms, tf } from './geom.js';
import { piece, join, shell, toon, lineMat } from './kit.js';
import { buildScrewBonus, syncScrewBonus } from './screwbonus.js';
import { syncShots } from './shots.js';
import { onAir } from '../sim/events/housou.js';   // 088a: 場内放送 (screw = 明るい金・1.25 倍)

const MAX_SCREWS = 400;   // 地面 300 + 飛ぶ物
const MAX_BOXES = 4;

// 使い回しの一時変数 (A14: 毎コマ新品を作らない。sync と put で共用)。
const m = new THREE.Matrix4();
const q = new THREE.Quaternion();
const qs = new THREE.Quaternion();
const eul = new THREE.Euler();
const pos = new THREE.Vector3();
const scl = new THREE.Vector3();
const col = new THREE.Color();
const YAX = new THREE.Vector3(0, 1, 0);
const AX = new THREE.Vector3();
const ms = new THREE.Matrix4();

// 地面のねじ (014・017a・022b): 軸は y・上が頭。六角の頭・上の丸い段・つば・下の短い棒。
// 022b: 敵の頭のねじと見分けられる様に、高さを 0.55 倍につぶした 平たく・暗い金。
//   頭 #d79a22・上の段 #f2c65a・つば #a86c12・棒は見えないほど短い (0.10)。
//   大きさ (はば) と n と grow の決まりは従来どおり。screwScale が決める。
function groundScrewGeo() {
  return join([
    piece(new THREE.CylinderGeometry(0.16, 0.16, 0.10, 8), 0x9a6a12, { at: [0, 0, 0] }),
    piece(new THREE.CylinderGeometry(0.56, 0.56, 0.044, 14), 0xa86c12, { at: [0, 0.118, 0] }),
    piece(new THREE.CylinderGeometry(0.5, 0.5, 0.132, 6), 0xd79a22, { at: [0, 0.206, 0] }),
    piece(new THREE.CylinderGeometry(0.27, 0.27, 0.044, 12), 0xf2c65a, { at: [0, 0.294, 0] }),
  ]);
}

// 017a: 地面のねじの大きさ。基準は今の 0.5 倍 (0.8 → 0.4)。
// n で倍を掛ける: 1 → 1.0・2〜4 → 1.25・5〜9 → 1.6・10〜24 → 2.0・25 から → 2.5。
// grow (まとめられた残り秒) は 1.35 倍から 1 倍へ戻す。
const BASE = 0.4;
export function screwScale(sc) {
  const n = sc.n || 1;
  const k = n >= 25 ? 2.5 : n >= 10 ? 2 : n >= 5 ? 1.6 : n >= 2 ? 1.25 : 1;
  const g = sc.grow > 0 ? 1 + 0.35 * (sc.grow / 0.25) : 1;
  return BASE * k * g;
}

// ねじ: 吸い付いて飛ぶ物 (明るい #ffe27a・1.3 倍) と地面の宝物 (2 束) の 4 本。
export function buildScrews(scene) {
  // 吸い付いて飛ぶねじ (014: 前は地面も兼用了。今は飛んでいる物だけ。動きは従来どおり)。
  const gold = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.55, 0.55, 0.4, 6),
    new THREE.MeshLambertMaterial({ color: 0xffe27a, emissive: 0x33270a }),
    MAX_SCREWS
  );
  const rim = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.78, 0.78, 0.22, 6),
    new THREE.MeshLambertMaterial({ color: 0x5a4a2a }),   // 029c: 物のふち (#5a4a2a)
    MAX_SCREWS
  );
  // 地面のねじ (014): 敵の頭のねじと同じ形。影は落とさない。きらりは instanceColor。
  const geo = groundScrewGeo();
  const ground = new THREE.InstancedMesh(geo, toon(), MAX_SCREWS);
  col.setRGB(1, 1, 1);
  for (let i = 0; i < MAX_SCREWS; i++) ground.setColorAt(i, col);
  const line = new THREE.InstancedMesh(
    shell(geo, 0.06),
    new THREE.MeshBasicMaterial({ color: 0x6b3d12, side: THREE.BackSide }),
    MAX_SCREWS
  );
  for (const im of [gold, rim, ground, line]) {
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.count = 0;
    im.frustumCulled = false;
    scene.add(im);
  }
  // 017a: 大きなねじの饰り (床の光・星・取り数の表示)。
  const bonus = buildScrewBonus(scene);
  return { gold, rim, ground, line, bonus };
}

// 修理箱の光の柱の模様: 下 (濃さ 25%) から上へ薄くなる緑 (canvas)。
function pillarTexture() {
  const c = document.createElement('canvas');
  c.width = 8; c.height = 64;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, 'rgba(39,196,107,0)');        // 上 (uv v=1) は透明
  g.addColorStop(1, 'rgba(39,196,107,0.25)');     // 下は濃さ 25%
  x.fillStyle = g;
  x.fillRect(0, 0, 8, 64);
  return new THREE.CanvasTexture(c);
}

// 上の面の大きなハート (014): 先の下向きのparametric ハート。y 0.41 の面に伏せる。
function heartGeo() {
  const pts = [];
  for (let i = 0; i < 28; i++) {
    const t = (i / 28) * Math.PI * 2;
    const s = Math.sin(t);
    pts.push(new THREE.Vector2(
      16 * s * s * s * 0.019,
      (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * 0.019 + 0.12
    ));
  }
  const shape = new THREE.Shape(pts);
  const g = new THREE.ShapeGeometry(shape, 6);
  g.rotateX(-Math.PI / 2);                        // 上を向く面へ (先は +z 側)
  return g;
}

// 修理箱 (014): 白い角丸箱 (0.8 角) + 緑の帯と上の面のハート (#27c46b) +
// 上にうすい緑の光の柱 (高さ 3) + ふちの線。4 個まで InstancedMesh。
export function buildBoxes(scene) {
  const boxGeo = new RoundedBoxGeometry(0.8, 0.8, 0.8, 3, 0.1);
  const body = new THREE.InstancedMesh(
    boxGeo, new THREE.MeshLambertMaterial({ color: 0xf6f6f2 }), MAX_BOXES);
  const green = mergeGeoms([
    { g: new THREE.BoxGeometry(0.84, 0.18, 0.84), m: tf(0, 0, 0) },   // 帯 (まき)
    { g: heartGeo(), m: tf(0, 0.41, 0) },                             // 上の面のハート
  ]);
  const band = new THREE.InstancedMesh(
    green, new THREE.MeshLambertMaterial({ color: 0x27c46b }), MAX_BOXES);
  const pillarGeo = new THREE.CylinderGeometry(0.42, 0.5, 3, 16, 1, true);
  pillarGeo.translate(0, 1.9, 0);                    // 箱の上から高さ 3 本
  const pillar = new THREE.InstancedMesh(
    pillarGeo,
    new THREE.MeshBasicMaterial({ map: pillarTexture(), transparent: true, depthWrite: false, side: THREE.DoubleSide }),
    MAX_BOXES);
  const rim = new THREE.InstancedMesh(shell(boxGeo, 0.05), lineMat(), MAX_BOXES);
  for (const im of [body, band, pillar, rim]) {
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.frustumCulled = false;
    im.count = 0;
    scene.add(im);
  }
  body.castShadow = true;
  return { body, band, pillar, rim };
}

// 地面の 1 本 (014・017a): 25 度かたむけて置き (かたむく向きは 1 個ずつ変える)。
// 大きさは screwScale (基準 0.4 倍・n で倍・grow ではね)。3 秒に 1 回・0.15 秒だけきらり。
const TILT = 25 * Math.PI / 180;
const GOLDEN = 2.399963229728653;   // かたむく向きのずらし (1 個ずつ)
function putGround(screws, s, sc, i, now, air) {
  if (s >= MAX_SCREWS) return s;
  eul.set(TILT, i * GOLDEN, 0, 'YXZ');
  q.setFromEuler(eul);
  pos.set(sc.x, 0.12 + (sc.y || 0), sc.z);
  // 088a: 場内放送の screw の間は 1.25 倍の明るい金。
  const sk = screwScale(sc) * (air ? 1.25 : 1);
  scl.set(sk, sk, sk);
  m.compose(pos, q, scl);
  screws.ground.setMatrixAt(s, m);
  screws.line.setMatrixAt(s, m);
  // きらり: 3 秒に 1 回・0.15 秒だけ (位置の hash で時刻を 1 個ずつずらす。決定的)。
  const h = (Math.imul(Math.round(sc.x * 8) + 7, 2654435761) ^
    Math.imul(Math.round(sc.z * 8) + 3, 40503)) >>> 0;
  const t = (now + (h % 3000) / 1000) % 3;
  let k = 1;
  if (t < 0.15) k = 1 + 1.3 * Math.sin(Math.PI * t / 0.15);
  // 088a: screw の間は明るい金 (instanceColor で材料の暗い金に掛ける)。
  if (air) col.setRGB(k * 1.5, k * 1.3, k * 0.55);
  else col.setRGB(k, k, k);
  screws.ground.setColorAt(s, col);
  return s + 1;
}

// 吸い付いて飛ぶ 1 本 (014: 動きは従来どおり。1.3 倍・明るい金は材料側)。
function putFly(screws, s, sc, px, pz) {
  if (s >= MAX_SCREWS) return s;
  const dx = px - sc.x, dz = pz - sc.z;
  const phi = Math.atan2(dz, dx);
  AX.set(Math.sin(phi), 0, -Math.cos(phi));       // 進路に垂直な横軸 (Y を進路へ)
  q.setFromAxisAngle(AX, Math.PI / 2 - 0.35);
  qs.setFromAxisAngle(YAX, sc.ra || 0);
  q.multiply(qs);
  pos.set(sc.x, 0.12 + (sc.y || 0), sc.z);
  scl.set(0.39, 0.39, 0.39);                      // 前は 0.3 → 1.3 倍
  m.compose(pos, q, scl);
  screws.gold.setMatrixAt(s, m);
  m.elements[13] = pos.y - 0.09;
  screws.rim.setMatrixAt(s, m);
  return s + 1;
}

// ねじ・飛ぶねじ・修理箱の同期 (A14: createView の sync から分けた。perf 点検からも呼べる)。
export function syncScrewStuff(G, sim, now) {
  let s = 0, sFly = 0;
  const px = sim.player.x, pz = sim.player.z;
  // 088a: 場内放送の screw の間は、地面のねじが明るい金で少し大きい。
  const air = onAir(sim, 'screw');
  // A14 5 周目: 索引ループ (毎コマ新品のイテレータを作らない)。
  for (let i = 0; i < sim.screws.length; i++) {
    const sc = sim.screws[i];
    if (sc.fly) sFly = putFly(G.screws, sFly, sc, px, pz);
    else s = putGround(G.screws, s, sc, i, now, air);
  }
  // 017a: 大きなねじの饰り (床の光・星・取り数の表示)。
  syncScrewBonus(G.screws.bonus, sim, now);
  // 飛ぶねじ (ねじ飛ばし): 絵と同期は js/view/shots.js (022b)。
  syncShots(G.shots, sim, now);
  G.screws.gold.count = G.screws.rim.count = sFly;
  G.screws.ground.count = G.screws.line.count = s;
  G.screws.gold.instanceMatrix.needsUpdate = true;
  G.screws.rim.instanceMatrix.needsUpdate = true;
  G.screws.ground.instanceMatrix.needsUpdate = true;
  G.screws.line.instanceMatrix.needsUpdate = true;
  if (G.screws.ground.instanceColor != null) G.screws.ground.instanceColor.needsUpdate = true;

  // 修理箱 (空から落ちて着く。着後は上下にゆっくり浮き沈み 0.12)。
  const nbox = Math.min(sim.boxes.length, MAX_BOXES);
  for (let i = 0; i < nbox; i++) {
    const bt = sim.boxes[i].t || 0;
    const fy = (bt / 0.6) * 6;
    const bob = bt > 0 ? 0 : Math.sin(now * 2 + i * 1.7) * 0.12;
    eul.set(0, Math.sin(now * 2 + i) * 0.2, 0);
    q.setFromEuler(eul);
    scl.set(1, 1, 1);
    pos.set(sim.boxes[i].x, fy + 0.42 + bob, sim.boxes[i].z);
    m.compose(pos, q, scl);
    G.boxes.body.setMatrixAt(i, m);
    G.boxes.band.setMatrixAt(i, m);
    G.boxes.pillar.setMatrixAt(i, m);
    G.boxes.rim.setMatrixAt(i, m);
  }
  G.boxes.body.count = G.boxes.band.count = G.boxes.pillar.count = G.boxes.rim.count = nbox;
  G.boxes.body.instanceMatrix.needsUpdate = true;
  G.boxes.band.instanceMatrix.needsUpdate = true;
  G.boxes.pillar.instanceMatrix.needsUpdate = true;
  G.boxes.rim.instanceMatrix.needsUpdate = true;
}