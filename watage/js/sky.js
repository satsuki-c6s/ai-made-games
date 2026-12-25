// 空: ドームのグラデ (面ごと) + 太陽 + 雲。world.js が scene へ加える。
// グラデの帯は「見える帯」に置く (回 73): カメラは約 16° 下を向いていて、
// 画面上端で見える空は地平から約 11.5° 上まで。均等配置だと画面は一色の
// 薄い青になる (回 7・回 40 の事故)。高度 e → canvas y = (1 - e/90)×256。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// 面ごとの空 (ART「面ごとに季節の色」): 地平は必ず霧の色 (野が空と同じ色に溶ける)。
export const SKY_STOPS = {
  // [高度°, 色]: 春 = くっきりした昼の青 (回 40 の空を一段濃く)
  spring: [[0, '#dcecf3'], [3, '#cfe6f1'], [6.5, '#b3d8ee'], [10, '#92c8ea'], [16, '#6fb2e2'], [30, '#559fdc'], [60, '#4593d8'], [90, '#3e8ed8']],
  rape: [[0, '#dfece9'], [3, '#d2e7e6'], [6.5, '#b5d8e0'], [10, '#95c8e0'], [16, '#74b3dd'], [30, '#5a9fd6'], [60, '#4a94d4'], [90, '#428cce']],
  sunflower: [[0, '#d8e9f2'], [3, '#c9e2f0'], [6.5, '#a8d2eb'], [10, '#84c0e7'], [16, '#5fabe0'], [30, '#4797d8'], [60, '#3b8bd2'], [90, '#3583cc']],
  pampas: [[0, '#e6e9da'], [3, '#dbe5d8'], [6.5, '#bcd6da'], [10, '#9cc6da'], [16, '#7bb2d8'], [30, '#5f9fd2'], [60, '#4d92ce'], [90, '#4589c8']],
  autumn: [[0, '#eee6d8'], [3, '#e4e2d4'], [6.5, '#c9d8dc'], [10, '#a9c8da'], [16, '#88b4d4'], [30, '#689fcd'], [60, '#528fc6'], [90, '#4a86c0']],
};

export function makeSkyTexture(stops) {
  const c = document.createElement('canvas');
  c.width = 2; c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 256);
  for (const [elev, hex] of stops) grad.addColorStop(1 - elev / 90, hex);
  g.fillStyle = grad;
  g.fillRect(0, 0, 2, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function skyDome(stops) {
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(460, 20, 14),
    new THREE.MeshBasicMaterial({ map: makeSkyTexture(stops), side: THREE.BackSide, fog: false, depthWrite: false })
  );
  sky.userData.skyStops = stops;   // 面の替わりと test の検査の口
  return sky;
}

// 放射の光の texture (中心も 255 にしない: 白飛び防止)。
// (js/fx.js の glowTexture と同名異物だったのを区別する名前に・回 67)
function radialGlowTexture(inner, mid, outer) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0.0, inner);
  grad.addColorStop(0.25, mid);
  grad.addColorStop(0.55, outer);
  grad.addColorStop(1.0, 'rgba(255,236,170,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 空に掛かる太陽: ディスク + まわりの大きな大気の光 (2 枚の Sprite)。
// 太陽は低めの高度 (約 8°)・手前右に置き、光の向きとも揃える。
function sunDisc() {
  const disc = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialGlowTexture('rgba(255,248,214,0.95)', 'rgba(255,240,180,0.75)', 'rgba(255,236,170,0.28)'),
    fog: false, depthWrite: false, transparent: true,
  }));
  disc.scale.set(126, 126, 1);
  disc.position.set(160, 58, -330);
  disc.renderOrder = 2;
  // 大気の光: ディスクより大きく薄い暖色 (空が「太陽側が明るい」見える)
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialGlowTexture('rgba(255,246,214,0.30)', 'rgba(255,242,200,0.16)', 'rgba(255,238,190,0.05)'),
    fog: false, depthWrite: false, transparent: true,
  }));
  halo.scale.set(300, 240, 1);
  halo.position.set(160, 52, -332);
  halo.renderOrder = 1;
  // 核 (回 106): ディスクの中心にもう一段明るい小さな光。前は大きなシミだけ
  // で「太陽」だと遠目に分からなかった。面積はディスクの ~12% (白飛び防止)。
  const core = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialGlowTexture('rgba(255,251,230,0.95)', 'rgba(255,244,200,0.60)', 'rgba(255,238,180,0.20)'),
    fog: false, depthWrite: false, transparent: true,
  }));
  core.scale.set(44, 44, 1);
  core.position.set(160, 58, -330);
  core.renderOrder = 3;
  const group = new THREE.Group();
  group.name = 'sun';
  group.add(halo, disc, core);
  return group;
}

// 雲の玉 1 つ: 半径 r・縦 sy の球に、頂点色で陰影を焼き込む (回 106)。
// t = 玉の下端 0 → 上端 1 で shadeLo → shadeHi。cool は青み (冷たい陰)。
// 前は MeshLambert だった: 下段が半球光の地面バウンス (緑がかった色) を
// 受けてシミになり、上段は太陽で白く抜けた (回 40・73 の事故)。陰影を
// 頂点色に焼き付ければ光に左右されず、上段明るく・下段冷たく固定できる。
// 霧は掛かるので遠い雲は地平の色に溶ける (遠くが溶けるの奥行き)。
function puffGeometry(r, sy, shadeLo, shadeHi, cool) {
  const g = new THREE.SphereGeometry(r, 8, 6);
  g.scale(1, sy, 1);
  const pos = g.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const half = r * sy;
  for (let i = 0; i < pos.count; i++) {
    const t = (pos.getY(i) / half + 1) / 2;
    const s = shadeLo + (shadeHi - shadeLo) * t;
    colors[i * 3] = s;
    colors[i * 3 + 1] = s;
    colors[i * 3 + 2] = Math.min(1, s * cool);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

// 雲: 上段は明るい白・下段は冷たい青灰の 2 色 (積雲の陰影・頂点色焼き込み)。
// 雲ごとに上段/下段を 1 つの geometry へ merge するので 2 mesh (draw call 2/雲)。
// 見える空の帯 (地平〜約 11°) に収まる高さと距離に置く。
// 回 106: 玉を 7〜11 個・中心ほど大きい玉・中央は背の高い塔の玉 (積雲のかたち)。
// 地平の近くには小さい低い遠く雲を 4 つ (霧で薄れる・遠近の奥行き)。
function makeClouds(skyGroup) {
  // 色は「見える帯で白飛びしない」値 (world.test が ACES 越しに検査する)
  const cloudTopMat = new THREE.MeshBasicMaterial({ color: 0xe8f0f6, vertexColors: true });
  const cloudBotMat = new THREE.MeshBasicMaterial({ color: 0xd8e4ee, vertexColors: true });
  const clouds = [];
  function buildCloud(scale) {
    const cloud = new THREE.Group();
    const puffs = 7 + Math.floor(Math.random() * 5);   // 7〜11 個
    const topParts = [], botParts = [];
    const span = puffs * 4.6;
    for (let j = 0; j < puffs; j++) {
      const x = (j - (puffs - 1) / 2) * 4.6 + (Math.random() - 0.5) * 2.0;
      const c = Math.max(0, 1 - Math.abs(x) / (span * 0.55));   // 中心 1・端 0
      const r = 3.4 + c * 3.6 + Math.random() * 1.5;            // 中心ほど大きい玉
      const top = c > 0.42;
      const sy = top ? 0.5 + c * 0.35 : 0.42;                   // 中央は背の高い塔
      const g = puffGeometry(r, sy, top ? 0.84 : 0.74, top ? 1.0 : 0.9, top ? 1.04 : 1.08);
      g.translate(x, top ? 1.2 + Math.random() * 1.4 + c * 0.8 : -0.7 + Math.random() * 0.9,
        (Math.random() - 0.5) * 2.6);
      (top ? topParts : botParts).push(g);
    }
    if (botParts.length) cloud.add(new THREE.Mesh(mergeGeometries(botParts), cloudBotMat));
    if (topParts.length) cloud.add(new THREE.Mesh(mergeGeometries(topParts), cloudTopMat));
    cloud.scale.setScalar(scale);
    clouds.push(cloud);
    skyGroup.add(cloud);
    return cloud;
  }
  for (let i = 0; i < 14; i++) {
    const cloud = buildCloud(1);
    cloud.position.set(-150 + i * 26 + Math.random() * 12, 15 + Math.random() * 17, -120 - Math.random() * 240);
    cloud.userData.speed = 0.5 + Math.random() * 0.7;
    cloud.userData.baseY = cloud.position.y;
    cloud.userData.phase = Math.random() * 6.28;
  }
  // 地平の近くの低い遠く雲 (回 106): 霧で薄れて地平にかかっている気配だけ。
  for (let i = 0; i < 4; i++) {
    const cloud = buildCloud(0.35);
    cloud.position.set(-120 + i * 70 + Math.random() * 30, 8 + Math.random() * 4, -200 - Math.random() * 70);
    cloud.userData.speed = 0.3 + Math.random() * 0.4;
    cloud.userData.baseY = cloud.position.y;
    cloud.userData.phase = Math.random() * 6.28;
  }
  return clouds;
}

// 空のグループ (ドーム + 太陽 + 雲) を作って scene へ加える。
// 群れと一緒に follow される (空が常に同じ距離に保たれる)。
export function createSky(scene, stops) {
  const skyGroup = new THREE.Group();
  const skyMesh = skyDome(stops);
  skyGroup.add(skyMesh);
  skyGroup.add(sunDisc());
  const clouds = makeClouds(skyGroup);
  scene.add(skyGroup);
  return { skyGroup, skyMesh, clouds };
}