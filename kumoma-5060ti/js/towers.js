// 塔の形 (島の素材: 石・木・真鍮・水晶・帆布) と 4 種の塔の builder。
// three だけに依存 so node でも抜き出しテストできる (test_towers.mjs)。
// ART: 塔は既存の守りゲームの弓の塔・大砲の塔・魔法の塔に似せない。段ごとに形が育つ。
import * as THREE from 'three';
import { C } from './palette.js';
import { mergeGeos, paintGeo, springGeometry } from './geo.js';
import { stoneTexture, woodTexture, clothTexture, metalTexture, roughNoiseTexture, brushedRoughTexture, normalFromTexture } from './textures.js';

// ---- 塔の素材 (島の素材: 石・木・真鍮・水晶・帆布) ----
// 模様は textures.js (canvas)。ART「質感」: 材質ごとに roughness と metalness を変える。
// 真鍮は metalTexture (研ぎ目) + PMREM の環境 map で映り込み (envMapIntensity を上げる・main.js)。
const towerRough = roughNoiseTexture();
const towerBrushRough = brushedRoughTexture();
// 塔で共有する素材 (sell しても破棄しない。geometry だけ作り直す)。
// 石・木・真鍮・帆布は頂点色で部品ごとに染める (merge して 1 mesh にまとめるため)。
// I31 3 周目: 同じ canvas の明度から法線模様を作る (目地・木理・研ぎ目が光で読める)。
const NS = (s) => new THREE.Vector2(s, s);
const stoneTex = stoneTexture();
const woodTex = woodTexture();
const metalTex = metalTexture();
const clothTex = clothTexture();
const MAT = {
  stone: new THREE.MeshStandardMaterial({ vertexColors: true, map: stoneTex, normalMap: normalFromTexture(stoneTex, 0.8), normalScale: NS(0.5), roughnessMap: towerRough, roughness: 0.92, metalness: 0.02 }),
  wood: new THREE.MeshStandardMaterial({ vertexColors: true, map: woodTex, normalMap: normalFromTexture(woodTex, 0.7), normalScale: NS(0.4), roughnessMap: towerRough, roughness: 0.85, metalness: 0 }),
  brass: new THREE.MeshStandardMaterial({ vertexColors: true, map: metalTex, normalMap: normalFromTexture(metalTex, 0.5), normalScale: NS(0.3), roughnessMap: towerBrushRough, metalness: 0.85, roughness: 0.34, envMapIntensity: 3.0 }),
  brassPlain: new THREE.MeshStandardMaterial({ color: C.brass, map: metalTex, normalMap: normalFromTexture(metalTex, 0.5), normalScale: NS(0.3), roughnessMap: towerBrushRough, metalness: 0.85, roughness: 0.34, envMapIntensity: 3.0 }),
  // 帆布は単独の pennant mesh で使う (頂点色なし) ので vertexColors は付けない
  cloth: new THREE.MeshStandardMaterial({ map: clothTex, normalMap: normalFromTexture(clothTex, 0.6), normalScale: NS(0.35), roughnessMap: towerRough, roughness: 0.92, metalness: 0, side: THREE.DoubleSide }),
  // I07 2 周目: 炉橙の帯と水晶は閾値 0.82 を僅かに超えるだけだった (輝度 0.88 / 0.97) ので
  // 2.6 へ上げて余裕を持たせる (ブルームの halo が読める)。霜の帯 (1.21) と玉 (1.48) はそのまま。
  emberBand: new THREE.MeshStandardMaterial({ color: C.ember, emissive: C.ember, emissiveIntensity: 2.6 }),
  frostBand: new THREE.MeshStandardMaterial({ color: 0x9fc8ee, emissive: 0x9fc8ee, emissiveIntensity: 2.2 }),
  tipGlow: new THREE.MeshStandardMaterial({ color: 0xffd9b0, emissive: C.ember, emissiveIntensity: 3.0 }),
  crystal: new THREE.MeshStandardMaterial({ color: 0xbfe0f5, emissive: 0x7fb8e8, emissiveIntensity: 2.6, metalness: 0.1, roughness: 0.25, envMapIntensity: 2.0 }),
  orb: new THREE.MeshStandardMaterial({ color: 0xeaf6ff, emissive: 0x9fd4ff, emissiveIntensity: 2.4 }),
};
// 部品の染め色 (明度違い。大きな面ではなく塔の部品だけ)
const STONE_T = [0xd8cfc0, 0xc9c2b2, 0xe2dacc];
const BRASS_T = [0xc08a4f, 0xb07c42, 0xcf9a5c];
const WOOD_T = [0x8a6a4a, 0x7c5c3e, 0x96754f];

// 旗 (帆布の三角 pennant)。頂点 3 の簡単な geometry (merge せず単独の mesh で使う)。
function pennantGeo(len = 0.55, h = 0.22) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
    0, 0, 0, len, 0.03, -h * 0.45, len * 0.82, -0.02, h * 0.5,
  ]), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0.85, 1]), 2));
  geo.computeVertexNormals();
  return geo;
}
// 狙く向きへ回る部品: 真鍮の風向標 (矢印 + 羽根 + 軸)。霜塔と雷導塔が使う。
function makeVane() {
  const pole = new THREE.CylinderGeometry(0.022, 0.03, 0.2, 6); pole.translate(0, -0.06, 0);
  const arrow = new THREE.ConeGeometry(0.05, 0.22, 6); arrow.rotateX(Math.PI / 2); arrow.translate(0, 0.08, 0.1);
  const tail = new THREE.BoxGeometry(0.02, 0.09, 0.12); tail.translate(0, 0.08, -0.08);
  const v = new THREE.Mesh(mergeGeos([pole, arrow, tail]), MAT.brassPlain);
  v.castShadow = true;
  return v;
}

function buildTowerMesh(level, type = 1) {
  const g = new THREE.Group();
  // 素材ごとの入れ物 (merge して 1 mesh にする → 塔 1 本あたり draw call を抑える)
  const stone = [], wood = [], brass = [], glowE = [], glowF = [];
  const put = (arr, geo, hex, x = 0, y = 0, z = 0) => { geo.translate(x, y, z); arr.push(paintGeo(geo, hex)); };
  const addBucket = (geos, mat, shadow = true) => {
    if (!geos.length) return null;
    const m = new THREE.Mesh(mergeGeos(geos), mat);
    m.castShadow = shadow;
    g.add(m);
    return m;
  };

  if (type === 1) {
    // 連針塔: 石の基壇 2 段 + 木の柱 + 真鍮の首輪と照準頭部 (針)。段ごとに針が増え柱が伸びる。
    // Lv2 で帆布の旗と逆算の重り、Lv3 で石の天板と木の支え。
    put(stone, new THREE.CylinderGeometry(0.72, 0.92, 0.42, 12), STONE_T[0], 0, 0.21, 0);
    put(stone, new THREE.CylinderGeometry(0.56, 0.7, 0.26, 12), STONE_T[1], 0, 0.55, 0);
    if (level >= 3) put(stone, new THREE.BoxGeometry(0.5, 0.12, 0.5), STONE_T[2], 0, 0.74, 0);
    const baseTop = 0.68;
    const colH = 1.0 + level * 0.35;
    put(wood, new THREE.CylinderGeometry(0.15, 0.23, colH, 8), WOOD_T[0], 0, baseTop + colH / 2, 0);
    // 真鍮の首輪 (段ごとに 1 つ増える)
    for (let i = 0; i < level; i++) {
      const collar = new THREE.TorusGeometry(0.21 - i * 0.02, 0.035, 6, 14);
      collar.rotateX(Math.PI / 2);
      put(brass, collar, BRASS_T[i % 3], 0, baseTop + 0.3 + i * 0.42, 0);
    }
    // Lv3: 柱の斜めの支え (木)
    if (level >= 3) {
      for (const s of [-1, 1]) {
        const brace = new THREE.CylinderGeometry(0.035, 0.045, 0.72, 6);
        brace.rotateZ(s * 0.5);
        put(wood, brace, WOOD_T[1], s * 0.26, baseTop + 0.32, 0);
      }
    }
    // 光る帯 (炉橙・段ごとに増える)
    for (let i = 0; i < level; i++) {
      const b = new THREE.TorusGeometry(0.25 - i * 0.02, 0.04, 6, 14);
      b.rotateX(Math.PI / 2);
      b.translate(0, baseTop + 0.52 + i * 0.42, 0);
      glowE.push(b);
    }
    if (level >= 2) addHalo(null, g, baseTop + colH * 0.72, 0.5 + level * 0.03 + (level >= 3 ? 0.1 : 0), C.ember); // 柱のまわりの光る輪 (Lv3 でもう一段広く)
    // 柱の頂の真鍮の受け (ばねが座る)
    put(brass, new THREE.CylinderGeometry(0.13, 0.15, 0.07, 8), BRASS_T[1], 0, baseTop + colH - 0.05, 0);
    // 照準頭部 (狙く向きへ回る): 真鍮の体 + 側面 + 針 (段ごとに本数) + 光る口
    const head = new THREE.Group();
    head.position.y = baseTop + colH + 0.14;
    const hb = [];
    hb.push(paintGeo(new THREE.BoxGeometry(0.42, 0.32, 0.5), BRASS_T[0]));
    for (const s of [-1, 1]) {
      const plate = new THREE.BoxGeometry(0.05, 0.28, 0.42);
      plate.translate(s * 0.24, 0, -0.02);
      hb.push(paintGeo(plate, BRASS_T[1]));
    }
    if (level >= 2) {
      const cw = new THREE.BoxGeometry(0.26, 0.24, 0.22);
      cw.translate(0, -0.02, -0.36);
      hb.push(paintGeo(cw, BRASS_T[2])); // 後ろの逆算の重り
    }
    for (let i = 0; i < level; i++) {
      const needle = new THREE.ConeGeometry(0.05, 0.8 + level * 0.08, 6);
      needle.rotateX(Math.PI / 2);
      needle.translate((i - (level - 1) / 2) * 0.16, 0.02, 0.52);
      hb.push(paintGeo(needle, BRASS_T[2]));
    }
    const headBrass = new THREE.Mesh(mergeGeos(hb), MAT.brass);
    headBrass.castShadow = true;
    head.add(headBrass);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), MAT.tipGlow);
    tip.position.set(0, 0.02, 0.34);
    head.add(tip);
    g.add(head);
    g.userData.head = head;
    g.userData.tip = tip;
    // I18 3周目: 柱の頂と頭部のあいだに真鍮のばね (反りで つぶれ・頭部は同じ量 沈む)。
    // ばねは 頂点色なしの真鍮 (MAT.brassPlain) — vertexColors なし so 黒く ならない (回 19 の 気づき)。
    const spring = new THREE.Mesh(springGeometry(0.085, 0.2, 3, 0.018), MAT.brassPlain);
    spring.position.set(0, baseTop + colH - 0.04, 0);
    spring.castShadow = true;
    g.add(spring);
    g.userData.spring = spring;
    g.userData.springH = 0.2;
    // Lv2+: 柱のそばの真鍮の軸に帆布の旗 (frame でたわませる)
    if (level >= 2) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.5, 5), MAT.brassPlain);
      pole.position.set(0.16, head.position.y + 0.12, 0);
      g.add(pole);
      const pen = new THREE.Mesh(pennantGeo(0.5 + level * 0.06, 0.2), MAT.cloth);
      pen.position.set(0.17, head.position.y + 0.3, 0);
      g.add(pen);
      g.userData.pennant = pen;
    }
  } else if (type === 2) {
    // 爆破塔: 厚い石台 + 真鍮のドラム (リベット + 木の補強輪) + 斜め上を向く短い銃身。
    // 段ごとにドラムと銃身が伸びる。Lv2 で煙管と石の 2 段目、Lv3 で帆布の旗。
    put(stone, new THREE.CylinderGeometry(0.85, 1.08, 0.5, 12), STONE_T[0], 0, 0.25, 0);
    if (level >= 2) put(stone, new THREE.CylinderGeometry(0.68, 0.84, 0.24, 12), STONE_T[1], 0, 0.62, 0);
    const drumY0 = level >= 2 ? 0.74 : 0.5;
    const drumH = 0.5 + level * 0.12;
    put(brass, new THREE.CylinderGeometry(0.5, 0.6, drumH, 12), BRASS_T[0], 0, drumY0 + drumH / 2, 0);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      put(brass, new THREE.SphereGeometry(0.035, 5, 4), BRASS_T[2],
        Math.cos(a) * 0.56, drumY0 + drumH * 0.5, Math.sin(a) * 0.56);
    }
    const rim = new THREE.TorusGeometry(0.52, 0.045, 6, 16);
    rim.rotateX(Math.PI / 2);
    put(brass, rim, BRASS_T[1], 0, drumY0 + drumH, 0);
    // 木の補強輪 (ドラムに巻きつける)
    for (let i = 0; i < 2; i++) {
      const hoop = new THREE.TorusGeometry(0.58 - i * 0.03, 0.05, 6, 16);
      hoop.rotateX(Math.PI / 2);
      put(wood, hoop, WOOD_T[i % 3], 0, drumY0 + drumH * (0.3 + i * 0.4), 0);
    }
    // Lv2+: 真鍮の煙管 (斜め上)
    if (level >= 2) {
      const pipe = new THREE.CylinderGeometry(0.06, 0.08, 0.5, 6);
      pipe.rotateZ(-0.5);
      put(brass, pipe, BRASS_T[1], 0.42, drumY0 + drumH + 0.12, -0.2);
    }
    // 光る帯 (炉橙・段ごとに増える)
    for (let i = 0; i < level; i++) {
      const b = new THREE.TorusGeometry(0.6 - i * 0.06, 0.05, 6, 14);
      b.rotateX(Math.PI / 2);
      b.translate(0, drumY0 + 0.18 + i * 0.3, 0);
      glowE.push(b);
    }
    if (level >= 2) addHalo(null, g, drumY0 + drumH * 0.55, 0.74 + (level - 2) * 0.1, C.ember); // ドラムのまわりの光る輪 (段ごとに広く)
    // 照準頭部 (狙く向きへ回る): 短い銃身 + 口のリム + 光る口
    const head = new THREE.Group();
    head.position.y = drumY0 + drumH + 0.05;
    const bl = 0.75 + level * 0.12;
    const barrel = new THREE.CylinderGeometry(0.15, 0.21, bl, 10);
    barrel.rotateX(0.65); // 斜め上 (+z 側) に向ける
    barrel.translate(0, 0.28, 0.18);
    const mring = new THREE.TorusGeometry(0.17, 0.04, 6, 12);
    mring.rotateX(0.65 - Math.PI / 2); // 銃身と垂直な口のリム
    mring.translate(0, 0.28 + Math.cos(0.65) * bl / 2, 0.18 + Math.sin(0.65) * bl / 2);
    const headBrass = new THREE.Mesh(mergeGeos([paintGeo(barrel, BRASS_T[0]), paintGeo(mring, BRASS_T[1])]), MAT.brass);
    headBrass.castShadow = true;
    head.add(headBrass);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), MAT.tipGlow);
    tip.position.set(0, 0.28 + Math.cos(0.65) * bl / 2, 0.18 + Math.sin(0.65) * bl / 2);
    head.add(tip);
    g.add(head);
    g.userData.head = head;
    g.userData.tip = tip;
    // I18 3周目: ドラムの頂と頭部のあいだに真鍮のばね (反りで つぶれる)
    const spring = new THREE.Mesh(springGeometry(0.1, 0.2, 3, 0.02), MAT.brassPlain);
    spring.position.set(0, drumY0 + drumH - 0.04, 0);
    spring.castShadow = true;
    g.add(spring);
    g.userData.spring = spring;
    g.userData.springH = 0.2;
    // Lv2+: ドラムのふちに帆布の旗 (4 種 揃えて Lv2 から — «段ごとに育つ» を 全種で 読めるように)
    if (level >= 2) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.46, 5), MAT.brassPlain);
      pole.position.set(-0.4, drumY0 + drumH + 0.2, 0.1);
      g.add(pole);
      const pen = new THREE.Mesh(pennantGeo(0.52, 0.2), MAT.cloth);
      pen.position.set(-0.41, drumY0 + drumH + 0.36, 0.1);
      pen.rotation.y = Math.PI; // 旗は -x 側へ
      pen.userData.baseYaw = Math.PI;
      g.add(pen);
      g.userData.pennant = pen;
    }
  } else if (type === 3) {
    // 霜塔: 石台 + 木の三脚 + 真鍮の爪かご + 浮く水晶。まわりに霜の輪を放って敵の足を遅くする。
    // 段ごとに水晶と帯が増える。Lv3 で水晶のまわりに小さな欠片。爪かごの上に狙く向きへ回る風向標。
    put(stone, new THREE.CylinderGeometry(0.8, 1.0, 0.45, 12), STONE_T[0], 0, 0.22, 0);
    put(stone, new THREE.CylinderGeometry(0.6, 0.78, 0.2, 12), STONE_T[1], 0, 0.54, 0);
    const cageH = 0.55 + level * 0.1;
    const cageY0 = 0.64;
    // 木の三脚 (中心に傾いた 3 本の脚)
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
      const leg = new THREE.CylinderGeometry(0.05, 0.07, 1.25, 6);
      leg.rotateZ(0.24);
      leg.rotateY(-a);
      put(wood, leg, WOOD_T[i % 3], Math.cos(a) * 0.52, cageY0 + 0.52, Math.sin(a) * 0.52);
    }
    // 真鍮の爪かご (4 本の爪が中心に傾く) + 首輪
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4;
      const prong = new THREE.CylinderGeometry(0.045, 0.06, cageH + 0.5, 6);
      prong.rotateZ(0.18 * Math.cos(a));
      prong.rotateX(-0.18 * Math.sin(a));
      prong.translate(Math.cos(a) * 0.42, cageY0 + (cageH + 0.5) / 2, Math.sin(a) * 0.42);
      brass.push(paintGeo(prong, BRASS_T[0]));
    }
    const collar = new THREE.TorusGeometry(0.4, 0.04, 6, 16);
    collar.rotateX(Math.PI / 2);
    put(brass, collar, BRASS_T[1], 0, cageY0 + cageH * 0.55, 0);
    // 狙く向きへ回る部品: 爪かごの上の風向標 (一番近い地上の敵を指す)
    const vane = makeVane();
    vane.position.y = cageY0 + cageH + 0.62;
    g.add(vane);
    g.userData.vane = vane;
    // 浮く水晶 (group: 主の水晶 + Lv3 の小さな欠片 2。回ってゆらぐ)
    const crystal = new THREE.Group();
    const main = new THREE.Mesh(new THREE.OctahedronGeometry(0.3 + level * 0.07, 0), MAT.crystal);
    main.castShadow = true;
    crystal.add(main);
    if (level >= 3) {
      for (let i = 0; i < 2; i++) {
        const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), MAT.crystal);
        const a = i * Math.PI;
        shard.position.set(Math.cos(a) * 0.42, 0.1, Math.sin(a) * 0.42);
        crystal.add(shard);
      }
    }
    crystal.position.y = cageY0 + cageH + 1.05;
    g.add(crystal);
    if (level >= 2) addHalo(crystal, g, 0, 0.55 + (level - 2) * 0.08, 0x9fc8ee); // 水晶のまわりの光る輪 (水晶と together に揺れる・段ごとに広く)
    // 霜の光る帯 (段ごとに増える)
    for (let i = 0; i < level; i++) {
      const b = new THREE.TorusGeometry(0.4 - i * 0.05, 0.045, 6, 14);
      b.rotateX(Math.PI / 2);
      b.translate(0, cageY0 + 0.12 + i * 0.28, 0);
      glowF.push(b);
    }
    g.userData.crystal = crystal;
    g.userData.crystalY = crystal.position.y;
    g.userData.head = crystal;
    // I18 3周目: Lv2+ で 帆布の旗 (4 種 揃える)。柱は 石台のふちに 立てる (三脚の 外)。
    if (level >= 2) {
      put(brass, new THREE.CylinderGeometry(0.02, 0.025, 0.55, 5), BRASS_T[0], 0.72, 0.64 + 0.275, 0.28);
      const pen = new THREE.Mesh(pennantGeo(0.5, 0.19), MAT.cloth);
      pen.position.set(0.73, 0.64 + 0.48, 0.28);
      g.add(pen);
      g.userData.pennant = pen;
    }
  } else {
    // 雷導塔: 石台 + 木の柱の芯 + 浮く真鍮の輪 + 頂上の光る玉。玉から近くの敵へ雷が跳ねる。
    // 段ごとに柱と輪が増える。Lv3 で玉のまわりの真鍮の冠。柱の上に狙く向きへ回る風向標。
    put(stone, new THREE.CylinderGeometry(0.78, 0.98, 0.45, 12), STONE_T[0], 0, 0.22, 0);
    put(stone, new THREE.CylinderGeometry(0.58, 0.76, 0.2, 12), STONE_T[1], 0, 0.54, 0);
    const mastH = 1.2 + level * 0.3;
    const mastY0 = 0.64;
    put(wood, new THREE.CylinderGeometry(0.07, 0.12, mastH, 8), WOOD_T[0], 0, mastY0 + mastH / 2, 0);
    // 浮く真鍮の輪 (段ごとに 1 つ増える・傾きを変える)
    for (let i = 0; i <= level; i++) {
      const ring = new THREE.TorusGeometry(0.34 - i * 0.05, 0.035, 6, 16);
      ring.rotateX(Math.PI / 2 + (i % 2 ? 0.35 : -0.3));
      ring.rotateZ(i * 0.7);
      put(brass, ring, BRASS_T[i % 3], 0, mastY0 + 0.28 + i * 0.4, 0);
    }
    // 狙く向きへ回る部品: 柱の上の風向標 (一番近い敵を指す)
    const vane = makeVane();
    vane.position.y = mastY0 + mastH + 0.05;
    g.add(vane);
    g.userData.vane = vane;
    // 頂上の光る玉 (淡い青白。emissive 0x9fd4ff × 2.4 でブルーム閾値 0.82 を超える)
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.15 + level * 0.03, 10, 10), MAT.orb);
    orb.position.y = mastY0 + mastH + 0.42;
    orb.castShadow = true;
    g.add(orb);
    // Lv3: 玉のまわりの真鍮の冠 (小さな錐 3)
    if (level >= 3) {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const spike = new THREE.ConeGeometry(0.04, 0.18, 5);
        spike.translate(Math.cos(a) * 0.24, orb.position.y - 0.06, Math.sin(a) * 0.24);
        brass.push(paintGeo(spike, BRASS_T[2]));
      }
    }
    if (level >= 2) addHalo(orb, g, 0, 0.42 + (level - 2) * 0.07, 0x9fd4ff); // 玉のまわりの光る輪 (玉と together に回る・段ごとに広く)
    // I18 3周目: Lv2+ で 帆布の旗 (4 種 揃える)。柱は 石台のふちに 立てる (柱の芯の 外)。
    if (level >= 2) {
      put(brass, new THREE.CylinderGeometry(0.02, 0.025, 0.5, 5), BRASS_T[1], 0.6, 0.64 + 0.25, -0.3);
      const pen = new THREE.Mesh(pennantGeo(0.48, 0.18), MAT.cloth);
      pen.position.set(0.61, 0.64 + 0.43, -0.3);
      g.add(pen);
      g.userData.pennant = pen;
    }
    g.userData.orb = orb;
    g.userData.orbY = orb.position.y;
    g.userData.head = orb;
    g.userData.tip = orb;
  }

  // 素材ごとに merge して追加 (光る帯は影を落とさない)
  addBucket(stone, MAT.stone);
  addBucket(wood, MAT.wood);
  addBucket(brass, MAT.brass);
  addBucket(glowE, MAT.emberBand, false);
  addBucket(glowF, MAT.frostBand, false);
  return g;
}

// 幽霊の予覧 (I20 2 周目): かかえている塔を 選んだあきの置き場 に 半透明で 見せる 予覧。
// MAT の素材は 塔で 共有なので、mesh ごとに clone して 本物の塔の素材には 触らない。
// 影は 落とさない (予覧で 地面を 暗くしない)。geometry は buildTowerMesh と 同じく 呼びごとに 新作。
function buildGhostMesh(level = 1, type = 1) {
  const g = buildTowerMesh(level, type);
  g.traverse((o) => {
    if (!o.isMesh) return;
    o.material = o.material.clone();
    o.material.transparent = true;
    o.material.opacity = 0.38;
    o.material.depthWrite = false;
    // I20 3周目: 光る部品 (帯・水晶・玉・口) の 自発光を 抑える。
    // 予覧は 「置く物の 形」を 読ませる ためで、本物の 塔のように 光らせると
    // ブルームの halo が 予覧の 中で 太って 読めなくなる (閾値 0.82 の 線は 据え置き)。
    if (o.material.emissiveIntensity) o.material.emissiveIntensity *= 0.55;
    o.castShadow = false;
    o.receiveShadow = false;
  });
  return g;
}

// 強くした塔の光る輪 (level >= 2)。parent を渡すとその物の子になり (水晶や玉と together に揺れる)、
// 渡さないと塔について回す pivot になる (frame で回す)。色はブルーム閾値 0.82 を超える明るさ。
function addHalo(parent, g, y, radius, color) {
  const halo = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.03, 6, 26),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 2.6 }));
  halo.rotation.x = Math.PI / 2 + 0.22;
  // I12 3周目: 材料を userData へ残す (frame で段ごとに脈動させる: Lv3 の方が速く明るい)
  g.userData.haloMat = halo.material;
  if (parent) { parent.add(halo); return; }
  const pivot = new THREE.Group();
  pivot.position.y = y;
  pivot.add(halo);
  g.add(pivot);
  g.userData.halo = pivot;
}

// I07 4 周目: 塔の光る部品 (帯・水晶・玉・口) をゆっくり呼吸させる。 halo が脈動して
// 「光る」が静止画でも読める。振幅 6%: 最低値でもリニア輝度は閾値 0.82 の上
// (炉橙の帯 1.038×0.94=0.976・霜の帯 1.207×0.94=1.13・口 1.197×0.94=1.125・
// 水晶 1.16×0.94=1.09・玉 1.48×0.94=1.39)。「光る物だけが光る」の線は動かない。
// 基準値は MAT の定義から取り直す (段ごとに書き換える経路はないが、定義とズレさせない)。
const GLOW_KEYS = ['emberBand', 'frostBand', 'tipGlow', 'crystal', 'orb'];
const GLOW_BASE = {};
for (const k of GLOW_KEYS) GLOW_BASE[k] = MAT[k].emissiveIntensity;
const GLOW_BREATH = 0.06;
const GLOW_SP = { emberBand: 1.1, frostBand: 0.9, tipGlow: 1.3, crystal: 0.8, orb: 1.0 };
const GLOW_PH = { emberBand: 0, frostBand: 1.7, tipGlow: 3.1, crystal: 4.2, orb: 5.6 };
function glowBreath(t) {
  for (const k of GLOW_KEYS) MAT[k].emissiveIntensity = GLOW_BASE[k] * (1 + GLOW_BREATH * Math.sin(t * GLOW_SP[k] + GLOW_PH[k]));
}

export { buildTowerMesh, buildGhostMesh, stoneTexture, glowBreath };
