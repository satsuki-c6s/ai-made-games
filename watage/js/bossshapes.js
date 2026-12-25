// 大ボス 5 種のかたち (回 87: boss.js から切り出し・600 行の決まりの内側を残す)。
// 面ごとに別のかたち (ART「5 種それぞれ別のかたち」)。5 めが一番大きい。
// 動きと技は js/boss.js、ここでは形の組み立てだけ。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { colorize, jitter, GOLDEN_ANGLE } from './geom.js';

const C = {
  purple: 0x8e3b5e,   // いが紫
  deep: 0x7a2f4e,     // いごおうの濃い紫
  brown: 0x6b4a2f,    // だくだく茶
  cream: 0xf7f4ea,    // わた白
  black: 0x241019,    // 黒とげ
  glow: 0xffe97a,     // 光る目
  eye: 0x33172a,      //小さな黒い目
};

const UP = new THREE.Vector3(0, 1, 0);

// dir の向きに刺さる 1 本のとげ (底が原点の cone を回して置く)
function spikeGeo(dir, len, rad, color) {
  const g = new THREE.ConeGeometry(rad, len, 5).toNonIndexed();
  g.translate(0, len / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().normalize()));
  colorize(g, color);
  return g;
}

// 真ん前の小さな目 2 つ (ART: 顔は目だけ)
function eyes(y, z, r = 0.16, color = C.eye) {
  const l = new THREE.SphereGeometry(r, 6, 5).toNonIndexed();
  l.translate(-0.55, y, z);
  colorize(l, color);
  const rr = new THREE.SphereGeometry(r, 6, 5).toNonIndexed();
  rr.translate(0.55, y, z);
  colorize(rr, color);
  return [l, rr];
}

// 1め: くりの大王 — いが団の巨大版。とげとげの紫の球 + 黒とげの冠。
function buildBurr() {
  const parts = [];
  let body = new THREE.IcosahedronGeometry(1.9, 1);
  jitter(body, 0.5);
  body.translate(0, 1.95, 0);
  colorize(body, C.purple);
  parts.push(body);
  // いがのとげ: 金の角の分布で 14 本、3 本おきに黒い尖り
  for (let i = 0; i < 14; i++) {
    const a = i * GOLDEN_ANGLE;
    const y = 1 - (i / 13) * 2;
    const rr = Math.sqrt(Math.max(0, 1 - y * y));
    const dir = new THREE.Vector3(Math.cos(a) * rr, y * 0.8, Math.sin(a) * rr);
    const s = spikeGeo(dir, 0.95, 0.24, i % 3 === 0 ? C.black : C.deep);
    s.translate(Math.cos(a) * rr * 1.6, 1.95 + y * 0.8 * 1.6, Math.sin(a) * rr * 1.6);
    parts.push(s);
  }
  parts.push(...eyes(2.2, 1.7));
  return mergeGeometries(parts);
}

// 2め: かぼちゃの大王 — 筋の入った丸かぼちゃ。つくと葉。
function buildPumpkin() {
  let body = new THREE.SphereGeometry(1.9, 16, 11).toNonIndexed();
  const pos = body.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const a = Math.atan2(v.x, v.z);
    const k = 1 + 0.13 * Math.cos(a * 7);
    v.x *= k; v.z *= k; v.y *= 0.78;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  body.computeVertexNormals();
  body.translate(0, 1.55, 0);
  colorize(body, 0x96455a);
  const stem = new THREE.CylinderGeometry(0.16, 0.26, 0.7, 6).toNonIndexed();
  stem.translate(0, 3.2, 0);
  colorize(stem, C.brown);
  // つる (半分の輪) と 1 枚の葉 — かぼちゃだと分かる小物
  const vine = new THREE.TorusGeometry(0.55, 0.08, 5, 10, Math.PI * 1.3).toNonIndexed();
  vine.rotateZ(0.6);
  vine.translate(0.4, 3.35, 0);
  colorize(vine, C.brown);
  const leaf = new THREE.ConeGeometry(0.55, 1.0, 4).toNonIndexed();
  leaf.scale(1.3, 1, 0.35);
  leaf.rotateZ(-1.1);
  leaf.translate(-0.75, 3.25, 0);
  colorize(leaf, 0x6f9e46);
  return mergeGeometries([body, stem, vine, leaf, ...eyes(1.85, 1.85)]);
}

// 3め: かさの大王 — 茶の足と紫のカサ。かさ下にはわた色の裙、かさには胞子の点。
function buildMushroom() {
  const stem = new THREE.CylinderGeometry(0.55, 0.8, 1.7, 9).toNonIndexed();
  stem.translate(0, 0.85, 0);
  colorize(stem, C.brown);
  // 裙 (かさの下のひだ): かさより一回り小さいわた色の輪
  const skirt = new THREE.CylinderGeometry(1.0, 0.62, 0.3, 9).toNonIndexed();
  skirt.translate(0, 1.66, 0);
  colorize(skirt, C.cream);
  let cap = new THREE.SphereGeometry(2.05, 12, 7, 0, Math.PI * 2, 0, Math.PI * 0.55).toNonIndexed();
  cap.scale(1, 0.8, 1);
  cap.translate(0, 1.6, 0);
  colorize(cap, C.purple);
  const parts = [stem, skirt, cap];
  for (let i = 0; i < 8; i++) {
    const a = i * 0.82 + 0.4;
    const d = new THREE.SphereGeometry(0.22, 6, 5).toNonIndexed();
    d.translate(Math.cos(a) * 1.35, 2.6 + Math.sin(a * 2.3) * 0.25, Math.sin(a) * 1.35);
    colorize(d, C.cream);
    parts.push(d);
  }
  parts.push(...eyes(0.8, 0.8, 0.14));
  return mergeGeometries(parts);
}

// 4め: どうぐりの大王 — 茶みの実と紫のとげとげぼうし。
// 3 周目: たまご型の実 + 底の尖り + ぼうしのうろこ (2 行のこぶ)。
// いままでに一番 plain だった 4 めを、遠くからでも「どうぐり」だと分かる形にした。
function buildAcorn() {
  const parts = [];
  // 実: 下の少し細いたまご型
  let body = new THREE.SphereGeometry(1.45, 12, 10).toNonIndexed();
  body.scale(1, 1.3, 1);
  body.translate(0, 2.15, 0);
  colorize(body, C.brown);
  parts.push(body);
  // 底の尖り (どうぐりの先)
  const tip = new THREE.ConeGeometry(0.42, 0.8, 7).toNonIndexed();
  tip.rotateX(Math.PI);
  tip.translate(0, 0.4, 0);
  colorize(tip, 0x59391f);
  parts.push(tip);
  // ぼうし: jitter した紫
  let cap = new THREE.SphereGeometry(1.65, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.5).toNonIndexed();
  jitter(cap, 0.3);
  cap.scale(1, 0.75, 1);
  cap.translate(0, 2.95, 0);
  colorize(cap, C.purple);
  parts.push(cap);
  // ぼうしのうろこ: 2 行の濃い茶のこぶ (どうぐりのかさの模様)
  for (let row = 0; row < 2; row++) {
    const y = 3.15 + row * 0.35;
    const rad = 1.55 - row * 0.4;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + row * 0.45;
      const s = new THREE.SphereGeometry(0.22, 5, 4).toNonIndexed();
      s.scale(1, 0.62, 1);
      s.translate(Math.cos(a) * rad, y, Math.sin(a) * rad);
      colorize(s, 0x59391f);
      parts.push(s);
    }
  }
  const stem = new THREE.CylinderGeometry(0.1, 0.14, 0.5, 6).toNonIndexed();
  stem.translate(0, 4.35, 0);
  colorize(stem, C.brown);
  parts.push(stem);
  parts.push(...eyes(2.2, 1.42));
  return mergeGeometries(parts);
}

// 5め: まつぼっくりの大王 — 一番大きい。うろこが重なった塔と黒とげの冠、光る目。
function buildPinecone() {
  const parts = [];
  // 芯: 下の広い円すい体
  const core = new THREE.CylinderGeometry(0.45, 1.7, 3.8, 10).toNonIndexed();
  core.translate(0, 1.9, 0);
  colorize(core, 0x59391f);
  parts.push(core);
  // うろこ: 平たい球を行ごとにずらして重ねる (まつぼっくりの鱗片)
  for (let row = 0; row < 6; row++) {
    const y = 0.55 + row * 0.62;
    const rad = 1.72 - row * 0.22;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + row * 0.4;
      const s = new THREE.SphereGeometry(0.62, 6, 4).toNonIndexed();
      s.scale(1, 0.42, 0.72);
      s.rotateY(-a);   // 平たい面を外側へ
      s.translate(Math.cos(a) * rad, y, Math.sin(a) * rad);
      colorize(s, row % 2 === 0 ? C.brown : C.purple);
      parts.push(s);
    }
  }
  // 黒とげの冠
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const dir = new THREE.Vector3(Math.cos(a) * 0.45, 1, Math.sin(a) * 0.45);
    const s = spikeGeo(dir, 1.1, 0.26, C.black);
    s.translate(Math.cos(a) * 0.35, 3.7, Math.sin(a) * 0.35);
    parts.push(s);
  }
  parts.push(...eyes(2.3, 1.55, 0.24, C.glow));
  return mergeGeometries(parts);
}

// 面の順のかたちの表 (boss.js の BOSS_DEFS の build が入る)
export const BOSS_SHAPES = [buildBurr, buildPumpkin, buildMushroom, buildAcorn, buildPinecone];
