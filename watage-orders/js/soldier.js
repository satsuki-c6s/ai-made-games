// わたげ兵 (味方) の形: 綿毛の帽子 + 空色の服 + 小さな葉の盾。
// 1 体 432 三角形 (RULES の目安「400 くらい」・4 周目)。
// 帽子のとげの先に綿毛の玉 (pappus) を乗せて「綿毛の玉」の silhouette にし、
// 葉を野より濃い緑にして草の上でも影絵のように読めるようにした (3 周目)。
// 4 周目: 服を ART の色組み「わた空 #7ec8f7」そのもの + より濃い裾のグラデに
// して、明るい草の上でも青い服が抜けるように。背中の葉をもう少し大きく開いて
// カメラ (後ろ) からでも「たんぽぽの兵」の目印を見せる。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { colorize, GOLDEN_ANGLE } from './geom.js';

// 服のグラデ (裾が濃い・肩が軽い)。単色でのっぺりした capsule を防ぐ。
function gradientize(geo, hexBottom, hexTop, y0, y1) {
  const cb = new THREE.Color(hexBottom);
  const ct = new THREE.Color(hexTop);
  const pos = geo.attributes.position;
  const arr = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const t = Math.max(0, Math.min(1, (pos.getY(i) - y0) / (y1 - y0)));
    c.copy(cb).lerp(ct, t);
    arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

export function allyGeometry() {
  // mergeGeometries は index の有無が揃わないと失敗するので全部 non-index にする
  const parts = [];

  // 体: 空色のcapsule。裾が濃く肩が軽いグラデ (140)。4 周目で肩を ART の
  // わた空 #7ec8f7 そのものに・裾をもっと濃い青にして草とのコントラストを出す
  const body = new THREE.CapsuleGeometry(0.13, 0.2, 3, 10).toNonIndexed();
  body.translate(0, 0.32, 0);
  gradientize(body, 0x3e86c0, 0x7ec8f7, 0.09, 0.55);
  parts.push(body);

  // 頭: 小さい暖かみのある白 (36)。帽子が被さるので Facet は見えない大きさ
  const head = new THREE.SphereGeometry(0.095, 6, 4).toNonIndexed();
  head.translate(0, 0.55, 0);
  colorize(head, 0xf2ead8);
  parts.push(head);

  // 帽子: たんぽぽの綿毛 — 白い玉 + 外へ放射する綿毛のとげ 12 本 +
  // **とげの先の綿毛の玉 (pappus)**。先が膨らんだ「種の玉」の silhouette が
  // 遠くからでも「綿毛」だと分かる (3 周目: とげだけだと先が尖って種に見えない)。
  const hatCore = new THREE.IcosahedronGeometry(0.13, 1);
  hatCore.translate(0, 0.76, 0);
  colorize(hatCore, 0xf7f4ea);
  parts.push(hatCore);
  const up = new THREE.Vector3(0, 1, 0);
  const dir = new THREE.Vector3();
  const tip = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  for (let k = 0; k < 12; k++) {
    const y = 0.14 + 0.84 * ((k + 0.5) / 12);
    const rr = Math.sqrt(Math.max(0, 1 - y * y));
    const a = k * GOLDEN_ANGLE;
    dir.set(rr * Math.cos(a), y, rr * Math.sin(a));
    quat.setFromUnitVectors(up, dir);
    const spike = new THREE.ConeGeometry(0.016, 0.17, 4, 1, true).toNonIndexed();
    spike.translate(0, 0.15, 0);   // 根元を玉の表面気味に
    spike.applyQuaternion(quat);
    spike.translate(0, 0.76, 0);
    colorize(spike, 0xf7f4ea);
    parts.push(spike);
    // pappus: とげの先 (0.235 まで) に小さい白い玉 (8 三角形)
    tip.set(0, 0.235, 0).applyQuaternion(quat);
    const pappus = new THREE.OctahedronGeometry(0.035, 0);
    pappus.translate(tip.x, tip.y + 0.76, tip.z);
    colorize(pappus, 0xfdfbf2);
    parts.push(pappus);
  }

  // 盾: 横に構えた小さな葉 (平たいcone)。斜めにして後ろのカメラからでも面が
  // 見える角度に。野 (#86b95c) より濃い緑にして草の上でも読める (12)
  const shield = new THREE.ConeGeometry(0.11, 0.3, 6).toNonIndexed();
  shield.scale(1, 1, 0.3);
  shield.rotateZ(-0.5);
  shield.rotateY(0.5);
  shield.translate(0.19, 0.38, 0.04);
  colorize(shield, 0x4a8a33);
  parts.push(shield);

  // 背中の葉: 2 枚。たんぽぽの兵だと分かる目印 (カメラは後ろからなので
  // 実際に見える葉はここ)。4 周目でもう少し大きく・開いて見せる (20)
  for (const sx of [-1, 1]) {
    const leaf = new THREE.ConeGeometry(0.075, 0.34, 5).toNonIndexed();
    leaf.rotateX(-0.6);
    leaf.rotateZ(sx * 0.4);
    leaf.translate(sx * 0.07, 0.45, 0.16);
    colorize(leaf, 0x4a8a33);
    parts.push(leaf);
  }

  return mergeGeometries(parts);
}